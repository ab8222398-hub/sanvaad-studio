/**
 * Client-side WSOLA-aligned speech rate & pitch processor for natural regional tuning.
 * Generates clean 16-bit PCM WAV blobs so both live playback and downloads match the tuned sliders.
 */

export interface TuningPreset {
  id: string;
  label: string;
  rate: number;
  pitch: number;
  hint: string;
}

export const VOICE_TUNING_PRESETS: TuningPreset[] = [
  { id: "default", label: "Natural", rate: 1.0, pitch: 0, hint: "Balanced default pacing" },
  { id: "clear", label: "Clear & slow", rate: 0.88, pitch: 0, hint: "Measured regional articulation" },
  { id: "warm", label: "Warm narrator", rate: 0.94, pitch: -1.5, hint: "Deeper, calm storytelling tone" },
  { id: "news", label: "Crisp bulletin", rate: 1.12, pitch: 0.5, hint: "Brisk broadcast delivery" },
  { id: "casual", label: "Conversational", rate: 1.05, pitch: 1.0, hint: "Upbeat everyday dialogue" },
];

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.max(0.5, Math.min(2.0, Math.round(rate * 100) / 100));
}

export function clampPitch(semitones: number): number {
  if (!Number.isFinite(semitones)) return 0;
  return Math.max(-6, Math.min(6, Math.round(semitones * 2) / 2));
}

export function formatPitchLabel(semitones: number): string {
  const v = clampPitch(semitones);
  if (Math.abs(v) < 0.01) return "0 st";
  return `${v > 0 ? "+" : ""}${v.toFixed(v % 1 === 0 ? 0 : 1)} st`;
}

/**
 * Time-stretches mono Float32 PCM by `stretchFactor` (>1 makes it longer, <1 shorter)
 * using Hann-windowed Overlap-Add with correlation alignment (WSOLA) to keep speech crisp.
 */
function wsolaStretch(
  input: Float32Array,
  sampleRate: number,
  stretchFactor: number,
): Float32Array {
  if (Math.abs(stretchFactor - 1) < 0.01 || input.length < 256) {
    return input;
  }

  const winSize = Math.max(256, Math.round(sampleRate * 0.042)); // ~42ms frame
  const overlap = Math.floor(winSize / 2);
  const synHop = winSize - overlap;
  const searchRadius = Math.max(16, Math.round(sampleRate * 0.012)); // ±12ms correlation search

  const outLen = Math.max(winSize, Math.round(input.length * stretchFactor));
  const out = new Float32Array(outLen + winSize);
  const norm = new Float32Array(outLen + winSize);

  // Precompute Hann window
  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  // Seed first frame directly
  for (let i = 0; i < winSize && i < input.length; i += 1) {
    out[i] += input[i] * hann[i];
    norm[i] += hann[i];
  }

  let outPos = synHop;
  let lastInEnd = synHop;

  while (outPos < outLen) {
    const nominalIn = Math.round(outPos / stretchFactor);
    if (nominalIn >= input.length) break;

    const minIn = Math.max(0, nominalIn - searchRadius);
    const maxIn = Math.min(input.length - winSize, nominalIn + searchRadius);

    let bestIn = Math.max(0, Math.min(input.length - winSize, nominalIn));
    if (maxIn > minIn && lastInEnd + overlap <= input.length) {
      let bestCorr = -Infinity;
      // Step by 2 samples for faster alignment with virtually identical quality
      for (let cand = minIn; cand <= maxIn; cand += 2) {
        let corr = 0;
        let energy = 0;
        for (let k = 0; k < overlap; k += 2) {
          const ref = input[lastInEnd + k];
          const cur = input[cand + k];
          corr += ref * cur;
          energy += cur * cur;
        }
        const score = energy > 1e-6 ? corr / Math.sqrt(energy) : 0;
        if (score > bestCorr) {
          bestCorr = score;
          bestIn = cand;
        }
      }
    }

    for (let i = 0; i < winSize; i += 1) {
      const sample = bestIn + i < input.length ? input[bestIn + i] : 0;
      const w = hann[i];
      out[outPos + i] += sample * w;
      norm[outPos + i] += w;
    }

    lastInEnd = bestIn + synHop;
    outPos += synHop;
  }

  const trimmed = new Float32Array(Math.min(outLen, outPos + overlap));
  for (let i = 0; i < trimmed.length; i += 1) {
    trimmed[i] = norm[i] > 1e-4 ? out[i] / norm[i] : out[i];
  }
  return trimmed;
}

/** Linear-interpolation resample by `pitchRatio` (>1 raises pitch and shortens length). */
function resampleLinear(input: Float32Array, pitchRatio: number): Float32Array {
  if (Math.abs(pitchRatio - 1) < 0.004 || input.length < 2) return input;
  const outLen = Math.max(1, Math.round(input.length / pitchRatio));
  const out = new Float32Array(outLen);
  const maxIdx = input.length - 1;
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * pitchRatio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[Math.min(idx, maxIdx)];
    const s1 = input[Math.min(idx + 1, maxIdx)];
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function encodeWav16(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = channels.length;
  const length = channels[0].length;
  const blockAlign = numChannels * 2;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  // Soft peak guard to avoid clipping on overlap-add transitions
  let peak = 0;
  for (let c = 0; c < numChannels; c += 1) {
    const ch = channels[c];
    for (let i = 0; i < length; i += 1) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  const gain = peak > 0.98 ? 0.98 / peak : 1;

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const s = Math.max(-1, Math.min(1, channels[c][i] * gain));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Applies independent speech rate (0.5x–2.0x) and pitch shift (-6 to +6 semitones)
 * to a decoded AudioBuffer and returns a downloadable WAV Blob.
 */
export function renderTunedWavBlob(
  decoded: AudioBuffer,
  rate: number,
  pitchSemitones: number,
): Blob {
  const safeRate = clampRate(rate);
  const safePitch = clampPitch(pitchSemitones);
  const pitchRatio = Math.pow(2, safePitch / 12);
  // Stretch first by pitchRatio / safeRate so resampling by pitchRatio yields exact speed & pitch
  const stretchFactor = pitchRatio / safeRate;

  const processedChannels: Float32Array[] = [];
  for (let c = 0; c < decoded.numberOfChannels; c += 1) {
    const raw = decoded.getChannelData(c);
    const stretched = wsolaStretch(raw, decoded.sampleRate, stretchFactor);
    const pitched = resampleLinear(stretched, pitchRatio);
    processedChannels.push(pitched);
  }

  return encodeWav16(processedChannels, decoded.sampleRate);
}

export async function decodeAudioFromBase64(
  base64: string,
): Promise<AudioBuffer> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error("Web Audio API is unavailable in this browser.");
  const ctx = new AudioCtx();
  try {
    const bytes = base64ToUint8Array(base64);
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return await ctx.decodeAudioData(copy);
  } finally {
    void ctx.close().catch(() => {});
  }
}

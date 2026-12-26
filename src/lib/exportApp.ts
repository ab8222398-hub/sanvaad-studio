import JSZip from "jszip";
import type { GeneratedApp } from "../types";

export function sanitizeAppSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "samvaad-app";
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Delay revocation briefly so downloads finish cleanly in Safari/Firefox.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildReadme(app: GeneratedApp, slug: string): string {
  const kindLabel = app.kind === "website" ? "website" : "web app";
  const created = new Date(app.createdAt).toISOString().split("T")[0];
  const updated = new Date(app.updatedAt).toISOString().split("T")[0];
  const revisions = app.revisions
    .map(
      (rev, index) =>
        `${index + 1}. **${rev.prompt.replace(/\r?\n/g, " ")}**\n   - ${rev.summary.replace(/\r?\n/g, " ")}`,
    )
    .join("\n");

  const lines = [
    `# ${app.name}`,
    "",
    app.description || `A standalone ${kindLabel} exported from Samvaad Studio.`,
    "",
    "## Contents",
    "",
    `- \`index.html\` — Complete self-contained ${kindLabel} (HTML, CSS, and JavaScript)`,
    "- `manifest.webmanifest` — Web app manifest for static hosting",
    "- `project.json` — Exported metadata and revision history",
    "- `README.md` — Usage and deployment notes",
    "",
    "## Run locally",
    "",
    "### Option 1: Open directly",
    "Double-click `index.html` in your file manager to open it in any modern browser.",
    "",
    "### Option 2: Run a local server",
    "```bash",
    `cd ${slug}`,
    "npx serve .",
    "```",
    "Or with Python:",
    "```bash",
    "python3 -m http.server 8000",
    "```",
    "",
    "## Deploy",
    "",
    "Upload this folder to any static hosting service such as Netlify Drop, Vercel, Cloudflare Pages, or GitHub Pages.",
    "",
    "## Build history",
    "",
    revisions || "1. Initial generated version.",
    "",
    "---",
    "",
    `- Type: ${app.kind === "website" ? "Website" : "Web app"}`,
    ...(app.tags?.length ? [`- Tags: ${app.tags.join(", ")}`] : []),
    ...(app.stylePreset ? [`- Style: ${app.stylePreset}`] : []),
    `- Language: ${app.language || "en"}`,
    `- Created: ${created}`,
    `- Updated: ${updated}`,
    "",
  ];

  return lines.join("\n");
}

function buildManifest(app: GeneratedApp): string {
  const shortName = app.name.trim().slice(0, 18) || (app.kind === "website" ? "Samvaad Site" : "Samvaad App");
  return JSON.stringify(
    {
      name: app.name,
      short_name: shortName,
      description: app.description || app.name,
      start_url: "./index.html",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#0f766e",
    },
    null,
    2,
  );
}

function buildProjectJson(app: GeneratedApp, slug: string): string {
  return JSON.stringify(
    {
      id: app.id,
      kind: app.kind || "app",
      ...(app.tags?.length ? { tags: app.tags } : {}),
      ...(app.stylePreset ? { stylePreset: app.stylePreset } : {}),
      slug,
      name: app.name,
      description: app.description,
      language: app.language,
      createdAt: new Date(app.createdAt).toISOString(),
      updatedAt: new Date(app.updatedAt).toISOString(),
      entry: "index.html",
      revisions: app.revisions.map((rev, index) => ({
        version: index + 1,
        prompt: rev.prompt,
        summary: rev.summary,
        createdAt: new Date(rev.createdAt).toISOString(),
      })),
    },
    null,
    2,
  );
}

export function downloadStandaloneHtml(app: GeneratedApp): { filename: string; bytes: number } {
  const slug = sanitizeAppSlug(app.name);
  const filename = `${slug}.html`;
  const blob = new Blob([app.html], { type: "text/html;charset=utf-8" });
  triggerBlobDownload(blob, filename);
  return { filename, bytes: blob.size };
}

export async function downloadAppZip(
  app: GeneratedApp,
): Promise<{ filename: string; bytes: number }> {
  const slug = sanitizeAppSlug(app.name);
  const filename = `${slug}.zip`;

  const zip = new JSZip();
  const folder = zip.folder(slug);
  if (!folder) {
    throw new Error("Could not initialize ZIP archive.");
  }

  folder.file("index.html", app.html);
  folder.file("manifest.webmanifest", buildManifest(app));
  folder.file("project.json", buildProjectJson(app, slug));
  folder.file("README.md", buildReadme(app, slug));

  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  triggerBlobDownload(blob, filename);
  return { filename, bytes: blob.size };
}

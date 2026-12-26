export class WorkspaceAuthError extends Error {
  constructor(message = "Your Google session has expired. Please sign in again.") {
    super(message);
    this.name = "WorkspaceAuthError";
  }
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  isAllDay: boolean;
  htmlLink?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

async function workspaceFetch(url: string, token: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new WorkspaceAuthError();
  }

  if (!res.ok) {
    let detail = `Google API error (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) detail = json.error.message;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(detail);
  }

  return res;
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = normalized.length % 4;
  const padded = padLen ? normalized + "=".repeat(4 - padLen) : normalized;
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function encodeRfc2047Subject(subject: string): string {
  // Encode non-ASCII subjects (Hindi, Tamil, Bengali, etc.) cleanly for email headers
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  const bytes = new TextEncoder().encode(subject);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function extractBodyFromPayload(payload: Record<string, unknown> | undefined): string {
  if (!payload) return "";
  const mime = typeof payload.mimeType === "string" ? payload.mimeType : "";
  const body = payload.body as { data?: string } | undefined;

  if (mime === "text/plain" && body?.data) {
    return decodeBase64Url(body.data);
  }

  const parts = Array.isArray(payload.parts) ? (payload.parts as Array<Record<string, unknown>>) : [];
  for (const part of parts) {
    if (part.mimeType === "text/plain") {
      const partBody = part.body as { data?: string } | undefined;
      if (partBody?.data) return decodeBase64Url(partBody.data);
    }
  }
  for (const part of parts) {
    const nested = extractBodyFromPayload(part);
    if (nested) return nested;
  }

  if (mime === "text/html" && body?.data) {
    const html = decodeBase64Url(body.data);
    return html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return "";
}

function getHeader(headers: Array<{ name?: string; value?: string }> | undefined, name: string): string {
  if (!Array.isArray(headers)) return "";
  const found = headers.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return found?.value || "";
}

// --- GMAIL ---

export async function listGmailMessages(
  token: string,
  query = "",
  maxResults = 12
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    ...(query.trim() ? { q: query.trim() } : { labelIds: "INBOX" }),
  });

  const listRes = await workspaceFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    token
  );
  const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const ids = listData.messages || [];
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.map(async (item) => {
      const msgRes = await workspaceFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      );
      const data = (await msgRes.json()) as {
        id: string;
        threadId: string;
        snippet?: string;
        labelIds?: string[];
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const headers = data.payload?.headers;
      return {
        id: data.id,
        threadId: data.threadId,
        subject: getHeader(headers, "Subject") || "(No subject)",
        from: getHeader(headers, "From") || "Unknown sender",
        date: getHeader(headers, "Date") || "",
        snippet: (data.snippet || "").replace(/&#39;/g, "'").replace(/&amp;/g, "&"),
        unread: Boolean(data.labelIds?.includes("UNREAD")),
      } satisfies GmailMessageSummary;
    })
  );

  return details;
}

export async function getGmailMessageFull(
  token: string,
  messageId: string
): Promise<{ subject: string; from: string; date: string; body: string }> {
  const res = await workspaceFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`,
    token
  );
  const data = (await res.json()) as {
    snippet?: string;
    payload?: Record<string, unknown> & { headers?: Array<{ name?: string; value?: string }> };
  };
  const headers = data.payload?.headers;
  const extracted = extractBodyFromPayload(data.payload) || data.snippet || "";
  return {
    subject: getHeader(headers, "Subject") || "(No subject)",
    from: getHeader(headers, "From") || "Unknown sender",
    date: getHeader(headers, "Date") || "",
    body: extracted.slice(0, 6000),
  };
}

export async function sendGmailMessage(
  token: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const rawEmail = [
    `To: ${params.to.trim()}`,
    `Subject: ${encodeRfc2047Subject(params.subject.trim())}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    params.body,
  ].join("\r\n");

  const res = await workspaceFetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: encodeBase64UrlUtf8(rawEmail) }),
  });

  return (await res.json()) as { id: string };
}

// --- GOOGLE CALENDAR ---

export async function listCalendarEvents(token: string, daysAhead = 14): Promise<CalendarEventItem[]> {
  const now = new Date();
  const future = new Date(now.getTime() + daysAhead * 86400000);
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: future.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "25",
  });

  const res = await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    token
  );
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (data.items || []).map((ev) => {
    const isAllDay = Boolean(!ev.start?.dateTime && ev.start?.date);
    return {
      id: ev.id,
      summary: ev.summary || "(Untitled event)",
      description: ev.description,
      location: ev.location,
      start: ev.start?.dateTime || ev.start?.date || "",
      end: ev.end?.dateTime || ev.end?.date || "",
      isAllDay,
      htmlLink: ev.htmlLink,
    };
  });
}

export async function createCalendarEvent(
  token: string,
  params: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
    location?: string;
    timeZone?: string;
  }
): Promise<CalendarEventItem> {
  const tz = params.timeZone || "Asia/Kolkata";
  const res = await workspaceFetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: params.summary.trim(),
        description: params.description?.trim() || undefined,
        location: params.location?.trim() || undefined,
        start: { dateTime: params.startIso, timeZone: tz },
        end: { dateTime: params.endIso, timeZone: tz },
      }),
    }
  );
  const ev = (await res.json()) as {
    id: string;
    summary?: string;
    description?: string;
    location?: string;
    htmlLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  };
  return {
    id: ev.id,
    summary: ev.summary || params.summary,
    description: ev.description,
    location: ev.location,
    start: ev.start?.dateTime || ev.start?.date || params.startIso,
    end: ev.end?.dateTime || ev.end?.date || params.endIso,
    isAllDay: false,
    htmlLink: ev.htmlLink,
  };
}

export async function deleteCalendarEvent(token: string, eventId: string): Promise<void> {
  await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    { method: "DELETE" }
  );
}

// --- GOOGLE DRIVE ---

export async function listDriveFiles(token: string, query = "", pageSize = 20): Promise<DriveFileItem[]> {
  const clauses = ["trashed = false"];
  if (query.trim()) {
    const escaped = query.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: clauses.join(" and "),
    pageSize: String(pageSize),
    orderBy: "modifiedTime desc",
    fields: "files(id,name,mimeType,modifiedTime,size,webViewLink)",
  });

  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, token);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function readDriveFileText(token: string, file: DriveFileItem): Promise<string> {
  const mime = file.mimeType;

  // Export Google Workspace native formats to readable text/CSV
  if (mime === "application/vnd.google-apps.document") {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
      token
    );
    return (await res.text()).slice(0, 8000);
  }

  if (mime === "application/vnd.google-apps.spreadsheet") {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/csv`,
      token
    );
    return (await res.text()).slice(0, 8000);
  }

  if (mime === "application/vnd.google-apps.presentation") {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
      token
    );
    return (await res.text()).slice(0, 8000);
  }

  // Directly read plain text / JSON / CSV / Markdown files
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml"
  ) {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
      token
    );
    return (await res.text()).slice(0, 8000);
  }

  return `[File metadata] Name: ${file.name}, Type: ${file.mimeType}${file.webViewLink ? `, Link: ${file.webViewLink}` : ""}. Binary preview text extraction is available for Google Docs, Sheets, Slides, and text/CSV/JSON files.`;
}

export function driveMimeLabel(mimeType: string): string {
  if (mimeType === "application/vnd.google-apps.document") return "Google Doc";
  if (mimeType === "application/vnd.google-apps.spreadsheet") return "Google Sheet";
  if (mimeType === "application/vnd.google-apps.presentation") return "Google Slides";
  if (mimeType === "application/vnd.google-apps.folder") return "Folder";
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.startsWith("image/")) return "Image";
  if (mimeType.startsWith("text/")) return "Text";
  return "File";
}

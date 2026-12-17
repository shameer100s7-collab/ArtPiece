import type {
  ConversationRecord,
  CreationRecord,
  GenerationRecord,
  GenerationSettings,
  GenerationTask,
  HealthStatus,
} from "../types";

export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

const CLIENT_ID_KEY = "artpiece.clientId";

export function getClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) return existing;
    const created = crypto.randomUUID();
    window.localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    // Private mode or blocked storage: still give this tab a stable-enough ID.
    return `guest-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function resolveMediaUrl(url: string | undefined | null): string {
  if (!url) return "";
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  const path = url.startsWith("/") ? url : `/${url}`;
  return `${API_BASE}${path}`;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  formData?: FormData;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, formData, timeoutMs = 45_000 } = options;
  const headers: Record<string, string> = {
    "X-Client-Id": getClientId(),
  };
  let payload: BodyInit | undefined;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: payload,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut =
      error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new ApiError(
      timedOut
        ? "The request took too long. The server may be waking up or busy — try again."
        : "Could not reach the ArtPiece API. Check your connection and that the backend server is running.",
      0,
      timedOut ? "TIMEOUT" : "NETWORK_ERROR",
    );
  }

  let parsed: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorBody = parsed as { error?: { message?: string; code?: string } } | null;
    throw new ApiError(
      errorBody?.error?.message ?? `The server returned an error (${response.status}).`,
      response.status,
      errorBody?.error?.code ?? "REQUEST_FAILED",
    );
  }

  return parsed as T;
}

export interface CreateGenerationPayload {
  conversationId?: string | null;
  prompt: string;
  mode: "image" | "edit" | "auto";
  task?: GenerationTask;
  /** fal endpoint id or "auto". */
  modelId?: string;
  settings?: Partial<GenerationSettings>;
  reference?:
    | { type: "upload"; url: string; previewUrl?: string }
    | { type: "creation"; creationId: string };
}

export interface GenerationResult {
  generation: GenerationRecord;
  conversation: ConversationRecord | null;
}

export const api = {
  health(): Promise<HealthStatus> {
    return request<HealthStatus>("/api/health", { timeoutMs: 12_000 });
  },

  uploadReference(file: File): Promise<{ url: string; previewUrl?: string; fileName: string }> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return request("/api/uploads", { method: "POST", formData, timeoutMs: 120_000 });
  },

  createGeneration(payload: CreateGenerationPayload): Promise<GenerationResult> {
    return request("/api/generations", { method: "POST", body: payload, timeoutMs: 90_000 });
  },

  getGeneration(id: string): Promise<GenerationResult> {
    return request(`/api/generations/${encodeURIComponent(id)}`, { timeoutMs: 120_000 });
  },

  cancelGeneration(id: string): Promise<GenerationResult> {
    return request(`/api/generations/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      timeoutMs: 60_000,
    });
  },

  listConversations(): Promise<{ conversations: ConversationRecord[] }> {
    return request("/api/conversations");
  },

  getConversation(id: string): Promise<{ conversation: ConversationRecord; generations: GenerationRecord[] }> {
    return request(`/api/conversations/${encodeURIComponent(id)}`);
  },

  listCreations(): Promise<{ creations: CreationRecord[] }> {
    return request("/api/creations");
  },
};

/** Download via fetch + blob so cross-origin API responses still save with a useful filename. */
export async function downloadMedia(url: string, filename: string): Promise<void> {
  const resolved = resolveMediaUrl(url);
  try {
    const response = await fetch(resolved);
    if (!response.ok) throw new Error(`Download failed (${response.status})`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  } catch {
    // Last resort: open in a new tab so the user can still save the media manually.
    window.open(resolved, "_blank", "noopener,noreferrer");
  }
}

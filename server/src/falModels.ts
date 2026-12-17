import { createFalClient } from "@fal-ai/client";
import { config, isFalConfigured } from "./config.js";
import type { AspectRatio, GenerationSettings, MediaArtifact, Resolution } from "./types.js";

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Error carrying a safe, user-facing message and an HTTP status for our API. */
export class FalServiceError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "FalServiceError";
  }
}

function badRequest(message: string, code = "VALIDATION_ERROR"): FalServiceError {
  return new FalServiceError(message, 400, code);
}

function firstLine(value: string | undefined): string {
  return (value ?? "").split(/\r?\n/)[0]?.trim().slice(0, 300) ?? "";
}

// ---------------------------------------------------------------------------
// The only models this app is allowed to call
// ---------------------------------------------------------------------------

export type ModelTask = "text-to-image" | "image-edit";

export interface ModelSpec {
  /** fal endpoint id, sent to https://queue.fal.run/<id>. */
  id: string;
  label: string;
  provider: string;
  tasks: ModelTask[];
  description: string;
}

export const MODEL_CATALOG: readonly ModelSpec[] = [
  {
    id: "fal-ai/flux/schnell",
    label: "FLUX.1 Schnell",
    provider: "Black Forest Labs",
    tasks: ["text-to-image"],
    description: "Fast, low-cost drafts with strong prompt adherence.",
  },
  {
    id: "fal-ai/flux/dev",
    label: "FLUX.1 Dev",
    provider: "Black Forest Labs",
    tasks: ["text-to-image"],
    description: "Higher-fidelity FLUX renders with more inference steps.",
  },
  {
    id: "google/nano-banana-2.1",
    label: "Nano Banana 2.1",
    provider: "Google",
    tasks: ["text-to-image"],
    description: "Expressive, prompt-driven images with flexible aspect ratios.",
  },
  {
    id: "openai/gpt-image-2",
    label: "GPT Image 2",
    provider: "OpenAI",
    tasks: ["text-to-image"],
    description: "Detailed, instruction-following images up to 4K.",
  },
  {
    id: "google/nano-banana-2.1/edit",
    label: "Nano Banana 2.1 Edit",
    provider: "Google",
    tasks: ["image-edit"],
    description: "Edit an existing image with a natural-language instruction.",
  },
  {
    id: "openai/gpt-image-2/edit",
    label: "GPT Image 2 Edit",
    provider: "OpenAI",
    tasks: ["image-edit"],
    description: "Precise GPT Image edits from one or more reference images.",
  },
] as const;

const DEFAULT_MODEL_BY_TASK: Record<ModelTask, string> = {
  "text-to-image": "fal-ai/flux/schnell",
  "image-edit": "google/nano-banana-2.1/edit",
};

export function getModel(id: string): ModelSpec | undefined {
  return MODEL_CATALOG.find((model) => model.id === id);
}

export function modelsForTask(task: ModelTask): ModelSpec[] {
  return MODEL_CATALOG.filter((model) => model.tasks.includes(task));
}

/**
 * Resolve a user preference (endpoint id or display label) to an allowed model.
 * Text-to-image models with an edit sibling are upgraded automatically for edits.
 */
export function resolveModel(preference: string | undefined, task: ModelTask): ModelSpec {
  const value = (preference ?? "").trim();
  if (!value || /^auto\b/i.test(value)) return getModel(DEFAULT_MODEL_BY_TASK[task]) as ModelSpec;

  const lowered = value.toLowerCase();
  const match =
    MODEL_CATALOG.find((model) => model.id.toLowerCase() === lowered) ??
    MODEL_CATALOG.find((model) => model.label.toLowerCase() === lowered);

  if (!match) {
    throw badRequest(
      `Unknown model "${value.slice(0, 80)}". Use one of: ${MODEL_CATALOG.map((model) => model.id).join(", ")}.`,
      "MODEL_NOT_ALLOWED",
    );
  }
  if (match.tasks.includes(task)) return match;

  if (task === "image-edit") {
    const sibling = getModel(`${match.id}/edit`);
    if (sibling) return sibling;
    throw badRequest(
      `${match.label} can only generate new images. Choose Nano Banana 2.1 Edit or GPT Image 2 Edit to edit a reference.`,
      "MODEL_TASK_MISMATCH",
    );
  }

  throw badRequest(
    `${match.label} is an editing model. Attach a reference image or choose a text-to-image model.`,
    "MODEL_TASK_MISMATCH",
  );
}

// ---------------------------------------------------------------------------
// Input mapping
// ---------------------------------------------------------------------------

/** Short edge in pixels for the UI's resolution choices. */
const BASE_EDGE: Record<"1080p" | "2K" | "4K", number> = {
  "1080p": 1080,
  "2K": 1440,
  "4K": 2160,
};

const RATIO: Record<AspectRatio, [number, number]> = {
  "1:1": [1, 1],
  "16:9": [16, 9],
  "9:16": [9, 16],
  "4:3": [4, 3],
  "3:4": [3, 4],
  "3:2": [3, 2],
  "2:3": [2, 3],
  "21:9": [21, 9],
};

function roundTo16(value: number): number {
  return Math.max(16, Math.round(value / 16) * 16);
}

/**
 * Compute explicit dimensions from the UI's aspect/resolution pair.
 * The short edge follows the resolution, the long edge follows the ratio,
 * and the result is clamped to GPT Image's 3840px / 3:1 limits.
 */
export function imageDimensions(aspectRatio: AspectRatio, resolution: Resolution): { width: number; height: number } {
  const base = BASE_EDGE[resolution as "1080p" | "2K" | "4K"] ?? BASE_EDGE["1080p"];
  const [rw, rh] = RATIO[aspectRatio];
  let width: number;
  let height: number;
  if (rw >= rh) {
    height = base;
    width = (base * rw) / rh;
  } else {
    width = base;
    height = (base * rh) / rw;
  }
  const maxEdge = 3840;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: roundTo16(width * scale), height: roundTo16(height * scale) };
}

function nanoResolution(resolution: Resolution): "1K" | "2K" | "4K" {
  if (resolution === "4K") return "4K";
  if (resolution === "2K") return "2K";
  return "1K";
}

export interface ModelInputArgs {
  prompt: string;
  settings: GenerationSettings;
  referenceUrl?: string;
}

export function buildModelInput(model: ModelSpec, args: ModelInputArgs): Record<string, unknown> {
  const { prompt, settings, referenceUrl } = args;
  const isEdit = model.tasks.includes("image-edit");
  if (isEdit && !referenceUrl) {
    throw badRequest("This model needs a reference image. Upload one or pick a previous creation.");
  }

  switch (model.id) {
    case "fal-ai/flux/schnell":
    case "fal-ai/flux/dev":
      return {
        prompt,
        image_size: imageDimensions(settings.aspectRatio, settings.resolution),
        num_images: 1,
        output_format: "jpeg",
        enable_safety_checker: true,
      };
    case "google/nano-banana-2.1":
      return {
        prompt,
        aspect_ratio: settings.aspectRatio,
        resolution: nanoResolution(settings.resolution),
        num_images: 1,
        output_format: "png",
      };
    case "google/nano-banana-2.1/edit":
      return {
        prompt,
        image_urls: [referenceUrl],
        aspect_ratio: settings.aspectRatio,
        resolution: nanoResolution(settings.resolution),
        num_images: 1,
        output_format: "png",
      };
    case "openai/gpt-image-2":
      return {
        prompt,
        image_size: imageDimensions(settings.aspectRatio, settings.resolution),
        quality: "high",
        num_images: 1,
        output_format: "png",
      };
    case "openai/gpt-image-2/edit":
      return {
        prompt,
        image_urls: [referenceUrl],
        image_size: imageDimensions(settings.aspectRatio, settings.resolution),
        quality: "high",
        num_images: 1,
        output_format: "png",
      };
    default:
      throw new FalServiceError(`Model "${model.id}" is not supported.`, 400, "MODEL_NOT_ALLOWED");
  }
}

// ---------------------------------------------------------------------------
// Queue transport
// ---------------------------------------------------------------------------

function falClient() {
  if (!isFalConfigured()) {
    throw new FalServiceError(
      "fal is not configured on the server. Add FAL_KEY to server/.env, then restart the API.",
      503,
      "FAL_KEY_MISSING",
    );
  }
  return createFalClient({ credentials: config.falKey, retry: { maxRetries: 1 } });
}

function assertFalUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FalServiceError("fal returned an invalid queue URL.", 502, "FAL_BAD_RESPONSE");
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !(host === "fal.run" || host.endsWith(".fal.run"))) {
    throw new FalServiceError("fal returned an unexpected queue URL.", 502, "FAL_BAD_RESPONSE");
  }
  return url;
}

async function queueFetch(url: string, init: RequestInit = {}): Promise<unknown> {
  const target = assertFalUrl(url);
  let response: Response;
  try {
    response = await fetch(target, {
      ...init,
      headers: {
        Authorization: `Key ${config.falKey}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
  } catch (error) {
    const message = error instanceof Error ? firstLine(error.message) : "";
    if (/timeout|aborted/i.test(message)) {
      throw new FalServiceError("The request to fal timed out. Try again.", 504, "FAL_TIMEOUT");
    }
    throw new FalServiceError(
      `Could not reach fal${message ? `: ${message}` : "."}`,
      502,
      "FAL_UNREACHABLE",
    );
  }

  const raw = await response.text();
  let body: unknown = null;
  if (raw) {
    try {
      body = JSON.parse(raw);
    } catch {
      body = raw;
    }
  }

  if (response.ok) return body;

  const detail = extractDetail(body);
  if (response.status === 401) {
    throw new FalServiceError(
      "fal rejected FAL_KEY (invalid credentials). Check the key in server/.env and restart the API.",
      502,
      "FAL_AUTH_FAILED",
    );
  }
  if (response.status === 403) {
    throw new FalServiceError(
      `This fal key is not allowed to use the requested model${detail ? `: ${detail}` : "."} Check the key's model permissions.`,
      403,
      "FAL_FORBIDDEN",
    );
  }
  if (response.status === 402) {
    throw new FalServiceError(
      "Your fal account does not have enough credits or billing enabled for this generation.",
      402,
      "FAL_PAYMENT_REQUIRED",
    );
  }
  if (response.status === 404) {
    throw new FalServiceError(
      "The model or request was not found in fal. It may no longer be available.",
      404,
      "FAL_NOT_FOUND",
    );
  }
  if (response.status === 422 || response.status === 400) {
    throw new FalServiceError(
      `fal rejected the request${detail ? `: ${detail}` : "."}`,
      400,
      "FAL_BAD_REQUEST",
    );
  }
  if (response.status === 429) {
    throw new FalServiceError(
      "fal is rate limiting this account right now. Wait a moment and try again.",
      429,
      "FAL_RATE_LIMITED",
    );
  }
  if (response.status >= 500) {
    throw new FalServiceError("fal is temporarily unavailable. Try again shortly.", 503, "FAL_UNAVAILABLE");
  }
  throw new FalServiceError(
    `fal request failed (HTTP ${response.status})${detail ? `: ${detail}` : "."}`,
    502,
    "FAL_REQUEST_FAILED",
  );
}

function extractDetail(body: unknown): string {
  if (typeof body === "string") return firstLine(body);
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  const detail = record.detail ?? record.error ?? record.message;
  if (typeof detail === "string") return firstLine(detail);
  if (Array.isArray(detail)) {
    return firstLine(
      detail
        .map((item) => {
          if (typeof item === "string") return item;
          if (item && typeof item === "object" && "msg" in item) return String((item as { msg: unknown }).msg);
          return "";
        })
        .filter(Boolean)
        .join("; "),
    );
  }
  if (detail && typeof detail === "object" && "message" in detail) {
    return firstLine(String((detail as { message: unknown }).message));
  }
  return "";
}

export interface QueueSubmission {
  requestId: string;
  statusUrl: string;
  responseUrl: string;
  cancelUrl: string;
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED";
}

export async function submitModel(model: ModelSpec, input: Record<string, unknown>): Promise<QueueSubmission> {
  if (!isFalConfigured()) {
    throw new FalServiceError(
      "fal is not configured on the server. Add FAL_KEY to server/.env, then restart the API.",
      503,
      "FAL_KEY_MISSING",
    );
  }
  const body = (await queueFetch(`https://queue.fal.run/${model.id}`, {
    method: "POST",
    body: JSON.stringify(input),
  })) as Record<string, unknown>;

  const requestId = typeof body?.request_id === "string" ? body.request_id : "";
  const statusUrl = typeof body?.status_url === "string" ? body.status_url : "";
  const responseUrl = typeof body?.response_url === "string" ? body.response_url : "";
  const cancelUrl = typeof body?.cancel_url === "string" ? body.cancel_url : "";
  if (!requestId || !statusUrl || !responseUrl || !cancelUrl) {
    throw new FalServiceError("fal accepted the request but returned no queue URLs.", 502, "FAL_BAD_RESPONSE");
  }
  return {
    requestId,
    statusUrl,
    responseUrl,
    cancelUrl,
    status: body?.status === "COMPLETED" ? "COMPLETED" : "IN_QUEUE",
  };
}

export type QueueState = "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CANCELLED";

export interface QueueStatusResult {
  status: QueueState;
  queuePosition?: number;
  logs?: string[];
}

export async function getQueueStatus(statusUrl: string): Promise<QueueStatusResult> {
  const body = (await queueFetch(statusUrl, { method: "GET" })) as Record<string, unknown>;
  const raw = String(body?.status ?? "").toUpperCase();
  let status: QueueState = "IN_PROGRESS";
  if (raw === "IN_QUEUE") status = "IN_QUEUE";
  else if (raw === "IN_PROGRESS") status = "IN_PROGRESS";
  else if (raw === "COMPLETED") status = "COMPLETED";
  else if (raw === "FAILED" || raw === "ERROR") status = "FAILED";
  else if (raw === "CANCELLED" || raw === "CANCELED") status = "CANCELLED";
  const position = Number(body?.queue_position);
  const logs = Array.isArray(body?.logs)
    ? (body.logs as unknown[]).map(String).slice(-8)
    : undefined;
  return {
    status,
    queuePosition: Number.isFinite(position) ? position : undefined,
    logs,
  };
}

export interface QueueOutput {
  artifacts: MediaArtifact[];
  seed?: number;
  prompt?: string;
}

export async function getQueueResult(responseUrl: string, requestId: string): Promise<QueueOutput> {
  const body = (await queueFetch(responseUrl, { method: "GET" })) as Record<string, unknown>;
  const rawImages = Array.isArray(body?.images)
    ? (body.images as unknown[])
    : body?.image
      ? [body.image]
      : [];

  const artifacts: MediaArtifact[] = [];
  rawImages.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const file = item as Record<string, unknown>;
    const url = typeof file.url === "string" ? file.url : "";
    if (!url) return;
    const mimeType = typeof file.content_type === "string" ? file.content_type : "image/png";
    artifacts.push({
      id: `${requestId}-${index}`,
      kind: "image",
      mediaType: "image",
      files: [{ role: "primary", url, mimeType }],
      primaryUrl: url,
      primaryMimeType: mimeType,
    });
  });

  if (artifacts.length === 0) {
    throw new FalServiceError(
      "fal finished the request but returned no images. The prompt may have been rejected by the safety checker.",
      502,
      "FAL_EMPTY_RESULT",
    );
  }

  return {
    artifacts,
    seed: typeof body?.seed === "number" ? body.seed : undefined,
    prompt: typeof body?.prompt === "string" ? body.prompt : undefined,
  };
}

export async function cancelQueueRequest(cancelUrl: string): Promise<void> {
  await queueFetch(cancelUrl, { method: "PUT" });
}

export async function uploadFileToFal(
  file: File,
  options?: { expiresIn?: "1d" | "7d" | "30d" },
): Promise<string> {
  const client = falClient();
  try {
    return await client.storage.upload(
      file,
      options?.expiresIn ? { lifecycle: { expiresIn: options.expiresIn } } : undefined,
    );
  } catch (error) {
    const status = Number((error as { status?: unknown })?.status);
    if (status === 401) {
      throw new FalServiceError("fal rejected FAL_KEY (invalid credentials).", 502, "FAL_AUTH_FAILED");
    }
    if (status === 403) {
      throw new FalServiceError("This fal key is not allowed to upload files.", 403, "FAL_FORBIDDEN");
    }
    const message = error instanceof Error ? firstLine(error.message) : "";
    throw new FalServiceError(
      `Could not upload the reference image to fal${message ? `: ${message}` : "."}`,
      502,
      "FAL_UPLOAD_FAILED",
    );
  }
}

import { createWriteStream } from "node:fs";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { config } from "./config.js";
import type { MediaType } from "./types.js";

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "model/gltf-binary": "glb",
  "model/gltf+json": "gltf",
};

const ALLOWED_UPLOAD_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export function isAllowedUploadMime(mime: string): boolean {
  return ALLOWED_UPLOAD_MIME.has(mime.toLowerCase());
}

export function isSafeMediaFilename(filename: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/.test(filename) && !filename.includes("..");
}

function extensionFromUrl(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname;
    const match = /\.([a-zA-Z0-9]{2,5})$/.exec(pathname);
    return match?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

function extensionFor(
  mimeType: string | undefined,
  url: string,
  mediaType?: MediaType,
): string {
  const fromMime = mimeType ? MIME_TO_EXT[mimeType.split(";")[0].trim().toLowerCase()] : undefined;
  if (fromMime) return fromMime;
  const fromUrl = extensionFromUrl(url);
  if (fromUrl && /^[a-z0-9]{2,5}$/.test(fromUrl)) return fromUrl === "jpeg" ? "jpg" : fromUrl;
  if (mediaType === "video") return "mp4";
  if (mediaType === "image") return "png";
  if (mediaType === "audio") return "mp3";
  return "bin";
}

/** Save an uploaded reference image so before/after comparisons survive a reload. */
export async function saveReferencePreview(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<string> {
  const ext =
    MIME_TO_EXT[mimeType.toLowerCase()] ??
    (path.extname(originalName).replace(".", "").toLowerCase() || "png");
  const filename = `ref-${randomUUID()}.${ext === "jpeg" ? "jpg" : ext}`;
  await fs.promises.writeFile(path.join(mediaDir(), filename), buffer);
  return `/media/${filename}`;
}

function mediaDir(): string {
  return path.resolve(config.dataDir, "media");
}

export interface MirroredMedia {
  /** API-relative URL such as /media/gen-xxx.mp4. */
  localUrl: string;
  mimeType: string;
}

/**
 * Download generated media from the fal CDN into our own media directory.
 * This keeps creations playable and downloadable after fal's signed URLs expire.
 * Returns null on any failure so callers can safely fall back to the remote URL.
 */
export async function mirrorRemoteMedia(
  remoteUrl: string,
  mediaType?: MediaType,
  mimeTypeHint?: string,
): Promise<MirroredMedia | null> {
  if (!/^https?:\/\//i.test(remoteUrl)) return null;
  const tempPath = path.join(mediaDir(), `.download-${randomUUID()}.tmp`);
  try {
    await fs.promises.mkdir(mediaDir(), { recursive: true });
    const response = await fetch(remoteUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(180_000),
    });
    if (!response.ok || !response.body) {
      throw new Error(`Media download failed with HTTP ${response.status}`);
    }

    const headerLength = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(headerLength) && headerLength > config.maxArtifactBytes) {
      throw new Error("Generated media exceeds the mirror size limit");
    }

    const mimeType = (
      response.headers.get("content-type")?.split(";")[0].trim() ||
      mimeTypeHint ||
      (mediaType === "video" ? "video/mp4" : mediaType === "image" ? "image/png" : "application/octet-stream")
    ).toLowerCase();
    const ext = extensionFor(mimeType, response.url || remoteUrl, mediaType);
    let bytes = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > config.maxArtifactBytes) {
          callback(new Error("Generated media exceeds the mirror size limit"));
          return;
        }
        callback(null, chunk);
      },
    });

    await pipeline(
      Readable.fromWeb(response.body as unknown as NodeWebReadableStream<Uint8Array>),
      limiter,
      createWriteStream(tempPath),
    );
    if (bytes === 0) throw new Error("Generated media was empty");

    const filename = `gen-${randomUUID()}.${ext}`;
    const finalPath = path.join(mediaDir(), filename);
    await fs.promises.rename(tempPath, finalPath);
    return { localUrl: `/media/${filename}`, mimeType };
  } catch (error) {
    console.warn(
      "[media] Could not mirror generated media; keeping the fal CDN URL.",
      error instanceof Error ? error.message : error,
    );
    await fs.promises.rm(tempPath, { force: true }).catch(() => undefined);
    return null;
  }
}

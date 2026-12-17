import type { GenerationStatus, GenerationTask, MediaArtifact } from "../types";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function isTerminal(status: GenerationStatus): boolean {
  return status === "completed" || status === "incomplete" || status === "failed" || status === "cancelled";
}

export function isActive(status: GenerationStatus): boolean {
  return status === "queued" || status === "in_progress";
}

export const STATUS_LABEL: Record<GenerationStatus, string> = {
  queued: "Queued",
  in_progress: "Creating",
  waiting_for_input: "Needs your input",
  completed: "Complete",
  incomplete: "Incomplete",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function taskLabel(task: GenerationTask | string): string {
  switch (task) {
    case "text-to-image":
      return "Image generation";
    case "image-edit":
      return "Image edit";
    case "followup":
      return "Follow-up";
    default:
      return "Image";
  }
}

export function taskShortLabel(task: GenerationTask | string): string {
  switch (task) {
    case "text-to-image":
      return "Image";
    case "image-edit":
      return "Edit";
    case "followup":
      return "Follow-up";
    default:
      return "Image";
  }
}

export function getMediaArtifacts(artifacts: MediaArtifact[]): MediaArtifact[] {
  return artifacts.filter(
    (artifact) =>
      Boolean(artifact.primaryUrl || artifact.displayUrl) &&
      (artifact.mediaType === "image" || artifact.mediaType === undefined),
  );
}

export function primaryMediaArtifact(gen: { artifacts: MediaArtifact[] }): MediaArtifact | undefined {
  return getMediaArtifacts(gen.artifacts)[0];
}

export function artifactVisualUrl(artifact: MediaArtifact): string | undefined {
  return artifact.displayUrl ?? artifact.primaryUrl;
}

export function extensionForMime(mime: string | undefined, fallback = "png"): string {
  const value = (mime ?? "").toLowerCase();
  if (value.includes("jpeg") || value.includes("jpg")) return "jpg";
  if (value.includes("webp")) return "webp";
  if (value.includes("gif")) return "gif";
  if (value.includes("png")) return "png";
  return fallback;
}

export function slugify(value: string, maxLength = 36): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug || "creation";
}

export function downloadFilename(prompt: string, mimeType: string | undefined, fallback = "png"): string {
  return `artpiece-${slugify(prompt)}.${extensionForMime(mimeType, fallback)}`;
}

export function formatRelative(iso: string | undefined | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return "";
  const diffSeconds = Math.round((time - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 45) return "just now";
  if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86400) return formatter.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 604800) return formatter.format(Math.round(diffSeconds / 86400), "day");
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDateTime(iso: string | undefined | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

export function promptSnippet(prompt: string, maxLength = 120): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 1).trimEnd()}…` : clean;
}

export function titleCase(value: string): string {
  return value.replace(/\b\w/g, (character) => character.toUpperCase());
}

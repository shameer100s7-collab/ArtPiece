/** Mode recorded on a generation: a fresh text-to-image run or an image edit. */
export type GenerationMode = "image" | "edit";
export type GenerationTask =
  | "text-to-image"
  | "image-edit"
  | "text-to-video"
  | "image-to-video"
  | "followup";

/** Status shown to the client. `waiting_for_input` is a Falcon phase mapped onto the status union. */
export type GenerationStatus =
  | "queued"
  | "in_progress"
  | "waiting_for_input"
  | "completed"
  | "incomplete"
  | "failed"
  | "cancelled";

export const TERMINAL_STATUSES: ReadonlySet<GenerationStatus> = new Set([
  "completed",
  "incomplete",
  "failed",
  "cancelled",
]);

export const ACTIVE_STATUSES: ReadonlySet<GenerationStatus> = new Set([
  "queued",
  "in_progress",
]);

export const ASPECT_RATIOS = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "21:9",
] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export const IMAGE_RESOLUTIONS = ["1080p", "2K", "4K"] as const;
export const VIDEO_RESOLUTIONS = ["720p", "1080p"] as const;
export type Resolution = "720p" | "1080p" | "2K" | "4K";

export interface GenerationSettings {
  aspectRatio: AspectRatio;
  resolution: Resolution;
  duration?: number;
}

export type MediaType = "image" | "video" | "audio" | "3d" | "file";

export interface MediaFile {
  role: string;
  url: string;
  /** A mirrored copy served by this API when available. Prefer this for display and downloads. */
  localUrl?: string;
  mimeType?: string;
  expiresAt?: string | null;
}

export interface MediaArtifact {
  id: string;
  kind: string;
  mediaType?: MediaType;
  files: MediaFile[];
  /** Canonical remote URL of the primary file returned by fal. */
  primaryUrl?: string;
  /** Mirrored/display URL when available, otherwise the remote URL. Filled by the service layer. */
  displayUrl?: string;
  primaryMimeType?: string;
  revision?: number;
}

export interface AgentOperationView {
  id: string;
  kind: string;
  name: string;
  status: "queued" | "in_progress" | "completed" | "failed" | "cancelled";
  error?: string | null;
  progress?: { completed: number; total?: number; message?: string };
}

export interface AgentActivityView {
  id: string;
  label: string;
  kind: "tool" | "reasoning";
  status: "running" | "completed";
}

export interface PendingQuestionView {
  id: string;
  text: string;
  multiple: boolean;
  allowText: boolean;
  options: Array<{ id: string; label: string; description?: string }>;
}

export interface PendingInputView {
  id: string;
  kind: "clarification" | "approval";
  prompt: string;
  status: string;
  expiresAt?: string;
  questions?: PendingQuestionView[];
  acceptedAnswers?: Array<"approve" | "reject">;
}

export type GenerationReference =
  | {
      type: "upload";
      /** Preview copy stored by this API (relative /media path) so originals survive reloads. */
      previewUrl?: string;
      /** fal storage URL supplied to the model for this request. */
      remoteUrl: string;
    }
  | {
      type: "creation";
      creationId: string;
      artifactId: string;
      previewUrl?: string;
    };

export interface GenerationRecord {
  id: string;
  clientId: string;
  conversationId: string;
  responseId: string | null;
  prompt: string;
  mode: GenerationMode;
  task: GenerationTask;
  /** fal endpoint id that produced this generation. */
  modelId?: string;
  modelLabel: string;
  settings: GenerationSettings;
  /** fal queue URLs, stored so polling can resume after a restart. */
  queue?: {
    statusUrl: string;
    responseUrl: string;
    cancelUrl: string;
  };
  status: GenerationStatus;
  phase: string;
  text: string;
  error: string | null;
  operations: AgentOperationView[];
  activities: AgentActivityView[];
  artifacts: MediaArtifact[];
  pendingInputs: PendingInputView[];
  reference: GenerationReference | null;
  usedModels: string[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface ConversationRecord {
  id: string;
  clientId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastGenerationId: string | null;
  lastStatus: GenerationStatus | null;
  coverUrl: string | null;
  modes: GenerationMode[];
}

export interface CreationRecord {
  id: string;
  clientId: string;
  conversationId: string;
  generationId: string;
  artifactId: string;
  prompt: string;
  title: string;
  mode: GenerationMode;
  task?: GenerationTask;
  /** fal endpoint id that produced this creation. */
  modelId?: string;
  mediaType: "image" | "video";
  /** Local /media path when mirrored, otherwise the fal CDN URL. */
  url: string;
  remoteUrl: string;
  downloadUrl: string;
  mimeType: string;
  aspectRatio: string;
  modelLabel: string;
  createdAt: string;
}

export interface StoreData {
  conversations: ConversationRecord[];
  generations: GenerationRecord[];
  creations: CreationRecord[];
}

export interface CreateGenerationBody {
  conversationId?: string | null;
  prompt?: string;
  /** `edit` is a convenience alias for image + image-edit. `auto` continues a conversation. */
  mode?: "image" | "video" | "edit" | "auto";
  task?: GenerationTask;
  /** Preferred fal endpoint id (one of the six allowed models). */
  modelId?: string;
  /** Display label; accepted as a fallback when `modelId` is absent. */
  modelLabel?: string;
  settings?: Partial<GenerationSettings>;
  reference?:
    | { type: "upload"; url: string; previewUrl?: string }
    | { type: "creation"; creationId: string };
  tool?: string;
}

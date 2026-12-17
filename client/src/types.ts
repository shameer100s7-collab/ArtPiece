export type View = "home" | "workspace" | "creations" | "models";

export type GenerationMode = "image" | "edit";
export type GenerationTask = "text-to-image" | "image-edit" | "followup";

export type GenerationStatus =
  | "queued"
  | "in_progress"
  | "waiting_for_input"
  | "completed"
  | "incomplete"
  | "failed"
  | "cancelled";

export type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4" | "3:2" | "2:3" | "21:9";
export type Resolution = "1080p" | "2K" | "4K";
export type MediaType = "image" | "video" | "audio" | "3d" | "file";

export interface GenerationSettings {
  aspectRatio: AspectRatio;
  resolution: Resolution;
}

export interface MediaFile {
  role: string;
  url: string;
  localUrl?: string;
  mimeType?: string;
  expiresAt?: string | null;
}

export interface MediaArtifact {
  id: string;
  kind: string;
  mediaType?: MediaType;
  files: MediaFile[];
  primaryUrl?: string;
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
  | { type: "upload"; previewUrl?: string; remoteUrl: string }
  | { type: "creation"; creationId: string; artifactId: string; previewUrl?: string };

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
  modelId?: string;
  mediaType: "image" | "video";
  url: string;
  remoteUrl: string;
  downloadUrl: string;
  mimeType: string;
  aspectRatio: string;
  modelLabel: string;
  createdAt: string;
}

export interface HealthStatus {
  ok: boolean;
  falConfigured: boolean;
  models: Array<{ id: string; label: string; provider: string; tasks: string[] }>;
  storage: string;
  serverTime: string;
}

export type ReferenceDraft =
  | { kind: "file"; file: File; previewUrl: string; name: string }
  | { kind: "creation"; creationId: string; previewUrl: string; title: string };

export interface ComposerState {
  mode: GenerationMode;
  task: GenerationTask;
  /** fal endpoint id, or "auto". */
  model: string;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  prompt: string;
  reference: ReferenceDraft | null;
}

export interface ToastItem {
  id: string;
  tone: "success" | "error" | "info";
  title: string;
  description?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  tone: "success" | "error" | "info";
  createdAt: string;
  read: boolean;
}

export interface WorkState {
  conversationId: string | null;
  title: string;
  generations: GenerationRecord[];
  selectedGenerationId: string | null;
  loading: boolean;
  loadError: string | null;
}

export interface LightboxState {
  url: string;
  title?: string;
  downloadUrl?: string;
  downloadName?: string;
  mediaType?: "image";
}

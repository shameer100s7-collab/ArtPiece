import { randomUUID } from "node:crypto";
import {
  FalServiceError,
  buildModelInput,
  cancelQueueRequest,
  getQueueResult,
  getQueueStatus,
  resolveModel,
  submitModel,
  type ModelSpec,
  type QueueState,
} from "./falModels.js";
import { isSafeMediaFilename, mirrorRemoteMedia } from "./media.js";
import type { FileStore } from "./store.js";
import {
  ASPECT_RATIOS,
  IMAGE_RESOLUTIONS,
  TERMINAL_STATUSES,
  type AgentActivityView,
  type AgentOperationView,
  type AspectRatio,
  type ConversationRecord,
  type CreateGenerationBody,
  type CreationRecord,
  type GenerationMode,
  type GenerationRecord,
  type GenerationReference,
  type GenerationSettings,
  type GenerationStatus,
  type GenerationTask,
  type MediaArtifact,
  type Resolution,
} from "./types.js";

const DEFAULT_ASPECT: AspectRatio = "16:9";
const MAX_PROMPT_LENGTH = 2000;

function nowIso(): string {
  return new Date().toISOString();
}

export function makeTitle(prompt: string, maxLength = 64): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return "Untitled creation";
  if (clean.length <= maxLength) return clean;
  // Cut on a word boundary when possible so titles never end mid-word.
  const slice = clean.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > maxLength * 0.55 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,.;:!?–—-]+$/, "")}…`;
}

function isTerminal(status: GenerationStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

function isTask(value: unknown): value is GenerationTask {
  return (
    value === "text-to-image" ||
    value === "image-edit" ||
    value === "text-to-video" ||
    value === "image-to-video" ||
    value === "followup"
  );
}

function isVideoTask(task: GenerationTask): boolean {
  return task === "text-to-video" || task === "image-to-video";
}

function isFalMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (host === "fal.media" || host.endsWith(".fal.media"));
  } catch {
    return false;
  }
}

function badRequest(message: string, code = "VALIDATION_ERROR"): FalServiceError {
  return new FalServiceError(message, 400, code);
}

function normalizeSettings(
  raw: Partial<GenerationSettings> | undefined,
  previous?: GenerationSettings,
): GenerationSettings {
  const aspectRaw = raw?.aspectRatio ?? previous?.aspectRatio ?? DEFAULT_ASPECT;
  if (!ASPECT_RATIOS.includes(aspectRaw as AspectRatio)) {
    throw badRequest(`Unsupported aspect ratio. Use one of: ${ASPECT_RATIOS.join(", ")}.`);
  }
  const aspectRatio = aspectRaw as AspectRatio;

  const resolutionRaw = raw?.resolution ?? previous?.resolution ?? IMAGE_RESOLUTIONS[0];
  if (!IMAGE_RESOLUTIONS.includes(resolutionRaw as (typeof IMAGE_RESOLUTIONS)[number])) {
    throw badRequest(`Unsupported resolution. Use one of: ${IMAGE_RESOLUTIONS.join(", ")}.`);
  }
  return { aspectRatio, resolution: resolutionRaw as Resolution };
}

export interface GenerationResult {
  generation: GenerationRecord;
  conversation: ConversationRecord | null;
}

/**
 * Orchestrates the six allowed fal image endpoints, queue polling, mirrored media
 * and local history. Routes stay thin; all generation rules and validation live here.
 */
export class GenerationService {
  private readonly inFlight = new Map<string, Promise<GenerationResult>>();

  constructor(private readonly store: FileStore) {}

  // ---- Public operations ---------------------------------------------------

  async createGeneration(clientId: string, body: CreateGenerationBody): Promise<GenerationResult> {
    const input = this.validateCreateBody(clientId, body);

    const modelInput = buildModelInput(input.model, {
      prompt: input.prompt,
      settings: input.settings,
      referenceUrl: input.referenceUrl,
    });
    const submission = await submitModel(input.model, modelInput);

    const timestamp = nowIso();
    const conversationId = input.conversationId ?? randomUUID();
    const existingConversation = this.store.getConversation(conversationId, clientId);
    const conversation: ConversationRecord =
      existingConversation ?? {
        id: conversationId,
        clientId,
        title: makeTitle(input.prompt),
        createdAt: timestamp,
        updatedAt: timestamp,
        lastGenerationId: null,
        lastStatus: null,
        coverUrl: null,
        modes: [],
      };
    if (!existingConversation) this.store.saveConversation(conversation);

    const generation: GenerationRecord = {
      id: randomUUID(),
      clientId,
      conversationId,
      responseId: submission.requestId,
      prompt: input.prompt,
      mode: input.task === "image-edit" ? "edit" : "image",
      task: input.task,
      modelId: input.model.id,
      modelLabel: input.model.label,
      settings: input.settings,
      status: "queued",
      phase: "queued",
      text: "",
      error: null,
      operations: [],
      activities: [],
      artifacts: [],
      pendingInputs: [],
      reference: input.recordReference,
      usedModels: [input.model.id],
      queue: {
        statusUrl: submission.statusUrl,
        responseUrl: submission.responseUrl,
        cancelUrl: submission.cancelUrl,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
      completedAt: null,
    };

    this.applyQueueState(generation, submission.status === "COMPLETED" ? "COMPLETED" : "IN_QUEUE");
    if (submission.status === "COMPLETED") {
      await this.completeFromQueue(generation);
    }
    this.store.saveGeneration(generation);
    const updatedConversation = this.syncConversation(generation, timestamp);
    return { generation, conversation: updatedConversation };
  }

  async refreshGeneration(clientId: string, generationId: string): Promise<GenerationResult> {
    const generation = this.requireGeneration(clientId, generationId);
    if (isTerminal(generation.status) || !generation.responseId || !generation.queue) {
      return { generation, conversation: this.store.getConversation(generation.conversationId, clientId) ?? null };
    }

    const existing = this.inFlight.get(generation.id);
    if (existing) return existing;

    const task = (async (): Promise<GenerationResult> => {
      try {
        const status = await getQueueStatus(generation.queue!.statusUrl);
        if (status.status === "COMPLETED") {
          await this.completeFromQueue(generation);
        } else {
          this.applyQueueState(generation, status.status, status.queuePosition, status.logs);
        }
        generation.updatedAt = nowIso();
        this.store.saveGeneration(generation);
        const conversation = this.syncConversation(generation, generation.updatedAt);
        return { generation, conversation };
      } catch (error) {
        if (error instanceof FalServiceError && (error.code === "FAL_NOT_FOUND" || error.code === "FAL_BAD_RESPONSE")) {
          // The remote request is gone for good. Reflect that instead of leaving the UI spinning.
          if (!isTerminal(generation.status)) {
            generation.status = "failed";
            generation.phase = "failed";
            generation.error = error.message;
            generation.completedAt = nowIso();
            generation.updatedAt = generation.completedAt;
            this.store.saveGeneration(generation);
            this.syncConversation(generation, generation.updatedAt);
          }
          return {
            generation,
            conversation: this.store.getConversation(generation.conversationId, clientId) ?? null,
          };
        }
        throw error;
      }
    })();

    this.inFlight.set(generation.id, task);
    try {
      return await task;
    } finally {
      this.inFlight.delete(generation.id);
    }
  }

  async answerGeneration(clientId: string, generationId: string): Promise<GenerationResult> {
    this.requireGeneration(clientId, generationId);
    throw badRequest(
      "This build calls image models directly, so there are no agent questions to answer.",
      "NO_PENDING_INPUT",
    );
  }

  async cancelGeneration(clientId: string, generationId: string): Promise<GenerationResult> {
    const generation = this.requireGeneration(clientId, generationId);
    if (isTerminal(generation.status)) {
      return { generation, conversation: this.store.getConversation(generation.conversationId, clientId) ?? null };
    }
    if (!generation.queue) throw badRequest("This generation has no active fal request.");

    try {
      await cancelQueueRequest(generation.queue.cancelUrl);
    } catch (error) {
      // A request that just finished cannot be cancelled; refresh it instead of failing the cancel call.
      if (!(error instanceof FalServiceError && (error.code === "FAL_NOT_FOUND" || error.code === "FAL_BAD_REQUEST"))) {
        throw error;
      }
    }
    this.applyQueueState(generation, "CANCELLED");
    generation.completedAt = nowIso();
    generation.updatedAt = generation.completedAt;
    this.store.saveGeneration(generation);
    const conversation = this.syncConversation(generation, generation.updatedAt);
    return { generation, conversation };
  }

  async enhancePrompt(): Promise<string> {
    throw new FalServiceError(
      "Prompt enhancement needs an agent model, which this build does not use. Write the prompt directly instead.",
      503,
      "ENHANCE_UNAVAILABLE",
    );
  }

  getConversation(clientId: string, conversationId: string): ConversationRecord {
    const conversation = this.store.getConversation(conversationId, clientId);
    if (!conversation) {
      throw new FalServiceError("Conversation not found for this browser session.", 404, "CONVERSATION_NOT_FOUND");
    }
    return conversation;
  }

  getConversationGenerations(clientId: string, conversationId: string): GenerationRecord[] {
    return this.store.listGenerations(conversationId, clientId);
  }

  // ---- Validation & request preparation ------------------------------------

  private validateCreateBody(clientId: string, body: CreateGenerationBody): {
    prompt: string;
    task: "text-to-image" | "image-edit";
    model: ModelSpec;
    settings: GenerationSettings;
    conversationId: string | null;
    recordReference: GenerationReference | null;
    referenceUrl?: string;
  } {
    if (!body || typeof body !== "object") throw badRequest("Request body must be JSON.");

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) throw badRequest("Write a prompt before generating.");
    if (prompt.length > MAX_PROMPT_LENGTH) {
      throw badRequest(`Prompts are limited to ${MAX_PROMPT_LENGTH} characters.`);
    }

    const requestedMode = body.mode;
    if (!["image", "video", "edit", "auto"].includes(requestedMode ?? "")) {
      throw badRequest("Mode must be image, edit, or auto.");
    }
    if (requestedMode === "video") {
      throw badRequest(
        "Video generation is not part of this build. The enabled models only produce still images.",
        "VIDEO_DISABLED",
      );
    }

    let conversationId: string | null =
      typeof body.conversationId === "string" && body.conversationId.trim() ? body.conversationId.trim() : null;
    if (conversationId) this.getConversation(clientId, conversationId);

    // ---- Reference resolution ------------------------------------------------
    let recordReference: GenerationReference | null = null;
    let referenceUrl: string | undefined;
    let referenceCreation: CreationRecord | undefined;

    if (body.reference) {
      if (body.reference.type === "upload") {
        const remoteUrl = typeof body.reference.url === "string" ? body.reference.url.trim() : "";
        if (!isFalMediaUrl(remoteUrl)) {
          throw badRequest("Reference uploads must first be sent to POST /api/uploads.");
        }
        let previewUrl: string | undefined;
        if (typeof body.reference.previewUrl === "string" && body.reference.previewUrl.startsWith("/media/")) {
          const filename = body.reference.previewUrl.slice("/media/".length);
          if (isSafeMediaFilename(filename)) previewUrl = `/media/${filename}`;
        }
        recordReference = { type: "upload", remoteUrl, previewUrl };
        referenceUrl = remoteUrl;
      } else if (body.reference.type === "creation") {
        const creation = this.store.getCreation(String(body.reference.creationId ?? ""), clientId);
        if (!creation) {
          throw new FalServiceError("The selected creation was not found.", 404, "CREATION_NOT_FOUND");
        }
        if (creation.mediaType !== "image") {
          throw badRequest("Only image creations can be used as a reference.");
        }
        referenceCreation = creation;
        referenceUrl = creation.remoteUrl;
        recordReference = {
          type: "creation",
          creationId: creation.id,
          artifactId: creation.artifactId,
          previewUrl: creation.url,
        };
      } else {
        throw badRequest("Reference must be an uploaded image or an existing image creation.");
      }
    }

    // Editing a saved creation continues the conversation that produced it unless told otherwise.
    if (referenceCreation && !conversationId) {
      conversationId = referenceCreation.conversationId;
    }

    // ---- Mode, task, settings ------------------------------------------------
    let task: "text-to-image" | "image-edit";
    let settings: GenerationSettings;

    if (requestedMode === "auto") {
      if (!conversationId) {
        throw badRequest("A follow-up needs an existing conversation.");
      }
      const previous = this.store.listGenerations(conversationId, clientId).at(-1);
      settings = normalizeSettings(body.settings, previous?.settings);
      // Follow-ups reuse the most recent image in the conversation as an edit reference,
      // because direct model calls have no conversation memory of their own.
      if (!referenceUrl) {
        const lastImage = this.store
          .listCreations(clientId)
          .filter((creation) => creation.conversationId === conversationId && creation.mediaType === "image")
          .at(-1);
        if (lastImage) {
          referenceUrl = lastImage.remoteUrl;
          recordReference = {
            type: "creation",
            creationId: lastImage.id,
            artifactId: lastImage.artifactId,
            previewUrl: lastImage.url,
          };
        }
      }
      task = referenceUrl ? "image-edit" : "text-to-image";
    } else {
      if (requestedMode === "edit") {
        task = "image-edit";
      } else {
        const requestedTask: unknown = body.task;
        if (requestedTask !== undefined && !isTask(requestedTask)) {
          throw badRequest("Unknown generation task.");
        }
        if (isTask(requestedTask) && isVideoTask(requestedTask)) {
          throw badRequest(
            "Video generation is not part of this build. The enabled models only produce still images.",
            "VIDEO_DISABLED",
          );
        }
        task = requestedTask === "image-edit" ? "image-edit" : "text-to-image";
      }
      settings = normalizeSettings(body.settings);
    }

    if (task === "image-edit" && !referenceUrl) {
      throw badRequest("Upload an image or choose one of your image creations to edit.");
    }
    if (task === "text-to-image") {
      // Text-only tasks do not need the reference; discard it so it is never sent accidentally.
      recordReference = null;
      referenceUrl = undefined;
    }

    const model = resolveModel(body.modelId ?? body.modelLabel, task);

    return {
      prompt,
      task,
      model,
      settings,
      conversationId,
      recordReference,
      referenceUrl,
    };
  }

  // ---- Queue state & results ------------------------------------------------

  private applyQueueState(
    generation: GenerationRecord,
    state: QueueState,
    queuePosition?: number,
    logs?: string[],
  ): void {
    const label = generation.modelLabel;
    const operationStatus: AgentOperationView["status"] =
      state === "COMPLETED"
        ? "completed"
        : state === "FAILED"
          ? "failed"
          : state === "CANCELLED"
            ? "cancelled"
            : state === "IN_QUEUE"
              ? "queued"
              : "in_progress";

    generation.operations = [
      {
        id: generation.modelId ?? label,
        kind: "model",
        name: label,
        status: operationStatus,
        error: state === "FAILED" ? generation.error : null,
        progress:
          state === "IN_QUEUE" && queuePosition !== undefined
            ? { completed: 0, message: `Queue position ${queuePosition}` }
            : undefined,
      },
    ];

    if (state === "IN_QUEUE") {
      generation.status = "queued";
      generation.phase = "queued";
      generation.activities = [
        {
          id: "queue",
          label: queuePosition ? `Queued on ${label} · position ${queuePosition}` : `Queued on ${label}`,
          kind: "tool",
          status: "running",
        },
      ];
      return;
    }
    if (state === "IN_PROGRESS") {
      generation.status = "in_progress";
      generation.phase = "rendering";
      generation.activities = [
        { id: "queue", label: `Sent to ${label}`, kind: "tool", status: "completed" },
        { id: "render", label: `Rendering with ${label}`, kind: "tool", status: "running" },
      ];
      return;
    }
    if (state === "COMPLETED") {
      generation.status = "completed";
      generation.phase = "completed";
      generation.error = null;
      generation.activities = [
        { id: "queue", label: `Sent to ${label}`, kind: "tool", status: "completed" },
        { id: "render", label: `Rendered with ${label}`, kind: "tool", status: "completed" },
      ];
      if (!generation.completedAt) generation.completedAt = nowIso();
      return;
    }
    if (state === "CANCELLED") {
      generation.status = "cancelled";
      generation.phase = "cancelled";
      generation.error = null;
      generation.activities = [
        { id: "queue", label: `Cancelled on ${label}`, kind: "tool", status: "completed" },
      ];
      if (!generation.completedAt) generation.completedAt = nowIso();
      return;
    }

    generation.status = "failed";
    generation.phase = "failed";
    generation.error = generation.error ?? logs?.at(-1) ?? "fal reported that the request failed.";
    generation.activities = [
      { id: "queue", label: `Failed on ${label}`, kind: "tool", status: "completed" },
    ];
    if (!generation.completedAt) generation.completedAt = nowIso();
  }

  private async completeFromQueue(generation: GenerationRecord): Promise<void> {
    const result = await getQueueResult(generation.queue!.responseUrl, generation.responseId as string);
    generation.artifacts = await Promise.all(result.artifacts.map((artifact) => this.mirrorArtifact(artifact)));
    this.applyQueueState(generation, "COMPLETED");
    generation.text = "";
    generation.completedAt = generation.completedAt ?? nowIso();
    this.saveCreations(generation);
  }

  private async mirrorArtifact(artifact: MediaArtifact): Promise<MediaArtifact> {
    if (!artifact.primaryUrl) return { ...artifact, files: artifact.files.map((file) => ({ ...file })) };

    const mirrored = await mirrorRemoteMedia(artifact.primaryUrl, artifact.mediaType, artifact.primaryMimeType);
    const localUrl = mirrored?.localUrl;
    const localMime = mirrored?.mimeType ?? artifact.primaryMimeType;

    const files = artifact.files.map((file) => {
      if (file.url === artifact.primaryUrl && localUrl) return { ...file, localUrl };
      return { ...file };
    });

    return {
      ...artifact,
      files,
      displayUrl: localUrl ?? artifact.primaryUrl,
      primaryMimeType: localMime ?? artifact.primaryMimeType,
    };
  }

  private saveCreations(generation: GenerationRecord): void {
    for (const artifact of generation.artifacts) {
      const mediaType = artifact.mediaType;
      if (mediaType !== "image") continue;
      const displayUrl = artifact.displayUrl ?? artifact.primaryUrl;
      const remoteUrl = artifact.primaryUrl;
      if (!displayUrl || !remoteUrl) continue;
      if (this.store.hasCreationForArtifact(generation.id, artifact.id)) continue;

      const mimeType = artifact.primaryMimeType ?? "image/png";
      const isLocal = displayUrl.startsWith("/media/");
      const creation: CreationRecord = {
        id: randomUUID(),
        clientId: generation.clientId,
        conversationId: generation.conversationId,
        generationId: generation.id,
        artifactId: artifact.id,
        prompt: generation.prompt,
        title: makeTitle(generation.prompt, 58),
        mode: generation.mode,
        task: generation.task,
        modelId: generation.modelId,
        mediaType,
        url: displayUrl,
        remoteUrl,
        downloadUrl: isLocal ? `${displayUrl}?download=1` : remoteUrl,
        mimeType,
        aspectRatio: generation.settings.aspectRatio,
        modelLabel: generation.modelLabel,
        createdAt: generation.createdAt,
      };
      this.store.saveCreation(creation);
    }
  }

  private syncConversation(generation: GenerationRecord, timestamp: string): ConversationRecord | null {
    const conversation = this.store.getConversation(generation.conversationId, generation.clientId);
    if (!conversation) return null;
    conversation.updatedAt = timestamp;
    conversation.lastGenerationId = generation.id;
    conversation.lastStatus = generation.status;
    if (!conversation.modes.includes(generation.mode)) conversation.modes.push(generation.mode);
    const cover = this.store
      .listCreations(generation.clientId)
      .find((creation) => creation.generationId === generation.id)?.url;
    if (cover) conversation.coverUrl = cover;
    this.store.saveConversation(conversation);
    return conversation;
  }

  private requireGeneration(clientId: string, generationId: string): GenerationRecord {
    const generation = this.store.getGeneration(generationId, clientId);
    if (!generation) {
      throw new FalServiceError("Generation not found for this browser session.", 404, "GENERATION_NOT_FOUND");
    }
    return generation;
  }
}

/** Exposed for unit tests and for showing operation state in logs. */
export function summarizeOperations(operations: AgentOperationView[]): string {
  return operations.map((operation) => `${operation.name}:${operation.status}`).join(", ");
}

/** Re-exported so tests and routes can reference the activity shape without importing types twice. */
export type { AgentActivityView };

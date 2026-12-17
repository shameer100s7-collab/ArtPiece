import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, HelpCircle, Info, Menu, Sparkles, X, XCircle } from "lucide-react";
import { CreationsView } from "./components/CreationsView";
import { HelpModal } from "./components/HelpModal";
import { HomeView } from "./components/HomeView";
import { Lightbox } from "./components/Lightbox";
import { ModelsView } from "./components/ModelsView";
import { Sidebar } from "./components/Sidebar";
import { ToolRunnerModal, type ToolRunPayload } from "./components/ToolRunnerModal";
import { Logo } from "./components/ui";
import { WorkspaceView } from "./components/WorkspaceView";
import type { FollowUpPayload } from "./components/FollowUpComposer";
import {
  ASPECT_OPTIONS,
  AUTO_MODEL,
  DEFAULT_MODEL,
  MODE_CONFIG,
  modelForTask,
  taskNeedsReference,
  type CatalogModel,
  type FeaturedTool,
  type ModelTask,
  type TemplateItem,
  type ToolPreset,
} from "./data/catalog";
import { api, ApiError, downloadMedia, resolveMediaUrl, type GenerationResult } from "./lib/api";
import {
  downloadFilename,
  errorMessage,
  promptSnippet,
} from "./lib/utils";
import type {
  AspectRatio,
  ComposerState,
  ConversationRecord,
  CreationRecord,
  GenerationMode,
  GenerationRecord,
  GenerationSettings,
  GenerationStatus,
  GenerationTask,
  HealthStatus,
  LightboxState,
  MediaArtifact,
  NotificationItem,
  ReferenceDraft,
  ToastItem,
  View,
  WorkState,
} from "./types";

const LAST_CONVERSATION_KEY = "artpiece.lastConversation";
const TERMINAL_STATUSES: ReadonlySet<GenerationStatus> = new Set([
  "completed",
  "incomplete",
  "failed",
  "cancelled",
]);

const EMPTY_WORK: WorkState = {
  conversationId: null,
  title: "",
  generations: [],
  selectedGenerationId: null,
  loading: false,
  loadError: null,
};

type HomePhase = "idle" | "uploading" | "starting";
type CreationsTab = "creations" | "history";

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

function defaultComposer(): ComposerState {
  const config = MODE_CONFIG.image;
  return {
    mode: "image",
    task: config.defaultTask,
    model: DEFAULT_MODEL["text-to-image"],
    aspectRatio: "16:9",
    resolution: config.defaultResolution,
    prompt: "",
    reference: null,
  };
}

function isActiveStatus(status: GenerationStatus): boolean {
  return status === "queued" || status === "in_progress";
}

function isTerminalStatus(status: GenerationStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

function sortConversations(list: ConversationRecord[]): ConversationRecord[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function validAspect(value: string): AspectRatio {
  return ASPECT_OPTIONS.some((option) => option.value === value)
    ? (value as AspectRatio)
    : "16:9";
}

function imageSafeResolution(resolution: string): "1080p" | "2K" | "4K" {
  if (resolution === "2K" || resolution === "4K") return resolution;
  return "1080p";
}

function readLastConversation(): string | null {
  try {
    return window.localStorage.getItem(LAST_CONVERSATION_KEY);
  } catch {
    return null;
  }
}

function writeLastConversation(conversationId: string | null): void {
  try {
    if (conversationId) window.localStorage.setItem(LAST_CONVERSATION_KEY, conversationId);
    else window.localStorage.removeItem(LAST_CONVERSATION_KEY);
  } catch {
    // Storage can be unavailable in private mode; resume is a convenience only.
  }
}

export default function App() {
  // ---- Navigation & UI state ------------------------------------------------
  const [view, setView] = useState<View>("home");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [creationsTab, setCreationsTab] = useState<CreationsTab>("creations");
  const [helpOpen, setHelpOpen] = useState(false);
  const [toolPreset, setToolPreset] = useState<ToolPreset | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // ---- Server state ---------------------------------------------------------
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [creations, setCreations] = useState<CreationRecord[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);

  // ---- Home composer --------------------------------------------------------
  const [composer, setComposer] = useState<ComposerState>(defaultComposer);
  const [homePhase, setHomePhase] = useState<HomePhase>("idle");
  const [createError, setCreateError] = useState<string | null>(null);

  // ---- Workspace ------------------------------------------------------------
  const [work, setWork] = useState<WorkState>({ ...EMPTY_WORK });

  // ---- Refs -----------------------------------------------------------------
  const workRef = useRef(work);
  const composerRef = useRef(composer);
  const creationsRef = useRef(creations);
  const loadTokenRef = useRef(0);
  const homeSubmitTokenRef = useRef(0);
  const terminalNotifiedRef = useRef<Set<string>>(new Set());
  const pollFailuresRef = useRef<Record<string, number>>({});

  useEffect(() => {
    workRef.current = work;
  }, [work]);
  useEffect(() => {
    composerRef.current = composer;
  }, [composer]);
  useEffect(() => {
    creationsRef.current = creations;
  }, [creations]);

  // ---- Toasts & notifications ----------------------------------------------
  const pushToast = useCallback((tone: ToastItem["tone"], title: string, description?: string) => {
    const id = newId();
    setToasts((current) => [...current, { id, tone, title, description }].slice(-4));
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 5600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushNotification = useCallback(
    (tone: NotificationItem["tone"], title: string, body: string) => {
      const notification: NotificationItem = {
        id: newId(),
        title,
        body,
        tone,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((current) => [notification, ...current].slice(0, 24));
    },
    [],
  );

  // ---- Inventory helpers ----------------------------------------------------
  const upsertConversation = useCallback((conversation: ConversationRecord) => {
    setConversations((current) =>
      sortConversations([
        conversation,
        ...current.filter((item) => item.id !== conversation.id),
      ]),
    );
  }, []);

  const refreshCreations = useCallback(async (): Promise<CreationRecord[] | null> => {
    try {
      const result = await api.listCreations();
      setCreations(result.creations);
      return result.creations;
    } catch {
      return null;
    }
  }, []);

  const refreshConversations = useCallback(async (): Promise<ConversationRecord[] | null> => {
    try {
      const result = await api.listConversations();
      setConversations(sortConversations(result.conversations));
      return result.conversations;
    } catch {
      return null;
    }
  }, []);

  const disabledReason = useMemo(() => {
    if (healthFailed) {
      return "The ArtPiece API is offline. Start the backend server (port 8787) and retry the connection.";
    }
    if (health && !health.falConfigured) {
      return "fal API key not configured. Add FAL_KEY to server/.env, then restart the API to enable generation.";
    }
    return null;
  }, [health, healthFailed]);

  const announceTerminal = useCallback(
    (generation: GenerationRecord) => {
      if (!isTerminalStatus(generation.status)) return;
      if (terminalNotifiedRef.current.has(generation.id)) return;
      terminalNotifiedRef.current.add(generation.id);

      const media = generation.artifacts.filter(
        (artifact) =>
          (artifact.mediaType === "image" || artifact.mediaType === undefined) &&
          Boolean(artifact.displayUrl ?? artifact.primaryUrl),
      );
      const snippet = promptSnippet(generation.prompt || "Untitled request", 110);

      if (generation.status === "completed" && media.length > 0) {
        const title = generation.task === "image-edit" ? "Your edit is ready" : "Your image is ready";
        pushToast("success", title, promptSnippet(generation.prompt, 90));
        pushNotification("success", title, snippet);
      } else if (generation.status === "completed") {
        const detail = promptSnippet(generation.text || generation.prompt, 110);
        pushToast("info", "Generation finished", detail);
        pushNotification("info", "Generation finished", detail || snippet);
      } else if (generation.status === "failed") {
        const detail = generation.error ?? "The model could not finish this request.";
        pushToast("error", "Generation failed", detail);
        pushNotification("error", "Generation failed", promptSnippet(detail, 120));
      } else if (generation.status === "incomplete") {
        const detail =
          generation.error ?? "The model stopped before finishing, but kept what it produced.";
        pushToast("info", "Generation finished early", detail);
        pushNotification("info", "Generation finished early", promptSnippet(detail, 120));
      }

      void refreshCreations();
      void refreshConversations();
    },
    [pushToast, pushNotification, refreshCreations, refreshConversations],
  );

  // ---- Conversations --------------------------------------------------------
  const openConversation = useCallback(
    async (conversationId: string) => {
      const token = ++loadTokenRef.current;
      setView("workspace");
      setSidebarOpen(false);
      setWork({
        conversationId,
        title: "",
        generations: [],
        selectedGenerationId: null,
        loading: true,
        loadError: null,
      });
      writeLastConversation(conversationId);
      window.scrollTo({ top: 0 });

      try {
        const result = await api.getConversation(conversationId);
        if (token !== loadTokenRef.current) return;
        const generations = [...result.generations].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt),
        );
        const last = generations[generations.length - 1] ?? null;
        setWork({
          conversationId,
          title: result.conversation.title,
          generations,
          selectedGenerationId: last?.id ?? null,
          loading: false,
          loadError: null,
        });
        upsertConversation(result.conversation);
      } catch (error) {
        if (token !== loadTokenRef.current) return;
        setWork({
          conversationId,
          title: "",
          generations: [],
          selectedGenerationId: null,
          loading: false,
          loadError: errorMessage(error),
        });
      }
    },
    [upsertConversation],
  );

  // ---- Boot: health, inventory, and resume an in-progress conversation -----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [healthResult, conversationResult, creationResult] = await Promise.allSettled([
        api.health(),
        api.listConversations(),
        api.listCreations(),
      ]);
      if (cancelled) return;

      if (healthResult.status === "fulfilled") {
        setHealth(healthResult.value);
        setHealthFailed(false);
      } else {
        setHealthFailed(true);
      }

      let loadedConversations: ConversationRecord[] = [];
      if (conversationResult.status === "fulfilled") {
        loadedConversations = sortConversations(conversationResult.value.conversations);
        setConversations(loadedConversations);
      }
      if (creationResult.status === "fulfilled") {
        setCreations(creationResult.value.creations);
      }
      setInventoryLoading(false);

      // If the tab was reloaded while a generation was still running, reopen it automatically.
      const lastId = readLastConversation();
      if (!lastId) return;
      const conversation = loadedConversations.find((item) => item.id === lastId);
      if (
        conversation &&
        (conversation.lastStatus === "queued" ||
          conversation.lastStatus === "in_progress" ||
          conversation.lastStatus === "waiting_for_input")
      ) {
        void openConversation(conversation.id);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once on mount. openConversation is stable (useCallback with stable deps).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Polling loop for active generations ----------------------------------
  // Runs whenever the tracked conversation has a queued / in-progress generation,
  // even while the user is browsing another view, so notifications still arrive.
  const activeKey = work.generations
    .filter((generation) => isActiveStatus(generation.status))
    .map((generation) => `${generation.id}:${generation.status}`)
    .join(",");

  useEffect(() => {
    const conversationId = work.conversationId;
    if (!conversationId || !activeKey) return;

    let cancelled = false;
    let timer: number | undefined;
    const initialIds = activeKey.split(",").map((part) => part.split(":")[0]);

    const poll = async () => {
      if (cancelled) return;
      const ids = initialIds.filter((id) => {
        const generation = workRef.current.generations.find((item) => item.id === id);
        return generation ? isActiveStatus(generation.status) : false;
      });
      if (ids.length === 0) return;

      const results = await Promise.allSettled(ids.map((id) => api.getGeneration(id)));
      if (cancelled) return;

      let anyFailure = false;
      results.forEach((result, index) => {
        const id = ids[index];
        if (result.status === "rejected") {
          const reason = result.reason;
          // A missing generation / bad request will never resolve by retrying.
          if (reason instanceof ApiError && [400, 404, 410].includes(reason.status)) {
            const previous = workRef.current.generations.find((item) => item.id === id);
            if (previous) {
              const timestamp = new Date().toISOString();
              const failed: GenerationRecord = {
                ...previous,
                status: "failed",
                phase: "failed",
                error: `This generation could not be resumed: ${reason.message}`,
                completedAt: timestamp,
                updatedAt: timestamp,
              };
              setWork((current) => {
                if (current.conversationId !== conversationId) return current;
                return {
                  ...current,
                  generations: current.generations.map((item) =>
                    item.id === id ? failed : item,
                  ),
                };
              });
              announceTerminal(failed);
            }
            return;
          }
          anyFailure = true;
          pollFailuresRef.current[id] = (pollFailuresRef.current[id] ?? 0) + 1;
          return;
        }

        pollFailuresRef.current[id] = 0;
        const { generation, conversation } = result.value;
        if (conversation) upsertConversation(conversation);
        const previous = workRef.current.generations.find((item) => item.id === id);
        const wasActive = previous ? isActiveStatus(previous.status) : false;

        setWork((current) => {
          if (current.conversationId !== conversationId) return current;
          const exists = current.generations.some((item) => item.id === generation.id);
          const generations = exists
            ? current.generations.map((item) => (item.id === generation.id ? generation : item))
            : [...current.generations, generation];
          return {
            ...current,
            title: conversation?.title ?? current.title,
            generations,
            selectedGenerationId: current.selectedGenerationId ?? generation.id,
          };
        });

        if (wasActive && isTerminalStatus(generation.status)) {
          announceTerminal(generation);
        }
      });

      if (!cancelled) {
        timer = window.setTimeout(poll, anyFailure ? 4500 : 2500);
      }
    };

    timer = window.setTimeout(poll, 1800);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [work.conversationId, activeKey, upsertConversation, announceTerminal]);

  // ---- Shared workspace update ---------------------------------------------
  const applyGenerationResult = (result: GenerationResult) => {
    const { generation, conversation } = result;
    if (conversation) upsertConversation(conversation);
    setWork((current) => {
      if (current.conversationId !== generation.conversationId) return current;
      const exists = current.generations.some((item) => item.id === generation.id);
      const generations = exists
        ? current.generations.map((item) => (item.id === generation.id ? generation : item))
        : [...current.generations, generation];
      return {
        ...current,
        title: conversation?.title ?? current.title,
        generations,
        selectedGenerationId: current.selectedGenerationId ?? generation.id,
      };
    });
  };

  /**
   * Open the workspace on a newly created generation. The POST response is shown
   * immediately, then the full conversation is fetched and merged so editing an
   * existing creation (which continues its conversation) shows prior turns.
   */
  async function enterCreatedGeneration(result: GenerationResult, selectedId: string) {
    loadTokenRef.current += 1;
    const generation = result.generation;
    const conversationId = generation.conversationId;
    const title = result.conversation?.title || promptSnippet(generation.prompt, 64);
    if (result.conversation) upsertConversation(result.conversation);

    setWork({
      conversationId,
      title,
      generations: [generation],
      selectedGenerationId: selectedId,
      loading: false,
      loadError: null,
    });
    setView("workspace");
    setSidebarOpen(false);
    writeLastConversation(conversationId);
    window.scrollTo({ top: 0 });

    try {
      const full = await api.getConversation(conversationId);
      setWork((current) => {
        if (current.conversationId !== conversationId) return current;
        const localById = new Map(current.generations.map((item) => [item.id, item]));
        const merged = full.generations.map((remote) => {
          const local = localById.get(remote.id);
          if (!local) return remote;
          if (local.updatedAt > remote.updatedAt) return local;
          if (
            local.updatedAt === remote.updatedAt &&
            isTerminalStatus(local.status) &&
            !isTerminalStatus(remote.status)
          ) {
            return local;
          }
          return remote;
        });
        for (const local of current.generations) {
          if (!merged.some((item) => item.id === local.id)) merged.push(local);
        }
        merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        return {
          ...current,
          title: full.conversation.title,
          generations: merged,
          selectedGenerationId: merged.some((item) => item.id === selectedId)
            ? selectedId
            : (merged[merged.length - 1]?.id ?? null),
          loading: false,
          loadError: null,
        };
      });
      upsertConversation(full.conversation);
    } catch {
      // Keep the seeded state from the POST response; polling still works.
    }
  }

  // ---- Home composer & creation --------------------------------------------
  const handleComposerChange = (patch: Partial<ComposerState>) => {
    setCreateError(null);
    setComposer((current) => ({ ...current, ...patch }));
  };

  async function handleHomeSubmit() {
    if (homePhase !== "idle") return;
    if (disabledReason) {
      setCreateError(disabledReason);
      return;
    }
    const snapshot = composerRef.current;
    const prompt = snapshot.prompt.trim();
    if (!prompt) {
      setCreateError("Write a prompt before generating.");
      return;
    }
    if (taskNeedsReference(snapshot.task) && !snapshot.reference) {
      setCreateError("Add a source image to edit.");
      return;
    }

    const token = ++homeSubmitTokenRef.current;
    setCreateError(null);

    try {
      let referencePayload:
        | { type: "upload"; url: string; previewUrl?: string }
        | { type: "creation"; creationId: string }
        | undefined;

      if (snapshot.reference) {
        if (snapshot.reference.kind === "file") {
          setHomePhase("uploading");
          const upload = await api.uploadReference(snapshot.reference.file);
          if (homeSubmitTokenRef.current !== token) return;
          referencePayload = {
            type: "upload",
            url: upload.url,
            previewUrl: upload.previewUrl,
          };
        } else {
          referencePayload = {
            type: "creation",
            creationId: snapshot.reference.creationId,
          };
        }
      }

      setHomePhase("starting");
      const settings: GenerationSettings = {
        aspectRatio: snapshot.aspectRatio,
        resolution: imageSafeResolution(snapshot.resolution),
      };

      const result = await api.createGeneration({
        prompt,
        mode: snapshot.mode,
        task: snapshot.task,
        modelId: snapshot.model,
        settings,
        reference: referencePayload,
      });

      // If the user started a different draft while the request was in flight,
      // don't steal focus — just record the conversation.
      if (homeSubmitTokenRef.current !== token) {
        if (result.conversation) upsertConversation(result.conversation);
        announceTerminal(result.generation);
        void refreshConversations();
        return;
      }

      const submittedDraft = snapshot.reference;
      setHomePhase("idle");
      if (submittedDraft?.kind === "file") URL.revokeObjectURL(submittedDraft.previewUrl);
      setComposer((current) => ({
        ...current,
        prompt: current.prompt === snapshot.prompt ? "" : current.prompt,
        reference: current.reference === submittedDraft ? null : current.reference,
      }));
      await enterCreatedGeneration(result, result.generation.id);
      announceTerminal(result.generation);
    } catch (error) {
      if (homeSubmitTokenRef.current !== token) return;
      setHomePhase("idle");
      const message = errorMessage(error);
      setCreateError(message);
      if (error instanceof ApiError && error.code === "FAL_KEY_MISSING") {
        setHealth((current) => (current ? { ...current, falConfigured: false } : current));
      }
    }
  }

  // ---- Drafts: models, templates, tools, creation references ---------------
  function goHomeWithDraft(patch: Partial<ComposerState>) {
    loadTokenRef.current += 1;
    homeSubmitTokenRef.current += 1;

    if (patch.reference !== undefined) {
      const existing = composerRef.current.reference;
      const replacingFile =
        patch.reference?.kind === "file" &&
        existing?.kind === "file" &&
        patch.reference.previewUrl === existing.previewUrl;
      if (existing?.kind === "file" && !replacingFile) {
        URL.revokeObjectURL(existing.previewUrl);
      }
    }

    setComposer((current) => ({ ...current, ...patch }));
    setWork({ ...EMPTY_WORK });
    setHomePhase("idle");
    setCreateError(null);
    setView("home");
    setSidebarOpen(false);
    writeLastConversation(null);
    window.scrollTo({ top: 0 });

    // Focus the composer once the home view has rendered. Only scroll when the
    // composer isn't already comfortably in view (e.g. small / mobile screens),
    // so the hero headline stays intact on desktop.
    window.setTimeout(() => {
      const composerEl = document.getElementById("hero-composer");
      const rect = composerEl?.getBoundingClientRect();
      if (composerEl && rect && (rect.bottom > window.innerHeight - 16 || rect.top < 12)) {
        composerEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      const textarea = document.getElementById("prompt-textarea") as HTMLTextAreaElement | null;
      textarea?.focus({ preventScroll: true });
    }, 180);
  }

  function startNewCreation() {
    loadTokenRef.current += 1;
    homeSubmitTokenRef.current += 1;
    const existing = composerRef.current.reference;
    if (existing?.kind === "file") URL.revokeObjectURL(existing.previewUrl);
    // "Create" / the ArtPiece logo always starts a clean image draft, even if the
    // previous session ended in edit mode.
    setComposer((current) => ({
      ...defaultComposer(),
      aspectRatio: current.aspectRatio,
      resolution: imageSafeResolution(current.resolution),
    }));
    setWork({ ...EMPTY_WORK });
    setHomePhase("idle");
    setCreateError(null);
    setView("home");
    setSidebarOpen(false);
    writeLastConversation(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openModeFromNav(mode: GenerationMode) {
    const config = MODE_CONFIG[mode];
    const task: ModelTask = config.defaultTask === "image-edit" ? "image-edit" : "text-to-image";
    goHomeWithDraft({
      mode,
      task: config.defaultTask,
      model: DEFAULT_MODEL[task],
      resolution: config.defaultResolution,
      reference: null,
    });
  }

  function handleTryModel(model: CatalogModel) {
    const mode = model.mode;
    const config = MODE_CONFIG[mode];
    const isAuto = model.id === AUTO_MODEL;
    const task: ModelTask = mode === "edit" ? "image-edit" : "text-to-image";
    goHomeWithDraft({
      mode,
      task,
      model: isAuto ? AUTO_MODEL : model.id,
      resolution: config.defaultResolution,
      reference: null,
    });
    pushToast(
      "info",
      isAuto ? "Auto mode selected" : `${model.name} selected`,
      isAuto
        ? "Auto uses FLUX.1 Schnell for new images and Nano Banana 2.1 Edit for edits."
        : `Your prompt will be sent directly to ${model.id} through fal.`,
    );
  }

  function handleUseTemplate(template: TemplateItem) {
    const config = MODE_CONFIG[template.mode];
    const modelTask: ModelTask = template.task === "image-edit" ? "image-edit" : "text-to-image";
    goHomeWithDraft({
      mode: template.mode,
      task: template.task,
      model: DEFAULT_MODEL[modelTask],
      prompt: template.prompt,
      aspectRatio: template.aspectRatio,
      resolution: template.resolution ?? config.defaultResolution,
      reference: null,
    });
    pushToast("info", "Template loaded", `${template.title} — tweak the prompt or settings, then generate.`);
  }

  function handleOpenTool(preset: ToolPreset) {
    setToolPreset(preset);
  }

  function handleOpenFeatured(tool: FeaturedTool) {
    setToolPreset(tool.preset);
  }

  async function handleRunTool(payload: ToolRunPayload) {
    if (disabledReason) throw new Error(disabledReason);
    const { preset, prompt, settings, source } = payload;
    let reference:
      | { type: "upload"; url: string; previewUrl?: string }
      | { type: "creation"; creationId: string }
      | undefined;

    if (preset.needsReference) {
      if (!source) throw new Error("Add a source image first.");
      if (source.kind === "upload") {
        const upload = await api.uploadReference(source.file);
        reference = { type: "upload", url: upload.url, previewUrl: upload.previewUrl };
      } else {
        reference = { type: "creation", creationId: source.creationId };
      }
    }

    const modelTask: ModelTask = preset.task === "image-edit" ? "image-edit" : "text-to-image";
    const result = await api.createGeneration({
      prompt,
      mode: preset.mode,
      task: preset.task,
      modelId: DEFAULT_MODEL[modelTask],
      settings,
      reference,
    });

    setToolPreset(null);
    await enterCreatedGeneration(result, result.generation.id);
    announceTerminal(result.generation);
  }

  // ---- Follow-ups, answers, cancel, retry -----------------------------------
  async function handleFollowUp(payload: FollowUpPayload) {
    const conversationId = workRef.current.conversationId;
    if (!conversationId) throw new Error("Open a conversation before sending a follow-up.");
    if (disabledReason) throw new Error(disabledReason);

    let reference:
      | { type: "upload"; url: string; previewUrl?: string }
      | { type: "creation"; creationId: string }
      | undefined;
    let previewToRevoke: string | null = null;

    if (payload.reference) {
      if (payload.reference.kind === "file") {
        const upload = await api.uploadReference(payload.reference.file);
        reference = { type: "upload", url: upload.url, previewUrl: upload.previewUrl };
        previewToRevoke = payload.reference.previewUrl;
      } else {
        reference = { type: "creation", creationId: payload.reference.creationId };
      }
    }

    let task: GenerationTask;
    let settings: GenerationSettings | undefined;
    if (payload.mode === "auto") {
      task = "followup";
    } else if (payload.mode === "image") {
      task = reference ? "image-edit" : "text-to-image";
      settings = payload.settings;
    } else {
      task = "image-edit";
      settings = payload.settings;
    }

    const result = await api.createGeneration({
      conversationId,
      prompt: payload.prompt,
      mode: payload.mode,
      task,
      settings,
      reference,
    });

    if (previewToRevoke) URL.revokeObjectURL(previewToRevoke);

    const generation = result.generation;
    if (result.conversation) upsertConversation(result.conversation);
    setWork((current) => {
      if (current.conversationId !== conversationId) return current;
      const exists = current.generations.some((item) => item.id === generation.id);
      const generations = exists
        ? current.generations.map((item) => (item.id === generation.id ? generation : item))
        : [...current.generations, generation];
      return {
        ...current,
        title: result.conversation?.title ?? current.title,
        generations,
        selectedGenerationId: generation.id,
      };
    });
    announceTerminal(generation);
  }

  async function handleCancel(generationId: string) {
    try {
      const result = await api.cancelGeneration(generationId);
      applyGenerationResult(result);
      announceTerminal(result.generation);
    } catch (error) {
      const message = errorMessage(error);
      pushToast("error", "Couldn't cancel generation", message);
      throw new Error(message);
    }
  }

  function handleSelectGeneration(generationId: string) {
    setWork((current) => ({ ...current, selectedGenerationId: generationId }));
  }

  function handleRetryGeneration(generation: GenerationRecord) {
    if (generation.task === "followup") {
      pushToast(
        "info",
        "Try again in the conversation",
        "Edit your message in the conversation composer and send it again.",
      );
      const input = document.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Follow-up message"]',
      );
      input?.focus();
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    let referenceDraft: ReferenceDraft | null = null;
    let reattachNote = false;

    const sourceReference = generation.reference;
    if (sourceReference?.type === "creation") {
      const source = creationsRef.current.find(
        (creation) => creation.id === sourceReference.creationId,
      );
      if (source) {
        referenceDraft = {
          kind: "creation",
          creationId: source.id,
          previewUrl: source.url,
          title: source.title,
        };
      }
    } else if (sourceReference?.type === "upload") {
      reattachNote = true;
    }

    const retryTask: GenerationTask =
      generation.task === "image-edit" ? "image-edit" : "text-to-image";
    goHomeWithDraft({
      mode: generation.mode,
      task: retryTask,
      model: modelForTask(retryTask, generation.modelId ?? null),
      prompt: generation.prompt,
      aspectRatio: validAspect(generation.settings.aspectRatio),
      resolution: imageSafeResolution(generation.settings.resolution),
      reference: referenceDraft,
    });

    if (reattachNote) {
      pushToast(
        "info",
        "Re-attach your source image",
        "Your previous upload isn't kept as an editable draft — add it again to retry this request.",
      );
    }
  }

  function handleRetryLoad() {
    if (work.conversationId) void openConversation(work.conversationId);
    else startNewCreation();
  }

  // ---- Creations: reuse, edit, download -------------------------------------
  function handleUseCreation(creation: CreationRecord, _target: "edit" = "edit") {
    const aspectRatio = validAspect(creation.aspectRatio);
    const reference: ReferenceDraft = {
      kind: "creation",
      creationId: creation.id,
      previewUrl: creation.url,
      title: creation.title,
    };

    goHomeWithDraft({
      mode: "edit",
      task: "image-edit",
      model: DEFAULT_MODEL["image-edit"],
      prompt:
        "Refine this image: keep the subject and composition intact, add richer cinematic lighting and more vivid, natural detail.",
      aspectRatio,
      resolution: "2K",
      reference,
    });
    pushToast("info", "Editing your creation", "Adjust the instruction, then generate the new version.");
  }

  async function handleUseArtifactAsReference(
    generation: GenerationRecord,
    artifact: MediaArtifact,
  ) {
    let creation = creationsRef.current.find(
      (item) => item.generationId === generation.id && item.artifactId === artifact.id,
    );
    if (!creation) {
      const fresh = await refreshCreations();
      creation = fresh?.find(
        (item) => item.generationId === generation.id && item.artifactId === artifact.id,
      );
    }
    if (!creation) {
      pushToast(
        "error",
        "Couldn't prepare that reference",
        "This result hasn't finished saving yet. Try again in a moment.",
      );
      return;
    }
    handleUseCreation(creation, "edit");
  }

  function handleReusePrompt(creation: CreationRecord) {
    const config = MODE_CONFIG[creation.mode];
    const modelTask: ModelTask =
      creation.task === "image-edit" || creation.mode === "edit" ? "image-edit" : "text-to-image";
    goHomeWithDraft({
      mode: modelTask === "image-edit" ? "edit" : "image",
      task: modelTask,
      model: modelForTask(modelTask, creation.modelId ?? null),
      prompt: creation.prompt,
      aspectRatio: validAspect(creation.aspectRatio),
      resolution: config.defaultResolution,
      reference: null,
    });
    pushToast("info", "Prompt loaded", "Tweak it or generate a fresh take.");
  }

  // ---- Gallery, lightbox, downloads -----------------------------------------
  function handleOpenLightboxArtifact(generation: GenerationRecord, artifact: MediaArtifact) {
    const display = artifact.displayUrl ?? artifact.primaryUrl;
    if (!display) return;
    setLightbox({
      url: resolveMediaUrl(display),
      title: promptSnippet(generation.prompt, 90),
      downloadUrl: resolveMediaUrl(display),
      downloadName: downloadFilename(generation.prompt, artifact.primaryMimeType, "png"),
      mediaType: "image",
    });
  }

  function handleOpenLightboxCreation(creation: CreationRecord) {
    setLightbox({
      url: resolveMediaUrl(creation.url),
      title: creation.title,
      downloadUrl: resolveMediaUrl(creation.downloadUrl),
      downloadName: downloadFilename(creation.prompt, creation.mimeType, "png"),
      mediaType: "image",
    });
  }

  function handleDownloadArtifact(generation: GenerationRecord, artifact: MediaArtifact) {
    const display = artifact.displayUrl ?? artifact.primaryUrl;
    if (!display) return;
    const filename = downloadFilename(generation.prompt, artifact.primaryMimeType, "png");
    void downloadMedia(resolveMediaUrl(display), filename);
    pushToast("success", "Download started", filename);
  }

  function handleDownloadCreation(creation: CreationRecord) {
    const filename = downloadFilename(creation.prompt, creation.mimeType, "png");
    void downloadMedia(resolveMediaUrl(creation.downloadUrl), filename);
    pushToast("success", "Download started", filename);
  }

  // ---- Navigation -----------------------------------------------------------
  function openCreations(tab: CreationsTab = "creations") {
    setCreationsTab(tab);
    setView("creations");
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
    void refreshCreations();
    void refreshConversations();
  }

  function openModels() {
    setView("models");
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }

  function handleNavigate(next: View) {
    if (next === "home") startNewCreation();
    else if (next === "creations") openCreations("creations");
    else if (next === "models") openModels();
    else if (next === "workspace" && work.conversationId) {
      setView("workspace");
      setSidebarOpen(false);
    }
  }

  async function handleRefreshLibrary() {
    setInventoryLoading(true);
    const [conversationResult, creationResult] = await Promise.allSettled([
      api.listConversations(),
      api.listCreations(),
    ]);
    if (conversationResult.status === "fulfilled") {
      setConversations(sortConversations(conversationResult.value.conversations));
    }
    if (creationResult.status === "fulfilled") {
      setCreations(creationResult.value.creations);
    }
    setInventoryLoading(false);
    if (conversationResult.status === "rejected" || creationResult.status === "rejected") {
      pushToast("error", "Couldn't refresh your library", "The ArtPiece API didn't respond. Try again shortly.");
    }
  }

  async function retryConnection() {
    const [healthResult, conversationResult, creationResult] = await Promise.allSettled([
      api.health(),
      api.listConversations(),
      api.listCreations(),
    ]);
    if (healthResult.status === "fulfilled") {
      setHealth(healthResult.value);
      setHealthFailed(false);
      pushToast(
        "success",
        "Connected to the ArtPiece API",
        healthResult.value.falConfigured
          ? "fal is configured with access to the six image models."
          : "The API is online, but FAL_KEY isn't configured yet.",
      );
    } else {
      setHealthFailed(true);
      pushToast(
        "error",
        "Still can't reach the API",
        "Make sure the backend is running on port 8787, then try again.",
      );
    }
    if (conversationResult.status === "fulfilled") {
      setConversations(sortConversations(conversationResult.value.conversations));
    }
    if (creationResult.status === "fulfilled") {
      setCreations(creationResult.value.creations);
    }
  }

  function markNotificationsRead() {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
  }

  // ---- Render ---------------------------------------------------------------
  const loadingLabel =
    homePhase === "uploading" ? "Uploading…" : homePhase === "starting" ? "Starting…" : null;

  return (
    <div className="min-h-screen">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        view={view}
        health={health}
        healthFailed={healthFailed}
        conversationCount={conversations.length}
        creationCount={creations.length}
        historyActive={creationsTab === "history"}
        onNavigate={handleNavigate}
        onCreate={startNewCreation}
        onOpenMode={openModeFromNav}
        onOpenTool={handleOpenTool}
        onSelectModel={handleTryModel}
        onOpenHistory={() => openCreations("history")}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <div className="app-main">
        {/* Mobile top bar */}
        <div className="mobile-topbar">
          <button
            type="button"
            aria-label="Open navigation"
            className="icon-btn"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-4 w-4" />
          </button>
          <button type="button" onClick={startNewCreation} aria-label="ArtPiece home" className="rounded-xl">
            <Logo />
          </button>
          <div className="flex items-center gap-2">
            <span
              className="pill border border-white/[0.08] bg-white/[0.04] text-white/60"
              title="Credits are illustrative only. Actual usage is billed by fal."
            >
              <Sparkles className="h-2.5 w-2.5 text-[#ff86bb]" />
              60 cr
            </span>
            <button
              type="button"
              aria-label="Help"
              className="icon-btn icon-btn-sm"
              onClick={() => setHelpOpen(true)}
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {view === "home" && (
          <HomeView
            composer={composer}
            onComposerChange={handleComposerChange}
            onSubmit={handleHomeSubmit}
            loading={homePhase !== "idle"}
            loadingLabel={loadingLabel}
            createError={createError}
            disabledReason={disabledReason}
            health={health}
            healthFailed={healthFailed}
            onRetryHealth={retryConnection}
            onOpenHelp={() => setHelpOpen(true)}
            notifications={notifications}
            onMarkNotificationsRead={markNotificationsRead}
            onTryModel={handleTryModel}
            onViewAllModels={openModels}
            onOpenTool={handleOpenTool}
            onUseTemplate={handleUseTemplate}
            onOpenFeatured={handleOpenFeatured}
          />
        )}

        {view === "workspace" && (
          <WorkspaceView
            key={work.conversationId ?? "empty"}
            work={work}
            disabledReason={disabledReason}
            onNewConversation={startNewCreation}
            onOpenCreations={() => openCreations("creations")}
            onRetryLoad={handleRetryLoad}
            onSelectGeneration={handleSelectGeneration}
            onCancel={handleCancel}
            onFollowUp={handleFollowUp}
            onRetryGeneration={handleRetryGeneration}
            onUseAsReference={handleUseArtifactAsReference}
            onDownload={handleDownloadArtifact}
            onOpenLightbox={handleOpenLightboxArtifact}
          />
        )}

        {view === "creations" && (
          <CreationsView
            creations={creations}
            conversations={conversations}
            tab={creationsTab}
            onTabChange={setCreationsTab}
            loading={inventoryLoading}
            onRefresh={handleRefreshLibrary}
            onStartNew={startNewCreation}
            onOpenConversation={(conversationId) => void openConversation(conversationId)}
            onOpenCreation={handleOpenLightboxCreation}
            onDownload={handleDownloadCreation}
            onUseCreation={handleUseCreation}
            onReusePrompt={handleReusePrompt}
          />
        )}

        {view === "models" && <ModelsView onTryModel={handleTryModel} />}
      </div>

      {/* Dialogs & overlays */}
      <ToolRunnerModal
        preset={toolPreset}
        creations={creations}
        disabledReason={disabledReason}
        onClose={() => setToolPreset(null)}
        onRun={handleRunTool}
      />
      <Lightbox state={lightbox} onClose={() => setLightbox(null)} />
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Toasts */}
      <div
        className="pointer-events-none fixed left-3 right-3 top-[66px] z-[100] flex flex-col gap-2 lg:bottom-4 lg:left-4 lg:right-auto lg:top-auto lg:w-[360px]"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <div key={toast.id} className="toast pointer-events-auto" role="status">
            <span
              className={
                toast.tone === "success"
                  ? "mt-0.5 flex-none text-[#4fe0a3]"
                  : toast.tone === "error"
                    ? "mt-0.5 flex-none text-[#ff8594]"
                    : "mt-0.5 flex-none text-[#ff86bb]"
              }
            >
              {toast.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : toast.tone === "error" ? (
                <XCircle className="h-4 w-4" />
              ) : (
                <Info className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold leading-snug text-white/95">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 line-clamp-3 text-[10.5px] leading-relaxed text-white/50">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(toast.id)}
              className="grid h-5 w-5 flex-none place-items-center rounded-md text-white/35 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

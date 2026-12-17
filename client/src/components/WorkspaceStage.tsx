import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Maximize2,
  Pencil,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { resolveMediaUrl } from "../lib/api";
import { cn, errorMessage, taskShortLabel } from "../lib/utils";
import type { GenerationRecord, GenerationStatus, MediaArtifact } from "../types";
import { BeforeAfter } from "./BeforeAfter";
import { EmptyOrb, Spinner } from "./ui";

const ACTIVE: ReadonlySet<GenerationStatus> = new Set(["queued", "in_progress"]);

export function playableArtifacts(generation: GenerationRecord): MediaArtifact[] {
  return generation.artifacts.filter(
    (artifact) =>
      (artifact.mediaType === "image" || artifact.mediaType === undefined) &&
      Boolean(artifact.displayUrl ?? artifact.primaryUrl),
  );
}

export function artifactUrl(artifact: MediaArtifact): string {
  return resolveMediaUrl(artifact.displayUrl ?? artifact.primaryUrl ?? "");
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

interface WorkspaceStageProps {
  generation: GenerationRecord | null;
  hasConversation: boolean;
  onCancel: (generationId: string) => Promise<void>;
  onRetryGeneration: (generation: GenerationRecord) => void;
  onUseAsReference: (generation: GenerationRecord, artifact: MediaArtifact) => void;
  onDownload: (generation: GenerationRecord, artifact: MediaArtifact) => void;
  onOpenLightbox: (generation: GenerationRecord, artifact: MediaArtifact) => void;
}

export function WorkspaceStage({
  generation,
  hasConversation,
  onCancel,
  onRetryGeneration,
  onUseAsReference,
  onDownload,
  onOpenLightbox,
}: WorkspaceStageProps) {
  const media = useMemo(() => (generation ? playableArtifacts(generation) : []), [generation]);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const activeArtifact = media[Math.min(index, Math.max(0, media.length - 1))];

  useEffect(() => {
    if (index > 0 && index >= media.length) setIndex(0);
  }, [index, media.length]);

  useEffect(() => {
    setIndex(0);
    setCopied(false);
    setCancelling(false);
    setCancelError(null);
  }, [generation?.id]);

  if (!generation) {
    return (
      <div className="stage-frame">
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <EmptyOrb className="!h-16 !w-16" />
          <h3 className="mt-4 text-[19px] font-bold tracking-[-0.03em] text-white">
            {hasConversation ? "Your canvas is ready" : "Start something unexpected"}
          </h3>
          <p className="mt-2 max-w-[360px] text-[12px] leading-relaxed text-white/45">
            {hasConversation
              ? "Results appear here as your image renders. Use the conversation panel to refine it or ask for a change."
              : "Head back to Create, describe an idea, and your chosen fal model will render it here."}
          </p>
        </div>
      </div>
    );
  }

  const status = generation.status;
  const isActive = ACTIVE.has(status);
  const hasMedia = Boolean(activeArtifact);
  const url = activeArtifact ? artifactUrl(activeArtifact) : "";
  const beforeUrl =
    generation.reference?.previewUrl ? resolveMediaUrl(generation.reference.previewUrl) : null;

  async function handleCopy() {
    if (!generation) return;
    const ok = await copyToClipboard(generation.prompt);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  async function handleCancel() {
    if (!generation || cancelling) return;
    setCancelError(null);
    setCancelling(true);
    try {
      await onCancel(generation.id);
    } catch (cancelFailure) {
      setCancelError(errorMessage(cancelFailure));
    } finally {
      setCancelling(false);
    }
  }

  const settingsLine = [generation.settings.aspectRatio, generation.settings.resolution]
    .filter(Boolean)
    .join(" · ");

  const endpoint = generation.usedModels[0] ?? generation.modelId ?? "";
  const modelTitle = endpoint ? `${generation.modelLabel} · ${endpoint}` : generation.modelLabel;

  return (
    <div className="stage-frame">
      {/* Stage meta bar */}
      <div className="flex flex-none items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="pill border border-white/[0.08] bg-white/[0.045] text-white/75">
            {generation.task === "image-edit" ? (
              <Pencil className="h-2.5 w-2.5" />
            ) : generation.task === "followup" ? (
              <Sparkles className="h-2.5 w-2.5" />
            ) : (
              <ImageIcon className="h-2.5 w-2.5" />
            )}
            {taskShortLabel(generation.task)}
          </span>
          <span className="hidden truncate text-[10.5px] font-medium text-white/40 sm:inline">
            {settingsLine}
          </span>
          <span className="text-[10px] text-white/25 sm:hidden">·</span>
          <span className="truncate text-[10px] text-white/30 sm:hidden">{settingsLine}</span>
        </div>
        <span className="max-w-[46%] truncate text-[10px] font-medium text-white/35" title={modelTitle}>
          {generation.modelLabel}
        </span>
      </div>

      {/* Stage body */}
      {hasMedia && (status === "completed" || status === "incomplete") ? (
        <>
          <div className="media-stage">
            {generation.task === "image-edit" && beforeUrl ? (
              <BeforeAfter
                beforeUrl={beforeUrl}
                afterUrl={url}
                aspectRatio={generation.settings.aspectRatio}
                beforeLabel="Original"
                afterLabel="Edited"
              />
            ) : (
              <img
                key={url}
                src={url}
                alt={generation.prompt}
                className="cursor-zoom-in"
                title="Open full screen"
                onClick={() => activeArtifact && onOpenLightbox(generation, activeArtifact)}
              />
            )}

            {media.length > 1 && (
              <div className="absolute right-3 top-3 z-[6] flex max-w-[58%] gap-1.5 overflow-x-auto rounded-2xl border border-white/10 bg-black/60 p-1.5 backdrop-blur-md no-scrollbar">
                {media.map((artifact, position) => (
                  <button
                    key={artifact.id}
                    type="button"
                    aria-label={`Show result ${position + 1}`}
                    aria-pressed={position === index}
                    onClick={() => setIndex(position)}
                    className={cn(
                      "relative h-11 w-11 flex-none overflow-hidden rounded-lg border transition",
                      position === index
                        ? "border-[#ff5aa4] ring-2 ring-[#ff2f8f]/35"
                        : "border-white/15 opacity-65 hover:opacity-100",
                    )}
                  >
                    <img src={artifactUrl(artifact)} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeArtifact && (
            <div className="floating-actions no-scrollbar">
              <button
                type="button"
                className="floating-action"
                onClick={() => onOpenLightbox(generation, activeArtifact)}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Full screen</span>
              </button>
              <button
                type="button"
                className="floating-action"
                onClick={() => onDownload(generation, activeArtifact)}
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
              <button type="button" className="floating-action" onClick={handleCopy}>
                {copied ? <Check className="h-3.5 w-3.5 text-[#5ee6ad]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy prompt"}
              </button>
              <button
                type="button"
                className="floating-action"
                onClick={() => onUseAsReference(generation, activeArtifact)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            </div>
          )}

          {status === "incomplete" && (
            <div className="flex items-start gap-2 border-t border-[#ffb45c]/20 bg-[#ff9d3c]/[0.08] px-4 py-2.5 text-[11px] leading-relaxed text-[#ffd9b3]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ffc17d]" />
              <span>
                The model stopped early{generation.error ? `: ${generation.error}` : "."} What was produced is
                shown above.
              </span>
            </div>
          )}
        </>
      ) : isActive ? (
        <StageProgress generation={generation} cancelling={cancelling} onCancel={handleCancel} />
      ) : (
        <StageStopped
          generation={generation}
          cancelling={cancelling}
          onCancel={handleCancel}
          onRetry={() => onRetryGeneration(generation)}
        />
      )}

      {cancelError && (
        <div className="composer-error absolute bottom-3 left-3 right-3 z-10 !mt-0" role="alert">
          <AlertCircle className="mt-[1px] h-3.5 w-3.5 flex-none" />
          <span>{cancelError}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

function StageProgress({
  generation,
  cancelling,
  onCancel,
}: {
  generation: GenerationRecord;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const startedAt = new Date(generation.createdAt).getTime();
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const elapsedLabel =
    elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${String(elapsed % 60).padStart(2, "0")}s`;

  const steps = useMemo(() => {
    if (generation.activities.length > 0) {
      return generation.activities.map((activity) => ({
        id: activity.id,
        label: activity.label,
        status: activity.status === "completed" ? ("completed" as const) : ("running" as const),
        detail: activity.kind === "reasoning" ? "Step" : "Model",
      }));
    }
    return generation.operations.map((operation) => ({
      id: operation.id,
      label: operation.name || operation.kind,
      status:
        operation.status === "completed"
          ? ("completed" as const)
          : operation.status === "failed" || operation.status === "cancelled"
            ? ("failed" as const)
            : ("running" as const),
      detail:
        operation.progress?.total && operation.progress.total > 0
          ? `${operation.progress.completed}/${operation.progress.total}`
          : (operation.progress?.message ?? operation.status.replace("_", " ")),
    }));
  }, [generation.activities, generation.operations]);

  const visibleSteps = steps.slice(-5);
  const headline =
    generation.task === "followup"
      ? "Applying your change"
      : generation.task === "image-edit"
        ? "Editing your image"
        : "Creating your image";

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8 text-center">
      <div className="relative">
        <div className="loader-orb" />
        <div className="loader-orb-core">
          <Sparkles className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10.5px] font-semibold text-white/60">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff4b9b]" />
        {generation.status === "queued" ? "Queued" : "Generating"}
        <span className="text-white/25">·</span>
        <span className="tabular-nums">{elapsedLabel}</span>
      </div>

      <h3 className="mt-4 text-[21px] font-bold tracking-[-0.035em] text-white sm:text-[25px]">
        {headline}
      </h3>
      <p className="mt-2 max-w-[390px] text-[12px] leading-relaxed text-white/45">
        {generation.task === "followup"
          ? `Sending your latest image and instruction to ${generation.modelLabel} on fal.`
          : `The ArtPiece server sent your request to ${generation.modelLabel} on fal.`}
      </p>

      {visibleSteps.length > 0 && (
        <div className="mt-5 w-full max-w-[380px] space-y-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-left">
          {visibleSteps.map((step) => (
            <div key={step.id} className="activity-row">
              <span className="activity-dot" data-status={step.status} />
              <span className={cn("min-w-0 flex-1 truncate", step.status === "completed" && "text-white/40")}>
                {step.label}
              </span>
              {step.detail && (
                <span className="flex-none text-[9.5px] uppercase tracking-[0.07em] text-white/30">
                  {step.detail}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onCancel}
        disabled={cancelling}
        className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold text-white/60 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white disabled:cursor-wait disabled:opacity-50"
      >
        {cancelling ? <Spinner className="h-3 w-3" /> : <X className="h-3 w-3" />}
        {cancelling ? "Cancelling…" : "Cancel generation"}
      </button>

      <p className="mt-5 max-w-[340px] text-[10px] leading-relaxed text-white/25">
        Generations usually finish within a minute, depending on the model. It&apos;s safe to leave this page —
        progress is saved and will resume here when you return.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stopped / empty states
// ---------------------------------------------------------------------------

function StageStopped({
  generation,
  cancelling,
  onCancel,
  onRetry,
}: {
  generation: GenerationRecord;
  cancelling: boolean;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const status = generation.status;
  const isCancelled = status === "cancelled";
  const isWaiting = status === "waiting_for_input";
  const isCompleted = status === "completed";
  const title = isCancelled
    ? "Generation cancelled"
    : isWaiting
      ? "Still waiting on fal"
      : isCompleted
        ? "No image returned"
        : status === "incomplete"
          ? "Generation incomplete"
          : "Generation failed";
  const message =
    generation.error ??
    (isCancelled
      ? "You cancelled this run before the model finished. You can start a new one whenever you're ready."
      : isWaiting
        ? "This request hasn't reported back yet. Refresh the conversation or try again."
        : isCompleted
          ? "The model finished without returning an image. Try again with a different prompt."
          : "The model stopped before delivering a result. Try again or rephrase the prompt.");

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10 text-center">
      <span
        className={cn(
          "grid h-14 w-14 place-items-center rounded-2xl border",
          isCancelled
            ? "border-white/10 bg-white/[0.04] text-white/55"
            : "border-[#ff6b7d]/25 bg-[#ff4d63]/10 text-[#ff97a3]",
        )}
      >
        {isCancelled ? <X className="h-6 w-6" /> : <AlertCircle className="h-6 w-6" />}
      </span>
      <h3 className="mt-4 text-[21px] font-bold tracking-[-0.035em] text-white">{title}</h3>
      <p className="mt-2 max-w-[430px] whitespace-pre-wrap text-[12px] leading-relaxed text-white/50">
        {message}
      </p>

      {generation.operations.some((operation) => operation.status === "failed") && (
        <div className="mt-4 w-full max-w-[400px] space-y-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 text-left">
          {generation.operations
            .filter((operation) => operation.status === "failed" && operation.error)
            .slice(0, 3)
            .map((operation) => (
              <div key={operation.id} className="text-[10.5px] leading-relaxed text-white/45">
                <span className="font-semibold text-white/65">{operation.name}:</span> {operation.error}
              </div>
            ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {isWaiting && (
          <button
            type="button"
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white"
            onClick={onCancel}
            disabled={cancelling}
          >
            {cancelling ? "Cancelling…" : "Cancel request"}
          </button>
        )}
        <button type="button" className="generate-btn !h-9 !rounded-xl !px-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Edit prompt &amp; retry
        </button>
      </div>
      <p className="mt-4 max-w-[380px] text-[10px] leading-relaxed text-white/25">
        Your prompt is kept so you can adjust the wording, model or settings and try again.
      </p>
    </div>
  );
}

import { useEffect, useRef } from "react";
import { Check, Maximize2, Sparkles } from "lucide-react";
import { resolveMediaUrl } from "../lib/api";
import { cn, formatRelative, taskShortLabel } from "../lib/utils";
import type { GenerationRecord, MediaArtifact } from "../types";
import { FollowUpComposer, type FollowUpPayload } from "./FollowUpComposer";
import { EmptyOrb, Spinner, StatusPill } from "./ui";
import { artifactUrl, playableArtifacts } from "./WorkspaceStage";

interface WorkspaceChatProps {
  conversationId: string | null;
  title: string;
  generations: GenerationRecord[];
  selectedGenerationId: string | null;
  disabledReason: string | null;
  onSelectGeneration: (generationId: string) => void;
  onFollowUp: (payload: FollowUpPayload) => Promise<void>;
}

export function WorkspaceChat({
  conversationId,
  title,
  generations,
  selectedGenerationId,
  disabledReason,
  onSelectGeneration,
  onFollowUp,
}: WorkspaceChatProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const previousCount = useRef(generations.length);

  const lastTurn = generations[generations.length - 1];
  const lastTurnKey = lastTurn
    ? `${lastTurn.id}:${lastTurn.status}:${lastTurn.artifacts.length}`
    : "";
  const previousTurnKey = useRef("");

  // Follow the conversation as new turns are added.
  useEffect(() => {
    if (generations.length !== previousCount.current) {
      previousCount.current = generations.length;
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [generations.length]);

  // Keep the newest turn in view as a running turn settles.
  useEffect(() => {
    if (previousTurnKey.current === lastTurnKey) return;
    const hadPrevious = previousTurnKey.current !== "";
    previousTurnKey.current = lastTurnKey;
    if (!lastTurnKey) return;
    // On first paint just remember the key; afterwards follow updates smoothly.
    if (!hadPrevious) {
      const timer = window.setTimeout(
        () => endRef.current?.scrollIntoView({ behavior: "auto", block: "end" }),
        60,
      );
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(
      () => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }),
      80,
    );
    return () => window.clearTimeout(timer);
  }, [lastTurnKey]);

  const lastSettings = generations[generations.length - 1]?.settings;

  return (
    <aside className="chat-panel" aria-label="Conversation">
      <div className="flex flex-none items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 flex-none place-items-center rounded-xl border border-white/10 bg-white/[0.045] text-[#ff86bb]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold leading-tight text-white">Conversation</div>
            <div className="mt-0.5 truncate text-[10px] text-white/35">{title || "New session"}</div>
          </div>
        </div>
        <span className="flex-none whitespace-nowrap rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9.5px] font-semibold text-white/40">
          {generations.length} {generations.length === 1 ? "turn" : "turns"}
        </span>
      </div>

      <div ref={scrollRef} className="chat-scroll">
        {generations.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <EmptyOrb />
            <h3 className="mt-4 text-[15px] font-bold tracking-[-0.025em] text-white">
              One conversation, every iteration
            </h3>
            <p className="mt-2 max-w-[280px] text-[11.5px] leading-relaxed text-white/40">
              Ask for refinements, new variations, or edits with a new reference image. Every turn stays
              together here.
            </p>
          </div>
        ) : (
          generations.map((generation) => (
            <div key={generation.id} className="space-y-3">
              <UserTurn
                generation={generation}
                selected={generation.id === selectedGenerationId}
                onSelect={onSelectGeneration}
              />
              <ModelTurn
                generation={generation}
                selected={generation.id === selectedGenerationId}
                onSelect={onSelectGeneration}
              />
            </div>
          ))
        )}
        <div ref={endRef} className="h-px w-full flex-none" />
      </div>

      {conversationId ? (
        <FollowUpComposer
          conversationId={conversationId}
          defaultSettings={lastSettings}
          disabledReason={disabledReason}
          blockedReason={null}
          onSend={onFollowUp}
        />
      ) : (
        <div className="prompt-panel">
          <p className="rounded-xl border border-dashed border-white/10 px-3 py-3 text-center text-[11px] text-white/35">
            Start from the Create page to open a conversation.
          </p>
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------------------
// User turn
// ---------------------------------------------------------------------------

function UserTurn({
  generation,
  selected,
  onSelect,
}: {
  generation: GenerationRecord;
  selected: boolean;
  onSelect: (generationId: string) => void;
}) {
  const settingsLine = [generation.settings.aspectRatio, generation.settings.resolution]
    .filter(Boolean)
    .join(" · ");

  const referencePreview = generation.reference?.previewUrl
    ? resolveMediaUrl(generation.reference.previewUrl)
    : null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="msg-user">
        {referencePreview && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/20 p-1.5">
            <img
              src={referencePreview}
              alt="Attached reference"
              className="h-11 w-11 rounded-lg object-cover"
            />
            <span className="pr-1 text-[10px] font-semibold leading-snug text-white/65">
              {generation.task === "image-edit" ? "Image to edit" : "Reference image"}
            </span>
          </div>
        )}
        <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-white/95">
          {generation.prompt}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
          <span className="rounded-md border border-white/10 bg-black/20 px-1.5 py-0.5 text-[9px] font-semibold text-white/65">
            {taskShortLabel(generation.task)}
          </span>
          <span className="text-[9.5px] text-white/45">{settingsLine}</span>
          <span className="text-[9.5px] text-white/35">{formatRelative(generation.createdAt)}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onSelect(generation.id)}
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold transition",
          selected
            ? "text-[#ff8fc0]"
            : "text-white/35 hover:bg-white/[0.05] hover:text-white/80",
        )}
      >
        {selected ? <Check className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        {selected ? "On canvas" : "View on canvas"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Model turn
// ---------------------------------------------------------------------------

function ModelTurn({
  generation,
  selected,
  onSelect,
}: {
  generation: GenerationRecord;
  selected: boolean;
  onSelect: (generationId: string) => void;
}) {
  const status = generation.status;
  const canView =
    status === "completed" || status === "failed" || status === "incomplete" || status === "cancelled";
  const active = status === "queued" || status === "in_progress";

  return (
    <div className="msg-agent">
      <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-lg bg-gradient-to-br from-[#ff3b9a] via-[#c33df0] to-[#5b3df5] shadow-[0_6px_18px_-8px_rgba(240,68,143,0.8)]">
        <Sparkles className="h-3 w-3 text-white" />
      </span>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-white/85">{generation.modelLabel || "ArtPiece"}</span>
          <StatusPill status={status} />
          <span className="ml-auto flex-none text-[9.5px] text-white/25">
            {formatRelative(generation.updatedAt)}
          </span>
        </div>

        {active && <ActiveReply generation={generation} />}

        {status === "waiting_for_input" && (
          <div className="msg-agent-bubble">Waiting for the model to continue this request…</div>
        )}

        {status === "completed" && (
          <>
            {playableArtifacts(generation).length === 0 ? (
              <div className="msg-agent-bubble">No image was returned for this turn.</div>
            ) : (
              <MediaGrid
                generation={generation}
                selected={selected}
                onSelect={() => onSelect(generation.id)}
              />
            )}
          </>
        )}

        {(status === "failed" || status === "incomplete" || status === "cancelled") && (
          <>
            <div
              className={cn(
                "rounded-2xl border px-3 py-2.5",
                status === "cancelled"
                  ? "border-white/[0.08] bg-white/[0.035]"
                  : "border-[#ff6b7d]/20 bg-[#ff4d63]/[0.07]",
              )}
            >
              <div
                className={cn(
                  "text-[11.5px] font-semibold",
                  status === "cancelled" ? "text-white/70" : "text-[#ffb1ba]",
                )}
              >
                {status === "cancelled"
                  ? "Generation cancelled"
                  : status === "incomplete"
                    ? "Generation incomplete"
                    : "Generation failed"}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-white/55">
                {generation.error ??
                  (status === "cancelled"
                    ? "This run was stopped before it finished."
                    : "The model stopped before delivering a result.")}
              </p>
            </div>
            {playableArtifacts(generation).length > 0 && (
              <MediaGrid
                generation={generation}
                selected={selected}
                onSelect={() => onSelect(generation.id)}
              />
            )}
          </>
        )}

        {canView && !selected && (
          <button
            type="button"
            onClick={() => onSelect(generation.id)}
            className="inline-flex items-center gap-1 rounded-md text-[10px] font-semibold text-white/35 transition hover:text-white/80"
          >
            <Maximize2 className="h-3 w-3" />
            Show on canvas
          </button>
        )}
      </div>
    </div>
  );
}

function ActiveReply({ generation }: { generation: GenerationRecord }) {
  const latestActivity = generation.activities.at(-1);
  const latestOperation = generation.operations.at(-1);
  const detail = latestActivity?.label ?? latestOperation?.name;
  const label =
    generation.task === "followup"
      ? "Applying your change…"
      : generation.status === "queued"
        ? "Queued in fal…"
        : generation.task === "image-edit"
          ? "Editing your image…"
          : "Creating your image…";

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Spinner className="h-3.5 w-3.5 flex-none text-[#ff86bb]" />
        <span className="text-[11.5px] font-semibold text-white/80">{label}</span>
      </div>
      {detail && (
        <div className="activity-row mt-2">
          <span className="activity-dot" data-status="running" />
          <span className="truncate text-[10.5px]">{detail}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Media grid
// ---------------------------------------------------------------------------

function MediaGrid({
  generation,
  selected,
  onSelect,
}: {
  generation: GenerationRecord;
  selected: boolean;
  onSelect: () => void;
}) {
  const media = playableArtifacts(generation);
  if (media.length === 0) return null;
  const visible = media.slice(0, 4);
  const hiddenCount = media.length - visible.length;

  return (
    <div className={cn("grid gap-1.5", visible.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
      {visible.map((artifact, index) => (
        <ChatMediaTile
          key={artifact.id}
          artifact={artifact}
          single={visible.length === 1}
          selected={selected}
          overlayCount={index === visible.length - 1 ? hiddenCount : 0}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function ChatMediaTile({
  artifact,
  single,
  selected,
  overlayCount,
  onSelect,
}: {
  artifact: MediaArtifact;
  single: boolean;
  selected: boolean;
  overlayCount: number;
  onSelect: () => void;
}) {
  const url = artifactUrl(artifact);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label="View image on canvas"
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-[#08070c] text-left transition",
        single ? "aspect-[4/3]" : "aspect-square",
        selected
          ? "border-[#ff5aa4]/70 ring-2 ring-[#ff2f8f]/20"
          : "border-white/[0.08] hover:border-white/25",
      )}
    >
      <img
        src={url}
        alt="Generated image result"
        loading="lazy"
        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
      />

      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 to-transparent opacity-80" />
      <span className="absolute bottom-1.5 left-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.08em] text-white/80 backdrop-blur-sm">
        Image
      </span>
      {selected && (
        <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#ff2f8f] text-white shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
          <Check className="h-3 w-3" />
        </span>
      )}
      {overlayCount > 0 && (
        <span className="absolute inset-0 grid place-items-center bg-black/55 text-[16px] font-bold text-white backdrop-blur-[2px]">
          +{overlayCount}
        </span>
      )}
    </button>
  );
}

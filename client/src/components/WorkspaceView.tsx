import { useMemo } from "react";
import { AlertCircle, ArrowLeft, FolderHeart, RefreshCw } from "lucide-react";
import type { GenerationRecord, MediaArtifact, WorkState } from "../types";
import type { FollowUpPayload } from "./FollowUpComposer";
import { WorkspaceChat } from "./WorkspaceChat";
import { WorkspaceStage } from "./WorkspaceStage";
import { StatusPill } from "./ui";

interface WorkspaceViewProps {
  work: WorkState;
  disabledReason: string | null;
  onNewConversation: () => void;
  onOpenCreations: () => void;
  onRetryLoad: () => void;
  onSelectGeneration: (generationId: string) => void;
  onCancel: (generationId: string) => Promise<void>;
  onFollowUp: (payload: FollowUpPayload) => Promise<void>;
  onRetryGeneration: (generation: GenerationRecord) => void;
  onUseAsReference: (generation: GenerationRecord, artifact: MediaArtifact) => void;
  onDownload: (generation: GenerationRecord, artifact: MediaArtifact) => void;
  onOpenLightbox: (generation: GenerationRecord, artifact: MediaArtifact) => void;
}

export function WorkspaceView({
  work,
  disabledReason,
  onNewConversation,
  onOpenCreations,
  onRetryLoad,
  onSelectGeneration,
  onCancel,
  onFollowUp,
  onRetryGeneration,
  onUseAsReference,
  onDownload,
  onOpenLightbox,
}: WorkspaceViewProps) {
  const lastGeneration = work.generations[work.generations.length - 1] ?? null;
  const selectedGeneration = useMemo(() => {
    if (!work.selectedGenerationId) return lastGeneration;
    return work.generations.find((generation) => generation.id === work.selectedGenerationId) ?? lastGeneration;
  }, [work.generations, work.selectedGenerationId, lastGeneration]);

  return (
    <div className="workspace-shell">
      <header className="flex h-[54px] flex-none items-center justify-between gap-3 border-b border-white/[0.07] bg-[#09080d]/70 px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onNewConversation}
            className="inline-flex h-8 flex-none items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11.5px] font-semibold text-white/70 transition hover:border-white/15 hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New creation</span>
            <span className="sm:hidden">New</span>
          </button>
          <span className="hidden h-4 w-px flex-none bg-white/10 sm:block" />
          <div className="min-w-0">
            <h1 className="truncate text-[12.5px] font-bold tracking-[-0.015em] text-white/90">
              {work.title || "New conversation"}
            </h1>
            <p className="hidden truncate text-[9.5px] text-white/30 sm:block">
              Conversation · saved on the server · reconnect-safe
            </p>
          </div>
          {lastGeneration && (
            <StatusPill status={lastGeneration.status} className="ml-1 hidden flex-none lg:inline-flex" />
          )}
        </div>

        <div className="flex flex-none items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreations}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11.5px] font-semibold text-white/70 transition hover:border-white/15 hover:bg-white/[0.08] hover:text-white"
          >
            <FolderHeart className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">My Creations</span>
            <span className="sm:hidden">Gallery</span>
          </button>
        </div>
      </header>

      {work.loading ? (
        <WorkspaceLoading />
      ) : work.loadError ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="card-surface w-full max-w-[440px] rounded-3xl p-6 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-[#ff6b7d]/25 bg-[#ff4d63]/10 text-[#ff97a3]">
              <AlertCircle className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-[18px] font-bold tracking-[-0.03em] text-white">
              Couldn&apos;t open this conversation
            </h2>
            <p className="mt-2 text-[12px] leading-relaxed text-white/50">{work.loadError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button type="button" className="generate-btn !h-9 !rounded-xl !px-4" onClick={onRetryLoad}>
                <RefreshCw className="h-3.5 w-3.5" />
                Try again
              </button>
              <button
                type="button"
                onClick={onNewConversation}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white"
              >
                Back to Create
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="workspace-body">
          <section className="stage-panel" aria-label="Canvas">
            <WorkspaceStage
              key={selectedGeneration?.id ?? "empty"}
              generation={selectedGeneration}
              hasConversation={Boolean(work.conversationId)}
              onCancel={onCancel}
              onRetryGeneration={onRetryGeneration}
              onUseAsReference={onUseAsReference}
              onDownload={onDownload}
              onOpenLightbox={onOpenLightbox}
            />
          </section>

          <WorkspaceChat
            conversationId={work.conversationId}
            title={work.title}
            generations={work.generations}
            selectedGenerationId={selectedGeneration?.id ?? null}
            disabledReason={disabledReason}
            onSelectGeneration={onSelectGeneration}
            onFollowUp={onFollowUp}
          />
        </div>
      )}
    </div>
  );
}

function WorkspaceLoading() {
  return (
    <div className="workspace-body">
      <section className="stage-panel">
        <div className="stage-frame">
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="relative scale-75">
              <div className="loader-orb" />
              <div className="loader-orb-core">
                <RefreshCw className="h-4 w-4 animate-spin" />
              </div>
            </div>
            <p className="mt-3 text-[12.5px] font-semibold text-white/70">Opening conversation…</p>
            <p className="mt-1 text-[11px] text-white/35">Loading saved turns and media</p>
          </div>
        </div>
      </section>
      <aside className="chat-panel">
        <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-4 py-3">
          <div className="shimmer-line h-8 w-8 !rounded-xl" />
          <div className="flex-1 space-y-1.5">
            <div className="shimmer-line h-2.5 w-24" />
            <div className="shimmer-line h-2 w-36" />
          </div>
        </div>
        <div className="flex-1 space-y-5 p-4">
          {[0, 1, 2].map((item) => (
            <div key={item} className={item % 2 === 0 ? "ml-auto w-[70%]" : "w-[85%]"}>
              <div className="shimmer-line h-3 w-full" />
              <div className="shimmer-line mt-2 h-3 w-2/3" />
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

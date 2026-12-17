import { useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Download,
  FolderHeart,
  History,
  Image as ImageIcon,
  Maximize2,
  MessagesSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { resolveMediaUrl } from "../lib/api";
import {
  cn,
  formatRelative,
  formatDateTime,
} from "../lib/utils";
import type { ConversationRecord, CreationRecord } from "../types";
import { EmptyOrb, StatusPill } from "./ui";

type CreationsTab = "creations" | "history";

interface CreationsViewProps {
  creations: CreationRecord[];
  conversations: ConversationRecord[];
  tab: CreationsTab;
  onTabChange: (tab: CreationsTab) => void;
  loading: boolean;
  onRefresh: () => void;
  onStartNew: () => void;
  onOpenConversation: (conversationId: string) => void;
  onOpenCreation: (creation: CreationRecord) => void;
  onDownload: (creation: CreationRecord) => void;
  onUseCreation: (creation: CreationRecord, target: "edit") => void;
  onReusePrompt: (creation: CreationRecord) => void;
}

function cssAspect(aspectRatio: string): string {
  const [w, h] = aspectRatio.split(":").map(Number);
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return `${w} / ${h}`;
  return "16 / 9";
}

export function CreationsView({
  creations,
  conversations,
  tab,
  onTabChange,
  loading,
  onRefresh,
  onStartNew,
  onOpenConversation,
  onOpenCreation,
  onDownload,
  onUseCreation,
  onReusePrompt,
}: CreationsViewProps) {
  const [filter, setFilter] = useState<"all" | "edits" | "generated">("all");
  const [query, setQuery] = useState("");

  const filteredCreations = useMemo(
    () =>
      creations.filter((creation) => {
        if (filter === "all") return true;
        const isEdit = creation.task === "image-edit" || creation.mode === "edit";
        return filter === "edits" ? isEdit : !isEdit;
      }),
    [creations, filter],
  );
  const filteredConversations = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter(
      (conversation) =>
        conversation.title.toLowerCase().includes(term) ||
        conversation.modes.some((mode) => mode.includes(term)),
    );
  }, [conversations, query]);

  const generatedCount = creations.filter(
    (creation) => !(creation.task === "image-edit" || creation.mode === "edit"),
  ).length;
  const editCount = creations.length - generatedCount;

  return (
    <div className="page-wrap">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff7fb6]">
            <FolderHeart className="h-3 w-3" />
            Your library
          </span>
          <h1 className="page-title mt-2">
            My <span className="text-gradient">Creations</span>
          </h1>
          <p className="mt-2 max-w-[560px] text-[12.5px] leading-relaxed text-white/45">
            Every image you have generated or edited, mirrored to your workspace so it stays downloadable.
            Reopen a conversation to keep iterating.
          </p>
        </div>
        <div className="flex flex-none items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-[12px] font-semibold text-white/70 transition hover:border-white/15 hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Refresh
          </button>
          <button type="button" className="generate-btn !h-9 !rounded-xl !px-4" onClick={onStartNew}>
            <Plus className="h-3.5 w-3.5" />
            New creation
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
          <TabButton
            active={tab === "creations"}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            label="Creations"
            count={creations.length}
            onClick={() => onTabChange("creations")}
          />
          <TabButton
            active={tab === "history"}
            icon={<History className="h-3.5 w-3.5" />}
            label="Conversation history"
            count={conversations.length}
            onClick={() => onTabChange("history")}
          />
        </div>

        {tab === "creations" && creations.length > 0 && (
          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: `All ${creations.length}` },
                { id: "generated", label: `Generated ${generatedCount}` },
                { id: "edits", label: `Edits ${editCount}` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[11px] font-semibold transition",
                  filter === item.id
                    ? "bg-white text-[#141019]"
                    : "border border-white/[0.07] bg-white/[0.03] text-white/50 hover:border-white/15 hover:text-white",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {tab === "history" && conversations.length > 0 && (
          <label className="relative w-full sm:w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search conversations…"
              className="field-input !py-2 !pl-9 !text-[11.5px]"
              aria-label="Search conversations"
            />
          </label>
        )}
      </div>

      {/* Content */}
      {tab === "creations" ? (
        creations.length === 0 ? (
          loading ? (
            <div className="mt-6 columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
              {[0, 1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-white/[0.06]">
                  <div className="animate-shimmer aspect-[4/3] w-full" />
                  <div className="space-y-2 p-3">
                    <div className="shimmer-line h-2.5 w-3/4" />
                    <div className="shimmer-line h-2 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyCreations onStartNew={onStartNew} />
          )
        ) : filteredCreations.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-white/10 px-6 py-14 text-center">
            <p className="text-[13px] font-semibold text-white/75">
              No {filter === "edits" ? "edits" : "generated images"} yet
            </p>
            <p className="mt-1 text-[11.5px] text-white/40">
              Try the other filter, or create something new from the Create page.
            </p>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-4 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white"
            >
              Show all creations
            </button>
          </div>
        ) : (
          <div className="mt-5 columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
            {filteredCreations.map((creation) => (
              <CreationCard
                key={creation.id}
                creation={creation}
                onOpen={() => onOpenCreation(creation)}
                onDownload={() => onDownload(creation)}
                onOpenConversation={() => onOpenConversation(creation.conversationId)}
                onUse={(target) => onUseCreation(creation, target)}
                onReusePrompt={() => onReusePrompt(creation)}
              />
            ))}
          </div>
        )
      ) : conversations.length === 0 ? (
        <EmptyHistory onStartNew={onStartNew} />
      ) : filteredConversations.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-white/10 px-6 py-14 text-center">
          <p className="text-[13px] font-semibold text-white/75">No conversations match “{query}”</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-4 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-2.5">
          {filteredConversations.map((conversation) => (
            <ConversationRow
              key={conversation.id}
              conversation={conversation}
              onOpen={() => onOpenConversation(conversation.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function TabButton({
  active,
  icon,
  label,
  count,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition",
        active ? "bg-white/[0.1] text-white shadow-sm" : "text-white/45 hover:text-white/80",
      )}
    >
      {icon}
      {label}
      <span
        className={cn(
          "ml-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold",
          active ? "bg-[#ff2f8f]/20 text-[#ff9ac8]" : "bg-white/[0.06] text-white/40",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function CreationCard({
  creation,
  onOpen,
  onDownload,
  onOpenConversation,
  onUse,
  onReusePrompt,
}: {
  creation: CreationRecord;
  onOpen: () => void;
  onDownload: () => void;
  onOpenConversation: () => void;
  onUse: (target: "edit") => void;
  onReusePrompt: () => void;
}) {
  const url = resolveMediaUrl(creation.url);
  const isEdit = creation.task === "image-edit" || creation.mode === "edit";

  return (
    <article className="creation-card group mb-4 break-inside-avoid">
      <button
        type="button"
        className="creation-media ring-focus"
        style={{ aspectRatio: cssAspect(creation.aspectRatio) } as CSSProperties}
        onClick={onOpen}
        aria-label={`Open ${creation.title}`}
      >
        <img src={url} alt={creation.title} loading="lazy" />
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[8.5px] font-bold uppercase tracking-[0.08em] text-white/85 backdrop-blur-md">
          <ImageIcon className="h-2.5 w-2.5" />
          {isEdit ? "Edit" : "Image"}
          <span className="font-medium text-white/45">· {creation.aspectRatio}</span>
        </span>
      </button>

      <div className="absolute right-2.5 top-2.5 z-10 flex gap-1.5 opacity-0 transition duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          className="icon-btn icon-btn-sm !border-white/15 !bg-black/55 !text-white backdrop-blur-md"
          onClick={onOpen}
          title="Open full screen"
          aria-label={`Open ${creation.title} full screen`}
        >
          <Maximize2 className="h-3 w-3" />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-sm !border-white/15 !bg-black/55 !text-white backdrop-blur-md"
          onClick={onDownload}
          title="Download"
          aria-label={`Download ${creation.title}`}
        >
          <Download className="h-3 w-3" />
        </button>
      </div>

      <div className="p-3">
        <h3 className="line-clamp-2 text-[12px] font-semibold leading-snug tracking-[-0.01em] text-white/90">
          {creation.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-white/40">{creation.prompt}</p>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[9.5px] text-white/35">
          <span className="truncate" title={creation.modelId ?? creation.modelLabel}>
            {creation.modelLabel}
          </span>
          <span className="flex-none" title={formatDateTime(creation.createdAt)}>
            {formatRelative(creation.createdAt)}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-white/[0.06] pt-2.5">
          <button
            type="button"
            onClick={onOpenConversation}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-semibold text-white/55 transition hover:bg-white/[0.06] hover:text-white"
          >
            <MessagesSquare className="h-3 w-3" />
            Open chat
          </button>
          <button
            type="button"
            onClick={() => onUse("edit")}
            className="ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-semibold text-white/55 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Pencil className="h-3 w-3" />
            Edit
          </button>
          <button
            type="button"
            onClick={onReusePrompt}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-semibold text-white/55 transition hover:bg-white/[0.06] hover:text-white"
          >
            <RefreshCw className="h-3 w-3" />
            Reuse prompt
          </button>
        </div>
      </div>
    </article>
  );
}

function ConversationRow({
  conversation,
  onOpen,
}: {
  conversation: ConversationRecord;
  onOpen: () => void;
}) {
  const cover = conversation.coverUrl ? resolveMediaUrl(conversation.coverUrl) : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card-surface ring-focus group flex w-full min-w-0 max-w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:border-white/15 hover:bg-white/[0.035] sm:gap-4 sm:p-3"
    >
      <span className="relative h-[66px] w-[84px] flex-none overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#2a1b33] via-[#1a1524] to-[#110e18] sm:h-[76px] sm:w-[104px]">
        {cover ? (
          <img
            src={cover}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-[#ff86bb]">
            <Sparkles className="h-5 w-5" />
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-white/90">
            {conversation.title}
          </span>
          {conversation.lastStatus && (
            <StatusPill status={conversation.lastStatus} className="hidden flex-none sm:inline-flex" />
          )}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {conversation.modes.length === 0 ? (
            <span className="text-[10px] text-white/35">No media yet</span>
          ) : (
            conversation.modes.map((mode) => (
              <span
                key={mode}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.07] bg-white/[0.035] px-1.5 py-0.5 text-[9px] font-semibold text-white/55"
              >
                <ImageIcon className="h-2.5 w-2.5" />
                {mode === "edit" ? "Edit" : "Image"}
              </span>
            ))
          )}
          <span className="text-[10px] text-white/30">
            Updated {formatRelative(conversation.updatedAt)}
          </span>
          <span className="hidden text-[10px] text-white/20 md:inline">
            · Started {formatDateTime(conversation.createdAt)}
          </span>
        </span>
      </span>

      <span className="flex flex-none items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[10.5px] font-semibold text-white/65 transition group-hover:border-[#ff5aa4]/30 group-hover:bg-[#ff2f8f]/10 group-hover:text-white">
        <span className="hidden sm:inline">Reopen</span>
        <ArrowRight className="h-3 w-3" />
      </span>
    </button>
  );
}

function EmptyCreations({ onStartNew }: { onStartNew: () => void }) {
  return (
    <div className="card-surface mt-6 flex flex-col items-center rounded-3xl px-6 py-16 text-center">
      <EmptyOrb className="!h-16 !w-16" />
      <h2 className="mt-5 text-[20px] font-bold tracking-[-0.03em] text-white">
        Your gallery is waiting for its first piece
      </h2>
      <p className="mt-2 max-w-[400px] text-[12px] leading-relaxed text-white/45">
        Describe an image on the Create page. Finished results are saved here automatically — even while
        you&apos;re still refining them in a conversation.
      </p>
      <button type="button" className="generate-btn mt-5 !h-10 !rounded-xl !px-5" onClick={onStartNew}>
        <Sparkles className="h-4 w-4" />
        Make something unexpected
      </button>
    </div>
  );
}

function EmptyHistory({ onStartNew }: { onStartNew: () => void }) {
  return (
    <div className="card-surface mt-6 flex flex-col items-center rounded-3xl px-6 py-16 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#ff86bb]">
        <MessagesSquare className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-[20px] font-bold tracking-[-0.03em] text-white">No conversations yet</h2>
      <p className="mt-2 max-w-[400px] text-[12px] leading-relaxed text-white/45">
        Every generation starts a saved conversation with the conversation history tied to this browser.
        Reopen one anytime to refine a result or ask for a variation.
      </p>
      <button type="button" className="generate-btn mt-5 !h-10 !rounded-xl !px-5" onClick={onStartNew}>
        <Sparkles className="h-4 w-4" />
        Start a conversation
      </button>
    </div>
  );
}

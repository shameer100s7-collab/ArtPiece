import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  HelpCircle,
  Info,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  CatalogModel,
  FeaturedTool,
  TemplateItem,
  ToolPreset,
} from "../data/catalog";
import { cn, formatRelative } from "../lib/utils";
import type {
  ComposerState,
  HealthStatus,
  NotificationItem,
} from "../types";
import { CreativeTools } from "./CreativeTools";
import { FeaturedModels } from "./FeaturedModels";
import { PromptComposer } from "./PromptComposer";

interface HomeViewProps {
  composer: ComposerState;
  onComposerChange: (patch: Partial<ComposerState>) => void;
  onSubmit: () => void;
  loading: boolean;
  loadingLabel: string | null;
  createError: string | null;
  disabledReason: string | null;
  health: HealthStatus | null;
  healthFailed: boolean;
  onRetryHealth: () => void;
  onOpenHelp: () => void;
  notifications: NotificationItem[];
  onMarkNotificationsRead: () => void;
  onTryModel: (model: CatalogModel) => void;
  onViewAllModels: () => void;
  onOpenTool: (preset: ToolPreset) => void;
  onUseTemplate: (template: TemplateItem) => void;
  onOpenFeatured: (tool: FeaturedTool) => void;
}

export function HomeView({
  composer,
  onComposerChange,
  onSubmit,
  loading,
  loadingLabel,
  createError,
  disabledReason,
  health,
  healthFailed,
  onRetryHealth,
  onOpenHelp,
  notifications,
  onMarkNotificationsRead,
  onTryModel,
  onViewAllModels,
  onOpenTool,
  onUseTemplate,
  onOpenFeatured,
}: HomeViewProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    if (!notificationsOpen) return;
    const close = (event: PointerEvent) => {
      if (!notificationsRef.current?.contains(event.target as Node)) setNotificationsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [notificationsOpen]);

  return (
    <div className="home-main">
      {/* Connection / configuration notices */}
      {healthFailed && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ff6b7d]/25 bg-[#ff4d63]/[0.09] px-4 py-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-[#ff8f9b]" />
            <div>
              <p className="text-[12.5px] font-semibold text-[#ffd4d8]">Can&apos;t reach the ArtPiece API</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#ffb5bd]/75">
                Start the backend on port 8787 (or check <code className="font-mono">VITE_API_URL</code>) and try
                again. The interface stays browsable while the API is offline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryHealth}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#ff8f9b]/30 bg-[#ff8f9b]/10 px-3 py-1.5 text-[11px] font-semibold text-[#ffd4d8] transition hover:bg-[#ff8f9b]/20"
          >
            <RefreshCw className="h-3 w-3" />
            Retry connection
          </button>
        </div>
      )}

      {!healthFailed && health && !health.falConfigured && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ffb45c]/20 bg-[#ff9d3c]/[0.07] px-4 py-2.5">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 flex-none text-[#ffc17d]" />
            <p className="text-[11.5px] leading-relaxed text-[#ffd9b3]/85">
              <span className="font-semibold text-[#ffe4c8]">fal API key not configured.</span> Add{" "}
              <code className="rounded bg-black/25 px-1 py-0.5 font-mono text-[10.5px] text-[#ffd9b3]">
                FAL_KEY
              </code>{" "}
              to <code className="font-mono text-[10.5px]">server/.env</code> and restart the API to enable
              generation. Everything else is ready to explore.
            </p>
          </div>
          <button type="button" onClick={onOpenHelp} className="section-link ring-focus rounded-md !text-[#ffc17d]">
            Setup help
          </button>
        </div>
      )}

      {/* Hero */}
      <section className="hero grain" aria-labelledby="hero-heading">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-art" aria-hidden="true">
          <img src="/assets/hero-neon.jpg" alt="" />
        </div>
        <div className="hero-art-fade" aria-hidden="true" />

        <div className="hero-corner-actions">
          <div className="relative" ref={notificationsRef}>
            <button
              type="button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((value) => !value)}
              className="relative grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-black/25 text-white/75 backdrop-blur-md transition hover:bg-black/40 hover:text-white"
            >
              <Bell className="h-[15px] w-[15px]" />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#ff3b8f] shadow-[0_0_8px_#ff3b8f]" />
              )}
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 top-[40px] w-[292px] rounded-2xl border border-white/10 bg-[#15121d]/95 p-2 shadow-[0_26px_60px_-14px_rgba(0,0,0,0.95)] backdrop-blur-xl">
                <div className="flex items-center justify-between px-2 pb-2 pt-1">
                  <span className="text-[11.5px] font-bold text-white">Notifications</span>
                  {unread > 0 && (
                    <button
                      type="button"
                      className="text-[10px] font-semibold text-[#ff86bb] hover:text-white"
                      onClick={onMarkNotificationsRead}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[240px] space-y-1 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-[11px] leading-relaxed text-white/40">
                      Nothing yet. Generation updates will show up here.
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "flex gap-2.5 rounded-xl px-2 py-2",
                          !item.read && "bg-white/[0.045]",
                        )}
                      >
                        {item.tone === "success" ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-none text-[#4fe0a3]" />
                        ) : item.tone === "error" ? (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ff8594]" />
                        ) : (
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ff86bb]" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold leading-snug text-white/90">{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-white/45">
                            {item.body}
                          </p>
                          <p className="mt-1 text-[9px] text-white/30">{formatRelative(item.createdAt)}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Help and shortcuts"
            onClick={onOpenHelp}
            className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-black/25 text-white/75 backdrop-blur-md transition hover:bg-black/40 hover:text-white"
          >
            <HelpCircle className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="hero-content">
          <span className="hero-eyebrow">
            <Sparkles className="h-3 w-3 text-[#ff7fb6]" />
            AI Creative Studio
          </span>
          <h1 id="hero-heading" className="hero-title">
            Make Something <span className="text-gradient">Unexpected</span>
          </h1>

          <div className="hero-prompt-wrap" id="hero-composer">
            <PromptComposer
              variant="hero"
              state={composer}
              onChange={onComposerChange}
              onSubmit={onSubmit}
              loading={loading}
              loadingLabel={loadingLabel}
              error={createError}
              disabledReason={disabledReason}
              falReady={Boolean(health?.falConfigured) && !healthFailed}
            />
          </div>
        </div>
      </section>

      <FeaturedModels onTryModel={onTryModel} onViewAll={onViewAllModels} />
      <CreativeTools
        onOpenTool={onOpenTool}
        onUseTemplate={onUseTemplate}
        onOpenFeatured={onOpenFeatured}
      />

      <footer className="mt-8 flex flex-col gap-2 border-t border-white/[0.06] pt-5 text-[10.5px] leading-relaxed text-white/35 sm:flex-row sm:items-center sm:justify-between">
        <p>
          ArtPiece · AI creative workspace. Every image is generated by calling one of six fal models
          directly from the ArtPiece server — model thumbnails are illustrative catalog art.
        </p>
        <p className="flex-none">
          Credits (<span className="text-white/55">60 cr</span>) are illustrative — actual usage is billed by
          fal.
        </p>
      </footer>
    </div>
  );
}

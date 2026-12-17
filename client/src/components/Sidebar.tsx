import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  FolderHeart,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Scissors,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  EDIT_TILES,
  SIDEBAR_MODELS,
  type CatalogModel,
  type ToolPreset,
} from "../data/catalog";
import { getClientId } from "../lib/api";
import { cn } from "../lib/utils";
import type { GenerationMode, HealthStatus, View } from "../types";
import { Logo } from "./ui";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  view: View;
  health: HealthStatus | null;
  healthFailed: boolean;
  conversationCount: number;
  creationCount: number;
  historyActive: boolean;
  onNavigate: (view: View) => void;
  onOpenHistory: () => void;
  onCreate: () => void;
  onOpenMode: (mode: GenerationMode) => void;
  onOpenTool: (preset: ToolPreset) => void;
  onSelectModel: (model: CatalogModel) => void;
  onOpenHelp: () => void;
}

export function Sidebar({
  open,
  onClose,
  view,
  health,
  healthFailed,
  conversationCount,
  creationCount,
  historyActive,
  onNavigate,
  onOpenHistory,
  onCreate,
  onOpenMode,
  onOpenTool,
  onSelectModel,
  onOpenHelp,
}: SidebarProps) {
  const [imageToolsOpen, setImageToolsOpen] = useState(false);
  const [imageModelsOpen, setImageModelsOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const close = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [profileOpen]);

  const handle = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-[55] bg-black/65 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside className="sidebar" data-open={open} aria-label="Primary navigation">
        {/* Brand */}
        <div className="flex items-center justify-between px-3 pb-3 pt-4">
          <button
            type="button"
            onClick={() => handle(onCreate)}
            className="ring-focus rounded-xl"
            aria-label="ArtPiece home"
          >
            <Logo />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="icon-btn icon-btn-sm lg:hidden"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable navigation */}
        <div className="sidebar-scroll no-scrollbar flex-1 overflow-y-auto px-2.5 pb-3">
          <nav className="space-y-0.5" aria-label="Workspace">
            <NavLink
              icon={<Sparkles className="sidebar-icon h-[15px] w-[15px]" />}
              label="Create"
              active={view === "home" || view === "workspace"}
              onClick={() => handle(onCreate)}
            />
            <NavLink
              icon={<ImageIcon className="sidebar-icon h-[15px] w-[15px]" />}
              label="AI Image"
              onClick={() => handle(() => onOpenMode("image"))}
            />
            <NavLink
              icon={<Wand2 className="sidebar-icon h-[15px] w-[15px]" />}
              label="AI Edit"
              onClick={() => handle(() => onOpenMode("edit"))}
            />
          </nav>

          <div className="mt-3 space-y-0.5">
            <GroupToggle
              label="Image Tools"
              icon={<Scissors className="h-[15px] w-[15px]" />}
              open={imageToolsOpen}
              onClick={() => setImageToolsOpen((value) => !value)}
            />
            {imageToolsOpen && (
              <div className="mb-1 space-y-0.5 pb-1">
                {EDIT_TILES.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    className="sidebar-sub ring-focus"
                    onClick={() => handle(() => onOpenTool(tile))}
                  >
                    <span className="h-1 w-1 flex-none rounded-full bg-white/25" />
                    <span className="truncate">{tile.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 space-y-0.5">
            <NavLink
              icon={<FolderHeart className="sidebar-icon h-[15px] w-[15px]" />}
              label="My Creations"
              active={view === "creations" && !historyActive}
              trailing={
                creationCount > 0 ? (
                  <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-bold text-white/55">
                    {creationCount > 99 ? "99+" : creationCount}
                  </span>
                ) : undefined
              }
              onClick={() => handle(() => onNavigate("creations"))}
            />
            <NavLink
              icon={<Clock className="sidebar-icon h-[15px] w-[15px]" />}
              label="History"
              active={view === "creations" && historyActive}
              trailing={
                conversationCount > 0 ? (
                  <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-bold text-white/55">
                    {conversationCount > 99 ? "99+" : conversationCount}
                  </span>
                ) : undefined
              }
              onClick={() => handle(onOpenHistory)}
            />
          </div>

          <div className="mt-3 space-y-0.5">
            <GroupToggle
              label="Image Models"
              icon={<Layers className="h-[15px] w-[15px]" />}
              open={imageModelsOpen}
              onClick={() => setImageModelsOpen((value) => !value)}
            />
            {imageModelsOpen && (
              <div className="space-y-0.5 pb-1">
                {SIDEBAR_MODELS.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    className="sidebar-model ring-focus group"
                    onClick={() => handle(() => onSelectModel(model))}
                    title={`Create with ${model.name}`}
                  >
                    <span className="relative h-[21px] w-[21px] flex-none overflow-hidden rounded-[6px] border border-white/10">
                      <img
                        src={model.image}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
                      />
                    </span>
                    <span className="truncate">{model.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="sidebar-sub ring-focus !pl-2 text-[10.5px] text-white/40 hover:text-white/75"
                  onClick={() => handle(() => onNavigate("models"))}
                >
                  <ChevronDown className="h-3 w-3 -rotate-90" />
                  All models
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 px-1">
            <div className="h-px bg-white/[0.055]" />
          </div>

          <div className="mt-3 space-y-0.5">
            <NavLink
              icon={<Layers className="sidebar-icon h-[15px] w-[15px]" />}
              label="Model catalog"
              active={view === "models"}
              onClick={() => handle(() => onNavigate("models"))}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="relative px-2.5 pb-3" ref={profileRef}>
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.065] bg-white/[0.035] px-2.5 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/40">
                <Zap className="h-3 w-3 text-[#ff79b3]" />
                Credits
              </div>
              <div className="mt-0.5 text-[13px] font-bold tracking-tight text-white">60 cr</div>
            </div>
            <span
              className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[8.5px] font-semibold uppercase tracking-[0.08em] text-white/40"
              title="Credits are illustrative UI only. Actual usage is billed by fal."
            >
              Demo
            </span>
          </div>

          <button
            type="button"
            onClick={() => setProfileOpen((value) => !value)}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            className="ring-focus flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-white/[0.05]"
          >
            <span className="relative grid h-8 w-8 flex-none place-items-center rounded-full bg-gradient-to-br from-[#2c2438] to-[#14111b] text-[12px] font-bold text-white/85 ring-1 ring-white/15">
              G
              <span
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b0a0f]",
                  health?.falConfigured && !healthFailed ? "bg-[#3ddc97]" : "bg-[#8a8497]",
                )}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-white/90">Guest</span>
              <span className="block truncate text-[10px] text-white/40">Local session</span>
            </span>
            <ChevronUp
              className={cn("h-3.5 w-3.5 text-white/35 transition", profileOpen && "rotate-180")}
            />
          </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute bottom-[64px] left-2.5 right-2.5 z-50 rounded-2xl border border-white/10 bg-[#18141f] p-2 shadow-[0_24px_54px_-12px_rgba(0,0,0,0.9)]"
            >
              <div className="px-2.5 pb-2 pt-1.5">
                <div className="text-[11.5px] font-semibold text-white">Guest workspace</div>
                <div className="mt-1 font-mono text-[9.5px] text-white/35">
                  ID {getClientId().slice(0, 8)}…{getClientId().slice(-4)}
                </div>
                <div className="mt-2 text-[10.5px] leading-relaxed text-white/45">
                  History is stored on this server and keyed to this browser. No sign-in is required.
                </div>
              </div>
              <div className="my-1 h-px bg-white/[0.07]" />
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[10.5px]">
                <span className="text-white/45">fal API</span>
                <span
                  className={cn(
                    "flex items-center gap-1.5 font-semibold",
                    health?.falConfigured && !healthFailed ? "text-[#65e6b0]" : "text-[#ffb27a]",
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      health?.falConfigured && !healthFailed ? "bg-[#3ddc97]" : "bg-[#ff9d5c]",
                    )}
                  />
                  {healthFailed ? "API offline" : health?.falConfigured ? "Connected" : "Key missing"}
                </span>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  onOpenHelp();
                }}
                className="menu-item mt-1"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                How ArtPiece works
              </button>
              <a
                role="menuitem"
                href="https://fal.ai/models"
                target="_blank"
                rel="noreferrer noopener"
                className="menu-item"
              >
                <Sparkles className="h-3.5 w-3.5" />
                fal model docs
              </a>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function NavLink({
  icon,
  label,
  active = false,
  trailing,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  trailing?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className="sidebar-link ring-focus" data-active={active} onClick={onClick}>
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {trailing}
    </button>
  );
}

function GroupToggle({
  label,
  icon,
  open,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="sidebar-link ring-focus !text-white/80"
    >
      <span className="sidebar-icon text-white/50">{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      <ChevronDown
        className={cn("h-3 w-3 flex-none text-white/35 transition-transform duration-200", open && "rotate-180")}
      />
    </button>
  );
}

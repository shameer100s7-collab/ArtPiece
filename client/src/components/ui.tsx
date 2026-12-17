import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "../lib/utils";

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-[11px] bg-gradient-to-br from-[#ff3b9a] via-[#c33df0] to-[#5b3df5] shadow-[0_8px_22px_-8px_rgba(240,68,143,0.9)]">
        <span className="absolute inset-0 opacity-70 [background:radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.55),transparent_45%)]" />
        <svg viewBox="0 0 24 24" className="relative h-[19px] w-[19px]" fill="none" aria-hidden="true">
          <path
            d="M12 3.2c.5 4.2 2 5.7 6.2 6.2-4.2.5-5.7 2-6.2 6.2-.5-4.2-2-5.7-6.2-6.2 4.2-.5 5.7-2 6.2-6.2Z"
            fill="white"
          />
          <path
            d="M17.6 14.1c.25 2.05.98 2.78 3.04 3.04-2.06.25-2.79.98-3.04 3.04-.25-2.06-.98-2.79-3.04-3.04 2.06-.26 2.79-.99 3.04-3.04Z"
            fill="white"
            fillOpacity="0.82"
          />
        </svg>
      </span>
      {!compact && (
        <span className="flex items-baseline gap-1.5">
          <span className="text-[18px] font-extrabold leading-none tracking-[-0.045em] text-white">
            ArtPiece
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[8px] font-bold uppercase leading-none tracking-[0.12em] text-white/55">
            AI
          </span>
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dropdown menu (custom, keyboard-dismissable)
// ---------------------------------------------------------------------------

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
  group?: string;
}

interface SelectMenuProps<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  icon?: ReactNode;
  size?: "xs" | "sm" | "md";
  direction?: "up" | "down";
  align?: "left" | "right";
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  panelClassName?: string;
  renderValue?: (option: SelectOption<T> | undefined, value: T) => ReactNode;
}

export function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  icon,
  size = "sm",
  direction = "down",
  align = "left",
  disabled = false,
  className,
  buttonClassName,
  panelClassName,
  renderValue,
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // The panel is rendered in a portal with fixed coordinates so it is never
  // clipped by card/hero overflow or scroll containers.
  useLayoutEffect(() => {
    if (!open) {
      setPanelStyle({ visibility: "hidden" });
      return;
    }
    const place = () => {
      const button = buttonRef.current;
      const panel = panelRef.current;
      if (!button || !panel) return;
      const rect = button.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const gap = 6;
      const margin = 8;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const height = Math.min(panelRect.height, 300);
      const preferUp = direction === "up";
      let placeUp = preferUp ? spaceAbove >= Math.min(height, 140) || spaceAbove > spaceBelow : false;
      if (!placeUp && !preferUp && spaceBelow < height && spaceAbove > spaceBelow) placeUp = true;

      let top = placeUp ? rect.top - gap - height : rect.bottom + gap;
      top = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

      let left = align === "right" ? rect.right - panelRect.width : rect.left;
      left = Math.max(margin, Math.min(left, window.innerWidth - margin - panelRect.width));

      setPanelStyle({
        position: "fixed",
        top: Math.round(top),
        left: Math.round(left),
        visibility: "visible",
        ...(size === "md" ? { minWidth: Math.round(rect.width) } : {}),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, direction, align, size, options.length]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const buttonBase =
    size === "xs"
      ? "control-chip max-w-full"
      : size === "md"
        ? "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.045] px-3 text-[12.5px] font-medium text-[#ece8f5] transition hover:border-white/20 hover:bg-white/[0.07]"
        : "flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.04] px-2.5 text-[11.5px] font-medium text-[#d2ccdf] transition hover:border-white/15 hover:bg-white/[0.07]";

  return (
    <div ref={rootRef} className={cn("relative inline-flex max-w-full", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        data-open={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(buttonBase, "ring-focus", disabled && "cursor-not-allowed opacity-50", buttonClassName)}
      >
        {icon && <span className="flex-none opacity-80">{icon}</span>}
        <span className="truncate">
          {renderValue ? renderValue(selected, value) : (selected?.label ?? value)}
        </span>
        {size !== "xs" && (
          <ChevronDown
            className={cn("ml-auto h-3.5 w-3.5 flex-none opacity-55 transition", open && "rotate-180")}
          />
        )}
        {size === "xs" && (
          <ChevronDown
            className={cn("h-2.5 w-2.5 flex-none opacity-50 transition", open && "rotate-180")}
          />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="listbox"
            aria-label={ariaLabel}
            style={panelStyle}
            className={cn(
              "menu-panel",
              size === "md" ? "min-w-[220px]" : "min-w-[186px]",
              size === "xs" && "min-w-[172px]",
              panelClassName,
            )}
          >
            {options.map((option, index) => {
              const showGroup = option.group && option.group !== options[index - 1]?.group;
              return (
                <div key={option.value}>
                  {showGroup && (
                    <div className="px-2 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.12em] text-white/35">
                      {option.group}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={option.value === value}
                    data-selected={option.value === value}
                    className="menu-item ring-focus"
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{option.label}</span>
                      {option.hint && (
                        <span className="mt-0.5 block truncate text-[10px] font-normal text-white/40">
                          {option.hint}
                        </span>
                      )}
                    </span>
                    {option.value === value && (
                      <Check className="h-3.5 w-3.5 flex-none text-[#ff78b3]" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
  busy?: boolean;
}

export function Modal({ open, onClose, children, className, labelledBy, busy = false }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, busy]);

  if (!open) return null;
  return createPortal(
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn("modal-panel", className)}
      >
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={busy}
          className="absolute right-3.5 top-3.5 z-10 icon-btn icon-btn-sm ring-focus"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Small bits
// ---------------------------------------------------------------------------

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("animate-spin", className ?? "h-3.5 w-3.5")} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-sans text-[9.5px] font-semibold text-white/55">
      {children}
    </kbd>
  );
}

const STATUS_TONES: Record<string, string> = {
  queued: "border-white/10 bg-white/[0.05] text-white/60",
  in_progress: "border-[#ff5aa4]/25 bg-[#ff2f8f]/10 text-[#ff9ac8]",
  waiting_for_input: "border-[#a78bfa]/30 bg-[#8b5cf6]/15 text-[#c9b8ff]",
  completed: "border-[#3ddc97]/25 bg-[#3ddc97]/10 text-[#71e8b6]",
  incomplete: "border-[#ffb45c]/25 bg-[#ff9d3c]/10 text-[#ffc17d]",
  failed: "border-[#ff6b7d]/25 bg-[#ff4d63]/10 text-[#ff9aa5]",
  cancelled: "border-white/10 bg-white/[0.05] text-white/55",
};

const STATUS_TEXT: Record<string, string> = {
  queued: "Queued",
  in_progress: "Creating",
  waiting_for_input: "Needs input",
  completed: "Complete",
  incomplete: "Incomplete",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const active = status === "queued" || status === "in_progress";
  return (
    <span
      className={cn("pill border", STATUS_TONES[status] ?? STATUS_TONES.queued, className)}
      data-status={status}
    >
      {active ? (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      ) : status === "waiting_for_input" ? (
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      ) : null}
      {STATUS_TEXT[status] ?? status}
    </span>
  );
}

export function EmptyOrb({ className }: { className?: string }) {
  return (
    <div className={cn("relative h-12 w-12", className)}>
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#ff3b9a]/30 via-[#8b5cf6]/20 to-transparent blur-md" />
      <div className="relative grid h-full w-full place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#ff8fc0]">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M12 3.2c.5 4.2 2 5.7 6.2 6.2-4.2.5-5.7 2-6.2 6.2-.5-4.2-2-5.7-6.2-6.2 4.2-.5 5.7-2 6.2-6.2Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Image as ImageIcon,
  ImagePlus,
  Monitor,
  RectangleHorizontal,
  Send,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { ASPECT_OPTIONS, MAX_PROMPT_LENGTH } from "../data/catalog";
import { cn } from "../lib/utils";
import type {
  AspectRatio,
  GenerationSettings,
  ReferenceDraft,
  Resolution,
} from "../types";
import { SelectMenu, Spinner, type SelectOption } from "./ui";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const IMAGE_RESOLUTIONS: Resolution[] = ["1080p", "2K", "4K"];

export type FollowUpMode = "auto" | "image" | "edit";

export interface FollowUpPayload {
  prompt: string;
  mode: FollowUpMode;
  settings: GenerationSettings;
  reference: ReferenceDraft | null;
}

interface FollowUpComposerProps {
  conversationId: string;
  defaultSettings?: GenerationSettings;
  disabledReason: string | null;
  blockedReason: string | null;
  injectedPrompt?: { text: string; token: number } | null;
  onSend: (payload: FollowUpPayload) => Promise<void>;
}

const QUICK_PROMPTS = [
  "Make the lighting more cinematic",
  "Try a bolder, editorial style",
  "Add soft film grain and richer contrast",
];

function safeResolution(value: string | undefined): Resolution {
  return value === "2K" || value === "4K" ? value : "1080p";
}

export function FollowUpComposer({
  conversationId,
  defaultSettings,
  disabledReason,
  blockedReason,
  injectedPrompt,
  onSend,
}: FollowUpComposerProps) {
  const [mode, setMode] = useState<FollowUpMode>("auto");
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const [reference, setReference] = useState<ReferenceDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const blobRef = useRef<string | null>(null);

  // Reset for a newly opened conversation.
  useEffect(() => {
    setMode("auto");
    setPrompt("");
    setError(null);
    setBusy(false);
    setAspectRatio(defaultSettings?.aspectRatio ?? "16:9");
    setResolution(safeResolution(defaultSettings?.resolution));
    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }
    setReference(null);
    // Intentionally only react to a conversation change, not to every settings update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(
    () => () => {
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    },
    [],
  );

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 118)}px`;
  }, [prompt]);

  // Let the stage inject a suggested prompt.
  useEffect(() => {
    if (!injectedPrompt) return;
    setPrompt(injectedPrompt.text);
    setMode("auto");
    setError(null);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 30);
  }, [injectedPrompt]);

  const blocked = disabledReason ?? blockedReason;

  function changeMode(next: FollowUpMode) {
    setMode(next);
    setError(null);
  }

  function handleFile(file: File | undefined | null) {
    if (!file) return;
    setError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Unsupported file type. Choose a PNG, JPEG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("That image is larger than 10 MB. Choose a smaller file.");
      return;
    }
    if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    const previewUrl = URL.createObjectURL(file);
    blobRef.current = previewUrl;
    setReference({ kind: "file", file, previewUrl, name: file.name });
    setMode((current) => (current === "auto" ? "edit" : current));
  }

  function clearReference() {
    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }
    setReference(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit() {
    if (busy) return;
    setError(null);
    if (blocked) {
      setError(blocked);
      return;
    }
    if (!prompt.trim()) {
      setError("Write a message or a prompt first.");
      return;
    }
    if (mode === "edit" && !reference) {
      setError("Attach an image to edit, or use Auto to refine the latest image in this conversation.");
      return;
    }
    setBusy(true);
    try {
      const settings: GenerationSettings = {
        aspectRatio,
        resolution: safeResolution(resolution),
      };
      await onSend({ prompt: prompt.trim(), mode, settings, reference: mode === "edit" ? reference : null });
      // Sent successfully: clear the composer for the next follow-up.
      setPrompt("");
      clearReference();
      setMode("auto");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send that message.");
    } finally {
      setBusy(false);
    }
  }

  const modeOptions: SelectOption[] = [
    { value: "auto", label: "Auto · refine latest", hint: "Edits the latest image in this chat, or creates a new one" },
    { value: "image", label: "New image", hint: "Generate a fresh image from this prompt" },
    { value: "edit", label: "Edit attached", hint: "Edit the image you attach to this message" },
  ];

  const aspectOptions: SelectOption[] = ASPECT_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  }));
  const resolutionOptions: SelectOption[] = IMAGE_RESOLUTIONS.map((value) => ({ value, label: value }));

  const placeholder =
    mode === "image"
      ? "Describe the image to generate…"
      : mode === "edit"
        ? "Describe how to change the attached image…"
        : "Describe a change, a new variation, or start a fresh idea…";

  const sendDisabled = busy || Boolean(blocked) || !prompt.trim();

  return (
    <div className="prompt-panel">
      <div className="composer !rounded-2xl !p-2.5">
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          className="hidden"
          onChange={(event) => {
            handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        <div className="flex items-center justify-between gap-2 px-0.5 pb-1">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/35">
            <Sparkles className="h-3.5 w-3.5 text-[#ff86bb]" />
            Continue creating
          </span>
          {reference && (
            <span className="ref-chip">
              <img src={reference.previewUrl} alt="" className="h-6 w-6 flex-none rounded-md object-cover" />
              <span className="truncate">
                {reference.kind === "file" ? reference.name : reference.title}
              </span>
              <button
                type="button"
                aria-label="Remove attached image"
                onClick={clearReference}
                disabled={busy}
                className="grid h-4 w-4 flex-none place-items-center rounded-full text-white/55 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          )}
        </div>

        <textarea
          ref={textareaRef}
          className="composer-prompt no-scrollbar !min-h-[46px] !max-h-[118px] !py-1.5"
          rows={2}
          maxLength={MAX_PROMPT_LENGTH}
          placeholder={placeholder}
          aria-label="Follow-up message"
          value={prompt}
          onChange={(event) => {
            setError(null);
            setPrompt(event.target.value);
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !sendDisabled) {
              event.preventDefault();
              void submit();
            }
          }}
        />

        {!prompt && !busy && !blocked && (
          <div className="no-scrollbar -mx-0.5 mb-1.5 flex gap-1.5 overflow-x-auto px-0.5 pb-0.5">
            {QUICK_PROMPTS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  setPrompt(suggestion);
                  window.setTimeout(() => textareaRef.current?.focus(), 20);
                }}
                className="flex-none rounded-full border border-white/[0.08] bg-white/[0.035] px-2.5 py-1 text-[10px] font-medium text-white/55 transition hover:border-white/20 hover:text-white"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        <div className="composer-config !mt-1 !pt-2">
          <SelectMenu
            ariaLabel="Follow-up action"
            value={mode}
            options={modeOptions}
            onChange={(value) => changeMode(value as FollowUpMode)}
            size="xs"
            direction="up"
            icon={
              mode === "edit" ? (
                <Wand2 className="h-3 w-3" />
              ) : mode === "image" ? (
                <ImageIcon className="h-3 w-3" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )
            }
            buttonClassName={mode === "auto" ? undefined : "!bg-[#ff2f8f]/12 !text-[#ff9ac8]"}
            panelClassName="min-w-[244px]"
          />

          {mode !== "auto" && (
            <>
              <SelectMenu
                ariaLabel="Aspect ratio"
                value={aspectRatio}
                options={aspectOptions}
                onChange={(value) => setAspectRatio(value as AspectRatio)}
                size="xs"
                direction="up"
                icon={<RectangleHorizontal className="h-3 w-3" />}
                panelClassName="min-w-[112px]"
              />
              <SelectMenu
                ariaLabel="Resolution"
                value={resolution}
                options={resolutionOptions}
                onChange={(value) => setResolution(value as Resolution)}
                size="xs"
                direction="up"
                icon={<Monitor className="h-3 w-3" />}
                panelClassName="min-w-[112px]"
              />
            </>
          )}

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              className="composer-tool ring-focus !px-1.5"
              aria-label="Attach an image"
              title="Attach an image to edit"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <ImagePlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className={cn("generate-btn ring-focus !h-8 !w-8 !rounded-[10px] !p-0")}
              aria-label="Send message"
              disabled={sendDisabled}
              onClick={submit}
              title={
                blocked ??
                (busy
                  ? "Sending…"
                  : !prompt.trim()
                    ? "Write a message first"
                    : "Send (Ctrl/⌘ + Enter)")
              }
            >
              {busy ? <Spinner className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {blocked && !error && (
          <p className="mt-2 px-1 text-[10.5px] leading-relaxed text-[#ffc17d]/80">{blocked}</p>
        )}
        {error && (
          <div className="composer-error !mt-2" role="alert">
            <AlertCircle className="mt-[1px] h-3.5 w-3.5 flex-none" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}

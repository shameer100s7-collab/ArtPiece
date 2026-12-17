import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ImagePlus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  ASPECT_OPTIONS,
  MAX_PROMPT_LENGTH,
  MODE_CONFIG,
  type ToolPreset,
} from "../data/catalog";
import { resolveMediaUrl } from "../lib/api";
import { cn } from "../lib/utils";
import type {
  AspectRatio,
  CreationRecord,
  GenerationSettings,
  Resolution,
} from "../types";
import { Modal, Spinner } from "./ui";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type ToolRunPayload = {
  preset: ToolPreset;
  prompt: string;
  settings: GenerationSettings;
  source?: { kind: "upload"; file: File } | { kind: "creation"; creationId: string };
};

interface ToolRunnerModalProps {
  preset: ToolPreset | null;
  creations: CreationRecord[];
  disabledReason: string | null;
  onClose: () => void;
  onRun: (payload: ToolRunPayload) => Promise<void>;
}

export function ToolRunnerModal({
  preset,
  creations,
  disabledReason,
  onClose,
  onRun,
}: ToolRunnerModalProps) {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [resolution, setResolution] = useState<Resolution>("2K");
  const [sourceTab, setSourceTab] = useState<"upload" | "creations">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [creationId, setCreationId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlRef = useRef<string | null>(null);

  const imageCreations = useMemo(
    () => creations.filter((creation) => creation.mediaType === "image"),
    [creations],
  );

  // Reset local state whenever a different tool is opened.
  useEffect(() => {
    if (!preset) return;
    const modeConfig = MODE_CONFIG[preset.mode];
    setPrompt(preset.prompt);
    setAspectRatio(preset.aspectRatio ?? "16:9");
    setResolution(preset.resolution ?? modeConfig.defaultResolution);
    setSourceTab("upload");
    setFile(null);
    setFilePreview(null);
    setCreationId(null);
    setError(null);
    setBusy(false);
    setDragging(false);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, [preset]);

  // Revoke any object URL on unmount.
  useEffect(
    () => () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    },
    [],
  );

  if (!preset) return null;

  const activePreset: ToolPreset = preset;
  const needsReference = Boolean(preset.needsReference);
  const selectedCreation = imageCreations.find((creation) => creation.id === creationId) ?? null;
  const hasSource = Boolean(file || selectedCreation);
  const previewUrl =
    sourceTab === "upload"
      ? filePreview
      : selectedCreation
        ? resolveMediaUrl(selectedCreation.url)
        : null;

  function acceptFile(next: File | undefined | null) {
    if (!next) return;
    setError(null);
    if (!ACCEPTED_TYPES.includes(next.type)) {
      setError("Unsupported file type. Choose a PNG, JPEG, WebP, or GIF image.");
      return;
    }
    if (next.size > MAX_UPLOAD_BYTES) {
      setError("That image is larger than 10 MB. Choose a smaller file.");
      return;
    }
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const objectUrl = URL.createObjectURL(next);
    blobUrlRef.current = objectUrl;
    setFile(next);
    setFilePreview(objectUrl);
    setCreationId(null);
  }

  function clearSource() {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setFile(null);
    setFilePreview(null);
    setCreationId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleRun() {
    if (busy) return;
    setError(null);
    if (!prompt.trim()) {
      setError("Describe what you want to generate.");
      return;
    }
    if (needsReference && !hasSource) {
      setError("Upload an image or choose one of your creations first.");
      return;
    }
    if (disabledReason) return;
    setBusy(true);
    try {
      const settings: GenerationSettings = { aspectRatio, resolution };
      let source: ToolRunPayload["source"];
      if (needsReference) {
        if (sourceTab === "upload" && file) source = { kind: "upload", file };
        else if (sourceTab === "creations" && creationId) source = { kind: "creation", creationId };
      }
      await onRun({ preset: activePreset, prompt: prompt.trim(), settings, source });
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Could not start this tool.");
      setBusy(false);
    }
  }

  const canRun = Boolean(prompt.trim()) && (!needsReference || hasSource) && !busy && !disabledReason;

  return (
    <Modal open={Boolean(preset)} onClose={onClose} busy={busy} labelledBy="tool-runner-title" className="!w-[min(100%,800px)]">
      <div className="p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start gap-3 pr-8">
          <span className="relative h-12 w-12 flex-none overflow-hidden rounded-2xl border border-white/10">
            <img src={preset.image} alt="" className="h-full w-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          </span>
          <div className="min-w-0">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#ff7fb6]">
              {preset.mode === "edit" ? "Image editing workflow" : "Image workflow"}
            </div>
            <h2
              id="tool-runner-title"
              className="mt-0.5 text-[21px] font-bold leading-tight tracking-[-0.035em] text-white"
            >
              {preset.title}
            </h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-white/45">{preset.description}</p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          {/* Source column (only for tools that need a reference) */}
          {needsReference && (
            <div className="min-w-0">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-white/45">
                  Source image <span className="text-[#ff7fb6]">*</span>
                </span>
                {hasSource && (
                  <button
                    type="button"
                    onClick={clearSource}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/45 transition hover:text-white"
                  >
                    <X className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                className="hidden"
                onChange={(event) => {
                  acceptFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />

              {previewUrl ? (
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#08070c]">
                  <div className="grid aspect-[4/3] place-items-center">
                    <img src={previewUrl} alt="Source preview" className="h-full w-full object-contain" />
                  </div>
                  <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/60 px-2 py-1 text-[8.5px] font-bold uppercase tracking-[0.1em] text-white/80 backdrop-blur">
                    Original
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur transition hover:bg-black/85"
                  >
                    <Upload className="h-3 w-3" />
                    Replace
                  </button>
                </div>
              ) : sourceTab === "upload" ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    acceptFile(event.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 text-center transition",
                    dragging
                      ? "border-[#ff5aa4] bg-[#ff2f8f]/10"
                      : "border-white/15 bg-white/[0.025] hover:border-white/30 hover:bg-white/[0.045]",
                  )}
                >
                  <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] text-[#ff8fc0]">
                    <ImagePlus className="h-5 w-5" />
                  </span>
                  <span className="text-[12px] font-semibold text-white/85">
                    Drop an image or <span className="text-[#ff8fc0]">browse</span>
                  </span>
                  <span className="text-[10px] leading-relaxed text-white/35">
                    PNG, JPEG, WebP or GIF · up to 10 MB
                  </span>
                </button>
              ) : null}

              {imageCreations.length > 0 && (
                <div className="mt-3">
                  <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
                    {(["upload", "creations"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setSourceTab(tab)}
                        className={cn(
                          "rounded-lg px-2 py-1.5 text-[10.5px] font-semibold transition",
                          sourceTab === tab
                            ? "bg-white/10 text-white shadow-sm"
                            : "text-white/45 hover:text-white/80",
                        )}
                      >
                        {tab === "upload" ? "Upload image" : "My creations"}
                      </button>
                    ))}
                  </div>

                  {sourceTab === "creations" && (
                    <div className="grid max-h-[148px] grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                      {imageCreations.map((creation) => (
                        <button
                          key={creation.id}
                          type="button"
                          onClick={() => {
                            setError(null);
                            setCreationId(creation.id);
                          }}
                          aria-label={`Use creation: ${creation.title}`}
                          aria-pressed={creation.id === creationId}
                          className={cn(
                            "relative aspect-square overflow-hidden rounded-lg border transition",
                            creation.id === creationId
                              ? "border-[#ff5aa4] ring-2 ring-[#ff2f8f]/35"
                              : "border-white/10 hover:border-white/30",
                          )}
                        >
                          <img
                            src={resolveMediaUrl(creation.url)}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                          {creation.id === creationId && (
                            <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-[#ff2f8f] text-white">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Instruction column */}
          <div className={cn("min-w-0", !needsReference && "md:col-span-2")}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="tool-instruction"
                className="text-[10px] font-bold uppercase tracking-[0.11em] text-white/45"
              >
                {needsReference ? "Edit instruction" : "Creative brief"}
              </label>
              <span className="text-[10px] tabular-nums text-white/30">
                {prompt.length.toLocaleString()} / {MAX_PROMPT_LENGTH.toLocaleString()}
              </span>
            </div>
            <textarea
              id="tool-instruction"
              className="field-input no-scrollbar min-h-[122px] resize-none"
              maxLength={MAX_PROMPT_LENGTH}
              value={prompt}
              onChange={(event) => {
                setError(null);
                setPrompt(event.target.value);
              }}
              placeholder="Describe the result you want..."
            />

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1.5 block text-[9.5px] font-bold uppercase tracking-[0.11em] text-white/40">
                  Aspect ratio
                </span>
                <select
                  className="field-input !py-2"
                  value={aspectRatio}
                  onChange={(event) => setAspectRatio(event.target.value as AspectRatio)}
                >
                  {ASPECT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[9.5px] font-bold uppercase tracking-[0.11em] text-white/40">
                  Resolution
                </span>
                <select
                  className="field-input !py-2"
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value as Resolution)}
                >
                  {MODE_CONFIG[preset.mode].resolutions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ff86bb]" />
              <p className="text-[10.5px] leading-relaxed text-white/45">
                {needsReference
                  ? "You'll see a draggable Before / After comparison of the original and edited image in the workspace."
                  : "This opens a new conversation in the workspace, where you can refine the result with follow-ups."}
              </p>
            </div>
          </div>
        </div>

        {disabledReason && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#ffb45c]/20 bg-[#ff9d3c]/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-[#ffd9b3]/85">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ffc17d]" />
            <span>{disabledReason}</span>
          </div>
        )}
        {error && (
          <div className="composer-error" role="alert">
            <AlertCircle className="mt-[1px] h-3.5 w-3.5 flex-none" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse items-stretch gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl px-3 py-2 text-[12px] font-semibold text-white/55 transition hover:bg-white/[0.05] hover:text-white disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            className="generate-btn ring-focus !h-10 !rounded-xl !px-5 !text-[12.5px]"
            disabled={!canRun}
            onClick={handleRun}
            title={
              disabledReason ??
              (!prompt.trim()
                ? "Describe what you want to generate"
                : needsReference && !hasSource
                  ? "Add a source image first"
                  : undefined)
            }
          >
            {busy ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            {busy ? "Starting generation…" : `Run ${preset.title}`}
            {!busy && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </Modal>
  );
}

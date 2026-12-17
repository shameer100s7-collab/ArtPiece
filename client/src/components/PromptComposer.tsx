import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Dices,
  ImageIcon,
  ImagePlus,
  Monitor,
  RectangleHorizontal,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  ASPECT_OPTIONS,
  DEFAULT_MODEL,
  MAX_PROMPT_LENGTH,
  MODE_CONFIG,
  MODEL_OPTIONS,
  modelForTask,
  taskNeedsReference,
  type ModelTask,
  type ToolPreset,
} from "../data/catalog";
import { resolveMediaUrl } from "../lib/api";
import { cn } from "../lib/utils";
import type {
  AspectRatio,
  ComposerState,
  GenerationMode,
  GenerationTask,
  Resolution,
} from "../types";
import { SelectMenu, Spinner, type SelectOption } from "./ui";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

interface PromptComposerProps {
  state: ComposerState;
  onChange: (patch: Partial<ComposerState>) => void;
  onSubmit: () => void;
  loading: boolean;
  loadingLabel?: string | null;
  error?: string | null;
  disabledReason?: string | null;
  falReady?: boolean;
  variant: "hero" | "workspace";
}

export function PromptComposer({
  state,
  onChange,
  onSubmit,
  loading,
  loadingLabel,
  error,
  disabledReason,
  falReady = false,
  variant,
}: PromptComposerProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const config = MODE_CONFIG[state.mode];
  const needsReference = taskNeedsReference(state.task);
  const modelTask: ModelTask = needsReference ? "image-edit" : "text-to-image";
  const missingReference = needsReference && !state.reference;
  const combinedError = localError ?? error;

  // Grow the textarea with its content (capped by CSS max-height).
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 170)}px`;
  }, [state.prompt, state.mode]);

  useEffect(() => {
    setLocalError(null);
  }, [state.mode, state.task]);

  const modelOptions: SelectOption[] = useMemo(
    () =>
      MODEL_OPTIONS[modelTask].map((option) => ({
        value: option.id,
        label: option.label,
        hint: option.hint,
      })),
    [modelTask],
  );

  const taskOptions: SelectOption<GenerationTask>[] = config.tasks.map((task) => ({
    value: task.id,
    label: task.label,
  }));

  const resolutionOptions: SelectOption[] = config.resolutions.map((value) => ({
    value,
    label: value,
  }));

  const aspectOptions: SelectOption[] = ASPECT_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  }));

  function changeMode(mode: GenerationMode) {
    if (mode === state.mode) return;
    const nextConfig = MODE_CONFIG[mode];
    const nextTask: ModelTask = state.reference ? "image-edit" : (nextConfig.defaultTask as ModelTask);
    onChange({
      mode,
      task: nextTask,
      model: modelForTask(nextTask, state.model),
      resolution: nextConfig.defaultResolution,
    });
  }

  function changeTask(task: GenerationTask) {
    if (task === state.task) return;
    const nextNeedsReference = taskNeedsReference(task);
    const nextTask: ModelTask = nextNeedsReference ? "image-edit" : "text-to-image";
    onChange({
      task,
      reference: nextNeedsReference ? state.reference : null,
      model: modelForTask(nextTask, state.model),
    });
  }

  function handleFile(file: File | undefined | null) {
    if (!file) return;
    setLocalError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setLocalError("That file type is not supported. Choose a PNG, JPEG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setLocalError("That image is larger than 10 MB. Choose a smaller file.");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    onChange({
      reference: { kind: "file", file, previewUrl, name: file.name },
      task: "image-edit",
      model: modelForTask("image-edit", state.model),
    });
  }

  function removeReference() {
    const nextTask: ModelTask =
      state.mode === "edit" ? "image-edit" : taskNeedsReference(config.defaultTask) ? "image-edit" : "text-to-image";
    onChange({
      reference: null,
      task: nextTask,
      model: modelForTask(nextTask, state.model),
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function surpriseMe() {
    const pool = config.ideas;
    const alternatives = pool.filter((idea) => idea !== state.prompt);
    const pick = alternatives[Math.floor(Math.random() * alternatives.length)] ?? pool[0];
    setLocalError(null);
    onChange({ prompt: pick });
    window.setTimeout(() => textareaRef.current?.focus(), 30);
  }

  const generateDisabled = loading || !state.prompt.trim() || missingReference || Boolean(disabledReason);

  const buttonLabel = loading ? (loadingLabel ?? "Starting…") : "Generate";

  const disabledTitle = disabledReason
    ? disabledReason
    : missingReference
      ? "Add a source image first"
      : !state.prompt.trim()
        ? "Write a prompt to get started"
        : undefined;

  return (
    <div className={cn("composer", variant === "workspace" && "shadow-none")}>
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

      {/* Tabs + connection badge */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div role="tablist" aria-label="Generation type" className="flex items-center gap-4">
          {(["image", "edit"] as GenerationMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={state.mode === mode}
              data-active={state.mode === mode}
              className="composer-tab ring-focus"
              onClick={() => changeMode(mode)}
            >
              {mode === "edit" ? (
                <Wand2 className="h-3.5 w-3.5" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5" />
              )}
              {MODE_CONFIG[mode].tabLabel}
            </button>
          ))}
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.09em] text-white/45"
          title={
            falReady
              ? "Connected: generations call the fal queue API from the ArtPiece server using your FAL_KEY."
              : "Add FAL_KEY to server/.env to enable generation."
          }
        >
          <span className="relative flex h-1.5 w-1.5">
            {falReady && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3ddc97] opacity-60" />
            )}
            <span
              className={cn(
                "relative inline-flex h-1.5 w-1.5 rounded-full",
                falReady ? "bg-[#3ddc97]" : "bg-[#8a8497]",
              )}
            />
          </span>
          fal API
        </span>
      </div>

      {/* Prompt */}
      <textarea
        ref={textareaRef}
        id={variant === "hero" ? "prompt-textarea" : undefined}
        aria-label="Prompt"
        className="composer-prompt no-scrollbar"
        rows={2}
        maxLength={MAX_PROMPT_LENGTH}
        placeholder={needsReference ? config.editPlaceholder : config.placeholder}
        value={state.prompt}
        onChange={(event) => {
          setLocalError(null);
          onChange({ prompt: event.target.value });
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !generateDisabled) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />

      {/* Reference + ideas */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-0.5 pb-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {state.reference ? (
            <span className="ref-chip">
              <img
                src={resolveMediaUrl(state.reference.previewUrl)}
                alt=""
                className="h-6 w-6 flex-none rounded-md object-cover"
              />
              <span className="truncate">
                {state.reference.kind === "file" ? state.reference.name : state.reference.title}
              </span>
              <button
                type="button"
                aria-label="Remove reference image"
                onClick={removeReference}
                className="grid h-4 w-4 flex-none place-items-center rounded-full text-white/55 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ) : null}
          <button
            type="button"
            className={cn(
              "composer-tool ring-focus",
              missingReference && "!bg-[#ff2f8f]/10 !text-[#ff9ac8]",
            )}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {state.reference ? "Replace image" : missingReference ? "Add source image" : "Reference"}
          </button>
          <button
            type="button"
            className="composer-tool ring-focus"
            onClick={surpriseMe}
            title="Fill in a surprising idea"
          >
            <Dices className="h-3.5 w-3.5" />
            Surprise me
          </button>
        </div>
        <span
          className={cn(
            "ml-auto flex-none text-[10px] font-medium tabular-nums text-white/35",
            state.prompt.length > MAX_PROMPT_LENGTH * 0.9 && "text-[#ff9ac8]",
          )}
        >
          {state.prompt.length.toLocaleString()} / {MAX_PROMPT_LENGTH.toLocaleString()}
        </span>
      </div>

      {/* Config bar */}
      <div className="composer-config">
        <SelectMenu<GenerationTask>
          ariaLabel="Generation mode"
          value={state.task}
          options={taskOptions}
          onChange={changeTask}
          size="xs"
          icon={
            state.task === "image-edit" ? (
              <ImagePlus className="h-3 w-3" />
            ) : (
              <ImageIcon className="h-3 w-3" />
            )
          }
          panelClassName="min-w-[168px]"
        />

        <SelectMenu
          ariaLabel="Model"
          value={state.model}
          options={modelOptions}
          onChange={(model) => onChange({ model })}
          size="xs"
          icon={<Sparkles className="h-3 w-3" />}
          buttonClassName="max-w-[148px]"
          panelClassName="min-w-[244px]"
        />

        <SelectMenu
          ariaLabel="Resolution"
          value={state.resolution}
          options={resolutionOptions}
          onChange={(value) => onChange({ resolution: value as Resolution })}
          size="xs"
          icon={<Monitor className="h-3 w-3" />}
          panelClassName="min-w-[120px]"
        />

        <SelectMenu
          ariaLabel="Aspect ratio"
          value={state.aspectRatio}
          options={aspectOptions}
          onChange={(value) => onChange({ aspectRatio: value as AspectRatio })}
          size="xs"
          icon={<RectangleHorizontal className="h-3 w-3" />}
          panelClassName="min-w-[118px]"
        />

        <button
          type="button"
          className="generate-btn ring-focus ml-auto"
          disabled={generateDisabled}
          onClick={onSubmit}
          title={disabledTitle}
        >
          {loading ? <Spinner className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
          {buttonLabel}
        </button>
      </div>

      {combinedError && (
        <div className="composer-error" role="alert">
          <AlertCircle className="mt-[1px] h-3.5 w-3.5 flex-none" />
          <span>{combinedError}</span>
        </div>
      )}
    </div>
  );
}

/** Convert a ToolPreset into a composer state patch. */
export function patchFromPreset(preset: ToolPreset): Partial<ComposerState> {
  const config = MODE_CONFIG[preset.mode];
  const task: ModelTask = preset.task === "image-edit" ? "image-edit" : "text-to-image";
  return {
    mode: preset.mode,
    task,
    model: DEFAULT_MODEL[task],
    prompt: preset.prompt,
    aspectRatio: preset.aspectRatio ?? "16:9",
    resolution: preset.resolution ?? config.defaultResolution,
    reference: null,
  };
}

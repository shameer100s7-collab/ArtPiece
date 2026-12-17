import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Image as ImageIcon,
  Info,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  AUTO_MODEL_ENTRY,
  MODELS,
  type CatalogModel,
  type ModelTask,
} from "../data/catalog";
import { cn } from "../lib/utils";

interface ModelsViewProps {
  onTryModel: (model: CatalogModel) => void;
}

type ModelFilter = "all" | ModelTask;

export function ModelsView({ onTryModel }: ModelsViewProps) {
  const [filter, setFilter] = useState<ModelFilter>("all");
  const models = useMemo(
    () => MODELS.filter((model) => filter === "all" || model.task === filter),
    [filter],
  );

  return (
    <div className="page-wrap">
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-[linear-gradient(120deg,#171221_0%,#0e0c15_55%,#1b1021_100%)] p-6 sm:p-8">
        <div
          className="pointer-events-none absolute -right-24 -top-28 h-[320px] w-[320px] rounded-full opacity-70 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(240,68,143,0.35), transparent 65%)" }}
        />
        <div className="relative max-w-[680px]">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff7fb6]">
            <Sparkles className="h-3 w-3" />
            Model catalog · six fal endpoints
          </span>
          <h1 className="page-title mt-2">
            Six models. One <span className="text-gradient">direct line to fal.</span>
          </h1>
          <p className="mt-3 text-[12.5px] leading-relaxed text-white/50">
            ArtPiece calls each of these fal endpoints directly from its own server — no orchestration
            layer in between. Pick one and it is the exact model that renders your image.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5">
          <Info className="mt-0.5 h-3.5 w-3.5 flex-none text-[#ff86bb]" />
          <p className="max-w-[650px] text-[10.5px] leading-relaxed text-white/45">
            <span className="font-semibold text-white/70">How this works:</span> each card is one of the six
            models this workspace is allowed to call. Four turn text into images; two edit an image you
            upload or one you made here. Thumbnails are illustrative catalog art — your own results always
            come from fal.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
          {(
            [
              { id: "all", label: "All", icon: <Sparkles className="h-3 w-3" /> },
              { id: "text-to-image", label: "Text to image", icon: <ImageIcon className="h-3 w-3" /> },
              { id: "image-edit", label: "Editing", icon: <Wand2 className="h-3 w-3" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition",
                filter === item.id ? "bg-white/[0.1] text-white" : "text-white/45 hover:text-white/80",
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {models.map((model) => (
          <article
            key={model.id}
            className="card-surface group flex flex-col overflow-hidden rounded-[20px] transition duration-300 hover:-translate-y-1 hover:border-white/15 hover:shadow-[0_24px_50px_-24px_rgba(0,0,0,0.95)]"
          >
            <div className="relative aspect-[16/9] overflow-hidden">
              <img
                src={model.image}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.05]"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-[#0d0b13] via-transparent to-black/20" />
              <span className="model-badge !left-3 !top-3" data-tone={model.badge ?? "NEW"}>
                {model.badge ?? "NEW"}
              </span>
              <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/50 px-2.5 py-1 text-[9px] font-semibold text-white/75 backdrop-blur-md">
                {model.task === "image-edit" ? (
                  <Wand2 className="h-3 w-3" />
                ) : (
                  <ImageIcon className="h-3 w-3" />
                )}
                {model.task === "image-edit" ? "Image editing" : "Text to image"}
              </span>
              <div className="absolute inset-x-4 bottom-3">
                <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/50">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: model.providerColor }}
                  />
                  {model.provider}
                </span>
                <h2 className="mt-1 text-[20px] font-bold leading-tight tracking-[-0.035em] text-white">
                  {model.name}
                </h2>
              </div>
            </div>

            <div className="flex flex-1 flex-col p-4">
              <p className="text-[11.5px] leading-relaxed text-white/50">{model.description}</p>
              <code className="mt-3 block truncate rounded-lg border border-white/[0.06] bg-black/25 px-2 py-1.5 font-mono text-[9.5px] text-white/40">
                {model.id}
              </code>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[9px] font-semibold text-white/40">
                  Direct fal endpoint
                </span>
                <button
                  type="button"
                  onClick={() => onTryModel(model)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[10.5px] font-bold text-[#15101b] transition hover:bg-[#ffe3ef]"
                >
                  Use in Create
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="card-surface mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-[13.5px] font-bold tracking-[-0.02em] text-white">
            Not sure which to choose?
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Leave the model on <span className="text-white/70">Auto</span> and describe what you want. Auto
            uses FLUX.1 Schnell for new images and Nano Banana 2.1 Edit for edits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onTryModel(AUTO_MODEL_ENTRY)}
          className="generate-btn !h-9 !flex-none !rounded-xl !px-4"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Try Auto mode
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

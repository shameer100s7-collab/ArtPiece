import {
  ArrowRight,
  ArrowUpRight,
  ImagePlus,
  Scissors,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  CREATE_TILES,
  EDIT_TILES,
  FEATURED_TOOLS,
  TEMPLATES,
  type FeaturedTool,
  type TemplateItem,
  type ToolPreset,
} from "../data/catalog";

interface CreativeToolsProps {
  onOpenTool: (preset: ToolPreset) => void;
  onUseTemplate: (template: TemplateItem) => void;
  onOpenFeatured: (tool: FeaturedTool) => void;
}

export function CreativeTools({ onOpenTool, onUseTemplate, onOpenFeatured }: CreativeToolsProps) {
  return (
    <>
      <section aria-labelledby="creative-tools-heading" className="mt-6">
        <div className="section-heading">
          <div>
            <h2 id="creative-tools-heading" className="section-title">
              Creative Tools
            </h2>
            <p className="section-sub">Start from a workflow built for the way you want to create.</p>
          </div>
          <span className="hidden items-center gap-1.5 text-[10.5px] font-medium text-white/35 sm:flex">
            <Sparkles className="h-3 w-3 text-[#ff7fb6]" />
            Every tool calls a fal image model directly
          </span>
        </div>

        <div className="tools-grid">
          <ToolPanel
            icon={<Sparkles className="h-4 w-4" />}
            title="Create"
            subtitle="Turn ideas into images"
            tiles={CREATE_TILES}
            onOpen={onOpenTool}
          />
          <ToolPanel
            icon={<Scissors className="h-4 w-4" />}
            title="Image editing tools"
            subtitle="Upload, transform and restyle with a sentence"
            tiles={EDIT_TILES}
            onOpen={onOpenTool}
          />
        </div>
      </section>

      <section aria-labelledby="templates-heading" className="mt-7">
        <div className="section-heading">
          <div>
            <h2 id="templates-heading" className="section-title">
              Creative Templates
            </h2>
            <p className="section-sub">One click fills the prompt, model and format. Tweak anything.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className="template-card ring-focus"
              onClick={() => onUseTemplate(template)}
              aria-label={`Use the ${template.title} template`}
            >
              <img src={template.image} alt="" loading="lazy" />
              <span className="template-badge">{template.badge}</span>
              <span className="absolute inset-x-3 bottom-3 z-[2] block">
                <span className="block text-[14px] font-bold leading-tight tracking-[-0.025em] text-white sm:text-[15px]">
                  {template.title}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2 text-[10.5px] text-white/55">
                  {template.subtitle}
                  <ArrowUpRight className="h-3.5 w-3.5 -translate-x-1 text-white/60 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="featured-tools-heading" className="mt-7">
        <div className="section-heading">
          <div>
            <h2 id="featured-tools-heading" className="section-title">
              Featured Generation Tools
            </h2>
            <p className="section-sub">The most-used workflows, refined for real creative work.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {FEATURED_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className="featured-tool card-surface ring-focus"
              onClick={() => onOpenFeatured(tool)}
            >
              <span className="featured-tool-art">
                <img src={tool.image} alt="" loading="lazy" />
              </span>
              <span className="flex flex-1 flex-col justify-center px-3 py-4 text-left md:py-3.5 md:pl-1 md:pr-4">
                <span className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#ff7fb6]">
                  {tool.kicker}
                </span>
                <span className="mt-1.5 text-[15px] font-bold leading-tight tracking-[-0.03em] text-white">
                  {tool.title}
                </span>
                <span className="mt-1.5 text-[10.5px] leading-relaxed text-white/50 md:line-clamp-2">
                  {tool.description}
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-white/80">
                  Open tool
                  <ArrowRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function ToolPanel({
  icon,
  title,
  subtitle,
  tiles,
  onOpen,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  tiles: ToolPreset[];
  onOpen: (preset: ToolPreset) => void;
}) {
  return (
    <div className="tool-panel card-surface">
      <div className="mb-3.5 flex items-center gap-2.5">
        <span className="tool-panel-icon">{icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-bold leading-tight tracking-[-0.025em] text-white">{title}</h3>
          <p className="mt-0.5 truncate text-[10.5px] text-white/45">{subtitle}</p>
        </div>
        <span className="hidden h-7 w-7 flex-none place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/55 sm:grid">
          {title === "Create" ? (
            <ImagePlus className="h-3.5 w-3.5" />
          ) : (
            <Wand2 className="h-3.5 w-3.5" />
          )}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            className="tool-tile ring-focus"
            onClick={() => onOpen(tile)}
            title={tile.description}
            aria-label={`${tile.title} — ${tile.description}`}
          >
            <img src={tile.image} alt="" loading="lazy" />
            <span className="tool-tile-shade" />
            <span className="tool-tile-title">{tile.title}</span>
            <span className="tool-tile-arrow">
              <ArrowUpRight className="h-3 w-3" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

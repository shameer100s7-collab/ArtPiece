import { ArrowRight, ArrowUpRight } from "lucide-react";
import { HOME_FEATURED_MODEL, HOME_MODELS, type CatalogModel } from "../data/catalog";

interface FeaturedModelsProps {
  onTryModel: (model: CatalogModel) => void;
  onViewAll: () => void;
}

export function FeaturedModels({ onTryModel, onViewAll }: FeaturedModelsProps) {
  const featured = HOME_FEATURED_MODEL;

  return (
    <section aria-labelledby="featured-models-heading" className="mt-5">
      <div className="section-heading">
        <div>
          <h2 id="featured-models-heading" className="section-title">
            New &amp; Featured Models
          </h2>
          <p className="section-sub">
            Six fal models, called directly. Pick one to load it into the composer — it is the exact
            endpoint that will render your image.
          </p>
        </div>
        <button type="button" className="section-link ring-focus rounded-md" onClick={onViewAll}>
          View all models
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="featured-grid">
        {/* Large editorial card */}
        <button
          type="button"
          className="model-card featured-large ring-focus"
          onClick={() => onTryModel(featured)}
          aria-label={`Create with ${featured.name}`}
        >
          <img src={featured.image} alt="" loading="eager" />
          <span className="model-card-shade" />
          <span className="featured-large-art-text" aria-hidden="true">
            ARTPIECE
            <span>AI</span>
          </span>
          <span className="model-badge !z-[5]" data-tone="NEW">
            NEW
          </span>
          <span className="featured-large-copy">
            <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-white/50">
              {featured.provider} · Featured model
            </span>
            <h3 className="!mt-1.5">{featured.name}</h3>
            <p>{featured.description}</p>
            <span className="featured-try">
              Try it
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </span>
        </button>

        {/* Small cards */}
        {HOME_MODELS.map((model) => (
          <button
            key={model.id}
            type="button"
            className="model-card ring-focus"
            onClick={() => onTryModel(model)}
            aria-label={`${model.name} — ${model.description} Create with this model.`}
          >
            <img src={model.image} alt="" loading="lazy" />
            <span className="model-card-shade" />
            <span className="model-badge !z-[5]" data-tone={model.badge ?? "NEW"}>
              {model.badge ?? "NEW"}
            </span>
            <span className="model-name">{model.name}</span>
            <span className="model-hover" aria-hidden="true">
              <span className="block text-[12px] font-bold leading-tight text-white">{model.name}</span>
              <span className="mt-1 block text-[10px] leading-relaxed text-white/60">
                {model.description}
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-[#ff86bb]">
                Try model
                <ArrowUpRight className="h-3 w-3" />
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

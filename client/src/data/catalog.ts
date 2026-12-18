import type { AspectRatio, GenerationMode, GenerationTask, Resolution } from "../types";

/** Pseudo-id sent for "Auto": the server picks the default endpoint for the task. */
export const AUTO_MODEL = "auto";
export const AUTO_MODEL_LABEL = "Auto — best available";

export type ModelTask = "text-to-image" | "image-edit";

export interface CatalogModel {
  /** fal endpoint id, sent to the server as `modelId`. */
  id: string;
  name: string;
  provider: string;
  task: ModelTask;
  mode: GenerationMode;
  badge?: "NEW" | "FEATURED";
  description: string;
  image: string;
  providerColor: string;
  homeOrder?: number;
  sidebar?: boolean;
}

/**
 * The only six fal endpoints ArtPiece is allowed to call. Every entry here is a
 * real, direct fal queue endpoint; `id` is the exact endpoint id sent to the API.
 */
export const MODELS: CatalogModel[] = [
  {
    id: "openai/gpt-image-2",
    name: "GPT Image 2",
    provider: "OpenAI",
    task: "text-to-image",
    mode: "image",
    badge: "NEW",
    description: "Higher quality, better details, more creative possibilities.",
    image: "/assets/featured-card.jpg",
    providerColor: "#ff5c7a",
    sidebar: true,
  },
  {
    id: "google/nano-banana-2.1",
    name: "Nano Banana 2.1",
    provider: "Google",
    task: "text-to-image",
    mode: "image",
    badge: "NEW",
    description: "Expressive, prompt-driven images with flexible aspect ratios up to 4K.",
    image: "/assets/model-ideogram.jpg",
    providerColor: "#60a5fa",
    homeOrder: 1,
    sidebar: true,
  },
  {
    id: "fal-ai/flux/dev",
    name: "FLUX.1 Dev",
    provider: "Black Forest Labs",
    task: "text-to-image",
    mode: "image",
    badge: "FEATURED",
    description: "Higher-fidelity FLUX renders with more inference steps.",
    image: "/assets/model-flux.jpg",
    providerColor: "#fb7185",
    homeOrder: 2,
    sidebar: true,
  },
  {
    id: "fal-ai/flux/schnell",
    name: "FLUX.1 Schnell",
    provider: "Black Forest Labs",
    task: "text-to-image",
    mode: "image",
    badge: "FEATURED",
    description: "Fast, low-cost drafts with strong prompt adherence.",
    image: "/assets/model-sunburst.jpg",
    providerColor: "#fb7185",
    homeOrder: 3,
    sidebar: true,
  },
  {
    id: "google/nano-banana-2.1/edit",
    name: "Nano Banana 2.1 Edit",
    provider: "Google",
    task: "image-edit",
    mode: "edit",
    badge: "NEW",
    description: "Edit any photo with a plain-language instruction, up to 4K.",
    image: "/assets/model-grok.jpg",
    providerColor: "#60a5fa",
    homeOrder: 4,
    sidebar: true,
  },
  {
    id: "openai/gpt-image-2/edit",
    name: "GPT Image 2 Edit",
    provider: "OpenAI",
    task: "image-edit",
    mode: "edit",
    badge: "FEATURED",
    description: "Precise GPT Image edits from your uploaded or generated reference.",
    image: "/assets/model-mai.jpg",
    providerColor: "#ff5c7a",
    homeOrder: 5,
    sidebar: true,
  },
];

export const HOME_FEATURED_MODEL =
  MODELS.find((model) => model.id === "openai/gpt-image-2") ?? MODELS[0];

/** Five cards alongside the large featured card on the home page. */
export const HOME_MODELS = MODELS.filter((model) => model.homeOrder !== undefined).sort(
  (a, b) => (a.homeOrder ?? 0) - (b.homeOrder ?? 0),
);

/** Pseudo-model used by "Auto" buttons; `handleTryModel` treats AUTO_MODEL specially. */
export const AUTO_MODEL_ENTRY: CatalogModel = {
  ...HOME_FEATURED_MODEL,
  id: AUTO_MODEL,
  name: "Auto",
  description: "Picks FLUX.1 Schnell for new images and Nano Banana 2.1 Edit for edits.",
};

export const SIDEBAR_MODELS = MODELS.filter((model) => model.sidebar);

export interface ModelOption {
  id: string;
  label: string;
  hint: string;
}

export const MODEL_OPTIONS: Record<ModelTask, ModelOption[]> = {
  "text-to-image": [
    { id: "openai/gpt-image-2", label: "GPT Image 2", hint: "OpenAI · detailed, up to 4K" },
    {
      id: "google/nano-banana-2.1",
      label: "Nano Banana 2.1",
      hint: "Google · flexible aspect ratios",
    },
    { id: "fal-ai/flux/dev", label: "FLUX.1 Dev", hint: "Black Forest Labs · high fidelity" },
    { id: "fal-ai/flux/schnell", label: "FLUX.1 Schnell", hint: "Black Forest Labs · fast drafts" },
    {
      id: AUTO_MODEL,
      label: AUTO_MODEL_LABEL,
      hint: "Uses FLUX.1 Schnell for new images",
    },
  ],
  "image-edit": [
    {
      id: "google/nano-banana-2.1/edit",
      label: "Nano Banana 2.1 Edit",
      hint: "Google · natural-language edits",
    },
    {
      id: "openai/gpt-image-2/edit",
      label: "GPT Image 2 Edit",
      hint: "OpenAI · precise reference edits",
    },
    {
      id: AUTO_MODEL,
      label: AUTO_MODEL_LABEL,
      hint: "Uses Nano Banana 2.1 Edit",
    },
  ],
};

export const DEFAULT_MODEL: Record<ModelTask, string> = {
  "text-to-image": "openai/gpt-image-2",
  "image-edit": "google/nano-banana-2.1/edit",
};

export function modelDisplayName(id: string | undefined | null): string {
  if (!id || id === AUTO_MODEL || /^auto\b/i.test(id)) return AUTO_MODEL_LABEL;
  return MODELS.find((model) => model.id === id)?.name ?? id;
}

/**
 * Pick a model that is valid for `task`. Keeps `currentId` when it is allowed,
 * upgrades text-to-image models to their edit sibling when possible, and
 * otherwise falls back to the task's default endpoint.
 */
export function modelForTask(task: ModelTask, currentId?: string | null): string {
  const allowed = MODEL_OPTIONS[task];
  if (currentId && allowed.some((option) => option.id === currentId)) return currentId;
  if (task === "image-edit" && currentId) {
    const sibling = `${currentId}/edit`;
    if (MODELS.some((model) => model.id === sibling && model.task === "image-edit")) return sibling;
  }
  return DEFAULT_MODEL[task];
}

export interface TaskOption {
  id: GenerationTask;
  label: string;
}

export interface ModeConfig {
  label: string;
  tabLabel: string;
  placeholder: string;
  editPlaceholder: string;
  tasks: TaskOption[];
  defaultTask: GenerationTask;
  resolutions: Resolution[];
  defaultResolution: Resolution;
  ideas: string[];
}

export const MODE_CONFIG: Record<GenerationMode, ModeConfig> = {
  image: {
    label: "AI Image",
    tabLabel: "AI Image",
    placeholder: "Describe the image you want to create...",
    editPlaceholder: "Describe how you want to change the image...",
    tasks: [
      { id: "text-to-image", label: "Text to Image" },
      { id: "image-edit", label: "Edit Image" },
    ],
    defaultTask: "text-to-image",
    resolutions: ["1080p", "2K", "4K"],
    defaultResolution: "2K",
    ideas: [
      "A surreal glass city floating above a neon ocean at dusk, cinematic lighting, ultra detailed",
      "Editorial portrait of a dancer wrapped in flowing crimson silk, dramatic studio light, 85mm lens",
      "A cozy reading nook inside a giant hollowed-out tree, warm lantern light, illustrated storybook style",
    ],
  },
  edit: {
    label: "AI Edit",
    tabLabel: "AI Edit",
    placeholder: "Upload a photo, then describe how you want to change it...",
    editPlaceholder: "Describe how you want to change the image...",
    tasks: [{ id: "image-edit", label: "Edit Image" }],
    defaultTask: "image-edit",
    resolutions: ["1080p", "2K", "4K"],
    defaultResolution: "2K",
    ideas: [
      "Reimagine the lighting as warm golden hour, add soft atmospheric haze and keep the subject unchanged",
      "Replace the background with a clean, sunlit studio backdrop and keep the subject exactly as it is",
      "Restyle this as a vibrant mixed-media editorial illustration with bold brush texture and rich color",
    ],
  },
};

export function taskNeedsReference(task: GenerationTask): boolean {
  return task === "image-edit";
}

export const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string }> = [
  { value: "16:9", label: "16:9" },
  { value: "1:1", label: "1:1" },
  { value: "9:16", label: "9:16" },
  { value: "4:3", label: "4:3" },
  { value: "3:4", label: "3:4" },
  { value: "3:2", label: "3:2" },
  { value: "2:3", label: "2:3" },
  { value: "21:9", label: "21:9" },
];

export interface ToolPreset {
  id: string;
  title: string;
  image: string;
  description: string;
  mode: GenerationMode;
  task: GenerationTask;
  prompt: string;
  aspectRatio?: AspectRatio;
  resolution?: Resolution;
  needsReference?: boolean;
}

export const CREATE_TILES: ToolPreset[] = [
  {
    id: "text-to-image",
    title: "Text to Image",
    image: "/assets/tool-gradient.jpg",
    description: "Turn a few words into a striking still.",
    mode: "image",
    task: "text-to-image",
    prompt:
      "A futuristic floating garden inside a glass sphere drifting above a neon-lit city at dusk, volumetric light, ultra detailed",
  },
  {
    id: "image-edit",
    title: "Edit Image",
    image: "/assets/tool-agent.jpg",
    description: "Describe a change and let AI edit the photo.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Reimagine the lighting as warm golden hour, add soft atmospheric haze and keep the subject unchanged.",
    needsReference: true,
  },
  {
    id: "background-remover",
    title: "Background remover",
    image: "/assets/tool-product.jpg",
    description: "Clean studio cutouts in one step.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Remove the background completely and place the subject on a clean, soft studio backdrop with a natural contact shadow.",
    needsReference: true,
  },
  {
    id: "image-upscaler",
    title: "Image upscaler",
    image: "/assets/tool-upscale.jpg",
    description: "Sharper detail, faithful colors.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Enhance and upscale this image: recover fine detail, sharpen edges naturally, reduce noise and keep colors faithful.",
    needsReference: true,
  },
];

export const EDIT_TILES: ToolPreset[] = [
  {
    id: "background-remover",
    title: "Background remover",
    image: "/assets/tool-product.jpg",
    description: "Clean studio cutouts in one step.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Remove the background completely and place the subject on a clean, soft studio backdrop with a natural contact shadow.",
    needsReference: true,
  },
  {
    id: "product-studio",
    title: "Product studio",
    image: "/assets/tool-watch.jpg",
    description: "Premium packshots without a set.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Transform this into a premium studio product photo: softbox lighting, seamless gradient backdrop, subtle reflection and crisp detail.",
    needsReference: true,
  },
  {
    id: "image-upscaler",
    title: "Image upscaler",
    image: "/assets/tool-upscale.jpg",
    description: "Sharper detail, faithful colors.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Enhance and upscale this image: recover fine detail, sharpen edges naturally, reduce noise and keep colors faithful.",
    needsReference: true,
  },
  {
    id: "creative-restyle",
    title: "Creative restyle",
    image: "/assets/tool-art.jpg",
    description: "Reimagine any image in a new style.",
    mode: "edit",
    task: "image-edit",
    prompt:
      "Restyle this image as a vibrant mixed-media editorial illustration with bold brush texture and rich color, keeping the composition intact.",
    needsReference: true,
  },
];

export interface TemplateItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  mode: GenerationMode;
  task: GenerationTask;
  prompt: string;
  aspectRatio: AspectRatio;
  resolution?: Resolution;
}

export const TEMPLATES: TemplateItem[] = [
  {
    id: "neon-muse",
    title: "Neon Muse",
    subtitle: "Cyberpunk portrait",
    badge: "Trending",
    image: "/assets/hero-neon.jpg",
    mode: "image",
    task: "text-to-image",
    aspectRatio: "9:16",
    resolution: "2K",
    prompt:
      "Editorial portrait of a woman bathed in electric cyan and magenta neon light, windswept hair, bold makeup, dark futuristic backdrop, shot on 85mm, cinematic color grade, intricate skin detail",
  },
  {
    id: "sunset-drift",
    title: "Sunset Drift",
    subtitle: "Cinematic still",
    badge: "Featured",
    image: "/assets/spot-desert.jpg",
    mode: "image",
    task: "text-to-image",
    aspectRatio: "16:9",
    resolution: "2K",
    prompt:
      "A lone vintage convertible parked on an empty desert highway at golden hour, long lens, warm haze, dust drifting behind it, cinematic film grain, wide landscape still",
  },
  {
    id: "starfield-dream",
    title: "Starfield Dream",
    subtitle: "Surreal landscape",
    badge: "Featured",
    image: "/assets/spot-dream.jpg",
    mode: "image",
    task: "text-to-image",
    aspectRatio: "16:9",
    resolution: "2K",
    prompt:
      "A dreamlike alpine valley beneath a swirling violet nebula, glass-like lake reflecting the Milky Way, tiny glowing campfire, ultra-wide cinematic landscape, rich detail",
  },
  {
    id: "studio-object",
    title: "Studio Object",
    subtitle: "Product packshot",
    badge: "New",
    image: "/assets/tool-watch.jpg",
    mode: "image",
    task: "text-to-image",
    aspectRatio: "1:1",
    resolution: "2K",
    prompt:
      "Minimalist product photography of a matte white smartwatch floating above a soft sand-colored pedestal, warm studio light, clean shadows, premium editorial advertisement, high detail",
  },
];

export interface FeaturedTool {
  id: string;
  title: string;
  kicker: string;
  description: string;
  image: string;
  preset: ToolPreset;
}

export const FEATURED_TOOLS: FeaturedTool[] = [
  {
    id: "featured-smart-edit",
    title: "Smart Edit",
    kicker: "Change anything",
    description: "Upload a photo and describe the change you want in plain language.",
    image: "/assets/tool-agent.jpg",
    preset: {
      id: "featured-smart-edit",
      title: "Smart Edit",
      image: "/assets/tool-agent.jpg",
      description: "Change lighting, mood or details with a sentence.",
      mode: "edit",
      task: "image-edit",
      prompt:
        "Reimagine the lighting as warm golden hour, add soft atmospheric haze and keep the subject unchanged.",
      needsReference: true,
    },
  },
  {
    id: "featured-product-retouch",
    title: "Product Retouch",
    kicker: "Studio-grade in seconds",
    description: "Turn a quick photo into a polished campaign-ready product shot.",
    image: "/assets/tool-watch.jpg",
    preset: {
      id: "featured-retouch",
      title: "Product Retouch",
      image: "/assets/tool-watch.jpg",
      description: "Polish a product photo.",
      mode: "edit",
      task: "image-edit",
      prompt:
        "Retouch this product photo for a premium campaign: clean up imperfections, add refined studio lighting, a subtle gradient backdrop and crisp, natural reflections. Keep the product shape and logo unchanged.",
      needsReference: true,
    },
  },
  {
    id: "featured-creative-restyle",
    title: "Creative Restyle",
    kicker: "A whole new look",
    description: "Reimagine any photo as illustration, watercolor, editorial art and more.",
    image: "/assets/tool-art.jpg",
    preset: {
      id: "featured-restyle",
      title: "Creative Restyle",
      image: "/assets/tool-art.jpg",
      description: "Reimagine an image in a new style.",
      mode: "edit",
      task: "image-edit",
      prompt:
        "Restyle this image as a vibrant mixed-media editorial illustration with bold brush texture and rich color, keeping the composition intact.",
      needsReference: true,
    },
  },
];

export const SUGGESTED_EDIT_INSTRUCTIONS = [
  "Replace the background with a warm sunset beach",
  "Add soft cinematic lighting and gentle film grain",
  "Turn this into a vibrant watercolor painting",
  "Clean up the details and make the colors pop",
];

export const MAX_PROMPT_LENGTH = 2000;
export const ILLUSTRATIVE_CREDIT_COST = "60 cr";

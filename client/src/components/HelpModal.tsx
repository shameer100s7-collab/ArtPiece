import {
  ArrowRight,
  CircleCheck,
  Code2,
  Keyboard,
  Layers,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Modal, Kbd } from "./ui";

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    icon: <Wand2 className="h-4 w-4" />,
    title: "Describe it and pick a model",
    body: "Write a brief, choose AI Image or AI Edit, then pick one of the six fal models or leave it on Auto. Tune the aspect ratio and resolution before you generate.",
  },
  {
    icon: <Layers className="h-4 w-4" />,
    title: "Six direct fal endpoints",
    body: "Text to image calls FLUX.1 Schnell, FLUX.1 Dev, Nano Banana 2.1 or GPT Image 2. Image editing calls Nano Banana 2.1 Edit or GPT Image 2 Edit. The ArtPiece server submits to fal's queue, polls it, and mirrors the result.",
  },
  {
    icon: <Sparkles className="h-4 w-4" />,
    title: "Iterate in one conversation",
    body: "Every follow-up stays in the same conversation. Auto reuses the latest image as the reference for an edit, or attach a new image when you want to start from something else.",
  },
  {
    icon: <ShieldCheck className="h-4 w-4" />,
    title: "Results stay yours",
    body: "Finished images are mirrored to the server’s media folder and listed under My Creations, so they remain downloadable even after fal’s signed URLs expire.",
  },
];

export function HelpModal({ open, onClose }: HelpModalProps) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="help-title" className="!w-[min(100%,720px)]">
      <div className="p-5 sm:p-6">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff7fb6]">
          <Sparkles className="h-3 w-3" />
          Help &amp; setup
        </span>
        <h2 id="help-title" className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.04em] text-white">
          How ArtPiece works
        </h2>
        <p className="mt-2 max-w-[560px] text-[12px] leading-relaxed text-white/45">
          ArtPiece is an image workspace in front of six fal model endpoints. It does not simulate
          generations: every image and edit is a real fal queue call made from this app&apos;s server, and
          your fal key never leaves the server.
        </p>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5"
            >
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 flex-none place-items-center rounded-lg border border-[#ff2f8f]/20 bg-[#ff2f8f]/10 text-[#ff8fc0]">
                  {step.icon}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-white/30">
                  Step {index + 1}
                </span>
              </div>
              <h3 className="mt-2.5 text-[12.5px] font-bold tracking-[-0.015em] text-white/90">
                {step.title}
              </h3>
              <p className="mt-1 text-[10.5px] leading-relaxed text-white/45">{step.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
            <h3 className="flex items-center gap-2 text-[11.5px] font-bold text-white/85">
              <Code2 className="h-3.5 w-3.5 text-[#ff86bb]" />
              Enable generation
            </h3>
            <ol className="mt-2 space-y-1.5 text-[10.5px] leading-relaxed text-white/45">
              <li>
                1. Use Node.js <span className="text-white/70">22.22 or newer</span>.
              </li>
              <li>
                2. Copy <code className="font-mono text-white/70">server/.env.example</code> to{" "}
                <code className="font-mono text-white/70">server/.env</code>.
              </li>
              <li>
                3. Add a fal API key as <code className="font-mono text-white/70">FAL_KEY</code> — no{" "}
                <code className="font-mono text-white/70">export</code> prefix, and with access to the six
                models listed in the catalog.
              </li>
              <li>4. Restart the API. The status dot in the sidebar turns green.</li>
            </ol>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
              <h3 className="flex items-center gap-2 text-[11.5px] font-bold text-white/85">
                <Keyboard className="h-3.5 w-3.5 text-[#ff86bb]" />
                Shortcuts
              </h3>
              <div className="mt-2 space-y-1.5 text-[10.5px] text-white/45">
                <div className="flex items-center justify-between gap-2">
                  <span>Send prompt / follow-up</span>
                  <span className="flex items-center gap-1">
                    <Kbd>Ctrl</Kbd>
                    <span className="text-white/25">/</span>
                    <Kbd>⌘</Kbd>
                    <span className="text-white/25">+</span>
                    <Kbd>Enter</Kbd>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Compare Before / After</span>
                  <span className="flex items-center gap-1">
                    <Kbd>←</Kbd>
                    <Kbd>→</Kbd>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Close menus or dialogs</span>
                  <Kbd>Esc</Kbd>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-[#ffb45c]/15 bg-[#ff9d3c]/[0.05] p-3.5">
              <h3 className="flex items-center gap-2 text-[11.5px] font-bold text-[#ffd9b3]">
                <CircleCheck className="h-3.5 w-3.5 text-[#ffc17d]" />
                Honest limits
              </h3>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/45">
                Catalog thumbnails and the 60 cr indicator are illustrative UI only. Actual billing comes
                from fal on your own key. If fal rejects a request (bad key, no access to a model, or
                insufficient balance) the error is shown rather than hidden. JSON history is meant for a
                single server instance, not horizontal scaling.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse items-stretch gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <a
            href="https://fal.ai/models"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-white/50 transition hover:bg-white/[0.05] hover:text-white"
          >
            Browse fal models
            <ArrowRight className="h-3 w-3" />
          </a>
          <button type="button" className="generate-btn !h-9 !rounded-xl !px-5" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </Modal>
  );
}

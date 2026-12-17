import { Download, Image as ImageIcon } from "lucide-react";
import { downloadMedia } from "../lib/api";
import type { LightboxState } from "../types";
import { Modal } from "./ui";

interface LightboxProps {
  state: LightboxState | null;
  onClose: () => void;
}

export function Lightbox({ state, onClose }: LightboxProps) {
  return (
    <Modal
      open={Boolean(state)}
      onClose={onClose}
      labelledBy="lightbox-title"
      className="!w-[min(100%,1100px)] !overflow-hidden !border-white/10 !bg-[#0b0910] !p-0"
    >
      {state && (
        <div className="flex max-h-[calc(100dvh-32px)] flex-col">
          <div className="flex flex-none items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3 pr-12">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-[#ff86bb]">
                <ImageIcon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 id="lightbox-title" className="truncate text-[12.5px] font-bold text-white">
                  {state.title ?? "Creation preview"}
                </h2>
                <p className="text-[9.5px] uppercase tracking-[0.1em] text-white/35">Image result</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void downloadMedia(
                  state.downloadUrl ?? state.url,
                  state.downloadName ?? "artpiece-creation.png",
                )
              }
              className="generate-btn !h-8 flex-none !rounded-lg !px-3 !text-[11px]"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>

          <div className="grid min-h-0 flex-1 place-items-center overflow-hidden bg-black/50 p-3 sm:p-5">
            <img
              src={state.url}
              alt={state.title ?? "Creation preview"}
              className="max-h-[76vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </Modal>
  );
}

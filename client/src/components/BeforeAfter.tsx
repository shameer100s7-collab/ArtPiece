import { useState, type CSSProperties } from "react";
import { ChevronsLeftRight } from "lucide-react";

interface BeforeAfterProps {
  beforeUrl: string;
  afterUrl: string;
  aspectRatio?: string;
  beforeLabel?: string;
  afterLabel?: string;
}

function ratioNumber(aspectRatio: string | undefined): number {
  if (!aspectRatio) return 16 / 9;
  const [w, h] = aspectRatio.split(":").map(Number);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 16 / 9;
  return Math.min(4, Math.max(0.35, w / h));
}

/**
 * Draggable comparison of the original reference and the edited result.
 * Uses an invisible range input so it works with pointer, touch, and keyboard.
 */
export function BeforeAfter({
  beforeUrl,
  afterUrl,
  aspectRatio,
  beforeLabel = "Original",
  afterLabel = "Edited",
}: BeforeAfterProps) {
  const [position, setPosition] = useState(50);
  const ratio = ratioNumber(aspectRatio);

  return (
    <div className="before-after" style={{ "--ratio": ratio } as CSSProperties}>
      <img src={beforeUrl} alt={`${beforeLabel} reference`} draggable={false} />
      <div className="before-after-after" style={{ clipPath: `inset(0 0 0 ${position}%)` }}>
        <img src={afterUrl} alt={`${afterLabel} result`} draggable={false} />
      </div>

      <span className="before-after-label left-3">{beforeLabel}</span>
      <span className="before-after-label right-3">{afterLabel}</span>

      <div className="before-after-handle" style={{ left: `${position}%` }}>
        <span className="before-after-knob">
          <ChevronsLeftRight className="h-4 w-4" />
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={position}
        aria-label={`Reveal ${afterLabel.toLowerCase()} — use arrow keys to compare`}
        onChange={(event) => setPosition(Number(event.target.value))}
        className="absolute inset-0 z-[6] h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

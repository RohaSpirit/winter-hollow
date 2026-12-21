import { useEffect, useRef, useState } from "react";
import type { SceneId } from "@/types";

export type RevealVariant = "area" | "chapter" | "boss";

export interface RevealData {
  id: number;
  variant: RevealVariant;
  eyebrow?: string;
  title: string;
  subtitle: string;
}

export const SCENE_REVEAL_INFO: Record<
  SceneId,
  { title: string; subtitle: string }
> = {
  hollow: { title: "冬日樹洞", subtitle: "WINTER HOLLOW" },
  forest: { title: "門外雪林", subtitle: "SNOWY WOODS" },
  crossroads: { title: "雪林三岔路", subtitle: "FOREST CROSSROADS" },
  lake: { title: "冬湖", subtitle: "WINTER LAKE" },
  grave: { title: "無名者之墓", subtitle: "TOMB OF THE NAMELESS" },
  canyon: { title: "雪人峽谷", subtitle: "SNOWMAN CANYON" },
  cave: { title: "永冬祭壇", subtitle: "ALTAR OF ETERNAL WINTER" },
};

interface AreaRevealOverlayProps {
  reveal: RevealData;
  onDone: () => void;
}

export function AreaRevealOverlay({ reveal, onDone }: AreaRevealOverlayProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    setFadingOut(false);
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 1850);
    const doneTimer = window.setTimeout(() => {
      onDoneRef.current();
    }, 2350);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [reveal.id]);

  const isBoss = reveal.variant === "boss";
  const lineColor = isBoss ? "bg-[#9e695c]/80" : "bg-[#e2d4bc]/75";
  const ornamentColor = isBoss ? "text-[#d9957d]" : "text-[#e8dcc6]";
  const titleColor = isBoss ? "text-[#f2b5a2]" : "text-[#fffaf0]";
  const eyebrowText =
    reveal.eyebrow ??
    (reveal.variant === "boss"
      ? "首領揭幕 · BOSS REVEAL"
      : reveal.variant === "chapter"
        ? "章節揭幕 · CHAPTER REVEAL"
        : "區域揭幕 · AREA REVEAL");

  return (
    <div
      key={reveal.id}
      role="status"
      aria-live="polite"
      className={`pointer-events-none absolute top-5 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 justify-center px-4 transition-opacity duration-500 sm:top-7 ${
        fadingOut ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="animate-reveal-enter relative flex w-full flex-col items-center rounded-2xl bg-[radial-gradient(ellipse_at_center,rgba(18,13,10,0.68)_0%,rgba(18,13,10,0.38)_55%,transparent_85%)] px-6 py-3.5 text-center select-none">
        {/* Eyebrow */}
        <p className="mb-1.5 text-[10px] font-medium tracking-[0.22em] text-[#e6dccb]/85 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          {eyebrowText}
        </p>

        {/* Top Ornament Divider */}
        <div className="flex w-full max-w-xs items-center gap-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          <span className={`h-px flex-1 ${lineColor}`} />
          <span className={`flex items-center gap-1.5 text-[11px] ${ornamentColor}`}>
            <span>❧</span>
            <span className="text-[9px]">◇</span>
            <span>❧</span>
          </span>
          <span className={`h-px flex-1 ${lineColor}`} />
        </div>

        {/* Main Title */}
        <h2
          className={`mt-2.5 font-serif-story text-2xl font-bold tracking-[0.2em] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-3xl ${titleColor}`}
        >
          {reveal.title}
        </h2>

        {/* English Subtitle */}
        <p className="mt-1 text-[11px] font-medium tracking-[0.32em] text-[#ede3d2]/90 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {reveal.subtitle}
        </p>

        {/* Bottom Ornament Divider */}
        <div className="mt-2.5 flex w-full max-w-xs items-center gap-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          <span className={`h-px flex-1 ${lineColor}`} />
          <span className={`text-[10px] ${ornamentColor}`}>◆</span>
          <span className={`h-px flex-1 ${lineColor}`} />
        </div>
      </div>
    </div>
  );
}

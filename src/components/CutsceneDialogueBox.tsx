import type { MouseEventHandler, ReactNode } from "react";

export type CutsceneDialogueAccent = "gold" | "frost" | "crimson";

/** Shared typography & action button tokens for all unified docked cutscenes */
export const CUTSCENE_BADGE_CLASS =
  "inline-block rounded-full border px-3.5 py-1 text-xs font-bold tracking-wider sm:text-sm lg:text-[15px]";

export const CUTSCENE_STEP_CLASS =
  "font-mono text-xs font-medium tracking-wider text-parchment/50 sm:text-sm";

export const CUTSCENE_LINE_CLASS =
  "mt-1.5 font-serif-story text-base font-semibold leading-relaxed sm:mt-2 sm:text-lg lg:text-xl xl:text-2xl";

export const CUTSCENE_SUBLINE_CLASS =
  "mt-1.5 text-xs leading-relaxed text-parchment/82 sm:mt-2 sm:text-sm lg:text-base xl:text-lg";

export const CUTSCENE_PREV_BTN_CLASS =
  "cursor-pointer rounded-xl border border-[#e7cfa3]/30 bg-white/10 px-3.5 py-2 text-xs font-semibold text-parchment/90 transition hover:bg-white/20 sm:px-4 sm:py-2.5 sm:text-sm";

export const CUTSCENE_NEXT_BTN_CLASS =
  "cursor-pointer rounded-xl border border-amber-glow/50 bg-amber-warm px-4 py-2 text-xs font-bold text-parchment shadow-lg transition hover:bg-amber-warm/90 sm:px-6 sm:py-2.5 sm:text-sm";

interface CutsceneDialogueBoxProps {
  accent?: CutsceneDialogueAccent | undefined;
  compact?: boolean | undefined;
  className?: string | undefined;
  onClick?: MouseEventHandler<HTMLDivElement> | undefined;
  children: ReactNode;
}

const ACCENT_STYLES: Record<
  CutsceneDialogueAccent,
  {
    outerBorder: string;
    innerFrame: string;
    corner: string;
    glow: string;
  }
> = {
  gold: {
    outerBorder: "border-[#e7cfa3]/45",
    innerFrame: "border-[#e7cfa3]/24",
    corner: "text-[#f5c065]/65",
    glow: "bg-[radial-gradient(ellipse_at_top,rgba(245,192,101,0.11),transparent_72%)]",
  },
  frost: {
    outerBorder: "border-[#7dd3fc]/45",
    innerFrame: "border-[#bae6fd]/24",
    corner: "text-[#7dd3fc]/65",
    glow: "bg-[radial-gradient(ellipse_at_top,rgba(125,211,252,0.12),transparent_72%)]",
  },
  crimson: {
    outerBorder: "border-[#f87171]/55",
    innerFrame: "border-[#fca5a5]/26",
    corner: "text-[#f87171]/70",
    glow: "bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.14),transparent_72%)]",
  },
};

/**
 * Unified full-width docked dark storybook dialogue panel for all cutscenes
 * and Boss story moments. Echoes the double-line antique parchment frame of
 * StoryScroll & ChecklistPanel in a high-contrast dark theatre palette.
 */
export function CutsceneDialogueBox({
  accent = "gold",
  compact = false,
  className = "",
  onClick,
  children,
}: CutsceneDialogueBoxProps) {
  const palette = ACCENT_STYLES[accent];
  const paddingClass = compact
    ? "min-h-0 px-4 py-3 sm:px-6 sm:py-3.5 lg:px-8 lg:py-4"
    : "min-h-[112px] px-5 py-3.5 sm:min-h-[144px] sm:px-8 sm:py-5 lg:min-h-[164px] lg:px-10 lg:py-6";
  const shellClass = `relative flex w-full shrink-0 flex-col justify-center overflow-hidden border-t-2 ${palette.outerBorder} bg-[linear-gradient(180deg,#1d1614_0%,#120f15_100%)] text-parchment ${paddingClass}`;

  return (
    <div onClick={onClick} className={`${shellClass} ${className}`}>
      {/* Subtle top lantern parchment sheen */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${palette.glow}`}
      />

      {/* Double-line antique storybook inner border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-2.5 rounded-xl border ${palette.innerFrame} sm:inset-3`}
      />

      {/* Delicate corner diamond flourishes */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1.5 left-3 text-xs leading-none select-none ${palette.corner}`}
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1.5 right-3 text-xs leading-none select-none ${palette.corner}`}
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1.5 left-3 text-xs leading-none select-none ${palette.corner}`}
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1.5 right-3 text-xs leading-none select-none ${palette.corner}`}
      >
        ✦
      </span>

      <div className="relative z-10 w-full">{children}</div>
    </div>
  );
}

import type { ReactNode } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import { inferScrollMood, PARCHMENT_MOOD_COLORS } from "@/lib/dialogueTheme";
import type { FloatingSpeech } from "@/types";

const QUEST_ITEM_PATTERN =
  /(特殊的魚|虹彩幻冬魚|冰晶雪花鑰匙|冰晶鑰匙|生鏽的小鏟子|生鏽的鏟子|黃金蚯蚓|永冬懷錶|因果懷錶|迎春雛菊)/g;

function renderDialogueWithQuestHighlights(text: string): ReactNode {
  const parts = text.split(QUEST_ITEM_PATTERN);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span
        key={`${part}-${idx}`}
        className="font-bold text-[#0369a1] underline decoration-[#0369a1]/40 underline-offset-2"
      >
        {part}
      </span>
    ) : (
      part
    ),
  );
}

interface StoryScrollProps {
  speech: FloatingSpeech | null;
  foundCount: number;
  totalCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const DEFAULT_STORY = {
  title: "馬許的冬日筆記",
  text: "外頭正在下雪呢！請幫我找齊 12 項過冬物品，也可以點點提燈、蠟燭、圓窗與熟睡的小老鼠喔。",
  tone: "egg" as const,
};

export function StoryScroll({
  speech,
  foundCount,
  totalCount,
  collapsed,
  onToggleCollapse,
}: StoryScrollProps) {
  const active = speech ?? DEFAULT_STORY;
  const animKey = speech ? speech.id : "default";
  const mood =
    speech?.mood ?? inferScrollMood(active.tone, active.title, active.text);
  const moodStyle = PARCHMENT_MOOD_COLORS[mood];

  const badgeLabel =
    active.tone === "find"
      ? "尋獲"
      : active.tone === "hint"
        ? "線索"
        : active.tone === "dark"
          ? "低語"
          : "故事";

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto cursor-pointer rounded-full border border-bark/25 bg-parchment/92 px-4 py-2 font-(--font-serif-story) text-sm font-bold text-bark shadow-lg backdrop-blur-xs transition hover:bg-parchment"
      >
        展開故事捲軸 · {active.title}
      </button>
    );
  }

  return (
    <div
      key={mood === "danger" || mood === "curse" ? `scroll-quake-${animKey}` : "scroll-steady"}
      className={`pointer-events-auto relative w-full select-none ${
        mood === "danger" || mood === "curse"
          ? "animate-[dialogue-jolt_420ms_ease-out]"
          : ""
      }`}
    >
      <div className="relative h-28 w-full sm:h-32 lg:h-36">
        <img
          src={SCENE_ASSETS.scrollBanner}
          alt=""
          draggable={false}
          aria-hidden="true"
          className="pointer-events-none block size-full object-fill drop-shadow-[0_8px_20px_rgba(59,42,30,0.28)]"
        />

        {/* Collapse toggle button inside top-right parchment area */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="收起故事捲軸"
          title="暫時收起捲軸（方便查看下方落葉區）"
          className="absolute top-3.5 right-[9.5%] z-10 cursor-pointer rounded-full border border-bark/15 bg-parchment/85 px-2.5 py-0.5 text-xs font-semibold text-bark-soft shadow-xs transition hover:bg-parchment hover:text-bark"
        >
          收起
        </button>

        {/* Inner text safe area inside the acorn-decorated parchment border */}
        <div
          key={animKey}
          className="animate-scroll-text absolute inset-x-[9.5%] inset-y-[13%] flex flex-col justify-center px-2 sm:inset-x-[10.5%] sm:px-3"
        >
          <div className="flex items-center gap-2 pr-12">
            <span
              style={{
                color: moodStyle.text,
                backgroundColor: moodStyle.badgeBg,
                borderColor: moodStyle.badgeBorder,
              }}
              className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wider"
            >
              {badgeLabel}
            </span>
            <h3 className="truncate font-(--font-serif-story) text-sm font-bold text-bark sm:text-base lg:text-[17px]">
              {active.title}
            </h3>
            <span className="ml-auto hidden shrink-0 text-xs font-medium text-bark-soft/80 sm:inline">
              {foundCount}/{totalCount}
            </span>
          </div>

          <div className="relative mt-1 sm:mt-1.5">
            <p
              style={{ color: moodStyle.text }}
              className={`line-clamp-2 font-(--font-serif-story) text-xs leading-relaxed sm:text-sm lg:text-[15px] ${
                mood === "danger" ? "font-bold tracking-wide" : "font-medium"
              }`}
            >
              {renderDialogueWithQuestHighlights(active.text)}
            </p>
            {mood === "danger" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-visible"
              >
                <span
                  style={{ left: "14%", animationDelay: "0s" }}
                  className="blood-drip"
                />
                <span
                  style={{ left: "38%", animationDelay: "0.95s" }}
                  className="blood-drip"
                />
                <span
                  style={{ left: "64%", animationDelay: "1.7s" }}
                  className="blood-drip"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

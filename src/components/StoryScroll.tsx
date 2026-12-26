import type { ReactNode } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import {
  inferScrollMood,
  PARCHMENT_MOOD_COLORS,
  type DialogueMood,
} from "@/lib/dialogueTheme";
import type { FloatingSpeech, SceneId } from "@/types";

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
  activeScene: SceneId;
  speech: FloatingSpeech | null;
  progressLabel: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const SCENE_DEFAULT_STORY: Record<
  SceneId,
  { title: string; text: string; tone: "egg"; mood: DialogueMood }
> = {
  hollow: {
    title: "冬日樹洞",
    text: "外頭正在下雪呢！請幫我找齊 12 項過冬物品，也可以點點提燈、蠟燭、圓窗與熟睡的小老鼠喔。",
    tone: "egg",
    mood: "warm",
  },
  forest: {
    title: "門外雪林",
    text: "冷冽的松林裡飄著細雪……點擊雪地腳印、結冰小溪或松果帽雪人調查線索吧。",
    tone: "egg",
    mood: "normal",
  },
  crossroads: {
    title: "雪林三岔路口",
    text: "積雪的木路標指向三個方向：左往雪人峽谷、正前是冬湖、右往無名者之墓。",
    tone: "egg",
    mood: "normal",
  },
  lake: {
    title: "冬湖",
    text: "結冰的湖面一片寂靜，寒風從開闊的湖岸吹過。",
    tone: "egg",
    mood: "sorrow",
  },
  grave: {
    title: "無名者之墓",
    text: "靜謐的林間空地上立著一座沒有刻名的石碑。",
    tone: "egg",
    mood: "sorrow",
  },
  canyon: {
    title: "雪人峽谷",
    text: "峽谷兩側密密麻麻站滿了雪人，每一雙黑石子眼睛都靜靜盯著遠處的山洞。",
    tone: "egg",
    mood: "whisper",
  },
  cave: {
    title: "永冬祭壇",
    text: "洞窟裡刻滿發光的永冬法陣，中央那座被樹根纏住的巨大懷錶正靜靜等待著你。",
    tone: "egg",
    mood: "curse",
  },
};

export function StoryScroll({
  activeScene,
  speech,
  progressLabel,
  collapsed,
  onToggleCollapse,
}: StoryScrollProps) {
  const fallback = SCENE_DEFAULT_STORY[activeScene];
  const active = speech ?? fallback;
  const animKey = speech ? speech.id : `default-${activeScene}`;
  const mood =
    speech?.mood ??
    (speech
      ? inferScrollMood(active.tone, active.title, active.text)
      : fallback.mood);
  const moodStyle = PARCHMENT_MOOD_COLORS[mood];
  const showBloodDrip = active.tone === "dark" && mood === "danger";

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
        className="pointer-events-auto cursor-pointer rounded-full border border-bark/25 bg-parchment/94 px-5 py-2.5 font-(--font-serif-story) text-sm font-bold text-bark shadow-lg backdrop-blur-xs transition hover:bg-parchment sm:text-base"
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
      <div className="relative h-32 w-full sm:h-36 lg:h-40 xl:h-44">
        <img
          src={SCENE_ASSETS.scrollBanner}
          alt=""
          draggable={false}
          aria-hidden="true"
          className="pointer-events-none block size-full object-fill drop-shadow-[0_10px_24px_rgba(59,42,30,0.32)]"
        />

        {/* Collapse toggle button inside top-right parchment area */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="收起故事捲軸"
          title="暫時收起捲軸（方便查看下方落葉區）"
          className="absolute top-4 right-[9%] z-10 cursor-pointer rounded-full border border-bark/20 bg-parchment/88 px-3 py-0.5 text-xs font-semibold text-bark-soft shadow-xs transition hover:bg-parchment hover:text-bark sm:text-sm"
        >
          收起
        </button>

        {/* Inner text safe area inside the acorn-decorated parchment border */}
        <div
          key={animKey}
          className="animate-scroll-text absolute inset-x-[9%] inset-y-[12%] flex flex-col justify-center px-2 sm:inset-x-[9.5%] sm:px-4"
        >
          <div className="flex items-center gap-2.5 pr-16">
            <span
              style={{
                color: moodStyle.text,
                backgroundColor: moodStyle.badgeBg,
                borderColor: moodStyle.badgeBorder,
              }}
              className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wider sm:text-[13px]"
            >
              {badgeLabel}
            </span>
            <h3 className="truncate font-(--font-serif-story) text-base font-bold text-bark sm:text-lg lg:text-xl xl:text-[22px]">
              {active.title}
            </h3>
            <span className="ml-auto hidden shrink-0 text-xs font-semibold text-bark-soft/80 sm:inline sm:text-sm">
              {progressLabel}
            </span>
          </div>

          <div className="relative mt-1.5 sm:mt-2">
            <p
              style={{ color: moodStyle.text }}
              className={`line-clamp-3 font-(--font-serif-story) text-sm leading-relaxed sm:text-base lg:text-[18px] lg:leading-relaxed xl:text-[19px] ${
                mood === "danger" ? "font-bold tracking-wide" : "font-medium"
              }`}
            >
              {renderDialogueWithQuestHighlights(active.text)}
            </p>
            {showBloodDrip && (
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

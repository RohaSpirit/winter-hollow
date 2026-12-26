import { useState } from "react";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CUTSCENE_SUBLINE_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { DARK_MOOD_CLASSES, type DialogueMood } from "@/lib/dialogueTheme";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";
import type { PlayerGender } from "@/types";

interface CaveGateCutsceneProps {
  playerGender: PlayerGender;
  onStartPuzzle: () => void;
  onRetreat: () => void;
}

interface CutsceneSlide {
  image: string;
  speaker: string;
  mood: DialogueMood;
  line: string;
  subline: string;
}

function getCaveGateSlides(gender: PlayerGender): CutsceneSlide[] {
  const isBoy = gender === "boy";

  return [
    {
      image: SCENE_ASSETS.klotskiGateClosed,
      speaker: "峽谷盡頭・封印石門",
      mood: "curse",
      line: "穿過未至者點亮的燈火長廊，一座刻滿冰霜符文的沉重石門死死擋在山洞入口。",
      subline:
        "門縫間透出微弱的冰藍微光與低沉的齒輪滴答聲，彷彿某個龐大的時間法陣正在門後運轉。",
    },
    {
      image: SCENE_ASSETS.klotskiGateClosed,
      speaker: isBoy ? "提燈少年" : "圍巾少女",
      mood: "warm",
      line: isBoy
        ? "「石門中央嵌著一塊會滑動的符文石盤……那枚雪花懷錶，被周圍的石塊卡住了。」"
        : "「這些符文石塊之間留有一格空隙，只要把中央的雪花懷錶移到下方出口，石門就會鬆動吧。」",
      subline:
        "刺骨寒風從門縫裡呼嘯而出，馬許留在洞口的最後一道封印就在眼前。",
    },
    {
      image: SCENE_ASSETS.klotskiBoard,
      speaker: "洞口符文石鎖",
      mood: "clue",
      line: "你伸出雙手按上冰冷的石盤，隨著一聲清脆的機括輕響，盤面上的符文緩緩亮起。",
      subline:
        "移動周圍的符文石塊，將「雪花懷錶」送至最下方中央出口，即可開啟通往永冬祭壇的石門。",
    },
  ];
}

export function CaveGateCutscene({
  playerGender,
  onStartPuzzle,
  onRetreat,
}: CaveGateCutsceneProps) {
  const [step, setStep] = useState(0);
  const slides = getCaveGateSlides(playerGender);
  const slide = slides[step];
  if (!slide) return null;
  const isLast = step >= slides.length - 1;

  const handleNext = () => {
    if (isLast) {
      audioEngine.playFindChime(1);
      onStartPuzzle();
      return;
    }
    audioEngine.playWoodTap();
    setStep((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (step <= 0) return;
    audioEngine.playWoodTap();
    setStep((prev) => Math.max(0, prev - 1));
  };

  useCutsceneKeys({ onNext: handleNext, onPrev: handlePrev });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="洞口石門劇情演出"
      className="fixed inset-0 z-[66] flex items-center justify-center bg-[#060910]/94 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        key={
          slide.mood === "curse" || slide.mood === "danger"
            ? `cave-gate-quake-${step}`
            : "cave-gate-dialog"
        }
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-frost/35 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.85)] ${
          slide.mood === "curse" || slide.mood === "danger"
            ? "animate-[dialogue-jolt_460ms_ease-out_2]"
            : ""
        }`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#131924] px-5 py-2.5 text-parchment">
          <span className="font-serif-story text-xs font-bold tracking-wider text-[#bae6fd] sm:text-sm">
            山洞入口・封印石門（{step + 1}/{slides.length}）
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioEngine.playWoodTap();
                onStartPuzzle();
              }}
              className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
            >
              略過演出
            </button>
            <button
              type="button"
              onClick={onRetreat}
              className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
            >
              退回峽谷
            </button>
          </div>
        </div>

        {/* Visual Frame */}
        <div
          onClick={handleNext}
          className="relative aspect-[16/9] w-full shrink-0 cursor-pointer overflow-hidden bg-black"
        >
          <img
            key={slide.image}
            src={slide.image}
            alt={slide.speaker}
            draggable={false}
            className="animate-fade-in-story h-full w-full object-cover"
          />
          <SnowfallOverlay flakeCount={48} className="z-10" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(8,11,16,0.9)_0%,transparent_45%)]"
          />
        </div>

        {/* Unified Dark Storybook Subtitle & Action Panel */}
        <CutsceneDialogueBox accent={slide.mood === "curse" ? "crimson" : "frost"}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div key={step} className="animate-fade-in-story min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <span
                  className={`${CUTSCENE_BADGE_CLASS} ${DARK_MOOD_CLASSES[slide.mood].badge}`}
                >
                  {slide.speaker}
                </span>
                <span className={CUTSCENE_STEP_CLASS}>
                  {step + 1} / {slides.length}
                </span>
              </div>
              <p
                className={`${CUTSCENE_LINE_CLASS} ${DARK_MOOD_CLASSES[slide.mood].text}`}
              >
                {slide.line}
              </p>
              <p className={CUTSCENE_SUBLINE_CLASS}>
                {slide.subline}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {step > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className={CUTSCENE_PREV_BTN_CLASS}
                >
                  ‹ 上一句
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className={CUTSCENE_NEXT_BTN_CLASS}
              >
                {isLast ? "解開石門封印 →" : "繼續 (Space) ›"}
              </button>
            </div>
          </div>
        </CutsceneDialogueBox>
      </div>
    </div>
  );
}

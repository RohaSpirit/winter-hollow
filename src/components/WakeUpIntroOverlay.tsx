import { useEffect, useState } from "react";
import { CompactVolumeBar } from "@/components/AudioControl";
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
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";
import type { PlayerGender } from "@/types";

interface WakeUpIntroOverlayProps {
  gender: PlayerGender;
  muted: boolean;
  bgmVolume: number;
  onToggleMute: () => void;
  onChangeBgmVolume: (next: number) => void;
  onComplete: () => void;
}

interface IntroSlide {
  image: string | null;
  blurImage?: boolean;
  warmGlow?: boolean;
  snowCount: number;
  speaker: string | null;
  line: string;
  subline: string;
  chimeOnEnter?: boolean;
}

function getIntroSlides(gender: PlayerGender): IntroSlide[] {
  const isBoy = gender === "boy";

  return [
    {
      image: null,
      snowCount: 85,
      speaker: null,
      line: "耳邊只剩下風雪呼嘯的嗡鳴，分不清自己已經走了多久……",
      subline: "意識像是沉進了冰冷的深水裡，連呼吸都帶著刺痛。",
    },
    {
      image: null,
      snowCount: 85,
      speaker: null,
      line: "你想不起自己是哪一天踏進這片森林的，也想不起原本要去哪裡。",
      subline: "手腳沉重得像是快要與雪地融為一體——直到一陣寒風拂過臉龐。",
    },
    {
      image: SCENE_ASSETS.introWakeBlur,
      blurImage: true,
      snowCount: 70,
      speaker: null,
      line: "睫毛沾著冰涼的雪水，你費力地將眼皮掀開一條縫隙。",
      subline: "天地間只剩下一片刺眼的蒼白，雪花正無聲地落在鼻尖融化。",
    },
    {
      image: SCENE_ASSETS.introWakeBlur,
      blurImage: false,
      snowCount: 60,
      speaker: isBoy ? "提燈少年（內心）" : "圍巾少女（內心）",
      line: isBoy
        ? "胸口緊抱著那盞黃銅煤油燈。燈芯早已被風雪吹熄，玻璃罩上卻還殘留著最後一點餘溫……"
        : "指尖觸到頸間粗糙的格紋圍巾。明明記得動身時還是落葉紛飛的深秋……",
      subline: isBoy
        ? "「得先確認它沒有摔壞才行……」你靠著這份執念，勉強找回了一點活著的實感。"
        : "「怎麼一轉眼，雪已經積得這麼深了？」你拉緊圍巾，試圖留住那抹秋日殘存的氣息。",
    },
    {
      image: SCENE_ASSETS.introWakeSnow,
      snowCount: 65,
      speaker: null,
      line: "你試著撐起凍僵的手臂，灰白的枝枒交錯在頭頂。",
      subline: "厚重的雲層低垂得彷彿觸手可及，連天空都像是被凍住了一般一動不動。",
    },
    {
      image: SCENE_ASSETS.introWakeSnow,
      snowCount: 55,
      speaker: null,
      line: "手邊的雪堆裡，似乎壓著一朵早已枯萎的小白花。",
      subline: "你看著那片無邊無際的銀白，心裡莫名閃過一個念頭：「這場雪……是不是從來沒有停過？」",
    },
    {
      image: SCENE_ASSETS.introWakeSnow,
      snowCount: 50,
      speaker: "遠處的聲音",
      line: "正當意識又快要被寒意吞沒時，雪林深處忽然傳來踩雪的沙沙聲。",
      subline: "「喂——！那邊有人倒在雪裡嗎？」一個清脆的聲音穿透風雪傳了過來。",
    },
    {
      image: SCENE_ASSETS.introMeetMash,
      warmGlow: true,
      snowCount: 28,
      chimeOnEnter: true,
      speaker: "蘑菇帽男孩",
      line: "刺眼的暖光從樹冠間灑落。一個戴著紅白點大蘑菇帽的男孩彎下腰，朝你伸出溫暖的手。",
      subline: "他臉上帶著讓人安心的笑容，像是這片冰冷森林裡唯一還沒被凍住的春天。",
    },
    {
      image: SCENE_ASSETS.introMeetMash,
      warmGlow: true,
      snowCount: 24,
      speaker: "馬許",
      line: isBoy
        ? "「太好了，你還醒著！你手裡的提燈差點就陪你一起凍在雪裡了……又有一位旅人迷路了呢。」"
        : "「太好了，你還醒著！圍巾上都結了一層霜了……又有一位旅人迷路了呢。」",
      subline: "他輕輕握住你冰冷的手腕，把你從雪堆裡拉了起來。",
    },
    {
      image: SCENE_ASSETS.introMeetMash,
      warmGlow: true,
      snowCount: 20,
      speaker: "馬許",
      line: "「我叫馬許。風雪把路標都蓋住了，現在出去太危險。前面就是我的冬日樹洞，裡面生著火爐還有熱可可——」",
      subline: "「先跟我進去避避雪吧。在樹洞裡面，時間一點都不急喔。」",
    },
  ];
}

export function WakeUpIntroOverlay({
  gender,
  muted,
  bgmVolume,
  onToggleMute,
  onChangeBgmVolume,
  onComplete,
}: WakeUpIntroOverlayProps) {
  const slides = getIntroSlides(gender);
  const [stepIndex, setStepIndex] = useState(0);

  // 風雪聲隨意識恢復逐漸清晰，馬許現身時略為柔和
  useEffect(() => {
    const level =
      stepIndex <= 1
        ? 0.032
        : stepIndex <= 3
          ? 0.058
          : stepIndex <= 6
            ? 0.095
            : 0.048;
    audioEngine.setAmbienceLevel(level);
  }, [stepIndex]);

  useEffect(() => {
    return () => {
      audioEngine.resetAmbienceLevel();
    };
  }, []);

  const current = slides[stepIndex];
  if (!current) return null;
  const isLast = stepIndex >= slides.length - 1;

  const handleAdvance = () => {
    if (isLast) {
      onComplete();
      return;
    }
    const nextStep = stepIndex + 1;
    const nextSlide = slides[nextStep];
    if (nextSlide?.chimeOnEnter) {
      audioEngine.playFindChime(1);
    } else {
      audioEngine.playWoodTap();
    }
    setStepIndex(nextStep);
  };

  const handlePrev = () => {
    if (stepIndex <= 0) return;
    audioEngine.playWoodTap();
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  useCutsceneKeys({ onNext: handleAdvance, onPrev: handlePrev });

  return (
    <div
      onClick={handleAdvance}
      className="relative flex h-dvh w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#080a0e] px-3 py-4 select-none sm:px-6"
    >
      {/* Volume Control */}
      <CompactVolumeBar
        muted={muted}
        bgmVolume={bgmVolume}
        onToggleMute={onToggleMute}
        onChangeBgmVolume={onChangeBgmVolume}
        className="absolute top-4 left-4 z-30"
      />

      {/* Skip Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onComplete();
        }}
        className="absolute top-4 right-4 z-30 cursor-pointer rounded-full border border-parchment/30 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-parchment/90 backdrop-blur-sm transition hover:bg-black/80"
      >
        跳過開場 ›
      </button>

      {/* Cutscene Frame */}
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-parchment/15 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.85)]`}
      >
        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0b0e12]">
          {current.image ? (
            <img
              key={current.image}
              src={current.image}
              alt="初醒雪林劇情分鏡"
              className={`h-full w-full object-cover transition-[filter] duration-1000 ${
                current.blurImage ? "blur-[3px] brightness-90" : "blur-0 brightness-100"
              }`}
              draggable={false}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_50%,rgba(110,148,170,0.14),#07090c_70%)]">
              <div className="h-28 w-28 animate-pulse rounded-full bg-frost/15 blur-2xl" />
            </div>
          )}

          {/* Snowfall */}
          <SnowfallOverlay flakeCount={current.snowCount} className="z-10" />

          {/* Warm sunlight tint when Mash appears */}
          {current.warmGlow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_60%_25%,rgba(245,192,101,0.22),transparent_65%)]"
            />
          )}

          {/* Soft cinematic vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(10,12,16,0.92)_0%,rgba(10,12,16,0.25)_28%,transparent_60%)]"
          />
        </div>

        {/* Unified Dark Storybook Subtitle Box */}
        <CutsceneDialogueBox accent={current.warmGlow ? "gold" : "frost"}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div key={stepIndex} className="animate-fade-in-story min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                {current.speaker ? (
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} ${
                      current.speaker === "馬許"
                        ? "border-[#f87171]/60 bg-[#450a0a]/85 text-[#fca5a5]"
                        : current.warmGlow
                          ? "border-amber-glow/45 bg-amber-warm/25 text-amber-glow"
                          : "border-[#7dd3fc]/45 bg-[#0c4a6e]/65 text-[#bae6fd]"
                    }`}
                  >
                    {current.speaker}
                  </span>
                ) : (
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} border-[#e7cfa3]/30 bg-parchment/10 text-parchment/85`}
                  >
                    ✦ 序章・雪林初醒
                  </span>
                )}
                <span className={CUTSCENE_STEP_CLASS}>
                  {stepIndex + 1} / {slides.length}
                </span>
              </div>

              <p
                className={`${CUTSCENE_LINE_CLASS} ${
                  current.speaker === "馬許" ? "text-[#fecaca]" : "text-parchment"
                }`}
              >
                {current.line}
              </p>
              <p className={CUTSCENE_SUBLINE_CLASS}>
                {current.subline}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-3">
              <div className="flex items-center gap-1.5">
                {slides.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 rounded-full transition-all ${
                      idx === stepIndex
                        ? "w-6 bg-amber-glow"
                        : idx < stepIndex
                          ? "w-2 bg-amber-glow/45"
                          : "w-2 bg-parchment/25"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2.5">
                {stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrev();
                    }}
                    className={CUTSCENE_PREV_BTN_CLASS}
                  >
                    ‹ 上一句
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAdvance();
                  }}
                  className={
                    isLast
                      ? "cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-6 py-3 text-sm font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:scale-105 sm:text-base"
                      : CUTSCENE_NEXT_BTN_CLASS
                  }
                >
                  {isLast ? "進入冬日樹洞 →" : "繼續 (Space) ›"}
                </button>
              </div>
            </div>
          </div>
        </CutsceneDialogueBox>
      </div>
    </div>
  );
}

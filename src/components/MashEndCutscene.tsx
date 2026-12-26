import { useEffect, useRef, useState } from "react";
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

interface MashEndCutsceneProps {
  playerGender: PlayerGender;
  onComplete: () => void;
}

interface EndSlide {
  image: string;
  speaker: string;
  mood: DialogueMood;
  line: string;
  subline: string;
  warmGlow?: boolean;
}

const MOUNT_INPUT_LOCK_MS = 1200;
const SLIDE_ADVANCE_COOLDOWN_MS = 450;

export function MashEndCutscene({
  playerGender,
  onComplete,
}: MashEndCutsceneProps) {
  const [step, setStep] = useState(0);
  const [inputReady, setInputReady] = useState(false);
  const lastAdvanceAtRef = useRef(0);
  const isBoy = playerGender === "boy";

  // 防止戰鬥結束當下玩家還在狂點滑鼠或空白鍵而誤跳前幾幕
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInputReady(true);
    }, MOUNT_INPUT_LOCK_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // 馬許倒下（step 0）：無 BGM 留一段寂靜；兄弟重逢、相擁送行（step >= 1）：重現登入樂曲
  useEffect(() => {
    if (step === 0) {
      audioEngine.playBgm(null, { fadeOutMs: 700 });
    } else {
      audioEngine.playBgm("harpohikunezumi", { fadeInMs: 1600, fadeOutMs: 800 });
    }
  }, [step]);

  const slides: EndSlide[] = [
    {
      image: isBoy ? SCENE_ASSETS.mashEnd01Male : SCENE_ASSETS.mashEnd01Female,
      speaker: isBoy ? "旅人（少年）" : "旅人（少女）",
      mood: "curse",
      line: isBoy
        ? "「這就是……一直把所有人鎖在冬夜裡的核心嗎。」"
        : "「終於停下來了……這就是鎖住整個冬天的核心嗎。」",
      subline:
        "大罪菌主的龐大身軀停止了脈動，唯有裂口深處那枚因果懷錶的紅光仍在微弱閃爍。",
    },
    {
      image: isBoy ? SCENE_ASSETS.mashEnd02Male : SCENE_ASSETS.mashEnd02Female,
      speaker: "馬羅的靈魂",
      mood: "hope",
      line: "「謝謝你撐到現在……接下來，把哥哥交給我吧。」",
      subline: "一道熟悉的冰藍身影自雪霧中現身，輕輕向碎裂的法陣伸出手。",
    },
    {
      image: isBoy ? SCENE_ASSETS.mashEnd03Male : SCENE_ASSETS.mashEnd03Female,
      speaker: "馬許",
      mood: "sorrow",
      line: "「……馬羅？真的是你嗎……我還以為再也見不到你了……」",
      subline:
        "刺眼的紅光漸漸散去，藏在菌絲與執念最深處的，依然是那個想牽住弟弟的少年。",
    },
    {
      image: SCENE_ASSETS.mashEnd04,
      speaker: "馬許＆馬羅",
      mood: "warm",
      line: "「對不起，哥哥把大家困在這裡這麼久……」「沒關係的，哥哥。我們終於又見面了。」",
      subline: "兄弟倆緊緊相擁，積壓了無數個輪迴的淚水化作點點金光。",
      warmGlow: true,
    },
    {
      image: SCENE_ASSETS.mashEnd05,
      speaker: "馬羅",
      mood: "sorrow",
      line: "「哥哥……不要去！那條路是通往地獄的……你真的要一個人陪著他們走嗎？」",
      subline:
        "馬許輕輕推開弟弟的手，望向身後仍在哀鳴的無數旅人亡魂，神情平靜而堅定。",
    },
    {
      image: SCENE_ASSETS.mashEnd06,
      speaker: "馬許",
      mood: "warm",
      line: "「這些靈魂都是因為我的執念才迷失在冬天裡的。這是我最後的未盡之事——由我來當引路人，陪他們走完最後一程吧。」",
      subline:
        "馬許閉上雙眼，主動背負起引渡亡魂的責任，將春天的出口留給了弟弟與活下來的旅人。",
    },
    {
      image: SCENE_ASSETS.mashEnd07,
      speaker: "馬許",
      mood: "hope",
      line: "「別怕，已經沒事了。握好提燈跟著我……我會陪你們一起走過這段前往地獄的路。」",
      subline:
        "洞壁盡頭敞開金光，馬許提著暖黃提燈轉身走入漫長隊伍的最前方，成為亡魂們的引路人，陪伴所有曾被困在輪迴裡的旅人靈魂前往彼岸。",
      warmGlow: true,
    },
    {
      image: SCENE_ASSETS.mashEnd08,
      speaker: "馬羅",
      mood: "hope",
      line: "「哥哥去完成他該負的責任了……謝謝你，一直沒有放棄他，也替大家解開了這個冬天。」",
      subline:
        "雖然再也無法一起迎接春天，但馬羅含淚露出了釋懷的微笑，張開雙臂向你致上最深的感謝。",
      warmGlow: true,
    },
    {
      image: SCENE_ASSETS.mashEnd09,
      speaker: "馬羅",
      mood: "warm",
      line: isBoy
        ? "「再見了，溫柔的旅人！帶著我們沒能走到的春天，繼續往前走吧！」"
        : "「再見了，勇敢的旅人！帶著我們沒能走到的春天，繼續往前走吧！」",
      subline:
        "結界徹底崩解，馬羅在金色的春風中向你揮手道別——冬日樹洞的漫長寒夜，終於迎來終點。",
      warmGlow: true,
    },
  ];

  const slide = slides[step] ?? slides[slides.length - 1]!;
  const isLast = step >= slides.length - 1;
  const speakerColors =
    slide.speaker === "馬許"
      ? {
          badge: "border-[#f87171]/60 bg-[#450a0a]/85 text-[#fca5a5]",
          text: "text-[#fecaca]",
        }
      : slide.speaker === "馬羅" || slide.speaker === "馬羅的靈魂"
        ? {
            badge: "border-[#7dd3fc]/60 bg-[#0c4a6e]/75 text-[#bae6fd]",
            text: "text-[#e0f2fe]",
          }
        : slide.speaker === "馬許＆馬羅"
          ? {
              badge:
                "border-[#c084fc]/55 bg-gradient-to-r from-[#450a0a]/85 to-[#0c4a6e]/85 text-parchment",
              text: "text-parchment",
            }
          : DARK_MOOD_CLASSES[slide.mood];

  const handleNext = () => {
    if (!inputReady) return;
    const now = performance.now();
    if (now - lastAdvanceAtRef.current < SLIDE_ADVANCE_COOLDOWN_MS) return;
    lastAdvanceAtRef.current = now;

    audioEngine.playWoodTap();
    if (isLast) {
      audioEngine.playCompleteFanfare();
      onComplete();
      return;
    }
    setStep((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (step <= 0) return;
    audioEngine.playWoodTap();
    setStep((prev) => Math.max(0, prev - 1));
  };

  useCutsceneKeys({
    enabled: inputReady,
    onNext: handleNext,
    onPrev: handlePrev,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="終局劇情：永冬終結與離別"
      className="fixed inset-0 z-[71] flex items-center justify-center bg-[#060910]/95 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-amber-glow/40 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.88)]`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#131924] px-5 py-2.5 text-parchment">
          <span className="font-serif-story text-xs font-bold tracking-wider text-amber-glow sm:text-sm">
            永冬祭壇・終幕演出（{step + 1}/{slides.length}）
          </span>
          <button
            type="button"
            disabled={!inputReady}
            onClick={() => {
              if (!inputReady) return;
              audioEngine.playCompleteFanfare();
              onComplete();
            }}
            className={`rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition ${
              inputReady
                ? "cursor-pointer hover:bg-white/20"
                : "cursor-default opacity-40"
            }`}
          >
            略過演出
          </button>
        </div>

        {/* Visual Frame (16:9) */}
        <div
          onClick={handleNext}
          className={`relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black ${
            inputReady ? "cursor-pointer" : "cursor-default"
          }`}
        >
          <img
            key={slide.image}
            src={slide.image}
            alt={slide.speaker}
            draggable={false}
            className="animate-fade-in-story h-full w-full object-cover"
          />
          {slide.warmGlow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_55%_35%,rgba(245,192,101,0.2),transparent_68%)]"
            />
          )}
          <SnowfallOverlay flakeCount={slide.warmGlow ? 28 : 46} className="z-10" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(8,11,16,0.9)_0%,transparent_42%)]"
          />
        </div>

        {/* Unified Dark Storybook Subtitle & Action Panel */}
        <CutsceneDialogueBox
          accent={
            slide.speaker === "馬許"
              ? "crimson"
              : slide.speaker === "馬羅" || slide.speaker === "馬羅的靈魂"
                ? "frost"
                : "gold"
          }
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div key={step} className="animate-fade-in-story min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <span
                  className={`${CUTSCENE_BADGE_CLASS} ${speakerColors.badge}`}
                >
                  {slide.speaker}
                </span>
                <span className={CUTSCENE_STEP_CLASS}>
                  {step + 1} / {slides.length}
                </span>
              </div>
              <p
                className={`${CUTSCENE_LINE_CLASS} ${speakerColors.text}`}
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
                disabled={!inputReady}
                onClick={handleNext}
                className={
                  !inputReady
                    ? "cursor-default rounded-xl border border-white/15 bg-white/10 px-6 py-3 text-sm font-bold text-parchment/50 transition sm:text-base"
                    : isLast
                      ? "cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-6 py-3 text-sm font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:scale-105 sm:text-base"
                      : CUTSCENE_NEXT_BTN_CLASS
                }
              >
                {!inputReady
                  ? "演出開始中…"
                  : isLast
                    ? "走出結界・迎向結局 →"
                    : "繼續 (Space) ›"}
              </button>
            </div>
          </div>
        </CutsceneDialogueBox>
      </div>
    </div>
  );
}

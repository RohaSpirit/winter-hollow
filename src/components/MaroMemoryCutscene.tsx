import { useState } from "react";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { DARK_MOOD_CLASSES, type DialogueMood } from "@/lib/dialogueTheme";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";

interface MaroMemoryCutsceneProps {
  onComplete: () => void;
}

const MEMORY_SLIDES: ReadonlyArray<{
  image: string;
  speaker: string;
  mood: DialogueMood;
  line: string;
  subline: string;
}> = [
  {
    image: SCENE_ASSETS.maroMemory1,
    speaker: "馬羅的記憶・其一",
    mood: "hope",
    line: "在冰封整座森林的寒冬裡，雪地深處還靜靜開著最後一朵迎春小白花。",
    subline: "它微弱卻溫柔地散發著春天的氣息，是這片雪林裡僅存的奇蹟。",
  },
  {
    image: SCENE_ASSETS.maroMemory2,
    speaker: "馬羅的記憶・其二",
    mood: "normal",
    line: "那年冬天特別漫長，山腳下的村莊卻傳來了病重孩子的哭聲。",
    subline: "村民舉著火把與提燈踏進雪林，傳聞這裡還留著能治百病的迎春雛菊。",
  },
  {
    image: SCENE_ASSETS.maroMemory3,
    speaker: "馬羅的記憶・其三",
    mood: "hope",
    line: "「只要等到這朵花結出種子，明年春天就能救活大家了……」",
    subline: "馬羅跪在雪地裡細心護著那朵孤單綻放的小花，那是森林裡最後的希望。",
  },
  {
    image: SCENE_ASSETS.maroMemory4,
    speaker: "馬羅的記憶・其四",
    mood: "danger",
    line: "「快把花交出來！我的孩子已經快撐不住了！」",
    subline: "絕望的父親與村民終究找來了這裡。急著救孩子的父母，與想守護花種的精靈，誰都沒有錯……",
  },
  {
    image: SCENE_ASSETS.maroMemory5,
    speaker: "馬羅的記憶・其五",
    mood: "danger",
    line: "「不要踩到它——！」",
    subline: "混亂與推擠之間，馬羅用身體護住了花瓣，卻在冰冷的雪地上閉上了眼睛。",
  },
  {
    image: SCENE_ASSETS.maroMemory6,
    speaker: "馬羅的記憶・其六",
    mood: "sorrow",
    line: "花朵碎在血與雪裡，村民在悔恨與震驚中跪地痛哭。",
    subline: "等不到春天的祈願落空了，雪林裡只剩下再也喚不醒的小小身影。",
  },
  {
    image: SCENE_ASSETS.maroMemory7,
    speaker: "馬羅的記憶・其七",
    mood: "warm",
    line: "「哥哥，這片雪林裡……還會再開出春天的花嗎？」",
    subline: "從前馬許總是把溫暖的大衣裹在弟弟身上；可當他這一次趕到現場時，懷裡只剩下冰冷。",
  },
  {
    image: SCENE_ASSETS.maroMemory8,
    speaker: "馬羅的記憶・終幕",
    mood: "curse",
    line: "「不准結束……我不准時間就這樣帶走你——！」",
    subline:
      "馬許在崩潰與痛哭中強行啟動因果懷錶，凍結了整片森林的四季。隨著記憶拼圖歸位，無名小幽靈在微光中顯露了真正的模樣——「我叫馬羅……謝謝你幫我找回名字。」",
  },
];

export function MaroMemoryCutscene({ onComplete }: MaroMemoryCutsceneProps) {
  const [step, setStep] = useState(0);
  const slide = MEMORY_SLIDES[step];
  if (!slide) return null;
  const isLast = step >= MEMORY_SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) {
      audioEngine.playCompleteFanfare();
      onComplete();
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
      aria-label="馬羅的記憶回溯"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#060910]/95 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        key={
          slide.mood === "danger" || slide.mood === "curse"
            ? `maro-memory-quake-${step}`
            : "maro-memory-dialog"
        }
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-frost/35 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.85)] ${
          slide.mood === "danger" || slide.mood === "curse"
            ? "animate-[dialogue-jolt_460ms_ease-out_2]"
            : ""
        }`}
      >
        {/* Image Frame */}
        <div
          onClick={handleNext}
          className={`relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black ${
            isLast ? "" : "cursor-pointer"
          }`}
        >
          <img
            key={slide.image}
            src={slide.image}
            alt={slide.speaker}
            draggable={false}
            className="animate-fade-in-story h-full w-full object-cover"
          />
          <SnowfallOverlay flakeCount={45} className="z-10" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(8,11,16,0.9)_0%,transparent_45%)]"
          />
        </div>

        {/* Subtitle & Choice Panel */}
        <div className="border-t border-white/10 bg-[#121722] px-5 py-4 text-parchment sm:px-7 sm:py-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div key={step} className="animate-fade-in-story min-w-0 flex-1">
              <span
                className={`inline-block rounded-full border px-3 py-0.5 text-[11px] font-bold tracking-wider ${DARK_MOOD_CLASSES[slide.mood].badge}`}
              >
                {slide.speaker}（{step + 1}/{MEMORY_SLIDES.length}）
              </span>
              <p
                className={`mt-1.5 font-serif-story text-sm font-semibold sm:text-base md:text-lg ${DARK_MOOD_CLASSES[slide.mood].text}`}
              >
                {slide.line}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-parchment/75 sm:text-sm">
                {slide.subline}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment/85 transition hover:bg-white/20"
                >
                  ‹ 上一句
                </button>
              )}
              {!isLast ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="cursor-pointer rounded-xl border border-amber-glow/40 bg-amber-warm/25 px-5 py-2.5 text-sm font-bold text-amber-glow transition hover:bg-amber-warm/40"
                >
                  繼續回憶 (Space) ›
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playCompleteFanfare();
                    onComplete();
                  }}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-5 py-2.5 text-xs font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:scale-105 sm:text-sm"
                >
                  喚醒馬羅幽靈 →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

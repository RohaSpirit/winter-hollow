import { useState } from "react";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";

interface MaroMemoryCutsceneProps {
  onChooseTrueEnding: () => void;
  onChooseDarkEnding: () => void;
}

const MEMORY_SLIDES = [
  {
    image: SCENE_ASSETS.maroMemory1,
    speaker: "馬羅的記憶・其一",
    line: "「哥哥，這片雪林裡還會再開出春天的花嗎？」",
    subline: "從前，馬許總是把溫暖的大衣裹在體弱的弟弟身上，替他擋下所有寒風。",
  },
  {
    image: SCENE_ASSETS.maroMemory2,
    speaker: "馬羅的記憶・其二",
    line: "那年冬天特別漫長，山腳下的村莊卻傳來了病重孩子的哭聲。",
    subline: "村民舉著火把與提燈踏進雪林，傳聞這裡還留著最後一朵能治百病的迎春雛菊。",
  },
  {
    image: SCENE_ASSETS.maroMemory3,
    speaker: "馬羅的記憶・其三",
    line: "「只要等到這朵花結出種子，明年春天就能救活大家了……」",
    subline: "馬羅跪在雪地裡細心護著那朵孤單綻放的小白花，那是森林裡最後的希望。",
  },
  {
    image: SCENE_ASSETS.maroMemory4,
    speaker: "馬羅的記憶・其四",
    line: "「快把花交出來！我的孩子已經快撐不住了！」",
    subline: "絕望的父親與村民終究找來了這裡。急著救孩子的父母，與想守護花種的精靈，誰都沒有錯……",
  },
  {
    image: SCENE_ASSETS.maroMemory5,
    speaker: "馬羅的記憶・其五",
    line: "「不要踩到它——！」",
    subline: "混亂與推擠之間，馬羅用身體護住了花瓣，卻在冰冷的雪地上閉上了眼睛。",
  },
  {
    image: SCENE_ASSETS.maroMemory6,
    speaker: "馬羅的記憶・終幕",
    line: "花朵碎在血與雪裡，村民在悔恨中掩面痛哭。當馬許趕到並啟動因果懷錶時——已經太遲了。",
    subline: "懷錶凍結了時間，卻挽回不了早已消逝的生命。現在，這枚冰晶懷錶正靜靜停在你的面前……",
  },
] as const;

export function MaroMemoryCutscene({
  onChooseTrueEnding,
  onChooseDarkEnding,
}: MaroMemoryCutsceneProps) {
  const [step, setStep] = useState(0);
  const slide = MEMORY_SLIDES[step];
  if (!slide) return null;
  const isLast = step >= MEMORY_SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) return;
    audioEngine.playWoodTap();
    setStep((prev) => prev + 1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="馬羅的記憶回溯"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#060910]/95 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="relative flex w-full max-w-[min(96vw,calc((100dvh-11rem)*16/9))] flex-col overflow-hidden rounded-3xl border border-frost/35 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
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
              <span className="inline-block rounded-full border border-frost/35 bg-frost/15 px-3 py-0.5 text-[11px] font-bold tracking-wider text-[#bae6fd]">
                {slide.speaker}（{step + 1}/{MEMORY_SLIDES.length}）
              </span>
              <p className="mt-1.5 font-serif-story text-sm font-semibold text-parchment sm:text-base md:text-lg">
                {slide.line}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-parchment/75 sm:text-sm">
                {slide.subline}
              </p>
            </div>

            {!isLast ? (
              <button
                type="button"
                onClick={handleNext}
                className="shrink-0 cursor-pointer rounded-xl border border-amber-glow/40 bg-amber-warm/25 px-5 py-2.5 text-sm font-bold text-amber-glow transition hover:bg-amber-warm/40"
              >
                繼續回憶 ›
              </button>
            ) : (
              <div className="flex shrink-0 flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playDoorMonsterOpen();
                    onChooseDarkEnding();
                  }}
                  className="cursor-pointer rounded-xl border border-[#7dd3fc]/35 bg-[#1e293b] px-4 py-2.5 text-xs font-bold text-[#bae6fd] transition hover:bg-[#334155] sm:text-sm"
                >
                  拾起冰晶懷錶（延續輪迴）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playCompleteFanfare();
                    onChooseTrueEnding();
                  }}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-5 py-2.5 text-xs font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:scale-105 sm:text-sm"
                >
                  讓懷錶停下・走向下一個四季 →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

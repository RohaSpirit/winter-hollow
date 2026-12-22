import { SCENE_ASSETS } from "@/data/sceneData";
import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";
import type { PlayerGender } from "@/types";

interface CorpsesEndingModalProps {
  playerGender?: PlayerGender;
  loopCount: number;
  reasonText: string;
  onNextLoop: () => void;
}

export function CorpsesEndingModal({
  playerGender = "boy",
  loopCount,
  reasonText,
  onNextLoop,
}: CorpsesEndingModalProps) {
  const isBoy = playerGender === "boy";
  const imgSrc = isBoy
    ? SCENE_ASSETS.endingBadCorpsesMale
    : SCENE_ASSETS.endingBadCorpsesFemale;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="corpses-ending-title"
      className="fixed inset-0 z-[72] flex items-center justify-center bg-[#090405]/94 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        className={`relative flex ${STORY_ENDING_MODAL_CLASS} flex-col items-center overflow-hidden rounded-2xl border border-[#8f1d1d]/65 bg-gradient-to-b from-[#1a0a0c] to-[#0b0405] p-5 text-center text-parchment shadow-[0_0_80px_rgba(160,20,20,0.45)] sm:p-8`}
      >
        <span className="inline-block rounded-full border border-[#d45d48]/45 bg-[#d45d48]/15 px-3 py-1 text-xs font-semibold tracking-widest text-[#ff9b85]">
          BAD ENDING · 無數個失敗的自己
        </span>

        <img
          src={imgSrc}
          alt={
            isBoy
              ? "洞窟裡堆滿了無數輪迴失敗的少年"
              : "洞窟裡堆滿了無數輪迴失敗的少女"
          }
          draggable={false}
          className="mt-4 aspect-[4/3] max-h-[52vh] w-auto rounded-xl border border-white/10 object-contain shadow-2xl"
        />

        <h2
          id="corpses-ending-title"
          className="blood-text mt-4 font-(--font-serif-story) text-2xl font-black tracking-wider sm:text-3xl"
        >
          「每一次按下重來，前一個你都會留在這裡喔。」
        </h2>

        <p className="mt-3 font-(--font-serif-story) text-sm leading-relaxed text-parchment/90">
          {reasonText}
        </p>
        <p className="mt-1.5 text-xs text-parchment/65">
          {isBoy
            ? "提燈的光照亮了山壁深處——那些躺在雪泥與石堆裡的軀體，全都抱著和你一模一樣的黃銅提燈。"
            : "微弱的火光照亮了山壁深處——那些躺在雪泥與石堆裡的軀體，全都圍著和你一模一樣的格紋圍巾。"}
        </p>

        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={onNextLoop}
            className="cursor-pointer rounded-xl bg-toadstool px-6 py-2.5 text-sm font-bold text-parchment shadow transition hover:bg-toadstool/90"
          >
            進入第 {loopCount + 1} 輪輪迴
          </button>
        </div>
      </div>
    </div>
  );
}

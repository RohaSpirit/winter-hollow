import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";
import type { PlayerGender } from "@/types";

interface DarkEndingModalProps {
  playerGender: PlayerGender;
  loopCount: number;
  onRestart: () => void;
}

export function DarkEndingModal({
  playerGender,
  loopCount,
  onRestart,
}: DarkEndingModalProps) {
  const isBoy = playerGender === "boy";
  const portraitSrc = isBoy
    ? SCENE_ASSETS.playerDarkBoy
    : SCENE_ASSETS.playerDarkGirl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dark-ending-title"
      className="fixed inset-0 z-[72] flex items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_top,#1e293b_0%,#090d16_65%,#030508_100%)] p-4 backdrop-blur-sm"
    >
      <SnowfallOverlay flakeCount={65} />

      <div
        className={`animate-fade-in-story relative z-10 my-auto flex ${STORY_ENDING_MODAL_CLASS} flex-col items-center rounded-3xl border border-[#7dd3fc]/35 bg-[#0c111c]/90 p-6 text-center text-parchment shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-8`}
      >
        <span className="inline-block rounded-full border border-[#7dd3fc]/45 bg-[#0c4a6e]/40 px-4 py-1 text-xs font-semibold tracking-widest text-[#bae6fd]">
          DARK ENDING · 繼承懷錶的永冬守望者
        </span>

        <img
          src={portraitSrc}
          alt={isBoy ? "握著冰晶懷錶的腐化少年" : "懷抱冰晶懷錶的迷霧少女"}
          draggable={false}
          className="mt-4 max-h-[42vh] w-auto object-contain drop-shadow-[0_0_32px_rgba(125,211,252,0.4)]"
        />

        <h2
          id="dark-ending-title"
          className="mt-4 font-serif-story text-2xl font-bold text-[#bae6fd] sm:text-3xl"
        >
          「……只要不讓指針轉動，就沒有人會再失去什麼了吧。」
        </h2>

        <p className="mt-3 max-w-xl font-serif-story text-sm leading-relaxed text-parchment/90 sm:text-base">
          {isBoy
            ? "你接過了那枚佈滿冰霜裂紋的因果懷錶。黃銅提燈的火光熄滅了，取而代之的，是胸口散發出的幽藍寒霧。你走回樹洞坐下，等待著下一位在雪地裡醒來的旅人……"
            : "你把冰晶懷錶緊緊抱在胸前，格紋圍巾在幽霧中逐漸褪色。你走回樹洞的火爐旁坐下，用永遠不會變冷的熱可可，等待著下一位在雪地裡醒來的旅人……"}
        </p>

        <div className="mt-5 rounded-full border border-white/15 bg-white/5 px-5 py-1.5 text-xs text-[#bae6fd]/85">
          第 {loopCount} 輪黑暗結局 · 永冬仍在繼續
        </div>

        <button
          type="button"
          onClick={onRestart}
          className="mt-5 cursor-pointer rounded-xl border border-[#7dd3fc]/40 bg-[#1e293b] px-7 py-3 text-sm font-bold text-[#e0f2fe] shadow-lg transition hover:bg-[#334155]"
        >
          再次醒於風雪之中（進入下一輪）
        </button>
      </div>
    </div>
  );
}

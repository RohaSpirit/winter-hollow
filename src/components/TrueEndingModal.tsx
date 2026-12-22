import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";

interface TrueEndingModalProps {
  elapsedSeconds: number;
  onRestart: () => void;
  onContinueExplore: () => void;
}

export function TrueEndingModal({
  elapsedSeconds,
  onRestart,
  onContinueExplore,
}: TrueEndingModalProps) {
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="true-ending-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#090d16]/88 p-4 backdrop-blur-sm"
    >
      <div
        className={`relative ${STORY_ENDING_MODAL_CLASS} rounded-2xl border border-amber-glow/55 bg-gradient-to-b from-[#1a2234] to-[#0f131d] p-6 text-center text-parchment shadow-[0_0_70px_rgba(245,192,101,0.28)] sm:p-8`}
      >
        <span className="inline-block rounded-full border border-amber-glow/40 bg-amber-glow/15 px-3 py-1 text-xs font-semibold tracking-widest text-amber-glow">
          TRUE ENDING · 破曉逃離
        </span>

        <h2
          id="true-ending-title"
          className="mt-3 font-(--font-serif-story) text-2xl font-bold text-amber-glow sm:text-3xl"
        >
          冬夜終於迎來真正的黎明
        </h2>

        <p className="mt-4 font-(--font-serif-story) text-sm leading-relaxed text-parchment/90 sm:text-base">
          你將四條異樣線索攤在桌上——縫住的故事書、冰冷的小老鼠、不再開花的溪邊、以及門外那道試圖喚醒你的黑影。
        </p>
        <p className="mt-3 font-(--font-serif-story) text-sm leading-relaxed text-parchment/85 sm:text-base">
          在馬許伸手拉住你之前，你猛然拉開圓窗木門的門栓，迎著第一道冬日晨光衝出樹洞。身後傳來樹根不甘的沙沙低鳴，但這一次，雪地上終於留下了「走出去」的腳印。
        </p>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-parchment/75">
          揭開真相並逃離耗時：{mins > 0 ? `${mins} 分 ` : ""}
          {secs} 秒
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer rounded-xl bg-amber-glow px-5 py-2.5 text-sm font-bold text-bark shadow transition hover:bg-amber-glow/90"
          >
            重新開始故事
          </button>
          <button
            type="button"
            onClick={onContinueExplore}
            className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
          >
            繼續自由探索
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";
import type { PlayerGender } from "@/types";

interface MaroEndingModalProps {
  playerGender: PlayerGender;
  loopCount: number;
  elapsedSeconds: number;
  onRestart: () => void;
}

export function MaroEndingModal({
  playerGender,
  loopCount,
  elapsedSeconds,
  onRestart,
}: MaroEndingModalProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="maro-ending-title"
      className="fixed inset-0 z-[72] flex items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_top,#fef3c7_0%,#93c5fd_36%,#1e293b_100%)] p-4 backdrop-blur-sm"
    >
      <div
        className={`relative my-auto flex ${STORY_ENDING_MODAL_CLASS} flex-col items-center rounded-3xl border border-amber-glow/55 bg-[#1b1510]/85 p-6 text-center text-parchment shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-md transition-all duration-1000 sm:p-8 ${
          entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <span className="inline-block rounded-full border border-amber-glow/60 bg-amber-glow/20 px-4 py-1 text-xs font-semibold tracking-widest text-[#ffe5a3]">
          TRUE ENDING · 馬羅線 · 照進峽谷的春光
        </span>

        <img
          src={SCENE_ASSETS.endingGoodSpring}
          alt="伸手迎向春日陽光與溪流花朵的結局插畫"
          draggable={false}
          className="mt-5 max-h-[44vh] w-full rounded-2xl border border-amber-glow/40 object-cover shadow-[0_0_45px_rgba(255,220,130,0.35)]"
        />

        <h2
          id="maro-ending-title"
          className="mt-5 font-(--font-serif-story) text-2xl font-bold text-[#ffe5a3] sm:text-3xl"
        >
          「哥哥，冬天已經結束了……你看，陽光真的照進來了。」
        </h2>

        <p className="mt-3 max-w-2xl font-(--font-serif-story) text-sm leading-relaxed text-parchment/95 sm:text-base">
          四道記憶鎖鏈化作金粉散去，馬許看著終於展露笑容的弟弟馬羅，再也無力維持懷錶法陣的運作。
          他放下多年的執念輕輕抱住馬羅，隨後提著暖黃提燈，親自成為所有受困旅人亡魂的引路人，陪伴他們前往地獄完成最後的贖罪；馬羅也在微笑與祝福中，迎來真正的安息。
        </p>

        <p className="mt-2 max-w-2xl font-(--font-serif-story) text-sm leading-relaxed text-[#ffe6b3]/85 sm:text-base">
          馬許馬羅兄弟迎來最後的結局，積雪融化成清澈的溪水，野花重新沿著河岸綻放。
          {playerGender === "boy"
            ? "你收起不再需要的黃銅提燈，伸出手迎向從指間灑落的暖陽。"
            : "你解下厚重的格紋圍巾，感受春風拂過臉龐，伸手迎向從指間灑落的暖陽。"}
        </p>

        <p className="mt-2 max-w-2xl font-(--font-serif-story) text-xs leading-relaxed text-[#bae6fd]/85 sm:text-sm">
          霜鐘村口，守夜二十年的灰紫斗篷劍士凱望著奔跑而來的孩子，這一次沒有拔出「黎明」，只是靜靜起身，跟著走過融雪。幾個月後，女孩拎著那雙右腳補了紅皮的舊靴子跑來：「凱叔叔！我的鞋子穿不下了——這次是我長大了嗎？」凱微笑點頭，一滴眼淚落在舊靴子上：「是啊。真好啊……妳終於長大了。」
        </p>

        <div className="mt-5 rounded-full border border-amber-glow/35 bg-[#24160b]/75 px-5 py-2 text-xs text-[#ffe5a3]/90">
          第 {loopCount} 輪真結局 · 耗時 {mins > 0 ? `${mins} 分 ` : ""}
          {secs} 秒 · 馬羅與所有旅人皆已安息
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-7 py-3 text-sm font-bold text-bark shadow-[0_0_30px_rgba(245,192,101,0.5)] transition hover:scale-105"
          >
            開啟新的故事（再玩一次）
          </button>
        </div>
      </div>
    </div>
  );
}

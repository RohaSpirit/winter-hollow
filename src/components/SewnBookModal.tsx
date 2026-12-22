import { SCENE_ASSETS } from "@/data/sceneData";
import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";

interface SewnBookModalProps {
  onClose: () => void;
}

export function SewnBookModal({ onClose }: SewnBookModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sewn-book-title"
      className="fixed inset-0 z-[62] flex items-center justify-center bg-[#120b07]/80 p-4 backdrop-blur-xs"
    >
      <div
        className={`relative ${STORY_ENDING_MODAL_CLASS} rounded-2xl border-2 border-[#7a583b] bg-[#f3e6cb] p-5 text-bark shadow-[0_20px_60px_rgba(0,0,0,0.65)] sm:p-7`}
      >
        <div className="mb-3 flex items-center justify-between border-b border-dashed border-bark/25 pb-2">
          <span className="text-xs font-semibold tracking-widest text-toadstool">
            冬夜故事書 · 被縫住的末頁
          </span>
          <span className="text-xs text-bark-soft">線頭已拆開</span>
        </div>

        <img
          src={SCENE_ASSETS.sewnBook}
          alt="被紅線縫住的冬夜故事書特寫"
          draggable={false}
          className="mb-4 max-h-52 w-full rounded-xl border border-bark/20 object-cover shadow-md"
        />

        <h3
          id="sewn-book-title"
          className="font-(--font-serif-story) text-xl font-bold text-bark sm:text-2xl"
        >
          「第 104 頁：留宿者名單」
        </h3>

        <div className="mt-4 space-y-3 rounded-xl border border-bark/20 bg-[#ebd9b5]/65 p-4 font-(--font-serif-story) text-sm leading-relaxed text-bark">
          <p>
            <span className="font-bold text-toadstool">十二月十三日：</span>
            馬許泡的肉桂可可好暖，這裡比雪林舒服多了，我決定多住一晚。
          </p>
          <p>
            <span className="font-bold text-toadstool">十二月？？日：</span>
            門外有人在拍門，但我記得馬許說外頭很危險，所以我沒開門。小老鼠好像睡著了，身體冰冰的。
          </p>
          <p className="border-t border-dashed border-bark/20 pt-2 text-[#7c1d1d]">
            <span className="font-bold">（被紅線反覆縫死的一行字）：</span>
            「別喝太多熱可可。這座樹洞沒有春天——去年留下的同伴，全都長在右邊牆上的蘑菇裡。」
          </p>
          <p className="border-t border-dashed border-bark/20 pt-2 text-xs text-bark-soft">
            <span className="font-bold text-[#7c1d1d]">（書頁夾角被指甲刮出的細字）：</span>
            「……他在深夜對著懷錶喊著『馬羅』的名字，在錯誤的時刻啟動了法陣……原來被他困在這個冬天裡的，不只是我們，還有他弟弟的靈魂……」
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-bark px-5 py-2 text-sm font-semibold text-parchment transition hover:bg-bark/90"
          >
            闔上書頁
          </button>
        </div>
      </div>
    </div>
  );
}

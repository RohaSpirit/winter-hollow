import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  CheckStampIcon,
  SparkleIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from "@/components/Icons";
import {
  getPrimaryTabMeta,
  SCENE_LABELS,
  SceneJournalTab,
  type SceneJournalState,
} from "@/components/SceneJournalTab";
import {
  EASTER_EGGS,
  HIDDEN_ITEMS,
  ITEM_HOLD_HINTS,
  SCENE_ASSETS,
  SECRET_EGGS,
  TRUTH_CLUES,
} from "@/data/sceneData";
import type { ClueId, GameMode, HiddenItem, SceneId } from "@/types";

export type ScrollTab = "items" | "eggs" | "truth" | "test";

interface ChecklistPanelProps {
  activeTab: ScrollTab;
  sceneJournal: SceneJournalState;
  foundItemIds: ReadonlySet<string>;
  discoveredEggIds: ReadonlySet<string>;
  discoveredSecretIds: ReadonlySet<string>;
  unlockedClueIds: ReadonlySet<ClueId>;
  selectedItemId: string | null;
  heldItemId: string | null;
  gameMode: GameMode;
  targetItemId: string | null;
  volume: number;
  muted: boolean;
  compactDrawer?: boolean;
  onChangeTab: (tab: ScrollTab) => void;
  onSelectItem: (item: HiddenItem) => void;
  onToggleHoldItem: (item: HiddenItem) => void;
  onRequestHintForItem: (item: HiddenItem) => void;
  onNavigateScene: (scene: SceneId) => void;
  onReturnHollow: () => void;
  onToggleFishing: (active: boolean) => void;
  onShowJournalNote: (title: string, text: string, tone?: "hint" | "egg") => void;
  onOpenBossBattle: () => void;
  onTriggerTrueEnding: () => void;
  onTestMaroBattle?: () => void;
  onTestMash2DBattle?: () => void;
  onTestKaiBattle?: () => void;
  onTestGoldenWormBattle?: () => void;
  onTestTrainingGround?: () => void;
  onChangeVolume: (next: number) => void;
}

const EGG_CLUES: Record<string, string> = {
  "sleeping-mouse": "核桃殼床尾的綠色圓墊上",
  "mushroom-elf": "坐在核桃殼床上喝熱飲的馬許",
  "hanging-lantern": "懸掛在樹洞正上方的大提燈",
  "bedside-lantern": "核桃殼床邊的溫暖小提燈",
  "shelf-candle": "右側木架上點燃的小蠟燭",
  "wooden-door": "左側通往雪林的圓窗木門",
};

export function ChecklistPanel({
  activeTab,
  sceneJournal,
  foundItemIds,
  discoveredEggIds,
  discoveredSecretIds,
  unlockedClueIds,
  selectedItemId,
  heldItemId,
  gameMode,
  targetItemId,
  volume,
  muted,
  compactDrawer = false,
  onChangeTab,
  onSelectItem,
  onToggleHoldItem,
  onRequestHintForItem,
  onNavigateScene,
  onReturnHollow,
  onToggleFishing,
  onShowJournalNote,
  onOpenBossBattle,
  onTriggerTrueEnding,
  onTestMaroBattle,
  onTestMash2DBattle,
  onTestKaiBattle,
  onTestGoldenWormBattle,
  onTestTrainingGround,
  onChangeVolume,
}: ChecklistPanelProps) {
  const foundCount = foundItemIds.size;
  const totalItems = HIDDEN_ITEMS.length;
  const isHollow = sceneJournal.activeScene === "hollow";
  const primaryTab = getPrimaryTabMeta(sceneJournal, foundCount, totalItems);
  const sceneLabel = SCENE_LABELS[sceneJournal.activeScene];

  const selectedItem =
    HIDDEN_ITEMS.find((item) => item.id === selectedItemId) ??
    HIDDEN_ITEMS.find((item) => !foundItemIds.has(item.id)) ??
    null;

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  const isMoved = offset.x !== 0 || offset.y !== 0;

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea, ul")) return;

    const el = asideRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const baseLeft = rect.left - offset.x;
    const baseTop = rect.top - offset.y;

    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      minX: -baseLeft - rect.width * 0.12,
      maxX: window.innerWidth - baseLeft - rect.width * 0.88,
      minY: 44 - baseTop,
      maxY: window.innerHeight - baseTop - rect.height * 0.85,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const nextX = Math.min(
      drag.maxX,
      Math.max(drag.minX, drag.originX + (event.clientX - drag.startX)),
    );
    const nextY = Math.min(
      drag.maxY,
      Math.max(drag.minY, drag.originY + (event.clientY - drag.startY)),
    );
    setOffset({ x: Math.round(nextX), y: Math.round(nextY) });
  };

  const endDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const totalEggsCount = EASTER_EGGS.length + SECRET_EGGS.length;
  const foundEggsCount = discoveredEggIds.size + discoveredSecretIds.size;
  const heldItem = heldItemId
    ? (HIDDEN_ITEMS.find((item) => item.id === heldItemId) ?? null)
    : null;

  return (
    <aside
      ref={asideRef}
      onPointerDown={compactDrawer ? undefined : handlePointerDown}
      onPointerMove={compactDrawer ? undefined : handlePointerMove}
      onPointerUp={compactDrawer ? undefined : endDrag}
      onPointerCancel={compactDrawer ? undefined : endDrag}
      style={
        compactDrawer
          ? undefined
          : {
              width: "min(100cqw, calc(100cqh * 3 / 4))",
              height: "min(100cqh, calc(100cqw * 4 / 3))",
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
            }
      }
      className={
        compactDrawer
          ? "relative flex h-full w-full flex-col select-none"
          : `relative shrink-0 select-none ${
              isDragging
                ? "cursor-grabbing"
                : "transition-transform duration-150 ease-out"
            }`
      }
    >
      {/* Subtle wooden/brass hanging peg anchoring the scroll rope when docked */}
      {!compactDrawer && !isMoved && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[1.2%] left-1/2 z-10 size-2.5 -translate-x-1/2 rounded-full border border-bark/50 bg-gradient-to-br from-[#c99b56] to-[#6e4b2a] shadow-[0_2px_4px_rgba(59,42,30,0.35)]"
        />
      )}

      {/* Top wooden rod drag handle + double-click / button to reset position */}
      {!compactDrawer && (
        <div
          onDoubleClick={() => setOffset({ x: 0, y: 0 })}
          title="拖曳掛軸可自由移動位置（雙擊回到原位）"
          className="absolute inset-x-[12%] top-[10.5%] z-20 flex h-[8.5%] touch-none items-center justify-end pr-2 cursor-grab active:cursor-grabbing"
        >
          {isMoved && (
            <button
              type="button"
              onClick={() => setOffset({ x: 0, y: 0 })}
              title="將掛軸移回右側預設位置"
              className="cursor-pointer rounded-full border border-bark/30 bg-[#fbf5e4]/90 px-2 py-0.5 font-(--font-serif-story) text-[11px] font-bold text-bark shadow-xs transition hover:bg-[#fff9ea]"
            >
              歸位
            </button>
          )}
        </div>
      )}

      {/* Clean hanging parchment scroll artwork locked 1:1 to aside box */}
      {!compactDrawer && (
        <img
          src={SCENE_ASSETS.checklistScroll}
          alt=""
          draggable={false}
          aria-hidden="true"
          className="pointer-events-none block size-full object-fill drop-shadow-[0_10px_22px_rgba(78,52,32,0.16)]"
        />
      )}

      {/* Safe area locked strictly inside the double-line parchment frame */}
      <div
        className={
          compactDrawer
            ? "flex min-h-0 flex-1 flex-col gap-2.5 font-(--font-serif-story)"
            : "absolute inset-x-[20.8%] top-[21.5%] bottom-[14.8%] z-10 flex flex-col gap-2 overflow-hidden px-1 font-(--font-serif-story)"
        }
      >
        {/* Current location header pill */}
        <div
          key={sceneJournal.activeScene}
          className="animate-fade-in-story flex shrink-0 items-center justify-between gap-1.5 border-b border-dashed border-bark/20 pb-1.5"
        >
          <span className="truncate text-sm font-bold tracking-wider text-bark xl:text-[15px] 2xl:text-base">
            ✦ {sceneLabel}
          </span>
          {!isHollow && (
            <span className="shrink-0 rounded-full bg-amber-glow/22 px-2.5 py-0.5 text-xs font-semibold text-bark-soft">
              區域手札
            </span>
          )}
        </div>

        {/* Four-page storybook index tab switcher */}
        <div className="grid shrink-0 grid-cols-4 border-b border-bark/20">
          <button
            type="button"
            onClick={() => onChangeTab("items")}
            className={`cursor-pointer border-b-2 px-1 py-2 text-xs font-bold tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-warm/60 xl:text-sm 2xl:text-[15px] ${
              activeTab === "items"
                ? "border-amber-warm bg-[#fbf5e4]/45 text-bark"
                : "border-transparent text-bark-soft/80 hover:text-bark"
            }`}
          >
            {primaryTab.label} ({primaryTab.count}/{primaryTab.total})
          </button>
          <button
            type="button"
            onClick={() => onChangeTab("eggs")}
            className={`cursor-pointer border-b-2 px-1 py-2 text-xs font-bold tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-warm/60 xl:text-sm 2xl:text-[15px] ${
              activeTab === "eggs"
                ? "border-amber-warm bg-[#fbf5e4]/45 text-bark"
                : "border-transparent text-bark-soft/80 hover:text-bark"
            }`}
          >
            彩蛋 ({foundEggsCount}/{totalEggsCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeTab("truth")}
            className={`cursor-pointer border-b-2 px-1 py-2 text-xs font-bold tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-warm/60 xl:text-sm 2xl:text-[15px] ${
              activeTab === "truth"
                ? "border-toadstool bg-[#fbf5e4]/45 text-toadstool"
                : "border-transparent text-bark-soft/80 hover:text-toadstool"
            }`}
          >
            異樣 ({unlockedClueIds.size}/{TRUTH_CLUES.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeTab("test")}
            className={`cursor-pointer border-b-2 px-1 py-2 text-xs font-bold tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-warm/60 xl:text-sm 2xl:text-[15px] ${
              activeTab === "test"
                ? "border-slate-700 bg-[#fbf5e4]/45 text-slate-900"
                : "border-transparent text-bark-soft/80 hover:text-slate-900"
            }`}
          >
            測試
          </button>
        </div>

        {activeTab === "items" && !isHollow ? (
          <div
            key={`journal-${sceneJournal.activeScene}`}
            className="animate-fade-in-story flex min-h-0 flex-1 flex-col gap-2"
          >
            {heldItem &&
              !(
                sceneJournal.activeScene === "forest" &&
                heldItem.id === "flower-frame"
              ) && (
                <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-amber-warm/70 bg-amber-glow/22 px-2 py-1">
                  <span className="truncate text-[11px] font-medium text-bark">
                    手持「{heldItem.name}」
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleHoldItem(heldItem)}
                    className="shrink-0 cursor-pointer rounded border border-bark/25 bg-[#fbf5e4]/85 px-2 py-0.5 text-[10px] font-semibold text-bark transition hover:bg-white"
                  >
                    放下
                  </button>
                </div>
              )}
            <SceneJournalTab
              journal={sceneJournal}
              foundItemIds={foundItemIds}
              unlockedClueIds={unlockedClueIds}
              heldItemId={heldItemId}
              onToggleHoldItem={onToggleHoldItem}
              onNavigateScene={onNavigateScene}
              onReturnHollow={onReturnHollow}
              onToggleFishing={onToggleFishing}
              onShowJournalNote={onShowJournalNote}
              onOpenBossBattle={onOpenBossBattle}
              onStartMaroTrial={onTestMaroBattle}
            />
          </div>
        ) : activeTab === "items" ? (
          <>
            {/* Subtitle */}
            <p className="shrink-0 line-clamp-2 text-[13px] leading-relaxed text-bark-soft xl:text-sm 2xl:text-[15px]">
              {gameMode === "targeted" && targetItemId
                ? `點名尋寶中：請先找出「${HIDDEN_ITEMS.find((i) => i.id === targetItemId)?.name ?? ""}」`
                : selectedItem
                  ? foundItemIds.has(selectedItem.id)
                    ? `馬許心得：${selectedItem.elfComment}`
                    : `尋找藏在樹洞各處的 12 項過冬物品`
                  : "已全數收齊 12 項過冬物品！"}
            </p>

            {/* Selected found item hold/use bar OR unfound item clue bar */}
            {heldItem ? (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-amber-warm/70 bg-amber-glow/22 px-3 py-2">
                <span className="line-clamp-2 text-xs font-medium leading-snug text-bark xl:text-sm">
                  手持「{heldItem.name}」：
                  {ITEM_HOLD_HINTS[heldItem.id] ?? "點擊場景物件試著互動吧！"}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleHoldItem(heldItem)}
                  className="shrink-0 cursor-pointer rounded border border-bark/25 bg-[#fbf5e4]/85 px-2.5 py-1 text-xs font-semibold text-bark transition hover:bg-white"
                >
                  放下
                </button>
              </div>
            ) : selectedItem && foundItemIds.has(selectedItem.id) ? (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-pine/35 bg-pine/10 px-3 py-2">
                <span className="truncate text-[13px] font-semibold text-pine xl:text-sm">
                  已收齊：{selectedItem.name}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleHoldItem(selectedItem)}
                  className="shrink-0 cursor-pointer rounded border border-pine/40 bg-[#fbf5e4]/85 px-3 py-1 text-xs font-semibold text-pine transition hover:bg-amber-glow/35 hover:text-bark xl:text-[13px]"
                >
                  手持使用
                </button>
              </div>
            ) : selectedItem && !foundItemIds.has(selectedItem.id) ? (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-dashed border-amber-warm/45 bg-amber-glow/14 px-3 py-2">
                <span className="truncate text-[13px] font-medium text-bark-soft xl:text-sm">
                  提示：{selectedItem.name}
                </span>
                <button
                  type="button"
                  onClick={() => onRequestHintForItem(selectedItem)}
                  className="shrink-0 cursor-pointer rounded border border-bark/25 bg-[#fbf5e4]/65 px-3 py-1 text-xs font-semibold text-bark transition hover:bg-amber-glow/35 xl:text-[13px]"
                >
                  標示
                </button>
              </div>
            ) : null}

            {/* 12-item 2-column checklist with vintage square checkboxes */}
            <ul className="scrollbar-parchment grid min-h-0 flex-1 content-start grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {HIDDEN_ITEMS.map((item) => {
                const isFound = foundItemIds.has(item.id);
                const isTarget = gameMode === "targeted" && targetItemId === item.id;
                const isMasked = gameMode === "targeted" && !isFound && !isTarget;
                const isSelected = selectedItem?.id === item.id;
                const isHeld = heldItemId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={isMasked}
                      onClick={() => onSelectItem(item)}
                      className={`flex w-full items-center gap-2 rounded-md border px-2 py-2 text-left text-[13px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-warm/60 xl:text-[15px] 2xl:text-base ${
                        isHeld
                          ? "cursor-pointer border-amber-warm bg-amber-glow/30 text-bark ring-1 ring-amber-warm"
                          : isFound
                            ? "cursor-pointer border-pine/30 bg-pine/10 text-pine"
                            : isMasked
                              ? "cursor-not-allowed border-bark/10 bg-[#fbf5e4]/20 text-bark-soft/50"
                              : isTarget || isSelected
                                ? "cursor-pointer border-amber-warm/65 bg-[#fff9ea]/60 text-bark shadow-2xs"
                                : "cursor-pointer border-bark/18 bg-[#fbf5e4]/35 text-bark hover:border-bark/35 hover:bg-[#fffaf0]/60"
                      }`}
                    >
                      <span
                        className={`flex size-4.5 shrink-0 items-center justify-center rounded-[3px] border xl:size-5 ${
                          isFound
                            ? "border-pine bg-pine text-parchment"
                            : "border-bark/40 bg-[#fffdf7]/60"
                        }`}
                      >
                        {isFound && <CheckStampIcon className="size-3.5" />}
                      </span>
                      <span
                        className={`truncate font-semibold ${isFound ? "line-through opacity-80" : ""}`}
                      >
                        {isMasked ? "？？？" : item.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : activeTab === "eggs" ? (
          /* Page 2: Easter Egg Statistics & Guide */
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <p className="flex shrink-0 items-start gap-1.5 text-[13px] leading-snug text-bark-soft xl:text-sm">
              <SparkleIcon className="mt-0.5 size-4 shrink-0 text-amber-warm" />
              <span>
                {isHollow
                  ? "點點樹洞裡的提燈、蠟燭與小動物，還有隱藏奇遇等你發掘！"
                  : "此頁為樹洞內互動彩蛋紀錄，隨時可回樹洞補收！"}
              </span>
            </p>

            <ul className="scrollbar-parchment grid min-h-0 flex-1 content-start grid-cols-1 gap-2 overflow-y-auto pr-1 pb-2 [mask-image:linear-gradient(to_bottom,black_92%,transparent_100%)]">
              {EASTER_EGGS.map((egg) => {
                const found = discoveredEggIds.has(egg.id);
                return (
                  <li
                    key={egg.id}
                    className={`rounded-md border px-3 py-2 transition ${
                      found
                        ? "border-amber-warm/40 bg-amber-glow/14"
                        : "border-bark/16 bg-[#fbf5e4]/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[13px] font-bold text-bark xl:text-[15px]">
                        {found ? egg.name : "？？？"}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none ${
                          found
                            ? "border-pine/25 bg-pine/12 text-pine"
                            : "border-bark/15 bg-bark/5 text-bark-soft"
                        }`}
                      >
                        {found ? "已發現" : "未探索"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-bark-soft xl:text-[13.5px]">
                      {found
                        ? (egg.lines[0] ?? "")
                        : `線索：${EGG_CLUES[egg.id] ?? "在樹洞裡仔細找找"}`}
                    </p>
                  </li>
                );
              })}

              {SECRET_EGGS.map((secret) => {
                const found = discoveredSecretIds.has(secret.id);
                return (
                  <li
                    key={secret.id}
                    className={`rounded-md border px-3 py-2 transition ${
                      found
                        ? "border-toadstool/35 bg-toadstool/8"
                        : "border-dashed border-bark/20 bg-[#fbf5e4]/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[13px] font-bold text-bark xl:text-[15px]">
                        {found ? `★ ${secret.name}` : "★ 隱藏奇遇"}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none ${
                          found
                            ? "border-toadstool/30 bg-toadstool/12 text-toadstool"
                            : "border-bark/15 bg-bark/5 text-bark-soft"
                        }`}
                      >
                        {found ? "已解鎖" : "未解鎖"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-bark-soft xl:text-[13.5px]">
                      {found ? secret.discoveredText : `線索：${secret.clue}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : activeTab === "truth" ? (
          /* Page 3: Core Dark Narrative Truth Clues */
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <p className="shrink-0 text-[13px] leading-snug text-bark-soft xl:text-sm">
              使用尋獲的道具與場景互動，拼湊這座樹洞從未說出口的真相。
            </p>

            <ul className="scrollbar-parchment grid min-h-0 flex-1 content-start grid-cols-1 gap-2 overflow-y-auto pr-1 pb-2 [mask-image:linear-gradient(to_bottom,black_92%,transparent_100%)]">
              {TRUTH_CLUES.map((clue) => {
                const unlocked = unlockedClueIds.has(clue.id);
                return (
                  <li
                    key={clue.id}
                    className={`rounded-md border px-3 py-2 transition ${
                      unlocked
                        ? "border-toadstool/45 bg-toadstool/10"
                        : "border-dashed border-bark/20 bg-[#fbf5e4]/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[13px] font-bold xl:text-[15px] ${
                          unlocked ? "text-toadstool" : "text-bark"
                        }`}
                      >
                        {unlocked ? clue.title : "？？？"}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none ${
                          unlocked
                            ? "border-toadstool/35 bg-toadstool/15 text-toadstool"
                            : "border-bark/15 bg-bark/5 text-bark-soft"
                        }`}
                      >
                        {unlocked ? "已揭露" : "未解"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-bark-soft xl:text-[13.5px]">
                      {unlocked ? clue.revealedText : `線索：${clue.hint}`}
                    </p>
                  </li>
                );
              })}
            </ul>

            {unlockedClueIds.size >= TRUTH_CLUES.length && (
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={onTriggerTrueEnding}
                  className="cursor-pointer rounded-lg border border-toadstool bg-toadstool px-3 py-2.5 text-xs font-bold text-parchment shadow transition hover:bg-toadstool/90 xl:text-sm"
                >
                  揭穿真相・進入法陣山洞
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="button"
                onClick={onTriggerTrueEnding}
                className="cursor-pointer rounded-lg border border-toadstool bg-toadstool px-3 py-2.5 text-xs font-bold text-parchment shadow transition hover:bg-toadstool/90 xl:text-sm"
              >
                前往法陣山洞・試玩 Boss 戰
              </button>
              {onTestMash2DBattle && (
                <button
                  type="button"
                  onClick={onTestMash2DBattle}
                  className="cursor-pointer rounded-lg border border-red-700/55 bg-red-900/18 px-3 py-2 text-xs font-bold text-red-950 transition hover:bg-red-900/28 xl:text-sm"
                >
                  試玩「終焉殘軀・馬許」（2D 狂暴階段）
                </button>
              )}
              {onTestMaroBattle && (
                <button
                  type="button"
                  onClick={onTestMaroBattle}
                  className="cursor-pointer rounded-lg border border-[#456C91]/55 bg-[#456C91]/18 px-3 py-2 text-xs font-bold text-[#2b4a69] transition hover:bg-[#456C91]/28 xl:text-sm"
                >
                  試玩馬羅線（靈魂共鳴＋8 幕回憶）
                </button>
              )}
              {onTestKaiBattle && (
                <button
                  type="button"
                  onClick={onTestKaiBattle}
                  className="cursor-pointer rounded-lg border border-sky-600/50 bg-sky-900/15 px-3 py-2 text-xs font-bold text-sky-900 transition hover:bg-sky-900/25 xl:text-sm"
                >
                  試玩「負罪之劍・凱」（殘鐘祈願所決鬥）
                </button>
              )}
              {onTestGoldenWormBattle && (
                <button
                  type="button"
                  onClick={onTestGoldenWormBattle}
                  className="cursor-pointer rounded-lg border border-amber-500/60 bg-amber-400/20 px-3 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-400/35 xl:text-sm"
                >
                  試玩「黃金蚯蚓王」（巢穴 Boss 戰）
                </button>
              )}
              {onTestTrainingGround && (
                <button
                  type="button"
                  onClick={onTestTrainingGround}
                  className="cursor-pointer rounded-lg border border-slate-500/60 bg-white/80 px-3 py-2 text-xs font-bold text-slate-900 transition hover:bg-white xl:text-sm"
                >
                  進入「訓練場」（純白線條動作測試場）
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer volume control inside parchment bottom */}
        <div className="mt-auto flex shrink-0 items-center justify-between gap-2 border-t border-dashed border-bark/20 pt-2">
          <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-bark-soft xl:text-sm">
            {muted || volume === 0 ? (
              <VolumeOffIcon className="size-4.5 text-bark-soft" />
            ) : (
              <VolumeOnIcon className="size-4.5 text-bark" />
            )}
            <span>音量</span>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onChangeVolume(Math.max(0, volume - 0.1))}
              aria-label="降低音量"
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border border-bark/25 bg-[#fbf5e4]/65 text-sm font-bold text-bark transition hover:bg-amber-glow/30 xl:size-7"
            >
              -
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={muted ? 0 : Math.round(volume * 100)}
              aria-label="整體音量"
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              className="h-2 w-full max-w-[140px] cursor-pointer accent-[#b9772e]"
            />
            <button
              type="button"
              onClick={() => onChangeVolume(Math.min(1, volume + 0.1))}
              aria-label="提高音量"
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border border-bark/25 bg-[#fbf5e4]/65 text-sm font-bold text-bark transition hover:bg-amber-glow/30 xl:size-7"
            >
              +
            </button>
            <span className="w-10 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-bark-soft xl:text-[13px]">
              {muted ? 0 : Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

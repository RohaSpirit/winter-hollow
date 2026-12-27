import { useState } from "react";
import { CheckStampIcon, SparkleIcon } from "@/components/Icons";
import {
  FISHING_LOOT_TABLE,
  HIDDEN_ITEMS,
  SCENE_ASSETS,
  TRUTH_CLUES,
} from "@/data/sceneData";
import type { ClueId, HiddenItem, SceneId } from "@/types";

export interface SceneJournalState {
  activeScene: SceneId;
  visitedScenes: ReadonlySet<SceneId>;
  inspectedHotspotIds: ReadonlySet<string>;
  canyonUnlocked: boolean;
  caughtFishingIds: ReadonlySet<string>;
  fishingMode: boolean;
  hasGraveHint: boolean;
  normalWorms: number;
  goldenWorms: number;
  graveInspectCount: number;
  graveSoulRevealed: boolean;
  maroFedFish: boolean;
  hasSnowKey: boolean;
  maroAwakened: boolean;
  maroTrialCleared: boolean;
  unreachedCleared: boolean;
  caveKlotskiSolved: boolean;
  caveShattered: boolean;
  loopCount: number;
  lastDeathSeconds: number | null;
}

export const SCENE_LABELS: Record<SceneId, string> = {
  hollow: "冬日樹洞",
  forest: "門外雪林",
  crossroads: "雪林三岔路",
  lake: "冬湖",
  grave: "無名者之墓",
  canyon: "雪人峽谷",
  cave: "永冬祭壇",
};

const FOREST_CLUE_IDS = [
  "snow-footprints",
  "frozen-creek",
  "pinecone-snowman",
] as const;

const CAVE_CLUE_IDS = [
  "cave-altar",
  "cave-floor-sigil",
  "cave-wall-runes",
] as const;

export interface PrimaryTabMeta {
  label: string;
  count: number;
  total: number;
  hudText: string;
}

export function getPrimaryTabMeta(
  journal: SceneJournalState,
  foundHollowCount: number,
  totalHollowCount: number,
): PrimaryTabMeta {
  switch (journal.activeScene) {
    case "hollow":
      return {
        label: "尋寶",
        count: foundHollowCount,
        total: totalHollowCount,
        hudText: `尋寶進度: ${foundHollowCount}/${totalHollowCount}`,
      };
    case "forest": {
      const count = FOREST_CLUE_IDS.filter((id) =>
        journal.inspectedHotspotIds.has(id),
      ).length;
      return {
        label: "雪林",
        count,
        total: FOREST_CLUE_IDS.length,
        hudText: `雪林調查: ${count}/${FOREST_CLUE_IDS.length}`,
      };
    }
    case "crossroads": {
      const count =
        (journal.canyonUnlocked ? 1 : 0) +
        (journal.visitedScenes.has("lake") ? 1 : 0) +
        (journal.visitedScenes.has("grave") ? 1 : 0);
      return {
        label: "岔路",
        count,
        total: 3,
        hudText: `岔路探索: ${count}/3`,
      };
    }
    case "lake": {
      const count = journal.caughtFishingIds.size;
      const total = FISHING_LOOT_TABLE.length;
      return {
        label: "釣魚",
        count,
        total,
        hudText: `冬湖釣獲: ${count}/${total}`,
      };
    }
    case "grave": {
      const count =
        (journal.graveSoulRevealed ? 1 : 0) +
        (journal.maroFedFish ? 1 : 0) +
        (journal.maroAwakened ? 1 : 0) +
        (journal.maroTrialCleared ? 1 : 0);
      return {
        label: "墓園",
        count,
        total: 4,
        hudText: `馬羅覺醒: ${count}/4`,
      };
    }
    case "canyon": {
      const snowmenInspected =
        journal.inspectedHotspotIds.has("canyon-snowmen-left") ||
        journal.inspectedHotspotIds.has("canyon-snowmen-right");
      const count =
        (snowmenInspected ? 1 : 0) +
        (journal.unreachedCleared ? 1 : 0) +
        (journal.caveKlotskiSolved ? 1 : 0);
      return {
        label: "峽谷",
        count,
        total: 3,
        hudText: `峽谷突破: ${count}/3`,
      };
    }
    case "cave": {
      const count = CAVE_CLUE_IDS.filter((id) =>
        journal.inspectedHotspotIds.has(id),
      ).length;
      return {
        label: "祭壇",
        count,
        total: CAVE_CLUE_IDS.length,
        hudText: `祭壇線索: ${count}/${CAVE_CLUE_IDS.length}`,
      };
    }
  }
}

interface SceneJournalTabProps {
  journal: SceneJournalState;
  foundItemIds: ReadonlySet<string>;
  unlockedClueIds: ReadonlySet<ClueId>;
  heldItemId: string | null;
  onToggleHoldItem: (item: HiddenItem) => void;
  onNavigateScene: (scene: SceneId) => void;
  onReturnHollow: () => void;
  onToggleFishing: (active: boolean) => void;
  onShowJournalNote: (title: string, text: string, tone?: "hint" | "egg") => void;
  onOpenBossBattle: () => void;
  onStartMaroTrial?: (() => void) | undefined;
}

type LakeFilter = "all" | "fish" | "material";

function CheckRow({
  done,
  title,
  detail,
  onClick,
}: {
  done: boolean;
  title: string;
  detail: string;
  onClick?: (() => void) | undefined;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-left transition ${
          done
            ? "border-pine/35 bg-pine/10 text-pine"
            : "border-bark/18 bg-[#fbf5e4]/45 text-bark hover:border-amber-warm/55 hover:bg-[#fffaf0]/75"
        } ${onClick ? "cursor-pointer" : "cursor-default"}`}
      >
        <span
          className={`mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-[3px] border xl:size-5 ${
            done
              ? "border-pine bg-pine text-parchment"
              : "border-bark/40 bg-[#fffdf7]/65"
          }`}
        >
          {done && <CheckStampIcon className="size-3.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div
            className={`text-[13px] font-bold leading-snug xl:text-[15px] 2xl:text-base ${
              done ? "line-through opacity-85" : ""
            }`}
          >
            {title}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-bark-soft xl:text-[13.5px]">
            {detail}
          </p>
        </div>
      </button>
    </li>
  );
}

function BaitInventoryStrip({
  normalWorms,
  goldenWorms,
}: {
  normalWorms: number;
  goldenWorms: number;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-bark/20 bg-[#fbf5e4]/65 px-3 py-1.5 text-xs xl:text-sm">
      <span className="font-bold text-bark-soft">釣魚魚餌</span>
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1 font-bold text-bark">
          <img
            src={SCENE_ASSETS.earthworm}
            alt="普通蚯蚓"
            draggable={false}
            className="size-5 object-contain"
          />
          ×{normalWorms}
        </span>
        <span className="inline-flex items-center gap-1 font-bold text-amber-warm">
          <img
            src={SCENE_ASSETS.goldenEarthworm}
            alt="黃金蚯蚓"
            draggable={false}
            className="size-5 object-contain"
          />
          ×{goldenWorms}
        </span>
      </div>
    </div>
  );
}

export function SceneJournalTab({
  journal,
  foundItemIds,
  unlockedClueIds,
  heldItemId,
  onToggleHoldItem,
  onNavigateScene,
  onReturnHollow,
  onToggleFishing,
  onShowJournalNote,
  onOpenBossBattle,
  onStartMaroTrial,
}: SceneJournalTabProps) {
  const [lakeFilter, setLakeFilter] = useState<LakeFilter>("all");

  if (journal.activeScene === "forest") {
    const flowerFrame = HIDDEN_ITEMS.find((i) => i.id === "flower-frame");
    const hasFlowerFrame = foundItemIds.has("flower-frame");
    const holdingFlowerFrame = heldItemId === "flower-frame";
    const creekClueUnlocked = unlockedClueIds.has("mycelium-secret");

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <p className="shrink-0 text-xs leading-snug text-bark-soft xl:text-[13px]">
          {journal.hasGraveHint
            ? "踏出樹洞後的雪白松林，可調查周邊線索，並前往 2D 雪徑擊敗蚯蚓獲取冬湖魚餌。"
            : "踏出樹洞後的雪白松林，細查周邊線索再決定是否深入森林。"}
        </p>

        {journal.hasGraveHint && (
          <BaitInventoryStrip
            normalWorms={journal.normalWorms}
            goldenWorms={journal.goldenWorms}
          />
        )}

        {flowerFrame && hasFlowerFrame && (
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-amber-warm/55 bg-amber-glow/18 px-2.5 py-1.5">
            <span className="text-[11px] leading-snug font-medium text-bark">
              {creekClueUnlocked
                ? "已以「小花相框」比對結冰小溪"
                : holdingFlowerFrame
                  ? "已手持小花相框，點擊結冰小溪比對！"
                  : "帶著「小花相框」對比結冰小溪看看？"}
            </span>
            {!creekClueUnlocked && (
              <button
                type="button"
                onClick={() => onToggleHoldItem(flowerFrame)}
                className="shrink-0 cursor-pointer rounded border border-amber-warm/50 bg-[#fbf5e4]/90 px-2 py-0.5 text-[11px] font-bold text-bark transition hover:bg-white"
              >
                {holdingFlowerFrame ? "放下" : "手持"}
              </button>
            )}
          </div>
        )}

        <ul className="scrollbar-parchment flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          <CheckRow
            done={journal.inspectedHotspotIds.has("snow-footprints")}
            title="雪地腳印"
            detail="門前雪地上只進不出的奇怪足跡"
            onClick={() =>
              onShowJournalNote(
                "門外雪林 · 雪地腳印",
                "點擊畫面下方雪地上的腳印，仔細觀察它們的方向。",
                "hint",
              )
            }
          />
          <CheckRow
            done={journal.inspectedHotspotIds.has("frozen-creek")}
            title="結冰小溪"
            detail="右側冰封的溪岸，曾開滿春天雛菊"
            onClick={() =>
              onShowJournalNote(
                "門外雪林 · 結冰小溪",
                "點擊畫面右下的結冰小溪；若已在樹洞找到「小花相框」，手持後再點小溪會發現異樣！",
                "hint",
              )
            }
          />
          <CheckRow
            done={journal.inspectedHotspotIds.has("pinecone-snowman")}
            title="松果帽雪人"
            detail="枯樹旁面向樹洞微笑的雪人"
            onClick={() =>
              onShowJournalNote(
                "門外雪林 · 松果帽雪人",
                "點擊右側枯樹旁的松果帽雪人，白天與夜晚觀察會有不同發現。",
                "hint",
              )
            }
          />
        </ul>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onReturnHollow}
            className="cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
          >
            ← 返回樹洞
          </button>
          <button
            type="button"
            onClick={() => onNavigateScene("crossroads")}
            className="cursor-pointer rounded-md border border-pine/40 bg-pine/15 px-2 py-1.5 text-[11px] font-bold text-pine transition hover:bg-pine/25"
          >
            前往三岔路 →
          </button>
        </div>
      </div>
    );
  }

  if (journal.activeScene === "crossroads") {
    const lakeVisited = journal.visitedScenes.has("lake");
    const graveVisited = journal.visitedScenes.has("grave");

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <p className="shrink-0 text-xs leading-snug text-bark-soft xl:text-[13px]">
          {journal.hasGraveHint
            ? "積雪路標分出三條道路，前往冬湖或無名者之墓的 2D 雪徑可擊敗蚯蚓取得魚餌！"
            : "積雪路標分出三條森林道路，點擊已暢通的分支可直接前往。"}
        </p>

        {journal.hasGraveHint && (
          <BaitInventoryStrip
            normalWorms={journal.normalWorms}
            goldenWorms={journal.goldenWorms}
          />
        )}

        <ul className="scrollbar-parchment flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          <CheckRow
            done={journal.canyonUnlocked}
            title="左・雪人峽谷"
            detail={
              journal.canyonUnlocked
                ? "倒木已清開，點擊此處前往雪人峽谷"
                : "被倒木擋住（點擊場景左側倒木 2 下即可推開）"
            }
            onClick={() => {
              if (journal.canyonUnlocked) {
                onNavigateScene("canyon");
              } else {
                onShowJournalNote(
                  "雪林三岔路 · 左側倒木",
                  "通往雪人峽谷的路被倒木擋住了，試著連續點擊畫面左側的倒木兩下將它清開。",
                  "hint",
                );
              }
            }}
          />
          <CheckRow
            done={lakeVisited}
            title="正前・冬湖"
            detail={
              lakeVisited
                ? `已探索（釣獲 ${journal.caughtFishingIds.size}/${FISHING_LOOT_TABLE.length}），點擊前往`
                : "結冰的開闊湖面，可在此冰釣，點擊前往"
            }
            onClick={() => onNavigateScene("lake")}
          />
          <CheckRow
            done={graveVisited}
            title="右・無名者之墓"
            detail={
              journal.maroTrialCleared
                ? "馬羅靈魂已覺醒，點擊前往"
                : graveVisited
                  ? "已探索，林間空地藏著無名石碑，點擊前往"
                  : "偏僻林間小徑深處，點擊前往"
            }
            onClick={() => onNavigateScene("grave")}
          />
          <CheckRow
            done={journal.inspectedHotspotIds.has("crossroads-signpost")}
            title="調查：積雪木路標"
            detail="檢視路標刻字確認各方向位置"
            onClick={() =>
              onShowJournalNote(
                "雪林三岔路 · 積雪木路標",
                "點擊畫面中央偏左的積雪木路標查看方向提示。",
                "hint",
              )
            }
          />
        </ul>

        <button
          type="button"
          onClick={() => onNavigateScene("forest")}
          className="shrink-0 cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2.5 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
        >
          ← 退回門外雪林
        </button>
      </div>
    );
  }

  if (journal.activeScene === "lake") {
    const hasRainbowFish = journal.caughtFishingIds.has("special-rainbow-fish");
    const hasSnowKey =
      journal.hasSnowKey || journal.caughtFishingIds.has("special-snow-key");

    const filteredLoot = FISHING_LOOT_TABLE.filter((item) => {
      if (lakeFilter === "all") return true;
      if (lakeFilter === "fish") {
        return item.rarity === "fish" || item.rarity === "special-fish";
      }
      return item.rarity === "material" || item.rarity === "special-key";
    });

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        {journal.hasGraveHint && (
          <BaitInventoryStrip
            normalWorms={journal.normalWorms}
            goldenWorms={journal.goldenWorms}
          />
        )}

        {journal.normalWorms + journal.goldenWorms <= 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border-2 border-toadstool/45 bg-toadstool/12 px-2.5 py-2 text-xs font-bold text-toadstool xl:text-[13px]">
            <span>
              {journal.hasGraveHint
                ? "缺少蚯蚓魚餌！"
                : "尚無魚餌，先去墓園看看吧"}
            </span>
            <button
              type="button"
              onClick={() =>
                onNavigateScene(journal.hasGraveHint ? "crossroads" : "grave")
              }
              className="shrink-0 cursor-pointer rounded-md border border-toadstool/45 bg-white/90 px-2.5 py-1 text-xs font-bold text-toadstool shadow-2xs transition hover:bg-white"
            >
              {journal.hasGraveHint ? "前往三岔路討伐" : "前往墓園"}
            </button>
          </div>
        )}

        {/* Key fishing items status */}
        <div className="grid shrink-0 grid-cols-2 gap-1">
          <div
            className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
              hasRainbowFish
                ? "border-amber-warm/60 bg-amber-glow/22 text-bark"
                : "border-dashed border-bark/25 bg-[#fbf5e4]/35 text-bark-soft"
            }`}
          >
            {hasRainbowFish ? "★ 虹彩幻冬魚 ✓" : "★ 特殊的魚（未獲）"}
          </div>
          <div
            className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
              hasSnowKey
                ? "border-pine/55 bg-pine/15 text-pine"
                : "border-dashed border-bark/25 bg-[#fbf5e4]/35 text-bark-soft"
            }`}
          >
            {hasSnowKey ? "✦ 雪花鑰匙 ✓" : "✦ 湖底信物（未獲）"}
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex shrink-0 items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: "全部" },
                { id: "fish", label: "冬魚" },
                { id: "material", label: "遺物" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLakeFilter(f.id)}
                className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-bold transition ${
                  lakeFilter === f.id
                    ? "bg-amber-warm text-parchment"
                    : "border border-bark/20 bg-[#fbf5e4]/55 text-bark-soft hover:text-bark"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-semibold text-bark-soft">
            {journal.caughtFishingIds.size}/{FISHING_LOOT_TABLE.length}
          </span>
        </div>

        {/* 2-column fishing compendium */}
        <ul className="scrollbar-parchment grid min-h-0 flex-1 content-start grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
          {filteredLoot.map((item) => {
            const caught = journal.caughtFishingIds.has(item.id);
            const isSpecial =
              item.rarity === "special-fish" || item.rarity === "special-key";
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (caught) {
                      onShowJournalNote(
                        `冬湖圖鑑 · ${item.name}`,
                        item.dialogue,
                        "egg",
                      );
                    } else {
                      onShowJournalNote(
                        "冬湖圖鑑 · 未釣獲",
                        isSpecial
                          ? "湖底深處偶爾會出現特別難纏的大目標，抓準時機連擊收竿吧！"
                          : "在冬湖開啟釣魚模式，試著從冰洞裡釣起更多收藏吧。",
                        "hint",
                      );
                    }
                  }}
                  className={`flex w-full cursor-pointer items-center gap-1.5 rounded-md border px-1.5 py-1 text-left transition ${
                    caught
                      ? isSpecial
                        ? "border-amber-warm/65 bg-amber-glow/22 text-bark"
                        : "border-pine/35 bg-pine/10 text-pine"
                      : "border-bark/16 bg-[#fbf5e4]/35 text-bark-soft hover:border-bark/30"
                  }`}
                >
                  {caught ? (
                    <img
                      src={item.src}
                      alt={item.name}
                      draggable={false}
                      className="size-7 shrink-0 rounded bg-white/60 object-contain p-0.5 xl:size-8"
                    />
                  ) : (
                    <span className="flex size-7 shrink-0 items-center justify-center rounded border border-dashed border-bark/25 bg-bark/5 text-xs font-bold text-bark-soft/70 xl:size-8">
                      ?
                    </span>
                  )}
                  <span className="truncate text-xs font-semibold xl:text-[13.5px]">
                    {caught ? item.name : isSpecial ? "★ ？？？" : "？？？"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onToggleFishing(!journal.fishingMode)}
            className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] font-bold transition ${
              journal.fishingMode
                ? "border-toadstool/45 bg-toadstool/12 text-toadstool hover:bg-toadstool/20"
                : "border-amber-warm/55 bg-amber-glow/25 text-bark hover:bg-amber-glow/40"
            }`}
          >
            {journal.fishingMode ? "收起釣竿" : "開始冰釣"}
          </button>
          <button
            type="button"
            onClick={() => onNavigateScene("grave")}
            className="cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
          >
            前往墓園 →
          </button>
        </div>
      </div>
    );
  }

  if (journal.activeScene === "grave") {
    const hasRainbowFish = journal.caughtFishingIds.has("special-rainbow-fish");
    const hasSnowKey =
      journal.hasSnowKey || journal.caughtFishingIds.has("special-snow-key");

    const nextHint = journal.maroTrialCleared
      ? "馬羅已完全覺醒，可前往雪人峽谷山洞與他一同面對馬許！"
      : journal.maroAwakened
        ? "點擊發光的馬羅靈魂，開始靈魂共鳴試煉！"
        : !journal.graveSoulRevealed
          ? `點擊無名墓碑或墓前花束調查兩次（目前 ${Math.min(journal.graveInspectCount, 2)}/2）`
          : !journal.maroFedFish
            ? hasRainbowFish
              ? "已釣到虹彩幻冬魚！點擊畫面中的無名靈魂餵給他吃。"
              : "無名靈魂餓壞了，去「冬湖」釣起特殊的「虹彩幻冬魚」吧。"
            : hasSnowKey
              ? "已釣到冰晶雪花鑰匙！點擊無名靈魂喚醒他的記憶。"
              : "再去「冬湖」釣回遺落的「冰晶雪花鑰匙」吧。";

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex shrink-0 items-start gap-2 rounded-lg border-2 border-amber-warm/50 bg-amber-glow/20 px-2.5 py-2 text-xs leading-snug font-bold text-bark xl:text-[13px]">
          <SparkleIcon className="mt-0.5 size-4 shrink-0 text-amber-warm" />
          <span>{nextHint}</span>
        </div>

        <ul className="scrollbar-parchment flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          <CheckRow
            done={journal.graveSoulRevealed}
            title="1. 喚出無名靈魂"
            detail={
              journal.graveSoulRevealed
                ? "一縷冰藍靈光已從墓碑後浮現"
                : `調查墓碑與墓前花束（${Math.min(journal.graveInspectCount, 2)}/2 次）`
            }
          />
          <CheckRow
            done={journal.maroFedFish}
            title="2. 獻上虹彩幻冬魚"
            detail={
              journal.maroFedFish
                ? "靈魂吃飽後想起了一把失落的鑰匙"
                : hasRainbowFish
                  ? "已持有虹彩幻冬魚，點擊無名靈魂交付"
                  : "需至冬湖釣起特殊魚種"
            }
          />
          <CheckRow
            done={journal.maroAwakened}
            title="3. 交回冰晶雪花鑰匙"
            detail={
              journal.maroAwakened
                ? "無名靈魂記起了自己的名字——「馬羅」"
                : hasSnowKey
                  ? "已持有冰晶雪花鑰匙，點擊無名靈魂交付"
                  : "餵魚後至冬湖釣回湖底信物"
            }
          />
          <CheckRow
            done={journal.maroTrialCleared}
            title="4. 馬羅靈魂共鳴試煉"
            detail={
              journal.maroTrialCleared
                ? "記憶拼圖完整歸位，真結局守護已解鎖"
                : journal.maroAwakened
                  ? "點擊馬羅靈魂進入三階段共鳴與回憶"
                  : "喚醒馬羅後解鎖"
            }
            onClick={
              journal.maroAwakened && !journal.maroTrialCleared && onStartMaroTrial
                ? onStartMaroTrial
                : undefined
            }
          />
        </ul>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onNavigateScene("lake")}
            className="cursor-pointer rounded-md border border-amber-warm/45 bg-amber-glow/20 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-amber-glow/35"
          >
            前往冬湖釣魚
          </button>
          <button
            type="button"
            onClick={() => onNavigateScene("crossroads")}
            className="cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
          >
            ← 返回三岔路
          </button>
        </div>
      </div>
    );
  }

  if (journal.activeScene === "canyon") {
    const snowmenInspected =
      journal.inspectedHotspotIds.has("canyon-snowmen-left") ||
      journal.inspectedHotspotIds.has("canyon-snowmen-right");

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <p className="shrink-0 text-xs leading-snug text-bark-soft xl:text-[13px]">
          {journal.loopCount > 1 && journal.lastDeathSeconds !== null
            ? `第 ${journal.loopCount} 輪：雪人群裡似乎留著上一輪（撐了 ${journal.lastDeathSeconds} 秒）的痕跡。`
            : "峽谷兩側佇立著歷代旅人的雪人，通過守關考驗即可進入山洞。"}
        </p>

        <ul className="scrollbar-parchment flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          <CheckRow
            done={snowmenInspected}
            title="調查峽谷雪人群"
            detail="點擊左右兩側的雪人，聆聽前人的殘留訊息"
            onClick={() =>
              onShowJournalNote(
                "雪人峽谷 · 雪人群",
                "點擊峽谷左側或右側的雪人群，他們腳邊壓著褪色的過冬清單……",
                "hint",
              )
            }
          />
          <CheckRow
            done={journal.unreachedCleared}
            title="通過守關者「未至者」"
            detail={
              journal.unreachedCleared
                ? "千燈送行完成，亡魂們讓出了去路"
                : "點擊盡頭的幽暗山洞入口迎戰未至者"
            }
            onClick={
              !journal.unreachedCleared
                ? () => onNavigateScene("cave")
                : undefined
            }
          />
          <CheckRow
            done={journal.caveKlotskiSolved}
            title="解開洞口符文石鎖"
            detail={
              journal.caveKlotskiSolved
                ? "石門已開啟，隨時可步入永冬祭壇"
                : journal.unreachedCleared
                  ? "點擊山洞入口解開華容道符文鎖"
                  : "通過未至者試煉後解鎖"
            }
            onClick={
              journal.unreachedCleared && !journal.caveKlotskiSolved
                ? () => onNavigateScene("cave")
                : undefined
            }
          />
        </ul>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onNavigateScene("crossroads")}
            className="cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
          >
            ← 返回三岔路
          </button>
          <button
            type="button"
            onClick={() => onNavigateScene("cave")}
            className="cursor-pointer rounded-md border border-toadstool/45 bg-toadstool/14 px-2 py-1.5 text-[11px] font-bold text-toadstool transition hover:bg-toadstool/25"
          >
            {journal.caveKlotskiSolved ? "進入祭壇 →" : "前往山洞口 →"}
          </button>
        </div>
      </div>
    );
  }

  // activeScene === "cave"
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="grid shrink-0 grid-cols-2 gap-1">
        <div
          className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
            journal.maroTrialCleared
              ? "border-pine/50 bg-pine/15 text-pine"
              : "border-dashed border-bark/25 bg-[#fbf5e4]/35 text-bark-soft"
          }`}
        >
          {journal.maroTrialCleared ? "✦ 馬羅守護：就緒" : "✦ 馬羅守護：未喚醒"}
        </div>
        <div className="rounded-md border border-toadstool/35 bg-toadstool/10 px-2 py-1 text-[11px] font-bold text-toadstool">
          異樣真相：{unlockedClueIds.size}/{TRUTH_CLUES.length}
        </div>
      </div>

      <ul className="scrollbar-parchment flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
        <CheckRow
          done={journal.inspectedHotspotIds.has("cave-floor-sigil")}
          title="地面輪迴法陣"
          detail="檢視刻滿洞底的永冬符文陣"
          onClick={() =>
            onShowJournalNote(
              "永冬祭壇 · 地面法陣",
              "點擊洞窟下方的發光地面法陣，調查永冬運作的真相。",
              "hint",
            )
          }
        />
        <CheckRow
          done={journal.inspectedHotspotIds.has("cave-wall-runes")}
          title="岩壁封印符文"
          detail="檢視左側岩壁記錄輪迴次數的符文"
          onClick={() =>
            onShowJournalNote(
              "永冬祭壇 · 岩壁符文",
              "點擊左側岩壁的封印符文，上頭刻著無數次重來的痕跡。",
              "hint",
            )
          }
        />
        <CheckRow
          done={journal.caveShattered || journal.inspectedHotspotIds.has("cave-altar")}
          title="永冬懷錶祭壇"
          detail={
            journal.caveShattered
              ? "因果懷錶法陣已然碎裂"
              : "觸碰中央巨型懷錶，迎向與馬許的最終決戰"
          }
          onClick={onOpenBossBattle}
        />
      </ul>

      <div className="grid shrink-0 grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onNavigateScene("canyon")}
          className="cursor-pointer rounded-md border border-bark/25 bg-[#fbf5e4]/75 px-2 py-1.5 text-[11px] font-bold text-bark transition hover:bg-white"
        >
          ← 返回峽谷
        </button>
        <button
          type="button"
          onClick={onOpenBossBattle}
          className="cursor-pointer rounded-md border border-toadstool bg-toadstool px-2 py-1.5 text-[11px] font-bold text-parchment shadow-xs transition hover:bg-toadstool/90"
        >
          迎戰馬許 →
        </button>
      </div>
    </div>
  );
}

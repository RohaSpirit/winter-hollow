import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { FISHING_LOOT_TABLE, SCENE_ASSETS } from "@/data/sceneData";
import { preloadAssets } from "@/lib/assetPreloader";
import { audioEngine } from "@/lib/audio";
import type { BaitKind, FishingLootItem } from "@/types";

interface LakeFishingOverlayProps {
  hasGraveHint: boolean;
  hasRainbowFish: boolean;
  maroFedFish: boolean;
  hasSnowKey: boolean;
  caughtCount: number;
  normalWorms: number;
  goldenWorms: number;
  selectedBait: BaitKind;
  onSelectBait: (bait: BaitKind) => void;
  onConsumeBait: (bait: BaitKind) => void;
  onCatchItem: (item: FishingLootItem) => void;
  onGoDigWorms: () => void;
  onExitFishing: () => void;
}

type FishingPhase = "idle" | "waiting" | "reeling" | "caught" | "escaped";

const MAX_MISSES = 4;
const HIT_GRACE_PCT = 2.0;
const GOLDEN_ZONE_BONUS_PCT = 4;

function isWaterArea(xPct: number, yPct: number): boolean {
  if (yPct < 48 || yPct > 84) return false;
  if (xPct < 34 || xPct > 90) return false;
  // Exclude left shoreline trees
  if (xPct < 42 && yPct < 58) return false;
  // Exclude wooden dock
  if (xPct >= 22 && xPct <= 53 && yPct >= 62 && yPct <= 82) return false;
  // Exclude bottom-right icy shore
  if (xPct >= 76 && yPct >= 75) return false;
  return true;
}

function pickRandomLoot(
  bait: BaitKind,
  hasGraveHint: boolean,
  hasRainbowFish: boolean,
  maroFedFish: boolean,
  hasSnowKey: boolean,
): FishingLootItem {
  const keyItem = FISHING_LOOT_TABLE.find((i) => i.rarity === "special-key");
  const rainbowItem = FISHING_LOOT_TABLE.find((i) => i.rarity === "special-fish");

  // 黃金蚯蚓：必定獲得「虹彩幻冬魚」或「冰晶雪花鑰匙」，優先補齊尚未取得／推進劇情所需項目
  if (bait === "golden") {
    if (!hasRainbowFish && !maroFedFish && rainbowItem) {
      return rainbowItem;
    }
    if (!hasSnowKey && keyItem) {
      return keyItem;
    }
    if (rainbowItem && keyItem) {
      return Math.random() < 0.5 ? rainbowItem : keyItem;
    }
    return rainbowItem ?? keyItem ?? FISHING_LOOT_TABLE[0]!;
  }

  const roll = Math.random();
  const keyChance = hasSnowKey ? 0.03 : hasGraveHint ? 0.28 : 0.12;
  const rainbowChance = hasRainbowFish ? 0.06 : 0.14;

  if (roll < keyChance && keyItem) {
    return keyItem;
  }
  if (roll < keyChance + rainbowChance && rainbowItem) {
    return rainbowItem;
  }

  const normals = FISHING_LOOT_TABLE.filter(
    (i) => i.rarity === "material" || i.rarity === "fish",
  );
  return normals[Math.floor(Math.random() * normals.length)] ?? FISHING_LOOT_TABLE[0]!;
}

export function LakeFishingOverlay({
  hasGraveHint,
  hasRainbowFish,
  maroFedFish,
  hasSnowKey,
  caughtCount,
  normalWorms,
  goldenWorms,
  selectedBait,
  onSelectBait,
  onConsumeBait,
  onCatchItem,
  onGoDigWorms,
  onExitFishing,
}: LakeFishingOverlayProps) {
  const [cursorPct, setCursorPct] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [castPos, setCastPos] = useState<{ x: number; y: number } | null>(null);
  const [phase, setPhase] = useState<FishingPhase>("idle");
  const [targetItem, setTargetItem] = useState<FishingLootItem | null>(null);
  const [castBait, setCastBait] = useState<BaitKind>(selectedBait);
  const [caughtItem, setCaughtItem] = useState<FishingLootItem | null>(null);
  const [hitsDone, setHitsDone] = useState(0);
  const [missesLeft, setMissesLeft] = useState(MAX_MISSES);
  const [markerPct, setMarkerPct] = useState(50);
  const [zoneStartPct, setZoneStartPct] = useState(38);
  const [activeZoneWidthPct, setActiveZoneWidthPct] = useState(20);
  const [statusHint, setStatusHint] = useState(() =>
    normalWorms + goldenWorms > 0
      ? "選擇右上角蚯蚓後，點擊湖面拋竿下釣！"
      : hasGraveHint
        ? "目前沒有蚯蚓當魚餌！請前往 2D 雪徑討伐蚯蚓怪物再來釣魚。"
        : "目前沒有魚餌可以下釣……先去「無名者之墓」探索看看再回來吧！",
  );

  const markerRef = useRef(50);
  const phaseRef = useRef<FishingPhase>("idle");
  const targetRef = useRef<FishingLootItem | null>(null);
  const hitsRef = useRef(0);
  const missesRef = useRef(MAX_MISSES);
  const zoneStartRef = useRef(38);
  const zoneWidthRef = useRef(20);
  const waitTimerRef = useRef<number | null>(null);

  const totalWorms = normalWorms + goldenWorms;
  const effectiveBait: BaitKind =
    selectedBait === "golden" && goldenWorms > 0
      ? "golden"
      : normalWorms > 0
        ? "normal"
        : goldenWorms > 0
          ? "golden"
          : selectedBait;

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    void preloadAssets(SCENE_ASSETS.fishingRodFrames);
    return () => {
      if (waitTimerRef.current !== null) {
        window.clearTimeout(waitTimerRef.current);
      }
    };
  }, []);

  // Swinging horizontal timing bar during "reeling"
  useEffect(() => {
    if (phase !== "reeling" || !targetItem) return;

    let rafId = 0;
    let lastTime = performance.now();
    let dir = 1;

    const tick = (now: number) => {
      if (phaseRef.current !== "reeling") return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const speedPctPerSec = targetItem.speed * 96;
      let next = markerRef.current + dir * speedPctPerSec * dt;
      if (next >= 100) {
        next = 100 - (next - 100);
        dir = -1;
      } else if (next <= 0) {
        next = -next;
        dir = 1;
      }
      markerRef.current = next;
      setMarkerPct(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, targetItem]);

  const placeZone = (widthPct: number) => {
    const clampedWidth = Math.min(40, widthPct);
    const start = 10 + Math.random() * Math.max(10, 80 - clampedWidth);
    zoneWidthRef.current = clampedWidth;
    setActiveZoneWidthPct(clampedWidth);
    zoneStartRef.current = start;
    setZoneStartPct(start);
  };

  const castAt = useCallback(
    (xPct: number, yPct: number) => {
      if (phaseRef.current === "waiting" || phaseRef.current === "reeling") {
        return;
      }

      if (totalWorms <= 0) {
        audioEngine.playWoodTap();
        setStatusHint(
          hasGraveHint
            ? "沒有蚯蚓了！請前往「冬湖／幽林」2D 探險路線擊敗蚯蚓怪物再回來釣魚！"
            : "沒有魚餌可以下釣……先到「無名者之墓」探索並和靈魂對話後再來試試吧！",
        );
        return;
      }

      const usedBait = effectiveBait;
      if (waitTimerRef.current !== null) {
        window.clearTimeout(waitTimerRef.current);
      }

      onConsumeBait(usedBait);
      setCastBait(usedBait);
      audioEngine.playEggSound("snow");
      setCastPos({ x: xPct, y: yPct });
      setCaughtItem(null);
      setPhase("waiting");
      phaseRef.current = "waiting";
      setTargetItem(null);
      targetRef.current = null;
      setHitsDone(0);
      hitsRef.current = 0;
      setMissesLeft(MAX_MISSES);
      missesRef.current = MAX_MISSES;
      setStatusHint(
        usedBait === "golden"
          ? "✨ 掛上黃金蚯蚓拋竿了……水底立刻散發出耀眼的微光……"
          : "掛上普通蚯蚓拋竿了……靜靜等待水下的動靜……",
      );

      const waitMs =
        usedBait === "golden"
          ? 750 + Math.random() * 650
          : 950 + Math.random() * 1100;
      waitTimerRef.current = window.setTimeout(() => {
        const loot = pickRandomLoot(
          usedBait,
          hasGraveHint,
          hasRainbowFish,
          maroFedFish,
          hasSnowKey,
        );
        targetRef.current = loot;
        setTargetItem(loot);
        const zoneWidth =
          loot.zoneWidthPct +
          (usedBait === "golden" ? GOLDEN_ZONE_BONUS_PCT : 0);
        placeZone(zoneWidth);
        markerRef.current = Math.random() < 0.5 ? 8 : 92;
        setMarkerPct(markerRef.current);
        setPhase("reeling");
        phaseRef.current = "reeling";
        audioEngine.playHintPing();

        if (usedBait === "golden") {
          setStatusHint(
            "✨ 黃金蚯蚓吸引到稀有目標！抓準金色區間點擊或按空白鍵收竿！",
          );
        } else if (
          loot.rarity === "special-key" ||
          loot.rarity === "special-fish"
        ) {
          setStatusHint("⚠ 強烈的拉扯感！抓準亮色區間點擊或按空白鍵收竿！");
        } else {
          setStatusHint("！魚兒上鉤了！指針進區間時點擊或按空白鍵收竿！");
        }
      }, waitMs);
    },
    [
      effectiveBait,
      hasGraveHint,
      hasRainbowFish,
      hasSnowKey,
      maroFedFish,
      onConsumeBait,
      totalWorms,
    ],
  );

  const handleStrike = useCallback(() => {
    if (phaseRef.current !== "reeling" || !targetRef.current) return;
    const loot = targetRef.current;
    const pos = markerRef.current;
    const start = zoneStartRef.current - HIT_GRACE_PCT;
    const end = zoneStartRef.current + zoneWidthRef.current + HIT_GRACE_PCT;

    if (pos >= start && pos <= end) {
      const nextHits = hitsRef.current + 1;
      hitsRef.current = nextHits;
      setHitsDone(nextHits);

      if (nextHits >= loot.hitsRequired) {
        audioEngine.playFindChime(nextHits + 1);
        setPhase("caught");
        phaseRef.current = "caught";
        setCaughtItem(loot);
        setCastPos(null);
        setStatusHint("釣到了！點擊湖面任意處可再次拋竿");
        onCatchItem(loot);
      } else {
        audioEngine.playWoodTap();
        placeZone(zoneWidthRef.current);
        setStatusHint(`命中！（${nextHits}/${loot.hitsRequired}）繼續抓準時機！`);
      }
    } else {
      const nextMiss = missesRef.current - 1;
      missesRef.current = nextMiss;
      setMissesLeft(nextMiss);
      audioEngine.playStumble();

      if (nextMiss <= 0) {
        setPhase("escaped");
        phaseRef.current = "escaped";
        setCastPos(null);
        setStatusHint("啪的一聲魚線掙斷了……點擊湖面重新拋竿吧！");
      } else {
        setStatusHint(`沒對準！魚線緊繃（剩餘失誤：${nextMiss}）`);
      }
    }
  }, [onCatchItem]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (phaseRef.current === "reeling") {
          handleStrike();
        }
      } else if (e.key === "Escape") {
        onExitFishing();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleStrike, onExitFishing]);

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setCursorPct({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  const handleStageClick = (e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (phase === "reeling") {
      handleStrike();
      return;
    }
    if (phase === "waiting") return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    if (!isWaterArea(x, y)) {
      audioEngine.playWoodTap();
      setStatusHint("這裡不是水域，請將浮標拋進冬湖水面！");
      return;
    }
    castAt(x, y);
  };

  const isLineInWater =
    castPos !== null && (phase === "waiting" || phase === "reeling");
  const anchoredRodPos = castPos
    ? {
        x: Math.min(88, Math.max(18, castPos.x + 11)),
        y: Math.min(88, Math.max(50, castPos.y + 17)),
      }
    : null;
  const activeRodPos = isLineInWater ? anchoredRodPos : cursorPct;
  const overWater = cursorPct ? isWaterArea(cursorPct.x, cursorPct.y) : false;
  // Show rod cursor over water when idle/caught, or anchored at cast spot while line is in water
  const showRodCursor =
    isLineInWater || (cursorPct !== null && overWater);

  const isSpecial =
    targetItem?.rarity === "special-fish" || targetItem?.rarity === "special-key";
  const showNoBaitModal =
    totalWorms <= 0 &&
    phase !== "waiting" &&
    phase !== "reeling" &&
    phase !== "caught";

  return (
    <div
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setCursorPct(null)}
      onClick={handleStageClick}
      className={`absolute inset-0 z-20 select-none overflow-hidden ${
        !isLineInWater && showRodCursor ? "cursor-none" : "cursor-pointer"
      }`}
    >
      {/* Top-right compact fishing HUD with selectable bait inventory */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-3 top-3 z-30 flex flex-wrap items-center justify-end gap-2 rounded-2xl border-2 border-[#7dd3fc]/55 bg-[#0a1829]/90 px-3 py-2 text-xs text-[#e0f2fe] shadow-xl backdrop-blur-xs sm:text-sm"
      >
        <button
          type="button"
          disabled={normalWorms <= 0}
          onClick={() => onSelectBait("normal")}
          title="普通蚯蚓：可釣起一般魚種、湖底遺物，也有機率遇見稀有目標"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition sm:text-sm ${
            effectiveBait === "normal" && normalWorms > 0
              ? "cursor-pointer border-[#7dd3fc] bg-[#0369a1]/80 text-white ring-2 ring-[#bae6fd]/70"
              : normalWorms > 0
                ? "cursor-pointer border-white/25 bg-white/10 text-[#bae6fd] hover:bg-white/20"
                : "cursor-not-allowed border-white/10 bg-white/5 text-white/35"
          }`}
        >
          <img
            src={SCENE_ASSETS.earthworm}
            alt="普通蚯蚓"
            draggable={false}
            className="size-5 object-contain"
          />
          <span>×{normalWorms}</span>
        </button>

        <button
          type="button"
          disabled={goldenWorms <= 0}
          onClick={() => onSelectBait("golden")}
          title="黃金蚯蚓：使用必出「虹彩幻冬魚」或「冰晶雪花鑰匙」，且判定區間更寬鬆！"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition sm:text-sm ${
            effectiveBait === "golden" && goldenWorms > 0
              ? "cursor-pointer border-[#fde047] bg-[#854d0e]/90 text-[#fef08a] shadow-[0_0_14px_rgba(250,204,21,0.55)] ring-2 ring-[#fde047]/80"
              : goldenWorms > 0
                ? "cursor-pointer border-[#fde047]/50 bg-[#422006]/65 text-[#fde68a] hover:bg-[#713f12]/75"
                : "cursor-not-allowed border-white/10 bg-white/5 text-white/35"
          }`}
        >
          <img
            src={SCENE_ASSETS.goldenEarthworm}
            alt="黃金蚯蚓"
            draggable={false}
            className="size-5 object-contain"
          />
          <span>×{goldenWorms}</span>
        </button>

        <span className="hidden text-white/35 sm:inline">|</span>
        <span className="hidden text-xs font-semibold sm:inline sm:text-sm">
          圖鑑：{caughtCount}/{FISHING_LOOT_TABLE.length}
        </span>

        {totalWorms <= 0 && !showNoBaitModal && (
          <button
            type="button"
            onClick={onGoDigWorms}
            className="cursor-pointer rounded-full border border-[#fde047]/75 bg-[#854d0e]/90 px-3 py-1 text-xs font-bold text-[#fef08a] shadow transition hover:bg-[#a16207] sm:text-sm"
          >
            {hasGraveHint ? "前往三岔路討伐蚯蚓 →" : "前往無名者之墓 →"}
          </button>
        )}

        <button
          type="button"
          onClick={onExitFishing}
          className="cursor-pointer rounded-full border border-white/30 bg-white/12 px-3 py-1 text-xs font-semibold text-parchment transition hover:bg-white/22 sm:text-sm"
        >
          收起釣竿
        </button>
      </div>

      {/* Prominent Top-Center Hint & Swing Bar (hidden when centered no-bait modal is open) */}
      {!showNoBaitModal && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex flex-col items-center gap-2.5 px-4 sm:top-20">
          <div
            className={`max-w-2xl rounded-2xl border-2 px-5 py-2 text-center font-(--font-serif-story) text-sm font-bold shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-sm sm:text-base lg:text-lg ${
              phase === "reeling" && isSpecial
                ? "border-[#fde047]/80 bg-[#2a1d06]/92 text-[#fde047]"
                : "border-[#7dd3fc]/45 bg-[#081321]/90 text-[#e0f2fe]"
            }`}
          >
            {statusHint}
          </div>

          {phase === "reeling" && targetItem && (
            <div className="w-80 rounded-2xl border-2 border-white/25 bg-[#07111e]/92 p-3 shadow-2xl backdrop-blur-sm sm:w-96">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#fde68a] sm:text-sm">
                <span>
                  {castBait === "golden" ? "✨ " : ""}命中：{hitsDone}/
                  {targetItem.hitsRequired}
                </span>
                <span>
                  魚線：{"♥".repeat(missesLeft)}
                  {"♡".repeat(Math.max(0, MAX_MISSES - missesLeft))}
                </span>
              </div>
              <div className="relative h-6 w-full overflow-hidden rounded-full border-2 border-white/25 bg-[#040912]">
                <div
                  style={{
                    left: `${zoneStartPct}%`,
                    width: `${activeZoneWidthPct}%`,
                  }}
                  className={`absolute inset-y-0 rounded-full border ${
                    isSpecial
                      ? "border-[#fde047] bg-[#facc15]/55 shadow-[0_0_14px_rgba(250,204,21,0.9)]"
                      : "border-[#6ee7b7] bg-[#10b981]/55 shadow-[0_0_12px_rgba(16,185,129,0.75)]"
                  }`}
                />
                <div
                  style={{ left: `${markerPct}%` }}
                  className="absolute top-0 bottom-0 w-2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_#fff]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prominent Centered No-Bait Alert Card so players never miss why they cannot cast */}
      {showNoBaitModal && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-in-story absolute inset-0 z-30 flex items-center justify-center bg-[#060d18]/45 p-4 backdrop-blur-[1.5px]"
          >
            <div className="flex w-full max-w-md flex-col items-center rounded-2xl border-2 border-[#fde047]/70 bg-[linear-gradient(180deg,rgba(32,22,14,0.96)_0%,rgba(14,18,28,0.97)_100%)] px-6 py-6 text-center text-parchment shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
              <div className="flex items-center gap-2">
                <img
                  src={SCENE_ASSETS.earthworm}
                  alt="蚯蚓"
                  draggable={false}
                  className="size-10 object-contain drop-shadow"
                />
                <img
                  src={SCENE_ASSETS.goldenEarthworm}
                  alt="黃金蚯蚓"
                  draggable={false}
                  className="size-10 object-contain drop-shadow-[0_0_12px_rgba(250,204,21,0.65)]"
                />
              </div>
              <h3 className="mt-3 font-(--font-serif-story) text-xl font-bold tracking-wide text-[#fde047] sm:text-2xl">
                {hasGraveHint ? "沒有蚯蚓魚餌了！" : "目前沒有釣魚魚餌"}
              </h3>
              <p className="mt-2 font-(--font-serif-story) text-sm leading-relaxed text-parchment/90 sm:text-base">
                {hasGraveHint
                  ? "冬湖冰釣需要先掛上蚯蚓才能下竿。請前往通往「冬湖」或「無名者之墓」的 2D 冒險路線擊敗蚯蚓怪（擊敗黃金蚯蚓王 BOSS 必掉黃金蚯蚓喔！）。"
                  : "現在還沒有可以用來下釣的魚餌……先去「無名者之墓」探索並和小幽靈對話，或許就能找到釣魚的線索！"}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoDigWorms}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffe19c] px-5 py-2.5 text-sm font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:scale-105 sm:text-base"
                >
                  {hasGraveHint ? "前往三岔路討伐蚯蚓 →" : "前往無名者之墓 →"}
                </button>
                <button
                  type="button"
                  onClick={onExitFishing}
                  className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
                >
                  先收起釣竿
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Fishing Line connecting Rod Tip (cursor) to Bobber */}
      {showRodCursor && cursorPct && castPos && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 size-full"
        >
          <line
            x1={cursorPct.x + 1.2}
            y1={Math.max(0, cursorPct.y - 6)}
            x2={castPos.x}
            y2={castPos.y}
            stroke="rgba(224, 242, 254, 0.72)"
            strokeWidth="0.22"
          />
        </svg>
      )}

      {/* Bobber & Water Ripples on the Lake */}
      {castPos && (
        <div
          style={{ left: `${castPos.x}%`, top: `${castPos.y}%` }}
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="size-10 animate-ping rounded-full border border-[#bae6fd]/60" />
          <div
            className={`absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-md ${
              phase === "reeling"
                ? "animate-bounce bg-[#ef4444]"
                : "bg-[#f97316]"
            }`}
          />
          {phase === "reeling" && (
            <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-base font-black text-[#fde047] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              ！
            </span>
          )}
        </div>
      )}

      {/* Centered Catch Showcase Card */}
      {phase === "caught" && caughtItem && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-4">
          <div
            className={`flex w-64 flex-col items-center rounded-2xl border p-5 text-center shadow-[0_20px_56px_rgba(0,0,0,0.78)] backdrop-blur-md sm:w-80 ${
              caughtItem.rarity === "special-fish" ||
              caughtItem.rarity === "special-key"
                ? "border-[#fde047]/80 bg-gradient-to-b from-[#2b1f08]/95 to-[#121622]/95 shadow-[0_0_42px_rgba(250,204,21,0.4)]"
                : "border-[#7dd3fc]/55 bg-[#0b1829]/92"
            }`}
          >
            <span
              className={`rounded-full border px-3 py-0.5 text-[11px] font-bold tracking-wider ${
                caughtItem.rarity === "special-key"
                  ? "border-[#fde047]/75 bg-[#422006] text-[#fde047]"
                  : caughtItem.rarity === "special-fish"
                    ? "border-[#fde047]/65 bg-[#3b2508] text-[#fde047]"
                    : "border-[#7dd3fc]/45 bg-[#0f2942] text-[#bae6fd]"
              }`}
            >
              {caughtItem.rarity === "special-key"
                ? "✦ 關鍵信物釣獲！"
                : caughtItem.rarity === "special-fish"
                  ? "★ 傳說特殊魚種！"
                  : caughtItem.rarity === "fish"
                    ? "一般冬魚"
                    : "湖底雜物"}
            </span>

            <img
              src={caughtItem.src}
              alt={caughtItem.name}
              draggable={false}
              className={`my-3 size-28 object-contain sm:size-36 ${
                caughtItem.rarity === "special-fish" ||
                caughtItem.rarity === "special-key"
                  ? "drop-shadow-[0_0_24px_rgba(253,224,71,0.7)]"
                  : "drop-shadow-[0_10px_20px_rgba(0,0,0,0.7)]"
              }`}
            />

            <div
              className={`font-(--font-serif-story) text-lg font-bold sm:text-xl ${
                caughtItem.rarity === "special-fish" ||
                caughtItem.rarity === "special-key"
                  ? "text-[#fde047]"
                  : "text-[#ffe5a3]"
              }`}
            >
              {caughtItem.name}
            </div>
            <div className="mt-1.5 text-xs text-white/65">
              點擊湖面任意處再次拋竿
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Fishing Line connecting Rod Tip to Bobber */}
      {isLineInWater && castPos && anchoredRodPos && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-[25] size-full"
        >
          <path
            d={(() => {
              const tipX = anchoredRodPos.x - 1.8;
              const tipY = anchoredRodPos.y - 14.5;
              const midX = (tipX + castPos.x) / 2;
              const sag = phase === "waiting" ? 5.5 : -1.2;
              const midY = (tipY + castPos.y) / 2 + sag;
              return `M ${tipX} ${tipY} Q ${midX} ${midY} ${castPos.x} ${castPos.y}`;
            })()}
            fill="none"
            stroke={
              phase === "reeling"
                ? castBait === "golden" || isSpecial
                  ? "rgba(253, 224, 71, 0.92)"
                  : "rgba(255, 255, 255, 0.9)"
                : "rgba(224, 242, 254, 0.7)"
            }
            strokeWidth={phase === "reeling" ? "0.28" : "0.18"}
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Enlarged Fishing Rod (Anchored during cast/reeling, follows cursor when ready) */}
      {showRodCursor && activeRodPos && (
        <div
          style={{ left: `${activeRodPos.x}%`, top: `${activeRodPos.y}%` }}
          className={`pointer-events-none absolute z-40 -translate-x-[30%] -translate-y-[82%] transition-all duration-150 ${
            phase === "reeling"
              ? hitsDone > 0
                ? "-rotate-12 -translate-y-[86%] scale-105"
                : "-rotate-6 scale-105"
              : phase === "waiting"
                ? "-rotate-2"
                : "rotate-0"
          }`}
        >
          <img
            src={
              SCENE_ASSETS.fishingRodFrames[
                phase === "waiting"
                  ? 1
                  : phase === "reeling"
                    ? hitsDone >= 2
                      ? 3
                      : 2
                    : phase === "caught"
                      ? 3
                      : phase === "escaped"
                        ? 4
                        : 0
              ]
            }
            alt="釣竿游標"
            draggable={false}
            className="block h-44 w-auto object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)] sm:h-60"
          />
        </div>
      )}
    </div>
  );
}

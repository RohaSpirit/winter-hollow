import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { FISHING_LOOT_TABLE, SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import type { FishingLootItem } from "@/types";

interface LakeFishingOverlayProps {
  hasGraveHint: boolean;
  hasSnowKey: boolean;
  caughtCount: number;
  onCatchItem: (item: FishingLootItem) => void;
  onExitFishing: () => void;
}

type FishingPhase = "idle" | "waiting" | "reeling" | "caught" | "escaped";

const MAX_MISSES = 3;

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
  hasGraveHint: boolean,
  hasSnowKey: boolean,
): FishingLootItem {
  const roll = Math.random();
  const keyChance = hasSnowKey ? 0.03 : hasGraveHint ? 0.34 : 0.14;
  const rainbowChance = 0.12;

  if (roll < keyChance) {
    const keyItem = FISHING_LOOT_TABLE.find((i) => i.rarity === "special-key");
    if (keyItem) return keyItem;
  }
  if (roll < keyChance + rainbowChance) {
    const rainbow = FISHING_LOOT_TABLE.find((i) => i.rarity === "special-fish");
    if (rainbow) return rainbow;
  }

  const normals = FISHING_LOOT_TABLE.filter(
    (i) => i.rarity === "material" || i.rarity === "fish",
  );
  return normals[Math.floor(Math.random() * normals.length)] ?? FISHING_LOOT_TABLE[0]!;
}

export function LakeFishingOverlay({
  hasGraveHint,
  hasSnowKey,
  caughtCount,
  onCatchItem,
  onExitFishing,
}: LakeFishingOverlayProps) {
  const [cursorPct, setCursorPct] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [castPos, setCastPos] = useState<{ x: number; y: number } | null>(null);
  const [phase, setPhase] = useState<FishingPhase>("idle");
  const [targetItem, setTargetItem] = useState<FishingLootItem | null>(null);
  const [caughtItem, setCaughtItem] = useState<FishingLootItem | null>(null);
  const [hitsDone, setHitsDone] = useState(0);
  const [missesLeft, setMissesLeft] = useState(MAX_MISSES);
  const [markerPct, setMarkerPct] = useState(50);
  const [zoneStartPct, setZoneStartPct] = useState(38);
  const [statusHint, setStatusHint] = useState(
    "移動釣竿游標，點擊湖面拋竿下釣（釣餌：∞）",
  );

  const markerRef = useRef(50);
  const phaseRef = useRef<FishingPhase>("idle");
  const targetRef = useRef<FishingLootItem | null>(null);
  const hitsRef = useRef(0);
  const missesRef = useRef(MAX_MISSES);
  const zoneStartRef = useRef(38);
  const waitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    for (const src of SCENE_ASSETS.fishingRodFrames) {
      const img = new Image();
      img.src = src;
    }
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

      const speedPctPerSec = targetItem.speed * 115;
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
    const start = 10 + Math.random() * Math.max(10, 80 - widthPct);
    zoneStartRef.current = start;
    setZoneStartPct(start);
  };

  const castAt = useCallback(
    (xPct: number, yPct: number) => {
      if (phaseRef.current === "waiting" || phaseRef.current === "reeling") {
        return;
      }
      if (waitTimerRef.current !== null) {
        window.clearTimeout(waitTimerRef.current);
      }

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
      setStatusHint("浮標落水了……靜靜等待水下的動靜……");

      const waitMs = 950 + Math.random() * 1200;
      waitTimerRef.current = window.setTimeout(() => {
        const loot = pickRandomLoot(hasGraveHint, hasSnowKey);
        targetRef.current = loot;
        setTargetItem(loot);
        placeZone(loot.zoneWidthPct);
        markerRef.current = Math.random() < 0.5 ? 8 : 92;
        setMarkerPct(markerRef.current);
        setPhase("reeling");
        phaseRef.current = "reeling";
        audioEngine.playHintPing();

        if (loot.rarity === "special-key" || loot.rarity === "special-fish") {
          setStatusHint("⚠ 強烈的拉扯感！抓準亮色區間點擊或按空白鍵收竿！");
        } else {
          setStatusHint("！魚兒上鉤了！指針進區間時點擊或按空白鍵收竿！");
        }
      }, waitMs);
    },
    [hasGraveHint, hasSnowKey],
  );

  const handleStrike = useCallback(() => {
    if (phaseRef.current !== "reeling" || !targetRef.current) return;
    const loot = targetRef.current;
    const pos = markerRef.current;
    const start = zoneStartRef.current;
    const end = start + loot.zoneWidthPct;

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
        placeZone(loot.zoneWidthPct);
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

  const overWater = cursorPct ? isWaterArea(cursorPct.x, cursorPct.y) : false;
  // Keep holding the rod while the line is in the water; otherwise only over water.
  const showRodCursor =
    cursorPct !== null &&
    (overWater || phase === "waiting" || phase === "reeling");

  const isSpecial =
    targetItem?.rarity === "special-fish" || targetItem?.rarity === "special-key";

  return (
    <div
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setCursorPct(null)}
      onClick={handleStageClick}
      className={`absolute inset-0 z-20 select-none overflow-hidden ${
        showRodCursor ? "cursor-none" : ""
      }`}
    >
      {/* Top-right compact fishing HUD (non-blocking) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-3 top-3 z-30 flex cursor-pointer items-center gap-2 rounded-full border border-[#7dd3fc]/45 bg-[#0a1829]/82 px-3 py-1.5 text-xs text-[#e0f2fe] shadow-lg backdrop-blur-xs"
      >
        <span>釣餌：∞</span>
        <span className="text-white/35">|</span>
        <span>
          圖鑑：{caughtCount}/{FISHING_LOOT_TABLE.length}
        </span>
        <button
          type="button"
          onClick={onExitFishing}
          className="ml-1 cursor-pointer rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-parchment transition hover:bg-white/20"
        >
          收起釣竿
        </button>
      </div>

      {/* Compact Top-Center Hint & Swing Bar (leaves lake scenery completely clear) */}
      <div className="pointer-events-none absolute inset-x-0 top-12 z-30 flex flex-col items-center gap-2 px-4">
        <div className="rounded-full border border-white/15 bg-[#081321]/82 px-4 py-1 text-xs font-medium text-[#e0f2fe] shadow-md backdrop-blur-xs">
          {statusHint}
        </div>

        {phase === "reeling" && targetItem && (
          <div className="w-72 rounded-xl border border-white/20 bg-[#07111e]/88 p-2.5 shadow-xl backdrop-blur-xs sm:w-80">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#fde68a]">
              <span>
                命中：{hitsDone}/{targetItem.hitsRequired}
              </span>
              <span>
                魚線：{"♥".repeat(missesLeft)}
                {"♡".repeat(Math.max(0, MAX_MISSES - missesLeft))}
              </span>
            </div>
            <div className="relative h-5 w-full overflow-hidden rounded-full border border-white/20 bg-[#040912]">
              <div
                style={{
                  left: `${zoneStartPct}%`,
                  width: `${targetItem.zoneWidthPct}%`,
                }}
                className={`absolute inset-y-0 rounded-full border ${
                  isSpecial
                    ? "border-[#fde047] bg-[#facc15]/50 shadow-[0_0_12px_rgba(250,204,21,0.85)]"
                    : "border-[#6ee7b7] bg-[#10b981]/50 shadow-[0_0_10px_rgba(16,185,129,0.7)]"
                }`}
              />
              <div
                style={{ left: `${markerPct}%` }}
                className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_#fff]"
              />
            </div>
          </div>
        )}
      </div>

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

      {/* Enlarged Fishing Rod Cursor (5 individual crisp frames) */}
      {showRodCursor && cursorPct && (
        <div
          style={{ left: `${cursorPct.x}%`, top: `${cursorPct.y}%` }}
          className={`pointer-events-none absolute z-40 -translate-x-[30%] -translate-y-[82%] transition-transform duration-150 ${
            phase === "reeling"
              ? "-rotate-6 scale-105"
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

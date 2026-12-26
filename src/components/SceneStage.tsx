import { useEffect, useRef, useState, type MouseEvent } from "react";
import { AtmosphereCanvas } from "@/components/AtmosphereCanvas";
import { CheckStampIcon } from "@/components/Icons";
import { LakeFishingOverlay } from "@/components/LakeFishingOverlay";
import {
  prefetchForScene,
  startBackgroundAssetWarmup,
} from "@/lib/assetPreloader";
import {
  CANYON_HOTSPOTS,
  CAVE_HOTSPOTS,
  CROSSROADS_HOTSPOTS,
  EASTER_EGGS,
  FOREST_HOTSPOTS,
  GRAVE_HOTSPOTS,
  HIDDEN_ITEMS,
  LAKE_HOTSPOTS,
  SCENE_ASSETS,
  WORM_DIG_SPOTS,
} from "@/data/sceneData";
import type {
  BaitKind,
  BurstEvent,
  DynamicSceneTargets,
  EasterEgg,
  FishingLootItem,
  ForestHotspot,
  HiddenItem,
  HotspotRegion,
  SceneAtmosphere,
  SceneHotspot,
  SceneId,
  WormDigSpot,
} from "@/types";

export type LayerPulseTarget =
  | "shelves"
  | "bed"
  | "elf"
  | "mouse"
  | "foreground";

interface SceneStageProps {
  activeScene: SceneId;
  foundItemIds: ReadonlySet<string>;
  atmosphere: SceneAtmosphere;
  hintItem: HiddenItem | null;
  burst: BurstEvent | null;
  showMarkers: boolean;
  showProps: boolean;
  magnifierOn: boolean;
  elfCheering: boolean;
  elfEvil: boolean;
  mouseBone: boolean;
  isBloodMoon: boolean;
  doorOpen: boolean;
  doorKnocking: boolean;
  doorMonsterOpen: boolean;
  caveShattered: boolean;
  crossroadsLeftBlocked?: boolean;
  graveSoulRevealed?: boolean;
  maroAwakened?: boolean;
  maroTrialCleared?: boolean;
  fishingMode?: boolean;
  hasGraveHint?: boolean;
  hasRainbowFish?: boolean;
  maroFedFish?: boolean;
  hasSnowKey?: boolean;
  caughtFishingCount?: number;
  normalWorms?: number;
  goldenWorms?: number;
  selectedBait?: BaitKind;
  digSpotCooldowns?: Readonly<Record<string, number>>;
  lastDigFeedback?: { id: number; spotId: string; bait: BaitKind } | null;
  layerPulse: { target: LayerPulseTarget; id: number } | null;
  onCloseMagnifier: () => void;
  onFindItem: (item: HiddenItem) => void;
  onInspectFoundItem: (item: HiddenItem) => void;
  onTriggerEgg: (egg: EasterEgg) => void;
  onTriggerForestHotspot: (hotspot: ForestHotspot) => void;
  onTriggerSceneHotspot: (
    scene: "crossroads" | "lake" | "grave" | "canyon" | "cave",
    hotspot: SceneHotspot,
  ) => void;
  onNavigateScene: (scene: SceneId) => void;
  onEnterForest: () => void;
  onReturnHollow: () => void;
  onToggleFishing?: (active: boolean) => void;
  onSelectBait?: (bait: BaitKind) => void;
  onConsumeBait?: (bait: BaitKind) => void;
  onDigWormSpot?: (spot: WormDigSpot) => void;
  onCatchFishingItem?: (item: FishingLootItem) => void;
  onInteractGraveSoul?: () => void;
  onTriggerDynamicEgg: (
    id: "wandering-ladybug" | "snow-snowman",
    x: number,
    y: number,
  ) => void;
  onMissClick: (x: number, y: number) => void;
}

function hitScore(px: number, py: number, region: HotspotRegion): number {
  const dx = (px - region.x) / region.rx;
  const dy = (py - region.y) / region.ry;
  return dx * dx + dy * dy;
}

const MAGNIFIER_SIZE = 168;
const MAGNIFIER_ZOOM = 2.0;

interface PointerState {
  x: number;
  y: number;
  stageW: number;
  stageH: number;
}

function cutoutSpiritBackground(img: HTMLImageElement): string | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return null;

  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");
  if (!octx) return null;

  octx.drawImage(img, 0, 0);
  const imageData = octx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const bgR = data[0] ?? 0;
  const bgG = data[1] ?? 0;
  const bgB = data[2] ?? 0;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgLike = (idx: number) => {
    const p = idx * 4;
    const r = data[p] ?? 0;
    const g = data[p + 1] ?? 0;
    const b = data[p + 2] ?? 0;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist <= 68;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx] || !isBgLike(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x += 2) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y += 2) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++]!;
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }

  octx.putImageData(imageData, 0, 0);
  return off.toDataURL();
}

export function SceneStage({
  activeScene,
  foundItemIds,
  atmosphere,
  hintItem,
  burst,
  showMarkers,
  showProps,
  magnifierOn,
  elfCheering,
  elfEvil,
  mouseBone,
  isBloodMoon,
  doorOpen,
  doorKnocking,
  doorMonsterOpen,
  caveShattered,
  crossroadsLeftBlocked = false,
  graveSoulRevealed = false,
  maroAwakened = false,
  maroTrialCleared = false,
  fishingMode = false,
  hasGraveHint = false,
  hasRainbowFish = false,
  maroFedFish = false,
  hasSnowKey = false,
  caughtFishingCount = 0,
  normalWorms = 0,
  goldenWorms = 0,
  selectedBait = "normal",
  digSpotCooldowns = {},
  lastDigFeedback = null,
  layerPulse,
  onCloseMagnifier,
  onFindItem,
  onInspectFoundItem,
  onTriggerEgg,
  onTriggerForestHotspot,
  onTriggerSceneHotspot,
  onNavigateScene,
  onEnterForest,
  onReturnHollow,
  onToggleFishing,
  onSelectBait,
  onConsumeBait,
  onDigWormSpot,
  onCatchFishingItem,
  onInteractGraveSoul,
  onTriggerDynamicEgg,
  onMissClick,
}: SceneStageProps) {
  const [pointerPos, setPointerPos] = useState<PointerState | null>(null);
  const [spiritCutoutSrc, setSpiritCutoutSrc] = useState<string | null>(null);
  const dynamicTargetsRef = useRef<DynamicSceneTargets>({
    ladybug: null,
    snowman: null,
  });

  const rawSpiritSrc = maroTrialCleared
    ? SCENE_ASSETS.maroSpiritCalm
    : maroAwakened
      ? SCENE_ASSETS.maroSpiritCrying
      : SCENE_ASSETS.johnDoeSpirit;

  useEffect(() => {
    if (!(graveSoulRevealed || maroAwakened)) {
      setSpiritCutoutSrc(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setSpiritCutoutSrc(cutoutSpiritBackground(img));
    };
    img.src = rawSpiritSrc;
    return () => {
      cancelled = true;
    };
  }, [graveSoulRevealed, maroAwakened, rawSpiritSrc]);

  useEffect(() => {
    startBackgroundAssetWarmup();
  }, []);

  useEffect(() => {
    prefetchForScene(activeScene);
  }, [activeScene]);

  const handleScenePointerMove = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setPointerPos({
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
      stageW: rect.width,
      stageH: rect.height,
    });
  };
  const handleSceneClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = ((event.clientX - rect.left) / rect.width) * 100;
    const py = ((event.clientY - rect.top) / rect.height) * 100;

    if (activeScene === "forest") {
      let bestForest: { hotspot: ForestHotspot; score: number } | null = null;
      for (const hotspot of FOREST_HOTSPOTS) {
        const score = hitScore(px, py, hotspot);
        if (score <= 1.15 && (!bestForest || score < bestForest.score)) {
          bestForest = { hotspot, score };
        }
      }
      if (bestForest) {
        onTriggerForestHotspot(bestForest.hotspot);
        return;
      }
      onMissClick(px, py);
      return;
    }

    if (
      activeScene === "crossroads" ||
      activeScene === "lake" ||
      activeScene === "grave" ||
      activeScene === "canyon" ||
      activeScene === "cave"
    ) {
      if (activeScene === "crossroads" && crossroadsLeftBlocked) {
        const woodHotspot: SceneHotspot = {
          id: "crossroads-left-blocked",
          name: "擋路的倒木",
          x: 20,
          y: 56,
          rx: 15,
          ry: 16,
          dayText: "粗壯的倒木與積雪擋住了通往雪人峽谷的道路。",
          nightText: "夜色裡倒木橫亙在左側小徑上，暫時無法前往雪人峽谷。",
        };
        if (hitScore(px, py, woodHotspot) <= 1.15) {
          onTriggerSceneHotspot("crossroads", woodHotspot);
          return;
        }
      }
      const list =
        activeScene === "crossroads"
          ? CROSSROADS_HOTSPOTS
          : activeScene === "lake"
            ? LAKE_HOTSPOTS
            : activeScene === "grave"
              ? GRAVE_HOTSPOTS
              : activeScene === "canyon"
                ? CANYON_HOTSPOTS
                : CAVE_HOTSPOTS;
      let best: { hotspot: SceneHotspot; score: number } | null = null;
      for (const hotspot of list) {
        const score = hitScore(px, py, hotspot);
        if (score <= 1.15 && (!best || score < best.score)) {
          best = { hotspot, score };
        }
      }
      if (best) {
        onTriggerSceneHotspot(activeScene, best.hotspot);
        return;
      }
      onMissClick(px, py);
      return;
    }

    // 1. Check dynamic moving/peeking creatures first (time-limited targets)
    const dyn = dynamicTargetsRef.current;
    if (dyn.ladybug && dyn.ladybug.visible) {
      const score = hitScore(px, py, {
        x: dyn.ladybug.x,
        y: dyn.ladybug.y,
        rx: 3.6,
        ry: 4.0,
      });
      if (score <= 1.2) {
        const { x, y } = dyn.ladybug;
        dyn.ladybug.scare();
        onTriggerDynamicEgg("wandering-ladybug", x, y);
        return;
      }
    }
    if (dyn.snowman && dyn.snowman.visible) {
      const score = hitScore(px, py, {
        x: dyn.snowman.x,
        y: dyn.snowman.y,
        rx: 4.5,
        ry: 6.0,
      });
      if (score <= 1.2) {
        const { x, y } = dyn.snowman;
        dyn.snowman.cheer();
        onTriggerDynamicEgg("snow-snowman", x, y);
        return;
      }
    }

    // 2. Prioritize unfound hidden items
    let bestUnfound: { item: HiddenItem; score: number } | null = null;
    for (const item of HIDDEN_ITEMS) {
      if (foundItemIds.has(item.id)) continue;
      const score = hitScore(px, py, item);
      if (score <= 1.2 && (!bestUnfound || score < bestUnfound.score)) {
        bestUnfound = { item, score };
      }
    }
    if (bestUnfound) {
      onFindItem(bestUnfound.item);
      return;
    }

    // 2. Check interactive Easter eggs
    let bestEgg: { egg: EasterEgg; score: number } | null = null;
    for (const egg of EASTER_EGGS) {
      const score = hitScore(px, py, egg);
      if (score <= 1.1 && (!bestEgg || score < bestEgg.score)) {
        bestEgg = { egg, score };
      }
    }
    if (bestEgg) {
      onTriggerEgg(bestEgg.egg);
      return;
    }

    // 3. Re-inspect already found hidden items
    let bestFound: { item: HiddenItem; score: number } | null = null;
    for (const item of HIDDEN_ITEMS) {
      if (!foundItemIds.has(item.id)) continue;
      const score = hitScore(px, py, item);
      if (score <= 1.1 && (!bestFound || score < bestFound.score)) {
        bestFound = { item, score };
      }
    }
    if (bestFound) {
      onInspectFoundItem(bestFound.item);
      return;
    }

    onMissClick(px, py);
  };

  const propVisibilityClass = showProps
    ? "opacity-100 scale-100"
    : "opacity-0 scale-[0.985]";

  const isNight = atmosphere.timeOfDay === "night";
  const baseSrc =
    activeScene === "forest"
      ? isNight
        ? SCENE_ASSETS.forestNight
        : SCENE_ASSETS.forestDay
      : activeScene === "crossroads"
        ? crossroadsLeftBlocked
          ? isNight
            ? SCENE_ASSETS.crossroadsBlockedNight
            : SCENE_ASSETS.crossroadsBlockedDay
          : isNight
            ? SCENE_ASSETS.crossroadsNight
            : SCENE_ASSETS.crossroadsDay
        : activeScene === "lake"
          ? isNight
            ? SCENE_ASSETS.lakeNight
            : SCENE_ASSETS.lakeDay
          : activeScene === "grave"
            ? isNight
              ? SCENE_ASSETS.graveNight
              : SCENE_ASSETS.graveDay
            : activeScene === "canyon"
        ? isNight
          ? SCENE_ASSETS.canyonNight
          : SCENE_ASSETS.canyonDay
        : activeScene === "cave"
          ? caveShattered
            ? SCENE_ASSETS.caveShattered
            : SCENE_ASSETS.cave
          : isNight && doorMonsterOpen
            ? SCENE_ASSETS.baseMonster
            : isNight && isBloodMoon
              ? SCENE_ASSETS.baseBloodMoon
              : isNight
                ? SCENE_ASSETS.baseNight
                : doorOpen
                  ? SCENE_ASSETS.baseDoorOpen
                  : SCENE_ASSETS.base;

  return (
    <div
      style={{
        width: "min(100cqw, calc(100cqh * 4 / 3))",
        height: "min(100cqh, calc(100cqw * 3 / 4))",
        maskImage:
          "linear-gradient(to right, transparent 0%, black 4%, black 96%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, black 4%, black 96%, transparent 100%)",
      }}
      className="relative shrink-0 overflow-hidden"
    >
      <div
        role="application"
        aria-label="樹洞冬日互動場景，點擊插畫尋找過冬物品與彩蛋"
        onClick={handleSceneClick}
        onContextMenu={(event) => {
          if (!magnifierOn) return;
          event.preventDefault();
          onCloseMagnifier();
        }}
        onMouseMove={handleScenePointerMove}
        onMouseLeave={() => setPointerPos(null)}
        className={`relative size-full select-none overflow-hidden ${
          magnifierOn ? "cursor-zoom-in" : "cursor-pointer"
        }`}
      >
        {/* Layer 0: Base hollow tree & outdoor winter forest */}
        <img
          src={baseSrc}
          alt="冬日雪景裡的溫暖樹洞小屋底圖"
          draggable={false}
          fetchPriority="high"
          decoding="async"
          className="relative z-0 block size-full object-cover"
        />

        {/* Interior hollow layers (only rendered inside the tree hollow) */}
        {activeScene === "hollow" && (
          <>
            {/* Layer 1: Shelves, hanging herbs, dried mushrooms, jars & hanging lantern */}
        <div
          className={`pointer-events-none absolute inset-0 z-[1] transition-all duration-500 ${propVisibilityClass}`}
        >
          <img
            key={
              layerPulse?.target === "shelves"
                ? `shelves-${layerPulse.id}`
                : "shelves"
            }
            src={SCENE_ASSETS.shelves}
            alt=""
            draggable={false}
            decoding="async"
            aria-hidden="true"
            className={`block size-full object-cover ${
              layerPulse?.target === "shelves" ? "animate-layer-pulse" : ""
            }`}
          />
        </div>

        {/* Layer 2: Walnut shell bed & bedside lantern */}
        <div
          className={`pointer-events-none absolute inset-0 z-[2] transition-all duration-500 ${propVisibilityClass}`}
        >
          <img
            key={layerPulse?.target === "bed" ? `bed-${layerPulse.id}` : "bed"}
            src={SCENE_ASSETS.bed}
            alt=""
            draggable={false}
            decoding="async"
            aria-hidden="true"
            className={`block size-full object-cover ${
              layerPulse?.target === "bed" ? "animate-layer-pulse" : ""
            }`}
          />
        </div>

        {/* Layer 3a: Sleeping mouse (switches to bone when triggered) */}
        <div
          className={`pointer-events-none absolute inset-0 z-[3] transition-all duration-500 ${propVisibilityClass}`}
        >
          {mouseBone ? (
            <img
              src={SCENE_ASSETS.mouseBone}
              alt=""
              draggable={false}
              aria-hidden="true"
              style={{ left: "57.5%", top: "65.2%", width: "8.6%" }}
              className="absolute -translate-x-1/2 -translate-y-1/2 h-auto object-contain"
            />
          ) : (
            <div className="animate-char-breathe size-full">
              <img
                key={layerPulse?.target === "mouse" ? `mouse-${layerPulse.id}` : "mouse"}
                src={SCENE_ASSETS.mouse}
                alt=""
                draggable={false}
                decoding="async"
                aria-hidden="true"
                className={`block size-full object-cover ${
                  layerPulse?.target === "mouse" ? "animate-char-boing" : ""
                }`}
              />
            </div>
          )}
        </div>

        {/* Layer 3b: Mushroom elf (switches between cozy seated, cheering & evil pose) */}
        <div
          className={`pointer-events-none absolute inset-0 z-[3] transition-all duration-500 ${propVisibilityClass}`}
        >
          {elfEvil ? (
            <div
              style={{
                transformOrigin: "65.8% 53.5%",
                transform: "translate(4.4%, -0.5%) scale(0.37)",
              }}
              className="size-full"
            >
              <img
                key={
                  layerPulse?.target === "elf"
                    ? `elf-evil-${layerPulse.id}`
                    : "elf-evil"
                }
                src={SCENE_ASSETS.elfEvil}
                alt=""
                draggable={false}
                aria-hidden="true"
                className="block size-full object-cover"
              />
            </div>
          ) : elfCheering ? (
            <img
              key={
                layerPulse?.target === "elf"
                  ? `elf-cheer-${layerPulse.id}`
                  : "elf-cheer"
              }
              src={SCENE_ASSETS.elfCheer}
              alt=""
              draggable={false}
              aria-hidden="true"
              style={{ left: "70.2%", top: "52.5%", height: "27.5%" }}
              className="animate-char-boing absolute -translate-x-1/2 -translate-y-1/2 w-auto max-w-none object-contain"
            />
          ) : (
            <div
              style={{
                transformOrigin: "65.8% 53.5%",
                transform: "translate(4.4%, -0.5%) scale(0.37)",
              }}
              className="size-full"
            >
              <img
                key={
                  layerPulse?.target === "elf"
                    ? `elf-${layerPulse.id}`
                    : "elf"
                }
                src={SCENE_ASSETS.elf}
                alt=""
                draggable={false}
                decoding="async"
                aria-hidden="true"
                className={`block size-full object-cover ${
                  layerPulse?.target === "elf" ? "animate-char-boing" : ""
                }`}
              />
            </div>
          )}
        </div>

        {/* Layer 4: Foreground grain sacks, crates, acorns & rolled blankets */}
        <div
          className={`pointer-events-none absolute inset-0 z-[4] transition-all duration-500 ${propVisibilityClass}`}
        >
          <img
            key={
              layerPulse?.target === "foreground"
                ? `fg-${layerPulse.id}`
                : "fg"
            }
            src={SCENE_ASSETS.foreground}
            alt=""
            draggable={false}
            decoding="async"
            aria-hidden="true"
            className={`block size-full object-cover ${
              layerPulse?.target === "foreground" ? "animate-layer-pulse" : ""
            }`}
          />
        </div>
          </>
        )}

        {/* Layer 5: Animated snowfall, flickering lantern light, cocoa steam, Zzz & sparkles */}
        <div className="pointer-events-none absolute inset-0 z-[5]">
          <AtmosphereCanvas
            activeScene={activeScene}
            atmosphere={atmosphere}
            burst={burst}
            pointerPos={pointerPos}
            isHorrorFlicker={elfEvil}
            dynamicTargetsRef={dynamicTargetsRef}
          />
        </div>

        {/* Optional floating circular magnifier lens */}
        {magnifierOn && pointerPos && (
          <div
            style={{
              left: `${pointerPos.x}%`,
              top: `${pointerPos.y}%`,
              width: `${MAGNIFIER_SIZE}px`,
              height: `${MAGNIFIER_SIZE}px`,
            }}
            aria-hidden="true"
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-amber-glow/85 bg-[#2a1f16] shadow-[0_8px_28px_rgba(32,20,10,0.45),inset_0_0_16px_rgba(255,220,150,0.28)]"
          >
            <div
              style={{
                width: `${pointerPos.stageW}px`,
                height: `${pointerPos.stageH}px`,
                transformOrigin: "0 0",
                transform: `translate(${MAGNIFIER_SIZE / 2 - (pointerPos.x / 100) * pointerPos.stageW * MAGNIFIER_ZOOM}px, ${MAGNIFIER_SIZE / 2 - (pointerPos.y / 100) * pointerPos.stageH * MAGNIFIER_ZOOM}px) scale(${MAGNIFIER_ZOOM})`,
              }}
              className="relative"
            >
              <img
                src={baseSrc}
                alt=""
                draggable={false}
                className="absolute inset-0 size-full object-cover"
              />
              {activeScene === "hollow" && showProps && (
                <>
                  <img
                    src={SCENE_ASSETS.shelves}
                    alt=""
                    draggable={false}
                    className="absolute inset-0 size-full object-cover"
                  />
                  <img
                    src={SCENE_ASSETS.bed}
                    alt=""
                    draggable={false}
                    className="absolute inset-0 size-full object-cover"
                  />
                  {mouseBone ? (
                    <img
                      src={SCENE_ASSETS.mouseBone}
                      alt=""
                      draggable={false}
                      style={{ left: "57.5%", top: "65.2%", width: "8.6%" }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 h-auto object-contain"
                    />
                  ) : (
                    <img
                      src={SCENE_ASSETS.mouse}
                      alt=""
                      draggable={false}
                      className="absolute inset-0 size-full object-cover"
                    />
                  )}
                  <img
                    src={elfEvil ? SCENE_ASSETS.elfEvil : SCENE_ASSETS.elf}
                    alt=""
                    draggable={false}
                    style={{
                      transformOrigin: "65.8% 53.5%",
                      transform: "translate(4.4%, -0.5%) scale(0.37)",
                    }}
                    className="absolute inset-0 size-full object-cover"
                  />
                  <img
                    src={SCENE_ASSETS.foreground}
                    alt=""
                    draggable={false}
                    className="absolute inset-0 size-full object-cover"
                  />
                </>
              )}
            </div>
            <div className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/30" />
            <div className="absolute top-1/2 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-glow/75 shadow-[0_0_4px_#fff]" />
          </div>
        )}

        {/* Found item golden watercolor markers */}
        {activeScene === "hollow" &&
          showMarkers &&
          showProps &&
          HIDDEN_ITEMS.filter((item) => foundItemIds.has(item.id)).map(
            (item) => (
              <div
                key={item.id}
                style={{ left: `${item.x}%`, top: `${item.y}%` }}
                className="animate-stamp-pop pointer-events-none absolute z-10 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-parchment bg-pine/90 text-parchment shadow-md sm:size-7"
                title={item.name}
              >
                <CheckStampIcon className="size-3.5 sm:size-4" />
              </div>
            ),
          )}

        {/* Daytime open-door portal to exterior forest */}
        {activeScene === "hollow" && !isNight && doorOpen && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onEnterForest();
            }}
            style={{ left: "35.5%", top: "53%" }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-amber-glow/80 bg-bark/85 px-3 py-1 font-(--font-serif-story) text-xs font-bold text-amber-glow shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
          >
            踏出雪林 →
          </button>
        )}

        {/* Return to hollow button when exploring exterior forest */}
        {activeScene === "forest" && (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onReturnHollow();
              }}
              style={{ left: "14%", top: "14%" }}
              className="absolute z-20 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
            >
              ← 回到樹洞小屋
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("crossroads");
              }}
              style={{ left: "59%", top: "44%" }}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-amber-glow/65 bg-bark/82 px-3 py-1 font-(--font-serif-story) text-xs font-bold text-amber-glow shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
            >
              前往三岔路口 →
            </button>
          </>
        )}

        {/* Navigation buttons inside Forest Crossroads */}
        {activeScene === "crossroads" && (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("forest");
              }}
              style={{ left: "14%", top: "14%" }}
              className="absolute z-20 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-4 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark sm:text-sm"
            >
              ← 回到門外雪林
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                if (crossroadsLeftBlocked) {
                  onTriggerSceneHotspot("crossroads", {
                    id: "crossroads-left-blocked",
                    name: "被倒木擋住的左側小徑",
                    x: 24,
                    y: 48,
                    rx: 8,
                    ry: 10,
                    dayText: "粗壯的倒木與積雪擋住了通往雪人峽谷的道路。",
                    nightText: "夜色裡倒木橫亙在左側小徑上，暫時無法前往雪人峽谷。",
                  });
                } else {
                  onNavigateScene("canyon");
                }
              }}
              style={{ left: "24%", top: "48%" }}
              className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold shadow-lg backdrop-blur-xs transition hover:scale-105 sm:text-sm ${
                crossroadsLeftBlocked
                  ? "border-[#f87171]/65 bg-[#2a1215]/88 text-[#fca5a5]"
                  : "border-amber-glow/65 bg-bark/82 text-amber-glow hover:bg-bark"
              }`}
            >
              {crossroadsLeftBlocked ? "🚧 倒木擋路（點兩下破開）" : "↖ 雪人峽谷"}
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("lake");
              }}
              style={{ left: "52%", top: "46%" }}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#7dd3fc]/65 bg-[#0f1f33]/85 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-[#bae6fd] shadow-lg backdrop-blur-xs transition hover:scale-105 sm:text-sm"
            >
              ↑ 冬湖
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("grave");
              }}
              style={{ left: "78%", top: "48%" }}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-parchment/45 bg-[#1b161d]/85 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 sm:text-sm"
            >
              ↗ 無名者之墓
            </button>
          </>
        )}

        {/* Worm digging spots in Forest & Crossroads (unlocked after talking to the ghost at Nameless Grave) */}
        {hasGraveHint &&
          (activeScene === "forest" || activeScene === "crossroads") &&
          onDigWormSpot &&
          WORM_DIG_SPOTS.filter((spot) => spot.scene === activeScene).map(
            (spot) => {
              const onCooldown = Boolean(digSpotCooldowns[spot.id]);
              const showPopup =
                lastDigFeedback && lastDigFeedback.spotId === spot.id;
              return (
                <div
                  key={spot.id}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                >
                  {showPopup && (
                    <div
                      key={lastDigFeedback.id}
                      className={`animate-fade-in-story pointer-events-none absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1 text-xs font-bold shadow-xl sm:text-sm ${
                        lastDigFeedback.bait === "golden"
                          ? "border-[#fde047] bg-[#422006]/95 text-[#fef08a] shadow-[0_0_20px_rgba(250,204,21,0.85)]"
                          : "border-parchment/70 bg-bark/95 text-parchment"
                      }`}
                    >
                      <img
                        src={
                          lastDigFeedback.bait === "golden"
                            ? SCENE_ASSETS.goldenEarthworm
                            : SCENE_ASSETS.earthworm
                        }
                        alt=""
                        draggable={false}
                        className="size-5 object-contain"
                      />
                      <span>
                        {lastDigFeedback.bait === "golden"
                          ? "★ +1 黃金蚯蚓！"
                          : "+1 普通蚯蚓"}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={onCooldown}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDigWormSpot(spot);
                    }}
                    title={
                      onCooldown
                        ? `${spot.name}（土壤休養中，稍後或切換場景即可再挖）`
                        : `使用鏟子挖掘：${spot.name}`
                    }
                    className={`group flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-(--font-serif-story) text-xs font-bold shadow-md backdrop-blur-xs transition sm:text-sm ${
                      onCooldown
                        ? "cursor-default border-white/15 bg-bark/55 text-parchment/55"
                        : "cursor-pointer border-amber-glow/75 bg-bark/85 text-amber-glow hover:scale-105 hover:bg-bark"
                    }`}
                  >
                    <img
                      src={SCENE_ASSETS.shovel}
                      alt="鏟子"
                      draggable={false}
                      className={`size-5.5 object-contain transition-transform sm:size-6 ${
                        onCooldown
                          ? "opacity-45 grayscale"
                          : "group-hover:-rotate-12"
                      }`}
                    />
                    <span>{onCooldown ? "剛挖過" : "挖蚯蚓"}</span>
                  </button>
                </div>
              );
            },
          )}

        {/* Navigation & In-Scene Fishing inside Winter Lake */}
        {activeScene === "lake" && (
          <>
            {fishingMode &&
              onCatchFishingItem &&
              onSelectBait &&
              onConsumeBait && (
                <LakeFishingOverlay
                  hasGraveHint={hasGraveHint}
                  hasRainbowFish={hasRainbowFish}
                  maroFedFish={maroFedFish}
                  hasSnowKey={hasSnowKey}
                  caughtCount={caughtFishingCount}
                  normalWorms={normalWorms}
                  goldenWorms={goldenWorms}
                  selectedBait={selectedBait}
                  onSelectBait={onSelectBait}
                  onConsumeBait={onConsumeBait}
                  onCatchItem={onCatchFishingItem}
                  onGoDigWorms={() => {
                    onToggleFishing?.(false);
                    onNavigateScene(hasGraveHint ? "crossroads" : "grave");
                  }}
                  onExitFishing={() => onToggleFishing?.(false)}
                />
              )}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleFishing?.(false);
                onNavigateScene("crossroads");
              }}
              style={{ left: "14%", top: "14%" }}
              className="absolute z-30 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
            >
              ← 回到三岔路口
            </button>
            {!fishingMode && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleFishing?.(true);
                }}
                style={{ left: "50%", top: "64%" }}
                className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#7dd3fc]/75 bg-[#0f2942]/90 px-4 py-1.5 font-(--font-serif-story) text-xs font-bold text-[#e0f2fe] shadow-[0_0_24px_rgba(56,189,248,0.45)] backdrop-blur-xs transition hover:scale-105 hover:bg-[#0284c7]"
              >
                🎣 拿起釣竿（在冬湖冰釣）
              </button>
            )}
          </>
        )}

        {/* Nameless One's Grave: Soul Sprite & Navigation */}
        {activeScene === "grave" && (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("crossroads");
              }}
              style={{ left: "14%", top: "14%" }}
              className="absolute z-20 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
            >
              ← 回到三岔路口
            </button>

            {(graveSoulRevealed || maroAwakened) && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onInteractGraveSoul?.();
                }}
                style={{ left: "50%", top: "50%" }}
                className="animate-fade-in-story group absolute z-20 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center focus:outline-none"
              >
              <img
                src={spiritCutoutSrc ?? rawSpiritSrc}
                alt={maroAwakened ? "馬羅的靈魂" : "無名靈魂"}
                draggable={false}
                className={`animate-char-breathe h-60 w-auto object-contain transition-transform duration-300 group-hover:scale-105 sm:h-72 md:h-80 ${
                  maroAwakened
                    ? "drop-shadow-[0_0_22px_rgba(125,211,252,0.65)]"
                    : "opacity-90 drop-shadow-[0_0_16px_rgba(203,213,225,0.45)]"
                }`}
              />
              <span
                className={`mt-1 rounded-full border px-3 py-1 font-(--font-serif-story) text-xs font-bold shadow-lg backdrop-blur-xs transition ${
                  maroAwakened
                    ? "border-[#7dd3fc]/75 bg-[#0f2942]/90 text-[#e0f2fe] group-hover:bg-[#0284c7]"
                    : "border-white/35 bg-[#121622]/85 text-parchment group-hover:bg-[#1e293b]"
                }`}
              >
                {maroTrialCleared
                  ? "✦ 馬羅的靈魂（已通過試煉）"
                  : maroAwakened
                    ? "✨ 與馬羅共鳴（進入馬羅線試煉）"
                    : "與無名靈魂對話"}
              </span>
              </button>
            )}
          </>
        )}

        {/* Navigation buttons inside Snowman Canyon */}
        {activeScene === "canyon" && (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("crossroads");
              }}
              style={{ left: "14%", top: "14%" }}
              className="absolute z-20 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
            >
              ← 回到三岔路口
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigateScene("cave");
              }}
              style={{ left: "50%", top: "52%" }}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#ff9b85]/70 bg-[#1a0a0d]/88 px-3.5 py-1 font-(--font-serif-story) text-xs font-bold text-[#ff9b85] shadow-lg backdrop-blur-xs transition hover:scale-105"
            >
              進入法陣山洞 →
            </button>
          </>
        )}

        {/* Navigation button inside Ritual Cave */}
        {activeScene === "cave" && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onNavigateScene("canyon");
            }}
            style={{ left: "14%", top: "14%" }}
            className="absolute z-20 cursor-pointer rounded-full border border-parchment/45 bg-bark/82 px-3.5 py-1.5 font-(--font-serif-story) text-xs font-bold text-parchment shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-bark"
          >
            ← 回到雪人峽谷
          </button>
        )}

        {/* Active door knock indicator */}
        {activeScene === "hollow" && doorKnocking && !doorMonsterOpen && (
          <div
            style={{ left: "35.5%", top: "44%" }}
            className="pointer-events-none absolute z-20"
            aria-hidden="true"
          >
            <span className="animate-hint-pulse absolute block size-16 rounded-full border-2 border-[#d45d48] bg-[#d45d48]/15 shadow-[0_0_20px_rgba(212,93,72,0.65)] sm:size-20" />
          </div>
        )}

        {/* Active hint radar pulse */}
        {activeScene === "hollow" &&
          hintItem &&
          !foundItemIds.has(hintItem.id) && (
          <div
            style={{ left: `${hintItem.x}%`, top: `${hintItem.y}%` }}
            className="pointer-events-none absolute z-20"
            aria-hidden="true"
          >
            <span className="animate-hint-pulse absolute block size-16 rounded-full border-2 border-amber-glow bg-amber-glow/20 shadow-[0_0_24px_rgba(245,192,101,0.8)] sm:size-20" />
            <span className="absolute block size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-glow shadow-[0_0_10px_#fff]" />
          </div>
        )}
      </div>
    </div>
  );
}

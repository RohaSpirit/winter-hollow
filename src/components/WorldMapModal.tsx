import { useState } from "react";
import { CloseIcon, MapIcon } from "@/components/Icons";
import { SCENE_ASSETS } from "@/data/sceneData";
import { MAP_3_2_SHELL_CLASS } from "@/lib/modalLayout";
import type { SceneId } from "@/types";

interface WorldMapModalProps {
  activeScene: SceneId;
  visitedScenes: Set<SceneId>;
  onNavigateScene: (scene: SceneId) => void;
  onClose: () => void;
}

interface MapRegion {
  scene: SceneId;
  label: string;
  /** Center of the nameplate on worldMap.avif (percentage) */
  plateX: number;
  plateY: number;
  plateW: number;
  plateH: number;
  /** Current location red-dot position (next to landmark, avoiding text) */
  dotX: number;
  dotY: number;
}

const MAP_REGIONS: readonly MapRegion[] = [
  {
    scene: "hollow",
    label: "冬日樹洞",
    plateX: 14.5,
    plateY: 54.5,
    plateW: 13.5,
    plateH: 8.5,
    dotX: 13.5,
    dotY: 41.5,
  },
  {
    scene: "forest",
    label: "門外雪林",
    plateX: 41.2,
    plateY: 30.8,
    plateW: 9.0,
    plateH: 6.0,
    dotX: 41.2,
    dotY: 23.5,
  },
  {
    scene: "crossroads",
    label: "雪林三岔路",
    plateX: 43.2,
    plateY: 46.2,
    plateW: 10.6,
    plateH: 5.8,
    dotX: 43.2,
    dotY: 37.5,
  },
  {
    scene: "canyon",
    label: "雪人峽谷",
    plateX: 68.4,
    plateY: 23.4,
    plateW: 12.2,
    plateH: 5.8,
    dotX: 65.5,
    dotY: 16.5,
  },
  {
    scene: "cave",
    label: "永冬祭壇",
    plateX: 86.2,
    plateY: 24.0,
    plateW: 12.6,
    plateH: 6.4,
    dotX: 86.2,
    dotY: 18.0,
  },
  {
    scene: "lake",
    label: "冬湖",
    plateX: 68.6,
    plateY: 50.8,
    plateW: 8.6,
    plateH: 5.6,
    dotX: 73.5,
    dotY: 44.0,
  },
  {
    scene: "grave",
    label: "無名者之墓",
    plateX: 86.2,
    plateY: 68.3,
    plateW: 14.2,
    plateH: 6.8,
    dotX: 86.2,
    dotY: 57.5,
  },
];

export function WorldMapModal({
  activeScene,
  visitedScenes,
  onNavigateScene,
  onClose,
}: WorldMapModalProps) {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-map-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 backdrop-blur-xs sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-fade-in-story relative flex ${MAP_3_2_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-amber-warm/45 bg-parchment shadow-[0_28px_80px_rgba(0,0,0,0.7)]`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-bark/15 bg-[#efe3c8] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <MapIcon className="size-4 text-amber-warm" />
            <h2
              id="world-map-title"
              className="font-serif-story text-base font-bold tracking-wider text-bark sm:text-lg"
            >
              冬日樹洞・世界地圖
            </h2>
            <span className="rounded-full bg-pine/15 px-2.5 py-0.5 text-[11px] font-bold text-pine">
              探索度：{visitedScenes.size} / {MAP_REGIONS.length}
            </span>
            <span className="hidden rounded-full bg-bark/10 px-2.5 py-0.5 text-[11px] font-medium text-bark-soft sm:inline-block">
              {hoveredLabel ? `點擊前往：${hoveredLabel}` : "點擊已探索的地點牌可快速移動"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉世界地圖"
            className="cursor-pointer rounded-full border border-bark/20 bg-white/70 p-1.5 text-bark transition hover:bg-white"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        {/* Map Canvas */}
        <div className="relative aspect-[3/2] w-full overflow-hidden bg-[#dce5eb]">
          <img
            src={SCENE_ASSETS.worldMap}
            alt="冬日樹洞世界地圖"
            className="h-full w-full select-none object-cover"
            draggable={false}
          />

          {MAP_REGIONS.map((region) => {
            const isCurrent = activeScene === region.scene;
            const isVisited = visitedScenes.has(region.scene);
            const isUnlocked = isCurrent || isVisited;

            return (
              <div key={region.scene}>
                {/* Unvisited: 1:1 parchment seal covering original nameplate */}
                {!isUnlocked ? (
                  <div
                    style={{
                      left: `${region.plateX}%`,
                      top: `${region.plateY}%`,
                      width: `${region.plateW}%`,
                      height: `${region.plateH}%`,
                    }}
                    className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border-2 border-[#6b5038] bg-[#f3e5c8] shadow-[0_2px_6px_rgba(45,30,18,0.3)] select-none"
                  >
                    <span className="font-serif-story text-[11px] font-bold tracking-[0.2em] text-[#5c432d] sm:text-xs">
                      ？？？
                    </span>
                  </div>
                ) : (
                  /* Unlocked: transparent interactive hotspot right over original nameplate */
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCurrent) {
                        onNavigateScene(region.scene);
                      }
                      onClose();
                    }}
                    onMouseEnter={() => {
                      if (!isCurrent) setHoveredLabel(region.label);
                    }}
                    onMouseLeave={() => setHoveredLabel(null)}
                    style={{
                      left: `${region.plateX}%`,
                      top: `${region.plateY}%`,
                      width: `${region.plateW}%`,
                      height: `${region.plateH}%`,
                    }}
                    className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-md transition-all duration-200 ${
                      isCurrent
                        ? "cursor-default"
                        : "cursor-pointer hover:bg-amber-glow/25 hover:ring-2 hover:ring-amber-warm"
                    }`}
                    title={isCurrent ? `目前位置：${region.label}` : `前往 ${region.label}`}
                    aria-label={isCurrent ? `目前位置：${region.label}` : `前往 ${region.label}`}
                  />
                )}

                {/* Current Location Red Dot */}
                {isCurrent && (
                  <div
                    style={{ left: `${region.dotX}%`, top: `${region.dotY}%` }}
                    className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
                  >
                    <span className="relative flex size-4 items-center justify-center">
                      <span className="absolute inline-flex size-6 animate-ping rounded-full bg-toadstool/70" />
                      <span className="relative inline-flex size-3.5 rounded-full border-2 border-parchment bg-toadstool shadow-[0_2px_6px_rgba(0,0,0,0.5)]" />
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

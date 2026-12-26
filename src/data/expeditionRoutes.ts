import { SCENE_ASSETS } from "@/data/sceneData";
import type { SceneId } from "@/types";

export type ExpeditionRouteId =
  | "forest-crossroads"
  | "crossroads-lake"
  | "crossroads-grave"
  | "crossroads-canyon"
  | "canyon-cave";

export type EnemyKind =
  | "slime"
  | "crow"
  | "iceSprite"
  | "lanternWisp"
  | "frostWolf"
  | "crystalBat"
  | "spider"
  | "woodClaw"
  | "worm"
  | "goldenWorm"
  | "wraith";

export interface PlatformDef {
  x: number;
  y: number;
  w: number;
}

export interface EnemySpawnDef {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMin: number;
  patrolMax: number;
  /** Only spawns when timeOfDay === "night" (e.g. black Unreached Wraith). */
  nightOnly?: boolean;
  /** Only spawns after worm digging is unlocked (grave ghost quest). */
  requiresWormUnlock?: boolean;
}

export type PortalTarget =
  | { kind: "exit-a" }
  | { kind: "exit-b" }
  | { kind: "map"; mapIndex: 0 | 1; spawnX: number };

export interface PortalDef {
  id: string;
  x: number;
  y: number;
  label: string;
  accent: "frost" | "gold" | "violet";
  target: PortalTarget;
}

export interface ExpeditionMapConfig {
  id: string;
  indexLabel: string;
  name: string;
  worldWidth: number;
  groundY: number;
  backdropDay: string;
  backdropNight: string;
  skyTop: string;
  skyBottom: string;
  groundTopColor: string;
  groundMidColor: string;
  groundDeepColor: string;
  platformWoodColor: string;
  platformSnowColor: string;
  mapOffset: number;
  brightnessDay: number;
  platforms: readonly PlatformDef[];
  portals: readonly PortalDef[];
  enemies: readonly EnemySpawnDef[];
}

export interface ExpeditionRouteConfig {
  id: ExpeditionRouteId;
  title: string;
  sceneA: SceneId;
  sceneALabel: string;
  sceneB: SceneId;
  sceneBLabel: string;
  spawnFromA: number;
  spawnFromB: number;
  maps: readonly [ExpeditionMapConfig, ExpeditionMapConfig];
}

export const EXPEDITION_ROUTES: readonly ExpeditionRouteConfig[] = [
  // 1. 門外雪林 <-> 雪林三岔路
  {
    id: "forest-crossroads",
    title: "雪林古徑",
    sceneA: "forest",
    sceneALabel: "門外雪林",
    sceneB: "crossroads",
    sceneBLabel: "雪林三岔路",
    spawnFromA: 210,
    spawnFromB: 1885,
    maps: [
      {
        id: "fc-1",
        indexLabel: "區域 1 / 2",
        name: "迷霧松林外徑",
        worldWidth: 1960,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionForestBg,
        backdropNight: SCENE_ASSETS.expeditionForestBg,
        skyTop: "#132238",
        skyBottom: "#2b4563",
        groundTopColor: "#dbeafe",
        groundMidColor: "#93b4d4",
        groundDeepColor: "#111a2c",
        platformWoodColor: "#3b291d",
        platformSnowColor: "#eff6ff",
        mapOffset: 0,
        brightnessDay: 0.95,
        platforms: [
          { x: 420, y: 420, w: 210 },
          { x: 760, y: 345, w: 210 },
          { x: 1090, y: 415, w: 230 },
          { x: 1430, y: 340, w: 210 },
        ],
        portals: [
          {
            id: "fc1-back-a",
            x: 115,
            y: 530,
            label: "← 返回門外雪林",
            accent: "frost",
            target: { kind: "exit-a" },
          },
          {
            id: "fc1-to-2",
            x: 1840,
            y: 530,
            label: "傳點：雪林三岔前哨 →",
            accent: "violet",
            target: { kind: "map", mapIndex: 1, spawnX: 195 },
          },
        ],
        enemies: [
          { id: "fc1-s1", kind: "slime", x: 520, y: 530, patrolMin: 360, patrolMax: 680 },
          { id: "fc1-c1", kind: "crow", x: 860, y: 265, patrolMin: 680, patrolMax: 1080 },
          { id: "fc1-s2", kind: "slime", x: 1340, y: 530, patrolMin: 1160, patrolMax: 1540 },
          { id: "fc1-c2", kind: "crow", x: 1580, y: 280, patrolMin: 1400, patrolMax: 1750 },
          { id: "fc1-nl1", kind: "lanternWisp", x: 700, y: 310, patrolMin: 520, patrolMax: 900, nightOnly: true },
          { id: "fc1-w1", kind: "wraith", x: 1140, y: 315, patrolMin: 940, patrolMax: 1380, nightOnly: true },
          { id: "fc1-nl2", kind: "lanternWisp", x: 1520, y: 295, patrolMin: 1340, patrolMax: 1720, nightOnly: true },
        ],
      },
      {
        id: "fc-2",
        indexLabel: "區域 2 / 2",
        name: "雪林三岔前哨",
        worldWidth: 2120,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionForestBg,
        backdropNight: SCENE_ASSETS.expeditionForestBg,
        skyTop: "#111b31",
        skyBottom: "#253657",
        groundTopColor: "#dbeafe",
        groundMidColor: "#7ea1c4",
        groundDeepColor: "#0e1726",
        platformWoodColor: "#3b291d",
        platformSnowColor: "#eff6ff",
        mapOffset: 340,
        brightnessDay: 0.84,
        platforms: [
          { x: 380, y: 425, w: 200 },
          { x: 690, y: 345, w: 220 },
          { x: 1030, y: 425, w: 220 },
          { x: 1360, y: 345, w: 220 },
          { x: 1660, y: 430, w: 190 },
        ],
        portals: [
          {
            id: "fc2-back-1",
            x: 115,
            y: 530,
            label: "← 傳點：返回迷霧松林",
            accent: "violet",
            target: { kind: "map", mapIndex: 0, spawnX: 1740 },
          },
          {
            id: "fc2-exit-b",
            x: 1995,
            y: 530,
            label: "★ 出口傳點：抵達雪林三岔路",
            accent: "gold",
            target: { kind: "exit-b" },
          },
        ],
        enemies: [
          { id: "fc2-s1", kind: "slime", x: 470, y: 425, patrolMin: 395, patrolMax: 565 },
          { id: "fc2-nl1", kind: "lanternWisp", x: 560, y: 310, patrolMin: 400, patrolMax: 740, nightOnly: true },
          { id: "fc2-w1", kind: "wraith", x: 790, y: 310, patrolMin: 620, patrolMax: 990, nightOnly: true },
          { id: "fc2-s2", kind: "slime", x: 960, y: 530, patrolMin: 800, patrolMax: 1180 },
          { id: "fc2-c1", kind: "crow", x: 1260, y: 255, patrolMin: 1060, patrolMax: 1520 },
          { id: "fc2-nl2", kind: "lanternWisp", x: 1320, y: 300, patrolMin: 1120, patrolMax: 1520, nightOnly: true },
          { id: "fc2-c2", kind: "crow", x: 1540, y: 285, patrolMin: 1360, patrolMax: 1760 },
          { id: "fc2-w2", kind: "wraith", x: 1740, y: 325, patrolMin: 1540, patrolMax: 1890, nightOnly: true },
        ],
      },
    ],
  },

  // 2. 雪林三岔路 <-> 冬湖
  {
    id: "crossroads-lake",
    title: "冬湖冰岸小徑",
    sceneA: "crossroads",
    sceneALabel: "雪林三岔路",
    sceneB: "lake",
    sceneBLabel: "冬湖",
    spawnFromA: 210,
    spawnFromB: 1840,
    maps: [
      {
        id: "cl-1",
        indexLabel: "區域 1 / 2",
        name: "冰霧林岸",
        worldWidth: 1920,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionLakeBg,
        backdropNight: SCENE_ASSETS.expeditionLakeBg,
        skyTop: "#14293d",
        skyBottom: "#386382",
        groundTopColor: "#e0f2fe",
        groundMidColor: "#7dd3fc",
        groundDeepColor: "#0c2238",
        platformWoodColor: "#2f3e4e",
        platformSnowColor: "#e0f2fe",
        mapOffset: 0,
        brightnessDay: 0.94,
        platforms: [
          { x: 400, y: 425, w: 220 },
          { x: 760, y: 355, w: 220 },
          { x: 1130, y: 420, w: 210 },
          { x: 1460, y: 355, w: 200 },
        ],
        portals: [
          {
            id: "cl1-back-a",
            x: 115,
            y: 530,
            label: "← 返回雪林三岔路",
            accent: "frost",
            target: { kind: "exit-a" },
          },
          {
            id: "cl1-to-2",
            x: 1805,
            y: 530,
            label: "傳點：結冰木棧岸 →",
            accent: "violet",
            target: { kind: "map", mapIndex: 1, spawnX: 195 },
          },
        ],
        enemies: [
          { id: "cl1-s1", kind: "slime", x: 510, y: 530, patrolMin: 360, patrolMax: 690 },
          { id: "cl1-c1", kind: "crow", x: 860, y: 270, patrolMin: 660, patrolMax: 1120 },
          { id: "cl1-nl1", kind: "lanternWisp", x: 780, y: 300, patrolMin: 580, patrolMax: 1000, nightOnly: true },
          { id: "cl1-wm1", kind: "worm", x: 1020, y: 530, patrolMin: 820, patrolMax: 1220, requiresWormUnlock: true },
          { id: "cl1-s2", kind: "slime", x: 1210, y: 420, patrolMin: 1145, patrolMax: 1320 },
          { id: "cl1-w1", kind: "wraith", x: 1340, y: 310, patrolMin: 1140, patrolMax: 1560, nightOnly: true },
          { id: "cl1-c2", kind: "crow", x: 1520, y: 295, patrolMin: 1340, patrolMax: 1700 },
          { id: "cl1-wm2", kind: "worm", x: 1580, y: 530, patrolMin: 1380, patrolMax: 1740, requiresWormUnlock: true },
        ],
      },
      {
        id: "cl-2",
        indexLabel: "區域 2 / 2",
        name: "結冰木棧岸",
        worldWidth: 2040,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionLakeBg,
        backdropNight: SCENE_ASSETS.expeditionLakeBg,
        skyTop: "#0f2238",
        skyBottom: "#2a4f70",
        groundTopColor: "#bae6fd",
        groundMidColor: "#38bdf8",
        groundDeepColor: "#081b2e",
        platformWoodColor: "#3e2f24",
        platformSnowColor: "#e0f2fe",
        mapOffset: 380,
        brightnessDay: 0.88,
        platforms: [
          { x: 370, y: 420, w: 210 },
          { x: 710, y: 345, w: 220 },
          { x: 1060, y: 415, w: 230 },
          { x: 1410, y: 340, w: 210 },
        ],
        portals: [
          {
            id: "cl2-back-1",
            x: 115,
            y: 530,
            label: "← 傳點：返回冰霧林岸",
            accent: "violet",
            target: { kind: "map", mapIndex: 0, spawnX: 1700 },
          },
          {
            id: "cl2-exit-b",
            x: 1925,
            y: 530,
            label: "★ 出口傳點：抵達冬湖",
            accent: "gold",
            target: { kind: "exit-b" },
          },
        ],
        enemies: [
          { id: "cl2-s1", kind: "slime", x: 470, y: 420, patrolMin: 385, patrolMax: 560 },
          { id: "cl2-c1", kind: "crow", x: 820, y: 290, patrolMin: 640, patrolMax: 1040 },
          { id: "cl2-nl1", kind: "lanternWisp", x: 740, y: 310, patrolMin: 560, patrolMax: 940, nightOnly: true },
          { id: "cl2-wm1", kind: "worm", x: 960, y: 530, patrolMin: 760, patrolMax: 1160, requiresWormUnlock: true },
          { id: "cl2-w1", kind: "wraith", x: 1180, y: 285, patrolMin: 980, patrolMax: 1420, nightOnly: true },
          { id: "cl2-s2", kind: "slime", x: 1360, y: 530, patrolMin: 1180, patrolMax: 1540 },
          { id: "cl2-nl2", kind: "lanternWisp", x: 1540, y: 300, patrolMin: 1360, patrolMax: 1720, nightOnly: true },
          { id: "cl2-gw1", kind: "goldenWorm", x: 1680, y: 530, patrolMin: 1480, patrolMax: 1840, requiresWormUnlock: true },
        ],
      },
    ],
  },

  // 3. 雪林三岔路 <-> 無名者之墓
  {
    id: "crossroads-grave",
    title: "幽林墓徑",
    sceneA: "crossroads",
    sceneALabel: "雪林三岔路",
    sceneB: "grave",
    sceneBLabel: "無名者之墓",
    spawnFromA: 210,
    spawnFromB: 1840,
    maps: [
      {
        id: "cg-1",
        indexLabel: "區域 1 / 2",
        name: "枯枝靜寂小徑",
        worldWidth: 1920,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionGraveBg,
        backdropNight: SCENE_ASSETS.expeditionGraveBg,
        skyTop: "#17182b",
        skyBottom: "#343754",
        groundTopColor: "#e2e8f0",
        groundMidColor: "#8b98b8",
        groundDeepColor: "#121324",
        platformWoodColor: "#332833",
        platformSnowColor: "#e2e8f0",
        mapOffset: 0,
        brightnessDay: 0.9,
        platforms: [
          { x: 410, y: 420, w: 200 },
          { x: 750, y: 345, w: 210 },
          { x: 1100, y: 425, w: 220 },
          { x: 1450, y: 350, w: 200 },
        ],
        portals: [
          {
            id: "cg1-back-a",
            x: 115,
            y: 530,
            label: "← 返回雪林三岔路",
            accent: "frost",
            target: { kind: "exit-a" },
          },
          {
            id: "cg1-to-2",
            x: 1805,
            y: 530,
            label: "傳點：無名林間霧地 →",
            accent: "violet",
            target: { kind: "map", mapIndex: 1, spawnX: 195 },
          },
        ],
        enemies: [
          { id: "cg1-l1", kind: "lanternWisp", x: 560, y: 340, patrolMin: 390, patrolMax: 740 },
          { id: "cg1-wm1", kind: "worm", x: 740, y: 530, patrolMin: 560, patrolMax: 940, requiresWormUnlock: true },
          { id: "cg1-i1", kind: "iceSprite", x: 890, y: 295, patrolMin: 720, patrolMax: 1080 },
          { id: "cg1-l2", kind: "lanternWisp", x: 1210, y: 290, patrolMin: 1020, patrolMax: 1460 },
          { id: "cg1-w1", kind: "wraith", x: 1520, y: 320, patrolMin: 1360, patrolMax: 1700, nightOnly: true },
        ],
      },
      {
        id: "cg-2",
        indexLabel: "區域 2 / 2",
        name: "無名林間霧地",
        worldWidth: 2040,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionGraveBg,
        backdropNight: SCENE_ASSETS.expeditionGraveBg,
        skyTop: "#121326",
        skyBottom: "#292c4a",
        groundTopColor: "#cbd5e1",
        groundMidColor: "#6e7fa6",
        groundDeepColor: "#0e1020",
        platformWoodColor: "#2d2333",
        platformSnowColor: "#e2e8f0",
        mapOffset: 360,
        brightnessDay: 0.84,
        platforms: [
          { x: 380, y: 425, w: 210 },
          { x: 720, y: 345, w: 210 },
          { x: 1060, y: 420, w: 220 },
          { x: 1420, y: 345, w: 220 },
        ],
        portals: [
          {
            id: "cg2-back-1",
            x: 115,
            y: 530,
            label: "← 傳點：返回枯枝小徑",
            accent: "violet",
            target: { kind: "map", mapIndex: 0, spawnX: 1700 },
          },
          {
            id: "cg2-exit-b",
            x: 1925,
            y: 530,
            label: "★ 出口傳點：抵達無名者之墓",
            accent: "gold",
            target: { kind: "exit-b" },
          },
        ],
        enemies: [
          { id: "cg2-l1", kind: "lanternWisp", x: 520, y: 330, patrolMin: 360, patrolMax: 720 },
          { id: "cg2-w1", kind: "wraith", x: 840, y: 310, patrolMin: 680, patrolMax: 1040, nightOnly: true },
          { id: "cg2-wm1", kind: "worm", x: 1020, y: 530, patrolMin: 820, patrolMax: 1220, requiresWormUnlock: true },
          { id: "cg2-i1", kind: "iceSprite", x: 1160, y: 290, patrolMin: 980, patrolMax: 1400 },
          { id: "cg2-l2", kind: "lanternWisp", x: 1460, y: 310, patrolMin: 1280, patrolMax: 1640 },
          { id: "cg2-gw1", kind: "goldenWorm", x: 1680, y: 530, patrolMin: 1480, patrolMax: 1840, requiresWormUnlock: true },
          { id: "cg2-w2", kind: "wraith", x: 1690, y: 325, patrolMin: 1520, patrolMax: 1830, nightOnly: true },
        ],
      },
    ],
  },

  // 4. 雪林三岔路 <-> 雪人峽谷
  {
    id: "crossroads-canyon",
    title: "霜霧峽道",
    sceneA: "crossroads",
    sceneALabel: "雪林三岔路",
    sceneB: "canyon",
    sceneBLabel: "雪人峽谷",
    spawnFromA: 210,
    spawnFromB: 1920,
    maps: [
      {
        id: "cc-1",
        indexLabel: "區域 1 / 2",
        name: "雪崖風口",
        worldWidth: 2020,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionCanyonBg,
        backdropNight: SCENE_ASSETS.expeditionCanyonBg,
        skyTop: "#131e33",
        skyBottom: "#314968",
        groundTopColor: "#e2e8f0",
        groundMidColor: "#8ca6c2",
        groundDeepColor: "#0e1726",
        platformWoodColor: "#423a35",
        platformSnowColor: "#f1f5f9",
        mapOffset: 0,
        brightnessDay: 0.92,
        platforms: [
          { x: 390, y: 420, w: 200 },
          { x: 710, y: 340, w: 210 },
          { x: 1050, y: 415, w: 230 },
          { x: 1410, y: 340, w: 210 },
        ],
        portals: [
          {
            id: "cc1-back-a",
            x: 115,
            y: 530,
            label: "← 返回雪林三岔路",
            accent: "frost",
            target: { kind: "exit-a" },
          },
          {
            id: "cc1-to-2",
            x: 1905,
            y: 530,
            label: "傳點：百雪人前哨 →",
            accent: "violet",
            target: { kind: "map", mapIndex: 1, spawnX: 195 },
          },
        ],
        enemies: [
          { id: "cc1-f1", kind: "slime", x: 520, y: 530, patrolMin: 360, patrolMax: 720 },
          { id: "cc1-c1", kind: "crow", x: 820, y: 255, patrolMin: 640, patrolMax: 1060 },
          { id: "cc1-nl1", kind: "lanternWisp", x: 740, y: 310, patrolMin: 560, patrolMax: 940, nightOnly: true },
          { id: "cc1-w1", kind: "wraith", x: 1160, y: 325, patrolMin: 980, patrolMax: 1360, nightOnly: true },
          { id: "cc1-sp1", kind: "spider", x: 1420, y: 530, patrolMin: 1240, patrolMax: 1620, nightOnly: true },
          { id: "cc1-nl2", kind: "lanternWisp", x: 1540, y: 300, patrolMin: 1360, patrolMax: 1740, nightOnly: true },
          { id: "cc1-c2", kind: "crow", x: 1680, y: 270, patrolMin: 1500, patrolMax: 1810 },
        ],
      },
      {
        id: "cc-2",
        indexLabel: "區域 2 / 2",
        name: "百雪人前哨",
        worldWidth: 2140,
        groundY: 530,
        backdropDay: SCENE_ASSETS.expeditionCanyonBg,
        backdropNight: SCENE_ASSETS.expeditionCanyonBg,
        skyTop: "#0e1729",
        skyBottom: "#243754",
        groundTopColor: "#cbd5e1",
        groundMidColor: "#6d88a8",
        groundDeepColor: "#0a111f",
        platformWoodColor: "#3b3533",
        platformSnowColor: "#e2e8f0",
        mapOffset: 380,
        brightnessDay: 0.84,
        platforms: [
          { x: 370, y: 425, w: 200 },
          { x: 690, y: 340, w: 220 },
          { x: 1040, y: 420, w: 220 },
          { x: 1390, y: 340, w: 220 },
          { x: 1710, y: 425, w: 185 },
        ],
        portals: [
          {
            id: "cc2-back-1",
            x: 115,
            y: 530,
            label: "← 傳點：返回雪崖風口",
            accent: "violet",
            target: { kind: "map", mapIndex: 0, spawnX: 1790 },
          },
          {
            id: "cc2-exit-b",
            x: 2025,
            y: 530,
            label: "★ 出口傳點：抵達雪人峽谷",
            accent: "gold",
            target: { kind: "exit-b" },
          },
        ],
        enemies: [
          { id: "cc2-f1", kind: "slime", x: 500, y: 530, patrolMin: 360, patrolMax: 700 },
          { id: "cc2-nl1", kind: "lanternWisp", x: 580, y: 305, patrolMin: 400, patrolMax: 760, nightOnly: true },
          { id: "cc2-w1", kind: "wraith", x: 800, y: 300, patrolMin: 620, patrolMax: 1000, nightOnly: true },
          { id: "cc2-f2", kind: "slime", x: 1140, y: 530, patrolMin: 960, patrolMax: 1340 },
          { id: "cc2-nl2", kind: "lanternWisp", x: 1260, y: 305, patrolMin: 1080, patrolMax: 1460, nightOnly: true },
          { id: "cc2-c1", kind: "crow", x: 1380, y: 250, patrolMin: 1180, patrolMax: 1600 },
          { id: "cc2-f3", kind: "crow", x: 1690, y: 280, patrolMin: 1520, patrolMax: 1890 },
          { id: "cc2-w2", kind: "wraith", x: 1790, y: 320, patrolMin: 1600, patrolMax: 1920, nightOnly: true },
        ],
      },
    ],
  },

  // 5. 雪人峽谷 <-> 永冬祭壇（山洞）
  {
    id: "canyon-cave",
    title: "永冬封印洞道",
    sceneA: "canyon",
    sceneALabel: "雪人峽谷",
    sceneB: "cave",
    sceneBLabel: "永冬祭壇",
    spawnFromA: 210,
    spawnFromB: 1920,
    maps: [
      {
        id: "cv-1",
        indexLabel: "區域 1 / 2",
        name: "符文冰窟前廊",
        worldWidth: 2020,
        groundY: 530,
        backdropDay: SCENE_ASSETS.cave,
        backdropNight: SCENE_ASSETS.caveShattered,
        skyTop: "#140b18",
        skyBottom: "#2a1630",
        groundTopColor: "#cbd5e1",
        groundMidColor: "#5c4d6b",
        groundDeepColor: "#100814",
        platformWoodColor: "#3d2228",
        platformSnowColor: "#d8b4fe",
        mapOffset: 0,
        brightnessDay: 0.78,
        platforms: [
          { x: 400, y: 420, w: 200 },
          { x: 730, y: 340, w: 210 },
          { x: 1080, y: 420, w: 220 },
          { x: 1430, y: 340, w: 210 },
        ],
        portals: [
          {
            id: "cv1-back-a",
            x: 115,
            y: 530,
            label: "← 返回雪人峽谷",
            accent: "frost",
            target: { kind: "exit-a" },
          },
          {
            id: "cv1-to-2",
            x: 1905,
            y: 530,
            label: "傳點：深淵菌絲迴廊 →",
            accent: "violet",
            target: { kind: "map", mapIndex: 1, spawnX: 195 },
          },
        ],
        enemies: [
          { id: "cv1-b1", kind: "crystalBat", x: 540, y: 310, patrolMin: 380, patrolMax: 740 },
          { id: "cv1-wc1", kind: "woodClaw", x: 860, y: 530, patrolMin: 700, patrolMax: 1060 },
          { id: "cv1-b2", kind: "crystalBat", x: 1180, y: 255, patrolMin: 1000, patrolMax: 1420 },
          { id: "cv1-sp1", kind: "spider", x: 1520, y: 530, patrolMin: 1360, patrolMax: 1680 },
          { id: "cv1-w1", kind: "wraith", x: 1700, y: 330, patrolMin: 1520, patrolMax: 1820, nightOnly: true },
        ],
      },
      {
        id: "cv-2",
        indexLabel: "區域 2 / 2",
        name: "深淵菌絲迴廊",
        worldWidth: 2140,
        groundY: 530,
        backdropDay: SCENE_ASSETS.caveShattered,
        backdropNight: SCENE_ASSETS.caveShattered,
        skyTop: "#180812",
        skyBottom: "#361224",
        groundTopColor: "#e9d5ff",
        groundMidColor: "#7c3f58",
        groundDeepColor: "#12060c",
        platformWoodColor: "#451a24",
        platformSnowColor: "#fca5a5",
        mapOffset: 340,
        brightnessDay: 0.72,
        platforms: [
          { x: 380, y: 425, w: 200 },
          { x: 700, y: 340, w: 220 },
          { x: 1050, y: 420, w: 220 },
          { x: 1400, y: 340, w: 220 },
          { x: 1710, y: 425, w: 190 },
        ],
        portals: [
          {
            id: "cv2-back-1",
            x: 115,
            y: 530,
            label: "← 傳點：返回符文冰窟",
            accent: "violet",
            target: { kind: "map", mapIndex: 0, spawnX: 1790 },
          },
          {
            id: "cv2-exit-b",
            x: 2025,
            y: 530,
            label: "★ 出口傳點：踏入永冬祭壇",
            accent: "gold",
            target: { kind: "exit-b" },
          },
        ],
        enemies: [
          { id: "cv2-b1", kind: "crystalBat", x: 470, y: 295, patrolMin: 360, patrolMax: 620 },
          { id: "cv2-w1", kind: "wraith", x: 820, y: 300, patrolMin: 640, patrolMax: 1020, nightOnly: true },
          { id: "cv2-wc1", kind: "woodClaw", x: 1140, y: 530, patrolMin: 960, patrolMax: 1340 },
          { id: "cv2-sp1", kind: "spider", x: 1340, y: 530, patrolMin: 1140, patrolMax: 1540 },
          { id: "cv2-b2", kind: "crystalBat", x: 1480, y: 275, patrolMin: 1300, patrolMax: 1680 },
          { id: "cv2-w2", kind: "wraith", x: 1800, y: 320, patrolMin: 1620, patrolMax: 1930, nightOnly: true },
        ],
      },
    ],
  },
];

/**
 * Finds the matching 2D side-scrolling expedition corridor connecting two scenes.
 * Intentionally excludes `hollow <-> forest` (indoor home <-> front door stays instant).
 */
export function findExpeditionRoute(
  from: SceneId,
  to: SceneId,
): { route: ExpeditionRouteConfig; entrySide: "a" | "b" } | null {
  if (from === to) return null;
  if (
    (from === "hollow" && to === "forest") ||
    (from === "forest" && to === "hollow")
  ) {
    return null;
  }

  for (const route of EXPEDITION_ROUTES) {
    if (route.sceneA === from && route.sceneB === to) {
      return { route, entrySide: "a" };
    }
    if (route.sceneB === from && route.sceneA === to) {
      return { route, entrySide: "b" };
    }
  }

  // Handle cross-branch journal shortcuts (e.g. lake -> grave or grave -> lake)
  if (from === "lake" && to === "grave") {
    const graveRoute = EXPEDITION_ROUTES.find((r) => r.id === "crossroads-grave");
    if (graveRoute) return { route: graveRoute, entrySide: "a" };
  }
  if (from === "grave" && to === "lake") {
    const lakeRoute = EXPEDITION_ROUTES.find((r) => r.id === "crossroads-lake");
    if (lakeRoute) return { route: lakeRoute, entrySide: "a" };
  }

  return null;
}

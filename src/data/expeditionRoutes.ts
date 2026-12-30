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
  | { kind: "tavern" }
  | { kind: "map"; mapIndex: number; spawnX: number };

export interface VillageBuildingDef {
  id: string;
  sprite: string;
  x: number;
  y: number;
  height: number;
  flip?: boolean;
}

export interface VillageNpcDef {
  id: string;
  name: string;
  role: string;
  sprite: string;
  x: number;
  y: number;
  facing: 1 | -1;
  isHiddenLore?: boolean;
  isHiddenBossTrigger?: boolean;
  dismissiveLines?: readonly string[];
  postDuelLines?: readonly string[];
  lines: readonly string[];
}

export interface PortalDef {
  id: string;
  x: number;
  y: number;
  label: string;
  accent: "frost" | "gold" | "violet";
  variant?: "village";
  target: PortalTarget;
}

export interface GroundSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ExpeditionMapConfig {
  id: string;
  indexLabel: string;
  name: string;
  worldWidth: number;
  groundY: number;
  groundSegments?: readonly GroundSegment[];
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
  isSafeZone?: boolean;
  buildings?: readonly VillageBuildingDef[];
  npcs?: readonly VillageNpcDef[];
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
  maps: readonly ExpeditionMapConfig[];
}

export function getMapGroundY(
  cfg: Pick<ExpeditionMapConfig, "groundY" | "groundSegments" | "worldWidth">,
  x: number,
): number {
  if (!cfg.groundSegments || cfg.groundSegments.length === 0) {
    return cfg.groundY;
  }
  const clamped = Math.max(0, Math.min(cfg.worldWidth, x));
  for (const seg of cfg.groundSegments) {
    if (clamped >= seg.x1 && clamped <= seg.x2) {
      const t = (clamped - seg.x1) / Math.max(1, seg.x2 - seg.x1);
      return seg.y1 + (seg.y2 - seg.y1) * t;
    }
  }
  return cfg.groundY;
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
        indexLabel: "區域 1 / 7",
        name: "迷霧松林外徑",
        worldWidth: 1960,
        groundY: 530,
        groundSegments: [
          { x1: 0, y1: 530, x2: 360, y2: 530 },
          { x1: 360, y1: 530, x2: 660, y2: 445 },
          { x1: 660, y1: 445, x2: 1020, y2: 445 },
          { x1: 1020, y1: 445, x2: 1320, y2: 530 },
          { x1: 1320, y1: 530, x2: 1960, y2: 530 },
        ],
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
            label: "傳點：前往霜鐘村・村口 →",
            accent: "gold",
            variant: "village",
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
        id: "fc-village-gate",
        indexLabel: "區域 2 / 7",
        name: "霜鐘村・村口（城頭）",
        worldWidth: 1120,
        groundY: 530,
        backdropDay: SCENE_ASSETS.villageGateBg,
        backdropNight: SCENE_ASSETS.villageGateBg,
        skyTop: "#1a2436",
        skyBottom: "#3d4f6a",
        groundTopColor: "#fef3c7",
        groundMidColor: "#b48a64",
        groundDeepColor: "#261a14",
        platformWoodColor: "#4a3020",
        platformSnowColor: "#fef3c7",
        mapOffset: 0,
        brightnessDay: 1.0,
        isSafeZone: true,
        platforms: [],
        portals: [
          {
            id: "fc-vg-back",
            x: 115,
            y: 530,
            label: "← 傳點：返回迷霧松林",
            accent: "frost",
            variant: "village",
            target: { kind: "map", mapIndex: 0, spawnX: 1740 },
          },
          {
            id: "fc-vg-next",
            x: 785,
            y: 530,
            label: "傳點：前往舊市集街 →",
            accent: "gold",
            variant: "village",
            target: { kind: "map", mapIndex: 2, spawnX: 195 },
          },
        ],
        npcs: [
          {
            id: "npc-hunter-baron",
            name: "守門老獵人・巴倫",
            role: "霜鐘村城頭守門人",
            sprite: SCENE_ASSETS.npcVillagerHunter,
            x: 340,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「喔？竟然還有人能穿過迷霧松林來到霜鐘村……快進來烤烤燈火吧。」",
              "「當年村裡鬧饑荒，大夥聽信謠言，親手把那個叫『馬羅』的小男孩趕進暴雪裡……最後拔劍的人，就守在殘鐘祈願所。」",
              "「自從馬許發動永冬儀式失控後，整座村子跟他們的家屬全被拖進了同一場輪迴。」",
              "「白天大夥裝作無事，一到夜晚，未至者的黑影就會撲向城門——這就是我們的報應吧。」",
            ],
            postDuelLines: [
              "「你竟然讓那位穿著灰紫斗篷、佩戴『黎明』的劍士收劍了？連我這把老骨頭都替你捏了把冷汗……」",
              "「告訴你一個全村幾乎都忘了的祕密吧——早在第一場大雪降下的那一年，凱就用空間斬找到走出永冬的路了。」",
              "「我也曾問他為什麼還留在這裡守夜。他望著村口的風雪，只回了我一句話：『我走了，你們怎麼辦？』」",
            ],
          },
        ],
        enemies: [
          { id: "vg-nl1", kind: "lanternWisp", x: 460, y: 310, patrolMin: 240, patrolMax: 680, nightOnly: true },
          { id: "vg-w1", kind: "wraith", x: 760, y: 315, patrolMin: 520, patrolMax: 960, nightOnly: true },
        ],
      },
      {
        id: "fc-village-market",
        indexLabel: "區域 3 / 7",
        name: "霜鐘村・舊市集街",
        worldWidth: 1960,
        groundY: 530,
        backdropDay: SCENE_ASSETS.villageMarketBg,
        backdropNight: SCENE_ASSETS.villageMarketBg,
        skyTop: "#1c2235",
        skyBottom: "#3c4866",
        groundTopColor: "#fef3c7",
        groundMidColor: "#a67f5e",
        groundDeepColor: "#241812",
        platformWoodColor: "#4a3020",
        platformSnowColor: "#fef3c7",
        mapOffset: 120,
        brightnessDay: 0.96,
        isSafeZone: true,
        buildings: [
          { id: "bldg-vm-0", sprite: SCENE_ASSETS.villageBldgLodge, x: 145, y: 530, height: 245, flip: true },
          { id: "bldg-vm-1", sprite: SCENE_ASSETS.villageBldgChalet, x: 390, y: 530, height: 260 },
          { id: "bldg-vm-2", sprite: SCENE_ASSETS.villageBldgHerb, x: 630, y: 530, height: 295 },
          { id: "bldg-vm-3", sprite: SCENE_ASSETS.villageBldgGable, x: 790, y: 530, height: 315 },
          { id: "bldg-vm-4", sprite: SCENE_ASSETS.villageBldgInn, x: 1015, y: 530, height: 275, flip: true },
          { id: "bldg-vm-5", sprite: SCENE_ASSETS.villageBldgSmithy, x: 1320, y: 530, height: 260 },
          { id: "bldg-vm-6", sprite: SCENE_ASSETS.villageBldgCottage, x: 1585, y: 530, height: 265, flip: true },
          { id: "bldg-vm-7", sprite: SCENE_ASSETS.villageBldgLodge, x: 1845, y: 530, height: 245 },
        ],
        platforms: [],
        portals: [
          {
            id: "fc-vm-back",
            x: 115,
            y: 530,
            label: "← 傳點：返回村口（城頭）",
            accent: "frost",
            variant: "village",
            target: { kind: "map", mapIndex: 1, spawnX: 785 },
          },
          {
            id: "fc-vm-next",
            x: 1840,
            y: 530,
            label: "傳點：前往鐘樓廣場（村中） →",
            accent: "gold",
            variant: "village",
            target: { kind: "map", mapIndex: 3, spawnX: 195 },
          },
          {
            id: "fc-vm-tavern",
            x: 1030,
            y: 530,
            label: "🍺 進入：霜鐘酒館（爐邊牌室）",
            accent: "gold",
            variant: "village",
            target: { kind: "tavern" },
          },
        ],
        npcs: [
          {
            id: "npc-postman-wayne",
            name: "雪村郵差・韋恩",
            role: "霜鐘村郵遞員",
            sprite: SCENE_ASSETS.npcVillagerPostman,
            x: 470,
            y: 530,
            facing: 1,
            isHiddenLore: true,
            lines: [
              "「這封蓋著火漆的信……是馬許在儀式失控前託我寄給馬羅的，信封上寫著『等雪停了就一起回家』。」",
              "「可那天過後村子就被封死了，郵袋裡的信一封也送不出去，只能在市集裡一日又一日地抱著它。」",
            ],
          },
          {
            id: "npc-peddler-gray",
            name: "舊市集商販・格雷",
            role: "市集帳房",
            sprite: SCENE_ASSETS.npcVillagerPeddler,
            x: 780,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「咳咳……別看這帳本了，每一頁的日期都凍死在儀式發動的那一晚。」",
              "「我還記得馬羅來求我借半塊炭火的模樣……我嫌他晦氣，用木棍把門閂死，連鐵匠鋪也配合著鍛造鐵鍊封住山路。」",
              "「結果儀式把所有傷害過他們、甚至只是旁觀的家人全鎖進這座雪鎮。每晚聽見未至者在屋簷外刮門，我都懷疑那是我們自己造的孽……」",
            ],
          },
          {
            id: "npc-warrior-gar",
            name: "落魄戰士・加爾",
            role: "斷劍傭兵",
            sprite: SCENE_ASSETS.npcVillagerBrokenblade,
            x: 1440,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「別盯著這把斷劍看……它是在祈願所的鐘聲碎裂那一刻被斬斷的。」",
              "「當年長老們哭求前來庇護村子的那位兜帽劍士對馬羅下死手時，我明明就在旁邊，卻連拔劍阻止的勇氣都沒有。」",
              "「他現在還站在前方的殘鐘祈願所裡……若你敢靠近他，千萬別輕敵。」",
            ],
          },
        ],
        enemies: [],
      },
      {
        id: "fc-village-center",
        indexLabel: "區域 4 / 7",
        name: "霜鐘村・鐘樓廣場（村中）",
        worldWidth: 1960,
        groundY: 530,
        backdropDay: SCENE_ASSETS.villageCenterBg,
        backdropNight: SCENE_ASSETS.villageCenterBg,
        skyTop: "#1f2739",
        skyBottom: "#44526e",
        groundTopColor: "#fef3c7",
        groundMidColor: "#a88468",
        groundDeepColor: "#241914",
        platformWoodColor: "#4a3020",
        platformSnowColor: "#fef3c7",
        mapOffset: 180,
        brightnessDay: 1.0,
        isSafeZone: true,
        buildings: [
          { id: "bldg-vc-0", sprite: SCENE_ASSETS.villageBldgCottage, x: 145, y: 530, height: 255, flip: true },
          { id: "bldg-vc-1", sprite: SCENE_ASSETS.villageBldgDuplex, x: 405, y: 530, height: 250 },
          { id: "bldg-vc-2", sprite: SCENE_ASSETS.villageBldgBakery, x: 690, y: 530, height: 290 },
          { id: "bldg-vc-3", sprite: SCENE_ASSETS.villageBldgTownhall, x: 945, y: 530, height: 335 },
          { id: "bldg-vc-4", sprite: SCENE_ASSETS.villageBldgRoundtower, x: 1200, y: 530, height: 300 },
          { id: "bldg-vc-5", sprite: SCENE_ASSETS.villageBldgManor, x: 1470, y: 530, height: 285 },
          { id: "bldg-vc-6", sprite: SCENE_ASSETS.villageBldgCottage, x: 1720, y: 530, height: 260 },
          { id: "bldg-vc-7", sprite: SCENE_ASSETS.villageBldgChalet, x: 1925, y: 530, height: 250, flip: true },
        ],
        platforms: [],
        portals: [
          {
            id: "fc-vc-back",
            x: 115,
            y: 530,
            label: "← 傳點：返回舊市集街",
            accent: "frost",
            variant: "village",
            target: { kind: "map", mapIndex: 2, spawnX: 1740 },
          },
          {
            id: "fc-vc-next",
            x: 1840,
            y: 530,
            label: "傳點：前往殘鐘祈願所 →",
            accent: "gold",
            variant: "village",
            target: { kind: "map", mapIndex: 4, spawnX: 195 },
          },
        ],
        npcs: [
          {
            id: "npc-healer-lena",
            name: "雪村女療師・蕾娜",
            role: "草藥療癒師",
            sprite: SCENE_ASSETS.npcVillagerHealer,
            x: 380,
            y: 530,
            facing: 1,
            isHiddenLore: true,
            lines: [
              "「我提著藥箱趕到鐘樓外時，雪已經把小小的腳印全都蓋住了……」",
              "「藥草能治好凍傷，卻治不好整座村子一起背負的愧疚與輪迴。」",
            ],
          },
          {
            id: "npc-grandma-martha",
            name: "麵包店奶奶・瑪莎",
            role: "霜鐘村烘焙屋",
            sprite: SCENE_ASSETS.npcVillagerGrandma,
            x: 720,
            y: 530,
            facing: 1,
            isHiddenLore: true,
            lines: [
              "「孩子，你的圍巾都被雪沾濕了……這籃剛出爐的麵包雖然暖不了整片雪林，至少能讓心裡踏實些。」",
              "「其實……當年長老與村公所蓋下驅逐告示的印章、不准任何人接濟馬羅時，我因為害怕被鄰居排擠，只敢在半夜把冷掉的麵包碎屑丟在門外。」",
              "「現在每天黎明我都重烤同一批麵包，卻永遠無法走出這座廣場。如果三岔路西邊的墓碑還有人在哭，請替我向馬羅道個歉吧……」",
            ],
          },
          {
            id: "npc-boy-di",
            name: "冬日男孩・小迪",
            role: "村莊後代",
            sprite: SCENE_ASSETS.npcVillagerBoy,
            x: 1080,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「這隻布兔是我出生以來唯一的玩具……媽媽說，只要我乖乖待在廣場上，冬天總有一天會結束。」",
              "「可是大人們每次經過殘鐘祈願所的時候，為什麼都會望著那位戴兜帽的凱叔叔發抖呢？」",
            ],
            postDuelLines: [
              "「咦？那個總是在暴風雪裡守在村口的凱叔叔，剛剛居然把劍收進劍鞘裡了！」",
              "「如果有一天雪真的融化、外面的花真的開了……我一定要第一個跑去牽著凱叔叔的手！」",
            ],
          },
          {
            id: "npc-girl-ciel",
            name: "旅人少女・希兒",
            role: "鐘樓廣場守望者",
            sprite: SCENE_ASSETS.npcVillagerGirl,
            x: 1460,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「叮鈴、叮鈴……以前凱叔叔單手就能把我抱上肩頭，坐得那麼高，連林子裡的雪都看得見！」",
              "「最近他老說腰疼，鬍子也變得白白的了……可我認識凱叔叔，都已經二十年了吧？這雙右腳補了一小塊紅皮的舊靴子，我卻怎麼也穿不壞、也穿不小。」",
              "「鐘樓的時針停在午夜十二點。只有解除馬許的執念，這座村子才能真正迎來明天。」",
            ],
            postDuelLines: [
              "「叮鈴、叮鈴……凱叔叔昨天收起了『黎明』，還低頭摸了摸我鞋尖這塊紅皮呢。」",
              "「如果春天真的來了，我是不是也能像外面的孩子一樣，慢慢長大呢？」",
            ],
          },
        ],
        enemies: [],
      },
      {
        id: "fc-village-shrine",
        indexLabel: "區域 5 / 7",
        name: "霜鐘村・殘鐘祈願所",
        worldWidth: 1960,
        groundY: 530,
        backdropDay: SCENE_ASSETS.villageShrineBg,
        backdropNight: SCENE_ASSETS.villageShrineBg,
        skyTop: "#141a2c",
        skyBottom: "#2c3856",
        groundTopColor: "#e2e8f0",
        groundMidColor: "#8b7f8e",
        groundDeepColor: "#171422",
        platformWoodColor: "#3b2c3a",
        platformSnowColor: "#f1f5f9",
        mapOffset: 80,
        brightnessDay: 0.92,
        isSafeZone: true,
        platforms: [],
        portals: [
          {
            id: "fc-vs-back",
            x: 115,
            y: 530,
            label: "← 傳點：返回鐘樓廣場（村中）",
            accent: "frost",
            variant: "village",
            target: { kind: "map", mapIndex: 3, spawnX: 1740 },
          },
          {
            id: "fc-vs-next",
            x: 1840,
            y: 530,
            label: "傳點：前往北境城尾（城尾） →",
            accent: "gold",
            variant: "village",
            target: { kind: "map", mapIndex: 5, spawnX: 195 },
          },
        ],
        npcs: [
          {
            id: "npc-gloves-simon",
            name: "含淚的父親・賽門",
            role: "紅手套拾獲者",
            sprite: SCENE_ASSETS.npcVillagerGloves,
            x: 470,
            y: 530,
            facing: 1,
            isHiddenLore: true,
            lines: [
              "「這雙小小紅手套，是我那天早上在裂開的大鐘底下撿到的……上面還留著沒有融化的雪。」",
              "「每次看著它，我就會想起馬羅最後倒下的地方。我們欠那個孩子太多太多了……」",
            ],
          },
          {
            id: "npc-widow-irene",
            name: "祈願所婦人・艾琳",
            role: "受牽連的村民家屬",
            sprite: SCENE_ASSETS.npcVillagerWidow,
            x: 760,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「這口青銅大鐘在儀式崩塌那晚裂成了兩半……祈願所的蠟燭每天都會自己重新點亮，就像我們怎麼也逃不出的這一天。」",
              "「如果你見到馬羅的靈魂，請告訴他……我們真的後悔了。」",
            ],
          },
          {
            id: "boss-silent-swordsman-npc",
            name: "沉默的劍士",
            role: "雪村守護者 · 佩劍「黎明」",
            sprite: SCENE_ASSETS.bossSilentSwordsman,
            x: 1290,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            isHiddenBossTrigger: true,
            dismissiveLines: [
              "「回去吧，旅人。別逼我拔劍。」",
              "「我知道走進雪林的人有多少。我也知道，回來的有幾個。」",
            ],
            lines: [
              "「……原來你連孤花前的事都打聽到了。這件灰紫斗篷與金色圓扣，還有這把『黎明』——沒錯，當年動手的人就是我。」",
              "「年輕時我曾放過一隻向我求饒的魔物，當晚卻因此失去了三十七名戰友。從那天起我發誓，再也不讓任何人因為我的猶豫而死。」",
              "「可我卻沒能聽那孩子把話說完……既然你執意要走進凱到不了的森林，就接下『負罪之劍・凱』這一劍，讓我看看你能不能走過這道雪線。」",
            ],
            postDuelLines: [
              "「……問我第一年斬開村界後，那道裂縫後來合上了嗎？合上了。可從那天起，我就跟外頭的人一樣，一年老一歲。」",
              "「你看，這雙手都長斑了。村裡那孩子，還穿著我二十年前替她補的那雙靴子……起初，我以為這是神明給我的懲罰。」",
              "「後來我才明白，能老去，原來是件這麼幸福的事。至少……我的明天，還會和今天有所不同。只是，我已經沒有多少個明天了。」",
            ],
          },
        ],
        enemies: [],
      },
      {
        id: "fc-village-tail",
        indexLabel: "區域 6 / 7",
        name: "霜鐘村・北境城尾（城尾）",
        worldWidth: 1120,
        groundY: 530,
        backdropDay: SCENE_ASSETS.villageGateBg,
        backdropNight: SCENE_ASSETS.villageGateBg,
        skyTop: "#0e1526",
        skyBottom: "#23304c",
        groundTopColor: "#dbeafe",
        groundMidColor: "#859bb8",
        groundDeepColor: "#111827",
        platformWoodColor: "#3b291d",
        platformSnowColor: "#eff6ff",
        mapOffset: 480,
        brightnessDay: 0.86,
        isSafeZone: true,
        platforms: [],
        portals: [
          {
            id: "fc-vt-back",
            x: 115,
            y: 530,
            label: "← 傳點：返回殘鐘祈願所",
            accent: "frost",
            variant: "village",
            target: { kind: "map", mapIndex: 4, spawnX: 1740 },
          },
          {
            id: "fc-vt-next",
            x: 785,
            y: 530,
            label: "傳點：離開村鎮前往三岔前哨 →",
            accent: "violet",
            variant: "village",
            target: { kind: "map", mapIndex: 6, spawnX: 195 },
          },
        ],
        npcs: [
          {
            id: "npc-watchman-roland",
            name: "城尾守夜人・羅蘭",
            role: "北境柵欄守衛",
            sprite: SCENE_ASSETS.npcVillagerWatchman,
            x: 420,
            y: 530,
            facing: -1,
            isHiddenLore: true,
            lines: [
              "「站住——喔，是你。走出這道城尾柵欄，前面就是通往雪林三岔路的荒野了。」",
              "「這二十年每逢暴雪夜，總能看見祈願所那位灰紫斗篷的劍士在巡守村界、分送糧食。聽老獵人說，他昔日在王國曾被稱為『七曜劍聖』，如今卻寧願把劍尖低垂在這裡。」",
              "「我們這些被捲進儀式的村民已經逃不掉了……但凱到不了的地方，也許只有你有機會走到山洞盡頭，替馬許與馬羅、也替霜鐘村畫下句點。」",
            ],
          },
        ],
        enemies: [
          { id: "vt-nl1", kind: "lanternWisp", x: 460, y: 300, patrolMin: 240, patrolMax: 680, nightOnly: true },
          { id: "vt-w1", kind: "wraith", x: 780, y: 310, patrolMin: 520, patrolMax: 960, nightOnly: true },
        ],
      },
      {
        id: "fc-2",
        indexLabel: "區域 7 / 7",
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
            label: "← 傳點：返回北境城尾（城尾）",
            accent: "gold",
            variant: "village",
            target: { kind: "map", mapIndex: 5, spawnX: 785 },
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
        groundSegments: [
          { x1: 0, y1: 530, x2: 340, y2: 530 },
          { x1: 340, y1: 530, x2: 620, y2: 452 },
          { x1: 620, y1: 452, x2: 920, y2: 452 },
          { x1: 920, y1: 452, x2: 1200, y2: 530 },
          { x1: 1200, y1: 530, x2: 1920, y2: 530 },
        ],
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
        groundSegments: [
          { x1: 0, y1: 530, x2: 340, y2: 530 },
          { x1: 340, y1: 530, x2: 640, y2: 425 },
          { x1: 640, y1: 425, x2: 980, y2: 425 },
          { x1: 980, y1: 425, x2: 1280, y2: 530 },
          { x1: 1280, y1: 530, x2: 2020, y2: 530 },
        ],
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

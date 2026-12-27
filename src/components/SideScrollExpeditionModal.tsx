import { useCallback, useEffect, useRef, useState } from "react";
import {
  AreaRevealOverlay,
  type RevealData,
} from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import {
  type EnemyKind,
  type EnemySpawnDef,
  type ExpeditionRouteConfig,
  type PortalDef,
  type VillageNpcDef,
} from "@/data/expeditionRoutes";
import {
  getTownMainQuestSummary,
  getTownSideQuestSummaries,
  INITIAL_TOWN_QUEST_STATE,
  type TownQuestState,
} from "@/data/townQuests";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import type { PlayerGender, SceneId, TimeOfDay } from "@/types";

interface SideScrollExpeditionModalProps {
  route: ExpeditionRouteConfig;
  entrySide: "a" | "b";
  playerGender: PlayerGender;
  timeOfDay: TimeOfDay;
  unlockedWormDig?: boolean;
  normalWorms?: number;
  goldenWorms?: number;
  canQuickSkip?: boolean;
  forceGoldenBoss?: boolean;
  initialMapIndexOverride?: number | undefined;
  initialSpawnXOverride?: number | undefined;
  autoStartKaiBoss?: boolean | undefined;
  hasVisitedVillage?: boolean;
  townQuestState?: TownQuestState;
  onUpdateTownQuest?: (updater: (prev: TownQuestState) => TownQuestState) => void;
  onEnterVillage?: () => void;
  onGoldenBossResult?: (encountered: boolean) => void;
  onCollectWorm?: (kind: "normal" | "golden") => void;
  onArriveScene: (targetScene: SceneId) => void;
}

const LOGICAL_W = 1120;
const LOGICAL_H = 630;
const GRAVITY = 1580;
const MOVE_SPEED = 310;
const JUMP_VY = -610;
const DOUBLE_JUMP_VY = -540;
const MAX_HP = 5;

type GoldenWormBossAction =
  | "intro_roar"
  | "emerge"
  | "idle"
  | "fireball"
  | "tailwhip"
  | "bite"
  | "headbutt"
  | "dive"
  | "needles"
  | "whirlwind";

type GoldenBossAttack =
  | "fireball"
  | "tailwhip"
  | "bite"
  | "headbutt"
  | "dive"
  | "needles"
  | "whirlwind";

interface ActiveEnemy {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  patrolMin: number;
  patrolMax: number;
  baseY: number;
  phase: number;
  hitFlash: number;
  knockTimer: number;
  hopTimer: number;
  alive: boolean;
  bossAction: GoldenWormBossAction;
  bossActionTimer: number;
  bossActionDuration: number;
  bossDidStrike: boolean;
  bossLastAttack: GoldenBossAttack;
  bossTailX: number;
  bossTailX2: number | null;
  bossDiveTargetX: number;
}

interface EnemyBolt {
  kind: "fireball" | "needle" | "shockwave";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface SlashVfx {
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
  combo: number;
}

interface PlayerBolt {
  x: number;
  y: number;
  vx: number;
  life: number;
  damage: number;
}

interface DamagePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
}

interface HealOrb {
  x: number;
  y: number;
  vy: number;
  life: number;
}

interface DashGhost {
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
}

interface HitRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  starFlash?: boolean;
}

interface LeafMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  life: number;
}

function cutoutCornerBackground(img: HTMLImageElement): HTMLCanvasElement | null {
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
  const bgR = data[0] ?? 255;
  const bgG = data[1] ?? 255;
  const bgB = data[2] ?? 255;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgLike = (idx: number) => {
    const p = idx * 4;
    const r = data[p] ?? 0;
    const g = data[p + 1] ?? 0;
    const b = data[p + 2] ?? 0;
    return Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) <= 75;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx] || !isBgLike(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x += 3) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y += 3) {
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
  return off;
}

function createEnemyInstance(def: EnemySpawnDef): ActiveEnemy {
  const stats: Record<EnemyKind, { w: number; h: number; hp: number; vx: number }> = {
    slime: { w: 58, h: 52, hp: 48, vx: 78 },
    crow: { w: 56, h: 48, hp: 44, vx: 138 },
    iceSprite: { w: 50, h: 64, hp: 54, vx: 92 },
    lanternWisp: { w: 52, h: 66, hp: 58, vx: 82 },
    frostWolf: { w: 68, h: 56, hp: 78, vx: 132 },
    crystalBat: { w: 56, h: 48, hp: 52, vx: 148 },
    spider: { w: 62, h: 50, hp: 66, vx: 136 },
    woodClaw: { w: 64, h: 64, hp: 74, vx: 112 },
    worm: { w: 58, h: 42, hp: 48, vx: 88 },
    goldenWorm: { w: 126, h: 112, hp: 460, vx: 132 },
    wraith: { w: 62, h: 80, hp: 110, vx: 116 },
  };
  const st = stats[def.kind];
  return {
    id: def.id,
    kind: def.kind,
    x: def.x,
    y: def.y,
    vx: st.vx * (Math.random() < 0.5 ? 1 : -1),
    vy: 0,
    w: st.w,
    h: st.h,
    hp: st.hp,
    maxHp: st.hp,
    facing: -1,
    patrolMin: def.patrolMin,
    patrolMax: def.patrolMax,
    baseY: def.y,
    phase: Math.random() * Math.PI * 2,
    hitFlash: 0,
    knockTimer: 0,
    hopTimer: 0.6 + Math.random() * 1.1,
    alive: true,
    bossAction: def.kind === "goldenWorm" ? "intro_roar" : "idle",
    bossActionTimer: 0,
    bossActionDuration: 1.5,
    bossDidStrike: false,
    bossLastAttack: "bite",
    bossTailX: def.x,
    bossTailX2: null,
    bossDiveTargetX: def.x,
  };
}

export function SideScrollExpeditionModal({
  route,
  entrySide,
  playerGender,
  timeOfDay,
  unlockedWormDig = false,
  normalWorms = 0,
  goldenWorms = 0,
  canQuickSkip = true,
  forceGoldenBoss = false,
  initialMapIndexOverride,
  initialSpawnXOverride,
  autoStartKaiBoss = false,
  hasVisitedVillage = false,
  townQuestState = INITIAL_TOWN_QUEST_STATE,
  onUpdateTownQuest,
  onEnterVillage,
  onGoldenBossResult,
  onCollectWorm,
  onArriveScene,
}: SideScrollExpeditionModalProps) {
  const initialMapIndex =
    initialMapIndexOverride ?? (entrySide === "b" ? route.maps.length - 1 : 0);
  const initialSpawnX =
    initialSpawnXOverride ??
    (entrySide === "b" ? route.spawnFromB : route.spawnFromA);
  const initialMap = route.maps[initialMapIndex]!;
  const initialBanner =
    entrySide === "b"
      ? `${initialMap.indexLabel} · ${initialMap.name} — 往左穿過傳點前往「${route.sceneALabel}」！`
      : `${initialMap.indexLabel} · ${initialMap.name} — 擊退阻路魔物並穿過右側傳點前往「${route.sceneBLabel}」！`;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mapIndex, setMapIndex] = useState<number>(initialMapIndex);
  const [spawnX, setSpawnX] = useState<number>(initialSpawnX);
  const [mapVersion, setMapVersion] = useState(0);
  const [warping, setWarping] = useState(false);
  const [hp, setHp] = useState(MAX_HP);
  const [killsTotal, setKillsTotal] = useState(0);
  const [nearbyPortal, setNearbyPortal] = useState<PortalDef | null>(null);
  const [nearbyNpc, setNearbyNpc] = useState<VillageNpcDef | null>(null);
  const [activeNpcDialog, setActiveNpcDialog] = useState<{
    npc: VillageNpcDef;
    lineIndex: number;
  } | null>(null);
  const activeNpcDialogRef = useRef(activeNpcDialog);
  activeNpcDialogRef.current = activeNpcDialog;
  const talkedSimonRef = useRef(townQuestState.talkedSimon);
  talkedSimonRef.current = townQuestState.talkedSimon;
  const autoStartKaiRef = useRef(autoStartKaiBoss);
  const [bannerText, setBannerText] = useState<string>(initialBanner);
  const [minimapState, setMinimapState] = useState<{
    playerPct: number;
    enemyPcts: number[];
    exploredMinPct: number;
    exploredMaxPct: number;
  }>({
    playerPct: entrySide === "b" ? 90 : 10,
    enemyPcts: [],
    exploredMinPct: entrySide === "b" ? 78 : 0,
    exploredMaxPct: entrySide === "b" ? 100 : 22,
  });
  const [mapReveal, setMapReveal] = useState<RevealData | null>(() => ({
    id: Date.now(),
    variant: "area",
    eyebrow: route.title,
    title: initialMap.name,
    subtitle: `${initialMap.indexLabel} · ${route.sceneALabel} ⇄ ${route.sceneBLabel}`,
  }));
  const [bossHud, setBossHud] = useState<{
    hp: number;
    maxHp: number;
    skillLabel: string;
    filling?: boolean;
  } | null>(null);
  const [silentBossDefeated, setSilentBossDefeated] = useState(
    Boolean(townQuestState.swordsmanDueled),
  );
  const [questPanelOpen, setQuestPanelOpen] = useState(true);
  const silentBossDefeatedRef = useRef(silentBossDefeated);
  silentBossDefeatedRef.current = silentBossDefeated;
  const onUpdateTownQuestRef = useRef(onUpdateTownQuest);
  onUpdateTownQuestRef.current = onUpdateTownQuest;
  const startNpcConversation = useCallback((npc: VillageNpcDef) => {
    audioEngine.playWoodTap();
    setActiveNpcDialog({ npc, lineIndex: 0 });
    onUpdateTownQuestRef.current?.((prev) => {
      if (npc.id === "npc-hunter-baron" && !prev.talkedBaron) {
        return { ...prev, talkedBaron: true };
      }
      if (
        (npc.id === "npc-peddler-gray" || npc.id === "npc-warrior-gar") &&
        !prev.talkedMarketWitness
      ) {
        return { ...prev, talkedMarketWitness: true };
      }
      if (
        (npc.id === "npc-grandma-martha" || npc.id === "npc-girl-ciel") &&
        !prev.talkedSquareWitness
      ) {
        return { ...prev, talkedSquareWitness: true };
      }
      if (npc.id === "npc-gloves-simon" && !prev.talkedSimon) {
        return { ...prev, talkedSimon: true };
      }
      if (npc.id === "npc-postman-wayne" && !prev.talkedPostman) {
        return { ...prev, talkedPostman: true };
      }
      if (
        npc.id === "npc-healer-lena" &&
        prev.talkedPostman &&
        !prev.talkedHealerAfterPostman
      ) {
        return { ...prev, talkedHealerAfterPostman: true };
      }
      if (
        npc.id === "npc-boy-di" &&
        prev.talkedPostman &&
        !prev.talkedBoyAfterPostman
      ) {
        return { ...prev, talkedBoyAfterPostman: true };
      }
      return prev;
    });
  }, []);
  const startNpcConversationRef = useRef(startNpcConversation);
  startNpcConversationRef.current = startNpcConversation;
  const startSilentBossRef = useRef<(() => void) | null>(null);
  const [silentBossHud, setSilentBossHud] = useState<{
    hp: number;
    maxHp: number;
    skillLabel: string;
  } | null>(null);
  const [bossIntroLetterbox, setBossIntroLetterbox] = useState(false);
  const [bossIntroDialogue, setBossIntroDialogue] = useState<string | null>(null);
  const [bossScreenQuake, setBossScreenQuake] = useState(false);
  const [bossTitleReveal, setBossTitleReveal] = useState<RevealData | null>(null);

  const defeatedIdsRef = useRef<Set<string>>(new Set());
  const hpRef = useRef(MAX_HP);
  const warpingRef = useRef(false);
  const warpTimerRef = useRef<number | null>(null);
  const exploredRef = useRef<{ minPct: number; maxPct: number }>({
    minPct: entrySide === "b" ? 78 : 0,
    maxPct: entrySide === "b" ? 100 : 22,
  });

  const onArriveRef = useRef(onArriveScene);
  onArriveRef.current = onArriveScene;
  const onCollectWormRef = useRef(onCollectWorm);
  onCollectWormRef.current = onCollectWorm;
  const onEnterVillageRef = useRef(onEnterVillage);
  onEnterVillageRef.current = onEnterVillage;
  const hasVisitedVillageRef = useRef(hasVisitedVillage);
  hasVisitedVillageRef.current = hasVisitedVillage;
  const timeOfDayRef = useRef(timeOfDay);
  timeOfDayRef.current = timeOfDay;

  useEffect(() => {
    return () => {
      if (warpTimerRef.current !== null) {
        window.clearTimeout(warpTimerRef.current);
      }
    };
  }, []);

  const triggerPortal = useCallback(
    (portal: PortalDef) => {
      if (warpingRef.current) return;
      warpingRef.current = true;
      setWarping(true);
      audioEngine.playFindChime(3);

      const tgt = portal.target;
      if (warpTimerRef.current !== null) {
        window.clearTimeout(warpTimerRef.current);
      }
      warpTimerRef.current = window.setTimeout(() => {
        warpTimerRef.current = null;
        if (tgt.kind === "exit-a") {
          if (entrySide === "b") audioEngine.playCompleteFanfare();
          onArriveRef.current(route.sceneA);
          return;
        }
        if (tgt.kind === "exit-b") {
          if (entrySide === "a") audioEngine.playCompleteFanfare();
          onArriveRef.current(route.sceneB);
          return;
        }
        const nextCfg = route.maps[tgt.mapIndex];
        if (!nextCfg) return;
        exploredRef.current =
          tgt.spawnX > nextCfg.worldWidth / 2
            ? { minPct: 78, maxPct: 100 }
            : { minPct: 0, maxPct: 22 };
        setMapIndex(tgt.mapIndex);
        setSpawnX(tgt.spawnX);
        setNearbyPortal(null);
        setNearbyNpc(null);
        setActiveNpcDialog(null);
        setSilentBossHud(null);
        setBannerText(
          nextCfg.isSafeZone
            ? timeOfDayRef.current === "night"
              ? `${nextCfg.indexLabel} · ${nextCfg.name} — 🌙 夜晚降臨：未至者遊魂正侵擾村鎮，擊退遊魂守護村民！`
              : `${nextCfg.indexLabel} · ${nextCfg.name}（白晝安全區）— 沿著村鎮街道與村民交談，發掘隱藏的輪迴真相`
            : `${nextCfg.indexLabel} · ${nextCfg.name}`,
        );
        setMapReveal({
          id: Date.now() + Math.random(),
          variant: "area",
          eyebrow: route.title,
          title: nextCfg.name,
          subtitle: `${nextCfg.indexLabel} · ${route.sceneALabel} ⇄ ${route.sceneBLabel}`,
        });
        warpingRef.current = false;
        setWarping(false);
      }, 320);
    },
    [entrySide, route],
  );

  const triggerPortalRef = useRef(triggerPortal);
  triggerPortalRef.current = triggerPortal;

  const mapConfig = route.maps[mapIndex] ?? route.maps[0]!;
  const goldenBossRolledRef = useRef<boolean>(
    forceGoldenBoss || Math.random() < 0.18,
  );
  const reportedBossRef = useRef(false);
  const virtualActionRef = useRef<{
    left: boolean;
    right: boolean;
    jump: () => void;
    attack: () => void;
    dash: () => void;
  }>({
    left: false,
    right: false,
    jump: () => {},
    attack: () => {},
    dash: () => {},
  });

  useEffect(() => {
    if (
      !reportedBossRef.current &&
      unlockedWormDig &&
      (route.id === "crossroads-lake" || route.id === "crossroads-grave")
    ) {
      reportedBossRef.current = true;
      onGoldenBossResult?.(goldenBossRolledRef.current);
    }
  }, [onGoldenBossResult, route.id, unlockedWormDig]);
  const isNightMode = timeOfDay === "night";
  const isEnemyEligible = (e: EnemySpawnDef) =>
    (isNightMode
      ? route.id === "canyon-cave" ||
        e.kind === "wraith" ||
        e.kind === "lanternWisp" ||
        e.kind === "spider" ||
        e.kind === "crystalBat" ||
        e.kind === "woodClaw"
      : !e.nightOnly) &&
    (!e.requiresWormUnlock || unlockedWormDig) &&
    (e.kind !== "goldenWorm" || goldenBossRolledRef.current);
  const totalExpeditionMonsters = route.maps.reduce(
    (sum, m) => sum + m.enemies.filter(isEnemyEligible).length,
    0,
  );

  const handleRestartExpedition = () => {
    audioEngine.playWoodTap();
    warpingRef.current = false;
    setWarping(false);
    goldenBossRolledRef.current = Math.random() < 0.18;
    defeatedIdsRef.current.clear();
    hpRef.current = MAX_HP;
    setHp(MAX_HP);
    setKillsTotal(0);
    setMapIndex(initialMapIndex);
    setSpawnX(initialSpawnX);
    setBannerText(`${initialMap.indexLabel} · ${initialMap.name} — 重新出發！`);
    setMapVersion((v) => v + 1);
    canvasRef.current?.focus();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;
    warpingRef.current = false;
    setWarping(false);
    canvas.focus({ preventScroll: true });

    const rawCfg = route.maps[mapIndex] ?? route.maps[0]!;
    if (rawCfg.isSafeZone) {
      hasVisitedVillageRef.current = true;
      onEnterVillageRef.current?.();
    }
    const goldenBossDef =
      unlockedWormDig && goldenBossRolledRef.current
        ? rawCfg.enemies.find(
            (def) =>
              def.kind === "goldenWorm" && !defeatedIdsRef.current.has(def.id),
          )
        : undefined;
    const isGoldenBossArena = Boolean(goldenBossDef);

    const cfg = isGoldenBossArena && goldenBossDef
      ? {
          ...rawCfg,
          name: "黃金巨蟲巢穴",
          worldWidth: 1360,
          platforms: [
            { x: 230, y: 425, w: 210 },
            { x: 560, y: 295, w: 240 },
            { x: 920, y: 425, w: 210 },
          ],
          portals: rawCfg.portals.map((p, idx) => ({
            ...p,
            x: idx === 0 ? 105 : 1255,
          })),
          enemies: [
            {
              ...goldenBossDef,
              x: 680,
              patrolMin: 210,
              patrolMax: 1150,
            },
          ],
        }
      : rawCfg;

    const effectiveSpawnX = isGoldenBossArena
      ? spawnX > rawCfg.worldWidth / 2
        ? 1120
        : 240
      : spawnX;

    let prevIsNight = timeOfDayRef.current === "night";

    const bgDayImg = new Image();
    bgDayImg.src = cfg.backdropDay;
    const bgNightImg =
      cfg.backdropNight === cfg.backdropDay ? bgDayImg : new Image();
    if (bgNightImg !== bgDayImg) {
      bgNightImg.src = cfg.backdropNight;
    }

    const npcImages = new Map<string, HTMLImageElement>();
    for (const npc of cfg.npcs ?? []) {
      const ni = new Image();
      ni.src = npc.sprite;
      npcImages.set(npc.id, ni);
    }

    const buildingImages = new Map<string, HTMLImageElement>();
    for (const bldg of cfg.buildings ?? []) {
      const bi = new Image();
      bi.src = bldg.sprite;
      buildingImages.set(bldg.id, bi);
    }

    const imgPlayer = new Image();
    imgPlayer.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerSpriteGirl
        : SCENE_ASSETS.playerSpriteBoy;
    let playerCutout: HTMLCanvasElement | null = null;
    if (imgPlayer.complete && imgPlayer.naturalWidth > 0) {
      playerCutout = cutoutCornerBackground(imgPlayer);
    } else {
      imgPlayer.onload = () => {
        playerCutout = cutoutCornerBackground(imgPlayer);
      };
    }

    const imgAttack = new Image();
    imgAttack.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlAttack
        : SCENE_ASSETS.playerBoyAttack;

    const imgWalk = new Image();
    imgWalk.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlWalk
        : SCENE_ASSETS.playerBoyWalk;

    const imgJump = new Image();
    imgJump.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlWalk
        : SCENE_ASSETS.playerBoyJump;

    const imgPortalSheet = new Image();
    imgPortalSheet.src = SCENE_ASSETS.expeditionPortalSheet;
    const imgVillagePortal = new Image();
    imgVillagePortal.src = SCENE_ASSETS.villagePortalGate;

    const imgIceFloor = new Image();
    imgIceFloor.src = SCENE_ASSETS.bossIceFloor;

    const imgGoldenFloor = new Image();
    imgGoldenFloor.src = SCENE_ASSETS.goldenWormFloor;
    const imgVillageFloor = new Image();
    imgVillageFloor.src = SCENE_ASSETS.villageStreetFloor;

    const imgEarthworm = new Image();
    imgEarthworm.src = SCENE_ASSETS.earthworm;
    let earthwormCutout: HTMLCanvasElement | null = null;
    if (imgEarthworm.complete && imgEarthworm.naturalWidth > 0) {
      earthwormCutout = cutoutCornerBackground(imgEarthworm);
    } else {
      imgEarthworm.onload = () => {
        earthwormCutout = cutoutCornerBackground(imgEarthworm);
      };
    }

    const imgGoldenWorm = new Image();
    imgGoldenWorm.src = SCENE_ASSETS.goldenEarthworm;

    const imgGoldenEmerge = new Image();
    imgGoldenEmerge.src = SCENE_ASSETS.goldenWormEmergeSheet;
    const imgGoldenRoar = new Image();
    imgGoldenRoar.src = SCENE_ASSETS.goldenWormRoarSheet;
    const imgGoldenIdle = new Image();
    imgGoldenIdle.src = SCENE_ASSETS.goldenWormIdleSheet;
    const imgGoldenFireball = new Image();
    imgGoldenFireball.src = SCENE_ASSETS.goldenWormFireballSheet;
    const imgGoldenTailwhip = new Image();
    imgGoldenTailwhip.src = SCENE_ASSETS.goldenWormTailwhipSheet;
    const imgGoldenBite = new Image();
    imgGoldenBite.src = SCENE_ASSETS.goldenWormBiteSheet;
    const imgGoldenHeadbutt = new Image();
    imgGoldenHeadbutt.src = SCENE_ASSETS.goldenWormHeadbuttSheet;
    const imgGoldenDive = new Image();
    imgGoldenDive.src = SCENE_ASSETS.goldenWormDiveSheet;
    const imgGoldenNeedles = new Image();
    imgGoldenNeedles.src = SCENE_ASSETS.goldenWormNeedlesSheet;
    const imgGoldenWhirlwind = new Image();
    imgGoldenWhirlwind.src = SCENE_ASSETS.goldenWormWhirlwindSheet;
    const imgSilentBoss = new Image();
    imgSilentBoss.src = SCENE_ASSETS.bossSilentSwordsman;
    const imgSwordIdle = new Image();
    imgSwordIdle.src = SCENE_ASSETS.bossSwordIdleSheet;
    const imgSwordWalk = new Image();
    imgSwordWalk.src = SCENE_ASSETS.bossSwordWalkSheet;
    const imgSwordRun = new Image();
    imgSwordRun.src = SCENE_ASSETS.bossSwordRunSheet;
    const imgSwordThrust = new Image();
    imgSwordThrust.src = SCENE_ASSETS.bossSwordThrustSheet;
    const imgSwordCleave = new Image();
    imgSwordCleave.src = SCENE_ASSETS.bossSwordCleaveSheet;
    const imgSwordSweep = new Image();
    imgSwordSweep.src = SCENE_ASSETS.bossSwordSweepSheet;
    const imgSwordFrostquake = new Image();
    imgSwordFrostquake.src = SCENE_ASSETS.bossSwordFrostquakeSheet;
    const imgSwordCrescent = new Image();
    imgSwordCrescent.src = SCENE_ASSETS.bossSwordCrescentSheet;
    const imgSwordLightning = new Image();
    imgSwordLightning.src = SCENE_ASSETS.bossSwordLightningSheet;
    const imgSwordUltimate = new Image();
    imgSwordUltimate.src = SCENE_ASSETS.bossSwordUltimateSheet;
    const imgFxIceComet = new Image();
    imgFxIceComet.src = SCENE_ASSETS.fxIceCometOrbSheet;
    const imgFxIceSpike = new Image();
    imgFxIceSpike.src = SCENE_ASSETS.fxIceSpikeSheet;
    const imgFxKaiCrescent = new Image();
    imgFxKaiCrescent.src = SCENE_ASSETS.fxKaiCrescentSlash;
    const imgFxKaiFlying = new Image();
    imgFxKaiFlying.src = SCENE_ASSETS.fxKaiFlyingSlash;
    const imgFxKaiSoulOrb = new Image();
    imgFxKaiSoulOrb.src = SCENE_ASSETS.fxKaiSoulOrb;
    const imgFxGoldStarburst = new Image();
    imgFxGoldStarburst.src = SCENE_ASSETS.fxGoldFrostStarburstSheet;
    const imgFxGoldFirework = new Image();
    imgFxGoldFirework.src = SCENE_ASSETS.fxGoldFireworkBurstSheet;

    const imgMobCaterpillar = new Image();
    imgMobCaterpillar.src = SCENE_ASSETS.mobCaterpillarSheet;
    const imgMobIceMoth = new Image();
    imgMobIceMoth.src = SCENE_ASSETS.mobIceMothSheet;
    const imgMobCrystalBeetle = new Image();
    imgMobCrystalBeetle.src = SCENE_ASSETS.mobCrystalBeetleSheet;
    const imgMobGhostLantern = new Image();
    imgMobGhostLantern.src = SCENE_ASSETS.mobGhostLanternSheet;
    const imgMobBoneBat = new Image();
    imgMobBoneBat.src = SCENE_ASSETS.mobBoneBatSheet;
    const imgMobSpider = new Image();
    imgMobSpider.src = SCENE_ASSETS.mobMushroomSpiderSheet;
    const imgMobWoodClaw = new Image();
    imgMobWoodClaw.src = SCENE_ASSETS.mobWoodClawSheet;
    const imgMobBlueCandle = new Image();
    imgMobBlueCandle.src = SCENE_ASSETS.mobBlueCandleSheet;

    // Deterministic ground decor rocks, roots, tufts & icicles along worldWidth
    const groundDecor = Array.from(
      { length: Math.ceil(cfg.worldWidth / 72) },
      (_, idx) => {
        const seed = Math.sin((idx + 1) * 127.1 + cfg.mapOffset * 0.13) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const seed2 = Math.sin((idx + 1) * 311.7 + 19.3) * 43758.5453;
        const frac2 = seed2 - Math.floor(seed2);
        return {
          x: idx * 72 + frac * 54,
          rockW: 18 + frac2 * 26,
          rockH: 10 + frac * 14,
          rockYOff: 18 + frac2 * 44,
          hasTuft: frac > 0.42,
          tuftH: 8 + frac2 * 10,
          hasCrack: frac2 > 0.58,
        };
      },
    );

    const enemies: ActiveEnemy[] = isGoldenBossArena
      ? cfg.enemies.map(createEnemyInstance)
      : cfg.enemies
          .filter(
            (def) =>
              !defeatedIdsRef.current.has(def.id) &&
              def.kind !== "goldenWorm" &&
              (prevIsNight
                ? route.id === "canyon-cave" ||
                  def.kind === "wraith" ||
                  def.kind === "lanternWisp" ||
                  def.kind === "spider" ||
                  def.kind === "crystalBat" ||
                  def.kind === "woodClaw"
                : !def.nightOnly) &&
              (!def.requiresWormUnlock || unlockedWormDig),
          )
          .map(createEnemyInstance);

    const player = {
      x: effectiveSpawnX,
      y: cfg.groundY,
      vx: 0,
      vy: 0,
      w: 44,
      h: 74,
      facing: (effectiveSpawnX > cfg.worldWidth / 2 ? -1 : 1) as 1 | -1,
      grounded: true,
      coyoteTimer: 0,
      jumpBuffer: 0,
      airJumpsLeft: 1,
      walkPhase: 0,
      stepDist: 0,
      invuln: 0.4,
      attackCooldown: 0,
      attackAnimTimer: 0,
      comboStep: 0,
      comboResetTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1 as 1 | -1,
      landSquash: 0,
      jumpStretch: 0,
      doubleJumpSpin: 0,
    };

    let cameraX = Math.max(
      0,
      Math.min(cfg.worldWidth - LOGICAL_W, player.x - LOGICAL_W / 2),
    );
    let shakeTime = 0;
    let shakeAmp = 0;
    let hitstopTimer = 0;
    let beetleSummonTimer = 6.0;
    let beetleSeq = 0;

    // 4-stage classic 2D Boss Intro state machine
    let bossIntroStage: "none" | "emerge" | "title" | "hpFill" | "done" =
      isGoldenBossArena ? "emerge" : "none";
    let bossIntroElapsed = 0;
    let lastHpTick = 0;
    let bossCutsceneTargetX: number | null = isGoldenBossArena ? 680 : null;
    if (isGoldenBossArena) {
      setMapReveal(null);
      setBossIntroLetterbox(true);
      setBossIntroDialogue(
        "「……誰敢踩碎這片雪原的寧靜？敢覬覦黃金之軀的旅人，就留在凍土之下吧！」",
      );
      setBossScreenQuake(true);
      setBossTitleReveal(null);
      setBossHud(null);
      setBannerText("⚠ 領域封印！大地正在劇烈震動……");
      shakeTime = 2.1;
      shakeAmp = 11.5;
      audioEngine.playDoorPush();
      audioEngine.playBgm("sento2", { fadeInMs: 650, fadeOutMs: 600 });
    } else {
      setBossIntroLetterbox(false);
      setBossIntroDialogue(null);
      setBossScreenQuake(false);
      setBossTitleReveal(null);
    }

    const keys = new Set<string>();
    const slashes: SlashVfx[] = [];
    const bolts: PlayerBolt[] = [];
    const enemyBolts: EnemyBolt[] = [];
    const popups: DamagePopup[] = [];
    const sparks: Spark[] = [];
    const orbs: HealOrb[] = [];
    const ghosts: DashGhost[] = [];
    const hitRings: HitRing[] = [];
    const leaves: LeafMote[] = [];

    const snowFlakes = Array.from({ length: 78 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      r: 1.2 + Math.random() * 2.2,
      vx: -38 - Math.random() * 35,
      vy: 34 + Math.random() * 44,
    }));

    const triggerShake = (amp: number, dur: number) => {
      shakeAmp = Math.max(shakeAmp, amp);
      shakeTime = Math.max(shakeTime, dur);
    };

    const emitSparks = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i += 1) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 220;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          r: 2 + Math.random() * 2.8,
          color,
          life: 0.28 + Math.random() * 0.25,
        });
      }
    };

    const spawnHitRing = (
      x: number,
      y: number,
      maxR: number,
      color: string,
      maxLife = 0.28,
      starFlash = true,
    ) => {
      hitRings.push({ x, y, r: 8, maxR, color, life: maxLife, maxLife, starFlash });
    };

    const damageEnemy = (
      en: ActiveEnemy,
      dmg: number,
      isCrit: boolean,
      dir: number,
    ) => {
      if (!en.alive) return;
      en.hp -= dmg;
      en.hitFlash = 0.14;
      en.knockTimer = 0.16;
      en.vx =
        dir *
        (en.kind === "wraith" || en.kind === "goldenWorm" ? 120 : 210);
      if (
        en.kind === "slime" ||
        en.kind === "frostWolf" ||
        en.kind === "spider" ||
        en.kind === "woodClaw" ||
        en.kind === "worm" ||
        en.kind === "goldenWorm"
      ) {
        en.vy = -170;
      }
      hitstopTimer = isCrit ? 0.045 : 0.024;
      triggerShake(isCrit ? 6.5 : 3.5, isCrit ? 0.17 : 0.1);
      spawnHitRing(
        en.x,
        en.y - en.h * 0.5,
        isCrit ? 78 : 52,
        isCrit ? "#fde047" : playerGender === "girl" ? "#fb7185" : "#fbbf24",
        isCrit ? 0.34 : 0.24,
        true,
      );
      emitSparks(
        en.x,
        en.y - en.h * 0.5,
        isCrit ? "#fde047" : "#bae6fd",
        isCrit ? 16 : 10,
      );
      popups.push({
        x: en.x + (Math.random() - 0.5) * 18,
        y: en.y - en.h - 6,
        vy: -78,
        text: isCrit ? `-${dmg}!` : `-${dmg}`,
        color: isCrit ? "#fde047" : "#ffffff",
        life: 0.72,
      });

      if (en.hp <= 0) {
        en.alive = false;
        const isBossSummon = en.id.startsWith("boss-beetle-");
        if (!isBossSummon) {
          defeatedIdsRef.current.add(en.id);
          setKillsTotal(defeatedIdsRef.current.size);
          if (route.id === "forest-crossroads") {
            if (!cfg.isSafeZone) {
              onUpdateTownQuestRef.current?.((prev) => ({
                ...prev,
                outerHuntedCount: prev.outerHuntedCount + 1,
              }));
            } else if (
              timeOfDayRef.current === "night" &&
              (en.kind === "wraith" || en.kind === "lanternWisp")
            ) {
              onUpdateTownQuestRef.current?.((prev) => ({
                ...prev,
                nightDefendedCount: prev.nightDefendedCount + 1,
              }));
            }
          }
        }
        audioEngine.playFindChime(defeatedIdsRef.current.size);
        const isBossOrElite =
          en.kind === "wraith" || en.kind === "goldenWorm";
        triggerShake(isBossOrElite ? 8.5 : 5, 0.24);
        spawnHitRing(
          en.x,
          en.y - en.h * 0.5,
          en.kind === "goldenWorm" ? 145 : en.kind === "wraith" ? 118 : 88,
          en.kind === "goldenWorm"
            ? "#fde047"
            : en.kind === "wraith"
              ? "#c084fc"
              : "#7dd3fc",
          0.42,
          true,
        );
        emitSparks(
          en.x,
          en.y - en.h * 0.5,
          en.kind === "goldenWorm"
            ? "#fde047"
            : en.kind === "wraith"
              ? "#e2e8f0"
              : "#7dd3fc",
          isBossOrElite ? 30 : 20,
        );
        if (en.kind === "worm") {
          onCollectWormRef.current?.("normal");
          popups.push({
            x: en.x,
            y: en.y - 68,
            vy: -55,
            text: "+1 普通蚯蚓",
            color: "#fca5a5",
            life: 1.1,
          });
        } else if (en.kind === "goldenWorm") {
          onCollectWormRef.current?.("golden");
          audioEngine.playCompleteFanfare();
          const restoreTrack =
            route.id === "canyon-cave" || route.id === "crossroads-grave"
              ? "fukakukuraiido"
              : "fjordnosundakaze";
          audioEngine.playBgm(restoreTrack, { fadeInMs: 1100, fadeOutMs: 800 });
          for (const other of enemies) {
            if (other.alive && other.id.startsWith("boss-beetle-")) {
              other.alive = false;
              emitSparks(other.x, other.y - 26, "#fde047", 14);
            }
          }
          for (const p of cfg.portals) {
            spawnHitRing(p.x, p.y - 70, 120, "#fde047", 0.55, true);
            emitSparks(p.x, p.y - 70, "#fde047", 24);
          }
          setBannerText("★ 黃金蚯蚓王已擊敗！前後傳點封印解除，獲得黃金蚯蚓 ×1！");
          popups.push({
            x: en.x,
            y: en.y - 82,
            vy: -58,
            text: "★ +1 黃金蚯蚓！",
            color: "#fde047",
            life: 1.5,
          });
        }
        if (isBossOrElite || Math.random() < 0.45) {
          orbs.push({ x: en.x, y: en.y - 26, vy: -190, life: 12 });
        }
      } else {
        audioEngine.playWoodTap();
      }
    };

    const performAttack = () => {
      if (
        warpingRef.current ||
        bossCutsceneTargetX !== null ||
        player.attackCooldown > 0
      ) {
        return;
      }
      player.attackCooldown = 0.26;
      player.attackAnimTimer = 0.22;
      player.comboStep =
        player.comboResetTimer > 0 ? (player.comboStep + 1) % 3 : 0;
      player.comboResetTimer = 0.65;
      if (player.dashTimer <= 0) {
        player.vx += player.facing * 120;
      }

      const isFinisher = player.comboStep === 2;
      const slashRangeX = isFinisher ? 116 : 96;
      const slashCenterX = player.x + player.facing * (slashRangeX * 0.52);
      const slashCenterY = player.y - 40;

      slashes.push({
        x: player.x + player.facing * 26,
        y: slashCenterY,
        facing: player.facing,
        life: 0.22,
        maxLife: 0.22,
        combo: player.comboStep,
      });

      // Spawn themed swirling autumn leaves (girl) or glowing lantern embers (boy)
      const moteCount = isFinisher ? 8 : 5;
      for (let m = 0; m < moteCount; m += 1) {
        const ang = (Math.random() - 0.5) * 1.4;
        const spd = 120 + Math.random() * 190;
        leaves.push({
          x: player.x + player.facing * (34 + Math.random() * 34),
          y: slashCenterY + (Math.random() - 0.5) * 44,
          vx: player.facing * Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 55,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          size: playerGender === "girl" ? 6 + Math.random() * 4 : 3.5 + Math.random() * 3,
          color:
            playerGender === "girl"
              ? m % 2 === 0
                ? "#f97316"
                : "#ef4444"
              : m % 2 === 0
                ? "#fde047"
                : "#fb923c",
          life: 0.42 + Math.random() * 0.28,
        });
      }
      if (isFinisher) {
        spawnHitRing(
          player.x + player.facing * 64,
          slashCenterY,
          74,
          playerGender === "girl" ? "#fb7185" : "#fde047",
          0.26,
          false,
        );
      }

      bolts.push({
        x: player.x + player.facing * 32,
        y: slashCenterY,
        vx: player.facing * 640,
        life: 0.34,
        damage: isFinisher ? 20 : 14,
      });

      audioEngine.playJump();

      let hitAny = false;
      if (silentBoss && silentBoss.active) {
        if (
          Math.abs(silentBoss.x - slashCenterX) <= 102 &&
          Math.abs(player.y - silentBoss.y) <= 130
        ) {
          damageSilentBoss(isFinisher ? 34 : 22, player.facing);
          hitAny = true;
        }
      }
      for (const en of enemies) {
        if (!en.alive) continue;
        const ex = en.x;
        const ey = en.y - en.h * 0.5;
        if (
          Math.abs(ex - slashCenterX) <= slashRangeX * 0.55 + en.w * 0.45 &&
          Math.abs(ey - slashCenterY) <= 58 + en.h * 0.45
        ) {
          hitAny = true;
          const baseDmg = isFinisher ? 30 : 20;
          damageEnemy(en, baseDmg, isFinisher, player.facing);
        }
      }
      if (!hitAny) {
        emitSparks(
          player.x + player.facing * 52,
          slashCenterY,
          isFinisher ? "#fde047" : "#fed7aa",
          4,
        );
      }
    };

    const performDash = () => {
      if (
        warpingRef.current ||
        bossCutsceneTargetX !== null ||
        player.dashCooldown > 0 ||
        player.dashTimer > 0
      ) {
        return;
      }
      player.dashTimer = 0.17;
      player.dashCooldown = 0.72;
      player.dashDir = player.facing;
      player.invuln = Math.max(player.invuln, 0.28);
      player.vy = 0;
      audioEngine.playWoodTap();
    };

    const damagePlayer = (knockDir: number) => {
      if (warpingRef.current || player.invuln > 0 || player.dashTimer > 0) return;
      hpRef.current = Math.max(0, hpRef.current - 1);
      setHp(hpRef.current);
      player.invuln = 1.05;
      player.vx = knockDir * 290;
      player.vy = -300;
      player.grounded = false;
      audioEngine.playStumble();
      triggerShake(7.5, 0.24);
      emitSparks(player.x, player.y - 36, "#ef4444", 16);

      if (hpRef.current <= 0) {
        hpRef.current = MAX_HP;
        setHp(MAX_HP);
        if (silentBoss?.active) {
          silentBoss.active = false;
          silentBoss.bolts.length = 0;
          setSilentBossHud(null);
          player.x = 760;
          player.y = cfg.groundY;
          player.vx = 0;
          player.vy = 0;
          player.invuln = 1.6;
          setBannerText("體力耗盡，已於殘鐘祈願所重整狀態！可再次與沉默的劍士對話挑戰。");
        } else if (
          route.id === "forest-crossroads" &&
          hasVisitedVillageRef.current &&
          route.maps[3]
        ) {
          if (mapIndex === 3) {
            player.x = 720;
            player.y = cfg.groundY;
            player.vx = 0;
            player.vy = 0;
            player.invuln = 1.6;
            setBannerText("體力耗盡，已由霜鐘村的暖光傳回村中廣場重生！");
          } else {
            warpingRef.current = true;
            setWarping(true);
            setNearbyPortal(null);
            setNearbyNpc(null);
            setActiveNpcDialog(null);
            setSilentBossHud(null);
            setMapIndex(3);
            setSpawnX(720);
            setBannerText("體力耗盡，已由霜鐘村的暖光傳回村中廣場重生！");
          }
        } else {
          player.x = effectiveSpawnX;
          player.y = cfg.groundY;
          player.vx = 0;
          player.vy = 0;
          player.invuln = 1.4;
          setBannerText("體力耗盡，已由暖光傳回本區入口傳點！");
        }
      }
    };

    let activePortalLocal: PortalDef | null = null;
    let activeNpcLocal: VillageNpcDef | null = null;

    type SilentBossAction =
      | "idle"
      | "walk"
      | "run"
      | "thrust"
      | "cleave"
      | "sweep"
      | "frostquake"
      | "crescent"
      | "lightning"
      | "ultimate";

    const SILENT_SKILL_LABELS: Record<SilentBossAction, string> = {
      idle: "沉默對峙",
      walk: "緩步逼近",
      run: "疾奔追擊",
      thrust: "聖屬性・蓄能聖刺",
      cleave: "物理・雙手重劈",
      sweep: "物理・低身迴旋斬",
      frostquake: "魔法・霜棘破地",
      crescent: "魔法・弦月劍氣",
      lightning: "魔法・紫電落雷",
      ultimate: "大招・終式・天劍裁決",
    };

    interface SilentBossState {
      active: boolean;
      x: number;
      y: number;
      facing: 1 | -1;
      hp: number;
      maxHp: number;
      hitFlash: number;
      cooldown: number;
      action: SilentBossAction;
      lastSkill: SilentBossAction;
      skillCount: number;
      actionTimer: number;
      actionDur: number;
      didStrike: boolean;
      dashVx: number;
      spikeXs: number[];
      spikeWarn: number;
      spikeActive: number;
      lightningXs: number[];
      lightningWarn: number;
      lightningActive: number;
      judgementXs: number[];
      judgementWarn: number;
      judgementActive: number;
      bolts: Array<{
        x: number;
        y: number;
        vx: number;
        vy: number;
        life: number;
        kind: "crescent" | "flying" | "soulOrb";
      }>;
    }
    let silentBoss: SilentBossState | null = null;

    const damageSilentBoss = (dmg: number, knockDir: number) => {
      if (!silentBoss || !silentBoss.active) return;
      silentBoss.hp = Math.max(0, silentBoss.hp - dmg);
      silentBoss.hitFlash = 0.14;
      if (silentBoss.action !== "ultimate") {
        silentBoss.x = Math.max(
          160,
          Math.min(cfg.worldWidth - 160, silentBoss.x + knockDir * 8),
        );
      }
      emitSparks(silentBoss.x, silentBoss.y - 75, "#7dd3fc", 10);
      popups.push({
        x: silentBoss.x + (Math.random() - 0.5) * 20,
        y: silentBoss.y - 145,
        vy: -70,
        text: `-${dmg}`,
        color: "#bae6fd",
        life: 0.6,
      });
      setSilentBossHud({
        hp: silentBoss.hp,
        maxHp: silentBoss.maxHp,
        skillLabel: SILENT_SKILL_LABELS[silentBoss.action],
      });
      if (silentBoss.hp <= 0) {
        silentBoss.active = false;
        silentBoss.bolts.length = 0;
        silentBossDefeatedRef.current = true;
        setSilentBossDefeated(true);
        setSilentBossHud(null);
        onUpdateTownQuestRef.current?.((prev) => ({
          ...prev,
          swordsmanDueled: true,
        }));
        audioEngine.playCompleteFanfare();
        triggerShake(10, 0.45);
        emitSparks(silentBoss.x, silentBoss.y - 80, "#bae6fd", 36);
        emitSparks(silentBoss.x, silentBoss.y - 80, "#fde047", 24);
        setBannerText(
          "★ 決鬥勝出！你沒有揮下最後一劍——負罪之劍・凱收劍立誓守夜（獲得：冰紋斷鞘的誓約）",
        );
        for (let k = 0; k < 3; k += 1) {
          orbs.push({
            x: silentBoss.x + (k - 1) * 34,
            y: silentBoss.y - 38,
            vy: -220 - k * 30,
            life: 14,
          });
        }
      }
    };

      startSilentBossRef.current = () => {
        if (silentBossDefeatedRef.current) return;
        activeNpcLocal = null;
        setNearbyNpc(null);
        activePortalLocal = null;
        setNearbyPortal(null);
        for (const npc of cfg.npcs ?? []) {
          if (!npc.isHiddenBossTrigger) {
            emitSparks(npc.x, npc.y - 45, "#e2e8f0", 10);
          }
        }
      silentBoss = {
        active: true,
        x: 1290,
        y: cfg.groundY,
        facing: player.x < 1290 ? -1 : 1,
        hp: 520,
        maxHp: 520,
        hitFlash: 0,
        cooldown: 0.85,
        action: "idle",
        lastSkill: "idle",
        skillCount: 0,
        actionTimer: 0,
        actionDur: 1.2,
        didStrike: false,
        dashVx: 0,
        spikeXs: [],
        spikeWarn: 0,
        spikeActive: 0,
        lightningXs: [],
        lightningWarn: 0,
        lightningActive: 0,
        judgementXs: [],
        judgementWarn: 0,
        judgementActive: 0,
        bolts: [],
      };
      audioEngine.playDoorSlam();
      triggerShake(9, 0.4);
      setSilentBossHud({
        hp: 520,
        maxHp: 520,
        skillLabel: "拔劍警戒",
      });
      setBossTitleReveal({
        id: Date.now() + Math.random(),
        variant: "boss",
        eyebrow: "村莊隱藏 BOSS · GUILTY BLADE",
        title: "負罪之劍・凱",
        subtitle: "GUILTY BLADE · KAI",
      });
    };

    if (autoStartKaiRef.current && rawCfg.id === "fc-village-shrine") {
      autoStartKaiRef.current = false;
      window.setTimeout(() => {
        startSilentBossRef.current?.();
      }, 60);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        [
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
          "Space",
          "KeyA",
          "KeyD",
          "KeyW",
          "KeyS",
          "KeyJ",
          "KeyK",
          "KeyZ",
          "KeyE",
          "KeyF",
          "ShiftLeft",
          "ShiftRight",
          "Enter",
        ].includes(code)
      ) {
        e.preventDefault();
      }
      keys.add(code);

      if (
        bossCutsceneTargetX === null &&
        (code === "Space" || code === "KeyW" || code === "ArrowUp") &&
        !e.repeat
      ) {
        player.jumpBuffer = 0.13;
      } else if ((code === "KeyJ" || code === "KeyZ") && !e.repeat) {
        performAttack();
      } else if (
        (code === "KeyK" || code === "ShiftLeft" || code === "ShiftRight") &&
        !e.repeat
      ) {
        performDash();
      } else if (
        (code === "KeyE" || code === "KeyF" || code === "Enter") &&
        !e.repeat
      ) {
        if (activeNpcDialogRef.current) {
          audioEngine.playWoodTap();
          setActiveNpcDialog((prev) => {
            if (!prev) return null;
            if (prev.npc.isHiddenBossTrigger && silentBossDefeatedRef.current) {
              return null;
            }
            const activeLines =
              prev.npc.isHiddenBossTrigger &&
              !talkedSimonRef.current &&
              prev.npc.dismissiveLines
                ? prev.npc.dismissiveLines
                : prev.npc.lines;
            if (prev.lineIndex + 1 < activeLines.length) {
              return { ...prev, lineIndex: prev.lineIndex + 1 };
            }
            return null;
          });
        } else if (activeNpcLocal) {
          startNpcConversationRef.current(activeNpcLocal);
        } else if (activePortalLocal) {
          triggerPortalRef.current(activePortalLocal);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (
        (e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") &&
        player.vy < -210
      ) {
        player.vy *= 0.56;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.focus({ preventScroll: true });
      if (e.button === 0) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0) {
          const clickWorldX =
            cameraX + ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
          if (Math.abs(clickWorldX - player.x) > 18) {
            player.facing = clickWorldX >= player.x ? 1 : -1;
          }
        }
        performAttack();
      } else if (e.button === 2) {
        performDash();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const clearKeys = () => {
      keys.clear();
    };

    const onVisibilityChange = () => {
      if (document.hidden) keys.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);
    document.addEventListener("visibilitychange", onVisibilityChange);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("contextmenu", onContextMenu);

    virtualActionRef.current.jump = () => {
      if (bossCutsceneTargetX === null) {
        player.jumpBuffer = 0.13;
      }
    };
    virtualActionRef.current.attack = performAttack;
    virtualActionRef.current.dash = performDash;

    let rafId = 0;
    let lastTime = performance.now();
    let lastMiniSync = 0;

    const loop = (now: number) => {
      rafId = window.requestAnimationFrame(loop);
      try {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now * 0.001;
      const isNight = timeOfDayRef.current === "night";

      if (isNight !== prevIsNight && !isGoldenBossArena) {
        prevIsNight = isNight;
        if (isNight) {
          // Daytime wildlife retreats; only lanternWisps & black Unreached Wraiths remain at night!
          for (const en of enemies) {
            if (en.alive && en.kind !== "wraith" && en.kind !== "lanternWisp") {
              en.alive = false;
              emitSparks(en.x, en.y - en.h * 0.5, "#bae6fd", 10);
            }
          }
          let spawnedGhost = false;
          for (const def of cfg.enemies) {
            if (
              (def.kind === "wraith" || def.kind === "lanternWisp") &&
              !defeatedIdsRef.current.has(def.id) &&
              (!def.requiresWormUnlock || unlockedWormDig) &&
              !enemies.some((e) => e.id === def.id && e.alive)
            ) {
              const inst = createEnemyInstance(def);
              enemies.push(inst);
              spawnHitRing(
                inst.x,
                inst.y - inst.h * 0.5,
                def.kind === "wraith" ? 96 : 64,
                def.kind === "wraith" ? "#c084fc" : "#2dd4bf",
                0.5,
                false,
              );
              emitSparks(inst.x, inst.y - inst.h * 0.5, "#6366f1", 16);
              spawnedGhost = true;
            }
          }
          if (spawnedGhost) {
            setBannerText("🌙 夜幕降臨……雪林只剩下鬼燈與黑色未至者遊魂！");
          }
        } else {
          for (const en of enemies) {
            const def = cfg.enemies.find((d) => d.id === en.id);
            if (def?.nightOnly && en.alive) {
              en.alive = false;
              emitSparks(en.x, en.y - en.h * 0.5, "#94a3b8", 16);
            }
          }
          for (const def of cfg.enemies) {
            if (
              !def.nightOnly &&
              !defeatedIdsRef.current.has(def.id) &&
              (!def.requiresWormUnlock || unlockedWormDig) &&
              !enemies.some((e) => e.id === def.id && e.alive)
            ) {
              enemies.push(createEnemyInstance(def));
            }
          }
          setBannerText("☀️ 天色微亮，鬼燈與未至者遊魂退入了霧影之中。");
        }
      }

      // 0. 4-Stage Classic 2D Boss Intro Sequence (Emerge -> Title -> HP Fill -> Fight)
      const goldenBossAlive = enemies.find(
        (e) => e.alive && e.kind === "goldenWorm",
      );
      const isBossArenaSealed =
        Boolean(goldenBossAlive) || Boolean(silentBoss?.active);

      if (bossIntroStage !== "none" && bossIntroStage !== "done" && goldenBossAlive) {
        bossIntroElapsed += rawDt;
        goldenBossAlive.facing = player.x >= goldenBossAlive.x ? 1 : -1;
        goldenBossAlive.bossAction = "intro_roar";
        goldenBossAlive.bossActionTimer = bossIntroElapsed;
        goldenBossAlive.bossActionDuration = 1.45;
        bossCutsceneTargetX = goldenBossAlive.x;

        if (bossIntroStage === "emerge") {
          if (bossIntroElapsed < 0.08) {
            spawnHitRing(goldenBossAlive.x, goldenBossAlive.baseY - 24, 185, "#fde047", 0.7, true);
            emitSparks(goldenBossAlive.x, goldenBossAlive.baseY - 24, "#fde047", 38);
          }
          if (bossIntroElapsed >= 2.2) {
            bossIntroStage = "title";
            bossIntroElapsed = 0;
            setBossIntroDialogue(null);
            setBossScreenQuake(false);
            shakeTime = 0.55;
            shakeAmp = 9.5;
            audioEngine.playFindChime(3);
            setBossTitleReveal({
              id: Date.now() + Math.random(),
              variant: "boss",
              eyebrow: "雪原地下霸主 · BOSS BATTLE",
              title: "黃金蚯蚓王",
              subtitle: "GOLDEN EARTHWORM KING",
            });
          }
        } else if (bossIntroStage === "title") {
          if (bossIntroElapsed >= 1.55) {
            bossIntroStage = "hpFill";
            bossIntroElapsed = 0;
            lastHpTick = 0;
            setBossTitleReveal(null);
          }
        } else if (bossIntroStage === "hpFill") {
          const fillProg = Math.min(1, bossIntroElapsed / 1.15);
          const displayHp = Math.round(fillProg * goldenBossAlive.maxHp);
          if (bossIntroElapsed - lastHpTick > 0.14) {
            lastHpTick = bossIntroElapsed;
            audioEngine.playHintPing();
          }
          setBossHud({
            hp: displayHp,
            maxHp: goldenBossAlive.maxHp,
            skillLabel: "⚡ 能量充盈中……",
            filling: true,
          });
          if (fillProg >= 1) {
            bossIntroStage = "done";
            bossCutsceneTargetX = null;
            goldenBossAlive.bossAction = "idle";
            goldenBossAlive.bossActionTimer = 0;
            goldenBossAlive.bossActionDuration = 1.1;
            setBossIntroLetterbox(false);
            setBannerText("⚔ 戰鬥開始！擊敗黃金蚯蚓王解除前後傳點封印！");
            audioEngine.playDoorPush();
            triggerShake(5, 0.18);
          }
        }
      }

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      }
      const dt = hitstopTimer > 0 ? rawDt * 0.18 : rawDt;

      // 1. Player Physics
      if (!warpingRef.current) {
        const isCutsceneLocked = bossCutsceneTargetX !== null;
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.attackCooldown > 0) {
          player.attackCooldown = Math.max(0, player.attackCooldown - dt);
        }
        if (player.attackAnimTimer > 0) {
          player.attackAnimTimer = Math.max(0, player.attackAnimTimer - dt);
        }
        if (player.comboResetTimer > 0) {
          player.comboResetTimer = Math.max(0, player.comboResetTimer - dt);
        }
        if (player.dashCooldown > 0) {
          player.dashCooldown = Math.max(0, player.dashCooldown - dt);
        }
        if (player.jumpBuffer > 0) {
          player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
        }
        if (player.landSquash > 0) {
          player.landSquash = Math.max(0, player.landSquash - dt * 1.45);
        }
        if (player.jumpStretch > 0) {
          player.jumpStretch = Math.max(0, player.jumpStretch - dt * 1.25);
        }
        if (player.doubleJumpSpin > 0) {
          player.doubleJumpSpin = Math.max(0, player.doubleJumpSpin - dt * 18);
        }

        const wasGrounded = player.grounded;
        const prevY = player.y;
        const prevVy = player.vy;

        if (isCutsceneLocked) {
          player.vx = 0;
          player.vy += GRAVITY * dt;
          player.y += player.vy * dt;
        } else if (player.dashTimer > 0) {
          player.dashTimer = Math.max(0, player.dashTimer - dt);
          player.vx = player.dashDir * 780;
          player.vy = 0;
          ghosts.push({
            x: player.x,
            y: player.y,
            facing: player.facing,
            life: 0.18,
          });
        } else {
          let dir = 0;
          if (
            keys.has("KeyA") ||
            keys.has("ArrowLeft") ||
            virtualActionRef.current.left
          ) {
            dir -= 1;
          }
          if (
            keys.has("KeyD") ||
            keys.has("ArrowRight") ||
            virtualActionRef.current.right
          ) {
            dir += 1;
          }

          if (dir !== 0) {
            player.facing = dir > 0 ? 1 : -1;
            player.vx += (dir * MOVE_SPEED - player.vx) * Math.min(1, dt * 16);
          } else {
            player.vx *= Math.pow(0.001, dt);
            if (Math.abs(player.vx) < 8) player.vx = 0;
          }

          if (player.grounded) {
            player.coyoteTimer = 0.11;
            player.airJumpsLeft = 1;
          } else {
            player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
          }

          const dropDown = keys.has("KeyS") || keys.has("ArrowDown");
          if (player.jumpBuffer > 0) {
            if (dropDown && player.grounded && player.y < cfg.groundY - 4) {
              player.y += 10;
              player.grounded = false;
              player.jumpBuffer = 0;
            } else if (player.coyoteTimer > 0) {
              player.vy = JUMP_VY;
              player.grounded = false;
              player.coyoteTimer = 0;
              player.jumpBuffer = 0;
              player.jumpStretch = 0.18;
              player.landSquash = 0;
              audioEngine.playJump();
              emitSparks(player.x, player.y, "#e0f2fe", 7);
            } else if (player.airJumpsLeft > 0) {
              player.vy = DOUBLE_JUMP_VY;
              player.airJumpsLeft -= 1;
              player.jumpBuffer = 0;
              player.jumpStretch = 0.16;
              player.doubleJumpSpin = Math.PI * 2;
              audioEngine.playJump();
              spawnHitRing(player.x, player.y - 24, 48, "#bae6fd", 0.26, false);
              emitSparks(player.x, player.y - 12, "#fde047", 9);
            }
          }

          player.vy += GRAVITY * dt;
        }

        player.x += player.vx * dt;
        player.y += player.vy * dt;
        player.x = Math.max(46, Math.min(cfg.worldWidth - 46, player.x));

        player.grounded = false;
        if (player.vy >= 0) {
          for (const pl of cfg.platforms) {
            if (
              player.x >= pl.x - 12 &&
              player.x <= pl.x + pl.w + 12 &&
              prevY <= pl.y + 6 &&
              player.y >= pl.y
            ) {
              player.y = pl.y;
              player.vy = 0;
              player.grounded = true;
              break;
            }
          }
        }
        if (player.y >= cfg.groundY) {
          player.y = cfg.groundY;
          player.vy = 0;
          player.grounded = true;
        }

        if (!wasGrounded && player.grounded && prevVy > 150) {
          player.landSquash = Math.min(0.22, Math.max(0.1, prevVy * 0.00032));
          player.doubleJumpSpin = 0;
          emitSparks(player.x, player.y, "#f1f5f9", 7);
        }

        if (player.grounded && Math.abs(player.vx) > 35 && player.dashTimer <= 0) {
          player.walkPhase += dt * 15;
          player.stepDist += Math.abs(player.vx) * dt;
          if (player.stepDist >= 64) {
            player.stepDist = 0;
            audioEngine.playSnowStep();
            emitSparks(player.x - player.facing * 8, player.y, "#e2e8f0", 3);
          }
        }

        let foundPortal: PortalDef | null = null;
        if (!isBossArenaSealed) {
          for (const p of cfg.portals) {
            if (Math.abs(player.x - p.x) <= 68 && Math.abs(player.y - p.y) <= 75) {
              foundPortal = p;
              break;
            }
          }
        }
        if (foundPortal?.id !== activePortalLocal?.id) {
          activePortalLocal = foundPortal;
          setNearbyPortal(foundPortal);
        }

        let foundNpc: VillageNpcDef | null = null;
        if (!silentBoss?.active) {
          for (const npc of cfg.npcs ?? []) {
            if (Math.abs(player.x - npc.x) <= 95 && Math.abs(player.y - npc.y) <= 95) {
              foundNpc = npc;
              break;
            }
          }
        }
        if (foundNpc?.id !== activeNpcLocal?.id) {
          activeNpcLocal = foundNpc;
          setNearbyNpc(foundNpc);
        }
      }

      // 2. Camera Follow (pans to Boss during intro cutscene)
      const camFocusX =
        bossCutsceneTargetX !== null
          ? (player.x + bossCutsceneTargetX) * 0.5
          : player.x + player.facing * 85;
      const desiredCam = Math.max(
        0,
        Math.min(cfg.worldWidth - LOGICAL_W, camFocusX - LOGICAL_W / 2),
      );
      cameraX += (desiredCam - cameraX) * Math.min(1, dt * 7);

      // 3. Bolts
      for (let i = bolts.length - 1; i >= 0; i -= 1) {
        const b = bolts[i]!;
        b.x += b.vx * dt;
        b.life -= dt;

        let consumed = false;
        if (silentBoss && silentBoss.active) {
          if (
            Math.abs(b.x - silentBoss.x) <= 58 &&
            Math.abs(b.y - (silentBoss.y - 75)) <= 85
          ) {
            damageSilentBoss(b.damage, b.vx >= 0 ? 1 : -1);
            consumed = true;
          }
        }
        for (const en of enemies) {
          if (consumed || !en.alive) continue;
          if (
            Math.abs(b.x - en.x) <= en.w * 0.55 + 12 &&
            Math.abs(b.y - (en.y - en.h * 0.5)) <= en.h * 0.55 + 12
          ) {
            damageEnemy(en, b.damage, false, b.vx >= 0 ? 1 : -1);
            consumed = true;
            break;
          }
        }
        if (consumed || b.life <= 0) {
          bolts.splice(i, 1);
        }
      }

      // 4. Enemies AI
      for (const en of enemies) {
        if (!en.alive) continue;
        en.phase += dt * 5;
        if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);

        const isAerial =
          en.kind === "crow" ||
          en.kind === "wraith" ||
          en.kind === "iceSprite" ||
          en.kind === "lanternWisp" ||
          en.kind === "crystalBat";

        if (en.kind === "goldenWorm") {
          // Wait while 4-stage Boss Intro is playing
          if (bossIntroStage !== "none" && bossIntroStage !== "done") {
            continue;
          }
          // Golden Earthworm King BOSS State Machine & 7 Upgraded Attacks + Golden Beetle Summon
          const dx = player.x - en.x;
          const dist = Math.abs(dx);
          const enraged = en.hp <= en.maxHp * 0.65;

          beetleSummonTimer -= dt;
          if (beetleSummonTimer <= 0) {
            beetleSummonTimer = enraged ? 8.5 : 11.5;
            const aliveBeetles = enemies.filter(
              (other) => other.alive && other.kind === "frostWolf",
            ).length;
            if (aliveBeetles < 2) {
              const summonCount = enraged && aliveBeetles === 0 ? 2 : 1;
              for (let s = 0; s < summonCount; s += 1) {
                beetleSeq += 1;
                const offset = s === 0 ? -170 : 170;
                const sx = Math.max(
                  210,
                  Math.min(cfg.worldWidth - 210, en.x + offset),
                );
                const summoned = createEnemyInstance({
                  id: `boss-beetle-${beetleSeq}`,
                  kind: "frostWolf",
                  x: sx,
                  y: cfg.groundY,
                  patrolMin: 180,
                  patrolMax: cfg.worldWidth - 180,
                });
                summoned.vy = -260;
                enemies.push(summoned);
                spawnHitRing(sx, cfg.groundY - 16, 72, "#fde047", 0.38, false);
                emitSparks(sx, cfg.groundY - 20, "#fbbf24", 16);
              }
              setBannerText("🪲 黃金蚯蚓王從地底召喚了黃金甲蟲助陣！");
            }
          }

          en.bossActionTimer += dt;
          const prog = Math.min(1, en.bossActionTimer / Math.max(0.1, en.bossActionDuration));

          if (en.bossAction === "emerge" || en.bossAction === "intro_roar") {
            if (prog >= 1) {
              en.bossAction = "idle";
              en.bossActionTimer = 0;
              en.bossActionDuration = enraged ? 0.48 : 0.76;
            }
          } else if (en.bossAction === "idle") {
              en.facing = dx >= 0 ? 1 : -1;
              const moveSpd = dist > 160 ? (enraged ? 185 : 138) : 55;
              en.x = Math.max(
                en.patrolMin - 70,
                Math.min(en.patrolMax + 70, en.x + en.facing * moveSpd * dt),
              );
              if (prog >= 1) {
                const choices: GoldenBossAttack[] =
                  dist < 190
                    ? ["headbutt", "whirlwind", "tailwhip", "bite", "dive", "needles"]
                    : ["needles", "fireball", "dive", "whirlwind", "tailwhip", "headbutt"];
                const filtered = choices.filter((c) => c !== en.bossLastAttack);
                const nextAtk =
                  filtered[Math.floor(Math.random() * filtered.length)] ?? "needles";
                en.bossLastAttack = nextAtk;
                en.bossAction = nextAtk;
                en.bossActionTimer = 0;
                en.bossActionDuration =
                  nextAtk === "whirlwind"
                    ? 1.35
                    : nextAtk === "dive"
                      ? 1.18
                      : nextAtk === "tailwhip"
                        ? enraged
                          ? 0.96
                          : 1.08
                        : nextAtk === "headbutt"
                          ? 0.95
                          : nextAtk === "needles"
                            ? 0.92
                            : nextAtk === "fireball"
                              ? 0.94
                              : 0.82;
                en.bossDidStrike = false;
                en.facing = dx >= 0 ? 1 : -1;
                if (nextAtk === "tailwhip") {
                  en.bossTailX = Math.max(
                    en.patrolMin - 60,
                    Math.min(en.patrolMax + 60, player.x + (Math.random() < 0.5 ? 12 : -12)),
                  );
                  en.bossTailX2 = enraged
                    ? Math.max(
                        en.patrolMin - 50,
                        Math.min(
                          en.patrolMax + 50,
                          en.bossTailX + (player.x > en.x ? 195 : -195),
                        ),
                      )
                    : null;
                } else if (nextAtk === "dive") {
                  en.bossDiveTargetX = Math.max(
                    en.patrolMin - 40,
                    Math.min(en.patrolMax + 40, player.x),
                  );
                }
              }
            } else if (en.bossAction === "fireball") {
              if (!en.bossDidStrike && prog >= 0.42) {
                en.bossDidStrike = true;
                audioEngine.playDoorPush();
                const speed = enraged ? 470 : 410;
                const vyList = enraged ? [-25, -140, -255, -365] : [-30, -165, -295];
                for (let f = 0; f < vyList.length; f += 1) {
                  enemyBolts.push({
                    kind: "fireball",
                    x: en.x + en.facing * 52,
                    y: en.y - 68 - f * 6,
                    vx: en.facing * (speed * (1 - f * 0.08)),
                    vy: vyList[f]!,
                    life: 2.5,
                  });
                }
                emitSparks(en.x + en.facing * 52, en.y - 68, "#fb923c", 20);
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.44 : 0.72;
              }
            } else if (en.bossAction === "needles") {
              if (!en.bossDidStrike && prog >= 0.44) {
                en.bossDidStrike = true;
                audioEngine.playWoodTap();
                const speed = enraged ? 620 : 540;
                const angles = enraged ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.24, 0, 0.24];
                for (const ang of angles) {
                  enemyBolts.push({
                    kind: "needle",
                    x: en.x + en.facing * 48,
                    y: en.y - 62,
                    vx: en.facing * Math.cos(ang) * speed,
                    vy: Math.sin(ang) * speed,
                    life: 2.2,
                  });
                }
                emitSparks(en.x + en.facing * 48, en.y - 62, "#fde047", 18);
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.44 : 0.72;
              }
            } else if (en.bossAction === "headbutt") {
              if (!en.bossDidStrike && prog >= 0.5) {
                en.bossDidStrike = true;
                audioEngine.playDoorPush();
                triggerShake(9.5, 0.28);
                spawnHitRing(en.x + en.facing * 36, en.baseY - 14, 175, "#fbbf24", 0.4, true);
                emitSparks(en.x + en.facing * 36, en.baseY - 14, "#fde047", 28);
                for (const dir of [-1, 1] as const) {
                  enemyBolts.push({
                    kind: "shockwave",
                    x: en.x + dir * 32,
                    y: en.baseY - 18,
                    vx: dir * (enraged ? 430 : 350),
                    vy: 0,
                    life: 1.8,
                  });
                }
                if (
                  Math.abs(player.x - (en.x + en.facing * 36)) <= 135 &&
                  Math.abs(player.y - en.baseY) <= 78
                ) {
                  damagePlayer(player.x >= en.x ? 1 : -1);
                }
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "dive") {
              if (prog >= 0.44 && !en.bossDidStrike) {
                en.bossDidStrike = true;
                en.x = en.bossDiveTargetX;
                en.facing = player.x >= en.x ? 1 : -1;
                audioEngine.playDoorPush();
                triggerShake(8.5, 0.25);
                spawnHitRing(en.x, en.baseY - 26, 155, "#fde047", 0.42, true);
                emitSparks(en.x, en.baseY - 26, "#fde047", 26);
                if (
                  Math.abs(player.x - en.x) <= 96 &&
                  Math.abs(player.y - 36 - (en.baseY - 52)) <= 92
                ) {
                  damagePlayer(player.x >= en.x ? 1 : -1);
                }
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.48 : 0.76;
              }
            } else if (en.bossAction === "whirlwind") {
              const chaseDir = player.x >= en.x ? 1 : -1;
              en.facing = chaseDir;
              en.x = Math.max(
                en.patrolMin - 70,
                Math.min(en.patrolMax + 70, en.x + chaseDir * (enraged ? 280 : 225) * dt),
              );
              if (Math.random() < 0.45) {
                emitSparks(en.x + (Math.random() - 0.5) * 60, en.y - 54, "#fde047", 2);
              }
              if (
                Math.abs(player.x - en.x) <= 102 &&
                Math.abs(player.y - 36 - (en.y - 54)) <= 84
              ) {
                damagePlayer(player.x >= en.x ? 1 : -1);
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.48 : 0.76;
              }
            } else if (en.bossAction === "tailwhip") {
              if (!en.bossDidStrike && prog >= 0.46) {
                en.bossDidStrike = true;
                audioEngine.playDoorPush();
                triggerShake(7.5, 0.24);
                const tailPositions =
                  en.bossTailX2 !== null
                    ? [en.bossTailX, en.bossTailX2]
                    : [en.bossTailX];
                for (const tx of tailPositions) {
                  spawnHitRing(tx, en.baseY - 28, 138, "#fbbf24", 0.38, true);
                  emitSparks(tx, en.baseY - 28, "#fde047", 24);
                  if (
                    Math.abs(player.x - tx) <= 95 &&
                    Math.abs(player.y - 36 - (en.baseY - 46)) <= 86
                  ) {
                    damagePlayer(player.x >= tx ? 1 : -1);
                  }
                }
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.44 : 0.72;
              }
            } else if (en.bossAction === "bite") {
              if (prog >= 0.28 && prog <= 0.74) {
                const lungeSpd = enraged ? 540 : 475;
                en.x = Math.max(
                  en.patrolMin - 90,
                  Math.min(en.patrolMax + 90, en.x + en.facing * lungeSpd * dt),
                );
                if (!en.bossDidStrike && prog >= 0.45) {
                  en.bossDidStrike = true;
                  audioEngine.playWoodTap();
                  triggerShake(6.5, 0.2);
                  spawnHitRing(
                    en.x + en.facing * 56,
                    en.y - 36,
                    98,
                    "#fde047",
                    0.32,
                    false,
                  );
                  emitSparks(en.x + en.facing * 56, en.y - 40, "#fde047", 18);
                }
              }
              if (prog >= 1) {
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            }
        } else if (en.knockTimer > 0) {
          en.knockTimer = Math.max(0, en.knockTimer - dt);
          en.x += en.vx * dt;
          en.vx *= Math.pow(0.05, dt);
          if (!isAerial) {
            en.vy += GRAVITY * dt;
            en.y += en.vy * dt;
            if (en.y >= en.baseY) {
              en.y = en.baseY;
              en.vy = 0;
            }
          }
        } else if (isAerial) {
          const distToPlayer = Math.hypot(player.x - en.x, player.y - 40 - en.y);
          const aggroRadius = en.kind === "wraith" ? 380 : 310;
          if (distToPlayer < aggroRadius) {
            const dirX = player.x >= en.x ? 1 : -1;
            en.facing = dirX;
            const flySpeed =
              en.kind === "crystalBat"
                ? 156
                : en.kind === "crow"
                  ? 145
                  : en.kind === "wraith"
                    ? 132
                    : en.kind === "iceSprite"
                      ? 106
                      : 96;
            en.x += dirX * flySpeed * dt;
            const targetY = Math.min(cfg.groundY - 42, Math.max(175, player.y - 46));
            en.y += (targetY - en.y) * Math.min(1, dt * (en.kind === "wraith" ? 2.8 : 2.2));
          } else {
            en.x += en.vx * dt;
            en.y = en.baseY + Math.sin(en.phase * 0.7) * 26;
            if (en.x < en.patrolMin) {
              en.x = en.patrolMin;
              en.vx = Math.abs(en.vx);
            } else if (en.x > en.patrolMax) {
              en.x = en.patrolMax;
              en.vx = -Math.abs(en.vx);
            }
            en.facing = en.vx >= 0 ? 1 : -1;
          }
        } else {
          const dx = player.x - en.x;
          const aggro =
            Math.abs(dx) <
              (en.kind === "frostWolf" || en.kind === "spider" ? 320 : 250) &&
            Math.abs(player.y - en.y) < 130;
          if (aggro) {
            en.facing = dx >= 0 ? 1 : -1;
            const spd =
              en.kind === "frostWolf" || en.kind === "spider"
                ? 185
                : en.kind === "woodClaw"
                  ? 145
                  : en.kind === "worm"
                    ? 98
                    : 88;
            en.vx = en.facing * spd;
          } else {
            if (en.x <= en.patrolMin) en.vx = Math.abs(en.vx || 80);
            if (en.x >= en.patrolMax) en.vx = -Math.abs(en.vx || 80);
            en.facing = en.vx >= 0 ? 1 : -1;
          }

          en.hopTimer -= dt;
          if (en.hopTimer <= 0 && en.y >= en.baseY - 1) {
            if (en.kind === "slime") {
              en.vy = -300;
              en.hopTimer = 1.2 + Math.random() * 0.6;
            } else if (en.kind === "spider" && aggro) {
              en.vy = -360;
              en.hopTimer = 1.15;
            } else if (en.kind === "worm") {
              en.vy = -240;
              en.hopTimer = 1.35 + Math.random() * 0.5;
            } else if (en.kind === "frostWolf" && aggro) {
              en.vy = -270;
              en.hopTimer = 1.35;
            } else {
              en.hopTimer = 1.4;
            }
          }

          en.vy += GRAVITY * dt;
          en.x = Math.max(
            en.patrolMin - 80,
            Math.min(en.patrolMax + 80, en.x + en.vx * dt),
          );
          en.y += en.vy * dt;
          if (en.y >= en.baseY) {
            en.y = en.baseY;
            en.vy = 0;
          }
        }

        if (
          Math.abs(player.x - en.x) <= (player.w + en.w) * 0.38 &&
          Math.abs(player.y - 36 - (en.y - en.h * 0.5)) <= (player.h + en.h) * 0.38
        ) {
          damagePlayer(player.x >= en.x ? 1 : -1);
        }
      }

      // 4b. Golden Worm Boss Projectiles (Fireballs, Needles, Shockwaves)
      for (let i = enemyBolts.length - 1; i >= 0; i -= 1) {
        const eb = enemyBolts[i]!;
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.kind === "fireball") {
          eb.vy += 190 * dt;
        }
        eb.life -= dt;

        const hitRadius = eb.kind === "shockwave" ? 34 : eb.kind === "needle" ? 20 : 28;
        if (
          Math.hypot(player.x - eb.x, player.y - 36 - eb.y) <= hitRadius
        ) {
          damagePlayer(eb.vx >= 0 ? 1 : -1);
          emitSparks(eb.x, eb.y, "#fb923c", 12);
          enemyBolts.splice(i, 1);
          continue;
        }
        if (
          (eb.kind === "fireball" && eb.y >= cfg.groundY - 6) ||
          eb.life <= 0
        ) {
          emitSparks(eb.x, Math.min(cfg.groundY - 6, eb.y), "#f97316", 8);
          enemyBolts.splice(i, 1);
        }
      }

      // 4c. Silent Magic Swordsman Hidden Boss AI (10 animations + 7 skills)
      if (silentBoss && silentBoss.active) {
        const sb = silentBoss;
        if (sb.hitFlash > 0) sb.hitFlash = Math.max(0, sb.hitFlash - dt);

        // Update Ice Spikes (霜棘破地) — wide 230px spacing so player fits comfortably in gaps
        if (sb.spikeWarn > 0) {
          sb.spikeWarn -= dt;
          if (sb.spikeWarn <= 0) {
            sb.spikeActive = 0.65;
            audioEngine.playDoorSlam();
            triggerShake(7, 0.25);
          }
        } else if (sb.spikeActive > 0) {
          sb.spikeActive -= dt;
          for (const sx of sb.spikeXs) {
            if (Math.abs(player.x - sx) <= 34 && player.y >= cfg.groundY - 180) {
              damagePlayer(player.x >= sx ? 1 : -1);
            }
          }
        }

        // Update Purple Lightning (紫電落雷) — wide 240px spacing
        if (sb.lightningWarn > 0) {
          sb.lightningWarn -= dt;
          if (sb.lightningWarn <= 0) {
            sb.lightningActive = 0.36;
            audioEngine.playDoorSlam();
            triggerShake(8, 0.25);
            for (const lx of sb.lightningXs) {
              emitSparks(lx, cfg.groundY - 40, "#c084fc", 16);
            }
          }
        } else if (sb.lightningActive > 0) {
          sb.lightningActive -= dt;
          for (const lx of sb.lightningXs) {
            if (Math.abs(player.x - lx) <= 34) {
              damagePlayer(player.x >= lx ? 1 : -1);
            }
          }
        }

        // Update Ultimate Judgement Pillars (終式・天劍裁決) — 250px spacing with clear safe zones
        if (sb.judgementWarn > 0) {
          sb.judgementWarn -= dt;
          if (sb.judgementWarn <= 0) {
            sb.judgementActive = 0.55;
            audioEngine.playDoorSlam();
            triggerShake(12, 0.45);
            for (const jx of sb.judgementXs) {
              emitSparks(jx, cfg.groundY - 30, "#7dd3fc", 18);
            }
          }
        } else if (sb.judgementActive > 0) {
          sb.judgementActive -= dt;
          for (const jx of sb.judgementXs) {
            if (Math.abs(player.x - jx) <= 38) {
              damagePlayer(player.x >= jx ? 1 : -1);
            }
          }
        }

        const isLocomotion =
          sb.action === "idle" || sb.action === "walk" || sb.action === "run";
        if (isLocomotion) {
          sb.facing = player.x < sb.x ? -1 : 1;
          const dist = Math.abs(player.x - sb.x);
          if (dist > 340) {
            sb.action = "run";
            sb.x += sb.facing * 310 * dt;
          } else if (dist > 165) {
            sb.action = "walk";
            sb.x += sb.facing * 130 * dt;
          } else {
            sb.action = "idle";
          }
          sb.x = Math.max(130, Math.min(cfg.worldWidth - 130, sb.x));

          sb.cooldown -= dt;
          if (sb.cooldown <= 0) {
            sb.skillCount += 1;
            const useUltimate =
              sb.skillCount % 5 === 0 ||
              (sb.hp <= sb.maxHp * 0.5 && sb.lastSkill !== "ultimate" && sb.skillCount % 3 === 0);
            let nextAct: SilentBossAction = "crescent";
            if (useUltimate) {
              nextAct = "ultimate";
            } else {
              const pool: SilentBossAction[] =
                dist < 220
                  ? ["thrust", "cleave", "sweep", "frostquake", "lightning"]
                  : ["thrust", "crescent", "frostquake", "lightning"];
              const filtered = pool.filter((p) => p !== sb.lastSkill);
              nextAct =
                filtered[Math.floor(Math.random() * filtered.length)] ?? "crescent";
            }
            sb.lastSkill = nextAct;
            sb.action = nextAct;
            sb.actionTimer = 0;
            sb.actionDur =
              nextAct === "thrust"
                ? 0.95
                : nextAct === "cleave"
                  ? 0.8
                  : nextAct === "sweep"
                    ? 0.72
                    : nextAct === "frostquake"
                      ? 0.8
                      : nextAct === "crescent"
                        ? 0.72
                        : nextAct === "lightning"
                          ? 0.8
                          : 1.56;
            sb.didStrike = false;
            sb.facing = player.x < sb.x ? -1 : 1;
            sb.dashVx = 0;
            setSilentBossHud({
              hp: sb.hp,
              maxHp: sb.maxHp,
              skillLabel: SILENT_SKILL_LABELS[nextAct],
            });
          }
        } else {
          sb.actionTimer += dt;
          const prog = sb.actionTimer / sb.actionDur;
          if (sb.action === "thrust") {
            if (!sb.didStrike && Math.random() < 0.7) {
              emitSparks(
                sb.x + sb.facing * 20 + (Math.random() - 0.5) * 46,
                sb.y - 60 + (Math.random() - 0.5) * 38,
                Math.random() < 0.55 ? "#fde047" : "#ffffff",
                1,
              );
            }
            if (prog >= 0.44 && !sb.didStrike) {
              sb.didStrike = true;
              sb.dashVx = sb.facing * 920;
              audioEngine.playDoorMonsterOpen();
              triggerShake(6, 0.2);
              spawnHitRing(sb.x, sb.y - 58, 130, "#fde047", 0.35, true);
              emitSparks(sb.x, sb.y - 62, "#fde047", 24);
              emitSparks(sb.x, sb.y - 62, "#ffffff", 16);
            }
            if (sb.didStrike && prog < 0.84) {
              sb.x = Math.max(120, Math.min(cfg.worldWidth - 120, sb.x + sb.dashVx * dt));
              if (Math.random() < 0.85) {
                emitSparks(sb.x - sb.facing * 12, sb.y - 58, "#fef08a", 2);
              }
              if (Math.abs(player.x - sb.x) <= 82 && Math.abs(player.y - sb.y) <= 95) {
                damagePlayer(sb.facing);
              }
            }
            if (sb.didStrike && prog >= 0.84 && sb.dashVx !== 0) {
              sb.dashVx = 0;
              triggerShake(5, 0.18);
              audioEngine.playDoorSlam();
              const burstX = Math.max(
                120,
                Math.min(cfg.worldWidth - 120, sb.x + sb.facing * 48),
              );
              spawnHitRing(burstX, sb.y - 58, 165, "#fef08a", 0.42, true);
              emitSparks(burstX, sb.y - 58, "#fde047", 28);
              emitSparks(burstX, sb.y - 58, "#ffffff", 18);
              if (Math.abs(player.x - burstX) <= 95 && Math.abs(player.y - sb.y) <= 105) {
                damagePlayer(player.x >= sb.x ? 1 : -1);
              }
            }
          } else if (sb.action === "cleave") {
            if (prog >= 0.48 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(7, 0.22);
              const hitX = sb.x + sb.facing * 72;
              emitSparks(hitX, sb.y - 24, "#7dd3fc", 20);
              sb.bolts.push({
                x: sb.x + sb.facing * 52,
                y: sb.y - 46,
                vx: sb.facing * 510,
                vy: 0,
                life: 2.0,
                kind: "crescent",
              });
              if (Math.abs(player.x - hitX) <= 105 && Math.abs(player.y - sb.y) <= 105) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "sweep") {
            if (prog >= 0.42 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              emitSparks(sb.x, sb.y - 34, "#bae6fd", 20);
              for (const dir of [-1, 1] as const) {
                sb.bolts.push({
                  x: sb.x + dir * 48,
                  y: sb.y - 42,
                  vx: dir * 460,
                  vy: 0,
                  life: 1.9,
                  kind: "crescent",
                });
              }
              if (Math.abs(player.x - sb.x) <= 135 && Math.abs(player.y - sb.y) <= 78) {
                damagePlayer(player.x >= sb.x ? 1 : -1);
              }
            }
          } else if (sb.action === "frostquake") {
            if (prog >= 0.4 && !sb.didStrike) {
              sb.didStrike = true;
              const center = Math.max(360, Math.min(cfg.worldWidth - 360, player.x));
              sb.spikeXs = [center - 230, center, center + 230];
              sb.spikeWarn = 0.72;
              sb.bolts.push({
                x: sb.x + sb.facing * 42,
                y: sb.y - 68,
                vx: sb.facing * 390,
                vy: 0,
                life: 2.4,
                kind: "soulOrb",
              });
            }
          } else if (sb.action === "crescent") {
            if (prog >= 0.45 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              for (let k = -1; k <= 1; k += 1) {
                sb.bolts.push({
                  x: sb.x + sb.facing * 46,
                  y: sb.y - 54 + k * 28,
                  vx: sb.facing * (480 + Math.abs(k) * 35),
                  vy: k * 34,
                  life: 2.3,
                  kind: "flying",
                });
              }
            }
          } else if (sb.action === "lightning") {
            if (prog >= 0.42 && !sb.didStrike) {
              sb.didStrike = true;
              const center = Math.max(370, Math.min(cfg.worldWidth - 370, player.x));
              sb.lightningXs = [center - 240, center, center + 240];
              sb.lightningWarn = 0.68;
              sb.bolts.push({
                x: sb.x + sb.facing * 42,
                y: sb.y - 84,
                vx: sb.facing * 410,
                vy: 18,
                life: 2.3,
                kind: "soulOrb",
              });
            }
          } else if (sb.action === "ultimate") {
            if (prog >= 0.46 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              const center = Math.max(480, Math.min(cfg.worldWidth - 480, player.x));
              sb.judgementXs = [
                center - 360,
                center - 120,
                center + 120,
                center + 360,
              ];
              sb.judgementWarn = 0.78;
              for (const dir of [-1, 1] as const) {
                sb.bolts.push({
                  x: sb.x + dir * 40,
                  y: sb.y - 48,
                  vx: dir * 440,
                  vy: 0,
                  life: 2.4,
                  kind: "flying",
                });
              }
            }
          }
          if (sb.actionTimer >= sb.actionDur) {
            sb.action = "idle";
            sb.cooldown = sb.hp <= sb.maxHp * 0.5 ? 0.75 : 0.98;
            setSilentBossHud({
              hp: sb.hp,
              maxHp: sb.maxHp,
              skillLabel: SILENT_SKILL_LABELS.idle,
            });
          }
        }

        for (let bi = sb.bolts.length - 1; bi >= 0; bi -= 1) {
          const b = sb.bolts[bi]!;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;
          if (Math.hypot(player.x - b.x, player.y - 42 - b.y) <= 32) {
            damagePlayer(b.vx >= 0 ? 1 : -1);
            emitSparks(b.x, b.y, "#38bdf8", 12);
            sb.bolts.splice(bi, 1);
            continue;
          }
          if (b.life <= 0 || b.x < 0 || b.x > cfg.worldWidth) {
            sb.bolts.splice(bi, 1);
          }
        }
      }

      // 5. Heal Orbs
      for (let i = orbs.length - 1; i >= 0; i -= 1) {
        const orb = orbs[i]!;
        orb.life -= dt;
        orb.vy += 680 * dt;
        orb.y = Math.min(cfg.groundY - 14, orb.y + orb.vy * dt);
        if (orb.y >= cfg.groundY - 14) orb.vy = 0;

        if (Math.hypot(player.x - orb.x, player.y - 36 - orb.y) <= 44) {
          hpRef.current = Math.min(MAX_HP, hpRef.current + 1);
          setHp(hpRef.current);
          audioEngine.playHintPing();
          emitSparks(orb.x, orb.y, "#fde047", 12);
          popups.push({
            x: player.x,
            y: player.y - 84,
            vy: -60,
            text: "+1 ♥",
            color: "#86efac",
            life: 0.85,
          });
          orbs.splice(i, 1);
          continue;
        }
        if (orb.life <= 0) orbs.splice(i, 1);
      }

      // 6. VFX Updates
      for (let i = slashes.length - 1; i >= 0; i -= 1) {
        slashes[i]!.life -= dt;
        if (slashes[i]!.life <= 0) slashes.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) popups.splice(i, 1);
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]!;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 320 * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
      for (let i = ghosts.length - 1; i >= 0; i -= 1) {
        ghosts[i]!.life -= dt;
        if (ghosts[i]!.life <= 0) ghosts.splice(i, 1);
      }
      for (let i = hitRings.length - 1; i >= 0; i -= 1) {
        const hr = hitRings[i]!;
        hr.life -= dt;
        const p = 1 - Math.max(0, hr.life / hr.maxLife);
        hr.r = 8 + (hr.maxR - 8) * (1 - Math.pow(1 - p, 2));
        if (hr.life <= 0) hitRings.splice(i, 1);
      }
      for (let i = leaves.length - 1; i >= 0; i -= 1) {
        const lv = leaves[i]!;
        lv.x += lv.vx * dt;
        lv.y += lv.vy * dt;
        lv.vy += (playerGender === "girl" ? 130 : -45) * dt;
        lv.vx *= Math.pow(0.28, dt);
        lv.rot += lv.vrot * dt;
        lv.life -= dt;
        if (lv.life <= 0) leaves.splice(i, 1);
      }
      for (const fl of snowFlakes) {
        fl.x += fl.vx * dt;
        fl.y += fl.vy * dt;
        if (fl.x < -10) fl.x = LOGICAL_W + 10;
        if (fl.y > LOGICAL_H + 10) {
          fl.y = -10;
          fl.x = Math.random() * LOGICAL_W;
        }
      }
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime <= 0) shakeAmp = 0;
      }

      if (now - lastMiniSync > 65) {
        lastMiniSync = now;
        const pct = Math.max(0, Math.min(100, (player.x / cfg.worldWidth) * 100));
        exploredRef.current.minPct = Math.min(
          exploredRef.current.minPct,
          Math.max(0, pct - 12),
        );
        exploredRef.current.maxPct = Math.max(
          exploredRef.current.maxPct,
          Math.min(100, pct + 12),
        );
        if (bossIntroStage === "none" || bossIntroStage === "done") {
          const activeBoss = enemies.find(
            (e) =>
              e.alive &&
              e.kind === "goldenWorm" &&
              Math.abs(e.x - player.x) < 900,
          );
          if (activeBoss) {
            const skillLabel =
              activeBoss.bossAction === "fireball"
                ? "🔥 黃金炎彈齊射！"
                : activeBoss.bossAction === "tailwhip"
                  ? "💫 異地巨尾鑽出！"
                  : activeBoss.bossAction === "bite"
                    ? "⚡ 狂暴突襲咬擊！"
                    : activeBoss.bossAction === "headbutt"
                      ? "💥 震地頭槌衝擊！"
                      : activeBoss.bossAction === "dive"
                        ? "🕳 垂直鑽地突襲！"
                        : activeBoss.bossAction === "needles"
                          ? "📍 扇形金針連射！"
                          : activeBoss.bossAction === "whirlwind"
                            ? "🌪 黃金旋風暴！"
                            : activeBoss.hp <= activeBoss.maxHp * 0.65
                              ? "💢 狂暴階段"
                              : "雪原地下霸主";
            setBossHud({
              hp: activeBoss.hp,
              maxHp: activeBoss.maxHp,
              skillLabel,
            });
          } else {
            setBossHud(null);
          }
        }

        setMinimapState({
          playerPct: pct,
          enemyPcts: enemies
            .filter((e) => e.alive)
            .map((e) => Math.max(0, Math.min(100, (e.x / cfg.worldWidth) * 100))),
          exploredMinPct: exploredRef.current.minPct,
          exploredMaxPct: exploredRef.current.maxPct,
        });
      }

      // ================= RENDER =================
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(dpr, dpr);
      if (shakeTime > 0 && shakeAmp > 0) {
        ctx.translate(
          (Math.random() - 0.5) * 2 * shakeAmp,
          (Math.random() - 0.5) * 2 * shakeAmp,
        );
      }

      // 1. Sky & Seamless Border-Cropped Parallax Backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      sky.addColorStop(0, cfg.skyTop);
      sky.addColorStop(1, cfg.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      const bgImg = isNight ? bgNightImg : bgDayImg;
      if (bgImg.complete && bgImg.naturalWidth > 0) {
        const cropX = bgImg.naturalWidth * 0.05;
        const cropY = bgImg.naturalHeight * 0.055;
        const cropW = bgImg.naturalWidth * 0.9;
        const cropH = bgImg.naturalHeight * 0.89;
        const panSpan = cfg.worldWidth <= LOGICAL_W ? 0 : 320;
        const camRatio =
          cfg.worldWidth <= LOGICAL_W
            ? 0
            : cameraX / Math.max(1, cfg.worldWidth - LOGICAL_W);
        const parCam = camRatio * panSpan;
        ctx.save();
        ctx.filter = isNight
          ? "brightness(0.58) contrast(1.08) saturate(0.88)"
          : `brightness(${cfg.brightnessDay}) contrast(1.04)`;
        ctx.drawImage(
          bgImg,
          cropX,
          cropY,
          cropW,
          cropH,
          -parCam,
          0,
          LOGICAL_W + panSpan,
          LOGICAL_H,
        );
        ctx.restore();
      }

      ctx.fillStyle = isNight
        ? "rgba(10, 18, 38, 0.34)"
        : "rgba(14, 24, 42, 0.16)";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 2. World Space: Textured Hand-Painted Ground & Crafted Platforms
      ctx.save();
      ctx.translate(-cameraX, 0);

      if (
        isGoldenBossArena &&
        imgGoldenFloor.complete &&
        imgGoldenFloor.naturalWidth > 0
      ) {
        // Single continuous Golden Crystal Stratum Floor across the 1360px Boss Arena (zero tile seams)
        ctx.save();
        ctx.fillStyle = "#2b160c";
        ctx.fillRect(0, cfg.groundY, cfg.worldWidth, LOGICAL_H - cfg.groundY);
        const srcX = imgGoldenFloor.naturalWidth * 0.015;
        const srcW = imgGoldenFloor.naturalWidth * 0.97;
        const srcY = imgGoldenFloor.naturalHeight * 0.305;
        const srcH = imgGoldenFloor.naturalHeight * 0.42;
        const destH = LOGICAL_H - cfg.groundY + 14;
        ctx.drawImage(
          imgGoldenFloor,
          srcX,
          srcY,
          srcW,
          srcH,
          0,
          cfg.groundY - 4,
          cfg.worldWidth,
          destH,
        );
        ctx.restore();
      } else if (
        cfg.isSafeZone &&
        imgVillageFloor.complete &&
        imgVillageFloor.naturalWidth > 0
      ) {
        // Seamless mirror-tiled snow-covered cobblestone street for all village maps
        ctx.save();
        ctx.fillStyle = "#2b1e16";
        ctx.fillRect(0, cfg.groundY, cfg.worldWidth, LOGICAL_H - cfg.groundY);
        const destH = LOGICAL_H - cfg.groundY + 28;
        const tileW = Math.round(
          destH * (imgVillageFloor.naturalWidth / Math.max(1, imgVillageFloor.naturalHeight)),
        );
        const stepW = Math.max(120, tileW - 4);
        const count = Math.ceil(cfg.worldWidth / stepW) + 1;
        for (let ti = 0; ti < count; ti += 1) {
          const tx = ti * stepW;
          ctx.save();
          if (ti % 2 === 1) {
            ctx.translate(tx + tileW, cfg.groundY - 22);
            ctx.scale(-1, 1);
            ctx.drawImage(imgVillageFloor, 0, 0, tileW, destH);
          } else {
            ctx.drawImage(imgVillageFloor, tx, cfg.groundY - 22, tileW, destH);
          }
          ctx.restore();
        }
        ctx.restore();
      } else {
        // Sculpted undulating snowdrift ground silhouette
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, cfg.groundY);
        for (let gx = 0; gx <= cfg.worldWidth; gx += 48) {
          const wave = Math.sin(gx * 0.018) * 3.5 + Math.cos(gx * 0.043) * 1.8;
          ctx.lineTo(gx, cfg.groundY + wave);
        }
        ctx.lineTo(cfg.worldWidth, LOGICAL_H);
        ctx.lineTo(0, LOGICAL_H);
        ctx.closePath();

        const groundGrad = ctx.createLinearGradient(0, cfg.groundY, 0, LOGICAL_H);
        groundGrad.addColorStop(0, cfg.groundTopColor);
        groundGrad.addColorStop(0.24, cfg.groundMidColor);
        groundGrad.addColorStop(1, cfg.groundDeepColor);
        ctx.fillStyle = groundGrad;
        ctx.fill();

        // Clip interior ground details cleanly to the sculpted snow bank
        ctx.clip();

        // Subtle tiled real cracked-ice texture overlay for frozen depth
        if (imgIceFloor.complete && imgIceFloor.naturalWidth > 0) {
          ctx.save();
          ctx.globalAlpha =
            route.id === "crossroads-lake"
              ? 0.42
              : route.id === "canyon-cave"
                ? 0.28
                : 0.16;
          const iceTileW = 360;
          for (let ix = 0; ix < cfg.worldWidth; ix += iceTileW) {
            ctx.drawImage(
              imgIceFloor,
              ix,
              cfg.groundY - 4,
              iceTileW + 2,
              LOGICAL_H - cfg.groundY + 10,
            );
          }
          ctx.restore();
        }

        // Layered sub-surface rocks, strata & frost cracks
        for (const d of groundDecor) {
          if (d.x < cameraX - 80 || d.x > cameraX + LOGICAL_W + 80) continue;
          // Embedded winter cobblestone / slate rock
          ctx.fillStyle =
            route.id === "canyon-cave"
              ? "rgba(42, 16, 34, 0.55)"
              : "rgba(30, 48, 72, 0.28)";
          ctx.beginPath();
          ctx.ellipse(
            d.x,
            cfg.groundY + d.rockYOff,
            d.rockW,
            d.rockH,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          // Snow rim on top of embedded stone
          ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(
            d.x,
            cfg.groundY + d.rockYOff,
            d.rockW * 0.72,
            Math.PI * 1.15,
            Math.PI * 1.85,
          );
          ctx.stroke();

          // Frost crack or glowing cavern fissure
          if (d.hasCrack) {
            ctx.strokeStyle =
              route.id === "canyon-cave"
                ? "rgba(244, 63, 94, 0.48)"
                : "rgba(186, 230, 253, 0.42)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(d.x - 14, cfg.groundY + 12);
            ctx.lineTo(d.x + 2, cfg.groundY + 26);
            ctx.lineTo(d.x + 18, cfg.groundY + 20);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Bright crisp snow top contour + frost-dusted dry twigs / grass tufts
        ctx.save();
        ctx.strokeStyle =
          route.id === "canyon-cave"
            ? "rgba(245, 208, 254, 0.75)"
            : "rgba(255, 255, 255, 0.92)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let gx = 0; gx <= cfg.worldWidth; gx += 48) {
          const wave = Math.sin(gx * 0.018) * 3.5 + Math.cos(gx * 0.043) * 1.8;
          if (gx === 0) ctx.moveTo(gx, cfg.groundY + wave);
          else ctx.lineTo(gx, cfg.groundY + wave);
        }
        ctx.stroke();

        for (const d of groundDecor) {
          if (!d.hasTuft || d.x < cameraX - 50 || d.x > cameraX + LOGICAL_W + 50) {
            continue;
          }
          ctx.strokeStyle =
            route.id === "canyon-cave"
              ? "rgba(192, 132, 252, 0.55)"
              : "rgba(120, 96, 76, 0.65)";
          ctx.lineWidth = 1.8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(d.x, cfg.groundY + 2);
          ctx.lineTo(d.x - 5, cfg.groundY - d.tuftH);
          ctx.moveTo(d.x, cfg.groundY + 2);
          ctx.lineTo(d.x + 4, cfg.groundY - d.tuftH * 0.85);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Village Buildings (behind platforms, portals & NPCs)
      for (const bldg of cfg.buildings ?? []) {
        const bImg = buildingImages.get(bldg.id);
        if (!bImg || !bImg.complete || bImg.naturalWidth <= 0) continue;
        const drawH = bldg.height;
        const drawW = drawH * (bImg.naturalWidth / Math.max(1, bImg.naturalHeight));
        ctx.save();
        const warmGlow = ctx.createRadialGradient(
          bldg.x,
          bldg.y - 24,
          12,
          bldg.x,
          bldg.y - 24,
          drawW * 0.55,
        );
        warmGlow.addColorStop(0, "rgba(253, 224, 71, 0.24)");
        warmGlow.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = warmGlow;
        ctx.beginPath();
        ctx.ellipse(bldg.x, bldg.y, drawW * 0.55, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(bldg.x, bldg.y + 8);
        if (bldg.flip) ctx.scale(-1, 1);
        ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
        ctx.shadowBlur = 18;
        ctx.drawImage(bImg, -drawW / 2, -drawH, drawW, drawH);
        ctx.restore();
      }

      // Hand-Crafted Suspended Wooden/Stone Platforms with Wood Grain, Icicles & Sculpted Snowdrifts
      for (const pl of cfg.platforms) {
        if (pl.x + pl.w < cameraX - 60 || pl.x > cameraX + LOGICAL_W + 60) {
          continue;
        }
        ctx.save();
        // Soft drop shadow beneath platform
        ctx.fillStyle = "rgba(6, 10, 20, 0.34)";
        ctx.beginPath();
        ctx.roundRect(pl.x + 6, pl.y + 18, pl.w - 12, 10, 5);
        ctx.fill();

        // Hanging crystalline icicles along underside
        const icicleStep = 26;
        for (let ix = pl.x + 14; ix < pl.x + pl.w - 14; ix += icicleStep) {
          const ih = 10 + ((ix * 13) % 16);
          const icGrad = ctx.createLinearGradient(ix, pl.y + 18, ix, pl.y + 18 + ih);
          icGrad.addColorStop(0, "rgba(224, 242, 254, 0.88)");
          icGrad.addColorStop(1, "rgba(56, 189, 248, 0.25)");
          ctx.fillStyle = icGrad;
          ctx.beginPath();
          ctx.moveTo(ix - 4, pl.y + 17);
          ctx.lineTo(ix + 4, pl.y + 17);
          ctx.lineTo(ix, pl.y + 17 + ih);
          ctx.closePath();
          ctx.fill();
        }

        // Main timber / stone bridge body with vertical depth gradient
        const beamGrad = ctx.createLinearGradient(0, pl.y, 0, pl.y + 22);
        beamGrad.addColorStop(0, cfg.platformWoodColor);
        beamGrad.addColorStop(1, "#18100d");
        ctx.fillStyle = beamGrad;
        ctx.strokeStyle = "rgba(10, 6, 4, 0.85)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(pl.x, pl.y, pl.w, 22, 6);
        ctx.fill();
        ctx.stroke();

        // Plank grain lines & iron end-brackets with rivets
        ctx.strokeStyle = "rgba(255, 232, 200, 0.16)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pl.x + 10, pl.y + 9);
        ctx.lineTo(pl.x + pl.w - 10, pl.y + 9);
        ctx.moveTo(pl.x + 16, pl.y + 15);
        ctx.lineTo(pl.x + pl.w - 16, pl.y + 15);
        ctx.stroke();

        ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
        ctx.fillRect(pl.x + 12, pl.y + 2, 7, 18);
        ctx.fillRect(pl.x + pl.w - 19, pl.y + 2, 7, 18);
        ctx.fillStyle = "rgba(253, 224, 71, 0.45)";
        ctx.beginPath();
        ctx.arc(pl.x + 15.5, pl.y + 11, 2, 0, Math.PI * 2);
        ctx.arc(pl.x + pl.w - 15.5, pl.y + 11, 2, 0, Math.PI * 2);
        ctx.fill();

        // Sculpted fluffy scalloped snowdrift cap on top
        ctx.fillStyle = cfg.platformSnowColor;
        ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pl.x - 5, pl.y + 4);
        ctx.quadraticCurveTo(pl.x - 5, pl.y - 7, pl.x + 12, pl.y - 6);
        const puffs = Math.max(3, Math.floor(pl.w / 40));
        const puffW = (pl.w - 24) / puffs;
        for (let k = 0; k < puffs; k += 1) {
          const sx = pl.x + 12 + k * puffW;
          ctx.quadraticCurveTo(sx + puffW * 0.5, pl.y - 11, sx + puffW, pl.y - 6);
        }
        ctx.quadraticCurveTo(pl.x + pl.w + 5, pl.y - 7, pl.x + pl.w + 5, pl.y + 4);
        // Dripping snow scallops along front lip
        for (let k = puffs; k >= 1; k -= 1) {
          const sx = pl.x + 12 + (k - 1) * puffW;
          ctx.quadraticCurveTo(
            sx + puffW * 0.5,
            pl.y + (k % 2 === 0 ? 11 : 7),
            sx,
            pl.y + 4,
          );
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 3. Animated Winter Wood-Spirit Portals (12-frame AVIF sprite sheet)
      for (const p of cfg.portals) {
        const isNear = activePortalLocal?.id === p.id;
        const primary =
          p.accent === "gold"
            ? "#fde047"
            : p.accent === "violet"
              ? "#c084fc"
              : "#7dd3fc";

        ctx.save();
        const vortexY = p.y - 78;

        // Vertical light beacon when player steps close
        if (isNear && !isBossArenaSealed) {
          const beam = ctx.createLinearGradient(p.x - 46, 0, p.x + 46, 0);
          beam.addColorStop(0, "rgba(0,0,0,0)");
          beam.addColorStop(0.5, `${primary}44`);
          beam.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = beam;
          ctx.fillRect(p.x - 46, 0, 92, p.y);
        }

        // Soft ground & ambient portal glow
        const portalGlow = ctx.createRadialGradient(
          p.x,
          vortexY,
          14,
          p.x,
          vortexY,
          88,
        );
        portalGlow.addColorStop(0, `${primary}66`);
        portalGlow.addColorStop(0.55, `${primary}22`);
        portalGlow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = portalGlow;
        ctx.beginPath();
        ctx.arc(p.x, vortexY, 88, 0, Math.PI * 2);
        ctx.fill();

        // Draw Village Gate Portal or 12-frame Winter Wood-Spirit Portal sprite sheet
        if (
          p.variant === "village" &&
          imgVillagePortal.complete &&
          imgVillagePortal.naturalWidth > 0
        ) {
          const drawH = 184;
          const drawW =
            drawH *
            (imgVillagePortal.naturalWidth /
              Math.max(1, imgVillagePortal.naturalHeight));
          ctx.save();
          ctx.shadowColor = primary;
          ctx.shadowBlur = isNear ? 24 : 12;
          ctx.drawImage(
            imgVillagePortal,
            p.x - drawW / 2,
            p.y - drawH + 6,
            drawW,
            drawH,
          );
          ctx.restore();
        } else if (
          imgPortalSheet.complete &&
          imgPortalSheet.naturalWidth >= 352 * 12
        ) {
          const frameCount = 12;
          const frameIdx = Math.floor(((t * 0.95) % 1) * frameCount);
          const fw = imgPortalSheet.naturalWidth / frameCount;
          const fh = imgPortalSheet.naturalHeight;
          ctx.save();
          ctx.shadowColor = primary;
          ctx.shadowBlur = isNear ? 22 : 12;
          ctx.drawImage(
            imgPortalSheet,
            frameIdx * fw,
            0,
            fw,
            fh,
            p.x - 84,
            p.y - 162,
            168,
            168,
          );
          ctx.restore();
        }

        // Rising floating rune motes around portal
        for (let rm = 0; rm < 6; rm += 1) {
          const frac = (t * 0.45 + rm / 6) % 1;
          const rx = p.x + Math.sin(t * 2.4 + rm * 1.9) * 34;
          const ry = p.y - 16 - frac * 128;
          ctx.fillStyle = primary;
          ctx.globalAlpha = Math.sin(frac * Math.PI) * 0.85;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Sealed Golden Barrier Chains over Portal during Golden Worm Boss Fight!
        if (isBossArenaSealed) {
          ctx.strokeStyle = "#f59e0b";
          ctx.shadowColor = "#fde047";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(p.x - 42, p.y - 128);
          ctx.lineTo(p.x + 42, p.y - 16);
          ctx.moveTo(p.x + 42, p.y - 128);
          ctx.lineTo(p.x - 42, p.y - 16);
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.fillStyle = "rgba(24, 12, 4, 0.9)";
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, vortexY, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#fde047";
          ctx.font = 'bold 14px "Noto Serif TC", serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("封", p.x, vortexY);
        }

        // Floating Portal Label Pill
        const label = isBossArenaSealed
          ? silentBoss?.active
            ? "🔒 封印中：擊敗「負罪之劍・凱」解除"
            : "🔒 封印中：擊敗黃金蚯蚓王解除"
          : isNear
            ? `[E] ${p.label}`
            : p.label;
        ctx.font = 'bold 14px "Noto Serif TC", serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = isNear ? "rgba(15, 23, 42, 0.94)" : "rgba(15, 23, 42, 0.82)";
        ctx.strokeStyle = primary;
        ctx.lineWidth = isNear ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.roundRect(p.x - tw / 2 - 14, p.y - 190, tw + 28, 28, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isNear ? "#fef08a" : "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, p.x, p.y - 176);
        ctx.restore();
      }

      // 3.5 Village NPCs (with warm lantern pool & interactive prompt; evacuated during boss fight)
      for (const npc of silentBoss?.active ? [] : (cfg.npcs ?? [])) {
        const npcImg = npcImages.get(npc.id);
        const isNearNpc = activeNpcLocal?.id === npc.id;
        ctx.save();

        const aura = ctx.createRadialGradient(
          npc.x,
          npc.y - 45,
          6,
          npc.x,
          npc.y - 45,
          76,
        );
        aura.addColorStop(0, "rgba(253, 224, 71, 0.34)");
        aura.addColorStop(0.55, "rgba(245, 158, 11, 0.14)");
        aura.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(npc.x, npc.y - 45, 76, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(8, 12, 20, 0.45)";
        ctx.beginPath();
        ctx.ellipse(npc.x, npc.y + 2, 28, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        if (npcImg && npcImg.complete && npcImg.naturalWidth > 0) {
          if (npc.isHiddenBossTrigger && imgSwordIdle.complete && imgSwordIdle.naturalWidth > 0) {
            const fc = Math.max(1, Math.round(imgSwordIdle.naturalWidth / imgSwordIdle.naturalHeight));
            const fw = imgSwordIdle.naturalWidth / fc;
            const fh = imgSwordIdle.naturalHeight;
            const fIdx = Math.floor(((t / 1.2) % 1) * fc);
            const drawH = 148;
            ctx.save();
            ctx.translate(npc.x, npc.y + 12);
            if (npc.facing > 0) ctx.scale(-1, 1);
            ctx.shadowColor = isNearNpc ? "rgba(125, 211, 252, 0.85)" : "rgba(56, 189, 248, 0.45)";
            ctx.shadowBlur = isNearNpc ? 18 : 10;
            ctx.drawImage(imgSwordIdle, fIdx * fw, 0, fw, fh, -drawH / 2, -drawH, drawH, drawH);
            ctx.restore();
          } else {
            const drawH = 104;
            const drawW =
              drawH * (npcImg.naturalWidth / Math.max(1, npcImg.naturalHeight));
            ctx.save();
            ctx.translate(npc.x, npc.y + 2);
            if (npc.facing > 0) ctx.scale(-1, 1);
            ctx.shadowColor = isNearNpc
              ? "rgba(253, 224, 71, 0.8)"
              : "rgba(251, 191, 36, 0.35)";
            ctx.shadowBlur = isNearNpc ? 18 : 10;
            ctx.drawImage(npcImg, -drawW / 2, -drawH, drawW, drawH);
            ctx.restore();
          }
        }

        const npcLabel = isNearNpc ? `[E] 與 ${npc.name} 交談` : npc.name;
        ctx.font = 'bold 13px "Noto Serif TC", serif';
        const ntw = ctx.measureText(npcLabel).width;
        const plateTop = npc.isHiddenBossTrigger ? npc.y - 166 : npc.y - 134;
        ctx.fillStyle = isNearNpc
          ? "rgba(42, 24, 8, 0.94)"
          : "rgba(15, 23, 42, 0.84)";
        ctx.strokeStyle = isNearNpc ? "#fde047" : "rgba(251, 191, 36, 0.55)";
        ctx.lineWidth = isNearNpc ? 2 : 1.2;
        ctx.beginPath();
        ctx.roundRect(npc.x - ntw / 2 - 12, plateTop, ntw + 24, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isNearNpc ? "#fef08a" : "#fde68a";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(npcLabel, npc.x, plateTop + 12);
        ctx.restore();
      }

      // 3.75 Silent Magic Swordsman Hidden Boss Rendering (10 Animated AVIF Sheets)
      if (silentBoss && silentBoss.active) {
        const sb = silentBoss;
        for (const sx of sb.spikeXs) {
          if (sb.spikeWarn > 0) {
            ctx.save();
            ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
            ctx.fillRect(sx - 44, cfg.groundY - 210, 88, 210);
            ctx.setLineDash([6, 5]);
            ctx.strokeStyle = "#7dd3fc";
            ctx.lineWidth = 2;
            ctx.strokeRect(sx - 44, cfg.groundY - 210, 88, 210);
            ctx.restore();
          } else if (sb.spikeActive > 0 && imgFxIceSpike.complete && imgFxIceSpike.naturalWidth > 0) {
            const fw = imgFxIceSpike.naturalWidth / 12;
            const fh = imgFxIceSpike.naturalHeight;
            const fIdx = Math.min(11, Math.floor((1 - sb.spikeActive / 0.65) * 12));
            ctx.drawImage(
              imgFxIceSpike,
              fIdx * fw,
              0,
              fw,
              fh,
              sx - 92,
              cfg.groundY - 195,
              184,
              195,
            );
          }
        }

        // Purple Lightning Warning & Strikes (紫電落雷)
        for (const lx of sb.lightningXs) {
          if (sb.lightningWarn > 0) {
            ctx.save();
            ctx.fillStyle = "rgba(168, 85, 247, 0.24)";
            ctx.fillRect(lx - 36, 0, 72, cfg.groundY);
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle = "#d8b4fe";
            ctx.lineWidth = 2;
            ctx.strokeRect(lx - 36, 0, 72, cfg.groundY);
            ctx.restore();
          } else if (sb.lightningActive > 0) {
            ctx.save();
            const grad = ctx.createLinearGradient(lx - 42, 0, lx + 42, 0);
            grad.addColorStop(0, "rgba(168, 85, 247, 0)");
            grad.addColorStop(0.5, "rgba(233, 213, 255, 0.95)");
            grad.addColorStop(1, "rgba(168, 85, 247, 0)");
            ctx.fillStyle = grad;
            ctx.fillRect(lx - 42, 0, 84, cfg.groundY);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(lx, 0);
            for (let ly = 45; ly < cfg.groundY; ly += 45) {
              ctx.lineTo(lx + (Math.random() - 0.5) * 26, ly);
            }
            ctx.lineTo(lx, cfg.groundY);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Ultimate Sky-Blade Judgement Pillars (終式・天劍裁決)
        for (const jx of sb.judgementXs) {
          if (sb.judgementWarn > 0) {
            ctx.save();
            ctx.fillStyle = "rgba(56, 189, 248, 0.26)";
            ctx.fillRect(jx - 48, 0, 96, cfg.groundY);
            ctx.setLineDash([10, 5]);
            ctx.strokeStyle = "#bae6fd";
            ctx.lineWidth = 2.5;
            ctx.strokeRect(jx - 48, 0, 96, cfg.groundY);
            ctx.restore();
          } else if (sb.judgementActive > 0) {
            ctx.save();
            const jGrad = ctx.createLinearGradient(jx - 56, 0, jx + 56, 0);
            jGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
            jGrad.addColorStop(0.35, "rgba(125, 211, 252, 0.78)");
            jGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.98)");
            jGrad.addColorStop(0.65, "rgba(125, 211, 252, 0.78)");
            jGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
            ctx.fillStyle = jGrad;
            ctx.fillRect(jx - 56, 0, 112, cfg.groundY);
            ctx.restore();
          }
        }

        if (sb.action === "thrust") {
          const thrustProg = sb.actionTimer / sb.actionDur;
          ctx.save();
          if (!sb.didStrike) {
            const chargeP = Math.min(1, sb.actionTimer / (sb.actionDur * 0.44));
            const tipX = sb.x + sb.facing * 22;
            const tipY = sb.y - 62;
            const reachX = sb.x + sb.facing * 450;

            // Holy sanctuary corridor telegraph
            const pathGrad = ctx.createLinearGradient(tipX, 0, reachX, 0);
            pathGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.22 + chargeP * 0.36).toFixed(2)})`);
            pathGrad.addColorStop(0.75, `rgba(253, 224, 71, ${(0.12 + chargeP * 0.22).toFixed(2)})`);
            pathGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
            ctx.fillStyle = pathGrad;
            ctx.fillRect(
              sb.facing > 0 ? tipX : reachX,
              tipY - 22,
              428,
              44,
            );

            // Ground golden sanctuary line
            ctx.strokeStyle = `rgba(253, 224, 71, ${(0.4 + chargeP * 0.5).toFixed(2)})`;
            ctx.shadowColor = "#f59e0b";
            ctx.shadowBlur = 14;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(sb.x, cfg.groundY - 4);
            ctx.lineTo(reachX, cfg.groundY - 4);
            ctx.stroke();

            // Rotating sacred magic circle around blade tip
            const ringR = 26 + chargeP * 22;
            ctx.save();
            ctx.translate(tipX, tipY);
            ctx.rotate(t * 4.5 * sb.facing);
            ctx.strokeStyle = `rgba(254, 249, 195, ${(0.45 + chargeP * 0.5).toFixed(2)})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.arc(0, 0, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.rotate(-t * 8 * sb.facing);
            ctx.strokeStyle = `rgba(251, 191, 36, ${(0.5 + chargeP * 0.45).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(0, 0, ringR * 0.65, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            // Converging holy light rays
            for (let rIdx = 0; rIdx < 6; rIdx += 1) {
              const ang = (rIdx / 6) * Math.PI * 2 + t * 2.2;
              const outerR = (1 - chargeP * 0.55) * 64 + 14;
              ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(tipX + Math.cos(ang) * outerR, tipY + Math.sin(ang) * outerR);
              ctx.lineTo(tipX + Math.cos(ang) * 10, tipY + Math.sin(ang) * 10);
              ctx.stroke();
            }

            // Radiant 4-point holy star glint at blade tip
            const starR = 16 + chargeP * 22;
            ctx.fillStyle = "#fef9c3";
            ctx.beginPath();
            ctx.moveTo(tipX, tipY - starR);
            ctx.lineTo(tipX + starR * 0.22, tipY - starR * 0.22);
            ctx.lineTo(tipX + starR, tipY);
            ctx.lineTo(tipX + starR * 0.22, tipY + starR * 0.22);
            ctx.lineTo(tipX, tipY + starR);
            ctx.lineTo(tipX - starR * 0.22, tipY + starR * 0.22);
            ctx.lineTo(tipX - starR, tipY);
            ctx.lineTo(tipX - starR * 0.22, tipY - starR * 0.22);
            ctx.closePath();
            ctx.fill();
          } else if (thrustProg < 0.84) {
            // Tapered Holy Lance beam + spearhead during dash
            const tailX = sb.x - sb.facing * 290;
            const headX = sb.x + sb.facing * 92;
            const beamY = sb.y - 62;
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "#fbbf24";
            ctx.shadowBlur = 22;

            const beamGrad = ctx.createLinearGradient(tailX, 0, headX, 0);
            beamGrad.addColorStop(0, "rgba(253, 224, 71, 0)");
            beamGrad.addColorStop(0.55, "rgba(253, 224, 71, 0.78)");
            beamGrad.addColorStop(0.85, "rgba(254, 249, 195, 0.95)");
            beamGrad.addColorStop(1, "rgba(255, 255, 255, 1)");
            ctx.fillStyle = beamGrad;
            ctx.beginPath();
            ctx.moveTo(tailX, beamY - 8);
            ctx.lineTo(sb.x + sb.facing * 36, beamY - 22);
            ctx.lineTo(headX, beamY);
            ctx.lineTo(sb.x + sb.facing * 36, beamY + 22);
            ctx.lineTo(tailX, beamY + 8);
            ctx.closePath();
            ctx.fill();

            // Pure white inner lance core
            ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
            ctx.beginPath();
            ctx.moveTo(sb.x - sb.facing * 180, beamY - 3);
            ctx.lineTo(sb.x + sb.facing * 34, beamY - 9);
            ctx.lineTo(headX - sb.facing * 8, beamY);
            ctx.lineTo(sb.x + sb.facing * 34, beamY + 9);
            ctx.lineTo(sb.x - sb.facing * 180, beamY + 3);
            ctx.closePath();
            ctx.fill();

            // Trailing golden shockwave rings along the dash
            for (let k = 0; k < 2; k += 1) {
              const rx = sb.x - sb.facing * (70 + k * 95);
              ctx.strokeStyle = `rgba(254, 240, 138, ${(0.55 - k * 0.2).toFixed(2)})`;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.ellipse(rx, beamY, 10, 32 - k * 6, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else {
            // End-of-dash Holy Radiance Burst (using golden starburst sheets + cross flare)
            const burstP = Math.min(1, (thrustProg - 0.84) / 0.16);
            const burstX = Math.max(
              120,
              Math.min(cfg.worldWidth - 120, sb.x + sb.facing * 48),
            );
            const burstY = sb.y - 58;
            ctx.globalCompositeOperation = "lighter";

            if (imgFxGoldStarburst.complete && imgFxGoldStarburst.naturalWidth > 0) {
              const fc = Math.max(
                1,
                Math.round(imgFxGoldStarburst.naturalWidth / imgFxGoldStarburst.naturalHeight),
              );
              const fw = imgFxGoldStarburst.naturalWidth / fc;
              const fh = imgFxGoldStarburst.naturalHeight;
              const fIdx = Math.min(fc - 1, Math.floor(burstP * fc));
              ctx.drawImage(
                imgFxGoldStarburst,
                fIdx * fw,
                0,
                fw,
                fh,
                burstX - 115,
                burstY - 115,
                230,
                230,
              );
            }
            if (imgFxGoldFirework.complete && imgFxGoldFirework.naturalWidth > 0) {
              const fc = Math.max(
                1,
                Math.round(imgFxGoldFirework.naturalWidth / imgFxGoldFirework.naturalHeight),
              );
              const fw = imgFxGoldFirework.naturalWidth / fc;
              const fh = imgFxGoldFirework.naturalHeight;
              const fIdx = Math.min(fc - 1, Math.floor(burstP * fc));
              ctx.drawImage(
                imgFxGoldFirework,
                fIdx * fw,
                0,
                fw,
                fh,
                burstX - 135,
                burstY - 135,
                270,
                270,
              );
            }

            // Vertical & horizontal sacred cross flare
            const flareAlpha = Math.max(0, 1 - burstP);
            ctx.fillStyle = `rgba(254, 249, 195, ${(flareAlpha * 0.78).toFixed(2)})`;
            ctx.fillRect(burstX - 6, burstY - 120, 12, 240);
            ctx.fillRect(burstX - 110, burstY - 5, 220, 10);
          }
          ctx.restore();
        }

        const sheetMap: Record<SilentBossAction, HTMLImageElement> = {
          idle: imgSwordIdle,
          walk: imgSwordWalk,
          run: imgSwordRun,
          thrust: imgSwordThrust,
          cleave: imgSwordCleave,
          sweep: imgSwordSweep,
          frostquake: imgSwordFrostquake,
          crescent: imgSwordCrescent,
          lightning: imgSwordLightning,
          ultimate: imgSwordUltimate,
        };
        const activeSheet = sheetMap[sb.action];
        if (activeSheet.complete && activeSheet.naturalWidth > 0) {
          const fc = Math.max(1, Math.round(activeSheet.naturalWidth / activeSheet.naturalHeight));
          const fw = activeSheet.naturalWidth / fc;
          const fh = activeSheet.naturalHeight;
          const fIdx =
            sb.action === "idle" || sb.action === "walk" || sb.action === "run"
              ? Math.floor(
                  ((t / (sb.action === "idle" ? 1.2 : sb.action === "walk" ? 0.96 : 0.56)) % 1) * fc,
                )
              : Math.min(fc - 1, Math.floor((sb.actionTimer / sb.actionDur) * fc));
          const drawSize = sb.action === "ultimate" ? 215 : 185;
          ctx.save();
          ctx.translate(sb.x, sb.y + 18);
          if (sb.facing > 0) ctx.scale(-1, 1);
          ctx.shadowColor =
            sb.action === "thrust"
              ? "rgba(253, 224, 71, 0.92)"
              : sb.action === "lightning"
                ? "rgba(192, 132, 252, 0.85)"
                : "rgba(56, 189, 248, 0.78)";
          ctx.shadowBlur = 20;
          if (sb.hitFlash > 0) {
            ctx.filter = "brightness(1.85) contrast(1.1)";
          }
          ctx.drawImage(
            activeSheet,
            fIdx * fw,
            0,
            fw,
            fh,
            -drawSize / 2,
            -drawSize,
            drawSize,
            drawSize,
          );
          ctx.restore();
        } else if (imgSilentBoss.complete && imgSilentBoss.naturalWidth > 0) {
          const drawH = 152;
          const drawW =
            drawH * (imgSilentBoss.naturalWidth / Math.max(1, imgSilentBoss.naturalHeight));
          ctx.save();
          ctx.translate(sb.x, sb.y + 4);
          if (sb.facing > 0) ctx.scale(-1, 1);
          ctx.drawImage(imgSilentBoss, -drawW / 2, -drawH, drawW, drawH);
          ctx.restore();
        }

        for (const b of sb.bolts) {
          const dir = b.vx >= 0 ? 1 : -1;
          const spriteImg =
            b.kind === "crescent"
              ? imgFxKaiCrescent
              : b.kind === "flying"
                ? imgFxKaiFlying
                : imgFxKaiSoulOrb;
          if (spriteImg.complete && spriteImg.naturalWidth > 0) {
            const drawH = b.kind === "soulOrb" ? 68 : 96;
            const drawW =
              drawH * (spriteImg.naturalWidth / Math.max(1, spriteImg.naturalHeight));
            ctx.save();
            ctx.translate(b.x, b.y);
            if (dir > 0) ctx.scale(-1, 1);
            if (b.vy !== 0) {
              ctx.rotate(-Math.atan2(b.vy, Math.abs(b.vx)));
            }
            ctx.shadowColor =
              b.kind === "soulOrb"
                ? "rgba(52, 211, 153, 0.8)"
                : "rgba(251, 146, 60, 0.85)";
            ctx.shadowBlur = 16;
            ctx.drawImage(spriteImg, -drawW / 2, -drawH / 2, drawW, drawH);
            ctx.restore();
          } else if (imgFxIceComet.complete && imgFxIceComet.naturalWidth > 0) {
            const fw = imgFxIceComet.naturalWidth / 12;
            const fh = imgFxIceComet.naturalHeight;
            const fIdx = Math.floor((t * 20) % 12);
            const ang = Math.atan2(b.vy, b.vx) + Math.PI;
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(ang);
            ctx.drawImage(imgFxIceComet, fIdx * fw, 0, fw, fh, -46, -46, 92, 92);
            ctx.restore();
          }
        }
      }

      // 4. Heal Orbs (Luminous Warm Ember Hearts)
      for (const orb of orbs) {
        const bob = Math.sin(t * 6 + orb.x) * 4;
        ctx.save();
        const og = ctx.createRadialGradient(orb.x, orb.y + bob, 2, orb.x, orb.y + bob, 20);
        og.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        og.addColorStop(0.45, "rgba(253, 224, 71, 0.78)");
        og.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y + bob, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Route-Differentiated Storybook Enemies & Night-Only Black Unreached Wraith
      for (const en of enemies) {
        if (!en.alive) continue;
        ctx.save();
        if (
          en.kind === "slime" ||
          en.kind === "frostWolf" ||
          en.kind === "spider" ||
          en.kind === "woodClaw" ||
          en.kind === "worm" ||
          en.kind === "goldenWorm"
        ) {
          ctx.fillStyle = "rgba(8, 12, 24, 0.44)";
          ctx.beginPath();
          ctx.ellipse(en.x, en.baseY + 2, en.w * 0.48, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (en.kind === "goldenWorm") {
          // Golden Earthworm King BOSS: Head stays at en.x; Tail erupts separately at en.bossTailX!
          const headSheet =
            en.bossAction === "intro_roar"
              ? imgGoldenRoar
              : en.bossAction === "emerge"
                ? imgGoldenEmerge
                : en.bossAction === "fireball"
                  ? imgGoldenFireball
                  : en.bossAction === "bite"
                    ? imgGoldenBite
                    : en.bossAction === "headbutt"
                      ? imgGoldenHeadbutt
                      : en.bossAction === "dive"
                        ? imgGoldenDive
                        : en.bossAction === "needles"
                          ? imgGoldenNeedles
                          : en.bossAction === "whirlwind"
                            ? imgGoldenWhirlwind
                            : imgGoldenIdle;

          const frameCount = 12;
          const headProg =
            en.bossAction === "idle" || en.bossAction === "tailwhip"
              ? (t * 0.95) % 1
              : en.bossAction === "intro_roar"
                ? (en.bossActionTimer * 0.9) % 1
                : en.bossAction === "whirlwind"
                  ? (en.bossActionTimer * 1.9) % 1
                  : Math.min(0.999, en.bossActionTimer / Math.max(0.1, en.bossActionDuration));
          const headFrameIdx = Math.floor(headProg * frameCount);
          const bossScale = en.bossAction === "intro_roar" ? 1.18 : 1;

          // Telegraph on ground during "dive" burrow before vertical eruption!
          if (en.bossAction === "dive" && headProg < 0.44) {
            ctx.save();
            const pulse = 0.5 + Math.sin(t * 28) * 0.35;
            ctx.fillStyle = `rgba(249, 115, 22, ${0.32 * pulse})`;
            ctx.strokeStyle = "#fde047";
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.ellipse(en.bossDiveTargetX, en.baseY + 2, 92, 18, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.font = 'bold 12px "Noto Serif TC", serif';
            ctx.textAlign = "center";
            ctx.fillStyle = "#fef08a";
            ctx.fillText("⚠ 垂直鑽地突襲！", en.bossDiveTargetX, en.baseY - 28);
            ctx.restore();
          }

          const hideDuringBurrow = en.bossAction === "dive" && headProg < 0.44;
          if (!hideDuringBurrow) {
            ctx.save();
            // Golden aura behind the Head
            const ga = ctx.createRadialGradient(
              en.x,
              en.y - 68,
              10,
              en.x,
              en.y - 68,
              en.bossAction === "intro_roar" ? 132 : 96,
            );
            ga.addColorStop(0, "rgba(253, 224, 71, 0.65)");
            ga.addColorStop(0.55, "rgba(245, 158, 11, 0.28)");
            ga.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = ga;
            ctx.beginPath();
            ctx.arc(
              en.x,
              en.y - 68,
              en.bossAction === "intro_roar" ? 132 : 96,
              0,
              Math.PI * 2,
            );
            ctx.fill();

            ctx.translate(en.x, en.y);
            ctx.scale(-en.facing * bossScale, bossScale);
            if (en.hitFlash > 0) ctx.filter = "brightness(2.2)";
            ctx.shadowColor = "#fbbf24";
            ctx.shadowBlur = 22;

            if (headSheet.complete && headSheet.naturalWidth >= 352 * 12) {
              const fw = headSheet.naturalWidth / frameCount;
              const fh = headSheet.naturalHeight;
              ctx.drawImage(
                headSheet,
                headFrameIdx * fw,
                0,
                fw,
                fh,
                -94,
                -176,
                188,
                188,
              );
            } else if (imgGoldenWorm.complete && imgGoldenWorm.naturalWidth > 0) {
              ctx.drawImage(imgGoldenWorm, -68, -110, 136, 112);
            }
            ctx.restore();
          }

          // Separate Erupting Golden Tail(s) during "tailwhip"!
          if (en.bossAction === "tailwhip") {
            const tailProg = Math.min(
              0.999,
              en.bossActionTimer / Math.max(0.1, en.bossActionDuration),
            );
            const tailPositions =
              en.bossTailX2 !== null
                ? [en.bossTailX, en.bossTailX2]
                : [en.bossTailX];
            for (const tx of tailPositions) {
              ctx.save();
              const pulse = 0.55 + Math.sin(t * 24) * 0.35;
              ctx.fillStyle = `rgba(251, 191, 36, ${tailProg < 0.48 ? 0.35 * pulse : 0.18})`;
              ctx.strokeStyle = "#fde047";
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.ellipse(tx, en.baseY + 2, 88, 16, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (tailProg < 0.46) {
                ctx.font = 'bold 12px "Noto Serif TC", serif';
                ctx.textAlign = "center";
                ctx.fillStyle = "#fef08a";
                ctx.fillText("⚠ 巨尾鑽出！", tx, en.baseY - 26);
              } else if (
                imgGoldenTailwhip.complete &&
                imgGoldenTailwhip.naturalWidth >= 352 * 12
              ) {
                const tailAnim = Math.min(0.999, (tailProg - 0.44) / 0.56);
                const tailFrame = Math.floor(tailAnim * frameCount);
                const fw = imgGoldenTailwhip.naturalWidth / frameCount;
                const fh = imgGoldenTailwhip.naturalHeight;
                ctx.translate(tx, en.baseY);
                ctx.scale(-en.facing, 1);
                ctx.shadowColor = "#fbbf24";
                ctx.shadowBlur = 20;
                ctx.drawImage(
                  imgGoldenTailwhip,
                  tailFrame * fw,
                  0,
                  fw,
                  fh,
                  -90,
                  -168,
                  180,
                  180,
                );
              }
              ctx.restore();
            }
          }
        } else if (en.kind === "worm") {
          // Regular Snow Earthworm Mob
          const stretch = 1 + Math.sin(en.phase * 2.5) * 0.09;
          ctx.save();
          ctx.translate(en.x, en.y);
          ctx.scale(en.facing * stretch, 2 - stretch);
          if (en.hitFlash > 0) ctx.filter = "brightness(2.2)";
          const wSrc =
            earthwormCutout ??
            (imgEarthworm.complete && imgEarthworm.naturalWidth > 0
              ? imgEarthworm
              : null);
          if (wSrc) {
            ctx.drawImage(wSrc, -32, -46, 64, 48);
          }
          ctx.restore();
        } else if (en.kind === "wraith") {
          // Pitch-Black Chase Ghost / Black Unreached Wraith (Night-Only Strongest Enemy)
          const floatY = Math.sin(en.phase * 1.15) * 8;
          ctx.save();
          ctx.translate(en.x, en.y - en.h * 0.5 + floatY);

          // Eerie dark void aura & drifting black smoke wisps
          const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 56);
          aura.addColorStop(0, "rgba(15, 23, 42, 0.9)");
          aura.addColorStop(0.55, "rgba(30, 27, 75, 0.48)");
          aura.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 56, 0, Math.PI * 2);
          ctx.fill();

          for (let w = 0; w < 4; w += 1) {
            const ang = t * 2.4 + (w * Math.PI) / 2;
            const wx = Math.cos(ang) * 34;
            const wy = Math.sin(ang) * 20 + 6;
            ctx.fillStyle = "rgba(5, 7, 15, 0.85)";
            ctx.beginPath();
            ctx.arc(wx, wy, 5 + Math.sin(t * 5 + w) * 2, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.scale(en.facing, 1);
          if (en.hitFlash > 0) ctx.filter = "brightness(2.4)";

          // Tattered pitch-black void cloak with undulating shadow tendrils
          const sway = Math.sin(t * 4 + en.phase) * 5;
          ctx.fillStyle = "#03050a";
          ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
          ctx.lineWidth = 1.4;
          ctx.shadowColor = "#000000";
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.moveTo(0, -40);
          ctx.bezierCurveTo(24, -36, 26, -6, 22, 18);
          ctx.lineTo(28 + sway, 38);
          ctx.lineTo(13, 28);
          ctx.lineTo(7 + sway * 0.6, 42);
          ctx.lineTo(-2, 30);
          ctx.lineTo(-11 - sway * 0.6, 44);
          ctx.lineTo(-18, 28);
          ctx.lineTo(-29 - sway, 39);
          ctx.bezierCurveTo(-26, -4, -24, -36, 0, -40);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Gnarled shadowy claw hands reaching forward (like chase monster)
          const clawReach = Math.sin(t * 5) * 4;
          ctx.strokeStyle = "#020408";
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          for (const cy of [-6, 4]) {
            ctx.beginPath();
            ctx.moveTo(14, cy);
            ctx.quadraticCurveTo(28, cy - 4, 34 + clawReach, cy - 8);
            ctx.moveTo(27, cy - 1);
            ctx.lineTo(36 + clawReach, cy + 1);
            ctx.moveTo(25, cy + 2);
            ctx.lineTo(33 + clawReach, cy + 7);
            ctx.stroke();
          }

          // Piercing glowing pale-white chase eyes under hood
          ctx.fillStyle = "#f8fafc";
          ctx.shadowColor = "#e0f2fe";
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.ellipse(5, -20, 3.6, 4.8, -0.15, 0, Math.PI * 2);
          ctx.ellipse(15, -19, 3.2, 4.4, 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // 12-Frame Animated Storybook Mob Sprite Sheets (all non-wraith/non-worm mobs)
          const mobSheet =
            en.kind === "slime"
              ? imgMobCaterpillar
              : en.kind === "crow"
                ? imgMobIceMoth
                : en.kind === "frostWolf"
                  ? imgMobCrystalBeetle
                  : en.kind === "lanternWisp"
                    ? imgMobGhostLantern
                    : en.kind === "crystalBat"
                      ? imgMobBoneBat
                      : en.kind === "spider"
                        ? imgMobSpider
                        : en.kind === "woodClaw"
                          ? imgMobWoodClaw
                          : imgMobBlueCandle;

          const isFloat =
            en.kind === "crow" ||
            en.kind === "iceSprite" ||
            en.kind === "lanternWisp" ||
            en.kind === "crystalBat";
          const floatY = isFloat ? Math.sin(en.phase * 1.3) * 6 : 0;
          const drawSize =
            en.kind === "frostWolf" || en.kind === "woodClaw"
              ? 96
              : en.kind === "spider" || en.kind === "lanternWisp"
                ? 88
                : 82;

          ctx.save();
          ctx.translate(
            en.x,
            isFloat ? en.y - en.h * 0.5 + floatY : en.y + 4,
          );
          ctx.scale(-en.facing, 1);
          if (en.hitFlash > 0) ctx.filter = "brightness(2.2)";
          ctx.shadowColor =
            en.kind === "lanternWisp" || en.kind === "iceSprite"
              ? "#2dd4bf"
              : en.kind === "spider"
                ? "#fb7185"
                : "#7dd3fc";
          ctx.shadowBlur = 12;

          if (mobSheet.complete && mobSheet.naturalWidth >= 352 * 12) {
            const frameCount = 12;
            const frameIdx = Math.floor(
              ((t * 0.92 + en.phase * 0.12) % 1) * frameCount,
            );
            const fw = mobSheet.naturalWidth / frameCount;
            const fh = mobSheet.naturalHeight;
            ctx.drawImage(
              mobSheet,
              frameIdx * fw,
              0,
              fw,
              fh,
              -drawSize / 2,
              isFloat ? -drawSize / 2 : -drawSize + 8,
              drawSize,
              drawSize,
            );
          }
          ctx.restore();
        }

        // Ornate Framed Enemy HP Bar (Golden Worm uses the dedicated bottom Boss HUD bar so its sprite stays unobstructed)
        if (en.kind !== "goldenWorm") {
          const isElite = en.kind === "wraith";
          const barW = isElite ? 78 : 48;
          const barY = en.y - (isElite ? en.h + 18 : en.h + 16);
          if (isElite) {
            ctx.font = 'bold 11px "Noto Serif TC", serif';
            ctx.textAlign = "center";
            ctx.fillStyle = "#e2e8f0";
            ctx.fillText("★ 未至者遊魂", en.x, barY - 6);
          }
          ctx.fillStyle = "rgba(9, 13, 24, 0.85)";
          ctx.strokeStyle = isElite
            ? "rgba(253, 224, 71, 0.7)"
            : "rgba(255, 255, 255, 0.25)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(en.x - barW / 2, barY, barW, 8, 4);
          ctx.fill();
          ctx.stroke();

          const hpRatio = Math.max(0, en.hp / en.maxHp);
          if (hpRatio > 0) {
            const hpGrad = ctx.createLinearGradient(
              en.x - barW / 2,
              0,
              en.x + barW / 2,
              0,
            );
            if (isElite) {
              hpGrad.addColorStop(0, "#a855f7");
              hpGrad.addColorStop(1, "#f43f5e");
            } else {
              hpGrad.addColorStop(0, "#e11d48");
              hpGrad.addColorStop(1, "#fb923c");
            }
            ctx.fillStyle = hpGrad;
            ctx.beginPath();
            ctx.roundRect(
              en.x - barW / 2 + 1.5,
              barY + 1.5,
              Math.max(4, (barW - 3) * hpRatio),
              5,
              2.5,
            );
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 6. Dash Afterimages & Multi-Pose Player
      const idleSprite =
        playerCutout ??
        (imgPlayer.complete && imgPlayer.naturalWidth > 0 ? imgPlayer : null);
      const walkSprite =
        imgWalk.complete && imgWalk.naturalWidth > 0 ? imgWalk : idleSprite;
      const jumpSprite =
        imgJump.complete && imgJump.naturalWidth > 0 ? imgJump : walkSprite;
      const attackSprite =
        imgAttack.complete && imgAttack.naturalWidth > 0 ? imgAttack : idleSprite;

      const isAttacking = player.attackAnimTimer > 0;
      const isRunning = player.grounded && Math.abs(player.vx) > 28;
      const activePlayerSprite = isAttacking
        ? attackSprite
        : !player.grounded
          ? jumpSprite
          : isRunning && Math.sin(player.walkPhase) >= 0
            ? walkSprite
            : idleSprite;

      for (const g of ghosts) {
        if (!walkSprite) continue;
        const sw =
          walkSprite instanceof HTMLCanvasElement
            ? walkSprite.width
            : walkSprite.naturalWidth;
        const sh =
          walkSprite instanceof HTMLCanvasElement
            ? walkSprite.height
            : walkSprite.naturalHeight;
        const drawH = 88;
        const drawW = drawH * (sw / Math.max(1, sh));
        ctx.save();
        ctx.globalAlpha = (g.life / 0.18) * 0.42;
        ctx.translate(g.x, g.y + 2);
        ctx.scale(g.facing, 1);
        ctx.filter = "brightness(1.6) sepia(0.8) hue-rotate(-10deg)";
        ctx.drawImage(walkSprite, -drawW / 2, -drawH, drawW, drawH);
        ctx.restore();
      }

      {
        const blink = player.invuln > 0 && Math.floor(t * 18) % 2 === 0;
        if (!blink) {
          ctx.save();
          // Altitude-responsive ground shadow
          const alt = Math.max(0, cfg.groundY - player.y);
          const shadowScale = Math.max(0.45, 1 - alt * 0.0022);
          ctx.fillStyle = `rgba(8, 12, 24, ${0.46 * shadowScale})`;
          ctx.beginPath();
          ctx.ellipse(
            player.x,
            player.grounded ? player.y + 2 : cfg.groundY + 2,
            24 * shadowScale,
            7 * shadowScale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          const bounce =
            isRunning && !isAttacking
              ? Math.abs(Math.sin(player.walkPhase)) * 6.5
              : 0;
          const runLean =
            isRunning && !isAttacking
              ? 0.085 + Math.sin(player.walkPhase * 2) * 0.025
              : 0;
          const airTilt =
            !player.grounded && !isAttacking
              ? Math.max(-0.16, Math.min(0.18, player.vy * 0.00024))
              : 0;
          const breath =
            !isRunning && player.grounded && !isAttacking
              ? Math.sin(t * 2.8) * 0.024
              : 0;
          const strideScale =
            isRunning && !isAttacking
              ? Math.sin(player.walkPhase * 2) * 0.04
              : 0;

          let sx = 1 - breath * 0.65 + player.landSquash - player.jumpStretch * 0.65 + strideScale * 0.4;
          let sy = 1 + breath - player.landSquash * 0.85 + player.jumpStretch - strideScale * 0.4;
          let rot = runLean + airTilt;
          let lungeShift = 0;
          let attackLift = 0;

          if (isAttacking) {
            if (player.comboStep === 2) {
              lungeShift = player.facing * 22;
              rot = 0.16;
              sx = 1.09;
              sy = 0.93;
            } else if (player.comboStep === 1) {
              lungeShift = player.facing * 15;
              rot = -0.1;
              attackLift = 6;
            } else {
              lungeShift = player.facing * 12;
              rot = 0.08;
            }
          }

          if (activePlayerSprite) {
            const sw =
              activePlayerSprite instanceof HTMLCanvasElement
                ? activePlayerSprite.width
                : activePlayerSprite.naturalWidth;
            const sh =
              activePlayerSprite instanceof HTMLCanvasElement
                ? activePlayerSprite.height
                : activePlayerSprite.naturalHeight;
            const drawH = isAttacking
              ? playerGender === "girl"
                ? 86
                : 92
              : 88;
            const drawW = drawH * (sw / Math.max(1, sh));
            ctx.translate(player.x + lungeShift, player.y + 2 - bounce - attackLift);
            ctx.scale(player.facing * sx, sy);
            if (player.doubleJumpSpin > 0 && !isAttacking) {
              ctx.translate(0, -drawH * 0.5);
              ctx.rotate(-player.doubleJumpSpin);
              ctx.translate(0, drawH * 0.5);
            } else if (rot !== 0) {
              ctx.rotate(rot);
            }
            ctx.imageSmoothingEnabled = false;
            ctx.shadowColor = isAttacking
              ? "rgba(253, 224, 71, 0.65)"
              : "rgba(251, 191, 36, 0.45)";
            ctx.shadowBlur = isAttacking ? 18 : 12;
            ctx.drawImage(activePlayerSprite, -drawW / 2, -drawH, drawW, drawH);
          }
          ctx.restore();
        }
      }

      // 7. Character-Themed Layered Energy Wave & Shockwave Ripple VFX (No Crescent Arcs)
      const isGirl = playerGender === "girl";
      for (const sl of slashes) {
        const p = Math.max(0, sl.life / sl.maxLife);
        const expand = 1 - p;
        const isFinisher = sl.combo === 2;
        const travelX = sl.x + sl.facing * (18 + expand * (isFinisher ? 68 : 48));
        const primary = isGirl
          ? isFinisher
            ? "#fde047"
            : "#fb7185"
          : isFinisher
            ? "#fde047"
            : "#fb923c";
        const secondary = isGirl ? "#f43f5e" : "#f59e0b";

        ctx.save();
        ctx.translate(travelX, sl.y);
        ctx.scale(sl.facing, 1);

        // 1) Soft luminous aura pulse at wave origin
        const auraR = (isFinisher ? 66 : 48) + expand * 28;
        const auraGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
        auraGrad.addColorStop(0, `rgba(255, 255, 255, ${0.42 * p})`);
        auraGrad.addColorStop(0.45, isGirl ? `rgba(251, 113, 133, ${0.32 * p})` : `rgba(251, 146, 60, ${0.34 * p})`);
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();

        // 2) Three concentric expanding elliptical shockwave ripples
        const rippleCount = isFinisher ? 4 : 3;
        for (let r = 0; r < rippleCount; r += 1) {
          const lag = Math.max(0, expand - r * 0.14);
          if (lag <= 0) continue;
          const rx = 10 + lag * (isFinisher ? 42 : 30);
          const ry = 18 + lag * (isFinisher ? 54 : 40);
          ctx.globalAlpha = Math.max(0, p * (1 - r * 0.22));
          ctx.strokeStyle = r === 0 ? "#ffffff" : r === 1 ? primary : secondary;
          ctx.shadowColor = primary;
          ctx.shadowBlur = r === 0 ? 16 : 10;
          ctx.lineWidth = Math.max(1, (3.2 - r * 0.6) * p);
          ctx.beginPath();
          ctx.ellipse(r * -8, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3) Forward directional pressure wavefront & delicate energy streaks
        ctx.globalAlpha = Math.min(1, p * 1.25);
        ctx.strokeStyle = "#ffffff";
        ctx.shadowColor = primary;
        ctx.shadowBlur = 14;
        ctx.lineWidth = (isFinisher ? 3.2 : 2.2) * p;
        ctx.lineCap = "round";
        const frontH = (isFinisher ? 44 : 32) + expand * 14;
        ctx.beginPath();
        ctx.moveTo(4, -frontH);
        ctx.quadraticCurveTo(28 + expand * 14, 0, 4, frontH);
        ctx.stroke();

        // Fine speed-streamlines trailing the ripple
        for (let s = -1; s <= 1; s += 1) {
          const sy = s * (isFinisher ? 20 : 14);
          const len = (isFinisher ? 36 : 26) * p;
          ctx.globalAlpha = p * 0.75;
          ctx.strokeStyle = s === 0 ? "#fef08a" : primary;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-6, sy);
          ctx.lineTo(-6 - len, sy);
          ctx.stroke();
        }

        ctx.restore();
      }

      // Upgraded Comet Fireball (Boy) / Spinning Autumn Wind Crescent (Girl)
      for (const b of bolts) {
        const dir = b.vx >= 0 ? 1 : -1;
        ctx.save();
        // Glowing tapered ribbon tail
        const tailLen = 58;
        const tailGrad = ctx.createLinearGradient(
          b.x - dir * tailLen,
          b.y,
          b.x,
          b.y,
        );
        tailGrad.addColorStop(0, "rgba(0,0,0,0)");
        tailGrad.addColorStop(
          0.6,
          isGirl ? "rgba(251, 113, 133, 0.72)" : "rgba(249, 115, 22, 0.78)",
        );
        tailGrad.addColorStop(1, "#fef08a");
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - 9);
        ctx.lineTo(b.x - dir * tailLen, b.y);
        ctx.lineTo(b.x, b.y + 9);
        ctx.closePath();
        ctx.fill();

        ctx.translate(b.x, b.y);
        ctx.scale(dir, 1);
        ctx.shadowColor = isGirl ? "#f43f5e" : "#f59e0b";
        ctx.shadowBlur = 18;
        if (isGirl) {
          // Spinning golden-crimson wind blade crescent
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(0, 0, 15, -1.15, 1.15);
          ctx.arc(-5, 0, 11, 1.15, -1.15, true);
          ctx.closePath();
          ctx.fill();
        } else {
          // Incandescent lantern fireball core
          const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
          fg.addColorStop(0, "#ffffff");
          fg.addColorStop(0.5, "#fde047");
          fg.addColorStop(1, "rgba(249, 115, 22, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7b. Golden Worm Boss Projectiles (Fireballs, Needles, Shockwaves)
      for (const eb of enemyBolts) {
        ctx.save();
        ctx.translate(eb.x, eb.y);
        if (eb.kind === "needle") {
          ctx.rotate(Math.atan2(eb.vy, eb.vx));
          ctx.fillStyle = "#fef08a";
          ctx.strokeStyle = "#f59e0b";
          ctx.shadowColor = "#fde047";
          ctx.shadowBlur = 12;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.lineTo(-14, -5);
          ctx.lineTo(-8, 0);
          ctx.lineTo(-14, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (eb.kind === "shockwave") {
          const dir = eb.vx >= 0 ? 1 : -1;
          ctx.scale(dir, 1);
          const sg = ctx.createLinearGradient(0, -34, 0, 12);
          sg.addColorStop(0, "#ffffff");
          sg.addColorStop(0.5, "#fde047");
          sg.addColorStop(1, "rgba(245, 158, 11, 0.2)");
          ctx.fillStyle = sg;
          ctx.shadowColor = "#fbbf24";
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.moveTo(-22, 14);
          ctx.quadraticCurveTo(4, -36, 24, 14);
          ctx.closePath();
          ctx.fill();
        } else {
          const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
          fg.addColorStop(0, "#ffffff");
          fg.addColorStop(0.35, "#fde047");
          fg.addColorStop(0.7, "#f97316");
          fg.addColorStop(1, "rgba(234, 88, 12, 0)");
          ctx.fillStyle = fg;
          ctx.shadowColor = "#fbbf24";
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8. Hit Shockwave Rings, Directional Star Flashes, Autumn Leaves & Sparks
      for (const hr of hitRings) {
        const p = Math.max(0, hr.life / hr.maxLife);
        ctx.save();
        ctx.globalAlpha = p * 0.9;
        ctx.strokeStyle = hr.color;
        ctx.shadowColor = hr.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3.5 * p + 1;
        ctx.beginPath();
        ctx.arc(hr.x, hr.y, hr.r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp 4-point impact star flash at peak moment
        if (hr.starFlash && p > 0.45) {
          const starLen = (hr.maxR * 0.65) * ((p - 0.45) / 0.55);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.moveTo(hr.x, hr.y - starLen);
          ctx.lineTo(hr.x + 4, hr.y - 4);
          ctx.lineTo(hr.x + starLen, hr.y);
          ctx.lineTo(hr.x + 4, hr.y + 4);
          ctx.lineTo(hr.x, hr.y + starLen);
          ctx.lineTo(hr.x - 4, hr.y + 4);
          ctx.lineTo(hr.x - starLen, hr.y);
          ctx.lineTo(hr.x - 4, hr.y - 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      for (const lv of leaves) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, lv.life * 2));
        ctx.translate(lv.x, lv.y);
        ctx.rotate(lv.rot);
        ctx.fillStyle = lv.color;
        ctx.shadowColor = lv.color;
        ctx.shadowBlur = 8;
        if (isGirl) {
          // Pointed autumn leaf diamond silhouette
          ctx.beginPath();
          ctx.moveTo(lv.size, 0);
          ctx.quadraticCurveTo(0, -lv.size * 0.65, -lv.size, 0);
          ctx.quadraticCurveTo(0, lv.size * 0.65, lv.size, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Glowing ember diamond mote
          ctx.beginPath();
          ctx.moveTo(0, -lv.size);
          ctx.lineTo(lv.size * 0.7, 0);
          ctx.lineTo(0, lv.size);
          ctx.lineTo(-lv.size * 0.7, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      for (const s of sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life * 2.2);
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pop of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.6));
        ctx.font = 'bold 18px "Noto Serif TC", serif';
        ctx.textAlign = "center";
        ctx.fillStyle = "#000000";
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();

      // 9. Screen-Space Snowfall
      for (const fl of snowFlakes) {
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      } catch (err) {
        console.error("SideScrollExpeditionModal frame error:", err);
      } finally {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
    };
  }, [mapIndex, mapVersion, playerGender, route, spawnX, unlockedWormDig]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`2D 橫向探險：${route.title}`}
      className="fixed inset-0 z-[66] flex items-center justify-center bg-[#050811]/94 p-2 backdrop-blur-sm sm:p-4"
    >
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-frost/40 bg-[#0b1220] shadow-[0_28px_90px_rgba(0,0,0,0.9)] ${
          bossScreenQuake ? "animate-boss-quake" : ""
        }`}
      >
        {/* Top Arcade HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#121c30] px-4 py-2.5 text-parchment sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-[#7dd3fc]/45 bg-[#0c4a6e]/70 px-2.5 py-0.5 text-xs font-bold text-[#bae6fd]">
              {mapConfig.indexLabel}
            </span>
            <span className="font-serif-story text-sm font-bold tracking-wider sm:text-base">
              {route.title}・{mapConfig.name}
            </span>
            <span className="text-sm font-bold text-rose-300">
              {"♥".repeat(hp)}
              {"♡".repeat(Math.max(0, MAX_HP - hp))}
            </span>
            <span className="rounded-lg bg-amber-warm/20 px-2.5 py-0.5 text-xs font-bold text-amber-glow">
              擊敗魔物：{killsTotal} / {totalExpeditionMonsters}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                isNightMode
                  ? "border-indigo-400/45 bg-indigo-950/70 text-indigo-200"
                  : "border-sky-300/40 bg-sky-900/50 text-sky-100"
              }`}
            >
              {isNightMode ? "🌙 夜晚 · 未至者遊魂出沒" : "☀️ 白晝"}
            </span>
            {unlockedWormDig && (
              <span className="rounded-full border border-amber-400/40 bg-amber-950/55 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                🪱 蚯蚓 ×{normalWorms} ・ ✨ 黃金 ×{goldenWorms}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                handleRestartExpedition();
              }}
              className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
            >
              重置怪物
            </button>
            {(entrySide === "b" ? canQuickSkip : true) && (
              <button
                type="button"
                onClick={() => onArriveScene(route.sceneA)}
                className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-bold transition ${
                  entrySide === "b"
                    ? "border-amber-glow/45 bg-amber-warm/25 text-amber-glow hover:bg-amber-warm/40"
                    : "border-white/20 bg-white/10 font-semibold text-parchment/85 hover:bg-white/20"
                }`}
              >
                {entrySide === "b"
                  ? `← 直達${route.sceneALabel}`
                  : `退回${route.sceneALabel}`}
              </button>
            )}
            {(entrySide === "a" ? canQuickSkip : true) && (
              <button
                type="button"
                onClick={() => onArriveScene(route.sceneB)}
                className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-bold transition ${
                  entrySide === "b"
                    ? "border-white/20 bg-white/10 font-semibold text-parchment/85 hover:bg-white/20"
                    : "border-amber-glow/45 bg-amber-warm/25 text-amber-glow hover:bg-amber-warm/40"
                }`}
              >
                {entrySide === "b"
                  ? `退回${route.sceneBLabel}`
                  : `直達${route.sceneBLabel} →`}
              </button>
            )}
          </div>
        </div>

        {/* 16:9 Side-Scrolling Action Canvas */}
        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black select-none">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            className="block size-full cursor-crosshair touch-none outline-none"
          />

          {/* Town Main Quest & Side Quests Tracker HUD (forest-crossroads only) */}
          {route.id === "forest-crossroads" &&
            !activeNpcDialog &&
            (() => {
              const mainQ = getTownMainQuestSummary(townQuestState);
              const sideQs = getTownSideQuestSummaries(townQuestState);
              return (
                <div className="absolute top-3 left-3 z-20 max-w-xs rounded-xl border border-amber-300/35 bg-[#09111f]/86 text-parchment shadow-lg backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={() => setQuestPanelOpen((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] font-bold tracking-wider text-amber-200"
                  >
                    <span>✦ 霜鐘村主線＆支線</span>
                    <span className="text-parchment/60">
                      {questPanelOpen ? "▾" : "▸"}
                    </span>
                  </button>
                  {questPanelOpen && (
                    <div className="space-y-1.5 border-t border-white/10 px-3 py-2 text-[11px]">
                      <div>
                        <div
                          className={`font-bold ${mainQ.completed ? "text-emerald-300" : "text-amber-300"}`}
                        >
                          {mainQ.completed ? "✓ " : "◆ "}
                          {mainQ.stepLabel}
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-parchment/75">
                          {mainQ.detail}
                        </p>
                      </div>
                      <div className="space-y-1 border-t border-white/10 pt-1.5">
                        {sideQs.map((sq) => (
                          <div key={sq.id} className="leading-snug">
                            <span
                              className={`font-semibold ${sq.completed ? "text-emerald-300" : "text-sky-200"}`}
                            >
                              {sq.completed ? "✓ " : "• "}
                              {sq.title}
                            </span>
                            <div className="text-[10px] text-parchment/65">
                              {sq.progressText}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

          {/* Top-center mini radar bar with fog-of-war map reveal */}
          <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
            <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#080f1d]/82 px-3.5 py-1 text-[11px] font-semibold text-parchment shadow-lg backdrop-blur-xs">
              <span className="text-[#7dd3fc]">✦</span>
              <div className="relative h-2 w-40 overflow-hidden rounded-full bg-slate-950/90 sm:w-56">
                <div
                  style={{
                    left: `${minimapState.exploredMinPct}%`,
                    width: `${Math.max(8, minimapState.exploredMaxPct - minimapState.exploredMinPct)}%`,
                  }}
                  className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400/55 via-sky-300/65 to-amber-300/65"
                />
                {minimapState.enemyPcts.map((ep, idx) => (
                  <span
                    key={idx}
                    style={{ left: `${ep}%` }}
                    className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400"
                  />
                ))}
                <span
                  style={{ left: `${minimapState.playerPct}%` }}
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-amber-glow shadow"
                />
              </div>
              <span className="text-[10px] font-mono text-[#bae6fd]">
                探索{" "}
                {Math.round(
                  Math.min(
                    100,
                    minimapState.exploredMaxPct - minimapState.exploredMinPct,
                  ),
                )}
                %
              </span>
              <span className="text-amber-glow">★</span>
            </div>

            <div className="rounded-full border border-white/10 bg-black/60 px-3 py-0.5 text-[11px] text-parchment/85">
              {bannerText}
            </div>
          </div>

          {mapReveal && (
            <AreaRevealOverlay
              reveal={mapReveal}
              onDone={() => setMapReveal(null)}
            />
          )}

          {/* Cinematic 4-Stage Boss Intro Letterbox & Boss Title Splash */}
          {bossIntroLetterbox && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-30 h-12 bg-black/90 transition-all duration-300"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-12 bg-black/90 transition-all duration-300"
              />
            </>
          )}

          {bossTitleReveal && (
            <AreaRevealOverlay
              reveal={bossTitleReveal}
              onDone={() => setBossTitleReveal(null)}
            />
          )}

          {/* Boss Entrance Dialogue Box */}
          {bossIntroDialogue && (
            <div className="animate-fade-in-story pointer-events-none absolute right-6 bottom-16 left-6 z-40 mx-auto max-w-2xl rounded-2xl border border-amber-300/65 bg-[#120b05]/92 px-5 py-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-xs">
              <div className="mb-1 flex items-center gap-2 text-xs font-bold tracking-widest text-amber-300">
                <span>★ 黃金蚯蚓王</span>
                <span className="text-amber-200/60">· 領域封印啟動</span>
              </div>
              <p className="font-serif-story text-sm leading-relaxed text-amber-50 sm:text-base">
                {bossIntroDialogue}
              </p>
            </div>
          )}

          {/* Golden Earthworm King or Silent Magic Swordsman BOSS Health Bar */}
          {(bossHud || silentBossHud) && (
            <div className="pointer-events-none absolute right-6 bottom-16 left-6 z-20 mx-auto max-w-lg rounded-2xl border border-amber-300/50 bg-[#120b05]/85 px-4 py-2 shadow-[0_8px_30px_rgba(245,158,11,0.35)] backdrop-blur-xs">
              <div className="mb-1 flex items-center justify-between text-xs font-bold">
                <span className={silentBossHud ? "text-sky-300" : "text-amber-300"}>
                  {silentBossHud ? "⚔ 負罪之劍・凱" : "★ 黃金蚯蚓王 BOSS"}
                </span>
                <span className="text-amber-100/90">
                  {(silentBossHud ?? bossHud)!.skillLabel}
                </span>
                <span className="font-mono text-amber-200">
                  {(silentBossHud ?? bossHud)!.hp} / {(silentBossHud ?? bossHud)!.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full border border-amber-400/35 bg-black/70">
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, ((silentBossHud ?? bossHud)!.hp / (silentBossHud ?? bossHud)!.maxHp) * 100))}%`,
                  }}
                  className={`h-full rounded-full transition-all duration-100 ${
                    silentBossHud
                      ? "bg-gradient-to-r from-sky-600 via-cyan-400 to-indigo-300"
                      : "bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-400"
                  }`}
                />
              </div>
            </div>
          )}

          {/* Interactive Villager NPC Dialogue Button */}
          {nearbyNpc && !activeNpcDialog && !warping && (
            <div className="animate-fade-in-story absolute bottom-5 left-1/2 z-30 -translate-x-1/2">
              <button
                type="button"
                onClick={() => startNpcConversation(nearbyNpc)}
                className="cursor-pointer rounded-2xl border-2 border-[#fde047] bg-gradient-to-r from-[#2c1a0c]/95 to-[#442812]/95 px-6 py-2.5 text-sm font-bold text-[#fef08a] shadow-[0_0_28px_rgba(245,192,101,0.55)] transition hover:scale-105 sm:text-base"
              >
                <span className="mr-2 rounded bg-black/35 px-1.5 py-0.5 font-mono text-xs text-amber-200">
                  E
                </span>
                與 {nearbyNpc.name} 交談
              </button>
            </div>
          )}

          {/* Unified Large-Portrait Villager NPC Cutscene Dialogue (Docked inside 2D Stage) */}
          {activeNpcDialog && (() => {
            const isDismissive =
              Boolean(activeNpcDialog.npc.isHiddenBossTrigger) &&
              !townQuestState.talkedSimon &&
              !silentBossDefeated &&
              Boolean(activeNpcDialog.npc.dismissiveLines);
            const activeLines = isDismissive
              ? activeNpcDialog.npc.dismissiveLines!
              : activeNpcDialog.npc.lines;
            return (
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/82 via-black/32 to-transparent"
            >
              {/* Large Half-Body Villager Portrait on Left (Tucked behind Dialogue Box) */}
              <div className="pointer-events-none relative flex items-end px-4 sm:px-10">
                <div className="relative flex items-end justify-center">
                  <div
                    aria-hidden="true"
                    className="absolute bottom-4 size-72 rounded-full bg-[radial-gradient(circle,rgba(245,192,101,0.36)_0%,rgba(245,158,11,0.12)_55%,transparent_75%)] blur-2xl sm:size-96"
                  />
                  <img
                    key={activeNpcDialog.npc.id}
                    src={activeNpcDialog.npc.sprite}
                    alt={activeNpcDialog.npc.name}
                    draggable={false}
                    className="relative z-10 -mb-28 h-[22rem] w-auto object-contain drop-shadow-[0_14px_34px_rgba(0,0,0,0.9)] sm:-mb-36 sm:h-[28rem] md:-mb-44 md:h-[34rem]"
                  />
                </div>
              </div>

              <CutsceneDialogueBox accent="gold" className="relative z-20">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div
                    key={`${activeNpcDialog.npc.id}-${activeNpcDialog.lineIndex}`}
                    className="animate-fade-in-story min-w-0 flex-1"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`${CUTSCENE_BADGE_CLASS} border-amber-glow/55 bg-amber-warm/25 text-amber-glow`}
                      >
                        {activeNpcDialog.npc.name} · {activeNpcDialog.npc.role}
                      </span>
                      {activeNpcDialog.npc.isHiddenLore && !isDismissive && (
                        <span className="inline-block rounded-full border border-rose-400/50 bg-rose-950/75 px-3 py-0.5 text-xs font-bold text-rose-200">
                          ✦ 隱藏線索：儀式與輪迴
                        </span>
                      )}
                      <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                        {activeNpcDialog.npc.isHiddenBossTrigger &&
                        silentBossDefeated
                          ? "1 / 1"
                          : `${activeNpcDialog.lineIndex + 1} / ${activeLines.length}`}
                      </span>
                    </div>
                    <p className={`${CUTSCENE_LINE_CLASS} text-parchment`}>
                      {activeNpcDialog.npc.isHiddenBossTrigger &&
                      silentBossDefeated
                        ? "「……你沒有揮下最後一劍。去吧，旅人……在春天回來前，我會用這把劍替村子守住每個夜晚。」"
                        : activeLines[activeNpcDialog.lineIndex]}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    {activeNpcDialog.lineIndex > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          setActiveNpcDialog((prev) =>
                            prev
                              ? { ...prev, lineIndex: prev.lineIndex - 1 }
                              : null,
                          );
                        }}
                        className={CUTSCENE_PREV_BTN_CLASS}
                      >
                        ‹ 上一句
                      </button>
                    )}
                    {activeNpcDialog.npc.isHiddenBossTrigger &&
                    !isDismissive &&
                    activeNpcDialog.lineIndex + 1 >= activeLines.length &&
                    !silentBossDefeated ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveNpcDialog(null);
                            startSilentBossRef.current?.();
                            canvasRef.current?.focus();
                          }}
                          className="cursor-pointer rounded-xl border border-sky-300/60 bg-gradient-to-r from-sky-700 via-cyan-700 to-indigo-700 px-5 py-3 text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.5)] transition hover:brightness-110 sm:text-base"
                        >
                          ⚔ 進行「不殺之約」的決鬥（負罪之劍・凱）
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playWoodTap();
                            setActiveNpcDialog(null);
                            canvasRef.current?.focus();
                          }}
                          className={CUTSCENE_PREV_BTN_CLASS}
                        >
                          暫時離去 (E)
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          setActiveNpcDialog((prev) => {
                            if (!prev) return null;
                            if (
                              prev.npc.isHiddenBossTrigger &&
                              silentBossDefeated
                            ) {
                              return null;
                            }
                            if (prev.lineIndex + 1 < activeLines.length) {
                              return { ...prev, lineIndex: prev.lineIndex + 1 };
                            }
                            return null;
                          });
                          canvasRef.current?.focus();
                        }}
                        className={CUTSCENE_NEXT_BTN_CLASS}
                      >
                        {activeNpcDialog.npc.isHiddenBossTrigger &&
                        silentBossDefeated
                          ? "結束交談 (E)"
                          : activeNpcDialog.lineIndex + 1 < activeLines.length
                            ? "下一句 (E) ›"
                            : isDismissive
                              ? "離開 (E)"
                              : "結束交談 (E)"}
                      </button>
                    )}
                  </div>
                </div>
              </CutsceneDialogueBox>
            </div>
            );
          })()}

          {/* Interactive Portal Action Button */}
          {nearbyPortal && !nearbyNpc && !activeNpcDialog && !warping && (
            <div className="animate-fade-in-story absolute bottom-5 left-1/2 z-30 -translate-x-1/2">
              <button
                type="button"
                onClick={() => triggerPortal(nearbyPortal)}
                className={`cursor-pointer rounded-2xl border-2 px-6 py-2.5 text-sm font-bold shadow-2xl transition hover:scale-105 sm:text-base ${
                  nearbyPortal.accent === "gold"
                    ? "border-[#fde047] bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#1a0f07] shadow-[0_0_28px_rgba(245,192,101,0.6)]"
                    : nearbyPortal.accent === "violet"
                      ? "border-[#c084fc] bg-[#3b0764]/95 text-[#f5d0fe] shadow-[0_0_24px_rgba(192,132,252,0.55)]"
                      : "border-[#7dd3fc] bg-[#0c4a6e]/95 text-[#e0f2fe] shadow-[0_0_24px_rgba(125,211,252,0.5)]"
                }`}
              >
                <span className="mr-2 rounded bg-black/25 px-1.5 py-0.5 font-mono text-xs">
                  E
                </span>
                {nearbyPortal.label}
              </button>
            </div>
          )}

          {/* Mobile / Touch Virtual Controls */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex items-end justify-between md:hidden">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                aria-label="向左移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  virtualActionRef.current.left = true;
                }}
                onPointerUp={() => {
                  virtualActionRef.current.left = false;
                }}
                onPointerLeave={() => {
                  virtualActionRef.current.left = false;
                }}
                onPointerCancel={() => {
                  virtualActionRef.current.left = false;
                }}
                className="flex size-11 touch-none items-center justify-center rounded-full border border-white/30 bg-[#080f1d]/75 text-base font-bold text-parchment shadow-lg active:scale-95 active:bg-white/25"
              >
                ←
              </button>
              <button
                type="button"
                aria-label="向右移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  virtualActionRef.current.right = true;
                }}
                onPointerUp={() => {
                  virtualActionRef.current.right = false;
                }}
                onPointerLeave={() => {
                  virtualActionRef.current.right = false;
                }}
                onPointerCancel={() => {
                  virtualActionRef.current.right = false;
                }}
                className="flex size-11 touch-none items-center justify-center rounded-full border border-white/30 bg-[#080f1d]/75 text-base font-bold text-parchment shadow-lg active:scale-95 active:bg-white/25"
              >
                →
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  virtualActionRef.current.dash();
                }}
                className="flex h-10 touch-none items-center justify-center rounded-full border border-[#7dd3fc]/50 bg-[#0c4a6e]/80 px-3 text-xs font-bold text-[#e0f2fe] shadow-lg active:scale-95"
              >
                衝刺
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  virtualActionRef.current.jump();
                }}
                className="flex size-11 touch-none items-center justify-center rounded-full border border-emerald-300/50 bg-emerald-900/80 text-xs font-bold text-emerald-100 shadow-lg active:scale-95"
              >
                跳
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  virtualActionRef.current.attack();
                }}
                className="flex size-12 touch-none items-center justify-center rounded-full border border-amber-300/70 bg-amber-600/85 text-xs font-bold text-white shadow-lg active:scale-95"
              >
                攻
              </button>
            </div>
          </div>

          {/* Smooth Warp Fade Overlay */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-40 bg-[#050811] transition-opacity duration-300 ${
              warping ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>

        {/* Bottom Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0a111f] px-5 py-2.5 text-xs text-parchment/80 sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <strong className="font-mono text-amber-glow">A / D</strong> 移動
            </span>
            <span>
              <strong className="font-mono text-amber-glow">W / Space</strong> 跳躍（可二段跳）
            </span>
            <span>
              <strong className="font-mono text-amber-glow">左鍵 / J</strong> 三段斬擊＋火球
            </span>
            <span>
              <strong className="font-mono text-amber-glow">右鍵 / Shift</strong> 衝刺閃避
            </span>
            <span>
              <strong className="font-mono text-[#c084fc]">E</strong> 進入發光傳點
            </span>
          </div>
          <span className="text-[11px] text-[#bae6fd]/75">
            {route.sceneALabel} ⇄ {route.sceneBLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AreaRevealOverlay,
  type RevealData,
} from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import {
  getMapGroundY,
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
import { SevenfoldThawModal } from "@/components/SevenfoldThawModal";
import { audioEngine } from "@/lib/audio";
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
  | "whirlwind"
  | "form_muscle"
  | "form_disco"
  | "form_angel"
  | "form_magical"
  | "form_samurai"
  | "form_chef"
  | "form_knight"
  | "king_hymn"
  | "defeat";

type GoldenBossAttack =
  | "fireball"
  | "tailwhip"
  | "bite"
  | "headbutt"
  | "dive"
  | "needles"
  | "whirlwind"
  | "form_muscle"
  | "form_disco"
  | "form_angel"
  | "form_magical"
  | "form_samurai"
  | "form_chef"
  | "form_knight";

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
  bossKingUsed?: boolean;
  bossDidHymnAudio?: boolean;
  bossDidHymnMainAudio?: boolean;
  bossFormBag?: GoldenBossAttack[];
  bossMagicTargetX?: number;
  bossSamuraiClones?: Array<{ x: number; facing: 1 | -1 }> | undefined;
}

interface EnemyBolt {
  kind:
    | "fireball"
    | "needle"
    | "shockwave"
    | "discoOrb"
    | "angelFeather"
    | "magicStar"
    | "samuraiWave"
    | "chefFlame";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  variant?: number;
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
    goldenWorm: { w: 126, h: 112, hp: 1200, vx: 132 },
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
    bossKingUsed: false,
    bossFormBag: [],
    bossMagicTargetX: def.x,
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
  const [questPanelOpen, setQuestPanelOpen] = useState(false);
  const [playerAttackMode, setPlayerAttackMode] = useState<
    "combo" | "uppercut" | "thrust" | "spin"
  >("combo");
  const playerAttackModeRef = useRef(playerAttackMode);
  playerAttackModeRef.current = playerAttackMode;
  const [showControlsHelp, setShowControlsHelp] = useState(false);
  const silentBossDefeatedRef = useRef(silentBossDefeated);
  silentBossDefeatedRef.current = silentBossDefeated;
  const onUpdateTownQuestRef = useRef(onUpdateTownQuest);
  onUpdateTownQuestRef.current = onUpdateTownQuest;
  const townQuestStateRef = useRef(townQuestState);
  townQuestStateRef.current = townQuestState;
  const gateRaidActiveRef = useRef(false);
  const startGateRaidRef = useRef<(() => void) | null>(null);
  const [letterTimerSec, setLetterTimerSec] = useState<number | null>(null);
  const letterTimerRef = useRef<number | null>(null);
  letterTimerRef.current = letterTimerSec;
  const [bakeryOpen, setBakeryOpen] = useState(false);
  const [bakeryHits, setBakeryHits] = useState(0);
  const [bakeryMarker, setBakeryMarker] = useState(50);
  const bakeryMarkerRef = useRef(50);
  const [antiqueQuizOpen, setAntiqueQuizOpen] = useState(false);
  const [tavernCardOpen, setTavernCardOpen] = useState(false);
  const [antiqueFeedback, setAntiqueFeedback] = useState<string | null>(null);
  const [targetPracticeActive, setTargetPracticeActive] = useState(false);
  const targetPracticeActiveRef = useRef(false);
  targetPracticeActiveRef.current = targetPracticeActive;
  const targetHitMaskRef = useRef(0);
  const [targetPracticeHits, setTargetPracticeHits] = useState(0);
  const healPlayerFullRef = useRef<(() => void) | null>(null);

  const startNpcConversation = useCallback((npc: VillageNpcDef) => {
    audioEngine.playWoodTap();
    setActiveNpcDialog({ npc, lineIndex: 0 });
    if (
      npc.id === "npc-hunter-baron" &&
      !townQuestStateRef.current.gateRaidCleared &&
      !gateRaidActiveRef.current
    ) {
      startGateRaidRef.current?.();
    }
    onUpdateTownQuestRef.current?.((prev) => {
      const next = { ...prev };
      if (npc.id === "npc-hunter-baron" && !next.talkedBaron) {
        next.talkedBaron = true;
      }
      if (
        (npc.id === "npc-peddler-gray" || npc.id === "npc-warrior-gar") &&
        !next.talkedMarketWitness
      ) {
        next.talkedMarketWitness = true;
      }
      if (npc.id === "npc-warrior-gar" && next.outerHuntedCount >= 2) {
        next.warriorQuestDone = true;
      }
      if (
        (npc.id === "npc-grandma-martha" || npc.id === "npc-girl-ciel") &&
        !next.talkedSquareWitness
      ) {
        next.talkedSquareWitness = true;
      }
      if (npc.id === "npc-girl-ciel" && !next.bellCluesDone) {
        next.bellCluesDone = true;
      }
      if (npc.id === "npc-gloves-simon" && !next.talkedSimon) {
        next.talkedSimon = true;
      }
      if (npc.id === "npc-postman-wayne" && !next.talkedPostman) {
        next.talkedPostman = true;
      }
      if (
        npc.id === "npc-healer-lena" &&
        next.talkedPostman &&
        !next.talkedHealerAfterPostman
      ) {
        next.talkedHealerAfterPostman = true;
      }
      if (
        npc.id === "npc-boy-di" &&
        next.talkedPostman &&
        !next.talkedBoyAfterPostman
      ) {
        next.talkedBoyAfterPostman = true;
      }
      if (letterTimerRef.current !== null && letterTimerRef.current > 0) {
        if (npc.id === "npc-grandma-martha") next.letterStepMask |= 1;
        if (npc.id === "npc-widow-irene") next.letterStepMask |= 2;
        if (npc.id === "npc-watchman-roland") next.letterStepMask |= 4;
      }
      return next;
    });
  }, []);
  const startNpcConversationRef = useRef(startNpcConversation);
  startNpcConversationRef.current = startNpcConversation;
  const startSilentBossRef = useRef<(() => void) | null>(null);
  const [silentBossHud, setSilentBossHud] = useState<{
    hp: number;
    maxHp: number;
    skillLabel: string;
    phase?: 1 | 2;
  } | null>(null);
  const [bossIntroLetterbox, setBossIntroLetterbox] = useState(false);
  const [bossIntroDialogue, setBossIntroDialogue] = useState<string | null>(null);
  const [bossScreenQuake, setBossScreenQuake] = useState(false);
  const [bossTitleReveal, setBossTitleReveal] = useState<RevealData | null>(null);
  const [silentBossDefeatStep, setSilentBossDefeatStep] = useState<number | null>(
    null,
  );
  const silentBossDefeatStepRef = useRef(silentBossDefeatStep);
  silentBossDefeatStepRef.current = silentBossDefeatStep;

  const [pureAwakenDialogStep, setPureAwakenDialogStep] = useState<
    number | null
  >(null);
  const pureAwakenDialogStepRef = useRef(pureAwakenDialogStep);
  pureAwakenDialogStepRef.current = pureAwakenDialogStep;

  const [whiteKingFlashDialogStep, setWhiteKingFlashDialogStep] = useState<
    number | null
  >(null);
  const whiteKingFlashDialogStepRef = useRef(whiteKingFlashDialogStep);
  whiteKingFlashDialogStepRef.current = whiteKingFlashDialogStep;

  const [kingHymnDialogStep, setKingHymnDialogStep] = useState<number | null>(
    null,
  );
  const kingHymnDialogStepRef = useRef(kingHymnDialogStep);
  kingHymnDialogStepRef.current = kingHymnDialogStep;

  const KING_HYMN_SLIDES = [
    {
      speaker: "黃金國王蚯蚓",
      accent: "gold" as const,
      line: "「……凡塵的旅人啊，竟能將吾之千變黃金幻身逼至如斯境地。」",
      subline: "【大地裂開鎏金殿堂，王者之冠自聖光中降臨】",
    },
    {
      speaker: "黃金國王蚯蚓",
      accent: "gold" as const,
      line: "「既是如此，便以這曲『黃金王之謳歌』作為最後的禮讚——在終焉聖音之中領受王威吧！」",
      subline: "【全場領域展開：黃金王之謳歌（無法迴避）】",
    },
  ];

  const WHITE_KING_FLASH_SLIDES = [
    {
      speaker: "白王・凱",
      accent: "gold" as const,
      line: "「……諸君，久違了。」",
      subline: "【聖鐘鳴響，七曜歸一・白王御前】",
    },
    {
      speaker: "白王・凱",
      accent: "gold" as const,
      line: "「王冠雖已蒙塵，誓言卻刻於星辰之骨，未曾褪色。」",
      subline: "【鏡水遺庭展開・諸界靜默】",
    },
    {
      speaker: "白王・凱",
      accent: "gold" as const,
      line: "「此身為劍，此心為光——且讓這片凍結的時空，再一次見證——」",
      subline: "【聖劍『黎明』・全靈解放】",
    },
    {
      speaker: "白王・凱",
      accent: "gold" as const,
      line: "「何謂白王。」",
      subline: "——白王一閃，萬象皆斷（THE WHITE KING · SEVERANCE）——",
    },
  ];

  const PURE_AWAKEN_SLIDES = [
    {
      speaker: "負罪之劍・凱",
      accent: "frost" as const,
      line: "「七種魔法，七種色彩……二十年前我強行催動七曜而留下的裂痕，至今仍未癒合。」",
      subline:
        "「可就算只有這一瞬……我也想再一次，看見那道不曾猶豫的白光！」",
    },
    {
      speaker: "純白劍聖・凱",
      accent: "gold" as const,
      line: "「以此劍——『黎明』！七曜合一，化為無垢之白！」",
      subline: "「旅人，接下這把曾守護王國的最後之劍吧！」",
    },
  ];

  const KAI_DEFEAT_CUTSCENE_SLIDES = [
    {
      speaker: "負罪之劍・凱",
      accent: "frost" as const,
      line: "「年輕的時候，我放過一隻向我求饒的魔物。那天晚上，我失去了三十七名同伴。我發過誓，再也不讓任何人因為我的猶豫而死。」",
      subline:
        "「所以那一天，我沒有猶豫——我明明能打散他的魔法、把村民帶走，卻偏偏選擇了殺死他。他倒下的時候，還想把那朵花扶正。」",
    },
    {
      speaker: "旁白",
      accent: "frost" as const,
      line: "凱單膝跪地，將「黎明」插入雪地，雙手顫抖地握住劍柄。",
      subline:
        "昔日以七曜劍術被譽為「王國最後之劍」的守護者，卻在那一天對著守護孤花的孩子揮出了無可挽回的一劍。",
    },
    {
      speaker: "負罪之劍・凱",
      accent: "frost" as const,
      line: "「你問我這二十年為什麼不殺了馬許？我斬下他的頭、以烈焰焚盡、甚至用次元斬撕裂樹下空間——可天亮時，只剩一半身體的他，仍在用僅剩的那隻手替花撥雪。」",
      subline:
        "「年少時我曾妄言世間萬物無不可斬，如今才知……終究斬不斷這場由我親手點燃的寒冬。」",
    },
    {
      speaker: "旁白",
      accent: "gold" as const,
      line: "他精通世上無數種殺死怪物的方法，卻唯獨不知道，該怎麼安慰一個失去弟弟的哥哥。",
      subline:
        "馬羅的靈魂畏懼那把劍。只要凱靠近，馬羅就會躲藏，馬許也會陷入狂暴——正因如此，只有你能走到凱永遠到不了的地方。",
    },
    {
      speaker: "負罪之劍・凱",
      accent: "gold" as const,
      line: "「去吧，旅人。在春天回來前，我會收起『黎明』，留在村口替你們守住每一道退路。」",
      subline: "「如果有一天，這裡不再需要這把劍……也許我們都能走向春天。」",
      showReward: true,
    },
  ];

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
      if (gateRaidActiveRef.current) {
        audioEngine.playStumble();
        setBannerText("⚠ 村頭夜襲尚未結束！請先擊退所有來襲的未至者！");
        return;
      }
      if (
        route.id === "forest-crossroads" &&
        portal.id === "fc-vt-next" &&
        !townQuestStateRef.current.swordsmanDueled
      ) {
        audioEngine.playStumble();
        setBannerText(
          "🔒 北境城尾結界封印中！請先回「殘鐘祈願所」擊敗「負罪之劍・凱」才能前往雪林三岔路！",
        );
        return;
      }
      if (portal.target.kind === "tavern") {
        audioEngine.playWoodTap();
        virtualActionRef.current.left = false;
        virtualActionRef.current.right = false;
        setActiveNpcDialog(null);
        setTavernCardOpen(true);
        return;
      }
      warpingRef.current = true;
      virtualActionRef.current.left = false;
      virtualActionRef.current.right = false;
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

  useEffect(() => {
    if (letterTimerSec === null) return;
    if ((townQuestState.letterStepMask & 7) === 7) {
      setLetterTimerSec(null);
      audioEngine.playCompleteFanfare();
      setBannerText("✉ 限時送信成功！瑪莎奶奶、艾琳與羅蘭都收到了家書！");
      return;
    }
    if (letterTimerSec <= 0) {
      setLetterTimerSec(null);
      audioEngine.playStumble();
      onUpdateTownQuestRef.current?.((prev) => ({
        ...prev,
        letterStepMask: 0,
      }));
      setBannerText("⏰ 送信時間到！請回舊市集街找郵差韋恩重新接取。");
      return;
    }
    const id = window.setTimeout(() => {
      setLetterTimerSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [letterTimerSec, townQuestState.letterStepMask]);

  useEffect(() => {
    if (!bakeryOpen) return;
    let raf = 0;
    let last = performance.now();
    let dir = 1;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = bakeryMarkerRef.current + dir * 92 * dt;
      if (next >= 100) {
        next = 100 - (next - 100);
        dir = -1;
      } else if (next <= 0) {
        next = -next;
        dir = 1;
      }
      bakeryMarkerRef.current = next;
      setBakeryMarker(next);
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [bakeryOpen]);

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
    virtualActionRef.current.left = false;
    virtualActionRef.current.right = false;
    setWarping(false);
    goldenBossRolledRef.current = forceGoldenBoss || Math.random() < 0.18;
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
    virtualActionRef.current.left = false;
    virtualActionRef.current.right = false;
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
        ? SCENE_ASSETS.playerGirlJump
        : SCENE_ASSETS.playerBoyJump;

    const imgDoubleJump = new Image();
    imgDoubleJump.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlDoubleJump
        : SCENE_ASSETS.playerBoyDoubleJump;

    const imgCrouch = new Image();
    imgCrouch.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlCrouch
        : SCENE_ASSETS.playerBoyCrouch;

    const imgKnockdown = new Image();
    imgKnockdown.src =
      playerGender === "girl"
        ? SCENE_ASSETS.playerGirlKnockdown
        : SCENE_ASSETS.playerBoyKnockdown;
    let knockdownCutout: HTMLCanvasElement | null = null;
    if (imgKnockdown.complete && imgKnockdown.naturalWidth > 0) {
      knockdownCutout = cutoutCornerBackground(imgKnockdown);
    } else {
      imgKnockdown.onload = () => {
        knockdownCutout = cutoutCornerBackground(imgKnockdown);
      };
    }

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
    const imgGoldenMuscle = new Image();
    imgGoldenMuscle.src = SCENE_ASSETS.goldenWormMuscleSheet;
    const imgGoldenDisco = new Image();
    imgGoldenDisco.src = SCENE_ASSETS.goldenWormDiscoSheet;
    const imgGoldenAngel = new Image();
    imgGoldenAngel.src = SCENE_ASSETS.goldenWormAngelSheet;
    const imgGoldenMagical = new Image();
    imgGoldenMagical.src = SCENE_ASSETS.goldenWormMagicalSheet;
    const imgGoldenSamurai = new Image();
    imgGoldenSamurai.src = SCENE_ASSETS.goldenWormSamuraiSheet;
    const imgGoldenChef = new Image();
    imgGoldenChef.src = SCENE_ASSETS.goldenWormChefSheet;
    const imgGoldenKnight = new Image();
    imgGoldenKnight.src = SCENE_ASSETS.goldenWormKnightSheet;
    const imgGoldenKing = new Image();
    imgGoldenKing.src = SCENE_ASSETS.goldenWormKingSheet;
    const imgGoldenDefeat = new Image();
    imgGoldenDefeat.src = SCENE_ASSETS.goldenWormDefeatSheet;
    const imgPurplePillar = new Image();
    imgPurplePillar.src = SCENE_ASSETS.fxPurplePillarSheet;
    const imgSakuraSlash = new Image();
    imgSakuraSlash.src = SCENE_ASSETS.fxSakuraSlashSheet;
    const imgSakuraWave = new Image();
    imgSakuraWave.src = SCENE_ASSETS.fxSakuraWaveSheet;
    const imgChefFoods = SCENE_ASSETS.chefFoodSprites.map((src) => {
      const im = new Image();
      im.src = src;
      return im;
    });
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
    const imgSwordEarthSlash = new Image();
    imgSwordEarthSlash.src = SCENE_ASSETS.bossSwordEarthSlashSheet;
    const imgSwordGravityCast = new Image();
    imgSwordGravityCast.src = SCENE_ASSETS.bossSwordGravityCastSheet;
    const imgSwordStomp = new Image();
    imgSwordStomp.src = SCENE_ASSETS.bossSwordStomp;
    const imgSwordWarcry = new Image();
    imgSwordWarcry.src = SCENE_ASSETS.bossSwordWarcry;
    const imgSwordDimension = new Image();
    imgSwordDimension.src = SCENE_ASSETS.bossSwordDimensionSheet;
    const imgSwordCrimsonRain = new Image();
    imgSwordCrimsonRain.src = SCENE_ASSETS.bossSwordCrimsonRainSheet;
    const imgSwordSkyJump = new Image();
    imgSwordSkyJump.src = SCENE_ASSETS.bossSwordSkyJumpSheet;
    const imgFxVineSpike = new Image();
    imgFxVineSpike.src = SCENE_ASSETS.fxVineSpikeSheet;
    const imgFxSandWhirlwind = new Image();
    imgFxSandWhirlwind.src = SCENE_ASSETS.fxSandWhirlwindSheet;
    const imgFxGravityCircle = new Image();
    imgFxGravityCircle.src = SCENE_ASSETS.fxGravityCircleSheet;
    const imgFxDimensionSlash = new Image();
    imgFxDimensionSlash.src = SCENE_ASSETS.fxDimensionSlashSheet;
    const imgFxGoldenThunder = new Image();
    imgFxGoldenThunder.src = SCENE_ASSETS.fxGoldenThunderSheet;
    const imgWhiteIdle = new Image();
    imgWhiteIdle.src = SCENE_ASSETS.kaiWhiteIdleSheet;
    const imgWhiteHover = new Image();
    imgWhiteHover.src = SCENE_ASSETS.kaiWhiteHoverSheet;
    const imgWhiteAwaken = new Image();
    imgWhiteAwaken.src = SCENE_ASSETS.kaiWhiteAwakenSheet;
    const imgWhiteDaybreak = new Image();
    imgWhiteDaybreak.src = SCENE_ASSETS.kaiWhiteDaybreakSheet;
    const imgWhiteEcho = new Image();
    imgWhiteEcho.src = SCENE_ASSETS.kaiWhiteEchoSheet;
    const imgWhiteExcalibur = new Image();
    imgWhiteExcalibur.src = SCENE_ASSETS.kaiWhiteExcaliburSheet;
    const imgWhiteHeaven = new Image();
    imgWhiteHeaven.src = SCENE_ASSETS.kaiWhiteHeavenSheet;
    const imgWhiteRelease = new Image();
    imgWhiteRelease.src = SCENE_ASSETS.kaiWhiteReleaseSheet;
    const imgWhiteFinale = new Image();
    imgWhiteFinale.src = SCENE_ASSETS.kaiWhiteFinaleSheet;
    const imgWhiteLow = new Image();
    imgWhiteLow.src = SCENE_ASSETS.kaiWhiteLowSheet;
    const imgWhiteParry = new Image();
    imgWhiteParry.src = SCENE_ASSETS.kaiWhiteParrySheet;
    const imgWhitePlunge = new Image();
    imgWhitePlunge.src = SCENE_ASSETS.kaiWhitePlungeSheet;
    const imgWhiteRise = new Image();
    imgWhiteRise.src = SCENE_ASSETS.kaiWhiteRiseSheet;
    const imgWhiteThrust = new Image();
    imgWhiteThrust.src = SCENE_ASSETS.kaiWhiteThrustSheet;
    const imgFxIceComet = new Image();
    imgFxIceComet.src = SCENE_ASSETS.fxIceCometOrbSheet;
    const imgFxIceSpike = new Image();
    imgFxIceSpike.src = SCENE_ASSETS.fxIceSpikeSheet;
    const imgFxKaiSoulOrb = new Image();
    imgFxKaiSoulOrb.src = SCENE_ASSETS.fxKaiSoulOrb;
    const imgFxGoldStarburst = new Image();
    imgFxGoldStarburst.src = SCENE_ASSETS.fxGoldFrostStarburstSheet;
    const imgFxGoldFirework = new Image();
    imgFxGoldFirework.src = SCENE_ASSETS.fxGoldFireworkBurstSheet;

    interface GifFrameAsset {
      img: HTMLImageElement;
      frames: ImageBitmap[];
      durationsMs: number[];
      totalDurationMs: number;
    }
    let gifDecodeCancelled = false;
    const gifAssetsToCleanup: GifFrameAsset[] = [];
    const removeBlackBgFromFrame = (
      source: CanvasImageSource,
      w: number,
      h: number,
    ): Promise<ImageBitmap> => {
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const octx = off.getContext("2d");
      if (!octx) return createImageBitmap(source);
      octx.drawImage(source, 0, 0, w, h);
      const imgData = octx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const total = w * h;
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;
      const isDark = (idx: number) => {
        const p = idx * 4;
        if ((data[p + 3] ?? 0) < 16) return true;
        return (data[p] ?? 0) < 30 && (data[p + 1] ?? 0) < 30 && (data[p + 2] ?? 0) < 30;
      };
      const enqueue = (idx: number) => {
        if (visited[idx] || !isDark(idx)) return;
        visited[idx] = 1;
        queue[tail] = idx;
        tail += 1;
      };
      for (let x = 0; x < w; x += 1) {
        enqueue(x);
        enqueue((h - 1) * w + x);
      }
      for (let y = 1; y < h - 1; y += 1) {
        enqueue(y * w);
        enqueue(y * w + (w - 1));
      }
      while (head < tail) {
        const idx = queue[head]!;
        head += 1;
        data[idx * 4 + 3] = 0;
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) enqueue(idx - 1);
        if (x < w - 1) enqueue(idx + 1);
        if (y > 0) enqueue(idx - w);
        if (y < h - 1) enqueue(idx + w);
      }
      octx.putImageData(imgData, 0, 0);
      return createImageBitmap(off);
    };

    const loadGifFrames = (src: string, removeBlackBg = false): GifFrameAsset => {
      const img = new Image();
      img.src = src;
      const asset: GifFrameAsset = {
        img,
        frames: [],
        durationsMs: [],
        totalDurationMs: 0,
      };
      gifAssetsToCleanup.push(asset);
      if (typeof window !== "undefined" && "ImageDecoder" in window) {
        fetch(src)
          .then((res) => res.arrayBuffer())
          .then(async (buf) => {
            if (gifDecodeCancelled) return;
            const DecoderCtor = (
              window as unknown as {
                ImageDecoder: new (init: {
                  data: ArrayBuffer;
                  type: string;
                }) => {
                  tracks: {
                    ready: Promise<void>;
                    selectedTrack?: { frameCount: number };
                  };
                  decode: (opts: {
                    frameIndex: number;
                  }) => Promise<{
                    image: CanvasImageSource & {
                      duration?: number;
                      close?: () => void;
                    };
                  }>;
                  close: () => void;
                };
              }
            ).ImageDecoder;
            const decoder = new DecoderCtor({ data: buf, type: "image/gif" });
            await decoder.tracks.ready;
            const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
            for (let i = 0; i < count; i += 1) {
              if (gifDecodeCancelled) break;
              const decoded = await decoder.decode({ frameIndex: i });
              const durMs =
                decoded.image.duration && decoded.image.duration > 0
                  ? decoded.image.duration / 1000
                  : 100;
              let bmp: ImageBitmap;
              if (removeBlackBg) {
                const vf = decoded.image as unknown as {
                  displayWidth?: number;
                  displayHeight?: number;
                  codedWidth?: number;
                  codedHeight?: number;
                };
                const fw = Math.max(1, vf.displayWidth ?? vf.codedWidth ?? 439);
                const fh = Math.max(1, vf.displayHeight ?? vf.codedHeight ?? 439);
                bmp = await removeBlackBgFromFrame(decoded.image, fw, fh);
              } else {
                bmp = await createImageBitmap(decoded.image);
              }
              decoded.image.close?.();
              if (gifDecodeCancelled) {
                bmp.close();
                break;
              }
              asset.frames.push(bmp);
              asset.durationsMs.push(durMs);
              asset.totalDurationMs += durMs;
            }
            decoder.close();
          })
          .catch(() => {});
      }
      return asset;
    };
    const drawGifVfx = (
      asset: GifFrameAsset,
      x: number,
      y: number,
      size: number,
      prog: number,
      flipX = false,
      rotateRad = 0,
    ) => {
      const clamped = Math.max(0, Math.min(0.999, prog));
      const frameSource: CanvasImageSource | null =
        asset.frames.length > 0
          ? asset.frames[Math.min(asset.frames.length - 1, Math.floor(clamped * asset.frames.length))]!
          : asset.img.complete && asset.img.naturalWidth > 0
            ? asset.img
            : null;
      if (!frameSource) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      if (rotateRad !== 0) ctx.rotate(rotateRad);
      ctx.drawImage(frameSource, -size / 2, -size / 2, size, size);
      ctx.restore();
    };
    const vfxSilverThrust = loadGifFrames(SCENE_ASSETS.fxSilverThrustGif);
    const vfxSilverIceArc = loadGifFrames(SCENE_ASSETS.fxSilverIceArcGif);
    const vfxSilverDiagSlash = loadGifFrames(SCENE_ASSETS.fxSilverDiagSlashGif);
    const vfxSilverParryStar = loadGifFrames(SCENE_ASSETS.fxSilverParryStarGif);
    const vfxSilverArcSweep = loadGifFrames(SCENE_ASSETS.fxSilverArcSweepGif);
    const vfxSilverSkySplit = loadGifFrames(SCENE_ASSETS.fxSilverSkySplitGif);
    const vfxKaiPoint = loadGifFrames(SCENE_ASSETS.kaiWhitePointGif);
    const vfxSilverKnight = loadGifFrames(SCENE_ASSETS.fxSilverKnightChargeGif);
    const gifPlayerAtkUppercut = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackUppercutGif
        : SCENE_ASSETS.playerGirlAttackUppercutGif,
      true,
    );
    const gifPlayerAtkThrust = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackThrustGif
        : SCENE_ASSETS.playerGirlAttackThrustGif,
      true,
    );
    const gifPlayerAtkSpin = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackSpinGif
        : SCENE_ASSETS.playerGirlAttackSpinGif,
      true,
    );
    const gifDoubleJumpJet = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.fxDoubleJumpBoyGif
        : SCENE_ASSETS.fxDoubleJumpGirlGif,
      true,
    );
    const gifPlayerIdle = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyIdleGif
        : SCENE_ASSETS.playerGirlIdleGif,
      true,
    );
    const imgWhiteCourtBg = new Image();
    imgWhiteCourtBg.src = SCENE_ASSETS.whiteCourtBg;
    const imgGoldenOperaBg = new Image();
    imgGoldenOperaBg.src = SCENE_ASSETS.goldenOperaBg;
    const imgGoldenChoirs = SCENE_ASSETS.goldenChoirSheets.map((src) => {
      const im = new Image();
      im.src = src;
      return im;
    });
    const imgQuestTarget = new Image();
    imgQuestTarget.src = SCENE_ASSETS.questTarget;
    const imgQuestHerb = new Image();
    imgQuestHerb.src = SCENE_ASSETS.questHerb;
    const imgQuestBrazier = new Image();
    imgQuestBrazier.src = SCENE_ASSETS.questBrazier;
    const imgQuestCandle = new Image();
    imgQuestCandle.src = SCENE_ASSETS.questCandle;
    const imgWhiteKingCrack = new Image();
    imgWhiteKingCrack.src = SCENE_ASSETS.whiteKingSlashCrack;
    const imgWhiteKingStar = new Image();
    imgWhiteKingStar.src = SCENE_ASSETS.whiteKingSevenStar;
    const vfxWhiteKingFeathers = loadGifFrames(SCENE_ASSETS.whiteKingFeathersGif);
    const vfxWhiteKingCoronation = loadGifFrames(SCENE_ASSETS.whiteKingCoronationGif);
    const vfxWhiteKingCape = loadGifFrames(SCENE_ASSETS.whiteKingCapeGif);
    const vfxWhiteKingCharge = loadGifFrames(SCENE_ASSETS.whiteKingChargeGif);
    const vfxWhiteKingKnights = [
      loadGifFrames(SCENE_ASSETS.whiteKingKnight1Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight2Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight3Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight4Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight5Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight6Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight7Gif),
      loadGifFrames(SCENE_ASSETS.whiteKingKnight8Gif),
    ];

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
      attackFacing: (effectiveSpawnX > cfg.worldWidth / 2 ? -1 : 1) as 1 | -1,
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
      attackStyle: "uppercut" as "uppercut" | "thrust" | "spin",
      comboResetTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1 as 1 | -1,
      crouching: false,
      crouchBlend: 0,
      landSquash: 0,
      jumpStretch: 0,
      doubleJumpSpin: 0,
      knockdownTimer: 0,
    };

    let cameraX = Math.max(
      0,
      Math.min(cfg.worldWidth - LOGICAL_W, player.x - LOGICAL_W / 2),
    );
    let shakeTime = 0;
    let shakeAmp = 0;
    let hitstopTimer = 0;
    let beetleSummonTimer = 6.0;
    let wormConcurrentHazardTimer = 2.6;
    let wormConcurrentNextType: "tail" | "tornado" = "tail";
    let beetleSeq = 0;

    // 4-stage classic 2D Boss Intro state machine
    let bossIntroStage: "none" | "emerge" | "title" | "done" =
      isGoldenBossArena ? "emerge" : "none";
    let bossIntroElapsed = 0;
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
    const doubleJumpJets: {
      x: number;
      y: number;
      timer: number;
      maxTimer: number;
    }[] = [];
    const orbs: HealOrb[] = [];
    const ghosts: DashGhost[] = [];
    const hitRings: HitRing[] = [];
    const kingHymnRings: Array<{
      x: number;
      y: number;
      r: number;
      maxR: number;
      speed: number;
      delay: number;
      hit: boolean;
    }> = [];
    const wormLightningBolts: Array<{ x: number; warn: number; active: number }> = [];
    const wormTailHazards: Array<{
      x: number;
      baseY: number;
      timer: number;
      duration: number;
      struck: boolean;
      facing: 1 | -1;
    }> = [];
    const wormTornadoHazards: Array<{
      x: number;
      y: number;
      vx: number;
      life: number;
      maxLife: number;
      patrolMin: number;
      patrolMax: number;
    }> = [];
    const leaves: LeafMote[] = [];

    const snowFlakes = Array.from({ length: 78 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      r: 1.2 + Math.random() * 2.2,
      vx: -38 - Math.random() * 35,
      vy: 34 + Math.random() * 44,
    }));

    const triggerShake = (amp: number, dur: number) => {
      shakeAmp = Math.max(shakeAmp, Math.min(6, amp * 0.45));
      shakeTime = Math.max(shakeTime, Math.min(0.24, dur * 0.75));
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

    const finalizeGoldenWormDefeat = (en: ActiveEnemy) => {
      en.alive = false;
      defeatedIdsRef.current.add(en.id);
      setKillsTotal(defeatedIdsRef.current.size);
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
      orbs.push({ x: en.x, y: en.y - 26, vy: -190, life: 12 });
      wormTailHazards.length = 0;
      wormTornadoHazards.length = 0;
      wormLightningBolts.length = 0;
    };

    const damageEnemy = (
      en: ActiveEnemy,
      dmg: number,
      isCrit: boolean,
      dir: number,
    ) => {
      if (!en.alive) return;
      if (
        en.kind === "goldenWorm" &&
        (en.bossAction === "king_hymn" ||
          en.bossAction === "defeat" ||
          en.bossAction === "form_magical")
      ) {
        emitSparks(
          en.x,
          en.y - 64,
          en.bossAction === "form_magical" ? "#f472b6" : "#fde047",
          6,
        );
        if (en.bossAction === "form_magical") {
          popups.push({
            x: en.x,
            y: en.y - 120,
            vy: -55,
            text: "✨ 魔法守護・無敵！",
            color: "#f9a8d4",
            life: 0.55,
          });
        }
        return;
      }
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
        if (en.kind === "goldenWorm" && !en.bossKingUsed) {
          en.hp = 1;
          en.alive = true;
          en.bossKingUsed = true;
          en.x = cfg.worldWidth * 0.5;
          en.y = en.baseY;
          en.vx = 0;
          en.vy = 0;
          en.bossAction = "king_hymn";
          en.bossActionTimer = 0;
          en.bossActionDuration = 9.0;
          en.bossDidStrike = false;
          en.bossDidHymnAudio = false;
          bossCutsceneTargetX = cfg.worldWidth * 0.5;
          wormTailHazards.length = 0;
          wormTornadoHazards.length = 0;
          wormLightningBolts.length = 0;
          enemyBolts.length = 0;
          for (const other of enemies) {
            if (other.alive && other !== en) {
              other.alive = false;
              if (!other.id.startsWith("boss-beetle-")) {
                defeatedIdsRef.current.add(other.id);
                setKillsTotal(defeatedIdsRef.current.size);
              }
              emitSparks(other.x, other.y - 26, "#fde047", 14);
            }
          }
          setKingHymnDialogStep(0);
          setBannerText("👑 黃金蚯蚓喚醒「國王蚯蚓」真身！鎏金歌劇殿堂正在展開……");
          triggerShake(9.5, 0.42);
          spawnHitRing(en.x, en.y - 64, 190, "#fde047", 0.6, true);
          emitSparks(en.x, en.y - 64, "#fde047", 40);
          return;
        }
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
          finalizeGoldenWormDefeat(en);
          return;
        }
        if (isBossOrElite || Math.random() < 0.45) {
          orbs.push({ x: en.x, y: en.y - 26, vy: -190, life: 12 });
        }
      } else {
        audioEngine.playWoodTap();
      }
    };

    const destroyChefFood = (ebi: number) => {
      const eb = enemyBolts[ebi];
      if (!eb || eb.kind !== "chefFlame") return;
      enemyBolts.splice(ebi, 1);
      audioEngine.playFindChime(1);
      spawnHitRing(eb.x, eb.y, 46, "#4ade80", 0.32, false);
      emitSparks(eb.x, eb.y, "#4ade80", 14);
      emitSparks(eb.x, eb.y, "#fde047", 8);
      if (hpRef.current < MAX_HP) {
        hpRef.current = Math.min(MAX_HP, hpRef.current + 1);
        setHp(hpRef.current);
      }
      popups.push({
        x: eb.x,
        y: eb.y - 24,
        vy: -60,
        text: "🍎 +1 HP",
        color: "#4ade80",
        life: 0.9,
      });
    };


    const performAttack = () => {
      if (
        warpingRef.current ||
        bossCutsceneTargetX !== null ||
        (silentBoss?.active && silentBoss.action === "whiteKingFlash") ||
        player.knockdownTimer > 0 ||
        player.attackCooldown > 0
      ) {
        return;
      }
      player.attackCooldown = 0.26;
      player.attackAnimTimer = 0.34;
      player.attackFacing = player.facing;
      player.comboStep =
        player.comboResetTimer > 0 ? (player.comboStep + 1) % 3 : 0;
      player.comboResetTimer = 1.25;
      const mode = playerAttackModeRef.current;
      player.attackStyle =
        mode === "combo"
          ? player.comboStep === 0
            ? "uppercut"
            : player.comboStep === 1
              ? "thrust"
              : "spin"
          : mode;
      if (player.dashTimer <= 0) {
        player.vx += player.attackFacing * 120;
      }

      const isFinisher = player.comboStep === 2;
      const slashRangeX = isFinisher ? 116 : 96;
      const slashCenterX = player.x + player.attackFacing * (slashRangeX * 0.52);
      const slashCenterY = player.crouching ? player.y - 26 : player.y - 40;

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
        for (let bi = silentBoss.bolts.length - 1; bi >= 0; bi -= 1) {
          const sbBolt = silentBoss.bolts[bi]!;
          if (sbBolt.kind === "soulOrb") continue;
          if (
            Math.abs(sbBolt.x - slashCenterX) <= slashRangeX * 0.65 &&
            Math.abs(sbBolt.y - slashCenterY) <= 68
          ) {
            cancelSilentBossBolt(bi);
            hitAny = true;
          }
        }
      }
      for (let ebi = enemyBolts.length - 1; ebi >= 0; ebi -= 1) {
        const eb = enemyBolts[ebi]!;
        if (eb.kind !== "chefFlame") continue;
        if (
          Math.abs(eb.x - slashCenterX) <= slashRangeX * 0.65 + 24 &&
          Math.abs(eb.y - slashCenterY) <= 68
        ) {
          destroyChefFood(ebi);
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
        pureAwakenDialogStepRef.current !== null ||
        whiteKingFlashDialogStepRef.current !== null ||
        kingHymnDialogStepRef.current !== null ||
        silentBossDefeatStepRef.current !== null ||
        activeNpcDialogRef.current !== null ||
        (silentBoss?.active && silentBoss.action === "whiteKingFlash") ||
        player.knockdownTimer > 0 ||
        player.dashCooldown > 0 ||
        player.dashTimer > 0
      ) {
        return;
      }
      player.dashTimer = 0.17;
      player.dashCooldown = 0.72;
      player.dashDir = player.facing;
      player.crouching = false;
      player.invuln = Math.max(player.invuln, 0.28);
      player.vy = 0;
      emitSparks(player.x - player.dashDir * 10, player.y - 12, "#bae6fd", 8);
      audioEngine.playWoodTap();
    };

    const damagePlayer = (knockDir: number, unavoidable = false) => {
      // TODO: 暫時開啟玩家無敵供戰鬥測試，測完記得改回 false 或移除
      const TEMPORARY_PLAYER_GOD_MODE = true;
      if (TEMPORARY_PLAYER_GOD_MODE || warpingRef.current) {
        return;
      }
      if (
        !unavoidable &&
        (player.invuln > 0 ||
          player.dashTimer > 0 ||
          player.knockdownTimer > 0)
      ) {
        return;
      }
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

    const knockbackPlayer = (
      knockDir: number,
      forceX: number,
      forceY: number,
      label: string,
    ) => {
      if (warpingRef.current || player.dashTimer > 0) return;
      player.vx = knockDir * forceX;
      player.vy = -forceY;
      player.grounded = false;
      player.knockdownTimer = 0.85;
      player.invuln = Math.max(player.invuln, 0.95);
      player.attackAnimTimer = 0;
      audioEngine.playDoorPush();
      emitSparks(player.x, player.y - 36, "#fde047", 12);
      popups.push({
        x: player.x,
        y: player.y - 82,
        vy: -75,
        text: label,
        color: "#fde68a",
        life: 0.7,
      });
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
      | "earthSlash"
      | "gravity"
      | "stomp"
      | "warcry"
      | "dimensionSlash"
      | "crimsonRain"
      | "skyThunder"
      | "pureAwaken"
      | "pureDaybreak"
      | "pureEcho"
      | "pureRelease"
      | "pureExcalibur"
      | "pureHeaven"
      | "pureFinale"
      | "pureLow"
      | "pureParry"
      | "purePlunge"
      | "pureRise"
      | "pureThrust"
      | "pureRevert"
      | "summonKnight"
      | "whiteKingFlash"
      | "ultimate";

    const SILENT_SKILL_LABELS: Record<SilentBossAction, string> = {
      idle: "沉默對峙",
      walk: "緩步逼近",
      run: "疾奔追擊",
      thrust: "聖屬性・蓄能聖刺",
      cleave: "物理・躍空跳躍斬",
      sweep: "物理・低身迴旋斬",
      frostquake: "魔法・霜棘破地",
      crescent: "魔法・弦月劍氣",
      lightning: "魔法・紫電落雷",
      earthSlash: "土元素・沙岩旋風",
      gravity: "紫曜・重力黑洞",
      stomp: "重踏・震地擊飛",
      warcry: "戰吼・霸氣震退",
      dimensionSlash: "空間・次元碎裂斬",
      crimsonRain: "飛空・猩紅火雨",
      skyThunder: "飛空・高空黃金雷霆",
      pureAwaken: "七曜合一・純白覺醒",
      pureDaybreak: "純白・黎明破曉",
      pureEcho: "純白・七曜殘影連斬",
      pureRelease: "純白・七曜解放",
      pureExcalibur: "純白・誓約黎明劍",
      pureHeaven: "純白・天界裁決",
      pureFinale: "終式・無垢之白",
      pureLow: "純白・低身斷雪斬",
      pureParry: "純白・神聖格擋反擊",
      purePlunge: "純白・蒼穹墜斬",
      pureRise: "純白・昇華聖斬",
      pureThrust: "純白・無垢聖刺",
      pureRevert: "純白退散・七曜歸寂",
      summonKnight: "召喚・銀鎧騎士衝鋒",
      whiteKingFlash: "白王一閃，萬象皆斷",
      ultimate: "大招・終式・古木藤刺",
    };

    interface SilentBossState {
      active: boolean;
      phase: 1 | 2;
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
      lightningBolts: Array<{ x: number; warn: number; active: number }>;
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
      whirlwinds: Array<{
        x: number;
        y: number;
        vx: number;
        life: number;
        maxLife: number;
      }>;
      gravityZones: Array<{
        x: number;
        y: number;
        life: number;
        maxLife: number;
        bursted: boolean;
      }>;
      dimensionRifts: Array<{
        x: number;
        y: number;
        warn: number;
        active: number;
        bursted: boolean;
      }>;
      dimensionTeleported: boolean;
      usedWarcry: boolean;
      usedGravity: boolean;
      usedSkyThunder: boolean;
      comboQueue: SilentBossAction[];
      isComboFollowup: boolean;
      attackTempo: "fast" | "normal" | "delayed";
      rainTick: number;
      goldenThunders: Array<{
        x: number;
        delay: number;
        active: number;
        struck: boolean;
      }>;
      pureBeams: Array<{
        x: number;
        y: number;
        dir: 1 | -1;
        len: number;
        life: number;
        maxLife: number;
      }>;
      pureShield: number;
      pureEchoRifts: Array<{
        x: number;
        y: number;
        warn: number;
        active: number;
      }>;
      knights: Array<{
        x: number;
        y: number;
        vx: number;
        facing: 1 | -1;
        warn: number;
        life: number;
        hitCd: number;
      }>;
      pureAwakenAt?: number;
      usedWhiteKingFlash: boolean;
      whiteKingStartX?: number;
      didKnightsKneelSfx?: boolean;
      didKnightsOathSfx?: boolean;
    }
    let silentBoss: SilentBossState | null = null;

    const cancelSilentBossBolt = (bi: number) => {
      if (!silentBoss) return;
      const sbBolt = silentBoss.bolts[bi];
      if (!sbBolt || sbBolt.kind === "soulOrb") return;
      silentBoss.bolts.splice(bi, 1);
      emitSparks(sbBolt.x, sbBolt.y, "#fde047", 10);
      emitSparks(sbBolt.x, sbBolt.y, "#7dd3fc", 8);
      spawnHitRing(sbBolt.x, sbBolt.y, 34, "#fde047", 0.2, false);
      popups.push({
        x: sbBolt.x,
        y: sbBolt.y - 22,
        vy: -55,
        text: "⚔ 抵銷",
        color: "#fde047",
        life: 0.45,
      });
      audioEngine.playHintPing();
    };

    const damageSilentBoss = (dmg: number, knockDir: number) => {
      if (!silentBoss || !silentBoss.active) return;
      const isDaybreakDashing =
        silentBoss.action === "pureDaybreak" &&
        silentBoss.actionTimer / silentBoss.actionDur >= 0.25 &&
        silentBoss.actionTimer / silentBoss.actionDur < 0.78;
      const isPureThrustDashing =
        silentBoss.action === "pureThrust" &&
        silentBoss.actionTimer / silentBoss.actionDur >= 0.3 &&
        silentBoss.actionTimer / silentBoss.actionDur < 0.85;
      const isPureParrying =
        silentBoss.action === "pureParry" &&
        silentBoss.actionTimer / silentBoss.actionDur < 0.68;
      if (
        silentBoss.action === "thrust" ||
        silentBoss.action === "pureAwaken" ||
        silentBoss.action === "pureRevert" ||
        silentBoss.action === "whiteKingFlash" ||
        isDaybreakDashing ||
        isPureThrustDashing ||
        isPureParrying
      ) {
        emitSparks(
          silentBoss.x,
          silentBoss.y - 72,
          silentBoss.phase === 2 ? "#ffffff" : "#fde047",
          8,
        );
        popups.push({
          x: silentBoss.x + (Math.random() - 0.5) * 20,
          y: silentBoss.y - 145,
          vy: -60,
          text:
            silentBoss.action === "pureAwaken"
              ? "✦ 七曜合一"
              : isPureParrying
                ? "⚔ 純白格擋！"
                : silentBoss.phase === 2
                  ? "✦ 銀白無敵"
                  : "✦ 聖光無敵",
          color: silentBoss.phase === 2 ? "#ffffff" : "#fde047",
          life: 0.45,
        });
        audioEngine.playHintPing();
        return;
      }

      if (silentBoss.phase === 2 && silentBoss.pureShield > 0) {
        silentBoss.pureShield = Math.max(0, silentBoss.pureShield - dmg);
        silentBoss.hitFlash = 0.1;
        emitSparks(silentBoss.x, silentBoss.y - 75, "#e2e8f0", 12);
        popups.push({
          x: silentBoss.x + (Math.random() - 0.5) * 20,
          y: silentBoss.y - 145,
          vy: -70,
          text: silentBoss.pureShield <= 0 ? "✦ 護盾碎裂！" : `護盾 -${dmg}`,
          color: silentBoss.pureShield <= 0 ? "#fde047" : "#f8fafc",
          life: 0.65,
        });
        if (silentBoss.pureShield <= 0) {
          audioEngine.playDoorSlam();
          spawnHitRing(silentBoss.x, silentBoss.y - 72, 180, "#ffffff", 0.42, true);
          emitSparks(silentBoss.x, silentBoss.y - 72, "#ffffff", 28);
        }
        return;
      }

      silentBoss.hp = Math.max(0, silentBoss.hp - dmg);
      silentBoss.hitFlash = 0.14;
      if (
        silentBoss.phase !== 2 &&
        silentBoss.action !== "ultimate" &&
        silentBoss.action !== "pureFinale"
      ) {
        silentBoss.x = Math.max(
          160,
          Math.min(cfg.worldWidth - 160, silentBoss.x + knockDir * 8),
        );
      }
      emitSparks(
        silentBoss.x,
        silentBoss.y - 75,
        silentBoss.phase === 2 ? "#ffffff" : "#7dd3fc",
        10,
      );
      popups.push({
        x: silentBoss.x + (Math.random() - 0.5) * 20,
        y: silentBoss.y - 145,
        vy: -70,
        text: `-${dmg}`,
        color: silentBoss.phase === 2 ? "#f8fafc" : "#bae6fd",
        life: 0.6,
      });

      // Trigger Phase 2: Seven-Luminaries Unified Pure White Form with independent Phase 2 HP bar
      if (silentBoss.hp <= 0 && silentBoss.phase === 1) {
        silentBoss.phase = 2;
        silentBoss.maxHp = 260;
        silentBoss.hp = silentBoss.maxHp;
        silentBoss.pureShield = 180;
        silentBoss.action = "pureAwaken";
        silentBoss.pureAwakenAt = performance.now();
        silentBoss.actionTimer = 0;
        silentBoss.actionDur = 2.65;
        silentBoss.didStrike = false;
        silentBoss.comboQueue.length = 0;
        silentBoss.comboQueue.push("summonKnight");
        silentBoss.y = cfg.groundY;
        silentBoss.dashVx = 0;
        audioEngine.playDoorMonsterOpen();
        audioEngine.playBgm("kaiPhase2", {
          fadeInMs: 800,
          fadeOutMs: 650,
          restart: true,
        });
        setPureAwakenDialogStep(0);
        const sevenColors = [
          "#ef4444",
          "#f97316",
          "#fde047",
          "#4ade80",
          "#38bdf8",
          "#818cf8",
          "#c084fc",
        ];
        for (const col of sevenColors) {
          emitSparks(silentBoss.x, silentBoss.y - 76, col, 8);
        }
        emitSparks(silentBoss.x, silentBoss.y - 76, "#ffffff", 30);
        spawnHitRing(silentBoss.x, silentBoss.y - 72, 240, "#ffffff", 0.55, true);
        setBossTitleReveal({
          id: Date.now() + Math.random(),
          variant: "boss",
          eyebrow: "PHASE 2 · 七曜合一",
          title: "純白劍聖・凱",
          subtitle: "以此劍，守護世間一切美好！",
        });
        setSilentBossHud({
          hp: silentBoss.hp,
          maxHp: silentBoss.maxHp,
          skillLabel: "【純白型態】七曜合一・純白覺醒",
          phase: 2,
        });
        return;
      }

      setSilentBossHud({
        hp: silentBoss.hp,
        maxHp: silentBoss.maxHp,
        phase: silentBoss.phase,
        skillLabel:
          silentBoss.phase === 2
            ? `【純白型態】${SILENT_SKILL_LABELS[silentBoss.action]}`
            : SILENT_SKILL_LABELS[silentBoss.action],
      });
      if (silentBoss.hp <= 0) {
        if (silentBoss.phase === 2 && !silentBoss.usedWhiteKingFlash) {
          silentBoss.usedWhiteKingFlash = true;
          silentBoss.hp = 1;
          silentBoss.action = "whiteKingFlash";
          silentBoss.actionTimer = 0;
          silentBoss.actionDur = 8.2;
          silentBoss.didStrike = false;
          silentBoss.comboQueue.length = 0;
          silentBoss.bolts.length = 0;
          silentBoss.lightningBolts.length = 0;
          silentBoss.goldenThunders.length = 0;
          silentBoss.pureBeams.length = 0;
          silentBoss.knights.length = 0;
          silentBoss.y = cfg.groundY;
          silentBoss.dashVx = 0;
          // Stage framing: Camera locked to stage; Player in center surrounded by 8 knights (4 left, 4 right), White King on visible right
          const stageCenter = Math.max(
            LOGICAL_W * 0.5,
            Math.min(cfg.worldWidth - LOGICAL_W * 0.5, silentBoss.x),
          );
          const stageLeft = Math.max(
            0,
            Math.min(cfg.worldWidth - LOGICAL_W, stageCenter - LOGICAL_W * 0.5),
          );
          cameraX = stageLeft;
          player.x = stageLeft + 492;
          player.y = cfg.groundY;
          player.vx = 0;
          player.vy = 0;
          player.grounded = true;
          player.facing = 1;
          silentBoss.x = stageLeft + LOGICAL_W - 145;
          silentBoss.whiteKingStartX = silentBoss.x;
          silentBoss.didKnightsKneelSfx = false;
          silentBoss.didKnightsOathSfx = false;
          silentBoss.facing = -1;
          audioEngine.playBgm("churchBell", {
            fadeInMs: 120,
            fadeOutMs: 500,
            restart: true,
          });
          setWhiteKingFlashDialogStep(0);
          setSilentBossHud({
            hp: 1,
            maxHp: silentBoss.maxHp,
            phase: 2,
            skillLabel: "【聖鐘敲響，王冠加冕】",
          });
          return;
        }
        if (silentBoss.phase === 2) {
          silentBoss.action = "pureRevert";
          silentBoss.actionTimer = 0;
          silentBoss.actionDur = 2.4;
          silentBoss.didStrike = false;
          silentBoss.comboQueue.length = 0;
          silentBoss.bolts.length = 0;
          silentBoss.lightningBolts.length = 0;
          silentBoss.goldenThunders.length = 0;
          silentBoss.pureBeams.length = 0;
          silentBoss.y = cfg.groundY;
          silentBoss.dashVx = 0;
          setSilentBossHud({
            hp: 0,
            maxHp: silentBoss.maxHp,
            skillLabel: SILENT_SKILL_LABELS.pureRevert,
          });
          return;
        }
        silentBoss.phase = 1; // 被擊敗後解除純白型態
        silentBoss.active = false;
        silentBoss.bolts.length = 0;
        silentBoss.whirlwinds.length = 0;
        silentBoss.gravityZones.length = 0;
        silentBoss.dimensionRifts.length = 0;
        silentBoss.knights.length = 0;
        silentBossDefeatedRef.current = true;
        setSilentBossDefeated(true);
        setSilentBossHud(null);
        setSilentBossDefeatStep(0);
        onUpdateTownQuestRef.current?.((prev) => ({
          ...prev,
          swordsmanDueled: true,
        }));
        audioEngine.playCompleteFanfare();
        audioEngine.playBgm("fjordnosundakaze", {
          fadeInMs: 1100,
          fadeOutMs: 800,
        });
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
        phase: 1,
        x: 1290,
        y: cfg.groundY,
        facing: player.x < 1290 ? -1 : 1,
        hp: 260,
        maxHp: 260,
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
        lightningBolts: [],
        judgementXs: [],
        judgementWarn: 0,
        judgementActive: 0,
        bolts: [],
        whirlwinds: [],
        gravityZones: [],
        dimensionRifts: [],
        dimensionTeleported: false,
        usedWarcry: false,
        usedGravity: false,
        usedSkyThunder: false,
        comboQueue: [],
        isComboFollowup: false,
        attackTempo: "normal",
        rainTick: 0,
        goldenThunders: [],
        pureBeams: [],
        pureShield: 0,
        pureEchoRifts: [],
        knights: [],
        usedWhiteKingFlash: false,
      };
      audioEngine.playDoorSlam();
      audioEngine.playBgm("kaiPhase1", {
        fadeInMs: 700,
        fadeOutMs: 600,
        restart: true,
      });
      triggerShake(9, 0.4);
      setSilentBossHud({
        hp: 260,
        maxHp: 260,
        phase: 1,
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

    healPlayerFullRef.current = () => {
      hpRef.current = MAX_HP;
      setHp(MAX_HP);
      audioEngine.playFindChime(3);
      emitSparks(player.x, player.y - 36, "#4ade80", 20);
    };

    let gateRaidWave: 0 | 1 | 2 = 0;
    const spawnGateRaidWave = (wave: 1 | 2) => {
      gateRaidWave = wave;
      const specs: Array<{ kind: "lanternWisp" | "wraith"; x: number; y: number }> =
        wave === 1
          ? [
              { kind: "lanternWisp", x: 320, y: 310 },
              { kind: "wraith", x: 640, y: 315 },
              { kind: "lanternWisp", x: 960, y: 300 },
            ]
          : [
              { kind: "wraith", x: 260, y: 315 },
              { kind: "lanternWisp", x: 520, y: 290 },
              { kind: "wraith", x: 840, y: 315 },
              { kind: "lanternWisp", x: 1080, y: 305 },
            ];
      specs.forEach((sp, idx) => {
        const mob = createEnemyInstance({
          id: `gate-raid-${wave}-${idx}`,
          kind: sp.kind,
          x: sp.x,
          y: sp.y,
          patrolMin: 140,
          patrolMax: cfg.worldWidth - 140,
        });
        enemies.push(mob);
        spawnHitRing(sp.x, sp.y, 68, "#a855f7", 0.36, false);
        emitSparks(sp.x, sp.y, "#c084fc", 14);
      });
    };

    startGateRaidRef.current = () => {
      if (rawCfg.id !== "fc-village-gate" || gateRaidActiveRef.current) return;
      gateRaidActiveRef.current = true;
      audioEngine.playDoorSlam();
      triggerShake(7.5, 0.32);
      spawnGateRaidWave(1);
      setBannerText("🌙 午夜鐘聲低鳴——未至者正包抄村頭！擊退兩波來襲以守住大門！");
    };

    if (
      rawCfg.id === "fc-village-tail" &&
      townQuestStateRef.current.gateRaidCleared &&
      !townQuestStateRef.current.tailKaiWitnessed
    ) {
      onUpdateTownQuestRef.current?.((prev) => ({
        ...prev,
        tailKaiWitnessed: true,
      }));
      spawnHitRing(640, cfg.groundY - 56, 150, "#fde047", 0.55, true);
      emitSparks(640, cfg.groundY - 56, "#c084fc", 28);
      setBannerText(
        "⚔ 你趕到城尾時，凱已一劍斬散所有未至者！「想出村，就回『殘鐘祈願所』向我證明覺悟。」",
      );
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

      if (code === "Escape" && !e.repeat && activeNpcDialogRef.current) {
        e.preventDefault();
        audioEngine.playWoodTap();
        setActiveNpcDialog(null);
        return;
      }

      if (
        bossCutsceneTargetX === null &&
        !(silentBoss?.active && silentBoss.action === "whiteKingFlash") &&
        player.knockdownTimer <= 0 &&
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
      } else if (code === "KeyQ" && !e.repeat) {
        setPlayerAttackMode((prev) =>
          prev === "combo"
            ? "uppercut"
            : prev === "uppercut"
              ? "thrust"
              : prev === "thrust"
                ? "spin"
                : "combo",
        );
      } else if (
        (code === "KeyE" || code === "KeyF" || code === "Enter") &&
        !e.repeat
      ) {
        if (pureAwakenDialogStepRef.current !== null) {
          audioEngine.playWoodTap();
          setPureAwakenDialogStep((prev) => {
            if (prev === null) return null;
            return prev + 1 < PURE_AWAKEN_SLIDES.length ? prev + 1 : null;
          });
        } else if (whiteKingFlashDialogStepRef.current !== null) {
          audioEngine.playWoodTap();
          setWhiteKingFlashDialogStep((prev) => {
            if (prev === null) return null;
            const next = prev + 1;
            if (next < WHITE_KING_FLASH_SLIDES.length) return next;
            setBossTitleReveal({
              id: Date.now() + Math.random(),
              variant: "boss",
              eyebrow: "【聖鐘敲響，王冠加冕】",
              title: "白王一閃，萬象皆斷",
              subtitle: "THE WHITE KING · SEVERANCE",
            });
            return null;
          });
        } else if (silentBossDefeatStepRef.current !== null) {
          audioEngine.playWoodTap();
          setSilentBossDefeatStep((prev) => {
            if (prev === null) return null;
            return prev + 1 < KAI_DEFEAT_CUTSCENE_SLIDES.length ? prev + 1 : null;
          });
        } else if (activeNpcDialogRef.current) {
          audioEngine.playWoodTap();
          setActiveNpcDialog((prev) => {
            if (!prev) return null;
            const activeLines =
              prev.npc.isHiddenBossTrigger &&
              !talkedSimonRef.current &&
              prev.npc.dismissiveLines
                ? prev.npc.dismissiveLines
                : silentBossDefeatedRef.current && prev.npc.postDuelLines
                  ? prev.npc.postDuelLines
                  : prev.npc.lines;
            if (prev.lineIndex + 1 < activeLines.length) {
              return { ...prev, lineIndex: prev.lineIndex + 1 };
            }
            return null;
          });
        } else if (activeNpcLocal) {
          startNpcConversationRef.current(activeNpcLocal);
        } else {
          // Check interactive side-quest world props (Herbs in fc-1, Candles in fc-village-shrine)
          let interactedProp = false;
          if (rawCfg.id === "fc-1") {
            const herbXs = [520, 1060, 1580];
            for (let hi = 0; hi < herbXs.length; hi += 1) {
              const bit = 1 << hi;
              if (
                !(townQuestStateRef.current.herbsMask & bit) &&
                Math.abs(player.x - herbXs[hi]!) <= 78
              ) {
                interactedProp = true;
                audioEngine.playFindChime(2);
                emitSparks(herbXs[hi]!, cfg.groundY - 22, "#38bdf8", 18);
                onUpdateTownQuestRef.current?.((prev) => ({
                  ...prev,
                  herbsMask: prev.herbsMask | bit,
                }));
                setBannerText("🌿 採集到「霜葉冰藍雪蓮」！交給鐘樓廣場的蕾娜可獲得免費治療。");
                break;
              }
            }
          } else if (rawCfg.id === "fc-village-shrine") {
            const candleXs = [320, 960, 1480];
            for (let ci = 0; ci < candleXs.length; ci += 1) {
              const bit = 1 << ci;
              if (
                !(townQuestStateRef.current.candlesLitMask & bit) &&
                Math.abs(player.x - candleXs[ci]!) <= 78
              ) {
                interactedProp = true;
                audioEngine.playFindChime(2);
                emitSparks(candleXs[ci]!, cfg.groundY - 38, "#fde047", 20);
                onUpdateTownQuestRef.current?.((prev) => ({
                  ...prev,
                  candlesLitMask: prev.candlesLitMask | bit,
                }));
                setBannerText("🕯 點亮了殘鐘下的象牙冰燭！");
                break;
              }
            }
          }
          if (!interactedProp && activePortalLocal) {
            triggerPortalRef.current(activePortalLocal);
          }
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
      const isNight =
        timeOfDayRef.current === "night" || gateRaidActiveRef.current;

      // Village Gate Night Raid Wave Progression
      if (gateRaidActiveRef.current && rawCfg.id === "fc-village-gate") {
        const raidAlive = enemies.some(
          (e) => e.alive && e.id.startsWith("gate-raid-"),
        );
        if (!raidAlive) {
          if (gateRaidWave === 1) {
            spawnGateRaidWave(2);
            setBannerText("⚠ 第二波未至者從雪霧中湧來了！守住村口！");
          } else if (gateRaidWave === 2) {
            gateRaidActiveRef.current = false;
            gateRaidWave = 0;
            audioEngine.playCompleteFanfare();
            onUpdateTownQuestRef.current?.((prev) => ({
              ...prev,
              gateRaidCleared: true,
              nightDefendedCount: Math.max(prev.nightDefendedCount, 3),
            }));
            setBannerText(
              "★ 村頭守住了！不好，北境「城尾」的警鐘也響了——快穿過村莊去支援羅蘭！",
            );
          }
        }
      }

      // Target Practice Minigame Hit Detection in fc-village-center
      if (targetPracticeActiveRef.current && rawCfg.id === "fc-village-center") {
        const targets = [
          { x: 360, y: 470 },
          { x: 620, y: 390 },
          { x: 880, y: 470 },
          { x: 1140, y: 390 },
          { x: 1400, y: 470 },
        ];
        for (let ti = 0; ti < targets.length; ti += 1) {
          const bit = 1 << ti;
          if (targetHitMaskRef.current & bit) continue;
          const tg = targets[ti]!;
          const hitBySlash = slashes.some(
            (sl) => Math.abs(sl.x - tg.x) <= 72 && Math.abs(sl.y - tg.y) <= 72,
          );
          const hitByBolt = bolts.some(
            (b) => Math.hypot(b.x - tg.x, b.y - tg.y) <= 56,
          );
          if (hitBySlash || hitByBolt) {
            targetHitMaskRef.current |= bit;
            audioEngine.playFindChime(2);
            spawnHitRing(tg.x, tg.y, 72, "#fb7185", 0.36, true);
            emitSparks(tg.x, tg.y, "#fde047", 20);
            const totalHit = [0, 1, 2, 3, 4].filter(
              (k) => (targetHitMaskRef.current & (1 << k)) !== 0,
            ).length;
            setTargetPracticeHits(totalHit);
            if (totalHit >= 5) {
              setTargetPracticeActive(false);
              audioEngine.playCompleteFanfare();
              onUpdateTownQuestRef.current?.((prev) => ({
                ...prev,
                targetPracticeDone: true,
              }));
              setBannerText("🎯 太神準了！完成小迪的冰雪打靶練習！");
            }
          }
        }
      }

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
            bossIntroStage = "done";
            bossIntroElapsed = 0;
            setBossTitleReveal(null);
            bossCutsceneTargetX = null;
            goldenBossAlive.bossAction = "idle";
            goldenBossAlive.bossActionTimer = 0;
            goldenBossAlive.bossActionDuration = 0.7;
            setBossIntroLetterbox(false);
            setBossHud({
              hp: goldenBossAlive.hp,
              maxHp: goldenBossAlive.maxHp,
              skillLabel: "雪原地下霸主",
            });
            setBannerText("⚔ 戰鬥開始！擊敗黃金蚯蚓王解除前後傳點封印！");
            audioEngine.playDoorPush();
            triggerShake(5, 0.18);
          }
        }
      }

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      }
      const dt =
        pureAwakenDialogStepRef.current !== null ||
        whiteKingFlashDialogStepRef.current !== null ||
        kingHymnDialogStepRef.current !== null
          ? 0
          : hitstopTimer > 0
            ? rawDt * 0.18
            : rawDt;

      // 1. Player Physics
      if (warpingRef.current) {
        player.dashTimer = 0;
        player.vx = 0;
      } else {
        const isWhiteKingCutscene = Boolean(
          silentBoss && silentBoss.active && silentBoss.action === "whiteKingFlash",
        );
        const isCutsceneLocked =
          bossCutsceneTargetX !== null ||
          (isWhiteKingCutscene && !silentBoss?.didStrike);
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
        if (player.dashTimer > 0) {
          player.dashTimer = Math.max(0, player.dashTimer - dt);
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
        if (player.knockdownTimer > 0) {
          player.knockdownTimer = Math.max(0, player.knockdownTimer - dt);
        }

        const wasGrounded = player.grounded;
        const prevY = player.y;
        const prevVy = player.vy;

        if (isCutsceneLocked) {
          player.crouching = false;
          player.h = 74;
          player.vx = 0;
          player.vy += GRAVITY * dt;
          player.y += player.vy * dt;
        } else if (player.knockdownTimer > 0) {
          player.crouching = false;
          player.h = 74;
          player.vx *= Math.max(0, 1 - dt * (player.grounded ? 7.5 : 1.4));
          player.vy += GRAVITY * dt;
          player.x += player.vx * dt;
          player.y += player.vy * dt;
        } else if (player.dashTimer > 0) {
          player.crouching = false;
          player.h = 74;
          player.vx = player.dashDir * 780;
          player.vy = 0;
          ghosts.push({
            x: player.x,
            y: player.y,
            facing: player.dashDir,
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

          const dropDown = keys.has("KeyS") || keys.has("ArrowDown");
          const wasCrouching = player.crouching;
          player.crouching = player.grounded && dropDown;
          player.h = player.crouching ? 44 : 74;
          if (!wasCrouching && player.crouching) {
            emitSparks(player.x, player.y, "#e2e8f0", 5);
          }

          if (dir !== 0) {
            const moveDir = dir > 0 ? 1 : -1;
            player.facing = moveDir;
            if (moveDir !== player.attackFacing && player.attackAnimTimer < 0.2) {
              player.attackAnimTimer = 0;
            }
            const targetSpeed = player.crouching ? MOVE_SPEED * 0.42 : MOVE_SPEED;
            player.vx += (dir * targetSpeed - player.vx) * Math.min(1, dt * 16);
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

          if (player.jumpBuffer > 0) {
            if (
              dropDown &&
              player.grounded &&
              player.y < getMapGroundY(cfg, player.x) - 4
            ) {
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
              doubleJumpJets.push({ x: player.x, y: player.y, timer: 0.28, maxTimer: 0.28 });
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
        const slopeGroundY = getMapGroundY(cfg, player.x);
        if (player.y >= slopeGroundY) {
          player.y = slopeGroundY;
          player.vy = 0;
          player.grounded = true;
        } else if (
          wasGrounded &&
          player.vy >= 0 &&
          !(keys.has("KeyS") || keys.has("ArrowDown")) &&
          slopeGroundY - player.y <= 18
        ) {
          player.y = slopeGroundY;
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

      // 2. Camera Follow (pans to Boss during intro cutscene, locks stage during White King Flash)
      const isWhiteKingCamLocked = Boolean(
        silentBoss && silentBoss.active && silentBoss.action === "whiteKingFlash",
      );
      const isKingHymnActive = enemies.some(
        (e) => e.alive && e.kind === "goldenWorm" && e.bossAction === "king_hymn",
      );
      if (isWhiteKingCamLocked && silentBoss) {
        const wkCam = Math.max(
          0,
          Math.min(
            cfg.worldWidth - LOGICAL_W,
            (silentBoss.whiteKingStartX ?? silentBoss.x) - (LOGICAL_W - 145),
          ),
        );
        cameraX = wkCam;
        if (player.x < wkCam + 55) {
          player.x = wkCam + 55;
          player.vx = 0;
        }
      } else if (isKingHymnActive) {
        const khCam = Math.max(
          0,
          Math.min(cfg.worldWidth - LOGICAL_W, cfg.worldWidth * 0.5 - LOGICAL_W * 0.5),
        );
        cameraX += (khCam - cameraX) * Math.min(1, Math.max(dt, rawDt) * 8);
      } else {
        const camFocusX =
          bossCutsceneTargetX !== null
            ? (player.x + bossCutsceneTargetX) * 0.5
            : player.x + player.facing * 85;
        const desiredCam = Math.max(
          0,
          Math.min(cfg.worldWidth - LOGICAL_W, camFocusX - LOGICAL_W / 2),
        );
        cameraX += (desiredCam - cameraX) * Math.min(1, dt * 7);
      }

      // 3. Bolts
      for (let i = bolts.length - 1; i >= 0; i -= 1) {
        const b = bolts[i]!;
        b.x += b.vx * dt;
        b.life -= dt;

        let consumed = false;
        if (silentBoss && silentBoss.active) {
          for (let bi = silentBoss.bolts.length - 1; bi >= 0; bi -= 1) {
            const sbBolt = silentBoss.bolts[bi]!;
            if (sbBolt.kind === "soulOrb") continue;
            if (Math.hypot(b.x - sbBolt.x, b.y - sbBolt.y) <= 36) {
              cancelSilentBossBolt(bi);
              consumed = true;
              break;
            }
          }
          if (
            !consumed &&
            Math.abs(b.x - silentBoss.x) <= 58 &&
            Math.abs(b.y - (silentBoss.y - 75)) <= 85
          ) {
            damageSilentBoss(b.damage, b.vx >= 0 ? 1 : -1);
            consumed = true;
          }
        }
        for (let ebi = enemyBolts.length - 1; ebi >= 0; ebi -= 1) {
          if (consumed) break;
          const eb = enemyBolts[ebi]!;
          if (eb.kind !== "chefFlame") continue;
          if (Math.hypot(b.x - eb.x, b.y - eb.y) <= 36) {
            destroyChefFood(ebi);
            consumed = true;
            break;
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

          if (
            en.bossAction !== "king_hymn" &&
            en.bossAction !== "defeat"
          ) {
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
          }

          // Independent concurrent Tail Piercing & Tornado hazards while costumed body fights!
          if (
            (bossIntroStage === "none" || bossIntroStage === "done") &&
            en.bossAction !== "king_hymn" &&
            en.bossAction !== "defeat" &&
            en.bossAction !== "emerge" &&
            en.bossAction !== "intro_roar"
          ) {
            wormConcurrentHazardTimer -= dt;
            if (wormConcurrentHazardTimer <= 0) {
              wormConcurrentHazardTimer = enraged ? 3.2 : 4.3;
              if (
                wormConcurrentNextType === "tail" &&
                en.bossAction !== "tailwhip"
              ) {
                wormConcurrentNextType = "tornado";
                const tx1 = Math.max(
                  en.patrolMin - 60,
                  Math.min(en.patrolMax + 60, player.x + (Math.random() < 0.5 ? 10 : -10)),
                );
                wormTailHazards.push({
                  x: tx1,
                  baseY: en.baseY,
                  timer: 0,
                  duration: enraged ? 1.05 : 1.18,
                  struck: false,
                  facing: player.x >= tx1 ? 1 : -1,
                });
                if (enraged) {
                  const tx2 = Math.max(
                    en.patrolMin - 50,
                    Math.min(en.patrolMax + 50, tx1 + (player.x > en.x ? 190 : -190)),
                  );
                  wormTailHazards.push({
                    x: tx2,
                    baseY: en.baseY,
                    timer: 0,
                    duration: 1.05,
                    struck: false,
                    facing: player.x >= tx2 ? 1 : -1,
                  });
                }
              } else if (en.bossAction !== "whirlwind") {
                wormConcurrentNextType = "tail";
                const spawnX = Math.max(
                  en.patrolMin - 50,
                  Math.min(
                    en.patrolMax + 50,
                    en.x + (player.x >= en.x ? -160 : 160),
                  ),
                );
                wormTornadoHazards.push({
                  x: spawnX,
                  y: en.baseY,
                  vx: (player.x >= spawnX ? 1 : -1) * (enraged ? 245 : 195),
                  life: enraged ? 2.6 : 2.2,
                  maxLife: enraged ? 2.6 : 2.2,
                  patrolMin: en.patrolMin - 80,
                  patrolMax: en.patrolMax + 80,
                });
                spawnHitRing(spawnX, en.baseY - 48, 86, "#fde047", 0.34, false);
              }
            }
          }

          en.bossActionTimer += dt;
          const prog = Math.min(1, en.bossActionTimer / Math.max(0.1, en.bossActionDuration));

          // Always keep the boss's head facing the player
          en.facing = dx >= 0 ? 1 : -1;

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
                const newFormPool: GoldenBossAttack[] = [
                  "form_muscle",
                  "form_disco",
                  "form_angel",
                  "form_magical",
                  "form_samurai",
                  "form_chef",
                  "form_knight",
                ];
                let nextAtk: GoldenBossAttack;
                if (Math.random() < 0.8) {
                  if (!en.bossFormBag || en.bossFormBag.length === 0) {
                    const bag = [...newFormPool];
                    for (let i = bag.length - 1; i > 0; i -= 1) {
                      const j = Math.floor(Math.random() * (i + 1));
                      const tmp = bag[i]!;
                      bag[i] = bag[j]!;
                      bag[j] = tmp;
                    }
                    en.bossFormBag = bag;
                  }
                  nextAtk = en.bossFormBag.pop() ?? "form_muscle";
                } else {
                  const choices: GoldenBossAttack[] =
                    dist < 190
                      ? ["headbutt", "whirlwind", "tailwhip", "bite", "dive", "needles"]
                      : ["needles", "fireball", "dive", "whirlwind", "tailwhip", "headbutt"];
                  const filtered = choices.filter((c) => c !== en.bossLastAttack);
                  nextAtk =
                    filtered[Math.floor(Math.random() * filtered.length)] ?? "needles";
                }
                en.bossLastAttack = nextAtk;
                en.bossAction = nextAtk;
                en.bossActionTimer = 0;
                en.bossActionDuration =
                  nextAtk === "whirlwind"
                    ? 1.45
                    : nextAtk === "form_disco"
                      ? 2.7
                      : nextAtk === "form_magical"
                        ? 4.0
                        : nextAtk === "form_angel"
                          ? 3.8
                          : nextAtk === "form_knight"
                            ? 2.7
                            : nextAtk === "form_chef"
                              ? 3.6
                              : nextAtk === "form_muscle"
                                ? 2.6
                                : nextAtk === "form_samurai"
                                  ? 2.55
                            : nextAtk === "dive"
                              ? 1.25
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
                en.bossTailX2 = null;
                en.facing = dx >= 0 ? 1 : -1;
                if (nextAtk === "form_disco") {
                  audioEngine.playBgm("famipop4", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                }
                if (nextAtk === "form_magical") {
                  audioEngine.playBgm("candybouquet", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                }
                if (nextAtk === "form_knight") {
                  audioEngine.playBgm("tanoshiibouken", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                }
                if (nextAtk === "form_angel") {
                  audioEngine.playBgm("saishuusen", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                }
                if (nextAtk === "form_chef") {
                  audioEngine.playBgm("hajimetenookashidukuri", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                }
                if (nextAtk === "form_samurai") {
                  audioEngine.playBgm("hanamatsuri", {
                    fadeInMs: 120,
                    fadeOutMs: 160,
                    restart: true,
                  });
                  const centerX = cfg.worldWidth * 0.5;
                  const cloneOffsets = [-360, -180, 180, 360];
                  en.bossSamuraiClones = cloneOffsets.map((off) => {
                    const cx = Math.max(
                      en.patrolMin - 60,
                      Math.min(en.patrolMax + 60, centerX + off),
                    );
                    emitSparks(cx, en.baseY - 56, "#f472b6", 14);
                    spawnHitRing(cx, en.baseY - 56, 95, "#f472b6", 0.32, true);
                    return {
                      x: cx,
                      facing: player.x >= cx ? 1 : -1,
                    };
                  });
                } else {
                  en.bossSamuraiClones = undefined;
                }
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
                } else if (nextAtk === "form_magical") {
                  en.bossMagicTargetX = Math.max(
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
            } else if (en.bossAction === "form_muscle") {
              // Pulsing Muscle Repulsion Aura: forcefully knocks back nearby players (2x range)!
              if (
                Math.abs(player.x - en.x) <= 440 &&
                Math.abs(player.y - en.baseY) <= 260
              ) {
                const pushDir = player.x >= en.x ? 1 : -1;
                player.vx = pushDir * 560;
                if (player.grounded) {
                  player.vy = -250;
                  player.grounded = false;
                }
                if (Math.random() < 0.35) {
                  spawnHitRing(en.x, en.y - 68, 320, "#fbbf24", 0.28, false);
                  emitSparks(player.x, player.y - 36, "#fde047", 8);
                }
              }
              const triggerMuscleSlam = (power: number) => {
                audioEngine.playDoorPush();
                triggerShake(10 * power, 0.32);
                spawnHitRing(en.x, en.baseY - 18, 390 * power, "#fde047", 0.48, true);
                emitSparks(en.x, en.baseY - 24, "#fbbf24", 34);
                for (const dir of [-1, 1] as const) {
                  enemyBolts.push({
                    kind: "shockwave",
                    x: en.x + dir * 34,
                    y: en.baseY - 18,
                    vx: dir * (enraged ? 510 : 420) * power,
                    vy: 0,
                    life: 2.1,
                  });
                }
                if (
                  Math.abs(player.x - en.x) <= 310 * power &&
                  Math.abs(player.y - en.baseY) <= 180
                ) {
                  damagePlayer(player.x >= en.x ? 1 : -1);
                }
              };
              if (!en.bossDidStrike && prog >= 0.36) {
                en.bossDidStrike = true;
                triggerMuscleSlam(1);
              }
              if (en.bossTailX2 === null && prog >= 0.72) {
                en.bossTailX2 = 1;
                triggerMuscleSlam(1.18);
              }
              if (prog >= 1) {
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "form_disco") {
              const emitDiscoBurst = (offsetAngle: number) => {
                audioEngine.playWoodTap();
                const count = enraged ? 10 : 8;
                const spd = enraged ? 460 : 390;
                for (let i = 0; i < count; i += 1) {
                  const ang = offsetAngle + (i / count) * Math.PI * 2;
                  enemyBolts.push({
                    kind: "discoOrb",
                    x: en.x,
                    y: en.y - 68,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    life: 2.2,
                  });
                }
                spawnHitRing(en.x, en.y - 68, 135, "#f472b6", 0.38, true);
                emitSparks(en.x, en.y - 68, "#fde047", 22);
              };
              if (!en.bossDidStrike && prog >= 0.24) {
                en.bossDidStrike = true;
                emitDiscoBurst(0);
              }
              if (en.bossTailX2 === null && prog >= 0.52) {
                en.bossTailX2 = 1;
                emitDiscoBurst(Math.PI / 8);
              }
              if (en.bossTailX2 === 1 && prog >= 0.8) {
                en.bossTailX2 = 2;
                emitDiscoBurst(Math.PI / 4);
              }
              if (prog >= 1) {
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "form_angel") {
              const triggerPurplePillars = (sweepDir: 1 | -1, count: number) => {
                audioEngine.playDoorPush();
                const center = Math.max(220, Math.min(cfg.worldWidth - 220, player.x));
                const startX = center - sweepDir * ((count - 1) * 0.5 * 210);
                for (let idx = 0; idx < count; idx += 1) {
                  wormLightningBolts.push({
                    x: Math.max(
                      120,
                      Math.min(cfg.worldWidth - 120, startX + sweepDir * idx * 210),
                    ),
                    warn: 0.54 + idx * 0.14,
                    active: 0,
                  });
                }
                spawnHitRing(en.x, en.y - 84, 150, "#c084fc", 0.42, true);
                emitSparks(en.x, en.y - 84, "#d8b4fe", 22);
              };
              if (!en.bossDidStrike && prog >= 0.18) {
                en.bossDidStrike = true;
                triggerPurplePillars(en.facing, enraged ? 4 : 3);
              }
              if (en.bossTailX2 === null && prog >= 0.48) {
                en.bossTailX2 = 1;
                triggerPurplePillars((en.facing === 1 ? -1 : 1) as 1 | -1, enraged ? 4 : 3);
              }
              if (en.bossTailX2 === 1 && prog >= 0.78) {
                en.bossTailX2 = 2;
                triggerPurplePillars(en.facing, enraged ? 4 : 3);
              }
              if (prog >= 1) {
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "form_magical") {
              if (
                prog < 0.18 ||
                (prog >= 0.3 && prog < 0.48) ||
                (prog >= 0.6 && prog < 0.78)
              ) {
                const curTarget = en.bossMagicTargetX ?? player.x;
                en.bossMagicTargetX = curTarget + (player.x - curTarget) * Math.min(1, dt * 5.2);
              }
              const targetX = en.bossMagicTargetX ?? player.x;
              const detonateMagicStars = () => {
                audioEngine.playDoorPush();
                triggerShake(9.5, 0.34);
                spawnHitRing(targetX, en.baseY - 24, 185, "#f472b6", 0.55, true);
                emitSparks(targetX, en.baseY - 48, "#fde047", 36);
                const starCount = enraged ? 8 : 6;
                for (let s = 0; s < starCount; s += 1) {
                  const ang = (s / starCount) * Math.PI * 2;
                  enemyBolts.push({
                    kind: "magicStar",
                    x: targetX,
                    y: en.baseY - 48,
                    vx: Math.cos(ang) * 340,
                    vy: -140 + Math.sin(ang) * 210,
                    life: 1.9,
                  });
                }
                if (
                  Math.abs(player.x - targetX) <= 112 &&
                  Math.abs(player.y - en.baseY) <= 145
                ) {
                  damagePlayer(player.x >= targetX ? 1 : -1);
                }
                for (const plat of cfg.platforms) {
                  const px = plat.x + plat.w * 0.5;
                  spawnHitRing(px, plat.y - 24, 150, "#f472b6", 0.52, true);
                  emitSparks(px, plat.y - 36, "#fde047", 24);
                  const platStars = enraged ? 5 : 4;
                  for (let ps = 0; ps < platStars; ps += 1) {
                    const ang = (ps / platStars) * Math.PI * 2;
                    enemyBolts.push({
                      kind: "magicStar",
                      x: px,
                      y: plat.y - 42,
                      vx: Math.cos(ang) * 310,
                      vy: -130 + Math.sin(ang) * 190,
                      life: 1.85,
                    });
                  }
                  if (
                    Math.abs(player.x - px) <= Math.max(90, plat.w * 0.52) &&
                    Math.abs(player.y - plat.y) <= 135
                  ) {
                    damagePlayer(player.x >= px ? 1 : -1);
                  }
                }
              };
              if (!en.bossDidStrike && prog >= 0.24) {
                en.bossDidStrike = true;
                detonateMagicStars();
              }
              if (en.bossTailX2 === null && prog >= 0.54) {
                en.bossTailX2 = 1;
                detonateMagicStars();
              }
              if (en.bossTailX2 === 1 && prog >= 0.84) {
                en.bossTailX2 = 2;
                detonateMagicStars();
              }
              if (prog >= 1) {
                en.bossTailX2 = null;
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "form_samurai") {
              // 3-hit iaido sakura slashes across 5 Samurai Worms simultaneously
              const slashStarts = [0.24, 0.52, 0.8];
              const stageIdx = en.bossTailX2 ?? 0;
              const activeWindow = slashStarts.find(
                (s) => prog >= s && prog <= s + 0.14,
              );
              if (activeWindow !== undefined) {
                const dashSpd = enraged ? 560 : 460;
                en.x = Math.max(
                  en.patrolMin - 85,
                  Math.min(en.patrolMax + 85, en.x + en.facing * dashSpd * dt),
                );
                if (en.bossSamuraiClones) {
                  for (const clone of en.bossSamuraiClones) {
                    clone.x = Math.max(
                      en.patrolMin - 85,
                      Math.min(en.patrolMax + 85, clone.x + clone.facing * dashSpd * dt),
                    );
                  }
                }
              }
              if (stageIdx < slashStarts.length && prog >= slashStarts[stageIdx]!) {
                en.bossTailX2 = stageIdx + 1;
                audioEngine.playDoorPush();
                triggerShake(6, 0.18);
                const waveSpd = enraged ? 620 : 520;
                const attackers: Array<{ x: number; facing: 1 | -1 }> = [
                  { x: en.x, facing: en.facing },
                  ...(en.bossSamuraiClones ?? []),
                ];
                for (const atk of attackers) {
                  spawnHitRing(atk.x + atk.facing * 52, en.y - 46, 125, "#f472b6", 0.28, true);
                  enemyBolts.push({
                    kind: "samuraiWave",
                    x: atk.x + atk.facing * 42,
                    y: en.baseY - 46,
                    vx: atk.facing * waveSpd,
                    vy: 0,
                    life: 1.75,
                  });
                  if (
                    Math.abs(player.x - atk.x) <= 120 &&
                    Math.abs(player.y - 36 - (en.y - 48)) <= 84
                  ) {
                    damagePlayer(atk.facing);
                  }
                }
              }
              if (prog >= 1) {
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                if (en.bossSamuraiClones) {
                  for (const clone of en.bossSamuraiClones) {
                    emitSparks(clone.x, en.baseY - 52, "#f472b6", 10);
                  }
                  en.bossSamuraiClones = undefined;
                }
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.55 : 0.85;
              }
            } else if (en.bossAction === "form_chef") {
              for (const plat of cfg.platforms) {
                if (Math.random() < 0.35) {
                  emitSparks(
                    plat.x + Math.random() * plat.w,
                    plat.y - 6,
                    Math.random() < 0.5 ? "#fb923c" : "#fde047",
                    1,
                  );
                }
                if (
                  player.x >= plat.x - 10 &&
                  player.x <= plat.x + plat.w + 10 &&
                  player.y >= plat.y - 14 &&
                  player.y <= plat.y + 18
                ) {
                  damagePlayer(player.x >= plat.x + plat.w * 0.5 ? 1 : -1);
                }
              }
              const throwWokVolley = (spdBoost: number) => {
                audioEngine.playDoorPush();
                const count = enraged ? 6 : 5;
                for (let f = 0; f < count; f += 1) {
                  const spreadVx = en.facing * (190 + f * 92) * spdBoost;
                  enemyBolts.push({
                    kind: "chefFlame",
                    x: en.x + en.facing * 38,
                    y: en.y - 78,
                    vx: spreadVx,
                    vy: -330 - (f % 3) * 80,
                    life: 12,
                    variant: (f + (en.bossTailX2 ? 2 : 0)) % 5,
                  });
                }
                spawnHitRing(en.x + en.facing * 38, en.y - 78, 110, "#fb923c", 0.36, true);
                emitSparks(en.x + en.facing * 38, en.y - 78, "#fb923c", 28);
              };
              if (!en.bossDidStrike && prog >= 0.24) {
                en.bossDidStrike = true;
                throwWokVolley(1);
              }
              if (en.bossTailX2 === null && prog >= 0.52) {
                en.bossTailX2 = 1;
                throwWokVolley(1.06);
              }
              if (en.bossTailX2 === 1 && prog >= 0.8) {
                en.bossTailX2 = 2;
                throwWokVolley(1.12);
              }
              if (prog >= 1) {
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "form_knight") {
              // Relentlessly chase and ram toward the player
              const dashSpd = enraged ? 760 : 640;
              if (prog < 0.15) {
                const initDir: 1 | -1 = dx >= 0 ? 1 : -1;
                en.facing = initDir;
                en.bossTailX2 = initDir;
                if (!en.bossDidStrike) {
                  en.bossDidStrike = true;
                  audioEngine.playDoorPush();
                  spawnHitRing(en.x, en.y - 48, 125, "#fde047", 0.34, true);
                }
              } else {
                const chaseDir: 1 | -1 = player.x >= en.x ? 1 : -1;
                en.facing = chaseDir;
                en.bossTailX2 = chaseDir;
                const nextX = en.x + chaseDir * dashSpd * dt;
                en.x = Math.max(
                  en.patrolMin - 90,
                  Math.min(en.patrolMax + 90, nextX),
                );
                if (Math.random() < 0.65) {
                  emitSparks(
                    en.x - chaseDir * 36,
                    en.y - 48 + (Math.random() - 0.5) * 32,
                    "#fde047",
                    3,
                  );
                }
                if (
                  Math.abs(player.x - en.x) <= 98 &&
                  Math.abs(player.y - 36 - (en.y - 48)) <= 84
                ) {
                  player.knockdownTimer = Math.max(player.knockdownTimer, 0.38);
                  player.x = Math.max(
                    90,
                    Math.min(cfg.worldWidth - 90, en.x + chaseDir * 98),
                  );
                  player.vx = chaseDir * 640;
                  damagePlayer(chaseDir);
                  if (Math.random() < 0.45) {
                    emitSparks(player.x, player.y - 36, "#fde047", 6);
                  }
                }
              }
              if (prog >= 1) {
                audioEngine.playBgm("sento2", {
                  fadeInMs: 180,
                  fadeOutMs: 180,
                });
                en.bossTailX2 = null;
                en.bossAction = "idle";
                en.bossActionTimer = 0;
                en.bossActionDuration = enraged ? 0.46 : 0.74;
              }
            } else if (en.bossAction === "king_hymn") {
              en.x = cfg.worldWidth * 0.5;
              en.y = en.baseY;
              en.vx = 0;
              en.vy = 0;
              if (
                kingHymnDialogStepRef.current === null &&
                !en.bossDidHymnAudio &&
                prog >= 0.06
              ) {
                en.bossDidHymnAudio = true;
                audioEngine.playBgm("janegreynoshouzou", {
                  fadeInMs: 220,
                  fadeOutMs: 260,
                  restart: true,
                });
                audioEngine.playGoldenWormChoirLoop();
                audioEngine.playGoldenWormHymn();
              }
              if (Math.random() < 0.55) {
                emitSparks(
                  en.x + (Math.random() - 0.5) * 90,
                  en.y - 35 - Math.random() * 85,
                  "#fde047",
                  3,
                );
              }
              if (!en.bossDidStrike && prog >= 0.08) {
                en.bossDidStrike = true;
                audioEngine.playDoorPush();
                triggerShake(13, 0.95);
                const maxR = Math.max(cfg.worldWidth, 2400);
                for (let k = 0; k < 14; k += 1) {
                  kingHymnRings.push({
                    x: en.x,
                    y: en.y - 64,
                    r: 18,
                    maxR,
                    speed: 820,
                    delay: k * 0.54,
                    hit: false,
                  });
                }
              }
              if (prog >= 1) {
                audioEngine.stopGoldenWormChoir();
                bossCutsceneTargetX = null;
                en.hp = 0;
                en.bossAction = "defeat";
                en.bossActionTimer = 0;
                en.bossActionDuration = 2.0;
                en.bossDidStrike = false;
                en.vx = 0;
                en.vy = 0;
                setBannerText("🌀 黃金蟲王不敵旅人，正穿越紫色裂隙遁逃……");
                spawnHitRing(en.x, en.y - 68, 160, "#c084fc", 0.5, true);
              }
            } else if (en.bossAction === "defeat") {
              en.vx = 0;
              en.vy = 0;
              en.y = en.baseY;
              if (Math.random() < 0.5) {
                emitSparks(
                  en.x + (Math.random() - 0.5) * 80,
                  en.y - 30 - Math.random() * 85,
                  "#c084fc",
                  2,
                );
              }
              if (prog >= 1) {
                finalizeGoldenWormDefeat(en);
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
          Math.abs(player.y - player.h * 0.5 - (en.y - en.h * 0.5)) <= (player.h + en.h) * 0.38
        ) {
          damagePlayer(player.x >= en.x ? 1 : -1);
        }
      }

      // 4b. Golden Worm Boss Projectiles (Fireballs, Needles, Shockwaves)
      for (let i = enemyBolts.length - 1; i >= 0; i -= 1) {
        const eb = enemyBolts[i]!;
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.kind === "fireball" || eb.kind === "chefFlame") {
          eb.vy += (eb.kind === "chefFlame" ? 260 : 190) * dt;
        }
        eb.life -= dt;

        const hitRadius =
          eb.kind === "samuraiWave"
            ? 42
            : eb.kind === "shockwave"
              ? 34
              : eb.kind === "needle"
                ? 20
                : eb.kind === "discoOrb" || eb.kind === "angelFeather" || eb.kind === "magicStar"
                  ? 23
                  : 28;
        if (
          Math.hypot(player.x - eb.x, player.y - player.h * 0.5 - eb.y) <= hitRadius
        ) {
          damagePlayer(eb.vx >= 0 ? 1 : -1);
          emitSparks(eb.x, eb.y, "#fb923c", 12);
          if (eb.kind !== "chefFlame") {
            enemyBolts.splice(i, 1);
            continue;
          }
        }
        if (
          eb.kind === "chefFlame"
            ? eb.y >= cfg.groundY - 6 || eb.life <= 0
            : (eb.kind === "fireball" && eb.y >= cfg.groundY - 6) || eb.life <= 0
        ) {
          if (eb.kind === "chefFlame" && eb.y >= cfg.groundY - 6) {
            spawnHitRing(eb.x, cfg.groundY - 8, 52, "#fb923c", 0.28, false);
          }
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

        // Update Sweeping Purple Lightning Row (紫電落雷：7 道依序橫掃過去)
        for (let li = sb.lightningBolts.length - 1; li >= 0; li -= 1) {
          const lb = sb.lightningBolts[li]!;
          if (lb.warn > 0) {
            lb.warn -= dt;
            if (lb.warn <= 0) {
              lb.active = 0.34;
              audioEngine.playDoorSlam();
              triggerShake(6.5, 0.16);
              emitSparks(lb.x, cfg.groundY - 40, "#c084fc", 16);
            }
          } else {
            lb.active -= dt;
            if (lb.active > 0 && Math.abs(player.x - lb.x) <= 44) {
              damagePlayer(player.x >= lb.x ? 1 : -1);
            }
            if (lb.active <= 0) {
              sb.lightningBolts.splice(li, 1);
            }
          }
        }

        // Update Ultimate Wood-Element Vine Spikes (終式・古木藤刺)
        if (sb.judgementWarn > 0) {
          sb.judgementWarn -= dt;
          if (sb.judgementWarn <= 0) {
            sb.judgementActive = 0.72;
            audioEngine.playDoorSlam();
            triggerShake(12, 0.45);
            for (const jx of sb.judgementXs) {
              emitSparks(jx, cfg.groundY - 40, "#4ade80", 16);
              emitSparks(jx, cfg.groundY - 70, "#a3e635", 10);
            }
          }
        } else if (sb.judgementActive > 0) {
          sb.judgementActive -= dt;
          for (const jx of sb.judgementXs) {
            if (Math.abs(player.x - jx) <= 42 && player.y >= cfg.groundY - 210) {
              damagePlayer(player.x >= jx ? 1 : -1);
            }
          }
        }

        // Update Summoned Charging Knights (continuous knockback, 0 HP damage)
        for (let ki = sb.knights.length - 1; ki >= 0; ki -= 1) {
          const k = sb.knights[ki]!;
          if (k.warn > 0) {
            k.warn -= dt;
            if (k.warn <= 0) {
              audioEngine.playDoorSlam();
              triggerShake(6, 0.18);
              spawnHitRing(k.x, k.y - 62, 135, "#e2e8f0", 0.34, true);
              emitSparks(k.x, k.y - 62, "#bae6fd", 20);
            }
          } else {
            k.life -= dt;
            k.hitCd = Math.max(0, k.hitCd - dt);
            k.x += k.vx * dt;
            if (Math.random() < 0.8) {
              emitSparks(
                k.x - k.facing * 26,
                k.y - 10 - Math.random() * 18,
                Math.random() < 0.5 ? "#e2e8f0" : "#bae6fd",
                1,
              );
            }
            if (
              k.hitCd <= 0 &&
              !warpingRef.current &&
              player.dashTimer <= 0 &&
              Math.abs(player.x - k.x) <= 115 &&
              Math.abs(player.y - k.y) <= 175
            ) {
              k.hitCd = 0.22;
              player.vx = k.facing * 760;
              player.vy = -460;
              player.grounded = false;
              audioEngine.playDoorPush();
              triggerShake(9, 0.22);
              spawnHitRing(player.x, player.y - 45, 130, "#bae6fd", 0.3, true);
              emitSparks(player.x, player.y - 45, "#e2e8f0", 18);
              popups.push({
                x: player.x,
                y: player.y - 96,
                vy: -65,
                text: "騎士衝鋒撞飛！",
                color: "#bae6fd",
                life: 0.8,
              });
            }
            if (k.life <= 0 || k.x < 60 || k.x > cfg.worldWidth - 60) {
              sb.knights.splice(ki, 1);
            }
          }
        }

        const isLocomotion =
          sb.action === "idle" || sb.action === "walk" || sb.action === "run";
        if (isLocomotion) {
          const isP2 = sb.phase === 2;
          sb.facing = player.x < sb.x ? -1 : 1;
          const dist = Math.abs(player.x - sb.x);
          if (dist > 340) {
            sb.action = "run";
            sb.x += sb.facing * (isP2 ? 470 : 310) * dt;
          } else if (dist > 165) {
            sb.action = "walk";
            sb.x += sb.facing * (isP2 ? 230 : 130) * dt;
          } else {
            sb.action = "idle";
          }
          sb.x = Math.max(130, Math.min(cfg.worldWidth - 130, sb.x));

          sb.cooldown -= dt;
          const hasQueuedCombo = sb.comboQueue.length > 0 && sb.cooldown <= 0;
          const shouldImmediateStomp =
            !isP2 && !hasQueuedCombo && dist < 115 && sb.lastSkill !== "stomp";
          const shouldP2CloseCounter =
            isP2 &&
            !hasQueuedCombo &&
            dist < 115 &&
            sb.lastSkill !== "pureRelease" &&
            sb.lastSkill !== "pureParry";
          const shouldP2FarDash =
            isP2 &&
            !hasQueuedCombo &&
            !shouldP2CloseCounter &&
            dist > 380 &&
            sb.lastSkill !== "pureDaybreak" &&
            sb.lastSkill !== "pureThrust" &&
            sb.cooldown <= 0.2;
          const shouldGuaranteedWarcry =
            !isP2 &&
            !hasQueuedCombo &&
            !shouldImmediateStomp &&
            !sb.usedWarcry &&
            (sb.hp <= sb.maxHp * 0.7 || sb.skillCount >= 2);
          const shouldGuaranteedGravity =
            !isP2 &&
            !hasQueuedCombo &&
            !shouldImmediateStomp &&
            !shouldGuaranteedWarcry &&
            !sb.usedGravity &&
            (sb.hp <= sb.maxHp * 0.85 || sb.skillCount >= 3);
          const shouldGuaranteedSkyThunder =
            !isP2 &&
            !hasQueuedCombo &&
            !shouldImmediateStomp &&
            !shouldGuaranteedWarcry &&
            !shouldGuaranteedGravity &&
            !sb.usedSkyThunder &&
            (sb.hp <= sb.maxHp * 0.78 || sb.skillCount >= 4);
          const shouldFarDimension =
            !isP2 &&
            !hasQueuedCombo &&
            !shouldImmediateStomp &&
            !shouldGuaranteedWarcry &&
            !shouldGuaranteedGravity &&
            !shouldGuaranteedSkyThunder &&
            dist > 460 &&
            sb.lastSkill !== "dimensionSlash" &&
            sb.skillCount % 2 === 1 &&
            sb.cooldown <= 0.35;
          const shouldGapCloseCleave =
            !isP2 &&
            !hasQueuedCombo &&
            !shouldImmediateStomp &&
            !shouldGuaranteedWarcry &&
            !shouldGuaranteedGravity &&
            !shouldGuaranteedSkyThunder &&
            !shouldFarDimension &&
            dist >= 220 &&
            dist <= 460 &&
            sb.lastSkill !== "cleave" &&
            sb.skillCount % 2 === 1 &&
            sb.cooldown <= 0.35;
          if (
            hasQueuedCombo ||
            shouldImmediateStomp ||
            shouldP2CloseCounter ||
            shouldP2FarDash ||
            shouldGuaranteedWarcry ||
            shouldGuaranteedGravity ||
            shouldGuaranteedSkyThunder ||
            shouldFarDimension ||
            shouldGapCloseCleave ||
            sb.cooldown <= 0
          ) {
            let nextAct: SilentBossAction = "crescent";
            let isFollowup = false;
            if (hasQueuedCombo) {
              nextAct = sb.comboQueue.shift()!;
              isFollowup = true;
            } else {
              sb.skillCount += 1;
              const useUltimate =
                !shouldImmediateStomp &&
                !shouldP2CloseCounter &&
                !shouldP2FarDash &&
                !shouldGuaranteedWarcry &&
                !shouldGuaranteedGravity &&
                !shouldGuaranteedSkyThunder &&
                !shouldFarDimension &&
                !shouldGapCloseCleave &&
                (sb.skillCount % 5 === 0 ||
                  (isP2 && sb.lastSkill !== "pureFinale" && sb.skillCount % 3 === 0));
              if (shouldImmediateStomp) {
                nextAct = "stomp";
              } else if (shouldP2CloseCounter) {
                nextAct = Math.random() < 0.5 ? "pureParry" : "pureRelease";
              } else if (shouldP2FarDash) {
                nextAct = Math.random() < 0.5 ? "pureThrust" : "pureDaybreak";
              } else if (shouldGuaranteedWarcry) {
                nextAct = "warcry";
              } else if (shouldGuaranteedGravity) {
                nextAct = "gravity";
              } else if (shouldGuaranteedSkyThunder) {
                nextAct = "skyThunder";
              } else if (shouldFarDimension) {
                nextAct = "dimensionSlash";
              } else if (shouldGapCloseCleave) {
                nextAct = "cleave";
              } else if (useUltimate) {
                nextAct = isP2 ? "pureFinale" : "ultimate";
              } else if (isP2) {
                const p2Pool: SilentBossAction[] = [
                  "pureDaybreak",
                  "pureDaybreak",
                  "pureEcho",
                  "pureRelease",
                  "pureExcalibur",
                  "pureExcalibur",
                  "pureHeaven",
                  "pureLow",
                  "pureLow",
                  "pureParry",
                  "pureThrust",
                  "summonKnight",
                ];
                const filtered = p2Pool.filter((p) => p !== sb.lastSkill);
                nextAct =
                  filtered[Math.floor(Math.random() * filtered.length)] ??
                  "pureDaybreak";
              } else {
                const pool: SilentBossAction[] =
                  dist < 220
                    ? [
                        "thrust",
                        "cleave",
                        "sweep",
                        "earthSlash",
                        "frostquake",
                        "lightning",
                        "warcry",
                        "dimensionSlash",
                        "gravity",
                        "gravity",
                        "gravity",
                        "crimsonRain",
                        "crimsonRain",
                        "crimsonRain",
                        "skyThunder",
                        "skyThunder",
                        "skyThunder",
                      ]
                    : [
                        "thrust",
                        "cleave",
                        "crescent",
                        "earthSlash",
                        "frostquake",
                        "lightning",
                        "warcry",
                        "dimensionSlash",
                        "gravity",
                        "gravity",
                        "gravity",
                        "crimsonRain",
                        "crimsonRain",
                        "crimsonRain",
                        "skyThunder",
                        "skyThunder",
                        "skyThunder",
                      ];
                const filtered = pool.filter((p) => p !== sb.lastSkill);
                nextAct =
                  filtered[Math.floor(Math.random() * filtered.length)] ?? "crescent";
              }

              // Queue signature Kai combo chains
              if (isP2) {
                if (nextAct === "pureDaybreak") {
                  sb.comboQueue.push("pureEcho");
                } else if (nextAct === "pureRelease") {
                  sb.comboQueue.push("pureExcalibur");
                } else if (nextAct === "pureEcho") {
                  sb.comboQueue.push("pureHeaven");
                } else if (nextAct === "pureExcalibur") {
                  sb.comboQueue.push("pureThrust");
                } else if (nextAct === "pureRise") {
                  sb.comboQueue.push("purePlunge");
                } else if (nextAct === "pureParry") {
                  sb.comboQueue.push("pureLow");
                } else if (nextAct === "pureThrust") {
                  if (Math.random() < 0.35) {
                    sb.comboQueue.push("pureRise", "purePlunge");
                  } else {
                    sb.comboQueue.push("pureLow");
                  }
                }
              } else {
                if (nextAct === "gravity") {
                  sb.comboQueue.push(Math.random() < 0.5 ? "cleave" : "earthSlash");
                } else if (nextAct === "dimensionSlash") {
                  sb.comboQueue.push("sweep");
                } else if (nextAct === "warcry") {
                  sb.comboQueue.push("crescent");
                } else if (nextAct === "stomp" && Math.random() < 0.5) {
                  sb.comboQueue.push("frostquake");
                } else if (nextAct === "crimsonRain") {
                  sb.comboQueue.push("skyThunder");
                }
              }
            }
            sb.lastSkill = nextAct;
            if (nextAct === "warcry") {
              sb.usedWarcry = true;
            }
            if (nextAct === "gravity") {
              sb.usedGravity = true;
            }
            if (nextAct === "skyThunder") {
              sb.usedSkyThunder = true;
            }
            sb.isComboFollowup = isFollowup;
            const supportsTempo =
              nextAct === "thrust" ||
              nextAct === "cleave" ||
              nextAct === "sweep" ||
              nextAct === "crescent" ||
              nextAct === "earthSlash";
            const tempoRoll = Math.random();
            const chosenTempo: "fast" | "normal" | "delayed" = supportsTempo
              ? tempoRoll < 0.35
                ? "fast"
                : tempoRoll < 0.75
                  ? "delayed"
                  : "normal"
              : "normal";
            sb.attackTempo = chosenTempo;
            sb.action = nextAct;
            sb.actionTimer = 0;
            sb.dimensionTeleported = false;
            sb.rainTick = 0;
            const baseDur =
              nextAct === "thrust"
                ? 1.12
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
                          : nextAct === "earthSlash"
                            ? 0.92
                            : nextAct === "gravity"
                              ? 0.98
                              : nextAct === "stomp"
                                ? 0.56
                                : nextAct === "warcry"
                                  ? 0.88
                                  : nextAct === "dimensionSlash"
                                    ? 1.45
                                    : nextAct === "crimsonRain"
                                      ? 4.0
                                      : nextAct === "skyThunder"
                                        ? 1.28
                                        : nextAct === "pureDaybreak"
                                          ? 0.68
                                          : nextAct === "pureEcho"
                                            ? 0.84
                                            : nextAct === "pureRelease"
                                              ? 0.86
                                              : nextAct === "pureExcalibur"
                                                ? 0.92
                                                : nextAct === "pureHeaven"
                                                  ? 0.96
                                                  : nextAct === "pureFinale"
                                                    ? 1.42
                                                    : nextAct === "pureLow"
                                                      ? 0.72
                                                      : nextAct === "pureParry"
                                                        ? 0.78
                                                        : nextAct === "pureRise"
                                                          ? 0.5
                                                          : nextAct === "purePlunge"
                                                            ? 0.56
                                                            : nextAct === "pureThrust"
                                                              ? 0.96
                                                              : nextAct === "summonKnight"
                                                                ? 0.95
                                                                : 1.56;
            const phaseSpeedMult = isP2 ? 0.78 : 1;
            sb.actionDur =
              (chosenTempo === "fast"
                ? baseDur * 0.72
                : chosenTempo === "delayed"
                  ? baseDur * 1.62
                  : baseDur) * phaseSpeedMult;
            sb.didStrike = false;
            sb.facing = player.x < sb.x ? -1 : 1;
            sb.dashVx = 0;
            const tempoPrefix =
              chosenTempo === "fast"
                ? "疾・"
                : chosenTempo === "delayed"
                  ? "慢刀蓄勢・"
                  : "";
            const p2Prefix = isP2 ? "【純白】" : "";
            setSilentBossHud({
              hp: sb.hp,
              maxHp: sb.maxHp,
              phase: sb.phase,
              skillLabel: isFollowup
                ? `${p2Prefix}連段・${tempoPrefix}${SILENT_SKILL_LABELS[nextAct]}`
                : `${p2Prefix}${tempoPrefix}${SILENT_SKILL_LABELS[nextAct]}`,
            });
          }
        } else {
          sb.actionTimer += dt;
          const prog = sb.actionTimer / sb.actionDur;
          const tempoStrikeProg = (normalProg: number) =>
            sb.attackTempo === "fast"
              ? Math.min(0.36, normalProg)
              : sb.attackTempo === "delayed"
                ? 0.68
                : normalProg;
          if (sb.action === "thrust") {
            const thrustStrikeP = tempoStrikeProg(0.38);
            const thrustEndP = sb.attackTempo === "delayed" ? 0.94 : 0.86;
            if (!sb.didStrike) {
              // Rising golden holy energy particles around Kai's full body while charging
              emitSparks(
                sb.x + (Math.random() - 0.5) * 76,
                sb.y - 12 - Math.random() * 110,
                Math.random() < 0.6 ? "#fde047" : "#ffffff",
                2,
              );
            }
            if (prog >= thrustStrikeP && !sb.didStrike) {
              sb.didStrike = true;
              sb.dashVx = sb.facing * 1240;
              audioEngine.playDoorMonsterOpen();
              triggerShake(6, 0.2);
              spawnHitRing(sb.x, sb.y - 58, 130, "#fde047", 0.35, true);
              emitSparks(sb.x, sb.y - 62, "#fde047", 24);
              emitSparks(sb.x, sb.y - 62, "#ffffff", 16);
            }
            if (sb.didStrike && prog < thrustEndP) {
              sb.x = Math.max(120, Math.min(cfg.worldWidth - 120, sb.x + sb.dashVx * dt));
              // Full-body overflowing golden particle stream during holy dash
              emitSparks(
                sb.x - sb.facing * (Math.random() * 24) + (Math.random() - 0.5) * 52,
                sb.y - 14 - Math.random() * 108,
                Math.random() < 0.65 ? "#fef08a" : "#fde047",
                4,
              );
              if (Math.random() < 0.75) {
                emitSparks(
                  sb.x - sb.facing * 18,
                  sb.y - 25 - Math.random() * 85,
                  "#ffffff",
                  2,
                );
              }
              if (Math.abs(player.x - sb.x) <= 82 && Math.abs(player.y - sb.y) <= 95) {
                damagePlayer(sb.facing);
              }
            }
            if (sb.didStrike && prog >= thrustEndP && sb.dashVx !== 0) {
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
            const cleaveStrikeP = tempoStrikeProg(0.48);
            const leapStartP = Math.max(0.05, cleaveStrikeP - 0.36);
            if (prog >= leapStartP && prog < cleaveStrikeP + 0.02) {
              const leapP = (prog - leapStartP) / (cleaveStrikeP + 0.02 - leapStartP);
              sb.x = Math.max(
                130,
                Math.min(cfg.worldWidth - 130, sb.x + sb.facing * 760 * dt),
              );
              sb.y = cfg.groundY - Math.sin(leapP * Math.PI) * 112;
            } else {
              sb.y = cfg.groundY;
            }
            if (prog >= cleaveStrikeP && !sb.didStrike) {
              sb.didStrike = true;
              sb.y = cfg.groundY;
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
            if (prog >= tempoStrikeProg(0.42) && !sb.didStrike) {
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
            if (prog >= tempoStrikeProg(0.45) && !sb.didStrike) {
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
              const sweepDir = sb.facing;
              const center = Math.max(240, Math.min(cfg.worldWidth - 240, player.x));
              const startX = center - sweepDir * 450;
              sb.lightningBolts = Array.from({ length: 7 }, (_, idx) => ({
                x: Math.max(150, Math.min(cfg.worldWidth - 150, startX + sweepDir * idx * 155)),
                warn: 0.58 + idx * 0.11,
                active: 0,
              }));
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
          } else if (sb.action === "earthSlash") {
            if (prog >= tempoStrikeProg(0.45) && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(8, 0.28);
              emitSparks(sb.x + sb.facing * 52, cfg.groundY - 36, "#f59e0b", 20);
              sb.whirlwinds.push({
                x: sb.x + sb.facing * 58,
                y: cfg.groundY,
                vx: sb.facing * 310,
                life: 2.3,
                maxLife: 2.3,
              });
            }
          } else if (sb.action === "gravity") {
            if (prog >= 0.45 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              const gx = Math.max(220, Math.min(cfg.worldWidth - 220, player.x));
              sb.gravityZones.push({
                x: gx,
                y: cfg.groundY - 64,
                life: 1.9,
                maxLife: 1.9,
                bursted: false,
              });
              emitSparks(gx, cfg.groundY - 64, "#c084fc", 18);
            }
          } else if (sb.action === "stomp") {
            if (prog >= 0.35 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(8, 0.24);
              spawnHitRing(sb.x, cfg.groundY - 10, 155, "#fbbf24", 0.34, true);
              emitSparks(sb.x, cfg.groundY - 12, "#fde68a", 22);
              if (
                Math.abs(player.x - sb.x) <= 155 &&
                player.y >= cfg.groundY - 120
              ) {
                const knockDir = player.x >= sb.x ? 1 : -1;
                knockbackPlayer(knockDir, 540, 440, "震飛！");
              }
            }
          } else if (sb.action === "warcry") {
            if (prog >= 0.42 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              triggerShake(15, 0.55);
              setBossScreenQuake(true);
              window.setTimeout(() => {
                setBossScreenQuake(false);
              }, 550);
              spawnHitRing(sb.x, sb.y - 72, 560, "#fde047", 0.55, true);
              spawnHitRing(sb.x, sb.y - 72, 360, "#bae6fd", 0.45, true);
              spawnHitRing(sb.x, sb.y - 72, 190, "#ffffff", 0.35, true);
              emitSparks(sb.x, sb.y - 76, "#fde047", 36);
              const knockDir = player.x >= sb.x ? 1 : -1;
              knockbackPlayer(knockDir, 820, 360, "全圖震退！");
            }
          } else if (sb.action === "dimensionSlash") {
            if (prog >= 0.22 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              emitSparks(sb.x, sb.y - 72, "#c084fc", 24);
              emitSparks(sb.x, sb.y - 72, "#e879f9", 14);
              const rx = Math.max(180, Math.min(cfg.worldWidth - 180, player.x));
              const ry = Math.min(cfg.groundY - 56, player.y - 42);
              sb.dimensionRifts.push({
                x: rx,
                y: ry,
                warn: 0.58,
                active: 0,
                bursted: false,
              });
            }
            if (prog >= 0.24 && prog < 0.72 && Math.random() < 0.6) {
              emitSparks(
                sb.x + (Math.random() - 0.5) * 65,
                sb.y - 20 - Math.random() * 100,
                "#c084fc",
                1,
              );
            }
            if (prog >= 0.72 && !sb.dimensionTeleported) {
              sb.dimensionTeleported = true;
              const offsetDir = player.x > cfg.worldWidth * 0.5 ? -1 : 1;
              sb.x = Math.max(
                160,
                Math.min(cfg.worldWidth - 160, player.x + offsetDir * 190),
              );
              sb.facing = player.x < sb.x ? -1 : 1;
              emitSparks(sb.x, sb.y - 72, "#c084fc", 22);
              emitSparks(sb.x, sb.y - 72, "#ffffff", 10);
            }
          } else if (sb.action === "crimsonRain") {
            // 飛空・猩紅火雨：升空滯空飛行並進行超過 3 秒的高空轟炸
            if (prog < 0.1) {
              const ascP = prog / 0.1;
              sb.y = cfg.groundY - ascP * 195;
            } else if (prog < 0.88) {
              sb.y = cfg.groundY - 195 + Math.sin(sb.actionTimer * 6.5) * 12;
              sb.facing = player.x < sb.x ? -1 : 1;
              sb.x = Math.max(
                180,
                Math.min(cfg.worldWidth - 180, sb.x + sb.facing * 255 * dt),
              );
              sb.rainTick += dt;
              if (sb.rainTick >= 0.14) {
                sb.rainTick = 0;
                audioEngine.playDoorPush();
                emitSparks(sb.x + sb.facing * 26, sb.y - 54, "#f97316", 14);
                // Forward-sweeping aerial barrage (2 angled fireballs per burst)
                sb.bolts.push(
                  {
                    x: sb.x + sb.facing * 28,
                    y: sb.y - 44,
                    vx: sb.facing * (290 + Math.random() * 200),
                    vy: 375 + Math.random() * 75,
                    life: 2.0,
                    kind: "flying",
                  },
                  {
                    x: sb.x + sb.facing * 16 + (Math.random() - 0.5) * 32,
                    y: sb.y - 40,
                    vx:
                      (player.x - sb.x) * 0.95 +
                      sb.facing * 130 +
                      (Math.random() - 0.5) * 200,
                    vy: 425 + Math.random() * 65,
                    life: 2.0,
                    kind: "flying",
                  },
                );
              }
            } else {
              const descP = (prog - 0.88) / 0.12;
              sb.y = cfg.groundY - (1 - descP) * 195;
            }
          } else if (sb.action === "skyThunder") {
            // 飛空・高空黃金雷霆：超高瞬間跳躍至高空後鎖定位置砸落
            if (prog < 0.18) {
              const jumpP = Math.sin((prog / 0.18) * (Math.PI / 2));
              sb.y = cfg.groundY - jumpP * 225;
              if (Math.random() < 0.7) {
                emitSparks(sb.x, sb.y - 24, "#fde047", 2);
              }
            } else if (prog < 0.52) {
              sb.y = cfg.groundY - 225;
              const diffX = player.x - sb.x;
              if (Math.abs(diffX) > 12) {
                sb.x = Math.max(
                  160,
                  Math.min(cfg.worldWidth - 160, sb.x + Math.sign(diffX) * 440 * dt),
                );
              }
              sb.facing = player.x < sb.x ? -1 : 1;
            } else if (prog < 0.68) {
              const diveP = (prog - 0.52) / 0.16;
              sb.y = cfg.groundY - (1 - diveP) * 225;
              emitSparks(sb.x, sb.y - 45, "#fde047", 3);
            } else {
              sb.y = cfg.groundY;
              if (!sb.didStrike) {
                sb.didStrike = true;
                audioEngine.playDoorSlam();
                triggerShake(14, 0.42);
                const offsets = [0, -190, 190, -380, 380];
                sb.goldenThunders = offsets.map((off, idx) => ({
                  x: Math.max(140, Math.min(cfg.worldWidth - 140, sb.x + off)),
                  delay: idx === 0 ? 0 : idx <= 2 ? 0.11 : 0.22,
                  active: 0.68,
                  struck: false,
                }));
              }
            }
          } else if (sb.action === "pureAwaken") {
            if (prog < 0.65 && Math.random() < 0.85) {
              const cols = [
                "#ef4444",
                "#f97316",
                "#fde047",
                "#4ade80",
                "#38bdf8",
                "#818cf8",
                "#c084fc",
              ];
              const col = cols[Math.floor(Math.random() * cols.length)]!;
              const ang = Math.random() * Math.PI * 2;
              const rad = (1 - prog / 0.65) * 110 + 18;
              emitSparks(
                sb.x + Math.cos(ang) * rad,
                sb.y - 72 + Math.sin(ang) * rad,
                col,
                1,
              );
            }
            if (prog >= 0.65 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              spawnHitRing(sb.x, sb.y - 72, 360, "#ffffff", 0.55, true);
              spawnHitRing(sb.x, sb.y - 72, 220, "#e2e8f0", 0.42, true);
              emitSparks(sb.x, sb.y - 72, "#ffffff", 42);
              if (Math.abs(player.x - sb.x) <= 320) {
                knockbackPlayer(player.x >= sb.x ? 1 : -1, 660, 340, "七曜震退！");
              }
            }
          } else if (sb.action === "pureRevert") {
            if (Math.random() < 0.7) {
              emitSparks(
                sb.x + (Math.random() - 0.5) * 90,
                sb.y - 20 - Math.random() * 110,
                Math.random() < 0.6 ? "#ffffff" : "#bae6fd",
                1,
              );
            }
            if (prog >= 1) {
              sb.phase = 1;
              sb.active = false;
              sb.bolts.length = 0;
              silentBossDefeatedRef.current = true;
              setSilentBossDefeated(true);
              setSilentBossHud(null);
              setSilentBossDefeatStep(0);
              onUpdateTownQuestRef.current?.((prev) => ({
                ...prev,
                swordsmanDueled: true,
              }));
              audioEngine.playCompleteFanfare();
              emitSparks(sb.x, sb.y - 80, "#bae6fd", 36);
              emitSparks(sb.x, sb.y - 80, "#fde047", 24);
              setBannerText(
                "★ 決鬥勝出！你沒有揮下最後一劍——負罪之劍・凱收劍立誓守夜（獲得：冰紋斷鞘的誓約）",
              );
              for (let k = 0; k < 3; k += 1) {
                orbs.push({
                  x: sb.x + (k - 1) * 34,
                  y: sb.y - 38,
                  vy: -220 - k * 30,
                  life: 14,
                });
              }
              return;
            }
          } else if (sb.action === "pureDaybreak") {
            if (prog >= 0.25 && prog < 0.78) {
              sb.x = Math.max(
                130,
                Math.min(cfg.worldWidth - 130, sb.x + sb.facing * 920 * dt),
              );
              emitSparks(sb.x - sb.facing * 20, sb.y - 60, "#ffffff", 3);
            }
            if (prog >= 0.38 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              triggerShake(8, 0.24);
              spawnHitRing(sb.x + sb.facing * 40, sb.y - 58, 160, "#ffffff", 0.32, true);
              sb.bolts.push({
                x: sb.x + sb.facing * 48,
                y: sb.y - 48,
                vx: sb.facing * 680,
                vy: 0,
                life: 1.9,
                kind: "crescent",
              });
              if (Math.abs(player.x - sb.x) <= 135 && Math.abs(player.y - sb.y) <= 105) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "pureEcho") {
            if (prog >= 0.35 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              triggerShake(9, 0.25);
              // Leave a delayed silver phantom slash at old position before flashing behind player
              sb.pureEchoRifts.push({
                x: sb.x,
                y: sb.y - 58,
                warn: 0.45,
                active: 0,
              });
              const flashDir = player.x > cfg.worldWidth * 0.5 ? -1 : 1;
              sb.x = Math.max(
                160,
                Math.min(cfg.worldWidth - 160, player.x + flashDir * 175),
              );
              sb.facing = player.x < sb.x ? -1 : 1;
              emitSparks(sb.x, sb.y - 54, "#ffffff", 22);
              for (let k = -2; k <= 2; k += 1) {
                sb.bolts.push({
                  x: sb.x + sb.facing * 46,
                  y: sb.y - 54 + k * 20,
                  vx: sb.facing * (540 + Math.abs(k) * 35),
                  vy: k * 42,
                  life: 2.1,
                  kind: "flying",
                });
              }
              if (Math.abs(player.x - sb.x) <= 145 && Math.abs(player.y - sb.y) <= 100) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "pureRelease") {
            if (prog >= 0.42 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(11, 0.32);
              spawnHitRing(sb.x, sb.y - 68, 270, "#ffffff", 0.42, true);
              spawnHitRing(sb.x, sb.y - 68, 180, "#e2e8f0", 0.34, true);
              emitSparks(sb.x, sb.y - 68, "#ffffff", 32);
              // 8-way silver star burst + ground waves
              for (const dir of [-1, 1] as const) {
                sb.bolts.push({
                  x: sb.x + dir * 48,
                  y: sb.y - 44,
                  vx: dir * 560,
                  vy: 0,
                  life: 2.0,
                  kind: "crescent",
                });
                sb.bolts.push({
                  x: sb.x + dir * 38,
                  y: sb.y - 68,
                  vx: dir * 440,
                  vy: -190,
                  life: 1.8,
                  kind: "flying",
                });
              }
              if (Math.abs(player.x - sb.x) <= 185 && Math.abs(player.y - sb.y) <= 120) {
                damagePlayer(player.x >= sb.x ? 1 : -1);
              }
            }
          } else if (sb.action === "pureExcalibur") {
            if (prog >= 0.46 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(14, 0.38);
              const hitX = sb.x + sb.facing * 260;
              sb.pureBeams.push({
                x: sb.x + sb.facing * 36,
                y: sb.y - 54,
                dir: sb.facing,
                len: 520,
                life: 0.46,
                maxLife: 0.46,
              });
              spawnHitRing(hitX, sb.y - 54, 195, "#ffffff", 0.38, true);
              emitSparks(hitX, sb.y - 54, "#ffffff", 32);
              emitSparks(hitX, sb.y - 54, "#e2e8f0", 18);
              if (
                ((sb.facing > 0 && player.x >= sb.x - 20 && player.x <= sb.x + 540) ||
                  (sb.facing < 0 && player.x <= sb.x + 20 && player.x >= sb.x - 540)) &&
                Math.abs(player.y - sb.y) <= 125
              ) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "pureHeaven") {
            if (prog >= 0.44 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              triggerShake(12, 0.35);
              const offsets = [0, -190, 190, -380, 380];
              sb.lightningBolts = offsets.map((off, idx) => ({
                x: Math.max(140, Math.min(cfg.worldWidth - 140, player.x + off)),
                warn: 0.38 + (idx === 0 ? 0 : idx <= 2 ? 0.1 : 0.2),
                active: 0,
              }));
            }
          } else if (sb.action === "pureFinale") {
            if (prog < 0.22) {
              sb.y = cfg.groundY - (prog / 0.22) * 60;
            } else if (prog < 0.72) {
              sb.y = cfg.groundY - 60;
            } else {
              sb.y = cfg.groundY - (1 - (prog - 0.72) / 0.28) * 60;
            }
            if (prog >= 0.48 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              triggerShake(15, 0.48);
              const center = Math.max(240, Math.min(cfg.worldWidth - 240, player.x));
              sb.lightningBolts = Array.from({ length: 7 }, (_, idx) => ({
                x: Math.max(150, Math.min(cfg.worldWidth - 150, center - 450 + idx * 150)),
                warn: 0.42 + idx * 0.08,
                active: 0,
              }));
              emitSparks(sb.x, sb.y - 70, "#ffffff", 32);
            }
          } else if (sb.action === "pureLow") {
            if (prog >= 0.2 && prog < 0.65) {
              sb.x = Math.max(
                130,
                Math.min(cfg.worldWidth - 130, sb.x + sb.facing * 520 * dt),
              );
            }
            if (prog >= 0.38 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              triggerShake(8, 0.22);
              spawnHitRing(sb.x, sb.y - 36, 155, "#ffffff", 0.32, true);
              for (const dir of [-1, 1] as const) {
                sb.bolts.push({
                  x: sb.x + dir * 42,
                  y: sb.y - 32,
                  vx: dir * 610,
                  vy: 0,
                  life: 1.8,
                  kind: "crescent",
                });
              }
              if (Math.abs(player.x - sb.x) <= 135 && player.y >= cfg.groundY - 95) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "pureParry") {
            if (prog >= 0.68 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(10, 0.28);
              spawnHitRing(sb.x, sb.y - 62, 220, "#ffffff", 0.38, true);
              emitSparks(sb.x, sb.y - 62, "#ffffff", 26);
              sb.bolts.push({
                x: sb.x + sb.facing * 46,
                y: sb.y - 48,
                vx: sb.facing * 640,
                vy: 0,
                life: 1.8,
                kind: "crescent",
              });
              if (Math.abs(player.x - sb.x) <= 155 && Math.abs(player.y - sb.y) <= 115) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "pureRise") {
            if (prog < 0.72) {
              const riseP = Math.sin((prog / 0.72) * (Math.PI / 2));
              sb.y = cfg.groundY - riseP * 195;
              sb.x = Math.max(
                140,
                Math.min(cfg.worldWidth - 140, sb.x + sb.facing * 260 * dt),
              );
            }
            if (prog >= 0.42 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorPush();
              emitSparks(sb.x, sb.y - 60, "#ffffff", 20);
              for (let k = -1; k <= 1; k += 1) {
                sb.bolts.push({
                  x: sb.x + sb.facing * 36,
                  y: sb.y - 54,
                  vx: sb.facing * 460,
                  vy: -140 + k * 75,
                  life: 1.8,
                  kind: "flying",
                });
              }
              if (Math.abs(player.x - sb.x) <= 125 && Math.abs(player.y - sb.y) <= 135) {
                damagePlayer(sb.facing);
              }
            }
          } else if (sb.action === "purePlunge") {
            if (prog < 0.25) {
              const targetY = Math.min(sb.y, cfg.groundY - 195);
              sb.y = targetY - (prog / 0.25) * 0;
              if (sb.y > cfg.groundY - 160) {
                sb.y = cfg.groundY - (prog / 0.25) * 195;
              }
              sb.x = Math.max(
                140,
                Math.min(cfg.worldWidth - 140, sb.x + Math.sign(player.x - sb.x) * 320 * dt),
              );
            } else if (prog < 0.56) {
              const diveP = (prog - 0.25) / 0.31;
              sb.y = Math.min(cfg.groundY, cfg.groundY - (1 - diveP) * 195);
            } else {
              sb.y = cfg.groundY;
              if (!sb.didStrike) {
                sb.didStrike = true;
                audioEngine.playDoorSlam();
                triggerShake(12, 0.32);
                spawnHitRing(sb.x, cfg.groundY - 12, 230, "#ffffff", 0.4, true);
                emitSparks(sb.x, cfg.groundY - 24, "#ffffff", 32);
                for (const dir of [-1, 1] as const) {
                  sb.bolts.push({
                    x: sb.x + dir * 48,
                    y: cfg.groundY - 38,
                    vx: dir * 600,
                    vy: 0,
                    life: 1.9,
                    kind: "crescent",
                  });
                }
                if (Math.abs(player.x - sb.x) <= 205 && player.y >= cfg.groundY - 140) {
                  damagePlayer(player.x >= sb.x ? 1 : -1);
                }
              }
            }
          } else if (sb.action === "pureThrust") {
            if (prog >= 0.3 && prog < 0.85) {
              sb.x = Math.max(
                120,
                Math.min(cfg.worldWidth - 120, sb.x + sb.facing * 1280 * dt),
              );
              emitSparks(sb.x - sb.facing * 24, sb.y - 58, "#ffffff", 3);
              if (Math.abs(player.x - sb.x) <= 95 && Math.abs(player.y - sb.y) <= 105) {
                damagePlayer(sb.facing);
              }
            }
            if (prog >= 0.85 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorSlam();
              triggerShake(9, 0.24);
              spawnHitRing(sb.x + sb.facing * 40, sb.y - 58, 175, "#ffffff", 0.36, true);
              emitSparks(sb.x + sb.facing * 40, sb.y - 58, "#ffffff", 26);
            }
          } else if (sb.action === "summonKnight") {
            if (!sb.didStrike && Math.random() < 0.65) {
              emitSparks(
                sb.x,
                sb.y - 78 + (Math.random() - 0.5) * 32,
                "#bae6fd",
                1,
              );
            }
            if (prog >= 0.38 && !sb.didStrike) {
              sb.didStrike = true;
              audioEngine.playDoorMonsterOpen();
              triggerShake(9, 0.26);
              const dir: 1 | -1 = sb.facing;
              const spawnX = Math.max(
                110,
                Math.min(cfg.worldWidth - 110, sb.x + dir * 135),
              );
              sb.knights.push({
                x: spawnX,
                y: cfg.groundY,
                vx: dir * 320,
                facing: dir,
                warn: 0.32,
                life: 3.6,
                hitCd: 0,
              });
              spawnHitRing(spawnX, cfg.groundY - 110, 195, "#e2e8f0", 0.38, true);
              emitSparks(spawnX, cfg.groundY - 110, "#bae6fd", 28);
            }
          } else if (sb.action === "whiteKingFlash") {
            const startX = sb.whiteKingStartX ?? sb.x;
            const stageLeft = Math.max(0, startX - (LOGICAL_W - 145));
            const endX = stageLeft + 235;
            if (prog >= 0.16 && !sb.didKnightsKneelSfx) {
              sb.didKnightsKneelSfx = true;
              audioEngine.playKnightsKneel();
            }
            if (prog >= 0.2 && !sb.didKnightsOathSfx) {
              sb.didKnightsOathSfx = true;
              audioEngine.playKnightsOath(() => {
                if (
                  silentBoss &&
                  silentBoss.active &&
                  silentBoss.action === "whiteKingFlash" &&
                  !silentBoss.didStrike
                ) {
                  silentBoss.actionTimer = Math.max(
                    silentBoss.actionTimer,
                    silentBoss.actionDur * 0.54,
                  );
                }
              });
            }
            if (prog >= 0.54 && prog < 0.5625) {
              const dashP = Math.min(1, (prog - 0.54) / 0.0225);
              const easedDash = 1 - Math.pow(1 - dashP, 3);
              sb.x = startX + (endX - startX) * easedDash;
              emitSparks(sb.x, sb.y - 68, "#ffffff", 14);
              emitSparks(sb.x, sb.y - 54, "#fef9c3", 8);
            } else if (prog >= 0.5625) {
              sb.x = endX;
            }
            if (prog >= 0.54 && !sb.didStrike) {
              sb.didStrike = true;
              sb.facing = -1;
              audioEngine.playWhiteKingFlash();
              audioEngine.playDoorSlam();
              audioEngine.playStumble();
              audioEngine.playHintPing();
              triggerShake(16, 0.42);
              hitstopTimer = 0.28;
              const midStrikeX = (startX + player.x) * 0.5;
              spawnHitRing(player.x, player.y - 45, 340, "#fde047", 0.78, true);
              spawnHitRing(player.x, player.y - 45, 240, "#ffffff", 0.62, true);
              spawnHitRing(midStrikeX, player.y - 58, 420, "#fef08a", 0.85, true);
              emitSparks(player.x, player.y - 45, "#fde047", 56);
              emitSparks(player.x, player.y - 45, "#ffffff", 44);
              emitSparks(midStrikeX, player.y - 60, "#f59e0b", 36);
              // Guaranteed unavoidable right-to-left severance
              player.vx = -680;
              player.vy = -410;
              player.grounded = false;
              player.invuln = Math.max(player.invuln, 1.4);
              if (hpRef.current > 1) {
                hpRef.current = Math.max(1, hpRef.current - 1);
                setHp(hpRef.current);
              }
              popups.push({
                x: player.x,
                y: player.y - 102,
                vy: -72,
                text: "✦ 白王一閃・萬象皆斷！",
                color: "#fde047",
                life: 1.8,
              });
            }
          }
          if (sb.actionTimer >= sb.actionDur) {
            if (sb.action === "whiteKingFlash") {
              sb.hp = 0;
              sb.action = "pureRevert";
              sb.actionTimer = 0;
              sb.actionDur = 2.4;
              sb.didStrike = false;
              sb.comboQueue.length = 0;
              sb.bolts.length = 0;
              sb.lightningBolts.length = 0;
              sb.goldenThunders.length = 0;
              sb.pureBeams.length = 0;
              sb.knights.length = 0;
              sb.y = cfg.groundY;
              sb.dashVx = 0;
              setSilentBossHud({
                hp: 0,
                maxHp: sb.maxHp,
                phase: 2,
                skillLabel: SILENT_SKILL_LABELS.pureRevert,
              });
            } else {
              sb.action = "idle";
            if (sb.comboQueue[0] !== "purePlunge") {
              sb.y = cfg.groundY;
            }
            sb.cooldown =
              sb.comboQueue.length > 0
                ? sb.phase === 2
                  ? 0.08
                  : 0.14
                : sb.phase === 2
                  ? 0.26
                  : 0.9;
            setSilentBossHud({
              hp: sb.hp,
              maxHp: sb.maxHp,
              phase: sb.phase,
              skillLabel:
                sb.comboQueue.length > 0
                  ? "連段蓄勢中……"
                  : sb.phase === 2
                    ? `【純白型態】${SILENT_SKILL_LABELS.idle}`
                    : SILENT_SKILL_LABELS.idle,
            });
            }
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

        // Update Sandstone Whirlwinds (土元素・沙岩旋風)
        for (let wi = sb.whirlwinds.length - 1; wi >= 0; wi -= 1) {
          const w = sb.whirlwinds[wi]!;
          w.x += w.vx * dt;
          w.life -= dt;
          if (Math.random() < 0.65) {
            emitSparks(
              w.x + (Math.random() - 0.5) * 44,
              w.y - 20 - Math.random() * 85,
              Math.random() < 0.5 ? "#fbbf24" : "#d97706",
              1,
            );
          }
          if (Math.abs(player.x - w.x) <= 46 && player.y >= cfg.groundY - 122) {
            damagePlayer(w.vx >= 0 ? 1 : -1);
          }
          if (w.life <= 0 || w.x < 80 || w.x > cfg.worldWidth - 80) {
            sb.whirlwinds.splice(wi, 1);
          }
        }

        // Update Purple Obsidian Gravity Zones (紫曜・重力黑洞)
        for (let gi = sb.gravityZones.length - 1; gi >= 0; gi -= 1) {
          const gz = sb.gravityZones[gi]!;
          gz.life -= dt;
          const distToCenter = Math.hypot(player.x - gz.x, player.y - 38 - gz.y);
          if (gz.life > 0.32) {
            if (distToCenter < 440 && distToCenter > 18) {
              player.vx += Math.sign(gz.x - player.x) * 520 * dt;
            }
            if (Math.random() < 0.7) {
              emitSparks(
                gz.x + (Math.random() - 0.5) * 160,
                gz.y + (Math.random() - 0.5) * 110,
                "#c084fc",
                1,
              );
            }
          } else if (!gz.bursted) {
            gz.bursted = true;
            audioEngine.playDoorSlam();
            triggerShake(11, 0.32);
            spawnHitRing(gz.x, gz.y, 195, "#c084fc", 0.42, true);
            emitSparks(gz.x, gz.y, "#e879f9", 30);
            if (distToCenter <= 145) {
              damagePlayer(player.x >= gz.x ? 1 : -1);
            }
          }
          if (gz.life <= 0) {
            sb.gravityZones.splice(gi, 1);
          }
        }

        // Update Dimensional Slash Rifts (空間・次元碎裂斬)
        for (let di = sb.dimensionRifts.length - 1; di >= 0; di -= 1) {
          const dr = sb.dimensionRifts[di]!;
          if (dr.warn > 0) {
            dr.warn -= dt;
            if (Math.random() < 0.45) {
              emitSparks(
                dr.x + (Math.random() - 0.5) * 90,
                dr.y + (Math.random() - 0.5) * 90,
                "#d8b4fe",
                1,
              );
            }
            if (dr.warn <= 0) {
              dr.active = 0.62;
              audioEngine.playDoorSlam();
              triggerShake(10, 0.32);
              spawnHitRing(dr.x, dr.y, 145, "#c084fc", 0.38, true);
              emitSparks(dr.x, dr.y, "#c084fc", 24);
              emitSparks(dr.x, dr.y, "#bae6fd", 14);
              if (Math.hypot(player.x - dr.x, player.y - 40 - dr.y) <= 88) {
                damagePlayer(player.x >= dr.x ? 1 : -1);
              }
            }
          } else {
            dr.active -= dt;
            if (dr.active <= 0) {
              sb.dimensionRifts.splice(di, 1);
            }
          }
        }
        // Update Sweeping Golden Thunder Pillars (高空黃金雷霆：向外橫掃擴散)
        for (let gi = sb.goldenThunders.length - 1; gi >= 0; gi -= 1) {
          const gt = sb.goldenThunders[gi]!;
          if (gt.delay > 0) {
            gt.delay -= dt;
            continue;
          }
          if (!gt.struck) {
            gt.struck = true;
            audioEngine.playDoorSlam();
            triggerShake(9, 0.22);
            spawnHitRing(gt.x, cfg.groundY - 14, 175, "#fde047", 0.38, true);
            emitSparks(gt.x, cfg.groundY - 36, "#fde047", 24);
            emitSparks(gt.x, cfg.groundY - 46, "#ffffff", 14);
            if (
              Math.abs(player.x - gt.x) <= 105 &&
              player.y >= cfg.groundY - 190
            ) {
              damagePlayer(player.x >= gt.x ? 1 : -1);
            }
          }
          gt.active -= dt;
          if (gt.active <= 0) {
            sb.goldenThunders.splice(gi, 1);
          }
        }
        for (let bi = sb.pureBeams.length - 1; bi >= 0; bi -= 1) {
          sb.pureBeams[bi]!.life -= dt;
          if (sb.pureBeams[bi]!.life <= 0) {
            sb.pureBeams.splice(bi, 1);
          }
        }
        for (let ri = sb.pureEchoRifts.length - 1; ri >= 0; ri -= 1) {
          const pr = sb.pureEchoRifts[ri]!;
          if (pr.warn > 0) {
            pr.warn -= dt;
            if (pr.warn <= 0) {
              pr.active = 0.36;
              audioEngine.playDoorSlam();
              spawnHitRing(pr.x, pr.y, 130, "#ffffff", 0.32, true);
              emitSparks(pr.x, pr.y, "#ffffff", 20);
              if (Math.hypot(player.x - pr.x, player.y - 42 - pr.y) <= 95) {
                damagePlayer(player.x >= pr.x ? 1 : -1);
              }
            }
          } else {
            pr.active -= dt;
            if (pr.active <= 0) {
              sb.pureEchoRifts.splice(ri, 1);
            }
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
      for (let i = kingHymnRings.length - 1; i >= 0; i -= 1) {
        const kr = kingHymnRings[i]!;
        if (kr.delay > 0) {
          kr.delay -= dt;
          continue;
        }
        kr.r += kr.speed * dt;
        const distToPlayer = Math.hypot(player.x - kr.x, (player.y - 36) - kr.y);
        if (!kr.hit && kr.r >= distToPlayer - 24) {
          kr.hit = true;
          damagePlayer(player.x >= kr.x ? 1 : -1, true);
        }
        if (kr.r >= kr.maxR) {
          kingHymnRings.splice(i, 1);
        }
      }
      for (let i = wormLightningBolts.length - 1; i >= 0; i -= 1) {
        const lb = wormLightningBolts[i]!;
        if (lb.warn > 0) {
          lb.warn -= dt;
          if (lb.warn <= 0) {
            lb.active = 0.85;
            audioEngine.playDoorSlam();
            triggerShake(6.5, 0.16);
            emitSparks(lb.x, cfg.groundY - 40, "#c084fc", 16);
          }
        } else {
          lb.active -= dt;
          if (lb.active > 0 && Math.abs(player.x - lb.x) <= 44) {
            damagePlayer(player.x >= lb.x ? 1 : -1);
          }
          if (lb.active <= 0) {
            wormLightningBolts.splice(i, 1);
          }
        }
      }
      for (let i = wormTailHazards.length - 1; i >= 0; i -= 1) {
        const th = wormTailHazards[i]!;
        th.timer += dt;
        const tProg = th.timer / Math.max(0.1, th.duration);
        if (!th.struck && tProg >= 0.48) {
          th.struck = true;
          audioEngine.playDoorPush();
          triggerShake(7, 0.2);
          spawnHitRing(th.x, th.baseY - 30, 128, "#fde047", 0.38, true);
          emitSparks(th.x, th.baseY - 40, "#fde047", 24);
          if (
            Math.abs(player.x - th.x) <= 78 &&
            Math.abs(player.y - th.baseY) <= 130
          ) {
            damagePlayer(player.x >= th.x ? 1 : -1);
          }
        }
        if (tProg >= 1) {
          wormTailHazards.splice(i, 1);
        }
      }
      for (let i = wormTornadoHazards.length - 1; i >= 0; i -= 1) {
        const tr = wormTornadoHazards[i]!;
        tr.life -= dt;
        const chaseDir = player.x >= tr.x ? 1 : -1;
        const targetVx = chaseDir * 225;
        tr.vx += (targetVx - tr.vx) * Math.min(1, dt * 3.5);
        tr.x = Math.max(tr.patrolMin, Math.min(tr.patrolMax, tr.x + tr.vx * dt));
        if (Math.random() < 0.45) {
          emitSparks(tr.x + (Math.random() - 0.5) * 56, tr.y - 54, "#fde047", 2);
        }
        if (
          Math.abs(player.x - tr.x) <= 68 &&
          Math.abs(player.y - 36 - (tr.y - 54)) <= 84
        ) {
          damagePlayer(player.x >= tr.x ? 1 : -1);
        }
        if (tr.life <= 0) {
          wormTornadoHazards.splice(i, 1);
        }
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
                            : activeBoss.bossAction === "form_muscle"
                              ? "💪 星眼肌肉・霸體氣場擊退！"
                              : activeBoss.bossAction === "form_disco"
                                ? "🪩 迪斯可舞動・炫光連環！"
                                : activeBoss.bossAction === "form_angel"
                                  ? "🪽 墮天使・紫電升空雷柱！"
                                  : activeBoss.bossAction === "form_magical"
                                    ? "✨ 魔法蟲少女・星願法陣！"
                                    : activeBoss.bossAction === "form_samurai"
                                      ? "⚔️ 武士黃蟲・居合劍氣！"
                                      : activeBoss.bossAction === "form_chef"
                                        ? "🍳 廚師蠕蟲・飛天食材轟炸！"
                                        : activeBoss.bossAction === "form_knight"
                                          ? "🛡️ 像素騎士・聖盾衝撞推移！"
                                          : activeBoss.bossAction === "king_hymn"
                                            ? "👑 國王蚯蚓・終焉聖歌（無法迴避！）"
                                            : activeBoss.bossAction === "defeat"
                                              ? "🌀 黃金蟲王・穿越紫色裂隙……"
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
      } else if (isKingHymnActive && kingHymnDialogStepRef.current === null) {
        // Subtle rhythmic harmonic resonance synced to the King's singing frequency (1.35 Hz)
        const singPulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.35);
        const tremorAmp = 1.3 + singPulse * 2.1;
        ctx.translate(
          Math.cos(t * 34) * tremorAmp * 0.65,
          (Math.sin(t * 26) * 0.6 + Math.sin(t * 11) * 0.4) * tremorAmp,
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
        let minGroundY = cfg.groundY;
        for (let gx = 0; gx <= cfg.worldWidth; gx += 48) {
          const gy = getMapGroundY(cfg, gx);
          if (gy < minGroundY) minGroundY = gy;
          const wave = Math.sin(gx * 0.018) * 3.5 + Math.cos(gx * 0.043) * 1.8;
          ctx.lineTo(gx, gy + wave);
        }
        ctx.lineTo(cfg.worldWidth, LOGICAL_H);
        ctx.lineTo(0, LOGICAL_H);
        ctx.closePath();

        const groundGrad = ctx.createLinearGradient(0, minGroundY, 0, LOGICAL_H);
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
              minGroundY - 4,
              iceTileW + 2,
              LOGICAL_H - minGroundY + 10,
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

      if (
        enemies.some(
          (e) =>
            e.alive &&
            e.kind === "goldenWorm" &&
            e.bossAction === "form_chef",
        )
      ) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const pl of cfg.platforms) {
          const flameGrad = ctx.createLinearGradient(0, pl.y - 34, 0, pl.y + 4);
          flameGrad.addColorStop(0, "rgba(253, 224, 71, 0)");
          flameGrad.addColorStop(0.55, "rgba(251, 146, 60, 0.75)");
          flameGrad.addColorStop(1, "rgba(239, 68, 68, 0.92)");
          ctx.fillStyle = flameGrad;
          const tongues = Math.max(5, Math.floor(pl.w / 24));
          const tw = pl.w / tongues;
          ctx.beginPath();
          ctx.moveTo(pl.x, pl.y + 2);
          for (let fi = 0; fi < tongues; fi += 1) {
            const fx = pl.x + (fi + 0.5) * tw;
            const fh = 18 + Math.sin(t * 18 + fi * 1.9) * 10 + (fi % 2) * 6;
            ctx.quadraticCurveTo(fx - tw * 0.25, pl.y - fh * 0.7, fx, pl.y - fh);
            ctx.quadraticCurveTo(fx + tw * 0.25, pl.y - fh * 0.7, pl.x + (fi + 1) * tw, pl.y + 2);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Side-Quest Interactive World Props (Herbs, Candles, Watchman Brazier, Practice Targets)
      if (rawCfg.id === "fc-1" && !townQuestStateRef.current.healerQuestDone) {
        const herbXs = [520, 1060, 1580];
        for (let hi = 0; hi < herbXs.length; hi += 1) {
          if (townQuestStateRef.current.herbsMask & (1 << hi)) continue;
          const hx = herbXs[hi]!;
          const hy = cfg.groundY - 2;
          ctx.save();
          if (imgQuestHerb.complete && imgQuestHerb.naturalWidth > 0) {
            ctx.shadowColor = "#38bdf8";
            ctx.shadowBlur = 14;
            ctx.drawImage(imgQuestHerb, hx - 26, hy - 48, 52, 52);
          }
          if (Math.abs(player.x - hx) <= 78) {
            ctx.font = 'bold 12px "Noto Serif TC", serif';
            ctx.textAlign = "center";
            ctx.fillStyle = "#bae6fd";
            ctx.fillText("[E] 採集冰藍雪蓮", hx, hy - 56);
          }
          ctx.restore();
        }
      } else if (rawCfg.id === "fc-village-shrine") {
        const candleXs = [320, 960, 1480];
        for (let ci = 0; ci < candleXs.length; ci += 1) {
          const lit = (townQuestStateRef.current.candlesLitMask & (1 << ci)) !== 0;
          const cx = candleXs[ci]!;
          const cy = cfg.groundY - 2;
          ctx.save();
          if (imgQuestCandle.complete && imgQuestCandle.naturalWidth > 0) {
            ctx.shadowColor = lit ? "#fde047" : "#94a3b8";
            ctx.shadowBlur = lit ? 18 : 6;
            ctx.drawImage(imgQuestCandle, cx - 22, cy - 52, 44, 52);
          }
          if (lit) {
            const fg = ctx.createRadialGradient(cx, cy - 52, 2, cx, cy - 52, 24);
            fg.addColorStop(0, "rgba(255,255,255,0.95)");
            fg.addColorStop(0.45, "rgba(253,224,71,0.75)");
            fg.addColorStop(1, "rgba(251,146,60,0)");
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(cx, cy - 52, 24, 0, Math.PI * 2);
            ctx.fill();
          } else if (Math.abs(player.x - cx) <= 78) {
            ctx.font = 'bold 12px "Noto Serif TC", serif';
            ctx.textAlign = "center";
            ctx.fillStyle = "#fef08a";
            ctx.fillText("[E] 點亮祈願燭火", cx, cy - 60);
          }
          ctx.restore();
        }
      } else if (rawCfg.id === "fc-village-tail") {
        const bx = 560;
        const by = cfg.groundY - 2;
        const lit = townQuestStateRef.current.nightDefendedCount >= 3;
        ctx.save();
        if (imgQuestBrazier.complete && imgQuestBrazier.naturalWidth > 0) {
          ctx.shadowColor = lit ? "#fb923c" : "#64748b";
          ctx.shadowBlur = lit ? 22 : 6;
          ctx.drawImage(imgQuestBrazier, bx - 34, by - 76, 68, 76);
        }
        if (lit) {
          const fg = ctx.createRadialGradient(bx, by - 72, 4, bx, by - 72, 34);
          fg.addColorStop(0, "rgba(255,255,255,0.95)");
          fg.addColorStop(0.4, "rgba(251,146,60,0.8)");
          fg.addColorStop(1, "rgba(234,88,12,0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(bx, by - 72, 34, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (rawCfg.id === "fc-village-center" && targetPracticeActiveRef.current) {
        const targets = [
          { x: 360, y: 470 },
          { x: 620, y: 390 },
          { x: 880, y: 470 },
          { x: 1140, y: 390 },
          { x: 1400, y: 470 },
        ];
        for (let ti = 0; ti < targets.length; ti += 1) {
          if (targetHitMaskRef.current & (1 << ti)) continue;
          const tg = targets[ti]!;
          ctx.save();
          if (imgQuestTarget.complete && imgQuestTarget.naturalWidth > 0) {
            ctx.shadowColor = "#fb7185";
            ctx.shadowBlur = 14;
            ctx.drawImage(imgQuestTarget, tg.x - 32, tg.y - 32, 64, 64);
          }
          ctx.restore();
        }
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

        // Lightning Warning & Strikes (Phase 1: Purple Lightning, Phase 2: Rising Silver-White Ground Light Pillars)
        for (const lb of sb.lightningBolts) {
          const lx = lb.x;
          const isSilver = sb.phase === 2;
          if (lb.warn > 0) {
            ctx.save();
            ctx.fillStyle = isSilver
              ? "rgba(226, 232, 240, 0.24)"
              : "rgba(168, 85, 247, 0.24)";
            ctx.fillRect(lx - 44, 0, 88, cfg.groundY);
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle = isSilver ? "#f8fafc" : "#d8b4fe";
            ctx.lineWidth = 2;
            ctx.strokeRect(lx - 44, 0, 88, cfg.groundY);
            if (isSilver) {
              ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
              ctx.beginPath();
              ctx.ellipse(lx, cfg.groundY - 4, 46, 10, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          } else if (lb.active > 0) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            if (isSilver) {
              // Rising Pure White Light Pillar erupting upward from the ground
              const p = Math.min(1, lb.active / 0.34);
              const riseP = Math.min(1, (1 - p) * 3.5 + 0.25);
              const pillarTop = cfg.groundY * (1 - riseP);
              const grad = ctx.createLinearGradient(lx - 58, 0, lx + 58, 0);
              grad.addColorStop(0, "rgba(226, 232, 240, 0)");
              grad.addColorStop(0.28, "rgba(224, 242, 254, 0.72)");
              grad.addColorStop(0.5, "rgba(255, 255, 255, 0.98)");
              grad.addColorStop(0.72, "rgba(224, 242, 254, 0.72)");
              grad.addColorStop(1, "rgba(226, 232, 240, 0)");
              ctx.fillStyle = grad;
              ctx.fillRect(lx - 58, pillarTop, 116, cfg.groundY - pillarTop);
              ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
              ctx.fillRect(lx - 14, pillarTop, 28, cfg.groundY - pillarTop);
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.ellipse(lx, cfg.groundY - 4, 58, 13, 0, 0, Math.PI * 2);
              ctx.stroke();
              drawGifVfx(
                vfxSilverSkySplit,
                lx,
                cfg.groundY - 125,
                270,
                1 - p,
                false,
              );
            } else {
              const grad = ctx.createLinearGradient(lx - 48, 0, lx + 48, 0);
              grad.addColorStop(0, "rgba(168, 85, 247, 0)");
              grad.addColorStop(0.5, "rgba(233, 213, 255, 0.95)");
              grad.addColorStop(1, "rgba(168, 85, 247, 0)");
              ctx.fillStyle = grad;
              ctx.fillRect(lx - 48, 0, 96, cfg.groundY);
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 4.5;
              ctx.beginPath();
              ctx.moveTo(lx, 0);
              for (let ly = 45; ly < cfg.groundY; ly += 45) {
                ctx.lineTo(lx + (Math.random() - 0.5) * 30, ly);
              }
              ctx.lineTo(lx, cfg.groundY);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Ultimate Wood-Element Vine Spikes (終式・古木藤刺)
        for (const jx of sb.judgementXs) {
          if (sb.judgementWarn > 0) {
            ctx.save();
            ctx.fillStyle = "rgba(34, 197, 94, 0.22)";
            ctx.fillRect(jx - 48, cfg.groundY - 240, 96, 240);
            ctx.setLineDash([8, 5]);
            ctx.strokeStyle = "#86efac";
            ctx.lineWidth = 2.2;
            ctx.strokeRect(jx - 48, cfg.groundY - 240, 96, 240);
            ctx.restore();
          } else if (
            sb.judgementActive > 0 &&
            imgFxVineSpike.complete &&
            imgFxVineSpike.naturalWidth > 0
          ) {
            const fc = 12;
            const fw = imgFxVineSpike.naturalWidth / fc;
            const fh = imgFxVineSpike.naturalHeight;
            const fIdx = Math.min(
              fc - 1,
              Math.floor((1 - sb.judgementActive / 0.72) * fc),
            );
            ctx.save();
            ctx.shadowColor = "rgba(74, 222, 128, 0.65)";
            ctx.shadowBlur = 14;
            ctx.drawImage(
              imgFxVineSpike,
              fIdx * fw,
              0,
              fw,
              fh,
              jx - 115,
              cfg.groundY - 235,
              230,
              240,
            );
            ctx.restore();
          }
        }

        // Sandstone Whirlwinds (土元素・沙岩旋風)
        for (const w of sb.whirlwinds) {
          if (
            imgFxSandWhirlwind.complete &&
            imgFxSandWhirlwind.naturalWidth > 0
          ) {
            const fc = 12;
            const fw = imgFxSandWhirlwind.naturalWidth / fc;
            const fh = imgFxSandWhirlwind.naturalHeight;
            const fIdx = Math.floor(((t * 16) % 1) * fc);
            ctx.save();
            ctx.shadowColor = "rgba(245, 158, 11, 0.65)";
            ctx.shadowBlur = 16;
            ctx.drawImage(
              imgFxSandWhirlwind,
              fIdx * fw,
              0,
              fw,
              fh,
              w.x - 76,
              w.y - 144,
              152,
              152,
            );
            ctx.restore();
          }
        }

        // Purple Obsidian Gravity Magic Circles (紫曜・重力黑洞)
        for (const gz of sb.gravityZones) {
          if (
            imgFxGravityCircle.complete &&
            imgFxGravityCircle.naturalWidth > 0
          ) {
            const fc = 12;
            const fw = imgFxGravityCircle.naturalWidth / fc;
            const fh = imgFxGravityCircle.naturalHeight;
            const fIdx = Math.floor(((t * 14) % 1) * fc);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = "rgba(192, 132, 252, 0.26)";
            ctx.lineWidth = 2;
            ctx.setLineDash([12, 8]);
            ctx.beginPath();
            ctx.arc(gz.x, gz.y, 260, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.shadowColor = "rgba(192, 132, 252, 0.9)";
            ctx.shadowBlur = 26;
            ctx.drawImage(
              imgFxGravityCircle,
              fIdx * fw,
              0,
              fw,
              fh,
              gz.x - 145,
              gz.y - 145,
              290,
              290,
            );
            ctx.restore();
          }
        }

        // Dimensional Slash Rifts (空間・次元碎裂斬: 預警交錯裂痕 -> 空間破碎)
        for (const dr of sb.dimensionRifts) {
          if (dr.warn > 0) {
            const warnP = 1 - dr.warn / 0.58;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.translate(dr.x, dr.y);
            const crackAngles = [-0.65, 0.55, -1.35, 1.28, 0.08];
            for (let c = 0; c < crackAngles.length; c += 1) {
              ctx.save();
              ctx.rotate(crackAngles[c]!);
              ctx.strokeStyle =
                c % 2 === 0
                  ? `rgba(192, 132, 252, ${(0.5 + warnP * 0.48).toFixed(2)})`
                  : `rgba(186, 230, 253, ${(0.45 + warnP * 0.5).toFixed(2)})`;
              ctx.shadowColor = "#a855f7";
              ctx.shadowBlur = 14;
              ctx.lineWidth = 2 + warnP * 2.2;
              ctx.beginPath();
              ctx.moveTo(-78, 0);
              ctx.lineTo(-22, -7 + (c % 2) * 14);
              ctx.lineTo(18, 8 - (c % 2) * 14);
              ctx.lineTo(78, 0);
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
          } else if (
            dr.active > 0 &&
            imgFxDimensionSlash.complete &&
            imgFxDimensionSlash.naturalWidth > 0
          ) {
            const fc = 12;
            const fw = imgFxDimensionSlash.naturalWidth / fc;
            const fh = imgFxDimensionSlash.naturalHeight;
            const fIdx = Math.min(
              fc - 1,
              Math.floor((1 - dr.active / 0.62) * fc),
            );
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "rgba(192, 132, 252, 0.9)";
            ctx.shadowBlur = 22;
            ctx.drawImage(
              imgFxDimensionSlash,
              fIdx * fw,
              0,
              fw,
              fh,
              dr.x - 108,
              dr.y - 108,
              216,
              216,
            );
            ctx.restore();
          }
        }

        if (sb.action === "thrust") {
          const thrustProg = sb.actionTimer / sb.actionDur;
          ctx.save();
          if (!sb.didStrike) {
            const chargeP = Math.min(1, sb.actionTimer / (sb.actionDur * 0.38));
            const tipX = sb.x + sb.facing * 22;
            const tipY = sb.y - 62;
            const reachX = sb.x + sb.facing * 640;

            // Holy sanctuary corridor telegraph
            const pathGrad = ctx.createLinearGradient(tipX, 0, reachX, 0);
            pathGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.22 + chargeP * 0.36).toFixed(2)})`);
            pathGrad.addColorStop(0.75, `rgba(253, 224, 71, ${(0.12 + chargeP * 0.22).toFixed(2)})`);
            pathGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
            ctx.fillStyle = pathGrad;
            ctx.fillRect(
              sb.facing > 0 ? tipX : reachX,
              tipY - 22,
              618,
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

        // Sky Thunder ground target warning & sweeping impact VFX
        if (sb.action === "skyThunder") {
          const skyProg = sb.actionTimer / sb.actionDur;
          if (skyProg >= 0.18 && skyProg < 0.68) {
            ctx.save();
            ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
            ctx.setLineDash([8, 5]);
            ctx.lineWidth = 2.5;
            ctx.strokeRect(sb.x - 260, cfg.groundY - 22, 520, 22);
            ctx.setLineDash([]);
            ctx.strokeStyle = "rgba(253, 224, 71, 0.32)";
            ctx.beginPath();
            ctx.moveTo(sb.x, sb.y);
            ctx.lineTo(sb.x, cfg.groundY);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (
          imgFxGoldenThunder.complete &&
          imgFxGoldenThunder.naturalWidth > 0
        ) {
          const fc = 16;
          const fw = imgFxGoldenThunder.naturalWidth / fc;
          const fh = imgFxGoldenThunder.naturalHeight;
          for (const gt of sb.goldenThunders) {
            if (gt.delay > 0) continue;
            const fIdx = Math.min(
              fc - 1,
              Math.floor((1 - gt.active / 0.68) * fc),
            );
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "rgba(253, 224, 71, 0.9)";
            ctx.shadowBlur = 24;
            ctx.drawImage(
              imgFxGoldenThunder,
              fIdx * fw,
              0,
              fw,
              fh,
              gt.x - 170,
              cfg.groundY - 310,
              340,
              340,
            );
            ctx.restore();
          }
        }

        // Pure Echo delayed phantom slash zones & Pure White Shield aura
        for (const pr of sb.pureEchoRifts) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          if (pr.warn > 0) {
            ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
            ctx.setLineDash([6, 4]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 76, 0, Math.PI * 2);
            ctx.stroke();
          } else if (pr.active > 0) {
            const p = pr.active / 0.36;
            ctx.strokeStyle = `rgba(255, 255, 255, ${p.toFixed(2)})`;
            ctx.shadowColor = "#ffffff";
            ctx.shadowBlur = 18;
            ctx.lineWidth = 8 * p;
            ctx.beginPath();
            ctx.moveTo(pr.x - 68, pr.y - 48);
            ctx.lineTo(pr.x + 68, pr.y + 48);
            ctx.moveTo(pr.x + 68, pr.y - 48);
            ctx.lineTo(pr.x - 68, pr.y + 48);
            ctx.stroke();
            drawGifVfx(vfxSilverDiagSlash, pr.x, pr.y, 240, 1 - p, pr.x < sb.x);
          }
          ctx.restore();
        }
        if (sb.phase === 2 && sb.pureShield > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = "rgba(241, 245, 249, 0.65)";
          ctx.shadowColor = "#ffffff";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(sb.x, sb.y - 72, 66, 88, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Pure Excalibur Horizontal Sacred Silver-White Sword Beams
        for (const pb of sb.pureBeams) {
          const p = Math.max(0, pb.life / pb.maxLife);
          const halfH = 38 * p;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.shadowColor = "rgba(255, 255, 255, 0.98)";
          ctx.shadowBlur = 24;
          const bGrad = ctx.createLinearGradient(
            pb.x,
            0,
            pb.x + pb.dir * pb.len,
            0,
          );
          bGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
          bGrad.addColorStop(0.65, "rgba(226, 232, 240, 0.85)");
          bGrad.addColorStop(1, "rgba(226, 232, 240, 0)");
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.moveTo(pb.x, pb.y - halfH);
          ctx.lineTo(pb.x + pb.dir * pb.len, pb.y);
          ctx.lineTo(pb.x, pb.y + halfH);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * p).toFixed(2)})`;
          ctx.fillRect(
            pb.dir > 0 ? pb.x : pb.x - pb.len * 0.85,
            pb.y - halfH * 0.28,
            pb.len * 0.85,
            halfH * 0.56,
          );
          ctx.restore();
        }

        // Summoned Charging Knights Rendering (Telegraph + Silver-Armored Lance Charge)
        for (const k of sb.knights) {
          if (k.warn > 0) {
            ctx.save();
            const laneEnd = Math.max(80, Math.min(cfg.worldWidth - 80, k.x + k.facing * 520));
            const laneGrad = ctx.createLinearGradient(k.x, 0, laneEnd, 0);
            laneGrad.addColorStop(0, "rgba(186, 230, 253, 0.38)");
            laneGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
            ctx.fillStyle = laneGrad;
            ctx.fillRect(
              k.facing > 0 ? k.x : laneEnd,
              k.y - 16,
              Math.abs(laneEnd - k.x),
              16,
            );
            ctx.strokeStyle = "#e2e8f0";
            ctx.setLineDash([10, 6]);
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(k.x, k.y - 64, 44 + Math.sin(t * 18) * 5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else {
            let knightFrame: CanvasImageSource | null = null;
            if (vfxSilverKnight.frames.length > 0) {
              const totalMs = Math.max(1, vfxSilverKnight.totalDurationMs || vfxSilverKnight.frames.length * 100);
              let remMs = (t * 1000) % totalMs;
              let idx = 0;
              for (let fi = 0; fi < vfxSilverKnight.frames.length; fi += 1) {
                const d = vfxSilverKnight.durationsMs[fi] ?? 100;
                if (remMs < d || fi === vfxSilverKnight.frames.length - 1) {
                  idx = fi;
                  break;
                }
                remMs -= d;
              }
              knightFrame = vfxSilverKnight.frames[idx]!;
            } else if (vfxSilverKnight.img.complete && vfxSilverKnight.img.naturalWidth > 0) {
              knightFrame = vfxSilverKnight.img;
            }
            if (knightFrame) {
              const kSize = 380;
              ctx.save();
              ctx.fillStyle = "rgba(8, 12, 20, 0.48)";
              ctx.beginPath();
              ctx.ellipse(k.x, cfg.groundY + 2, 95, 16, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.translate(k.x, cfg.groundY + 54);
              if (k.facing > 0) ctx.scale(-1, 1);
              ctx.shadowColor = "rgba(186, 230, 253, 0.85)";
              ctx.shadowBlur = 22;
              ctx.drawImage(knightFrame, -kSize / 2, -kSize, kSize, kSize);
              ctx.restore();
            }
          }
        }

        // Phase 2 Silver-White Skill GIF VFX Overlay
        if (sb.phase === 2) {
          const p2Prog = sb.actionTimer / sb.actionDur;
          const flipX = sb.facing > 0;
          if (sb.action === "pureThrust" && p2Prog >= 0.28 && p2Prog < 0.92) {
            drawGifVfx(
              vfxSilverThrust,
              sb.x + sb.facing * 68,
              sb.y - 68,
              280,
              (p2Prog - 0.28) / 0.64,
              flipX,
            );
          } else if (sb.action === "pureDaybreak" && p2Prog >= 0.25 && p2Prog < 0.85) {
            drawGifVfx(
              vfxSilverThrust,
              sb.x + sb.facing * 72,
              sb.y - 68,
              300,
              (p2Prog - 0.25) / 0.6,
              flipX,
            );
          } else if (sb.action === "pureRise" && p2Prog >= 0.35) {
            drawGifVfx(
              vfxSilverIceArc,
              sb.x + sb.facing * 44,
              sb.y - 72,
              270,
              (p2Prog - 0.35) / 0.65,
              flipX,
            );
          } else if (sb.action === "purePlunge") {
            if (p2Prog >= 0.25 && p2Prog < 0.56) {
              drawGifVfx(
                vfxSilverDiagSlash,
                sb.x + sb.facing * 20,
                sb.y - 54,
                240,
                (p2Prog - 0.25) / 0.31,
                flipX,
              );
            } else if (p2Prog >= 0.56) {
              drawGifVfx(
                vfxSilverSkySplit,
                sb.x,
                cfg.groundY - 115,
                290,
                (p2Prog - 0.56) / 0.44,
                false,
              );
            }
          } else if (sb.action === "pureParry" && p2Prog < 0.92) {
            drawGifVfx(
              vfxSilverParryStar,
              sb.x + sb.facing * 28,
              sb.y - 68,
              230,
              p2Prog / 0.92,
              flipX,
            );
          } else if (sb.action === "pureLow" && p2Prog >= 0.28 && p2Prog < 0.92) {
            drawGifVfx(
              vfxSilverArcSweep,
              sb.x + sb.facing * 32,
              sb.y - 48,
              280,
              (p2Prog - 0.28) / 0.64,
              flipX,
            );
          } else if (sb.action === "pureExcalibur" && p2Prog >= 0.42) {
            drawGifVfx(
              vfxSilverSkySplit,
              sb.x + sb.facing * 86,
              sb.y - 76,
              290,
              (p2Prog - 0.42) / 0.58,
              flipX,
            );
          }
        }

        // White King Flash: Dialogue on original shrine -> Space-Warp Domain Replacement -> Slash + Golden Crack
        if (sb.action === "whiteKingFlash") {
          const wkProg = sb.actionTimer / sb.actionDur;
          const isDialog = whiteKingFlashDialogStepRef.current !== null;
          const midY = LOGICAL_H * 0.5;

          if (isDialog) {
            ctx.save();
            ctx.fillStyle = "rgba(8, 10, 18, 0.45)";
            ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);
            ctx.restore();
          }

          // 1. Space-Warp Domain Replacement (triggers the instant the skill starts after dialogue)
          if (
            !isDialog &&
            imgWhiteCourtBg.complete &&
            imgWhiteCourtBg.naturalWidth > 0
          ) {
            const fadeOutAlpha =
              wkProg < 0.85 ? 1 : Math.max(0, 1 - (wkProg - 0.85) / 0.15);
            if (wkProg < 0.14) {
              const warpP = wkProg / 0.14;
              const warpAmp = (1 - warpP) * 85;
              const slices = 16;
              const sliceH = LOGICAL_H / slices;
              const srcSliceH = imgWhiteCourtBg.naturalHeight / slices;
              ctx.save();
              ctx.globalAlpha = Math.min(1, warpP * 1.35);
              for (let si = 0; si < slices; si += 1) {
                const shiftX =
                  Math.sin(si * 0.9 + wkProg * 42) * warpAmp;
                const scaleY = 1 + Math.cos(si * 0.7 + wkProg * 30) * (1 - warpP) * 0.18;
                ctx.drawImage(
                  imgWhiteCourtBg,
                  0,
                  si * srcSliceH,
                  imgWhiteCourtBg.naturalWidth,
                  srcSliceH,
                  cameraX + shiftX,
                  si * sliceH - (sliceH * (scaleY - 1)) / 2,
                  LOGICAL_W,
                  sliceH * scaleY + 1,
                );
              }
              // Spatial distortion ripple rings
              ctx.globalCompositeOperation = "lighter";
              ctx.strokeStyle = `rgba(253, 224, 71, ${(0.75 * (1 - warpP)).toFixed(2)})`;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.ellipse(
                cameraX + LOGICAL_W * 0.5,
                midY,
                120 + warpP * 560,
                70 + warpP * 340,
                0,
                0,
                Math.PI * 2,
              );
              ctx.stroke();
              ctx.restore();
            } else if (fadeOutAlpha > 0.01) {
              ctx.save();
              ctx.globalAlpha = fadeOutAlpha;
              ctx.drawImage(imgWhiteCourtBg, cameraX, 0, LOGICAL_W, LOGICAL_H);
              ctx.restore();
            }
          }

          // 2. Spinning Golden 7-Pointed Star Seal behind Kai
          if (imgWhiteKingStar.complete && imgWhiteKingStar.naturalWidth > 0) {
            const starAlpha = isDialog
              ? 0.8
              : wkProg < 0.85
                ? 0.9
                : Math.max(0, 0.9 * (1 - (wkProg - 0.85) / 0.15));
            const starSize = 310 + Math.sin(t * 5) * 10;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = starAlpha;
            ctx.translate(sb.x, sb.y - 96);
            ctx.rotate(t * 0.75);
            ctx.drawImage(
              imgWhiteKingStar,
              -starSize / 2,
              -starSize / 2,
              starSize,
              starSize,
            );
            ctx.restore();
          }

          // 2.5. Eight Oath Knights surrounding the player (4 left facing right, 4 right facing left)
          // Appear after dialogue ends as the domain warps open, then kneel simultaneously (0.16 -> 0.24) while oath plays before the slash (0.54)
          if (!isDialog) {
            const knightAlpha =
              wkProg < 0.06
                ? wkProg / 0.06
                : wkProg < 0.86
                  ? 0.98
                  : Math.max(0, 0.98 * (1 - (wkProg - 0.86) / 0.14));
            if (knightAlpha > 0.02) {
              const kneelP =
                wkProg < 0.16
                  ? 0
                  : wkProg >= 0.24
                    ? 1
                    : (wkProg - 0.16) / 0.08;
              const knightSlots = [
                { x: cameraX + 90, facingRight: true },
                { x: cameraX + 185, facingRight: true },
                { x: cameraX + 280, facingRight: true },
                { x: cameraX + 375, facingRight: true },
                { x: cameraX + 605, facingRight: false },
                { x: cameraX + 695, facingRight: false },
                { x: cameraX + 785, facingRight: false },
                { x: cameraX + 875, facingRight: false },
              ];
              const knightSize = 188;
              ctx.save();
              ctx.globalAlpha = knightAlpha;
              for (let ki = 0; ki < knightSlots.length; ki += 1) {
                const slot = knightSlots[ki]!;
                const kVfx = vfxWhiteKingKnights[ki]!;
                const kFrame: CanvasImageSource | null =
                  kVfx.frames.length > 0
                    ? kVfx.frames[
                        Math.min(
                          kVfx.frames.length - 1,
                          Math.floor(kneelP * (kVfx.frames.length - 1)),
                        )
                      ]!
                    : kVfx.img.complete && kVfx.img.naturalWidth > 0
                      ? kVfx.img
                      : null;
                if (!kFrame) continue;
                ctx.save();
                ctx.translate(slot.x, cfg.groundY + 14);
                if (slot.facingRight) ctx.scale(-1, 1);
                ctx.shadowColor = "rgba(253, 224, 71, 0.48)";
                ctx.shadowBlur = 12;
                ctx.drawImage(
                  kFrame,
                  -knightSize / 2,
                  -knightSize,
                  knightSize,
                  knightSize,
                );
                ctx.restore();

                // Synchronized golden oath ring pulse as all 8 knights kneel together
                if (!isDialog && wkProg >= 0.21 && wkProg < 0.31) {
                  const oathP = (wkProg - 0.21) / 0.1;
                  ctx.save();
                  ctx.globalCompositeOperation = "lighter";
                  ctx.globalAlpha = knightAlpha * (1 - oathP) * 0.75;
                  ctx.strokeStyle = "#fde047";
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.ellipse(
                    slot.x,
                    cfg.groundY + 2,
                    18 + oathP * 32,
                    6 + oathP * 10,
                    0,
                    0,
                    Math.PI * 2,
                  );
                  ctx.stroke();
                  ctx.restore();
                }
              }
              ctx.restore();
            }
          }

          // 3. Drifting Ivory Feathers & Golden Dust
          if (!isDialog && wkProg < 0.92) {
            drawGifVfx(
              vfxWhiteKingFeathers,
              cameraX + LOGICAL_W * 0.5,
              LOGICAL_H * 0.45,
              LOGICAL_W * 0.75,
              (t * 0.75) % 1,
              false,
            );
          }

          // 3.5. Time-Dilation Vignette, Converging Mana Ribbons & Blade-Tip Singularity (0.30 -> 0.54)
          if (!isDialog && wkProg >= 0.3 && wkProg < 0.54) {
            const chargeP = (wkProg - 0.3) / 0.24;
            const bladeTipX = sb.x - 56;
            const bladeTipY = sb.y - 68;
            ctx.save();
            // Radial time-dilation darkening vignette
            const vig = ctx.createRadialGradient(
              bladeTipX,
              bladeTipY,
              60,
              bladeTipX,
              bladeTipY,
              LOGICAL_W * 0.78,
            );
            vig.addColorStop(0, "rgba(255, 255, 255, 0)");
            vig.addColorStop(0.45, `rgba(12, 10, 24, ${(0.22 + chargeP * 0.32).toFixed(2)})`);
            vig.addColorStop(1, `rgba(4, 5, 14, ${(0.55 + chargeP * 0.32).toFixed(2)})`);
            ctx.fillStyle = vig;
            ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);

            ctx.globalCompositeOperation = "lighter";
            // Blinding golden sightline across the battlefield
            ctx.strokeStyle = `rgba(253, 224, 71, ${(0.35 + chargeP * 0.65).toFixed(2)})`;
            ctx.lineWidth = 1.5 + chargeP * 3.2;
            ctx.shadowColor = "#fde047";
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.moveTo(bladeTipX, bladeTipY);
            ctx.lineTo(cameraX - 60, bladeTipY);
            ctx.stroke();

            // Rotating runic seal at blade tip
            ctx.save();
            ctx.translate(bladeTipX, bladeTipY);
            ctx.rotate(-t * 4.5);
            const ringR = 54 - chargeP * 32;
            ctx.strokeStyle = `rgba(254, 240, 138, ${(0.45 + chargeP * 0.5).toFixed(2)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, ringR, 0, Math.PI * 2);
            ctx.stroke();
            for (let si = 0; si < 4; si += 1) {
              const a = (si / 4) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * ringR, Math.sin(a) * ringR);
              ctx.lineTo(Math.cos(a + Math.PI * 0.5) * ringR, Math.sin(a + Math.PI * 0.5) * ringR);
              ctx.stroke();
            }
            ctx.restore();

            // Converging mana rays pulling into the blade tip
            for (let ri = 0; ri < 12; ri += 1) {
              const ang = (ri / 12) * Math.PI * 2 + t * 3.2;
              const rOut = (1 - chargeP) * 190 + 18;
              ctx.strokeStyle = ri % 2 === 0 ? "rgba(253, 224, 71, 0.9)" : "rgba(255, 255, 255, 0.85)";
              ctx.lineWidth = 1.6 + chargeP * 1.4;
              ctx.beginPath();
              ctx.moveTo(bladeTipX + Math.cos(ang) * rOut, bladeTipY + Math.sin(ang) * rOut);
              ctx.lineTo(bladeTipX + Math.cos(ang) * 8, bladeTipY + Math.sin(ang) * 8);
              ctx.stroke();
            }

            // Blinding 4-point star glint right before release
            const starR = 14 + Math.pow(chargeP, 2) * 58;
            ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
            ctx.shadowColor = "#fde047";
            ctx.shadowBlur = 24;
            ctx.beginPath();
            ctx.moveTo(bladeTipX, bladeTipY - starR);
            ctx.lineTo(bladeTipX + starR * 0.14, bladeTipY - starR * 0.14);
            ctx.lineTo(bladeTipX + starR * 1.5, bladeTipY);
            ctx.lineTo(bladeTipX + starR * 0.14, bladeTipY + starR * 0.14);
            ctx.lineTo(bladeTipX, bladeTipY + starR);
            ctx.lineTo(bladeTipX - starR * 0.14, bladeTipY + starR * 0.14);
            ctx.lineTo(bladeTipX - starR * 1.5, bladeTipY);
            ctx.lineTo(bladeTipX - starR * 0.14, bladeTipY - starR * 0.14);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // 4 & 5. Gentle Impact Glow + Afterimages + Golden Crack + Calligraphy Cut-in (0.54 -> 0.94)
          if (!isDialog && wkProg >= 0.54 && wkProg < 0.94) {
            // Soft golden impact veil & radial speed lines (reduced flash to prevent eye strain)
            if (wkProg >= 0.54 && wkProg < 0.58) {
              const impP = (wkProg - 0.54) / 0.04;
              ctx.save();
              ctx.fillStyle = `rgba(254, 240, 138, ${(0.28 * (1 - impP)).toFixed(2)})`;
              ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);
              const cxImp = player.x + 60;
              const cyImp = midY;
              ctx.strokeStyle = `rgba(253, 224, 71, ${(0.55 * (1 - impP)).toFixed(2)})`;
              ctx.lineWidth = 2.5;
              for (let li = 0; li < 20; li += 1) {
                const a = (li / 20) * Math.PI * 2;
                ctx.beginPath();
                ctx.moveTo(cxImp + Math.cos(a) * 90, cyImp + Math.sin(a) * 90);
                ctx.lineTo(cxImp + Math.cos(a) * 760, cyImp + Math.sin(a) * 760);
                ctx.stroke();
              }
              ctx.restore();
            }

            // 5 Golden-White Afterimages & Blazing White-Light Particle Trail along the 2x dash (0.54 -> 0.65)
            if (wkProg < 0.65) {
              const trailP = Math.max(0, Math.min(1, (wkProg - 0.54) / 0.11));
              const ghostAlpha = wkProg < 0.58 ? 0.56 : Math.max(0, 0.56 * (1 - (wkProg - 0.58) / 0.07));
              const startX = sb.whiteKingStartX ?? sb.x;
              const stageLeft = Math.max(0, startX - (LOGICAL_W - 145));
              const endX = stageLeft + 235;
              const curTailX = wkProg < 0.5625 ? sb.x : endX;

              // Blazing white-light comet streak & streaking particles
              const streakAlpha = Math.max(0, 0.92 * (1 - trailP));
              if (streakAlpha > 0.02) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                const trailGrad = ctx.createLinearGradient(startX, sb.y - 68, curTailX, sb.y - 68);
                trailGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
                trailGrad.addColorStop(0.55, `rgba(254, 249, 195, ${(streakAlpha * 0.55).toFixed(2)})`);
                trailGrad.addColorStop(1, `rgba(255, 255, 255, ${streakAlpha.toFixed(2)})`);
                ctx.strokeStyle = trailGrad;
                ctx.lineWidth = 22 * (1 - trailP * 0.65);
                ctx.lineCap = "round";
                ctx.shadowColor = "#ffffff";
                ctx.shadowBlur = 22;
                ctx.beginPath();
                ctx.moveTo(startX, sb.y - 68);
                ctx.lineTo(curTailX, sb.y - 68);
                ctx.stroke();

                // Streaking white-light particles along the trajectory
                for (let pi = 0; pi < 18; pi += 1) {
                  const seed = (pi * 0.6180339) % 1;
                  const px = startX + (curTailX - startX) * ((seed + trailP * 0.45) % 1);
                  const py = sb.y - 68 + Math.sin(pi * 2.7 + t * 22) * (18 + seed * 22);
                  const pLen = 18 + seed * 34;
                  ctx.globalAlpha = streakAlpha * (0.45 + seed * 0.55);
                  ctx.strokeStyle = pi % 3 === 0 ? "#fef9c3" : "#ffffff";
                  ctx.lineWidth = 1.8 + seed * 2.4;
                  ctx.beginPath();
                  ctx.moveTo(px, py);
                  ctx.lineTo(px + pLen, py);
                  ctx.stroke();
                }
                ctx.restore();
              }

              const chargeFrames = vfxWhiteKingCharge.frames;
              const ghostFrame: CanvasImageSource | null =
                chargeFrames.length > 0
                  ? chargeFrames[
                      Math.min(
                        chargeFrames.length - 1,
                        Math.floor(Math.min(0.999, (wkProg - 0.3) / 0.33) * chargeFrames.length),
                      )
                    ]!
                  : vfxWhiteKingCharge.img.complete && vfxWhiteKingCharge.img.naturalWidth > 0
                    ? vfxWhiteKingCharge.img
                    : null;
              if (ghostFrame && ghostAlpha > 0.02) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.filter = "brightness(2) sepia(1) saturate(4)";
                for (let gi = 0; gi < 5; gi += 1) {
                  const gx = startX + (endX - startX) * (gi / 5);
                  ctx.globalAlpha = ghostAlpha * (0.22 + (gi / 5) * 0.5);
                  ctx.drawImage(ghostFrame, gx - 125, sb.y + 18 - 250, 250, 250);
                }
                ctx.restore();
              }
            }

            if (
              imgWhiteKingCrack.complete &&
              imgWhiteKingCrack.naturalWidth > 0
            ) {
              const crackAlpha =
                wkProg < 0.57
                  ? (wkProg - 0.54) / 0.03
                  : wkProg < 0.85
                    ? 0.98
                    : Math.max(0, 0.98 * (1 - (wkProg - 0.85) / 0.09));
              const crackW = LOGICAL_W * 1.12;
              const crackH =
                crackW *
                (imgWhiteKingCrack.naturalHeight /
                  Math.max(1, imgWhiteKingCrack.naturalWidth));
              ctx.save();
              ctx.globalAlpha = crackAlpha;
              ctx.shadowColor = "rgba(245, 158, 11, 0.95)";
              ctx.shadowBlur = 22;
              ctx.drawImage(
                imgWhiteKingCrack,
                cameraX + LOGICAL_W / 2 - crackW / 2,
                midY - crackH / 2,
                crackW,
                crackH,
              );
              ctx.restore();
            }

            // Golden cross-flare & expanding sacred rings on impact
            if (wkProg >= 0.54 && wkProg < 0.88) {
              const ringP = (wkProg - 0.54) / 0.34;
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha = Math.max(0, 0.9 * (1 - ringP));
              ctx.strokeStyle = "#fde047";
              ctx.lineWidth = 4 * (1 - ringP * 0.6);
              ctx.beginPath();
              ctx.arc(player.x, player.y - 48, 42 + ringP * 290, 0, Math.PI * 2);
              ctx.stroke();

              // Chuunibyou Calligraphy Cut-in in the sky
              const textAlpha =
                wkProg < 0.58
                  ? (wkProg - 0.54) / 0.04
                  : wkProg < 0.82
                    ? 0.95
                    : Math.max(0, 0.95 * (1 - (wkProg - 0.82) / 0.06));
              ctx.globalAlpha = textAlpha;
              ctx.textAlign = "center";
              ctx.shadowColor = "rgba(245, 158, 11, 0.95)";
              ctx.shadowBlur = 20;
              ctx.fillStyle = "#fef9c3";
              ctx.font = "900 42px serif";
              ctx.fillText("白 王 一 閃", cameraX + LOGICAL_W * 0.5, midY - 118);
              ctx.fillStyle = "#fde047";
              ctx.font = "700 18px serif";
              ctx.fillText("—— 萬 象 皆 斷 · SEVERANCE ——", cameraX + LOGICAL_W * 0.5, midY - 86);
              ctx.restore();
            }
          }

          // Cinematic Letterbox Bars during White King Flash execution
          if (!isDialog) {
            const barFade =
              wkProg < 0.08
                ? wkProg / 0.08
                : wkProg > 0.88
                  ? Math.max(0, 1 - (wkProg - 0.88) / 0.12)
                  : 1;
            const barH = 34 * barFade;
            if (barH > 0.5) {
              ctx.save();
              ctx.fillStyle = "rgba(4, 6, 14, 0.92)";
              ctx.fillRect(cameraX - 40, -10, LOGICAL_W + 80, barH + 10);
              ctx.fillRect(cameraX - 40, LOGICAL_H - barH, LOGICAL_W + 80, barH + 20);
              ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(cameraX - 40, barH);
              ctx.lineTo(cameraX + LOGICAL_W + 40, barH);
              ctx.moveTo(cameraX - 40, LOGICAL_H - barH);
              ctx.lineTo(cameraX + LOGICAL_W + 40, LOGICAL_H - barH);
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // Pure Awaken: Black-Hole Void Swallowing Background -> White King Radiance -> Recovery
        if (sb.action === "pureAwaken") {
          const awProg = sb.actionTimer / sb.actionDur;
          const isAwakenDialogOpen = pureAwakenDialogStepRef.current !== null;
          const implElapsed = sb.pureAwakenAt
            ? Math.max(0, (performance.now() - sb.pureAwakenAt) / 1000)
            : 1;
          const voidAlpha = isAwakenDialogOpen
            ? Math.min(1, implElapsed / 0.22)
            : awProg < 0.78
              ? 1
              : Math.max(0, 1 - (awProg - 0.78) / 0.22);
          if (voidAlpha > 0.01) {
            const cx = sb.x;
            const cy = sb.y - 74;
            ctx.save();
            // Swallow entire background into pitch-black void behind the White King
            ctx.fillStyle = `rgba(2, 4, 10, ${voidAlpha.toFixed(3)})`;
            ctx.fillRect(-200, -400, cfg.worldWidth + 400, cfg.groundY + 800);

            // Real-time black-hole implosion ring & suction streaks (animates smoothly even during dialogue)
            if (implElapsed < 0.48) {
              const implP = implElapsed / 0.48;
              const implR = 640 * (1 - implP) + 24;
              ctx.globalCompositeOperation = "lighter";
              ctx.strokeStyle = `rgba(186, 230, 253, ${(0.85 * (1 - implP)).toFixed(2)})`;
              ctx.lineWidth = 5 * (1 - implP * 0.5);
              ctx.beginPath();
              ctx.arc(cx, cy, implR, 0, Math.PI * 2);
              ctx.stroke();

              for (let si = 0; si < 18; si += 1) {
                const ang = (si / 18) * Math.PI * 2 + implElapsed * 3.5;
                const rOuter = implR + 90;
                const rInner = Math.max(20, implR - 60);
                ctx.strokeStyle = `rgba(224, 242, 254, ${(0.45 * (1 - implP)).toFixed(2)})`;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
                ctx.lineTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
                ctx.stroke();
              }
            }

            // Pure-white radiance shockwave shattering the void
            if (awProg >= 0.62) {
              const burstP = (awProg - 0.62) / 0.38;
              const burstR = 36 + burstP * 620;
              ctx.globalCompositeOperation = "lighter";
              ctx.strokeStyle = `rgba(255, 255, 255, ${(0.92 * (1 - burstP)).toFixed(2)})`;
              ctx.lineWidth = 8 * (1 - burstP * 0.7);
              ctx.beginPath();
              ctx.arc(cx, cy, burstR, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }

          if (awProg < 0.65) {
            const conv = 1 - awProg / 0.65;
            const orbCols = [
              "#ef4444",
              "#f97316",
              "#fde047",
              "#4ade80",
              "#38bdf8",
              "#818cf8",
              "#c084fc",
            ];
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            for (let oi = 0; oi < 7; oi += 1) {
              const ang = (oi / 7) * Math.PI * 2 + t * 5.2;
              const r = 18 + conv * 120;
              const ox = sb.x + Math.cos(ang) * r;
              const oy = sb.y - 74 + Math.sin(ang) * r * 0.62;
              ctx.fillStyle = orbCols[oi]!;
              ctx.shadowColor = orbCols[oi]!;
              ctx.shadowBlur = 16;
              ctx.beginPath();
              ctx.arc(ox, oy, 7 + (1 - conv) * 4, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }

        const isP2Visual = sb.phase === 2 && sb.action !== "pureRevert";
        const sheetMap: Record<SilentBossAction, HTMLImageElement> = {
          idle: isP2Visual ? imgWhiteIdle : imgSwordIdle,
          walk: isP2Visual ? imgWhiteHover : imgSwordWalk,
          run: isP2Visual ? imgWhiteHover : imgSwordRun,
          thrust: imgSwordThrust,
          cleave: imgSwordCleave,
          sweep: imgSwordSweep,
          frostquake: imgSwordFrostquake,
          crescent: imgSwordCrescent,
          lightning: imgSwordLightning,
          earthSlash: imgSwordEarthSlash,
          gravity: imgSwordGravityCast,
          stomp: imgSwordStomp,
          warcry: imgSwordWarcry,
          dimensionSlash: imgSwordDimension,
          crimsonRain: imgSwordCrimsonRain,
          skyThunder: imgSwordSkyJump,
          pureAwaken: imgWhiteAwaken,
          pureDaybreak: imgWhiteDaybreak,
          pureEcho: imgWhiteEcho,
          pureRelease: imgWhiteFinale,
          pureExcalibur: imgWhiteExcalibur,
          pureHeaven: imgWhiteHeaven,
          pureFinale: imgWhiteFinale,
          pureLow: imgWhiteLow,
          pureParry: imgWhiteParry,
          purePlunge: imgWhitePlunge,
          pureRise: imgWhiteRise,
          pureThrust: imgWhiteThrust,
          pureRevert: imgWhiteRelease,
          summonKnight: isP2Visual ? imgWhiteRelease : imgSwordWarcry,
          whiteKingFlash: imgWhiteIdle,
          ultimate: imgSwordUltimate,
        };
        const activeSheet = sheetMap[sb.action];
        if (activeSheet.complete && activeSheet.naturalWidth > 0) {
          const fc = Math.max(1, Math.round(activeSheet.naturalWidth / activeSheet.naturalHeight));
          const fw = activeSheet.naturalWidth / fc;
          const fh = activeSheet.naturalHeight;
          const rawActionProg = sb.actionTimer / sb.actionDur;
          const curvedProg =
            sb.attackTempo === "delayed"
              ? rawActionProg < 0.25
                ? (rawActionProg / 0.25) * 0.3
                : rawActionProg < 0.66
                  ? 0.3 + ((rawActionProg - 0.25) / 0.41) * 0.06
                  : 0.36 + ((rawActionProg - 0.66) / 0.34) * 0.64
              : rawActionProg;
          const fIdx =
            sb.action === "idle" ||
            sb.action === "walk" ||
            sb.action === "run" ||
            sb.action === "whiteKingFlash"
              ? Math.floor(
                  ((t / (sb.action === "idle" || sb.action === "whiteKingFlash" ? 1.2 : sb.action === "walk" ? 0.96 : 0.56)) % 1) * fc,
                )
              : Math.min(fc - 1, Math.floor(curvedProg * fc));
          const isPureWhiteAction =
            isP2Visual ||
            sb.action === "pureAwaken" ||
            sb.action === "pureDaybreak" ||
            sb.action === "pureEcho" ||
            sb.action === "pureRelease" ||
            sb.action === "pureExcalibur" ||
            sb.action === "pureHeaven" ||
            sb.action === "pureFinale" ||
            sb.action === "pureLow" ||
            sb.action === "pureParry" ||
            sb.action === "purePlunge" ||
            sb.action === "pureRise" ||
            sb.action === "pureThrust";
          const drawSize =
            sb.action === "pureHeaven"
              ? 315
              : sb.action === "pureFinale" || sb.action === "pureRelease"
                ? 270
                : sb.action === "ultimate"
                  ? 215
                  : sb.action === "crimsonRain" || sb.action === "skyThunder"
                    ? 245
                    : isPureWhiteAction
                      ? 230
                      : sb.action === "cleave"
                        ? 205
                        : 185;
          const isHolyThrust = sb.action === "thrust";
          const thrustProg = isHolyThrust ? sb.actionTimer / sb.actionDur : 0;
          const isHolyDashing = isHolyThrust && sb.didStrike && thrustProg < 0.84;

          if (
            !sb.didStrike &&
            (sb.attackTempo === "delayed" || sb.attackTempo === "fast")
          ) {
            // Fast/Slow blade glint tell (crimson-amber hold for delayed, cyan-white flash for fast)
            const glintX = sb.x + sb.facing * 24;
            const glintY = sb.y - 84;
            const glintR =
              sb.attackTempo === "delayed"
                ? 18 + Math.sin(t * 28) * 6
                : 24;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle =
              sb.attackTempo === "delayed"
                ? "rgba(251, 113, 133, 0.92)"
                : "rgba(186, 230, 253, 0.95)";
            ctx.shadowColor =
              sb.attackTempo === "delayed" ? "#fb7185" : "#38bdf8";
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.moveTo(glintX, glintY - glintR);
            ctx.lineTo(glintX + glintR * 0.22, glintY - glintR * 0.22);
            ctx.lineTo(glintX + glintR, glintY);
            ctx.lineTo(glintX + glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX, glintY + glintR);
            ctx.lineTo(glintX - glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX - glintR, glintY);
            ctx.lineTo(glintX - glintR * 0.22, glintY - glintR * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (isHolyThrust) {
            // Full-body golden holy aura behind Kai
            const auraPulse = 0.88 + 0.16 * Math.sin(t * 26);
            const auraR = (isHolyDashing ? 118 : 96) * auraPulse;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const holyAura = ctx.createRadialGradient(
              sb.x,
              sb.y - 72,
              8,
              sb.x,
              sb.y - 72,
              auraR,
            );
            holyAura.addColorStop(0, "rgba(255, 255, 255, 0.72)");
            holyAura.addColorStop(0.32, "rgba(253, 224, 71, 0.58)");
            holyAura.addColorStop(0.68, "rgba(245, 158, 11, 0.28)");
            holyAura.addColorStop(1, "rgba(245, 158, 11, 0)");
            ctx.fillStyle = holyAura;
            ctx.beginPath();
            ctx.arc(sb.x, sb.y - 72, auraR, 0, Math.PI * 2);
            ctx.fill();

            // Golden afterimage silhouettes during holy dash
            if (isHolyDashing) {
              for (let g = 1; g <= 3; g += 1) {
                ctx.save();
                ctx.globalAlpha = 0.42 - g * 0.1;
                ctx.translate(sb.x - sb.facing * (g * 28), sb.y + 18);
                if (sb.facing > 0) ctx.scale(-1, 1);
                ctx.filter = "brightness(2) sepia(1) saturate(4.5)";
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
              }
            }
            ctx.restore();
          }

          if (isPureWhiteAction && !isHolyThrust) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const p2Aura = ctx.createRadialGradient(
              sb.x,
              sb.y - 74,
              10,
              sb.x,
              sb.y - 74,
              112,
            );
            p2Aura.addColorStop(0, "rgba(255, 255, 255, 0.56)");
            p2Aura.addColorStop(0.45, "rgba(224, 242, 254, 0.34)");
            p2Aura.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = p2Aura;
            ctx.beginPath();
            ctx.arc(sb.x, sb.y - 74, 112, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(sb.x, sb.y + 18);
          if (sb.facing > 0) ctx.scale(-1, 1);
          if (sb.action === "dimensionSlash") {
            const dimProg = sb.actionTimer / sb.actionDur;
            if (dimProg >= 0.35 && dimProg < 0.72) {
              // Kai vanishes into purple shatter fragments
              ctx.globalAlpha = 0;
            } else if (dimProg >= 0.2 && dimProg < 0.35) {
              ctx.globalAlpha = Math.max(0, 1 - (dimProg - 0.2) / 0.15);
              ctx.filter = "hue-rotate(240deg) saturate(2) brightness(1.4)";
            } else if (dimProg >= 0.72) {
              ctx.globalAlpha = Math.min(1, (dimProg - 0.72) / 0.18);
            }
          }
          ctx.shadowColor =
            sb.action === "thrust"
              ? "rgba(253, 224, 71, 0.98)"
              : sb.action === "lightning"
                ? "rgba(192, 132, 252, 0.85)"
                : "rgba(56, 189, 248, 0.78)";
          ctx.shadowBlur = isHolyThrust ? 36 : 20;
          if (sb.hitFlash > 0) {
            ctx.filter = "brightness(1.85) contrast(1.1)";
          } else if (isHolyThrust) {
            ctx.filter = "brightness(1.36) saturate(1.35) drop-shadow(0 0 12px rgba(253,224,71,0.9))";
          }
          const summonPointFrame: CanvasImageSource | null =
            sb.action === "summonKnight"
              ? vfxKaiPoint.frames.length > 0
                ? vfxKaiPoint.frames[
                    Math.min(
                      vfxKaiPoint.frames.length - 1,
                      Math.floor(curvedProg * vfxKaiPoint.frames.length),
                    )
                  ]!
                : vfxKaiPoint.img.complete && vfxKaiPoint.img.naturalWidth > 0
                  ? vfxKaiPoint.img
                  : null
              : null;
          const whiteKingWkProg =
            sb.action === "whiteKingFlash" ? sb.actionTimer / sb.actionDur : 0;
          const whiteKingInAction =
            sb.action === "whiteKingFlash" &&
            whiteKingFlashDialogStepRef.current === null;
          const whiteKingIsCoronation =
            sb.action === "whiteKingFlash" &&
            (!whiteKingInAction || whiteKingWkProg < 0.16);
          const whiteKingIsCharging =
            whiteKingInAction &&
            whiteKingWkProg >= 0.3 &&
            whiteKingWkProg < 0.62;
          const whiteKingVfx = whiteKingIsCoronation
            ? vfxWhiteKingCoronation
            : whiteKingIsCharging
              ? vfxWhiteKingCharge
              : vfxWhiteKingCape;
          const whiteKingSpriteFrame: CanvasImageSource | null =
            sb.action === "whiteKingFlash"
              ? whiteKingVfx.frames.length > 0
                ? whiteKingVfx.frames[
                    whiteKingIsCoronation
                      ? whiteKingInAction
                        ? Math.min(
                            whiteKingVfx.frames.length - 1,
                            Math.floor(
                              Math.min(0.999, whiteKingWkProg / 0.16) *
                                whiteKingVfx.frames.length,
                            ),
                          )
                        : 0
                      : whiteKingIsCharging
                        ? Math.min(
                            whiteKingVfx.frames.length - 1,
                            Math.floor(
                              Math.min(0.999, (whiteKingWkProg - 0.3) / 0.18) *
                                whiteKingVfx.frames.length,
                            ),
                          )
                        : Math.floor(((t / 0.62) % 1) * whiteKingVfx.frames.length)
                  ]!
                : whiteKingVfx.img.complete && whiteKingVfx.img.naturalWidth > 0
                  ? whiteKingVfx.img
                  : null
              : null;
          if (whiteKingSpriteFrame) {
            const wkSize = whiteKingIsCharging
              ? 250
              : whiteKingIsCoronation
                ? 265
                : 275;
            ctx.save();
            ctx.shadowColor = "rgba(253, 224, 71, 0.95)";
            ctx.shadowBlur = whiteKingIsCharging || whiteKingIsCoronation ? 32 : 24;
            ctx.drawImage(
              whiteKingSpriteFrame,
              -wkSize / 2,
              -wkSize,
              wkSize,
              wkSize,
            );
            ctx.restore();
          } else if (summonPointFrame) {
            const pointSize = 230;
            ctx.drawImage(
              summonPointFrame,
              -pointSize / 2,
              -pointSize,
              pointSize,
              pointSize,
            );
          } else {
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
          }
          if (
            !sb.didStrike &&
            (sb.attackTempo === "delayed" || sb.attackTempo === "fast")
          ) {
            // Fast/Slow blade glint tell (crimson-amber hold for delayed, cyan-white flash for fast)
            const glintX = sb.x + sb.facing * 24;
            const glintY = sb.y - 84;
            const glintR =
              sb.attackTempo === "delayed"
                ? 18 + Math.sin(t * 28) * 6
                : 24;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle =
              sb.attackTempo === "delayed"
                ? "rgba(251, 113, 133, 0.92)"
                : "rgba(186, 230, 253, 0.95)";
            ctx.shadowColor =
              sb.attackTempo === "delayed" ? "#fb7185" : "#38bdf8";
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.moveTo(glintX, glintY - glintR);
            ctx.lineTo(glintX + glintR * 0.22, glintY - glintR * 0.22);
            ctx.lineTo(glintX + glintR, glintY);
            ctx.lineTo(glintX + glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX, glintY + glintR);
            ctx.lineTo(glintX - glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX - glintR, glintY);
            ctx.lineTo(glintX - glintR * 0.22, glintY - glintR * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (isHolyThrust) {
            // Additive golden radiance pass over Kai's whole body
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = isHolyDashing ? 0.5 : 0.34;
            ctx.filter = "brightness(1.9) sepia(1) saturate(4)";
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
          }
          ctx.restore();

          if (
            !sb.didStrike &&
            (sb.attackTempo === "delayed" || sb.attackTempo === "fast")
          ) {
            // Fast/Slow blade glint tell (crimson-amber hold for delayed, cyan-white flash for fast)
            const glintX = sb.x + sb.facing * 24;
            const glintY = sb.y - 84;
            const glintR =
              sb.attackTempo === "delayed"
                ? 18 + Math.sin(t * 28) * 6
                : 24;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle =
              sb.attackTempo === "delayed"
                ? "rgba(251, 113, 133, 0.92)"
                : "rgba(186, 230, 253, 0.95)";
            ctx.shadowColor =
              sb.attackTempo === "delayed" ? "#fb7185" : "#38bdf8";
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.moveTo(glintX, glintY - glintR);
            ctx.lineTo(glintX + glintR * 0.22, glintY - glintR * 0.22);
            ctx.lineTo(glintX + glintR, glintY);
            ctx.lineTo(glintX + glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX, glintY + glintR);
            ctx.lineTo(glintX - glintR * 0.22, glintY + glintR * 0.22);
            ctx.lineTo(glintX - glintR, glintY);
            ctx.lineTo(glintX - glintR * 0.22, glintY - glintR * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (isHolyThrust) {
            // Overflowing golden motes & light wisps radiating off Kai's body
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const moteCount = isHolyDashing ? 16 : 10;
            for (let m = 0; m < moteCount; m += 1) {
              const seed = m * 1.93;
              const phase = (t * (isHolyDashing ? 3.2 : 2.1) + seed) % 1;
              const mx =
                sb.x +
                Math.sin(t * 7 + seed * 3) * (isHolyDashing ? 48 : 38) -
                (isHolyDashing ? sb.facing * phase * 70 : 0);
              const my = sb.y - 14 - ((phase * 115 + m * 11) % 122);
              const mr = (1 - phase * 0.55) * (m % 3 === 0 ? 4.5 : 2.8);
              ctx.globalAlpha = (1 - phase) * 0.92;
              ctx.fillStyle = m % 2 === 0 ? "#fef08a" : "#ffffff";
              ctx.beginPath();
              ctx.arc(mx, my, mr, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        } else if (
          sb.phase === 2 &&
          imgWhiteIdle.complete &&
          imgWhiteIdle.naturalWidth > 0
        ) {
          const fc = Math.max(1, Math.round(imgWhiteIdle.naturalWidth / imgWhiteIdle.naturalHeight));
          const fw = imgWhiteIdle.naturalWidth / fc;
          const fh = imgWhiteIdle.naturalHeight;
          const fIdx = Math.floor(((t / 1.2) % 1) * fc);
          const drawSize = 230;
          ctx.save();
          ctx.translate(sb.x, sb.y + 18);
          if (sb.facing > 0) ctx.scale(-1, 1);
          ctx.drawImage(imgWhiteIdle, fIdx * fw, 0, fw, fh, -drawSize / 2, -drawSize, drawSize, drawSize);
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
          if (b.kind === "soulOrb") {
            if (imgFxKaiSoulOrb.complete && imgFxKaiSoulOrb.naturalWidth > 0) {
              const drawH = 68;
              const drawW =
                drawH *
                (imgFxKaiSoulOrb.naturalWidth /
                  Math.max(1, imgFxKaiSoulOrb.naturalHeight));
              ctx.save();
              ctx.translate(b.x, b.y);
              if (dir > 0) ctx.scale(-1, 1);
              if (b.vy !== 0) {
                ctx.rotate(-Math.atan2(b.vy, Math.abs(b.vx)));
              }
              ctx.shadowColor = "rgba(52, 211, 153, 0.8)";
              ctx.shadowBlur = 16;
              ctx.drawImage(imgFxKaiSoulOrb, -drawW / 2, -drawH / 2, drawW, drawH);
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
            continue;
          }

          if (sb.phase === 2) {
            // Phase 2 Pure White / Silver-White energy blades & crescents
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.scale(dir, 1);
            if (b.vy !== 0) {
              ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)));
            }
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "rgba(226, 232, 240, 0.95)";
            ctx.shadowBlur = 20;
            if (b.kind === "crescent") {
              const halo = ctx.createRadialGradient(4, 0, 4, -4, 0, 56);
              halo.addColorStop(0, "rgba(255, 255, 255, 0.8)");
              halo.addColorStop(0.5, "rgba(226, 232, 240, 0.45)");
              halo.addColorStop(1, "rgba(226, 232, 240, 0)");
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(0, 0, 56, 0, Math.PI * 2);
              ctx.fill();

              const arcGrad = ctx.createLinearGradient(-22, 0, 32, 0);
              arcGrad.addColorStop(0, "rgba(203, 213, 225, 0.15)");
              arcGrad.addColorStop(0.55, "rgba(241, 245, 249, 0.9)");
              arcGrad.addColorStop(1, "rgba(255, 255, 255, 1)");
              ctx.fillStyle = arcGrad;
              ctx.beginPath();
              ctx.moveTo(-20, -44);
              ctx.quadraticCurveTo(36, 0, -20, 44);
              ctx.quadraticCurveTo(10, 0, -20, -44);
              ctx.closePath();
              ctx.fill();
            } else {
              const beamGrad = ctx.createLinearGradient(-48, 0, 36, 0);
              beamGrad.addColorStop(0, "rgba(226, 232, 240, 0)");
              beamGrad.addColorStop(0.5, "rgba(241, 245, 249, 0.82)");
              beamGrad.addColorStop(1, "rgba(255, 255, 255, 0.98)");
              ctx.fillStyle = beamGrad;
              ctx.beginPath();
              ctx.moveTo(38, 0);
              ctx.quadraticCurveTo(6, -13, -48, 0);
              ctx.quadraticCurveTo(6, 13, 38, 0);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
            continue;
          }

          // Procedural animated Canvas 2D roaring fire VFX for Kai's normal fire projectiles
          const f1 = Math.sin(t * 24 + b.x * 0.05);
          const f2 = Math.cos(t * 31 + b.y * 0.07);
          const pulse = 0.92 + 0.14 * (f1 * 0.5 + 0.5);
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(dir, 1);
          if (b.vy !== 0) {
            ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)));
          }
          ctx.globalCompositeOperation = "lighter";

          const drawFlameTongue = (
            ox: number,
            oy: number,
            len: number,
            radius: number,
            curl: number,
            outerColor: string,
            innerColor: string,
          ) => {
            const grad = ctx.createRadialGradient(ox + radius * 0.2, oy, 1, ox - len * 0.35, oy, len);
            grad.addColorStop(0, innerColor);
            grad.addColorStop(0.45, outerColor);
            grad.addColorStop(1, "rgba(185, 28, 28, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(ox + radius, oy);
            ctx.bezierCurveTo(
              ox + radius * 0.4,
              oy - radius * 1.15,
              ox - len * 0.45,
              oy - radius * 0.75 + curl,
              ox - len,
              oy + curl * 1.4,
            );
            ctx.bezierCurveTo(
              ox - len * 0.45,
              oy + radius * 0.75 + curl,
              ox + radius * 0.4,
              oy + radius * 1.15,
              ox + radius,
              oy,
            );
            ctx.closePath();
            ctx.fill();
          };

          if (b.kind === "crescent") {
            // Blazing arched fire wave (multi-layered flame tongues along an arc)
            const waveHalo = ctx.createRadialGradient(4, 0, 6, -4, 0, 64 * pulse);
            waveHalo.addColorStop(0, "rgba(253, 224, 71, 0.55)");
            waveHalo.addColorStop(0.45, "rgba(249, 115, 22, 0.42)");
            waveHalo.addColorStop(0.8, "rgba(220, 38, 38, 0.2)");
            waveHalo.addColorStop(1, "rgba(185, 28, 28, 0)");
            ctx.fillStyle = waveHalo;
            ctx.beginPath();
            ctx.arc(-4, 0, 64 * pulse, 0, Math.PI * 2);
            ctx.fill();

            const arcNodes = [-30, -15, 0, 15, 30];
            for (let idx = 0; idx < arcNodes.length; idx += 1) {
              const ny = arcNodes[idx]!;
              const nx = 16 - (ny * ny) / 68;
              const localPhase = Math.sin(t * 28 + idx * 1.7 + b.x * 0.03);
              const tLen = (34 + (idx === 2 ? 14 : 6)) + localPhase * 8;
              const tRad = (15 - Math.abs(idx - 2) * 1.8) * pulse;
              drawFlameTongue(
                nx,
                ny,
                tLen,
                tRad,
                localPhase * 7,
                "rgba(239, 68, 68, 0.88)",
                "rgba(251, 146, 60, 0.95)",
              );
              drawFlameTongue(
                nx + 2,
                ny,
                tLen * 0.62,
                tRad * 0.56,
                localPhase * 4,
                "rgba(251, 146, 60, 0.95)",
                "rgba(254, 240, 138, 0.98)",
              );
            }
          } else {
            // "flying": Roaring blazing fireball / flame comet (no sword shape)
            const fireHalo = ctx.createRadialGradient(4, 0, 4, -6, 0, 48 * pulse);
            fireHalo.addColorStop(0, "rgba(254, 240, 138, 0.7)");
            fireHalo.addColorStop(0.4, "rgba(249, 115, 22, 0.48)");
            fireHalo.addColorStop(0.8, "rgba(220, 38, 38, 0.22)");
            fireHalo.addColorStop(1, "rgba(185, 28, 28, 0)");
            ctx.fillStyle = fireHalo;
            ctx.beginPath();
            ctx.arc(-6, 0, 48 * pulse, 0, Math.PI * 2);
            ctx.fill();

            // Outer turbulent crimson-orange flame body
            drawFlameTongue(
              14,
              0,
              64 + f1 * 10,
              21 * pulse,
              f2 * 7,
              "rgba(220, 38, 38, 0.9)",
              "rgba(249, 115, 22, 0.95)",
            );
            // Secondary flickering side flame licks
            drawFlameTongue(
              6,
              -9 + f1 * 2,
              44 + f2 * 7,
              12 * pulse,
              -5 + f1 * 5,
              "rgba(239, 68, 68, 0.85)",
              "rgba(251, 146, 60, 0.9)",
            );
            drawFlameTongue(
              6,
              9 - f1 * 2,
              44 - f2 * 7,
              12 * pulse,
              5 - f1 * 5,
              "rgba(239, 68, 68, 0.85)",
              "rgba(251, 146, 60, 0.9)",
            );
            // Hot golden-amber inner flame core
            drawFlameTongue(
              12,
              0,
              34 + f2 * 5,
              11 * pulse,
              f1 * 3,
              "rgba(251, 191, 36, 0.96)",
              "rgba(254, 249, 195, 0.98)",
            );
          }

          // Dancing trailing fire embers
          for (let s = 0; s < 4; s += 1) {
            const sx = -18 - s * 11 - ((t * 95 + s * 17) % 18);
            const sy = Math.sin(t * 20 + s * 2.1 + b.x * 0.05) * (10 + s * 3);
            const sr = Math.max(1.5, 4.2 - s * 0.7);
            ctx.fillStyle = s % 2 === 0 ? "rgba(253, 224, 71, 0.9)" : "rgba(249, 115, 22, 0.85)";
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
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

      // King Earthworm Hymn: Dialogue -> Space-Warp Domain Replacement (Gilded Opera Hall)
      const kingHymnWorm = enemies.find(
        (e) => e.alive && e.kind === "goldenWorm" && e.bossAction === "king_hymn",
      );
      if (kingHymnWorm) {
        const khProg =
          kingHymnWorm.bossActionTimer / Math.max(0.1, kingHymnWorm.bossActionDuration);
        const isKhDialog = kingHymnDialogStepRef.current !== null;
        const midY = LOGICAL_H * 0.5;
        if (isKhDialog) {
          ctx.save();
          ctx.fillStyle = "rgba(8, 10, 18, 0.45)";
          ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);
          ctx.restore();
        } else if (
          imgGoldenOperaBg.complete &&
          imgGoldenOperaBg.naturalWidth > 0
        ) {
          const fadeOutAlpha =
            khProg < 0.86 ? 1 : Math.max(0, 1 - (khProg - 0.86) / 0.14);
          if (khProg < 0.14) {
            const warpP = khProg / 0.14;
            const warpAmp = (1 - warpP) * 85;
            const slices = 16;
            const sliceH = LOGICAL_H / slices;
            const srcSliceH = imgGoldenOperaBg.naturalHeight / slices;
            ctx.save();
            ctx.globalAlpha = Math.min(1, warpP * 1.35);
            for (let si = 0; si < slices; si += 1) {
              const shiftX = Math.sin(si * 0.9 + khProg * 42) * warpAmp;
              const scaleY =
                1 + Math.cos(si * 0.7 + khProg * 30) * (1 - warpP) * 0.18;
              ctx.drawImage(
                imgGoldenOperaBg,
                0,
                si * srcSliceH,
                imgGoldenOperaBg.naturalWidth,
                srcSliceH,
                cameraX + shiftX,
                si * sliceH - (sliceH * (scaleY - 1)) / 2,
                LOGICAL_W,
                sliceH * scaleY + 1,
              );
            }
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = `rgba(253, 224, 71, ${(0.75 * (1 - warpP)).toFixed(2)})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.ellipse(
              cameraX + LOGICAL_W * 0.5,
              midY,
              120 + warpP * 560,
              70 + warpP * 340,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
            ctx.restore();
          } else if (fadeOutAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha = fadeOutAlpha;
            ctx.drawImage(imgGoldenOperaBg, cameraX, 0, LOGICAL_W, LOGICAL_H);
            ctx.restore();
          }

          // Render Golden Worm Choir standing side-by-side across the ground (no conductor, ground-only)
          if (!isKhDialog && fadeOutAlpha > 0.02) {
            const choirOffsets = [135, 215, 295, 375, 455, 535, 615];
            const choirSheetPool = [4, 1, 2, 3];
            const choirSlots = choirOffsets.flatMap((off, idx) => [
              {
                x: kingHymnWorm.x - off,
                y: kingHymnWorm.baseY,
                sheetIdx: choirSheetPool[idx % choirSheetPool.length]!,
                size: 102,
                faceDir: 1 as const,
              },
              {
                x: kingHymnWorm.x + off,
                y: kingHymnWorm.baseY,
                sheetIdx: choirSheetPool[(idx + 2) % choirSheetPool.length]!,
                size: 102,
                faceDir: -1 as const,
              },
            ]);
            for (let ci = 0; ci < choirSlots.length; ci += 1) {
              const slot = choirSlots[ci]!;
              const cSheet = imgGoldenChoirs[slot.sheetIdx];
              if (!cSheet || !cSheet.complete || cSheet.naturalWidth < 360 * 9) continue;
              const cFrame = Math.floor(((t * 1.15 + ci * 0.13) % 1) * 9);
              const cfw = cSheet.naturalWidth / 9;
              const cfh = cSheet.naturalHeight;
              ctx.save();
              ctx.globalAlpha = fadeOutAlpha * 0.82;
              ctx.translate(slot.x, slot.y);
              ctx.scale(slot.faceDir, 1);
              ctx.shadowColor = "rgba(251, 191, 36, 0.45)";
              ctx.shadowBlur = 10;
              ctx.drawImage(
                cSheet,
                cFrame * cfw,
                0,
                cfw,
                cfh,
                -slot.size * 0.5,
                -slot.size + 6,
                slot.size,
                slot.size,
              );
              // Small golden singing halo & gentle sound ripple per choir member
              const haloPulse = 0.5 + 0.5 * Math.sin(t * 4.5 + ci * 0.9);
              ctx.globalCompositeOperation = "lighter";
              ctx.strokeStyle = `rgba(254, 240, 138, ${(0.42 + haloPulse * 0.28).toFixed(2)})`;
              ctx.shadowColor = "#fde047";
              ctx.shadowBlur = 8;
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.ellipse(0, -slot.size + 10, 18 + haloPulse * 3, 5, 0, 0, Math.PI * 2);
              ctx.stroke();

              const rippleR = 26 + ((t * 0.8 + ci * 0.21) % 1) * 24;
              const rippleAlpha = (1 - ((t * 0.8 + ci * 0.21) % 1)) * 0.35;
              ctx.strokeStyle = `rgba(253, 224, 71, ${rippleAlpha.toFixed(2)})`;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(0, -slot.size * 0.48, rippleR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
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
                            : en.bossAction === "form_muscle"
                              ? imgGoldenMuscle
                              : en.bossAction === "form_disco"
                                ? imgGoldenDisco
                                : en.bossAction === "form_angel"
                                  ? imgGoldenAngel
                                  : en.bossAction === "form_magical"
                                    ? imgGoldenMagical
                                    : en.bossAction === "form_samurai"
                                      ? imgGoldenSamurai
                                      : en.bossAction === "form_chef"
                                        ? imgGoldenChef
                                        : en.bossAction === "form_knight"
                                          ? imgGoldenKnight
                                          : en.bossAction === "king_hymn"
                                            ? imgGoldenKing
                                            : en.bossAction === "defeat"
                                              ? imgGoldenDefeat
                                              : imgGoldenIdle;

          const frameCount = 12;
          const headProg =
            en.bossAction === "idle" || en.bossAction === "tailwhip"
              ? (t * 0.95) % 1
              : en.bossAction === "intro_roar"
                ? (en.bossActionTimer * 0.9) % 1
                : en.bossAction === "whirlwind" || en.bossAction === "form_disco"
                  ? (en.bossActionTimer * 1.9) % 1
                  : en.bossAction === "form_muscle" ||
                      en.bossAction === "form_angel" ||
                      en.bossAction === "form_magical" ||
                      en.bossAction === "form_samurai" ||
                      en.bossAction === "form_chef" ||
                      en.bossAction === "form_knight"
                    ? (en.bossActionTimer * 1.15) % 1
                    : en.bossAction === "king_hymn"
                      ? (en.bossActionTimer * 1.35) % 1
                      : Math.min(0.999, en.bossActionTimer / Math.max(0.1, en.bossActionDuration));
          const headFrameIdx = Math.floor(headProg * frameCount);
          const bossScale =
            en.bossAction === "intro_roar" || en.bossAction === "king_hymn"
              ? 1.26
              : en.bossAction === "form_muscle"
                ? 1.78
                : 1;

          // Custom Canvas Form Aura & Telegraph VFX per form
          if (en.bossAction === "form_disco") {
            const dProg = en.bossActionTimer / Math.max(0.1, en.bossActionDuration);
            const dimAlpha =
              dProg < 0.12
                ? (dProg / 0.12) * 0.68
                : dProg > 0.88
                  ? Math.max(0, ((1 - dProg) / 0.12) * 0.68)
                  : 0.68;
            ctx.save();
            ctx.fillStyle = `rgba(4, 6, 18, ${dimAlpha.toFixed(3)})`;
            ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);
            ctx.restore();

            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const baseHue = (t * 150) % 360;
            const pulseR = 135 + Math.sin(t * 7) * 18;
            const rainbowGrad = ctx.createRadialGradient(
              en.x,
              en.y - 76,
              14,
              en.x,
              en.y - 76,
              pulseR,
            );
            rainbowGrad.addColorStop(0, `hsla(${baseHue}, 100%, 75%, 0.42)`);
            rainbowGrad.addColorStop(0.25, `hsla(${(baseHue + 55) % 360}, 95%, 65%, 0.34)`);
            rainbowGrad.addColorStop(0.5, `hsla(${(baseHue + 120) % 360}, 95%, 60%, 0.26)`);
            rainbowGrad.addColorStop(0.75, `hsla(${(baseHue + 200) % 360}, 95%, 62%, 0.16)`);
            rainbowGrad.addColorStop(1, `hsla(${(baseHue + 280) % 360}, 95%, 60%, 0)`);
            ctx.fillStyle = rainbowGrad;
            ctx.beginPath();
            ctx.arc(en.x, en.y - 76, pulseR, 0, Math.PI * 2);
            ctx.fill();

            for (let ring = 0; ring < 3; ring += 1) {
              const rHue = (baseHue + ring * 95) % 360;
              const rRadius = 72 + ring * 26 + Math.sin(t * 6 + ring) * 6;
              ctx.strokeStyle = `hsla(${rHue}, 95%, 70%, 0.42)`;
              ctx.shadowColor = `hsl(${rHue}, 95%, 68%)`;
              ctx.shadowBlur = 16;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(en.x, en.y - 76, rRadius, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          } else if (en.bossAction === "form_angel") {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "#c084fc";
            ctx.shadowBlur = 18;
            ctx.strokeStyle = "#fde047";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(en.x, en.y - 165, 34, 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (en.bossAction === "form_knight") {
            const actProg = en.bossActionTimer / Math.max(0.1, en.bossActionDuration);
            const phaseIdx = actProg < 0.42 ? 0 : actProg < 0.7 ? 1 : 2;
            const baseDir = en.bossTailX2 === -1 ? -1 : 1;
            const dashDir = actProg < 0.15 ? en.facing : phaseIdx % 2 === 0 ? baseDir : -baseDir;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.translate(en.x, en.y - 66);
            ctx.scale(dashDir, 1);

            // Sleek golden lance-wind cone ahead of the knight
            const coneGrad = ctx.createLinearGradient(-40, 0, 125, 0);
            coneGrad.addColorStop(0, "rgba(253, 224, 71, 0)");
            coneGrad.addColorStop(0.55, "rgba(253, 224, 71, 0.32)");
            coneGrad.addColorStop(1, "rgba(255, 255, 255, 0.72)");
            ctx.fillStyle = coneGrad;
            ctx.beginPath();
            ctx.moveTo(125, 0);
            ctx.quadraticCurveTo(22, -46, -52, -32);
            ctx.lineTo(-28, 0);
            ctx.lineTo(-52, 32);
            ctx.quadraticCurveTo(22, 46, 125, 0);
            ctx.closePath();
            ctx.fill();

            // Dynamic speed-streamlines trailing behind
            for (let s = 0; s < 5; s += 1) {
              const sy = -42 + s * 21;
              const len = 75 + ((Math.sin(t * 24 + s * 1.7) + 1) * 0.5) * 75;
              ctx.strokeStyle = s % 2 === 0 ? "rgba(255, 255, 255, 0.75)" : "rgba(253, 224, 71, 0.6)";
              ctx.lineWidth = s === 2 ? 3.2 : 1.8;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(45 - Math.abs(sy) * 0.6, sy);
              ctx.lineTo(45 - Math.abs(sy) * 0.6 - len, sy);
              ctx.stroke();
            }
            ctx.restore();
          } else if (en.bossAction === "form_muscle") {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            for (let mr = 0; mr < 3; mr += 1) {
              const rPhase = ((t * 1.9 + mr * 0.33) % 1);
              const rad = 80 + rPhase * 360;
              ctx.globalAlpha = (1 - rPhase) * 0.55;
              ctx.strokeStyle = mr === 0 ? "#ffffff" : "#fbbf24";
              ctx.shadowColor = "#f59e0b";
              ctx.shadowBlur = 16;
              ctx.lineWidth = 4 * (1 - rPhase) + 1.5;
              ctx.beginPath();
              ctx.arc(en.x, en.y - 68, rad, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          } else if (en.bossAction === "king_hymn") {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            // Sacred cathedral light pillars
            for (const offset of [-210, 0, 210]) {
              const w = offset === 0 ? 140 : 75;
              const pillarGrad = ctx.createLinearGradient(
                en.x + offset - w,
                0,
                en.x + offset + w,
                0,
              );
              pillarGrad.addColorStop(0, "rgba(253, 224, 71, 0)");
              pillarGrad.addColorStop(0.5, offset === 0 ? "rgba(255, 255, 255, 0.48)" : "rgba(254, 240, 138, 0.28)");
              pillarGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
              ctx.fillStyle = pillarGrad;
              ctx.fillRect(en.x + offset - w, 0, w * 2, en.baseY + 12);
            }
            // Rotating sacred golden halo & 8-point star behind King Worm
            ctx.translate(en.x, en.y - 84);
            ctx.rotate(t * 0.45);
            ctx.strokeStyle = "rgba(254, 240, 138, 0.72)";
            ctx.shadowColor = "#fde047";
            ctx.shadowBlur = 24;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(0, 0, 128, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 102, 0, Math.PI * 2);
            ctx.stroke();
            for (let ray = 0; ray < 8; ray += 1) {
              const a = (ray / 8) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * 92, Math.sin(a) * 92);
              ctx.lineTo(Math.cos(a) * 148, Math.sin(a) * 148);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Samurai Worm Sakura Slash VFX (all 5 Samurai Worms)
          if (en.bossAction === "form_samurai") {
            const actProg = en.bossActionTimer / Math.max(0.1, en.bossActionDuration);
            const slashStart = [0.24, 0.52, 0.8].find(
              (s) => actProg >= s && actProg <= s + 0.16,
            );
            const samuraiList: Array<{ x: number; facing: 1 | -1; isClone: boolean }> = [
              { x: en.x, facing: en.facing, isClone: false },
              ...(en.bossSamuraiClones ?? []).map((c) => ({
                x: c.x,
                facing: c.facing,
                isClone: true,
              })),
            ];
            for (const sm of samuraiList) {
              if (
                sm.isClone &&
                imgGoldenSamurai.complete &&
                imgGoldenSamurai.naturalWidth >= 352 * 12
              ) {
                const cfw = imgGoldenSamurai.naturalWidth / 12;
                const cfh = imgGoldenSamurai.naturalHeight;
                const cFrame = Math.min(11, Math.floor(((en.bossActionTimer * 1.15) % 1) * 12));
                ctx.save();
                ctx.translate(sm.x, en.y);
                ctx.scale(sm.facing * bossScale, bossScale);
                ctx.globalAlpha = 0.92;
                ctx.shadowColor = "#f472b6";
                ctx.shadowBlur = 18;
                ctx.drawImage(
                  imgGoldenSamurai,
                  cFrame * cfw,
                  0,
                  cfw,
                  cfh,
                  -94,
                  -176,
                  188,
                  188,
                );
                ctx.restore();
              }
              if (
                slashStart !== undefined &&
                imgSakuraSlash.complete &&
                imgSakuraSlash.naturalWidth >= 400 * 8
              ) {
                const sProg = (actProg - slashStart) / 0.16;
                const sFrame = Math.min(7, Math.floor(sProg * 8));
                const sfw = imgSakuraSlash.naturalWidth / 8;
                const sfh = imgSakuraSlash.naturalHeight;
                ctx.save();
                ctx.translate(sm.x + sm.facing * 56, en.y - 68);
                ctx.scale(sm.facing, 1);
                ctx.shadowColor = "#f472b6";
                ctx.shadowBlur = 18;
                ctx.drawImage(
                  imgSakuraSlash,
                  sFrame * sfw,
                  0,
                  sfw,
                  sfh,
                  -115,
                  -115,
                  230,
                  230,
                );
                ctx.restore();
              }
            }
          }

          // Telegraph & detonation on ground + all 3 arena platforms during "form_magical"!
          if (en.bossAction === "form_magical") {
            const actProg = en.bossActionTimer / Math.max(0.1, en.bossActionDuration);
            const pinkFade =
              actProg < 0.1
                ? actProg / 0.1
                : actProg > 0.9
                  ? Math.max(0, (1 - actProg) / 0.1)
                  : 1;
            ctx.save();
            ctx.fillStyle = `rgba(244, 114, 182, ${(0.34 * pinkFade).toFixed(3)})`;
            ctx.fillRect(cameraX - 40, -40, LOGICAL_W + 80, LOGICAL_H + 80);
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = `rgba(249, 168, 212, ${(0.78 * pinkFade).toFixed(2)})`;
            ctx.shadowColor = "#f472b6";
            ctx.shadowBlur = 20;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(en.x, en.y - 72, 92 + Math.sin(t * 7) * 6, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            const targetX = en.bossMagicTargetX ?? en.x;
            const magicSpots = [
              { x: targetX, y: en.baseY, rx: 112, label: "✨ 星願法陣聚能中！" },
              ...cfg.platforms.map((plat) => ({
                x: plat.x + plat.w * 0.5,
                y: plat.y,
                rx: Math.max(85, plat.w * 0.48),
                label: "✨ 平台法陣！",
              })),
            ];
            ctx.save();
            for (const spot of magicSpots) {
              if (actProg < 0.66) {
                const pulse = 0.55 + Math.sin(t * 24) * 0.35;
                ctx.fillStyle = `rgba(244, 114, 182, ${0.28 * pulse})`;
                ctx.strokeStyle = "#fde047";
                ctx.lineWidth = 2.8;
                ctx.beginPath();
                ctx.ellipse(spot.x, spot.y + 2, spot.rx, 22, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.font = 'bold 12px "Noto Serif TC", serif';
                ctx.textAlign = "center";
                ctx.fillStyle = "#fef08a";
                ctx.fillText(spot.label, spot.x, spot.y - 28);
              } else {
                const pillarAlpha = Math.max(0, 1 - (actProg - 0.66) / 0.34);
                const halfW = spot.rx * 0.68;
                const mg = ctx.createLinearGradient(spot.x - halfW, 0, spot.x + halfW, 0);
                mg.addColorStop(0, "rgba(244, 114, 182, 0)");
                mg.addColorStop(0.5, `rgba(253, 224, 71, ${0.58 * pillarAlpha})`);
                mg.addColorStop(1, "rgba(244, 114, 182, 0)");
                ctx.fillStyle = mg;
                ctx.fillRect(spot.x - halfW, 0, halfW * 2, spot.y + 10);
              }
            }
            ctx.restore();
          }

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
            const spriteFlip = en.bossAction === "form_samurai" ? en.facing : -en.facing;
            ctx.scale(spriteFlip * bossScale, bossScale);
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
      const doubleJumpSprite =
        imgDoubleJump && imgDoubleJump.complete && imgDoubleJump.naturalWidth > 0
          ? imgDoubleJump
          : jumpSprite;
      const crouchSprite =
        imgCrouch.complete && imgCrouch.naturalWidth > 0 ? imgCrouch : null;
      const attackSprite =
        imgAttack.complete && imgAttack.naturalWidth > 0 ? imgAttack : idleSprite;
      const knockdownSprite =
        knockdownCutout ??
        (imgKnockdown.complete && imgKnockdown.naturalWidth > 0
          ? imgKnockdown
          : idleSprite);

      const walkSw =
        walkSprite instanceof HTMLCanvasElement
          ? walkSprite.width
          : walkSprite?.naturalWidth ?? 0;
      const walkSh =
        walkSprite instanceof HTMLCanvasElement
          ? walkSprite.height
          : walkSprite?.naturalHeight ?? 0;
      const walkIsSheet = walkSw > walkSh * 1.4;

      const isKnockedDown = player.knockdownTimer > 0;
      const isDashing = player.dashTimer > 0 && !isKnockedDown;
      const isAttacking = player.attackAnimTimer > 0 && !isKnockedDown;
      const isRunning = player.grounded && Math.abs(player.vx) > 28 && !isKnockedDown;
      player.crouchBlend += ((player.crouching ? 1 : 0) - player.crouchBlend) * Math.min(1, rawDt * 18);
      const renderFacing = isAttacking ? player.attackFacing : isDashing ? player.dashDir : player.facing;
      const activeAttackGif = isAttacking
        ? player.attackStyle === "uppercut"
          ? gifPlayerAtkUppercut
          : player.attackStyle === "thrust"
            ? gifPlayerAtkThrust
            : gifPlayerAtkSpin
        : null;
      const atkProg = isAttacking
        ? Math.max(0, Math.min(1, (0.34 - player.attackAnimTimer) / 0.34))
        : 0;
      let atkGifFrame: ImageBitmap | null = null;
      if (activeAttackGif && activeAttackGif.frames.length > 0) {
        const totalMs = Math.max(100, activeAttackGif.totalDurationMs);
        const targetMs = atkProg * totalMs;
        let acc = 0;
        for (let fi = 0; fi < activeAttackGif.frames.length; fi += 1) {
          acc += activeAttackGif.durationsMs[fi] ?? 100;
          if (targetMs <= acc) {
            atkGifFrame = activeAttackGif.frames[fi] ?? null;
            break;
          }
        }
        if (!atkGifFrame) {
          atkGifFrame =
            activeAttackGif.frames[activeAttackGif.frames.length - 1] ?? null;
        }
      }
      const isUsingAtkGif = Boolean(atkGifFrame);
      const isIdleState =
        !isKnockedDown &&
        !isAttacking &&
        !isDashing &&
        player.grounded &&
        !(player.crouching && crouchSprite) &&
        !isRunning;
      let idleGifFrame: ImageBitmap | null = null;
      if (isIdleState && gifPlayerIdle.frames.length > 0) {
        const totalMs = Math.max(100, gifPlayerIdle.totalDurationMs);
        const targetMs = (t * 1000) % totalMs;
        let acc = 0;
        for (let fi = 0; fi < gifPlayerIdle.frames.length; fi += 1) {
          acc += gifPlayerIdle.durationsMs[fi] ?? 100;
          if (targetMs <= acc) {
            idleGifFrame = gifPlayerIdle.frames[fi] ?? null;
            break;
          }
        }
        if (!idleGifFrame) {
          idleGifFrame =
            gifPlayerIdle.frames[gifPlayerIdle.frames.length - 1] ?? null;
        }
      }
      const isUsingIdleGif = Boolean(!isUsingAtkGif && idleGifFrame);
      const activePlayerSprite: CanvasImageSource | null = isKnockedDown
        ? knockdownSprite
        : isAttacking
          ? atkGifFrame ?? attackSprite
          : isDashing
            ? walkSprite
            : !player.grounded
              ? player.airJumpsLeft <= 0
                ? doubleJumpSprite
                : jumpSprite
              : player.crouching && crouchSprite
                ? crouchSprite
                : isRunning && (walkIsSheet || Math.sin(player.walkPhase) >= 0)
                  ? walkSprite
                  : idleGifFrame ?? idleSprite;
      const usingRealCrouch = Boolean(crouchSprite && activePlayerSprite === crouchSprite);

      for (const g of ghosts) {
        const ghostSprite = attackSprite ?? walkSprite;
        if (!ghostSprite) continue;
        const sw =
          ghostSprite instanceof HTMLCanvasElement
            ? ghostSprite.width
            : ghostSprite.naturalWidth;
        const sh =
          ghostSprite instanceof HTMLCanvasElement
            ? ghostSprite.height
            : ghostSprite.naturalHeight;
        const isGhostSheet = sw > sh * 1.4;
        const srcW = isGhostSheet ? sw / 4 : sw;
        const drawH = 88;
        const drawW = drawH * (srcW / Math.max(1, sh));
        ctx.save();
        ctx.globalAlpha = (g.life / 0.18) * 0.45;
        ctx.translate(g.x, g.y + 2);
        ctx.scale(g.facing * 1.12, 0.9);
        ctx.rotate(0.2);
        ctx.filter = "brightness(1.6) sepia(0.8) hue-rotate(-10deg)";
        ctx.drawImage(ghostSprite, 0, 0, srcW, sh, -drawW / 2, -drawH, drawW, drawH);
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
            24 * shadowScale * (1 + player.crouchBlend * 0.18),
            7 * shadowScale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          const crouchAmt = usingRealCrouch ? 0 : player.crouchBlend;
          const bounce =
            isRunning && !isAttacking && !isDashing
              ? Math.abs(Math.sin(player.walkPhase)) * (crouchAmt > 0.3 ? 3.2 : 6.5)
              : 0;
          const runLean =
            isRunning && !isAttacking && !isDashing
              ? 0.085 + Math.sin(player.walkPhase * 2) * 0.025
              : 0;
          const airStretchX =
            !player.grounded && !isAttacking && !isDashing
              ? player.vy < -40
                ? -0.07
                : player.vy > 60
                  ? 0.05
                  : 0
              : 0;
          const airStretchY =
            !player.grounded && !isAttacking && !isDashing
              ? player.vy < -40
                ? 0.1
                : player.vy > 60
                  ? -0.05
                  : 0
              : 0;
          const airTilt =
            !player.grounded && !isAttacking && !isDashing
              ? Math.max(-0.18, Math.min(0.2, player.vy * 0.00026))
              : 0;
          const breath =
            !isRunning && player.grounded && !isAttacking && !isDashing
              ? Math.sin(t * 2.8) * 0.024
              : 0;
          const strideScale =
            isRunning && !isAttacking && !isDashing
              ? Math.sin(player.walkPhase * 2) * 0.04
              : 0;

          let sx =
            1 -
            breath * 0.65 +
            player.landSquash -
            player.jumpStretch * 0.65 +
            strideScale * 0.4 +
            airStretchX +
            crouchAmt * 0.16;
          let sy =
            1 +
            breath -
            player.landSquash * 0.85 +
            player.jumpStretch -
            strideScale * 0.4 +
            airStretchY -
            crouchAmt * 0.33;
          let rot = runLean + airTilt + crouchAmt * 0.12;
          let lungeShift = 0;
          let attackLift = 0;

          if (isDashing) {
            sx = 1.16;
            sy = 0.88;
            rot = 0.24;
            lungeShift = renderFacing * 8;
          }

          if (isAttacking) {
            if (player.comboStep === 2) {
              lungeShift = renderFacing * 22;
              rot = 0.16;
              sx = 1.09 * (1 + crouchAmt * 0.1);
              sy = 0.93 * (1 - crouchAmt * 0.25);
            } else if (player.comboStep === 1) {
              lungeShift = renderFacing * 15;
              rot = -0.1;
              attackLift = crouchAmt > 0.3 ? 2 : 6;
            } else {
              lungeShift = renderFacing * 12;
              rot = 0.08;
            }
          }

          if (activePlayerSprite) {
            const sw =
              activePlayerSprite instanceof HTMLImageElement
                ? activePlayerSprite.naturalWidth
                : Number((activePlayerSprite as { width?: number }).width || 1);
            const sh =
              activePlayerSprite instanceof HTMLImageElement
                ? activePlayerSprite.naturalHeight
                : Number((activePlayerSprite as { height?: number }).height || 1);
            const isSheet = !isUsingAtkGif && !isUsingIdleGif && sw > sh * 1.4;
            const frameCount = isSheet ? 4 : 1;
            const frameW = sw / frameCount;
            const frameIdx = isSheet
              ? isDashing
                ? 0
                : ((Math.floor(player.walkPhase / 1.45) % frameCount) + frameCount) % frameCount
              : 0;
            const isUsingDoubleJump = Boolean(
              doubleJumpSprite && activePlayerSprite === doubleJumpSprite,
            );
            const drawH = isKnockedDown
              ? 80
              : isUsingAtkGif
                ? 128
                : isUsingIdleGif
                  ? 114
                  : usingRealCrouch
                    ? 88
                    : isUsingDoubleJump
                      ? 113
                      : isAttacking
                        ? 106
                        : playerGender === "girl"
                          ? 106
                          : 108;
            const drawW = drawH * (frameW / Math.max(1, sh));
            ctx.translate(
              player.x + lungeShift,
              player.y + (isUsingAtkGif ? 10 : isUsingIdleGif ? 4 : 2) - bounce - attackLift,
            );
            ctx.scale(renderFacing * sx, sy);
            if (!isKnockedDown && !isUsingAtkGif && !isUsingIdleGif && rot !== 0) {
              ctx.rotate(rot);
            }
            if (isDashing) {
              ctx.save();
              ctx.strokeStyle =
                playerGender === "girl"
                  ? "rgba(251, 113, 133, 0.72)"
                  : "rgba(253, 224, 71, 0.72)";
              ctx.lineWidth = 2.4;
              ctx.lineCap = "round";
              for (let slIdx = 0; slIdx < 3; slIdx += 1) {
                const ly = -drawH * (0.28 + slIdx * 0.24);
                ctx.beginPath();
                ctx.moveTo(-drawW * 0.42, ly);
                ctx.lineTo(-drawW * 0.95 - slIdx * 10, ly);
                ctx.stroke();
              }
              ctx.restore();
            }
            ctx.imageSmoothingEnabled = false;
            ctx.shadowColor = isAttacking
              ? "rgba(253, 224, 71, 0.65)"
              : isDashing
                ? "rgba(186, 230, 253, 0.75)"
                : "rgba(251, 191, 36, 0.45)";
            ctx.shadowBlur = isAttacking || isDashing ? 18 : 12;
            ctx.drawImage(
              activePlayerSprite,
              frameIdx * frameW,
              0,
              frameW,
              sh,
              -drawW / 2,
              -drawH,
              drawW,
              drawH,
            );
          }
          ctx.restore();
        }
      }

      for (let i = doubleJumpJets.length - 1; i >= 0; i -= 1) {
        const dj = doubleJumpJets[i];
        if (!dj) continue;
        dj.timer -= dt;
        if (dj.timer <= 0) doubleJumpJets.splice(i, 1);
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

      // Double-Jump Air-Jet Propulsion Burst
      for (const dj of doubleJumpJets) {
        const p = Math.max(0, dj.timer / dj.maxTimer);
        const expand = 1 - p;
        if (gifDoubleJumpJet.frames.length > 0) {
          const totalMs = Math.max(100, gifDoubleJumpJet.totalDurationMs);
          const targetMs = expand * totalMs;
          let acc = 0;
          let djFrame: ImageBitmap | null = null;
          for (let fi = 0; fi < gifDoubleJumpJet.frames.length; fi += 1) {
            acc += gifDoubleJumpJet.durationsMs[fi] ?? 100;
            if (targetMs <= acc) {
              djFrame = gifDoubleJumpJet.frames[fi] ?? null;
              break;
            }
          }
          if (!djFrame) {
            djFrame = gifDoubleJumpJet.frames[gifDoubleJumpJet.frames.length - 1] ?? null;
          }
          if (djFrame) {
            const dh = 98;
            const dw = dh * (djFrame.width / Math.max(1, djFrame.height));
            ctx.save();
            ctx.globalAlpha = Math.min(1, p * 1.4);
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(djFrame, dj.x - dw / 2, dj.y - 12, dw, dh);
            ctx.restore();
            continue;
          }
        }
        const accent = isGirl ? "#fb7185" : "#fde047";
        ctx.save();
        ctx.globalAlpha = p;
        ctx.strokeStyle = "#ffffff";
        ctx.shadowColor = accent;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3 * p + 1;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 8, 16 + expand * 38, 6 + expand * 12, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2 * p;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 18, 10 + expand * 24, 4 + expand * 8, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineCap = "round";
        for (const [idx, ox] of [-14, -5, 5, 14].entries()) {
          ctx.strokeStyle = idx === 1 || idx === 2 ? "#ffffff" : accent;
          ctx.lineWidth = idx === 1 || idx === 2 ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(dj.x + ox * 0.6, dj.y + 2);
          ctx.lineTo(dj.x + ox * (1.2 + expand * 0.8), dj.y + 18 + expand * 34);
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
        } else if (eb.kind === "discoOrb") {
          const hue = ((t * 240 + eb.x * 0.5) % 360 + 360) % 360;
          ctx.fillStyle = `hsl(${hue}, 95%, 65%)`;
          ctx.shadowColor = `hsl(${hue}, 95%, 70%)`;
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (eb.kind === "angelFeather") {
          ctx.rotate(Math.atan2(eb.vy, eb.vx));
          ctx.fillStyle = "#e9d5ff";
          ctx.strokeStyle = "#a855f7";
          ctx.shadowColor = "#c084fc";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.quadraticCurveTo(0, -9, -20, 0);
          ctx.quadraticCurveTo(0, 9, 22, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (eb.kind === "magicStar") {
          ctx.rotate(t * 7);
          ctx.fillStyle = "#f472b6";
          ctx.strokeStyle = "#fef08a";
          ctx.shadowColor = "#f472b6";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let p = 0; p < 10; p += 1) {
            const rad = p % 2 === 0 ? 15 : 6;
            const a = (p * Math.PI) / 5;
            if (p === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (eb.kind === "samuraiWave") {
          const dir = eb.vx >= 0 ? 1 : -1;
          ctx.scale(dir, 1);
          if (
            imgSakuraWave.complete &&
            imgSakuraWave.naturalWidth >= 400 * 8
          ) {
            const wFrame = Math.floor(((t * 2.2) % 1) * 8);
            const wfw = imgSakuraWave.naturalWidth / 8;
            const wfh = imgSakuraWave.naturalHeight;
            ctx.shadowColor = "#f472b6";
            ctx.shadowBlur = 18;
            ctx.drawImage(
              imgSakuraWave,
              wFrame * wfw,
              0,
              wfw,
              wfh,
              -72,
              -72,
              144,
              144,
            );
          } else {
            ctx.fillStyle = "#fef08a";
            ctx.strokeStyle = "#ffffff";
            ctx.shadowColor = "#fde047";
            ctx.shadowBlur = 20;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-14, -42);
            ctx.quadraticCurveTo(32, 0, -14, 42);
            ctx.quadraticCurveTo(8, 0, -14, -42);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        } else if (eb.kind === "chefFlame") {
          const foodImg = imgChefFoods[(eb.variant ?? 0) % imgChefFoods.length];
          if (foodImg && foodImg.complete && foodImg.naturalWidth > 0) {
            ctx.rotate(t * 6.5 + (eb.variant ?? 0) * 1.3);
            ctx.shadowColor = "#fb923c";
            ctx.shadowBlur = 14;
            const aspect = foodImg.naturalWidth / Math.max(1, foodImg.naturalHeight);
            const drawH = 54;
            const drawW = drawH * aspect;
            ctx.drawImage(foodImg, -drawW / 2, -drawH / 2, drawW, drawH);
          } else {
            const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
            fg.addColorStop(0, "#ffffff");
            fg.addColorStop(0.32, "#fde047");
            fg.addColorStop(0.68, "#f97316");
            fg.addColorStop(1, "rgba(220, 38, 38, 0)");
            ctx.fillStyle = fg;
            ctx.shadowColor = "#fb923c";
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.arc(0, 0, 24, 0, Math.PI * 2);
            ctx.fill();
          }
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

      for (const kr of kingHymnRings) {
        if (kr.delay > 0) continue;
        const alpha = Math.max(0.15, 1 - kr.r / kr.maxR);
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = "#fde047";
        ctx.shadowColor = "#facc15";
        ctx.shadowBlur = 24;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(kr.x, kr.y, kr.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(kr.x, kr.y, Math.max(4, kr.r - 4), 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = 'bold 20px "Noto Serif TC", serif';
        ctx.fillStyle = "#fef08a";
        ctx.textAlign = "center";
        for (let m = 0; m < 8; m += 1) {
          const ang = (m / 8) * Math.PI * 2 + kr.r * 0.004;
          const mx = kr.x + Math.cos(ang) * kr.r;
          const my = kr.y + Math.sin(ang) * kr.r;
          ctx.fillText(m % 2 === 0 ? "♪" : "♫", mx, my);
        }
        ctx.restore();
      }

      for (const lb of wormLightningBolts) {
        const lx = lb.x;
        if (lb.warn > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(168, 85, 247, 0.24)";
          ctx.fillRect(lx - 44, 0, 88, cfg.groundY);
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = "#d8b4fe";
          ctx.lineWidth = 2;
          ctx.strokeRect(lx - 44, 0, 88, cfg.groundY);
          ctx.fillStyle = "rgba(216, 180, 254, 0.48)";
          ctx.beginPath();
          ctx.ellipse(lx, cfg.groundY - 4, 46, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (lb.active > 0) {
          ctx.save();
          const p = Math.min(1, lb.active / 0.85);
          if (
            imgPurplePillar.complete &&
            imgPurplePillar.naturalWidth >= 352 * 12
          ) {
            const pFrame = Math.min(11, Math.floor((1 - p) * 12));
            const pfw = imgPurplePillar.naturalWidth / 12;
            const pfh = imgPurplePillar.naturalHeight;
            ctx.shadowColor = "#c084fc";
            ctx.shadowBlur = 20;
            ctx.drawImage(
              imgPurplePillar,
              pFrame * pfw,
              0,
              pfw,
              pfh,
              lx - 170,
              cfg.groundY - 510,
              340,
              520,
            );
          } else {
            ctx.globalCompositeOperation = "lighter";
            const riseP = Math.min(1, (1 - p) * 3.5 + 0.25);
            const pillarTop = cfg.groundY * (1 - riseP);
            const grad = ctx.createLinearGradient(lx - 54, 0, lx + 54, 0);
            grad.addColorStop(0, "rgba(168, 85, 247, 0)");
            grad.addColorStop(0.28, "rgba(192, 132, 252, 0.78)");
            grad.addColorStop(0.5, "rgba(255, 255, 255, 0.98)");
            grad.addColorStop(0.72, "rgba(192, 132, 252, 0.78)");
            grad.addColorStop(1, "rgba(168, 85, 247, 0)");
            ctx.fillStyle = grad;
            ctx.fillRect(lx - 54, pillarTop, 108, cfg.groundY - pillarTop);
          }
          ctx.restore();
        }
      }

      for (const th of wormTailHazards) {
        const tailProg = Math.min(0.999, th.timer / Math.max(0.1, th.duration));
        ctx.save();
        const pulse = 0.55 + Math.sin(t * 24) * 0.35;
        ctx.fillStyle = `rgba(251, 191, 36, ${tailProg < 0.48 ? 0.35 * pulse : 0.18})`;
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(th.x, th.baseY + 2, 88, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (tailProg < 0.46) {
          ctx.font = 'bold 12px "Noto Serif TC", serif';
          ctx.textAlign = "center";
          ctx.fillStyle = "#fef08a";
          ctx.fillText("⚠ 巨尾穿刺！", th.x, th.baseY - 26);
        } else if (
          imgGoldenTailwhip.complete &&
          imgGoldenTailwhip.naturalWidth >= 352 * 12
        ) {
          const tailAnim = Math.min(0.999, (tailProg - 0.44) / 0.56);
          const tailFrame = Math.floor(tailAnim * 12);
          const fw = imgGoldenTailwhip.naturalWidth / 12;
          const fh = imgGoldenTailwhip.naturalHeight;
          ctx.translate(th.x, th.baseY);
          ctx.scale(-th.facing, 1);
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

      for (const tr of wormTornadoHazards) {
        const fade = Math.min(1, tr.life * 2.5);
        ctx.save();
        ctx.globalAlpha = fade;
        const ga = ctx.createRadialGradient(tr.x, tr.y - 60, 8, tr.x, tr.y - 60, 84);
        ga.addColorStop(0, "rgba(253, 224, 71, 0.38)");
        ga.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = ga;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y - 60, 84, 0, Math.PI * 2);
        ctx.fill();

        if (
          imgGoldenWhirlwind.complete &&
          imgGoldenWhirlwind.naturalWidth >= 352 * 12
        ) {
          const frameIdx = Math.floor(((t * 2.0) % 1) * 12);
          const fw = imgGoldenWhirlwind.naturalWidth / 12;
          const fh = imgGoldenWhirlwind.naturalHeight;
          ctx.translate(tr.x, tr.y);
          ctx.scale(tr.vx >= 0 ? -1 : 1, 1);
          ctx.shadowColor = "#fbbf24";
          ctx.shadowBlur = 18;
          ctx.drawImage(
            imgGoldenWhirlwind,
            frameIdx * fw,
            0,
            fw,
            fh,
            -84,
            -156,
            168,
            168,
          );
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
      virtualActionRef.current.left = false;
      virtualActionRef.current.right = false;
      gifDecodeCancelled = true;
      for (const ga of gifAssetsToCleanup) {
        for (const bmp of ga.frames) {
          bmp.close();
        }
        ga.frames.length = 0;
      }
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
    };
  }, [mapIndex, mapVersion, playerGender, route, spawnX, unlockedWormDig]);

  const activeNpcDialogBox = activeNpcDialog
    ? (() => {
        const isDismissive =
          Boolean(activeNpcDialog.npc.isHiddenBossTrigger) &&
          !townQuestState.talkedSimon &&
          !silentBossDefeated &&
          Boolean(activeNpcDialog.npc.dismissiveLines);
        const activeLines = isDismissive
          ? activeNpcDialog.npc.dismissiveLines!
          : silentBossDefeated && activeNpcDialog.npc.postDuelLines
            ? activeNpcDialog.npc.postDuelLines
            : activeNpcDialog.npc.lines;
        return (
          <CutsceneDialogueBox
            accent="gold"
            compact
            onClick={(e) => e.stopPropagation()}
            className="relative z-20"
          >
            <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
              <div
                key={`${activeNpcDialog.npc.id}-${activeNpcDialog.lineIndex}`}
                className="animate-fade-in-story min-w-0 flex-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} border-amber-glow/55 bg-amber-warm/25 px-2.5 py-0.5 text-[11px] text-amber-glow sm:px-3 sm:text-xs`}
                  >
                    {activeNpcDialog.npc.name} · {activeNpcDialog.npc.role}
                  </span>
                  {activeNpcDialog.npc.isHiddenLore && !isDismissive && (
                    <span className="inline-block rounded-full border border-rose-400/50 bg-rose-950/75 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 sm:text-xs">
                      ✦ 隱藏線索：儀式與輪迴
                    </span>
                  )}
                  <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                    {`${activeNpcDialog.lineIndex + 1} / ${activeLines.length}`}
                  </span>
                </div>
                <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.65cqw,1.35rem)] sm:leading-relaxed">
                  {activeLines[activeNpcDialog.lineIndex]}
                </p>
              </div>

              <div className="flex flex-wrap shrink-0 items-center justify-end gap-2">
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
                {activeNpcDialog.npc.id === "npc-grandma-martha" &&
                  !townQuestState.bakeryDone && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setActiveNpcDialog(null);
                        setBakeryHits(0);
                        bakeryMarkerRef.current = 15;
                        setBakeryOpen(true);
                      }}
                      className="cursor-pointer rounded-xl border border-amber-300/65 bg-amber-600/80 px-3 py-2 text-xs font-bold text-white shadow transition hover:bg-amber-500 sm:text-sm"
                    >
                      🍞 幫忙烤雪麥麵包（節奏）
                    </button>
                  )}
                {activeNpcDialog.npc.id === "npc-peddler-gray" &&
                  !townQuestState.antiqueQuizDone && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setActiveNpcDialog(null);
                        setAntiqueFeedback(null);
                        setAntiqueQuizOpen(true);
                      }}
                      className="cursor-pointer rounded-xl border border-sky-300/65 bg-sky-700/85 px-3 py-2 text-xs font-bold text-white shadow transition hover:bg-sky-600 sm:text-sm"
                    >
                      🔍 鑑定七曜古物（三選一）
                    </button>
                  )}
                {activeNpcDialog.npc.id === "npc-boy-di" &&
                  !townQuestState.targetPracticeDone &&
                  !targetPracticeActive && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setActiveNpcDialog(null);
                        targetHitMaskRef.current = 0;
                        setTargetPracticeHits(0);
                        setTargetPracticeActive(true);
                        setBannerText("🎯 冰雪打靶開始！用攻擊或火球／楓葉擊碎廣場上 5 個紅心雪靶！");
                        canvasRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-xl border border-rose-300/65 bg-rose-700/85 px-3 py-2 text-xs font-bold text-white shadow transition hover:bg-rose-600 sm:text-sm"
                    >
                      🎯 挑戰冰雪打靶
                    </button>
                  )}
                {activeNpcDialog.npc.id === "npc-postman-wayne" &&
                  (townQuestState.letterStepMask & 7) !== 7 &&
                  letterTimerSec === null && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setActiveNpcDialog(null);
                        onUpdateTownQuestRef.current?.((prev) => ({
                          ...prev,
                          talkedPostman: true,
                          letterStepMask: 0,
                        }));
                        setLetterTimerSec(35);
                        setBannerText("✉ 35 秒緊急送信開始！依序交談：瑪莎奶奶（廣場）→ 艾琳（祈願所）→ 羅蘭（城尾）！");
                        canvasRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-xl border border-amber-300/65 bg-amber-700/85 px-3 py-2 text-xs font-bold text-white shadow transition hover:bg-amber-600 sm:text-sm"
                    >
                      ✉ 接下 35 秒緊急送信
                    </button>
                  )}
                {activeNpcDialog.npc.id === "npc-healer-lena" &&
                  ((townQuestState.herbsMask & 7) === 7 ||
                    townQuestState.healerQuestDone) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNpcDialog(null);
                        onUpdateTownQuestRef.current?.((prev) => ({
                          ...prev,
                          healerQuestDone: true,
                        }));
                        healPlayerFullRef.current?.();
                        setBannerText("🌿 蕾娜為你調配了雪蓮藥劑，體力已完全回復！");
                        canvasRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-xl border border-emerald-300/65 bg-emerald-700/85 px-3 py-2 text-xs font-bold text-white shadow transition hover:bg-emerald-600 sm:text-sm"
                    >
                      🌿 免費治療回滿體力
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
                      className="cursor-pointer rounded-xl border border-sky-300/60 bg-gradient-to-r from-sky-700 via-cyan-700 to-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.5)] transition hover:brightness-110 sm:px-4 sm:py-2.5 sm:text-sm"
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
                        if (prev.lineIndex + 1 < activeLines.length) {
                          return { ...prev, lineIndex: prev.lineIndex + 1 };
                        }
                        return null;
                      });
                      canvasRef.current?.focus();
                    }}
                    className={CUTSCENE_NEXT_BTN_CLASS}
                  >
                    {activeNpcDialog.lineIndex + 1 < activeLines.length
                      ? "下一句 (E) ›"
                      : isDismissive
                        ? "離開 (E)"
                        : "結束交談 (E)"}
                  </button>
                )}
              </div>
            </div>
          </CutsceneDialogueBox>
        );
      })()
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`2D 橫向探險：${route.title}`}
      className="fixed inset-0 z-[66] flex items-center justify-center overflow-y-auto bg-[#050811]/94 p-1.5 backdrop-blur-sm sm:p-4"
    >
      <div
        className={`relative my-auto flex w-full max-w-[min(97vw,max(320px,calc((100dvh-4.5rem)*16/9)))] flex-col overflow-hidden rounded-2xl border border-frost/40 bg-[#0b1220] shadow-[0_28px_90px_rgba(0,0,0,0.9)] sm:rounded-3xl ${
          bossScreenQuake ? "animate-boss-quake" : ""
        }`}
      >
        {/* Top Arcade HUD */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#121c30] px-3 py-2 text-parchment sm:gap-2 sm:px-5 sm:py-2.5">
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
                setShowControlsHelp((v) => !v);
              }}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                showControlsHelp
                  ? "border-amber-300/60 bg-amber-500/25 text-amber-200"
                  : "border-white/20 bg-white/10 text-parchment/85 hover:bg-white/20"
              }`}
            >
              ? 操作說明
            </button>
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
        <div className="relative @container aspect-[16/9] w-full shrink-0 overflow-hidden bg-black select-none">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            className="block size-full cursor-crosshair touch-none outline-none"
          />

          {/* Town Main Quest & Side Quests Tracker HUD (hidden during Boss fights & story cutscenes) */}
          {route.id === "forest-crossroads" &&
            !activeNpcDialog &&
            !silentBossHud &&
            !bossHud &&
            silentBossDefeatStep === null &&
            pureAwakenDialogStep === null &&
            (() => {
              const mainQ = getTownMainQuestSummary(townQuestState);
              const sideQs = getTownSideQuestSummaries(townQuestState);
              const sideDoneCount = sideQs.filter((s) => s.completed).length;
              return (
                <div
                  className={`absolute top-2.5 left-2.5 z-20 rounded-xl border border-amber-300/35 bg-[#09111f]/88 text-parchment shadow-lg backdrop-blur-xs sm:top-3 sm:left-3 ${
                    questPanelOpen ? "w-[min(92vw,28rem)]" : "max-w-[18rem]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setQuestPanelOpen((v) => !v);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] font-bold tracking-wider text-amber-200"
                  >
                    <span className="truncate">
                      {questPanelOpen
                        ? `✦ 霜鐘村任務（支線 ${sideDoneCount}/${sideQs.length}）`
                        : `✦ ${mainQ.stepLabel}`}
                    </span>
                    <span className="shrink-0 text-parchment/60">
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
                      <div className="grid grid-cols-1 gap-x-3 gap-y-1 border-t border-white/10 pt-1.5 sm:grid-cols-2">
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
          {!activeNpcDialog && (
            <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-1 sm:top-3 sm:gap-1.5">
              <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#080f1d]/82 px-3 py-1 text-[10px] font-semibold text-parchment shadow-lg backdrop-blur-xs sm:px-3.5 sm:text-[11px]">
                <span className="text-[#7dd3fc]">✦</span>
                <div className="relative h-2 w-28 overflow-hidden rounded-full bg-slate-950/90 sm:w-48 md:w-56">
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

              <div className="max-w-full truncate rounded-full border border-white/10 bg-black/60 px-3 py-0.5 text-[10px] text-parchment/85 sm:text-[11px]">
                {bannerText}
              </div>
            </div>
          )}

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

          {/* King Earthworm Hymn Pre-Cast Cutscene */}
          {kingHymnDialogStep !== null && (() => {
            const slide = KING_HYMN_SLIDES[kingHymnDialogStep];
            if (!slide) return null;
            const isLast = kingHymnDialogStep + 1 >= KING_HYMN_SLIDES.length;
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/88 via-black/36 to-transparent"
              >
                <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                  <div className="relative flex h-full items-end justify-center sm:h-auto">
                    <div
                      aria-hidden="true"
                      className="absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full bg-[radial-gradient(circle,rgba(253,224,71,0.52)_0%,rgba(255,255,255,0.22)_55%,transparent_75%)] blur-2xl sm:bottom-4 sm:size-[26cqw]"
                    />
                    <div
                      aria-label={slide.speaker}
                      style={{ backgroundImage: `url(${SCENE_ASSETS.goldenWormKingSheet})` }}
                      className="animate-fade-in-story relative z-10 aspect-square h-[75%] bg-[length:1200%_100%] bg-left bg-no-repeat drop-shadow-[0_14px_38px_rgba(253,224,71,0.5)] sm:h-[26cqw] sm:max-h-[22rem]"
                    />
                  </div>
                </div>
                <CutsceneDialogueBox
                  accent={slide.accent}
                  compact
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-20"
                >
                  <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                    <div
                      key={kingHymnDialogStep}
                      className="animate-fade-in-story min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`${CUTSCENE_BADGE_CLASS} border-amber-200/70 bg-amber-500/20 px-2.5 py-0.5 text-[11px] text-amber-100 sm:px-3 sm:text-xs`}
                        >
                          {slide.speaker}
                        </span>
                        <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                          {kingHymnDialogStep + 1} / {KING_HYMN_SLIDES.length}
                        </span>
                      </div>
                      <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                        {slide.line}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-200/85 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                        {slide.subline}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          if (!isLast) {
                            setKingHymnDialogStep((prev) =>
                              prev !== null ? prev + 1 : null,
                            );
                          } else {
                            setKingHymnDialogStep(null);
                            setBossTitleReveal({
                              id: Date.now() + Math.random(),
                              variant: "boss",
                              eyebrow: "【終焉聖歌・王者降臨】",
                              title: "黃金王之謳歌",
                              subtitle: "HYMN OF THE GOLDEN KING",
                            });
                            setBannerText(
                              "👑 黃金王之謳歌！國王蚯蚓於鎏金殿堂高唱無法迴避的終焉聖歌！",
                            );
                            audioEngine.playDoorPush();
                          }
                        }}
                        className="cursor-pointer rounded-xl border border-amber-200/75 bg-amber-400/25 px-4 py-2 text-xs font-bold text-amber-50 transition hover:bg-amber-400/40 sm:text-sm"
                      >
                        {isLast ? "迎戰王者聖歌！" : "下一句 (E) ›"}
                      </button>
                    </div>
                  </div>
                </CutsceneDialogueBox>
              </div>
            );
          })()}

          {/* White King Flash Pre-Cast Cutscene */}
          {whiteKingFlashDialogStep !== null && (() => {
            const slide = WHITE_KING_FLASH_SLIDES[whiteKingFlashDialogStep];
            if (!slide) return null;
            const isLast =
              whiteKingFlashDialogStep + 1 >= WHITE_KING_FLASH_SLIDES.length;
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/88 via-black/36 to-transparent"
              >
                <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                  <div className="relative flex h-full items-end justify-center sm:h-auto">
                    <div
                      aria-hidden="true"
                      className="absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full bg-[radial-gradient(circle,rgba(253,224,71,0.48)_0%,rgba(255,255,255,0.22)_55%,transparent_75%)] blur-2xl sm:bottom-4 sm:size-[26cqw]"
                    />
                    <img
                      src={SCENE_ASSETS.whiteKingCrownPortrait}
                      alt={slide.speaker}
                      draggable={false}
                      className="animate-fade-in-story relative z-10 h-[92%] w-auto max-w-[92vw] object-contain drop-shadow-[0_14px_38px_rgba(253,224,71,0.45)] sm:-mb-[6cqw] sm:h-[36cqw] sm:max-h-[30rem]"
                    />
                  </div>
                </div>
                <CutsceneDialogueBox
                  accent={slide.accent}
                  compact
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-20"
                >
                  <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                    <div
                      key={whiteKingFlashDialogStep}
                      className="animate-fade-in-story min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`${CUTSCENE_BADGE_CLASS} border-amber-200/70 bg-amber-500/20 px-2.5 py-0.5 text-[11px] text-amber-100 sm:px-3 sm:text-xs`}
                        >
                          {slide.speaker}
                        </span>
                        <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                          {whiteKingFlashDialogStep + 1} / {WHITE_KING_FLASH_SLIDES.length}
                        </span>
                      </div>
                      <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                        {slide.line}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-200/85 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                        {slide.subline}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          if (!isLast) {
                            setWhiteKingFlashDialogStep((prev) =>
                              prev !== null ? prev + 1 : null,
                            );
                          } else {
                            setWhiteKingFlashDialogStep(null);
                            setBossTitleReveal({
                              id: Date.now() + Math.random(),
                              variant: "boss",
                              eyebrow: "【聖鐘敲響，王冠加冕】",
                              title: "白王一閃，萬象皆斷",
                              subtitle: "THE WHITE KING · SEVERANCE",
                            });
                            canvasRef.current?.focus();
                          }
                        }}
                        className={CUTSCENE_NEXT_BTN_CLASS}
                      >
                        {isLast ? "見證白王 (E)" : "下一句 (E) ›"}
                      </button>
                    </div>
                  </div>
                </CutsceneDialogueBox>
              </div>
            );
          })()}

          {/* Phase 2 Pure White Awakening Dialogue Cutscene */}
          {pureAwakenDialogStep !== null && (() => {
            const slide = PURE_AWAKEN_SLIDES[pureAwakenDialogStep];
            if (!slide) return null;
            const isLast = pureAwakenDialogStep + 1 >= PURE_AWAKEN_SLIDES.length;
            const portraitSrc =
              pureAwakenDialogStep === 0
                ? SCENE_ASSETS.bossSilentSwordsman
                : SCENE_ASSETS.bossKaiPureWhitePortrait;
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/84 via-black/32 to-transparent"
              >
                <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                  <div className="relative flex h-full items-end justify-center sm:h-auto">
                    <div
                      aria-hidden="true"
                      className={`absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full blur-2xl sm:bottom-4 sm:size-[26cqw] ${
                        pureAwakenDialogStep === 0
                          ? "bg-[radial-gradient(circle,rgba(125,211,252,0.36)_0%,transparent_72%)]"
                          : "bg-[radial-gradient(circle,rgba(255,255,255,0.55)_0%,rgba(224,242,254,0.22)_55%,transparent_75%)]"
                      }`}
                    />
                    <img
                      key={portraitSrc}
                      src={portraitSrc}
                      alt={slide.speaker}
                      draggable={false}
                      className="animate-fade-in-story relative z-10 h-[88%] w-auto object-contain drop-shadow-[0_14px_34px_rgba(0,0,0,0.9)] sm:-mb-[7cqw] sm:h-[34cqw] sm:max-h-[29rem]"
                    />
                  </div>
                </div>
                <CutsceneDialogueBox
                  accent={slide.accent}
                  compact
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-20"
                >
                  <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                    <div
                      key={pureAwakenDialogStep}
                      className="animate-fade-in-story min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`${CUTSCENE_BADGE_CLASS} border-white/60 bg-white/15 px-2.5 py-0.5 text-[11px] text-white sm:px-3 sm:text-xs`}
                        >
                          {slide.speaker}
                        </span>
                        <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                          {pureAwakenDialogStep + 1} / {PURE_AWAKEN_SLIDES.length}
                        </span>
                      </div>
                      <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                        {slide.line}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-parchment/82 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                        {slide.subline}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          if (!isLast) {
                            setPureAwakenDialogStep((prev) =>
                              prev !== null ? prev + 1 : null,
                            );
                          } else {
                            setPureAwakenDialogStep(null);
                            canvasRef.current?.focus();
                          }
                        }}
                        className={CUTSCENE_NEXT_BTN_CLASS}
                      >
                        {isLast ? "迎戰純白劍聖 (E)" : "下一句 (E) ›"}
                      </button>
                    </div>
                  </div>
                </CutsceneDialogueBox>
              </div>
            );
          })()}

          {/* Postman 35s Delivery Timer & Target Practice HUD Pills */}
          {(letterTimerSec !== null || targetPracticeActive) && (
            <div className="pointer-events-none absolute right-3 top-3 z-30 flex flex-col items-end gap-2">
              {letterTimerSec !== null && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300/65 bg-bark/90 px-3 py-1.5 text-xs font-bold text-amber-100 shadow-lg">
                  <img
                    src={SCENE_ASSETS.questLetter}
                    alt="家書"
                    className="size-6 object-contain"
                  />
                  <span>
                    緊急送信：{letterTimerSec}s（
                    {((townQuestState.letterStepMask & 1) ? 1 : 0) +
                      ((townQuestState.letterStepMask & 2) ? 1 : 0) +
                      ((townQuestState.letterStepMask & 4) ? 1 : 0)}
                    /3）
                  </span>
                </div>
              )}
              {targetPracticeActive && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-300/65 bg-bark/90 px-3 py-1.5 text-xs font-bold text-rose-100 shadow-lg">
                  <img
                    src={SCENE_ASSETS.questTarget}
                    alt="雪靶"
                    className="size-6 object-contain"
                  />
                  <span>擊破紅心雪靶：{targetPracticeHits}/5</span>
                </div>
              )}
            </div>
          )}

          {/* Grandma Martha Bakery Timing Minigame */}
          {bakeryOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border-2 border-amber-300/70 bg-bark/95 p-5 text-center text-parchment shadow-2xl">
                <img
                  src={SCENE_ASSETS.questBread}
                  alt="雪花烤麥香麵包"
                  className="size-20 object-contain drop-shadow"
                />
                <h4 className="mt-2 font-serif-story text-lg font-bold text-amber-glow">
                  爐火烤麵包節奏（{bakeryHits}/3）
                </h4>
                <p className="mt-1 text-xs text-parchment/80">
                  指針進入中央金黃烤區時點擊「翻面烘焙！」
                </p>
                <div className="relative mt-4 h-6 w-full overflow-hidden rounded-full border border-white/25 bg-black/60">
                  <div
                    style={{ left: "35%", width: "30%" }}
                    className="absolute inset-y-0 rounded-full border border-amber-200 bg-amber-400/55"
                  />
                  <div
                    style={{ left: `${bakeryMarker}%` }}
                    className="absolute inset-y-0 w-2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_#fff]"
                  />
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (bakeryMarker >= 33 && bakeryMarker <= 67) {
                        const next = bakeryHits + 1;
                        audioEngine.playFindChime(next + 1);
                        if (next >= 3) {
                          setBakeryOpen(false);
                          onUpdateTownQuestRef.current?.((prev) => ({
                            ...prev,
                            bakeryDone: true,
                          }));
                          healPlayerFullRef.current?.();
                          setBannerText("🍞 香噴噴的雪花麥香麵包出爐了！體力已完全回復！");
                          canvasRef.current?.focus();
                        } else {
                          setBakeryHits(next);
                        }
                      } else {
                        audioEngine.playStumble();
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-bark shadow hover:bg-amber-400 sm:text-sm"
                  >
                    🔥 翻面烘焙！
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBakeryOpen(false);
                      canvasRef.current?.focus();
                    }}
                    className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-parchment hover:bg-white/20"
                  >
                    離開
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Frostbell Tavern Card Game Modal */}
          {tavernCardOpen && (
            <SevenfoldThawModal
              onClose={() => {
                setTavernCardOpen(false);
                canvasRef.current?.focus();
              }}
              onMatchWin={(difficulty) => {
                onUpdateTownQuestRef.current?.((prev) => ({
                  ...prev,
                  tavernCardWins: (prev.tavernCardWins ?? 0) + 1,
                }));
                healPlayerFullRef.current?.();
                setBannerText(
                  difficulty === "master"
                    ? "✦ 不可思議！你擊敗了角落深席的孤影劍客，酒館暖意使體力完全回復！"
                    : "🍺 在霜鐘酒館《曜雪弈》大獲全勝！爐火暖意使體力完全回復！",
                );
              }}
            />
          )}

          {/* Peddler Gray Antique Quiz Modal */}
          {antiqueQuizOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div className="flex w-full max-w-lg flex-col items-center rounded-2xl border-2 border-sky-300/65 bg-bark/95 p-5 text-center text-parchment shadow-2xl">
                <h4 className="font-serif-story text-lg font-bold text-amber-glow">
                  格雷的古物鑑定：哪一件才是「七曜騎士團」的真品徽記？
                </h4>
                <div className="mt-4 grid w-full grid-cols-3 gap-3">
                  {[
                    {
                      id: "watch",
                      label: "裂痕古董懷錶殼",
                      src: SCENE_ASSETS.questWatch,
                      correct: false,
                    },
                    {
                      id: "emblem",
                      label: "七光騎士銀翼徽章",
                      src: SCENE_ASSETS.questEmblem,
                      correct: true,
                    },
                    {
                      id: "bell",
                      label: "青鏽裂口古銅鐘",
                      src: SCENE_ASSETS.questBell,
                      correct: false,
                    },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.correct) {
                          audioEngine.playCompleteFanfare();
                          setAntiqueQuizOpen(false);
                          onUpdateTownQuestRef.current?.((prev) => ({
                            ...prev,
                            antiqueQuizDone: true,
                          }));
                          setBannerText(
                            "🔍 鑑定成功！這枚「七光騎士銀翼徽章」正是凱昔日所屬騎士團的遺物！",
                          );
                          canvasRef.current?.focus();
                        } else {
                          audioEngine.playStumble();
                          setAntiqueFeedback(
                            `「${item.label}」看起來只是受損的舊物，再仔細看看提示（七曜／銀翼）吧！`,
                          );
                        }
                      }}
                      className="flex cursor-pointer flex-col items-center rounded-xl border border-white/20 bg-white/8 p-3 transition hover:border-amber-300 hover:bg-white/15"
                    >
                      <img
                        src={item.src}
                        alt={item.label}
                        className="size-20 object-contain drop-shadow"
                      />
                      <span className="mt-2 text-xs font-bold text-parchment">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
                {antiqueFeedback && (
                  <p className="mt-3 text-xs font-semibold text-rose-300">
                    {antiqueFeedback}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAntiqueQuizOpen(false);
                    canvasRef.current?.focus();
                  }}
                  className="mt-4 cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold text-parchment hover:bg-white/20"
                >
                  暫時離開
                </button>
              </div>
            </div>
          )}

          {/* Kai Defeat Story Cutscene (戰勝凱後的劇情演出，不傳送離開地圖) */}
          {silentBossDefeatStep !== null && (() => {
            const slide = KAI_DEFEAT_CUTSCENE_SLIDES[silentBossDefeatStep];
            if (!slide) return null;
            const isLast = silentBossDefeatStep + 1 >= KAI_DEFEAT_CUTSCENE_SLIDES.length;
            const defeatDialogueBox = (
              <CutsceneDialogueBox
                accent={slide.accent}
                compact
                onClick={(e) => e.stopPropagation()}
                className="relative z-20"
              >
                <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                  <div
                    key={silentBossDefeatStep}
                    className="animate-fade-in-story min-w-0 flex-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`${CUTSCENE_BADGE_CLASS} ${
                          slide.accent === "gold"
                            ? "border-amber-glow/55 bg-amber-warm/25 text-amber-glow"
                            : "border-[#7dd3fc]/50 bg-[#0c4a6e]/70 text-[#bae6fd]"
                        } px-2.5 py-0.5 text-[11px] sm:px-3 sm:text-xs`}
                      >
                        {slide.speaker}
                      </span>
                      {"showReward" in slide && slide.showReward && (
                        <span className="rounded-full border border-amber-glow/50 bg-amber-warm/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-glow sm:text-xs">
                          ✦ 獲得：冰紋斷鞘的誓約
                        </span>
                      )}
                      <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                        {silentBossDefeatStep + 1} / {KAI_DEFEAT_CUTSCENE_SLIDES.length}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                      {slide.line}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-parchment/82 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                      {slide.subline}
                    </p>
                  </div>

                  <div className="flex flex-wrap shrink-0 items-center justify-end gap-2">
                    {silentBossDefeatStep > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playWoodTap();
                          setSilentBossDefeatStep((prev) =>
                            prev !== null && prev > 0 ? prev - 1 : prev,
                          );
                        }}
                        className={CUTSCENE_PREV_BTN_CLASS}
                      >
                        ‹ 上一句
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        if (!isLast) {
                          setSilentBossDefeatStep((prev) =>
                            prev !== null ? prev + 1 : null,
                          );
                        } else {
                          setSilentBossDefeatStep(null);
                          canvasRef.current?.focus();
                        }
                      }}
                      className={CUTSCENE_NEXT_BTN_CLASS}
                    >
                      {isLast ? "收劍立誓（留在祈願所）" : "下一句 (E) ›"}
                    </button>
                  </div>
                </div>
              </CutsceneDialogueBox>
            );
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/88 via-black/45 to-black/20"
              >
                <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                  <div className="relative flex h-full items-end justify-center sm:h-auto">
                    <div
                      aria-hidden="true"
                      className="absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full bg-[radial-gradient(circle,rgba(125,211,252,0.34)_0%,transparent_72%)] blur-2xl sm:bottom-4 sm:size-[24cqw]"
                    />
                    <img
                      src={SCENE_ASSETS.bossSwordDefeatGif}
                      alt="負罪之劍・凱單膝跪地"
                      draggable={false}
                      className="relative z-10 h-[86%] w-auto object-contain drop-shadow-[0_14px_34px_rgba(0,0,0,0.92)] sm:-mb-[2cqw] sm:h-[26cqw] sm:max-h-[22rem]"
                    />
                  </div>
                </div>
                <div className="hidden sm:block">{defeatDialogueBox}</div>
              </div>
            );
          })()}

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
                <span
                  className={
                    silentBossHud
                      ? silentBossHud.phase === 2
                        ? "text-amber-200 drop-shadow-[0_0_8px_rgba(253,224,71,0.75)]"
                        : "text-sky-300"
                      : "text-amber-300"
                  }
                >
                  {silentBossHud
                    ? silentBossHud.phase === 2
                      ? "✦ 純白劍聖・凱（II）"
                      : "⚔ 負罪之劍・凱（I）"
                    : "★ 黃金蚯蚓王 BOSS"}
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
                      ? silentBossHud.phase === 2
                        ? "bg-gradient-to-r from-amber-200 via-white to-yellow-300 shadow-[0_0_12px_rgba(253,224,71,0.85)]"
                        : "bg-gradient-to-r from-sky-600 via-cyan-400 to-indigo-300"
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

          {/* Unified Large-Portrait Villager NPC Cutscene Dialogue (Docked inside 2D Stage on >=sm, below stage on <sm) */}
          {activeNpcDialog && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/82 via-black/32 to-transparent"
            >
              {/* Large Half-Body Villager Portrait on Left (Proportionally scaled to 16:9 stage) */}
              <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                <div className="relative flex h-full items-end justify-center sm:h-auto">
                  <div
                    aria-hidden="true"
                    className="absolute bottom-2 size-[36cqw] max-h-96 max-w-96 rounded-full bg-[radial-gradient(circle,rgba(245,192,101,0.36)_0%,rgba(245,158,11,0.12)_55%,transparent_75%)] blur-2xl sm:bottom-4 sm:size-[26cqw]"
                  />
                  <img
                    key={activeNpcDialog.npc.id}
                    src={activeNpcDialog.npc.sprite}
                    alt={activeNpcDialog.npc.name}
                    draggable={false}
                    className="relative z-10 h-[90%] w-auto object-contain drop-shadow-[0_14px_34px_rgba(0,0,0,0.9)] sm:-mb-[7.5cqw] sm:h-[36cqw] sm:max-h-[30rem]"
                  />
                </div>
              </div>

              <div className="hidden sm:block">{activeNpcDialogBox}</div>
            </div>
          )}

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

          {/* Floating Keybind Help Popover (replaces bottom strip so canvas & dialogue stay unobstructed) */}
          {showControlsHelp && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-3 top-3 z-40 w-64 rounded-2xl border border-amber-300/45 bg-[#09111f]/92 p-3.5 text-xs text-parchment shadow-2xl backdrop-blur-sm"
            >
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-bold text-amber-200">⌨ 操作按鍵一覽</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowControlsHelp(false);
                    canvasRef.current?.focus();
                  }}
                  className="cursor-pointer text-[11px] text-parchment/60 hover:text-parchment"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-1.5 text-[11px] leading-snug">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-amber-glow">A / D</span>
                  <span>左右移動</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-amber-glow">W / Space</span>
                  <span>跳躍（可二段跳）</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-amber-glow">左鍵 / J</span>
                  <span>三段斬擊＋火球／楓葉</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-amber-glow">右鍵 / Shift</span>
                  <span>衝刺閃避</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-[#c084fc]">E</span>
                  <span>交談 / 互動 / 進入傳點</span>
                </div>
              </div>
            </div>
          )}

          {/* Smooth Warp Fade Overlay */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-40 bg-[#050811] transition-opacity duration-300 ${
              warping ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>

        {/* Mobile Docked NPC Dialogue Box (Below 16:9 Stage on <sm) */}
        {activeNpcDialogBox && (
          <div className="block sm:hidden">{activeNpcDialogBox}</div>
        )}
      </div>
    </div>
  );
}

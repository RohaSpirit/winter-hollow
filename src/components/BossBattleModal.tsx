import { useEffect, useRef, useState } from "react";
import { AreaRevealOverlay, type RevealData } from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CUTSCENE_SUBLINE_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { PENDING_SCENE_BGM } from "@/lib/bgm";
import {
  BATTLE_4_3_SHELL_CLASS,
  CUTSCENE_16_9_SHELL_CLASS,
} from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";
import type { PlayerGender } from "@/types";

interface BossBattleModalProps {
  loopCount: number;
  playerGender?: PlayerGender;
  canMaroRevive?: boolean;
  onVictory: () => void;
  onDefeat: (reasonText: string) => void;
}

type BossSkillKind =
  | "slash"
  | "row_wave"
  | "frost_fan"
  | "mushroom"
  | "beam"
  | "roar"
  | "clock_ring"
  | "spore_spiral"
  | "sigils"
  | "phase3"
  | "phase3_pincer";

const BOSS_SKILL_META: Record<
  BossSkillKind,
  { src: string; label: string; colorClass: string }
> = {
  slash: {
    src: SCENE_ASSETS.bossSkillSlash,
    label: "⚠ 寒冰裂地斬！左右閃避！",
    colorClass: "text-[#8be9ff] border-[#8be9ff]/65",
  },
  row_wave: {
    src: SCENE_ASSETS.bossSkillSlash,
    label: "⚠ 橫向凍裂波！前後走位或衝刺躍過！",
    colorClass: "text-[#bae6fd] border-[#38bdf8]/75",
  },
  frost_fan: {
    src: SCENE_ASSETS.bossSkillBeam,
    label: "⚠ 霜晶散射彈幕！穿梭空隙！",
    colorClass: "text-[#a5f3fc] border-[#38bdf8]/75",
  },
  mushroom: {
    src: SCENE_ASSETS.bossSkillMushroom,
    label: "⚠ 熾熱孢子蘑菇連彈！閃開紅圈！",
    colorClass: "text-[#ffb36b] border-[#ff8c42]/75",
  },
  beam: {
    src: SCENE_ASSETS.bossSkillBeam,
    label: "⚠ 枯木魔爪橫掃！看準時機衝刺穿過！",
    colorClass: "text-[#a5f3fc] border-[#38bdf8]/75",
  },
  roar: {
    src: SCENE_ASSETS.bossSkillRoar,
    label: "⚠ 血紅法陣・十字樹根突刺！",
    colorClass: "text-[#ff7b7b] border-[#ff5252]/75",
  },
  clock_ring: {
    src: SCENE_ASSETS.bossSkillRoar,
    label: "⚠ 因果懷錶波紋！衝刺躍過擴散環！",
    colorClass: "text-[#fde047] border-[#f59e0b]/80",
  },
  spore_spiral: {
    src: SCENE_ASSETS.bossSkillMushroom,
    label: "⚠ 螺旋孢子彈幕！蛇行穿縫閃避！",
    colorClass: "text-[#fda4af] border-[#fb7185]/80",
  },
  sigils: {
    src: SCENE_ASSETS.bossSkillRoar,
    label: "⚠ 輪迴封印陣！快點擊擊破 4 個魔法陣！",
    colorClass: "text-[#fde047] border-[#facc15]/80",
  },
  phase3: {
    src: SCENE_ASSETS.bossSkillPhase3,
    label: "⚠ 大罪菌主・奧術星芒爆發！",
    colorClass: "text-[#e9d5ff] border-[#c084fc]/80",
  },
  phase3_pincer: {
    src: SCENE_ASSETS.bossSkillPhase3,
    label: "⚠ 大罪菌主・雙魔手合擊夾殺！",
    colorClass: "text-[#f5d0fe] border-[#e879f9]/80",
  },
};

const PHASE1_TO_2_SLIDES = [
  {
    badge: "階段轉換・其一 / 5",
    line: "「……別再往前一步了！你根本什麼都不懂！」",
    subline: "馬許緊握雙拳，冰藍與暗紅的因果律氣息同時從體內暴湧而出。",
    shake: true,
  },
  {
    badge: "階段轉換・其二 / 5",
    line: "「為了把馬羅留在身邊，我連四季都可以一起埋葬……！」",
    subline: "寒霜順著肩頭凝結成尖銳冰晶，枯木樹根撕裂了他原本溫暖的毛衣。",
    shake: false,
  },
  {
    badge: "階段轉換・其三 / 5",
    line: "「既然你執意要打破這個冬天——那就成為法陣的新養分吧！」",
    subline: "永冬法陣的雙色符文在身後徹底展開，他的半邊身軀已被菌絲與樹根吞沒。",
    shake: false,
  },
  {
    badge: "階段轉換・其四 / 5",
    line: "「不……別碰那座懷錶！我絕對不會再失去他一次——！！」",
    subline: "左眼閃爍起刺骨冰藍雷光，最後一絲屬於溫柔兄長的克制徹底崩斷。",
    shake: true,
  },
  {
    badge: "階段轉換・終幕 / 5",
    line: "「哪怕在錯誤的時間啟動法陣，我也要把你跟他的靈魂一起鎖在這個冬天！」",
    subline: "執念菌主・馬許完全甦醒（進入第二階段戰鬥）。",
    shake: false,
  },
] as const;

const PRE_BATTLE_DIALOGUES = [
  { text: "「又來到這裡了啊～人類？」", mood: "happy" },
  { text: "「想要親手結束這個冬天嗎？」", mood: "happy" },
  { text: "「是的，就像逃離你所有的罪。」", mood: "happy" },
  { text: "「曾有陽光從指間灑落，曾有春風能吹入峽谷......」", mood: "happy" },
  {
    text: "「我便觀察，那人類踏著輕快的步伐而來，在如此歡愉的日子裡，像他那樣的人身後所伴隨的......」",
    mood: "happy",
  },
  { text: "「是死亡......」", mood: "dark" },
] as const;

const LOGICAL_W = 960;
const LOGICAL_H = 720;
const HORIZON_Y = 305;
const GROUND_BOTTOM = 695;
const MAX_PLAYER_HP = 4;
const MAX_BOSS_HP = 300;
const FROST_SLOW_DURATION = 15.0;
const FROST_SLOW_MULTIPLIER = 0.65;

function cutoutCornerBackground(
  img: HTMLImageElement,
  threshold = 85,
  removeBright = true,
): HTMLCanvasElement | null {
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

  // Sample top-left corner color as background reference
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
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    const brightness = (r + g + b) / 3;
    return dist <= threshold || (removeBright && brightness > 215);
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx] || !isBgLike(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  // Seed from all 4 borders
  for (let x = 0; x < w; x += 4) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y += 4) {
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

/**
 * Cleanly removes white/near-white background from FX sprite sheets using
 * border flood-fill plus soft alpha feathering on low-saturation edge halos.
 */
function cutoutWhiteFxSheet(
  img: HTMLImageElement,
  softEdgeMask = false,
): HTMLCanvasElement | null {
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

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  // Sample actual top-left corner color (AVIF yuv420p TV-range white may decode around 235)
  const bgR = data[0] ?? 255;
  const bgG = data[1] ?? 255;
  const bgB = data[2] ?? 255;

  const bgDist = (idx: number) => {
    const p = idx * 4;
    const r = data[p] ?? bgR;
    const g = data[p + 1] ?? bgG;
    const b = data[p + 2] ?? bgB;
    return Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    if (bgDist(idx) > 125) return;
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
    const p = idx * 4;
    const r = data[p] ?? bgR;
    const g = data[p + 1] ?? bgG;
    const b = data[p + 2] ?? bgB;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    const sat = Math.max(r, g, b) - Math.min(r, g, b);

    if (dist <= 75) {
      data[p + 3] = 0;
    } else if (sat < 28) {
      const alpha = Math.round(((dist - 75) / 50) * 200);
      data[p + 3] = Math.max(0, Math.min(255, alpha));
    }

    const x = idx % w;
    const y = (idx - x) / w;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }

  octx.putImageData(imageData, 0, 0);
  if (softEdgeMask) {
    octx.save();
    octx.globalCompositeOperation = "destination-in";
    const cx = w / 2;
    const cy = h * 0.54;
    const r = Math.max(w, h) * 0.52;
    const grad = octx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 0.96);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(0.75, "rgba(0,0,0,0.85)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = grad;
    octx.fillRect(0, 0, w, h);
    octx.restore();
  }
  return off;
}

function project25D(x: number, z: number) {
  const t = Math.max(0, Math.min(1, (1.05 - z) / 0.9));
  const persp = Math.pow(t, 1.15);
  const scale = 0.42 + 0.68 * persp;
  const screenY = HORIZON_Y + 35 + persp * (GROUND_BOTTOM - HORIZON_Y - 55);
  const halfW = 175 + persp * 265;
  const screenX = LOGICAL_W / 2 + x * halfW;
  return { sx: screenX, sy: screenY, scale, halfW };
}

interface PlayerBolt {
  x: number;
  z: number;
  vx: number;
  vz: number;
  isHoming?: boolean;
}

interface HazardZone {
  id: number;
  kind: "lane" | "circle" | "beam";
  isFrost: boolean;
  effectKind?: "bomb" | "spike";
  waveOrder?: 1 | 2 | 3;
  waveArrow?: "↓" | "↑";
  x: number;
  z: number;
  rx: number;
  rz: number;
  warnTimer: number;
  warnDuration: number;
  activeTimer: number;
  hitPlayer: boolean;
}

interface MushroomBomb {
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  elapsed: number;
  duration: number;
}

interface HitSpark {
  sx: number;
  sy: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface DashGhost {
  x: number;
  z: number;
  life: number;
}

interface MushroomMinion {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  phase: number;
  hitFlash: number;
  speed: number;
}

interface EnemyProjectile {
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  color: string;
  glow: string;
  isFrost: boolean;
  delay: number;
}

interface SweepingBeam {
  x: number;
  vx: number;
  halfWidth: number;
  warnTimer: number;
  warnDuration: number;
  activeTimer: number;
  isFrost: boolean;
  color: string;
  glow: string;
  clawVariant: 1 | 2 | 3;
}

interface ExpandingRingHazard {
  cx: number;
  cz: number;
  radius: number;
  maxRadius: number;
  speed: number;
  thickness: number;
  warnTimer: number;
  warnDuration: number;
  isFrost: boolean;
  color: string;
  hitPlayer: boolean;
}

interface ArenaShockwave {
  sx: number;
  sy: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RandomSigilTarget {
  id: number;
  leftPct: number;
  topPct: number;
}

export function BossBattleModal({
  loopCount,
  playerGender = "boy",
  canMaroRevive = false,
  onVictory,
  onDefeat,
}: BossBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [introIndex, setIntroIndex] = useState(0);
  const [controlsConfirmed, setControlsConfirmed] = useState(false);
  const [forceStage, setForceStage] = useState<
    "idle" | "shattering" | "reaching" | "pressed"
  >("idle");
  const [introSprites, setIntroSprites] = useState<{
    happy: string | null;
    dark: string | null;
    reach: string | null;
    phase2: string | null;
    phase2To3: string | null;
  }>({
    happy: null,
    dark: null,
    reach: null,
    phase2: null,
    phase2To3: null,
  });
  const [playerHp, setPlayerHp] = useState(MAX_PLAYER_HP);
  const [bossHp, setBossHp] = useState(MAX_BOSS_HP);
  const [phase, setPhase] = useState<1 | 2 | 3>(1);
  const [bossReveal, setBossReveal] = useState<RevealData | null>(null);
  const [dashReadyPct, setDashReadyPct] = useState(100);
  const [slowSecondsLeft, setSlowSecondsLeft] = useState(0);
  const [showDecoy, setShowDecoy] = useState(false);
  const [randomSigils, setRandomSigils] = useState<RandomSigilTarget[]>([]);
  const [sigilTimeLeft, setSigilTimeLeft] = useState(0);
  const [activeCutin, setActiveCutin] = useState<{
    kind: BossSkillKind;
    id: number;
  } | null>(null);
  const [phase1Banner, setPhase1Banner] = useState<string | null>(null);
  const [bossLine, setBossLine] = useState(() =>
    loopCount > 1
      ? `第 ${loopCount} 輪了……人類，這次你躲得過我的法陣嗎？`
      : "人類，只要這座法陣還在轉動，這個冬天就永遠不會結束！",
  );

  const [showMaroReviveCutscene, setShowMaroReviveCutscene] = useState(false);
  const [maroReviveStep, setMaroReviveStep] = useState<0 | 1>(0);
  const [phaseTransition, setPhaseTransition] = useState<null | 2 | 3>(null);
  const [phaseTransitionReady, setPhaseTransitionReady] = useState(false);
  const [phase1To2Step, setPhase1To2Step] = useState(0);
  const [victoryDefeatBeat, setVictoryDefeatBeat] = useState(false);
  const [defeatedReason, setDefeatedReason] = useState<string | null>(null);

  const canMaroReviveRef = useRef(canMaroRevive);
  const reviveResumeRef = useRef<(() => void) | null>(null);
  const phaseRetryResumeRef = useRef<(() => void) | null>(null);
  const phaseTransitionResumeRef = useRef<(() => void) | null>(null);
  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);
  const decoyTriggerRef = useRef<(() => void) | null>(null);
  const sigilShatterHandlerRef = useRef<((id: number) => void) | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (phaseTransition === null) {
      setPhaseTransitionReady(false);
      return;
    }
    setPhaseTransitionReady(false);
    const timer = window.setTimeout(() => setPhaseTransitionReady(true), 750);
    return () => window.clearTimeout(timer);
  }, [phaseTransition]);

  useEffect(() => {
    canMaroReviveRef.current = canMaroRevive;
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
  }, [canMaroRevive, onVictory, onDefeat]);

  const inIntro = introIndex < PRE_BATTLE_DIALOGUES.length;
  const showControlsGuide = !inIntro && !controlsConfirmed;
  const currentIntro = inIntro ? PRE_BATTLE_DIALOGUES[introIndex] : null;
  const isControlLocked = Boolean(inIntro && currentIntro?.mood === "dark");

  // 執念菌主・馬許各階段 BGM：戰前對話（待選）→ 一階段執念 → 二階段失控 → 三階段絕望
  useEffect(() => {
    if (inIntro) {
      audioEngine.playBgm(PENDING_SCENE_BGM.mashPreBattle, { fadeOutMs: 900 });
      return;
    }
    if (phase === 1) {
      audioEngine.playBgm("yaminimauyuki", { fadeInMs: 900, fadeOutMs: 700 });
    } else if (phase === 2) {
      audioEngine.playBgm("shinkou", { fadeInMs: 800, fadeOutMs: 650 });
    } else {
      audioEngine.playBgm("liberame", { fadeInMs: 900, fadeOutMs: 700 });
    }
  }, [inIntro, phase]);

  useEffect(() => {
    let cancelled = false;
    const makeCutoutUrl = (
      src: string,
      key: "happy" | "dark" | "reach" | "phase2" | "phase2To3",
      useFxSheet = false,
    ) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        const cutout = useFxSheet
          ? cutoutWhiteFxSheet(img)
          : cutoutCornerBackground(img);
        if (cutout) {
          setIntroSprites((prev) => ({ ...prev, [key]: cutout.toDataURL() }));
        }
      };
      img.src = src;
    };
    makeCutoutUrl(SCENE_ASSETS.bossHappy, "happy");
    makeCutoutUrl(SCENE_ASSETS.bossDark, "dark");
    makeCutoutUrl(SCENE_ASSETS.bossReach, "reach");
    makeCutoutUrl(SCENE_ASSETS.bossPhase2, "phase2");
    makeCutoutUrl(SCENE_ASSETS.bossPhase2To3, "phase2To3", true);
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-advance Phase 1 -> Phase 2 transformation frames with comfortable reading pace
  useEffect(() => {
    if (phaseTransition !== 2) {
      setPhase1To2Step(0);
      return;
    }
    const slide = PHASE1_TO_2_SLIDES[phase1To2Step];
    if (!slide || phase1To2Step >= PHASE1_TO_2_SLIDES.length - 1) return;
    const delayMs = Math.max(2400, slide.line.length * 85 + 1100);
    const timer = window.setTimeout(() => {
      audioEngine.playWoodTap();
      setPhase1To2Step((prev) =>
        Math.min(PHASE1_TO_2_SLIDES.length - 1, prev + 1),
      );
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [phaseTransition, phase1To2Step]);

  useCutsceneKeys({
    enabled: showMaroReviveCutscene,
    onNext: () => {
      if (maroReviveStep === 0) {
        audioEngine.playFindChime(3);
        setMaroReviveStep(1);
      } else {
        setShowMaroReviveCutscene(false);
        reviveResumeRef.current?.();
      }
    },
    onPrev: () => {
      if (maroReviveStep === 1) {
        audioEngine.playWoodTap();
        setMaroReviveStep(0);
      }
    },
  });

  // Block skipping pre-battle dialogue via Enter or Space
  useEffect(() => {
    if (!inIntro) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inIntro]);

  // Auto-advance pre-battle dialogue lines (unskippable)
  useEffect(() => {
    if (!inIntro || isControlLocked || !currentIntro) return;
    const delayMs = Math.max(2400, currentIntro.text.length * 95 + 1100);
    const timer = window.setTimeout(() => {
      audioEngine.playWoodTap();
      setIntroIndex((prev) => prev + 1);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [inIntro, isControlLocked, introIndex, currentIntro]);

  useEffect(() => {
    if (!isControlLocked) {
      setForceStage("idle");
      return;
    }
    const shatterTimer = window.setTimeout(() => {
      setForceStage("shattering");
      audioEngine.playDoorSlam();
    }, 2900);
    const reachTimer = window.setTimeout(() => {
      setForceStage("reaching");
    }, 3650);
    const pressTimer = window.setTimeout(() => {
      setForceStage("pressed");
      audioEngine.playDoorSlam();
    }, 4450);
    const battleTimer = window.setTimeout(() => {
      setIntroIndex(PRE_BATTLE_DIALOGUES.length);
    }, 5250);
    return () => {
      window.clearTimeout(shatterTimer);
      window.clearTimeout(reachTimer);
      window.clearTimeout(pressTimer);
      window.clearTimeout(battleTimer);
    };
  }, [isControlLocked]);

  useEffect(() => {
    if (inIntro || !controlsConfirmed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    // Preload images for canvas rendering
    const loadImg = (src: string) => {
      const img = new Image();
      img.src = src;
      return img;
    };
    const bgCave = loadImg(SCENE_ASSETS.cave);
    const bgCaveShattered = loadImg(SCENE_ASSETS.caveShattered);
    const bgIceFloor = loadImg(SCENE_ASSETS.bossIceFloor);
    const imgBoss1 = loadImg(SCENE_ASSETS.bossPhase1);
    const imgBoss2 = loadImg(SCENE_ASSETS.bossPhase2);
    const imgBoss3 = loadImg(SCENE_ASSETS.bossPhase3);
    const imgSigil = loadImg(SCENE_ASSETS.bossSigil);
    const imgBomb = loadImg(SCENE_ASSETS.bossMushroomBomb);
    const expImgs = SCENE_ASSETS.bossMushroomExpFrames.map((src) => loadImg(src));
    const imgRootSpike = loadImg(SCENE_ASSETS.bossRootSpike);
    const imgMinion = loadImg(SCENE_ASSETS.bossMushroomMinion);
    const imgClaw1 = loadImg(SCENE_ASSETS.bossMashClaw1);
    const imgClaw2 = loadImg(SCENE_ASSETS.bossMashClaw2);
    const imgClaw3 = loadImg(SCENE_ASSETS.bossMashClaw3);
    const imgFxIceSpike = loadImg(SCENE_ASSETS.fxIceSpikeSheet);
    const imgFxFrostOrb = loadImg(SCENE_ASSETS.fxFrostSnowflakeOrbSheet);
    const imgFxGoldFrostBurst = loadImg(SCENE_ASSETS.fxGoldFrostStarburstSheet);
    const imgFxIceComet = loadImg(SCENE_ASSETS.fxIceCometOrbSheet);
    const imgFxGoldFirework = loadImg(SCENE_ASSETS.fxGoldFireworkBurstSheet);
    const imgPlayer = loadImg(
      playerGender === "girl"
        ? SCENE_ASSETS.playerSpriteGirl
        : SCENE_ASSETS.playerSpriteBoy,
    );
    let boss1Cutout: HTMLCanvasElement | null = null;
    let boss2Cutout: HTMLCanvasElement | null = null;
    let boss3Cutout: HTMLCanvasElement | null = null;
    let sigilCutout: HTMLCanvasElement | null = null;
    let bombCutout: HTMLCanvasElement | null = null;
    const expCutouts: (HTMLCanvasElement | null)[] = [null, null, null, null];
    let rootSpikeCutout: HTMLCanvasElement | null = null;
    let minionCutout: HTMLCanvasElement | null = null;
    let playerCutout: HTMLCanvasElement | null = null;
    const initCutout = (
      img: HTMLImageElement,
      assign: (c: HTMLCanvasElement | null) => void,
      threshold = 85,
      removeBright = true,
    ) => {
      if (img.complete && img.naturalWidth > 0) {
        assign(cutoutCornerBackground(img, threshold, removeBright));
      } else {
        img.onload = () => assign(cutoutCornerBackground(img, threshold, removeBright));
      }
    };
    initCutout(imgBoss1, (c) => {
      boss1Cutout = c;
    });
    initCutout(imgBoss2, (c) => {
      boss2Cutout = c;
    });
    initCutout(
      imgBoss3,
      (c) => {
        boss3Cutout = c;
      },
      45,
      false,
    );
    initCutout(imgSigil, (c) => {
      sigilCutout = c;
    });
    if (imgBomb.complete && imgBomb.naturalWidth > 0) {
      bombCutout = cutoutWhiteFxSheet(imgBomb);
    } else {
      imgBomb.onload = () => {
        bombCutout = cutoutWhiteFxSheet(imgBomb);
      };
    }
    expImgs.forEach((expImg, idx) => {
      if (expImg.complete && expImg.naturalWidth > 0) {
        expCutouts[idx] = cutoutWhiteFxSheet(expImg, true);
      } else {
        expImg.onload = () => {
          expCutouts[idx] = cutoutWhiteFxSheet(expImg, true);
        };
      }
    });
    initCutout(
      imgRootSpike,
      (c) => {
        rootSpikeCutout = c;
      },
      65,
      false,
    );
    if (imgMinion.complete && imgMinion.naturalWidth > 0) {
      minionCutout = cutoutWhiteFxSheet(imgMinion);
    } else {
      imgMinion.onload = () => {
        minionCutout = cutoutWhiteFxSheet(imgMinion);
      };
    }
    initCutout(imgPlayer, (c) => {
      playerCutout = c;
    });

    // Mutable 60fps simulation state
    let settled = false;
    let maroReviveUsed = false;
    let revivePaused = false;
    let currentPhase: 1 | 2 | 3 = 1;
    let pHp = MAX_PLAYER_HP;
    let bHp = MAX_BOSS_HP;

    let px = 0;
    let pz = 0.34;
    let pFacing = 1;
    let pWalkPhase = 0;
    let pInvuln = 0;
    let slowTimer = 0;
    let dashTimer = 0;
    let dashCooldown = 0;
    let dashVx = 0;
    let dashVz = 0;

    let aimX = LOGICAL_W / 2;
    let aimY = 180;
    let mouseDown = false;
    let fireCooldown = 0;
    let autoHomingCooldown = 0.25;

    let bossHitFlash = 0;
    let bossShake = 0;
    let screenShake = 0;
    let screenShakeAmp = 0;
    let flashAlpha = 0;
    let flashColor = "#bae6fd";
    let skillCooldown = 0.55;
    let phase1BannerTimer = 0;
    let lastP1Skill: "p1_bombs" | "frost_fan" | "row_wave" | null = null;
    let lastSkillKind: BossSkillKind | null = null;
    let minionSpawnTimer = 0.4;
    let isCastingSkill = false;
    let cutinTimer: number | null = null;
    let activeSigils: RandomSigilTarget[] = [];
    let sigilCountdown = 0;

    const keys = new Set<string>();
    const bolts: PlayerBolt[] = [];
    const hazards: HazardZone[] = [];
    const bombs: MushroomBomb[] = [];
    const sparks: HitSpark[] = [];
    const ghosts: DashGhost[] = [];
    const minions: MushroomMinion[] = [];
    const enemyProjectiles: EnemyProjectile[] = [];
    const sweepingBeams: SweepingBeam[] = [];
    const ringHazards: ExpandingRingHazard[] = [];
    const shockwaves: ArenaShockwave[] = [];

    const triggerScreenShake = (amp: number, duration: number) => {
      screenShakeAmp = Math.max(screenShakeAmp, amp);
      screenShake = Math.max(screenShake, duration);
    };

    const triggerFlash = (color: string, alpha: number) => {
      flashColor = color;
      flashAlpha = Math.max(flashAlpha, alpha);
    };

    const spawnShockwave = (
      sx: number,
      sy: number,
      maxR: number,
      color: string,
      maxLife = 0.45,
    ) => {
      shockwaves.push({ sx, sy, r: 8, maxR, life: maxLife, maxLife, color });
    };

    const clearAllBattleEntities = () => {
      hazards.length = 0;
      bombs.length = 0;
      bolts.length = 0;
      minions.length = 0;
      enemyProjectiles.length = 0;
      sweepingBeams.length = 0;
      ringHazards.length = 0;
      activeSigils = [];
      sigilCountdown = 0;
      phase1BannerTimer = 0;
      setPhase1Banner(null);
    };

    const announcePhase1Skill = (label: string) => {
      setPhase1Banner(label);
      phase1BannerTimer = 1.6;
    };

    const handlePlayerDeath = (reason: string) => {
      if (currentPhase === 3 && canMaroReviveRef.current && !maroReviveUsed) {
        maroReviveUsed = true;
        revivePaused = true;
        clearAllBattleEntities();
        mouseDown = false;
        keys.clear();
        isCastingSkill = false;
        if (cutinTimer !== null) {
          window.clearTimeout(cutinTimer);
          cutinTimer = null;
        }
        setActiveCutin(null);
        setShowDecoy(false);
        setRandomSigils([]);
        setSigilTimeLeft(0);
        setMaroReviveStep(0);
        setShowMaroReviveCutscene(true);
        return;
      }
      revivePaused = true;
      clearAllBattleEntities();
      mouseDown = false;
      keys.clear();
      isCastingSkill = false;
      if (cutinTimer !== null) {
        window.clearTimeout(cutinTimer);
        cutinTimer = null;
      }
      setActiveCutin(null);
      setShowDecoy(false);
      setRandomSigils([]);
      setSigilTimeLeft(0);
      setDefeatedReason(reason);
    };

    phaseRetryResumeRef.current = () => {
      pHp = MAX_PLAYER_HP;
      pInvuln = 1.6;
      slowTimer = 0;
      px = 0;
      pz = 0.34;
      bHp =
        currentPhase === 1
          ? MAX_BOSS_HP
          : currentPhase === 2
            ? Math.round(MAX_BOSS_HP * 0.65)
            : MAX_BOSS_HP;
      skillCooldown = 1.1;
      setPlayerHp(MAX_PLAYER_HP);
      setBossHp(bHp);
      setSlowSecondsLeft(0);
      setBossLine(
        currentPhase === 1
          ? "「還要再來嗎？冬天是不會為你讓路的。」"
          : currentPhase === 2
            ? "「執念未散——再一次，直面永冬法陣吧！」"
            : "「大罪菌主仍在等待……別想逃離第三階段！」",
      );
      audioEngine.playWoodTap();
      revivePaused = false;
    };

    reviveResumeRef.current = () => {
      pHp = MAX_PLAYER_HP;
      pInvuln = 2.2;
      slowTimer = 0;
      setPlayerHp(MAX_PLAYER_HP);
      setSlowSecondsLeft(0);
      setBossLine("馬許：「……馬羅？！為什麼連你也要幫這個人類？！」");
      audioEngine.playFindChime(4);
      revivePaused = false;
    };

    const damagePlayer = (reason: string) => {
      if (settled || revivePaused || pInvuln > 0 || maroReviveUsed) return;
      audioEngine.playStumble();
      pHp = Math.max(0, pHp - 1);
      pInvuln = 0.78;
      setPlayerHp(pHp);
      triggerScreenShake(8, 0.24);
      triggerFlash("#ef4444", 0.28);

      const { sx, sy } = project25D(px, pz);
      spawnShockwave(sx, sy - 24, 90, "#ef4444", 0.32);
      for (let i = 0; i < 14; i += 1) {
        sparks.push({
          sx,
          sy: sy - 24,
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 240,
          life: 0.45,
          color: "#ff5c5c",
        });
      }

      if (currentPhase === 3 && canMaroReviveRef.current && !maroReviveUsed && pHp <= 1) {
        handlePlayerDeath(reason);
        return;
      }

      if (pHp <= 0) {
        handlePlayerDeath(reason);
      }
    };

    decoyTriggerRef.current = () => {
      pInvuln = 0;
      setBossLine("「哈哈，你真的以為按『重置』就能逃出這個冬天嗎？」");
      damagePlayer("你點下了假冒的重置按鈕，反被法陣拖入無盡輪迴。");
    };

    const showSkillCutin = (kind: BossSkillKind, durationMs = 1550) => {
      isCastingSkill = true;
      setActiveCutin({ kind, id: Date.now() + Math.random() });
      if (cutinTimer !== null) window.clearTimeout(cutinTimer);
      cutinTimer = window.setTimeout(() => {
        isCastingSkill = false;
        setActiveCutin(null);
      }, durationMs);
    };

    const castPhase1Skill = () => {
      const p1Pool: ReadonlyArray<"p1_bombs" | "frost_fan" | "row_wave"> = [
        "p1_bombs",
        "frost_fan",
        "row_wave",
      ];
      const candidates = p1Pool.filter((k) => k !== lastP1Skill);
      const pick =
        candidates[Math.floor(Math.random() * candidates.length)] ?? "p1_bombs";
      lastP1Skill = pick;

      if (pick === "p1_bombs") {
        announcePhase1Skill("寒霜蘑菇連彈");
        setBossLine("「別想再往前一步——留在這個冬天裡！」");
        for (let i = 0; i < 6; i += 1) {
          const nearPlayer = i < 2;
          const tx = nearPlayer
            ? Math.max(-0.88, Math.min(0.88, px + (Math.random() - 0.5) * 0.38))
            : (Math.random() - 0.5) * 1.66;
          const tz = nearPlayer
            ? Math.max(0.18, Math.min(0.88, pz + (Math.random() - 0.5) * 0.24))
            : 0.2 + Math.random() * 0.7;
          hazards.push({
            id: Math.random(),
            kind: "circle",
            isFrost: true,
            effectKind: "bomb",
            x: tx,
            z: tz,
            rx: 0.21,
            rz: 0.13,
            warnTimer: 0.66,
            warnDuration: 0.66,
            activeTimer: 0.28,
            hitPlayer: false,
          });
          bombs.push({
            startX: 0,
            startZ: 1.0,
            targetX: tx,
            targetZ: tz,
            elapsed: 0,
            duration: 0.66,
          });
        }
      } else if (pick === "frost_fan") {
        announcePhase1Skill("霜晶扇形散射");
        setBossLine("「風雪才正要開始……試著穿過這片霜晶吧！」");
        audioEngine.playHintPing();
        const aimAngle = Math.atan2(-0.82, px * 0.75);
        const count = 7;
        for (let i = 0; i < count; i += 1) {
          const spread = ((i - (count - 1) / 2) / ((count - 1) / 2)) * 0.85;
          const ang = aimAngle + spread;
          enemyProjectiles.push({
            x: spread * 0.18,
            z: 0.98,
            vx: Math.cos(ang) * 0.9,
            vz: Math.sin(ang) * 0.62,
            radius: 0.068,
            color: "#e0f2fe",
            glow: "#38bdf8",
            isFrost: true,
            delay: Math.abs(i - 3) * 0.05,
          });
        }
      } else {
        const fromBack = Math.random() < 0.5;
        announcePhase1Skill(
          fromBack
            ? "橫向凍裂波（由遠而近 ①→③）"
            : "橫向凍裂波（由近而遠 ①→③）",
        );
        setBossLine(
          fromBack
            ? "「寒潮從祭壇湧來——先避開 ① 號冰帶，再踏進剛炸完的安全區！」"
            : "「寒潮從腳下湧起——先避開 ① 號冰帶，再順勢退回安全區！」",
        );
        audioEngine.playDoorPush();
        const rows = fromBack ? [0.85, 0.55, 0.25] : [0.25, 0.55, 0.85];
        const arrow: "↓" | "↑" = fromBack ? "↓" : "↑";
        rows.forEach((rzCenter, idx) => {
          const order = (idx + 1) as 1 | 2 | 3;
          const warn = 0.92 + idx * 0.62;
          hazards.push({
            id: Math.random(),
            kind: "lane",
            isFrost: true,
            waveOrder: order,
            waveArrow: arrow,
            x: 0,
            z: rzCenter,
            rx: 0.98,
            rz: 0.115,
            warnTimer: warn,
            warnDuration: warn,
            activeTimer: 0.38,
            hitPlayer: false,
          });
        });
        skillCooldown = 2.45;
      }
    };

    const triggerVictoryTransition = () => {
      if (settled) return;
      settled = true;
      clearAllBattleEntities();
      mouseDown = false;
      keys.clear();
      isCastingSkill = false;
      if (cutinTimer !== null) {
        window.clearTimeout(cutinTimer);
        cutinTimer = null;
      }
      setActiveCutin(null);
      setRandomSigils([]);
      setSigilTimeLeft(0);
      setShowDecoy(false);
      audioEngine.playDoorSlam();
      audioEngine.stopBgm(900);
      setBossLine("……不、還沒結束……！我的身體與法陣……正在徹底崩潰融合……！！");
      setVictoryDefeatBeat(true);
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
      victoryTimerRef.current = window.setTimeout(() => {
        victoryTimerRef.current = null;
        onVictoryRef.current();
      }, 2800);
    };

    sigilShatterHandlerRef.current = (id: number) => {
      if (settled || activeSigils.length === 0) return;
      const target = activeSigils.find((s) => s.id === id);
      audioEngine.playDoorPush();
      if (target) {
        const sx = (target.leftPct / 100) * LOGICAL_W;
        const sy = (target.topPct / 100) * LOGICAL_H;
        spawnShockwave(sx, sy, 110, "#fde047", 0.4);
        for (let k = 0; k < 10; k += 1) {
          sparks.push({
            sx,
            sy,
            vx: (Math.random() - 0.5) * 220,
            vy: (Math.random() - 0.5) * 220,
            life: 0.35,
            color: "#fde047",
          });
        }
      }
      activeSigils = activeSigils.filter((s) => s.id !== id);
      setRandomSigils([...activeSigils]);

      if (activeSigils.length === 0) {
        sigilCountdown = 0;
        setSigilTimeLeft(0);
        audioEngine.playDoorSlam();
        triggerScreenShake(7, 0.25);
        triggerFlash("#fde047", 0.22);
        bHp = Math.max(0, bHp - 12);
        bossHitFlash = 0.22;
        bossShake = 0.25;
        setBossHp(bHp);
        setBossLine("「什麼？！你竟然這麼快就破開了四方封印陣……」");
        if (bHp <= 0) {
          triggerVictoryTransition();
        }
      }
    };

    const spawnFourRandomSigils = () => {
      const next: RandomSigilTarget[] = [];
      let attempts = 0;
      while (next.length < 4 && attempts < 60) {
        attempts += 1;
        const leftPct = 15 + Math.random() * 70;
        const topPct = 20 + Math.random() * 58;
        const tooClose = next.some(
          (s) => Math.hypot(s.leftPct - leftPct, s.topPct - topPct) < 22,
        );
        if (!tooClose) {
          next.push({ id: Date.now() + attempts + Math.random(), leftPct, topPct });
        }
      }
      activeSigils = next;
      sigilCountdown = 4.8;
      setRandomSigils(next);
      setSigilTimeLeft(4.8);
    };

    const castBossSkill = () => {
      if (currentPhase === 1) {
        castPhase1Skill();
        return;
      }
      const basePool: BossSkillKind[] =
        currentPhase === 3
          ? [
              "slash",
              "row_wave",
              "mushroom",
              "beam",
              "roar",
              "clock_ring",
              "spore_spiral",
              "phase3",
              "phase3_pincer",
              ...(activeSigils.length === 0 ? (["sigils"] as const) : []),
            ]
          : [
              "slash",
              "row_wave",
              "mushroom",
              "beam",
              "roar",
              "clock_ring",
              "spore_spiral",
              ...(activeSigils.length === 0 ? (["sigils"] as const) : []),
            ];
      const pool = basePool.filter((k) => k !== lastSkillKind);
      const kind = pool[Math.floor(Math.random() * pool.length)] ?? "slash";
      lastSkillKind = kind;
      showSkillCutin(kind, 1500);
      audioEngine.playDoorMonsterOpen();

      if (kind === "slash") {
        setBossLine("「看你往哪裡躲——寒冰裂地斬！」");
        triggerScreenShake(5, 0.2);
        const laneCenters = [-0.62, 0, 0.62];
        const safeIdx = Math.floor(Math.random() * laneCenters.length);
        laneCenters.forEach((cx, idx) => {
          if (idx === safeIdx) return;
          hazards.push({
            id: Math.random(),
            kind: "lane",
            isFrost: true,
            x: cx,
            z: 0.58,
            rx: 0.34,
            rz: 0.46,
            warnTimer: 0.56,
            warnDuration: 0.56,
            activeTimer: 0.45,
            hitPlayer: false,
          });
        });
      } else if (kind === "row_wave") {
        const fromBack = Math.random() < 0.5;
        setBossLine(
          fromBack
            ? "「橫向凍裂連波（由遠而近 ①→③）——抓緊節奏閃避！」"
            : "「橫向凍裂連波（由近而遠 ①→③）——先避開 ① 號冰帶！」",
        );
        const rows = fromBack ? [0.85, 0.55, 0.25] : [0.25, 0.55, 0.85];
        const arrow: "↓" | "↑" = fromBack ? "↓" : "↑";
        rows.forEach((rzCenter, idx) => {
          const order = (idx + 1) as 1 | 2 | 3;
          const warn = 0.82 + idx * 0.56;
          hazards.push({
            id: Math.random(),
            kind: "lane",
            isFrost: true,
            waveOrder: order,
            waveArrow: arrow,
            x: 0,
            z: rzCenter,
            rx: 0.98,
            rz: 0.115,
            warnTimer: warn,
            warnDuration: warn,
            activeTimer: 0.36,
            hitPlayer: false,
          });
        });
        skillCooldown = 2.15;
      } else if (kind === "mushroom") {
        setBossLine("「嚐嚐我親手種出來的蘑菇吧，人類！」");
        const count = currentPhase === 3 ? 11 : 9;
        for (let i = 0; i < count; i += 1) {
          const nearPlayer = i < 4;
          const tx = nearPlayer
            ? Math.max(-0.88, Math.min(0.88, px + (Math.random() - 0.5) * 0.46))
            : (Math.random() - 0.5) * 1.68;
          const tz = nearPlayer
            ? Math.max(0.18, Math.min(0.92, pz + (Math.random() - 0.5) * 0.28))
            : 0.2 + Math.random() * 0.72;
          hazards.push({
            id: Math.random(),
            kind: "circle",
            isFrost: false,
            effectKind: "bomb",
            x: tx,
            z: tz,
            rx: 0.22,
            rz: 0.14,
            warnTimer: 0.68,
            warnDuration: 0.68,
            activeTimer: 0.28,
            hitPlayer: false,
          });
          bombs.push({
            startX: (Math.random() - 0.5) * 0.2,
            startZ: 1.02,
            targetX: tx,
            targetZ: tz,
            elapsed: 0,
            duration: 0.68,
          });
        }
      } else if (kind === "beam") {
        const isPhase3Claw = currentPhase === 3;
        setBossLine(
          isPhase3Claw
            ? "「逃不掉的——大罪魔手・猩紅橫掃！」"
            : "「逃不掉的——枯木魔爪・寒霜橫掃！」",
        );
        const sweepRight = px >= 0 ? false : true;
        const clawVariant: 1 | 2 | 3 = isPhase3Claw
          ? 3
          : Math.random() < 0.5
            ? 1
            : 2;
        sweepingBeams.push({
          x: sweepRight ? -0.92 : 0.92,
          vx: sweepRight ? 0.96 : -0.96,
          halfWidth: 0.165,
          warnTimer: 0.78,
          warnDuration: 0.78,
          activeTimer: 1.85,
          isFrost: !isPhase3Claw,
          color: isPhase3Claw ? "#f5d0fe" : "#bae6fd",
          glow: isPhase3Claw ? "#e11d48" : "#38bdf8",
          clawVariant,
        });
        skillCooldown = 1.75;
      } else if (kind === "clock_ring") {
        setBossLine("「因果懷錶正在倒轉——接下這道時間波紋吧！」");
        const ringCount = currentPhase === 3 ? 2 : 1;
        for (let rIdx = 0; rIdx < ringCount; rIdx += 1) {
          ringHazards.push({
            cx: rIdx === 0 ? 0 : Math.max(-0.45, Math.min(0.45, px)),
            cz: rIdx === 0 ? 0.56 : Math.max(0.32, Math.min(0.76, pz)),
            radius: 0.08,
            maxRadius: 1.38,
            speed: currentPhase === 3 ? 0.74 : 0.64,
            thickness: 0.092,
            warnTimer: 0.55 + rIdx * 0.55,
            warnDuration: 0.55 + rIdx * 0.55,
            isFrost: rIdx === 1,
            color: rIdx === 0 ? "#fde047" : "#7dd3fc",
            hitPlayer: false,
          });
        }
      } else if (kind === "spore_spiral") {
        setBossLine("「沉睡在漫天飛舞的孢子與風雪裡吧！」");
        const waves = currentPhase === 3 ? 3 : 2;
        for (let w = 0; w < waves; w += 1) {
          const count = 7;
          const phaseShift = w % 2 === 0 ? 0 : 0.14;
          for (let i = 0; i < count; i += 1) {
            const spread =
              ((i - (count - 1) / 2) / ((count - 1) / 2)) * 0.98 + phaseShift;
            const ang = -Math.PI / 2 + spread;
            const frost = (i + w) % 2 === 0;
            enemyProjectiles.push({
              x: spread * 0.16,
              z: 0.98,
              vx: Math.cos(ang) * 0.96,
              vz: Math.sin(ang) * 0.68,
              radius: 0.068,
              color: frost ? "#bae6fd" : "#fda4af",
              glow: frost ? "#38bdf8" : "#f43f5e",
              isFrost: frost,
              delay: w * 0.42,
            });
          }
        }
      } else if (kind === "sigils") {
        setBossLine("「四方輪迴封印！在時間結束前擊破它們，否則意志減半！」");
        spawnFourRandomSigils();
      } else if (kind === "phase3") {
        setBossLine("「大罪菌主解放——感受整個永冬的奧術星芒吧！！！」");
        triggerScreenShake(9, 0.35);
        triggerFlash("#c084fc", 0.28);
        for (let w = 0; w < 3; w += 1) {
          const count = 8;
          const twist = (w - 1) * 0.18;
          for (let i = 0; i < count; i += 1) {
            const spread =
              ((i - (count - 1) / 2) / ((count - 1) / 2)) * 1.05 + twist;
            const ang = -Math.PI / 2 + spread;
            enemyProjectiles.push({
              x: 0,
              z: 0.98,
              vx: Math.cos(ang) * 1.04,
              vz: Math.sin(ang) * 0.72,
              radius: 0.072,
              color: w === 1 ? "#fde047" : "#f5d0fe",
              glow: w === 1 ? "#f59e0b" : "#c084fc",
              isFrost: false,
              delay: w * 0.34,
            });
          }
        }
        // Complement with 4 corner fungal spikes
        const corners = [
          { x: -0.62, z: 0.34 },
          { x: 0.62, z: 0.34 },
          { x: -0.58, z: 0.74 },
          { x: 0.58, z: 0.74 },
        ];
        for (const c of corners) {
          hazards.push({
            id: Math.random(),
            kind: "circle",
            isFrost: false,
            effectKind: "spike",
            x: c.x,
            z: c.z,
            rx: 0.21,
            rz: 0.13,
            warnTimer: 0.78,
            warnDuration: 0.78,
            activeTimer: 0.42,
            hitPlayer: false,
          });
        }
      } else if (kind === "phase3_pincer") {
        setBossLine("「無路可逃了——大罪菌主・雙魔手合擊夾殺！」");
        triggerScreenShake(8, 0.28);
        triggerFlash("#c084fc", 0.22);
        const inward = Math.random() < 0.5;
        sweepingBeams.push(
          {
            x: inward ? -0.94 : -0.18,
            vx: inward ? 0.58 : -0.58,
            halfWidth: 0.145,
            warnTimer: 0.82,
            warnDuration: 0.82,
            activeTimer: 1.35,
            isFrost: false,
            color: "#f5d0fe",
            glow: "#e11d48",
            clawVariant: 3,
          },
          {
            x: inward ? 0.94 : 0.18,
            vx: inward ? -0.58 : 0.58,
            halfWidth: 0.145,
            warnTimer: 0.82,
            warnDuration: 0.82,
            activeTimer: 1.35,
            isFrost: false,
            color: "#fde047",
            glow: "#c084fc",
            clawVariant: 3,
          },
        );
        skillCooldown = 1.7;
      } else {
        // "roar": Cross-shaped root spike barrage + occasional 4th-wall decoy
        setBossLine("「這座法陣絕不允許你關掉——十字樹根突刺！」");
        triggerScreenShake(6, 0.24);
        const isDiagonal = Math.random() < 0.5;
        const cx = Math.max(-0.55, Math.min(0.55, px));
        const cz = Math.max(0.32, Math.min(0.76, pz));
        const offsets = isDiagonal
          ? [
              { dx: 0, dz: 0 },
              { dx: -0.32, dz: -0.18 },
              { dx: 0.32, dz: -0.18 },
              { dx: -0.32, dz: 0.18 },
              { dx: 0.32, dz: 0.18 },
              { dx: -0.62, dz: -0.32 },
              { dx: 0.62, dz: 0.32 },
            ]
          : [
              { dx: 0, dz: 0 },
              { dx: -0.36, dz: 0 },
              { dx: 0.36, dz: 0 },
              { dx: -0.7, dz: 0 },
              { dx: 0.7, dz: 0 },
              { dx: 0, dz: -0.22 },
              { dx: 0, dz: 0.22 },
            ];
        for (const o of offsets) {
          const sx = Math.max(-0.88, Math.min(0.88, cx + o.dx));
          const sz = Math.max(0.18, Math.min(0.9, cz + o.dz));
          hazards.push({
            id: Math.random(),
            kind: "circle",
            isFrost: false,
            effectKind: "spike",
            x: sx,
            z: sz,
            rx: 0.19,
            rz: 0.12,
            warnTimer: 0.72,
            warnDuration: 0.72,
            activeTimer: 0.42,
            hitPlayer: false,
          });
        }
        if (Math.random() < 0.55) {
          setShowDecoy(true);
          window.setTimeout(() => setShowDecoy(false), 2500);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Space",
          "ShiftLeft",
          "ShiftRight",
        ].includes(code)
      ) {
        e.preventDefault();
      }
      keys.add(code);

      if (
        (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") &&
        dashCooldown <= 0 &&
        dashTimer <= 0
      ) {
        let dx = 0;
        let dz = 0;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
        if (keys.has("KeyW") || keys.has("ArrowUp")) dz += 1;
        if (keys.has("KeyS") || keys.has("ArrowDown")) dz -= 1;
        if (dx === 0 && dz === 0) dx = pFacing;
        const len = Math.hypot(dx, dz) || 1;
        dashVx = (dx / len) * 3.2;
        dashVz = (dz / len) * 2.1;
        dashTimer = 0.2;
        dashCooldown = 1.05;
        pInvuln = Math.max(pInvuln, 0.3);
        audioEngine.playJump();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const updateAim = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      aimX = ((clientX - rect.left) / rect.width) * LOGICAL_W;
      aimY = ((clientY - rect.top) / rect.height) * LOGICAL_H;
    };

    const handlePointerMove = (e: PointerEvent) => {
      updateAim(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      updateAim(e.clientX, e.clientY);
      mouseDown = true;
    };

    const handlePointerUp = () => {
      mouseDown = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      if (settled) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      if (revivePaused) {
        rafId = window.requestAnimationFrame(step);
        return;
      }

      // 1. Player movement & dash
      if (pInvuln > 0) pInvuln = Math.max(0, pInvuln - dt);
      if (slowTimer > 0) {
        slowTimer = Math.max(0, slowTimer - dt);
        setSlowSecondsLeft(Math.ceil(slowTimer));
      }
      const speedMult = slowTimer > 0 ? FROST_SLOW_MULTIPLIER : 1;

      if (dashCooldown > 0) {
        dashCooldown = Math.max(0, dashCooldown - dt);
        setDashReadyPct(Math.round((1 - dashCooldown / 1.05) * 100));
      }

      if (dashTimer > 0) {
        dashTimer -= dt;
        px += dashVx * speedMult * dt;
        pz += dashVz * speedMult * dt;
        ghosts.push({ x: px, z: pz, life: 0.22 });
      } else {
        let mx = 0;
        let mz = 0;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
        if (keys.has("KeyW") || keys.has("ArrowUp")) mz += 1;
        if (keys.has("KeyS") || keys.has("ArrowDown")) mz -= 1;
        if (mx !== 0 || mz !== 0) {
          const len = Math.hypot(mx, mz);
          px += (mx / len) * 1.25 * speedMult * dt;
          pz += (mz / len) * 0.85 * speedMult * dt;
          if (mx !== 0) pFacing = mx > 0 ? 1 : -1;
          pWalkPhase += dt * 12 * speedMult;
        }
      }
      px = Math.max(-0.92, Math.min(0.92, px));
      pz = Math.max(0.16, Math.min(0.9, pz));

      // 2. Player shooting toward Boss / aim
      if (fireCooldown > 0) fireCooldown -= dt;
      if (mouseDown && fireCooldown <= 0) {
        fireCooldown = 0.17;
        const { sx: pSx, sy: pSy } = project25D(px, pz);
        const targetNormX = Math.max(-0.9, Math.min(0.9, (aimX - LOGICAL_W / 2) / 260));
        const dx = targetNormX - px;
        const dz = 1.04 - pz;
        const len = Math.hypot(dx, dz) || 1;
        bolts.push({
          x: px,
          z: pz + 0.04,
          vx: (dx / len) * 2.4,
          vz: (dz / len) * 2.4,
        });
        audioEngine.playWoodTap();
        sparks.push({
          sx: pSx,
          sy: pSy - 18,
          vx: (Math.random() - 0.5) * 60,
          vy: -40,
          life: 0.18,
          color: "#f5c065",
        });
      }

      // 2b. Maro's Blessing auto-firing blue homing bolts
      if (maroReviveUsed) {
        if (autoHomingCooldown > 0) autoHomingCooldown -= dt;
        if (autoHomingCooldown <= 0) {
          autoHomingCooldown = 0.36;
          const { sx: pSx, sy: pSy } = project25D(px, pz);
          bolts.push({
            x: px,
            z: pz + 0.04,
            vx: (Math.random() - 0.5) * 0.7,
            vz: 1.5,
            isHoming: true,
          });
          sparks.push({
            sx: pSx,
            sy: pSy - 18,
            vx: (Math.random() - 0.5) * 50,
            vy: -35,
            life: 0.2,
            color: "#7dd3fc",
          });
        }
      }

      // 3. Update player bolts & Boss hit detection
      for (let i = bolts.length - 1; i >= 0; i -= 1) {
        const b = bolts[i];
        if (!b) continue;
        if (b.isHoming) {
          let targetX = 0;
          let targetZ = 1.02;
          if (minions.length > 0) {
            let bestDist = Infinity;
            for (const m of minions) {
              const d = Math.hypot(m.x - b.x, m.z - b.z);
              if (d < bestDist) {
                bestDist = d;
                targetX = m.x;
                targetZ = m.z;
              }
            }
          }
          const tdx = targetX - b.x;
          const tdz = targetZ - b.z;
          const tlen = Math.hypot(tdx, tdz) || 1;
          const desiredVx = (tdx / tlen) * 2.3;
          const desiredVz = (tdz / tlen) * 2.3;
          const steer = Math.min(1, dt * 8.5);
          b.vx += (desiredVx - b.vx) * steer;
          b.vz += (desiredVz - b.vz) * steer;
        }
        b.x += b.vx * dt;
        b.z += b.vz * dt;

        // Check hit on Phase 3 chasing mushroom minions
        let hitMinion = false;
        for (let mIdx = minions.length - 1; mIdx >= 0; mIdx -= 1) {
          const m = minions[mIdx];
          if (!m) continue;
          if (Math.hypot(b.x - m.x, (b.z - m.z) * 1.35) < 0.14) {
            bolts.splice(i, 1);
            hitMinion = true;
            m.hp -= 1;
            m.hitFlash = 0.12;
            const mp = project25D(m.x, m.z);
            for (let s = 0; s < 5; s += 1) {
              sparks.push({
                sx: mp.sx,
                sy: mp.sy - 20 * mp.scale,
                vx: (Math.random() - 0.5) * 140,
                vy: (Math.random() - 0.5) * 140,
                life: 0.25,
                color: m.hp <= 0 ? "#fbbf24" : "#fb923c",
              });
            }
            if (m.hp <= 0) {
              minions.splice(mIdx, 1);
              audioEngine.playWoodTap();
            }
            break;
          }
        }
        if (hitMinion) continue;

        // Check hit on enemy projectiles (allow player attacks to cancel bullet hell)
        let hitProjectile = false;
        for (let eIdx = enemyProjectiles.length - 1; eIdx >= 0; eIdx -= 1) {
          const ep = enemyProjectiles[eIdx];
          if (!ep || ep.delay > 0) continue;
          if (Math.hypot(b.x - ep.x, (b.z - ep.z) * 1.35) < ep.radius + 0.08) {
            bolts.splice(i, 1);
            enemyProjectiles.splice(eIdx, 1);
            hitProjectile = true;
            const pp = project25D(ep.x, ep.z);
            spawnShockwave(pp.sx, pp.sy - 20 * pp.scale, 42, ep.color, 0.2);
            for (let s = 0; s < 5; s += 1) {
              sparks.push({
                sx: pp.sx,
                sy: pp.sy - 20 * pp.scale,
                vx: (Math.random() - 0.5) * 150,
                vy: (Math.random() - 0.5) * 150,
                life: 0.24,
                color: ep.color,
              });
            }
            audioEngine.playWoodTap();
            break;
          }
        }
        if (hitProjectile) continue;

        // Hit Boss at z >= 0.96, |x| <= 0.38
        if (b.z >= 0.95 && Math.abs(b.x) <= 0.42) {
          bolts.splice(i, 1);
          bHp = Math.max(0, bHp - 2);
          bossHitFlash = 0.12;
          bossShake = 0.15;
          setBossHp(bHp);

          const bossProj = project25D(b.x, 1.0);
          for (let s = 0; s < 6; s += 1) {
            sparks.push({
              sx: bossProj.sx,
              sy: bossProj.sy - 55,
              vx: (Math.random() - 0.5) * 180,
              vy: (Math.random() - 0.5) * 180,
              life: 0.3,
              color: "#ffe699",
            });
          }

          if (currentPhase === 1 && bHp <= Math.round(MAX_BOSS_HP * 0.65)) {
            currentPhase = 2;
            setPhase(2);
            revivePaused = true;
            clearAllBattleEntities();
            mouseDown = false;
            keys.clear();
            isCastingSkill = false;
            if (cutinTimer !== null) {
              window.clearTimeout(cutinTimer);
              cutinTimer = null;
            }
            setActiveCutin(null);
            audioEngine.playDoorSlam();
            setBossLine(
              "「不……別碰那座懷錶！我明明只是想讓馬羅回來——哪怕在錯誤的時間啟動法陣，我也要把你跟他的靈魂一起鎖在這個冬天！」",
            );
            phaseTransitionResumeRef.current = () => {
              revivePaused = false;
              showSkillCutin("roar");
            };
            setPhaseTransition(2);
          } else if (currentPhase === 2 && bHp <= Math.round(MAX_BOSS_HP * 0.3)) {
            currentPhase = 3;
            bHp = MAX_BOSS_HP;
            setBossHp(MAX_BOSS_HP);
            setPhase(3);
            minionSpawnTimer = 0.25;
            revivePaused = true;
            clearAllBattleEntities();
            mouseDown = false;
            keys.clear();
            isCastingSkill = false;
            if (cutinTimer !== null) {
              window.clearTimeout(cutinTimer);
              cutinTimer = null;
            }
            setActiveCutin(null);
            setRandomSigils([]);
            setSigilTimeLeft(0);
            audioEngine.playDoorMonsterOpen();
            setBossLine(
              "「既然春天永遠不會回來……那就連同你的記憶與四季，一起被菌絲吞噬吧！！！」",
            );
            phaseTransitionResumeRef.current = () => {
              revivePaused = false;
              showSkillCutin("phase3");
              setBossReveal({
                id: Date.now() + Math.random(),
                variant: "boss",
                title: "大罪菌主・馬許",
                subtitle: "MASH, THE GREAT FUNGAL LORD OF SIN",
              });
            };
            setPhaseTransition(3);
          } else if (bHp <= 0) {
            triggerVictoryTransition();
            return;
          }
          continue;
        }

        if (b.z > 1.15 || Math.abs(b.x) > 1.3) {
          bolts.splice(i, 1);
        }
      }

      // 4. Boss skill timer & Phase 1 alert pill timer
      if (phase1BannerTimer > 0) {
        phase1BannerTimer = Math.max(0, phase1BannerTimer - dt);
        if (phase1BannerTimer === 0) {
          setPhase1Banner(null);
        }
      }

      skillCooldown -= dt;
      if (skillCooldown <= 0) {
        skillCooldown = currentPhase === 1 ? 1.48 : currentPhase === 2 ? 1.25 : 1.02;
        castBossSkill();
      }

      // 4b. Update 4-random-sigil countdown
      if (activeSigils.length > 0) {
        sigilCountdown -= dt;
        setSigilTimeLeft(Math.max(0, Number(sigilCountdown.toFixed(1))));
        if (sigilCountdown <= 0) {
          activeSigils = [];
          setRandomSigils([]);
          setSigilTimeLeft(0);
          if (maroReviveUsed) {
            setBossLine("「什麼？！連輪迴封印陣都被馬羅的藍光護盾擋下了？！」");
          } else {
            audioEngine.playStumble();
            pHp = pHp <= 1 ? 0 : Math.floor(pHp / 2);
            pInvuln = 0.8;
            setPlayerHp(pHp);
            setBossLine("「時間到了——輪迴封印陣直接斬斷你一半的意志！」");
            if (pHp <= 0) {
              handlePlayerDeath(
                "你沒能在時間內擊破四方輪迴封印陣，意志被徹底斬斷。",
              );
            }
          }
        }
      }

      // 5. Update hazards, bombs, enemy projectiles, sweeping beams & clock rings
      for (let i = hazards.length - 1; i >= 0; i -= 1) {
        const h = hazards[i];
        if (!h) continue;
        if (h.warnTimer > 0) {
          const prevWarn = h.warnTimer;
          h.warnTimer = Math.max(0, h.warnTimer - dt);
          if (prevWarn > 0 && h.warnTimer === 0 && h.kind === "circle") {
            const hp = project25D(h.x, h.z);
            spawnShockwave(
              hp.sx,
              hp.sy,
              h.effectKind === "bomb" ? 95 : 75,
              h.isFrost ? "#7dd3fc" : "#fb923c",
              0.34,
            );
          }
        } else {
          h.activeTimer -= dt;
          if (!h.hitPlayer) {
            const hit =
              Math.abs(px - h.x) <= h.rx && Math.abs(pz - h.z) <= h.rz;
            if (hit) {
              h.hitPlayer = true;
              if (h.isFrost && pInvuln <= 0 && !maroReviveUsed) {
                slowTimer = FROST_SLOW_DURATION;
                setSlowSecondsLeft(Math.ceil(FROST_SLOW_DURATION));
              }
              damagePlayer("你在閃避永冬法陣的攻勢時力竭倒下，成為了洞窟裡的新一具軀殼。");
            }
          }
          if (h.activeTimer <= 0) {
            hazards.splice(i, 1);
          }
        }
      }

      // 5a-1. Update Enemy Projectiles (Frost Fan / Spore Spiral / Phase 3 Arcane Nova)
      for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) {
        const ep = enemyProjectiles[i];
        if (!ep) continue;
        if (ep.delay > 0) {
          ep.delay -= dt;
          continue;
        }
        ep.x += ep.vx * dt;
        ep.z += ep.vz * dt;

        const dist = Math.hypot(px - ep.x, (pz - ep.z) * 1.38);
        if (dist <= ep.radius + 0.085) {
          if (maroReviveUsed) {
            // Maro's blue blessing shield shatters incoming enemy orbs!
            const pp = project25D(ep.x, ep.z);
            spawnShockwave(pp.sx, pp.sy - 20 * pp.scale, 56, "#7dd3fc", 0.25);
            for (let s = 0; s < 6; s += 1) {
              sparks.push({
                sx: pp.sx,
                sy: pp.sy - 20 * pp.scale,
                vx: (Math.random() - 0.5) * 160,
                vy: (Math.random() - 0.5) * 160,
                life: 0.28,
                color: "#bae6fd",
              });
            }
            enemyProjectiles.splice(i, 1);
            continue;
          }
          if (pInvuln <= 0 && dashTimer <= 0) {
            if (ep.isFrost) {
              slowTimer = FROST_SLOW_DURATION;
              setSlowSecondsLeft(Math.ceil(FROST_SLOW_DURATION));
            }
            enemyProjectiles.splice(i, 1);
            damagePlayer("你在漫天霜晶與孢子彈幕中力竭倒下，被永冬吞沒……");
            continue;
          }
        }

        if (ep.z < 0.08 || ep.z > 1.15 || Math.abs(ep.x) > 1.25) {
          enemyProjectiles.splice(i, 1);
        }
      }

      // 5a-2. Update Sweeping Aurora & Judgment Beams
      for (let i = sweepingBeams.length - 1; i >= 0; i -= 1) {
        const sb = sweepingBeams[i];
        if (!sb) continue;
        if (sb.warnTimer > 0) {
          sb.warnTimer -= dt;
          if (sb.warnTimer <= 0) {
            triggerScreenShake(5, 0.22);
            audioEngine.playDoorSlam();
          }
        } else {
          sb.x += sb.vx * dt;
          sb.activeTimer -= dt;
          // Emit trailing frost/crimson sparks scraped from the cavern floor
          if (Math.random() < 0.65) {
            const spPos = project25D(
              sb.x + (Math.random() - 0.5) * sb.halfWidth,
              0.24 + Math.random() * 0.62,
            );
            sparks.push({
              sx: spPos.sx,
              sy: spPos.sy - 18 * spPos.scale,
              vx: -sb.vx * 140 + (Math.random() - 0.5) * 90,
              vy: -55 - Math.random() * 90,
              life: 0.32,
              color: sb.clawVariant === 3 ? "#f472b6" : "#7dd3fc",
            });
          }
          if (
            Math.abs(px - sb.x) <= sb.halfWidth &&
            pInvuln <= 0 &&
            dashTimer <= 0 &&
            !maroReviveUsed
          ) {
            if (sb.isFrost) {
              slowTimer = FROST_SLOW_DURATION;
              setSlowSecondsLeft(Math.ceil(FROST_SLOW_DURATION));
            }
            damagePlayer("你被橫掃戰場的枯木魔爪正面擊中，意識凍僵在洞窟裡……");
          }
          if (sb.activeTimer <= 0 || Math.abs(sb.x) > 1.35) {
            sweepingBeams.splice(i, 1);
          }
        }
      }

      // 5a-3. Update Expanding Clockwork Shock Rings
      for (let i = ringHazards.length - 1; i >= 0; i -= 1) {
        const rh = ringHazards[i];
        if (!rh) continue;
        if (rh.warnTimer > 0) {
          rh.warnTimer -= dt;
          if (rh.warnTimer <= 0) {
            triggerScreenShake(5.5, 0.2);
            audioEngine.playFindChime(2);
          }
        } else {
          rh.radius += rh.speed * dt;
          const dist = Math.hypot(px - rh.cx, (pz - rh.cz) * 1.45);
          if (
            !rh.hitPlayer &&
            Math.abs(dist - rh.radius) <= rh.thickness &&
            pInvuln <= 0 &&
            dashTimer <= 0 &&
            !maroReviveUsed
          ) {
            rh.hitPlayer = true;
            if (rh.isFrost) {
              slowTimer = FROST_SLOW_DURATION;
              setSlowSecondsLeft(Math.ceil(FROST_SLOW_DURATION));
            }
            damagePlayer("你被因果懷錶擴散出的時間波紋震倒在雪洞中……");
          }
          if (rh.radius >= rh.maxRadius) {
            ringHazards.splice(i, 1);
          }
        }
      }

      // 5b. Phase 3 Chasing Mushroom Minions
      if (currentPhase === 3) {
        minionSpawnTimer -= dt;
        if (minionSpawnTimer <= 0 && minions.length < 7) {
          minionSpawnTimer = 1.45;
          minions.push({
            x: (Math.random() - 0.5) * 1.2,
            z: 0.92,
            hp: 2,
            maxHp: 2,
            phase: Math.random() * Math.PI * 2,
            hitFlash: 0,
            speed: 0.34 + Math.random() * 0.08,
          });
        }

        for (let i = minions.length - 1; i >= 0; i -= 1) {
          const m = minions[i];
          if (!m) continue;
          m.phase += dt * 9;
          if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);

          const dx = px - m.x;
          const dz = pz - m.z;
          const dist = Math.hypot(dx, dz) || 1;
          m.x += (dx / dist) * m.speed * dt;
          m.z += (dz / dist) * m.speed * 0.72 * dt;

          const hitDist = Math.hypot(px - m.x, (pz - m.z) * 1.35);
          if (dashTimer > 0 && hitDist < 0.22) {
            const mp = project25D(m.x, m.z);
            for (let s = 0; s < 8; s += 1) {
              sparks.push({
                sx: mp.sx,
                sy: mp.sy - 20 * mp.scale,
                vx: (Math.random() - 0.5) * 160,
                vy: (Math.random() - 0.5) * 160,
                life: 0.28,
                color: "#fbbf24",
              });
            }
            minions.splice(i, 1);
            audioEngine.playWoodTap();
          } else if (hitDist < 0.14 && pInvuln <= 0 && dashTimer <= 0) {
            minions.splice(i, 1);
            damagePlayer(
              "你在大罪菌主馬許的菌絲與追蹤蘑菇怪圍攻下力竭倒下……",
            );
          }
        }
      }

      for (let i = bombs.length - 1; i >= 0; i -= 1) {
        const m = bombs[i];
        if (!m) continue;
        m.elapsed += dt;
        if (m.elapsed >= m.duration) {
          bombs.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        if (!s) continue;
        s.sx += s.vx * dt;
        s.sy += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }

      for (let i = ghosts.length - 1; i >= 0; i -= 1) {
        const g = ghosts[i];
        if (!g) continue;
        g.life -= dt;
        if (g.life <= 0) ghosts.splice(i, 1);
      }

      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i]!;
        sw.life -= dt;
        const p = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.r = 8 + (sw.maxR - 8) * (1 - Math.pow(1 - p, 2));
        if (sw.life <= 0) shockwaves.splice(i, 1);
      }

      if (bossHitFlash > 0) bossHitFlash = Math.max(0, bossHitFlash - dt);
      if (bossShake > 0) bossShake = Math.max(0, bossShake - dt);
      if (screenShake > 0) {
        screenShake = Math.max(0, screenShake - dt);
        if (screenShake <= 0) screenShakeAmp = 0;
      }
      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.6);

      // ==================== RENDER 2.5D SCENE ====================
      ctx.save();
      if (screenShake > 0 && screenShakeAmp > 0) {
        ctx.translate(
          (Math.random() - 0.5) * 2 * screenShakeAmp,
          (Math.random() - 0.5) * 2 * screenShakeAmp,
        );
      }
      ctx.clearRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

      // Background Cave
      const bgImg = currentPhase === 1 ? bgCave : bgCaveShattered;
      if (bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.save();
        ctx.filter = "brightness(0.55) contrast(1.08)";
        ctx.drawImage(bgImg, 0, 0, LOGICAL_W, LOGICAL_H);
        ctx.restore();
      } else {
        ctx.fillStyle = "#0e1320";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // 2.5D Perspective Floor Grid
      ctx.save();
      const farLeft = project25D(-1, 1.0);
      const farRight = project25D(1, 1.0);
      const nearLeft = project25D(-1, 0.15);
      const nearRight = project25D(1, 0.15);

      ctx.fillStyle = "rgba(10, 14, 26, 0.45)";
      ctx.beginPath();
      ctx.moveTo(farLeft.sx, farLeft.sy);
      ctx.lineTo(farRight.sx, farRight.sy);
      ctx.lineTo(nearRight.sx, nearRight.sy);
      ctx.lineTo(nearLeft.sx, nearLeft.sy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle =
        currentPhase === 1
          ? "rgba(120, 195, 255, 0.22)"
          : "rgba(255, 110, 110, 0.28)";
      ctx.lineWidth = 1.5;

      // Depth lines
      for (let gx = -1; gx <= 1; gx += 0.5) {
        const pFar = project25D(gx, 1.0);
        const pNear = project25D(gx, 0.15);
        ctx.beginPath();
        ctx.moveTo(pFar.sx, pFar.sy);
        ctx.lineTo(pNear.sx, pNear.sy);
        ctx.stroke();
      }
      // Horizontal Z lines
      for (const gz of [0.2, 0.4, 0.6, 0.8, 1.0]) {
        const pL = project25D(-1, gz);
        const pR = project25D(1, gz);
        ctx.beginPath();
        ctx.moveTo(pL.sx, pL.sy);
        ctx.lineTo(pR.sx, pR.sy);
        ctx.stroke();
      }
      ctx.restore();

      // Ground Hazards (Warning & Active)
      for (const h of hazards) {
        const isWarn = h.warnTimer > 0;
        const progress = isWarn ? 1 - h.warnTimer / h.warnDuration : 1;

        if (h.kind === "lane" || h.kind === "beam") {
          const zBack = Math.min(1.0, h.z + h.rz);
          const zFront = Math.max(0.15, h.z - h.rz);
          const pBL = project25D(h.x - h.rx, zBack);
          const pBR = project25D(h.x + h.rx, zBack);
          const pFR = project25D(h.x + h.rx, zFront);
          const pFL = project25D(h.x - h.rx, zFront);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(pBL.sx, pBL.sy);
          ctx.lineTo(pBR.sx, pBR.sy);
          ctx.lineTo(pFR.sx, pFR.sy);
          ctx.lineTo(pFL.sx, pFL.sy);
          ctx.closePath();

          if (isWarn) {
            if (h.waveOrder !== undefined) {
              const isImminent = h.warnTimer <= 0.85;
              const charge = isImminent
                ? Math.max(0, Math.min(1, 1 - h.warnTimer / 0.85))
                : 0;
              ctx.fillStyle = isImminent
                ? `rgba(250, 204, 21, ${(0.16 + charge * 0.3).toFixed(3)})`
                : "rgba(56, 189, 248, 0.10)";
              ctx.fill();

              // Inner charging progress ribbon on the imminent strip
              if (isImminent && charge > 0.04) {
                const halfRx = h.rx * charge;
                const cBL = project25D(h.x - halfRx, zBack);
                const cBR = project25D(h.x + halfRx, zBack);
                const cFR = project25D(h.x + halfRx, zFront);
                const cFL = project25D(h.x - halfRx, zFront);
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(cBL.sx, cBL.sy);
                ctx.lineTo(cBR.sx, cBR.sy);
                ctx.lineTo(cFR.sx, cFR.sy);
                ctx.lineTo(cFL.sx, cFL.sy);
                ctx.closePath();
                ctx.fillStyle = `rgba(56, 189, 248, ${(0.22 + charge * 0.36).toFixed(3)})`;
                ctx.fill();
                ctx.restore();
              }

              if (!isImminent) {
                ctx.setLineDash([8, 7]);
              }
              ctx.strokeStyle = isImminent
                ? "#fde047"
                : "rgba(186, 230, 253, 0.45)";
              ctx.lineWidth = isImminent ? 3.2 : 1.6;
              if (isImminent) {
                ctx.shadowColor = "#f59e0b";
                ctx.shadowBlur = 12;
              }
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.shadowBlur = 0;

              // High-contrast sequential order & direction badge (① ↓ / ② ↓ / ③ ↓)
              const center = project25D(h.x, h.z);
              const numerals = ["①", "②", "③"] as const;
              const numLabel = numerals[h.waveOrder - 1] ?? `${h.waveOrder}`;
              const arrowLabel = h.waveArrow ?? "";
              const badgeText = isImminent
                ? `${numLabel} ${arrowLabel} 即將凍裂`
                : `${numLabel} ${arrowLabel}`;
              const fontSize = Math.round(13 * center.scale + 7);
              ctx.font = `bold ${fontSize}px "Noto Serif TC", serif`;
              const textW = ctx.measureText(badgeText).width;
              const pillW = textW + 24;
              const pillH = fontSize + 12;

              ctx.fillStyle = isImminent
                ? "rgba(66, 32, 6, 0.9)"
                : "rgba(12, 26, 48, 0.78)";
              ctx.strokeStyle = isImminent
                ? "#fde047"
                : "rgba(186, 230, 253, 0.55)";
              ctx.lineWidth = isImminent ? 2 : 1.3;
              ctx.beginPath();
              ctx.roundRect(
                center.sx - pillW / 2,
                center.sy - pillH / 2,
                pillW,
                pillH,
                pillH / 2,
              );
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = isImminent ? "#fef08a" : "#bae6fd";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(badgeText, center.sx, center.sy + 1);
            } else {
              ctx.fillStyle = h.isFrost
                ? `rgba(56, 189, 248, ${0.15 + progress * 0.25})`
                : `rgba(255, 80, 80, ${0.14 + progress * 0.24})`;
              ctx.fill();
              ctx.strokeStyle = h.isFrost
                ? "rgba(165, 243, 252, 0.85)"
                : "rgba(255, 110, 110, 0.85)";
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          } else {
            if (h.isFrost && bgIceFloor.complete && bgIceFloor.naturalWidth > 0) {
              const minX = Math.min(pBL.sx, pFL.sx);
              const maxX = Math.max(pBR.sx, pFR.sx);
              const minY = pBL.sy;
              const maxY = pFL.sy;
              ctx.save();
              ctx.clip();
              ctx.globalAlpha = 0.92;
              ctx.drawImage(bgIceFloor, minX, minY, maxX - minX, maxY - minY);
              ctx.restore();
              ctx.fillStyle =
                h.kind === "beam"
                  ? "rgba(165, 243, 252, 0.28)"
                  : "rgba(140, 225, 255, 0.24)";
              ctx.fill();
            } else {
              ctx.fillStyle =
                h.kind === "beam"
                  ? "rgba(165, 243, 252, 0.82)"
                  : "rgba(140, 225, 255, 0.72)";
              ctx.fill();
            }
          }
          ctx.restore();
        } else {
          const center = project25D(h.x, h.z);
          const edge = project25D(h.x + h.rx, h.z);
          const radX = Math.abs(edge.sx - center.sx);
          const radY = radX * 0.48;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(center.sx, center.sy, radX, radY, 0, 0, Math.PI * 2);
          ctx.fillStyle = isWarn
            ? h.isFrost
              ? `rgba(56, 189, 248, ${0.14 + progress * 0.24})`
              : `rgba(255, 115, 60, ${0.16 + progress * 0.26})`
            : "rgba(255, 75, 55, 0.78)";
          ctx.fill();
          ctx.strokeStyle = isWarn
            ? h.isFrost
              ? "#bae6fd"
              : "#ffb36b"
            : "#ff4d4d";
          ctx.lineWidth = 2;
          ctx.stroke();

          if (isWarn) {
            const shrink = Math.max(0.16, 1 - progress * 0.84);
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.ellipse(
              center.sx,
              center.sy,
              radX * shrink,
              radY * shrink,
              0,
              0,
              Math.PI * 2,
            );
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.setLineDash([]);
          }

          if (!isWarn) {
            const spikeSrc =
              rootSpikeCutout ??
              (imgRootSpike.complete && imgRootSpike.naturalWidth > 0 ? imgRootSpike : null);
            const maxAct = h.effectKind === "bomb" ? 0.28 : 0.4;
            const expProgress = Math.max(0, Math.min(1, 1 - h.activeTimer / maxAct));
            const expIdx = Math.min(3, Math.floor(expProgress * 4));
            const expSrc = expCutouts[expIdx] ?? null;

            if (h.isFrost && imgFxIceSpike.complete && imgFxIceSpike.naturalWidth > 0) {
              const frameCount = 12;
              const fw = imgFxIceSpike.naturalWidth / frameCount;
              const fh = imgFxIceSpike.naturalHeight;
              const fIdx = Math.min(frameCount - 1, Math.floor(expProgress * frameCount));
              const drawSize = Math.max(radX * 3.4, 175 * center.scale);
              ctx.drawImage(
                imgFxIceSpike,
                fIdx * fw,
                0,
                fw,
                fh,
                center.sx - drawSize / 2,
                center.sy - drawSize * 0.9,
                drawSize,
                drawSize,
              );
            } else if (
              h.effectKind === "bomb" &&
              !expSrc &&
              imgFxGoldFirework.complete &&
              imgFxGoldFirework.naturalWidth > 0
            ) {
              const frameCount = 12;
              const fw = imgFxGoldFirework.naturalWidth / frameCount;
              const fh = imgFxGoldFirework.naturalHeight;
              const fIdx = Math.min(frameCount - 1, Math.floor(expProgress * frameCount));
              const drawSize = radX * 2.6;
              ctx.drawImage(
                imgFxGoldFirework,
                fIdx * fw,
                0,
                fw,
                fh,
                center.sx - drawSize / 2,
                center.sy - drawSize * 0.65,
                drawSize,
                drawSize,
              );
            } else if (h.effectKind === "bomb" && expSrc) {
              const sw = expSrc.width;
              const sh = expSrc.height;
              const drawW = radX * 2.55;
              const drawH = drawW * (sh / Math.max(1, sw));
              ctx.save();
              if (expProgress > 0.78) {
                ctx.globalAlpha = Math.max(0, (1 - expProgress) / 0.22);
              }
              ctx.drawImage(
                expSrc,
                center.sx - drawW / 2,
                center.sy - drawH * 0.82,
                drawW,
                drawH,
              );
              ctx.restore();
            } else if (h.effectKind === "spike" && spikeSrc) {
              const sw = spikeSrc instanceof HTMLCanvasElement ? spikeSrc.width : spikeSrc.naturalWidth;
              const sh = spikeSrc instanceof HTMLCanvasElement ? spikeSrc.height : spikeSrc.naturalHeight;
              const pop = Math.min(1, (1 - h.activeTimer / 0.4) * 3.5 + 0.25);
              const drawW = radX * 2.1;
              const drawH = drawW * (sh / Math.max(1, sw)) * pop;
              ctx.drawImage(
                spikeSrc,
                center.sx - drawW / 2,
                center.sy - drawH * 0.85,
                drawW,
                drawH,
              );
            } else {
              // Erupting spikes/roots
              ctx.fillStyle = "#ff8552";
              for (let k = -2; k <= 2; k += 1) {
                ctx.beginPath();
                ctx.moveTo(center.sx + k * 12 - 6, center.sy);
                ctx.lineTo(center.sx + k * 12, center.sy - 48 * center.scale);
                ctx.lineTo(center.sx + k * 12 + 6, center.sy);
                ctx.closePath();
                ctx.fill();
              }
            }
          }
          ctx.restore();
        }
      }

      // Expanding Clockwork Shock Rings on Ground
      for (const rh of ringHazards) {
        const center = project25D(rh.cx, rh.cz);
        const edgeX = project25D(rh.cx + rh.radius, rh.cz);
        const radX = Math.max(12, Math.abs(edgeX.sx - center.sx));
        const radY = radX * 0.44;
        ctx.save();
        if (rh.warnTimer > 0) {
          const p = 1 - rh.warnTimer / rh.warnDuration;
          ctx.strokeStyle = rh.color;
          ctx.globalAlpha = 0.45 + p * 0.5;
          ctx.setLineDash([8, 6]);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(center.sx, center.sy, 42 * center.scale, 18 * center.scale, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = rh.color;
          ctx.beginPath();
          ctx.arc(center.sx, center.sy, 8 * center.scale * (0.6 + p * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.shadowColor = rh.color;
          ctx.shadowBlur = 18;
          ctx.strokeStyle = rh.color;
          ctx.lineWidth = 10 * center.scale + 4;
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.ellipse(center.sx, center.sy, radX, radY, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.ellipse(center.sx, center.sy, radX, radY, 0, 0, Math.PI * 2);
          ctx.stroke();

          if (rh.radius < 0.42) {
            const burstImg =
              rh.color === "#38bdf8" || rh.color === "#7dd3fc"
                ? imgFxGoldFrostBurst
                : imgFxGoldFirework;
            if (burstImg.complete && burstImg.naturalWidth > 0) {
              const frameCount = 12;
              const fw = burstImg.naturalWidth / frameCount;
              const fh = burstImg.naturalHeight;
              const fIdx = Math.min(
                frameCount - 1,
                Math.floor((rh.radius / 0.42) * frameCount),
              );
              const drawSize = 150 * center.scale;
              ctx.globalAlpha = Math.max(0.15, 1 - rh.radius / 0.42);
              ctx.drawImage(
                burstImg,
                fIdx * fw,
                0,
                fw,
                fh,
                center.sx - drawSize / 2,
                center.sy - drawSize * 0.55,
                drawSize,
                drawSize,
              );
            }
          }
        }
        ctx.restore();
      }

      // Sweeping Monster Claws — Ground Path Telegraph & Raked Slash Ribbons
      for (const sb of sweepingBeams) {
        const pBL = project25D(sb.x - sb.halfWidth, 1.0);
        const pBR = project25D(sb.x + sb.halfWidth, 1.0);
        const pFR = project25D(sb.x + sb.halfWidth, 0.15);
        const pFL = project25D(sb.x - sb.halfWidth, 0.15);
        const pMid = project25D(sb.x, 0.54);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pBL.sx, pBL.sy);
        ctx.lineTo(pBR.sx, pBR.sy);
        ctx.lineTo(pFR.sx, pFR.sy);
        ctx.lineTo(pFL.sx, pFL.sy);
        ctx.closePath();

        if (sb.warnTimer > 0) {
          const p = 1 - sb.warnTimer / sb.warnDuration;
          ctx.fillStyle =
            sb.clawVariant === 3
              ? `rgba(225, 29, 72, ${(0.16 + p * 0.24).toFixed(3)})`
              : `rgba(56, 189, 248, ${(0.14 + p * 0.24).toFixed(3)})`;
          ctx.fill();
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = sb.color;
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.setLineDash([]);

          // Directional chevron sweep indicator on the floor
          const dirSign = sb.vx >= 0 ? 1 : -1;
          ctx.fillStyle = sb.clawVariant === 3 ? "#fde047" : "#e0f2fe";
          ctx.shadowColor = sb.glow;
          ctx.shadowBlur = 10;
          ctx.font = 'bold 26px "Noto Serif TC", serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            dirSign > 0 ? "» » »" : "« « «",
            pMid.sx + dirSign * 64,
            pMid.sy,
          );
        } else {
          // Glowing ground danger footprint directly beneath the sweeping claw
          ctx.shadowColor = sb.glow;
          ctx.shadowBlur = 20;
          ctx.fillStyle =
            sb.clawVariant === 3
              ? "rgba(190, 24, 93, 0.34)"
              : "rgba(56, 189, 248, 0.32)";
          ctx.fill();
          ctx.strokeStyle = sb.color;
          ctx.lineWidth = 2.4;
          ctx.stroke();

          // Three glowing parallel claw-rake slash trails behind the sweeping hand
          const trailLen = -Math.sign(sb.vx) * 0.38;
          for (const zSlash of [0.32, 0.54, 0.76]) {
            const headPt = project25D(sb.x, zSlash);
            const tailPt = project25D(sb.x + trailLen, zSlash);
            const slashGrad = ctx.createLinearGradient(
              tailPt.sx,
              tailPt.sy,
              headPt.sx,
              headPt.sy,
            );
            slashGrad.addColorStop(0, "rgba(0,0,0,0)");
            slashGrad.addColorStop(
              0.65,
              sb.clawVariant === 3
                ? "rgba(244, 63, 94, 0.72)"
                : "rgba(125, 211, 252, 0.72)",
            );
            slashGrad.addColorStop(1, "rgba(255, 255, 255, 0.92)");
            ctx.strokeStyle = slashGrad;
            ctx.lineWidth = 5.5 * headPt.scale;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(tailPt.sx, tailPt.sy);
            ctx.lineTo(headPt.sx, headPt.sy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Boss Portrait at Far Altar (z = 1.02)
      const bossSource =
        currentPhase === 1
          ? (boss1Cutout ?? imgBoss1)
          : currentPhase === 2
            ? (boss2Cutout ?? imgBoss2)
            : (boss3Cutout ?? imgBoss3);
      const bossRaw =
        currentPhase === 1 ? imgBoss1 : currentPhase === 2 ? imgBoss2 : imgBoss3;
      const bossBase = project25D(0, 1.02);
      const bobY = Math.sin(t * 2.4) * 7;
      const shakeX = bossShake > 0 ? (Math.random() - 0.5) * 14 : 0;

      // Rotating ritual halo behind Boss (clipped to a clean circle)
      const sigilSource = sigilCutout ?? imgSigil;
      if (imgSigil.complete && imgSigil.naturalWidth > 0 && !isCastingSkill) {
        const haloR = currentPhase === 1 ? 112 : currentPhase === 2 ? 124 : 136;
        ctx.save();
        ctx.translate(
          bossBase.sx + shakeX,
          bossBase.sy - (currentPhase === 3 ? 168 : 148) + bobY,
        );
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.clip();
        ctx.rotate(t * (currentPhase === 1 ? 0.35 : currentPhase === 2 ? 0.75 : 1.15));
        ctx.globalAlpha = currentPhase === 1 ? 0.62 : currentPhase === 2 ? 0.85 : 0.96;
        ctx.drawImage(sigilSource, -(haloR + 6), -(haloR + 6), (haloR + 6) * 2, (haloR + 6) * 2);
        ctx.restore();
      }

      // Hide idle Boss sprite while skill animation replaces it!
      if (bossRaw.complete && bossRaw.naturalWidth > 0 && !isCastingSkill) {
        const drawH = currentPhase === 1 ? 275 : currentPhase === 2 ? 310 : 335;
        const drawW = (bossRaw.naturalWidth / bossRaw.naturalHeight) * drawH;
        const footOffset = currentPhase === 3 ? 4 : 10;
        ctx.save();
        if (bossHitFlash > 0) {
          ctx.filter = "brightness(1.85) contrast(1.1)";
        }
        ctx.drawImage(
          bossSource,
          bossBase.sx - drawW / 2 + shakeX,
          bossBase.sy - drawH + footOffset + bobY,
          drawW,
          drawH,
        );
        ctx.restore();
      }

      // Flying Mushroom Bombs (parabolic arc)
      for (const m of bombs) {
        const u = Math.min(1, m.elapsed / m.duration);
        const cx = m.startX + (m.targetX - m.startX) * u;
        const cz = m.startZ + (m.targetZ - m.startZ) * u;
        const p = project25D(cx, cz);
        const arcHeight = Math.sin(u * Math.PI) * 155 * p.scale;

        ctx.save();
        const bombSrc =
          bombCutout ?? (imgBomb.complete && imgBomb.naturalWidth > 0 ? imgBomb : null);
        if (bombSrc) {
          const sw = bombSrc instanceof HTMLCanvasElement ? bombSrc.width : bombSrc.naturalWidth;
          const sh = bombSrc instanceof HTMLCanvasElement ? bombSrc.height : bombSrc.naturalHeight;
          const drawH = (56 + u * 20) * p.scale;
          const drawW = drawH * (sw / Math.max(1, sh));
          ctx.translate(p.sx, p.sy - arcHeight);
          ctx.rotate((u - 0.5) * 0.55);
          ctx.shadowColor = "#ff9f43";
          ctx.shadowBlur = 12;
          ctx.drawImage(bombSrc, -drawW / 2, -drawH * 0.55, drawW, drawH);
        } else {
          ctx.fillStyle = "#ff6b35";
          ctx.shadowColor = "#ff9f43";
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - arcHeight, 13 * p.scale, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = "#fff1d0";
          ctx.fillRect(p.sx - 4 * p.scale, p.sy - arcHeight, 8 * p.scale, 10 * p.scale);
        }
        ctx.restore();
      }

      // Phase 3 Chasing Mushroom Minions
      for (const m of minions) {
        const mp = project25D(m.x, m.z);
        const hop = Math.abs(Math.sin(m.phase)) * 8 * mp.scale;
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.beginPath();
        ctx.ellipse(mp.sx, mp.sy, 24 * mp.scale, 8 * mp.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        const minionSrc =
          minionCutout ??
          (imgMinion.complete && imgMinion.naturalWidth > 0 ? imgMinion : null);
        if (minionSrc) {
          const sw = minionSrc instanceof HTMLCanvasElement ? minionSrc.width : minionSrc.naturalWidth;
          const sh = minionSrc instanceof HTMLCanvasElement ? minionSrc.height : minionSrc.naturalHeight;
          const drawH = 68 * mp.scale;
          const drawW = drawH * (sw / Math.max(1, sh));
          const facing = px >= m.x ? -1 : 1;
          ctx.translate(mp.sx, mp.sy - hop);
          ctx.scale(facing, 1);
          if (m.hitFlash > 0) {
            ctx.filter = "brightness(1.9) contrast(1.1)";
          }
          ctx.drawImage(minionSrc, -drawW / 2, -drawH, drawW, drawH);
        } else {
          // Fallback geometric minion
          ctx.fillStyle = m.hitFlash > 0 ? "#ffffff" : "#fef3c7";
          ctx.beginPath();
          ctx.roundRect(
            mp.sx - 8 * mp.scale,
            mp.sy - 20 * mp.scale - hop,
            16 * mp.scale,
            18 * mp.scale,
            4 * mp.scale,
          );
          ctx.fill();

          ctx.fillStyle = m.hitFlash > 0 ? "#fde047" : "#ef4444";
          ctx.beginPath();
          ctx.arc(
            mp.sx,
            mp.sy - 20 * mp.scale - hop,
            17 * mp.scale,
            Math.PI,
            0,
          );
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Enemy Projectiles (Frost Fan / Spore Spiral / Phase 3 Arcane Nova)
      for (const ep of enemyProjectiles) {
        if (ep.delay > 0) continue;
        const p = project25D(ep.x, ep.z);
        const tail = project25D(ep.x - ep.vx * 0.08, Math.min(1.04, ep.z - ep.vz * 0.08));
        const r = Math.max(6, ep.radius * 185 * p.scale);
        ctx.save();
        // Glowing comet tail
        const tailGrad = ctx.createLinearGradient(
          tail.sx,
          tail.sy - 20 * tail.scale,
          p.sx,
          p.sy - 20 * p.scale,
        );
        tailGrad.addColorStop(0, "rgba(0,0,0,0)");
        tailGrad.addColorStop(1, ep.glow);
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = r * 1.1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tail.sx, tail.sy - 20 * tail.scale);
        ctx.lineTo(p.sx, p.sy - 20 * p.scale);
        ctx.stroke();

        // Outer aura & bright core
        ctx.shadowColor = ep.glow;
        ctx.shadowBlur = 16;
        ctx.fillStyle = ep.color;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy - 20 * p.scale, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy - 20 * p.scale, r * 0.45, 0, Math.PI * 2);
        ctx.fill();

        const projFx = ep.isFrost
          ? ep.radius >= 0.068
            ? imgFxIceComet
            : imgFxFrostOrb
          : ep.color === "#fde047"
            ? imgFxGoldFirework
            : imgFxGoldFrostBurst;
        if (projFx.complete && projFx.naturalWidth > 0) {
          const frameCount = 12;
          const fw = projFx.naturalWidth / frameCount;
          const fh = projFx.naturalHeight;
          const fIdx = Math.floor((now * 0.024) % frameCount);
          const ang = Math.atan2(
            p.sy - 20 * p.scale - (tail.sy - 20 * tail.scale),
            p.sx - tail.sx,
          );
          const drawSize = Math.max(52, r * 5.2);
          ctx.translate(p.sx, p.sy - 20 * p.scale);
          ctx.rotate(ang + Math.PI);
          ctx.drawImage(
            projFx,
            fIdx * fw,
            0,
            fw,
            fh,
            -drawSize / 2,
            -drawSize / 2,
            drawSize,
            drawSize,
          );
        }
        ctx.restore();
      }

      // Player Bolts
      for (const b of bolts) {
        const p = project25D(b.x, b.z);
        ctx.save();
        if (b.isHoming) {
          ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
          ctx.shadowColor = "#38bdf8";
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - 20 * p.scale, 10 * p.scale, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#e0f2fe";
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - 20 * p.scale, 5.5 * p.scale, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "#ffe699";
          ctx.shadowColor = "#f5c065";
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - 20 * p.scale, 7 * p.scale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Dash Ghosts
      for (const g of ghosts) {
        const p = project25D(g.x, g.z);
        ctx.save();
        ctx.globalAlpha = g.life * 2.2;
        ctx.fillStyle = "#f5c065";
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy - 24 * p.scale, 14 * p.scale, 24 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Player Character (8-bit Sprite)
      const pProj = project25D(px, pz);
      const pScale = pProj.scale;
      const walkBob = Math.abs(Math.sin(pWalkPhase)) * 4 * pScale;

      ctx.save();
      if (pInvuln > 0 && Math.floor(t * 16) % 2 === 0) {
        ctx.globalAlpha = 0.42;
      }
      // Ground shadow (turns icy blue when slowed)
      ctx.fillStyle =
        slowTimer > 0 ? "rgba(80, 195, 255, 0.52)" : "rgba(0, 0, 0, 0.48)";
      ctx.beginPath();
      ctx.ellipse(pProj.sx, pProj.sy, 22 * pScale, 8 * pScale, 0, 0, Math.PI * 2);
      ctx.fill();

      const pSprite = playerCutout ?? (imgPlayer.complete && imgPlayer.naturalWidth > 0 ? imgPlayer : null);
      if (pSprite) {
        const sprW =
          pSprite instanceof HTMLCanvasElement
            ? pSprite.width
            : pSprite.naturalWidth;
        const sprH =
          pSprite instanceof HTMLCanvasElement
            ? pSprite.height
            : pSprite.naturalHeight;
        const drawH = 84 * pScale;
        const drawW = drawH * (sprW / Math.max(1, sprH));
        ctx.translate(pProj.sx, pProj.sy - walkBob);
        ctx.scale(pFacing, 1);
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = "rgba(251, 191, 36, 0.45)";
        ctx.shadowBlur = 10;
        ctx.drawImage(pSprite, -drawW / 2, -drawH, drawW, drawH);
      }
      ctx.restore();

      // Maro Blessing Blue Aura Shield (active after Maro revives/blesses the player)
      if (maroReviveUsed) {
        const shieldCx = pProj.sx;
        const shieldCy = pProj.sy - 42 * pScale - walkBob;
        const pulseR = (52 + Math.sin(t * 4.5) * 4) * pScale;
        ctx.save();
        const aura = ctx.createRadialGradient(
          shieldCx,
          shieldCy,
          pulseR * 0.25,
          shieldCx,
          shieldCy,
          pulseR * 1.15,
        );
        aura.addColorStop(0, "rgba(186, 230, 253, 0.08)");
        aura.addColorStop(0.65, "rgba(56, 189, 248, 0.28)");
        aura.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(shieldCx, shieldCy, pulseR * 1.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(125, 211, 252, 0.82)";
        ctx.lineWidth = 2.4;
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(shieldCx, shieldCy, pulseR * 0.9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.translate(shieldCx, shieldCy);
        ctx.rotate(t * 1.4);
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR * 0.78, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Colossal Monstrous Sweeping Claws (rendered over the 2.5D battlefield with motion afterimages)
      for (const sb of sweepingBeams) {
        const clawImg =
          sb.clawVariant === 3
            ? imgClaw3
            : sb.clawVariant === 2
              ? imgClaw2
              : imgClaw1;
        if (!clawImg.complete || clawImg.naturalWidth <= 0) continue;

        const dirSign = sb.vx >= 0 ? 1 : -1;
        const isWarn = sb.warnTimer > 0;
        const warnProg = isWarn ? 1 - sb.warnTimer / sb.warnDuration : 1;
        const anchor = project25D(sb.x, 0.52);
        const clawW = sb.clawVariant === 3 ? 370 : 340;
        const clawH =
          clawW * (clawImg.naturalHeight / Math.max(1, clawImg.naturalWidth));

        // Ground shadow beneath the looming hand
        ctx.save();
        ctx.fillStyle = "rgba(4, 6, 12, 0.52)";
        ctx.beginPath();
        ctx.ellipse(
          anchor.sx,
          anchor.sy + 48,
          clawW * 0.38,
          28,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();

        // Motion-blur afterimage echoes while actively raking across the battlefield
        if (!isWarn) {
          for (const [lag, alpha] of [
            [0.16, 0.18],
            [0.08, 0.34],
          ] as const) {
            const ghostAnchor = project25D(sb.x - sb.vx * lag, 0.52);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(ghostAnchor.sx, ghostAnchor.sy - 36);
            ctx.scale(dirSign, 1);
            ctx.filter =
              sb.clawVariant === 3
                ? "hue-rotate(-10deg) brightness(1.3)"
                : "brightness(1.25)";
            ctx.drawImage(clawImg, -clawW * 0.58, -clawH * 0.5, clawW, clawH);
            ctx.restore();
          }
        }

        // Main colossal claw sprite (pulled back & trembling during windup, lunging forward during sweep)
        const pullback = isWarn ? -dirSign * (1 - warnProg) * 52 : 0;
        const jitterX = isWarn ? Math.sin(t * 42) * 4 : 0;
        const jitterY = isWarn ? Math.cos(t * 36) * 3 : Math.sin(t * 14) * 7;
        const tilt = isWarn
          ? -0.14 * (1 - warnProg)
          : 0.06 + Math.sin(t * 14) * 0.05;

        ctx.save();
        ctx.globalAlpha = isWarn ? 0.35 + warnProg * 0.65 : 1;
        ctx.translate(anchor.sx + pullback + jitterX, anchor.sy - 36 + jitterY);
        ctx.scale(dirSign, 1);
        ctx.rotate(tilt);
        ctx.shadowColor = sb.glow;
        ctx.shadowBlur = isWarn ? 22 : 30;
        ctx.drawImage(clawImg, -clawW * 0.58, -clawH * 0.5, clawW, clawH);
        ctx.restore();
      }

      // Expanding Arena Shockwaves
      for (const sw of shockwaves) {
        const p = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = p * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3.5 * p + 1;
        ctx.beginPath();
        ctx.arc(sw.sx, sw.sy, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Hit Sparks
      for (const s of sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life * 2.5);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.sx, s.sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Mouse Aim Reticle
      ctx.save();
      ctx.strokeStyle = "rgba(255, 224, 140, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aimX, aimY, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(aimX, aimY, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe699";
      ctx.fill();
      ctx.restore();

      // Impact / Arcane Flash Overlay
      if (flashAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = flashColor;
        ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        ctx.restore();
      }

      ctx.restore();

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (cutinTimer !== null) window.clearTimeout(cutinTimer);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [inIntro, controlsConfirmed, playerGender]);

  const cutinMeta = activeCutin ? BOSS_SKILL_META[activeCutin.kind] : null;
  const cutinSrc =
    phase === 3 && cutinMeta ? SCENE_ASSETS.bossSkillPhase3 : cutinMeta?.src;
  const showBossHud = !inIntro || currentIntro?.mood === "dark";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="最終 Boss 戰：2.5D 破除永冬法陣"
      className="fixed inset-0 z-[68] flex items-center justify-center bg-[#060912]/95 p-2 backdrop-blur-sm sm:p-4"
    >
      <div
        className={`relative flex ${
          inIntro
            ? "w-full max-w-[min(96vw,calc((100dvh-18.5rem)*16/9))] max-h-[calc(100dvh-1.5rem)] rounded-3xl"
            : `${BATTLE_4_3_SHELL_CLASS} rounded-2xl`
        } flex-col overflow-hidden border border-[#7a4b4b]/60 bg-[#0d111a] shadow-[0_0_80px_rgba(0,0,0,0.9)] ${
          inIntro && forceStage === "shattering"
            ? "animate-[dialogue-jolt_420ms_ease-out]"
            : ""
        }`}
      >
        {bossReveal && (
          <AreaRevealOverlay
            reveal={bossReveal}
            onDone={() => setBossReveal(null)}
          />
        )}
        {/* Top Battle HUD (revealed after the Mushroom Spirit changes face) */}
        {showBossHud && (
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#151b2b] px-3 py-2.5 text-parchment sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <span className="shrink-0 font-(--font-serif-story) text-xs font-bold text-[#ff9b85] sm:text-sm md:text-base">
                {phase === 1
                  ? "階段一：拒絕春天的馬許"
                  : phase === 2
                    ? "階段二：執念菌主・馬許"
                    : "階段三：大罪菌主・馬許"}
              </span>
              <span className="shrink-0 text-xs text-white/85">
                意志：{"♥".repeat(playerHp)}
                {"♡".repeat(Math.max(0, MAX_PLAYER_HP - playerHp))}
              </span>
              <span className="inline-block min-w-[6.25rem] shrink-0 text-xs tabular-nums text-amber-glow/85">
                閃避：{dashReadyPct >= 100 ? "就緒 (Space)" : `${dashReadyPct}%`}
              </span>
              {canMaroRevive && (
                <span className="hidden shrink-0 rounded-full border border-[#7dd3fc]/50 bg-[#0c4a6e]/65 px-2 py-0.5 text-[11px] font-bold text-[#bae6fd] sm:inline-block">
                  ✦ 馬羅守護就緒
                </span>
              )}
              <span
                className={`hidden min-w-[6rem] shrink-0 rounded-full border px-2 py-0.5 text-center text-[11px] font-bold tabular-nums transition-opacity md:inline-block ${
                  slowSecondsLeft > 0
                    ? "border-[#67e8f9]/60 bg-[#083344]/85 text-[#a5f3fc] opacity-100"
                    : "border-transparent bg-transparent text-transparent opacity-0"
                }`}
              >
                ❄ 緩速 -35% ({slowSecondsLeft}s)
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-block min-w-[7rem] text-right font-mono text-xs font-semibold tabular-nums text-[#ff9b85]">
                  BOSS HP ({bossHp}/{MAX_BOSS_HP})
                </span>
                <div className="h-3 w-28 overflow-hidden rounded-full border border-white/15 bg-[#2a1216] sm:w-36 md:w-44">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b91c1c] to-[#f59e0b] transition-[width] duration-75"
                    style={{ width: `${(bossHp / MAX_BOSS_HP) * 100}%` }}
                  />
                </div>
              </div>
              <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 font-mono text-xs tabular-nums text-amber-glow">
                LOOP #{loopCount}
              </span>
            </div>
          </div>
        )}

        {/* 2.5D Arena Canvas / Pre-Battle 16:9 Story Stage */}
        <div
          className={`relative w-full shrink-0 select-none ${
            inIntro
              ? `aspect-[16/9] ${forceStage !== "idle" ? "z-30 overflow-visible" : "overflow-hidden"}`
              : "aspect-[4/3] cursor-crosshair overflow-hidden"
          }`}
        >
          <canvas
            ref={canvasRef}
            className={`block size-full ${inIntro ? "hidden" : ""}`}
          />

          {/* Pre-Battle Story Stage Backdrop & Mash Sprite (absolute inset-0 prevents intrinsic image height from inflating aspect-[16/9]) */}
          {inIntro && currentIntro && (
            <div className="absolute inset-0 bg-[#090d16]">
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <img
                  src={SCENE_ASSETS.cave}
                  alt="永冬祭壇洞窟"
                  draggable={false}
                  className={`absolute inset-0 size-full object-cover transition-all duration-700 ${
                    currentIntro.mood === "dark"
                      ? "scale-105 brightness-50 saturate-150"
                      : "brightness-85"
                  }`}
                />
                <SnowfallOverlay flakeCount={currentIntro.mood === "dark" ? 55 : 32} className="z-10" />
                <div
                  className={`pointer-events-none absolute inset-0 transition-colors duration-500 ${
                    currentIntro.mood === "dark"
                      ? "bg-[radial-gradient(circle_at_center,rgba(120,10,10,0.22)_0%,rgba(6,4,10,0.82)_80%)]"
                      : "bg-gradient-to-t from-[#090d16]/90 via-transparent to-[#090d16]/35"
                  }`}
                />
              </div>

              {/* Mushroom Spirit Sprite */}
              <div
                className={`pointer-events-none absolute inset-0 flex items-center justify-center pt-3 ${
                  forceStage !== "idle" ? "z-30" : "z-10"
                }`}
              >
                {(() => {
                  const spriteSrc =
                    forceStage !== "idle"
                      ? introSprites.reach
                      : currentIntro.mood === "dark"
                        ? introSprites.dark
                        : introSprites.happy;
                  if (!spriteSrc) return null;
                  return (
                    <img
                      key={forceStage !== "idle" ? "reach" : currentIntro.mood}
                      src={spriteSrc}
                      alt={
                        forceStage !== "idle"
                          ? "伸手強行按下進入戰鬥按鈕的馬許"
                          : currentIntro.mood === "dark"
                            ? "神情驟變的馬許"
                            : "微笑說話的馬許"
                      }
                      draggable={false}
                      className={`relative z-10 h-[78%] w-auto object-contain transition-all duration-500 ease-out ${
                        forceStage === "pressed"
                          ? "translate-x-[18%] translate-y-[22%] scale-110 drop-shadow-[0_0_38px_rgba(220,38,38,0.78)]"
                          : forceStage === "reaching"
                            ? "translate-x-[16%] translate-y-[16%] scale-108 drop-shadow-[0_0_34px_rgba(220,38,38,0.68)]"
                            : forceStage === "shattering"
                              ? "translate-x-[8%] translate-y-[12%] scale-106 drop-shadow-[0_0_36px_rgba(239,68,68,0.75)]"
                              : currentIntro.mood === "dark"
                                ? "scale-105 drop-shadow-[0_0_32px_rgba(220,38,38,0.55)]"
                                : "drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
                      }`}
                    />
                  );
                })()}
              </div>
            </div>
          )}

          {/* Pre-Battle Controls Guide Overlay (blocks battle until player confirms) */}
          {showControlsGuide && (
            <div className="animate-fade-in-story absolute inset-0 z-40 flex items-center justify-center bg-[#060912]/88 p-4 backdrop-blur-sm sm:p-6">
              <img
                src={SCENE_ASSETS.cave}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full object-cover opacity-25"
              />
              <div className="relative z-10 flex w-full max-w-2xl flex-col items-center rounded-3xl border border-amber-glow/45 bg-[#121622]/95 p-6 text-center text-parchment shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-8">
                <span className="inline-block rounded-full border border-amber-glow/45 bg-amber-glow/15 px-3.5 py-0.5 text-xs font-bold tracking-widest text-amber-glow">
                  最終決戰・操作說明
                </span>
                <h3 className="mt-2.5 font-(--font-serif-story) text-xl font-bold text-parchment sm:text-2xl">
                  準備迎接馬許的審判
                </h3>
                <p className="mt-1 text-xs text-parchment/75 sm:text-sm">
                  請先確認以下戰鬥操作，按下按鈕後才會正式開始戰鬥
                </p>

                <div className="mt-5 grid w-full gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                    <div className="text-xs font-bold tracking-wider text-[#93c5fd]">
                      移動走位
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-xs font-bold text-amber-glow">
                      <span className="rounded-md border border-amber-glow/35 bg-black/45 px-2 py-0.5">
                        WASD
                      </span>
                      <span className="rounded-md border border-amber-glow/35 bg-black/45 px-2 py-0.5">
                        方向鍵
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-parchment/80">
                      前後左右閃避地面紅圈、冰裂斬與蘑菇孢子。
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                    <div className="text-xs font-bold tracking-wider text-[#fde047]">
                      衝刺閃避（無敵）
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-xs font-bold text-amber-glow">
                      <span className="rounded-md border border-amber-glow/35 bg-black/45 px-2 py-0.5">
                        Space
                      </span>
                      <span className="rounded-md border border-amber-glow/35 bg-black/45 px-2 py-0.5">
                        Shift
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-parchment/80">
                      發動短暫無敵衝刺，緊急穿過危險彈幕。
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                    <div className="text-xs font-bold tracking-wider text-[#fca5a5]">
                      射擊與破陣
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-xs font-bold text-amber-glow">
                      <span className="rounded-md border border-amber-glow/35 bg-black/45 px-2 py-0.5">
                        滑鼠左鍵
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-parchment/80">
                      長按或點擊射擊馬許並可擊落空中彈幕；出現金色魔法陣時請直接點擊擊破。
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playWoodTap();
                    setControlsConfirmed(true);
                  }}
                  className="mt-6 cursor-pointer rounded-xl bg-gradient-to-r from-[#d97706] to-[#f59e0b] px-8 py-3 text-sm font-bold text-[#1a0f07] shadow-[0_0_28px_rgba(245,158,11,0.5)] transition hover:scale-105 sm:text-base"
                >
                  了解操作，開始戰鬥 ▶
                </button>
              </div>
            </div>
          )}

          {/* Phase 1 Non-Spoiler Skill Alert Banner */}
          {!inIntro && phase === 1 && phase1Banner && !activeCutin && (
            <div className="animate-fade-in-story pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-sky-300/65 bg-[#0a1324]/90 px-5 py-1.5 text-xs font-bold tracking-widest text-[#bae6fd] shadow-xl backdrop-blur-sm sm:text-sm">
              ✦ {phase1Banner}
            </div>
          )}

          {/* Skill Animation (True 8-bit Alpha Animated WebP seamlessly grounded on the altar) */}
          {activeCutin && cutinMeta && cutinSrc && (
            <>
              <div
                style={{
                  left: "50%",
                  bottom: phase === 3 ? "51%" : "49%",
                  height: phase === 3 ? "47%" : "49%",
                }}
                className="pointer-events-none absolute z-20 flex -translate-x-1/2 items-end justify-center"
              >
                <img
                  key={`${activeCutin.kind}-${activeCutin.id}`}
                  src={cutinSrc}
                  alt={cutinMeta.label}
                  draggable={false}
                  className={
                    phase === 3
                      ? "h-full w-auto object-contain drop-shadow-[0_0_26px_rgba(192,132,252,0.55)]"
                      : "h-full w-auto object-contain drop-shadow-[0_0_22px_rgba(125,211,252,0.45)]"
                  }
                />
              </div>

              {randomSigils.length === 0 && (
                <div className="animate-fade-in-story pointer-events-none absolute top-3.5 left-1/2 z-30 -translate-x-1/2">
                  <span
                    className={`inline-block rounded-full border bg-[#090d16]/88 px-4 py-1 text-xs font-bold tracking-wider shadow-xl backdrop-blur-sm sm:text-sm ${cutinMeta.colorClass}`}
                  >
                    {cutinMeta.label}
                  </span>
                </div>
              )}
            </>
          )}

          {/* Boss Dialogue Banner (Active Combat Only) */}
          {!inIntro && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
              <div className="max-w-xl rounded-xl border border-[#f87171]/35 bg-[#160a0d]/90 px-4 py-2 text-center font-(--font-serif-story) text-xs text-[#fecaca] shadow-lg sm:text-sm">
                {bossLine}
              </div>
            </div>
          )}

          {/* 4 Random Clickable Magic Circles Skill */}
          {randomSigils.length > 0 && (
            <>
              <div
                style={{ left: "50%", top: "7%" }}
                className="pointer-events-none absolute z-30 -translate-x-1/2 rounded-full border border-[#facc15]/80 bg-[#1c1406]/90 px-4 py-1 text-xs font-bold text-[#fde047] shadow-[0_0_20px_rgba(250,204,21,0.45)]"
              >
                ⏳ 點擊擊破 4 個魔法陣（剩 {randomSigils.length} 個 ·{" "}
                {sigilTimeLeft.toFixed(1)}s，失敗血量減半！）
              </div>

              {randomSigils.map((sigil) => (
                <button
                  key={sigil.id}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sigilShatterHandlerRef.current?.(sigil.id);
                  }}
                  style={{ left: `${sigil.leftPct}%`, top: `${sigil.topPct}%` }}
                  className="group absolute z-30 -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:outline-none"
                >
                  <img
                    src={SCENE_ASSETS.bossSigil}
                    alt="封印魔法陣"
                    draggable={false}
                    className="size-16 animate-spin rounded-full border-2 border-[#fde047] shadow-[0_0_28px_rgba(250,204,21,0.85)] transition group-hover:scale-110 group-active:scale-90 sm:size-20"
                    style={{ animationDuration: "5s" }}
                  />
                </button>
              ))}
            </>
          )}

          {/* Full-screen emergency berserk warning before switching to 2D final battle */}
          {victoryDefeatBeat && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-fade-in-story fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-[#120307]/92 px-6 text-center backdrop-blur-sm"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.28)_0%,rgba(127,29,29,0.12)_48%,rgba(0,0,0,0.92)_100%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-[repeating-linear-gradient(-45deg,#dc2626,#dc2626_18px,#140507_18px,#140507_36px)] opacity-85"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-[repeating-linear-gradient(-45deg,#dc2626,#dc2626_18px,#140507_18px,#140507_36px)] opacity-85"
              />
              <div className="relative z-10 max-w-2xl rounded-2xl border-2 border-red-500/75 bg-[#1b050a]/90 px-8 py-8 shadow-[0_0_80px_rgba(239,68,68,0.55)]">
                <span className="inline-flex animate-pulse items-center gap-2 rounded-full border border-red-400/70 bg-red-600/25 px-4 py-1 text-xs font-extrabold tracking-[0.28em] text-red-300">
                  ⚠ CRITICAL WARNING · 臨界暴走警報
                </span>
                <h2 className="mt-4 font-serif-story text-3xl font-black tracking-[0.14em] text-red-100 drop-shadow-[0_0_24px_rgba(239,68,68,0.85)] sm:text-4xl">
                  崩潰的馬許即將狂暴化！
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-red-200/90 sm:text-base">
                  永冬法陣碎裂的瞬間，失控的菌絲與殘骸徹底吞噬了馬許的理智——
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-black/55 px-4 py-2 text-xs font-bold tracking-[0.18em] text-amber-200">
                  切換為 2D 決戰模式 · 迎戰「終焉殘軀・馬許」
                </div>
              </div>
            </div>
          )}

          {/* Phase-Checkpoint Retry Overlay */}
          {defeatedReason && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-50 flex items-center justify-center bg-[#060910]/90 p-5 backdrop-blur-sm"
            >
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-[#ff7b7b]/45 bg-[#121622] p-6 text-center text-parchment shadow-2xl">
                <h3 className="font-(--font-serif-story) text-lg font-bold text-[#ff9b85]">
                  意志暫時潰散……（第 {phase} 階段）
                </h3>
                <p className="text-sm leading-relaxed text-parchment/85">
                  {defeatedReason}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDefeatedReason(null);
                      phaseRetryResumeRef.current?.();
                    }}
                    className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2.5 text-sm font-bold text-parchment shadow transition hover:bg-amber-warm/90"
                  >
                    從第 {phase} 階段重新挑戰（再試一次）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reason = defeatedReason;
                      setDefeatedReason(null);
                      onDefeatRef.current(reason);
                    }}
                    className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
                  >
                    接受終局（進入軀殼結局）
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Phase 2 Fourth-Wall Decoy Button */}
          {showDecoy && (
            <button
              type="button"
              onClick={() => {
                setShowDecoy(false);
                decoyTriggerRef.current?.();
              }}
              style={{ left: "50%", top: "14%" }}
              className="absolute z-30 -translate-x-1/2 cursor-pointer rounded-xl border-2 border-[#ff5252] bg-[#2a0707]/95 px-4 py-2 text-xs font-bold text-[#ff9b85] shadow-[0_0_24px_rgba(255,60,60,0.6)] transition hover:scale-105"
            >
              ⚠ 系統錯誤：立刻重置輪迴（別點！）
            </button>
          )}
        </div>

        {/* Pre-Battle Unified Full-Width Docked Dialogue Box */}
        {inIntro && currentIntro && (
          <CutsceneDialogueBox
            accent={currentIntro.mood === "dark" ? "crimson" : "gold"}
            className={`z-20 ${
              forceStage === "shattering"
                ? "shadow-[0_0_45px_rgba(239,68,68,0.5)]"
                : ""
            }`}
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div key={introIndex} className="animate-fade-in-story min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} ${
                      currentIntro.mood === "dark"
                        ? "border-[#f87171]/75 bg-[#450a0a]/90 text-[#fca5a5]"
                        : "border-[#f87171]/55 bg-[#450a0a]/75 text-[#fca5a5]"
                    }`}
                  >
                    馬許
                  </span>
                  <span className={CUTSCENE_STEP_CLASS}>
                    {introIndex + 1} / {PRE_BATTLE_DIALOGUES.length}
                  </span>
                </div>

                <p
                  className={`${CUTSCENE_LINE_CLASS} ${
                    currentIntro.mood === "dark"
                      ? "font-bold tracking-wider text-[#ff6b6b]"
                      : "text-[#fecaca]"
                  }`}
                >
                  {forceStage === "shattering"
                    ? "「想逃去哪裡？」"
                    : forceStage === "reaching" || forceStage === "pressed"
                      ? "「讓這場審判開始吧。」"
                      : currentIntro.text}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-3">
                {/* Escape Button (appears on final dark stage, then slashed & shattered into pieces) */}
                {isControlLocked && (
                  <div className="relative flex items-center justify-center">
                    {forceStage === "idle" ? (
                      <button
                        type="button"
                        onClick={(e) => e.preventDefault()}
                        className="pointer-events-none rounded-xl border border-[#f87171]/55 bg-[#7f1d1d]/85 px-5 py-3 text-sm font-semibold text-[#fee2e2] sm:text-base"
                      >
                        逃離
                      </button>
                    ) : (
                      <div className="relative flex h-11 w-24 items-center justify-center">
                        {/* Diagonal glowing slash */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-1/2 top-1/2 z-30 h-[3px] w-32 rounded-full bg-white shadow-[0_0_14px_3px_#ef4444,0_0_28px_#dc2626] animate-[slash-cut_450ms_ease-out_forwards]"
                        />

                        {/* Flying left & right button shards */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-1 top-1 z-20 rounded-l-xl border border-[#f87171]/80 bg-[#991b1b] px-2.5 py-2 text-sm font-bold text-[#fee2e2] shadow-[0_0_12px_rgba(239,68,68,0.8)] animate-[shard-left_680ms_ease-out_forwards] sm:text-base"
                        >
                          逃
                        </span>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-1 top-1 z-20 rounded-r-xl border border-[#f87171]/80 bg-[#991b1b] px-2.5 py-2 text-sm font-bold text-[#fee2e2] shadow-[0_0_12px_rgba(239,68,68,0.8)] animate-[shard-right_680ms_ease-out_forwards] sm:text-base"
                        >
                          離
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {isControlLocked ? (
                  <button
                    type="button"
                    disabled
                    className={`pointer-events-none rounded-xl border px-6 py-3 text-sm font-bold transition-all duration-150 sm:text-base ${
                      forceStage === "pressed"
                        ? "scale-90 border-[#ff5252] bg-[#dc2626] text-white shadow-[0_0_26px_rgba(255,60,60,0.9)] ring-2 ring-[#fca5a5]"
                        : "border-[#f87171]/55 bg-[#7f1d1d]/85 text-[#fee2e2]"
                    }`}
                  >
                    進入戰鬥 ▶
                  </button>
                ) : (
                  <span className="text-sm tracking-wider text-parchment/55">
                    劇情自動演出中…
                  </span>
                )}
              </div>
            </div>
          </CutsceneDialogueBox>
        )}
      </div>

      {/* Boss Phase Transition Story Cutscene (Unified 16:9 Widescreen Window) */}
      {phaseTransition !== null && (() => {
        const isP2 = phaseTransition === 2;
        const p12Slide = PHASE1_TO_2_SLIDES[phase1To2Step] ?? PHASE1_TO_2_SLIDES[4];
        const isLastP12 = phase1To2Step >= PHASE1_TO_2_SLIDES.length - 1;
        const shouldShake = !isP2 || p12Slide.shake;
        const handleAdvancePhaseTransition = () => {
          if (!phaseTransitionReady) return;
          if (isP2 && !isLastP12) {
            audioEngine.playWoodTap();
            setPhase1To2Step((prev) =>
              Math.min(PHASE1_TO_2_SLIDES.length - 1, prev + 1),
            );
            return;
          }
          audioEngine.playDoorSlam();
          setPhaseTransition(null);
          phaseTransitionResumeRef.current?.();
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              isP2
                ? "馬許階段轉換：執念菌主"
                : "馬許最終型態：大罪菌主覺醒"
            }
            className="animate-fade-in-story fixed inset-0 z-[70] flex items-center justify-center bg-[#060910]/94 p-3 backdrop-blur-sm sm:p-6"
          >
            <div
              key={
                shouldShake
                  ? `phase-quake-${phaseTransition}-${isP2 ? phase1To2Step : 0}`
                  : `phase-steady-${phaseTransition}`
              }
              className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-[#ef4444]/45 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.9)] ${
                shouldShake ? "animate-[dialogue-jolt_420ms_ease-out]" : ""
              }`}
            >
              {/* Visual Frame (16:9) */}
              <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#12060a]">
                <img
                  src={SCENE_ASSETS.caveShattered}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 size-full object-cover opacity-35 brightness-50 saturate-150"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(185,28,28,0.28)_0%,rgba(8,4,8,0.88)_78%)]"
                />
                <SnowfallOverlay flakeCount={45} className="z-10" />

                <div className="absolute inset-0 z-10 flex items-center justify-center">
                  {isP2 ? (
                    <img
                      key={phase1To2Step}
                      src={SCENE_ASSETS.bossPhase1To2Frames[phase1To2Step]}
                      alt={`馬許階段一轉二變身演出 (${phase1To2Step + 1}/5)`}
                      draggable={false}
                      className="animate-fade-in-story h-[88%] w-auto rounded-2xl border border-[#f87171]/45 object-contain shadow-[0_0_45px_rgba(239,68,68,0.65)]"
                    />
                  ) : (
                    introSprites.phase2To3 && (
                      <img
                        src={introSprites.phase2To3}
                        alt="二階段轉三階段：大罪菌主覺醒"
                        draggable={false}
                        className="h-[88%] w-auto object-contain drop-shadow-[0_0_44px_rgba(220,38,38,0.75)]"
                      />
                    )
                  )}
                </div>
              </div>

              {/* Unified Dark Storybook Subtitle & Action Panel */}
              <CutsceneDialogueBox accent="crimson">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div
                    key={isP2 ? `p12-text-${phase1To2Step}` : "p23-text"}
                    className="animate-fade-in-story min-w-0 flex-1"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`${CUTSCENE_BADGE_CLASS} border-[#f87171]/60 bg-[#450a0a]/85 text-[#fca5a5]`}
                      >
                        {isP2
                          ? p12Slide.badge
                          : "最終型態・大罪覺醒（階段二 → 階段三）"}
                      </span>
                      {isP2 && (
                        <span className={CUTSCENE_STEP_CLASS}>
                          {phase1To2Step + 1} / {PHASE1_TO_2_SLIDES.length}
                        </span>
                      )}
                    </div>
                    <p className={`${CUTSCENE_LINE_CLASS} text-[#fecaca]`}>
                      {isP2
                        ? p12Slide.line
                        : "「既然春天永遠不會回來……那就連同你的記憶與四季，一起被菌絲吞噬吧！！！」"}
                    </p>
                    <p className={CUTSCENE_SUBLINE_CLASS}>
                      {isP2
                        ? p12Slide.subline
                        : "馬許的胸口裂開血紅法陣核心，巨型菌魔與無數孢子分身同時蘇醒（進入最終階段：大罪菌主・馬許）。"}
                    </p>
                  </div>

                  {!isP2 || isLastP12 ? (
                    <button
                      type="button"
                      onClick={handleAdvancePhaseTransition}
                      className="shrink-0 cursor-pointer rounded-xl bg-gradient-to-r from-[#dc2626] to-[#ef4444] px-6 py-3 text-sm font-bold text-white shadow-[0_0_26px_rgba(239,68,68,0.55)] transition hover:brightness-110 sm:text-base"
                    >
                      {isP2 ? "繼續迎戰 ▶" : "迎戰大罪菌主 ▶"}
                    </button>
                  ) : (
                    <span className="shrink-0 text-sm tracking-wider text-parchment/60">
                      變身演出中…
                    </span>
                  )}
                </div>
              </CutsceneDialogueBox>
            </div>
          </div>
        );
      })()}

      {/* Maro Guardian Revival 2-Step Story Cutscene (Unified 16:9 Widescreen Window) */}
      {showMaroReviveCutscene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="馬羅的救援與祝福"
          className="animate-fade-in-story fixed inset-0 z-[70] flex items-center justify-center bg-[#060910]/94 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-[#7dd3fc]/45 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.9)]`}
          >
            {/* Visual Frame (16:9) */}
            <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#060c18]">
              {maroReviveStep === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_45%,#13294b,#060c18_78%)]">
                  <SnowfallOverlay flakeCount={45} className="z-10" />
                  <div
                    aria-hidden="true"
                    className="absolute size-72 animate-pulse rounded-full bg-[radial-gradient(circle,rgba(125,211,252,0.45)_0%,rgba(253,224,71,0.16)_52%,transparent_75%)] blur-xl sm:size-96"
                  />
                  <img
                    src={SCENE_ASSETS.maroWarmSmile}
                    alt="微笑揮手拉起玩家的馬羅"
                    draggable={false}
                    className="relative z-10 h-[78%] w-auto rounded-2xl border border-[#7dd3fc]/45 object-contain shadow-[0_0_55px_rgba(125,211,252,0.5)]"
                  />
                </div>
              ) : (
                <div className="animate-fade-in-story absolute inset-0 bg-black">
                  <img
                    src={
                      playerGender === "girl"
                        ? SCENE_ASSETS.maroGuardGirl
                        : SCENE_ASSETS.maroGuardBoy
                    }
                    alt="馬羅化作藍光護盾守護主角"
                    draggable={false}
                    className="size-full object-cover"
                  />
                  <SnowfallOverlay flakeCount={48} className="z-10" />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(8,11,16,0.88)_0%,transparent_45%)]"
                  />
                </div>
              )}
            </div>

            {/* Unified Dark Storybook Subtitle & Action Panel */}
            <CutsceneDialogueBox accent="frost">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div
                  key={maroReviveStep}
                  className="animate-fade-in-story min-w-0 flex-1"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`${CUTSCENE_BADGE_CLASS} border-[#7dd3fc]/55 bg-[#0f2942]/85 text-[#7dd3fc]`}
                    >
                      {maroReviveStep === 0
                        ? "馬羅的救援・其一"
                        : "馬羅的祝福・藍光護盾常駐無敵"}
                    </span>
                    <span className={CUTSCENE_STEP_CLASS}>
                      {maroReviveStep + 1} / 2
                    </span>
                  </div>
                  <p className={`${CUTSCENE_LINE_CLASS} text-[#e0f2fe]`}>
                    {maroReviveStep === 0
                      ? "「別放棄……抓緊我的手。這一次，我會把你從哥哥的冬天裡拉回來！」"
                      : "「哥哥的執念就由我來承受——帶著我的微光，去結束這個永冬吧！」"}
                  </p>
                  <p className={`${CUTSCENE_SUBLINE_CLASS} text-[#bae6fd]/88`}>
                    {maroReviveStep === 0
                      ? "你倒下的瞬間，一道熟悉而溫暖的靈魂力量將你從雪地裡拉了起來（意志已完全恢復）。"
                      : "馬羅化作藍光護盾守護在你身前（常駐無敵），並自動釋放藍色追蹤彈協助攻擊。"}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {maroReviveStep === 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setMaroReviveStep(0);
                      }}
                      className={CUTSCENE_PREV_BTN_CLASS}
                    >
                      ‹ 上一句
                    </button>
                  )}
                  {maroReviveStep === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playFindChime(3);
                        setMaroReviveStep(1);
                      }}
                      className="cursor-pointer rounded-xl border border-[#7dd3fc]/70 bg-[#0284c7]/85 px-6 py-3 text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.5)] transition hover:bg-[#0ea5e9] sm:text-base"
                    >
                      握住馬羅的手 (Space) ›
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMaroReviveCutscene(false);
                        reviveResumeRef.current?.();
                      }}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-[#38bdf8] to-[#7dd3fc] px-6 py-3 text-sm font-bold text-[#082f49] shadow-[0_0_26px_rgba(56,189,248,0.65)] transition hover:brightness-105 sm:text-base"
                    >
                      帶著馬羅的祝福，繼續戰鬥 ▶
                    </button>
                  )}
                </div>
              </div>
            </CutsceneDialogueBox>
          </div>
        </div>
      )}
    </div>
  );
}

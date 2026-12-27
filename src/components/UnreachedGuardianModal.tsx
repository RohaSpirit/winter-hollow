import { useEffect, useRef, useState } from "react";
import { AreaRevealOverlay, type RevealData } from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CUTSCENE_SUBLINE_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";
import type { PlayerGender } from "@/types";

interface UnreachedGuardianModalProps {
  playerGender: PlayerGender;
  onPass: () => void;
  onRetreat: () => void;
}

type GuardianStage = 1 | 2 | 3;

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const HORIZON_Y = 305;
const GROUND_BOTTOM = 695;
const MAX_PLAYER_HP = 3;
const STAGE1_NODES = 8;
const STAGE2_NODES = 6;

interface Phase2Form {
  key: "souls" | "clock" | "legion";
  src: string;
  title: string;
  subtitle: string;
  line: string;
}

const PHASE2_FORMS: readonly Phase2Form[] = [
  {
    key: "souls",
    src: SCENE_ASSETS.unreachedPhase2,
    title: "未至者・萬魂悲鳴",
    subtitle: "WAILING OF THE UNREACHED SOULS",
    line: "「別再走了……我們伸手拉住你，只是因為這片雪地裡已經躺了太多回不去的人！」",
  },
  {
    key: "clock",
    src: SCENE_ASSETS.unreachedPhase2Clock,
    title: "未至者・凍結鐘擺",
    subtitle: "COLOSSUS OF THE FROZEN HOUR",
    line: "「懷錶停了以後，就再也沒有明天了……我們全都是被時間遺棄在冬天裡的殘骸！」",
  },
  {
    key: "legion",
    src: SCENE_ASSETS.unreachedPhase2Legion,
    title: "未至者・亡者旅團",
    subtitle: "PROCESSION OF THE LOST TRAVELERS",
    line: "「當年我們也像你這樣緊握著光……直到一個個倒下，連彼此的臉都凍成了雪。」",
  },
];

function shuffleIndices(): number[] {
  const arr = [0, 1, 2];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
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
    return dist <= 65;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx] || !isBgLike(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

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

function project25D(x: number, z: number) {
  const t = Math.max(0, Math.min(1, (1.05 - z) / 0.9));
  const persp = Math.pow(t, 1.15);
  const scale = 0.42 + 0.68 * persp;
  const screenY = HORIZON_Y + 35 + persp * (GROUND_BOTTOM - HORIZON_Y - 55);
  const halfW = 175 + persp * 265;
  const screenX = LOGICAL_W / 2 + x * halfW;
  return { sx: screenX, sy: screenY, scale, halfW };
}

interface HazardZone {
  kind: "lane" | "circle" | "beam";
  x: number;
  z: number;
  rx: number;
  rz: number;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  hitPlayer: boolean;
  isFrost?: boolean;
}

interface BeaconNode {
  x: number;
  z: number;
  pulse: number;
}

interface HitSpark {
  sx: number;
  sy: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DashGhost {
  sx: number;
  sy: number;
  scale: number;
  life: number;
}

interface ChessboardAttack {
  safeKeys: Set<string>;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  hitPlayer: boolean;
}

interface WanderingWraith {
  x: number;
  z: number;
  phase: number;
  stunTimer: number;
  speed: number;
}

const GRID_COLS = 4;
const GRID_ROWS = 4;
const GRID_Z_MIN = 0.15;
const GRID_Z_MAX = 1.0;

function cellBounds(col: number, row: number) {
  const x0 = -1 + (col / GRID_COLS) * 2;
  const x1 = -1 + ((col + 1) / GRID_COLS) * 2;
  const z0 = GRID_Z_MIN + (row / GRID_ROWS) * (GRID_Z_MAX - GRID_Z_MIN);
  const z1 = GRID_Z_MIN + ((row + 1) / GRID_ROWS) * (GRID_Z_MAX - GRID_Z_MIN);
  return { x0, x1, z0, z1 };
}

function posToCell(x: number, z: number): { col: number; row: number } {
  const col = Math.max(
    0,
    Math.min(GRID_COLS - 1, Math.floor(((x + 1) / 2) * GRID_COLS)),
  );
  const row = Math.max(
    0,
    Math.min(
      GRID_ROWS - 1,
      Math.floor(((z - GRID_Z_MIN) / (GRID_Z_MAX - GRID_Z_MIN)) * GRID_ROWS),
    ),
  );
  return { col, row };
}

interface IntroSlide {
  badge: string;
  image: string;
  isMonster?: boolean;
  shake?: boolean;
  line: string;
  subline: string;
}

const PRE_BATTLE_SLIDES: readonly IntroSlide[] = [
  {
    badge: "峽谷異動",
    image: SCENE_ASSETS.canyonNight,
    line: "原本靜止在峽谷兩側的雪人，黑石子眼珠忽然同時轉向了你……",
    subline: "寒風驟然靜止，腳下的凍土傳來一陣低沉而詭異的悶響。",
  },
  {
    badge: "雪潮湧動",
    image: SCENE_ASSETS.canyonNight,
    shake: true,
    line: "咔啦、咔啦——成排雪人彷彿有了生命般彼此靠攏、堆疊，雪塊在劇烈震動中不斷隆起！",
    subline: "無數道壓抑的嘆息在風雪裡匯聚成同一個聲音，死死封住了山洞入口。",
  },
  {
    badge: "未至者・現身",
    image: SCENE_ASSETS.unreachedPhase1,
    isMonster: true,
    shake: true,
    line: "「別再往前了……山洞裡沒有春天，只會像我們一樣被凍成雪人！」",
    subline: `由無數失敗旅人凝結而成的雪人巨獸攔住了去路。點亮 ${STAGE1_NODES} 盞旅人提燈，回應這份恐懼！`,
  },
];

export function UnreachedGuardianModal({
  playerGender,
  onPass,
  onRetreat,
}: UnreachedGuardianModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [introStep, setIntroStep] = useState<number | null>(0);
  const [attemptKey, setAttemptKey] = useState(0);
  const [stage, setStage] = useState<GuardianStage>(1);
  const [nodesLit, setNodesLit] = useState(0);
  const [playerHp, setPlayerHp] = useState(MAX_PLAYER_HP);
  const [dashReadyPct, setDashReadyPct] = useState(100);
  const [slowActive, setSlowActive] = useState(false);
  const [windDir, setWindDir] = useState<-1 | 0 | 1>(0);
  const [activeSkillLabel, setActiveSkillLabel] = useState<string | null>(null);
  const [phase2Order, setPhase2Order] = useState<number[]>(() => shuffleIndices());
  const [phase2FormIdx, setPhase2FormIdx] = useState(0);
  const [phaseTransitionStep, setPhaseTransitionStep] = useState<number | null>(
    null,
  );
  const [defeated, setDefeated] = useState(false);
  const [stage3Ready, setStage3Ready] = useState(false);
  const [bossLine, setBossLine] = useState(
    "「別再往前了……山洞裡沒有春天，只會像我們一樣被凍成雪人！」",
  );
  const [reveal, setReveal] = useState<RevealData | null>(null);

  const isBoy = playerGender === "boy";
  const currentPhase2Form =
    PHASE2_FORMS[phase2Order[Math.min(phase2FormIdx, 2)] ?? 0] ?? PHASE2_FORMS[0]!;

  const phaseTransitionRef = useRef(false);
  const resumePhase2Ref = useRef<(() => void) | null>(null);

  const phaseTransitionOpen = phaseTransitionStep !== null;

  useEffect(() => {
    if (stage !== 3) {
      setStage3Ready(false);
      return;
    }
    setStage3Ready(false);
    const timer = window.setTimeout(() => setStage3Ready(true), 1200);
    return () => window.clearTimeout(timer);
  }, [stage]);

  // 末至者各階段 BGM：第一階段雪人集群 → 第二階段亡靈湧現 → 第三階段萬千靈魂 → 末至者送行
  useEffect(() => {
    if (stage === 3) {
      audioEngine.playBgm("hatsuyuki", { fadeInMs: 1400, fadeOutMs: 1000 });
      return;
    }
    if (phaseTransitionOpen) {
      audioEngine.playBgm("maounoshiro", { fadeInMs: 900, fadeOutMs: 700 });
      return;
    }
    if (introStep !== null || stage === 1) {
      audioEngine.playBgm("sento2", { fadeInMs: 900, fadeOutMs: 700 });
      return;
    }
    if (phase2FormIdx === 0) {
      audioEngine.playBgm("maounoshiro", { fadeInMs: 900, fadeOutMs: 700 });
      return;
    }
    audioEngine.playBgm("harukanikikoeru", { fadeInMs: 900, fadeOutMs: 700 });
  }, [introStep, phase2FormIdx, phaseTransitionOpen, stage]);

  useEffect(() => {
    phaseTransitionRef.current = phaseTransitionOpen;
  }, [phaseTransitionOpen]);

  const startBattleFromIntro = () => {
    setIntroStep(null);
    setReveal({
      id: Date.now(),
      variant: "boss",
      eyebrow: "峽谷守關者 · THE UNREACHED",
      title: "雪人聚合體・不融者",
      subtitle: "THE UNMELTED CONGLOMERATE",
    });
  };

  const advanceIntro = () => {
    if (introStep === null) return;
    const next = introStep + 1;
    if (next >= PRE_BATTLE_SLIDES.length) {
      audioEngine.playFindChime(1);
      startBattleFromIntro();
      return;
    }
    if (next === 1) {
      audioEngine.playDoorSlam();
    } else if (next === 2) {
      audioEngine.playDoorMonsterOpen();
    } else {
      audioEngine.playWoodTap();
    }
    setIntroStep(next);
  };

  useEffect(() => {
    if (introStep === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        advanceIntro();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const isBattleActive = introStep === null && stage < 3;

  useEffect(() => {
    if (!isBattleActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    const loadImg = (src: string) => {
      const img = new Image();
      img.src = src;
      return img;
    };

    const bgArena = loadImg(SCENE_ASSETS.unreachedArenaBg);
    const imgClockSigil = loadImg(SCENE_ASSETS.unreachedClockSigil);
    const imgLantern = loadImg(SCENE_ASSETS.unreachedLantern);
    const imgIceCore = loadImg(SCENE_ASSETS.unreachedIceCore);
    const imgWraith = loadImg(SCENE_ASSETS.unreachedWraith);
    const imgFxIceSpike = loadImg(SCENE_ASSETS.fxIceSpikeSheet);
    const imgFxGoldFrostBurst = loadImg(SCENE_ASSETS.fxGoldFrostStarburstSheet);
    const imgPhase1 = loadImg(SCENE_ASSETS.unreachedPhase1);
    const imgPhase2Arr = PHASE2_FORMS.map((f) => loadImg(f.src));
    const imgPlayer = loadImg(
      isBoy ? SCENE_ASSETS.playerSpriteBoy : SCENE_ASSETS.playerSpriteGirl,
    );

    let phase1Cutout: HTMLCanvasElement | null = null;
    const phase2Cutouts: Array<HTMLCanvasElement | null> = [null, null, null];
    let playerCutout: HTMLCanvasElement | null = null;

    const initCutout = (
      img: HTMLImageElement,
      assign: (c: HTMLCanvasElement | null) => void,
    ) => {
      if (img.complete && img.naturalWidth > 0) {
        assign(cutoutCornerBackground(img));
      } else {
        img.onload = () => assign(cutoutCornerBackground(img));
      }
    };

    initCutout(imgPhase1, (c) => {
      phase1Cutout = c;
    });
    imgPhase2Arr.forEach((img, i) => {
      initCutout(img, (c) => {
        phase2Cutouts[i] = c;
      });
    });
    initCutout(imgPlayer, (c) => {
      playerCutout = c;
    });

    let settled = false;
    let currentStage: 1 | 2 = 1;
    let litCount = 0;
    let pHp = MAX_PLAYER_HP;

    let px = 0;
    let pz = 0.34;
    let pFacing = 1;
    let pWalkPhase = 0;
    let pInvuln = 0;
    let slowTimer = 0;
    let windTimer = 0;
    let windForce: -1 | 0 | 1 = 0;
    let dashTimer = 0;
    let dashCooldown = 0;
    let dashVx = 0;
    let dashVz = 0;
    let pointerTarget: { x: number; z: number } | null = null;

    let bossShake = 0;
    let screenShake = 0;
    let screenShakeAmp = 0;
    let flashAlpha = 0;
    let flashColor = "#bae6fd";
    let skillCooldown = 0.8;
    let skillBannerTimer = 0;
    let activeFormStep = 0;

    const keys = new Set<string>();
    const hazards: HazardZone[] = [];
    const sparks: HitSpark[] = [];
    const ghosts: DashGhost[] = [];
    const wraiths: WanderingWraith[] = [];
    const shockwaves: Array<{
      sx: number;
      sy: number;
      r: number;
      maxR: number;
      life: number;
      maxLife: number;
      color: string;
    }> = [];
    const windStreaks = Array.from({ length: 34 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      len: 40 + Math.random() * 90,
      speed: 520 + Math.random() * 480,
      alpha: 0.16 + Math.random() * 0.24,
    }));
    let chessboard: ChessboardAttack | null = null;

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
      maxLife = 0.48,
    ) => {
      shockwaves.push({ sx, sy, r: 10, maxR, life: maxLife, maxLife, color });
    };

    const spawnWraiths = () => {
      wraiths.length = 0;
      const spots = [
        { x: -0.75, z: 0.82, speed: 0.29 },
        { x: 0.75, z: 0.82, speed: 0.32 },
        { x: 0, z: 0.9, speed: 0.27 },
      ];
      spots.forEach((s, idx) => {
        wraiths.push({
          x: s.x,
          z: s.z,
          phase: idx * 2.1,
          stunTimer: 0.7,
          speed: s.speed,
        });
      });
    };

    const spawnBeacon = (): BeaconNode => {
      const candidates = [
        { x: -0.68, z: 0.32 },
        { x: 0.68, z: 0.32 },
        { x: -0.62, z: 0.72 },
        { x: 0.62, z: 0.72 },
        { x: 0, z: 0.56 },
        { x: 0, z: 0.24 },
      ].filter((c) => Math.hypot(c.x - px, c.z - pz) > 0.72);
      const pick =
        candidates[Math.floor(Math.random() * candidates.length)] ?? {
          x: px > 0 ? -0.68 : 0.68,
          z: pz > 0.55 ? 0.32 : 0.72,
        };
      return { x: pick.x, z: pick.z, pulse: 0 };
    };

    let beacon: BeaconNode = spawnBeacon();

    resumePhase2Ref.current = () => {
      currentStage = 2;
      litCount = 0;
      activeFormStep = 0;
      pHp = Math.min(MAX_PLAYER_HP, pHp + 1);
      pInvuln = 1.05;
      slowTimer = 0;
      windTimer = 0;
      windForce = 0;
      hazards.length = 0;
      chessboard = null;
      spawnWraiths();
      beacon = spawnBeacon();
      skillCooldown = 1.05;
      setStage(2);
      setNodesLit(0);
      setPlayerHp(pHp);
      setPlayerHp(pHp);
      setSlowActive(false);
      setWindDir(0);
      setActiveSkillLabel(null);
      setPhaseTransitionStep(null);
      const firstForm = PHASE2_FORMS[phase2Order[0] ?? 0] ?? PHASE2_FORMS[0]!;
      setBossLine(firstForm.line);
      setReveal({
        id: Date.now(),
        variant: "boss",
        eyebrow: "第二階段 · SECOND PHASE",
        title: firstForm.title,
        subtitle: firstForm.subtitle,
      });
    };

    const emitSparks = (sx: number, sy: number, color: string, count: number) => {
      for (let i = 0; i < count; i += 1) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 165;
        sparks.push({
          sx,
          sy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          life: 0.35 + Math.random() * 0.28,
          maxLife: 0.63,
          color,
        });
      }
    };

    const damagePlayer = () => {
      if (pInvuln > 0 || dashTimer > 0 || settled) return;
      pHp = Math.max(0, pHp - 1);
      pInvuln = 0.85;
      bossShake = 0.25;
      setPlayerHp(pHp);
      audioEngine.playStumble();
      const pos = project25D(px, pz);
      emitSparks(pos.sx, pos.sy - 26, "#ef4444", 12);

      if (pHp <= 0) {
        settled = true;
        setDefeated(true);
      }
    };

    const announceSkill = (label: string) => {
      setActiveSkillLabel(label);
      skillBannerTimer = 1.65;
    };

    const castSkill = () => {
      if (currentStage === 1) {
        // Do not cast other attacks or wind push while chessboard safe-tile mechanic is active
        if (chessboard) return;

        const roll = Math.random();
        if (roll < 0.42) {
          announceSkill("凍裂棋盤・快進安全格！");
          windForce = 0;
          windTimer = 0;
          setWindDir(0);
          const safeKeys = new Set<string>();
          const pCell = posToCell(px, pz);
          // Always put 1 safe tile adjacent or near the player, plus 1 other
          const nearCol = Math.max(
            0,
            Math.min(GRID_COLS - 1, pCell.col + (Math.random() < 0.5 ? 1 : -1)),
          );
          safeKeys.add(`${nearCol},${pCell.row}`);
          while (safeKeys.size < 2) {
            const c = Math.floor(Math.random() * GRID_COLS);
            const r = Math.floor(Math.random() * GRID_ROWS);
            safeKeys.add(`${c},${r}`);
          }
          chessboard = {
            safeKeys,
            warnTimer: 1.35,
            warnMax: 1.35,
            activeTimer: 0.5,
            hitPlayer: false,
          };
          skillCooldown = 1.35 + 0.5 + 0.55;
          setBossLine("「整片峽谷都在崩裂……只有微光籠罩的方格還能立足！」");
        } else if (roll < 0.76) {
          announceSkill("雪崩埋骨");
          const laneX = Math.max(
            -0.78,
            Math.min(0.78, px + (Math.random() - 0.5) * 0.24),
          );
          hazards.push({
            kind: "lane",
            x: laneX,
            z: 0.58,
            rx: 0.26,
            rz: 0.45,
            warnTimer: 0.82,
            warnMax: 0.82,
            activeTimer: 0.5,
            hitPlayer: false,
          });
          setBossLine("「停下來……雪已經把路埋死了，再走下去只會變成下一座雪人！」");
        } else if (roll < 0.92) {
          announceSkill("凍土陷落");
          for (let i = 0; i < 3; i += 1) {
            const cx =
              i === 0
                ? px
                : Math.max(-0.75, Math.min(0.75, (Math.random() - 0.5) * 1.4));
            const cz = i === 0 ? pz : 0.24 + Math.random() * 0.65;
            hazards.push({
              kind: "circle",
              x: cx,
              z: cz,
              rx: 0.23,
              rz: 0.14,
              warnTimer: 0.86,
              warnMax: 0.86,
              activeTimer: 0.45,
              hitPlayer: false,
            });
          }
          setBossLine("「我們也試過咬牙往前走……最後連指尖都凍得沒有知覺。」");
        } else {
          announceSkill("哭號暴雪");
          windForce = Math.random() < 0.5 ? -1 : 1;
          windTimer = 2.6;
          setWindDir(windForce);
          setBossLine("「聽見風裡那些凍裂的嘆息了嗎？回頭吧，別再白費力氣了！」");
        }
      } else {
        // Randomly switch between all 3 Phase 2 forms on each skill cast
        const candidates = [0, 1, 2].filter((i) => i !== activeFormStep);
        activeFormStep =
          candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
        setPhase2FormIdx(activeFormStep);

        const formKey =
          PHASE2_FORMS[phase2Order[activeFormStep] ?? 0]?.key ?? "souls";
        const roll = Math.random();

        if (formKey === "clock" && roll < 0.55) {
          announceSkill("停滯鐘擺");
          const swing = Math.random() < 0.5 ? -0.42 : 0.42;
          hazards.push({
            kind: "lane",
            x: swing,
            z: 0.58,
            rx: 0.24,
            rz: 0.46,
            warnTimer: 1.05,
            warnMax: 1.05,
            activeTimer: 0.5,
            hitPlayer: false,
          });
          hazards.push({
            kind: "circle",
            x: px,
            z: pz,
            rx: 0.23,
            rz: 0.15,
            warnTimer: 1.1,
            warnMax: 1.1,
            activeTimer: 0.5,
            hitPlayer: false,
            isFrost: true,
          });
          setBossLine("「鐘擺早就不走了……把你的時間也留在這個冬天吧。」");
        } else if (formKey === "legion" && roll < 0.55) {
          announceSkill("旅團列隊衝鋒");
          const offset = (Math.random() - 0.5) * 0.36;
          hazards.push({
            kind: "lane",
            x: Math.max(-0.72, Math.min(0.72, -0.4 + offset)),
            z: 0.58,
            rx: 0.21,
            rz: 0.45,
            warnTimer: 1.08,
            warnMax: 1.08,
            activeTimer: 0.48,
            hitPlayer: false,
          });
          hazards.push({
            kind: "lane",
            x: Math.max(-0.72, Math.min(0.72, 0.4 + offset)),
            z: 0.58,
            rx: 0.21,
            rz: 0.45,
            warnTimer: 1.08,
            warnMax: 1.08,
            activeTimer: 0.48,
            hitPlayer: false,
          });
          setBossLine("「整支旅團都倒在山洞外頭……你一個人又怎麼可能跨得過去！」");
        } else if (roll < 0.5) {
          announceSkill("絕望寒流");
          hazards.push({
            kind: "beam",
            x: px,
            z: 0.58,
            rx: 0.25,
            rz: 0.46,
            warnTimer: 1.05,
            warnMax: 1.05,
            activeTimer: 0.52,
            hitPlayer: false,
          });
          setBossLine("「不要走進那座山洞……裡面沒有救贖，只有永遠醒不過來的夢！」");
        } else {
          announceSkill("枯手拉扯");
          hazards.push({
            kind: "circle",
            x: px,
            z: pz,
            rx: 0.25,
            rz: 0.16,
            warnTimer: 1.12,
            warnMax: 1.12,
            activeTimer: 0.55,
            hitPlayer: false,
            isFrost: true,
          });
          setBossLine("「拜託你停下來……我們真的不想再替下一個人收屍了！」");
        }
      }
    };

    const triggerDash = () => {
      if (
        dashCooldown > 0 ||
        dashTimer > 0 ||
        phaseTransitionRef.current ||
        settled
      ) {
        return;
      }
      let dx = 0;
      let dz = 0;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
      if (keys.has("KeyW") || keys.has("ArrowUp")) dz += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) dz -= 1;
      if (dx === 0 && dz === 0) {
        dz = 1;
      }
      const len = Math.hypot(dx, dz) || 1;
      dashVx = (dx / len) * 2.4;
      dashVz = (dz / len) * 1.5;
      dashTimer = 0.18;
      dashCooldown = 1.05;
      audioEngine.playWoodTap();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.key === "Shift") {
        e.preventDefault();
        triggerDash();
      } else if (e.code === "Space") {
        e.preventDefault();
        if (phaseTransitionRef.current) {
          advanceTransitionRef.current?.();
        } else {
          triggerDash();
        }
      } else if (e.code === "Enter" && phaseTransitionRef.current) {
        e.preventDefault();
        advanceTransitionRef.current?.();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const updatePointerTarget = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
      const sy = ((clientY - rect.top) / rect.height) * LOGICAL_H;
      const persp = Math.max(
        0,
        Math.min(1, (sy - HORIZON_Y - 35) / (GROUND_BOTTOM - HORIZON_Y - 55)),
      );
      const t = Math.pow(persp, 1 / 1.15);
      const tz = Math.max(0.18, Math.min(0.92, 1.05 - t * 0.9));
      const halfW = 175 + persp * 265;
      const tx = Math.max(-0.88, Math.min(0.88, (sx - LOGICAL_W / 2) / halfW));
      pointerTarget = { x: tx, z: tz };
    };

    let pointerDown = false;
    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      updatePointerTarget(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerDown) return;
      updatePointerTarget(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      pointerDown = false;
      pointerTarget = null;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!settled && !phaseTransitionRef.current) {
        if (pInvuln > 0) pInvuln = Math.max(0, pInvuln - dt);
        if (slowTimer > 0) {
          slowTimer = Math.max(0, slowTimer - dt);
          if (slowTimer === 0) setSlowActive(false);
        }
        if (windTimer > 0) {
          windTimer = Math.max(0, windTimer - dt);
          if (windTimer === 0) {
            windForce = 0;
            setWindDir(0);
          }
        }
        if (skillBannerTimer > 0) {
          skillBannerTimer = Math.max(0, skillBannerTimer - dt);
          if (skillBannerTimer === 0) {
            setActiveSkillLabel(null);
          }
        }
        if (dashCooldown > 0) {
          dashCooldown = Math.max(0, dashCooldown - dt);
          setDashReadyPct(Math.round(((1.05 - dashCooldown) / 1.05) * 100));
        }

        if (dashTimer > 0) {
          dashTimer = Math.max(0, dashTimer - dt);
          px += dashVx * dt;
          pz += dashVz * dt;
          const pos = project25D(px, pz);
          ghosts.push({ sx: pos.sx, sy: pos.sy, scale: pos.scale, life: 0.22 });
        } else {
          let mx = 0;
          let mz = 0;
          if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
          if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
          if (keys.has("KeyW") || keys.has("ArrowUp")) mz += 1;
          if (keys.has("KeyS") || keys.has("ArrowDown")) mz -= 1;

          if (mx === 0 && mz === 0 && pointerTarget) {
            const dx = pointerTarget.x - px;
            const dz = pointerTarget.z - pz;
            if (Math.hypot(dx, dz) > 0.04) {
              mx = dx;
              mz = dz;
            }
          }

          if (mx !== 0 || mz !== 0) {
            if (Math.abs(mx) > 0.02) {
              pFacing = mx < 0 ? -1 : 1;
            }
            const len = Math.hypot(mx, mz) || 1;
            const speedMul = slowTimer > 0 ? 0.58 : 1;
            px += (mx / len) * 1.15 * speedMul * dt;
            pz += (mz / len) * 0.72 * speedMul * dt;
            pWalkPhase += dt * 11;
          }
        }

        if (windForce !== 0) {
          px += windForce * 0.24 * dt;
        }

        px = Math.max(-0.88, Math.min(0.88, px));
        pz = Math.max(0.18, Math.min(0.92, pz));

        beacon.pulse += dt * 4.5;
        const targetNodes = currentStage === 1 ? STAGE1_NODES : STAGE2_NODES;
        if (Math.hypot(px - beacon.x, (pz - beacon.z) * 1.35) < 0.14) {
          litCount += 1;
          setNodesLit(litCount);
          const pos = project25D(beacon.x, beacon.z);
          const waveColor = currentStage === 1 ? "#fde047" : "#7dd3fc";
          emitSparks(pos.sx, pos.sy - 26, waveColor, 26);
          spawnShockwave(pos.sx, pos.sy - 20, 175, waveColor, 0.55);
          triggerFlash(waveColor, 0.24);
          triggerScreenShake(7, 0.22);
          bossShake = 0.35;
          audioEngine.playFindChime(litCount);

          if (litCount >= targetNodes) {
            if (currentStage === 1) {
              hazards.length = 0;
              chessboard = null;
              pointerDown = false;
              pointerTarget = null;
              keys.clear();
              spawnShockwave(LOGICAL_W / 2, 220, 380, "#7dd3fc", 0.75);
              triggerFlash("#bae6fd", 0.38);
              audioEngine.playDoorSlam();
              setPhaseTransitionStep(0);
            } else {
              settled = true;
              audioEngine.playCompleteFanfare();
              setStage(3);
              setReveal({
                id: Date.now() + 2,
                variant: "chapter",
                eyebrow: "第三階段 · FAREWELL",
                title: "送行者・千燈引路",
                subtitle: "LANTERNS OF THE GENTLE FAREWELL",
              });
            }
          } else {
            beacon = spawnBeacon();
            if (currentStage === 2) {
              // Brief stun wave on nearby wraiths when soothing a Soul Core
              for (const w of wraiths) {
                w.stunTimer = Math.max(w.stunTimer, 1.4);
              }
              activeFormStep = Math.min(
                2,
                Math.floor((litCount * 3) / STAGE2_NODES),
              );
              setPhase2FormIdx(activeFormStep);
              const nextForm =
                PHASE2_FORMS[phase2Order[activeFormStep] ?? 0] ??
                PHASE2_FORMS[0]!;
              setBossLine(nextForm.line);
            }
          }
        }

        // Update Stage 1 chessboard safe-tile attack
        if (chessboard) {
          if (chessboard.warnTimer > 0) {
            chessboard.warnTimer -= dt;
          } else {
            chessboard.activeTimer -= dt;
            if (!chessboard.hitPlayer) {
              const pCell = posToCell(px, pz);
              const isSafe = chessboard.safeKeys.has(
                `${pCell.col},${pCell.row}`,
              );
              if (!isSafe) {
                chessboard.hitPlayer = true;
                damagePlayer();
              }
            }
            if (chessboard.activeTimer <= 0) {
              chessboard = null;
            }
          }
        }

        // Update Stage 2 wandering wraiths
        if (currentStage === 2) {
          for (const w of wraiths) {
            w.phase += dt * 4;
            if (w.stunTimer > 0) {
              w.stunTimer = Math.max(0, w.stunTimer - dt);
              continue;
            }
            const dx = px - w.x;
            const dz = pz - w.z;
            const dist = Math.hypot(dx, dz) || 1;
            w.x += (dx / dist) * w.speed * dt;
            w.z += (dz / dist) * w.speed * 0.72 * dt;

            const hitDist = Math.hypot(px - w.x, (pz - w.z) * 1.3);
            if (dashTimer > 0 && hitDist < 0.28) {
              // Dash through wraith to stun & knock back!
              w.stunTimer = 2.4;
              w.x = Math.max(-0.82, Math.min(0.82, w.x - (dx / dist) * 0.35));
              w.z = Math.max(0.22, Math.min(0.9, w.z - (dz / dist) * 0.24));
              const wp = project25D(w.x, w.z);
              emitSparks(wp.sx, wp.sy - 34, "#bae6fd", 18);
              spawnShockwave(wp.sx, wp.sy - 34, 88, "#7dd3fc", 0.36);
              triggerScreenShake(4.5, 0.14);
              audioEngine.playWoodTap();
            } else if (hitDist < 0.14 && pInvuln <= 0 && dashTimer <= 0) {
              w.stunTimer = 1.25;
              triggerScreenShake(8, 0.24);
              triggerFlash("#ef4444", 0.26);
              damagePlayer();
            }
          }
        }

        skillCooldown -= dt;
        if (skillCooldown <= 0) {
          skillCooldown = currentStage === 1 ? 0.95 : 1.28;
          castSkill();
        }

        for (let i = hazards.length - 1; i >= 0; i -= 1) {
          const h = hazards[i];
          if (!h) continue;
          if (h.warnTimer > 0) {
            h.warnTimer -= dt;
          } else {
            h.activeTimer -= dt;
            if (!h.hitPlayer) {
              const hit =
                Math.abs(px - h.x) <= h.rx && Math.abs(pz - h.z) <= h.rz;
              if (hit) {
                h.hitPlayer = true;
                if (h.isFrost) {
                  slowTimer = 3.2;
                  setSlowActive(true);
                }
                damagePlayer();
              }
            }
            if (h.activeTimer <= 0) {
              hazards.splice(i, 1);
            }
          }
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
        sw.r = 10 + (sw.maxR - 10) * (1 - Math.pow(1 - p, 2));
        if (sw.life <= 0) shockwaves.splice(i, 1);
      }
      if (windForce !== 0) {
        for (const ws of windStreaks) {
          ws.x += windForce * ws.speed * dt;
          if (ws.x > LOGICAL_W + 100) {
            ws.x = -ws.len - 20;
            ws.y = Math.random() * LOGICAL_H;
          } else if (ws.x < -ws.len - 100) {
            ws.x = LOGICAL_W + 20;
            ws.y = Math.random() * LOGICAL_H;
          }
        }
      }
      if (bossShake > 0) bossShake = Math.max(0, bossShake - dt);
      if (screenShake > 0) {
        screenShake = Math.max(0, screenShake - dt);
        if (screenShake <= 0) screenShakeAmp = 0;
      }
      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.5);

      const tSec = now * 0.001;

      ctx.save();
      if (screenShake > 0 && screenShakeAmp > 0) {
        ctx.translate(
          (Math.random() - 0.5) * 2 * screenShakeAmp,
          (Math.random() - 0.5) * 2 * screenShakeAmp,
        );
      }
      ctx.clearRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

      // 1. Epic Frozen Glacier Gorge Arena Background (unreached-arena-bg.avif)
      if (bgArena.complete && bgArena.naturalWidth > 0) {
        const pulseScale = 1.015 + Math.sin(tSec * 0.5) * 0.01;
        const bw = LOGICAL_W * pulseScale;
        const bh = LOGICAL_H * pulseScale;
        ctx.save();
        ctx.filter =
          currentStage === 1
            ? "brightness(0.84) contrast(1.06)"
            : "brightness(0.76) contrast(1.12) saturate(1.15)";
        ctx.drawImage(bgArena, (LOGICAL_W - bw) / 2, (LOGICAL_H - bh) / 2, bw, bh);
        ctx.restore();
      } else {
        ctx.fillStyle = "#0a0f18";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Subtle atmospheric aurora/vignette depth
      const arenaVignette = ctx.createRadialGradient(
        LOGICAL_W / 2,
        240,
        120,
        LOGICAL_W / 2,
        360,
        LOGICAL_W * 0.65,
      );
      arenaVignette.addColorStop(
        0,
        currentStage === 1
          ? "rgba(14, 30, 52, 0.14)"
          : "rgba(18, 42, 74, 0.24)",
      );
      arenaVignette.addColorStop(1, "rgba(4, 9, 18, 0.58)");
      ctx.fillStyle = arenaVignette;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 2. Subtle Perspective Ice Arena Floor Grid
      ctx.save();
      const farLeft = project25D(-1, 1.0);
      const farRight = project25D(1, 1.0);
      const nearLeft = project25D(-1, 0.15);
      const nearRight = project25D(1, 0.15);

      const floorGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, GROUND_BOTTOM);
      floorGrad.addColorStop(0, "rgba(8, 18, 34, 0.22)");
      floorGrad.addColorStop(1, "rgba(6, 14, 28, 0.48)");
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(farLeft.sx, farLeft.sy);
      ctx.lineTo(farRight.sx, farRight.sy);
      ctx.lineTo(nearRight.sx, nearRight.sy);
      ctx.lineTo(nearLeft.sx, nearLeft.sy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle =
        currentStage === 1
          ? "rgba(186, 230, 253, 0.22)"
          : "rgba(125, 211, 252, 0.34)";
      ctx.lineWidth = 1.4;

      for (let gx = -1; gx <= 1; gx += 0.5) {
        const pFar = project25D(gx, 1.0);
        const pNear = project25D(gx, 0.15);
        ctx.beginPath();
        ctx.moveTo(pFar.sx, pFar.sy);
        ctx.lineTo(pNear.sx, pNear.sy);
        ctx.stroke();
      }
      for (const gz of [0.2, 0.4, 0.6, 0.8, 1.0]) {
        const pL = project25D(-1, gz);
        const pR = project25D(1, gz);
        ctx.beginPath();
        ctx.moveTo(pL.sx, pL.sy);
        ctx.lineTo(pR.sx, pR.sy);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Stage 1 Chessboard Safe/Danger Frozen Crack Tiles
      if (chessboard) {
        const isWarn = chessboard.warnTimer > 0;
        const progress = isWarn
          ? 1 - chessboard.warnTimer / chessboard.warnMax
          : 1;
        for (let row = 0; row < GRID_ROWS; row += 1) {
          for (let col = 0; col < GRID_COLS; col += 1) {
            const key = `${col},${row}`;
            const isSafe = chessboard.safeKeys.has(key);
            const b = cellBounds(col, row);
            const p1 = project25D(b.x0, b.z0);
            const p2 = project25D(b.x1, b.z0);
            const p3 = project25D(b.x1, b.z1);
            const p4 = project25D(b.x0, b.z1);
            const center = project25D((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(p1.sx, p1.sy);
            ctx.lineTo(p2.sx, p2.sy);
            ctx.lineTo(p3.sx, p3.sy);
            ctx.lineTo(p4.sx, p4.sy);
            ctx.closePath();

            if (isSafe) {
              ctx.fillStyle = "rgba(16, 185, 129, 0.32)";
              ctx.fill();
              ctx.strokeStyle = "#6ee7b7";
              ctx.shadowColor = "#34d399";
              ctx.shadowBlur = 12;
              ctx.lineWidth = 2.6;
              ctx.stroke();

              ctx.shadowBlur = 0;
              ctx.fillStyle = "#ecfdf5";
              ctx.font = `bold ${Math.round(12 * center.scale + 5)}px "Noto Serif TC", serif`;
              ctx.textAlign = "center";
              ctx.fillText("✦ 安全", center.sx, center.sy + 5);
            } else {
              ctx.fillStyle = isWarn
                ? `rgba(239, 68, 68, ${(0.14 + progress * 0.28).toFixed(3)})`
                : "rgba(56, 189, 248, 0.56)";
              ctx.fill();
              ctx.strokeStyle = isWarn
                ? "rgba(252, 165, 165, 0.7)"
                : "#e0f2fe";
              ctx.lineWidth = isWarn ? 1.6 : 2.5;
              ctx.stroke();

              // Active frozen ice spike eruption on danger tiles
              if (!isWarn) {
                if (imgFxIceSpike.complete && imgFxIceSpike.naturalWidth > 0) {
                  const frameCount = 12;
                  const fw = imgFxIceSpike.naturalWidth / frameCount;
                  const fh = imgFxIceSpike.naturalHeight;
                  const prog = Math.max(0, Math.min(0.999, 1 - chessboard.activeTimer / 0.85));
                  const fIdx = Math.floor(prog * frameCount);
                  const drawSize = 195 * center.scale;
                  ctx.drawImage(
                    imgFxIceSpike,
                    fIdx * fw,
                    0,
                    fw,
                    fh,
                    center.sx - drawSize / 2,
                    center.sy - drawSize * 0.92,
                    drawSize,
                    drawSize,
                  );
                } else {
                  const spikeH = 54 * center.scale;
                  ctx.fillStyle = "rgba(224, 242, 254, 0.9)";
                  ctx.shadowColor = "#38bdf8";
                  ctx.shadowBlur = 14;
                  ctx.beginPath();
                  ctx.moveTo(center.sx, center.sy - spikeH);
                  ctx.lineTo(center.sx + 16 * center.scale, center.sy + 4);
                  ctx.lineTo(center.sx - 16 * center.scale, center.sy + 4);
                  ctx.closePath();
                  ctx.fill();
                }
              }
            }
            ctx.restore();
          }
        }
      }

      // 4. Giant Rotating Frozen Clockwork Sigil behind Boss (unreached-clock-sigil.avif)
      if (imgClockSigil.complete && imgClockSigil.naturalWidth > 0) {
        const sigilCenterX = LOGICAL_W / 2;
        const sigilCenterY = 192;
        const sigilSize = currentStage === 1 ? 370 : 440;
        ctx.save();
        ctx.translate(sigilCenterX, sigilCenterY);
        ctx.rotate(tSec * (currentStage === 1 ? 0.14 : 0.3));
        ctx.globalAlpha = currentStage === 1 ? 0.58 : 0.82;
        ctx.drawImage(
          imgClockSigil,
          -sigilSize / 2,
          -sigilSize / 2,
          sigilSize,
          sigilSize,
        );
        ctx.restore();

        if (currentStage === 2) {
          const innerSize = 270;
          ctx.save();
          ctx.translate(sigilCenterX, sigilCenterY);
          ctx.rotate(-tSec * 0.45);
          ctx.globalAlpha = 0.45;
          ctx.drawImage(
            imgClockSigil,
            -innerSize / 2,
            -innerSize / 2,
            innerSize,
            innerSize,
          );
          ctx.restore();
        }
      }

      // 5. Boss Sprite (Unmelted Conglomerate / Phase 2 Soul Forms)
      const activePhase2Index = phase2Order[Math.min(activeFormStep, 2)] ?? 0;
      const bossSprite =
        currentStage === 1
          ? phase1Cutout ?? imgPhase1
          : phase2Cutouts[activePhase2Index] ?? imgPhase2Arr[activePhase2Index];
      if (bossSprite) {
        const shakeX = bossShake > 0 ? (Math.random() - 0.5) * 16 : 0;
        const bobY = Math.sin(now * 0.0028) * 7;
        const drawH = currentStage === 1 ? 295 : 310;
        const aspect =
          bossSprite instanceof HTMLCanvasElement
            ? bossSprite.width / Math.max(1, bossSprite.height)
            : bossSprite.naturalWidth / Math.max(1, bossSprite.naturalHeight);
        const drawW = drawH * (aspect || 1);
        ctx.save();
        ctx.shadowColor =
          currentStage === 1
            ? "rgba(186, 230, 253, 0.55)"
            : "rgba(56, 189, 248, 0.72)";
        ctx.shadowBlur = 28;
        ctx.drawImage(
          bossSprite,
          LOGICAL_W / 2 - drawW / 2 + shakeX,
          40 + bobY,
          drawW,
          drawH,
        );
        ctx.restore();
      }

      // 6. Upgraded Attack Telegraphs & Plasma/Crystal Impact VFX
      for (const h of hazards) {
        const isWarning = h.warnTimer > 0;
        const progress = isWarning ? 1 - h.warnTimer / h.warnMax : 1;
        if (h.kind === "circle") {
          const center = project25D(h.x, h.z);
          const radX = h.rx * center.halfW;
          const radY = h.rz * 185 * center.scale;
          ctx.save();
          if (isWarning) {
            // Outer warning ellipse + shrinking lock-on inner ellipse
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy, radX, radY, 0, 0, Math.PI * 2);
            ctx.fillStyle = h.isFrost
              ? `rgba(56, 189, 248, ${(0.12 + progress * 0.22).toFixed(3)})`
              : `rgba(239, 68, 68, ${(0.12 + progress * 0.24).toFixed(3)})`;
            ctx.fill();
            ctx.strokeStyle = h.isFrost
              ? "rgba(186, 230, 253, 0.9)"
              : "rgba(252, 165, 165, 0.9)";
            ctx.lineWidth = 2.4;
            ctx.stroke();

            const innerScale = Math.max(0.15, 1 - progress * 0.85);
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.ellipse(
              center.sx,
              center.sy,
              radX * innerScale,
              radY * innerScale,
              0,
              0,
              Math.PI * 2,
            );
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = 1.8;
            ctx.stroke();
          } else {
            // Active impact: blazing sky-pillar + shattering ice/crimson burst
            const pillarGrad = ctx.createLinearGradient(
              center.sx - radX * 0.85,
              0,
              center.sx + radX * 0.85,
              0,
            );
            const edgeCol = h.isFrost
              ? "rgba(56, 189, 248, 0)"
              : "rgba(239, 68, 68, 0)";
            const midCol = h.isFrost
              ? "rgba(125, 211, 252, 0.65)"
              : "rgba(248, 113, 113, 0.65)";
            pillarGrad.addColorStop(0, edgeCol);
            pillarGrad.addColorStop(0.35, midCol);
            pillarGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.92)");
            pillarGrad.addColorStop(0.65, midCol);
            pillarGrad.addColorStop(1, edgeCol);
            ctx.fillStyle = pillarGrad;
            ctx.fillRect(
              center.sx - radX * 0.85,
              0,
              radX * 1.7,
              center.sy + radY * 0.4,
            );

            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy, radX, radY, 0, 0, Math.PI * 2);
            ctx.fillStyle = h.isFrost
              ? "rgba(186, 230, 253, 0.62)"
              : "rgba(254, 202, 202, 0.62)";
            ctx.shadowColor = h.isFrost ? "#38bdf8" : "#ef4444";
            ctx.shadowBlur = 18;
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.6;
            ctx.stroke();

            const fxSheet = h.isFrost ? imgFxIceSpike : imgFxGoldFrostBurst;
            if (fxSheet.complete && fxSheet.naturalWidth > 0) {
              const frameCount = 12;
              const fw = fxSheet.naturalWidth / frameCount;
              const fh = fxSheet.naturalHeight;
              const fIdx = Math.floor((tSec * 20) % frameCount);
              const drawSize = h.isFrost
                ? Math.max(radX * 3.2, 185 * center.scale)
                : Math.max(radX * 2.2, 95 * center.scale);
              ctx.drawImage(
                fxSheet,
                fIdx * fw,
                0,
                fw,
                fh,
                center.sx - drawSize / 2,
                h.isFrost ? center.sy - drawSize * 0.88 : center.sy - drawSize * 0.52,
                drawSize,
                drawSize,
              );
            }
          }
          ctx.restore();
        } else {
          const p1 = project25D(h.x - h.rx, h.z - h.rz);
          const p2 = project25D(h.x + h.rx, h.z - h.rz);
          const p3 = project25D(h.x + h.rx, h.z + h.rz);
          const p4 = project25D(h.x - h.rx, h.z + h.rz);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.lineTo(p3.sx, p3.sy);
          ctx.lineTo(p4.sx, p4.sy);
          ctx.closePath();

          if (isWarning) {
            ctx.fillStyle =
              h.kind === "beam"
                ? `rgba(56, 189, 248, ${(0.14 + progress * 0.24).toFixed(3)})`
                : `rgba(15, 23, 42, ${(0.32 + progress * 0.34).toFixed(3)})`;
            ctx.fill();
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle =
              h.kind === "beam"
                ? "rgba(186, 230, 253, 0.9)"
                : "rgba(248, 113, 113, 0.85)";
            ctx.lineWidth = 2.2;
            ctx.stroke();
          } else if (h.kind === "beam") {
            ctx.shadowColor = "#38bdf8";
            ctx.shadowBlur = 22;
            ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.stroke();

            // Bright white-hot plasma center ribbon
            const m1x = (p1.sx + p4.sx) / 2;
            const m1y = (p1.sy + p4.sy) / 2;
            const m2x = (p2.sx + p3.sx) / 2;
            const m2y = (p2.sy + p3.sy) / 2;
            ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(m1x, m1y);
            ctx.lineTo(m2x, m2y);
            ctx.stroke();
          } else {
            // Rectangular ground attack: billowing black shadow-wraith smoke surge
            ctx.shadowColor = "#020617";
            ctx.shadowBlur = 24;
            ctx.fillStyle = "rgba(6, 10, 20, 0.88)";
            ctx.fill();
            ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
            ctx.lineWidth = 2;
            ctx.stroke();

            const m1x = (p1.sx + p4.sx) / 2;
            const m1y = (p1.sy + p4.sy) / 2;
            const m2x = (p2.sx + p3.sx) / 2;
            const m2y = (p2.sy + p3.sy) / 2;
            const spanX = Math.hypot(m2x - m1x, m2y - m1y);
            const spanH = Math.max(24, Math.abs(p4.sy - p1.sy));
            const smokeCount = Math.max(6, Math.min(14, Math.round(spanX / 55)));

            // Dark abyssal smoke plumes billowing upward from the rectangle
            for (let sIdx = 0; sIdx < smokeCount; sIdx += 1) {
              const frac = (sIdx + 0.5) / smokeCount;
              const drift = Math.sin(tSec * 6.5 + sIdx * 1.7) * 10;
              const rise = ((tSec * 1.6 + sIdx * 0.23) % 1) * (spanH * 0.85 + 28);
              const sx = m1x + (m2x - m1x) * frac + drift;
              const sy = m1y + (m2y - m1y) * frac - rise * 0.55;
              const puffR = Math.max(28, spanH * 0.65) * (0.85 + 0.3 * Math.sin(tSec * 5 + sIdx));

              const smokeGrad = ctx.createRadialGradient(sx, sy, puffR * 0.12, sx, sy, puffR);
              smokeGrad.addColorStop(0, "rgba(2, 6, 18, 0.92)");
              smokeGrad.addColorStop(0.55, "rgba(15, 23, 42, 0.72)");
              smokeGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
              ctx.fillStyle = smokeGrad;
              ctx.beginPath();
              ctx.arc(sx, sy, puffR, 0, Math.PI * 2);
              ctx.fill();
            }

            // Eerie pale-crimson/ice-blue soul embers along center
            ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(m1x, m1y);
            ctx.lineTo(m2x, m2y);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 7. Gorgeous Beacon Objective: Antique Golden Lantern (Stage 1) / Frozen Ice Core (Stage 2)
      {
        const bp = project25D(beacon.x, beacon.z);
        const bobY = Math.sin(beacon.pulse) * 6 * bp.scale;
        const pulseScale = 1 + Math.sin(beacon.pulse) * 0.1;
        const r = 28 * bp.scale * pulseScale;

        ctx.save();
        // Ground light pool
        const grad = ctx.createRadialGradient(
          bp.sx,
          bp.sy - 26 * bp.scale + bobY,
          4,
          bp.sx,
          bp.sy - 26 * bp.scale + bobY,
          r * 2.4,
        );
        if (currentStage === 1) {
          grad.addColorStop(0, "rgba(254, 240, 138, 0.82)");
          grad.addColorStop(0.45, "rgba(245, 158, 11, 0.36)");
          grad.addColorStop(1, "rgba(245, 158, 11, 0)");
        } else {
          grad.addColorStop(0, "rgba(224, 242, 254, 0.85)");
          grad.addColorStop(0.45, "rgba(56, 189, 248, 0.4)");
          grad.addColorStop(1, "rgba(56, 189, 248, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bp.sx, bp.sy - 26 * bp.scale + bobY, r * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Ground rune ring
        ctx.strokeStyle = currentStage === 1 ? "#fde047" : "#7dd3fc";
        ctx.shadowColor = currentStage === 1 ? "#f59e0b" : "#38bdf8";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(bp.sx, bp.sy, r * 1.25, r * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Draw real transparent AVIF sprite (Lantern or Ice Core)
        const beaconImg = currentStage === 1 ? imgLantern : imgIceCore;
        if (beaconImg.complete && beaconImg.naturalWidth > 0) {
          const imgSize = (currentStage === 1 ? 82 : 86) * bp.scale * pulseScale;
          ctx.drawImage(
            beaconImg,
            bp.sx - imgSize / 2,
            bp.sy - imgSize * 0.88 + bobY,
            imgSize,
            imgSize,
          );
        }

        ctx.shadowColor = "rgba(0,0,0,0.9)";
        ctx.shadowBlur = 6;
        ctx.fillStyle = currentStage === 1 ? "#fef08a" : "#e0f2fe";
        ctx.font = `bold ${Math.round(13 * bp.scale + 5)}px "Noto Serif TC", serif`;
        ctx.textAlign = "center";
        ctx.fillText(
          currentStage === 1 ? "✦ 旅人提燈" : "✦ 冰結心核",
          bp.sx,
          bp.sy - (currentStage === 1 ? 80 : 86) * bp.scale + bobY,
        );
        ctx.restore();
      }

      // 8. Stage 2 Wandering Traveler Wraiths (unreached-wraith.avif)
      if (currentStage === 2) {
        for (const w of wraiths) {
          const wp = project25D(w.x, w.z);
          const floatY = Math.sin(w.phase) * 8 * wp.scale;
          const stunned = w.stunTimer > 0;
          const facingLeft = px < w.x;

          ctx.save();
          ctx.globalAlpha = stunned ? 0.34 : 0.94;
          // Ground chill shadow
          ctx.fillStyle = "rgba(8, 25, 45, 0.5)";
          ctx.beginPath();
          ctx.ellipse(wp.sx, wp.sy, 22 * wp.scale, 8 * wp.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          if (imgWraith.complete && imgWraith.naturalWidth > 0) {
            const wSize = 98 * wp.scale;
            ctx.translate(wp.sx, wp.sy - wSize * 0.54 + floatY);
            if (!facingLeft) {
              ctx.scale(-1, 1);
            }
            ctx.shadowColor = stunned ? "#fde047" : "#38bdf8";
            ctx.shadowBlur = stunned ? 18 : 14;
            ctx.drawImage(imgWraith, -wSize / 2, -wSize / 2, wSize, wSize);
          }
          ctx.restore();
        }
      }

      for (const g of ghosts) {
        ctx.save();
        ctx.globalAlpha = (g.life / 0.22) * 0.45;
        ctx.fillStyle = "#bae6fd";
        ctx.beginPath();
        ctx.ellipse(
          g.sx,
          g.sy - 24 * g.scale,
          16 * g.scale,
          24 * g.scale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }

      {
        const pp = project25D(px, pz);
        const bob = Math.abs(Math.sin(pWalkPhase)) * 5 * pp.scale;
        const blink = pInvuln > 0 && Math.floor(pInvuln * 14) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.fillStyle =
            slowTimer > 0 ? "rgba(80, 195, 255, 0.5)" : "rgba(0,0,0,0.45)";
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy, 22 * pp.scale, 8 * pp.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          const pSprite =
            playerCutout ??
            (imgPlayer.complete && imgPlayer.naturalWidth > 0 ? imgPlayer : null);
          if (pSprite) {
            const sprW =
              pSprite instanceof HTMLCanvasElement
                ? pSprite.width
                : pSprite.naturalWidth;
            const sprH =
              pSprite instanceof HTMLCanvasElement
                ? pSprite.height
                : pSprite.naturalHeight;
            const drawH = 84 * pp.scale;
            const drawW = drawH * (sprW / Math.max(1, sprH));
            ctx.translate(pp.sx, pp.sy - bob);
            ctx.scale(pFacing, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.shadowColor = "rgba(251, 191, 36, 0.45)";
            ctx.shadowBlur = 10;
            ctx.drawImage(pSprite, -drawW / 2, -drawH, drawW, drawH);
          }
          ctx.restore();
        }
      }

      // 9. Expanding Shockwaves, Glowing Sparks, Blizzard Wind Streaks & Impact Flash
      for (const sw of shockwaves) {
        const p = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = p * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 4 * p + 1;
        ctx.beginPath();
        ctx.arc(sw.sx, sw.sy, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const s of sparks) {
        const p = Math.max(0, s.life / s.maxLife);
        ctx.save();
        ctx.globalAlpha = p;
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(s.sx, s.sy, 4.2 * (0.45 + p * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (windForce !== 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(224, 242, 254, 0.7)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        for (const ws of windStreaks) {
          ctx.globalAlpha = ws.alpha;
          ctx.beginPath();
          ctx.moveTo(ws.x, ws.y);
          ctx.lineTo(ws.x + windForce * ws.len, ws.y + 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (flashAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = flashColor;
        ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [attemptKey, isBattleActive, isBoy, phase2Order]);

  const handleRetry = () => {
    audioEngine.playWoodTap();
    setStage(1);
    setNodesLit(0);
    setPlayerHp(MAX_PLAYER_HP);
    setSlowActive(false);
    setWindDir(0);
    setPhase2Order(shuffleIndices());
    setPhase2FormIdx(0);
    setPhaseTransitionStep(null);
    setDefeated(false);
    setBossLine("「別再往前了……山洞裡沒有春天，只會像我們一樣被凍成雪人！」");
    setReveal({
      id: Date.now(),
      variant: "boss",
      eyebrow: "峽谷守關者 · THE UNREACHED",
      title: "雪人聚合體・不融者",
      subtitle: "THE UNMELTED CONGLOMERATE",
    });
    setAttemptKey((k) => k + 1);
  };

  const transitionDialogues = [
    {
      speaker: "雪人聚合體・不融者",
      sprite: SCENE_ASSETS.unreachedPhase1,
      tone: "dark" as const,
      shake: true,
      text: "「唔……提燈的暖意竟然融化了外殼……？不，別再往前了，你還沒準備好看見我們真正的樣子！」",
    },
    {
      speaker: currentPhase2Form.title,
      sprite: currentPhase2Form.src,
      tone: "dark" as const,
      shake: false,
      text: currentPhase2Form.line,
    },
    {
      speaker: isBoy ? "提燈少年" : "圍巾少女",
      sprite: isBoy ? SCENE_ASSETS.playerBoy : SCENE_ASSETS.playerGirl,
      tone: "warm" as const,
      shake: false,
      text: isBoy
        ? "「我不會停在這裡的——把你們的恐懼與遺憾，全部交給我的提燈吧！」"
        : "「我明白你們的害怕，但這個永冬必須結束。讓我帶你們一起走向春天！」",
    },
  ];

  const currentTransition =
    phaseTransitionStep !== null
      ? transitionDialogues[phaseTransitionStep] ?? null
      : null;

  const advanceTransition = () => {
    if (phaseTransitionStep === null) return;
    const next = phaseTransitionStep + 1;
    if (next >= transitionDialogues.length) {
      audioEngine.playFindChime(2);
      resumePhase2Ref.current?.();
      return;
    }
    if (next === 1) {
      audioEngine.playDoorMonsterOpen();
    } else {
      audioEngine.playWoodTap();
    }
    setPhaseTransitionStep(next);
  };

  const advanceTransitionRef = useRef(advanceTransition);
  advanceTransitionRef.current = advanceTransition;

  const currentIntroSlide =
    introStep !== null ? PRE_BATTLE_SLIDES[introStep] ?? null : null;

  const prevIntro = () => {
    if (introStep === null || introStep <= 0) return;
    audioEngine.playWoodTap();
    setIntroStep((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
  };

  const prevTransition = () => {
    if (phaseTransitionStep === null || phaseTransitionStep <= 0) return;
    audioEngine.playWoodTap();
    setPhaseTransitionStep((prev) =>
      prev !== null && prev > 0 ? prev - 1 : prev,
    );
  };

  useCutsceneKeys({
    enabled: Boolean(currentIntroSlide),
    onNext: advanceIntro,
    onPrev: prevIntro,
  });

  useCutsceneKeys({
    enabled: Boolean(currentTransition),
    onNext: advanceTransition,
    onPrev: prevTransition,
  });

  useCutsceneKeys({
    enabled: !currentIntroSlide && stage === 3 && stage3Ready,
    onNext: onPass,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="峽谷守關者：未至者"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#070b12]/92 p-2 backdrop-blur-sm sm:p-3"
    >
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-frost/35 bg-[#0e141f] shadow-[0_28px_90px_rgba(0,0,0,0.85)] ${
          currentIntroSlide?.shake || currentTransition?.shake
            ? "animate-[dialogue-jolt_460ms_ease-out_2]"
            : ""
        }`}
      >
        {reveal && (
          <AreaRevealOverlay reveal={reveal} onDone={() => setReveal(null)} />
        )}

        {/* Top HUD Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141c2b] px-5 py-2.5 text-parchment">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-frost/20 px-2.5 py-0.5 text-xs font-bold text-[#a5d8f3]">
              {currentIntroSlide
                ? `戰前演出 ${(introStep ?? 0) + 1} / ${PRE_BATTLE_SLIDES.length}`
                : currentTransition
                  ? `階段轉換 ${(phaseTransitionStep ?? 0) + 1} / ${transitionDialogues.length}`
                  : `階段 ${stage} / 3`}
            </span>
            <span className="font-serif-story text-sm font-bold tracking-wider sm:text-base">
              {currentIntroSlide
                ? currentIntroSlide.badge
                : currentTransition
                  ? currentTransition.speaker
                  : stage === 1
                    ? "未至者・雪人聚合體"
                    : stage === 2
                      ? currentPhase2Form.title
                      : "未至者・千燈送行"}
            </span>
          </div>

          {currentIntroSlide ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playWoodTap();
                  startBattleFromIntro();
                }}
                className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
              >
                略過演出
              </button>
              <button
                type="button"
                onClick={onRetreat}
                className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
              >
                退回峽谷
              </button>
            </div>
          ) : currentTransition ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRetreat}
                className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
              >
                退回峽谷
              </button>
            </div>
          ) : stage < 3 && (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-bold text-rose-300">
                {"♥".repeat(playerHp)}
                {"♡".repeat(Math.max(0, MAX_PLAYER_HP - playerHp))}
              </span>
              <span className="rounded-lg bg-amber-warm/25 px-2.5 py-0.5 font-bold text-amber-glow">
                {stage === 1 ? "提燈" : "心核"}：{nodesLit}/
                {stage === 1 ? STAGE1_NODES : STAGE2_NODES}
              </span>
              <span className="hidden rounded-lg bg-white/10 px-2 py-0.5 font-mono text-[11px] text-[#bae6fd] sm:inline">
                衝刺 {dashReadyPct}%
              </span>
              {slowActive && (
                <span className="rounded-lg bg-sky-500/25 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                  霜凍緩速
                </span>
              )}
              {windDir !== 0 && (
                <span className="rounded-lg bg-slate-500/35 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                  {windDir < 0 ? "← 強風吹襲" : "強風吹襲 →"}
                </span>
              )}
              <button
                type="button"
                onClick={onRetreat}
                className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
              >
                退回峽谷
              </button>
            </div>
          )}
        </div>

        {/* Pre-battle Intro OR Stage 1 & 2 Canvas OR Stage 3 Cutscene */}
        {currentIntroSlide ? (
          <div
            onClick={advanceIntro}
            className="relative aspect-[16/9] w-full shrink-0 cursor-pointer overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#1d293b,#0a0f18_78%)]"
          >
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <img
                key={`intro-img-${introStep}`}
                src={currentIntroSlide.image}
                alt={currentIntroSlide.badge}
                draggable={false}
                className={
                  currentIntroSlide.isMonster
                    ? "animate-fade-in-story h-[86%] w-auto object-contain drop-shadow-[0_0_38px_rgba(110,148,170,0.55)]"
                    : `animate-fade-in-story size-full object-cover ${
                        currentIntroSlide.shake ? "scale-105 brightness-90" : ""
                      }`
                }
              />
            </div>
            <SnowfallOverlay flakeCount={currentIntroSlide.shake ? 85 : 50} className="z-10" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(8,11,16,0.9)_0%,transparent_48%)]"
            />
          </div>
        ) : stage < 3 ? (
          <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black">
            <canvas
              ref={canvasRef}
              className="block size-full touch-none"
            />
            <SnowfallOverlay flakeCount={45} className="z-10" />

            {activeSkillLabel && !currentTransition && !defeated && (
              <div className="animate-fade-in-story pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-sky-300/60 bg-[#091220]/90 px-5 py-1.5 text-sm font-bold tracking-widest text-[#bae6fd] shadow-xl backdrop-blur-sm sm:text-base">
                ✦ {activeSkillLabel}
              </div>
            )}

            {/* Phase 1 -> Phase 2 Cinematic Stage Backdrop (dialogue renders in unified bottom CutsceneDialogueBox) */}
            {currentTransition && (
              <div
                onClick={advanceTransition}
                className="animate-fade-in-story absolute inset-0 z-30 flex cursor-pointer items-center justify-center overflow-hidden bg-[#060910]"
              >
                <img
                  src={SCENE_ASSETS.unreachedArenaBg}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 size-full scale-105 object-cover opacity-40 brightness-50"
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    currentTransition.tone === "dark"
                      ? "bg-[radial-gradient(circle_at_center,rgba(14,116,144,0.28)_0%,rgba(5,9,16,0.9)_78%)]"
                      : "bg-[radial-gradient(circle_at_center,rgba(245,192,101,0.22)_0%,rgba(5,9,16,0.88)_78%)]"
                  }`}
                />
                <img
                  src={SCENE_ASSETS.unreachedClockSigil}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  style={{ animationDuration: "24s" }}
                  className="pointer-events-none absolute size-[72%] animate-spin object-contain opacity-65"
                />
                <SnowfallOverlay flakeCount={55} className="z-10" />
                <img
                  key={`trans-sprite-${phaseTransitionStep}`}
                  src={currentTransition.sprite}
                  alt={currentTransition.speaker}
                  draggable={false}
                  className={`animate-fade-in-story relative z-10 max-h-[82%] w-auto object-contain transition-all duration-500 ${
                    currentTransition.tone === "dark"
                      ? "drop-shadow-[0_0_38px_rgba(125,211,252,0.6)]"
                      : "rounded-2xl drop-shadow-[0_0_32px_rgba(245,192,101,0.5)]"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(6,9,16,0.88)_0%,transparent_42%)]"
                />
              </div>
            )}

            {/* Defeat Overlay */}
            {defeated && (
              <div className="animate-fade-in-story absolute inset-0 z-30 flex items-center justify-center bg-[#060910]/90 p-5 backdrop-blur-sm">
                <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-rose-400/40 bg-[#141722] p-6 text-center text-parchment shadow-2xl">
                  <h3 className="font-serif-story text-lg font-bold text-rose-300">
                    你的腳步在風雪中停下了……
                  </h3>
                  <p className="text-xs leading-relaxed text-parchment/75">
                    未至者的寒意暫時淹沒了提燈的微光，但峽谷裡的燈火仍在等著你再次前行。
                  </p>
                  <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2 text-sm font-bold text-parchment transition hover:bg-amber-warm/90"
                    >
                      重新挑戰未至者
                    </button>
                    <button
                      type="button"
                      onClick={onRetreat}
                      className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-parchment transition hover:bg-white/20"
                    >
                      退回峽谷
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Stage 3: Pure Story Cutscene (Lantern Farewell) */
          <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0a0f18]">
            <SnowfallOverlay flakeCount={28} className="z-10" />
            <img
              src={SCENE_ASSETS.unreachedPhase3}
              alt="千燈送行"
              draggable={false}
              className="animate-fade-in-story absolute inset-0 z-10 size-full object-cover"
            />
          </div>
        )}

        {/* Unified Bottom Panel: CutsceneDialogueBox for Story Cutscenes, Compact Strip for Active Combat */}
        {currentIntroSlide ? (
          <CutsceneDialogueBox accent="frost">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div key={`intro-text-${introStep}`} className="animate-fade-in-story min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} border-[#7dd3fc]/55 bg-[#0c4a6e]/75 text-[#bae6fd]`}
                  >
                    {currentIntroSlide.badge}
                  </span>
                  <span className={CUTSCENE_STEP_CLASS}>
                    {(introStep ?? 0) + 1} / {PRE_BATTLE_SLIDES.length}
                  </span>
                </div>
                <p className={`${CUTSCENE_LINE_CLASS} text-[#e0f2fe]`}>
                  {currentIntroSlide.line}
                </p>
                <p className={CUTSCENE_SUBLINE_CLASS}>
                  {currentIntroSlide.subline}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {(introStep ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={prevIntro}
                    className={CUTSCENE_PREV_BTN_CLASS}
                  >
                    ‹ 上一句
                  </button>
                )}
                <button
                  type="button"
                  onClick={advanceIntro}
                  className={CUTSCENE_NEXT_BTN_CLASS}
                >
                  {(introStep ?? 0) >= PRE_BATTLE_SLIDES.length - 1
                    ? "迎戰不融者 →"
                    : "繼續 (Space) ›"}
                </button>
              </div>
            </div>
          </CutsceneDialogueBox>
        ) : currentTransition ? (
          <CutsceneDialogueBox
            accent={currentTransition.tone === "dark" ? "frost" : "gold"}
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div
                key={`trans-text-${phaseTransitionStep}`}
                className="animate-fade-in-story min-w-0 flex-1"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} ${
                      currentTransition.tone === "dark"
                        ? "border-[#7dd3fc]/55 bg-[#0c4a6e]/75 text-[#bae6fd]"
                        : "border-amber-glow/50 bg-amber-glow/15 text-amber-glow"
                    }`}
                  >
                    {currentTransition.speaker}
                  </span>
                  <span className={CUTSCENE_STEP_CLASS}>
                    {(phaseTransitionStep ?? 0) + 1} / {transitionDialogues.length}
                  </span>
                </div>
                <p
                  className={`${CUTSCENE_LINE_CLASS} ${
                    currentTransition.tone === "dark"
                      ? "text-[#e0f2fe]"
                      : "text-parchment"
                  }`}
                >
                  {currentTransition.text}
                </p>
                <p className={CUTSCENE_SUBLINE_CLASS}>
                  安撫 {STAGE2_NODES} 顆「冰結心核」即可平息未至者的悲鳴。
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {(phaseTransitionStep ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={prevTransition}
                    className={CUTSCENE_PREV_BTN_CLASS}
                  >
                    ‹ 上一句
                  </button>
                )}
                <button
                  type="button"
                  onClick={advanceTransition}
                  className={CUTSCENE_NEXT_BTN_CLASS}
                >
                  {(phaseTransitionStep ?? 0) >= transitionDialogues.length - 1
                    ? "迎戰第二階段 →"
                    : "繼續 (Space) ›"}
                </button>
              </div>
            </div>
          </CutsceneDialogueBox>
        ) : stage < 3 ? (
          <div className="w-full shrink-0 border-t border-white/10 bg-[#0b1320] px-5 py-3 text-parchment sm:px-7">
            <div className="flex flex-col justify-between gap-1.5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="font-serif-story text-sm font-semibold text-[#e0f2fe] sm:text-base">
                  {bossLine}
                </p>
                <p className="mt-0.5 text-xs text-parchment/72 sm:text-sm">
                  {stage === 1
                    ? `操作：WASD / 方向鍵或滑鼠移動，Space / Shift 衝刺。凍裂棋盤出現時請站進綠色「安全」方格，並點亮 ${STAGE1_NODES} 盞旅人提燈！`
                    : `操作：WASD / 方向鍵或滑鼠移動，用 Space / Shift 衝刺穿過「徘徊怨靈」可暫時驅散牠們，同時安撫 ${STAGE2_NODES} 顆冰結心核！`}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <CutsceneDialogueBox accent="gold">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="animate-fade-in-story min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`${CUTSCENE_BADGE_CLASS} border-amber-glow/50 bg-amber-warm/25 text-amber-glow`}
                  >
                    送行者・千燈引路
                  </span>
                </div>
                <p className={`${CUTSCENE_LINE_CLASS} text-amber-glow`}>
                  「我們早就回不去了……名字被風雪抹掉，連家鄉春天的模樣都快想不起來了。」
                </p>
                <p className="font-serif-story text-base font-medium leading-relaxed text-[#e0f2fe] sm:text-lg lg:text-xl">
                  「可你的提燈還亮著啊……帶著我們再也走不到的明天，替這些停在冬天裡的人，把那扇門推開吧。」
                </p>
                <p className={CUTSCENE_SUBLINE_CLASS}>
                  {isBoy
                    ? "無數雙凍得發青的手一起托起將熄的提燈，在雪谷兩側排成微弱卻倔強的光廊——那是他們用最後一絲溫度，替你照亮的路。"
                    : "無數雙透明的手在風雪裡輕輕拂過你的格紋圍巾，將殘存的餘溫留給了你——那些再也等不到春天的人，正靜靜目送你走向盡頭。"}
                </p>
              </div>
              <button
                type="button"
                disabled={!stage3Ready}
                onClick={() => {
                  if (!stage3Ready) return;
                  onPass();
                }}
                className={`shrink-0 rounded-xl px-6 py-3 text-sm font-bold shadow-lg transition sm:text-base ${
                  stage3Ready
                    ? "cursor-pointer bg-gradient-to-r from-[#f5c065] to-[#ffdf94] text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] hover:scale-105"
                    : "cursor-default border border-white/15 bg-white/10 text-parchment/50"
                }`}
              >
                {stage3Ready ? "背負千燈遺願，前往石門 →" : "……"}
              </button>
            </div>
          </CutsceneDialogueBox>
        )}
      </div>
    </div>
  );
}

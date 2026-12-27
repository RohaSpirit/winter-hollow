import { useEffect, useRef, useState } from "react";
import { AreaRevealOverlay, type RevealData } from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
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

interface MaroBattleModalProps {
  loopCount: number;
  initialStage?: 1 | 2 | 3;
  onStageChange?: (stage: 1 | 2 | 3) => void;
  onVictory: () => void;
  onRetreat?: () => void;
  onDefeat?: (reasonText: string) => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 720;
const CORE_X = LOGICAL_W / 2;
const CORE_Y = 355;
const SHIELD_RADIUS = 40;
const MAX_WILLPOWER = 3;
const STAGE1_TIME_LIMIT_SEC = 45;

interface FallingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isMemory: boolean;
  phase: number;
}

interface IncomingThreat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isThorn: boolean;
}

interface ObsessionThread {
  x1: number;
  y1: number;
  cutX: number;
  cutY: number;
  timer: number;
  maxTimer: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SlashArc {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
}

interface AmbientFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  golden: boolean;
}

const MAX_MEMORY_TURNS = 15;

const MEMORY_PAIRS = [
  {
    pairId: "daisy",
    art: SCENE_ASSETS.maroHolyDaisy,
    label: "迎春小花",
    isScreenBlend: true,
    accentClass: "border-amber-300 bg-[#2b1f09] text-[#fef08a]",
  },
  {
    pairId: "sigil",
    art: SCENE_ASSETS.maroSigil,
    label: "冰晶雪花",
    isScreenBlend: true,
    accentClass: "border-sky-300 bg-[#0b233d] text-[#bae6fd]",
  },
  {
    pairId: "rainbow-fish",
    art: "./assets/rainbowFish.avif",
    label: "虹彩幻冬魚",
    isScreenBlend: false,
    accentClass: "border-emerald-300 bg-[#0a2a26] text-[#a7f3d0]",
  },
  {
    pairId: "snow-key",
    art: "./assets/Gemini_Generated_Image_48666c547febfc15 (9).avif",
    label: "雪花鑰匙",
    isScreenBlend: false,
    accentClass: "border-violet-300 bg-[#1f163b] text-[#ddd6fe]",
  },
  {
    pairId: "ladybug",
    art: SCENE_ASSETS.ladybug,
    label: "紅點瓢蟲",
    isScreenBlend: false,
    accentClass: "border-rose-300 bg-[#35111a] text-[#fecdd3]",
  },
  {
    pairId: "snowman",
    art: SCENE_ASSETS.snowman,
    label: "圍巾雪人",
    isScreenBlend: false,
    accentClass: "border-orange-300 bg-[#2e1b10] text-[#fed7aa]",
  },
  {
    pairId: "golden-worm",
    art: SCENE_ASSETS.goldenEarthworm,
    label: "黃金蚯蚓",
    isScreenBlend: false,
    accentClass: "border-yellow-300 bg-[#332708] text-[#fef9c3]",
  },
  {
    pairId: "shovel",
    art: SCENE_ASSETS.shovel,
    label: "探險小鏟",
    isScreenBlend: false,
    accentClass: "border-teal-300 bg-[#0c292f] text-[#99f6e4]",
  },
] as const;

interface MemoryCard {
  uid: number;
  pairId: string;
  art: string;
  label: string;
  isScreenBlend: boolean;
  accentClass: string;
}

function createMemoryDeck(): MemoryCard[] {
  const deck: MemoryCard[] = [];
  let uid = 1;
  for (const p of MEMORY_PAIRS) {
    deck.push({
      uid: uid++,
      pairId: p.pairId,
      art: p.art,
      label: p.label,
      isScreenBlend: p.isScreenBlend,
      accentClass: p.accentClass,
    });
    deck.push({
      uid: uid++,
      pairId: p.pairId,
      art: p.art,
      label: p.label,
      isScreenBlend: p.isScreenBlend,
      accentClass: p.accentClass,
    });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = tmp;
  }
  return deck;
}

const STAGE_INFO: Record<
  1 | 2 | 3,
  { badge: string; title: string; guide: string; whisper: string }
> = {
  1: {
    badge: "階段一：遺忘者・馬羅",
    title: "記憶翻牌・喚回失落的名字",
    guide: `${STAGE1_TIME_LIMIT_SEC} 秒且 ${MAX_MEMORY_TURNS} 輪內配對全部 8 組記憶卡，超時或次數用盡會重新散落！`,
    whisper: "「……這裡好黑，我的記憶全碎成一張張片段了……趁風雪吞沒前幫我拼起來好嗎？」",
  },
  2: {
    badge: "階段二：悲泣者・馬羅",
    title: "極光靈域・接住記憶花瓣",
    guide: "接住 10 片金色記憶花瓣，閃避密集霜刃與悲泣冰環，並迅速斬斷執念紅絲！",
    whisper: "「哥哥說過春天會回來的……可是為什麼大家都在雪地裡哭泣呢……」",
  },
  3: {
    badge: "階段三：守望者・馬羅",
    title: "冰湖花海・守護春之聖花",
    guide: "操控金色符文護盾攔截多方向冰矛與荊棘齊射，主動格擋可加速聖花綻放！",
    whisper: "「拜託你……不要讓這最後一朵花也凍死在冬天裡……！」",
  },
};

export function MaroBattleModal({
  loopCount,
  initialStage = 1,
  onStageChange,
  onVictory,
  onRetreat,
  onDefeat,
}: MaroBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [attemptKey, setAttemptKey] = useState(0);
  const [stage, setStage] = useState<1 | 2 | 3>(initialStage);
  const stageRef = useRef<1 | 2 | 3>(initialStage);
  const [willpower, setWillpower] = useState(MAX_WILLPOWER);
  const [progressPct, setProgressPct] = useState(0);
  const [defeatedReason, setDefeatedReason] = useState<string | null>(null);
  const [showStage3Awaken, setShowStage3Awaken] = useState(false);
  const [awakenReady, setAwakenReady] = useState(false);
  const [victoryBloom, setVictoryBloom] = useState(false);
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>(() =>
    createMemoryDeck(),
  );
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isCheckingPair, setIsCheckingPair] = useState(false);
  const [flipTurns, setFlipTurns] = useState(0);
  const [stage1SecondsLeft, setStage1SecondsLeft] = useState(STAGE1_TIME_LIMIT_SEC);
  const [maroReveal, setMaroReveal] = useState<RevealData | null>(() => ({
    id: Date.now(),
    variant: "chapter",
    eyebrow: "馬羅線・第一階段",
    title: "遺忘者・馬羅",
    subtitle: "MARO, THE FORGOTTEN",
  }));

  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);
  const resumeStage3Ref = useRef<(() => void) | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    stageRef.current = stage;
    onStageChange?.(stage);
  }, [onStageChange, stage]);

  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
  }, [onVictory, onDefeat]);

  useEffect(() => {
    return () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showStage3Awaken) {
      setAwakenReady(false);
      return;
    }
    setAwakenReady(false);
    const timer = window.setTimeout(() => setAwakenReady(true), 700);
    return () => window.clearTimeout(timer);
  }, [showStage3Awaken]);

  const handleConfirmStage3 = () => {
    if (!awakenReady) return;
    audioEngine.playDoorSlam();
    setShowStage3Awaken(false);
    resumeStage3Ref.current?.();
  };

  useCutsceneKeys({
    enabled: showStage3Awaken && awakenReady,
    onNext: handleConfirmStage3,
  });

  // Stage 1 countdown timer (adds real tension to the 4x4 memory match)
  useEffect(() => {
    if (stage !== 1 || defeatedReason || matchedPairIds.size >= MEMORY_PAIRS.length) {
      return;
    }
    const id = window.setInterval(() => {
      setStage1SecondsLeft((prev) => {
        if (prev <= 1) {
          audioEngine.playStumble();
          setDefeatedReason("記憶在漫天風雪裡消散殆盡，沒能及時喚回馬羅的名字……");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [defeatedReason, matchedPairIds.size, stage]);

  const inCanvasBattle = stage >= 2;

  // 悲泣者・馬羅各階段 BGM：第一階段悲傷的連鎖 → 第二階段伊卡洛斯的墜落 → 第三階段海に降る雪
  useEffect(() => {
    if (stage === 1) {
      audioEngine.playBgm(PENDING_SCENE_BGM.maroPhase1, { fadeOutMs: 900 });
    } else if (stage === 2 && !showStage3Awaken) {
      audioEngine.playBgm(PENDING_SCENE_BGM.maroPhase2, { fadeOutMs: 900 });
    } else {
      audioEngine.playBgm("uminifuruyuki", { fadeInMs: 1000, fadeOutMs: 800 });
    }
  }, [showStage3Awaken, stage]);

  useEffect(() => {
    if (!inCanvasBattle) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    // Load all rich battle visuals (backgrounds + black-screen VFX + sprites)
    const loadImg = (src: string): HTMLImageElement => {
      const img = new Image();
      img.src = src;
      return img;
    };

    const bgPhase2 = loadImg(SCENE_ASSETS.maroArenaPhase2);
    const bgPhase3 = loadImg(SCENE_ASSETS.maroArenaPhase3);
    const imgSigil = loadImg(SCENE_ASSETS.maroSigil);
    const imgHolyDaisy = loadImg(SCENE_ASSETS.maroHolyDaisy);
    const imgSpiritWings = loadImg(SCENE_ASSETS.maroSpiritWings);

    const cutoutWhiteBg = (img: HTMLImageElement): HTMLCanvasElement | null => {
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
      const enqueue = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const idx = y * w + x;
        if (visited[idx]) return;
        const p = idx * 4;
        const brightness =
          ((data[p] ?? 0) + (data[p + 1] ?? 0) + (data[p + 2] ?? 0)) / 3;
        if (brightness <= 220) return;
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
        const y = Math.floor(idx / w);
        enqueue(x + 1, y);
        enqueue(x - 1, y);
        enqueue(x, y + 1);
        enqueue(x, y - 1);
      }
      octx.putImageData(imageData, 0, 0);
      return off;
    };

    let sprite2: HTMLCanvasElement | null = null;
    let sprite3: HTMLCanvasElement | null = null;
    const loadSprite = (
      src: string,
      assign: (c: HTMLCanvasElement | null) => void,
    ) => {
      const img = new Image();
      img.onload = () => assign(cutoutWhiteBg(img));
      img.src = src;
    };
    loadSprite(SCENE_ASSETS.maroPhase2, (c) => {
      sprite2 = c;
    });
    loadSprite(SCENE_ASSETS.maroPhase3, (c) => {
      sprite3 = c;
    });

    // Simulation state (Canvas runs Stage 2 & 3)
    let settled = false;
    let paused = false;
    let currentStage: 2 | 3 = stageRef.current === 3 ? 3 : 2;
    let hp = MAX_WILLPOWER;
    let invuln = 0;
    let shakeTime = 0;
    let shakeAmp = 0;
    let flashAlpha = 0;
    let flashColor = "#fde047";
    let cursorX = CORE_X;
    let cursorY = CORE_Y + 150;
    const cursorTrail: Array<{ x: number; y: number }> = [];

    // Stage 2: Falling memory petals + frost + obsession threads + weeping ice rings
    let collectedPetals = 0;
    const TARGET_PETALS = 10;
    const petals: FallingPetal[] = [];
    let petalTimer = 0.28;
    const threads: ObsessionThread[] = [];
    let threadTimer = 2.2;
    let ringTimer = 4.0;

    // Stage 3: Guard the Last Daisy (bloom 0..100)
    let bloom = 0;
    const threats: IncomingThreat[] = [];
    let threatTimer = 0.48;
    let volleyTimer = 3.8;

    const sparks: Spark[] = [];
    const shockwaves: Shockwave[] = [];
    const slashArcs: SlashArc[] = [];

    // Ambient snow & golden spores inside canvas
    const ambientFlakes: AmbientFlake[] = Array.from({ length: 58 }, (_, i) => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      r: 1.4 + Math.random() * 2.8,
      vy: 22 + Math.random() * 44,
      vx: (Math.random() - 0.5) * 18,
      phase: Math.random() * Math.PI * 2,
      golden: i % 4 === 0,
    }));

    const triggerShake = (amp: number, duration: number) => {
      shakeAmp = Math.max(shakeAmp, amp);
      shakeTime = Math.max(shakeTime, duration);
    };

    const triggerFlash = (color: string, alpha: number) => {
      flashColor = color;
      flashAlpha = Math.max(flashAlpha, alpha);
    };

    const spawnShockwave = (
      x: number,
      y: number,
      maxR: number,
      color: string,
      maxLife = 0.42,
    ) => {
      shockwaves.push({ x, y, r: 8, maxR, life: maxLife, maxLife, color });
    };

    const spawnBurst = (x: number, y: number, color: string, count = 16) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 70 + Math.random() * 175;
        const maxLife = 0.42 + Math.random() * 0.32;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: maxLife,
          maxLife,
          size: 2.2 + Math.random() * 3.2,
          color,
        });
      }
    };

    const damagePlayer = (reason: string) => {
      if (invuln > 0 || settled) return;
      hp = Math.max(0, hp - 1);
      invuln = 0.85;
      setWillpower(hp);
      audioEngine.playStumble();
      triggerShake(10, 0.32);
      triggerFlash("#ef4444", 0.3);
      spawnBurst(cursorX, cursorY, "#fb7185", 22);
      spawnShockwave(cursorX, cursorY, 90, "#f43f5e", 0.38);
      if (hp <= 0) {
        settled = true;
        setDefeatedReason(reason);
      }
    };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      cursorX = Math.max(
        24,
        Math.min(LOGICAL_W - 24, ((clientX - rect.left) / rect.width) * LOGICAL_W),
      );
      cursorY = Math.max(
        24,
        Math.min(LOGICAL_H - 24, ((clientY - rect.top) / rect.height) * LOGICAL_H),
      );
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onPointerDown = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);

    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      if (invuln > 0) invuln = Math.max(0, invuln - dt);
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime <= 0) shakeAmp = 0;
      }
      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.4);

      // Cursor ribbon trail
      cursorTrail.push({ x: cursorX, y: cursorY });
      if (cursorTrail.length > 14) cursorTrail.shift();

      // Update ambient flakes
      for (const fl of ambientFlakes) {
        const riseMode = currentStage === 3 && fl.golden;
        fl.x += (fl.vx + Math.sin(t * 1.3 + fl.phase) * 16) * dt;
        fl.y += (riseMode ? -fl.vy * 0.7 : fl.vy) * dt;
        if (fl.y > LOGICAL_H + 10) {
          fl.y = -10;
          fl.x = Math.random() * LOGICAL_W;
        } else if (fl.y < -10) {
          fl.y = LOGICAL_H + 10;
          fl.x = Math.random() * LOGICAL_W;
        }
        if (fl.x < -12) fl.x = LOGICAL_W + 12;
        if (fl.x > LOGICAL_W + 12) fl.x = -12;
      }

      // Update sparks, shockwaves & slash arcs
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i]!;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.96;
        sp.vy *= 0.96;
        sp.life -= dt;
        if (sp.life <= 0) sparks.splice(i, 1);
      }
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i]!;
        sw.life -= dt;
        const p = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.r = 8 + (sw.maxR - 8) * (1 - Math.pow(1 - p, 2));
        if (sw.life <= 0) shockwaves.splice(i, 1);
      }
      for (let i = slashArcs.length - 1; i >= 0; i -= 1) {
        const sa = slashArcs[i]!;
        sa.life -= dt;
        if (sa.life <= 0) slashArcs.splice(i, 1);
      }

      // === STAGE SIMULATION ===
      if (!settled && !paused) {
        if (currentStage === 2) {
          const paceBoost = collectedPetals / TARGET_PETALS;
          petalTimer -= dt;
          if (petalTimer <= 0) {
            petalTimer = Math.max(0.19, 0.29 - paceBoost * 0.08);
            const isMemory = Math.random() < 0.34;
            petals.push({
              x: 65 + Math.random() * (LOGICAL_W - 130),
              y: -24,
              vx: (Math.random() - 0.5) * 56,
              vy: isMemory
                ? 165 + Math.random() * 70
                : 245 + Math.random() * 115 + paceBoost * 45,
              r: isMemory ? 15 : 14,
              isMemory,
              phase: Math.random() * Math.PI * 2,
            });
          }

          // Weeping Ice Ring: periodic 6-way radial burst from Maro so player must stay mobile
          ringTimer -= dt;
          if (ringTimer <= 0) {
            ringTimer = Math.max(3.1, 4.3 - paceBoost * 1.0);
            const baseAng = t * 0.9;
            spawnShockwave(CORE_X, CORE_Y, 130, "#7dd3fc", 0.45);
            for (let k = 0; k < 6; k += 1) {
              const ang = baseAng + (Math.PI * 2 * k) / 6;
              const spd = 205 + paceBoost * 45;
              threats.push({
                x: CORE_X + Math.cos(ang) * 28,
                y: CORE_Y + Math.sin(ang) * 28,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 12,
                isThorn: false,
              });
            }
          }

          // Update Stage 2 radial ice ring projectiles
          for (let i = threats.length - 1; i >= 0; i -= 1) {
            const th = threats[i]!;
            th.x += th.vx * dt;
            th.y += th.vy * dt;
            if (Math.hypot(th.x - cursorX, th.y - cursorY) <= 22 + th.r) {
              threats.splice(i, 1);
              damagePlayer("馬羅的悲泣冰環擊碎了你的防線……");
              continue;
            }
            if (
              th.x < -80 ||
              th.x > LOGICAL_W + 80 ||
              th.y < -80 ||
              th.y > LOGICAL_H + 80
            ) {
              threats.splice(i, 1);
            }
          }

          for (let i = petals.length - 1; i >= 0; i -= 1) {
            const pt = petals[i]!;
            pt.phase += dt * 3.6;
            pt.x += (pt.vx + Math.sin(pt.phase) * 34) * dt;
            pt.y += pt.vy * dt;

            const dist = Math.hypot(pt.x - cursorX, pt.y - cursorY);
            if (pt.isMemory && dist <= SHIELD_RADIUS + pt.r) {
              petals.splice(i, 1);
              collectedPetals += 1;
              setProgressPct(
                Math.min(100, Math.round((collectedPetals / TARGET_PETALS) * 100)),
              );
              audioEngine.playFindChime(collectedPetals);
              spawnBurst(pt.x, pt.y, "#fde047", 20);
              spawnShockwave(pt.x, pt.y, 76, "#fde047", 0.36);
              triggerFlash("#fde047", 0.14);

              if (collectedPetals >= TARGET_PETALS) {
                paused = true;
                petals.length = 0;
                threads.length = 0;
                threats.length = 0;
                triggerShake(8, 0.3);
                triggerFlash("#bae6fd", 0.35);
                spawnShockwave(CORE_X, CORE_Y, 280, "#7dd3fc", 0.7);
                spawnBurst(CORE_X, CORE_Y, "#bae6fd", 36);
                audioEngine.playDoorSlam();
                resumeStage3Ref.current = () => {
                  currentStage = 3;
                  paused = false;
                  setStage(3);
                  setProgressPct(0);
                  setMaroReveal({
                    id: Date.now() + Math.random(),
                    variant: "boss",
                    eyebrow: "馬羅線・第三階段",
                    title: "守望者・馬羅",
                    subtitle: "MARO, WATCHER OF THE LAST DAISY",
                  });
                };
                setShowStage3Awaken(true);
                break;
              }
              continue;
            } else if (!pt.isMemory && dist <= 22 + pt.r) {
              petals.splice(i, 1);
              damagePlayer("悲傷的霜刃穿透了你的意志，你也陷入了馬羅的哭泣中……");
              continue;
            }

            if (pt.y > LOGICAL_H + 30) petals.splice(i, 1);
          }

          // Mash obsession threads (faster, tighter deadline, up to 3 concurrent)
          threadTimer -= dt;
          if (threadTimer <= 0 && threads.length < 3) {
            threadTimer = Math.max(1.85, 2.6 - paceBoost * 0.65);
            const ang = Math.random() * Math.PI * 2;
            const x1 = CORE_X + Math.cos(ang) * 285;
            const y1 = CORE_Y + Math.sin(ang) * 215;
            const deadline = Math.max(3.0, 3.8 - paceBoost * 0.6);
            threads.push({
              x1,
              y1,
              cutX: (CORE_X + x1) / 2,
              cutY: (CORE_Y + y1) / 2,
              timer: deadline,
              maxTimer: deadline,
            });
          }

          for (let i = threads.length - 1; i >= 0; i -= 1) {
            const th = threads[i]!;
            th.timer -= dt;
            if (Math.hypot(cursorX - th.cutX, cursorY - th.cutY) <= 34) {
              threads.splice(i, 1);
              audioEngine.playWoodTap();
              triggerShake(5, 0.16);
              spawnBurst(th.cutX, th.cutY, "#fde047", 18);
              spawnBurst(th.cutX, th.cutY, "#fb7185", 14);
              spawnShockwave(th.cutX, th.cutY, 85, "#fb7185", 0.34);
              slashArcs.push({
                x: th.cutX,
                y: th.cutY,
                angle: Math.random() * Math.PI,
                life: 0.28,
                maxLife: 0.28,
              });
              continue;
            }
            if (th.timer <= 0) {
              threads.splice(i, 1);
              damagePlayer("馬許的執念紅線鎖住了馬羅，記憶再度封凍……");
            }
          }
        } else {
          // Stage 3: Guard the Last Holy Daisy (intense multi-angle & pincer volleys)
          const progressRatio = bloom / 100;
          bloom = Math.min(100, bloom + dt * 3.2);
          setProgressPct(Math.round(bloom));

          const spawnThreatFromAngle = (ang: number, spd: number, isThorn: boolean) => {
            const sx = CORE_X + Math.cos(ang) * 525;
            const sy = CORE_Y + Math.sin(ang) * 420;
            const aim = Math.atan2(CORE_Y - sy, CORE_X - sx);
            threats.push({
              x: sx,
              y: sy,
              vx: Math.cos(aim) * spd,
              vy: Math.sin(aim) * spd,
              r: 13,
              isThorn,
            });
          };

          threatTimer -= dt;
          if (threatTimer <= 0) {
            threatTimer = Math.max(0.24, 0.52 - progressRatio * 0.26);
            const ang = Math.random() * Math.PI * 2;
            const spd = 215 + Math.random() * 85 + progressRatio * 45;
            const isThorn = Math.random() < 0.5;
            spawnThreatFromAngle(ang, spd, isThorn);

            // Pincer dual-angle attack once bloom >= 35%
            if (bloom >= 35 && Math.random() < 0.38) {
              const offset = (Math.random() < 0.5 ? 1 : -1) * (1.7 + Math.random() * 0.9);
              spawnThreatFromAngle(ang + offset, spd * 0.92, !isThorn);
            }
          }

          // Final stretch (bloom >= 65%): 3-way converging blizzard volley every ~4s
          if (bloom >= 65) {
            volleyTimer -= dt;
            if (volleyTimer <= 0) {
              volleyTimer = 4.0;
              const baseAng = Math.random() * Math.PI * 2;
              spawnShockwave(CORE_X, CORE_Y, 165, "#fb7185", 0.5);
              for (let k = 0; k < 3; k += 1) {
                spawnThreatFromAngle(
                  baseAng + (Math.PI * 2 * k) / 3,
                  195 + progressRatio * 45,
                  k % 2 === 0,
                );
              }
            }
          }

          for (let i = threats.length - 1; i >= 0; i -= 1) {
            const th = threats[i]!;
            th.x += th.vx * dt;
            th.y += th.vy * dt;

            // Blocked by player's warm golden lantern shield
            if (Math.hypot(th.x - cursorX, th.y - cursorY) <= SHIELD_RADIUS + th.r) {
              threats.splice(i, 1);
              bloom = Math.min(100, bloom + 2.4);
              audioEngine.playWoodTap();
              triggerShake(3.5, 0.12);
              spawnBurst(th.x, th.y, "#fde047", 14);
              spawnBurst(th.x, th.y, th.isThorn ? "#fda4af" : "#bae6fd", 8);
              spawnShockwave(th.x, th.y, 68, "#fde047", 0.3);
              continue;
            }

            // Hits the flower core
            if (Math.hypot(th.x - CORE_X, th.y - CORE_Y) <= 44 + th.r) {
              threats.splice(i, 1);
              bloom = Math.max(0, bloom - 10);
              damagePlayer("最後一朵迎春聖花被寒冬擊碎了，永冬再次降臨……");
              continue;
            }
          }

          if (bloom >= 100) {
            settled = true;
            threats.length = 0;
            triggerShake(9, 0.45);
            triggerFlash("#fef08a", 0.55);
            spawnShockwave(CORE_X, CORE_Y, 440, "#fde047", 0.9);
            spawnShockwave(CORE_X, CORE_Y, 320, "#7dd3fc", 0.75);
            spawnBurst(CORE_X, CORE_Y, "#fde047", 42);
            spawnBurst(CORE_X, CORE_Y, "#bae6fd", 28);
            audioEngine.playCompleteFanfare();
            setVictoryBloom(true);
            if (victoryTimerRef.current !== null) {
              window.clearTimeout(victoryTimerRef.current);
            }
            victoryTimerRef.current = window.setTimeout(() => {
              victoryTimerRef.current = null;
              onVictoryRef.current();
            }, 1450);
          }
        }
      }

      // === RENDER ===
      ctx.save();
      if (shakeTime > 0 && shakeAmp > 0) {
        const sx = (Math.random() - 0.5) * 2 * shakeAmp;
        const sy = (Math.random() - 0.5) * 2 * shakeAmp;
        ctx.translate(sx, sy);
      }

      ctx.clearRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

      // 1. Aurora Crystal Arena Background (Stage 2 vs Stage 3)
      const activeBg = currentStage === 3 ? bgPhase3 : bgPhase2;
      if (activeBg.complete && activeBg.naturalWidth > 0) {
        const bgPulse = 1.02 + Math.sin(t * 0.55) * 0.012;
        const bw = LOGICAL_W * bgPulse;
        const bh = LOGICAL_H * bgPulse;
        ctx.drawImage(activeBg, (LOGICAL_W - bw) / 2, (LOGICAL_H - bh) / 2, bw, bh);
      } else {
        ctx.fillStyle = "#081224";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Atmospheric depth tint (keeps the gorgeous aurora landscape vibrant while ensuring projectile clarity)
      const vignette = ctx.createRadialGradient(
        CORE_X,
        CORE_Y,
        110,
        CORE_X,
        CORE_Y,
        LOGICAL_W * 0.68,
      );
      vignette.addColorStop(0, "rgba(7, 15, 32, 0.22)");
      vignette.addColorStop(1, "rgba(5, 10, 22, 0.62)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Stage 3 progressive golden spring sunrise wash as bloom rises 0 -> 100
      if (currentStage === 3 && bloom > 0) {
        const dawnRatio = bloom / 100;
        const dawn = ctx.createRadialGradient(
          CORE_X,
          CORE_Y - 30,
          20,
          CORE_X,
          CORE_Y,
          560,
        );
        dawn.addColorStop(0, `rgba(254, 240, 138, ${(0.32 * dawnRatio).toFixed(3)})`);
        dawn.addColorStop(0.55, `rgba(245, 192, 101, ${(0.14 * dawnRatio).toFixed(3)})`);
        dawn.addColorStop(1, "rgba(245, 192, 101, 0)");
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = dawn;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.restore();
      }

      // 2. Dual Counter-Rotating Soul Ice-Flower Sigil (maro-sigil.avif via "screen" blend)
      if (imgSigil.complete && imgSigil.naturalWidth > 0) {
        const outerSize = currentStage === 3 ? 470 + (bloom / 100) * 65 : 410;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.translate(CORE_X, CORE_Y - 12);
        ctx.rotate(t * 0.22);
        ctx.globalAlpha = currentStage === 3 ? 0.56 : 0.42;
        ctx.drawImage(imgSigil, -outerSize / 2, -outerSize / 2, outerSize, outerSize);
        ctx.restore();

        const innerSize = currentStage === 3 ? 280 : 230;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.translate(CORE_X, CORE_Y - 12);
        ctx.rotate(-t * 0.42);
        ctx.globalAlpha = currentStage === 3 ? 0.48 : 0.28;
        ctx.drawImage(imgSigil, -innerSize / 2, -innerSize / 2, innerSize, innerSize);
        ctx.restore();
      }

      // 3. Stage 3 Crystalline Spirit Wings behind Maro (maro-spirit-wings.avif via "screen" blend)
      if (
        currentStage === 3 &&
        imgSpiritWings.complete &&
        imgSpiritWings.naturalWidth > 0
      ) {
        const wingScale = 0.96 + Math.sin(t * 2.2) * 0.035 + (bloom / 100) * 0.08;
        const wingW = 700 * wingScale;
        const wingH = (imgSpiritWings.naturalHeight / imgSpiritWings.naturalWidth) * wingW;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.65 + (bloom / 100) * 0.28;
        ctx.drawImage(
          imgSpiritWings,
          CORE_X - wingW / 2,
          CORE_Y - wingH / 2 - 42 + Math.sin(t * 1.8) * 5,
          wingW,
          wingH,
        );
        ctx.restore();
      }

      // 4. Maro Floating Spirit Sprite with soft ethereal halo
      const activeSprite = currentStage === 3 ? sprite3 : sprite2;
      if (activeSprite) {
        const drawH = currentStage === 3 ? 355 : 325;
        const drawW = (activeSprite.width / activeSprite.height) * drawH;
        const floatY = Math.sin(t * 2.3) * 7;

        // Soft ghost afterimage echo
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.drawImage(
          activeSprite,
          CORE_X - drawW / 2,
          CORE_Y - drawH / 2 + floatY - (currentStage === 3 ? 34 : 18) + 8,
          drawW * 1.04,
          drawH * 1.04,
        );
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = 0.96;
        ctx.shadowColor = currentStage === 3 ? "#fde047" : "#7dd3fc";
        ctx.shadowBlur = 24;
        ctx.drawImage(
          activeSprite,
          CORE_X - drawW / 2,
          CORE_Y - drawH / 2 + floatY - (currentStage === 3 ? 34 : 18),
          drawW,
          drawH,
        );
        ctx.restore();
      }

      // 5. Stage 2: Obsession Red Lightning Threads & Falling Petals/Frost Shards
      if (currentStage === 2) {
        for (const th of threads) {
          const urgency = 1 - Math.max(0, th.timer / th.maxTimer);
          ctx.save();
          // Jagged crackling red thread
          ctx.strokeStyle = urgency > 0.65 ? "#ff4d6d" : "rgba(244, 63, 94, 0.9)";
          ctx.shadowColor = "#e11d48";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 3 + urgency * 2.2;
          ctx.beginPath();
          ctx.moveTo(CORE_X, CORE_Y);
          const segments = 7;
          for (let s = 1; s < segments; s += 1) {
            const frac = s / segments;
            const bx = CORE_X + (th.x1 - CORE_X) * frac;
            const by = CORE_Y + (th.y1 - CORE_Y) * frac;
            const jitter = Math.sin(t * 22 + s * 2.4) * (5 + urgency * 6);
            ctx.lineTo(bx + jitter, by - jitter * 0.7);
          }
          ctx.lineTo(th.x1, th.y1);
          ctx.stroke();

          // Glowing fracture target node (replaces plain scissors emoji)
          const pulseR = 17 + Math.sin(t * 10) * 3;
          ctx.strokeStyle = "#ffe4e6";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(th.cutX, th.cutY, pulseR, 0, Math.PI * 2);
          ctx.stroke();

          // Countdown arc around cut node
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(
            th.cutX,
            th.cutY,
            pulseR + 6,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * (th.timer / th.maxTimer),
          );
          ctx.stroke();

          // Crisp cross-slash emblem inside node
          ctx.fillStyle = "#fff1f2";
          ctx.font = 'bold 12px "Noto Serif TC", serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("斬", th.cutX, th.cutY);
          ctx.restore();
        }

        for (const pt of petals) {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          if (pt.isMemory) {
            // Radiant golden memory petal with stardust aura
            const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, pt.r * 2.2);
            aura.addColorStop(0, "rgba(254, 240, 138, 0.95)");
            aura.addColorStop(0.5, "rgba(245, 192, 101, 0.4)");
            aura.addColorStop(1, "rgba(245, 192, 101, 0)");
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(0, 0, pt.r * 2.2, 0, Math.PI * 2);
            ctx.fill();

            ctx.rotate(pt.phase * 0.7);
            ctx.fillStyle = "#fef08a";
            ctx.shadowColor = "#f59e0b";
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.ellipse(0, 0, pt.r, pt.r * 0.56, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(-pt.r * 0.25, 0, pt.r * 0.22, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Sharp faceted frost crystal shard with icy tail
            ctx.rotate(Math.atan2(pt.vy, pt.vx) - Math.PI / 2);
            const tail = ctx.createLinearGradient(0, -pt.r * 2.4, 0, pt.r);
            tail.addColorStop(0, "rgba(125, 211, 252, 0)");
            tail.addColorStop(1, "rgba(56, 189, 248, 0.75)");
            ctx.fillStyle = tail;
            ctx.beginPath();
            ctx.moveTo(0, -pt.r * 2.4);
            ctx.lineTo(-pt.r * 0.55, 0);
            ctx.lineTo(pt.r * 0.55, 0);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#bae6fd";
            ctx.shadowColor = "#38bdf8";
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.moveTo(0, pt.r * 1.25);
            ctx.lineTo(pt.r * 0.62, 0);
            ctx.lineTo(0, -pt.r * 0.9);
            ctx.lineTo(-pt.r * 0.62, 0);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 6. Stage 3: Luminous Holy Spring Daisy at Center (maro-holy-daisy.avif)
      if (currentStage === 3) {
        const bloomRatio = bloom / 100;
        const daisyAuraR = 68 + bloomRatio * 68;
        const daisyGlow = ctx.createRadialGradient(
          CORE_X,
          CORE_Y,
          10,
          CORE_X,
          CORE_Y,
          daisyAuraR,
        );
        daisyGlow.addColorStop(0, "rgba(255, 251, 214, 0.95)");
        daisyGlow.addColorStop(0.5, "rgba(245, 192, 101, 0.35)");
        daisyGlow.addColorStop(1, "rgba(245, 192, 101, 0)");
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = daisyGlow;
        ctx.beginPath();
        ctx.arc(CORE_X, CORE_Y, daisyAuraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Subtle animated protective rune circle around the flower
        ctx.save();
        ctx.translate(CORE_X, CORE_Y);
        ctx.rotate(-t * 0.35);
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.55 + bloomRatio * 0.4).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 52 + bloomRatio * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Draw the real Holy Daisy asset blended cleanly via "screen"
        if (imgHolyDaisy.complete && imgHolyDaisy.naturalWidth > 0) {
          const daisySize = 86 + bloomRatio * 74 + Math.sin(t * 2.6) * 3;
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.translate(CORE_X, CORE_Y);
          ctx.rotate(Math.sin(t * 0.7) * 0.08);
          ctx.drawImage(
            imgHolyDaisy,
            -daisySize / 2,
            -daisySize / 2,
            daisySize,
            daisySize,
          );
          ctx.restore();
        }
      }

      // 7. Directional Crystalline Ice Spears & Crimson Thorn Blades (Stage 3)
      for (const th of threats) {
        const ang = Math.atan2(th.vy, th.vx);
        ctx.save();
        ctx.translate(th.x, th.y);
        ctx.rotate(ang);

        // Glowing comet tail
        const tailGrad = ctx.createLinearGradient(-44, 0, 12, 0);
        tailGrad.addColorStop(0, "rgba(0,0,0,0)");
        tailGrad.addColorStop(
          1,
          th.isThorn ? "rgba(251, 113, 133, 0.85)" : "rgba(125, 211, 252, 0.85)",
        );
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(-44, 0);
        ctx.lineTo(4, -th.r * 0.65);
        ctx.lineTo(4, th.r * 0.65);
        ctx.closePath();
        ctx.fill();

        // Sharp diamond spearhead
        ctx.shadowColor = th.isThorn ? "#e11d48" : "#38bdf8";
        ctx.shadowBlur = 14;
        ctx.fillStyle = th.isThorn ? "#fda4af" : "#e0f2fe";
        ctx.beginPath();
        ctx.moveTo(th.r * 1.45, 0);
        ctx.lineTo(0, -th.r * 0.7);
        ctx.lineTo(-th.r * 0.9, 0);
        ctx.lineTo(0, th.r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 8. Ambient Snow & Rising Spring Spores
      for (const fl of ambientFlakes) {
        ctx.save();
        const alpha = fl.golden
          ? currentStage === 3
            ? 0.45 + (bloom / 100) * 0.5
            : 0.35
          : 0.45;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fl.golden ? "#fde68a" : "#e0f2fe";
        if (fl.golden) {
          ctx.shadowColor = "#f59e0b";
          ctx.shadowBlur = 8;
        }
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 9. Slash Arcs, Shockwaves & Sparks
      for (const sa of slashArcs) {
        const p = Math.max(0, sa.life / sa.maxLife);
        ctx.save();
        ctx.translate(sa.x, sa.y);
        ctx.rotate(sa.angle);
        ctx.globalAlpha = p;
        ctx.strokeStyle = "#fef08a";
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 4 * p;
        ctx.beginPath();
        ctx.moveTo(-46 * (1.2 - p * 0.4), 0);
        ctx.lineTo(46 * (1.2 - p * 0.4), 0);
        ctx.stroke();
        ctx.restore();
      }

      for (const sw of shockwaves) {
        const p = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = p * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3.5 * p + 1;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const sp of sparks) {
        const p = Math.max(0, sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = p;
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (0.4 + p * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 10. Player Golden Rune Lantern Shield + Luminous Ribbon Trail
      if (cursorTrail.length > 2) {
        ctx.save();
        for (let i = 1; i < cursorTrail.length; i += 1) {
          const prev = cursorTrail[i - 1]!;
          const curr = cursorTrail[i]!;
          const frac = i / cursorTrail.length;
          ctx.strokeStyle = `rgba(253, 224, 71, ${(frac * 0.42).toFixed(3)})`;
          ctx.lineWidth = frac * 8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      if (invuln > 0 && Math.floor(t * 14) % 2 === 0) {
        ctx.globalAlpha = 0.42;
      }
      const lanternGlow = ctx.createRadialGradient(
        cursorX,
        cursorY,
        4,
        cursorX,
        cursorY,
        SHIELD_RADIUS + 26,
      );
      lanternGlow.addColorStop(0, "rgba(254, 240, 138, 0.92)");
      lanternGlow.addColorStop(0.5, "rgba(245, 192, 101, 0.3)");
      lanternGlow.addColorStop(1, "rgba(245, 192, 101, 0)");
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, SHIELD_RADIUS + 26, 0, Math.PI * 2);
      ctx.fill();

      // Rotating outer golden rune ring
      ctx.save();
      ctx.translate(cursorX, cursorY);
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = "rgba(253, 224, 71, 0.92)";
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, SHIELD_RADIUS, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = "rgba(255, 251, 235, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, SHIELD_RADIUS - 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Luminous lantern core
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#fde047";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 11. Full-screen Impact / Bloom Flash
      if (flashAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = flashColor;
        ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
    };
  }, [attemptKey, inCanvasBattle]);

  const handleFlipMemoryCard = (idx: number) => {
    if (stage !== 1 || isCheckingPair) return;
    const card = memoryCards[idx];
    if (
      !card ||
      matchedPairIds.has(card.pairId) ||
      flippedIndices.includes(idx)
    ) {
      return;
    }

    audioEngine.playWoodTap();
    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length < 2) return;

    const nextTurns = flipTurns + 1;
    setFlipTurns(nextTurns);
    const first = memoryCards[nextFlipped[0]!]!;
    const second = memoryCards[nextFlipped[1]!]!;

    if (first.pairId === second.pairId) {
      const nextMatched = new Set(matchedPairIds);
      nextMatched.add(first.pairId);
      setMatchedPairIds(nextMatched);
      setFlippedIndices([]);
      setProgressPct(Math.round((nextMatched.size / MEMORY_PAIRS.length) * 100));
      audioEngine.playFindChime(nextMatched.size);

      if (nextMatched.size >= MEMORY_PAIRS.length) {
        setIsCheckingPair(true);
        window.setTimeout(() => {
          setIsCheckingPair(false);
          setStage(2);
          setProgressPct(0);
          audioEngine.playHintPing();
          setMaroReveal({
            id: Date.now() + Math.random(),
            variant: "chapter",
            eyebrow: "馬羅線・第二階段",
            title: "悲泣者・馬羅",
            subtitle: "MARO, THE WEEPING SPIRIT",
          });
        }, 850);
      }
    } else {
      setIsCheckingPair(true);
      window.setTimeout(() => {
        setFlippedIndices([]);
        setIsCheckingPair(false);
        if (nextTurns >= MAX_MEMORY_TURNS) {
          audioEngine.playStumble();
          setDefeatedReason("翻牌次數耗盡，破碎的記憶在風雪中重新散落了……");
        }
      }, 680);
    }
  };

  const handleRetry = () => {
    audioEngine.playWoodTap();
    const retryStage = stage;
    setWillpower(MAX_WILLPOWER);
    setProgressPct(0);
    setDefeatedReason(null);
    setShowStage3Awaken(false);
    setVictoryBloom(false);
    if (retryStage === 1) {
      setMemoryCards(createMemoryDeck());
      setFlippedIndices([]);
      setMatchedPairIds(new Set());
      setIsCheckingPair(false);
      setFlipTurns(0);
      setStage1SecondsLeft(STAGE1_TIME_LIMIT_SEC);
      setMaroReveal({
        id: Date.now(),
        variant: "chapter",
        eyebrow: "馬羅線・第一階段",
        title: "遺忘者・馬羅",
        subtitle: "MARO, THE FORGOTTEN",
      });
    } else if (retryStage === 2) {
      setMaroReveal({
        id: Date.now(),
        variant: "chapter",
        eyebrow: "馬羅線・第二階段",
        title: "悲泣者・馬羅",
        subtitle: "MARO, THE WEEPER",
      });
    } else {
      setMaroReveal({
        id: Date.now(),
        variant: "chapter",
        eyebrow: "馬羅線・最終階段",
        title: "破曉聖花・馬羅",
        subtitle: "PROTECT THE LAST DAISY",
      });
    }
    setAttemptKey((k) => k + 1);
  };

  const info = STAGE_INFO[stage];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="馬羅線：靈魂共鳴與守護試煉"
      className="fixed inset-0 z-[68] flex items-center justify-center bg-[#060912]/95 p-2 backdrop-blur-sm sm:p-4"
    >
      <div
        className={`relative flex ${BATTLE_4_3_SHELL_CLASS} flex-col overflow-hidden rounded-2xl border border-[#7dd3fc]/50 bg-[#0b1322] shadow-[0_0_90px_rgba(56,189,248,0.22)]`}
      >
        {maroReveal && (
          <AreaRevealOverlay
            reveal={maroReveal}
            onDone={() => setMaroReveal(null)}
          />
        )}

        {/* Top HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#7dd3fc]/20 bg-[#0e1a2e] px-4 py-2.5 text-parchment">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-[#7dd3fc]/40 bg-[#38bdf8]/20 px-2.5 py-0.5 text-xs font-bold text-[#bae6fd]">
              {info.badge}
            </span>
            <span className="font-(--font-serif-story) text-sm font-bold text-[#e0f2fe] sm:text-base">
              {info.title}
            </span>
            <span className="text-xs font-semibold text-white/90 sm:text-sm">
              意志：{"♥".repeat(willpower)}
              {"♡".repeat(Math.max(0, MAX_WILLPOWER - willpower))}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-block min-w-[7rem] text-right font-mono text-xs font-bold tabular-nums text-[#fde047] sm:text-sm">
                共鳴進度 ({progressPct}%)
              </span>
              <div className="h-3.5 w-32 overflow-hidden rounded-full border border-white/20 bg-[#0c1a2e] sm:w-44">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] via-[#bae6fd] to-[#fde047] shadow-[0_0_12px_rgba(250,204,21,0.65)] transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-amber-glow">
              LOOP #{loopCount}
            </span>
          </div>
        </div>

        {/* Stage 1: Illustrated Memory Tarot Board OR Stage 2 & 3: Aurora Resonance Canvas */}
        <div
          className={`relative aspect-[4/3] w-full select-none overflow-hidden ${
            stage === 1 || defeatedReason || showStage3Awaken || victoryBloom
              ? "cursor-default"
              : "cursor-none"
          }`}
        >
          {stage === 1 ? (
            <div className="relative flex size-full flex-col items-center justify-center overflow-hidden bg-[#071122] p-4 pb-24 sm:p-6 sm:pb-24">
              {/* Aurora snow valley backdrop */}
              <img
                src={SCENE_ASSETS.maroArenaPhase2}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full object-cover opacity-55"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(12,28,54,0.35),rgba(5,10,22,0.82)_80%)]"
              />
              {/* Slowly rotating Soul Ice-Flower Sigil behind Maro */}
              <img
                src={SCENE_ASSETS.maroSigil}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={{ animationDuration: "28s" }}
                className="pointer-events-none absolute top-1/2 left-1/2 size-[68%] -translate-x-1/2 -translate-y-[54%] animate-spin object-contain opacity-45 mix-blend-screen"
              />
              <SnowfallOverlay flakeCount={42} className="z-[1]" />
              <img
                src={SCENE_ASSETS.maroPhase1}
                alt="遺忘者・馬羅"
                draggable={false}
                className="pointer-events-none absolute top-1/2 left-1/2 z-[2] h-[72%] w-auto -translate-x-1/2 -translate-y-[54%] object-contain opacity-85 drop-shadow-[0_0_32px_rgba(125,211,252,0.65)] transition-all duration-500"
              />

              <div className="relative z-10 mb-2.5 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#bae6fd] sm:text-sm">
                <span className="rounded-full border border-[#7dd3fc]/45 bg-[#0c1a2e]/88 px-3 py-1 shadow">
                  已配對：{matchedPairIds.size} / {MEMORY_PAIRS.length} 組
                </span>
                <span
                  className={`rounded-full border px-3 py-1 shadow ${
                    MAX_MEMORY_TURNS - flipTurns <= 4
                      ? "border-rose-400/65 bg-rose-950/88 text-rose-200"
                      : "border-white/20 bg-[#0c1a2e]/88 text-parchment/90"
                  }`}
                >
                  剩餘次數：{Math.max(0, MAX_MEMORY_TURNS - flipTurns)} /{" "}
                  {MAX_MEMORY_TURNS}
                </span>
                <span
                  className={`rounded-full border px-3 py-1 font-mono tabular-nums shadow ${
                    stage1SecondsLeft <= 12
                      ? "animate-pulse border-rose-400/75 bg-rose-950/90 text-rose-200"
                      : "border-amber-glow/40 bg-[#0c1a2e]/88 text-amber-glow"
                  }`}
                >
                  剩餘時間：{stage1SecondsLeft}s
                </span>
              </div>

              <div className="relative z-10 grid w-full max-w-xl grid-cols-4 gap-2 sm:gap-2.5">
                {memoryCards.map((card, idx) => {
                  const isMatched = matchedPairIds.has(card.pairId);
                  const isFlipped = isMatched || flippedIndices.includes(idx);

                  return (
                    <button
                      key={card.uid}
                      type="button"
                      disabled={isCheckingPair || isFlipped}
                      onClick={() => handleFlipMemoryCard(idx)}
                      className={`group relative flex aspect-[3/2] flex-col items-center justify-center overflow-hidden rounded-xl border-2 transition-all duration-300 ${
                        isMatched
                          ? "pointer-events-none scale-75 border-amber-glow/85 bg-amber-warm/25 opacity-0"
                          : isFlipped
                            ? `cursor-pointer shadow-[0_0_22px_rgba(255,255,255,0.22)] ${card.accentClass}`
                            : "cursor-pointer border-[#7dd3fc]/45 bg-[linear-gradient(160deg,#0f203a_0%,#081224_100%)] text-[#7dd3fc]/80 shadow-lg hover:-translate-y-1 hover:border-[#fde047]/70 hover:shadow-[0_0_20px_rgba(125,211,252,0.4)]"
                      }`}
                    >
                      {isFlipped ? (
                        <div className="flex size-full flex-col items-center justify-center p-2 pb-1.5">
                          <img
                            src={card.art}
                            alt={card.label}
                            draggable={false}
                            className={`h-[64%] w-auto max-w-[78%] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] ${
                              card.isScreenBlend ? "mix-blend-screen" : ""
                            }`}
                          />
                          <span className="mt-1 font-(--font-serif-story) text-xs font-bold tracking-wider sm:text-sm">
                            {card.label}
                          </span>
                        </div>
                      ) : (
                        <>
                          <img
                            src={SCENE_ASSETS.maroSigil}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="pointer-events-none size-14 object-contain opacity-65 mix-blend-screen transition duration-300 group-hover:scale-115 group-hover:opacity-95 sm:size-16"
                          />
                          <span className="absolute right-2 bottom-1 font-mono text-[10px] font-semibold text-[#7dd3fc]/55">
                            #{idx + 1}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <canvas ref={canvasRef} className="block size-full" />
          )}

          {/* Glorious Golden Bloom Victory Beat before entering 8-Slide Memories */}
          {victoryBloom && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_50%,rgba(254,240,138,0.28),rgba(8,14,28,0.84)_75%)] p-6 text-center backdrop-blur-[2px]"
            >
              <img
                src={SCENE_ASSETS.maroHolyDaisy}
                alt="盛開的春之聖花"
                draggable={false}
                className="size-40 animate-pulse object-contain mix-blend-screen sm:size-48"
              />
              <span className="mt-2 rounded-full border border-[#fde047]/65 bg-[#422006]/80 px-4 py-1 text-xs font-bold tracking-[0.22em] text-[#fde047]">
                春之聖花完全綻放
              </span>
              <p className="mt-2.5 font-(--font-serif-story) text-xl font-bold text-[#fef08a] sm:text-2xl">
                「哥哥……我想起那年春天的陽光了。」
              </p>
            </div>
          )}

          {defeatedReason ? (
            <div className="animate-fade-in-story absolute inset-0 z-30 flex items-center justify-center bg-[#060912]/88 p-5 backdrop-blur-sm">
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-[#7dd3fc]/40 bg-[#0f172a] p-6 text-center text-parchment shadow-2xl">
                <h3 className="font-(--font-serif-story) text-lg font-bold text-[#bae6fd]">
                  共鳴暫時中斷了……
                </h3>
                <p className="text-sm leading-relaxed text-parchment/85">
                  {defeatedReason}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2.5 text-sm font-bold text-parchment shadow transition hover:bg-amber-warm/90"
                  >
                    重新喚醒共鳴（再試一次）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onRetreat) {
                        onRetreat();
                      } else {
                        onDefeat?.(defeatedReason);
                      }
                    }}
                    className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
                  >
                    暫時退回墓碑前
                  </button>
                </div>
              </div>
            </div>
          ) : (
            !victoryBloom && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-4">
                <div className="max-w-2xl rounded-xl border border-[#7dd3fc]/45 bg-[#0a1526]/88 px-5 py-2 text-center font-(--font-serif-story) text-sm font-semibold text-[#e0f2fe] shadow-lg backdrop-blur-xs sm:text-base">
                  {info.whisper}
                </div>
                <div className="rounded-full border border-white/15 bg-black/78 px-4 py-1 text-xs font-medium text-[#ffe5a3]">
                  {info.guide}
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* Stage 2 -> Stage 3 Cinematic Spirit Wings Awakening Cutscene */}
      {showStage3Awaken && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="馬羅覺醒：冰晶靈翼綻放"
          onClick={handleConfirmStage3}
          className="animate-fade-in-story fixed inset-0 z-[72] flex cursor-pointer items-center justify-center bg-[#040914]/94 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border-2 border-[#7dd3fc]/55 bg-[#071020] shadow-[0_28px_90px_rgba(56,189,248,0.35)]`}
          >
            <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#050c1a]">
              <img
                src={SCENE_ASSETS.maroArenaPhase3}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full scale-105 object-cover opacity-55"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <img
                  src={SCENE_ASSETS.maroSigil}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  style={{ animationDuration: "22s" }}
                  className="size-[72%] animate-spin object-contain opacity-65 mix-blend-screen"
                />
              </div>
              <div className="absolute inset-0 z-10 flex items-center justify-center">
                <img
                  src={SCENE_ASSETS.maroSpiritWings}
                  alt="冰晶靈翼綻放"
                  draggable={false}
                  className="animate-fade-in-story max-h-[94%] w-[92%] object-contain mix-blend-screen"
                />
              </div>
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <img
                  src={SCENE_ASSETS.maroHolyDaisy}
                  alt="春之聖花白雛菊"
                  draggable={false}
                  className="size-32 animate-pulse object-contain mix-blend-screen sm:size-40"
                />
              </div>
              <SnowfallOverlay flakeCount={55} className="z-20" />
            </div>

            <CutsceneDialogueBox accent="frost">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div className="animate-fade-in-story min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`${CUTSCENE_BADGE_CLASS} border-[#7dd3fc]/60 bg-[#0c4a6e]/80 text-[#bae6fd]`}
                    >
                      最終階段覺醒・冰晶靈翼綻放
                    </span>
                  </div>
                  <p className={`${CUTSCENE_LINE_CLASS} text-[#e0f2fe]`}>
                    「這朵迎春花……是我用最後的力量藏在雪地裡的春天！請替我守住它，直到它完全綻放吧！」
                  </p>
                  <p className={`${CUTSCENE_SUBLINE_CLASS} text-[#bae6fd]/85`}>
                    漫天冰晶靈羽在極光下展開，最後一朵春之聖花於湖心甦醒——移動金色符文護盾攔截寒霜長矛，迎向破曉！
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!awakenReady}
                  onClick={handleConfirmStage3}
                  className={`shrink-0 rounded-xl px-6 py-3 text-sm font-bold shadow-lg transition sm:text-base ${
                    awakenReady
                      ? "cursor-pointer bg-gradient-to-r from-[#38bdf8] via-[#bae6fd] to-[#fde047] text-[#082f49] shadow-[0_0_28px_rgba(125,211,252,0.65)] hover:scale-105"
                      : "cursor-default border border-white/15 bg-white/10 text-parchment/50"
                  }`}
                >
                  {awakenReady ? "守護春之聖花 ▶" : "靈翼展開中…"}
                </button>
              </div>
            </CutsceneDialogueBox>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { AreaRevealOverlay, type RevealData } from "@/components/AreaRevealOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { BATTLE_4_3_SHELL_CLASS } from "@/lib/modalLayout";

interface MaroBattleModalProps {
  loopCount: number;
  onVictory: () => void;
  onRetreat?: () => void;
  onDefeat?: (reasonText: string) => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 720;
const CORE_X = LOGICAL_W / 2;
const CORE_Y = 345;
const SHIELD_RADIUS = 46;
const MAX_WILLPOWER = 4;

interface NameOrb {
  label: string;
  x: number;
  y: number;
  progress: number;
  found: boolean;
}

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
  color: string;
}

const MAX_MEMORY_TURNS = 12;

const MEMORY_PAIRS = [
  { pairId: "daisy", icon: "🌸", label: "迎春雛菊" },
  { pairId: "watch", icon: "🕰️", label: "冰晶懷錶" },
  { pairId: "lantern", icon: "🏮", label: "旅人提燈" },
  { pairId: "mushroom", icon: "🍄", label: "紅帽蘑菇" },
  { pairId: "snow", icon: "❄️", label: "永冬雪花" },
  { pairId: "key", icon: "🔑", label: "雪花鑰匙" },
] as const;

interface MemoryCard {
  uid: number;
  pairId: string;
  icon: string;
  label: string;
}

function createMemoryDeck(): MemoryCard[] {
  const deck: MemoryCard[] = [];
  let uid = 1;
  for (const p of MEMORY_PAIRS) {
    deck.push({ uid: uid++, pairId: p.pairId, icon: p.icon, label: p.label });
    deck.push({ uid: uid++, pairId: p.pairId, icon: p.icon, label: p.label });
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
    guide: `限時 ${MAX_MEMORY_TURNS} 輪內配對全部 6 組記憶卡片，翻錯過多會重新散落！`,
    whisper: "「……這裡好黑，我的記憶全碎成一張張卡片了……幫我把成對的回憶拼起來好嗎？」",
  },
  2: {
    badge: "階段二：悲泣者・馬羅",
    title: "接住記憶花瓣",
    guide: "接住 7 片金色記憶花瓣安撫馬羅，閃避冰藍霜晶並劃過執念紅線切斷干擾！",
    whisper: "「哥哥說過春天會回來的……可是為什麼大家都在雪地裡哭泣呢……」",
  },
  3: {
    badge: "階段三：守望者・馬羅",
    title: "守護最後一朵迎春雛菊",
    guide: "移動滑鼠控制「🛡️ 金色護盾圈」，在中央小花周圍攔截飛來的藍／紅光球（別讓光球撞到小花）！",
    whisper: "「拜託你……不要讓這最後一朵花也凍死在冬天裡……！」",
  },
};

export function MaroBattleModal({
  loopCount,
  onVictory,
  onRetreat,
  onDefeat,
}: MaroBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [attemptKey, setAttemptKey] = useState(0);
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [willpower, setWillpower] = useState(MAX_WILLPOWER);
  const [progressPct, setProgressPct] = useState(0);
  const [defeatedReason, setDefeatedReason] = useState<string | null>(null);
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>(() =>
    createMemoryDeck(),
  );
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isCheckingPair, setIsCheckingPair] = useState(false);
  const [flipTurns, setFlipTurns] = useState(0);
  const [maroReveal, setMaroReveal] = useState<RevealData | null>(() => ({
    id: Date.now(),
    variant: "chapter",
    eyebrow: "馬羅線・第一階段",
    title: "遺忘者・馬羅",
    subtitle: "MARO, THE FORGOTTEN",
  }));

  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);

  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
  }, [onVictory, onDefeat]);

  const inCanvasBattle = stage >= 2;

  useEffect(() => {
    if (!inCanvasBattle) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    const bgGrave = new Image();
    bgGrave.src = SCENE_ASSETS.graveNight;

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
        const brightness = ((data[p] ?? 0) + (data[p + 1] ?? 0) + (data[p + 2] ?? 0)) / 3;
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

    let sprite1: HTMLCanvasElement | null = null;
    let sprite2: HTMLCanvasElement | null = null;
    let sprite3: HTMLCanvasElement | null = null;
    const loadSprite = (src: string, assign: (c: HTMLCanvasElement | null) => void) => {
      const img = new Image();
      img.onload = () => assign(cutoutWhiteBg(img));
      img.src = src;
    };
    loadSprite(SCENE_ASSETS.maroPhase1, (c) => {
      sprite1 = c;
    });
    loadSprite(SCENE_ASSETS.maroPhase2, (c) => {
      sprite2 = c;
    });
    loadSprite(SCENE_ASSETS.maroPhase3, (c) => {
      sprite3 = c;
    });

    // Simulation state (Canvas runs Stage 2 & 3)
    let settled = false;
    let currentStage: 1 | 2 | 3 = 2;
    let hp = MAX_WILLPOWER;
    let invuln = 0;
    let cursorX = CORE_X;
    let cursorY = CORE_Y + 140;

    // Stage 1: 3 Name Orbs + Erasure threats
    const nameOrbs: NameOrb[] = [
      { label: "馬", x: 205, y: 215, progress: 0, found: false },
      { label: "羅", x: 755, y: 225, progress: 0, found: false },
      { label: "花", x: 480, y: 545, progress: 0, found: false },
    ];

    // Stage 2: Falling memory petals + frost + obsession threads
    let collectedPetals = 0;
    const TARGET_PETALS = 7;
    const petals: FallingPetal[] = [];
    let petalTimer = 0.35;
    const threads: ObsessionThread[] = [];
    let threadTimer = 3.0;

    // Stage 3: Guard the Last Daisy (bloom 0..100)
    let bloom = 0;
    const threats: IncomingThreat[] = [];
    let threatTimer = 0.65;

    const sparks: Spark[] = [];

    const spawnBurst = (x: number, y: number, color: string, count = 14) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 65 + Math.random() * 140;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.25,
          color,
        });
      }
    };

    const damagePlayer = (reason: string) => {
      if (invuln > 0 || settled) return;
      hp = Math.max(0, hp - 1);
      invuln = 1.1;
      setWillpower(hp);
      audioEngine.playStumble();
      spawnBurst(cursorX, cursorY, "#f87171", 16);
      if (hp <= 0) {
        settled = true;
        setDefeatedReason(reason);
      }
    };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      cursorX = Math.max(24, Math.min(LOGICAL_W - 24, ((clientX - rect.left) / rect.width) * LOGICAL_W));
      cursorY = Math.max(24, Math.min(LOGICAL_H - 24, ((clientY - rect.top) / rect.height) * LOGICAL_H));
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onPointerDown = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);

    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      if (settled) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      if (invuln > 0) invuln = Math.max(0, invuln - dt);

      // Update sparks
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i]!;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
        if (sp.life <= 0) sparks.splice(i, 1);
      }

      // === STAGE LOGIC ===
      if (currentStage === 1) {
        // Illuminate 3 Name Orbs
        let foundCount = 0;
        for (const orb of nameOrbs) {
          if (orb.found) {
            foundCount += 1;
            continue;
          }
          const dist = Math.hypot(cursorX - orb.x, cursorY - orb.y);
          if (dist <= SHIELD_RADIUS + 26) {
            orb.progress = Math.min(1, orb.progress + dt * 0.95);
            if (orb.progress >= 1) {
              orb.found = true;
              foundCount += 1;
              audioEngine.playFindChime(foundCount);
              spawnBurst(orb.x, orb.y, "#fde047", 20);
            }
          } else {
            orb.progress = Math.max(0, orb.progress - dt * 0.25);
          }
        }
        setProgressPct(Math.round((foundCount / 3) * 100));

        // Erasure projectiles from Mash
        threatTimer -= dt;
        if (threatTimer <= 0) {
          threatTimer = 1.05;
          const ang = Math.random() * Math.PI * 2;
          const sx = CORE_X + Math.cos(ang) * 480;
          const sy = CORE_Y + Math.sin(ang) * 380;
          const aim = Math.atan2(cursorY - sy, cursorX - sx);
          threats.push({
            x: sx,
            y: sy,
            vx: Math.cos(aim) * 195,
            vy: Math.sin(aim) * 195,
            r: 12,
            isThorn: true,
          });
        }

        for (let i = threats.length - 1; i >= 0; i -= 1) {
          const th = threats[i]!;
          th.x += th.vx * dt;
          th.y += th.vy * dt;
          if (Math.hypot(th.x - cursorX, th.y - cursorY) <= 22 + th.r) {
            threats.splice(i, 1);
            damagePlayer("遺忘之霧吞沒了你的提燈，你忘了自己為什麼來到墳墓前……");
            continue;
          }
          if (th.x < -80 || th.x > LOGICAL_W + 80 || th.y < -80 || th.y > LOGICAL_H + 80) {
            threats.splice(i, 1);
          }
        }

        if (foundCount >= 3) {
          currentStage = 2;
          threats.length = 0;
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
        }
      } else if (currentStage === 2) {
        // Falling petals & frost
        petalTimer -= dt;
        if (petalTimer <= 0) {
          petalTimer = 0.42;
          const isMemory = Math.random() < 0.46;
          petals.push({
            x: 80 + Math.random() * (LOGICAL_W - 160),
            y: -20,
            vx: (Math.random() - 0.5) * 35,
            vy: isMemory ? 135 + Math.random() * 55 : 175 + Math.random() * 75,
            r: isMemory ? 15 : 13,
            isMemory,
            phase: Math.random() * Math.PI * 2,
          });
        }

        for (let i = petals.length - 1; i >= 0; i -= 1) {
          const pt = petals[i]!;
          pt.phase += dt * 3;
          pt.x += (pt.vx + Math.sin(pt.phase) * 24) * dt;
          pt.y += pt.vy * dt;

          const dist = Math.hypot(pt.x - cursorX, pt.y - cursorY);
          if (pt.isMemory && dist <= SHIELD_RADIUS + pt.r) {
            petals.splice(i, 1);
            collectedPetals += 1;
            setProgressPct(Math.min(100, Math.round((collectedPetals / TARGET_PETALS) * 100)));
            audioEngine.playFindChime(collectedPetals);
            spawnBurst(pt.x, pt.y, "#fde047", 14);
            if (collectedPetals >= TARGET_PETALS) {
              currentStage = 3;
              petals.length = 0;
              threads.length = 0;
              setStage(3);
              setProgressPct(0);
              audioEngine.playDoorSlam();
              setMaroReveal({
                id: Date.now() + Math.random(),
                variant: "boss",
                eyebrow: "馬羅線・第三階段",
                title: "守望者・馬羅",
                subtitle: "MARO, WATCHER OF THE LAST DAISY",
              });
              break;
            }
            continue;
          } else if (!pt.isMemory && dist <= 20 + pt.r) {
            petals.splice(i, 1);
            damagePlayer("悲傷的霜晶穿透了你的意志，你也陷入了馬羅的哭泣中……");
            continue;
          }

          if (pt.y > LOGICAL_H + 30) petals.splice(i, 1);
        }

        // Mash obsession threads
        threadTimer -= dt;
        if (threadTimer <= 0 && threads.length < 2) {
          threadTimer = 3.8;
          const ang = Math.random() * Math.PI * 2;
          const x1 = CORE_X + Math.cos(ang) * 260;
          const y1 = CORE_Y + Math.sin(ang) * 200;
          threads.push({
            x1,
            y1,
            cutX: (CORE_X + x1) / 2,
            cutY: (CORE_Y + y1) / 2,
            timer: 5.0,
            maxTimer: 5.0,
          });
        }

        for (let i = threads.length - 1; i >= 0; i -= 1) {
          const th = threads[i]!;
          th.timer -= dt;
          if (Math.hypot(cursorX - th.cutX, cursorY - th.cutY) <= 32) {
            threads.splice(i, 1);
            audioEngine.playWoodTap();
            spawnBurst(th.cutX, th.cutY, "#fb7185", 14);
            continue;
          }
          if (th.timer <= 0) {
            threads.splice(i, 1);
            damagePlayer("馬許的執念紅線鎖住了馬羅，記憶再度封凍……");
          }
        }
      } else {
        // Stage 3: Guard the Last Daisy
        bloom = Math.min(100, bloom + dt * 5.2);
        setProgressPct(Math.round(bloom));

        threatTimer -= dt;
        if (threatTimer <= 0) {
          threatTimer = Math.max(0.36, 0.72 - (bloom / 100) * 0.28);
          const ang = Math.random() * Math.PI * 2;
          const sx = CORE_X + Math.cos(ang) * 510;
          const sy = CORE_Y + Math.sin(ang) * 410;
          const aim = Math.atan2(CORE_Y - sy, CORE_X - sx);
          const spd = 165 + Math.random() * 65;
          threats.push({
            x: sx,
            y: sy,
            vx: Math.cos(aim) * spd,
            vy: Math.sin(aim) * spd,
            r: 13,
            isThorn: Math.random() < 0.45,
          });
        }

        for (let i = threats.length - 1; i >= 0; i -= 1) {
          const th = threats[i]!;
          th.x += th.vx * dt;
          th.y += th.vy * dt;

          // Blocked by player's warm lantern shield
          if (Math.hypot(th.x - cursorX, th.y - cursorY) <= SHIELD_RADIUS + th.r) {
            threats.splice(i, 1);
            bloom = Math.min(100, bloom + 2.6);
            audioEngine.playWoodTap();
            spawnBurst(th.x, th.y, "#fde047", 10);
            continue;
          }

          // Hits the flower core
          if (Math.hypot(th.x - CORE_X, th.y - CORE_Y) <= 36 + th.r) {
            threats.splice(i, 1);
            bloom = Math.max(0, bloom - 6);
            damagePlayer("最後一朵迎春雛菊被暴風雪擊碎了，永冬再次降臨……");
            continue;
          }
        }

        if (bloom >= 100) {
          settled = true;
          audioEngine.playCompleteFanfare();
          onVictoryRef.current();
          return;
        }
      }

      // === RENDER ===
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      if (bgGrave.complete && bgGrave.naturalWidth > 0) {
        ctx.drawImage(bgGrave, 0, 0, LOGICAL_W, LOGICAL_H);
      }
      ctx.fillStyle =
        currentStage === 3
          ? "rgba(8, 16, 30, 0.72)"
          : currentStage === 2
            ? "rgba(10, 18, 34, 0.78)"
            : "rgba(6, 10, 20, 0.85)";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Draw Maro Sprite
      const activeSprite =
        currentStage === 1 ? sprite1 : currentStage === 2 ? sprite2 : sprite3;
      if (activeSprite) {
        const drawH = currentStage === 3 ? 380 : currentStage === 2 ? 330 : 310;
        const drawW = (activeSprite.width / activeSprite.height) * drawH;
        const floatY = Math.sin(t * 2.3) * 6;
        ctx.save();
        ctx.globalAlpha = currentStage === 1 ? 0.78 : 0.94;
        ctx.drawImage(
          activeSprite,
          CORE_X - drawW / 2,
          CORE_Y - drawH / 2 + floatY - (currentStage === 3 ? 26 : 14),
          drawW,
          drawH,
        );
        ctx.restore();
      }

      // Stage 1: Name Orbs (dim until illuminated by lantern)
      if (currentStage === 1) {
        for (const orb of nameOrbs) {
          const dist = Math.hypot(cursorX - orb.x, cursorY - orb.y);
          const lit = orb.found || dist < 170;
          ctx.save();
          ctx.globalAlpha = orb.found ? 1 : lit ? 0.9 : 0.28;
          const grad = ctx.createRadialGradient(orb.x, orb.y, 4, orb.x, orb.y, 38);
          grad.addColorStop(0, orb.found ? "#fde047" : "#bae6fd");
          grad.addColorStop(1, "rgba(186,230,253,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, 38, 0, Math.PI * 2);
          ctx.fill();

          if (!orb.found && orb.progress > 0) {
            ctx.strokeStyle = "#fde047";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * orb.progress);
            ctx.stroke();
          }

          ctx.fillStyle = orb.found ? "#fef08a" : "#e0f2fe";
          ctx.font = 'bold 20px "Noto Serif TC", serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orb.found ? orb.label : "？", orb.x, orb.y);
          ctx.restore();
        }
      }

      // Stage 2: Petals & Threads
      if (currentStage === 2) {
        for (const th of threads) {
          ctx.save();
          ctx.strokeStyle = "rgba(244, 63, 94, 0.85)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(CORE_X, CORE_Y);
          ctx.lineTo(th.x1, th.y1);
          ctx.stroke();
          ctx.fillStyle = "#ffe4e6";
          ctx.beginPath();
          ctx.arc(th.cutX, th.cutY, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#9f1239";
          ctx.font = "bold 14px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✂", th.cutX, th.cutY);
          ctx.restore();
        }

        for (const pt of petals) {
          ctx.save();
          ctx.fillStyle = pt.isMemory ? "#fde047" : "#7dd3fc";
          ctx.shadowColor = pt.isMemory ? "#f59e0b" : "#38bdf8";
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.65, pt.phase, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Stage 3: The Last Daisy at Center
      if (currentStage === 3) {
        const daisyGlow = ctx.createRadialGradient(
          CORE_X,
          CORE_Y,
          6,
          CORE_X,
          CORE_Y,
          48 + (bloom / 100) * 35,
        );
        daisyGlow.addColorStop(0, "rgba(254, 240, 138, 0.95)");
        daisyGlow.addColorStop(1, "rgba(254, 240, 138, 0)");
        ctx.fillStyle = daisyGlow;
        ctx.beginPath();
        ctx.arc(CORE_X, CORE_Y, 85, 0, Math.PI * 2);
        ctx.fill();

        // Visible protection ring around the flower
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(134, 239, 172, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(CORE_X, CORE_Y, 42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#bbf7d0";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("🌸 保護這朵花", CORE_X, CORE_Y + 58);
        ctx.restore();

        const petalCount = 8;
        const openScale = 0.65 + (bloom / 100) * 0.65;
        ctx.save();
        ctx.translate(CORE_X, CORE_Y);
        for (let p = 0; p < petalCount; p += 1) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * p) / petalCount + t * 0.25);
          ctx.fillStyle = "#fffbeb";
          ctx.beginPath();
          ctx.ellipse(0, -16 * openScale, 6 * openScale, 13 * openScale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(0, 0, 8 * openScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Threats (Stage 1 & 3)
      for (const th of threats) {
        ctx.save();
        ctx.fillStyle = th.isThorn ? "#fb7185" : "#93c5fd";
        ctx.shadowColor = th.isThorn ? "#e11d48" : "#38bdf8";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(th.x, th.y, th.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Sparks
      for (const sp of sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life * 1.5);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Player Lantern Shield
      ctx.save();
      if (invuln > 0 && Math.floor(t * 14) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      const lanternGlow = ctx.createRadialGradient(
        cursorX,
        cursorY,
        4,
        cursorX,
        cursorY,
        SHIELD_RADIUS + 20,
      );
      lanternGlow.addColorStop(0, "rgba(254, 240, 138, 0.9)");
      lanternGlow.addColorStop(0.55, "rgba(245, 192, 101, 0.28)");
      lanternGlow.addColorStop(1, "rgba(245, 192, 101, 0)");
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, SHIELD_RADIUS + 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(253, 224, 71, 0.92)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, SHIELD_RADIUS, 0, Math.PI * 2);
      ctx.stroke();

      // Center cursor dot + label in Stage 3
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, 4, 0, Math.PI * 2);
      ctx.fill();
      if (currentStage === 3) {
        ctx.fillStyle = "#fde047";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("🛡️ 護盾", cursorX, cursorY - SHIELD_RADIUS - 8);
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
    if (!card || matchedPairIds.has(card.pairId) || flippedIndices.includes(idx)) {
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
      }, 720);
    }
  };

  const handleRetry = () => {
    audioEngine.playWoodTap();
    setStage(1);
    setWillpower(MAX_WILLPOWER);
    setProgressPct(0);
    setDefeatedReason(null);
    setMemoryCards(createMemoryDeck());
    setFlippedIndices([]);
    setMatchedPairIds(new Set());
    setIsCheckingPair(false);
    setFlipTurns(0);
    setMaroReveal({
      id: Date.now(),
      variant: "chapter",
      eyebrow: "馬羅線・第一階段",
      title: "遺忘者・馬羅",
      subtitle: "MARO, THE FORGOTTEN",
    });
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
        className={`relative flex ${BATTLE_4_3_SHELL_CLASS} flex-col overflow-hidden rounded-2xl border border-[#7dd3fc]/45 bg-[#0b1322] shadow-[0_0_80px_rgba(0,0,0,0.9)]`}
      >
        {maroReveal && (
          <AreaRevealOverlay
            reveal={maroReveal}
            onDone={() => setMaroReveal(null)}
          />
        )}

        {/* Top HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#101c30] px-4 py-2.5 text-parchment">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-[#38bdf8]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#7dd3fc]">
              {info.badge}
            </span>
            <span className="font-(--font-serif-story) text-sm font-bold text-[#e0f2fe] sm:text-base">
              {info.title}
            </span>
            <span className="text-xs text-white/85">
              意志：{"♥".repeat(willpower)}
              {"♡".repeat(Math.max(0, MAX_WILLPOWER - willpower))}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-block min-w-[6.75rem] text-right font-mono text-xs font-semibold tabular-nums text-[#fde047]">
                共鳴進度 ({progressPct}%)
              </span>
              <div className="h-3 w-32 overflow-hidden rounded-full border border-white/15 bg-[#0c1a2e] sm:w-44">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] to-[#fde047] transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-amber-glow">
              LOOP #{loopCount}
            </span>
          </div>
        </div>

        {/* Stage 1: Memory Match Board OR Stage 2 & 3: 2D Resonance Canvas */}
        <div
          className={`relative aspect-[4/3] w-full select-none overflow-hidden ${
            stage === 1 || defeatedReason ? "cursor-default" : "cursor-none"
          }`}
        >
          {stage === 1 ? (
            <div className="relative flex size-full flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#16243d,#080e1a_82%)] p-4 pb-24 sm:p-6 sm:pb-24">
              <img
                src={SCENE_ASSETS.graveNight}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full object-cover opacity-25"
              />
              <img
                src={SCENE_ASSETS.maroPhase1}
                alt="遺忘者・馬羅"
                draggable={false}
                className="pointer-events-none absolute top-1/2 left-1/2 h-[74%] w-auto -translate-x-1/2 -translate-y-[54%] object-contain drop-shadow-[0_0_32px_rgba(125,211,252,0.45)] transition-all duration-500"
              />

              <div className="relative z-10 mb-3 flex items-center gap-3 text-xs font-semibold text-[#bae6fd]">
                <span className="rounded-full border border-[#7dd3fc]/35 bg-[#0c1a2e]/85 px-3 py-1">
                  已配對：{matchedPairIds.size} / {MEMORY_PAIRS.length} 組
                </span>
                <span
                  className={`rounded-full border px-3 py-1 ${
                    MAX_MEMORY_TURNS - flipTurns <= 3
                      ? "border-rose-400/55 bg-rose-950/80 text-rose-200"
                      : "border-white/15 bg-[#0c1a2e]/85 text-parchment/85"
                  }`}
                >
                  剩餘次數：{Math.max(0, MAX_MEMORY_TURNS - flipTurns)} /{" "}
                  {MAX_MEMORY_TURNS}
                </span>
              </div>

              <div className="relative z-10 grid w-full max-w-xl grid-cols-4 gap-2.5 sm:gap-3.5">
                {memoryCards.map((card, idx) => {
                  const isMatched = matchedPairIds.has(card.pairId);
                  const isFlipped = isMatched || flippedIndices.includes(idx);

                  return (
                    <button
                      key={card.uid}
                      type="button"
                      disabled={isCheckingPair || isFlipped}
                      onClick={() => handleFlipMemoryCard(idx)}
                      className={`group flex aspect-[4/3] flex-col items-center justify-center rounded-2xl border-2 p-2 transition-all duration-400 ${
                        isMatched
                          ? "pointer-events-none scale-75 border-amber-glow/80 bg-amber-warm/20 opacity-0"
                          : isFlipped
                            ? "cursor-pointer border-[#7dd3fc]/80 bg-[#162844]/95 text-[#e0f2fe] shadow-[0_0_16px_rgba(125,211,252,0.28)]"
                            : "cursor-pointer border-[#7dd3fc]/35 bg-[#0d182b]/92 text-[#7dd3fc]/70 hover:-translate-y-0.5 hover:border-[#7dd3fc]/70 hover:bg-[#13223b]"
                      }`}
                    >
                      {isFlipped ? (
                        <>
                          <span className="text-2xl sm:text-3xl">{card.icon}</span>
                          <span className="mt-1 font-(--font-serif-story) text-[11px] font-bold tracking-wider sm:text-xs">
                            {card.label}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-lg opacity-65 transition group-hover:scale-110 group-hover:opacity-100">
                            ✦
                          </span>
                          <span className="mt-0.5 font-mono text-[10px] text-[#7dd3fc]/50">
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

          {defeatedReason ? (
            <div className="animate-fade-in-story absolute inset-0 z-30 flex items-center justify-center bg-[#060912]/88 p-5 backdrop-blur-sm">
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-[#7dd3fc]/40 bg-[#0f172a] p-6 text-center text-parchment shadow-2xl">
                <h3 className="font-(--font-serif-story) text-lg font-bold text-[#bae6fd]">
                  共鳴暫時中斷了……
                </h3>
                <p className="text-xs leading-relaxed text-parchment/80">
                  {defeatedReason}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2 text-sm font-bold text-parchment shadow transition hover:bg-amber-warm/90"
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
                    className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-parchment transition hover:bg-white/20"
                  >
                    暫時退回墓碑前
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-4">
              <div className="max-w-2xl rounded-xl border border-[#7dd3fc]/35 bg-[#0c1626]/90 px-4 py-2 text-center font-(--font-serif-story) text-xs text-[#e0f2fe] shadow-lg sm:text-sm">
                {info.whisper}
              </div>
              <div className="rounded-full border border-white/10 bg-black/75 px-3.5 py-1 text-[11px] font-medium text-[#ffe5a3]">
                {info.guide}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

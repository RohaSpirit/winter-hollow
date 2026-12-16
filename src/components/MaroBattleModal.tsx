import { useEffect, useRef, useState } from "react";
import { MARO_MEMORY_CHAINS, SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";

interface MaroBattleModalProps {
  loopCount: number;
  onVictory: () => void;
  onDefeat: (reasonText: string) => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 720;
const CORE_X = LOGICAL_W / 2;
const CORE_Y = 355;
const CORE_RADIUS = 38;
const SHIELD_RADIUS = 44;
const NODE_RADIUS = 30;
const MAX_WILLPOWER = 4;

interface FrostShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isDark: boolean;
}

interface ObsessionThread {
  id: number;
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

export function MaroBattleModal({
  loopCount,
  onVictory,
  onDefeat,
}: MaroBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [willpower, setWillpower] = useState(MAX_WILLPOWER);
  const [chainIndex, setChainIndex] = useState(0);
  const [resonancePct, setResonancePct] = useState(0);
  const [statusLine, setStatusLine] = useState<string>(
    MARO_MEMORY_CHAINS[0]?.maroWhisper ?? "",
  );
  const [subLine, setSubLine] = useState<string>(
    "移動提燈光圈攔截寒霜碎片、劃過紅線切斷執念，並長按記憶光點與馬羅共鳴！",
  );

  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);

  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
  }, [onVictory, onDefeat]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    const bgCave = new Image();
    bgCave.src = SCENE_ASSETS.graveNight;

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
        const y = (idx - x) / w;
        enqueue(x + 1, y);
        enqueue(x - 1, y);
        enqueue(x, y + 1);
        enqueue(x, y - 1);
      }
      octx.putImageData(imageData, 0, 0);
      return off;
    };

    let maroCalmSprite: HTMLCanvasElement | null = null;
    let maroCrySprite: HTMLCanvasElement | null = null;
    let maroSmileSprite: HTMLCanvasElement | null = null;
    const loadMaro = (src: string, assign: (c: HTMLCanvasElement | null) => void) => {
      const img = new Image();
      img.onload = () => assign(cutoutWhiteBg(img));
      img.src = src;
    };
    loadMaro(SCENE_ASSETS.maroSpiritCalm, (c) => {
      maroCalmSprite = c;
    });
    loadMaro(SCENE_ASSETS.maroSpiritCrying, (c) => {
      maroCrySprite = c;
    });
    loadMaro(SCENE_ASSETS.maroWarmSmile, (c) => {
      maroSmileSprite = c;
    });

    let settled = false;
    let hp = MAX_WILLPOWER;
    let currentChain = 0;
    let resonance = 0; // 0..100
    let invuln = 0;

    let cursorX = CORE_X;
    let cursorY = CORE_Y + 140;
    let pointerDown = false;

    const placeNode = (idx: number) => {
      const angles = [-Math.PI * 0.72, -Math.PI * 0.28, Math.PI * 0.25, Math.PI * 0.75];
      const angle = angles[idx % angles.length] ?? 0;
      const dist = 185;
      return {
        x: CORE_X + Math.cos(angle) * dist,
        y: CORE_Y + Math.sin(angle) * dist * 0.82,
      };
    };

    let node = placeNode(0);
    let shardCooldown = 1.1;
    let threadCooldown = 3.8;
    let nextThreadId = 1;

    const shards: FrostShard[] = [];
    const threads: ObsessionThread[] = [];
    const sparks: Spark[] = [];

    const spawnBurst = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i += 1) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 65 + Math.random() * 140;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.35 + Math.random() * 0.2,
          color,
        });
      }
    };

    const damageSoul = (reason: string) => {
      if (settled || invuln > 0) return;
      audioEngine.playStumble();
      hp = Math.max(0, hp - 1);
      invuln = 0.85;
      setWillpower(hp);
      spawnBurst(CORE_X, CORE_Y, "#ff6b6b", 14);
      if (hp <= 0) {
        settled = true;
        onDefeatRef.current(reason);
      }
    };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      cursorX = ((clientX - rect.left) / rect.width) * LOGICAL_W;
      cursorY = ((clientY - rect.top) / rect.height) * LOGICAL_H;
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      pointerDown = true;
    };

    const handlePointerUp = () => {
      pointerDown = false;
    };

    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);

    let lastTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t = now / 1000;

      if (settled) return;

      if (invuln > 0) invuln = Math.max(0, invuln - dt);

      // 1. Resonance channeling when holding pointer inside Memory Node
      const distToNode = Math.hypot(cursorX - node.x, cursorY - node.y);
      const isChanneling = pointerDown && distToNode <= NODE_RADIUS + 18;
      if (isChanneling) {
        resonance = Math.min(100, resonance + dt * 40);
        if (Math.random() < 0.35) {
          sparks.push({
            x: node.x + (Math.random() - 0.5) * 20,
            y: node.y + (Math.random() - 0.5) * 20,
            vx: (CORE_X - node.x) * 1.4,
            vy: (CORE_Y - node.y) * 1.4,
            life: 0.45,
            color: "#ffe699",
          });
        }
        setResonancePct(Math.round(resonance));

        if (resonance >= 100) {
          audioEngine.playFindChime(currentChain + 1);
          spawnBurst(node.x, node.y, "#fde047", 18);
          spawnBurst(CORE_X, CORE_Y, "#7dd3fc", 16);
          currentChain += 1;

          if (currentChain >= MARO_MEMORY_CHAINS.length) {
            settled = true;
            setChainIndex(MARO_MEMORY_CHAINS.length);
            setResonancePct(100);
            audioEngine.playCompleteFanfare();
            onVictoryRef.current();
            return;
          }

          resonance = 0;
          node = placeNode(currentChain);
          setChainIndex(currentChain);
          setResonancePct(0);
          const nextChain = MARO_MEMORY_CHAINS[currentChain];
          if (nextChain) {
            setStatusLine(nextChain.maroWhisper);
            setSubLine(nextChain.mashInterference);
          }
        }
      }

      // 2. Spawn & update Frost Shards aimed at Maro's Soul Core
      shardCooldown -= dt;
      if (shardCooldown <= 0) {
        shardCooldown = Math.max(0.62, 1.35 - currentChain * 0.18);
        const angle = Math.random() * Math.PI * 2;
        const spawnR = 460;
        const sx = CORE_X + Math.cos(angle) * spawnR;
        const sy = CORE_Y + Math.sin(angle) * spawnR * 0.78;
        const dx = CORE_X - sx;
        const dy = CORE_Y - sy;
        const len = Math.hypot(dx, dy) || 1;
        const speed = 135 + currentChain * 22 + Math.random() * 35;
        shards.push({
          x: sx,
          y: sy,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed,
          radius: 12,
          isDark: currentChain >= 2 && Math.random() < 0.4,
        });
      }

      for (let i = shards.length - 1; i >= 0; i -= 1) {
        const s = shards[i];
        if (!s) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        // Intercepted by player's Lantern Shield
        if (Math.hypot(s.x - cursorX, s.y - cursorY) <= SHIELD_RADIUS + s.radius) {
          audioEngine.playWoodTap();
          spawnBurst(s.x, s.y, s.isDark ? "#fca5a5" : "#bae6fd", 8);
          shards.splice(i, 1);
          continue;
        }

        // Hit Maro's Soul Core
        if (Math.hypot(s.x - CORE_X, s.y - CORE_Y) <= CORE_RADIUS + s.radius - 4) {
          shards.splice(i, 1);
          damageSoul("你沒能擋住撲向馬羅靈魂的寒霜執念，兩人的意識再次沉入冬夜輪迴。");
          if (settled) return;
        }
      }

      // 3. Spawn & update Mash's Obsession Threads (swipe cursor across cut point to sever)
      threadCooldown -= dt;
      if (threadCooldown <= 0 && threads.length < 2) {
        threadCooldown = Math.max(3.2, 5.4 - currentChain * 0.55);
        const angle = Math.random() * Math.PI * 2;
        const x1 = CORE_X + Math.cos(angle) * 380;
        const y1 = CORE_Y + Math.sin(angle) * 280;
        const mix = 0.42 + Math.random() * 0.16;
        threads.push({
          id: nextThreadId++,
          x1,
          y1,
          cutX: CORE_X + (x1 - CORE_X) * mix,
          cutY: CORE_Y + (y1 - CORE_Y) * mix,
          timer: 4.5,
          maxTimer: 4.5,
        });
      }

      for (let i = threads.length - 1; i >= 0; i -= 1) {
        const th = threads[i];
        if (!th) continue;
        th.timer -= dt;

        // Severed by passing Lantern cursor over cut point
        if (Math.hypot(cursorX - th.cutX, cursorY - th.cutY) <= 28) {
          audioEngine.playHintPing();
          spawnBurst(th.cutX, th.cutY, "#f5c065", 12);
          resonance = Math.min(100, resonance + 8);
          setResonancePct(Math.round(resonance));
          threads.splice(i, 1);
          continue;
        }

        if (th.timer <= 0) {
          threads.splice(i, 1);
          resonance = Math.max(0, resonance - 15);
          setResonancePct(Math.round(resonance));
          damageSoul("馬許的執念紅線重新勒緊了法陣，馬羅的靈魂再次被拉回永冬深處。");
          if (settled) return;
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        if (!sp) continue;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
        if (sp.life <= 0) sparks.splice(i, 1);
      }

      // === RENDER ===
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      if (bgCave.complete && bgCave.naturalWidth > 0) {
        ctx.save();
        ctx.filter = `brightness(${0.52 + currentChain * 0.08}) saturate(${0.85 + currentChain * 0.1})`;
        ctx.drawImage(bgCave, 0, 0, LOGICAL_W, LOGICAL_H);
        ctx.restore();
      } else {
        ctx.fillStyle = "#09111e";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Warmth progression veil as chains break
      const warmthAlpha = 0.1 + currentChain * 0.05;
      const veil = ctx.createRadialGradient(CORE_X, CORE_Y, 30, CORE_X, CORE_Y, 480);
      veil.addColorStop(0, `rgba(125, 211, 252, ${warmthAlpha})`);
      veil.addColorStop(0.6, "rgba(10, 18, 34, 0.55)");
      veil.addColorStop(1, "rgba(5, 8, 16, 0.82)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Obsession Threads
      for (const th of threads) {
        const ratio = Math.max(0, th.timer / th.maxTimer);
        ctx.save();
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 + (1 - ratio) * 0.45})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(th.x1, th.y1);
        ctx.lineTo(CORE_X, CORE_Y);
        ctx.stroke();

        // Cut target ring
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(th.cutX, th.cutY, 18 + (1 - ratio) * 8, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#fef08a";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("✂", th.cutX, th.cutY);
        ctx.restore();
      }

      // 4 Memory Chain Rings around Maro's Soul Core
      for (let c = 0; c < MARO_MEMORY_CHAINS.length; c += 1) {
        const purified = c < currentChain;
        const ringR = CORE_RADIUS + 18 + c * 14;
        ctx.save();
        ctx.strokeStyle = purified
          ? "rgba(253, 224, 71, 0.72)"
          : "rgba(125, 211, 252, 0.42)";
        ctx.lineWidth = purified ? 2.5 : 2;
        if (!purified) ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(
          CORE_X,
          CORE_Y,
          ringR,
          t * (c % 2 === 0 ? 0.5 : -0.5),
          t * (c % 2 === 0 ? 0.5 : -0.5) + Math.PI * 1.85,
        );
        ctx.stroke();
        ctx.restore();
      }

      // Maro's Soul Core
      ctx.save();
      if (invuln > 0 && Math.floor(t * 16) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      const coreGlow = ctx.createRadialGradient(CORE_X, CORE_Y, 4, CORE_X, CORE_Y, CORE_RADIUS + 26);
      coreGlow.addColorStop(0, "#ffffff");
      coreGlow.addColorStop(0.45, currentChain >= 2 ? "#fde68a" : "#7dd3fc");
      coreGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(CORE_X, CORE_Y, CORE_RADIUS + 26, 0, Math.PI * 2);
      ctx.fill();

      const maroSprite =
        threads.length > 0 || invuln > 0
          ? maroCrySprite ?? maroCalmSprite
          : currentChain >= 3 && resonance >= 60
            ? maroSmileSprite ?? maroCalmSprite
            : maroCalmSprite;

      if (maroSprite) {
        const drawH = 148;
        const drawW = (maroSprite.width / maroSprite.height) * drawH;
        const floatY = Math.sin(t * 2.4) * 5;
        ctx.drawImage(
          maroSprite,
          CORE_X - drawW / 2,
          CORE_Y - drawH / 2 + floatY,
          drawW,
          drawH,
        );
      } else {
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.arc(CORE_X, CORE_Y, CORE_RADIUS * 0.62 + Math.sin(t * 4) * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Resonance Link Beam when channeling
      if (isChanneling) {
        ctx.save();
        ctx.strokeStyle = "rgba(253, 224, 71, 0.85)";
        ctx.lineWidth = 4;
        ctx.shadowColor = "#f5c065";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(cursorX, cursorY);
        ctx.lineTo(node.x, node.y);
        ctx.lineTo(CORE_X, CORE_Y);
        ctx.stroke();
        ctx.restore();
      }

      // Active Memory Node
      ctx.save();
      const pulse = Math.sin(t * 4.5) * 3;
      ctx.fillStyle = isChanneling ? "rgba(253, 224, 71, 0.35)" : "rgba(186, 230, 253, 0.25)";
      ctx.strokeStyle = isChanneling ? "#fde047" : "#7dd3fc";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, NODE_RADIUS + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Progress arc around Memory Node
      if (resonance > 0) {
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(
          node.x,
          node.y,
          NODE_RADIUS + 9,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * resonance) / 100,
        );
        ctx.stroke();
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isChanneling ? `${Math.round(resonance)}%` : "長按共鳴", node.x, node.y);
      ctx.restore();

      // Frost Shards
      for (const s of shards) {
        ctx.save();
        ctx.fillStyle = s.isDark ? "#f87171" : "#7dd3fc";
        ctx.shadowColor = s.isDark ? "#ef4444" : "#38bdf8";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Sparks
      for (const sp of sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life * 2);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Player Lantern Shield Cursor
      ctx.save();
      const shieldGrad = ctx.createRadialGradient(cursorX, cursorY, 4, cursorX, cursorY, SHIELD_RADIUS);
      shieldGrad.addColorStop(0, "rgba(255, 236, 179, 0.55)");
      shieldGrad.addColorStop(0.75, "rgba(245, 192, 101, 0.22)");
      shieldGrad.addColorStop(1, "rgba(245, 192, 101, 0)");
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, SHIELD_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pointerDown ? "#fde047" : "rgba(255, 224, 140, 0.85)";
      ctx.lineWidth = pointerDown ? 3 : 2;
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, SHIELD_RADIUS, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffe699";
      ctx.beginPath();
      ctx.arc(cursorX, cursorY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const currentChainMeta =
    MARO_MEMORY_CHAINS[Math.min(chainIndex, MARO_MEMORY_CHAINS.length - 1)];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="馬羅線：靈魂共鳴與記憶淨化"
      className="fixed inset-0 z-[68] flex items-center justify-center bg-[#060912]/95 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="relative flex w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#7dd3fc]/45 bg-[#0b1322] shadow-[0_0_80px_rgba(0,0,0,0.9)]">
        {/* Top Resonance HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#101c30] px-4 py-2.5 text-parchment">
          <div className="flex items-center gap-3">
            <span className="font-(--font-serif-story) text-sm font-bold text-[#7dd3fc] sm:text-base">
              {currentChainMeta?.title ?? "靈魂共鳴"}
            </span>
            <span className="text-xs text-white/85">
              靈魂意志：{"♥".repeat(willpower)}
              {"♡".repeat(Math.max(0, MAX_WILLPOWER - willpower))}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#fde047]">
                共鳴鎖鏈 ({chainIndex}/{MARO_MEMORY_CHAINS.length} · {resonancePct}%)
              </span>
              <div className="h-3 w-36 overflow-hidden rounded-full border border-white/15 bg-[#0c1a2e] sm:w-48">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] to-[#fde047] transition-[width] duration-75"
                  style={{ width: `${resonancePct}%` }}
                />
              </div>
            </div>
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-amber-glow">
              LOOP #{loopCount}
            </span>
          </div>
        </div>

        {/* 2D Soul Resonance Canvas */}
        <div className="relative aspect-[4/3] max-h-[82vh] w-full cursor-none select-none overflow-hidden">
          <canvas ref={canvasRef} className="block size-full" />

          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-4">
            <div className="max-w-2xl rounded-xl border border-[#7dd3fc]/35 bg-[#0c1626]/90 px-4 py-2 text-center font-(--font-serif-story) text-xs text-[#e0f2fe] shadow-lg sm:text-sm">
              {statusLine}
            </div>
            <div className="rounded-full border border-white/10 bg-black/70 px-3 py-1 text-[11px] text-[#ffe5a3]">
              {subLine}
            </div>
          </div>
        </div>

        {/* Bottom Controls Bar */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#101c30] px-4 py-2 text-xs text-white/75">
          <span>
            移動滑鼠：以提燈光圈攔截寒霜碎片　·　劃過「✂」紅線：切斷馬許執念　·　左鍵長按光點：進行靈魂共鳴
          </span>
        </div>
      </div>
    </div>
  );
}

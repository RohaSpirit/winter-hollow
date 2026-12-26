import { useCallback, useEffect, useRef, useState } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import type { PlayerGender } from "@/types";

interface ChaseMinigameProps {
  playerGender?: PlayerGender;
  onEscaped: () => void;
  onGiveUp: () => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 440;
const GROUND_Y = 356;
const SURVIVE_SECONDS = 25;
const MAX_HITS = 2;

interface Obstacle {
  id: number;
  kind: "stump" | "thorns" | "crow";
  x: number;
  y: number;
  w: number;
  h: number;
  flapPhase: number;
}

interface BgSnow {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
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
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist <= 70;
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

export function ChaseMinigame({
  playerGender = "boy",
  onEscaped,
  onGiveUp,
}: ChaseMinigameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<"playing" | "escaped" | "caught">("playing");
  const [secondsLeft, setSecondsLeft] = useState(SURVIVE_SECONDS);
  const [hits, setHits] = useState(0);
  const [runSeed, setRunSeed] = useState(0);

  const onEscapedRef = useRef(onEscaped);
  useEffect(() => {
    onEscapedRef.current = onEscaped;
  }, [onEscaped]);

  const inputRef = useRef({
    jumpQueued: false,
    ducking: false,
  });

  const triggerJump = useCallback(() => {
    inputRef.current.jumpQueued = true;
  }, []);

  const setDucking = useCallback((duck: boolean) => {
    inputRef.current.ducking = duck;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.code === "ArrowUp" || event.key.toLowerCase() === "w") {
        event.preventDefault();
        triggerJump();
      } else if (event.code === "ArrowDown" || event.key.toLowerCase() === "s") {
        event.preventDefault();
        setDucking(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "ArrowDown" || event.key.toLowerCase() === "s") {
        setDucking(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [setDucking, triggerJump]);

  useEffect(() => {
    if (phase !== "escaped") return;
    const timer = window.setTimeout(() => {
      onEscapedRef.current();
    }, 1450);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    const img = new Image();
    img.src = SCENE_ASSETS.monsterCaught;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    const stars: Star[] = Array.from({ length: 42 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: 18 + Math.random() * 190,
      r: 0.8 + Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const snow: BgSnow[] = Array.from({ length: 65 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      r: 1.2 + Math.random() * 2.2,
      vx: -90 - Math.random() * 70,
      vy: 35 + Math.random() * 45,
    }));

    let elapsed = 0;
    let lastTime = performance.now();
    let scrollNear = 0;
    let scrollMid = 0;
    let scrollFar = 0;
    let spawnTimer = 1.1;
    let nextObsId = 1;
    let currentHits = 0;
    let invulnTimer = 0;
    let monsterX = 88;
    let gameEnded = false;

    const player = {
      x: 235,
      y: GROUND_Y,
      vy: 0,
      grounded: true,
      runCycle: 0,
    };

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

    const obstacles: Obstacle[] = [];
    let rafId = 0;

    const drawTreeSilhouette = (
      x: number,
      baseY: number,
      h: number,
      w: number,
      fill: string,
      snowCap: boolean,
    ) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x, baseY - h);
      ctx.lineTo(x + w * 0.5, baseY);
      ctx.lineTo(x - w * 0.5, baseY);
      ctx.closePath();
      ctx.fill();

      if (snowCap) {
        ctx.fillStyle = "rgba(218, 232, 248, 0.32)";
        ctx.beginPath();
        ctx.moveTo(x, baseY - h);
        ctx.lineTo(x + w * 0.18, baseY - h * 0.68);
        ctx.lineTo(x - w * 0.14, baseY - h * 0.72);
        ctx.closePath();
        ctx.fill();
      }
    };

    const drawMushroomElf = (
      px: number,
      py: number,
      ducking: boolean,
      runCycle: number,
      grounded: boolean,
      flashing: boolean,
    ) => {
      if (flashing && Math.floor(elapsed * 20) % 2 === 0) return;

      ctx.save();
      ctx.translate(px, py);

      // Ground shadow
      const shadowScale = Math.max(0.45, 1 - (GROUND_Y - py) / 220);
      ctx.fillStyle = "rgba(8, 12, 24, 0.45)";
      ctx.beginPath();
      ctx.ellipse(0, GROUND_Y - py + 3, 22 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      if (ducking && grounded) {
        ctx.scale(1.12, 0.68);
      }

      const bounce = grounded ? Math.abs(Math.sin(runCycle)) * 4 : 0;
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
        const drawH = 74;
        const drawW = drawH * (sprW / Math.max(1, sprH));
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = "rgba(251, 191, 36, 0.45)";
        ctx.shadowBlur = 10;
        ctx.drawImage(pSprite, -drawW / 2, -drawH - bounce, drawW, drawH);
      }

      ctx.restore();
    };

    const drawMonster = (mx: number, t: number) => {
      ctx.save();
      const bob = Math.sin(t * 9) * 5;
      ctx.translate(mx, GROUND_Y + bob);

      // Dark aura
      const aura = ctx.createRadialGradient(0, -55, 8, 0, -55, 85);
      aura.addColorStop(0, "rgba(8, 4, 14, 0.85)");
      aura.addColorStop(0.6, "rgba(25, 8, 22, 0.45)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -55, 85, 0, Math.PI * 2);
      ctx.fill();

      // Shadowy tendrils reaching forward
      ctx.strokeStyle = "#08060c";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      for (let i = 0; i < 4; i += 1) {
        const reach = Math.sin(t * 10 + i * 1.4) * 14;
        ctx.beginPath();
        ctx.moveTo(8, -72 + i * 16);
        ctx.quadraticCurveTo(36, -78 + i * 15 + reach * 0.4, 54 + reach, -64 + i * 14);
        ctx.stroke();
      }

      // Shadow body
      ctx.fillStyle = "#09070e";
      ctx.beginPath();
      ctx.ellipse(0, -56, 32, 54, 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Glowing white eyes
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(10, -78, 5, 3.5, -0.15, 0, Math.PI * 2);
      ctx.ellipse(22, -76, 4.5, 3.2, 0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!gameEnded) {
        elapsed += dt;
        const speed = 370;
        scrollFar += speed * 0.18 * dt;
        scrollMid += speed * 0.45 * dt;
        scrollNear += speed * dt;

        // Player jump & gravity
        if (inputRef.current.jumpQueued && player.grounded) {
          player.vy = -760;
          player.grounded = false;
          audioEngine.playJump();
        }
        inputRef.current.jumpQueued = false;

        const gravity = inputRef.current.ducking && !player.grounded ? 3900 : 2150;
        player.vy += gravity * dt;
        player.y += player.vy * dt;
        if (player.y >= GROUND_Y) {
          player.y = GROUND_Y;
          player.vy = 0;
          player.grounded = true;
        }
        player.runCycle += dt * (speed / 28);

        if (invulnTimer > 0) {
          invulnTimer = Math.max(0, invulnTimer - dt);
        }

        // Monster gradually inches closer if player stumbled
        const targetMonsterX = currentHits === 0 ? 84 : 155;
        monsterX += (targetMonsterX - monsterX) * Math.min(1, dt * 4.5);

        // Spawn obstacles (stop spawning in last 1.8s so safe door arrives cleanly)
        if (elapsed < SURVIVE_SECONDS - 1.8) {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            const canCrow = elapsed >= 7;
            const roll = Math.random();
            if (canCrow && roll > 0.66) {
              const highCrow = Math.random() > 0.45;
              obstacles.push({
                id: nextObsId++,
                kind: "crow",
                x: LOGICAL_W + 40,
                y: highCrow ? GROUND_Y - 58 : GROUND_Y - 22,
                w: 44,
                h: 26,
                flapPhase: Math.random() * Math.PI * 2,
              });
            } else if (roll > 0.33) {
              obstacles.push({
                id: nextObsId++,
                kind: "thorns",
                x: LOGICAL_W + 40,
                y: GROUND_Y,
                w: 42,
                h: 34,
                flapPhase: 0,
              });
            } else {
              obstacles.push({
                id: nextObsId++,
                kind: "stump",
                x: LOGICAL_W + 40,
                y: GROUND_Y,
                w: 36,
                h: 44,
                flapPhase: 0,
              });
            }
            const minGap = Math.max(0.75, 1.32 - elapsed * 0.018);
            spawnTimer = minGap + Math.random() * 0.65;
          }
        }

        // Update obstacles & collision
        const pH = inputRef.current.ducking && player.grounded ? 36 : 58;
        const pBox = {
          left: player.x - 12,
          right: player.x + 12,
          top: player.y - pH,
          bottom: player.y - 4,
        };

        for (let i = obstacles.length - 1; i >= 0; i -= 1) {
          const obs = obstacles[i];
          if (!obs) continue;
          const obsSpeed = obs.kind === "crow" ? speed * 1.12 : speed;
          obs.x -= obsSpeed * dt;
          obs.flapPhase += dt * 14;

          if (obs.x < -80) {
            obstacles.splice(i, 1);
            continue;
          }

          if (invulnTimer <= 0) {
            const oBox =
              obs.kind === "crow"
                ? {
                    left: obs.x - obs.w * 0.38,
                    right: obs.x + obs.w * 0.38,
                    top: obs.y - obs.h * 0.4,
                    bottom: obs.y + obs.h * 0.4,
                  }
                : {
                    left: obs.x - obs.w * 0.36,
                    right: obs.x + obs.w * 0.36,
                    top: obs.y - obs.h + 6,
                    bottom: obs.y - 2,
                  };

            const hit =
              pBox.right > oBox.left &&
              pBox.left < oBox.right &&
              pBox.bottom > oBox.top &&
              pBox.top < oBox.bottom;

            if (hit) {
              currentHits += 1;
              setHits(currentHits);
              audioEngine.playStumble();
              if (currentHits >= MAX_HITS) {
                gameEnded = true;
                setPhase("caught");
              } else {
                invulnTimer = 1.3;
              }
            }
          }
        }

        const remaining = Math.max(0, Math.ceil(SURVIVE_SECONDS - elapsed));
        setSecondsLeft(remaining);

        if (elapsed >= SURVIVE_SECONDS && !gameEnded) {
          gameEnded = true;
          audioEngine.playCompleteFanfare();
          setPhase("escaped");
        }
      }

      // === RENDER ===
      ctx.save();
      ctx.scale(dpr, dpr);

      // Night sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      sky.addColorStop(0, "#0b1124");
      sky.addColorStop(0.65, "#15223d");
      sky.addColorStop(1, "#1e2e4a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Twinkling stars
      for (const s of stars) {
        const a = 0.35 + 0.55 * Math.sin(elapsed * 2.5 + s.phase);
        ctx.fillStyle = `rgba(240, 246, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crescent moon
      ctx.save();
      ctx.fillStyle = "#f4ebd0";
      ctx.shadowColor = "rgba(244, 235, 208, 0.45)";
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(780, 82, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0e162e";
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(792, 74, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Far parallax pines
      const farSpacing = 120;
      const farOffset = scrollFar % farSpacing;
      for (let x = -farOffset - farSpacing; x < LOGICAL_W + farSpacing; x += farSpacing) {
        drawTreeSilhouette(x, GROUND_Y, 130, 74, "#131e36", true);
      }

      // Mid parallax pines
      const midSpacing = 175;
      const midOffset = scrollMid % midSpacing;
      for (let x = -midOffset - midSpacing; x < LOGICAL_W + midSpacing; x += midSpacing) {
        drawTreeSilhouette(x + 40, GROUND_Y, 175, 94, "#0d1528", true);
      }

      // Snowy ground
      ctx.fillStyle = "#c9d9ec";
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);
      ctx.fillStyle = "#95adc9";
      ctx.fillRect(0, GROUND_Y + 26, LOGICAL_W, LOGICAL_H - GROUND_Y - 26);

      // Ground snow tufts
      const nearSpacing = 140;
      const nearOffset = scrollNear % nearSpacing;
      ctx.fillStyle = "#e6f0fa";
      for (let x = -nearOffset - nearSpacing; x < LOGICAL_W + nearSpacing; x += nearSpacing) {
        ctx.beginPath();
        ctx.ellipse(x, GROUND_Y + 12, 22, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Safe hollow door appearing at the end
      if (elapsed >= SURVIVE_SECONDS - 2.2) {
        const doorProgress = Math.min(1, (elapsed - (SURVIVE_SECONDS - 2.2)) / 2.2);
        const doorX = LOGICAL_W + 70 - doorProgress * (LOGICAL_W - 210);
        ctx.save();
        ctx.fillStyle = "#4d3524";
        ctx.strokeStyle = "#2b1c12";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(doorX - 36, GROUND_Y - 108, 72, 108, [34, 34, 0, 0]);
        ctx.fill();
        ctx.stroke();

        // Warm glowing round window
        ctx.fillStyle = "#ffdf85";
        ctx.shadowColor = "rgba(255, 210, 100, 0.85)";
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(doorX, GROUND_Y - 68, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Obstacles (High-contrast moonlight rim highlights & subtle danger glow for night readability)
      for (const obs of obstacles) {
        if (obs.kind === "stump") {
          ctx.save();
          // Ground warning shadow/glow
          ctx.fillStyle = "rgba(251, 191, 36, 0.22)";
          ctx.beginPath();
          ctx.ellipse(obs.x, obs.y + 1, 24, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          // Warm oak trunk with moonlight rim
          const stumpGrad = ctx.createLinearGradient(obs.x - 16, 0, obs.x + 16, 0);
          stumpGrad.addColorStop(0, "#7c4f31");
          stumpGrad.addColorStop(0.5, "#a06b46");
          stumpGrad.addColorStop(1, "#6b4226");
          ctx.fillStyle = stumpGrad;
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.roundRect(obs.x - 16, obs.y - obs.h, 32, obs.h, 5);
          ctx.fill();
          ctx.stroke();

          // Bark grain highlight
          ctx.strokeStyle = "#d4a373";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(obs.x - 6, obs.y - obs.h + 10);
          ctx.lineTo(obs.x - 6, obs.y - 6);
          ctx.moveTo(obs.x + 5, obs.y - obs.h + 14);
          ctx.lineTo(obs.x + 5, obs.y - 10);
          ctx.stroke();

          // Bright snow cap
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "#bae6fd";
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.ellipse(obs.x, obs.y - obs.h + 2, 19, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (obs.kind === "thorns") {
          ctx.save();
          // Crimson danger glow on snow
          ctx.fillStyle = "rgba(244, 63, 94, 0.28)";
          ctx.beginPath();
          ctx.ellipse(obs.x, obs.y + 1, 26, 7, 0, 0, Math.PI * 2);
          ctx.fill();

          const thornGrad = ctx.createLinearGradient(0, obs.y - 34, 0, obs.y);
          thornGrad.addColorStop(0, "#fb7185");
          thornGrad.addColorStop(0.55, "#881337");
          thornGrad.addColorStop(1, "#4c0519");
          ctx.fillStyle = thornGrad;
          ctx.strokeStyle = "#fecdd3";
          ctx.shadowColor = "#f43f5e";
          ctx.shadowBlur = 10;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(obs.x - 20, obs.y);
          ctx.lineTo(obs.x - 12, obs.y - 26);
          ctx.lineTo(obs.x - 3, obs.y - 14);
          ctx.lineTo(obs.x + 5, obs.y - 34);
          ctx.lineTo(obs.x + 14, obs.y - 18);
          ctx.lineTo(obs.x + 21, obs.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // Night crow with bright moonlight rim & crimson warning aura
          const wingY = Math.sin(obs.flapPhase) * 10;
          ctx.save();
          ctx.translate(obs.x, obs.y);

          const crowAura = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
          crowAura.addColorStop(0, "rgba(244, 63, 94, 0.35)");
          crowAura.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = crowAura;
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 2);
          ctx.fill();

          // Body with moonlight rim
          ctx.fillStyle = "#334155";
          ctx.strokeStyle = "#bae6fd";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 16, 8.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Wing with pale cyan highlight
          ctx.strokeStyle = "#e0f2fe";
          ctx.lineWidth = 4.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-2, -2);
          ctx.quadraticCurveTo(6, -16 + wingY, 18, -6 + wingY);
          ctx.stroke();

          // Golden beak
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.moveTo(-15, -2);
          ctx.lineTo(-23, 1);
          ctx.lineTo(-15, 3);
          ctx.closePath();
          ctx.fill();

          // Glowing crimson eye
          ctx.fillStyle = "#ff4d6d";
          ctx.shadowColor = "#ff4d6d";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(-10, -2, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Characters
      drawMushroomElf(
        player.x,
        player.y,
        inputRef.current.ducking,
        player.runCycle,
        player.grounded,
        invulnTimer > 0,
      );
      drawMonster(monsterX, elapsed);

      // Driving night snow
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      for (const f of snow) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < -5) f.x = LOGICAL_W + 5;
        if (f.y > LOGICAL_H + 5) f.y = -5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [playerGender, runSeed]);

  const handleRetry = () => {
    setHits(0);
    setSecondsLeft(SURVIVE_SECONDS);
    setPhase("playing");
    setRunSeed((prev) => prev + 1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="黑夜森林追逐戰"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#060913]/92 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-2xl border border-[#4a628a]/50 bg-[#0d1426] shadow-[0_0_60px_rgba(0,0,0,0.75)]`}
      >
        {/* Top Chase HUD */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#121c33] px-4 py-2.5 text-parchment">
          <div className="flex items-center gap-3">
            <span className="font-(--font-serif-story) text-sm font-bold tracking-wide text-[#ff9b85] sm:text-base">
              逃離黑夜怪物！
            </span>
            <span className="text-xs text-white/75">
              體力：{"♥".repeat(Math.max(0, MAX_HITS - hits))}
              {"♡".repeat(hits)}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
            <span className="text-white/75">距離樹洞</span>
            <span className="rounded bg-white/10 px-2 py-0.5 font-bold text-amber-glow">
              {secondsLeft}s
            </span>
          </div>
        </div>

        {/* Game Canvas */}
        <div
          onPointerDown={() => {
            if (phase === "playing") triggerJump();
          }}
          className="relative aspect-[960/440] w-full cursor-pointer select-none overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            className="block size-full"
          />

          {/* Escaped Overlay */}
          {phase === "escaped" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d1426]/65 text-center backdrop-blur-[2px]">
              <h3 className="font-(--font-serif-story) text-2xl font-bold text-amber-glow drop-shadow sm:text-3xl">
                成功逃回樹洞了！
              </h3>
              <p className="mt-2 text-sm text-parchment/90">
                立刻扣緊木門門栓，正在返回小屋……
              </p>
            </div>
          )}

          {/* Caught Overlay */}
          {phase === "caught" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#140507]/85 p-4 text-center backdrop-blur-xs">
              <img
                src={SCENE_ASSETS.monsterCaught}
                alt="黑暗中的森林怪物"
                draggable={false}
                className="mb-2 h-36 w-auto object-contain drop-shadow-[0_0_24px_rgba(180,20,20,0.65)] sm:h-48"
              />
              <h3 className="blood-text font-(--font-serif-story) text-2xl font-black tracking-wider sm:text-3xl">
                被黑暗追上了……
              </h3>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="cursor-pointer rounded-xl bg-toadstool px-5 py-2 text-sm font-semibold text-parchment shadow transition hover:bg-toadstool/90"
                >
                  再逃一次
                </button>
                <button
                  type="button"
                  onClick={onGiveUp}
                  className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-parchment transition hover:bg-white/20"
                >
                  返回小屋
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Controls / Hints */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#121c33] px-4 py-2 text-xs text-white/75">
          <span>
            空白鍵 / ↑ / 點擊畫面：跳躍　·　↓ / S：蹲下閃避夜鴉
          </span>
          <div className="flex items-center gap-2 sm:hidden">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDucking(true);
              }}
              onPointerUp={() => setDucking(false)}
              onPointerLeave={() => setDucking(false)}
              className="rounded border border-white/25 bg-white/10 px-2.5 py-1 font-semibold text-white"
            >
              蹲下
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerJump();
              }}
              className="rounded border border-amber-glow/50 bg-amber-warm/30 px-2.5 py-1 font-semibold text-amber-glow"
            >
              跳躍
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

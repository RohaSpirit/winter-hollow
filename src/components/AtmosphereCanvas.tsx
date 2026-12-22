import { useEffect, useRef, type MutableRefObject } from "react";
import { ATMOSPHERE_ANCHORS, SCENE_ASSETS } from "@/data/sceneData";
import type {
  BurstEvent,
  DynamicSceneTargets,
  SceneAtmosphere,
  SceneId,
} from "@/types";

interface AtmosphereCanvasProps {
  activeScene: SceneId;
  atmosphere: SceneAtmosphere;
  burst: BurstEvent | null;
  pointerPos: { x: number; y: number } | null;
  isHorrorFlicker?: boolean;
  dynamicTargetsRef?: MutableRefObject<DynamicSceneTargets>;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
  alpha: number;
  inWindow: boolean;
}

interface SteamWisp {
  offsetX: number;
  progress: number;
  speed: number;
  amp: number;
  phase: number;
  size: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: "circle" | "heart";
}

interface ZzzGlyph {
  progress: number;
  speed: number;
  drift: number;
  char: "z" | "Z";
}

interface EmoteGlyph {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: "music" | "heart" | "idea" | "question";
}

function loadSprite(src: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.src = src;
  return img;
}

function createSnowflakes(count: number): Snowflake[] {
  const flakes: Snowflake[] = [];
  for (let i = 0; i < count; i += 1) {
    const inWindow = i < 12;
    flakes.push({
      x: inWindow
        ? ATMOSPHERE_ANCHORS.doorWindow.x + (Math.random() - 0.5) * 7
        : Math.random() * 44,
      y: inWindow
        ? ATMOSPHERE_ANCHORS.doorWindow.y + (Math.random() - 0.5) * 7
        : Math.random() * 100,
      r: inWindow ? 1.0 + Math.random() * 1.4 : 1.2 + Math.random() * 2.6,
      speedY: 0.035 + Math.random() * 0.06,
      driftX: -0.015 + Math.random() * 0.035,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.45,
      inWindow,
    });
  }
  return flakes;
}

export function AtmosphereCanvas({
  activeScene,
  atmosphere,
  burst,
  pointerPos,
  isHorrorFlicker = false,
  dynamicTargetsRef,
}: AtmosphereCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeSceneRef = useRef<SceneId>(activeScene);
  const atmosphereRef = useRef<SceneAtmosphere>(atmosphere);
  const pointerRef = useRef<{ x: number; y: number } | null>(pointerPos);
  const horrorFlickerRef = useRef<boolean>(isHorrorFlicker);
  const dynamicTargetsRefLocal = useRef(dynamicTargetsRef);
  const sparklesRef = useRef<SparkleParticle[]>([]);
  const emotesRef = useRef<EmoteGlyph[]>([]);

  useEffect(() => {
    activeSceneRef.current = activeScene;
  }, [activeScene]);

  useEffect(() => {
    atmosphereRef.current = atmosphere;
  }, [atmosphere]);

  useEffect(() => {
    pointerRef.current = pointerPos;
  }, [pointerPos]);

  useEffect(() => {
    horrorFlickerRef.current = isHorrorFlicker;
  }, [isHorrorFlicker]);

  useEffect(() => {
    dynamicTargetsRefLocal.current = dynamicTargetsRef;
  }, [dynamicTargetsRef]);

  useEffect(() => {
    if (!burst) return;
    const count =
      burst.kind === "find"
        ? 22
        : burst.kind === "combo"
          ? 30
          : burst.kind === "heart"
            ? 14
            : burst.kind === "egg"
              ? 14
              : 6;
    const palette =
      burst.kind === "find"
        ? ["#ffe79a", "#ffb84d", "#fff6d6", "#f4845f"]
        : burst.kind === "combo"
          ? ["#fff7b2", "#ffd24d", "#ff9f43", "#ffffff"]
          : burst.kind === "heart"
            ? ["#ff7b89", "#ffb3c1", "#ffd6e0", "#ffe5ec"]
            : burst.kind === "egg"
              ? ["#fff3cc", "#ffd275", "#b8e1ff", "#f8c8dc"]
              : ["#e8dcc8", "#c8b79f"];

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed =
        burst.kind === "miss"
          ? 0.06 + Math.random() * 0.06
          : burst.kind === "combo"
            ? 0.14 + Math.random() * 0.25
            : 0.1 + Math.random() * 0.22;
      sparklesRef.current.push({
        x: burst.x,
        y: burst.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (burst.kind === "miss" ? 0 : 0.05),
        life: 0,
        maxLife:
          burst.kind === "miss"
            ? 24
            : burst.kind === "heart"
              ? 64 + Math.random() * 20
              : 46 + Math.random() * 24,
        size:
          burst.kind === "miss"
            ? 2.2
            : burst.kind === "heart"
              ? 4.2 + Math.random() * 2.5
              : 2.5 + Math.random() * 3.5,
        color: palette[i % palette.length] ?? "#ffe79a",
        shape: burst.kind === "heart" ? "heart" : "circle",
      });
    }

    if (
      burst.kind === "find" ||
      burst.kind === "combo" ||
      burst.kind === "heart"
    ) {
      const kind: EmoteGlyph["kind"] =
        burst.kind === "heart"
          ? "heart"
          : burst.kind === "combo"
            ? "idea"
            : "music";
      emotesRef.current.push({
        x: 71.5 + (Math.random() - 0.5) * 2.5,
        y: 36.5,
        vy: -0.045,
        life: 0,
        maxLife: 88,
        kind,
      });
    }
  }, [burst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprites = {
      snowman: loadSprite(SCENE_ASSETS.snowman),
      ladybug: loadSprite(SCENE_ASSETS.ladybug),
      music: loadSprite(SCENE_ASSETS.emoteMusic),
      heart: loadSprite(SCENE_ASSETS.emoteHeart),
      idea: loadSprite(SCENE_ASSETS.emoteIdea),
      question: loadSprite(SCENE_ASSETS.emoteQuestion),
    };

    const flakes = createSnowflakes(78);
    const steam: SteamWisp[] = Array.from({ length: 7 }, (_, i) => ({
      offsetX: (Math.random() - 0.5) * 1.1,
      progress: i / 7,
      speed: 0.0038 + Math.random() * 0.002,
      amp: 0.5 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      size: 6 + Math.random() * 6,
    }));
    const zzzs: ZzzGlyph[] = [
      { progress: 0.0, speed: 0.0026, drift: 0.7, char: "z" },
      { progress: 0.34, speed: 0.0026, drift: -0.6, char: "Z" },
      { progress: 0.68, speed: 0.0026, drift: 0.5, char: "z" },
    ];

    const ladybug = {
      active: false,
      scared: false,
      scareTimer: 0,
      cooldown: 160,
      x: 48,
      y: 78,
      targetX: 62,
      targetY: 75,
      angle: 0,
      pauseTimer: 0,
      walkPhase: 0,
    };

    const snowman = {
      phase: "hidden" as "hidden" | "peeking" | "cheering",
      timer: 260,
      peekProgress: 0,
      cheerTimer: 0,
      x: 15.5,
      y: 76.5,
    };

    let rafId = 0;
    let time = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const render = () => {
      time += 0.016;
      const w = canvas.width;
      const h = canvas.height;
      const dpr = w / Math.max(1, canvas.getBoundingClientRect().width || w);
      const atm = atmosphereRef.current;
      const isHollow = activeSceneRef.current === "hollow";
      const isCave = activeSceneRef.current === "cave";

      ctx.clearRect(0, 0, w, h);

      // 1. Time-of-day tint & cozy dusk/deep-night tint when lights are dimmed (hollow interior only)
      if (!isCave && atm.timeOfDay === "dawn") {
        ctx.fillStyle = "rgba(255, 224, 178, 0.11)";
        ctx.fillRect(0, 0, w, h);
      } else if (!isCave && atm.timeOfDay === "dusk") {
        ctx.fillStyle = "rgba(244, 152, 92, 0.14)";
        ctx.fillRect(0, 0, w, h);
      }

      const ptr = pointerRef.current;

      if (isHollow) {
        const allLightsOff =
          !atm.hangingLanternOn && !atm.bedsideLanternOn && !atm.candleLit;
        const litCount =
          (atm.hangingLanternOn ? 1 : 0) +
          (atm.bedsideLanternOn ? 1 : 0) +
          (atm.candleLit ? 0.5 : 0);

        // Slow breathing red/green horror glow during blood-red dialogue
        let horrorLightMult = 1;
        let horrorDarkBoost = 0;
        let horrorGreenMix = 0; // 0 = crimson red, 1 = eerie green
        if (horrorFlickerRef.current) {
          const breath =
            Math.sin(time * 1.65) * 0.72 + Math.sin(time * 0.78 + 0.6) * 0.28;
          const normalized = Math.max(0, Math.min(1, (breath + 1) * 0.5));
          horrorLightMult = 0.48 + normalized * 0.62;
          horrorDarkBoost = (1 - normalized * 0.75) * 0.34;
          horrorGreenMix = (Math.sin(time * 1.15) + 1) * 0.5;
        }

        const duskAlpha = Math.min(
          0.72,
          (allLightsOff ? 0.54 : Math.max(0, (2.5 - litCount) * 0.14)) +
            horrorDarkBoost,
        );
        if (duskAlpha > 0.01) {
          if (horrorFlickerRef.current) {
            // Soft radial vignette centered on the tree hollow interior so edges & snow stay natural
            const hx = w * 0.63;
            const hy = h * 0.52;
            const hr = w * 0.52;
            const darkGrad = ctx.createRadialGradient(hx, hy, w * 0.08, hx, hy, hr);
            darkGrad.addColorStop(0, `rgba(26, 12, 16, ${(duskAlpha * 0.92).toFixed(3)})`);
            darkGrad.addColorStop(0.62, `rgba(22, 10, 14, ${(duskAlpha * 0.65).toFixed(3)})`);
            darkGrad.addColorStop(1, "rgba(18, 8, 12, 0)");
            ctx.fillStyle = darkGrad;
            ctx.fillRect(0, 0, w, h);
          } else {
            ctx.fillStyle = allLightsOff
              ? `rgba(18, 22, 48, ${duskAlpha.toFixed(3)})`
              : `rgba(22, 26, 48, ${duskAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
          }
        }

        // Soft radial red / green alternating glow inside the hollow
        if (horrorFlickerRef.current && horrorLightMult > 0.45) {
          const hx = w * 0.64;
          const hy = h * 0.5;
          const hr = w * 0.44;
          const rVal = Math.round(195 * (1 - horrorGreenMix) + 46 * horrorGreenMix);
          const gVal = Math.round(36 * (1 - horrorGreenMix) + 168 * horrorGreenMix);
          const bVal = Math.round(36 * (1 - horrorGreenMix) + 92 * horrorGreenMix);
          const wash = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
          wash.addColorStop(0, `rgba(${rVal}, ${gVal}, ${bVal}, ${(0.17 * horrorLightMult).toFixed(3)})`);
          wash.addColorStop(0.6, `rgba(${rVal}, ${gVal}, ${bVal}, ${(0.08 * horrorLightMult).toFixed(3)})`);
          wash.addColorStop(1, `rgba(${rVal}, ${gVal}, ${bVal}, 0)`);
          ctx.fillStyle = wash;
          ctx.fillRect(0, 0, w, h);
        }

        // Moonbeam & firefly glow through the round door window in deep-night mode
        if (allLightsOff) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const mx = (ATMOSPHERE_ANCHORS.doorWindow.x / 100) * w;
          const my = (ATMOSPHERE_ANCHORS.doorWindow.y / 100) * h;
          const moonGrad = ctx.createRadialGradient(mx, my, 0, mx, my, w * 0.28);
          moonGrad.addColorStop(0, "rgba(180, 212, 255, 0.32)");
          moonGrad.addColorStop(0.5, "rgba(130, 168, 235, 0.12)");
          moonGrad.addColorStop(1, "rgba(90, 120, 200, 0)");
          ctx.fillStyle = moonGrad;
          ctx.beginPath();
          ctx.arc(mx, my, w * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 2. Warm flickering lantern & candle halos
        ctx.save();
        ctx.globalCompositeOperation = "screen";

      if (atm.hangingLanternOn) {
        const flicker =
          (1 + Math.sin(time * 4.3) * 0.035 + Math.sin(time * 11.1) * 0.018) *
          horrorLightMult;
        const cx = (ATMOSPHERE_ANCHORS.hangingLantern.x / 100) * w;
        const cy = (ATMOSPHERE_ANCHORS.hangingLantern.y / 100) * h;
        const baseR = horrorFlickerRef.current ? 0.31 : 0.21;
        const radius = w * baseR * Math.max(0.35, flicker);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        if (horrorFlickerRef.current) {
          const r0 = Math.round(255 * (1 - horrorGreenMix) + 115 * horrorGreenMix);
          const g0 = Math.round(118 * (1 - horrorGreenMix) + 235 * horrorGreenMix);
          const b0 = Math.round(108 * (1 - horrorGreenMix) + 145 * horrorGreenMix);
          const r1 = Math.round(210 * (1 - horrorGreenMix) + 42 * horrorGreenMix);
          const g1 = Math.round(42 * (1 - horrorGreenMix) + 175 * horrorGreenMix);
          const b1 = Math.round(42 * (1 - horrorGreenMix) + 92 * horrorGreenMix);
          grad.addColorStop(
            0,
            `rgba(${r0}, ${g0}, ${b0}, ${(0.38 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.45,
            `rgba(${r1}, ${g1}, ${b1}, ${(0.18 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        } else {
          grad.addColorStop(
            0,
            `rgba(255, 226, 138, ${(0.34 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.45,
            `rgba(255, 178, 72, ${(0.14 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, "rgba(255, 160, 50, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (atm.bedsideLanternOn) {
        const flicker =
          (1 + Math.sin(time * 5.1 + 1.2) * 0.04 + Math.cos(time * 9.3) * 0.015) *
          horrorLightMult;
        const cx = (ATMOSPHERE_ANCHORS.bedsideLantern.x / 100) * w;
        const cy = (ATMOSPHERE_ANCHORS.bedsideLantern.y / 100) * h;
        const baseR = horrorFlickerRef.current ? 0.23 : 0.14;
        const radius = w * baseR * Math.max(0.35, flicker);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        if (horrorFlickerRef.current) {
          const invMix = 1 - horrorGreenMix;
          const r0 = Math.round(255 * (1 - invMix) + 120 * invMix);
          const g0 = Math.round(124 * (1 - invMix) + 240 * invMix);
          const b0 = Math.round(112 * (1 - invMix) + 150 * invMix);
          const r1 = Math.round(215 * (1 - invMix) + 45 * invMix);
          const g1 = Math.round(45 * (1 - invMix) + 185 * invMix);
          const b1 = Math.round(45 * (1 - invMix) + 96 * invMix);
          grad.addColorStop(
            0,
            `rgba(${r0}, ${g0}, ${b0}, ${(0.4 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.5,
            `rgba(${r1}, ${g1}, ${b1}, ${(0.17 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        } else {
          grad.addColorStop(
            0,
            `rgba(255, 232, 152, ${(0.36 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.5,
            `rgba(255, 182, 80, ${(0.13 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, "rgba(255, 150, 50, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (atm.candleLit) {
        const flicker =
          (1 + Math.sin(time * 8.7 + 0.5) * 0.06 + Math.sin(time * 15.2) * 0.025) *
          horrorLightMult;
        const cx = (ATMOSPHERE_ANCHORS.shelfCandle.x / 100) * w;
        const cy = (ATMOSPHERE_ANCHORS.shelfCandle.y / 100) * h;
        const baseR = horrorFlickerRef.current ? 0.13 : 0.075;
        const radius = w * baseR * Math.max(0.35, flicker);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        if (horrorFlickerRef.current) {
          const r0 = Math.round(255 * (1 - horrorGreenMix) + 125 * horrorGreenMix);
          const g0 = Math.round(130 * (1 - horrorGreenMix) + 245 * horrorGreenMix);
          const b0 = Math.round(120 * (1 - horrorGreenMix) + 155 * horrorGreenMix);
          const r1 = Math.round(215 * (1 - horrorGreenMix) + 42 * horrorGreenMix);
          const g1 = Math.round(42 * (1 - horrorGreenMix) + 185 * horrorGreenMix);
          const b1 = Math.round(42 * (1 - horrorGreenMix) + 95 * horrorGreenMix);
          grad.addColorStop(
            0,
            `rgba(${r0}, ${g0}, ${b0}, ${(0.48 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.5,
            `rgba(${r1}, ${g1}, ${b1}, ${(0.2 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        } else {
          grad.addColorStop(
            0,
            `rgba(255, 240, 175, ${(0.45 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(
            0.5,
            `rgba(255, 176, 66, ${(0.16 * horrorLightMult).toFixed(3)})`,
          );
          grad.addColorStop(1, "rgba(255, 140, 40, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Subtle dark cap over blown-out candle flame
        const cx = (ATMOSPHERE_ANCHORS.shelfCandle.x / 100) * w;
        const cy = (ATMOSPHERE_ANCHORS.shelfCandle.y / 100) * h;
        ctx.globalCompositeOperation = "source-over";
        const dimGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.022);
        dimGrad.addColorStop(0, "rgba(44, 34, 28, 0.72)");
        dimGrad.addColorStop(1, "rgba(44, 34, 28, 0)");
        ctx.fillStyle = dimGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Hot cocoa steam wisps & 4. Sleeping mouse Zzz (tree hollow scene only)
      if (isHollow) {
        ctx.save();
        const steamX = (ATMOSPHERE_ANCHORS.cocoaSteam.x / 100) * w;
        const steamY = (ATMOSPHERE_ANCHORS.cocoaSteam.y / 100) * h;
        for (const s of steam) {
          s.progress = (s.progress + s.speed) % 1;
          const p = s.progress;
          const alpha = Math.sin(p * Math.PI) * 0.34;
          const basePctX =
            ATMOSPHERE_ANCHORS.cocoaSteam.x +
            s.offsetX +
            Math.sin(p * 6 + s.phase) * s.amp;
          const basePctY = ATMOSPHERE_ANCHORS.cocoaSteam.y - p * 7.5;

          let breezePushX = 0;
          if (ptr) {
            const dx = basePctX - ptr.x;
            const dy = basePctY - ptr.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 10 && dist > 0.1) {
              breezePushX = ((dx / dist) * (10 - dist) * 0.22) * (w / 100);
            }
          }

          const x =
            steamX +
            (s.offsetX / 100) * w +
            Math.sin(p * 6 + s.phase) * (s.amp / 100) * w +
            breezePushX;
          const y = steamY - p * (h * 0.075);
          const r = s.size * dpr * (0.65 + p * 0.9);
          const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(255, 250, 240, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, "rgba(255, 250, 240, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 4. Sleeping mouse drifting Zzz
        ctx.save();
        const zBaseX = (ATMOSPHERE_ANCHORS.mouseZzz.x / 100) * w;
        const zBaseY = (ATMOSPHERE_ANCHORS.mouseZzz.y / 100) * h;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const z of zzzs) {
          z.progress = (z.progress + z.speed) % 1;
          const p = z.progress;
          const alpha = Math.sin(p * Math.PI) * 0.72;
          const x = zBaseX + Math.sin(p * 5) * w * 0.008 + z.drift * p * w * 0.015;
          const y = zBaseY - p * h * 0.065;
          const fontSize = Math.round((10 + p * 6) * dpr);
          ctx.font = `italic 600 ${fontSize}px Georgia, serif`;
          ctx.fillStyle = `rgba(255, 248, 232, ${alpha.toFixed(3)})`;
          ctx.shadowColor = "rgba(59, 42, 30, 0.55)";
          ctx.shadowBlur = 4 * dpr;
          ctx.fillText(z.char, x, y);
        }
        ctx.restore();
      }
      } // end if (isHollow) for interior lights, steam & Zzz

      // 5. Outdoor snow + door window snow + cave ceiling-opening snow
      const speedMult =
        atm.snowMode === "blizzard"
          ? 2.2
          : atm.snowMode === "calm"
            ? 0.45
            : 1.0;
      const activeCount =
        atm.snowMode === "blizzard"
          ? flakes.length
          : atm.snowMode === "calm"
            ? 24
            : 54;

      const winX = (ATMOSPHERE_ANCHORS.doorWindow.x / 100) * w;
      const winY = (ATMOSPHERE_ANCHORS.doorWindow.y / 100) * h;
      const winR = (ATMOSPHERE_ANCHORS.doorWindow.r / 100) * w;

      ctx.save();
      for (let i = 0; i < activeCount; i += 1) {
        const f = flakes[i];
        if (!f) continue;

        f.y += f.speedY * speedMult;
        f.x +=
          (f.driftX +
            Math.sin(time * 1.4 + f.phase) * 0.02 +
            (atm.snowMode === "blizzard" ? 0.045 : 0)) *
          speedMult;

        if (ptr && !f.inWindow) {
          const dx = f.x - ptr.x;
          const dy = f.y - ptr.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 8 && dist > 0.1) {
            f.x += (dx / dist) * 0.14;
            f.y += (dy / dist) * 0.08;
          }
        }

        if (f.inWindow) {
          if (!isHollow) continue;
          const minY = ATMOSPHERE_ANCHORS.doorWindow.y - 4.5;
          const maxY = ATMOSPHERE_ANCHORS.doorWindow.y + 4.5;
          const minX = ATMOSPHERE_ANCHORS.doorWindow.x - 4.5;
          const maxX = ATMOSPHERE_ANCHORS.doorWindow.x + 4.5;
          if (f.y > maxY) {
            f.y = minY;
            f.x = minX + Math.random() * 9;
          }
          if (f.x > maxX) f.x = minX;
          if (f.x < minX) f.x = maxX;

          const px = (f.x / 100) * w;
          const py = (f.y / 100) * h;
          const dist = Math.hypot(px - winX, py - winY);
          if (dist < winR) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(f.alpha * 0.85).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, f.r * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (isCave) {
          // Cave: snow drifts down from the top-center ceiling opening
          const halfSpan = 11 + (Math.max(0, f.y) / 72) * 7;
          if (f.y > 72 || f.y < 2 || Math.abs(f.x - 50) > halfSpan) {
            f.y = 2 + Math.random() * 10;
            f.x = 40 + Math.random() * 20;
          }
          const topFade = Math.min(1, Math.max(0, (f.y - 2) / 6));
          const bottomFade = Math.min(1, Math.max(0, (72 - f.y) / 16));
          const sideFade = Math.min(1, Math.max(0, (halfSpan - Math.abs(f.x - 50)) / 4));
          const fade = topFade * bottomFade * sideFade;
          if (fade > 0.02) {
            const px = (f.x / 100) * w;
            const py = (f.y / 100) * h;
            ctx.fillStyle = `rgba(235, 246, 255, ${(f.alpha * 0.82 * fade).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, f.r * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (isHollow) {
          if (f.y > 98) {
            f.y = 2;
            f.x = Math.random() * 40;
          }
          if (f.x > 44) f.x = 1;
          if (f.x < 0) f.x = 42;

          // Fade snow gently as it nears the warm tree-hollow interior boundary
          const maxSnowX = f.y < 25 ? 42 : f.y < 55 ? 29 : 31;
          if (f.x < maxSnowX) {
            const edgeFade = Math.min(1, (maxSnowX - f.x) / 6);
            const px = (f.x / 100) * w;
            const py = (f.y / 100) * h;
            ctx.fillStyle = `rgba(255, 255, 255, ${(f.alpha * edgeFade).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, f.r * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Outdoor scenes: snow drifts across the full stage width
          if (f.y > 98) {
            f.y = 2;
            f.x = Math.random() * 100;
          }
          if (f.x > 100) f.x = 0;
          if (f.x < 0) f.x = 100;

          const px = (f.x / 100) * w;
          const py = (f.y / 100) * h;
          ctx.fillStyle = `rgba(255, 255, 255, ${(f.alpha * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, f.r * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 5b. Outdoor peeking mysterious snowman (only in first scene: hollow)
      if (activeSceneRef.current !== "hollow") {
        snowman.phase = "hidden";
        snowman.peekProgress = 0;
        if (dynamicTargetsRefLocal.current?.current) {
          dynamicTargetsRefLocal.current.current.snowman = null;
        }
      } else {
        if (snowman.phase === "hidden") {
          snowman.timer -= 1;
          snowman.peekProgress = Math.max(0, snowman.peekProgress - 0.04);
          if (snowman.timer <= 0) {
            snowman.phase = "peeking";
            snowman.timer = 480;
          }
        } else if (snowman.phase === "peeking") {
          snowman.peekProgress = Math.min(1, snowman.peekProgress + 0.04);
          snowman.timer -= 1;
          if (snowman.timer <= 0) {
            snowman.phase = "hidden";
            snowman.timer = 900 + Math.floor(Math.random() * 400);
          }
        } else if (snowman.phase === "cheering") {
          snowman.peekProgress = 1;
          snowman.cheerTimer -= 1;
          if (snowman.cheerTimer <= 0) {
            snowman.phase = "peeking";
            snowman.timer = 320;
          }
        }
      }

      if (activeSceneRef.current === "hollow" && snowman.peekProgress > 0.02) {
        const sx = (snowman.x / 100) * w;
        const jumpOffset =
          snowman.phase === "cheering"
            ? Math.abs(Math.sin(time * 12)) * h * 0.025
            : 0;
        const emergeOffset = (1 - snowman.peekProgress) * h * 0.08;
        const sy = (snowman.y / 100) * h + emergeOffset - jumpOffset;
        const sway = Math.sin(time * 2.2) * 0.05;

        ctx.save();
        ctx.globalAlpha = Math.min(1, snowman.peekProgress * 1.15);
        ctx.translate(sx, sy);
        ctx.rotate(sway);

        const img = sprites.snowman;
        if (img && img.complete && img.naturalWidth > 0) {
          const targetH = h * 0.165;
          const targetW = targetH * (img.naturalWidth / img.naturalHeight);
          ctx.shadowColor = "rgba(45, 62, 82, 0.28)";
          ctx.shadowBlur = 8 * dpr;
          ctx.drawImage(
            img,
            -targetW / 2,
            -targetH / 2,
            targetW,
            targetH,
          );
        }

        ctx.restore();
      }

      // 5c. Wandering wooden-floor ladybug (only in first scene: hollow)
      if (activeSceneRef.current !== "hollow") {
        ladybug.active = false;
        ladybug.scared = false;
        if (dynamicTargetsRefLocal.current?.current) {
          dynamicTargetsRefLocal.current.current.ladybug = null;
        }
      } else if (!ladybug.active) {
        ladybug.cooldown -= 1;
        if (ladybug.cooldown <= 0) {
          ladybug.active = true;
          ladybug.scared = false;
          ladybug.x = 42 + Math.random() * 8;
          ladybug.y = 75 + Math.random() * 8;
          ladybug.targetX = 56 + Math.random() * 12;
          ladybug.targetY = 72 + Math.random() * 10;
          ladybug.pauseTimer = 0;
        }
      } else if (ladybug.scared) {
        ladybug.scareTimer += 1;
        ladybug.y -= 0.24;
        ladybug.x += Math.sin(ladybug.scareTimer * 0.5) * 0.18;
        if (ladybug.scareTimer > 36) {
          ladybug.active = false;
          ladybug.scared = false;
          ladybug.cooldown = 850 + Math.floor(Math.random() * 450);
        }
      } else {
        if (ladybug.pauseTimer > 0) {
          ladybug.pauseTimer -= 1;
        } else {
          const dx = ladybug.targetX - ladybug.x;
          const dy = ladybug.targetY - ladybug.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.8) {
            if (Math.random() < 0.35) {
              ladybug.active = false;
              ladybug.cooldown = 800 + Math.floor(Math.random() * 450);
            } else {
              ladybug.targetX = 43 + Math.random() * 24;
              ladybug.targetY = 72 + Math.random() * 13;
              ladybug.pauseTimer = 40 + Math.floor(Math.random() * 60);
            }
          } else {
            const step = 0.042;
            ladybug.x += (dx / dist) * step;
            ladybug.y += (dy / dist) * step;
            ladybug.angle = Math.atan2(dy, dx);
            ladybug.walkPhase += 0.35;
          }
        }
      }

      if (activeSceneRef.current === "hollow" && ladybug.active) {
        const lx = (ladybug.x / 100) * w;
        const ly = (ladybug.y / 100) * h;
        const alpha = ladybug.scared ? Math.max(0, 1 - ladybug.scareTimer / 36) : 1;
        const facingRight = Math.cos(ladybug.angle) > 0;
        const bob = ladybug.pauseTimer > 0 ? 0 : Math.sin(ladybug.walkPhase) * 1.4 * dpr;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(lx, ly + bob);
        if (facingRight) {
          ctx.scale(-1, 1);
        }

        const img = sprites.ladybug;
        if (img && img.complete && img.naturalWidth > 0) {
          const targetW = Math.max(22, w * 0.025);
          const targetH = targetW * (img.naturalHeight / img.naturalWidth);
          ctx.shadowColor = "rgba(44, 28, 18, 0.28)";
          ctx.shadowBlur = 4 * dpr;
          ctx.drawImage(
            img,
            -targetW / 2,
            -targetH / 2,
            targetW,
            targetH,
          );
        }

        ctx.restore();
      }

      if (dynamicTargetsRefLocal.current) {
        dynamicTargetsRefLocal.current.current = {
          ladybug:
            activeSceneRef.current === "hollow" && ladybug.active && !ladybug.scared
            ? {
                x: ladybug.x,
                y: ladybug.y,
                visible: true,
                scare: () => {
                  ladybug.scared = true;
                  ladybug.scareTimer = 0;
                },
              }
            : null,
          snowman: snowman.peekProgress > 0.35
            ? {
                x: snowman.x,
                y: snowman.y,
                visible: true,
                cheer: () => {
                  snowman.phase = "cheering";
                  snowman.cheerTimer = 40;
                },
              }
            : null,
        };
      }

      // 6. Sparkle burst particles
      const particles = sparklesRef.current;
      if (particles.length > 0) {
        ctx.save();
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const p = particles[i];
          if (!p) continue;
          p.life += 1;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.004;
          const alpha = 1 - p.life / p.maxLife;
          const px = (p.x / 100) * w;
          const py = (p.y / 100) * h;
          const sz = p.size * dpr * (0.4 + alpha * 0.8);

          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          if (p.shape === "heart") {
            ctx.save();
            ctx.translate(px, py);
            const hs = sz * 0.65;
            ctx.beginPath();
            ctx.moveTo(0, hs * 0.6);
            ctx.bezierCurveTo(-hs * 1.3, -hs * 0.2, -hs * 0.7, -hs * 1.4, 0, -hs * 0.5);
            ctx.bezierCurveTo(hs * 0.7, -hs * 1.4, hs * 1.3, -hs * 0.2, 0, hs * 0.6);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(px, py, sz, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 7. Floating watercolor emote bubbles
      const emotes = emotesRef.current;
      if (emotes.length > 0) {
        ctx.save();
        for (let i = emotes.length - 1; i >= 0; i -= 1) {
          const e = emotes[i];
          if (!e) continue;
          e.life += 1;
          if (e.life >= e.maxLife) {
            emotes.splice(i, 1);
            continue;
          }
          e.y += e.vy;
          const progress = e.life / e.maxLife;
          const alpha =
            progress < 0.18 ? progress / 0.18 : 1 - (progress - 0.18) / 0.82;
          const popScale =
            progress < 0.18 ? 0.7 + (progress / 0.18) * 0.35 : 1.05;
          const px = ((e.x + Math.sin(progress * Math.PI * 2) * 0.6) / 100) * w;
          const py = (e.y / 100) * h;

          const img = sprites[e.kind];
          if (img && img.complete && img.naturalWidth > 0) {
            const targetW = w * 0.056 * popScale;
            const targetH = targetW * (img.naturalHeight / img.naturalWidth);
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.shadowColor = "rgba(59, 42, 30, 0.25)";
            ctx.shadowBlur = 5 * dpr;
            ctx.drawImage(
              img,
              px - targetW / 2,
              py - targetH / 2,
              targetW,
              targetH,
            );
          }
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 size-full"
      aria-hidden="true"
    />
  );
}

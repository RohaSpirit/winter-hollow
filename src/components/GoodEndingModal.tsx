import { useEffect, useRef, useState } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { STORY_ENDING_MODAL_CLASS } from "@/lib/modalLayout";

interface GoodEndingModalProps {
  loopCount: number;
  elapsedSeconds: number;
  onRestart: () => void;
}

interface SporeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  kind: "spore" | "petal" | "spark";
  hue: string;
}

export function GoodEndingModal({
  loopCount,
  elapsedSeconds,
  onRestart,
}: GoodEndingModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [entered, setEntered] = useState(false);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;

  useEffect(() => {
    audioEngine.playEggSound("lullaby");
    const timer = window.setTimeout(() => setEntered(true), 60);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const palette = ["#ffe699", "#ffd166", "#f5b041", "#ffdfb3", "#b8e994"];
    const particles: SporeParticle[] = Array.from({ length: 95 }, (_, idx) => {
      const kind: SporeParticle["kind"] =
        idx % 5 === 0 ? "petal" : idx % 3 === 0 ? "spark" : "spore";
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.35) * 28,
        vy: kind === "petal" ? 16 + Math.random() * 22 : -(18 + Math.random() * 34),
        size:
          kind === "petal"
            ? 3.5 + Math.random() * 4.5
            : kind === "spark"
              ? 1.8 + Math.random() * 2.4
              : 2.5 + Math.random() * 5,
        alpha: 0.35 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        kind,
        hue: palette[idx % palette.length] ?? "#ffd166",
      };
    });

    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);

      // Soft warm diagonal sunbeams
      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        const beamX = width * (0.2 + i * 0.22) + Math.sin(t * 0.4 + i) * 25;
        const grad = ctx.createLinearGradient(beamX, 0, beamX + 160, height);
        const beamAlpha = 0.045 + Math.sin(t * 0.7 + i * 1.3) * 0.02;
        grad.addColorStop(0, `rgba(255, 224, 150, ${beamAlpha * 1.8})`);
        grad.addColorStop(1, "rgba(255, 224, 150, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(beamX - 70, 0);
        ctx.lineTo(beamX + 110, 0);
        ctx.lineTo(beamX + 340, height);
        ctx.lineTo(beamX + 60, height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Rising golden spores & drifting spring petals
      for (const p of particles) {
        p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 14) * dt;
        p.y += p.vy * dt;

        if (p.vy < 0 && p.y < -20) {
          p.y = height + 20;
          p.x = Math.random() * width;
        } else if (p.vy > 0 && p.y > height + 20) {
          p.y = -20;
          p.x = Math.random() * width;
        }
        if (p.x > width + 30) p.x = -30;
        if (p.x < -30) p.x = width + 30;

        const pulse = 0.65 + 0.35 * Math.sin(t * 2.5 + p.phase);
        const alpha = p.alpha * pulse;

        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === "petal") {
          ctx.translate(p.x, p.y);
          ctx.rotate(t * 1.2 + p.phase);
          ctx.fillStyle = p.hue;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const glow = ctx.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            p.size * 3.2,
          );
          glow.addColorStop(0, p.hue);
          glow.addColorStop(0.45, "rgba(255, 215, 120, 0.45)");
          glow.addColorStop(1, "rgba(255, 215, 120, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="good-ending-title"
      className="fixed inset-0 z-[72] flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#3d2916] via-[#281b10] to-[#170f09] p-4"
    >
      {/* Full-bleed warm spring cave / forest backdrop */}
      <img
        src={SCENE_ASSETS.caveShattered}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`pointer-events-none absolute inset-0 size-full object-cover transition-all duration-[2000ms] ${
          entered ? "scale-105 opacity-30 sepia-[0.2]" : "scale-100 opacity-0"
        }`}
      />

      {/* Warm golden sunrise glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(255,214,122,0.38),rgba(212,131,36,0.12)_48%,rgba(18,11,6,0.72)_100%)]"
      />

      {/* Full-screen Canvas Particles & Sunbeams */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 size-full"
      />

      {/* Foreground Content */}
      <div
        className={`relative z-20 flex ${STORY_ENDING_MODAL_CLASS} flex-col items-center text-center text-parchment transition-all duration-1000 ${
          entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <span className="inline-block rounded-full border border-amber-glow/60 bg-amber-glow/20 px-4 py-1 text-xs font-semibold tracking-widest text-amber-glow shadow-[0_0_20px_rgba(245,192,101,0.35)]">
          GOOD ENDING · 笑著消散的冬日
        </span>

        {/* Animated Farewell Elf with Golden Halo */}
        <div className="relative mt-5 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute size-72 animate-pulse rounded-full bg-[radial-gradient(circle,rgba(255,220,130,0.55)_0%,rgba(245,192,101,0.18)_50%,transparent_72%)] blur-md sm:size-96"
          />
          <img
            src={SCENE_ASSETS.bossFarewell}
            alt="笑著化作光點消散的馬許"
            draggable={false}
            className="relative h-64 w-auto rounded-2xl bg-[#fff7e6]/92 object-contain p-2 shadow-[0_0_55px_rgba(255,215,120,0.6)] sm:h-80"
          />
        </div>

        <h2
          id="good-ending-title"
          className="mt-5 font-(--font-serif-story) text-2xl font-bold text-[#ffe5a3] drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] sm:text-4xl"
        >
          「謝謝你陪我到最後……冬天結束了。」
        </h2>

        <p className="mt-3 max-w-2xl font-(--font-serif-story) text-sm leading-relaxed text-parchment/95 drop-shadow sm:text-base">
          懷錶上的積雪化作暖水滴落，馬許終於鬆開困住眾人的執念，露出了最初那抹溫柔的微笑。
          他提著暖黃提燈，選擇親自成為那些因自己而死的旅人亡魂的引路人，陪伴他們踏上前往地獄的路完成最後的贖罪；而他身旁早已透明的弟弟「馬羅」，也終於在微光中安息。
        </p>
        <p className="mt-2 max-w-2xl font-(--font-serif-story) text-sm leading-relaxed text-[#ffe6b3]/85 drop-shadow sm:text-base">
          錯誤時刻啟動的輪迴至此終結，馬許馬羅兄弟迎來最後的結局。你轉身走出不再下雪的森林，背負著兄弟倆最後的祝福，迎向下一個真正到來的春天。
        </p>

        <div className="mt-5 rounded-full border border-amber-glow/35 bg-[#24160b]/70 px-5 py-2 text-xs text-[#ffe5a3]/90 backdrop-blur-xs">
          第 {loopCount} 輪破關 · 耗時 {mins > 0 ? `${mins} 分 ` : ""}
          {secs} 秒 · 冬季正式終結
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffdf94] px-7 py-3 text-sm font-bold text-bark shadow-[0_0_30px_rgba(245,192,101,0.5)] transition hover:scale-105"
          >
            開啟新的故事（再玩一次）
          </button>
        </div>
      </div>
    </div>
  );
}

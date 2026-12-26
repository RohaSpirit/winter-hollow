import { useEffect, useRef, useState } from "react";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";

interface FinalQuoteInterludeModalProps {
  onContinue: () => void;
}

interface Firefly {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  twinkleSpeed: number;
  isBlue: boolean;
}

export function FinalQuoteInterludeModal({
  onContinue,
}: FinalQuoteInterludeModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canContinue, setCanContinue] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setCanContinue(true), 1000);
    return () => window.clearTimeout(timer);
  }, []);

  const handleContinue = () => {
    if (!canContinue) return;
    onContinue();
  };

  useCutsceneKeys({ enabled: canContinue, onNext: handleContinue });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener("resize", resize);

    const fireflies: Firefly[] = Array.from({ length: 42 }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      r: 2.2 + Math.random() * 4.2,
      vx: (Math.random() - 0.5) * 0.00045,
      vy: -0.00018 - Math.random() * 0.00038,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.2 + Math.random() * 2.1,
      isBlue: idx % 5 === 0,
    }));

    let rafId = 0;
    let time = 0;

    const render = () => {
      time += 0.016;
      const w = canvas.width;
      const h = canvas.height;
      const dpr = w / Math.max(1, window.innerWidth);

      ctx.clearRect(0, 0, w, h);

      for (const f of fireflies) {
        f.x += f.vx + Math.sin(time * 0.9 + f.phase) * 0.00022;
        f.y += f.vy + Math.cos(time * 0.7 + f.phase) * 0.00012;
        if (f.y < -0.04) f.y = 1.04;
        if (f.x < -0.04) f.x = 1.04;
        if (f.x > 1.04) f.x = -0.04;

        const px = f.x * w;
        const py = f.y * h;
        const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * f.twinkleSpeed + f.phase));
        const glowR = f.r * dpr * (2.6 + pulse * 1.4);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, glowR);
        if (f.isBlue) {
          grad.addColorStop(0, `rgba(224, 242, 254, ${(0.9 * pulse).toFixed(3)})`);
          grad.addColorStop(0.32, `rgba(125, 211, 252, ${(0.45 * pulse).toFixed(3)})`);
          grad.addColorStop(1, "rgba(56, 189, 248, 0)");
        } else {
          grad.addColorStop(0, `rgba(255, 248, 214, ${(0.92 * pulse).toFixed(3)})`);
          grad.addColorStop(0.32, `rgba(245, 192, 101, ${(0.48 * pulse).toFixed(3)})`);
          grad.addColorStop(1, "rgba(245, 158, 11, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="結局序言"
      onClick={handleContinue}
      className={`animate-fade-in-story fixed inset-0 z-[72] flex items-center justify-center overflow-hidden bg-black p-6 text-center select-none sm:p-10 ${
        canContinue ? "cursor-pointer" : "cursor-default"
      }`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      />
      <p className="relative z-10 max-w-3xl font-(--font-serif-story) text-lg leading-loose tracking-wider text-parchment/95 drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)] sm:text-2xl sm:leading-loose">
        有些人，有些事，無論你如何努力都無法改變，但你可以選擇不留在風雪中，成為一個怪物，而是走向下一個四季。
      </p>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { audioEngine } from "../lib/audio";

interface DoorStruggleOverlayProps {
  initialProgress?: number;
  onClosed: () => void;
  onFailed: () => void;
}

const DEFAULT_INITIAL_PROGRESS = 36;
const CLICK_BOOST = 5.4;
const MONSTER_BASE_PUSH_PER_SEC = 25;
const MONSTER_PANIC_EXTRA_PUSH = 8;
const MONSTER_SURGE_EXTRA_PUSH = 14;
const SURGE_CYCLE_SECONDS = 2.3;
const SURGE_DURATION_SECONDS = 0.95;
const GRACE_SECONDS = 0.45;
const MAX_DURATION_SECONDS = 10.5;

export function DoorStruggleOverlay({
  initialProgress = DEFAULT_INITIAL_PROGRESS,
  onClosed,
  onFailed,
}: DoorStruggleOverlayProps) {
  const [progress, setProgress] = useState(initialProgress);
  const [secondsLeft, setSecondsLeft] = useState(MAX_DURATION_SECONDS);
  const [outcome, setOutcome] = useState<"struggling" | "closed" | "failed">(
    "struggling",
  );
  const [clickPulse, setClickPulse] = useState(0);
  const [isSurging, setIsSurging] = useState(false);

  const progressRef = useRef(initialProgress);
  const elapsedRef = useRef(0);
  const settledRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const onClosedRef = useRef(onClosed);
  const onFailedRef = useRef(onFailed);

  useEffect(() => {
    onClosedRef.current = onClosed;
    onFailedRef.current = onFailed;
  }, [onClosed, onFailed]);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
    };
  }, []);

  const finishWith = useCallback((result: "closed" | "failed") => {
    if (settledRef.current) return;
    settledRef.current = true;
    setOutcome(result);

    if (result === "closed") {
      audioEngine.playDoorSlam();
      finishTimerRef.current = window.setTimeout(() => {
        onClosedRef.current();
      }, 850);
    } else {
      audioEngine.playStumble();
      finishTimerRef.current = window.setTimeout(() => {
        onFailedRef.current();
      }, 750);
    }
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (settledRef.current) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      elapsedRef.current += dt;
      const remaining = Math.max(0, MAX_DURATION_SECONDS - elapsedRef.current);

      let surgingNow = false;
      if (elapsedRef.current > GRACE_SECONDS) {
        const activeElapsed = elapsedRef.current - GRACE_SECONDS;
        const cyclePos = activeElapsed % SURGE_CYCLE_SECONDS;
        surgingNow =
          activeElapsed >= 1.2 &&
          cyclePos >= SURGE_CYCLE_SECONDS - SURGE_DURATION_SECONDS;

        const panicPush =
          progressRef.current >= 72 ? MONSTER_PANIC_EXTRA_PUSH : 0;
        const surgePush = surgingNow ? MONSTER_SURGE_EXTRA_PUSH : 0;
        const totalPush = MONSTER_BASE_PUSH_PER_SEC + panicPush + surgePush;

        progressRef.current = Math.max(
          0,
          progressRef.current - totalPush * dt,
        );
      }

      setIsSurging(surgingNow);
      setProgress(progressRef.current);
      setSecondsLeft(remaining);

      if (progressRef.current <= 0 || remaining <= 0) {
        progressRef.current = 0;
        setProgress(0);
        finishWith("failed");
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [finishWith]);

  const triggerPush = useCallback(() => {
    if (settledRef.current) return;
    audioEngine.playDoorPush();
    setClickPulse((prev) => prev + 1);

    const next = Math.min(100, progressRef.current + CLICK_BOOST);
    progressRef.current = next;
    setProgress(next);

    if (next >= 100) {
      finishWith("closed");
    }
  }, [finishWith]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === " " && !event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        triggerPush();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerPush]);

  const handlePushClick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (settledRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.stopPropagation();
    triggerPush();
  };

  const dangerIntensity = Math.max(0, 1 - progress / 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="關門角力事件：連點滑鼠抵住木門"
      onPointerDown={handlePushClick}
      className="fixed inset-0 z-[58] flex cursor-pointer select-none flex-col items-center justify-between bg-[#0b0406]/45 p-4 backdrop-blur-[1px] sm:p-8"
      style={{
        boxShadow: `inset 0 0 ${70 + dangerIntensity * 70}px rgba(150, 18, 18, ${0.35 + dangerIntensity * 0.45})`,
      }}
    >
      {/* Top Tension HUD */}
      <div
        className={`pointer-events-none mt-10 flex w-full max-w-md flex-col items-center gap-2 rounded-2xl border px-5 py-3.5 text-center shadow-[0_12px_36px_rgba(0,0,0,0.65)] transition-colors sm:mt-14 ${
          isSurging
            ? "border-[#ff5252] bg-[#2a090d]/92"
            : "border-[#d45d48]/55 bg-[#160a0d]/88"
        }`}
      >
        <div className="flex w-full items-center justify-between text-xs font-semibold">
          <span className={isSurging ? "animate-pulse text-[#ff6b6b]" : "text-[#ff9b85]"}>
            {isSurging
              ? "⚠ 怪物猛力撞門！快撐住！"
              : progress >= 75
                ? "快扣上門栓了！再加把勁！"
                : progress <= 25
                  ? "門快被撞開了！快連點！"
                  : "雙方正在死命拉鋸！"}
          </span>
          <span className="font-mono text-amber-glow">
            {secondsLeft.toFixed(1)}s
          </span>
        </div>

        {/* Tug-of-war Progress Bar */}
        <div className="relative h-4 w-full overflow-hidden rounded-full border border-white/15 bg-[#2a1115]">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${progress}%`,
              background:
                progress >= 70
                  ? "linear-gradient(90deg, #d48324, #f5c065)"
                  : "linear-gradient(90deg, #9e1b1b, #d45d48)",
            }}
          />
          <div
            className="absolute top-0 bottom-0 w-1 -translate-x-1/2 bg-white shadow-[0_0_8px_#fff]"
            style={{ left: `${progress}%` }}
          />
        </div>

        <div className="flex w-full items-center justify-between text-[11px] text-parchment/75">
          <span>門被撞開</span>
          <span className="font-semibold text-parchment">
            關門進度 {Math.round(progress)}%
          </span>
          <span>扣上門栓</span>
        </div>
      </div>

      {/* Center Action Prompt */}
      <div className="pointer-events-none flex flex-col items-center justify-center">
        {outcome === "struggling" && (
          <div
            key={clickPulse}
            className="flex flex-col items-center gap-2 rounded-2xl border-2 border-amber-glow/75 bg-[#1b0c0e]/85 px-6 py-4 text-center shadow-[0_0_32px_rgba(245,192,101,0.35)] transition-transform active:scale-95"
            style={{
              transform: clickPulse > 0 ? "scale(1.04)" : "scale(1)",
            }}
          >
            <span className="font-(--font-serif-story) text-xl font-bold tracking-wider text-amber-glow sm:text-2xl">
              連點滑鼠關門！
            </span>
            <span className="text-xs text-parchment/85 sm:text-sm">
              快速連點畫面任意處或空白鍵，與門外的怪物角力
            </span>
          </div>
        )}

        {outcome === "closed" && (
          <div className="rounded-2xl border-2 border-pine bg-[#142419]/92 px-7 py-4 text-center shadow-[0_0_36px_rgba(74,107,82,0.7)]">
            <p className="font-(--font-serif-story) text-2xl font-bold text-amber-glow sm:text-3xl">
              砰！成功關上木門！
            </p>
            <p className="mt-1 text-sm text-parchment/90">
              門栓已經緊緊扣住……
            </p>
          </div>
        )}

        {outcome === "failed" && (
          <div className="rounded-2xl border-2 border-[#b91c1c] bg-[#1c0608]/92 px-7 py-4 text-center shadow-[0_0_36px_rgba(185,28,28,0.7)]">
            <p className="blood-text font-(--font-serif-story) text-2xl font-black tracking-wider sm:text-3xl">
              撐不住了——門被撞開！
            </p>
            <p className="mt-1 text-sm text-parchment/85">
              快逃進夜色森林！
            </p>
          </div>
        )}
      </div>

      {/* Bottom spacer for visual balance */}
      <div className="pointer-events-none pb-6 text-xs text-parchment/60">
        {outcome === "struggling"
          ? "成功關上木門即可避開追逐戰"
          : ""}
      </div>
    </div>
  );
}

import { useEffect, useRef } from "react";

interface UseCutsceneKeysOptions {
  enabled?: boolean;
  onNext: () => void;
  onPrev?: () => void;
}

/**
 * Enables Space/Enter/ArrowRight to advance dialogue and ArrowLeft/Backspace
 * to return to the previous line in story cutscenes.
 */
export function useCutsceneKeys({
  enabled = true,
  onNext,
  onPrev,
}: UseCutsceneKeysOptions) {
  const onNextRef = useRef(onNext);
  const onPrevRef = useRef(onPrev);

  useEffect(() => {
    onNextRef.current = onNext;
    onPrevRef.current = onPrev;
  }, [onNext, onPrev]);

  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === " " || e.code === "Space" || e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        onNextRef.current();
      } else if (
        (e.key === "ArrowLeft" || e.key === "Backspace") &&
        onPrevRef.current
      ) {
        e.preventDefault();
        e.stopPropagation();
        onPrevRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}

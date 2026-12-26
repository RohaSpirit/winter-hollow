import { VolumeOffIcon, VolumeOnIcon } from "@/components/Icons";

interface CompactVolumeBarProps {
  muted: boolean;
  bgmVolume: number;
  onToggleMute: () => void;
  onChangeBgmVolume: (next: number) => void;
  className?: string;
}

/**
 * Compact dark storybook pill with mute toggle + direct music volume slider.
 * Used on TitleScreen, CharacterSelectScreen, and intro/cutscene overlays.
 */
export function CompactVolumeBar({
  muted,
  bgmVolume,
  onToggleMute,
  onChangeBgmVolume,
  className = "",
}: CompactVolumeBarProps) {
  const effectivePct = muted ? 0 : Math.round(bgmVolume * 100);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-2 rounded-full border border-parchment/25 bg-bark/82 px-3 py-1.5 text-xs font-semibold text-parchment shadow-md backdrop-blur-sm ${className}`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? "開啟聲音" : "靜音"}
        title={muted ? "取消靜音（快捷鍵 M）" : "靜音（快捷鍵 M）"}
        className="inline-flex cursor-pointer items-center gap-1 text-parchment transition hover:text-amber-glow"
      >
        {muted || effectivePct === 0 ? (
          <VolumeOffIcon className="h-4 w-4 text-parchment/70" />
        ) : (
          <VolumeOnIcon className="h-4 w-4 text-amber-glow" />
        )}
        <span className="hidden sm:inline">音樂</span>
      </button>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={effectivePct}
        aria-label="音樂音量"
        onChange={(e) => onChangeBgmVolume(Number(e.target.value) / 100)}
        className="h-1.5 w-20 cursor-pointer accent-[#f5c065] sm:w-24"
      />

      <span className="w-8 text-right font-mono text-[11px] tabular-nums text-parchment/85">
        {effectivePct}%
      </span>
    </div>
  );
}

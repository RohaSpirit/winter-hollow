import { CompactVolumeBar } from "@/components/AudioControl";
import { SparkleIcon } from "@/components/Icons";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";

interface TitleScreenProps {
  muted: boolean;
  bgmVolume: number;
  hasSavedRun?: boolean;
  onToggleMute: () => void;
  onChangeBgmVolume: (next: number) => void;
  onResumeRun?: () => void;
  onStartNewJourney: () => void;
}

export function TitleScreen({
  muted,
  bgmVolume,
  hasSavedRun = false,
  onToggleMute,
  onChangeBgmVolume,
  onResumeRun,
  onStartNewJourney,
}: TitleScreenProps) {

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#2b2018] px-3 py-5 sm:px-6">
      {/* Soft ambient warm vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(245,192,101,0.16),rgba(25,18,14,0.88))]"
      />
      <SnowfallOverlay flakeCount={65} className="z-20" />

      {/* Sound & volume control */}
      <CompactVolumeBar
        muted={muted}
        bgmVolume={bgmVolume}
        onToggleMute={onToggleMute}
        onChangeBgmVolume={onChangeBgmVolume}
        className="absolute top-4 right-4 z-20"
      />

      {/* Storybook Notebook Stage */}
      <div className="relative z-10 w-full max-w-[min(96vw,calc((100dvh-6rem)*4/3))] overflow-hidden rounded-3xl border border-amber-glow/25 bg-bark shadow-[0_28px_70px_rgba(0,0,0,0.65)]">
        <div className="relative aspect-[4/3] w-full">
          <img
            src={SCENE_ASSETS.openingNotebook}
            alt="攤開的冬日旅人筆記本與煤油提燈"
            className="h-full w-full select-none object-cover"
            draggable={false}
          />

          {/* Desktop & Tablet: Text laid directly on the two open notebook pages */}
          <div className="hidden sm:block">
            {/* Left Page: Title & Warm Intro */}
            <div className="animate-fade-in-story absolute top-[28%] left-[16.5%] flex h-[56%] w-[29.5%] flex-col justify-between p-4 text-center md:p-6">
              <div>
                <div className="inline-flex items-center gap-1 rounded-full border border-amber-warm/30 bg-amber-glow/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-bark-soft">
                  <SparkleIcon className="h-3 w-3 text-amber-warm" />
                  <span>手繪冬日童話繪本</span>
                </div>
                <h1 className="mt-3 font-serif-story text-3xl font-bold tracking-widest text-bark md:text-4xl lg:text-5xl">
                  冬日樹洞
                </h1>
                <p className="mt-1 font-serif-story text-xs tracking-[0.26em] text-bark-soft uppercase md:text-sm">
                  Winter Hollow
                </p>
              </div>

              <p className="font-serif-story text-xs leading-relaxed text-bark/85 md:text-sm md:leading-7">
                風雪漫過林梢時，
                <br />
                森林深處總有一盞暖黃燈火
                <br />
                靜靜等待著迷途的旅人。
              </p>

              <div className="text-[11px] text-bark-soft/75">
                ✦ 翻開扉頁，踏入雪林
              </div>
            </div>

            {/* Right Page: Action Buttons */}
            <div className="animate-fade-in-story absolute top-[28%] right-[16.5%] flex h-[56%] w-[29.5%] flex-col items-center justify-center gap-4 p-4 md:p-6">
              <div className="mb-1 text-center">
                <p className="font-serif-story text-sm font-semibold text-bark md:text-base">
                  準備好出發了嗎？
                </p>
                <p className="mt-1 text-xs text-bark-soft">
                  選擇你的旅人姿態，走進冬日森林
                </p>
              </div>

              {hasSavedRun && onResumeRun && (
                <button
                  type="button"
                  onClick={onResumeRun}
                  className="w-full max-w-[220px] cursor-pointer rounded-xl border border-amber-glow/70 bg-amber-warm px-5 py-3 text-sm font-bold tracking-wider text-parchment shadow-md transition hover:-translate-y-0.5 hover:bg-amber-warm/90 hover:shadow-lg active:translate-y-0"
                >
                  繼續上次冒險
                </button>
              )}

              <button
                type="button"
                onClick={onStartNewJourney}
                className="w-full max-w-[220px] cursor-pointer rounded-xl border border-amber-warm/50 bg-bark px-5 py-3 text-sm font-bold tracking-wider text-parchment shadow-md transition hover:-translate-y-0.5 hover:bg-bark/90 hover:shadow-lg active:translate-y-0"
              >
                {hasSavedRun ? "重新開始旅程" : "選擇旅人・開始旅程"}
              </button>

              <p className="mt-2 text-center text-[11px] leading-relaxed text-bark-soft/80">
                點擊場景物件探索線索
                <br />
                建議開啟音效以獲得最佳體驗
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Fallback Card below/over image for small screens */}
        <div className="flex flex-col items-center gap-3 border-t border-bark/15 bg-parchment px-5 py-5 text-center sm:hidden">
          <div>
            <h1 className="font-serif-story text-2xl font-bold tracking-widest text-bark">
              冬日樹洞
            </h1>
            <p className="text-[11px] tracking-[0.22em] text-bark-soft uppercase">
              Winter Hollow
            </p>
            <p className="mt-2 font-serif-story text-xs leading-relaxed text-bark/85">
              風雪漫過林梢時，森林深處總有一盞暖黃燈火靜靜等待著迷途的旅人。
            </p>
          </div>
          <div className="flex w-full max-w-xs flex-col gap-2">
            {hasSavedRun && onResumeRun && (
              <button
                type="button"
                onClick={onResumeRun}
                className="w-full cursor-pointer rounded-xl bg-amber-warm px-4 py-2.5 text-sm font-bold text-parchment shadow"
              >
                繼續上次冒險
              </button>
            )}
            <button
              type="button"
              onClick={onStartNewJourney}
              className="w-full cursor-pointer rounded-xl bg-bark px-4 py-2.5 text-sm font-bold text-parchment shadow"
            >
              {hasSavedRun ? "重新開始旅程" : "選擇旅人・開始旅程"}
            </button>
          </div>
        </div>
      </div>

      {/* Discreet music attribution per Music Atelier Amacha terms */}
      <p className="pointer-events-none relative z-20 mt-2.5 text-[11px] tracking-wide text-parchment/55">
        ♪ 音樂製作：甘茶の音楽工房（Amacha）
      </p>
    </div>
  );
}

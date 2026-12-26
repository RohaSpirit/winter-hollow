import { useState } from "react";
import { CompactVolumeBar } from "@/components/AudioControl";
import { SparkleIcon } from "@/components/Icons";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import type { PlayerGender } from "@/types";

interface CharacterSelectScreenProps {
  initialGender: PlayerGender;
  muted: boolean;
  bgmVolume: number;
  onToggleMute: () => void;
  onChangeBgmVolume: (next: number) => void;
  onBack: () => void;
  onConfirm: (gender: PlayerGender) => void;
}

const CHARACTER_PROFILES: Record<
  PlayerGender,
  {
    title: string;
    subtitle: string;
    description: string;
    gear: string;
  }
> = {
  boy: {
    title: "提燈少年",
    subtitle: "手提煤油燈的旅人",
    description:
      "穿著厚實的卡其大衣與長靴，總是舉著暖黃的煤油提燈在雪霧中摸索前行。",
    gear: "黃銅煤油提燈",
  },
  girl: {
    title: "圍巾少女",
    subtitle: "懷抱暖意的旅人",
    description:
      "戴著格紋蝴蝶結與暖色長圍巾、肩背旅人皮包，在寒風裡仍守著一抹秋日溫度。",
    gear: "格紋圍巾與皮包",
  },
};

export function CharacterSelectScreen({
  initialGender,
  muted,
  bgmVolume,
  onToggleMute,
  onChangeBgmVolume,
  onBack,
  onConfirm,
}: CharacterSelectScreenProps) {
  const [selectedGender, setSelectedGender] = useState<PlayerGender>(initialGender);
  const [hoveredGender, setHoveredGender] = useState<PlayerGender | null>(null);
  const [confirmingGender, setConfirmingGender] = useState<PlayerGender | null>(null);
  const [isNight] = useState(() => Math.random() < 0.5);

  const previewGender = hoveredGender ?? selectedGender;
  const profile = CHARACTER_PROFILES[previewGender];
  const confirmingProfile = confirmingGender ? CHARACTER_PROFILES[confirmingGender] : null;
  const bgSrc = isNight
    ? SCENE_ASSETS.openingAltarNight
    : SCENE_ASSETS.openingAltarDay;

  const handleSelectCharacter = (gender: PlayerGender) => {
    setSelectedGender(gender);
    setConfirmingGender(gender);
  };

  return (
    <div className="relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#1e262e] px-3 py-3 sm:px-6 sm:py-4">
      {/* Top Bar */}
      <div className="z-20 mb-2 flex w-full max-w-[min(96vw,calc((100dvh-13rem)*4/3))] shrink-0 items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer rounded-full border border-parchment/30 bg-bark/70 px-3.5 py-1.5 text-xs font-semibold text-parchment backdrop-blur-sm transition hover:bg-bark"
        >
          ← 返回筆記本
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-parchment/20 bg-bark/60 px-3 py-1 text-xs font-medium text-parchment/90 backdrop-blur-sm md:inline-flex">
            ✦ 請選擇你的旅人形象（將影響後續劇情與結局）
          </span>
          <CompactVolumeBar
            muted={muted}
            bgmVolume={bgmVolume}
            onToggleMute={onToggleMute}
            onChangeBgmVolume={onChangeBgmVolume}
          />
        </div>
      </div>

      {/* Main Twin-Platform Stage: constrained by viewport height so info card is always visible without scrolling */}
      <div className="relative z-10 flex w-full max-w-[min(96vw,calc((100dvh-13rem)*4/3))] flex-col overflow-hidden rounded-3xl border border-parchment/20 bg-bark shadow-[0_26px_70px_rgba(0,0,0,0.65)]">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden">
          <img
            src={bgSrc}
            alt="雪林遺跡雙石台選角場景"
            className="h-full w-full select-none object-cover transition-opacity duration-500"
            draggable={false}
          />
          <SnowfallOverlay flakeCount={72} className="z-10" />

          {/* Left Platform: Boy Character */}
          <button
            type="button"
            onClick={() => handleSelectCharacter("boy")}
            onMouseEnter={() => setHoveredGender("boy")}
            onMouseLeave={() => setHoveredGender((prev) => (prev === "boy" ? null : prev))}
            onFocus={() => setHoveredGender("boy")}
            onBlur={() => setHoveredGender((prev) => (prev === "boy" ? null : prev))}
            aria-pressed={selectedGender === "boy"}
            aria-label="選擇提燈少年"
            className={`group absolute bottom-[24.4%] left-[20%] flex h-[44.5%] w-auto -translate-x-1/2 cursor-pointer items-end justify-center transition-all duration-300 focus:outline-none ${
              hoveredGender === "boy"
                ? "z-20 scale-105 opacity-100 saturate-100"
                : "z-10 scale-100 opacity-65 saturate-75"
            }`}
          >
            {/* Hover-only warm glow behind character */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-[-18%] bottom-[4%] h-[78%] rounded-full bg-amber-glow/40 blur-2xl transition-opacity duration-300 ${
                hoveredGender === "boy" ? "opacity-100" : "opacity-0"
              }`}
            />
            <img
              src={SCENE_ASSETS.playerBoy}
              alt="提燈少年"
              draggable={false}
              className={`relative z-10 h-full w-auto max-w-none select-none object-contain transition-all duration-300 ${
                hoveredGender === "boy"
                  ? "animate-float-gentle drop-shadow-[0_0_22px_rgba(245,192,101,0.95)]"
                  : "drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]"
              }`}
            />
            <span
              className={`absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-xs font-bold tracking-wider shadow transition ${
                hoveredGender === "boy"
                  ? "bg-amber-warm text-parchment ring-2 ring-amber-glow"
                  : "bg-bark/80 text-parchment/90"
              }`}
            >
              提燈少年
            </span>
          </button>

          {/* Right Platform: Girl Character */}
          <button
            type="button"
            onClick={() => handleSelectCharacter("girl")}
            onMouseEnter={() => setHoveredGender("girl")}
            onMouseLeave={() => setHoveredGender((prev) => (prev === "girl" ? null : prev))}
            onFocus={() => setHoveredGender("girl")}
            onBlur={() => setHoveredGender((prev) => (prev === "girl" ? null : prev))}
            aria-pressed={selectedGender === "girl"}
            aria-label="選擇圍巾少女"
            className={`group absolute bottom-[25.2%] left-[79.5%] flex h-[44%] w-auto -translate-x-1/2 cursor-pointer items-end justify-center transition-all duration-300 focus:outline-none ${
              hoveredGender === "girl"
                ? "z-20 scale-105 opacity-100 saturate-100"
                : "z-10 scale-100 opacity-65 saturate-75"
            }`}
          >
            {/* Hover-only warm glow behind character */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-[-22%] bottom-[4%] h-[78%] rounded-full bg-amber-glow/40 blur-2xl transition-opacity duration-300 ${
                hoveredGender === "girl" ? "opacity-100" : "opacity-0"
              }`}
            />
            <img
              src={SCENE_ASSETS.playerGirl}
              alt="圍巾少女"
              draggable={false}
              className={`relative z-10 h-full w-auto max-w-none select-none object-contain transition-all duration-300 ${
                hoveredGender === "girl"
                  ? "animate-float-gentle drop-shadow-[0_0_22px_rgba(245,192,101,0.95)]"
                  : "drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]"
              }`}
            />
            <span
              className={`absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-xs font-bold tracking-wider shadow transition ${
                hoveredGender === "girl"
                  ? "bg-amber-warm text-parchment ring-2 ring-amber-glow"
                  : "bg-bark/80 text-parchment/90"
              }`}
            >
              圍巾少女
            </span>
          </button>
        </div>

        {/* Bottom Parchment Info Bar */}
        <div className="flex items-center justify-between gap-3 border-t border-bark/20 bg-parchment px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-glow/25 px-2.5 py-0.5 text-[11px] font-bold text-bark">
                <SparkleIcon className="h-3 w-3 text-amber-warm" />
                <span>{hoveredGender ? "預覽旅人" : "點擊角色開始"}</span>
              </span>
              <h2 className="font-serif-story text-lg font-bold text-bark sm:text-xl">
                {profile.title}
              </h2>
              <span className="text-xs text-bark-soft">· {profile.subtitle}</span>
              <span className="rounded-full border border-pine/30 bg-pine/10 px-2.5 py-0.5 text-[11px] font-semibold text-pine">
                隨身：{profile.gear}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-bark/85 sm:text-sm">
              {profile.description}
            </p>
          </div>
        </div>
      </div>

      {/* Click Character Confirmation Modal */}
      {confirmingGender && confirmingProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-character-title"
          onClick={() => setConfirmingGender(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-in-story flex w-full max-w-md flex-col items-center rounded-2xl border border-amber-warm/40 bg-parchment p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          >
            <img
              src={
                confirmingGender === "boy"
                  ? SCENE_ASSETS.playerBoy
                  : SCENE_ASSETS.playerGirl
              }
              alt={confirmingProfile.title}
              draggable={false}
              className="h-40 w-auto object-contain drop-shadow-[0_0_18px_rgba(245,192,101,0.75)]"
            />
            <span className="mt-2 rounded-full border border-pine/30 bg-pine/10 px-3 py-0.5 text-[11px] font-semibold text-pine">
              隨身：{confirmingProfile.gear}
            </span>
            <h3
              id="confirm-character-title"
              className="mt-2 font-serif-story text-xl font-bold text-bark"
            >
              確定要以「{confirmingProfile.title}」出發嗎？
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-bark-soft sm:text-sm">
              {confirmingProfile.description}
            </p>
            <p className="mt-2 text-[11px] font-medium text-amber-warm">
              ✦ 選擇的角色性別將會影響後續劇情與結局
            </p>

            <div className="mt-5 flex w-full gap-3">
              <button
                type="button"
                onClick={() => setConfirmingGender(null)}
                className="flex-1 cursor-pointer rounded-xl border border-bark/25 bg-white/70 px-4 py-2.5 text-sm font-semibold text-bark transition hover:bg-white"
              >
                再想想
              </button>
              <button
                type="button"
                onClick={() => onConfirm(confirmingGender)}
                className="flex-1 cursor-pointer rounded-xl bg-bark px-4 py-2.5 text-sm font-bold text-parchment shadow-md transition hover:bg-bark/90"
              >
                踏入雪林 →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

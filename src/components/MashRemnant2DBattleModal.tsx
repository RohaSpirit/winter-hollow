import { useEffect, useRef, useState } from "react";
import {
  AreaRevealOverlay,
  type RevealData,
} from "@/components/AreaRevealOverlay";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import {
  getNineWeaponStageAt,
  MASH_DEFEAT_CUTSCENE_SLIDES,
  NINE_WEAPON_CUTSCENE_SLIDES,
  NINE_WEAPON_TOTAL_DURATION_SEC,
  type NineWeaponStageId,
} from "@/data/bossNineWeaponSpec";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { PENDING_SCENE_BGM } from "@/lib/bgm";
import type { PlayerGender } from "@/types";

interface MashRemnant2DBattleModalProps {
  loopCount: number;
  playerGender: PlayerGender;
  canMaroRevive: boolean;
  onVictory: () => void;
  onDefeat: (reasonText: string) => void;
  onEscape?: () => void;
}

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const GROUND_Y = 582;

interface Platform {
  x: number;
  y: number;
  w: number;
}

const ARENA_PLATFORMS: Platform[] = [
  { x: 165, y: 446, w: 230 },
  { x: 525, y: 368, w: 230 },
  { x: 885, y: 446, w: 230 },
];

type Mash2DAttackKind = "spike" | "claw" | "beam" | "lunge" | "tentacle";

type BossAnimState =
  | "intro"
  | "idle"
  | "walk"
  | "roar"
  | "lunge"
  | "claw"
  | "tentacle"
  | "nine_weapon"
  | "defeat";

interface NineWeaponZone {
  eventId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  activeMax: number;
  style:
    | "slash"
    | "whip"
    | "x_slash"
    | "whirlwind"
    | "pillar"
    | "shockwave"
    | "rain"
    | "pull"
    | "launch"
    | "slam";
  color: string;
  reason: string;
}

interface NineWeaponProjectile {
  eventId: string;
  kind: "arrow" | "bullet" | "orb";
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  explosive?: boolean;
  color: string;
  reason: string;
}

interface NineWeaponGifVfx {
  asset: GifFrameAsset;
  x: number;
  y: number;
  h: number;
  dir: 1 | -1;
  elapsed: number;
  duration: number;
  additive?: boolean;
  behindBoss?: boolean;
  alpha?: number;
}

interface BossAfterimage {
  source: CanvasImageSource;
  x: number;
  y: number;
  drawW: number;
  drawH: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
}

interface GifFrameAsset {
  img: HTMLImageElement;
  frames: ImageBitmap[];
  durationsMs: number[];
  totalDurationMs: number;
}

interface TentacleHazard {
  x: number;
  y: number;
  w: number;
  h: number;
  fromLeft: boolean;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  activeMax: number;
}

interface SpikeHazard {
  x: number;
  w: number;
  h: number;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  activeMax: number;
}

interface ClawSweepHazard {
  fromLeft: boolean;
  y: number;
  h: number;
  x: number;
  w: number;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  activeMax: number;
}

interface BeamHazard {
  fromLeft: boolean;
  originX: number;
  y: number;
  h: number;
  warnTimer: number;
  warnMax: number;
  activeTimer: number;
  activeMax: number;
}

interface PlayerSlash {
  x: number;
  y: number;
  dir: 1 | -1;
  timer: number;
  maxTimer: number;
  comboStep: 0 | 1 | 2;
}

interface PlayerFireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  damage: number;
}

interface AttackMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  life: number;
}

interface HitRing {
  x: number;
  y: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function removeBlackBgToBitmap(
  source: CanvasImageSource,
  w: number,
  h: number,
): Promise<ImageBitmap> {
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");
  if (!octx) {
    return createImageBitmap(source);
  }
  octx.drawImage(source, 0, 0, w, h);
  const imgData = octx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isDarkBg = (idx: number) => {
    const p = idx * 4;
    const a = data[p + 3] ?? 0;
    if (a < 16) return true;
    const r = data[p] ?? 0;
    const g = data[p + 1] ?? 0;
    const b = data[p + 2] ?? 0;
    return r < 30 && g < 30 && b < 30;
  };

  const enqueue = (idx: number) => {
    if (visited[idx]) return;
    if (!isDarkBg(idx)) return;
    visited[idx] = 1;
    queue[tail] = idx;
    tail += 1;
  };

  // Seed from all 4 borders
  for (let x = 0; x < w; x += 1) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y += 1) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head]!;
    head += 1;
    data[idx * 4 + 3] = 0;

    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(idx - 1);
    if (x < w - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - w);
    if (y < h - 1) enqueue(idx + w);
  }

  // Soft-feather 1px boundary pixels adjacent to removed background
  for (let i = 0; i < total; i += 1) {
    if (visited[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    const touchesBg =
      (x > 0 && visited[i - 1]) ||
      (x < w - 1 && visited[i + 1]) ||
      (y > 0 && visited[i - w]) ||
      (y < h - 1 && visited[i + w]);
    if (!touchesBg) continue;
    const p = i * 4;
    const lum = Math.max(data[p] ?? 0, data[p + 1] ?? 0, data[p + 2] ?? 0);
    if (lum < 56) {
      data[p + 3] = Math.round(((lum - 20) / 36) * (data[p + 3] ?? 255) * 0.7);
      if ((data[p + 3] ?? 0) < 0) data[p + 3] = 0;
    }
  }

  octx.putImageData(imgData, 0, 0);
  return createImageBitmap(off);
}

function getGifFrame(
  asset: GifFrameAsset,
  elapsedSec: number,
  loop = true,
  reverse = false,
): CanvasImageSource | null {
  if (asset.frames.length > 0) {
    const totalMs = Math.max(100, asset.totalDurationMs);
    let targetMs = elapsedSec * 1000;
    if (reverse) {
      targetMs = Math.max(0, totalMs - targetMs);
    } else if (loop) {
      targetMs = targetMs % totalMs;
    } else if (targetMs >= totalMs) {
      return asset.frames[asset.frames.length - 1] ?? null;
    }
    let acc = 0;
    for (let i = 0; i < asset.frames.length; i += 1) {
      acc += asset.durationsMs[i] ?? 100;
      if (targetMs <= acc) {
        return asset.frames[i] ?? null;
      }
    }
    return asset.frames[asset.frames.length - 1] ?? null;
  }
  if (asset.img.complete && asset.img.naturalWidth > 0) {
    return asset.img;
  }
  return null;
}

function getSourceDims(src: CanvasImageSource): { w: number; h: number } {
  if (src instanceof HTMLImageElement) {
    return { w: Math.max(1, src.naturalWidth), h: Math.max(1, src.naturalHeight) };
  }
  const vf = src as unknown as {
    displayWidth?: number;
    displayHeight?: number;
    codedWidth?: number;
    codedHeight?: number;
    width?: number;
    height?: number;
  };
  const w = vf.displayWidth ?? vf.codedWidth ?? vf.width ?? 1;
  const h = vf.displayHeight ?? vf.codedHeight ?? vf.height ?? 1;
  return {
    w: Math.max(1, Number(w) || 1),
    h: Math.max(1, Number(h) || 1),
  };
}

export function MashRemnant2DBattleModal({
  loopCount,
  playerGender,
  canMaroRevive,
  onVictory,
  onDefeat,
  onEscape,
}: MashRemnant2DBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);
  const onEscapeRef = useRef(onEscape);
  const canMaroReviveRef = useRef(canMaroRevive);

  const maxPlayerHp = canMaroRevive ? 7 : 6;
  const bossMaxHp = 480 + Math.min(180, loopCount * 35);

  const [playerHp, setPlayerHp] = useState(maxPlayerHp);
  const [playerAttackMode, setPlayerAttackMode] = useState<
    "combo" | "uppercut" | "thrust" | "spin"
  >("combo");
  const playerAttackModeRef = useRef(playerAttackMode);
  playerAttackModeRef.current = playerAttackMode;
  const [bossHp, setBossHp] = useState(bossMaxHp);
  const [nineWeaponBanner, setNineWeaponBanner] = useState<string | null>(null);
  const [awakenRedText, setAwakenRedText] = useState<{
    text: string;
    angry: boolean;
  } | null>(null);
  const [isCinematicFinisher, setIsCinematicFinisher] = useState(false);
  const [comboHitCount, setComboHitCount] = useState(0);
  const [nineWeaponCutsceneStep, setNineWeaponCutsceneStep] = useState<
    number | null
  >(null);
  const [defeatCutsceneStep, setDefeatCutsceneStep] = useState<number | null>(
    null,
  );
  const [bossLine, setBossLine] = useState(
    "「既然連法陣都碎了……那就見識深淵巨菇根獸的饑渴吧！！！」",
  );
  const [activeSkillLabel, setActiveSkillLabel] = useState<string | null>(
    "巨菇根獸覺醒中……",
  );
  const [bossTitleReveal, setBossTitleReveal] = useState<RevealData | null>({
    id: Date.now(),
    variant: "boss",
    eyebrow: "【終焉殘軀・降臨】",
    title: "巨菇根獸・馬許",
    subtitle: "MUSHROOM BEAST · MARSH",
  });
  const [victoryBeat, setVictoryBeat] = useState(false);
  const [defeatedReason, setDefeatedReason] = useState<string | null>(null);
  const [escapeConfirmOpen, setEscapeConfirmOpen] = useState(false);
  const retry2DRef = useRef<(() => void) | null>(null);
  const startNineWeaponRef = useRef<(() => void) | null>(null);
  const escapePausedRef = useRef(false);
  const nineWeaponCutsceneStepRef = useRef(nineWeaponCutsceneStep);
  nineWeaponCutsceneStepRef.current = nineWeaponCutsceneStep;
  const defeatCutsceneStepRef = useRef(defeatCutsceneStep);
  defeatCutsceneStepRef.current = defeatCutsceneStep;

  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
    onEscapeRef.current = onEscape;
    canMaroReviveRef.current = canMaroRevive;
  }, [canMaroRevive, onVictory, onDefeat, onEscape]);

  useEffect(() => {
    escapePausedRef.current = escapeConfirmOpen;
  }, [escapeConfirmOpen]);

  useEffect(() => {
    audioEngine.playBgm(PENDING_SCENE_BGM.mashPreBattle, { fadeOutMs: 600 });
    return () => {
      audioEngine.stopBgm(500);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    const loadImg = (src: string) => {
      const img = new Image();
      img.src = src;
      return img;
    };

    const bgCave = loadImg(SCENE_ASSETS.caveShattered);
    const imgCrimsonRealmBg = loadImg(SCENE_ASSETS.boss2dCrimsonRealmBg);
    const imgFloor = loadImg(SCENE_ASSETS.boss2dCaveFloorPng);
    const imgBossSpike = loadImg(SCENE_ASSETS.boss2dMashSpike);
    const imgBossClaw = loadImg(SCENE_ASSETS.boss2dMashClaw);

    // Beast & Nine-Weapon Animated GIFs

    // Animated GIF Frame Loader (ImageDecoder -> ImageBitmap[], with <img> fallback)
    let gifDecodeCancelled = false;
    const gifAssetsToCleanup: GifFrameAsset[] = [];
    const loadGifFrames = (src: string): GifFrameAsset => {
      const img = loadImg(src);
      const asset: GifFrameAsset = {
        img,
        frames: [],
        durationsMs: [],
        totalDurationMs: 0,
      };
      gifAssetsToCleanup.push(asset);
      if (typeof window !== "undefined" && "ImageDecoder" in window) {
        fetch(src)
          .then((res) => res.arrayBuffer())
          .then(async (buf) => {
            if (gifDecodeCancelled) return;
            const DecoderCtor = (
              window as unknown as {
                ImageDecoder: new (init: {
                  data: ArrayBuffer;
                  type: string;
                }) => {
                  tracks: {
                    ready: Promise<void>;
                    selectedTrack?: { frameCount: number };
                  };
                  decode: (opts: {
                    frameIndex: number;
                  }) => Promise<{
                    image: CanvasImageSource & {
                      duration?: number;
                      close?: () => void;
                    };
                  }>;
                  close: () => void;
                };
              }
            ).ImageDecoder;
            const decoder = new DecoderCtor({ data: buf, type: "image/gif" });
            await decoder.tracks.ready;
            const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
            for (let i = 0; i < count; i += 1) {
              if (gifDecodeCancelled) break;
              const decoded = await decoder.decode({ frameIndex: i });
              const durMs =
                decoded.image.duration && decoded.image.duration > 0
                  ? decoded.image.duration / 1000
                  : 100;
              const dims = getSourceDims(decoded.image);
              const bmp = await removeBlackBgToBitmap(
                decoded.image,
                dims.w,
                dims.h,
              );
              decoded.image.close?.();
              if (gifDecodeCancelled) {
                bmp.close();
                break;
              }
              asset.frames.push(bmp);
              asset.durationsMs.push(durMs);
              asset.totalDurationMs += durMs;
            }
            decoder.close();
          })
          .catch(() => {});
      }
      return asset;
    };

    const gifPlayerAtkUppercut = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackUppercutGif
        : SCENE_ASSETS.playerGirlAttackUppercutGif,
    );
    const gifPlayerAtkThrust = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackThrustGif
        : SCENE_ASSETS.playerGirlAttackThrustGif,
    );
    const gifPlayerAtkSpin = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyAttackSpinGif
        : SCENE_ASSETS.playerGirlAttackSpinGif,
    );
    const gifDoubleJumpJet = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.fxDoubleJumpBoyGif
        : SCENE_ASSETS.fxDoubleJumpGirlGif,
    );
    const gifPlayerIdle = loadGifFrames(
      playerGender === "boy"
        ? SCENE_ASSETS.playerBoyIdleGif
        : SCENE_ASSETS.playerGirlIdleGif,
    );
    const gifBeastWalk = loadGifFrames(SCENE_ASSETS.boss2dBeastWalkGif);
    const gifBeastRun = loadGifFrames(SCENE_ASSETS.boss2dBeastRunGif);
    const gifBeastRoar = loadGifFrames(SCENE_ASSETS.boss2dBeastRoarGif);
    const gifBeastClaw = loadGifFrames(SCENE_ASSETS.boss2dBeastClawGif);
    const gifBeastTentacle = loadGifFrames(SCENE_ASSETS.boss2dBeastTentacleGif);
    const gifBeastCollapse = loadGifFrames(SCENE_ASSETS.boss2dBeastCollapseGif);
    const gifTransform = loadGifFrames(SCENE_ASSETS.boss2dTransformGif);
    const gifKnightLookSnow = loadGifFrames(SCENE_ASSETS.boss2dKnightLookSnowGif);
    const gifKnightGreatsword = loadGifFrames(SCENE_ASSETS.boss2dKnightGreatswordGif);
    const gifKnightGreataxe = loadGifFrames(SCENE_ASSETS.boss2dKnightGreataxeGif);
    const gifKnightHammer = loadGifFrames(SCENE_ASSETS.boss2dKnightHammerGif);
    const gifKnightWhipSpear = loadGifFrames(SCENE_ASSETS.boss2dKnightWhipSpearGif);
    const gifKnightSpear = loadGifFrames(SCENE_ASSETS.boss2dKnightSpearGif);
    const gifKnightDualFist = loadGifFrames(SCENE_ASSETS.boss2dKnightDualFistGif);
    const gifKnightCombo = loadGifFrames(SCENE_ASSETS.boss2dKnightComboGif);
    const gifKnightBow = loadGifFrames(SCENE_ASSETS.boss2dKnightBowGif);
    const gifKnightNineGrid = loadGifFrames(SCENE_ASSETS.boss2dKnightNineGridGif);
    const gifKnightPistol = loadGifFrames(SCENE_ASSETS.boss2dKnightPistolGif);
    const gifFxRedGoldBurst = loadGifFrames(SCENE_ASSETS.boss2dFxRedGoldBurstGif);
    const gifFxBowVolley = loadGifFrames(SCENE_ASSETS.boss2dFxBowVolleyGif);
    const gifFxBowAssault = loadGifFrames(SCENE_ASSETS.boss2dFxBowAssaultGif);
    const gifFxWhipLash = loadGifFrames(SCENE_ASSETS.boss2dFxWhipLashGif);
    const gifFxDualCross = loadGifFrames(SCENE_ASSETS.boss2dFxDualCrossGif);
    const gifFxHammerQuake = loadGifFrames(SCENE_ASSETS.boss2dFxHammerQuakeGif);
    const gifFxAxeVortex = loadGifFrames(SCENE_ASSETS.boss2dFxAxeVortexGif);
    const gifFxSwordPillar = loadGifFrames(SCENE_ASSETS.boss2dFxSwordPillarGif);
    const gifFxTentacleLash = loadGifFrames(SCENE_ASSETS.boss2dFxTentacleLashGif);
    const gifFxBeastClawSlash = loadGifFrames(SCENE_ASSETS.boss2dFxBeastClawSlashGif);
    const gifFxMouthBeam = loadGifFrames(SCENE_ASSETS.boss2dFxMouthBeamGif);
    const gifFxCannonBeam = loadGifFrames(SCENE_ASSETS.boss2dFxCannonBeamGif);

    const isBoy = playerGender === "boy";
    const imgPlayerBase = loadImg(
      isBoy ? SCENE_ASSETS.playerSpriteBoy : SCENE_ASSETS.playerSpriteGirl,
    );
    const imgPlayerWalk = loadImg(
      isBoy ? SCENE_ASSETS.playerBoyWalk : SCENE_ASSETS.playerGirlWalk,
    );
    const imgPlayerAttack = loadImg(
      isBoy ? SCENE_ASSETS.playerBoyAttack : SCENE_ASSETS.playerGirlAttack,
    );
    const imgPlayerJump = loadImg(
      isBoy ? SCENE_ASSETS.playerBoyJump : SCENE_ASSETS.playerGirlJump,
    );
    const imgPlayerDoubleJump = loadImg(
      isBoy
        ? SCENE_ASSETS.playerBoyDoubleJump
        : SCENE_ASSETS.playerGirlDoubleJump,
    );
    const imgPlayerCrouch = loadImg(
      isBoy ? SCENE_ASSETS.playerBoyCrouch : SCENE_ASSETS.playerGirlCrouch,
    );

    let settled = false;
    let pausedForRetry = false;
    let introTimer = 2.1;
    let victoryTimer = -1;

    let pX = 210;
    let pY = GROUND_Y;
    let pVx = 0;
    let pVy = 0;
    let pFacing: 1 | -1 = 1;
    let pAttackFacing: 1 | -1 = 1;
    let pOnGround = true;
    let pJumpsLeft = 2;
    let pHp = maxPlayerHp;
    let pInvuln = 0;
    let pDashTimer = 0;
    let pDashCooldown = 0;
    let pKnockbackTimer = 0;
    let pAttackCooldown = 0;
    let pAttackAnimTimer = 0;
    let pAttackStyle: "uppercut" | "thrust" | "spin" = "uppercut";
    let pComboStep: 0 | 1 | 2 = 0;
    let pComboReset = 0;
    let pWalkPhase = 0;
    let pCrouching = false;
    let pCrouchBlend = 0;
    let pLandSquash = 0;
    let pJumpStretch = 0;
    let maroReviveUsed = false;

    let bX = 950;
    let bY = GROUND_Y;
    let bVx = 0;
    let bFacing: 1 | -1 = -1;
    let bHp = bossMaxHp;
    let bHitFlash = 0;
    let bState: BossAnimState = "intro";
    let bAnimElapsed = 0;
    let bAttackCooldown = 1.1;
    let bLastAttack: Mash2DAttackKind = "lunge";
    let bLungeTimer = 0;
    let bStateDuration = 0;

    let shakeAmp = 8;
    let shakeTimer = 0.6;
    let flashColor = "#ef4444";
    let flashAlpha = 0.3;

    const spikes: SpikeHazard[] = [];
    const claws: ClawSweepHazard[] = [];
    const beams: BeamHazard[] = [];
    const tentacles: TentacleHazard[] = [];
    const nwZones: NineWeaponZone[] = [];
    const nwProjectiles: NineWeaponProjectile[] = [];
    const nwGifVfxs: NineWeaponGifVfx[] = [];
    const nwAfterimages: BossAfterimage[] = [];
    const nwSnowflakes: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      red: boolean;
      phase: number;
    }[] = [];
    const slashes: PlayerSlash[] = [];
    const fireballs: PlayerFireball[] = [];
    const doubleJumpJets: {
      x: number;
      y: number;
      timer: number;
      maxTimer: number;
    }[] = [];
    const attackMotes: AttackMote[] = [];
    const hitRings: HitRing[] = [];
    const particles: Particle[] = [];

    let nineWeaponUsed = false;
    let nineWeaponClock = 0;
    let nineWeaponLastStage: NineWeaponStageId | null = null;
    let bgDomainBlend = 0;
    let nwSpikeSafeLeft = 220;
    let nwSpikeSafeRight = LOGICAL_W - 220;
    let hitstopTimer = 0;
    let impactFrameTimer = 0;
    let camZoom = 1;
    let camTargetZoom = 1;
    let camFocusX = LOGICAL_W * 0.5;
    let camFocusY = LOGICAL_H * 0.55;
    let afterimageTimer = 0;
    let lastBossFrameSource: CanvasImageSource | null = null;
    let lastBossDrawW = 0;
    let lastBossDrawH = 0;
    const nwFiredEvents = new Set<string>();
    const nwHitEventIds = new Set<string>();

    const clearAllBossHazards = () => {
      spikes.length = 0;
      claws.length = 0;
      beams.length = 0;
      tentacles.length = 0;
      nwZones.length = 0;
      nwProjectiles.length = 0;
      nwGifVfxs.length = 0;
      nwAfterimages.length = 0;
      nwSnowflakes.length = 0;
      nwFiredEvents.clear();
      nwHitEventIds.clear();
    };

    const keys = new Set<string>();

    const spawnParticles = (
      x: number,
      y: number,
      color: string,
      count: number,
      speed = 180,
    ) => {
      for (let i = 0; i < count; i += 1) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.3 + Math.random() * 0.85) * speed;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          r: 2.5 + Math.random() * 4.5,
          color,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
        });
      }
    };

    let nwComboHits = 0;

    const hitPlayerCombo = (
      knockVx: number,
      knockVy: number,
      sparkColor = "#fb7185",
    ) => {
      if (settled || bState !== "nine_weapon") return;
      nwComboHits += 1;
      setComboHitCount(nwComboHits);
      if (pHp > 1) {
        pHp = Math.max(1, pHp - 1);
        setPlayerHp(pHp);
      }
      pVx = knockVx;
      if (knockVy !== 0) {
        pVy = knockVy;
        pOnGround = false;
      }
      shakeAmp = Math.max(shakeAmp, 8);
      shakeTimer = Math.max(shakeTimer, 0.2);
      flashColor = "#e11d48";
      flashAlpha = Math.max(flashAlpha, 0.2);
      audioEngine.playWoodTap();
      spawnParticles(pX, pY - 46, sparkColor, 16, 220);
      spawnParticles(pX, pY - 46, "#fde047", 6, 170);
    };

    const damagePlayer = (dmg: number, reason: string) => {
      if (settled || bState === "defeat") {
        return;
      }
      if (bState === "nine_weapon") {
        if (pHp > 1) {
          pHp = Math.max(1, pHp - dmg);
          setPlayerHp(pHp);
        }
        pInvuln = 0.25;
        shakeAmp = Math.max(shakeAmp, 8);
        shakeTimer = Math.max(shakeTimer, 0.2);
        flashColor = "#e11d48";
        flashAlpha = Math.max(flashAlpha, 0.22);
        audioEngine.playWoodTap();
        spawnParticles(pX, pY - 40, "#fb7185", 12, 180);
        return;
      }
      if (pInvuln > 0 || pDashTimer > 0) {
        return;
      }
      pHp = Math.max(0, pHp - dmg);
      if (pHp <= 0 && canMaroReviveRef.current && !maroReviveUsed) {
        maroReviveUsed = true;
        pHp = 3;
        pInvuln = 2.0;
        flashColor = "#fde047";
        flashAlpha = 0.45;
        shakeAmp = 6;
        shakeTimer = 0.25;
        setBossLine("馬羅的幽光護住了你：「哥哥，站起來！這是最後一擊了！」");
        spawnParticles(pX, pY - 40, "#fde047", 24, 240);
        setPlayerHp(pHp);
        return;
      }
      pInvuln = 1.1;
      shakeAmp = 9;
      shakeTimer = 0.28;
      flashColor = "#dc2626";
      flashAlpha = 0.34;
      audioEngine.playStumble();
      spawnParticles(pX, pY - 40, "#ef4444", 16, 200);
      setPlayerHp(pHp);
      if (pHp <= 0) {
        pausedForRetry = true;
        clearAllBossHazards();
        fireballs.length = 0;
        slashes.length = 0;
        keys.clear();
        setDefeatedReason(reason);
      }
    };

    retry2DRef.current = () => {
      pHp = maxPlayerHp;
      pX = 210;
      pY = GROUND_Y;
      pVx = 0;
      pVy = 0;
      pInvuln = 1.6;
      bX = 950;
      bY = GROUND_Y;
      bVx = 0;
      bHp = bossMaxHp;
      bState = "idle";
      bAnimElapsed = 0;
      bLungeTimer = 0;
      bStateDuration = 0;
      bAttackCooldown = 1.0;
      nineWeaponUsed = false;
      nineWeaponClock = 0;
      nineWeaponLastStage = null;
      bgDomainBlend = 0;
      hitstopTimer = 0;
      impactFrameTimer = 0;
      camZoom = 1;
      camTargetZoom = 1;
      audioEngine.setBgmVolume(0.75);
      clearAllBossHazards();
      fireballs.length = 0;
      slashes.length = 0;
      pausedForRetry = false;
      setPlayerHp(maxPlayerHp);
      setBossHp(bossMaxHp);
      setNineWeaponBanner(null);
      setAwakenRedText(null);
      setIsCinematicFinisher(false);
      setComboHitCount(0);
      setNineWeaponCutsceneStep(null);
      setDefeatCutsceneStep(null);
      setActiveSkillLabel(null);
      setBossLine("「……還沒結束……再來吧！」");
      audioEngine.playWoodTap();
    };

    startNineWeaponRef.current = () => {
      nineWeaponClock = 0;
      nineWeaponLastStage = null;
      nwComboHits = 0;
      setComboHitCount(0);
      bLungeTimer = 0;
      bVx = 0;
      clearAllBossHazards();
      setBossAnimState("nine_weapon", NINE_WEAPON_TOTAL_DURATION_SEC);
      setNineWeaponBanner("九相武裝・猩紅輪舞");
      setIsCinematicFinisher(true);
      camTargetZoom = 1.07;
      camFocusX = bX;
      camFocusY = bY - 140;
      setBossTitleReveal({
        id: Date.now() + Math.random(),
        variant: "boss",
        eyebrow: "【九相武裝・猩紅輪舞】",
        title: "赤紅菌鎧巨劍騎士",
        subtitle: "CRIMSON MYCELIUM KNIGHT",
      });
      shakeAmp = 11;
      shakeTimer = 0.65;
      flashColor = "#f43f5e";
      flashAlpha = 0.42;
      audioEngine.playDoorMonsterOpen();
      spawnParticles(bX, bY - 120, "#f43f5e", 34, 260);
    };

    const setBossAnimState = (nextState: BossAnimState, duration = 0) => {
      bState = nextState;
      bAnimElapsed = 0;
      bStateDuration = duration;
    };

    const damageBoss = (dmg: number, hitX: number, hitY: number) => {
      if (
        settled ||
        bState === "intro" ||
        bState === "nine_weapon" ||
        bState === "defeat"
      ) {
        return;
      }
      const nextHp = bHp - dmg;

      // Trigger Nine-Weapon Pre-Cast Cutscene at Boss's last drop of HP (once per battle)
      if (!nineWeaponUsed && nextHp <= 1) {
        bHp = 1;
        bHitFlash = 0.12;
        setBossHp(1);
        spawnParticles(hitX, hitY, "#fca5a5", 10, 180);
        nineWeaponUsed = true;
        bLungeTimer = 0;
        bVx = 0;
        clearAllBossHazards();
        fireballs.length = 0;
        slashes.length = 0;
        setBossAnimState("roar", 0);
        setActiveSkillLabel("終焉覺醒・劇情演繹中");
        keys.clear();
        audioEngine.playDoorMonsterOpen();
        shakeAmp = 8;
        shakeTimer = 0.45;
        flashColor = "#f43f5e";
        flashAlpha = 0.35;
        setNineWeaponCutsceneStep(0);
        return;
      }

      bHp = Math.max(0, nextHp);
      bHitFlash = 0.12;
      setBossHp(bHp);
      spawnParticles(hitX, hitY, "#fca5a5", 8, 170);

      if (bHp <= 0) {
        setBossAnimState("defeat", 2.0);
        victoryTimer = 2.0;
        bY = GROUND_Y;
        clearAllBossHazards();
        fireballs.length = 0;
        slashes.length = 0;
        setNineWeaponBanner(null);
        shakeAmp = 14;
        shakeTimer = 0.85;
        flashColor = "#fef08a";
        flashAlpha = 0.55;
        audioEngine.playDoorSlam();
        audioEngine.stopBgm(1200);
        setActiveSkillLabel("終焉消散");
        setBossLine("「……原來……雪終於停了嗎……」");
        spawnParticles(bX, bY - 90, "#fca5a5", 45, 290);
        spawnParticles(bX, bY - 90, "#fde047", 30, 250);
      }
    };

    const triggerSlash = () => {
      if (
        settled ||
        introTimer > 0 ||
        pAttackCooldown > 0 ||
        bState === "nine_weapon" ||
        bState === "defeat"
      ) {
        return;
      }
      const nextStep = (pComboReset > 0 ? (pComboStep + 1) % 3 : 0) as
        | 0
        | 1
        | 2;
      pComboStep = nextStep;
      pComboReset = 1.25;
      pAttackCooldown = 0.26;
      pAttackAnimTimer = 0.34;
      const mode = playerAttackModeRef.current;
      pAttackStyle =
        mode === "combo"
          ? nextStep === 0
            ? "uppercut"
            : nextStep === 1
              ? "thrust"
              : "spin"
          : mode;
      pAttackFacing = pFacing;
      if (pDashTimer <= 0) {
        pVx += pAttackFacing * 120;
      }

      const isFinisher = nextStep === 2;
      const slashCenterY = pCrouching ? pY - 26 : pY - 40;
      const slashX = pX + pAttackFacing * (isFinisher ? 60 : 50);

      slashes.push({
        x: pX + pAttackFacing * 26,
        y: slashCenterY,
        dir: pAttackFacing,
        timer: 0.22,
        maxTimer: 0.22,
        comboStep: nextStep,
      });

      const moteCount = isFinisher ? 8 : 5;
      for (let m = 0; m < moteCount; m += 1) {
        const ang = (Math.random() - 0.5) * 1.4;
        const spd = 120 + Math.random() * 190;
        attackMotes.push({
          x: pX + pAttackFacing * (34 + Math.random() * 34),
          y: slashCenterY + (Math.random() - 0.5) * 44,
          vx: pAttackFacing * Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 55,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          size: isBoy ? 3.5 + Math.random() * 3 : 6 + Math.random() * 4,
          color: isBoy
            ? m % 2 === 0
              ? "#fde047"
              : "#fb923c"
            : m % 2 === 0
              ? "#f97316"
              : "#ef4444",
          life: 0.42 + Math.random() * 0.28,
        });
      }

      if (isFinisher) {
        hitRings.push({
          x: pX + pAttackFacing * 64,
          y: slashCenterY,
          maxR: 74,
          color: isBoy ? "#fde047" : "#fb7185",
          life: 0.26,
          maxLife: 0.26,
        });
      }

      fireballs.push({
        x: pX + pAttackFacing * 32,
        y: slashCenterY,
        vx: pAttackFacing * 640,
        vy: 0,
        r: isFinisher ? 13 : 10,
        life: 0.34,
        damage: isFinisher ? 20 : 14,
      });

      audioEngine.playJump();

      // Melee hit check against Boss
      const bossBox = { x: bX - 105, y: bY - 190, w: 210, h: 190 };
      const slashBox = {
        x: slashX - 75,
        y: slashCenterY - 58,
        w: 150,
        h: 116,
      };
      if (
        rectsOverlap(
          slashBox.x,
          slashBox.y,
          slashBox.w,
          slashBox.h,
          bossBox.x,
          bossBox.y,
          bossBox.w,
          bossBox.h,
        )
      ) {
        damageBoss(isFinisher ? 34 : 22, slashX, slashCenterY);
      }
    };

    const triggerJump = () => {
      if (
        settled ||
        introTimer > 0 ||
        pJumpsLeft <= 0 ||
        bState === "nine_weapon" ||
        bState === "defeat"
      ) {
        return;
      }
      pVy = pJumpsLeft === 2 ? -670 : -600;
      pOnGround = false;
      pCrouching = false;
      pJumpsLeft -= 1;
      pJumpStretch = 0.16;
      pLandSquash = 0;
      audioEngine.playJump();
      if (pJumpsLeft === 0) {
        doubleJumpJets.push({ x: pX, y: pY, timer: 0.28, maxTimer: 0.28 });
        for (let ji = 0; ji < 12; ji += 1) {
          const ang = Math.PI * 0.22 + Math.random() * Math.PI * 0.56;
          const spd = 150 + Math.random() * 140;
          particles.push({
            x: pX + (Math.random() - 0.5) * 18,
            y: pY - 2,
            vx: Math.cos(ang) * spd * (Math.random() < 0.5 ? -1 : 1),
            vy: Math.sin(ang) * spd,
            r: 2.5 + Math.random() * 3,
            color: isBoy ? "#fef08a" : "#fda4af",
            life: 0.28 + Math.random() * 0.14,
            maxLife: 0.42,
          });
        }
      } else {
        spawnParticles(pX, pY, "#e2e8f0", 7, 110);
      }
    };

    const triggerDash = () => {
      if (
        settled ||
        introTimer > 0 ||
        pDashCooldown > 0 ||
        bState === "nine_weapon" ||
        bState === "defeat"
      ) {
        return;
      }
      pDashTimer = 0.22;
      pDashCooldown = 0.68;
      pCrouching = false;
      pInvuln = Math.max(pInvuln, 0.24);
      audioEngine.playJump();
      spawnParticles(pX, pY - 38, "#fde047", 12, 160);
    };

    const chooseAttack = () => {
      bFacing = pX < bX ? -1 : 1;
      const isTooClose = Math.abs(pX - bX) < 185;
      const pool: Mash2DAttackKind[] = [
        "lunge",
        "lunge",
        "claw",
        "tentacle",
        "spike",
        "beam",
      ];
      const candidates = pool.filter((k) => k !== bLastAttack);
      const next = isTooClose
        ? "lunge"
        : (candidates[Math.floor(Math.random() * candidates.length)] ?? "spike");
      bLastAttack = next;

      if (next === "spike") {
        setBossAnimState("roar", 1.15);
        setActiveSkillLabel("血根突刺");
        setBossLine("「從雪地底下……將你們撕碎！！」");
        const xs = [
          Math.max(95, Math.min(LOGICAL_W - 95, pX)),
          Math.max(95, Math.min(LOGICAL_W - 95, pX - 195)),
          Math.max(95, Math.min(LOGICAL_W - 95, pX + 195)),
          Math.max(120, Math.min(LOGICAL_W - 120, bX + bFacing * 240)),
        ];
        for (const sx of xs) {
          spikes.push({
            x: sx,
            w: 96,
            h: 285,
            warnTimer: 0.62,
            warnMax: 0.62,
            activeTimer: 0.52,
            activeMax: 0.52,
          });
        }
        bAttackCooldown = 1.55;
      } else if (next === "claw") {
        setBossAnimState("claw", 0.78);
        setActiveSkillLabel("巨菇抬爪・深淵橫掃");
        setBossLine("「逃不掉的……巨爪會碾碎整個洞穴！！」");
        const fromLeft = bFacing > 0;
        claws.push({
          fromLeft,
          y: GROUND_Y - 155,
          h: 155,
          x: bX + bFacing * 40,
          w: 540,
          warnTimer: 0.55,
          warnMax: 0.55,
          activeTimer: 0.52,
          activeMax: 0.52,
        });
        bAttackCooldown = 1.55;
      } else if (next === "tentacle") {
        setBossAnimState("tentacle", 0.82);
        setActiveSkillLabel("真菌觸手伸展穿刺");
        setBossLine("「菌絲前肢……延伸吧！！」");
        const reachW = 460;
        const tx = bFacing > 0 ? bX + 45 : bX - 45 - reachW;
        tentacles.push({
          x: Math.max(20, Math.min(LOGICAL_W - reachW - 20, tx)),
          y: GROUND_Y - 128,
          w: reachW,
          h: 112,
          fromLeft: bFacing > 0,
          warnTimer: 0.52,
          warnMax: 0.52,
          activeTimer: 0.45,
          activeMax: 0.45,
        });
        bAttackCooldown = 1.5;
      } else if (next === "beam") {
        setBossAnimState("roar", 0.95);
        setActiveSkillLabel("終焉血束咆哮");
        setBossLine("「凝視深淵吧——終焉血束！！！」");
        const fromLeft = bFacing > 0;
        const mouthX = bX + bFacing * 88;
        const mouthY = bY - 92;
        beams.push({
          fromLeft,
          originX: mouthX,
          y: mouthY - 34,
          h: 92,
          warnTimer: 0.68,
          warnMax: 0.68,
          activeTimer: 0.56,
          activeMax: 0.56,
        });
        bAttackCooldown = 1.65;
      } else {
        setBossAnimState("lunge", 0.68);
        setActiveSkillLabel("藤蔓巨獸・狂暴突進");
        setBossLine("「碎裂吧！！！」");
        bLungeTimer = 0.68;
        bVx = bFacing * 760;
        bAttackCooldown = 1.5;
      }
    };

    const fireOnce = (eventKey: string, fn: () => void) => {
      if (nwFiredEvents.has(eventKey)) return;
      nwFiredEvents.add(eventKey);
      fn();
    };

    const spawnNwZone = (zone: NineWeaponZone) => {
      nwZones.push({
        ...zone,
        x: Math.max(20, Math.min(LOGICAL_W - zone.w - 20, zone.x)),
      });
    };

    const runNineWeaponTick = (dt: number) => {
      nineWeaponClock += dt;
      if (nineWeaponClock >= NINE_WEAPON_TOTAL_DURATION_SEC) {
        bY = GROUND_Y;
        bVx = 0;
        bHp = 0;
        setBossHp(0);
        setNineWeaponBanner(null);
        setAwakenRedText(null);
        setIsCinematicFinisher(false);
        setComboHitCount(0);
        camTargetZoom = 1;
        audioEngine.setBgmVolume(0.75);
        clearAllBossHazards();
        fireballs.length = 0;
        slashes.length = 0;
        setBossAnimState("defeat", 2.0);
        victoryTimer = 2.0;
        shakeAmp = 14;
        shakeTimer = 0.85;
        flashColor = "#fef08a";
        flashAlpha = 0.55;
        audioEngine.playDoorSlam();
        audioEngine.stopBgm(1200);
        setActiveSkillLabel("終焉消散");
        setBossLine("「……原來……雪終於停了嗎……」");
        spawnParticles(bX, bY - 90, "#fca5a5", 45, 290);
        spawnParticles(bX, bY - 90, "#fde047", 30, 250);
        return;
      }

      const stage = getNineWeaponStageAt(nineWeaponClock);
      if (stage.id !== nineWeaponLastStage) {
        nineWeaponLastStage = stage.id;
        bAnimElapsed = 0;
        bY = GROUND_Y;
        bVx = 0;
        bFacing = pX < bX ? -1 : 1;
        setNineWeaponBanner(stage.weaponName);
        setActiveSkillLabel(stage.weaponName);
        setBossLine(stage.quote);
        spawnParticles(bX, bY - 120, "#fb7185", 16, 200);
      }

      const lt = nineWeaponClock - stage.startSec;

      if (stage.id === "awaken") {
        camTargetZoom = lt >= 4.65 ? 1.12 : 1.07;
        camFocusX = bX;
        camFocusY = bY - 145;
        if (lt >= 1.25) {
          fireOnce("awaken-line-1", () => {
            audioEngine.setBgmVolume(0.16);
            setAwakenRedText({
              text: "「這雪，和我失去他時一樣……是你想叫我放下嗎？」",
              angry: false,
            });
          });
        }
        if (lt >= 4.65) {
          fireOnce("awaken-line-2", () => {
            audioEngine.setBgmVolume(0.75);
            audioEngine.playDoorMonsterOpen();
            shakeAmp = 14;
            shakeTimer = 2.4;
            flashColor = "#e11d48";
            flashAlpha = 0.45;
            for (const sf of nwSnowflakes) {
              sf.red = true;
            }
            setAwakenRedText({
              text: "「怎麼可能原諒那些畜生！！」",
              angry: true,
            });
          });
        }
        fireOnce("awaken-pulse", () => {
          audioEngine.playDoorMonsterOpen();
          shakeAmp = 9;
          shakeTimer = 0.35;
          hitRings.push({
            x: bX,
            y: bY - 120,
            maxR: 170,
            color: "#f43f5e",
            life: 0.35,
            maxLife: 0.35,
          });
          nwGifVfxs.push({
            asset: gifFxRedGoldBurst,
            x: bX,
            y: bY - 125,
            h: 340,
            dir: bFacing,
            elapsed: 0,
            duration: 0.75,
            additive: true,
            behindBoss: true,
            alpha: 0.75,
          });
        });
      } else if (stage.id === "bow") {
        fireOnce("awaken-clear-text", () => {
          setAwakenRedText(null);
        });
        camTargetZoom = 1.02;
        if (lt >= 0.12) {
          fireOnce("bow-volley", () => {
            const ox = bX + bFacing * 52;
            const oy = bY - 135;
            const baseAng = Math.atan2(pY - 45 - oy, pX - ox);
            // Bowstring release shockwave ring + Bow GIF VFX
            hitRings.push({
              x: ox,
              y: oy,
              maxR: 68,
              color: "#fb7185",
              life: 0.24,
              maxLife: 0.24,
            });
            nwGifVfxs.push({
              asset: gifFxBowVolley,
              x: ox + bFacing * 110,
              y: oy,
              h: 230,
              dir: bFacing,
              elapsed: 0,
              duration: 0.75,
              additive: true,
            });
            nwGifVfxs.push({
              asset: gifFxBowAssault,
              x: pX,
              y: pY - 85,
              h: 260,
              dir: bFacing,
              elapsed: 0,
              duration: 0.85,
              additive: true,
            });
            for (const [idx, offset] of [-0.16, 0, 0.16].entries()) {
              const ang = baseAng + offset;
              nwProjectiles.push({
                eventId: `bow-arrow-${idx}`,
                kind: "arrow",
                x: ox,
                y: oy,
                vx: Math.cos(ang) * 760,
                vy: Math.sin(ang) * 760,
                r: 13,
                life: 1.8,
                color: "#fb7185",
                reason: "你被第一相・菇靈魔弓的猩紅箭矢貫穿了……",
              });
            }
            // Delayed sky arrow rain
            const rainXs = [Math.max(120, pX - 180), pX, Math.min(LOGICAL_W - 120, pX + 180)];
            for (const [rIdx, rx] of rainXs.entries()) {
              spawnNwZone({
                eventId: `bow-rain-${rIdx}`,
                x: rx - 52,
                y: 80,
                w: 104,
                h: GROUND_Y - 80,
                warnTimer: 0.48 + rIdx * 0.08,
                warnMax: 0.56,
                activeTimer: 0.32,
                activeMax: 0.32,
                style: "rain",
                color: "#fb7185",
                reason: "你被天際落下的猩紅箭雨吞沒了……",
              });
            }
            audioEngine.playDoorPush();
          });
        }
      } else if (stage.id === "pistol") {
        bX = Math.max(130, Math.min(LOGICAL_W - 130, bX + bFacing * 210 * dt));
        if (lt >= 0.1) {
          fireOnce("pistol-burst", () => {
            const ox = bX + bFacing * 60;
            const oy = bY - 125;
            const ang = Math.atan2(pY - 45 - oy, pX - ox);
            // Muzzle flash ring + Red-Gold burst VFX
            hitRings.push({
              x: ox,
              y: oy,
              maxR: 60,
              color: "#fef08a",
              life: 0.2,
              maxLife: 0.2,
            });
            nwGifVfxs.push({
              asset: gifFxCannonBeam,
              x: ox + bFacing * 195,
              y: oy,
              h: 175,
              dir: bFacing,
              elapsed: 0,
              duration: 0.55,
              additive: true,
            });
            nwGifVfxs.push({
              asset: gifFxRedGoldBurst,
              x: ox + bFacing * 70,
              y: oy,
              h: 210,
              dir: bFacing,
              elapsed: 0,
              duration: 0.55,
              additive: true,
            });
            nwProjectiles.push({
              eventId: "pistol-orb",
              kind: "orb",
              x: ox,
              y: oy,
              vx: Math.cos(ang) * 720,
              vy: Math.sin(ang) * 720,
              r: 17,
              life: 0.48,
              explosive: true,
              color: "#f43f5e",
              reason: "你被第二相・生物魔銃的爆裂穿甲彈擊飛了……",
            });
            audioEngine.playDoorSlam();
          });
        }
      } else if (stage.id === "whip") {
        if (lt >= 0.1) {
          fireOnce("whip-pull", () => {
            const w = 560;
            spawnNwZone({
              eventId: "whip-pull",
              x: bFacing > 0 ? bX : bX - w,
              y: GROUND_Y - 140,
              w,
              h: 130,
              warnTimer: 0.2,
              warnMax: 0.2,
              activeTimer: 0.28,
              activeMax: 0.28,
              style: "pull",
              color: "#e11d48",
              reason: "你被第三相・猩紅藤鞭纏繞牽引……",
            });
            nwGifVfxs.push({
              asset: gifFxWhipLash,
              x: bX + bFacing * 170,
              y: GROUND_Y - 115,
              h: 240,
              dir: bFacing,
              elapsed: 0,
              duration: 0.72,
              additive: true,
            });
          });
        }
      } else if (stage.id === "spear") {
        if (lt >= 0.1) {
          fireOnce("spear-launch", () => {
            bX = Math.max(130, Math.min(LOGICAL_W - 130, bX + bFacing * 85));
            const w = 320;
            spawnNwZone({
              eventId: "spear-launch",
              x: bFacing > 0 ? bX - 20 : bX + 20 - w,
              y: GROUND_Y - 240,
              w,
              h: 240,
              warnTimer: 0.18,
              warnMax: 0.18,
              activeTimer: 0.26,
              activeMax: 0.26,
              style: "launch",
              color: "#fda4af",
              reason: "你被第四相・硬化長槍挑飛至半空……",
            });
          });
        }
      } else if (stage.id === "dual_blades") {
        const airProg = Math.max(0, Math.min(1, lt / 0.62));
        bY = GROUND_Y - Math.sin(airProg * Math.PI) * 140;
        bX = Math.max(130, Math.min(LOGICAL_W - 130, bX + bFacing * 160 * dt));
        if (lt >= 0.14) {
          fireOnce("dual-cross", () => {
            spawnNwZone({
              eventId: "dual-cross",
              x: bX - 220,
              y: Math.min(GROUND_Y - 220, pY - 190),
              w: 440,
              h: 220,
              warnTimer: 0.16,
              warnMax: 0.16,
              activeTimer: 0.28,
              activeMax: 0.28,
              style: "x_slash",
              color: "#f43f5e",
              reason: "你被第五相・菌骨雙刃的空中交叉斬撕裂了……",
            });
            nwGifVfxs.push({
              asset: gifFxDualCross,
              x: (bX + pX) * 0.5,
              y: Math.min(GROUND_Y - 135, pY - 85),
              h: 280,
              dir: bFacing,
              elapsed: 0,
              duration: 0.65,
              additive: true,
            });
          });
        }
      } else if (stage.id === "gauntlets") {
        if (lt >= 0.1) {
          fireOnce("gauntlet-slam", () => {
            spawnNwZone({
              eventId: "gauntlet-slam",
              x: bX - 240,
              y: GROUND_Y - 180,
              w: 480,
              h: 180,
              warnTimer: 0.18,
              warnMax: 0.18,
              activeTimer: 0.26,
              activeMax: 0.26,
              style: "slam",
              color: "#e11d48",
              reason: "你被第六相・魔鎧重拳的墜地轟擊震碎了防線……",
            });
            nwGifVfxs.push({
              asset: gifFxHammerQuake,
              x: pX,
              y: GROUND_Y - 115,
              h: 250,
              dir: bFacing,
              elapsed: 0,
              duration: 0.65,
              additive: true,
            });
          });
        }
      } else if (stage.id === "hammer") {
        if (lt >= 0.1) {
          fireOnce("hammer-slam", () => {
            hitstopTimer = 0.06;
            impactFrameTimer = 0.04;
            spawnNwZone({
              eventId: "hammer-slam",
              x: bX - 360,
              y: GROUND_Y - 160,
              w: 720,
              h: 160,
              warnTimer: 0.22,
              warnMax: 0.22,
              activeTimer: 0.3,
              activeMax: 0.3,
              style: "shockwave",
              color: "#f43f5e",
              reason: "你被第七相・碎地巨錘的震波徹底壓垮了……",
            });
            nwGifVfxs.push({
              asset: gifFxHammerQuake,
              x: bX + bFacing * 150,
              y: GROUND_Y - 105,
              h: 260,
              dir: bFacing,
              elapsed: 0,
              duration: 0.78,
              additive: true,
              behindBoss: true,
              alpha: 0.85,
            });
            for (const off of [-260, -130, 130, 260]) {
              spikes.push({
                x: Math.max(85, Math.min(LOGICAL_W - 85, bX + off)),
                w: 88,
                h: 230,
                warnTimer: 0.24,
                warnMax: 0.24,
                activeTimer: 0.42,
                activeMax: 0.42,
              });
            }
          });
        }
      } else if (stage.id === "axe") {
        const dx = pX - bX;
        if (Math.abs(dx) > 24) {
          bFacing = dx < 0 ? -1 : 1;
          bX = Math.max(150, Math.min(LOGICAL_W - 150, bX + bFacing * 240 * dt));
        }
        if (lt >= 0.12) {
          fireOnce("axe-whirlwind", () => {
            spawnNwZone({
              eventId: "axe-whirlwind",
              x: bX - 250,
              y: GROUND_Y - 200,
              w: 500,
              h: 200,
              warnTimer: 0.18,
              warnMax: 0.18,
              activeTimer: 0.34,
              activeMax: 0.34,
              style: "whirlwind",
              color: "#fb7185",
              reason: "你被第八相・深淵巨斧的猩紅旋風斬撕裂了……",
            });
            nwGifVfxs.push({
              asset: gifFxAxeVortex,
              x: bX,
              y: GROUND_Y - 150,
              h: 370,
              dir: bFacing,
              elapsed: 0,
              duration: 0.85,
              additive: true,
              behindBoss: true,
              alpha: 0.8,
            });
          });
        }
      } else if (stage.id === "greatsword") {
        if (lt < 0.48) {
          // Absolute stillness & BGM ducking before the final judgment strikes
          camTargetZoom = 1.09;
          camFocusX = bX;
          camFocusY = bY - 155;
        }
        if (lt >= 0.02) {
          fireOnce("gs-heartbeat-1", () => {
            audioEngine.setBgmVolume(0.16);
            audioEngine.playWoodTap();
            shakeAmp = 4;
            shakeTimer = 0.12;
            flashColor = "#be123c";
            flashAlpha = 0.24;
          });
        }
        if (lt >= 0.24) {
          fireOnce("gs-heartbeat-2", () => {
            audioEngine.playWoodTap();
            shakeAmp = 6;
            shakeTimer = 0.14;
            flashColor = "#be123c";
            flashAlpha = 0.3;
          });
        }
        if (lt >= 0.48) {
          fireOnce("gs-horizontal", () => {
            hitstopTimer = 0.055;
            camTargetZoom = 1.03;
            const w = 680;
            spawnNwZone({
              eventId: "gs-horizontal",
              x: bFacing > 0 ? bX - 80 : bX + 80 - w,
              y: GROUND_Y - 175,
              w,
              h: 165,
              warnTimer: 0.12,
              warnMax: 0.12,
              activeTimer: 0.24,
              activeMax: 0.24,
              style: "slash",
              color: "#f43f5e",
              reason: "你被第九相・終焉大劍的巨大橫斬劈中了……",
            });
          });
        }
        if (lt >= 0.95) {
          fireOnce("gs-vertical-pillar", () => {
            audioEngine.setBgmVolume(0.75);
            hitstopTimer = 0.075;
            impactFrameTimer = 0.055;
            camTargetZoom = 1;
            const targetX = Math.max(150, Math.min(LOGICAL_W - 150, pX));
            spawnNwZone({
              eventId: "gs-vertical-pillar",
              x: targetX - 135,
              y: 40,
              w: 270,
              h: GROUND_Y - 40,
              warnTimer: 0.3,
              warnMax: 0.3,
              activeTimer: 0.52,
              activeMax: 0.52,
              style: "pillar",
              color: "#e11d48",
              reason: "你被終焉大劍的垂直審判光柱吞噬了……",
            });
            nwGifVfxs.push({
              asset: gifFxSwordPillar,
              x: targetX,
              y: GROUND_Y - 220,
              h: 480,
              dir: bFacing,
              elapsed: 0,
              duration: 0.95,
              additive: true,
            });
            nwGifVfxs.push({
              asset: gifFxRedGoldBurst,
              x: targetX,
              y: GROUND_Y - 110,
              h: 340,
              dir: bFacing,
              elapsed: 0,
              duration: 0.85,
              additive: true,
            });
          });
        }
      } else if (stage.id === "recovery") {
        fireOnce("recovery-settle", () => {
          spawnParticles(bX, bY - 100, "#fda4af", 22, 130);
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === "Space" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight"
      ) {
        e.preventDefault();
      }
      if (defeatCutsceneStepRef.current !== null) {
        if (
          !e.repeat &&
          (code === "KeyE" ||
            code === "KeyF" ||
            code === "Enter" ||
            code === "Space")
        ) {
          audioEngine.playWoodTap();
          const cur = defeatCutsceneStepRef.current;
          if (cur + 1 < MASH_DEFEAT_CUTSCENE_SLIDES.length) {
            setDefeatCutsceneStep(cur + 1);
          } else if (!settled) {
            settled = true;
            setDefeatCutsceneStep(null);
            setVictoryBeat(true);
            onVictoryRef.current();
          }
        }
        return;
      }
      if (nineWeaponCutsceneStepRef.current !== null) {
        if (
          !e.repeat &&
          (code === "KeyE" ||
            code === "KeyF" ||
            code === "Enter" ||
            code === "Space")
        ) {
          audioEngine.playWoodTap();
          const cur = nineWeaponCutsceneStepRef.current;
          if (cur + 1 < NINE_WEAPON_CUTSCENE_SLIDES.length) {
            setNineWeaponCutsceneStep(cur + 1);
          } else {
            setNineWeaponCutsceneStep(null);
            startNineWeaponRef.current?.();
          }
        }
        return;
      }
      if (code === "Space" || code === "KeyW" || code === "ArrowUp") {
        if (!keys.has(code)) triggerJump();
      } else if (code === "KeyJ") {
        triggerSlash();
      } else if (code === "KeyQ" && !e.repeat) {
        setPlayerAttackMode((prev) =>
          prev === "combo"
            ? "uppercut"
            : prev === "uppercut"
              ? "thrust"
              : prev === "thrust"
                ? "spin"
                : "combo",
        );
      } else if (code === "ShiftLeft" || code === "ShiftRight") {
        triggerDash();
      }
      keys.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0) {
        triggerSlash();
      } else if (e.button === 2) {
        triggerDash();
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("contextmenu", onContextMenu);

    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const rawDt = Math.min(0.033, (now - last) / 1000);
      last = now;

      if (impactFrameTimer > 0) impactFrameTimer = Math.max(0, impactFrameTimer - rawDt);
      camZoom += (camTargetZoom - camZoom) * Math.min(1, rawDt * 8);

      let dt = rawDt;
      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt);
        dt = 0;
      }

      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 0.9);
      if (pInvuln > 0) pInvuln = Math.max(0, pInvuln - dt);
      if (pDashCooldown > 0) pDashCooldown = Math.max(0, pDashCooldown - dt);
      if (pKnockbackTimer > 0) pKnockbackTimer = Math.max(0, pKnockbackTimer - dt);
      if (pAttackCooldown > 0) pAttackCooldown = Math.max(0, pAttackCooldown - dt);
      if (pAttackAnimTimer > 0) pAttackAnimTimer = Math.max(0, pAttackAnimTimer - dt);
      if (pLandSquash > 0) pLandSquash = Math.max(0, pLandSquash - dt * 1.45);
      if (pJumpStretch > 0) pJumpStretch = Math.max(0, pJumpStretch - dt * 1.25);
      if (pComboReset > 0) {
        pComboReset -= dt;
        if (pComboReset <= 0) pComboStep = 0;
      }
      if (bHitFlash > 0) bHitFlash = Math.max(0, bHitFlash - dt);

      if (
        pausedForRetry ||
        escapePausedRef.current ||
        nineWeaponCutsceneStepRef.current !== null ||
        defeatCutsceneStepRef.current !== null
      ) {
        // Skip physics update while retry, escape, or cutscene is open
      } else if (introTimer > 0) {
        bAnimElapsed += dt;
        introTimer -= dt;
        if (introTimer <= 0) {
          setBossAnimState("idle");
          setActiveSkillLabel(null);
        }
      } else if (bState === "defeat") {
        bAnimElapsed += dt;
        if (victoryTimer > 0) {
          victoryTimer -= dt;
          if (victoryTimer <= 0 && !settled) {
            setDefeatCutsceneStep(0);
          }
        }
      } else {
        bAnimElapsed += dt;
        // Player horizontal movement (locked during nine_weapon finisher performance)
        const isLockedByFinisher = bState === "nine_weapon";
        const moveLeft =
          !isLockedByFinisher && (keys.has("KeyA") || keys.has("ArrowLeft"));
        const moveRight =
          !isLockedByFinisher && (keys.has("KeyD") || keys.has("ArrowRight"));
        const holdDown =
          !isLockedByFinisher && (keys.has("KeyS") || keys.has("ArrowDown"));
        const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
        const wasOnGround = pOnGround;
        const prevVy = pVy;

        if (isLockedByFinisher) {
          pCrouching = false;
          pDashTimer = 0;
          // Decay knockback velocity smoothly on ground, preserve air momentum
          pVx *= pOnGround ? Math.max(0, 1 - dt * 7.5) : Math.max(0, 1 - dt * 1.2);
          pFacing = bX >= pX ? 1 : -1;
        } else if (pKnockbackTimer > 0) {
          pCrouching = false;
          pVx *= pOnGround ? Math.max(0, 1 - dt * 4.5) : Math.max(0, 1 - dt * 1.2);
        } else if (pDashTimer > 0) {
          pDashTimer -= dt;
          pCrouching = false;
          pVx = pFacing * 790;
        } else {
          const wasCrouching = pCrouching;
          pCrouching = pOnGround && holdDown;
          if (!wasCrouching && pCrouching) {
            spawnParticles(pX, pY, "#e2e8f0", 4, 85);
          }
          pVx = dir * (pCrouching ? 150 : 355);
          if (dir !== 0) {
            const moveDir = dir > 0 ? 1 : -1;
            pFacing = moveDir;
            if (moveDir !== pAttackFacing && pAttackAnimTimer < 0.2) {
              pAttackAnimTimer = 0;
            }
            pWalkPhase += dt * (pCrouching ? 9 : 13);
          }
        }

        const prevY = pY;
        pVy += 1550 * dt;
        pX = Math.max(46, Math.min(LOGICAL_W - 46, pX + pVx * dt));
        pY += pVy * dt;

        // Platform & ground landing
        pOnGround = false;
        if (pVy >= 0) {
          for (const plat of ARENA_PLATFORMS) {
            if (
              pX >= plat.x - 16 &&
              pX <= plat.x + plat.w + 16 &&
              prevY <= plat.y + 8 &&
              pY >= plat.y
            ) {
              pY = plat.y;
              pVy = 0;
              pOnGround = true;
              pJumpsLeft = 2;
              break;
            }
          }
        }
        if (pY >= GROUND_Y) {
          pY = GROUND_Y;
          pVy = 0;
          pOnGround = true;
          pJumpsLeft = 2;
        }
        if (!wasOnGround && pOnGround && prevVy > 150) {
          pLandSquash = Math.min(0.22, Math.max(0.1, prevVy * 0.00032));
          spawnParticles(pX, pY, "#f1f5f9", 6, 110);
        }

        // Boss AI
        if (bState === "nine_weapon") {
          runNineWeaponTick(dt);
        } else if (bLungeTimer > 0) {
          bLungeTimer -= dt;
          // Golden-Bug style lunge: brief 0.16s crouch windup, then ferocious dash that pushes player all the way
          if (bLungeTimer <= 0.62) {
            bX += bVx * dt;
            if (bX < 130) {
              bX = 130;
              bVx = 0;
            } else if (bX > LOGICAL_W - 130) {
              bX = LOGICAL_W - 130;
              bVx = 0;
            }
            if (Math.abs(pX - bX) < 118 && pY >= bY - 180) {
              pX = Math.max(46, Math.min(LOGICAL_W - 46, bX + bFacing * 112));
              pVx = bVx;
              pKnockbackTimer = 0.14;
              if (Math.random() < 0.35) {
                spawnParticles(pX, pY - 36, "#fca5a5", 4, 140);
              }
            }
            if (Math.random() < 0.55) {
              spawnParticles(bX, GROUND_Y - 12, "#dc2626", 2, 110);
            }
          }
          if (bLungeTimer <= 0) {
            setBossAnimState("idle");
            bVx = 0;
          }
        } else {
          bFacing = pX < bX ? -1 : 1;
          if (bState !== "idle" && bState !== "walk" && bState !== "lunge" && bStateDuration > 0 && bAnimElapsed >= bStateDuration) {
            setBossAnimState("idle");
          }
          const dist = pX - bX;
          const absDist = Math.abs(dist);
          // Close-range proximity rule: if player gets too close (< 175px), immediately trigger charge!
          if (
            absDist < 175 &&
            (bState === "idle" || bState === "walk") &&
            bAttackCooldown < 1.1
          ) {
            bLastAttack = "lunge";
            setBossAnimState("lunge", 0.78);
            setActiveSkillLabel("巨獸狂奔・衝鋒推進");
            setBossLine("「別靠近我……滾開！！！」");
            bLungeTimer = 0.78;
            bVx = bFacing * 740;
            bAttackCooldown = 1.55;
          } else {
            // Beast-like pursuit: run aggressively when far (> 280px), pace when mid-range
            if (bState === "idle" || bState === "walk" || (bState === "lunge" && bLungeTimer <= 0)) {
              if (absDist > 280) {
                bX += Math.sign(dist) * 285 * dt;
                bState = "lunge";
                if (Math.random() < 0.28) {
                  spawnParticles(bX - Math.sign(dist) * 40, GROUND_Y - 10, "#fca5a5", 1, 75);
                }
              } else if (absDist > 210) {
                bX += Math.sign(dist) * 165 * dt;
                bState = "walk";
              } else if (bState === "walk" || bState === "lunge") {
                bState = "idle";
              }
            }
            bAttackCooldown -= dt;
            if (bAttackCooldown <= 0) {
              chooseAttack();
            }
          }
        }

        // Boss body contact hitbox (skip during nine_weapon combo演出 and non-lethal push lunge)
        const pHitH = pCrouching ? 46 : 78;
        if (
          bState !== "nine_weapon" &&
          bLungeTimer <= 0 &&
          rectsOverlap(
            pX - 24,
            pY - pHitH,
            48,
            pHitH,
            bX - 84,
            bY - 165,
            168,
            165,
          )
        ) {
          damagePlayer(1, "你被「終焉殘軀・巨菇根獸」的狂暴軀殼撞碎了防線……");
        }
      }

      const isModalPaused =
        pausedForRetry ||
        escapePausedRef.current ||
        nineWeaponCutsceneStepRef.current !== null ||
        defeatCutsceneStepRef.current !== null;

      // Update Slashes
      if (!isModalPaused) {
      for (let i = slashes.length - 1; i >= 0; i -= 1) {
        const sl = slashes[i];
        if (!sl) continue;
        sl.timer -= dt;
        if (sl.timer <= 0) slashes.splice(i, 1);
      }

      // Update Fireballs
      for (let i = fireballs.length - 1; i >= 0; i -= 1) {
        const fb = fireballs[i];
        if (!fb) continue;
        fb.x += fb.vx * dt;
        fb.life -= dt;
        if (
          fb.life <= 0 ||
          fb.x < -40 ||
          fb.x > LOGICAL_W + 40
        ) {
          fireballs.splice(i, 1);
          continue;
        }
        if (
          bState !== "intro" &&
          bState !== "nine_weapon" &&
          bState !== "defeat" &&
          nineWeaponCutsceneStepRef.current === null &&
          rectsOverlap(
            fb.x - fb.r,
            fb.y - fb.r,
            fb.r * 2,
            fb.r * 2,
            bX - 105,
            bY - 190,
            210,
            190,
          )
        ) {
          damageBoss(fb.damage, fb.x, fb.y);
          fireballs.splice(i, 1);
        }
      }

      // Update Spikes
      for (let i = spikes.length - 1; i >= 0; i -= 1) {
        const s = spikes[i];
        if (!s) continue;
        if (s.warnTimer > 0) {
          s.warnTimer -= dt;
          if (s.warnTimer <= 0) {
            audioEngine.playDoorSlam();
            shakeAmp = Math.max(shakeAmp, 7);
            shakeTimer = Math.max(shakeTimer, 0.22);
            spawnParticles(s.x, GROUND_Y, "#ef4444", 12, 220);
          }
        } else {
          s.activeTimer -= dt;
          if (
            rectsOverlap(
              pX - 20,
              pY - 72,
              40,
              72,
              s.x - s.w * 0.36,
              GROUND_Y - s.h * 0.88,
              s.w * 0.72,
              s.h * 0.88,
            )
          ) {
            damagePlayer(1, "你被洞窟底層竄出的血根突刺貫穿了……");
          }
          if (s.activeTimer <= 0) spikes.splice(i, 1);
        }
      }

      // Update Claws
      for (let i = claws.length - 1; i >= 0; i -= 1) {
        const c = claws[i];
        if (!c) continue;
        if (c.warnTimer > 0) {
          c.warnTimer -= dt;
          if (c.warnTimer <= 0) {
            audioEngine.playDoorMonsterOpen();
            shakeAmp = Math.max(shakeAmp, 8);
            shakeTimer = Math.max(shakeTimer, 0.25);
          }
        } else {
          c.activeTimer -= dt;
          const prog = 1 - c.activeTimer / c.activeMax;
          const startX = bX + (c.fromLeft ? 40 : -40 - c.w);
          const travel = prog * 460 * (c.fromLeft ? 1 : -1);
          c.x = startX + travel;
          if (
            rectsOverlap(
              pX - 20,
              pY - 72,
              40,
              72,
              c.x,
              c.y + 18,
              c.w,
              c.h - 24,
            )
          ) {
            damagePlayer(1, "你被「終焉殘軀・馬許」的巨型菌爪撕裂了……");
          }
          if (c.activeTimer <= 0) claws.splice(i, 1);
        }
      }

      // Update Beams
      for (let i = beams.length - 1; i >= 0; i -= 1) {
        const bm = beams[i];
        if (!bm) continue;
        if (bm.warnTimer > 0) {
          bm.warnTimer -= dt;
          if (bm.warnTimer <= 0) {
            audioEngine.playDoorSlam();
            shakeAmp = Math.max(shakeAmp, 10);
            shakeTimer = Math.max(shakeTimer, 0.35);
            flashColor = "#ef4444";
            flashAlpha = 0.22;
          }
        } else {
          bm.activeTimer -= dt;
          const beamX = bm.fromLeft ? bm.originX : 0;
          const beamW = bm.fromLeft ? LOGICAL_W - bm.originX : bm.originX;
          // Beam hitbox stays below floating platforms (y=446) so jumping onto platforms dodges it
          const beamHitTop = Math.max(456, bm.y + 6);
          if (
            rectsOverlap(
              pX - 20,
              pY - 72,
              40,
              72,
              beamX,
              beamHitTop,
              beamW,
              GROUND_Y - 10 - beamHitTop,
            )
          ) {
            damagePlayer(1, "你被終焉血束的猩紅衝擊波吞噬了……");
          }
          if (bm.activeTimer <= 0) beams.splice(i, 1);
        }
      }

      // Update Tentacles / Whip-Spear Lanes
      for (let i = tentacles.length - 1; i >= 0; i -= 1) {
        const tn = tentacles[i];
        if (!tn) continue;
        if (tn.warnTimer > 0) {
          tn.warnTimer -= dt;
          if (tn.warnTimer <= 0) {
            audioEngine.playDoorMonsterOpen();
            shakeAmp = Math.max(shakeAmp, 8);
            shakeTimer = Math.max(shakeTimer, 0.22);
            spawnParticles(
              tn.x + tn.w * 0.5,
              tn.y + tn.h * 0.5,
              "#fb7185",
              16,
              210,
            );
          }
        } else {
          tn.activeTimer -= dt;
          const pHitH = pCrouching ? 46 : 72;
          if (
            rectsOverlap(
              pX - 20,
              pY - pHitH,
              40,
              pHitH,
              tn.x + 12,
              tn.y + 10,
              tn.w - 24,
              tn.h - 20,
            )
          ) {
            if (pInvuln <= 0 && pDashTimer <= 0 && bState !== "nine_weapon") {
              const pushDir = tn.fromLeft ? 1 : -1;
              pVx = pushDir * 560;
              pVy = -260;
              pOnGround = false;
              pKnockbackTimer = 0.28;
            }
            damagePlayer(1, "你被真菌觸手怪的前肢突襲擊飛了……");
          }
          if (tn.activeTimer <= 0) tentacles.splice(i, 1);
        }
      }

      // Update Nine-Weapon Zones (telegraph -> active -> unique-ID hit)
      for (let i = nwZones.length - 1; i >= 0; i -= 1) {
        const z = nwZones[i];
        if (!z) continue;
        if (z.warnTimer > 0) {
          z.warnTimer -= dt;
          if (z.warnTimer <= 0) {
            audioEngine.playDoorSlam();
            shakeAmp = Math.max(shakeAmp, z.style === "pillar" ? 12 : 7);
            shakeTimer = Math.max(shakeTimer, z.style === "pillar" ? 0.35 : 0.2);
            spawnParticles(z.x + z.w / 2, z.y + z.h / 2, z.color, 14, 210);
          }
        } else {
          z.activeTimer -= dt;
          const pHitH = pCrouching ? 46 : 72;
          if (
            !nwHitEventIds.has(z.eventId) &&
            rectsOverlap(pX - 20, pY - pHitH, 40, pHitH, z.x, z.y, z.w, z.h)
          ) {
            nwHitEventIds.add(z.eventId);
            if (z.style === "pull") {
              hitPlayerCombo(Math.sign(bX - pX) * 480, -140, "#fb7185");
            } else if (z.style === "launch") {
              hitPlayerCombo(Math.sign(pX - bX) * 140, -610, "#fda4af");
            } else if (z.style === "slam") {
              hitPlayerCombo(Math.sign(pX - bX) * 160, 560, "#f43f5e");
            } else if (z.style === "x_slash") {
              hitPlayerCombo(Math.sign(pX - bX) * 90, -280, "#fff1f2");
            } else if (z.style === "pillar") {
              hitPlayerCombo(Math.sign(pX - bX) * 280, -480, "#fde047");
            } else {
              hitPlayerCombo(Math.sign(pX - bX) * 210, -180, z.color);
            }
          }
          if (z.activeTimer <= 0) nwZones.splice(i, 1);
        }
      }

      // Update Nine-Weapon Projectiles
      for (let i = nwProjectiles.length - 1; i >= 0; i -= 1) {
        const pr = nwProjectiles[i];
        if (!pr) continue;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        const outOfBounds =
          pr.life <= 0 ||
          pr.x < -50 ||
          pr.x > LOGICAL_W + 50 ||
          pr.y < -50 ||
          pr.y > GROUND_Y + 12;
        const pHitH = pCrouching ? 46 : 72;
        const hitPlayer =
          !nwHitEventIds.has(pr.eventId) &&
          rectsOverlap(
            pX - 18,
            pY - pHitH,
            36,
            pHitH,
            pr.x - pr.r,
            pr.y - pr.r,
            pr.r * 2,
            pr.r * 2,
          );

        if (hitPlayer) {
          nwHitEventIds.add(pr.eventId);
          hitPlayerCombo(Math.sign(pr.vx) * 220, -160, pr.color);
          if (pr.explosive) {
            spawnNwZone({
              eventId: `${pr.eventId}-blast`,
              x: pr.x - 110,
              y: Math.min(GROUND_Y - 140, pr.y - 70),
              w: 220,
              h: 140,
              warnTimer: 0.2,
              warnMax: 0.2,
              activeTimer: 0.25,
              activeMax: 0.25,
              style: "shockwave",
              color: "#f43f5e",
              reason: pr.reason,
            });
          }
          nwProjectiles.splice(i, 1);
          continue;
        }
        if (outOfBounds) {
          if (pr.explosive) {
            spawnNwZone({
              eventId: `${pr.eventId}-blast`,
              x: pr.x - 110,
              y: Math.min(GROUND_Y - 140, pr.y - 70),
              w: 220,
              h: 140,
              warnTimer: 0.2,
              warnMax: 0.2,
              activeTimer: 0.25,
              activeMax: 0.25,
              style: "shockwave",
              color: "#f43f5e",
              reason: pr.reason,
            });
          }
          nwProjectiles.splice(i, 1);
        }
      }

      // Update Attack Motes & Hit Rings
      for (let i = attackMotes.length - 1; i >= 0; i -= 1) {
        const mt = attackMotes[i];
        if (!mt) continue;
        mt.x += mt.vx * dt;
        mt.y += mt.vy * dt;
        mt.vy += 260 * dt;
        mt.rot += mt.vrot * dt;
        mt.life -= dt;
        if (mt.life <= 0) attackMotes.splice(i, 1);
      }
      for (let i = hitRings.length - 1; i >= 0; i -= 1) {
        const hr = hitRings[i];
        if (!hr) continue;
        hr.life -= dt;
        if (hr.life <= 0) hitRings.splice(i, 1);
      }
      for (let i = doubleJumpJets.length - 1; i >= 0; i -= 1) {
        const dj = doubleJumpJets[i];
        if (!dj) continue;
        dj.timer -= dt;
        if (dj.timer <= 0) doubleJumpJets.splice(i, 1);
      }

      // Update Domain Background Blend & Nine-Weapon GIF VFXs
      if (bState === "nine_weapon") {
        if (nineWeaponClock < 0.48) {
          bgDomainBlend = Math.min(1, nineWeaponClock / 0.48);
        } else if (nineWeaponClock > NINE_WEAPON_TOTAL_DURATION_SEC - 0.8) {
          bgDomainBlend = Math.max(
            0,
            (NINE_WEAPON_TOTAL_DURATION_SEC - nineWeaponClock) / 0.8,
          );
        } else {
          bgDomainBlend = 1;
        }
      } else {
        bgDomainBlend = Math.max(0, bgDomainBlend - dt * 2.4);
      }

      for (let i = nwGifVfxs.length - 1; i >= 0; i -= 1) {
        const gv = nwGifVfxs[i];
        if (!gv) continue;
        gv.elapsed += dt * 1.9;
        if (gv.elapsed >= gv.duration) nwGifVfxs.splice(i, 1);
      }

      if (bState === "nine_weapon" && dt > 0 && lastBossFrameSource) {
        afterimageTimer -= dt;
        const stNow = getNineWeaponStageAt(nineWeaponClock);
        if (
          afterimageTimer <= 0 &&
          (stNow.id === "pistol" ||
            stNow.id === "spear" ||
            stNow.id === "dual_blades" ||
            stNow.id === "axe" ||
            stNow.id === "greatsword")
        ) {
          afterimageTimer = 0.055;
          nwAfterimages.push({
            source: lastBossFrameSource,
            x: bX,
            y: bY,
            drawW: lastBossDrawW,
            drawH: lastBossDrawH,
            facing: bFacing,
            life: 0.24,
            maxLife: 0.24,
          });
        }
      }
      for (let i = nwAfterimages.length - 1; i >= 0; i -= 1) {
        const ai = nwAfterimages[i];
        if (!ai) continue;
        ai.life -= dt;
        if (ai.life <= 0) nwAfterimages.splice(i, 1);
      }

      // Sky Snowfall during Nine-Weapon Performance (gentle white snowflakes turning red)
      if (bState === "nine_weapon" && dt > 0) {
        const isRedSnow = nineWeaponClock >= 4.65;
        while (nwSnowflakes.length < 60) {
          nwSnowflakes.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * GROUND_Y,
            vx: (Math.random() - 0.5) * 24,
            vy: 30 + Math.random() * 34,
            r: 2 + Math.random() * 2.8,
            red: isRedSnow,
            phase: Math.random() * Math.PI * 2,
          });
        }
        for (const sf of nwSnowflakes) {
          sf.phase += dt * 1.8;
          sf.x += (sf.vx + Math.sin(sf.phase) * 18) * dt;
          sf.y += sf.vy * dt;
          if (sf.y > GROUND_Y) {
            sf.y = -8;
            sf.x = Math.random() * LOGICAL_W;
            sf.red = isRedSnow;
          }
          if (sf.x < 0) sf.x += LOGICAL_W;
          if (sf.x > LOGICAL_W) sf.x -= LOGICAL_W;
        }
      }
      }

      // Update Particles
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        if (!pt) continue;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 320 * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      // --- RENDER ---
      ctx.save();
      if (camZoom > 1.001) {
        const cx = Math.max(
          LOGICAL_W / (2 * camZoom),
          Math.min(LOGICAL_W - LOGICAL_W / (2 * camZoom), camFocusX),
        );
        const cy = Math.max(
          LOGICAL_H / (2 * camZoom),
          Math.min(LOGICAL_H - LOGICAL_H / (2 * camZoom), camFocusY),
        );
        ctx.translate(LOGICAL_W * 0.5, LOGICAL_H * 0.5);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-cx, -cy);
      }
      if (shakeTimer > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeAmp * 2,
          (Math.random() - 0.5) * shakeAmp * 2,
        );
      }

      // 1. Shattered Cave Background + Space-Warp Domain Replacement (unified with Kai & Golden Bug)
      if (bgCave.complete && bgCave.naturalWidth > 0) {
        ctx.drawImage(bgCave, 0, 0, LOGICAL_W, LOGICAL_H);
      } else {
        ctx.fillStyle = "#0b070c";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      if (
        nineWeaponCutsceneStepRef.current !== null ||
        defeatCutsceneStepRef.current !== null
      ) {
        ctx.fillStyle = "rgba(8, 10, 18, 0.45)";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      if (
        bgDomainBlend > 0.01 &&
        imgCrimsonRealmBg.complete &&
        imgCrimsonRealmBg.naturalWidth > 0
      ) {
        if (bgDomainBlend >= 0.995) {
          ctx.drawImage(imgCrimsonRealmBg, 0, 0, LOGICAL_W, LOGICAL_H);
        } else {
          const isEntering = nineWeaponClock < NINE_WEAPON_TOTAL_DURATION_SEC * 0.5;
          if (isEntering) {
            const warpP = bgDomainBlend;
            const warpAmp = (1 - warpP) * 90;
            const slices = 16;
            const sliceH = LOGICAL_H / slices;
            const srcSliceH = imgCrimsonRealmBg.naturalHeight / slices;
            ctx.save();
            ctx.globalAlpha = Math.min(1, warpP * 1.35);
            for (let si = 0; si < slices; si += 1) {
              const shiftX = Math.sin(si * 0.9 + warpP * 42) * warpAmp;
              const scaleY =
                1 + Math.cos(si * 0.7 + warpP * 30) * (1 - warpP) * 0.18;
              ctx.drawImage(
                imgCrimsonRealmBg,
                0,
                si * srcSliceH,
                imgCrimsonRealmBg.naturalWidth,
                srcSliceH,
                shiftX,
                si * sliceH - (sliceH * (scaleY - 1)) / 2,
                LOGICAL_W,
                sliceH * scaleY + 1,
              );
              // Crimson-gold space-warp rift scanline
              if (warpP < 0.85 && si % 2 === 0) {
                ctx.fillStyle = `rgba(244, 63, 94, ${((1 - warpP) * 0.35).toFixed(3)})`;
                ctx.fillRect(0, si * sliceH, LOGICAL_W, 3);
              }
            }
            ctx.restore();
          } else {
            ctx.save();
            ctx.globalAlpha = bgDomainBlend;
            ctx.drawImage(imgCrimsonRealmBg, 0, 0, LOGICAL_W, LOGICAL_H);
            ctx.restore();
          }
        }
      }

      ctx.fillStyle =
        bgDomainBlend > 0.5
          ? "rgba(22, 4, 12, 0.32)"
          : "rgba(18, 4, 10, 0.48)";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 2. Ground Floor (Lava-Rune Stone Floor)
      if (imgFloor.complete && imgFloor.naturalWidth > 0) {
        const fw = imgFloor.naturalWidth;
        const fh = imgFloor.naturalHeight;
        ctx.drawImage(
          imgFloor,
          0,
          fh * 0.34,
          fw,
          fh * 0.51,
          0,
          GROUND_Y - 12,
          LOGICAL_W,
          LOGICAL_H - GROUND_Y + 14,
        );
      } else {
        ctx.fillStyle = "rgba(28, 6, 12, 0.85)";
        ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);
      }

      // 3. Floating Platforms (fade away during Crimson Realm domain takeover)
      const platAlpha = Math.max(0, 1 - bgDomainBlend * 1.45);
      if (platAlpha > 0.02) {
        for (const plat of ARENA_PLATFORMS) {
          ctx.save();
          ctx.globalAlpha = platAlpha;
          ctx.fillStyle = "rgba(30, 12, 18, 0.9)";
          ctx.strokeStyle = "rgba(252, 165, 165, 0.65)";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.w, 18, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
          ctx.fillRect(plat.x + 8, plat.y, plat.w - 16, 4);
          ctx.restore();
        }
      }

      // 4. Spike Hazards (ground-crack glow instead of rectangular warning boxes)
      for (const s of spikes) {
        ctx.save();
        if (s.warnTimer > 0) {
          if (bState !== "nine_weapon") {
            const p = 1 - s.warnTimer / s.warnMax;
            ctx.fillStyle = `rgba(239, 68, 68, ${(0.25 + p * 0.45).toFixed(3)})`;
            ctx.shadowColor = "#ef4444";
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.ellipse(s.x, GROUND_Y + 2, s.w * 0.46, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#fca5a5";
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        } else if (imgBossSpike.complete && imgBossSpike.naturalWidth > 0) {
          const pop = Math.min(1, (1 - s.activeTimer / s.activeMax) * 4 + 0.3);
          const dh = s.h * pop;
          ctx.drawImage(
            imgBossSpike,
            s.x - s.w * 0.72,
            GROUND_Y - dh + 8,
            s.w * 1.44,
            dh,
          );
        }
        ctx.restore();
      }

      // 4.5 Enclosing Perimeter Spikes (grow inward during awaken, then lock as static background)
      if (
        bState === "nine_weapon" &&
        nineWeaponClock >= 0.8 &&
        imgBossSpike.complete &&
        imgBossSpike.naturalWidth > 0
      ) {
        const awakenEnd = 8.0;
        const encloseProg =
          nineWeaponClock < awakenEnd
            ? Math.max(0, Math.min(1, (nineWeaponClock - 0.8) / 6.2))
            : 1;
        if (nineWeaponClock < awakenEnd) {
          nwSpikeSafeLeft = Math.max(60, Math.min(bX, pX) - 105);
          nwSpikeSafeRight = Math.min(LOGICAL_W - 60, Math.max(bX, pX) + 105);
        }
        if (encloseProg > 0.01) {
          const safeLeft = nwSpikeSafeLeft;
          const safeRight = nwSpikeSafeRight;
          const stepW = 68;

          const drawPerimeterSpike = (sx: number, layerIdx: number, totalLayers: number) => {
            const threshold = totalLayers > 1 ? (layerIdx / totalLayers) * 0.85 : 0;
            const pop = Math.max(0, Math.min(1, (encloseProg - threshold) * 4.5));
            if (pop <= 0.01) return;
            const spikeH = (165 + (layerIdx % 2) * 45) * pop;
            const spikeW = 92;
            ctx.save();
            ctx.globalAlpha = Math.min(0.92, pop * 1.1);
            ctx.drawImage(
              imgBossSpike,
              sx - spikeW / 2,
              GROUND_Y - spikeH + 10,
              spikeW,
              spikeH,
            );
            ctx.restore();
          };

          const leftCount = Math.floor(Math.max(0, safeLeft - 36) / stepW);
          for (let li = 0; li < leftCount; li += 1) {
            drawPerimeterSpike(42 + li * stepW, li, Math.max(1, leftCount));
          }

          const rightCount = Math.floor(
            Math.max(0, LOGICAL_W - 36 - safeRight) / stepW,
          );
          for (let ri = 0; ri < rightCount; ri += 1) {
            drawPerimeterSpike(
              LOGICAL_W - 42 - ri * stepW,
              ri,
              Math.max(1, rightCount),
            );
          }
        }
      }

      // 4.8 Nine-Weapon Background GIF VFXs (behind Boss so Boss silhouette stays crisp)
      for (const gv of nwGifVfxs) {
        if (!gv.behindBoss) continue;
        const frame = getGifFrame(gv.asset, gv.elapsed, false);
        if (!frame) continue;
        const { w: sw, h: sh } = getSourceDims(frame);
        const drawH = gv.h;
        const drawW = drawH * (sw / Math.max(1, sh));
        ctx.save();
        if (gv.alpha !== undefined) ctx.globalAlpha = gv.alpha;
        if (gv.additive) {
          ctx.globalCompositeOperation = "lighter";
        }
        ctx.translate(gv.x, gv.y);
        if (gv.dir < 0) ctx.scale(-1, 1);
        ctx.shadowColor = "#f43f5e";
        ctx.shadowBlur = 18;
        ctx.drawImage(frame, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      // 5. Boss Sprite (巨菇根獸形態 + 低血量九相武裝演出)
      {
        let bossSource: CanvasImageSource | null = null;
        let isNineWeaponKnight = false;
        if (bState === "nine_weapon") {
          isNineWeaponKnight = true;
          const st = getNineWeaponStageAt(nineWeaponClock);
          const lt = nineWeaponClock - st.startSec;
          const nwAnimT = bAnimElapsed * 2.25;
          if (st.id === "awaken") {
            bossSource =
              lt < 0.55
                ? getGifFrame(gifTransform, nwAnimT, false)
                : getGifFrame(gifKnightLookSnow, Math.max(0, lt - 0.55) * 0.38, false);
          } else if (st.id === "bow") {
            bossSource = getGifFrame(gifKnightBow, nwAnimT, true);
          } else if (st.id === "pistol") {
            bossSource = getGifFrame(gifKnightPistol, nwAnimT, true);
          } else if (st.id === "whip") {
            bossSource = getGifFrame(gifKnightWhipSpear, Math.min(0.62, lt * 1.0), false);
          } else if (st.id === "spear") {
            bossSource = getGifFrame(gifKnightSpear, nwAnimT, false);
          } else if (st.id === "dual_blades") {
            bossSource = getGifFrame(gifKnightDualFist, nwAnimT, true);
          } else if (st.id === "gauntlets") {
            bossSource =
              lt < 0.3
                ? getGifFrame(gifKnightCombo, nwAnimT, true)
                : getGifFrame(gifKnightDualFist, nwAnimT, true);
          } else if (st.id === "hammer") {
            bossSource = getGifFrame(gifKnightHammer, nwAnimT, true);
          } else if (st.id === "axe") {
            bossSource = getGifFrame(gifKnightGreataxe, nwAnimT, true);
          } else if (st.id === "greatsword") {
            bossSource =
              lt >= 0.95
                ? getGifFrame(gifKnightNineGrid, nwAnimT, false)
                : getGifFrame(gifKnightGreatsword, nwAnimT, true);
          } else {
            // Reverse-play transform GIF: Knight armor fractures & reverts back into Beast before collapse
            bossSource = getGifFrame(gifTransform, lt * 1.25, false, true);
          }
        } else if (bState === "defeat") {
          bossSource = getGifFrame(gifBeastCollapse, bAnimElapsed, false);
        } else if (bState === "intro" || bState === "roar") {
          bossSource = getGifFrame(gifBeastRoar, bAnimElapsed * 1.45, true);
        } else if (bState === "lunge") {
          bossSource = getGifFrame(gifBeastRun, bAnimElapsed * 1.55, true);
        } else if (bState === "claw") {
          bossSource = getGifFrame(gifBeastClaw, bAnimElapsed * 1.45, false);
        } else if (bState === "tentacle") {
          bossSource = getGifFrame(gifBeastTentacle, bAnimElapsed * 1.45, false);
        } else {
          bossSource = getGifFrame(gifBeastWalk, bAnimElapsed * 1.4, true);
        }

        // Render Boss Afterimages during Nine-Weapon dashes/leaps (fast additive tint, no expensive ctx.filter)
        for (const ai of nwAfterimages) {
          ctx.save();
          ctx.globalAlpha = (ai.life / ai.maxLife) * 0.36;
          ctx.globalCompositeOperation = "lighter";
          ctx.translate(ai.x, ai.y);
          if (ai.facing < 0) ctx.scale(-1, 1);
          ctx.drawImage(
            ai.source,
            -ai.drawW / 2,
            -ai.drawH + 22,
            ai.drawW,
            ai.drawH,
          );
          ctx.restore();
        }

        if (bossSource) {
          const { w: srcW, h: srcH } = getSourceDims(bossSource);
          const bob =
            bState === "idle" || bState === "walk"
              ? Math.sin(now * 0.0045) * 4
              : 0;
          const isSpearStage =
            bState === "nine_weapon" &&
            getNineWeaponStageAt(nineWeaponClock).id === "spear";
          const drawH = isSpearStage ? 475 : isNineWeaponKnight ? 385 : 325;
          const drawW = drawH * (srcW / Math.max(1, srcH));
          const footOffset = isSpearStage ? 52 : isNineWeaponKnight ? 22 : 34;
          lastBossFrameSource = bossSource;
          lastBossDrawW = drawW;
          lastBossDrawH = drawH;
          ctx.save();
          if (bState === "defeat") {
            ctx.globalAlpha = Math.max(0, Math.min(1, victoryTimer / 0.35));
          }
          ctx.translate(bX, bY + bob);
          // All Boss GIF animations face right (+1) by default; flip when facing left (-1)
          if (bFacing < 0) ctx.scale(-1, 1);
          ctx.shadowColor = isNineWeaponKnight
            ? "rgba(244, 63, 94, 0.72)"
            : "rgba(239, 68, 68, 0.55)";
          ctx.shadowBlur = isNineWeaponKnight ? 28 : 22;
          if (bHitFlash > 0) {
            ctx.filter = "brightness(1.85) saturate(1.4)";
          }
          ctx.drawImage(
            bossSource,
            -drawW / 2,
            -drawH + footOffset,
            drawW,
            drawH,
          );
          ctx.restore();
        }
      }

      // 6. Claw Sweep Hazards (hand/claw-only VFX, no rectangular warning boxes)
      for (const c of claws) {
        ctx.save();
        if (c.warnTimer > 0) {
          const p = 1 - c.warnTimer / c.warnMax;
          const handX = bX + (c.fromLeft ? 58 : -58);
          const handY = c.y + c.h * 0.42;
          ctx.globalAlpha = 0.4 + p * 0.6;
          ctx.strokeStyle = "#fca5a5";
          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.5;
          const r = 18 + (1 - p) * 20;
          ctx.beginPath();
          ctx.moveTo(handX - r, handY);
          ctx.lineTo(handX + r, handY);
          ctx.moveTo(handX, handY - r);
          ctx.lineTo(handX, handY + r);
          ctx.stroke();
        } else {
          if (imgBossClaw.complete && imgBossClaw.naturalWidth > 0) {
            ctx.save();
            ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
            if (!c.fromLeft) ctx.scale(-1, 1);
            ctx.drawImage(imgBossClaw, -c.w / 2, -c.h / 2, c.w, c.h);
            ctx.restore();
          }
          const clawProg = (1 - c.activeTimer / c.activeMax) * 0.7;
          const clawFxFrame = getGifFrame(gifFxBeastClawSlash, clawProg, false);
          if (clawFxFrame) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
            if (!c.fromLeft) ctx.scale(-1, 1);
            ctx.drawImage(clawFxFrame, -c.w * 0.45, -c.h * 0.65, c.w * 0.9, c.h * 1.3);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 7. Crimson Fungal Beam Hazards (fires directly from Boss's mouth, no rectangular warning boxes)
      for (const bm of beams) {
        ctx.save();
        const mouthX = bm.originX;
        const mouthY = bm.y + bm.h / 2;
        const endX = bm.fromLeft ? LOGICAL_W : 0;
        if (bm.warnTimer > 0) {
          const p = 1 - bm.warnTimer / bm.warnMax;
          const orbR = 12 + p * 18;
          const orbGrad = ctx.createRadialGradient(mouthX, mouthY, 2, mouthX, mouthY, orbR);
          orbGrad.addColorStop(0, "#ffffff");
          orbGrad.addColorStop(0.45, "#fb7185");
          orbGrad.addColorStop(1, "rgba(225, 29, 72, 0)");
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(mouthX, mouthY, orbR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(254, 202, 202, ${(0.35 + p * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1.5 + p * 2.5;
          ctx.beginPath();
          ctx.moveTo(mouthX, mouthY);
          ctx.lineTo(endX, mouthY);
          ctx.stroke();
        } else {
          const beamLen = Math.max(120, Math.abs(endX - mouthX) + 40);
          const beamProg = (1 - bm.activeTimer / bm.activeMax) * 0.85;
          const beamFrame = getGifFrame(gifFxMouthBeam, beamProg, true);
          if (beamFrame) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.shadowColor = "#ef4444";
            ctx.shadowBlur = 28;
            ctx.translate(mouthX, mouthY);
            if (!bm.fromLeft) ctx.scale(-1, 1);
            ctx.drawImage(beamFrame, 0, -bm.h * 1.05, beamLen, bm.h * 2.1);
            ctx.restore();
          }

          const flareGrad = ctx.createRadialGradient(mouthX, mouthY, 4, mouthX, mouthY, 52);
          flareGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
          flareGrad.addColorStop(0.45, "rgba(244, 63, 94, 0.7)");
          flareGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = flareGrad;
          ctx.beginPath();
          ctx.arc(mouthX, mouthY, 52, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7.6 Nine-Weapon Zones & Projectiles (cinematic weapon-specific VFX, no rectangular warning boxes)
      for (const z of nwZones) {
        if (z.warnTimer > 0) continue;
        ctx.save();
        {
          const p = z.activeTimer / Math.max(0.01, z.activeMax);
          const prog = 1 - p;
          const cx = z.x + z.w / 2;
          const cy = z.y + z.h / 2;
          ctx.globalAlpha = Math.min(1, p * 1.6);
          ctx.shadowColor = z.color;
          ctx.shadowBlur = z.style === "pillar" ? 38 : 24;

          if (z.style === "whip" || z.style === "pull") {
            // Sweeping crimson whip arc
            ctx.strokeStyle = z.color;
            ctx.lineWidth = 14 * p + 4;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(z.x, cy + Math.sin(prog * 8) * 28);
            ctx.quadraticCurveTo(cx, z.y + 12, z.x + z.w, cy - 18);
            ctx.stroke();
            ctx.strokeStyle = "#fff1f2";
            ctx.lineWidth = 4;
            ctx.stroke();
          } else if (z.style === "x_slash") {
            // Crisscrossing dual-blade X-slashes
            ctx.strokeStyle = z.color;
            ctx.lineWidth = 14;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(z.x + 24, z.y + 20);
            ctx.lineTo(z.x + z.w - 24, z.y + z.h - 20);
            ctx.moveTo(z.x + z.w - 24, z.y + 20);
            ctx.lineTo(z.x + 24, z.y + z.h - 20);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 4.5;
            ctx.stroke();
          } else if (z.style === "whirlwind") {
            // Spinning axe storm rings
            for (let ring = 0; ring < 3; ring += 1) {
              const rx = z.w * (0.32 + ring * 0.12);
              const ry = z.h * (0.22 + ring * 0.08);
              const rot = prog * Math.PI * 4 + ring * 1.1;
              ctx.strokeStyle = ring === 1 ? "#fff1f2" : z.color;
              ctx.lineWidth = ring === 1 ? 5 : 10;
              ctx.beginPath();
              ctx.ellipse(cx, cy, rx, ry, 0, rot, rot + Math.PI * 1.35);
              ctx.stroke();
            }
          } else if (z.style === "shockwave") {
            // Expanding concentric impact rings
            const rad = (z.w * 0.55) * (0.45 + prog * 0.65);
            ctx.strokeStyle = z.color;
            ctx.lineWidth = 12 * p + 3;
            ctx.beginPath();
            ctx.ellipse(cx, z.y + z.h - 14, rad, Math.max(18, z.h * 0.25), 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = 4;
            ctx.stroke();
          } else if (z.style === "pillar") {
            // Massive vertical judgment beam + core
            const beamGrad = ctx.createLinearGradient(z.x, 0, z.x + z.w, 0);
            beamGrad.addColorStop(0, "rgba(225, 29, 72, 0)");
            beamGrad.addColorStop(0.2, "rgba(244, 63, 94, 0.9)");
            beamGrad.addColorStop(0.5, "rgba(255, 241, 242, 1)");
            beamGrad.addColorStop(0.8, "rgba(244, 63, 94, 0.9)");
            beamGrad.addColorStop(1, "rgba(225, 29, 72, 0)");
            ctx.fillStyle = beamGrad;
            ctx.fillRect(z.x, z.y, z.w, z.h);
            ctx.fillStyle = "rgba(254, 240, 138, 0.65)";
            ctx.fillRect(cx - z.w * 0.14, z.y, z.w * 0.28, z.h);
          } else if (z.style === "rain") {
            // High-speed falling feathered crimson arrows
            for (let k = 0; k < 4; k += 1) {
              const ax = z.x + 18 + k * ((z.w - 36) / 3);
              const ay = z.y + ((prog * 1.35 + k * 0.2) % 1) * (z.h - 30);
              const tailGrad = ctx.createLinearGradient(ax, ay - 95, ax, ay);
              tailGrad.addColorStop(0, "rgba(0,0,0,0)");
              tailGrad.addColorStop(0.65, "rgba(251, 113, 133, 0.78)");
              tailGrad.addColorStop(1, "#fef08a");
              ctx.strokeStyle = tailGrad;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(ax, ay - 95);
              ctx.lineTo(ax, ay);
              ctx.stroke();

              // Arrowhead
              ctx.fillStyle = "#fff1f2";
              ctx.beginPath();
              ctx.moveTo(ax, ay + 14);
              ctx.lineTo(ax - 6, ay - 2);
              ctx.lineTo(ax + 6, ay - 2);
              ctx.closePath();
              ctx.fill();
            }
          } else {
            // Crescent slash / launch arc
            ctx.strokeStyle = z.color;
            ctx.lineWidth = 16 * p + 6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(
              cx,
              cy,
              Math.min(z.w, z.h) * 0.45,
              z.style === "launch" ? -Math.PI * 0.85 : -Math.PI * 0.35,
              z.style === "launch" ? -Math.PI * 0.15 : Math.PI * 0.35,
            );
            ctx.stroke();
            ctx.strokeStyle = "#fff1f2";
            ctx.lineWidth = 5;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      for (const pr of nwProjectiles) {
        ctx.save();
        const ang = Math.atan2(pr.vy, pr.vx);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(ang);
        if (pr.kind === "arrow") {
          // Tapered crimson-gold energy trail + feathered arrow
          const trail = ctx.createLinearGradient(-72, 0, 10, 0);
          trail.addColorStop(0, "rgba(0,0,0,0)");
          trail.addColorStop(0.6, "rgba(244, 63, 94, 0.7)");
          trail.addColorStop(1, "#fef08a");
          ctx.fillStyle = trail;
          ctx.beginPath();
          ctx.moveTo(10, -5);
          ctx.lineTo(-72, 0);
          ctx.lineTo(10, 5);
          ctx.closePath();
          ctx.fill();

          ctx.shadowColor = "#f43f5e";
          ctx.shadowBlur = 16;
          ctx.strokeStyle = "#fda4af";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(14, 0);
          ctx.stroke();

          ctx.fillStyle = "#fff1f2";
          ctx.beginPath();
          ctx.moveTo(24, 0);
          ctx.lineTo(6, -7);
          ctx.lineTo(10, 0);
          ctx.lineTo(6, 7);
          ctx.closePath();
          ctx.fill();
        } else {
          // High-velocity plasma tracer & explosive orb
          const trail = ctx.createLinearGradient(-85, 0, 0, 0);
          trail.addColorStop(0, "rgba(0,0,0,0)");
          trail.addColorStop(0.5, "rgba(244, 63, 94, 0.8)");
          trail.addColorStop(1, "#fef08a");
          ctx.fillStyle = trail;
          ctx.beginPath();
          ctx.moveTo(0, -pr.r * 0.65);
          ctx.lineTo(-85, 0);
          ctx.lineTo(0, pr.r * 0.65);
          ctx.closePath();
          ctx.fill();

          ctx.shadowColor = "#f43f5e";
          ctx.shadowBlur = 26;
          ctx.fillStyle = "#fb7185";
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff1f2";
          ctx.beginPath();
          ctx.arc(3, 0, pr.r * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      // 7.5 Tentacle Forelimb Hazards (hand/claw-streak VFX, no rectangular warning boxes)
      for (const tn of tentacles) {
        ctx.save();
        const originX = tn.fromLeft ? tn.x : tn.x + tn.w;
        const midY = tn.y + tn.h * 0.5;
        if (tn.warnTimer > 0) {
          const p = 1 - tn.warnTimer / tn.warnMax;
          ctx.fillStyle = `rgba(251, 113, 133, ${(0.35 + p * 0.55).toFixed(3)})`;
          ctx.shadowColor = "#f43f5e";
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(originX, midY, 10 + p * 12, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const prog = (1 - tn.activeTimer / tn.activeMax) * 0.7;
          const tentacleFrame = getGifFrame(gifFxTentacleLash, prog, false);
          if (tentacleFrame) {
            ctx.save();
            ctx.shadowColor = "#f43f5e";
            ctx.shadowBlur = 20;
            ctx.translate(originX, midY);
            if (!tn.fromLeft) ctx.scale(-1, 1);
            ctx.drawImage(tentacleFrame, 0, -tn.h * 0.78, tn.w, tn.h * 1.56);
            ctx.restore();
          }
        }
        ctx.restore();
      }
      // 7.7 Nine-Weapon Foreground GIF VFX Overlays
      for (const gv of nwGifVfxs) {
        if (gv.behindBoss) continue;
        const frame = getGifFrame(gv.asset, gv.elapsed, false);
        if (!frame) continue;
        const { w: sw, h: sh } = getSourceDims(frame);
        const drawH = gv.h;
        const drawW = drawH * (sw / Math.max(1, sh));
        ctx.save();
        if (gv.alpha !== undefined) ctx.globalAlpha = gv.alpha;
        if (gv.additive) {
          ctx.globalCompositeOperation = "lighter";
        }
        ctx.translate(gv.x, gv.y);
        if (gv.dir < 0) ctx.scale(-1, 1);
        ctx.shadowColor = "#f43f5e";
        ctx.shadowBlur = 18;
        ctx.drawImage(frame, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      {
        const isAttacking = pAttackAnimTimer > 0;
        const isDashing = pDashTimer > 0;
        const isMoving = Math.abs(pVx) > 20;
        pCrouchBlend += ((pCrouching ? 1 : 0) - pCrouchBlend) * Math.min(1, dt * 18);
        const renderFacing = isAttacking ? pAttackFacing : pFacing;
        const hasRealCrouch = Boolean(
          imgPlayerCrouch && imgPlayerCrouch.complete && imgPlayerCrouch.naturalWidth > 0,
        );
        const hasDoubleJump = Boolean(
          imgPlayerDoubleJump &&
            imgPlayerDoubleJump.complete &&
            imgPlayerDoubleJump.naturalWidth > 0,
        );
        const pImg = isAttacking
          ? imgPlayerAttack
          : isDashing
            ? imgPlayerWalk
            : !pOnGround
              ? pJumpsLeft <= 0 && hasDoubleJump
                ? imgPlayerDoubleJump!
                : imgPlayerJump
              : pCrouching && hasRealCrouch
                ? imgPlayerCrouch!
                : isMoving
                  ? imgPlayerWalk
                  : imgPlayerBase;
        const usingRealCrouch = Boolean(hasRealCrouch && pImg === imgPlayerCrouch);
        const activeAttackGif = isAttacking
          ? pAttackStyle === "uppercut"
            ? gifPlayerAtkUppercut
            : pAttackStyle === "thrust"
              ? gifPlayerAtkThrust
              : gifPlayerAtkSpin
          : null;
        const atkProg = isAttacking
          ? Math.max(0, Math.min(1, (0.34 - pAttackAnimTimer) / 0.34))
          : 0;
        const atkGifFrame =
          activeAttackGif && activeAttackGif.frames.length > 0
            ? getGifFrame(
                activeAttackGif,
                atkProg * Math.max(0.25, activeAttackGif.totalDurationMs / 1000),
                false,
              )
            : null;
        const isIdleState =
          !isAttacking &&
          !isDashing &&
          pOnGround &&
          !(pCrouching && hasRealCrouch) &&
          !isMoving;
        const idleGifFrame =
          isIdleState && gifPlayerIdle.frames.length > 0
            ? getGifFrame(gifPlayerIdle, now / 1000, true)
            : null;
        const playerDrawSource: CanvasImageSource | null =
          atkGifFrame ??
          idleGifFrame ??
          (pImg.complete && pImg.naturalWidth > 0 ? pImg : null);
        if (playerDrawSource) {
          ctx.save();
          if (pInvuln > 0 && Math.floor(now * 0.025) % 2 === 0) {
            ctx.globalAlpha = 0.45;
          }
          const crouchAmt = usingRealCrouch ? 0 : pCrouchBlend;
          const bounce =
            pOnGround && isMoving && !isDashing
              ? Math.abs(Math.sin(pWalkPhase)) * (crouchAmt > 0.3 ? 3 : 6)
              : 0;
          const runLean = pOnGround && isMoving && !isDashing ? 0.07 : 0;
          const airStretchX = !pOnGround ? (pVy < -40 ? -0.07 : pVy > 60 ? 0.05 : 0) : 0;
          const airStretchY = !pOnGround ? (pVy < -40 ? 0.1 : pVy > 60 ? -0.05 : 0) : 0;
          const airTilt = !pOnGround ? Math.max(-0.16, Math.min(0.18, pVy * 0.00024)) : 0;
          let sx = 1 + pLandSquash - pJumpStretch * 0.65 + airStretchX + crouchAmt * 0.16;
          let sy = 1 - pLandSquash * 0.85 + pJumpStretch + airStretchY - crouchAmt * 0.33;
          let rot = runLean + airTilt + crouchAmt * 0.12;
          let lungeShift = 0;
          let attackLift = 0;
          if (isDashing) {
            sx = 1.16;
            sy = 0.88;
            rot = 0.24;
            lungeShift = renderFacing * 8;
          }
          if (isAttacking) {
            if (pComboStep === 2) {
              lungeShift = renderFacing * 22;
              rot = 0.16;
              sx = 1.09 * (1 + crouchAmt * 0.1);
              sy = 0.93 * (1 - crouchAmt * 0.25);
            } else if (pComboStep === 1) {
              lungeShift = renderFacing * 15;
              rot = -0.1;
              attackLift = crouchAmt > 0.3 ? 2 : 6;
            } else {
              lungeShift = renderFacing * 12;
              rot = 0.08;
            }
          }
          const { w: pSw, h: pSh } = getSourceDims(playerDrawSource);
          const isUsingAtkGif = Boolean(atkGifFrame);
          const isUsingIdleGif = Boolean(!atkGifFrame && idleGifFrame);
          const pIsSheet = !isUsingAtkGif && !isUsingIdleGif && pSw > pSh * 1.4;
          const pFrameCount = pIsSheet ? 4 : 1;
          const pFrameW = pSw / pFrameCount;
          const pFrameIdx = pIsSheet
            ? isDashing
              ? 0
              : ((Math.floor(pWalkPhase / 1.45) % pFrameCount) + pFrameCount) % pFrameCount
            : 0;
          const isUsingDoubleJump = Boolean(hasDoubleJump && pImg === imgPlayerDoubleJump);
          const drawH = isUsingAtkGif
            ? 128
            : isUsingIdleGif
              ? 114
              : usingRealCrouch
                ? 88
                : isUsingDoubleJump
                  ? 113
                  : isAttacking
                    ? 106
                    : isBoy
                      ? 108
                      : 106;
          const drawW = drawH * (pFrameW / Math.max(1, pSh));
          ctx.translate(
            pX + lungeShift,
            pY + (isUsingAtkGif ? 10 : isUsingIdleGif ? 4 : 2) - bounce - attackLift,
          );
          ctx.scale(renderFacing * sx, sy);
          if (!isUsingAtkGif && !isUsingIdleGif && rot !== 0) ctx.rotate(rot);
          if (isDashing) {
            ctx.save();
            ctx.strokeStyle = isBoy ? "rgba(253, 224, 71, 0.72)" : "rgba(251, 113, 133, 0.72)";
            ctx.lineWidth = 2.4;
            ctx.lineCap = "round";
            for (let slIdx = 0; slIdx < 3; slIdx += 1) {
              const ly = -drawH * (0.28 + slIdx * 0.24);
              ctx.beginPath();
              ctx.moveTo(-drawW * 0.42, ly);
              ctx.lineTo(-drawW * 0.95 - slIdx * 10, ly);
              ctx.stroke();
            }
            ctx.restore();
          }
          ctx.imageSmoothingEnabled = false;
          ctx.shadowColor = isAttacking
            ? "rgba(253, 224, 71, 0.65)"
            : isDashing
              ? "rgba(186, 230, 253, 0.75)"
              : "rgba(251, 191, 36, 0.42)";
          ctx.shadowBlur = isAttacking || isDashing ? 18 : 12;
          ctx.drawImage(
            playerDrawSource,
            pFrameIdx * pFrameW,
            0,
            pFrameW,
            pSh,
            -drawW / 2,
            -drawH,
            drawW,
            drawH,
          );
          ctx.restore();
        }
      }

      // 9. Character-Themed Layered Energy Wave & Shockwave Ripple VFX (Unified with Expedition)
      const isGirl = !isBoy;
      for (const sl of slashes) {
        const p = Math.max(0, sl.timer / sl.maxTimer);
        const expand = 1 - p;
        const isFinisher = sl.comboStep === 2;
        const travelX = sl.x + sl.dir * (18 + expand * (isFinisher ? 68 : 48));
        const primary = isGirl
          ? isFinisher
            ? "#fde047"
            : "#fb7185"
          : isFinisher
            ? "#fde047"
            : "#fb923c";
        const secondary = isGirl ? "#f43f5e" : "#f59e0b";

        ctx.save();
        ctx.translate(travelX, sl.y);
        ctx.scale(sl.dir, 1);

        // 1) Soft luminous aura pulse
        const auraR = (isFinisher ? 66 : 48) + expand * 28;
        const auraGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
        auraGrad.addColorStop(0, `rgba(255, 255, 255, ${0.42 * p})`);
        auraGrad.addColorStop(
          0.45,
          isGirl
            ? `rgba(251, 113, 133, ${0.32 * p})`
            : `rgba(251, 146, 60, ${0.34 * p})`,
        );
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();

        // 2) Concentric expanding elliptical shockwave ripples
        const rippleCount = isFinisher ? 4 : 3;
        for (let r = 0; r < rippleCount; r += 1) {
          const lag = Math.max(0, expand - r * 0.14);
          if (lag <= 0) continue;
          const rx = 10 + lag * (isFinisher ? 42 : 30);
          const ry = 18 + lag * (isFinisher ? 54 : 40);
          ctx.globalAlpha = Math.max(0, p * (1 - r * 0.22));
          ctx.strokeStyle = r === 0 ? "#ffffff" : r === 1 ? primary : secondary;
          ctx.shadowColor = primary;
          ctx.shadowBlur = r === 0 ? 16 : 10;
          ctx.lineWidth = Math.max(1, (3.2 - r * 0.6) * p);
          ctx.beginPath();
          ctx.ellipse(r * -8, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3) Forward directional pressure wavefront & speed-streamlines
        ctx.globalAlpha = Math.min(1, p * 1.25);
        ctx.strokeStyle = "#ffffff";
        ctx.shadowColor = primary;
        ctx.shadowBlur = 14;
        ctx.lineWidth = (isFinisher ? 3.2 : 2.2) * p;
        ctx.lineCap = "round";
        const frontH = (isFinisher ? 44 : 32) + expand * 14;
        ctx.beginPath();
        ctx.moveTo(4, -frontH);
        ctx.quadraticCurveTo(28 + expand * 14, 0, 4, frontH);
        ctx.stroke();

        for (let s = -1; s <= 1; s += 1) {
          const sy = s * (isFinisher ? 20 : 14);
          const len = (isFinisher ? 36 : 26) * p;
          ctx.globalAlpha = p * 0.75;
          ctx.strokeStyle = s === 0 ? "#fef08a" : primary;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-6, sy);
          ctx.lineTo(-6 - len, sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Upgraded Comet Fireball (Boy) / Autumn Wind Crescent (Girl)
      for (const fb of fireballs) {
        const dir = fb.vx >= 0 ? 1 : -1;
        ctx.save();
        const tailLen = 58;
        const tailGrad = ctx.createLinearGradient(
          fb.x - dir * tailLen,
          fb.y,
          fb.x,
          fb.y,
        );
        tailGrad.addColorStop(0, "rgba(0,0,0,0)");
        tailGrad.addColorStop(
          0.6,
          isGirl ? "rgba(251, 113, 133, 0.72)" : "rgba(249, 115, 22, 0.78)",
        );
        tailGrad.addColorStop(1, "#fef08a");
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(fb.x, fb.y - 9);
        ctx.lineTo(fb.x - dir * tailLen, fb.y);
        ctx.lineTo(fb.x, fb.y + 9);
        ctx.closePath();
        ctx.fill();

        ctx.translate(fb.x, fb.y);
        ctx.scale(dir, 1);
        ctx.shadowColor = isGirl ? "#f43f5e" : "#f59e0b";
        ctx.shadowBlur = 16;
        ctx.fillStyle = isGirl ? "#fb7185" : "#fde047";
        ctx.beginPath();
        ctx.arc(0, 0, fb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(2, 0, fb.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Swirling Attack Motes (Autumn Leaves / Lantern Embers) & Finisher Hit Rings
      for (const mt of attackMotes) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, mt.life * 2));
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.rot);
        ctx.fillStyle = mt.color;
        ctx.shadowColor = mt.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.ellipse(0, 0, mt.size, mt.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const hr of hitRings) {
        const p = Math.max(0, hr.life / hr.maxLife);
        const r = hr.maxR * (1 - p * 0.65);
        ctx.save();
        ctx.globalAlpha = p * 0.85;
        ctx.strokeStyle = hr.color;
        ctx.shadowColor = hr.color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 3.5 * p;
        ctx.beginPath();
        ctx.arc(hr.x, hr.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Nine-Weapon Sky Snowfall (Batched single-path circular flakes: white -> red)
      if (bState === "nine_weapon" && nwSnowflakes.length > 0) {
        const isRedSnow = nineWeaponClock >= 4.65;
        ctx.save();
        ctx.globalAlpha = isRedSnow ? 0.88 : 0.82;
        ctx.fillStyle = isRedSnow ? "#f43f5e" : "#f8fafc";
        ctx.beginPath();
        for (const sf of nwSnowflakes) {
          ctx.moveTo(sf.x + sf.r, sf.y);
          ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }

      // Double-Jump Air-Jet Propulsion Burst
      for (const dj of doubleJumpJets) {
        const p = Math.max(0, dj.timer / dj.maxTimer);
        const expand = 1 - p;
        const djFrame =
          gifDoubleJumpJet.frames.length > 0
            ? getGifFrame(
                gifDoubleJumpJet,
                expand * Math.max(0.25, gifDoubleJumpJet.totalDurationMs / 1000),
                false,
              )
            : null;
        if (djFrame) {
          const { w: sw, h: sh } = getSourceDims(djFrame);
          const dh = 98;
          const dw = dh * (sw / Math.max(1, sh));
          ctx.save();
          ctx.globalAlpha = Math.min(1, p * 1.4);
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(djFrame, dj.x - dw / 2, dj.y - 12, dw, dh);
          ctx.restore();
          continue;
        }
        const accent = isBoy ? "#fde047" : "#fb7185";
        ctx.save();
        ctx.globalAlpha = p;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3 * p + 1;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 8, 16 + expand * 38, 6 + expand * 12, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2 * p;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 18, 10 + expand * 24, 4 + expand * 8, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Downward jet streaks beneath feet
        ctx.lineCap = "round";
        for (const [idx, ox] of [-14, -5, 5, 14].entries()) {
          ctx.strokeStyle = idx === 1 || idx === 2 ? "#ffffff" : accent;
          ctx.lineWidth = idx === 1 || idx === 2 ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(dj.x + ox * 0.6, dj.y + 2);
          ctx.lineTo(dj.x + ox * (1.2 + expand * 0.8), dj.y + 18 + expand * 34);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 10. Particles
      for (const pt of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (flashAlpha > 0) {
        ctx.fillStyle = flashColor;
        ctx.globalAlpha = flashAlpha;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Impact Frame (high-contrast black/crimson silhouette flash on devastating hits)
      if (impactFrameTimer > 0) {
        ctx.fillStyle = "rgba(12, 2, 6, 0.72)";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = "rgba(255, 241, 242, 0.25)";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Cinematic letterbox bars during nine_weapon finisher performance
      if (bState === "nine_weapon") {
        ctx.fillStyle = "rgba(6, 2, 6, 0.92)";
        ctx.fillRect(0, 0, LOGICAL_W, 34);
        ctx.fillRect(0, LOGICAL_H - 34, LOGICAL_W, 34);
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      audioEngine.setBgmVolume(0.75);
      gifDecodeCancelled = true;
      for (const asset of gifAssetsToCleanup) {
        for (const bmp of asset.frames) {
          bmp.close();
        }
        asset.frames.length = 0;
      }
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
    };
  }, [bossMaxHp, maxPlayerHp, playerGender]);

  const hpPct = Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100));

  return (
    <div className="fixed inset-0 z-[66] flex select-none items-center justify-center overflow-hidden bg-[#050811]/94 p-1.5 backdrop-blur-sm sm:p-3">
      <div
        className={`relative my-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-[min(97vw,max(320px,calc((100dvh-7.25rem)*16/9)))] flex-col overflow-hidden rounded-2xl border border-red-500/45 bg-[#09050a] shadow-[0_28px_90px_rgba(220,38,38,0.45)] sm:max-h-[calc(100dvh-1.5rem)] sm:rounded-3xl ${
          awakenRedText?.angry ? "animate-boss-quake" : ""
        }`}
      >
        {/* Top HUD (hidden during cinematic nine-weapon takeover) */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-red-500/25 bg-[#12070d]/95 px-4 py-2.5 text-xs text-parchment transition-opacity duration-300 ${
            isCinematicFinisher ? "pointer-events-none opacity-25" : "opacity-100"
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-red-400/50 bg-red-500/20 px-2.5 py-0.5 font-bold tracking-wider text-red-200">
              2D 最終決戰
            </span>
            <div className="flex items-center gap-1" aria-label="玩家血量">
              {Array.from({ length: maxPlayerHp }).map((_, idx) => (
                <span
                  key={idx}
                  className={`text-base ${
                    idx < playerHp ? "text-rose-400" : "text-slate-600"
                  }`}
                >
                  ♥
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-1 flex-col items-center px-2">
            <div className="flex w-full max-w-md items-center justify-between text-[11px] font-bold tracking-wider text-red-200">
              <span>終焉殘軀・巨菇根獸</span>
              <span>
                {bossHp} / {bossMaxHp}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full max-w-md overflow-hidden rounded-full border border-red-400/40 bg-black/70">
              <div
                className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-amber-400 transition-all duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="text-[11px] font-semibold text-amber-200/90">
              {activeSkillLabel ? `⚠ ${activeSkillLabel}` : "狂暴殘軀交戰中"}
            </div>
            {onEscape && !victoryBeat && (
              <button
                type="button"
                onClick={() => setEscapeConfirmOpen(true)}
                className="cursor-pointer rounded-lg border border-amber-300/45 bg-amber-950/55 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:border-amber-200 hover:bg-amber-900/70"
                title="從單獨逃生口暫時撤離 2D 狂暴階段"
              >
                逃生口
              </button>
            )}
          </div>
        </div>

        {/* 16:9 Canvas Stage */}
        <div className="relative aspect-[16/9] w-full bg-black">
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-crosshair object-contain"
          />

          {/* Boss Entrance & Finisher Reveal (Unified AreaRevealOverlay) */}
          {bossTitleReveal && (
            <AreaRevealOverlay
              reveal={bossTitleReveal}
              onDone={() => setBossTitleReveal(null)}
            />
          )}

          {/* Nine-Weapon Pre-Cast Cutscene (matches Kai's White King Flash) */}
          {nineWeaponCutsceneStep !== null &&
            (() => {
              const slide = NINE_WEAPON_CUTSCENE_SLIDES[nineWeaponCutsceneStep];
              if (!slide) return null;
              const isLast =
                nineWeaponCutsceneStep + 1 >= NINE_WEAPON_CUTSCENE_SLIDES.length;
              const portraitSrc =
                slide.portrait === "beast"
                  ? SCENE_ASSETS.boss2dBeastIdlePng
                  : SCENE_ASSETS.boss2dKnightIdlePng;
              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/90 via-black/40 to-transparent"
                >
                  <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                    <div className="relative flex h-full items-end justify-center sm:h-auto">
                      <div
                        aria-hidden="true"
                        className="absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full bg-[radial-gradient(circle,rgba(244,63,94,0.48)_0%,rgba(220,38,38,0.22)_55%,transparent_75%)] blur-2xl sm:bottom-4 sm:size-[26cqw]"
                      />
                      <img
                        src={portraitSrc}
                        alt={slide.speaker}
                        draggable={false}
                        className="animate-fade-in-story pointer-events-none relative z-10 h-[90%] w-auto max-w-[90vw] select-none object-contain drop-shadow-[0_14px_38px_rgba(244,63,94,0.45)] sm:-mb-[4cqw] sm:h-[32cqw] sm:max-h-[26rem]"
                      />
                    </div>
                  </div>
                  <CutsceneDialogueBox
                    accent="crimson"
                    compact
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20"
                  >
                    <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                      <div
                        key={nineWeaponCutsceneStep}
                        className="animate-fade-in-story min-w-0 flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`${CUTSCENE_BADGE_CLASS} border-rose-300/70 bg-rose-500/20 px-2.5 py-0.5 text-[11px] text-rose-100 sm:px-3 sm:text-xs`}
                          >
                            {slide.speaker}
                          </span>
                          <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                            {nineWeaponCutsceneStep + 1} /{" "}
                            {NINE_WEAPON_CUTSCENE_SLIDES.length}
                          </span>
                        </div>
                        <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                          {slide.line}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-rose-200/85 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                          {slide.subline}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playWoodTap();
                            if (!isLast) {
                              setNineWeaponCutsceneStep((prev) =>
                                prev !== null ? prev + 1 : null,
                              );
                            } else {
                              setNineWeaponCutsceneStep(null);
                              startNineWeaponRef.current?.();
                            }
                          }}
                          className={CUTSCENE_NEXT_BTN_CLASS}
                        >
                          {isLast ? "迎戰九相武裝" : "繼續"}
                        </button>
                      </div>
                    </div>
                  </CutsceneDialogueBox>
                </div>
              );
            })()}

          {/* Post-Collapse Defeat Cutscene before Final Ending */}
          {defeatCutsceneStep !== null &&
            (() => {
              const slide = MASH_DEFEAT_CUTSCENE_SLIDES[defeatCutsceneStep];
              if (!slide) return null;
              const isLast =
                defeatCutsceneStep + 1 >= MASH_DEFEAT_CUTSCENE_SLIDES.length;
              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="animate-fade-in-story absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-gradient-to-t from-black/88 via-black/36 to-transparent"
                >
                  <div className="pointer-events-none relative flex min-h-0 flex-1 items-end px-4 sm:flex-none sm:px-10">
                    <div className="relative flex h-full items-end justify-center sm:h-auto">
                      <div
                        aria-hidden="true"
                        className="absolute bottom-2 size-[34cqw] max-h-80 max-w-80 rounded-full bg-[radial-gradient(circle,rgba(244,63,94,0.38)_0%,rgba(251,191,36,0.16)_55%,transparent_75%)] blur-2xl sm:bottom-4 sm:size-[26cqw]"
                      />
                      <img
                        src={SCENE_ASSETS.boss2dBeastIdlePng}
                        alt={slide.speaker}
                        draggable={false}
                        className="animate-fade-in-story pointer-events-none relative z-10 h-[90%] w-auto max-w-[90vw] select-none object-contain drop-shadow-[0_14px_38px_rgba(244,63,94,0.38)] sm:-mb-[4cqw] sm:h-[32cqw] sm:max-h-[26rem]"
                      />
                    </div>
                  </div>
                  <CutsceneDialogueBox
                    accent="crimson"
                    compact
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20"
                  >
                    <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
                      <div
                        key={defeatCutsceneStep}
                        className="animate-fade-in-story min-w-0 flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`${CUTSCENE_BADGE_CLASS} border-amber-200/70 bg-amber-500/20 px-2.5 py-0.5 text-[11px] text-amber-100 sm:px-3 sm:text-xs`}
                          >
                            {slide.speaker}
                          </span>
                          <span className={`${CUTSCENE_STEP_CLASS} ml-auto`}>
                            {defeatCutsceneStep + 1} /{" "}
                            {MASH_DEFEAT_CUTSCENE_SLIDES.length}
                          </span>
                        </div>
                        <p className="mt-1.5 font-serif-story text-sm font-semibold leading-snug text-parchment sm:text-[clamp(0.95rem,1.6cqw,1.3rem)] sm:leading-relaxed">
                          {slide.line}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-amber-200/85 sm:text-[clamp(0.8rem,1.25cqw,1.05rem)]">
                          {slide.subline}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playWoodTap();
                            if (!isLast) {
                              setDefeatCutsceneStep((prev) =>
                                prev !== null ? prev + 1 : null,
                              );
                            } else {
                              setDefeatCutsceneStep(null);
                              setVictoryBeat(true);
                              onVictoryRef.current();
                            }
                          }}
                          className={CUTSCENE_NEXT_BTN_CLASS}
                        >
                          {isLast ? "進入最終結局" : "繼續"}
                        </button>
                      </div>
                    </div>
                  </CutsceneDialogueBox>
                </div>
              );
            })()}

          {/* Awaken Crimson Dramatic Text Overlay */}
          {awakenRedText && !victoryBeat && (
            <div className="pointer-events-none absolute inset-x-0 top-[18%] z-30 flex justify-center px-6 text-center">
              <p
                key={awakenRedText.text}
                style={
                  awakenRedText.angry
                    ? {
                        transform: "skewX(-10deg) scale(1.08)",
                        textShadow:
                          "4px 0 0 rgba(255,0,60,0.9), -4px 0 0 rgba(127,29,29,0.95), 0 0 34px rgba(239,68,68,0.98)",
                      }
                    : undefined
                }
                className={`animate-fade-in-story font-serif-story font-black tracking-[0.14em] ${
                  awakenRedText.angry
                    ? "animate-boss-quake text-3xl text-red-500 sm:text-5xl lg:text-6xl"
                    : "text-xl text-rose-200 drop-shadow-[0_4px_20px_rgba(225,29,72,0.85)] sm:text-3xl"
                }`}
              >
                {awakenRedText.text}
              </p>
            </div>
          )}

          {/* Nine-Weapon Stage Pill (top-center, non-blocking) */}
          {nineWeaponBanner && !bossTitleReveal && !victoryBeat && (
            <div className="pointer-events-none absolute inset-x-0 top-10 flex items-center justify-center px-4">
              <div className="rounded-full border border-rose-400/60 bg-rose-950/85 px-4 py-1 text-xs font-bold tracking-[0.2em] text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.65)] backdrop-blur-xs">
                九相武裝・猩紅輪舞 ── {nineWeaponBanner}
              </div>
            </div>
          )}

          {/* Combo Hit Counter */}
          {comboHitCount > 0 && nineWeaponBanner && !victoryBeat && (
            <div className="pointer-events-none absolute top-12 right-6 flex flex-col items-end">
              <span className="font-serif-story text-4xl font-black italic tracking-tight text-rose-300 drop-shadow-[0_0_18px_rgba(244,63,94,0.95)] sm:text-5xl">
                {comboHitCount}
              </span>
              <span className="text-[11px] font-extrabold tracking-[0.28em] text-amber-200/90">
                CRIMSON HITS
              </span>
            </div>
          )}
          {victoryBeat && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-center">
              <span className="rounded-full border border-amber-300/60 bg-amber-500/20 px-4 py-1 text-xs font-bold tracking-[0.24em] text-amber-200">
                終焉消散
              </span>
              <p className="mt-3 font-serif-story text-2xl font-bold tracking-wider text-parchment">
                終焉殘軀・馬許 崩解了……即將進入結局
              </p>
            </div>
          )}

          {/* 2D Final Phase Retry Overlay */}
          {defeatedReason && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-50 flex items-center justify-center bg-[#060910]/90 p-5 backdrop-blur-sm"
            >
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-red-400/45 bg-[#12090d] p-6 text-center text-parchment shadow-2xl">
                <h3 className="font-serif-story text-lg font-bold text-red-200">
                  在終焉殘軀前倒下了……
                </h3>
                <p className="text-sm leading-relaxed text-parchment/85">
                  {defeatedReason}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDefeatedReason(null);
                      retry2DRef.current?.();
                    }}
                    className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2.5 text-sm font-bold text-parchment shadow transition hover:bg-amber-warm/90"
                  >
                    從 2D 最終階段重新挑戰（再試一次）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reason = defeatedReason;
                      setDefeatedReason(null);
                      onDefeatRef.current(reason);
                    }}
                    className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
                  >
                    接受終局（進入軀殼結局）
                  </button>
                  {onEscape && (
                    <button
                      type="button"
                      onClick={() => {
                        setDefeatedReason(null);
                        onEscapeRef.current?.();
                      }}
                      className="cursor-pointer rounded-xl border border-amber-300/45 bg-amber-950/55 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-900/70"
                    >
                      從逃生口撤離
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Standalone 2D Berserk Phase Escape Hatch Confirmation */}
          {escapeConfirmOpen && !defeatedReason && !victoryBeat && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-fade-in-story absolute inset-0 z-50 flex items-center justify-center bg-[#060910]/85 p-5 backdrop-blur-sm"
            >
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-amber-300/45 bg-[#120d09] p-6 text-center text-parchment shadow-2xl">
                <span className="rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold tracking-wider text-amber-200">
                  2D 狂暴階段・單獨逃生口
                </span>
                <h3 className="font-serif-story text-lg font-bold text-amber-100">
                  確定要暫時撤離戰場嗎？
                </h3>
                <p className="text-sm leading-relaxed text-parchment/80">
                  透過逃生口可暫時退回山洞（保留法陣碎裂進度）；之後點擊碎裂祭壇即可直接重新進入 2D 狂暴決戰。
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEscapeConfirmOpen(false);
                      onEscapeRef.current?.();
                    }}
                    className="cursor-pointer rounded-xl bg-amber-warm px-5 py-2.5 text-sm font-bold text-parchment shadow transition hover:bg-amber-warm/90"
                  >
                    確認撤離（返回山洞）
                  </button>
                  <button
                    type="button"
                    onClick={() => setEscapeConfirmOpen(false)}
                    className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-parchment transition hover:bg-white/20"
                  >
                    繼續戰鬥
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Boss Quote Pill (top-center, never overlapping the floor; hidden during cutscenes/reveals) */}
          {!bossTitleReveal &&
            nineWeaponCutsceneStep === null &&
            defeatCutsceneStep === null &&
            !nineWeaponBanner &&
            !victoryBeat &&
            !defeatedReason && (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-4">
                <div className="rounded-full border border-red-400/35 bg-black/65 px-4 py-1 text-xs font-medium text-red-100 shadow-lg backdrop-blur-xs">
                  {bossLine}
                </div>
              </div>
            )}
        </div>

        {/* Bottom Controls Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t border-red-500/20 bg-[#0d070b] px-4 py-2 text-[11px] text-parchment/75 transition-opacity duration-300 ${
            isCinematicFinisher ? "pointer-events-none opacity-20" : "opacity-100"
          }`}
        >
          <span>
            <strong className="text-amber-200">A / D</strong> 移動　
            <strong className="text-amber-200">W / Space</strong> 跳躍（可二段跳）　
            <strong className="text-amber-200">左鍵 / J</strong> 三段斬擊＋火球　
            <strong className="text-amber-200">右鍵 / Shift</strong> 衝刺閃避　
            <button
              type="button"
              onClick={() =>
                setPlayerAttackMode((prev) =>
                  prev === "combo"
                    ? "uppercut"
                    : prev === "uppercut"
                      ? "thrust"
                      : prev === "thrust"
                        ? "spin"
                        : "combo",
                )
              }
              className="cursor-pointer rounded border border-amber-300/40 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-900/70"
              title="按 Q 切換攻擊動作模式"
            >
              Q 招式：
              {playerAttackMode === "combo"
                ? "三段輪替"
                : playerAttackMode === "uppercut"
                  ? "升斬"
                  : playerAttackMode === "thrust"
                    ? "突刺"
                    : "旋擊"}
            </button>
          </span>
          <span className="text-red-300/80">擊敗「終焉殘軀・馬許」即可迎來結局</span>
        </div>
      </div>
    </div>
  );
}

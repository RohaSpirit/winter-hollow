import { useEffect, useRef, useState } from "react";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import type { PlayerGender } from "@/types";

interface TrainingGroundModalProps {
  playerGender: PlayerGender;
  onClose: () => void;
}

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const WORLD_W = 2240;
const BASE_GROUND_Y = 582;

interface SlopeSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Platform {
  x: number;
  y: number;
  w: number;
}

// Continuous ground polyline segments (flat + gentle slope + terrace + steep slope)
const GROUND_SEGMENTS: readonly SlopeSegment[] = [
  { x1: 0, y1: BASE_GROUND_Y, x2: 400, y2: BASE_GROUND_Y },
  { x1: 400, y1: BASE_GROUND_Y, x2: 680, y2: 454 }, // Gentle upward slope
  { x1: 680, y1: 454, x2: 940, y2: 454 }, // Mid terrace
  { x1: 940, y1: 454, x2: 1220, y2: BASE_GROUND_Y }, // Gentle downward slope
  { x1: 1220, y1: BASE_GROUND_Y, x2: 1460, y2: BASE_GROUND_Y },
  { x1: 1460, y1: BASE_GROUND_Y, x2: 1680, y2: 396 }, // Steep upward slope
  { x1: 1680, y1: 396, x2: 1860, y2: 396 }, // High terrace
  { x1: 1860, y1: 396, x2: 2040, y2: BASE_GROUND_Y }, // Steep downward slope
  { x1: 2040, y1: BASE_GROUND_Y, x2: WORLD_W, y2: BASE_GROUND_Y },
];

const TRAINING_PLATFORMS: readonly Platform[] = [
  { x: 140, y: 468, w: 200 },
  { x: 240, y: 356, w: 190 },
  { x: 700, y: 330, w: 220 },
  { x: 1235, y: 464, w: 195 },
  { x: 1255, y: 344, w: 175 },
  { x: 1320, y: 232, w: 170 },
  { x: 1665, y: 274, w: 200 },
];

function getGroundYAt(x: number): number {
  const clamped = Math.max(0, Math.min(WORLD_W, x));
  for (const seg of GROUND_SEGMENTS) {
    if (clamped >= seg.x1 && clamped <= seg.x2) {
      const t = (clamped - seg.x1) / Math.max(1, seg.x2 - seg.x1);
      return seg.y1 + (seg.y2 - seg.y1) * t;
    }
  }
  return BASE_GROUND_Y;
}

interface GifFrameAsset {
  img: HTMLImageElement;
  frames: ImageBitmap[];
  durationsMs: number[];
  totalDurationMs: number;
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
  if (!octx) return createImageBitmap(source);
  octx.drawImage(source, 0, 0, w, h);
  const imgData = octx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isDark = (idx: number) => {
    const p = idx * 4;
    if ((data[p + 3] ?? 0) < 16) return true;
    return (data[p] ?? 0) < 30 && (data[p + 1] ?? 0) < 30 && (data[p + 2] ?? 0) < 30;
  };
  const enqueue = (idx: number) => {
    if (visited[idx] || !isDark(idx)) return;
    visited[idx] = 1;
    queue[tail] = idx;
    tail += 1;
  };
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
  octx.putImageData(imgData, 0, 0);
  return createImageBitmap(off);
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
  return {
    w: Math.max(1, Number(vf.displayWidth ?? vf.codedWidth ?? vf.width ?? 1)),
    h: Math.max(1, Number(vf.displayHeight ?? vf.codedHeight ?? vf.height ?? 1)),
  };
}

function getGifFrame(
  asset: GifFrameAsset,
  elapsedSec: number,
): CanvasImageSource | null {
  if (asset.frames.length > 0) {
    const totalMs = Math.max(100, asset.totalDurationMs);
    const targetMs = Math.min(totalMs, Math.max(0, elapsedSec * 1000));
    let acc = 0;
    for (let i = 0; i < asset.frames.length; i += 1) {
      acc += asset.durationsMs[i] ?? 100;
      if (targetMs <= acc) return asset.frames[i] ?? null;
    }
    return asset.frames[asset.frames.length - 1] ?? null;
  }
  return asset.img.complete && asset.img.naturalWidth > 0 ? asset.img : null;
}

export function TrainingGroundModal({
  playerGender,
  onClose,
}: TrainingGroundModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [playerAttackMode, setPlayerAttackMode] = useState<
    "combo" | "uppercut" | "thrust" | "spin"
  >("combo");
  const playerAttackModeRef = useRef(playerAttackMode);
  playerAttackModeRef.current = playerAttackMode;

  const [actionReadout, setActionReadout] = useState("待機");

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

    const gifAtkUppercut = loadGifFrames(
      isBoy
        ? SCENE_ASSETS.playerBoyAttackUppercutGif
        : SCENE_ASSETS.playerGirlAttackUppercutGif,
    );
    const gifAtkThrust = loadGifFrames(
      isBoy
        ? SCENE_ASSETS.playerBoyAttackThrustGif
        : SCENE_ASSETS.playerGirlAttackThrustGif,
    );
    const gifAtkSpin = loadGifFrames(
      isBoy
        ? SCENE_ASSETS.playerBoyAttackSpinGif
        : SCENE_ASSETS.playerGirlAttackSpinGif,
    );
    const gifDoubleJumpJet = loadGifFrames(
      isBoy
        ? SCENE_ASSETS.fxDoubleJumpBoyGif
        : SCENE_ASSETS.fxDoubleJumpGirlGif,
    );
    const gifPlayerIdle = loadGifFrames(
      isBoy
        ? SCENE_ASSETS.playerBoyIdleGif
        : SCENE_ASSETS.playerGirlIdleGif,
    );

    let pX = 240;
    let pY = getGroundYAt(240);
    let pVx = 0;
    let pVy = 0;
    let pFacing: 1 | -1 = 1;
    let pAttackFacing: 1 | -1 = 1;
    let pOnGround = true;
    let pJumpsLeft = 2;
    let pDashTimer = 0;
    let pDashCooldown = 0;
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
    let cameraX = 0;

    // Wireframe Target Dummy for testing hits
    const dummyX = 1350;
    const dummyY = getGroundYAt(1350);
    let dummyHitFlash = 0;
    let dummyWobble = 0;

    const slashes: {
      x: number;
      y: number;
      dir: 1 | -1;
      timer: number;
      maxTimer: number;
      comboStep: 0 | 1 | 2;
    }[] = [];
    const fireballs: {
      x: number;
      y: number;
      vx: number;
      r: number;
      life: number;
    }[] = [];
    const doubleJumpJets: {
      x: number;
      y: number;
      timer: number;
      maxTimer: number;
    }[] = [];

    const keys = new Set<string>();

    const triggerSlash = () => {
      if (pAttackCooldown > 0) return;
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

      const slashY = pCrouching ? pY - 26 : pY - 40;
      slashes.push({
        x: pX + pAttackFacing * 26,
        y: slashY,
        dir: pAttackFacing,
        timer: 0.22,
        maxTimer: 0.22,
        comboStep: nextStep,
      });
      fireballs.push({
        x: pX + pAttackFacing * 32,
        y: slashY,
        vx: pAttackFacing * 640,
        r: nextStep === 2 ? 13 : 10,
        life: 0.34,
      });
      audioEngine.playJump();

      if (Math.abs(pX + pAttackFacing * 56 - dummyX) < 75 && Math.abs(pY - dummyY) < 110) {
        dummyHitFlash = 0.16;
        dummyWobble = pAttackFacing * 0.22;
        audioEngine.playWoodTap();
      }
    };

    const triggerJump = () => {
      if (pJumpsLeft <= 0) return;
      // Drop through floating platform if holding Down
      if (pCrouching && pOnGround && pY < getGroundYAt(pX) - 6) {
        pY += 10;
        pOnGround = false;
        pCrouching = false;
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
      }
    };

    const triggerDash = () => {
      if (pDashCooldown > 0) return;
      pDashTimer = 0.22;
      pDashCooldown = 0.68;
      pCrouching = false;
      audioEngine.playJump();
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
      if (code === "Escape") {
        onCloseRef.current();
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
      } else if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyK") {
        triggerDash();
      }
      keys.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0) triggerSlash();
      else if (e.button === 2) triggerDash();
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("contextmenu", onContextMenu);

    let last = performance.now();
    let rafId = 0;
    let lastLabel = "";

    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;

      if (pDashCooldown > 0) pDashCooldown = Math.max(0, pDashCooldown - dt);
      if (pAttackCooldown > 0) pAttackCooldown = Math.max(0, pAttackCooldown - dt);
      if (pAttackAnimTimer > 0) pAttackAnimTimer = Math.max(0, pAttackAnimTimer - dt);
      if (pLandSquash > 0) pLandSquash = Math.max(0, pLandSquash - dt * 1.45);
      if (pJumpStretch > 0) pJumpStretch = Math.max(0, pJumpStretch - dt * 1.25);
      if (dummyHitFlash > 0) dummyHitFlash = Math.max(0, dummyHitFlash - dt);
      dummyWobble *= Math.pow(0.01, dt);
      if (pComboReset > 0) {
        pComboReset -= dt;
        if (pComboReset <= 0) pComboStep = 0;
      }

      const moveLeft = keys.has("KeyA") || keys.has("ArrowLeft");
      const moveRight = keys.has("KeyD") || keys.has("ArrowRight");
      const holdDown = keys.has("KeyS") || keys.has("ArrowDown");
      const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      const wasOnGround = pOnGround;
      const prevVy = pVy;
      const prevY = pY;

      if (pDashTimer > 0) {
        pDashTimer -= dt;
        pCrouching = false;
        pVx = pFacing * 790;
      } else {
        pCrouching = pOnGround && holdDown;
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

      pVy += 1550 * dt;
      pX = Math.max(36, Math.min(WORLD_W - 36, pX + pVx * dt));
      pY += pVy * dt;

      pOnGround = false;
      if (pVy >= 0 && !(holdDown && wasOnGround && prevY < getGroundYAt(pX) - 6)) {
        for (const plat of TRAINING_PLATFORMS) {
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
      const slopeGroundY = getGroundYAt(pX);
      if (pY >= slopeGroundY) {
        pY = slopeGroundY;
        pVy = 0;
        pOnGround = true;
        pJumpsLeft = 2;
      } else if (wasOnGround && pVy >= 0 && !holdDown && slopeGroundY - pY <= 18) {
        // Snap smoothly when walking down slopes
        pY = slopeGroundY;
        pVy = 0;
        pOnGround = true;
        pJumpsLeft = 2;
      }

      if (!wasOnGround && pOnGround && prevVy > 150) {
        pLandSquash = Math.min(0.22, Math.max(0.1, prevVy * 0.00032));
      }

      // Smooth camera follow
      const targetCamX = Math.max(
        0,
        Math.min(WORLD_W - LOGICAL_W, pX - LOGICAL_W * 0.45),
      );
      cameraX += (targetCamX - cameraX) * Math.min(1, dt * 8);

      for (let i = slashes.length - 1; i >= 0; i -= 1) {
        const sl = slashes[i];
        if (!sl) continue;
        sl.timer -= dt;
        if (sl.timer <= 0) slashes.splice(i, 1);
      }
      for (let i = doubleJumpJets.length - 1; i >= 0; i -= 1) {
        const dj = doubleJumpJets[i];
        if (!dj) continue;
        dj.timer -= dt;
        if (dj.timer <= 0) doubleJumpJets.splice(i, 1);
      }
      for (let i = fireballs.length - 1; i >= 0; i -= 1) {
        const fb = fireballs[i];
        if (!fb) continue;
        fb.x += fb.vx * dt;
        fb.life -= dt;
        if (
          Math.abs(fb.x - dummyX) < 32 &&
          Math.abs(fb.y - (dummyY - 45)) < 48
        ) {
          dummyHitFlash = 0.14;
          dummyWobble = Math.sign(fb.vx) * 0.16;
          audioEngine.playWoodTap();
          fireballs.splice(i, 1);
          continue;
        }
        if (fb.life <= 0 || fb.x < 0 || fb.x > WORLD_W) {
          fireballs.splice(i, 1);
        }
      }

      const nextLabel =
        pAttackAnimTimer > 0
          ? pAttackStyle === "uppercut"
            ? "攻擊：升斬"
            : pAttackStyle === "thrust"
              ? "攻擊：突刺"
              : "攻擊：旋擊"
          : pDashTimer > 0
            ? "衝刺"
            : !pOnGround
              ? pJumpsLeft <= 0
                ? "二段跳"
                : "跳躍"
              : pCrouching
                ? "蹲下"
                : Math.abs(pVx) > 20
                  ? "移動"
                  : "待機";
      if (nextLabel !== lastLabel) {
        lastLabel = nextLabel;
        setActionReadout(nextLabel);
      }

      // --- RENDER (Pure White Background + Clean Architectural Lines) ---
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      ctx.save();
      ctx.translate(-cameraX, 0);

      // Subtle architectural grid lines
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= WORLD_W; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, LOGICAL_H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= LOGICAL_H; gy += 80) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(WORLD_W, gy);
        ctx.stroke();
      }

      // Ground Floor (Pure white fill + crisp black top line + subtle tick marks)
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(0, LOGICAL_H);
      for (const seg of GROUND_SEGMENTS) {
        ctx.lineTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.lineTo(WORLD_W, LOGICAL_H);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < GROUND_SEGMENTS.length; i += 1) {
        const seg = GROUND_SEGMENTS[i]!;
        if (i === 0) ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.stroke();

      // Ground hatch lines
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.2;
      for (let hx = 20; hx < WORLD_W; hx += 40) {
        const hy = getGroundYAt(hx);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - 12, hy + 18);
        ctx.stroke();
      }

      // Floating Platforms (pure white + black outline)
      for (const plat of TRAINING_PLATFORMS) {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2.5;
        ctx.fillRect(plat.x, plat.y, plat.w, 14);
        ctx.strokeRect(plat.x, plat.y, plat.w, 14);
      }

      // Wireframe Target Dummy
      ctx.save();
      ctx.translate(dummyX, dummyY);
      ctx.rotate(dummyWobble);
      ctx.strokeStyle = dummyHitFlash > 0 ? "#ef4444" : "#0f172a";
      ctx.fillStyle = dummyHitFlash > 0 ? "#fee2e2" : "#ffffff";
      ctx.lineWidth = 2.5;
      // Post
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -86);
      ctx.stroke();
      // Body & head wireframe
      ctx.fillRect(-18, -76, 36, 48);
      ctx.strokeRect(-18, -76, 36, 48);
      ctx.beginPath();
      ctx.arc(0, -92, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Player Sprite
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
          ? gifAtkUppercut
          : pAttackStyle === "thrust"
            ? gifAtkThrust
            : gifAtkSpin
        : null;
      const atkProg = isAttacking
        ? Math.max(0, Math.min(1, (0.34 - pAttackAnimTimer) / 0.34))
        : 0;
      const atkGifFrame =
        activeAttackGif && activeAttackGif.frames.length > 0
          ? getGifFrame(
              activeAttackGif,
              atkProg * Math.max(0.25, activeAttackGif.totalDurationMs / 1000),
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
          ? (() => {
              const totalMs = Math.max(100, gifPlayerIdle.totalDurationMs);
              const targetMs = (now % totalMs);
              let acc = 0;
              for (let fi = 0; fi < gifPlayerIdle.frames.length; fi += 1) {
                acc += gifPlayerIdle.durationsMs[fi] ?? 100;
                if (targetMs <= acc) return gifPlayerIdle.frames[fi] ?? null;
              }
              return gifPlayerIdle.frames[gifPlayerIdle.frames.length - 1] ?? null;
            })()
          : null;
      const playerDrawSource: CanvasImageSource | null =
        atkGifFrame ??
        idleGifFrame ??
        (pImg.complete && pImg.naturalWidth > 0 ? pImg : null);

      if (playerDrawSource) {
        ctx.save();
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
        ctx.imageSmoothingEnabled = false;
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

      // Double-jump air-jet propulsion burst
      for (const dj of doubleJumpJets) {
        const p = Math.max(0, dj.timer / dj.maxTimer);
        const expand = 1 - p;
        const djFrame =
          gifDoubleJumpJet.frames.length > 0
            ? getGifFrame(
                gifDoubleJumpJet,
                expand * Math.max(0.25, gifDoubleJumpJet.totalDurationMs / 1000),
              )
            : null;
        if (djFrame) {
          const { w: sw, h: sh } = getSourceDims(djFrame);
          const dh = 98;
          const dw = dh * (sw / Math.max(1, sh));
          ctx.save();
          ctx.globalAlpha = Math.min(1, p * 1.4);
          ctx.drawImage(djFrame, dj.x - dw / 2, dj.y - 12, dw, dh);
          ctx.restore();
          continue;
        }
        const accent = isBoy ? "#d97706" : "#e11d48";
        ctx.save();
        ctx.globalAlpha = p;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2.5 * p + 0.8;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 8, 16 + expand * 38, 6 + expand * 12, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 2 * p;
        ctx.beginPath();
        ctx.ellipse(dj.x, dj.y + expand * 18, 10 + expand * 24, 4 + expand * 8, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineCap = "round";
        for (const [idx, ox] of [-14, -5, 5, 14].entries()) {
          ctx.strokeStyle = idx === 1 || idx === 2 ? "#0f172a" : accent;
          ctx.lineWidth = idx === 1 || idx === 2 ? 2.5 : 1.8;
          ctx.beginPath();
          ctx.moveTo(dj.x + ox * 0.6, dj.y + 2);
          ctx.lineTo(dj.x + ox * (1.2 + expand * 0.8), dj.y + 18 + expand * 34);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Clean wireframe slash arcs & energy bolts
      for (const sl of slashes) {
        const p = Math.max(0, sl.timer / sl.maxTimer);
        ctx.save();
        ctx.globalAlpha = p;
        ctx.strokeStyle = isBoy ? "#d97706" : "#e11d48";
        ctx.lineWidth = sl.comboStep === 2 ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(
          sl.x + sl.dir * 18,
          sl.y,
          sl.comboStep === 2 ? 52 : 40,
          sl.dir > 0 ? -Math.PI * 0.42 : Math.PI * 0.58,
          sl.dir > 0 ? Math.PI * 0.42 : Math.PI * 1.42,
        );
        ctx.stroke();
        ctx.restore();
      }
      for (const fb of fireballs) {
        ctx.save();
        ctx.strokeStyle = isBoy ? "#d97706" : "#e11d48";
        ctx.fillStyle = isBoy ? "#fef08a" : "#ffe4e6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, fb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      gifDecodeCancelled = true;
      for (const asset of gifAssetsToCleanup) {
        for (const bmp of asset.frames) bmp.close();
        asset.frames.length = 0;
      }
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
    };
  }, [playerGender]);

  return (
    <div className="fixed inset-0 z-[66] flex select-none items-center justify-center overflow-hidden bg-slate-900/80 p-1.5 backdrop-blur-sm sm:p-3">
      <div className="relative my-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-[min(97vw,max(320px,calc((100dvh-7.25rem)*16/9)))] flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl sm:max-h-[calc(100dvh-1.5rem)] sm:rounded-3xl">
        {/* Top Minimalist HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-slate-400 bg-white px-2.5 py-0.5 font-bold tracking-wider text-slate-900">
              訓練場
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              純白線條動作測試場（斜坡・跳台・假人）
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="rounded border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-800">
              狀態：{actionReadout}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-400 bg-white px-3 py-1 text-[11px] font-bold text-slate-800 transition hover:bg-slate-100"
            >
              離開訓練場
            </button>
          </div>
        </div>

        {/* 16:9 Pure White Stage */}
        <div className="relative aspect-[16/9] w-full bg-white">
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-crosshair object-contain"
          />
        </div>

        {/* Bottom Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-700">
          <span>
            <strong className="text-slate-950">A / D</strong> 移動　
            <strong className="text-slate-950">W / Space</strong> 跳躍（可二段跳）　
            <strong className="text-slate-950">S + Space</strong> 下穿跳台　
            <strong className="text-slate-950">左鍵 / J</strong> 攻擊　
            <strong className="text-slate-950">右鍵 / Shift</strong> 衝刺
          </span>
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
            className="cursor-pointer rounded border border-slate-400 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-900 transition hover:bg-slate-100"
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
        </div>
      </div>
    </div>
  );
}

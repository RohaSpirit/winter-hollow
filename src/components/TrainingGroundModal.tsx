import { useEffect, useMemo, useRef, useState } from "react";
import {
  resolveTunerClip,
  SpriteTunerOverlay,
  type SpriteTunerState,
} from "@/components/SpriteTunerOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { acquireSpriteClip } from "@/engine/sprite/SpriteLoader";
import {
  drawProjectileSprite,
  drawSpriteClip,
  resolveClipFrame,
} from "@/engine/sprite/SpriteRenderer";
import { audioEngine } from "@/lib/audio";
import {
  getCharacterSpritePack,
  loadCharacterSpriteSet,
} from "@/modules/coreCharactersModule";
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
  const [girlSkinId, setGirlSkinId] = useState<
    | "default-girl"
    | "girl-caterpillar"
    | "girl-blackcat"
    | "girl-mushroom"
    | "girl-pajama"
    | "girl-snowman"
    | "girl-valkyrie"
    | "girl-calico"
  >("girl-calico");
  const [tunerOpen, setTunerOpen] = useState(false);
  const [tunerState, setTunerState] = useState<SpriteTunerState>({
    previewClipKey: "auto",
    lockedFrame: -1,
    playbackSpeed: 1,
    showGhostOverlay: false,
  });
  const tunerStateRef = useRef(tunerState);
  tunerStateRef.current = tunerState;

  const activeSpriteSet = useMemo(
    () =>
      loadCharacterSpriteSet(
        getCharacterSpritePack(
          playerGender,
          playerGender === "boy" ? undefined : girlSkinId,
        ),
      ),
    [girlSkinId, playerGender],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;

    const isBoy = playerGender === "boy";
    const spriteSet = activeSpriteSet;
    const doubleJumpJetClip = acquireSpriteClip({
      id: isBoy ? "fx-double-jump-boy" : "fx-double-jump-girl",
      src: isBoy
        ? SCENE_ASSETS.fxDoubleJumpBoyGif
        : SCENE_ASSETS.fxDoubleJumpGirlGif,
      kind: "gif",
      targetVisualHeight: 98,
      removeBlackBg: true,
      autoNormalizeBounds: false,
      loop: false,
    });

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
    let pDropThroughTimer = 0;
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
      vy: number;
      r: number;
      life: number;
      style: "uppercut" | "thrust" | "spin";
    }[] = [];
    const doubleJumpJets: {
      x: number;
      y: number;
      timer: number;
      maxTimer: number;
    }[] = [];

    const keys = new Set<string>();

    const triggerSlash = () => {
      if (pAttackCooldown > 0 || pCrouching) return;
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
      const isSpin = pAttackStyle === "spin";
      const isUppercut = pAttackStyle === "uppercut";
      const isThrust = pAttackStyle === "thrust";
      pAttackFacing = pFacing;
      if (pDashTimer <= 0) {
        pVx += pAttackFacing * (isThrust ? 260 : 110);
      }

      const slashY = pCrouching ? pY - 26 : pY - 40;
      const attackDirs: (1 | -1)[] = isSpin ? [pAttackFacing, (-pAttackFacing as 1 | -1)] : [pAttackFacing];
      for (const dir of attackDirs) {
        slashes.push({
          x: pX + dir * 26,
          y: slashY,
          dir,
          timer: 0.22,
          maxTimer: 0.22,
          comboStep: nextStep,
        });
        if (isUppercut) {
          for (const fanVy of [-340, -210, -80]) {
            const fanVx = fanVy === -340 ? 520 : fanVy === -210 ? 590 : 630;
            fireballs.push({
              x: pX + dir * 32,
              y: slashY,
              vx: dir * fanVx,
              vy: fanVy,
              r: 9,
              life: 0.36,
              style: pAttackStyle,
            });
          }
        } else {
          fireballs.push({
            x: pX + dir * 32,
            y: slashY,
            vx: dir * (isThrust ? 940 : 640),
            vy: 0,
            r: isSpin ? 13 : isThrust ? 11 : 10,
            life: isThrust ? 0.42 : 0.34,
            style: pAttackStyle,
          });
        }
      }
      audioEngine.playJump();

      const hitBySpin = isSpin && Math.abs(pX - dummyX) < 120;
      const hitFront =
        Math.abs(pX + pAttackFacing * (isThrust ? 74 : 56) - dummyX) <
        (isThrust ? 95 : 75);
      const hitVert = isUppercut
        ? dummyY >= pY - 155 && dummyY <= pY + 75
        : Math.abs(pY - dummyY) < 110;
      if ((hitBySpin || hitFront) && hitVert) {
        dummyHitFlash = 0.16;
        dummyWobble = (dummyX >= pX ? 1 : -1) * 0.22;
        audioEngine.playWoodTap();
      }
    };

    const triggerJump = () => {
      if (pJumpsLeft <= 0) return;
      // Drop through floating platform if holding Down + Jump
      if (pCrouching && pOnGround && pY < getGroundYAt(pX) - 6) {
        pDropThroughTimer = 0.2;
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
      const animSpeed = tunerStateRef.current.playbackSpeed;
      if (pAttackAnimTimer > 0) {
        pAttackAnimTimer = Math.max(0, pAttackAnimTimer - dt * animSpeed);
      }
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

      if (pDropThroughTimer > 0) pDropThroughTimer = Math.max(0, pDropThroughTimer - dt);

      pVy += 1550 * dt;
      pX = Math.max(36, Math.min(WORLD_W - 36, pX + pVx * dt));
      pY += pVy * dt;

      pOnGround = false;
      if (pVy >= 0 && pDropThroughTimer <= 0) {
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
        fb.y += fb.vy * dt;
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

      // --- RENDER (Warm Parchment & Gentle Earth Tones) ---
      ctx.fillStyle = "#efe6d5";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      ctx.save();
      ctx.translate(-cameraX, 0);

      // Subtle parchment grid lines
      ctx.strokeStyle = "#e2d5bf";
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

      // Ground Floor (Warm earth sand fill + umber top line + hatch marks)
      ctx.fillStyle = "#d7c4a8";
      ctx.beginPath();
      ctx.moveTo(0, LOGICAL_H);
      for (const seg of GROUND_SEGMENTS) {
        ctx.lineTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.lineTo(WORLD_W, LOGICAL_H);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#6b533b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < GROUND_SEGMENTS.length; i += 1) {
        const seg = GROUND_SEGMENTS[i]!;
        if (i === 0) ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.stroke();

      // Ground hatch lines
      ctx.strokeStyle = "#ab9476";
      ctx.lineWidth = 1.2;
      for (let hx = 20; hx < WORLD_W; hx += 40) {
        const hy = getGroundYAt(hx);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - 12, hy + 18);
        ctx.stroke();
      }

      // Floating Platforms (warm earth fill + umber outline)
      for (const plat of TRAINING_PLATFORMS) {
        ctx.fillStyle = "#e3d4bc";
        ctx.strokeStyle = "#6b533b";
        ctx.lineWidth = 2.5;
        ctx.fillRect(plat.x, plat.y, plat.w, 14);
        ctx.strokeRect(plat.x, plat.y, plat.w, 14);
      }

      // Wireframe Target Dummy
      ctx.save();
      ctx.translate(dummyX, dummyY);
      ctx.rotate(dummyWobble);
      ctx.strokeStyle = dummyHitFlash > 0 ? "#e11d48" : "#5c4632";
      ctx.fillStyle = dummyHitFlash > 0 ? "#9f1239" : "#cbb696";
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

      // Player Sprite (via shared Sprite System)
      const isAttacking = pAttackAnimTimer > 0;
      const isDashing = pDashTimer > 0;
      const isMoving = Math.abs(pVx) > 20;
      pCrouchBlend += ((pCrouching ? 1 : 0) - pCrouchBlend) * Math.min(1, dt * 18);
      const renderFacing = isAttacking ? pAttackFacing : pFacing;
      const hasRealCrouch = Boolean(spriteSet.crouch?.ready);
      const hasDoubleJump = Boolean(spriteSet.doubleJump?.ready);
      const isIdleState =
        !isAttacking &&
        !isDashing &&
        pOnGround &&
        !(pCrouching && hasRealCrouch) &&
        !isMoving;
      const atkProg = isAttacking
        ? Math.max(0, Math.min(1, (0.34 - pAttackAnimTimer) / 0.34))
        : 0;
      const activeAttackClip = isAttacking
        ? spriteSet.attacks[pAttackStyle] ?? spriteSet.attackFallback
        : null;
      const useAtkAnim = Boolean(
        activeAttackClip &&
          (activeAttackClip.frames.length > 0 || activeAttackClip.ready),
      );
      const useIdleAnim = Boolean(
        isIdleState && (spriteSet.idle.frames.length > 0 || spriteSet.idle.ready),
      );
      const activeClip = isAttacking
        ? useAtkAnim
          ? activeAttackClip!
          : spriteSet.attackFallback
        : isDashing
          ? spriteSet.dash
          : !pOnGround
            ? pJumpsLeft <= 0 && hasDoubleJump
              ? spriteSet.doubleJump!
              : spriteSet.jump
            : pCrouching && hasRealCrouch
              ? spriteSet.crouch!
              : isMoving
                ? spriteSet.walk
                : useIdleAnim
                  ? spriteSet.idle
                  : spriteSet.idleFallback;

      const usingRealCrouch = Boolean(hasRealCrouch && activeClip === spriteSet.crouch);
      const crouchAmt = usingRealCrouch ? 0 : pCrouchBlend;
      const bounce =
        pOnGround && isMoving && !isDashing
          ? Math.abs(Math.sin(pWalkPhase)) * (crouchAmt > 0.3 ? 3 : 6)
          : 0;
      const runLean = pOnGround && isMoving && !isDashing ? 0.07 : 0;
      const airTilt = !pOnGround ? Math.max(-0.16, Math.min(0.18, pVy * 0.00024)) : 0;
      let sx = 1 + crouchAmt * 0.16;
      let sy = 1 - crouchAmt * 0.33;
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
        const isMultiFrameAtk = useAtkAnim && activeClip.frameCount > 1;
        if (pComboStep === 2) {
          lungeShift = renderFacing * 22;
          if (!isMultiFrameAtk) {
            rot = 0.16;
            sx = 1.09 * (1 + crouchAmt * 0.1);
            sy = 0.93 * (1 - crouchAmt * 0.25);
          }
        } else if (pComboStep === 1) {
          lungeShift = renderFacing * 15;
          if (!isMultiFrameAtk) {
            rot = -0.1;
            attackLift = crouchAmt > 0.3 ? 2 : 6;
          }
        } else {
          lungeShift = renderFacing * 12;
          if (!isMultiFrameAtk) {
            rot = 0.08;
          }
        }
      }
      const isTwoFrameIdleSheet =
        isIdleState &&
        activeClip === spriteSet.idle &&
        activeClip.frames.length === 0 &&
        activeClip.frameCount === 2;
      const idleBreath = isTwoFrameIdleSheet
        ? Math.sin((now / 1000) * 3.1) * 0.026
        : 0;
      const idleBlinkFrame = isTwoFrameIdleSheet
        ? (now % 2400) > 2150
          ? 1
          : 0
        : undefined;
      const tuner = tunerStateRef.current;
      const forcedClip =
        tuner.previewClipKey !== "auto"
          ? resolveTunerClip(spriteSet, tuner.previewClipKey)
          : null;
      const drawClip = forcedClip ?? activeClip;

      if (tuner.showGhostOverlay) {
        drawSpriteClip(ctx, spriteSet.idle, {
          x: pX,
          y: pY,
          facing: renderFacing,
          frameIndex: 0,
          alpha: 0.28,
        });
        ctx.save();
        ctx.strokeStyle = "rgba(225, 29, 72, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(pX - 52, pY);
        ctx.lineTo(pX + 52, pY);
        ctx.stroke();
        ctx.restore();
      }

      const isForcedPreview = Boolean(forcedClip);
      drawSpriteClip(ctx, drawClip, {
        x: pX + (isForcedPreview ? 0 : lungeShift),
        y: pY - (isForcedPreview ? 0 : bounce + attackLift),
        facing: renderFacing,
        animTimeSec: (now / 1000) * tuner.playbackSpeed,
        progress:
          tuner.lockedFrame >= 0
            ? undefined
            : isForcedPreview
              ? tuner.previewClipKey.startsWith("atk-")
                ? ((now / 1000) * tuner.playbackSpeed * 1.6) % 1
                : undefined
              : isAttacking && useAtkAnim
                ? atkProg
                : undefined,
        frameIndex:
          tuner.lockedFrame >= 0
            ? tuner.lockedFrame
            : idleBlinkFrame !== undefined && !isForcedPreview
              ? idleBlinkFrame
              : (drawClip === spriteSet.walk || drawClip === spriteSet.dash) &&
                  drawClip.frameCount > 1 &&
                  drawClip.frames.length === 0
                ? isDashing
                  ? 0
                  : Math.floor(pWalkPhase / 1.45)
                : undefined,
        scaleX: isForcedPreview ? 1 : sx * (1 - idleBreath * 0.65),
        scaleY: isForcedPreview ? 1 : sy * (1 + idleBreath),
        rotation: isForcedPreview || useAtkAnim || useIdleAnim ? 0 : rot,
      });

      // Double-jump air-jet propulsion burst
      for (const dj of doubleJumpJets) {
        const p = Math.max(0, dj.timer / dj.maxTimer);
        const expand = 1 - p;
        const djResolved =
          doubleJumpJetClip.frames.length > 0
            ? resolveClipFrame(doubleJumpJetClip, { progress: expand })
            : null;
        if (djResolved) {
          const dh = 98;
          const dw = dh * (djResolved.sw / Math.max(1, djResolved.sh));
          ctx.save();
          ctx.globalAlpha = Math.min(1, p * 1.4);
          ctx.drawImage(djResolved.source, dj.x - dw / 2, dj.y - 12, dw, dh);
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

      // Glowing Slash Arcs & Energy Bolts (High visibility against dark slate)
      for (const sl of slashes) {
        const p = Math.max(0, sl.timer / sl.maxTimer);
        const expand = 1 - p;
        const arcR = (sl.comboStep === 2 ? 56 : 42) + expand * 18;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.shadowColor = isBoy ? "#f59e0b" : "#fb7185";
        ctx.shadowBlur = 12;
        ctx.strokeStyle = isBoy ? "#d97706" : "#e11d48";
        ctx.lineWidth = (sl.comboStep === 2 ? 6 : 4) * p + 1;
        ctx.beginPath();
        ctx.arc(
          sl.x + sl.dir * (16 + expand * 22),
          sl.y,
          arcR,
          sl.dir > 0 ? -Math.PI * 0.44 : Math.PI * 0.56,
          sl.dir > 0 ? Math.PI * 0.44 : Math.PI * 1.44,
        );
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2 * p;
        ctx.beginPath();
        ctx.arc(
          sl.x + sl.dir * (20 + expand * 24),
          sl.y,
          arcR * 0.88,
          sl.dir > 0 ? -Math.PI * 0.36 : Math.PI * 0.64,
          sl.dir > 0 ? Math.PI * 0.36 : Math.PI * 1.36,
        );
        ctx.stroke();
        ctx.restore();
      }
      for (const fb of fireballs) {
        const projClip = spriteSet.projectiles[fb.style];
        if (
          drawProjectileSprite(ctx, projClip, {
            x: fb.x,
            y: fb.y,
            vx: fb.vx,
            vy: fb.vy,
            style: fb.style,
            timeSec: now / 1000,
          })
        ) {
          continue;
        }
        ctx.save();
        ctx.shadowColor = isBoy ? "#fbbf24" : "#fb7185";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = isBoy ? "#fef08a" : "#fda4af";
        ctx.fillStyle = isBoy ? "#fde047" : "#fb7185";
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
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
    };
  }, [activeSpriteSet, girlSkinId, playerGender]);

  return (
    <div className="fixed inset-0 z-[66] flex select-none items-center justify-center overflow-hidden bg-stone-900/70 p-1.5 backdrop-blur-sm sm:p-3">
      <div className="relative my-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-[min(97vw,max(320px,calc((100dvh-7.25rem)*16/9)))] flex-col overflow-hidden rounded-2xl border border-[#d6c6ae] bg-[#f8f3ea] shadow-2xl sm:max-h-[calc(100dvh-1.5rem)] sm:rounded-3xl">
        {/* Top Minimalist HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfd1bc] bg-[#f2eadc] px-4 py-2 text-xs text-[#4a3728]">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-[#b99f7d] bg-[#fbf7f0] px-2.5 py-0.5 font-bold tracking-wider text-[#4a3728]">
              訓練場
            </span>
            <span className="text-[11px] font-semibold text-[#7d664f]">
              羊皮紙大地色動作測試場（斜坡・跳台・假人）
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {playerGender === "girl" && (
              <button
                type="button"
                onClick={() =>
                  setGirlSkinId((prev) =>
                    prev === "girl-valkyrie"
                      ? "girl-calico"
                      : prev === "girl-calico"
                        ? "girl-snowman"
                        : prev === "girl-snowman"
                          ? "girl-mushroom"
                          : prev === "girl-mushroom"
                            ? "girl-pajama"
                            : prev === "girl-pajama"
                              ? "girl-blackcat"
                              : prev === "girl-blackcat"
                                ? "girl-caterpillar"
                                : prev === "girl-caterpillar"
                                  ? "default-girl"
                                  : "girl-valkyrie",
                  )
                }
                className="cursor-pointer rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100"
              >
                造型：
                {girlSkinId === "girl-valkyrie"
                  ? "聖騎士女武神裝"
                  : girlSkinId === "girl-calico"
                    ? "三花貓耳冬裝"
                    : girlSkinId === "girl-snowman"
                      ? "雪人少女冬日裝"
                      : girlSkinId === "girl-mushroom"
                        ? "紅帽蘑菇少女"
                        : girlSkinId === "girl-pajama"
                          ? "星月睡衣少女"
                          : girlSkinId === "girl-blackcat"
                            ? "黑貓斗篷少女"
                            : girlSkinId === "girl-caterpillar"
                              ? "黃金毛蟲冬裝"
                              : "暖意少女"}
                （點我換裝）
              </button>
            )}
            <button
              type="button"
              onClick={() => setTunerOpen((prev) => !prev)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                tunerOpen
                  ? "border-sky-500 bg-sky-100 text-sky-900"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              ⚙ 動作精修
            </button>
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

        {/* 16:9 Warm Parchment Stage */}
        <div className="relative aspect-[16/9] w-full bg-[#efe6d5]">
          {tunerOpen && (
            <SpriteTunerOverlay
              spriteSet={activeSpriteSet}
              tunerState={tunerState}
              onChangeState={setTunerState}
              onClose={() => {
                setTunerOpen(false);
                setTunerState((prev) => ({
                  ...prev,
                  previewClipKey: "auto",
                  lockedFrame: -1,
                }));
              }}
            />
          )}
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-crosshair object-contain"
          />
        </div>

        {/* Bottom Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dfd1bc] bg-[#f2eadc] px-4 py-2 text-[11px] text-[#5c4632]">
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

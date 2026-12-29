import { useEffect, useRef, useState } from "react";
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

type Mash2DAttackKind = "spike" | "claw" | "beam" | "lunge";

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
  comboStep: 1 | 2 | 3;
}

interface PlayerFireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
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

function drawMaybeSheet(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  tSec: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  if (aspect >= 2.5) {
    const frameCount = Math.max(1, Math.round(aspect));
    const fw = img.naturalWidth / frameCount;
    const fh = img.naturalHeight;
    const f = Math.floor((tSec * 12) % frameCount);
    ctx.drawImage(img, f * fw, 0, fw, fh, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
}

export function MashRemnant2DBattleModal({
  loopCount,
  playerGender,
  canMaroRevive,
  onVictory,
  onDefeat,
}: MashRemnant2DBattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);
  const canMaroReviveRef = useRef(canMaroRevive);

  const maxPlayerHp = canMaroRevive ? 7 : 6;
  const bossMaxHp = 480 + Math.min(180, loopCount * 35);

  const [playerHp, setPlayerHp] = useState(maxPlayerHp);
  const [bossHp, setBossHp] = useState(bossMaxHp);
  const [bossLine, setBossLine] = useState(
    "「既然連法陣都碎了……那就一起化作永冬的養分吧！！！」",
  );
  const [activeSkillLabel, setActiveSkillLabel] = useState<string | null>(
    "終焉殘軀覺醒中……",
  );
  const [introActive, setIntroActive] = useState(true);
  const [victoryBeat, setVictoryBeat] = useState(false);
  const [defeatedReason, setDefeatedReason] = useState<string | null>(null);
  const retry2DRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
    canMaroReviveRef.current = canMaroRevive;
  }, [canMaroRevive, onVictory, onDefeat]);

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
    const imgFloor = loadImg(SCENE_ASSETS.bossIceFloor);
    const imgBossIdle = loadImg(SCENE_ASSETS.boss2dMashIdle);
    const imgBossLunge = loadImg(SCENE_ASSETS.boss2dMashLunge);
    const imgBossRoar = loadImg(SCENE_ASSETS.boss2dMashRoar);
    const imgBossSpike = loadImg(SCENE_ASSETS.boss2dMashSpike);
    const imgBossBeam = loadImg(SCENE_ASSETS.boss2dMashBeam);
    const imgBossClaw = loadImg(SCENE_ASSETS.boss2dMashClaw);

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
      isBoy ? SCENE_ASSETS.playerBoyJump : SCENE_ASSETS.playerGirlWalk,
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
    let pAttackCooldown = 0;
    let pComboStep: 1 | 2 | 3 = 1;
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
    let bState: "intro" | "idle" | "roar" | "lunge" | "defeat" = "intro";
    let bAttackCooldown = 1.1;
    let bLastAttack: Mash2DAttackKind = "lunge";
    let bLungeTimer = 0;

    let shakeAmp = 8;
    let shakeTimer = 0.6;
    let flashColor = "#ef4444";
    let flashAlpha = 0.3;

    const spikes: SpikeHazard[] = [];
    const claws: ClawSweepHazard[] = [];
    const beams: BeamHazard[] = [];
    const slashes: PlayerSlash[] = [];
    const fireballs: PlayerFireball[] = [];
    const particles: Particle[] = [];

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

    const damagePlayer = (dmg: number, reason: string) => {
      if (settled || pInvuln > 0 || pDashTimer > 0 || bState === "defeat") {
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
        spikes.length = 0;
        claws.length = 0;
        beams.length = 0;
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
      bLungeTimer = 0;
      bAttackCooldown = 1.0;
      spikes.length = 0;
      claws.length = 0;
      beams.length = 0;
      fireballs.length = 0;
      slashes.length = 0;
      pausedForRetry = false;
      setPlayerHp(maxPlayerHp);
      setBossHp(bossMaxHp);
      setActiveSkillLabel(null);
      setBossLine("「……還沒結束……再來吧！」");
      audioEngine.playWoodTap();
    };

    const damageBoss = (dmg: number, hitX: number, hitY: number) => {
      if (settled || bState === "intro" || bState === "defeat") return;
      bHp = Math.max(0, bHp - dmg);
      bHitFlash = 0.12;
      setBossHp(bHp);
      spawnParticles(hitX, hitY, "#fca5a5", 8, 170);
      if (bHp <= 0) {
        bState = "defeat";
        victoryTimer = 1.9;
        spikes.length = 0;
        claws.length = 0;
        beams.length = 0;
        shakeAmp = 14;
        shakeTimer = 0.85;
        flashColor = "#fef08a";
        flashAlpha = 0.55;
        audioEngine.playDoorSlam();
        audioEngine.stopBgm(1200);
        setActiveSkillLabel(null);
        setBossLine("「……原來……雪終於停了嗎……」");
        setVictoryBeat(true);
        spawnParticles(bX, bY - 90, "#fca5a5", 45, 290);
        spawnParticles(bX, bY - 90, "#fde047", 30, 250);
      }
    };

    const triggerSlash = () => {
      if (settled || introTimer > 0 || pAttackCooldown > 0 || bState === "defeat") {
        return;
      }
      const step = pComboStep;
      pComboStep = step === 1 ? 2 : step === 2 ? 3 : 1;
      pComboReset = 0.72;
      pAttackCooldown = step === 3 ? 0.34 : 0.21;
      pAttackFacing = pFacing;
      audioEngine.playDoorPush();

      const slashX = pX + pAttackFacing * 68;
      const slashY = pCrouching ? pY - 30 : pY - 46;
      slashes.push({
        x: slashX,
        y: slashY,
        dir: pFacing,
        timer: 0.18,
        maxTimer: 0.18,
        comboStep: step,
      });

      // Fireball wave on every slash (stronger on combo 3)
      fireballs.push({
        x: pX + pFacing * 36,
        y: pY - 48,
        vx: pFacing * (step === 3 ? 690 : 560),
        vy: 0,
        r: step === 3 ? 17 : 12,
        life: 1.4,
      });

      // Melee hit check against Boss
      const bossBox = { x: bX - 105, y: bY - 190, w: 210, h: 190 };
      const slashBox = {
        x: slashX - 75,
        y: slashY - 58,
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
        damageBoss(step === 3 ? 28 : 16, slashX, slashY);
      }
    };

    const triggerJump = () => {
      if (settled || introTimer > 0 || pJumpsLeft <= 0 || bState === "defeat") {
        return;
      }
      pVy = pJumpsLeft === 2 ? -670 : -600;
      pOnGround = false;
      pCrouching = false;
      pJumpsLeft -= 1;
      pJumpStretch = 0.16;
      pLandSquash = 0;
      audioEngine.playJump();
      spawnParticles(pX, pY, "#e2e8f0", 7, 110);
    };

    const triggerDash = () => {
      if (
        settled ||
        introTimer > 0 ||
        pDashCooldown > 0 ||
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
      const pool: Mash2DAttackKind[] = ["spike", "claw", "beam", "lunge"];
      const candidates = pool.filter((k) => k !== bLastAttack);
      const next =
        candidates[Math.floor(Math.random() * candidates.length)] ?? "spike";
      bLastAttack = next;
      bFacing = pX < bX ? -1 : 1;

      if (next === "spike") {
        bState = "roar";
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
            warnTimer: 0.78,
            warnMax: 0.78,
            activeTimer: 0.62,
            activeMax: 0.62,
          });
        }
        bAttackCooldown = 2.05;
      } else if (next === "claw") {
        bState = "lunge";
        setActiveSkillLabel("深淵菌爪橫掃");
        setBossLine("「逃不掉的……巨爪會碾碎整個洞穴！！」");
        const fromLeft = bX < LOGICAL_W / 2;
        claws.push({
          fromLeft,
          y: GROUND_Y - 155,
          h: 155,
          x: fromLeft ? -520 : LOGICAL_W,
          w: 580,
          warnTimer: 0.8,
          warnMax: 0.8,
          activeTimer: 0.75,
          activeMax: 0.75,
        });
        bAttackCooldown = 2.1;
      } else if (next === "beam") {
        bState = "roar";
        setActiveSkillLabel("終焉血束咆哮");
        setBossLine("「凝視深淵吧——終焉血束！！！」");
        const fromLeft = bX < LOGICAL_W / 2;
        const highBeam = pY < 470 && Math.random() < 0.5;
        beams.push({
          fromLeft,
          originX: bX + (fromLeft ? 85 : -85),
          y: highBeam ? 372 : GROUND_Y - 132,
          h: 118,
          warnTimer: 0.92,
          warnMax: 0.92,
          activeTimer: 0.68,
          activeMax: 0.68,
        });
        bAttackCooldown = 2.25;
      } else {
        bState = "lunge";
        setActiveSkillLabel("狂暴突進撲擊");
        setBossLine("「碎裂吧！！！」");
        bLungeTimer = 0.85;
        bVx = bFacing * 640;
        bAttackCooldown = 1.95;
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
      if (code === "Space" || code === "KeyW" || code === "ArrowUp") {
        if (!keys.has(code)) triggerJump();
      } else if (code === "KeyJ") {
        triggerSlash();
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
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;

      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 0.9);
      if (pInvuln > 0) pInvuln = Math.max(0, pInvuln - dt);
      if (pDashCooldown > 0) pDashCooldown = Math.max(0, pDashCooldown - dt);
      if (pAttackCooldown > 0) pAttackCooldown = Math.max(0, pAttackCooldown - dt);
      if (pLandSquash > 0) pLandSquash = Math.max(0, pLandSquash - dt * 1.45);
      if (pJumpStretch > 0) pJumpStretch = Math.max(0, pJumpStretch - dt * 1.25);
      if (pComboReset > 0) {
        pComboReset -= dt;
        if (pComboReset <= 0) pComboStep = 1;
      }
      if (bHitFlash > 0) bHitFlash = Math.max(0, bHitFlash - dt);

      if (pausedForRetry) {
        // Skip physics update while retry modal is open
      } else if (introTimer > 0) {
        introTimer -= dt;
        if (introTimer <= 0) {
          bState = "idle";
          setIntroActive(false);
          setActiveSkillLabel(null);
        }
      } else if (bState === "defeat") {
        if (victoryTimer > 0) {
          victoryTimer -= dt;
          if (victoryTimer <= 0 && !settled) {
            settled = true;
            onVictoryRef.current();
          }
        }
      } else {
        // Player horizontal movement
        const moveLeft = keys.has("KeyA") || keys.has("ArrowLeft");
        const moveRight = keys.has("KeyD") || keys.has("ArrowRight");
        const holdDown = keys.has("KeyS") || keys.has("ArrowDown");
        const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
        const wasOnGround = pOnGround;
        const prevVy = pVy;

        if (pDashTimer > 0) {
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
            if (slashes.length === 0) {
              pFacing = dir as 1 | -1;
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
        if (bLungeTimer > 0) {
          bLungeTimer -= dt;
          bX += bVx * dt;
          if (bX < 130) {
            bX = 130;
            bVx = 0;
          } else if (bX > LOGICAL_W - 130) {
            bX = LOGICAL_W - 130;
            bVx = 0;
          }
          if (Math.random() < 0.45) {
            spawnParticles(bX, GROUND_Y - 12, "#dc2626", 1, 90);
          }
          if (bLungeTimer <= 0) {
            bState = "idle";
            bVx = 0;
          }
        } else {
          bFacing = pX < bX ? -1 : 1;
          // Gentle stalking toward mid-range when idle
          if (bState === "idle") {
            const dist = pX - bX;
            if (Math.abs(dist) > 260) {
              bX += Math.sign(dist) * 115 * dt;
            }
          }
          bAttackCooldown -= dt;
          if (bAttackCooldown <= 0) {
            chooseAttack();
          } else if (bState === "roar" && bAttackCooldown < 1.1) {
            bState = "idle";
          }
        }

        // Boss body contact hitbox
        const pHitH = pCrouching ? 46 : 78;
        if (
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
          damagePlayer(1, "你被「終焉殘軀・馬許」的狂暴軀殼撞碎了防線……");
        }
      }

      // Update Slashes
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
          bState !== "defeat" &&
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
          damageBoss(fb.r > 14 ? 19 : 11, fb.x, fb.y);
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
          const targetX = c.fromLeft
            ? -560 + prog * (LOGICAL_W + 640)
            : LOGICAL_W - prog * (LOGICAL_W + 640);
          c.x = targetX;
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
          if (
            rectsOverlap(
              pX - 20,
              pY - 72,
              40,
              72,
              0,
              bm.y + 14,
              LOGICAL_W,
              bm.h - 28,
            )
          ) {
            damagePlayer(1, "你被終焉血束的猩紅衝擊波吞噬了……");
          }
          if (bm.activeTimer <= 0) beams.splice(i, 1);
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
      if (shakeTimer > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeAmp * 2,
          (Math.random() - 0.5) * shakeAmp * 2,
        );
      }

      // 1. Shattered Cave Background
      if (bgCave.complete && bgCave.naturalWidth > 0) {
        ctx.drawImage(bgCave, 0, 0, LOGICAL_W, LOGICAL_H);
      } else {
        ctx.fillStyle = "#0b070c";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }
      ctx.fillStyle = "rgba(18, 4, 10, 0.48)";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 2. Ground Floor
      if (imgFloor.complete && imgFloor.naturalWidth > 0) {
        ctx.drawImage(imgFloor, 0, GROUND_Y - 12, LOGICAL_W, LOGICAL_H - GROUND_Y + 20);
      }
      ctx.fillStyle = "rgba(28, 6, 12, 0.55)";
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);
      ctx.strokeStyle = "rgba(248, 113, 113, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(LOGICAL_W, GROUND_Y);
      ctx.stroke();

      // 3. Floating Platforms
      for (const plat of ARENA_PLATFORMS) {
        ctx.save();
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

      // 4. Spike Hazards
      for (const s of spikes) {
        ctx.save();
        if (s.warnTimer > 0) {
          const p = 1 - s.warnTimer / s.warnMax;
          ctx.fillStyle = `rgba(220, 38, 38, ${(0.18 + p * 0.32).toFixed(3)})`;
          ctx.fillRect(s.x - s.w / 2, GROUND_Y - s.h, s.w, s.h);
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = "#fca5a5";
          ctx.lineWidth = 2;
          ctx.strokeRect(s.x - s.w / 2, GROUND_Y - s.h, s.w, s.h);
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

      // 5. Boss Sprite ("終焉殘軀・馬許")
      {
        const bossImg =
          bState === "roar" || bState === "intro"
            ? imgBossRoar
            : bState === "lunge"
              ? imgBossLunge
              : imgBossIdle;
        if (bossImg.complete && bossImg.naturalWidth > 0) {
          const bob = bState === "idle" ? Math.sin(now * 0.005) * 6 : 0;
          const aspect = bossImg.naturalWidth / Math.max(1, bossImg.naturalHeight);
          const singleW =
            aspect >= 2.5
              ? bossImg.naturalWidth / Math.max(1, Math.round(aspect))
              : bossImg.naturalWidth;
          const drawH = 335;
          const drawW = drawH * (singleW / Math.max(1, bossImg.naturalHeight));
          ctx.save();
          if (bState === "defeat") {
            ctx.globalAlpha = Math.max(0, victoryTimer / 1.9);
          }
          ctx.translate(bX, bY + bob);
          if (bFacing < 0) ctx.scale(-1, 1);
          ctx.shadowColor = "rgba(239, 68, 68, 0.55)";
          ctx.shadowBlur = 22;
          if (bHitFlash > 0) {
            ctx.filter = "brightness(1.85) saturate(1.4)";
          }
          drawMaybeSheet(
            ctx,
            bossImg,
            now / 1000,
            -drawW / 2,
            -drawH + 18,
            drawW,
            drawH,
          );
          ctx.restore();
        }
      }

      // 6. Claw Sweep Hazards
      for (const c of claws) {
        ctx.save();
        if (c.warnTimer > 0) {
          const p = 1 - c.warnTimer / c.warnMax;
          ctx.fillStyle = `rgba(220, 38, 38, ${(0.16 + p * 0.28).toFixed(3)})`;
          ctx.fillRect(0, c.y, LOGICAL_W, c.h);
          ctx.setLineDash([10, 6]);
          ctx.strokeStyle = "#f87171";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(0, c.y, LOGICAL_W, c.h);
        } else if (imgBossClaw.complete && imgBossClaw.naturalWidth > 0) {
          ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
          if (!c.fromLeft) ctx.scale(-1, 1);
          ctx.drawImage(imgBossClaw, -c.w / 2, -c.h / 2, c.w, c.h);
        }
        ctx.restore();
      }

      // 7. Crimson Fungal Beam Hazards
      for (const bm of beams) {
        ctx.save();
        if (bm.warnTimer > 0) {
          const p = 1 - bm.warnTimer / bm.warnMax;
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.14 + p * 0.32).toFixed(3)})`;
          ctx.fillRect(0, bm.y, LOGICAL_W, bm.h);
          ctx.strokeStyle = "#fecaca";
          ctx.lineWidth = 2 + p * 3;
          ctx.beginPath();
          ctx.moveTo(0, bm.y + bm.h / 2);
          ctx.lineTo(LOGICAL_W, bm.y + bm.h / 2);
          ctx.stroke();
        } else if (imgBossBeam.complete && imgBossBeam.naturalWidth > 0) {
          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 26;
          ctx.translate(LOGICAL_W / 2, bm.y + bm.h / 2);
          if (!bm.fromLeft) ctx.scale(-1, 1);
          ctx.drawImage(imgBossBeam, -LOGICAL_W / 2, -bm.h * 0.8, LOGICAL_W, bm.h * 1.6);
        }
        ctx.restore();
      }

      // 8. Player Sprite (matches SideScrollExpeditionModal single-frame sprites)
      {
        const activeSlash = slashes[0];
        const isAttacking = Boolean(activeSlash);
        const isDashing = pDashTimer > 0;
        const isMoving = Math.abs(pVx) > 20;
        pCrouchBlend += ((pCrouching ? 1 : 0) - pCrouchBlend) * Math.min(1, dt * 18);
        const renderFacing = activeSlash ? activeSlash.dir : pFacing;
        const pImg = isAttacking
          ? imgPlayerAttack
          : isDashing
            ? imgPlayerWalk
            : !pOnGround
              ? imgPlayerJump
              : isMoving
                ? imgPlayerWalk
                : imgPlayerBase;
        if (pImg.complete && pImg.naturalWidth > 0) {
          ctx.save();
          if (pInvuln > 0 && Math.floor(now * 0.025) % 2 === 0) {
            ctx.globalAlpha = 0.45;
          }
          const crouchAmt = pCrouchBlend;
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
          if (isDashing) {
            sx = 1.16;
            sy = 0.88;
            rot = 0.24;
            lungeShift = renderFacing * 8;
          }
          if (activeSlash) {
            if (activeSlash.comboStep === 3) {
              lungeShift = renderFacing * 18;
              rot = 0.14;
              sx = 1.08 * (1 + crouchAmt * 0.1);
              sy = 0.94 * (1 - crouchAmt * 0.25);
            } else {
              lungeShift = renderFacing * 10;
              rot = -0.06;
            }
          }
          const drawH = isAttacking ? (isBoy ? 92 : 86) : 88;
          const drawW = drawH * (pImg.naturalWidth / Math.max(1, pImg.naturalHeight));
          ctx.translate(pX + lungeShift, pY + 2 - bounce);
          ctx.scale(renderFacing * sx, sy);
          if (rot !== 0) ctx.rotate(rot);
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
          ctx.drawImage(pImg, -drawW / 2, -drawH, drawW, drawH);
          ctx.restore();
        }
      }

      // 9. Slashes & Fireballs
      for (const sl of slashes) {
        const alpha = sl.timer / sl.maxTimer;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sl.comboStep === 3 ? "#fde047" : "#bae6fd";
        ctx.shadowColor = sl.comboStep === 3 ? "#f59e0b" : "#38bdf8";
        ctx.shadowBlur = 16;
        ctx.lineWidth = sl.comboStep === 3 ? 7 : 4.5;
        ctx.beginPath();
        ctx.arc(
          sl.x - sl.dir * 18,
          sl.y,
          56,
          sl.dir > 0 ? -Math.PI * 0.42 : Math.PI * 0.58,
          sl.dir > 0 ? Math.PI * 0.42 : Math.PI * 1.42,
        );
        ctx.stroke();
        ctx.restore();
      }

      for (const fb of fireballs) {
        ctx.save();
        ctx.fillStyle = "#fde047";
        ctx.shadowColor = "#f97316";
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, fb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, fb.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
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
  }, [bossMaxHp, maxPlayerHp, playerGender]);

  const hpPct = Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2 sm:p-4">
      <div className="relative flex w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-red-500/45 bg-[#09050a] shadow-[0_0_70px_rgba(220,38,38,0.4)]">
        {/* Top HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-500/25 bg-[#12070d]/95 px-4 py-2.5 text-xs text-parchment">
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
              <span>終焉殘軀・馬許</span>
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

          <div className="text-[11px] font-semibold text-amber-200/90">
            {activeSkillLabel ? `⚠ ${activeSkillLabel}` : "狂暴殘軀交戰中"}
          </div>
        </div>

        {/* 16:9 Canvas Stage */}
        <div className="relative aspect-[16/9] w-full bg-black">
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-crosshair object-contain"
          />

          {/* Boss Intro Banner */}
          {introActive && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45 text-center">
              <span className="rounded-full border border-red-400/60 bg-red-950/80 px-4 py-1 text-xs font-bold tracking-[0.28em] text-red-300">
                FINAL BERSERK FORM
              </span>
              <h2 className="mt-3 font-serif-story text-3xl font-black tracking-[0.16em] text-red-100 drop-shadow-[0_0_24px_rgba(239,68,68,0.9)] sm:text-5xl">
                終焉殘軀・馬許
              </h2>
            </div>
          )}

          {/* Victory Beat */}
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
                </div>
              </div>
            </div>
          )}

          {/* Boss Quote Pill */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
            <div className="rounded-full border border-red-400/35 bg-black/75 px-4 py-1.5 text-xs font-medium text-red-100 shadow-lg backdrop-blur-xs">
              {bossLine}
            </div>
          </div>
        </div>

        {/* Bottom Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-500/20 bg-[#0d070b] px-4 py-2 text-[11px] text-parchment/75">
          <span>
            <strong className="text-amber-200">A / D</strong> 移動　
            <strong className="text-amber-200">W / Space</strong> 跳躍（可二段跳）　
            <strong className="text-amber-200">左鍵 / J</strong> 三段斬擊＋火球　
            <strong className="text-amber-200">右鍵 / Shift</strong> 衝刺閃避
          </span>
          <span className="text-red-300/80">擊敗「終焉殘軀・馬許」即可迎來結局</span>
        </div>
      </div>
    </div>
  );
}

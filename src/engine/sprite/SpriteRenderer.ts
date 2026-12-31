import type { LoadedSpriteClip } from "./types";

export interface SpriteRenderOptions {
  /** 角色腳底中心點世界座標 X */
  x: number;
  /** 角色腳底中心點世界座標 Y */
  y: number;
  /** 朝向 (1 = 右, -1 = 左) */
  facing: 1 | -1;
  /** 循環播放時間（秒），GIF 迴圈或 Sprite Sheet 計時使用 */
  animTimeSec?: number | undefined;
  /** 正規化進度 [0..1]，優先於 animTimeSec（例如攻擊揮斬進度） */
  progress?: number | undefined;
  /** 直接指定 Sprite Sheet 影格索引 */
  frameIndex?: number | undefined;
  /** 額外擠壓拉伸 X / Y */
  scaleX?: number | undefined;
  scaleY?: number | undefined;
  /** 旋轉弧度 */
  rotation?: number | undefined;
  /** 整體透明度 */
  alpha?: number | undefined;
  /** 陰影發光顏色 */
  shadowColor?: string | undefined;
  shadowBlur?: number | undefined;
  /** 是否繪製衝刺速度線 */
  dashLinesColor?: string | undefined;
}

export interface ResolvedFrame {
  source: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  drawH: number;
  drawW: number;
  footPadPx: number;
}

export function resolveClipFrame(
  clip: LoadedSpriteClip,
  opts: Pick<SpriteRenderOptions, "animTimeSec" | "progress" | "frameIndex">,
): ResolvedFrame | null {
  const { spec, metrics } = clip;

  let source: CanvasImageSource | null = null;
  let sx = 0;
  let sy = 0;
  let sw = 0;
  let sh = 0;

  if (clip.frames.length > 0) {
    const totalMs = Math.max(100, clip.totalDurationMs);
    let targetMs: number;
    if (opts.progress !== undefined) {
      targetMs = Math.max(0, Math.min(1, opts.progress)) * totalMs;
    } else {
      const tMs = Math.max(0, (opts.animTimeSec ?? 0) * 1000);
      targetMs = spec.loop === false ? Math.min(totalMs, tMs) : tMs % totalMs;
    }
    let acc = 0;
    let picked = clip.frames[clip.frames.length - 1]!;
    for (let i = 0; i < clip.frames.length; i += 1) {
      acc += clip.durationsMs[i] ?? 100;
      if (targetMs <= acc) {
        picked = clip.frames[i]!;
        break;
      }
    }
    source = picked;
    sw = picked.width;
    sh = picked.height;
  } else if (clip.image && clip.image.complete && clip.image.naturalWidth > 0) {
    source = clip.image;
    const count = Math.max(1, clip.frameCount);
    let fIdx = 0;
    if (count > 1) {
      if (opts.progress !== undefined) {
        fIdx = Math.floor(Math.max(0, Math.min(0.9999, opts.progress)) * count);
      } else if (opts.frameIndex !== undefined) {
        fIdx = ((Math.floor(opts.frameIndex) % count) + count) % count;
      } else {
        const fps = spec.fps ?? 8;
        const step = Math.floor((opts.animTimeSec ?? 0) * fps);
        fIdx = spec.loop === false ? Math.min(count - 1, step) : ((step % count) + count) % count;
      }
    }
    sw = clip.frameWidth || clip.image.naturalWidth / count;
    sh = clip.frameHeight || clip.image.naturalHeight;
    sx = fIdx * sw;
  }

  if (!source || sw <= 0 || sh <= 0) return null;

  const drawH =
    spec.fixedDrawHeight ??
    spec.targetVisualHeight / Math.max(0.25, metrics.contentRatio);
  const drawW = drawH * (sw / sh);
  const footPadPx = drawH * metrics.bottomPadRatio;

  return { source, sx, sy, sw, sh, drawH, drawW, footPadPx };
}

/**
 * 依 Sprite 規格與實測邊界繪製角色或物件，自動維持等比視覺身高與腳底對齊。
 */
export function drawSpriteClip(
  ctx: CanvasRenderingContext2D,
  clip: LoadedSpriteClip,
  opts: SpriteRenderOptions,
): boolean {
  const frame = resolveClipFrame(clip, opts);
  if (!frame) return false;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

  const footY = opts.y + frame.footPadPx + (clip.spec.footOffsetY ?? 0);
  ctx.translate(opts.x, footY);
  ctx.scale(opts.facing * (opts.scaleX ?? 1), opts.scaleY ?? 1);
  if (opts.rotation) ctx.rotate(opts.rotation);

  if (opts.dashLinesColor) {
    ctx.save();
    ctx.strokeStyle = opts.dashLinesColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i += 1) {
      const ly = -frame.drawH * (0.28 + i * 0.24);
      ctx.beginPath();
      ctx.moveTo(-frame.drawW * 0.42, ly);
      ctx.lineTo(-frame.drawW * 0.95 - i * 10, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.imageSmoothingEnabled = false;
  if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 12;
  }

  ctx.drawImage(
    frame.source,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    -frame.drawW / 2,
    -frame.drawH,
    frame.drawW,
    frame.drawH,
  );

  ctx.restore();
  return true;
}

/**
 * 繪製造型專屬投射物（支援旋風自轉、升斬仰角與突刺水平方向）。
 */
export function drawProjectileSprite(
  ctx: CanvasRenderingContext2D,
  clip: LoadedSpriteClip | undefined,
  opts: {
    x: number;
    y: number;
    vx: number;
    vy?: number;
    style: "uppercut" | "thrust" | "spin";
    timeSec: number;
  },
): boolean {
  if (!clip) return false;
  const frame = resolveClipFrame(clip, { animTimeSec: opts.timeSec });
  if (!frame) return false;

  const size =
    opts.style === "thrust" ? 68 : opts.style === "spin" ? 56 : 48;
  const aspect = frame.sw / Math.max(1, frame.sh);
  const drawH = size;
  const drawW = size * aspect;
  const dir = opts.vx >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  if (opts.style === "spin") {
    ctx.rotate(opts.timeSec * 14 * dir);
  } else {
    ctx.scale(dir, 1);
    const vy = opts.vy ?? 0;
    if (vy !== 0) {
      ctx.rotate(Math.atan2(vy, Math.abs(opts.vx)));
    }
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    frame.source,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    -drawW / 2,
    -drawH / 2,
    drawW,
    drawH,
  );
  ctx.restore();
  return true;
}

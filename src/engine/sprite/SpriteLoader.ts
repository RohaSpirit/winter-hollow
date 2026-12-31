import type {
  LoadedSpriteClip,
  SpriteBoundsMetrics,
  SpriteClipSpec,
} from "./types";

const DEFAULT_METRICS: SpriteBoundsMetrics = {
  contentRatio: 1,
  bottomPadRatio: 0,
};

/**
 * 全域 Sprite 快取池：相同 id + src 只載入、解碼與去背一次，
 * 避免過傳點或切換場景重複下載造成卡頓與記憶體波動。
 */
const clipCache = new Map<string, LoadedSpriteClip>();
const pendingCache = new Map<string, Promise<LoadedSpriteClip>>();

function getCacheKey(spec: SpriteClipSpec): string {
  return `${spec.id}::${spec.src}::${spec.kind}::${spec.removeBlackBg ? "nobg" : "raw"}::${spec.frames ?? "auto"}`;
}

/**
 * 從圖片邊緣執行 Flood-Fill 移除純黑背景，產生去背 ImageBitmap。
 */
export async function removeBlackBgToBitmap(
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
  for (let y = 0; y < h; y += 1) {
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
    if (x + 1 < w) enqueue(idx + 1);
    if (y > 0) enqueue(idx - w);
    if (y + 1 < h) enqueue(idx + w);
  }

  // Soft-feather edge pixels next to removed black background
  for (let i = 0; i < total; i += 1) {
    if (visited[i]) continue;
    const p = i * 4;
    if ((data[p + 3] ?? 0) === 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    const nearCleared =
      (x > 0 && visited[i - 1]) ||
      (x + 1 < w && visited[i + 1]) ||
      (y > 0 && visited[i - w]) ||
      (y + 1 < h && visited[i + w]);
    if (nearCleared) {
      const lum = Math.max(data[p] ?? 0, data[p + 1] ?? 0, data[p + 2] ?? 0);
      if (lum < 72) {
        data[p + 3] = Math.round(((lum - 24) / 48) * 180);
      }
    }
  }

  octx.putImageData(imgData, 0, 0);
  return createImageBitmap(off);
}

/**
 * 量測影像（或單幀）實際非透明內容的垂直邊界比例，供自動對齊身高與腳底使用。
 */
function measureContentBounds(
  source: CanvasImageSource,
  w: number,
  h: number,
): SpriteBoundsMetrics {
  if (w <= 0 || h <= 0) return DEFAULT_METRICS;
  try {
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return DEFAULT_METRICS;
    octx.drawImage(source, 0, 0, w, h);
    const data = octx.getImageData(0, 0, w, h).data;
    let minY = h;
    let maxY = -1;
    // Stride X by 2px for large sprites to keep load-time scan negligible
    const stepX = w > 256 ? 2 : 1;
    for (let y = 0; y < h; y += 1) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += stepX) {
        const p = rowOffset + x * 4;
        const a = data[p + 3] ?? 0;
        if (a >= 16) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          break;
        }
      }
    }
    if (maxY < minY) return DEFAULT_METRICS;
    const contentH = maxY - minY + 1;
    const bottomPad = h - 1 - maxY;
    return {
      contentRatio: Math.max(0.25, Math.min(1, contentH / h)),
      bottomPadRatio: Math.max(0, Math.min(0.45, bottomPad / h)),
    };
  } catch {
    return DEFAULT_METRICS;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

async function decodeClipInternal(
  spec: SpriteClipSpec,
  clip: LoadedSpriteClip,
): Promise<LoadedSpriteClip> {
  if (spec.kind === "gif") {
    const fallbackImg = new Image();
    fallbackImg.src = spec.src;
    clip.image = fallbackImg;

    if (typeof window !== "undefined" && "ImageDecoder" in window) {
      try {
        const res = await fetch(spec.src);
        if (res.ok && res.body) {
          type ImageDecoderCtor = {
            new (init: { data: ReadableStream<Uint8Array>; type: string }): {
              tracks: {
                ready: Promise<void>;
                selectedTrack?: { frameCount: number };
              };
              decode(opts: { frameIndex: number }): Promise<{
                image: {
                  duration?: number | null;
                  displayWidth?: number;
                  displayHeight?: number;
                  codedWidth?: number;
                  codedHeight?: number;
                  close(): void;
                };
              }>;
              close(): void;
            };
          };
          const DecoderCtor = (
            window as unknown as { ImageDecoder: ImageDecoderCtor }
          ).ImageDecoder;
          const decoder = new DecoderCtor({ data: res.body, type: "image/gif" });
          await decoder.tracks.ready;
          const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 0;
          let totalMs = 0;

          for (let i = 0; i < frameCount; i += 1) {
            const result = await decoder.decode({ frameIndex: i });
            const rawUs =
              result.image.duration && result.image.duration > 0
                ? result.image.duration
                : 100_000;
            const durMs = Math.max(20, Math.round(rawUs / 1000));
            const fw =
              result.image.displayWidth || result.image.codedWidth || 256;
            const fh =
              result.image.displayHeight || result.image.codedHeight || 256;
            const bmp = spec.removeBlackBg
              ? await removeBlackBgToBitmap(
                  result.image as unknown as CanvasImageSource,
                  fw,
                  fh,
                )
              : await createImageBitmap(
                  result.image as unknown as CanvasImageSource,
                );
            result.image.close();

            clip.frames.push(bmp);
            clip.durationsMs.push(durMs);
            totalMs += durMs;
          }

          decoder.close();
          clip.totalDurationMs = Math.max(100, totalMs);
          clip.frameCount = clip.frames.length;
          if (clip.frames[0]) {
            clip.frameWidth = clip.frames[0].width;
            clip.frameHeight = clip.frames[0].height;
            if (spec.autoNormalizeBounds !== false) {
              // Measure representative mid-frame for attack GIFs or frame 0 for idle
              const sampleIdx =
                clip.frames.length > 4
                  ? Math.min(clip.frames.length - 1, Math.floor(clip.frames.length * 0.45))
                  : 0;
              clip.metrics = measureContentBounds(
                clip.frames[sampleIdx]!,
                clip.frameWidth,
                clip.frameHeight,
              );
            }
          }
          clip.ready = clip.frames.length > 0;
          return clip;
        }
      } catch {
        // Fallback to <img> below
      }
    }

    // Fallback when ImageDecoder is unavailable or failed
    try {
      await loadImageElement(spec.src);
      clip.frameWidth = fallbackImg.naturalWidth;
      clip.frameHeight = fallbackImg.naturalHeight;
      clip.frameCount = 1;
      clip.ready = fallbackImg.naturalWidth > 0;
    } catch {
      clip.failed = true;
    }
    return clip;
  }

  // Static image or horizontal Sprite Sheet
  try {
    const img = await loadImageElement(spec.src);
    clip.image = img;
    const sw = img.naturalWidth;
    const sh = img.naturalHeight;
    const isSheet =
      spec.kind === "sheet" || (spec.frames !== undefined && spec.frames > 1) || sw > sh * 1.4;
    const count = spec.frames ?? (isSheet ? 4 : 1);
    clip.frameCount = Math.max(1, count);
    clip.frameWidth = sw / clip.frameCount;
    clip.frameHeight = sh;

    if (spec.autoNormalizeBounds !== false && sw > 0 && sh > 0) {
      // Measure vertical bounds across the full sheet (all frames union) so
      // a low-crouching wind-up in frame 0 doesn't inflate the entire animation.
      clip.metrics = measureContentBounds(img, sw, sh);
    }
    clip.ready = sw > 0 && sh > 0;
  } catch {
    clip.failed = true;
  }

  return clip;
}

/**
 * 同步取得（或觸發背景非同步載入）SpriteClip。
 * 同一份素材在全遊戲生命週期內共用快取，不重複下載或解碼。
 */
export function acquireSpriteClip(spec: SpriteClipSpec): LoadedSpriteClip {
  const key = getCacheKey(spec);
  const existing = clipCache.get(key);
  if (existing) return existing;

  const clip: LoadedSpriteClip = {
    spec,
    ready: false,
    failed: false,
    image: null,
    frames: [],
    durationsMs: [],
    totalDurationMs: 100,
    frameWidth: 0,
    frameHeight: 0,
    frameCount: 1,
    metrics: { ...DEFAULT_METRICS },
  };
  clipCache.set(key, clip);

  if (!pendingCache.has(key)) {
    const p = decodeClipInternal(spec, clip).finally(() => {
      pendingCache.delete(key);
    });
    pendingCache.set(key, p);
  }
  return clip;
}

/**
 * 預載整個角色造型包的所有動作片段。
 */
export function preloadSpriteClips(specs: SpriteClipSpec[]): LoadedSpriteClip[] {
  return specs.map((s) => acquireSpriteClip(s));
}

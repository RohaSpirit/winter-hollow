import { useState } from "react";
import type { LoadedSpriteClip } from "@/engine/sprite/types";
import type { LoadedCharacterSpriteSet } from "@/modules/coreCharactersModule";

export type TunerClipKey =
  | "auto"
  | "idle"
  | "walk"
  | "jump"
  | "doubleJump"
  | "crouch"
  | "knockdown"
  | "atk-uppercut"
  | "atk-thrust"
  | "atk-spin";

export interface SpriteTunerState {
  /** 要強制預覽的動作（"auto" 代表跟隨實際操作） */
  previewClipKey: TunerClipKey;
  /** 單幀定格（-1 = 正常播放；0..3 = 定格指定幀） */
  lockedFrame: number;
  /** 動畫播放速度倍率 */
  playbackSpeed: 1 | 0.5 | 0.25;
  /** 是否顯示半透明待機基準疊影與地面輔助線 */
  showGhostOverlay: boolean;
}

interface SpriteTunerOverlayProps {
  spriteSet: LoadedCharacterSpriteSet;
  tunerState: SpriteTunerState;
  onChangeState: (next: SpriteTunerState) => void;
  onClose: () => void;
}

const CLIP_OPTIONS: { key: TunerClipKey; label: string }[] = [
  { key: "auto", label: "跟隨操作" },
  { key: "idle", label: "待機 (idle)" },
  { key: "walk", label: "走路 (walk)" },
  { key: "jump", label: "跳躍 (jump)" },
  { key: "doubleJump", label: "二段跳" },
  { key: "crouch", label: "蹲下" },
  { key: "knockdown", label: "倒地" },
  { key: "atk-uppercut", label: "攻擊1・升斬" },
  { key: "atk-thrust", label: "攻擊2・突刺" },
  { key: "atk-spin", label: "攻擊3・旋風" },
];

export function resolveTunerClip(
  spriteSet: LoadedCharacterSpriteSet,
  key: TunerClipKey,
): LoadedSpriteClip | null {
  switch (key) {
    case "idle":
      return spriteSet.idle;
    case "walk":
      return spriteSet.walk;
    case "jump":
      return spriteSet.jump;
    case "doubleJump":
      return spriteSet.doubleJump;
    case "crouch":
      return spriteSet.crouch;
    case "knockdown":
      return spriteSet.knockdown;
    case "atk-uppercut":
      return spriteSet.attacks.uppercut ?? null;
    case "atk-thrust":
      return spriteSet.attacks.thrust ?? null;
    case "atk-spin":
      return spriteSet.attacks.spin ?? null;
    default:
      return null;
  }
}

export function SpriteTunerOverlay({
  spriteSet,
  tunerState,
  onChangeState,
  onClose,
}: SpriteTunerOverlayProps) {
  const activeKey: TunerClipKey =
    tunerState.previewClipKey === "auto" ? "atk-thrust" : tunerState.previewClipKey;
  const targetClip = resolveTunerClip(spriteSet, activeKey) ?? spriteSet.idle;

  const initialH =
    targetClip.spec.fixedDrawHeight ??
    Math.round(
      targetClip.spec.targetVisualHeight /
        Math.max(0.25, targetClip.metrics.contentRatio),
    );
  const initialOffY = targetClip.spec.footOffsetY ?? 0;

  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);

  const updateClipSpec = (drawH: number, footOffsetY: number) => {
    targetClip.spec.fixedDrawHeight = drawH;
    targetClip.spec.footOffsetY = footOffsetY;
    setTick((n) => n + 1);
  };

  const handleCopyJson = () => {
    const keys: Exclude<TunerClipKey, "auto">[] = [
      "idle",
      "walk",
      "jump",
      "doubleJump",
      "crouch",
      "knockdown",
      "atk-uppercut",
      "atk-thrust",
      "atk-spin",
    ];
    const summary: Record<
      string,
      { fixedDrawHeight?: number; targetVisualHeight: number; footOffsetY: number }
    > = {};
    for (const k of keys) {
      const c = resolveTunerClip(spriteSet, k);
      if (!c) continue;
      summary[k] = {
        ...(c.spec.fixedDrawHeight !== undefined
          ? { fixedDrawHeight: c.spec.fixedDrawHeight }
          : {}),
        targetVisualHeight: c.spec.targetVisualHeight,
        footOffsetY: c.spec.footOffsetY ?? 0,
      };
    }
    const text = JSON.stringify(
      { packId: spriteSet.pack.id, clips: summary },
      null,
      2,
    );
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="absolute right-3 top-14 z-40 w-72 rounded-2xl border border-slate-300 bg-white/95 p-3.5 text-xs text-slate-800 shadow-2xl backdrop-blur-sm"
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2">
        <div>
          <div className="font-bold text-slate-900">⚙ 即時 Sprite 精修器</div>
          <div className="text-[10px] text-slate-500">
            目前造型：{spriteSet.pack.displayName}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-md border border-slate-300 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
        >
          收合
        </button>
      </div>

      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            預覽／調整目標動作
          </label>
          <select
            value={tunerState.previewClipKey}
            onChange={(e) =>
              onChangeState({
                ...tunerState,
                previewClipKey: e.target.value as TunerClipKey,
              })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
          >
            {CLIP_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <span className="font-semibold text-slate-700">
            半透明待機疊影＋貼地基準線
          </span>
          <input
            type="checkbox"
            checked={tunerState.showGhostOverlay}
            onChange={(e) =>
              onChangeState({
                ...tunerState,
                showGhostOverlay: e.target.checked,
              })
            }
            className="size-3.5 accent-amber-600"
          />
        </label>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-600">慢動作</span>
          <div className="flex gap-1">
            {([1, 0.5, 0.25] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() =>
                  onChangeState({ ...tunerState, playbackSpeed: spd })
                }
                className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-bold ${
                  tunerState.playbackSpeed === spd
                    ? "border-amber-500 bg-amber-100 text-amber-900"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-600">單幀定格</span>
          <div className="flex gap-1">
            {([-1, 0, 1, 2, 3] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() =>
                  onChangeState({ ...tunerState, lockedFrame: f })
                }
                className={`cursor-pointer rounded border px-1.5 py-0.5 text-[11px] font-bold ${
                  tunerState.lockedFrame === f
                    ? "border-sky-500 bg-sky-100 text-sky-900"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f === -1 ? "播放" : `#${f + 1}`}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700">
              渲染高度 ({activeKey})
            </span>
            <span className="font-mono text-[11px] font-bold text-amber-700">
              {initialH} px
            </span>
          </div>
          <input
            type="range"
            min={70}
            max={230}
            step={1}
            value={initialH}
            onChange={(e) => updateClipSpec(Number(e.target.value), initialOffY)}
            className="w-full accent-amber-600"
          />

          <div className="mb-1 mt-2 flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700">
              腳底微調 (footOffsetY)
            </span>
            <span className="font-mono text-[11px] font-bold text-sky-700">
              {initialOffY > 0 ? `+${initialOffY}` : initialOffY} px
            </span>
          </div>
          <input
            type="range"
            min={-24}
            max={40}
            step={1}
            value={initialOffY}
            onChange={(e) => updateClipSpec(initialH, Number(e.target.value))}
            className="w-full accent-sky-600"
          />
        </div>

        <button
          type="button"
          onClick={handleCopyJson}
          className="w-full cursor-pointer rounded-lg border border-emerald-500 bg-emerald-600 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
        >
          {copied ? "✓ 已複製此造型參數 JSON！" : "📋 一鍵複製此造型參數 JSON"}
        </button>
      </div>
    </div>
  );
}

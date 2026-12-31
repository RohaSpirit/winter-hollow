export type SpriteSourceKind = "static" | "sheet" | "gif";

export interface SpriteClipSpec {
  id: string;
  src: string;
  kind: SpriteSourceKind;
  /** Sprite Sheet 欄位數（kind === "sheet" 時可指定，未指定則依寬高比推算） */
  frames?: number;
  /** 期望渲染的「實際角色視覺高度（px）」，系統會依實測內容邊界自動縮放 */
  targetVisualHeight: number;
  /** 若設定此值，將鎖定整格渲染高度（px），不因動作屈膝/蹲下/特效而變大變小，但仍保留自動腳底對齊 */
  fixedDrawHeight?: number;
  /** 額外腳底垂直微調（px，正值往下） */
  footOffsetY?: number;
  /** 是否執行 Flood-Fill 黑底去背 */
  removeBlackBg?: boolean;
  /** 是否於載入時自動量測非透明像素邊界以對齊身高與腳底（預設 true） */
  autoNormalizeBounds?: boolean;
  /** 動畫播放 FPS（Sprite Sheet 適用） */
  fps?: number;
  /** 是否循環播放（預設 true） */
  loop?: boolean;
}

export interface SpriteBoundsMetrics {
  /** 內容實際高度佔圖片總高度的比例 (0..1] */
  contentRatio: number;
  /** 圖片底部空白佔圖片總高度的比例 [0..1) */
  bottomPadRatio: number;
}

export interface LoadedSpriteClip {
  spec: SpriteClipSpec;
  ready: boolean;
  failed: boolean;
  /** 單幀或靜態圖來源（kind !== "gif" 時使用，或 GIF 降級為 <img>） */
  image: HTMLImageElement | null;
  /** GIF 解碼後之影格列表 */
  frames: ImageBitmap[];
  durationsMs: number[];
  totalDurationMs: number;
  /** 單幀原始尺寸 */
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  /** 實測內容邊界比例 */
  metrics: SpriteBoundsMetrics;
}

export interface CharacterSpritePack {
  id: string;
  displayName: string;
  clips: {
    idle: SpriteClipSpec;
    idleFallback: SpriteClipSpec;
    walk: SpriteClipSpec;
    jump: SpriteClipSpec;
    doubleJump?: SpriteClipSpec;
    crouch?: SpriteClipSpec;
    knockdown?: SpriteClipSpec;
    dash?: SpriteClipSpec;
    attackFallback: SpriteClipSpec;
    attacks: {
      uppercut: SpriteClipSpec;
      thrust: SpriteClipSpec;
      spin: SpriteClipSpec;
      [custom: string]: SpriteClipSpec;
    };
    projectiles?: {
      uppercut?: SpriteClipSpec | undefined;
      thrust?: SpriteClipSpec | undefined;
      spin?: SpriteClipSpec | undefined;
    };
  };
}

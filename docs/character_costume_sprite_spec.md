# 角色換裝與 Boss Sprite 素材生成規範書

本文件定義《Winter Hollow》2D 探索、訓練場與 2D Boss 戰共用的 **Sprite 模組素材規格** 與 **AI 生圖提示詞（Prompt）標準**。
依本規範產出的素材，可直接接進 [coreCharactersModule.ts](../src/modules/coreCharactersModule.ts) 並由 [SpriteLoader.ts](../src/engine/sprite/SpriteLoader.ts) 自動去背、切格與身高／腳底對齊，不需更動移動、物理與繪製邏輯。

---

## 一、素材設計鐵則

1. **一律面朝右邊（Facing Right）**：程式會自動水平翻轉朝左，所有原圖與影格都必須統一面朝右。
2. **純色背景、無地板與無陰影**：優先使用**透明背景**；若 AI 動圖工具只支援實色背景，請要求 **純黑背景 `#000000`**（系統會自動以 Flood-Fill 去背）。不可包含地板線、地面陰影、文字標籤或血條框。
3. **頭腳完整不裁切（預留 15% 安全邊距）**：包含頭飾、觸角、披風與武器光弧都必須完整落在各自格子內，四周預留至少 15% 透明安全邊距，切勿貼近或壓到格子邊緣。
4. **檔案格式優先序**：
   - **靜態單動作／橫排 Sprite Sheet**：優先轉為 **透明通道 `.avif`**（體積可比 PNG 小 85%–93%）。
   - **複雜動態特效／循環呼吸／連招**：使用 **`.gif`**（純黑底或透明底）。

---

## 二、最推薦的「混搭高幀率」生圖流程（共 3 次搞定）

單張 4×3 總表雖然只需生 1 次，但待機與攻擊各只有 2 格，幀率會明顯不如獨立 GIF 流暢。
若想兼顧 **蜜蜂少女等級的高幀率絲滑動作** 與 **免對齊的省力優點**，最推薦採用「**1 張 4×2 靜態走路總表 ＋ 2 個獨立 GIF**」：
1. **1 張 4×2 總表**：一次產出 `walk`（4 格）+ `jump` + `doubleJump` + `crouch` + `knockdown`。
2. **1 個待機呼吸 GIF**：多幀微幅搖晃呼吸，告別 2 格切換感。
3. **1 個攻擊連招 GIF**：多幀高流暢揮斬與武器光弧特效。

### 4×2 靜態與走路總表 Prompt（附上初始立繪即可）

```text
Using the attached character illustration as strict visual reference (keeping the exact same outfit, colors, face, hairstyle, accessories, proportions, and dark-fantasy 2D pixel art style), generate ONE 2D side-scrolling game Sprite Sheet arranged in a strict, evenly-spaced 4-column by 2-row grid (4x2 = 8 equal square cells, no grid lines or borders drawn).

Every single pose must face strictly RIGHT, full body completely inside its cell without overlapping, keeping consistent head-to-foot body scale across all 8 cells:

Row 1 (Walk Cycle - 4 frames):
- Cell (1,1): Walk frame 1 (contact, right leg forward)
- Cell (1,2): Walk frame 2 (passing, left leg passing)
- Cell (1,3): Walk frame 3 (contact, left leg forward)
- Cell (1,4): Walk frame 4 (passing, right leg passing)

Row 2 (Aerial & Ground Poses - 4 frames):
- Cell (2,1): Jump pose (mid-air upward jump, knees slightly tucked)
- Cell (2,2): Double-jump pose (energetic upward boost with small magic burst under boots)
- Cell (2,3): Low crouch pose
- Cell (2,4): Knocked-down / hurt lying pose

Background must be solid pure transparent (or solid #000000 pitch black). No grid lines, no labels, no floor, no ground shadow, crisp pixel art edges.
```

---

## 二-B、極速一張流「單張 4×4 十六格全動作總表」Prompt（已實測驗證，推薦首選）

當你想為**男主角、女主角或新造型**以「**僅生成 1 張圖**」產出完整高流暢度動作時（已於黑貓斗篷少女、金色星蜂少女實測驗證成功），附上初始立繪（Reference Image）並使用以下提示詞，一次生出 **1 張 4×4 網格大圖**（共 16 格）：

```text
Using the attached character illustration as strict visual reference (keeping the exact same outfit, colors, face, hairstyle, accessories, proportions, and dark-fantasy 2D pixel art style), generate ONE complete 2D side-scrolling game Sprite Sheet arranged in a strict, evenly-spaced 4-column by 4-row grid (4x4 = 16 equal square cells, no grid lines or borders drawn).

Every single pose must face strictly RIGHT, full body completely inside its own cell without overlapping neighboring cells, keeping consistent head-to-foot body scale across all 16 cells:

Row 1 (Walk Cycle - 4 frames):
- Cell (1,1): Walk frame 1 (contact, right leg forward)
- Cell (1,2): Walk frame 2 (passing, left leg passing)
- Cell (1,3): Walk frame 3 (contact, left leg forward)
- Cell (1,4): Walk frame 4 (passing, right leg passing)

Row 2 (Idle Breathing Loop - 4 frames):
- Cell (2,1): Idle frame 1 (neutral standing)
- Cell (2,2): Idle frame 2 (gentle inhale, slight upward bob & soft sway)
- Cell (2,3): Idle frame 3 (cute blink / happy expression, subtle sway)
- Cell (2,4): Idle frame 4 (exhale returning to neutral)

Row 3 (Aerial & Ground Poses - 4 frames):
- Cell (3,1): Jump pose (mid-air upward jump, knees slightly tucked)
- Cell (3,2): Double-jump pose (energetic upward boost with magic burst under boots)
- Cell (3,3): Low crouch pose
- Cell (3,4): Knocked-down / hurt lying pose

Row 4 (Attack Slash Sequence - 4 frames):
- Cell (4,1): Attack frame 1 (quick wind-up stance)
- Cell (4,2): Attack frame 2 (forward swing starting with energy trail)
- Cell (4,3): Attack frame 3 (full impact slash with wide glowing crescent arc)
- Cell (4,4): Attack frame 4 (follow-through recovery with fading sparks)

Background must be solid pure transparent (or solid #000000 pitch black). No grid lines, no labels, no numbers, no floor, no ground shadow, crisp pixel art edges.
```

---

## 二-C、完整三連招「一次貼上產兩張（4×4 ＋ 4×2）」融合 Prompt（已實測大成功，頂級推薦）

適用於對話型 AI，附上初始立繪並貼上這一段即可一次產出完整基礎動作＋三段不同連招（升斬 / 突刺 / 旋風斬）：

```text
Using the attached character illustration as strict visual reference (keeping the exact same outfit, colors, face, hairstyle, accessories, proportions, and dark-fantasy 2D pixel art style), please generate TWO SEPARATE transparent-background (or solid #000000 pitch black) sprite sheet images in sequence. Do NOT merge them into one image.

Every single pose in both images must face strictly RIGHT, with the entire character and all glowing weapon effects comfortably centered inside each cell leaving at least 15% empty padding around all 4 edges (never touching or crossing cell boundaries), consistent head-to-foot body scale, no grid lines, no labels, no floor, no ground shadow, crisp pixel art edges.

=== IMAGE 1: 4x4 Grid (16 equal square cells) ===
Row 1 (Walk Cycle - 4 frames):
- Cell (1,1): Walk frame 1 (contact, right leg forward)
- Cell (1,2): Walk frame 2 (passing, left leg passing)
- Cell (1,3): Walk frame 3 (contact, left leg forward)
- Cell (1,4): Walk frame 4 (passing, right leg passing)

Row 2 (Idle Breathing Loop - 4 frames):
- Cell (2,1): Idle frame 1 (neutral standing)
- Cell (2,2): Idle frame 2 (gentle inhale, slight upward bob & soft sway)
- Cell (2,3): Idle frame 3 (cute blink / happy expression, subtle sway)
- Cell (2,4): Idle frame 4 (exhale returning to neutral)

Row 3 (Aerial & Ground Poses - 4 frames):
- Cell (3,1): Jump pose (mid-air upward jump, knees slightly tucked)
- Cell (3,2): Double-jump pose (energetic upward boost with magic burst under boots)
- Cell (3,3): Low crouch pose
- Cell (3,4): Knocked-down / hurt lying pose

Row 4 (Attack 1 - Upward Crescent Slash - 4 frames):
- Cell (4,1): Wind-up crouch stance
- Cell (4,2): Rising upward slash starting with glowing arc
- Cell (4,3): Full high upward crescent slash wave inside cell
- Cell (4,4): Recovery stance with fading sparks

=== IMAGE 2: 4x2 Grid (8 equal square cells) ===
Row 1 (Attack 2 - Dash Thrust Combo - 4 frames):
- Cell (1,1): Forward lunge wind-up stance
- Cell (1,2): Fast horizontal thrust strike with piercing energy beam
- Cell (1,3): Extended follow-through thrust with sharp horizontal shockwave
- Cell (1,4): Snappy recovery stance

Row 2 (Attack 3 - 360 Spinning Whirlwind Slash - 4 frames):
- Cell (2,1): Mid-air spin wind-up twist
- Cell (2,2): Full 360-degree spinning slash surrounded by circular energy ring
- Cell (2,3): Spinning finisher burst with radial star sparks inside cell
- Cell (2,4): Landing recovery pose
```

---

## 三、分項獨立生成 Prompt（需高精度 GIF 動畫時使用）

若需要獨立的流暢 GIF 待機／連招動畫，或單獨補生某一動作，請附上初始立繪並依需求選用：

### 1. 待機呼吸動畫（GIF）
```text
Using the attached character image as strict visual reference, generate a subtle 2D pixel art idle breathing animation GIF. Character facing strictly RIGHT, gentle cute left-right sway and breathing motion, full body centered and uncropped, solid #000000 pitch black background, no floor, no shadow.
```

### 2. 走路 4 格橫排 Sprite Sheet（PNG / AVIF）
```text
2D side-scrolling pixel art game sprite sheet, 4-frame horizontal walk cycle (4 columns, 1 row, evenly spaced), strictly matching the attached character. Character facing strictly RIGHT in all 4 frames, natural walking leg and arm swing, feet aligned on the same baseline, full body uncropped, solid transparent background (or #000000 pure black), no floor, no shadow.
```

### 3. 單張靜態動作（跳躍 / 二段跳 / 蹲下 / 倒地）
```text
2D side-scrolling pixel art character sprite, strictly matching the attached character. Pose: [替換為：jumping mid-air with knees slightly tucked / energetic upward double-jump boost pose / low crouching pose / knocked-down lying hurt pose]. Facing strictly RIGHT, full body uncropped, solid transparent background (or #000000 pure black), no floor, no shadow.
```

### 4. 攻擊連招動畫（GIF）
```text
2D pixel art game attack animation GIF, strictly matching the attached character, facing strictly RIGHT. Action: [替換為：upward crescent slash with glowing energy arc / fast forward thrust combo / spinning 360-degree whirlwind slash]. Full body and weapon trail completely inside frame, solid #000000 pitch black background, no floor, no camera shake.
```

### 5. 新 Boss 本體與招式特效（GIF / Sheet）
```text
2D side-scrolling dark fantasy pixel art boss sprite animation, [描述 Boss 外觀與武器], facing strictly RIGHT. Action: [heavy menacing walk / overhead slam attack / roaring phase transition]. Full body completely inside frame from head to feet, consistent scale, solid #000000 pitch black background, no floor, no fog, no ground shadow, no UI text, high-contrast dark fantasy style matching Winter Hollow.
```

```text
2D pixel art VFX animation sprite on a solid #000000 pitch black background, facing RIGHT. Effect: [描述特效：crescent slash wave / frost spikes / swirling tendrils]. High contrast glowing energy, centered and uncropped, no character body, no floor, no background scenery.
```

### 6. 服裝專屬投擲物 3 合 1 圖集（3×1 Sprite Sheet）
若希望換裝時連飛彈也一起換成該套衣服的主題特效（升斬扇形彈 / 突刺貫穿光矢 / 旋風環狀飛刃），附上該套服裝立繪並使用以下 Prompt 生成 1 張 3×1 橫排圖集：

```text
Using the attached character outfit illustration as theme and color reference, generate ONE 2D pixel art projectile VFX sprite sheet arranged in a strict, evenly-spaced 3-column by 1-row grid (3x1 = 3 equal square cells, no grid lines or borders drawn).

Every projectile must face strictly RIGHT, completely centered inside its cell with at least 15% transparent margin around all 4 edges, no character body, solid transparent background (or #000000 pitch black), crisp glowing pixel art style:

- Cell (1,1) Uppercut Fan Shot: A compact, cute glowing themed magic orb / charm projectile matching the outfit motif (e.g. mini star, mushroom spore, snowflake, paw mark, or feather crest) with subtle trailing sparks.
- Cell (2,1) Thrust Piercing Bolt: A sharp, elongated horizontal piercing energy lance / arrow projectile pointing strictly RIGHT with sleek speed streaks.
- Cell (3,1) Spin Whirlwind Wave: A spinning radial crest / crescent energy ring projectile matching the outfit's theme colors.
```

---

## 四、素材最佳化與 AVIF 壓縮標準流程

原始 AI 生出的 PNG 通常高達 700 KB–1.5 MB，進專案前建議依下列步驟縮放並轉成透明 `.avif`：

```bash
# 1. 以最近鄰插值縮放到遊戲高度（一般動作 512px；倒地 256px），保持像素銳利邊緣
ffmpeg -y -i input.png -vf "scale=-2:512:flags=neighbor" -pred mixed scaled.png

# 2. 轉為 YUV444 高畫質透明 AVIF（體積通常可再縮減 75%–85%）
avifenc -q 80 --qalpha 90 -s 6 scaled.png output.avif
```

---

## 五、註冊造型包與身高補償經驗法則

1. 將 `.avif` / `.gif` 放入 `winter-hollow/public/assets/`。
2. 於 `src/data/sceneData.ts` 登錄路徑。
3. 於 `src/modules/coreCharactersModule.ts` 註冊一組 `CharacterSpritePack`：
   - **標準人物**：`targetVisualHeight: 106`（蹲下 `87`、倒地 `80`）。
   - **頭頂帶有高聳飾品／觸角／大帽子**：因 `SpriteLoader` 會將觸角計入總高度，需適度提高 `targetVisualHeight`（例如黃金毛蟲裝設為 `126`），才能讓角色本體與預設造型等高。
   - **圖片底部自帶推進氣流／煙霧（如二段跳）**：需調高 `targetVisualHeight` 與正值 `footOffsetY`，避免氣流把人物本體壓縮變小。

# 樹洞冬日尋寶記 (Winter Hollow)

以冬日樹洞手繪插畫打造的純前端靜態繪本尋物與氛圍互動小遊戲。

## 特色

- **12 項過冬尋寶清單**：在細節豐富的樹洞插畫裡尋找玉米串、小花相框、乾香菇、長柄木湯匙、散落橡實等物品，內建線索提示與雷達光圈。
- **6 種樹洞互動彩蛋**：點擊熟睡小老鼠、菇菇小精靈、吊掛大提燈、床頭小提燈、架上小蠟燭與圓窗木門，即時改變燈光氛圍、雪量與觸發可愛對話。
- **零外部素材動態氛圍**：Canvas 疊層實作窗外飄雪、暖光搖曳、熱可可蒸氣、小老鼠 `Zzz` 與點擊粒子特效；內建 Web Audio API 合成療癒音效與可開關雪夜微風環境音。
- **輕量純靜態架構**：Vite 8 + React 19 + TypeScript + Tailwind CSS v4，零外部 UI 依賴，`npm run build` 直接輸出純靜態 `dist/`。

## 開發與建置指令

```bash
npm install
npm run dev        # 啟動本機開發伺服器
npm run typecheck  # TypeScript 嚴格型別檢查
npm run build      # 建置純靜態產物至 dist/
npm run preview    # 本機預覽 dist/
```

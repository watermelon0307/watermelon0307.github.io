# 余温 WARMTH 介紹動畫

用 [Remotion](https://www.remotion.dev/) 寫的 2 分鐘介紹影片：1920×1080、60fps、簡體中文。
畫面裡的手機內容都是從本站真實頁面擷取的（截圖與逐格動態），不是重畫的假介面。

## 一次做完

```bash
cd tools/intro-video
npm i
npm run fonts      # 下載字型到 public/fonts（約 86MB，不進版控）
npm run bgm        # 把 intro/music.mp3 剪成 2 分鐘版並算拍點
# 另開一個終端機，在 repo 根目錄：python3 -m http.server 8765
node capture/stills/run.js     # 擷取各頁截圖  → public/cap/stills
node capture/motion/run.js     # 逐格擷取動態  → public/cap/seq
npm run render     # 輸出 out/warmth-intro.mp4（4 核心約 40–60 分鐘）
```

`npm run dev` 會開 Remotion Studio，可以拖時間軸預覽。

## 結構

| 位置 | 內容 |
|---|---|
| `src/schedule.ts` | 各幕開始時間（都對在配樂的小節線上）與在大畫布上的位置 |
| `src/Master.tsx` | 鏡頭路線、色彩狀態、把各幕組起來 |
| `src/scenes/` | 八幕：開場、手機與桌面、聊天、Live2D 通話、音樂、角色、功能蒙太奇、收尾 |
| `src/kit/` | 共用元件：鏡頭、背景世界、立體手機、文字動畫、玻璃塊、波形等 |
| `capture/` | 擷取工具（Playwright）：截圖、版面座標、逐格 60fps 影格序列 |
| `scripts/` | 字型、配樂、清單彙整、縮圖表檢查 |

## 幾個做法

- **整支片是一張大畫布**：每一幕在畫布上有自己的位置，鏡頭在它們之間滑行，所以沒有硬切。
- **所有時間都用秒寫**，對在配樂拍點上（`src/beats.gen.ts`），所以用 30fps 草稿或 60fps 正式版都一樣。
- **逐格擷取**：動態片段是把頁面的時鐘凍結後一格一格推進再截圖，所以是真正的 60fps、不掉格。
- **檢查**：`node scripts/sheet.mjs 名稱 起始秒 結束秒 張數` 會輸出一張縮圖表到 `out/`。

## 素材與授權

- 配樂：本站自己的開場配樂 `intro/music.mp3`。
- 字型：Noto Serif SC、Noto Sans SC、Cormorant Garamond、JetBrains Mono（皆為 SIL OFL）。
- 轉場氣流聲 `public/sfx/swoosh.wav` 是用 ffmpeg 以雜訊合成的；`switch.wav` 來自 Remotion 提供的音效。
- 影片裡沒有使用第三方 IP 主題（膽大黨主題未入鏡）。

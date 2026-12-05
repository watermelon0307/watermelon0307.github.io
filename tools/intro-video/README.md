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
(cd capture/stills && node run.js)                 # 種示範資料＋擷取各頁截圖 → public/cap/stills
(cd capture/motion && node opening.js && node home.js chat && node home.js swipe && node call.js \
   && node live2d.js live2d-songzhiyuan && node live2d.js live2d-songzhiyuan-face --framing face --plan main \
   && node clock.js && node wander.js && node music-demo.js)   # 逐格擷取動態 → public/cap/seq
ELEVENLABS_API_KEY=… VOICE_ID=… python3 scripts/gen-voice.py     # 宋知远的台詞（人聲＋口型用的音量）
(cd capture/motion && node live2d.js live2d-songzhiyuan-talk --plan call --voice ../../src/vo-call.gen.json --voiceAt 9.43)
npm run cap        # 把截圖／片段清單彙整成 src/cap.gen.json
npm run render     # 輸出 out/warmth-intro.mp4（4 核心約 30 分鐘）
```

`npm run dev` 會開 Remotion Studio，可以拖時間軸預覽。

### 用自己的音樂帳號錄音樂那一幕

音樂後台只認正式站，所以這一段要對著正式站錄：

```bash
cd capture/motion
node ncm-login.js                      # 產生二維碼（$CAP_SCRATCH/ncm/qr.png），用 App 掃碼登入
# 在正式站的來源種一份示範資料（關掉主動來電），並把登入通行證存成檔案（不要進版控）
CAP_BASE=https://watermelon0307.github.io CAP_GOLDEN=<profile 資料夾> node ../stills/seed.js
CAP_BASE=https://watermelon0307.github.io CAP_GOLDEN=<profile 資料夾> CAP_NCM_AUTH=<通行證檔> node music-demo.js --live --q 人是猫
```

不加 `--live` 就用假曲庫（站上自己的虛構歌曲），不需要登入。

## 結構

| 位置 | 內容 |
|---|---|
| `src/schedule.ts` | 各幕開始時間（都對在配樂的小節線上）與在大畫布上的位置 |
| `src/Master.tsx` | 鏡頭路線、色彩狀態、把各幕組起來 |
| `src/scenes/` | 八幕：開場、手機與桌面、聊天、Live2D 通話、音樂、角色、功能蒙太奇、收尾 |
| `src/kit/` | 共用元件：鏡頭、背景世界、立體手機、文字動畫、玻璃塊、波形等 |
| `capture/` | 擷取工具（Playwright）：截圖、版面座標、逐格 60fps 影格序列（各自的說明在檔頭與 `capture/stills/README.md`） |
| `scripts/` | 字型、配樂、清單彙整、縮圖表檢查 |

## 幾個做法

- **整支片是一張大畫布**：每一幕在畫布上有自己的位置，鏡頭在它們之間滑行，所以沒有硬切。
- **所有時間都用秒寫**，對在配樂拍點上（`src/beats.gen.ts`），所以用 30fps 草稿或 60fps 正式版都一樣。
- **逐格擷取**：動態片段是把頁面的時鐘凍結後一格一格推進再截圖，所以是真正的 60fps、不掉格。
- **檢查**：`node scripts/sheet.mjs 名稱 起始秒 結束秒 張數` 會輸出一張縮圖表到 `out/`。

## 素材與授權

- 配樂：本站自己的開場配樂 `intro/music.mp3`；宋知远的人聲用 ElevenLabs 合成（`scripts/gen-voice.py`），說話時配樂會壓低。
- 音樂那一幕畫面裡的歌曲、封面與歌詞來自使用者自己登入的音樂帳號（實機畫面），影片本身沒有使用那首歌的聲音。
- 字型：Noto Serif SC、Noto Sans SC、Cormorant Garamond、JetBrains Mono（皆為 SIL OFL）。
- 轉場氣流聲 `public/sfx/swoosh.wav` 是用 ffmpeg 以雜訊合成的；`switch.wav` 來自 Remotion 提供的音效。
- 影片裡沒有使用第三方 IP 主題（膽大黨主題未入鏡）。

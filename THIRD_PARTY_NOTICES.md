# WARMTH Theme Studio — 第三方來源與授權紀錄

查核日期：2026-11-26。此檔記錄研究來源，不代表這些專案已成為 WARMTH runtime dependency。

## VII-Cae/hyalite--liquid-glass

- 查核 commit：`b9f27192a7256bf5295bf027b582b86864f9b59d`。
- package 版本：0.5.0；最新 release/tag：`v0.5.0`，tag commit `3c7eb86d7457b437013c5e9579e9c2d6fe713f2d`。其後查核 commit 只補署名與分享文件，無引擎變更。
- 實際查核：`package.json`、`README.md`、`hyalite.js`、`hyalite.d.ts`、`LICENSE`。
- 技術路線：per-element rounded-rect SDF lens maps、SVG `feDisplacementMap`、backdrop refraction；無 WebGL。
- 授權：MIT，Copyright (c) 2026 VII-Cae (VII)。再利用須保留著作權與授權全文。
- 本次整合決策：只研究公開方法；WARMTH renderer 依使用者提供 Skill 的原創規格獨立實作，未複製 Hyalite 引擎或素材。

MIT License

Copyright (c) 2026 VII-Cae (VII)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## everett745/liquid-glass

- 查核 commit：`a3fc277f5701e5a718467e75b20be71030797c01`。
- package 版本：0.1.0；查核時無 Git tags，releases/latest 回 404。
- 實際查核：`package.json`、`README.md`、`src/LiquidGlassInstance.ts`、`src/core/shaders.ts`、`src/core/effects/webgl.ts`、`src/core/effects/svg.ts` 及根目錄。
- 技術路線：React/vanilla adapters、SVG/WebGL/CSS modes；WebGL 從呼叫者提供的 image/canvas 上傳 texture。查核版 shader 使用動態 wave/pointer distortion，不是 WARMTH 所需的完整 SDF 四角幾何實作。
- 授權：根目錄未見 LICENSE，`package.json` 亦未宣告 `license`。公開原始碼不構成再分發授權。
- 本次整合決策：不複製、不打包、不安裝、不列為依賴。

## Sui-IB/InternalBeyond-Mobile

僅作前期功能與架構構想參考。未複製其程式碼、素材、品牌或辨識性版面；其非商業授權不被視為商業整合許可。

## isjiamu/gzh-design-skill

僅依上傳 Skill 的設計方法摘要建立 WARMTH 原創 registry、recipe 與雙階段驗證；未自動 clone、install、execute 或引入上游。上傳 Skill 記錄其為 AGPL-3.0，實際引用任何程式前仍需另核指定 commit 與義務。

## mrdoob/three.js（WARMTH 3D 引擎、記憶館、心象美術館）

- 版本：r187，自行用 esbuild 打包成 ES module：`vendor/three/three.min.js`（/preview/ 裡也有一份相同的）（含 `RoomEnvironment`、`mergeGeometries`、`mergeVertices`）。
- 這是 runtime dependency：`os/w3d.js`（共用 3D 引擎）、`os/memory-3d-lite.js`、`os/gallery-3d.js` 以 `import * as T from '../vendor/three/three.min.js'` 使用。
- 授權：MIT，Copyright © 2010-2026 three.js authors。授權全文與著作權聲明放在 `vendor/three/LICENSE`，隨檔案一起散佈。
- 用到的模型、貼圖都是 WARMTH 自己做的原創內容，沒有使用 three.js 範例素材。

## 開場動畫 intro/index.html 與 os/Abyss.html

兩個檔案都是網站擁有者提供的同一個開場程式（五個主題與各自的音樂），`os/Abyss.html` 是它在 WARMTH OS 裡當開場層的版本。
這個開場程式內含 three.js 的程式碼（MIT License，Copyright © 2010–2025 three.js authors），授權條款同上方 three.js 一節。

- `os/dream-wall/*.webp`：用這個開場程式畫出來的五張手機桌布（各主題的場景截圖），是網站擁有者自己的內容。
- `os/fonts/`：開場程式原有的字型子集，從兩個頁面分離後共用。部分字重也用於手機主畫面、靈動島與提示訊息。
  - Jost（`jost-*.woff2`）：Copyright 2020 The Jost Project Authors，SIL Open Font License 1.1，全文在 `os/fonts/OFL-Jost.txt`。
  - Cormorant Garamond（`cormorant-garamond-*.woff2`）：Copyright 2015 The Cormorant Project Authors，SIL Open Font License 1.1，全文在 `os/fonts/OFL-CormorantGaramond.txt`。
  - 開場用的繁中字體 WarmthSerif（原始開場設計註記為 Noto Serif TC，兩個字重）。`os/fonts/warmth-gate-{300,400}.woff2` 是從專案內的 `warmth-serif` 裁切的開場子集，製作方式見 `tools/fonts/gate-subset.py`。SIL Open Font License 1.1，條款見 `os/fonts/OFL-NotoSerifTC.txt`。
  - Pinyon Script（`pinyon-script-400.woff2`）。Copyright 2022 The PinyonScript Project Authors，SIL Open Font License 1.1，條款見 `os/fonts/OFL-PinyonScript.txt`。
  - Playfair Display 的 400、600 與斜體 400 字重。授權同下一條。這些字型都沿用原始頁面的 WOFF2 位元組。
- `os/fonts/playfair-display-900.woff2`：Playfair Display Black（拉丁字元，取自 npm 套件 @fontsource/playfair-display 5.3.0，檔案沒有改動，保留字體名稱 "Playfair Display"），
  給主畫面時鐘的「粗襯線」字體與「手繪灰」套裝用（CSS 裡叫 WarmthDidone）。Copyright 2017 The Playfair Display Project Authors，
  SIL Open Font License 1.1（Reserved Font Name "Playfair Display"），全文在 `os/fonts/OFL-PlayfairDisplay.txt`。
- `os/fonts/px/`（聊天排版「撥接年代、藍窗、粉雲視窗、糖衣夢」用，選到才下載）：縫合像素字體 Fusion Pixel 12px Proportional（取自 npm 套件 @fontsource/fusion-pixel-12px-proportional-sc 5.3.1），依常用度切成小包並改名為 WarmthPixel。
  Copyright (c) 2022 TakWolf，SIL Open Font License 1.1（Reserved Font Name "Fusion Pixel"），全文在 `os/fonts/OFL-FusionPixel.txt`。
- `os/fonts/hand/`（聊天排版「塗鴉」等手寫字用，選到才下載）：小賴字體 Xiaolai（取自 npm 套件 @fontsource/xiaolai 5.2.1），只留常用字、切成小包並改名為 WarmthHand。
  Copyright 2020-2024 LXGW；Copyright 2014 Nozomi Seto，SIL Open Font License 1.1，其他來源列在 `os/fonts/OFL-Xiaolai.txt`。

## 手繪灰套裝插畫（`os/art/shenmo/`）— @沉沉默animals，經作者同意使用

- `message.webp`、`phone.webp`、`chat.webp`、`clock.webp`（四個 App 圖示）、`home-wallpaper.webp`（主畫面桌布）、`chat-background.webp`（聊天背景）
  是插畫作者 @沉沉默animals 的作品，網站擁有者表示已取得作者同意，在餘溫裡使用（裁切、縮小、加圓角邊框，其他沒有修改）。
- **這不是開放授權**：沒有 OFL／CC 之類的授權，只限餘溫這個 App 使用；不可以在餘溫以外的地方再使用、轉載或改作。
- App 裡在 Icon 工坊「手繪灰」套裝的說明裡標示「插畫：@沉沉默animals（經作者同意使用）」。

## 膽大黨套裝（`assets/dandadan/`）— 图标來源官方、@破嗝嗝

图标來源官方、@破嗝嗝

- 這些圖的權利屬於原權利人；餘溫只做了裁切、縮小、加圓角粗黑邊框與陰影、轉成 webp，其他沒有修改。
- **這不是開放授權**：只限餘溫這個 App 使用；不可以在餘溫以外的地方再使用、轉載或改作。
- App 裡在 Icon 工坊「膽大黨」套裝的說明裡標示「图标來源官方、@破嗝嗝」。
- 檔名對照（左：擁有者提供的原始檔名，右：倉庫裡的檔案）：
  - IMG_5673 → `icon-music.webp`（音樂）
  - IMG_5664 → `icon-phone.webp`（電話）
  - IMG_5665 → `icon-chat.webp`（聊天）
  - IMG_5666 → `icon-moments.webp`（朋友圈）
  - IMG_5667 → `icon-mail.webp`（信箱）
  - IMG_5660 → `icon-sms.webp`（短信）
  - IMG_5659 → `icon-photos.webp`（相簿）
  - IMG_5657 → `icon-camera.webp`（相機）
  - IMG_5656 → `icon-notes.webp`（備忘錄）
  - IMG_5655 → `icon-clock.webp`（時鐘）
  - 海報（___1425_20261205111744.png）→ `wall-home.webp`（主畫面背景）
  - 四格（___1426_20261205111922.png）→ `wall-chat.webp`（聊天背景）

## 怪奇霓虹（原創）（`os/art/occult/`）

- `wall-home.svg`（飛碟城市）、`chat-bands.svg`（斜切色帶）：餘溫自己用程式畫的原創背景（`tools/skin/occult-art.js` 產生），只參考了「高飽和撞色、粗黑描邊、網點」的氣氛，沒有使用或描摹任何他人的圖。
- 「膽大黨」「怪奇霓虹」套裝裡沒有對應圖的 App 圖示，是 `os/icons.js` 的原創 SVG（`DRAW.dandadan`）。

## 手繪灰（原創）（`os/art/handdrawn/`）與灰黑白背景（`os/art/mono/`）

- `os/art/handdrawn/`：餘溫自己畫的原創角色（圓滾滾的「餘溫小饅頭」和小星星），用程式產生的手繪抖動線條。
- `os/art/mono/`（煙霧星空、朦朧愛心、黑白蕾絲、拱窗光）：餘溫自己用程式（PIL）畫的背景，只參考了「氣氛」，沒有使用或描摹任何他人的圖。

## 頭像框素材包（`os/frame-pack/`）

- 內容：16 個圓形頭像框（`f01`～`f16`）與 12 張對話泡泡貼紙（`s01`～`s12`）。
- 來源：網站擁有者提供的素材壓縮檔（「圓形遮罩 16 個」與 12 張貼紙），原本是在小紅書上分享的頭像框素材；著作權屬原創作者。
- 處理：裁掉透明邊、縮到最長邊 1024／512 像素、轉成 WebP；沒有改動圖案。
- 「粉色少女心」系列（`frame-pack.js` 裡的 `girly`）是參考同一份風格圖後，用頭像框工坊自己的形狀、材質與向量裝飾重新組合的原創款，沒有使用參考圖的像素。
- 如果原作者不同意在這裡使用，刪掉 `os/frame-pack/` 與 `frame-pack.js` 裡的 `PACK` 清單即可，其他頭像框不受影響。

## Live2D（形象頁、Live2D 引擎 `os/l2d.js`）

- **Phaser 3.90.0**（`vendor/phaser/phaser.min.js`，小小田園 `os/Farm.html` 使用）：MIT，Copyright © 2024 Richard Davey, Phaser Studio Inc.。來源：npm `phaser@3.90.0` 的 `dist/phaser.min.js`，沒有修改。授權全文在 `vendor/phaser/LICENSE.md`。
- **PixiJS 6.5.10**（`vendor/pixi/pixi.min.js`）：MIT，Copyright © 2013–2017 Mathew Groves, Chad Engler。授權全文在 `vendor/pixi/LICENSE`。
- **pixi-live2d-display 0.4.0**（`vendor/pixi-live2d-display/cubism4.patched.min.js`）：MIT，Copyright © 2020 Guan；套上 moeru-ai/airi 的乘色／屏幕色修補
  （MIT，Copyright © 2024-PRESENT Neko Ayaka）。這個檔案裡編進了 **Live2D Cubism Web Framework**，它的授權是 **Live2D Open Software License**
  （https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html），不是 MIT。框架的著作權人是 Live2D Inc.（Copyright(c) Live2D Inc. All rights reserved.），框架倉庫的授權說明原文在 `vendor/pixi-live2d-display/CUBISM-FRAMEWORK-LICENSE.md`。來源、怎麼重做、已知限制寫在 `vendor/pixi-live2d-display/NOTICE.md`。
- **Live2D Cubism Core 不在這個倉庫裡。** 它是 Live2D Inc. 的專有軟體（Live2D Proprietary Software License，
  https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html）。使用者同意之後，瀏覽器每次從 Live2D 官方網址載入；餘溫不散布、不快取它。
  另外，最近一個會計年度營收達一千萬日圓以上的事業，發行使用 Cubism SDK 的內容前要另外取得 Cubism SDK Release License。
- **`os/yw-stage-drivers.js`**：部分改寫自 moeru-ai/airi（MIT，Copyright © 2024-PRESENT Neko Ayaka），出處逐項列在檔頭。
- **fflate 0.8.2**（`vendor/fflate/fflate.umd.js`）：MIT，Copyright © 2023 Arjun Barrett。只有在瀏覽器沒有 `DecompressionStream` 時才載入。
- **大肥魚的 Live2D 模型**（`assets/live2d/dafeiyu/`）：由網站擁有者提供，她於 2026-12-02 確認模型作者允許商用與轉載／二次配布；作者名待補。
  這裡放的是網頁最佳化版（縮小的貼圖、gzip 預壓的 moc3），拿掉了服裝／體型類的開關；細節在該資料夾的 `README.md`。
  角色是 DeepSeek 藍鯨標誌的民間二創擬人，不是 DeepSeek 官方角色，沒有使用 DeepSeek 的商標圖。作者若不同意在這裡使用，刪掉那個資料夾即可。
- **宋知遠的 Live2D 模型**（`assets/live2d/songzhiyuan/`）：由網站擁有者提供（原始資料夾裡的模型名稱是「金 九轴」）；作者不詳，待補。
  這裡放的是網頁最佳化版（8192² 貼圖縮成 2048²～4096² WebP、gzip 預壓的 moc3），拿掉了胸部物理與沒有作用的表情檔；細節在該資料夾的 `README.md`。
  **模型本身的著作權屬於原作者，不在本專案的授權範圍內**；上架或公開發布前請先確認使用授權。作者若不同意在這裡使用，刪掉那個資料夾即可。

## kazuhikoarase/qrcode-generator（vendor/qrcode-generator/qrcode.js）

- 版本：1.4.4（npm `qrcode-generator`），原封不動放在 `vendor/qrcode-generator/qrcode.js`。
- 用途：商城的微信支付「掃碼付款」把付款連結畫成 QR Code。
- 授權：MIT，Copyright (c) 2009 Kazuhiko Arase（檔頭保留原本的著作權與授權聲明）。「QR Code」是 DENSO WAVE INCORPORATED 的註冊商標。

MIT License

Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## OpenCC（yw-hans.js 的繁→簡字表）

`yw-hans.js` 內的繁體→簡體單字對照表，由 OpenCC 的字典（經 opencc-js 1.4.2 產生）整理而來。
OpenCC：Copyright (c) BYVoid 等，Apache License 2.0（https://github.com/BYVoid/OpenCC）；opencc-js：MIT License。

---

# 真的放進專案裡的第三方程式（runtime dependency）

以下不是「只研究過」，是**打包在 `/vendor/live2d/` 裡、使用者打開形象頁時會下載執行**的檔案。加入日期：2026-12-03。

## Live2D Cubism Core（`vendor/live2d/live2dcubismcore.min.js`）

- 來源：npm `@hazart-pkg/live2d-core@1.0.1`（Cubism Core v5，檔案內的版本字串是 `05.00.0000`）。
- 檔案開頭保留原始標頭：`Live2D Cubism Core (C) 2019 Live2D Inc. All rights reserved.`
- 授權：**Live2D Proprietary Software License Agreement**（不是開源授權）。這個檔案是協議裡的 "Redistributable Code"，
  可以隨應用程式一起散布，但散布者仍受該協議約束。全文：<https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html>
- **⚠️ 商用要注意**：Live2D 對「上一個會計年度營業額超過門檻」的法人另外要求簽 Publication License（條件與門檻以 Live2D 官網當期公告為準）。
  餘溫有金流，之後營運規模變大時請先去 <https://www.live2d.com/en/sdk/license/> 確認這一條，必要時向 Live2D 申請授權。
  授權全文副本：`vendor/live2d/LICENSE.live2d-cubism-core.md`。
- 為什麼用 v5 而不是 v4：使用者提供的模型是 moc3 version 5，Core 4.2 會直接拒絕載入（`The Core unsupport later than moc3 ver:[4]`）。

## pixi.js 7.4.3（`vendor/live2d/pixi.min.js`）

- 來源：npm `pixi.js@7.4.3` 的 `dist/pixi.min.js`（瀏覽器 UMD 版）。授權 MIT，Copyright (c) 2013-2023 Mathew Groves, Chad Engler。

## pixi-live2d-display（`vendor/live2d/cubism4.min.js`）

- 來源：npm `pixi-live2d-display-lipsyncpatch@0.5.0-ls-8` 的 `dist/cubism4.min.js`（`guansss/pixi-live2d-display` 的維護分支）。
- 授權：MIT，Copyright (c) 2020 Guan。授權全文副本：`vendor/live2d/LICENSE.pixi-live2d-display`。
- 為什麼不用上游 0.4.0：0.4.0 內建的 Cubism Framework 沒有高精度遮罩，遇到遮罩數量多的模型會丟
  `not supported mask count`，整個模型畫不出來。這個分支有 `renderer.useHighPrecisionMask()`。

## 角色模型素材（`assets/live2d/midori/`）

- 由使用者提供（原始壓縮檔內的模型名稱是「阿落」，在餘溫裡作為角色「齋田綠」的形象使用）。
- 這裡只做了格式整理：檔名改成 ASCII、材質由 4096² PNG 轉成 2048² WebP（26 MB → 2.3 MB）、
  把原本沒有登記的表情與動作寫進 `model3.json`。moc3、physics3、cdi3 原封不動。
- **模型本身的著作權屬於原作者，不在本專案的授權範圍內。**上架或公開發布前，請先確認手上有這個模型的使用授權
  （VTuber 模型的商用授權通常要另外向繪師／建模師取得）。

## Anima Brain（記憶出處與更正、關係底色、想起相關的事：`yw-mind.js`）

- 來源：使用者提供的 Anima Brain Python SDK 原始碼壓縮檔（`anima-brain-main`），授權 MIT，Copyright (c) 2026 Anima Brain contributors。
- 實際查核：`README.zh-CN.md`、`docs/brain-flow.md`、`src/companion_engine/` 的 `retrieval.py`、`knowledge.py`、`continuity.py`、`emotion.py`、`memory.py`（open loops）、`context_policy.py`、`temporal.py`、`note_evolution.py`。
- 改寫成 JavaScript 的想法（不是複製原始碼，也沒有在網站上執行 Python；沒有使用它的圖片、動畫或其他素材）：
  - 記憶要有逐字的出處；原話必須真的出自使用者的訊息才算數。更正不刪除舊記憶，而是標成「已更正／已改變」並保留紀錄；依賴舊內容的摘要會被標成過期；已退役的記憶不能被去重合併「救回來」。
  - 關鍵字多路排名用 Reciprocal Rank Fusion 合併，再以 `0.6×相關 + 0.25×exp(−天數/45) + 0.15×重要程度` 排序；放進提示詞時整條整條地照字數預算取捨。
  - 未完的事的優先順序：`重要程度 ×（1＋情緒強度）× exp(−天數 /（14＋30×情緒強度））＋ 2 /（1＋|離那天幾天|）`。
  - 關係維度（信任、溫度、熟悉、緊繃）：每回合變化有上限、每天每個維度累計上限 0.12、緊繃 72 小時減半、久未聊天時溫度回到熟悉度附近、分級描述有遲滯；放進提示詞時附上「不向對方討回報、不讓對方內疚、不佔有對方」的界線。數值與文字依餘溫的情境調整過，不等同原作。

MIT License

Copyright (c) 2026 Anima Brain contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## 灰黑白背景圖（`os/art/stock/`）

- 教堂、星星煙霧、柔霧愛心、鋼琴拼貼、Celestial、百合蕾絲：由專案擁有者提供，擁有者說明來源是免費圖庫（2026-12-04）。圖庫名稱與授權條款待補；若權利人提出異議，刪除這個資料夾與 `os/Home.dc.html`（wp19–wp24）、`os/Main.dc.html`（st_*）的對應項目即可。

## WARMTH 鍵盤的內建輸入法（os/ime/）

查核日期：2026-12-05（`zh-bi.bin`：2026-12-06）。引擎（`os/ime/*.js`）都是 WARMTH 自己寫的，沒有使用下列專案的程式；用到的只有資料，經 `tools/ime/build-*.mjs` 轉成 `os/ime/data/*.bin`。
這些是 runtime 會下載的資料檔。來源版本、sha256、重建方式與完整說明在 `docs/ime.md` 與 `tools/ime/sources.lock.json`。

| 資料檔 | 來源（版本） | 授權 | 授權全文 |
|---|---|---|---|
| `zh.bin`（拼音、注音詞庫） | fxsjy/jieba `dict.txt`、`dict.txt.big`（v0.42.1） | MIT | `os/ime/data/LICENSE-jieba.txt` |
| | mozillazg/pinyin-data `pinyin.txt`（v0.15.0） | MIT | `os/ime/data/LICENSE-pinyin-data.txt` |
| | mozillazg/phrase-pinyin-data `pinyin.txt`（v0.18.0；沒有用混了 CC-CEDICT 的 `large_pinyin.txt`） | MIT | `os/ime/data/LICENSE-phrase-pinyin-data.txt` |
| | Unicode Unihan `Unihan_Readings.txt`（16.0.0，含通話配詞 `os/finder/jyutping.json` 的 kCantonese 讀音） | Unicode License v3 | `os/ime/data/LICENSE-unicode.txt` |
| | BYVoid/OpenCC 字典（npm `opencc-data` 1.4.2） | Apache-2.0 | `os/ime/data/LICENSE-opencc.txt` |
| `zh-bi.bin`（拼音、注音的上下文詞組：詞與詞的搭配分數） | zake7749/Gossiping-Chinese-Corpus `Gossiping-QA-Dataset-2_0.csv`（commit 65b7e36；PTT 八卦板的標題與推文，約 77 萬組） | Apache-2.0（語料專案自己標示的授權） | `os/ime/data/LICENSE-ptt-gossiping.txt` |
| | Tatoeba 中文例句（tatoeba.org 及其貢獻者；經 OPUS-Tatoeba v2023-04-12 `mono/cmn.txt.gz` 取得，約 7.7 萬句） | CC BY 2.0 FR | `os/ime/data/LICENSE-tatoeba.txt` |
| | 斷詞用的詞庫就是上面的 `zh.bin`；簡→繁用 OpenCC | 見上面 `zh.bin` 的各列 | 同上 |
| `ja.bin`（日文詞典） | mecab-ipadic 2.7.0-20070801（npm `mecab-ipadic-seed` 0.0.2 內的資料） | NAIST／ICOT 授權 | `os/ime/data/LICENSE-ipadic.txt` |
| `hw.bin`（手寫筆畫範本） | skishore/makemeahanzi 的 medians（npm `hanzi-writer-data` 2.0.1），衍生自文鼎開放字型 | Arphic Public License | `os/ime/data/ARPHICPL.TXT` |
| | 字頻：jieba；繁／簡歸類：OpenCC | MIT；Apache-2.0 | 見上面 `zh.bin` 的兩列 |

- `hw.bin` 仍適用 Arphic Public License：單獨一個檔、與程式分開，授權全文隨檔散佈，轉換方式即 `tools/ime/build-hw.mjs`。
- `zh-bi.bin` 裡沒有任何句子：兩份語料只拿來數「前一個詞 → 後一個詞」出現幾次，換算成分數（做法即 `tools/ime/build-zh-bi.mjs`）。語料本身不進倉庫。
  - PTT 語料的授權是語料專案（zake7749/Gossiping-Chinese-Corpus）在自己倉庫裡標示的 Apache-2.0；原始文字是 PTT 使用者的貼文與推文。若權利人提出異議，刪掉 `os/ime/data/zh-bi.bin` 即可——輸入法會自動退回只看詞頻的排法，其他功能不受影響。
  - Tatoeba 例句採 CC BY 2.0 FR，需標示來源：已列在這裡、`docs/ime.md`、設定頁的開源授權清單，以及資料檔旁的 `LICENSE-tatoeba.txt`（含授權全文）。
  - 沒有使用任何 CC BY-SA 的資料（例如維基百科的統計）。
- 沒有使用任何 GPL 授權的程式或資料（SKK 辭書、libpinyin 資料、HanziLookup 等）。
- KanjiVG（CC BY-SA 3.0）只在開發時用來量手寫辨識的正確率，沒有任何部分進入倉庫或資料檔。


## 空盒子（Empty Box）美術素材

- 位置：`assets/sprites/zuojian/`（左見立繪）、`assets/sprites/linchuang/`（林創立繪）、`assets/vnskin/emptybox/`（對話框、選單字樣、選項條、面板、117 張背景）
- 來源：遊戲《空盒子》（Empty Box）的官方美術，從遊戲檔案轉成 webp
- 使用：餘溫的視覺小說模式。專案擁有者表示已取得使用同意（2026-12-10）；著作權屬原權利人，不適用本專案的授權條款

## 時光代理人（LINK CLICK）角色頭像

- 位置：`avatars/chengxiaoshi.jpg`、`luguang.jpg`、`qiaoling.jpg`、`vein.jpg`、`liuxiao.jpg`、`xiafei.jpg`、`litianxi.jpg`、`litianchen.jpg`、`wangqing.jpg`
- 來源：專案擁有者提供的圖片（2026-12-13），只做了置中裁切、縮成 640 方形、去掉 EXIF
- 使用：角色庫裡九位二創角色的頭像；角色資料都標明是二創、和原作與製作方沒有關係。著作權屬原作與圖片作者，不適用本專案的授權條款
- 如果權利人不同意，刪掉這九張圖並把對應角色的 `avatar` 留空即可，其他功能不受影響

## 黑執事（Black Butler）角色頭像

- 位置：`avatars/grell.jpg`、`sebastian.jpg`、`ciel.jpg`、`snake.jpg`、`undertaker.jpg`
- 來源：專案擁有者提供的圖片（2026-12-13），只做了裁切（置中或去掉黑邊）、縮成 640 方形、去掉 EXIF
- 使用：角色庫裡五位二創角色的頭像；角色資料都標明是二創、和原作與製作方沒有關係。著作權屬原作與圖片作者，不適用本專案的授權條款
- 如果權利人不同意，刪掉這五張圖並把對應角色的 `avatar` 留空即可，其他功能不受影響

## 鬼滅之刃（Demon Slayer）角色頭像

- 位置：`avatars/tanjiro.jpg`、`nezuko.jpg`、`zenitsu.jpg`、`inosuke.jpg`、`kanao.jpg`、`genya.jpg`、`muichiro.jpg`、`giyu.jpg`、`rengoku.jpg`、`shinobu.jpg`、`tengen.jpg`、`mitsuri.jpg`、`obanai.jpg`、`sanemi.jpg`、`gyomei.jpg`、`muzan.jpg`、`akaza.jpg`、`kokushibo.jpg`、`doma.jpg`、`gyutaro.jpg`、`daki.jpg`、`kaigaku.jpg`
- 來源：專案擁有者提供的圖片（2026-12-14），只做了裁切、縮成 640 方形、去掉 EXIF（`inosuke.jpg`、`daki.jpg`、`gyutaro.jpg`、`kaigaku.jpg` 只裁到臉）
- 使用：角色庫裡二十二位二創角色的頭像；角色資料都標明是二創、和原作（吾峠呼世晴）與製作方沒有關係。擁有者提供的圖片，著作權屬原作與圖片作者，不適用本專案的授權條款
- 如果權利人不同意，刪掉這二十二張圖並把對應角色的 `avatar` 留空即可，其他功能不受影響

## 主播女孩重度依賴（NEEDY GIRL OVERDOSE）角色頭像

- 位置：`avatars/kangel.jpg`（超天醬）、`avatars/ame.jpg`（糖糖）
- 來源：專案擁有者提供的圖片（2026-12-14），只做了置中裁切、縮成 640 方形、去掉 EXIF
- 使用：角色庫裡糖糖／超天醬（同一位二創角色的兩種形態）的頭像，也用在聊天室換形態的動畫裡；角色資料都標明是二創、和原作與製作方沒有關係。著作權屬原作與圖片作者，不適用本專案的授權條款
- 如果權利人不同意，刪掉這兩張圖並把兩筆資料（和兩個版本 `look`）的 `avatar` 留空即可，其他功能不受影響

## teleport-computer/perceptkit（感知：yw-percept.js）

- 查核日期：2026-12-11；讀過 `README.md`、`docs/DECISIONS.md`。
- 授權：Apache-2.0。
- 本次整合決策：只參考設計想法——持久化後才派送、叫醒與開口分開（「戳醒 ≠ 該開口了」）、紙條只寫「上次之後變了什麼」、快照只給布林不給數字、連續多天的異常只在第一天叫醒、重送不重複提醒、刪資料連帶清掉。`yw-percept.js` 是用 JavaScript 依這些想法獨立寫的，沒有複製 perceptkit 的程式碼（它是 Python 套件）。iOS 採集端 `PerceptPlugin.swift` 也是自己寫的。

## 咒術迴戰（Jujutsu Kaisen）角色頭像

動畫官網各集公開劇照，原檔未改動。© 芥見下々／集英社・呪術廻戦製作委員会。圖片不適用本專案授權，未核實另行公開再散布的權利。角色對話與心理詮釋為非官方二創。

人物經歷依動畫各篇與劇場版整理。以下為官方分集簡介與電影介紹，含劇透，僅供查閱篇章。簡介未逐一列出回憶中的細節。劇照來源的集數與人物卡採用的時間點分開記錄。

- 五條、夏油、甚爾與七海在高專時期的往事可參閱[第 25 集](https://jujutsukaisen.jp/episodes/25.php)、[第 27 集](https://jujutsukaisen.jp/episodes/27.php)及[第 29 集](https://jujutsukaisen.jp/episodes/29.php)。夏油、甚爾的卡只到委託之初。
- 虎杖、伏黑、釘崎的入學經過見[第 1 集](https://jujutsukaisen.jp/episodes/01.php)、[第 2 集](https://jujutsukaisen.jp/episodes/02.php)、[第 3 集](https://jujutsukaisen.jp/episodes/03.php)。宿儺的卡延伸至[第 6 集](https://jujutsukaisen.jp/episodes/06.php)，七海帶隊調查見[第 9 集](https://jujutsukaisen.jp/episodes/09.php)。
- 乙骨、真希、狗卷與熊貓的同期經歷見[《劇場版 咒術迴戰 0》](https://jujutsukaisen-movie.jp/)。交流會前後另見[第 14 集](https://jujutsukaisen.jp/episodes/14.php)、[第 17 集](https://jujutsukaisen.jp/episodes/17.php)、[第 18 集](https://jujutsukaisen.jp/episodes/18.php)。乙骨歸國的時期可對照[第 47 集](https://jujutsukaisen.jp/episodes/47.php)和[第 48 集](https://jujutsukaisen.jp/episodes/48.php)。

| 角色 | 檔案 | 動畫官網原圖 |
|---|---|---|
| 五條悟 | /avatars/jjk-gojo.jpg | [第 2 集・3](https://jujutsukaisen.jp/images/episodes/2-3.jpg) |
| 夏油傑 | /avatars/jjk-geto.jpg | [第 25 集・2](https://jujutsukaisen.jp/images/episodes/25-2.jpg) |
| 虎杖悠仁 | /avatars/jjk-yuji.jpg | [第 9 集・9](https://jujutsukaisen.jp/images/episodes/9-9.jpg) |
| 伏黑惠 | /avatars/jjk-megumi.jpg | [第 18 集・3](https://jujutsukaisen.jp/images/episodes/18-3.jpg) |
| 兩面宿儺 | /avatars/jjk-sukuna.jpg | [第 2 集・4](https://jujutsukaisen.jp/images/episodes/2-4.jpg) |
| 乙骨憂太 | /avatars/jjk-yuta.jpg | [第 59 集・1](https://jujutsukaisen.jp/images/episodes/59-1.jpg) |
| 狗卷棘 | /avatars/jjk-inumaki.jpg | [第 5 集・7](https://jujutsukaisen.jp/images/episodes/5-7.jpg) |
| 七海建人 | /avatars/jjk-nanami.jpg | [第 9 集・1](https://jujutsukaisen.jp/images/episodes/9-1.jpg) |
| 釘崎野薔薇 | /avatars/jjk-nobara.jpg | [第 3 集・1](https://jujutsukaisen.jp/images/episodes/3-1.jpg) |
| 禪院真希 | /avatars/jjk-maki.jpg | [第 5 集・6](https://jujutsukaisen.jp/images/episodes/5-6.jpg) |
| 伏黑甚爾 | /avatars/jjk-toji.jpg | [第 27 集・3](https://jujutsukaisen.jp/images/episodes/27-3.jpg) |

## 進擊的巨人（Attack on Titan）角色頭像

八人的故事背景寫到[第一季第 16 集](https://shingeki.tv/season1/story/episode_16.php)選擇兵團後、第 57 次壁外調查開始前。對照[希干希納區](https://shingeki.tv/season1/story/episode_01.php)、[撤離](https://shingeki.tv/season1/story/episode_02.php)、[三年訓練](https://shingeki.tv/season1/story/episode_04.php)、[米卡莎的回憶](https://shingeki.tv/season1/story/episode_06.php)、[阿爾敏的說明](https://shingeki.tv/season1/story/episode_10.php)、[托洛斯特區](https://shingeki.tv/season1/story/episode_13.php)、[審議](https://shingeki.tv/season1/story/episode_14.php)與[特別作戰班](https://shingeki.tv/season1/story/episode_15.php)。官網簡介提供篇章索引，未逐句列出所有細節。

完整設定另列「本人已知的往事」，含外傳《無悔的選擇》、[第三季](https://shingeki.tv/season3/story/)和[最終季](https://shingeki.tv/final/story/)才交代的過去。這些是當事人已經歷的事，和當時其他人的認知分開。頭像來源集數不代表聊天角色已知該集劇情。

[動畫第 1 季人物介紹](https://shingeki.tv/season1/character/)及[第 2 季人物介紹](https://shingeki.tv/season2/character/)用於比對人物。下列劇照來自動畫官網各集介紹，未修改圖片檔。萊納使用第 52 集雙人劇照，頭像取景偏左。© 諫山創・講談社／「進撃の巨人」製作委員会。圖片不適用本專案授權，未核實另行公開再散布的權利。角色設定中的心理詮釋及對話為非官方二創。

| 角色 | 檔案 | 動畫官網原圖 |
|---|---|---|
| 艾連 | /avatars/aot-eren.jpg | [第 4 集・3](https://shingeki.tv/season1/story/img/04/04_cut_03.jpg) |
| 米卡莎 | /avatars/aot-mikasa.jpg | [第 8 集・1](https://shingeki.tv/season1/story/img/08/08_cut_01.jpg) |
| 阿爾敏 | /avatars/aot-armin.jpg | [第 20 集・2](https://shingeki.tv/season1/story/img/20/20_cut_02.jpg) |
| 里維 | /avatars/aot-levi.jpg | [第 15 集・1](https://shingeki.tv/season1/story/img/15/15_cut_01.jpg) |
| 艾爾文 | /avatars/aot-erwin.jpg | [第 14 集・3](https://shingeki.tv/season1/story/img/14/14_cut_03.jpg) |
| 漢吉 | /avatars/aot-hange.jpg | [第 15 集・3](https://shingeki.tv/season1/story/img/15/15_cut_03.jpg) |
| 萊納 | /avatars/aot-reiner.jpg | [第 52 集・1](https://shingeki.tv/season3/story/img/season3/episode_52.jpg) |
| 亞妮 | /avatars/aot-annie.jpg | [第 23 集・4](https://shingeki.tv/season1/story/img/23/23_cut_04.jpg) |

## 鏈鋸人（Chainsaw Man）角色頭像

故事時期依[電視版各話](https://chainsawman.dog/tvseries/episodes/)、[劇場版〈蕾塞篇〉](https://chainsawman.dog/movie_reze/)及[集英社單行本索引](https://www.shonenjump.com/j/rensai/_list/chainsaw/index_2.html)區分。吉田寬文取漫畫第一部刺客篇（第 7 至 8 卷），三鷹朝取第二部校園篇（第 12 至 13 卷，水族館之行以前）。[刺客篇先導預告](https://chainsawman.dog/news/260619_01/)未能確認可用於吉田的單人劇照。完整設定另標明瑪奇瑪與蕾塞各自知道、讀者較晚才得知的往事。

依[電視動畫人物介紹](https://chainsawman.dog/tvseries/character/)與[劇場版人物介紹](https://chainsawman.dog/movie_reze/character/)比對，使用電視動畫各話及劇場版預告公告所附的原始劇照。© 藤本タツキ／集英社・ＭＡＰＰＡ。圖片不適用本專案授權，未核實另行公開再散布的權利。岸邊採 [MyAnimeList 動畫圖集](https://myanimelist.net/character/174748/Kishibe_/pictures)收錄的動畫版角色圖，尚未核對原始集數。另依 [Bangumi 漫畫人物](https://api.bgm.tv/v0/subjects/268279/characters) 及 [MyAnimeList 人物表](https://myanimelist.net/manga/116778/Chainsaw_Man/characters) 核對吉田寬文與三鷹朝的漫畫圖。人物心理和對話為非官方二創。

| 角色 | 檔案 | 圖片來源 |
|---|---|---|
| 電次 | /avatars/csm-denji.jpg | [第 2 集・3](https://chainsawman.dog/tvseries/episodes/img/02_3.jpg) |
| 帕瓦 | /avatars/csm-power.jpg | [第 6 集・2](https://chainsawman.dog/tvseries/episodes/img/06_2.jpg) |
| 早川秋 | /avatars/csm-aki.jpg | [第 2 集・1](https://chainsawman.dog/tvseries/episodes/img/02_1.jpg) |
| 瑪奇瑪 | /avatars/csm-makima.jpg | [第 11 集・3](https://chainsawman.dog/tvseries/episodes/img/11_3.jpg) |
| 蕾塞 | /avatars/csm-reze.jpg | [劇場版〈蕾塞篇〉本預告劇照 2](https://chainsawman.dog/newsimages/2025/07/2-1200x501.jpg) |
| 東山小紅 | /avatars/csm-kobeni.jpg | [第 5 集・5](https://chainsawman.dog/tvseries/episodes/img/05_5.jpg) |
| 天使惡魔 | /avatars/csm-angel.jpg | [第 12 集・4](https://chainsawman.dog/tvseries/episodes/img/12_4.jpg) |
| 岸邊 | /avatars/csm-kishibe.jpg | [MyAnimeList 岸邊動畫版角色圖，集數待核對](https://cdn.myanimelist.net/images/characters/3/488553.jpg) |
| 吉田寬文 | /avatars/csm-yoshida.jpg | [Bangumi 漫畫第 17 卷封面，設定沿用第一部](https://lain.bgm.tv/pic/crt/l/f4/86/77947_crt_68oWQ.jpg) |
| 三鷹朝 | /avatars/csm-asa.jpg | [MyAnimeList 漫畫角色圖](https://cdn.myanimelist.net/images/characters/15/589374.jpg) |

## 元氣少女緣結神（Kamisama Kiss）角色頭像

人物與故事時間點參考東京電視台[人物介紹](https://www.tv-tokyo.co.jp/anime/kamisama/chara/)與[第一季各話](https://www.tv-tokyo.co.jp/anime/kamisama2012/episodes/episodes01/index.html)。劇照取自動畫製作公司 [TMS Entertainment 作品頁](https://tmsanime.com/project/kamisama-kiss)，保留該站傳回的 WebP 原檔，巴衛與瑞希均取畫面左側。© 鈴木ジュリエッタ／白泉社・神様はじめました製作委員会。劇照不適用本專案授權，尚未核實另行公開再散布的權利。心理詮釋與角色對話均為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 巴衛 | /avatars/kami-tomoe-left.webp | [TMS 作品頁・劇照 04](https://images.squarespace-cdn.com/content/v1/5e90e8679180dd053f86571c/1587492288585-476MSH9WDD8N4IUFMCBX/kamisamakiss04.jpg) |
| 桃園奈奈生 | /avatars/kami-nanami.webp | [TMS 作品頁・劇照 02](https://images.squarespace-cdn.com/content/v1/5e90e8679180dd053f86571c/1587492273797-ZKZ5FW2XP7UUYFVFJ6QW/kamisamakiss02.jpg) |
| 瑞希 | /avatars/kami-mizuki-left.webp | [TMS 作品頁・劇照 05](https://images.squarespace-cdn.com/content/v1/5e90e8679180dd053f86571c/1587492292880-T75JUTFGTW4QL4RYJNJ8/kamisamakiss05.jpg) |

## 死亡筆記（Death Note）角色頭像

人物設定與時間點參考[日本電視台各話介紹](https://www.ntv.co.jp/deathnote/static/story.html)。三張圖片為 [TVmaze 所收錄的電視動畫各話劇照](https://www.tvmaze.com/shows/40/death-note/episodes)，保留下載原檔。彌海砂取第 17 話畫面左側。原作大場鶇、小畑健，動畫及劇照權利歸原權利人，不適用本專案授權，未核實另行公開再散布權利。角色試讀和心理活動為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 夜神月 | /avatars/dn-light.jpg | [TVmaze 第 1 集](https://static.tvmaze.com/uploads/images/original_untouched/535/1338363.jpg) |
| L | /avatars/dn-l.jpg | [TVmaze 第 15 集](https://static.tvmaze.com/uploads/images/original_untouched/535/1339317.jpg) |
| 彌海砂 | /avatars/dn-misa-left.jpg | [TVmaze 第 17 集](https://static.tvmaze.com/uploads/images/original_untouched/535/1339555.jpg) |

## 彈丸論破系列（Danganronpa）舊版動畫頭像

人物及劇照分別來自 NBCUniversal [動畫人物頁](https://www.nbcuni.co.jp/anime/danganronpa3/character/index.html)及[動畫各話頁](https://www.nbcuni.co.jp/anime/danganronpa3/story/index.html)。© Spike Chunsoft Co., Ltd./希望ヶ峰学園第3映像部。各圖保留下載原檔，劇照取自不同話數，不代表角色在對話中預知後續情節。劇照不適用專案授權，未核實另行公開再散布權利。人物心理、關係獨白、對話示例皆為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 苗木誠 | /avatars/dr-makoto.jpg | [未來篇第 12 集・5](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000182/block/00000180/00000351.jpg?1580269867) |
| 霧切響子 | /avatars/dr-kyoko.jpg | [未來篇第 1 集・5](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000049/block/00000019/00000013.jpg?1580269844) |
| 江之島盾子 | /avatars/dr-junko.jpg | [絕望篇第 8 集・1](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000175/block/00000166/00000291.jpg?1580269866) |
| 十神白夜 | /avatars/dr-byakuya.jpg | [未來篇第 6 集・7](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000139/block/00000153/00000250.jpg?1580269861) |
| 狛枝凪斗 | /avatars/dr-nagito.jpg | [絕望篇第 1 集・7](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000067/block/00000089/00000040.jpg?1580269846) |
| 日向創 | /avatars/dr-hajime.jpg | [絕望篇第 1 集・6](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000067/block/00000089/00000039.jpg?1580269846) |
| 七海千秋 | /avatars/dr-chiaki-right.jpg | [絕望篇第 3 集・8](https://www.nbcuni.co.jp/anime/danganronpa3/core_sys/images/contents/00000090/block/00000114/00000131.jpg?1580269850) |

V3 的王馬小吉、最原終一、赤松楓依 [Spike Chunsoft 的 V3 角色介紹](https://www.danganronpa.com/v3/character/)核對角色身分。[官方宣傳片頁面](https://www.danganronpa.com/v3/movie/)未提供能確認為三人動畫劇照的素材，本批沒有收錄遊戲立繪、宣傳圖或遊戲畫面。

## 約定的夢幻島（The Promised Neverland）角色頭像

人物和設定參考電視動畫第一季[人物頁](https://neverland-anime.com/1st/character/)、[第一話](https://neverland-anime.com/1st/story/01/)、[第五話](https://neverland-anime.com/1st/story/05/)和[第六話](https://neverland-anime.com/1st/story/06/)。頭像取自第四、六話原始劇照。© 白井カイウ・出水ぽすか／集英社・約束のネバーランド製作委員会。劇照不屬於本專案授權，未核實另行公開再散布的權利。家庭辭典三篇、心理解讀和對話屬非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 艾瑪 | /avatars/tpn-emma.jpg | [第 6 集・1](https://neverland-anime.com/1st/assets/img/story/06/scene_1.jpg) |
| 諾曼 | /avatars/tpn-norman.jpg | [第 4 集・2](https://neverland-anime.com/1st/assets/img/story/04/scene_2.jpg) |
| 雷 | /avatars/tpn-ray.jpg | [第 4 集・4](https://neverland-anime.com/1st/assets/img/story/04/scene_4.jpg) |

## 殺戮的天使（Angels of Death）角色頭像

人物資料參考[動畫人物頁](https://satsuriku.com/chara.html)、[配音表](https://satsuriku.com/staff.html)與[各話故事](https://satsuriku.com/story.html)。©2018 真田まこと／Vaka・DWANGO・KADOKAWA／「殺戮の天使」製作委員会。六張劇照使用下載原檔，不適用本專案授權，未核實另行公開再散布的權利。心理詮釋與對話均為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 瑞吉兒 | /avatars/aod-rachel.jpg | [第 1 集・1](https://satsuriku.com/images/story/001/p_001.jpg) |
| 札克 | /avatars/aod-zack.jpg | [第 2 集・3](https://satsuriku.com/images/story/002/p_003.jpg) |
| 丹尼 | /avatars/aod-danny.jpg | [第 9 集・6](https://satsuriku.com/images/story/009/p_006.jpg) |
| 艾迪 | /avatars/aod-eddie.jpg | [第 3 集・5](https://satsuriku.com/images/story/003/p_005.jpg) |
| 凱西 | /avatars/aod-cathy.jpg | [第 5 集・2](https://satsuriku.com/images/story/005/p_002.jpg) |
| 葛雷 | /avatars/aod-gray.jpg | [第 7 集・5](https://satsuriku.com/images/story/007/p_005.jpg) |

## Happy Sugar Life角色頭像

姓名與配音參考 [MBS 動畫節目頁](https://www.mbs.jp/happysugarlife/)。原作及動畫 © 鍵空とみやき/SQUARE ENIX・ハッピーシュガーライフ製作委員会。頭像採 [TVmaze 收錄的分集劇照](https://www.tvmaze.com/shows/36827/happy-sugar-life/episodes)，保留原檔。圖片權利歸原權利人，不適用本專案授權，未核實另行公開再散布的權利。心理詮釋、初遇場景與對話均為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 松坂砂糖 | /avatars/hsl-satou.jpg | [TVmaze 第 1 集](https://static.tvmaze.com/uploads/images/original_untouched/200/500671.jpg) |
| 神戶鹽 | /avatars/hsl-shio.jpg | [TVmaze 第 2 集](https://static.tvmaze.com/uploads/images/original_untouched/200/500672.jpg) |

## 時光代理人（LINK CLICK）第二季角色頭像

錢進與肖力的身分與故事時間點參考[第二季人物頁](https://link-click.jp/2nd/character/)、[第 4 集](https://link-click.jp/2nd/story/?id=04)、[第 8 集](https://link-click.jp/2nd/story/?id=08)、[第 9 集](https://link-click.jp/2nd/story/?id=09)與[製作及配音名單](https://link-click.jp/2nd/staffcast/)。劇照採日版動畫官網原檔，©bilibili/BeDream。圖片權利歸原權利人，不適用本專案授權，未核實另行公開再散布權利。同窗演出系列、心理詮釋、初遇與對話為二創。原有九張頭像另見上方記載。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 錢進 | /avatars/lc-qianjin.jpg | [第二季第 2 集・1](https://link-click.jp/2nd/story/SYS/CONTENTS/story_3413_photo_1712996813981303752) |
| 肖力 | /avatars/lc-xiaoli.jpg | [第二季第 7 集・3](https://link-click.jp/2nd/story/SYS/CONTENTS/story_3472_photo_1715958684065799261) |

## 時光代理人（LINK CLICK）照相館三人的自選劇照角色頭像

姓名、角色身分及日語配音參考[動畫第一季人物頁](https://link-click.jp/1st/character/)、[第二季人物頁](https://link-click.jp/2nd/character/)和[英都篇人物頁](https://link-click.jp/character/)。三張新增頭像採動畫官網原檔，©bilibili/BeDream。保留原先由專案擁有者提供的插畫。圖片權利歸原權利人，不適用本專案授權，另行公開再散布權利未核實。延伸標籤和試讀台詞為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 陸光 | /avatars/lc-luguang.jpg | [英都篇第 2 集・1](https://link-click.jp/story/SYS/CONTENTS/story_4383_photo_1770113252238334551) |
| 程小時 | /avatars/lc-chengxiaoshi.jpg | [第二季第 3 集・3](https://link-click.jp/2nd/story/SYS/CONTENTS/story_3433_photo_1713572184981533569) |
| 喬苓 | /avatars/lc-qiaoling.jpg | [英都篇第 4 集・3](https://link-click.jp/story/SYS/CONTENTS/story_4403_photo_1771244930273645547) |

## 時光代理人（LINK CLICK）李家兄妹的自選劇照角色頭像

配音及兄妹關係參考[第二季人物頁](https://link-click.jp/2nd/character/)。兩份劇照為動畫官網原檔，©bilibili/BeDream，角色庫中仍保留專案擁有者提供的插畫。圖片權利歸原權利人，不適用本專案授權，另行公開再散布權利未核實。圖書車互動情境、台詞、延伸標籤為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 李天辰 | /avatars/lc-litianchen.jpg | [第二季第 9 集・4](https://link-click.jp/2nd/story/SYS/CONTENTS/story_3488_photo_1717254823801499486) |
| 李天希 | /avatars/lc-litianxi.jpg | [第二季第 11 集・1](https://link-click.jp/2nd/story/SYS/CONTENTS/story_3507_photo_1718364134365386005) |

## 時光代理人（LINK CLICK）英都篇四人的自選劇照角色頭像

角色身分與配音參考[英都篇人物頁](https://link-click.jp/character/)與[各話介紹](https://link-click.jp/story/)。四張圖片取自動畫官網原檔，©bilibili/BeDream。王青取學生時期的畫面，卡片沿用成年時期的設定。原有插畫和新增劇照權利歸原權利人，不適用本專案授權，公開再散布權利未核實。露天影展系列、延伸標籤、角色自介與問答為非官方二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 劉梟 | /avatars/lc-liuxiao.jpg | [英都篇第 4 集・1](https://link-click.jp/story/SYS/CONTENTS/story_4403_photo_1771244929610358117) |
| 夏斐 | /avatars/lc-xiafei.jpg | [英都篇第 5 集・3](https://link-click.jp/story/SYS/CONTENTS/story_4419_photo_1772095546998165793) |
| Vein | /avatars/lc-vein.jpg | [英都篇第 6 集・1](https://link-click.jp/story/SYS/CONTENTS/story_4431_photo_1772765569598359322) |
| 王青 | /avatars/lc-wangqing.jpg | [英都篇第 7 集・3（學生時期）](https://link-click.jp/story/SYS/CONTENTS/story_4434_photo_1773134760901311701) |

## 魔道祖師（The Founder of Diabolism）雲夢渡口三人角色頭像

作品與配音參考[動畫製作名單](https://mdzs.jp/anime/staffcast/)、[魏無羨](https://mdzs.jp/anime/character/wei.html)、[藍忘機](https://mdzs.jp/anime/character/lan.html)及[完結篇最終話](https://mdzs.jp/anime/story/35.html)。©2020 Shenzhen Tencent Computer Systems Company Limited。三張劇照保留日版動畫官網原檔。官網註明禁止未經授權使用，未核實另行使用及公開再散布的權利，圖片不適用本專案授權。人物心理、語氣與台詞為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 魏無羨 | /avatars/mdzs-wuxian.jpg | [羨雲篇第 3 集・4](https://mdzs.jp/anime/assets/img/story/18/04.jpg) |
| 藍忘機 | /avatars/mdzs-wangji-right.jpg | [完結篇第 8 集・3](https://mdzs.jp/anime/assets/img/story/31/03.jpg) |
| 江澄 | /avatars/mdzs-jiangcheng.jpg | [羨雲篇第 3 集・1](https://mdzs.jp/anime/assets/img/story/18/01.jpg) |

## 魔道祖師・藍曦臣、金光瑤、聶懷桑角色頭像

人物與聲優參考[動畫人物關係圖](https://mdzs.jp/anime/character/)、[製作名單](https://mdzs.jp/anime/staffcast/)與[完結篇第八話](https://mdzs.jp/anime/story/31.html)。三張日版官網分集劇照保留原檔，©2020 Shenzhen Tencent Computer Systems Company Limited。官網註明禁止未經授權使用，未核實另行使用和再散布權利，圖片不適用本專案授權。人物解讀及對話均為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 藍曦臣 | /avatars/mdzs-xichen.jpg | [完結篇第 6 集・3](https://mdzs.jp/anime/assets/img/story/29/03.jpg) |
| 金光瑤 | /avatars/mdzs-guangyao.jpg | [完結篇第 10 集・5](https://mdzs.jp/anime/assets/img/story/33/05.jpg) |
| 聶懷桑 | /avatars/mdzs-huaisang.jpg | [羨雲篇第 3 集・5](https://mdzs.jp/anime/assets/img/story/18/05.jpg) |

## 魔道祖師・義城三人角色頭像

人物與聲優參考[動畫人物關係圖](https://mdzs.jp/anime/character/)、[製作名單](https://mdzs.jp/anime/staffcast/)、[完結篇第三話](https://mdzs.jp/anime/story/26.html)與[回顧劇照圖庫](https://mdzs.jp/anime/special/hurikaeri/)。©2020 Shenzhen Tencent Computer Systems Company Limited。三張劇照保留原檔，官網註明禁止未經授權使用，未核實另行使用和公開再散布權利。圖片不適用本專案授權。心理詮釋及台詞為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 薛洋 | /avatars/mdzs-xueyang.jpg | [完結篇第 3 集・2](https://mdzs.jp/anime/assets/img/story/26/02.jpg) |
| 曉星塵 | /avatars/mdzs-xingchen-left.jpg | [完結篇第 3 集・1](https://mdzs.jp/anime/assets/img/story/26/01.jpg) |
| 宋嵐 | /avatars/mdzs-songlan.png | [完結篇第 3 集・回顧圖庫 153](https://mdzs.jp/anime/assets/img/special/tw/153.png) |

## 天官賜福・謝憐、花城、師青玄角色頭像

人物與日語配音參考動畫官網[人物介紹](https://tgcf-anime.com/chara/)、[製作名單](https://tgcf-anime.com/staffcast/)與[第二季第一話](https://tgcf-anime.com/story/?id=1)。動畫改編自墨香銅臭同名小說，©天官賜福製作委員会。三張劇照保留原檔，公開再散布權利未核實，不適用專案授權。村中修碗、鬼市燈影、風箏節等情節與試讀台詞為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 謝憐 | /avatars/tgcf-xielian.jpg | [第二季第 1 集・4](https://tgcf-anime.com/story/SYS/CONTENTS/story_2835_photo_1697179734337258812) |
| 花城 | /avatars/tgcf-huacheng.jpg | [第二季第 1 集・5](https://tgcf-anime.com/story/SYS/CONTENTS/story_2835_photo_1697179734686962326) |
| 師青玄 | /avatars/tgcf-qingxuan.jpg | [第二季第 1 集・3](https://tgcf-anime.com/story/SYS/CONTENTS/story_2835_photo_1697179734004623876) |

## 天官賜福・賀玄、君吾、風信、慕情角色頭像

人物與日語配音參考動畫官網[人物介紹](https://tgcf-anime.com/chara/)、[明儀](https://tgcf-anime.com/chara/?chara=14)、[製作名單](https://tgcf-anime.com/staffcast/)、[第一季第十一話](https://tgcf-anime.com/story/1st.html?id=11)、[第二季第五話](https://tgcf-anime.com/story/?id=5)和[第六話](https://tgcf-anime.com/story/?id=6)。©天官賜福製作委員会。賀玄的身分揭示出自原著，畫面及配音取其以地師明儀身分登場時的形貌，並非賀玄本相。四張劇照保留原檔，公開再散布權利未核實，不適用專案授權。試讀台詞為二創。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 賀玄 | /avatars/tgcf-hexuan-left.jpg | [第一季第 11 集・5，左側地師女相](https://tgcf-anime.com/story/SYS/CONTENTS/story_2073_photo_1631159165385294148) |
| 君吾 | /avatars/tgcf-junwu.jpg | [第二季第 5 集・3](https://tgcf-anime.com/story/SYS/CONTENTS/story_3156_photo_1699842383503223881) |
| 風信 | /avatars/tgcf-fengxin.jpg | [第二季第 6 集・2](https://tgcf-anime.com/story/SYS/CONTENTS/story_3173_photo_170143202206822347) |
| 慕情 | /avatars/tgcf-muqing.jpg | [第二季第 6 集・4](https://tgcf-anime.com/story/SYS/CONTENTS/story_3173_photo_1701432022656776917) |

## 人渣反派自救系統・清靜峰與百戰峰角色頭像

三張圖片採自 WeTV [《穿書自救指南》](https://wetv.vip/en/play/m2c25jodoyslvyv)第九集與第八、六集精彩片段的動畫截圖，保留平台提供的原檔。權利歸原權利人，未核實公開再散布權利，不適用專案授權。原作為墨香銅臭《人渣反派自救系統》。[日語配音資料](https://ja.wikipedia.org/wiki/クズ悪役の自己救済システム)採二手資料，日版官網本次回應 503，未按片尾逐人複核。試讀對話為二創。另以 [動畫人物名單](https://myanimelist.net/anime/38990/Chuan_Shu_Zijiu_Zhinan/characters)和[漠北君圖集](https://myanimelist.net/character/199633/Mobei-jun/pictures)比對身分，未核實動畫集數或轉載許可。來源網址以 jpg 結尾，原始內容為 PNG，專案使用對應副檔名，未轉檔。[尚清華](https://myanimelist.net/character/211184/Qinghua_Shang)採人物插畫。

| 角色 | 檔案 | 圖片來源 |
|---|---|---|
| 沈清秋 | /avatars/svsss-qingqiu.jpg | [第 9 集](https://newpic.wetvinfo.com/vpic_cover/z00348ifdti/z00348ifdti_hz.jpg/1280) |
| 洛冰河 | /avatars/svsss-binghe.jpg | [第 8 集精彩片段 4](https://newpic.wetvinfo.com/vpic_cover/i00348r1ndf/i00348r1ndf_hz.jpg/1280) |
| 柳清歌 | /avatars/svsss-qingge.jpg | [第 6 集精彩片段 3](https://newpic.wetvinfo.com/vpic_cover/b0034zqfdsh/b0034zqfdsh_hz.jpg/1280) |
| 漠北君 | /avatars/svsss-mobei.png | [MyAnimeList 漠北君動畫版角色圖，集數待核對](https://cdn.myanimelist.net/images/characters/8/449254.jpg) |
| 尚清華 | /avatars/svsss-shangqinghua.jpg | [MyAnimeList 尚清華人物插畫，設定沿用小說](https://cdn.myanimelist.net/images/characters/15/527750.jpg) |

## 凹凸世界・金、格瑞、嘉德羅斯角色頭像

[朝日放送節目表](https://www.asahi.co.jp/anime/aotu/)列出日語配音。[日語維基百科人物表](https://ja.wikipedia.org/wiki/凹凸世界)供年齡、生日、身高及血型參考，未逐項核實原作設定集。心理、對話為二創。圖片取自七創社《凹凸世界》在 B 站的動畫分集原圖。權利歸原權利人，公開再散布權利尚未核實，不適用本專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 金 | /avatars/aotu-king.jpg | [第一季第 12 集](https://i2.hdslb.com/bfs/archive/c43e0bc0c2556430a68bb34121b400c3830c56f1.jpg) |
| 格瑞 | /avatars/aotu-grey.jpg | [第一季第 19 集](https://i2.hdslb.com/bfs/archive/da9b3e638fb163c980870d37d8c5957e27350c1d.jpg) |
| 嘉德羅斯 | /avatars/aotu-godrose.jpg | [第一季第 20 集](https://i1.hdslb.com/bfs/archive/a8c0408bcebc689e9b8c06b505c9f34832604619.jpg) |
| 尚清華 | /avatars/svsss-shangqinghua.jpg | [MyAnimeList 尚清華人物插畫，設定沿用小說](https://cdn.myanimelist.net/images/characters/15/527750.jpg) |

## 凹凸世界・雷獅海盜團角色頭像

[朝日放送節目表](https://www.asahi.co.jp/anime/aotu/)列出日語配音。[日語維基百科人物表](https://ja.wikipedia.org/wiki/凹凸世界)供年齡、生日、身高及血型參考，未逐項核實原作設定集。心理、對話為二創。圖片取自七創社《凹凸世界》在 B 站的動畫分集原圖。權利歸原權利人，公開再散布權利尚未核實，不適用本專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 雷獅 | /avatars/aotu-ray.jpg | [第一季第 27 集](https://i1.hdslb.com/bfs/archive/2597b21805208300c309ec80daba9ab8b336b7cd.jpg) |
| 卡米爾 | /avatars/aotu-camil-left.jpg | [第三季第 24 集《破局》左側](https://i0.hdslb.com/bfs/archive/4909e165002cbff074a48146b488e8551187b99f.jpg) |
| 帕洛斯 | /avatars/aotu-palos.jpg | [第三季第 12 集《隱藏賽制》](https://i0.hdslb.com/bfs/archive/a79187fe576a1ecb1f4c03b9e53c713b29350a2d.jpg) |
| 佩利 | /avatars/aotu-pelley.jpg | [第三季第 17 集《狂犬佩利》](https://i0.hdslb.com/bfs/archive/981b0ab4c3f15ba22e4a5e976d8fe45338d8db23.jpg) |
| 尚清華 | /avatars/svsss-shangqinghua.jpg | [MyAnimeList 尚清華人物插畫，設定沿用小說](https://cdn.myanimelist.net/images/characters/15/527750.jpg) |

## 凹凸世界・安迷修、凱莉、安莉潔角色頭像

[朝日放送節目表](https://www.asahi.co.jp/anime/aotu/)列出日語配音。[日語維基百科人物表](https://ja.wikipedia.org/wiki/凹凸世界)供年齡、生日、身高及血型參考，未逐項核實原作設定集。心理、對話為二創。圖片取自七創社《凹凸世界》在 B 站的動畫分集原圖。權利歸原權利人，公開再散布權利尚未核實，不適用本專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 安迷修 | /avatars/aotu-anmicius.jpg | [第三季第 9 集《無色雪原》](https://i0.hdslb.com/bfs/archive/7b6382acaaab62e9835cf9bb2861cd954e56a28b.jpg) |
| 凱莉 | /avatars/aotu-kalie.jpg | [第一季第 30 集](https://i0.hdslb.com/bfs/archive/782682ca3099d942bc3bf4b220d5ed99ab5034ff.jpg) |
| 安莉潔 | /avatars/aotu-lemon.jpg | [第三季第 8 集《聖女與魔女》](https://i0.hdslb.com/bfs/archive/42b051d58f5b76dad400ef544a64a0293cd91fa8.jpg) |

## 一人之下・張楚嵐、馮寶寶角色頭像

米二原作。參照 [B 站日語版第一季](https://www.bilibili.com/bangumi/play/ss5210)、[第二季](https://www.bilibili.com/bangumi/play/ss22082)演員表與[日語維基百科人物條目](https://ja.wikipedia.org/wiki/一人之下)，背景以所標時間線為準。心理詮釋、初遇與對話為二創。分集圖權利歸原權利人，公開再散布權利尚未核實，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 張楚嵐 | /avatars/yiren-chulan.jpg | [日語版第一季第 5 集](https://i1.hdslb.com/bfs/archive/ff6fe219da6aacbea382ed73f52edf8242303909.jpg) |
| 馮寶寶 | /avatars/yiren-baobao.jpg | [日語版第一季第 10 集](https://i0.hdslb.com/bfs/archive/02d1c1a96c81d822a49bd1948497b5d7a528d3ba.jpg) |

## 一人之下・王也、諸葛青、張靈玉角色頭像

米二原作。參照 [B 站日語版第一季](https://www.bilibili.com/bangumi/play/ss5210)、[第二季](https://www.bilibili.com/bangumi/play/ss22082)演員表與[日語維基百科人物條目](https://ja.wikipedia.org/wiki/一人之下)，背景以所標時間線為準。心理詮釋、初遇與對話為二創。王也與諸葛青採 TVmaze 所列[第二季第 2 集](https://www.tvmaze.com/episodes/1369906/hitori-no-shita-the-outcast-2x02-ryuukozan)與[第三季第 2 集](https://www.tvmaze.com/episodes/1861149/hitori-no-shita-the-outcast-3x02-episode-2)劇照。第三季圖片僅用於辨識角色，未把劇情提前。張靈玉採 B 站日語版第一季第 6 集圖片。分集圖權利歸原權利人，公開再散布權利尚未核實，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 王也 | /avatars/yiren-wangye.jpg | [第二季第 2 集《龍虎山》](https://static.tvmaze.com/uploads/images/original_untouched/389/974668.jpg) |
| 諸葛青 | /avatars/yiren-zhugeqing-right.jpg | [第三季第 2 集右側](https://static.tvmaze.com/uploads/images/original_untouched/649/1623726.jpg) |
| 張靈玉 | /avatars/yiren-lingyu.jpg | [日語版第一季第 6 集](https://i1.hdslb.com/bfs/archive/02a4064cd4e615d090dc313ef532b7a6df2427d8.jpg) |

## 羅小黑戰記・羅小黑、無限角色頭像

[《羅小黑戰記》第一部電影日本官網](https://luoxiaohei-movie.com/1st/character/)提供人物介紹、日語配音及動畫劇照。以原作電影故事為基礎，心理描寫、關係延伸及對話為二創。圖片權利歸原權利人，公開再散布權利未核實，圖片不適用本專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 羅小黑 | /avatars/lxh-hei.jpg | [小黑・角色頁第 2 張](https://luoxiaohei-movie.com/1st/assets/img/character/photo_01-2.jpg) |
| 無限 | /avatars/lxh-wuxian.jpg | [無限・角色頁第 1 張](https://luoxiaohei-movie.com/1st/assets/img/character/photo_02-1.jpg) |

## 羅小黑戰記・風息、哪吒、洛竹角色頭像

[《羅小黑戰記》第一部電影日本官網](https://luoxiaohei-movie.com/1st/character/)提供人物介紹、日語配音及動畫劇照。以原作電影故事為基礎，心理描寫、關係延伸及對話為二創。圖片權利歸原權利人，公開再散布權利未核實，圖片不適用本專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 風息 | /avatars/lxh-fengxi.jpg | [風息・角色頁第 1 張](https://luoxiaohei-movie.com/1st/assets/img/character/photo_03-1.jpg) |
| 哪吒 | /avatars/lxh-nezha.jpg | [哪吒・角色頁第 2 張](https://luoxiaohei-movie.com/1st/assets/img/character/photo_10-2.jpg) |
| 洛竹 | /avatars/lxh-luozhu.jpg | [洛竹・角色頁第 1 張](https://luoxiaohei-movie.com/1st/assets/img/character/photo_04-1.jpg) |

## 刺客伍六七・伍六七、梅花十三、雞大保角色頭像

何小瘋執導。中文配音依 [B 站第二季](https://www.bilibili.com/bangumi/play/ss28510)，日語配音參照[日語維基百科條目](https://ja.wikipedia.org/wiki/シザー・セブン)，未逐一核對片尾。圖片採 TVmaze 收錄的[第二季第 7 集](https://www.tvmaze.com/episodes/1779253/scissor-seven-2x07-plum-blossom-eleven)、[第四季第 3 集](https://www.tvmaze.com/episodes/2486271/scissor-seven-4x03-saving-seven)與 [B 站第五季第 7 集](https://www.bilibili.com/bangumi/play/ep837200)分集圖。劇照用來辨認角色，人物經歷採各卡註明的時間點。人物心理、初遇與對話均為二創。圖片權利歸原權利人，公開再散布權利尚未核實，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 伍六七 | /avatars/sseven-seven-left.jpg | [第二季第 7 集左側](https://static.tvmaze.com/uploads/images/original_untouched/259/648110.jpg) |
| 梅花十三 | /avatars/sseven-thirteen.jpg | [第五季第 7 集《重逢》右側](https://i0.hdslb.com/bfs/archive/c6e23ff749dbe0b85db0e24ffef936adc87b533b.jpg) |
| 雞大保 | /avatars/sseven-dabo.jpg | [第四季第 3 集右側](https://static.tvmaze.com/uploads/images/original_untouched/477/1194428.jpg) |

## 刺客伍六七・赤牙、青鳳角色頭像

何小瘋執導。取自 B 站[第五季第 3 集](https://www.bilibili.com/bangumi/play/ep836808)與[第二季第 8 集](https://www.bilibili.com/bangumi/play/ep299964)的分集圖。中文配音依 [B 站第二季](https://www.bilibili.com/bangumi/play/ss28510)、[第三季](https://www.bilibili.com/bangumi/play/ss36594)、[第四季](https://www.bilibili.com/bangumi/play/ss44176)、[第五季](https://www.bilibili.com/bangumi/play/ss48315)演員表分季標示，這兩位未列日語配音。圖像與角色權利歸原權利人，圖片公開再散布權利未核實，不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 赤牙 | /avatars/sseven-redtooth.jpg | [第五季第 3 集《小雞島代理主任》左側](https://i0.hdslb.com/bfs/archive/131db303a1b739f6487496a9edcc3074f57241ec.jpg) |
| 青鳳 | /avatars/sseven-greenphoenix.jpg | [第二季第 8 集《雙雄》右側](https://i0.hdslb.com/bfs/archive/f1159cc8c4ee38da9067ab892c7ce5576d426dff.jpg) |

## 狐妖小紅娘・白月初、塗山蘇蘇、塗山雅雅角色頭像

庹小新原作。白月初、蘇蘇使用 Animate Times 公開的王權篇動畫先行畫面，雅雅使用 B 站日語版[第 12 集](https://www.bilibili.com/bangumi/play/ep114464)分集圖，保留圖上既有文字。中文配音依[原版演員表](https://www.bilibili.com/bangumi/play/ss2543)，日語配音依[日語版演員表](https://www.bilibili.com/bangumi/play/ss6353)和 [Animate Times 報導](https://www.animatetimes.com/news/details.php?id=1501749472)。對話與內心詮釋為二創。角色與圖像權利歸原權利人，公開再散布權利未核實，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 白月初 | /avatars/foxmatch-bai.jpg | [王權篇先行畫面・左側](https://img.animatetimes.com/news/visual/2017/1501749472_1_19_d09ef128df55c700f53e114ff9d034c6.jpg) |
| 塗山蘇蘇 | /avatars/foxmatch-susu.jpg | [王權篇先行畫面・回望](https://img.animatetimes.com/news/visual/2017/1501749472_1_10_89b0f0e3272b9a7ec3edf77a31a65449.jpg) |
| 塗山雅雅 | /avatars/foxmatch-yaya.jpg | [日語版第 12 集中間](https://i0.hdslb.com/bfs/archive/82431e2457bc9c34dfe4fafd0292d30f0b8b26ac.jpg) |

## 狐妖小紅娘・塗山紅紅、東方月初、王權富貴角色頭像

庹小新原作。頭像取自 B 站《狐妖小紅娘》動畫日語版[第 14 集](https://www.bilibili.com/bangumi/play/ep114864)、[第 11 集](https://www.bilibili.com/bangumi/play/ep114463)、[第 21 集](https://www.bilibili.com/bangumi/play/ep116202)分集圖，保留既有文字。中文配音依[原版演員表](https://www.bilibili.com/bangumi/play/ss2543)，日語配音參照 [Animate Times 報導](https://www.animatetimes.com/news/details.php?id=1501749472)與[日文](https://ja.wikipedia.org/wiki/縁結びの妖狐ちゃん)、[中文](https://zh.wikipedia.org/wiki/狐妖小红娘)條目，僅標本卡時期，未逐一核對片尾。角色與影像權利歸原權利人，公開再散布權利未核實，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 塗山紅紅 | /avatars/foxmatch-honghong.jpg | [日語版第 14 集](https://i2.hdslb.com/bfs/archive/3be9b39a0fb40058839e380b12d2caddfd3fc69d.jpg) |
| 東方月初 | /avatars/foxmatch-dongfang.jpg | [日語版第 11 集右側](https://i1.hdslb.com/bfs/archive/91ade35484f121348430eecc00a465927431f90f.jpg) |
| 王權富貴 | /avatars/foxmatch-fugui.jpg | [日語版第 21 集左側](https://i2.hdslb.com/bfs/archive/430279f252eecca0e5e0f0848c6d9a5d99f2983d.jpg) |

## 全職高手・葉修、黃少天、喻文州角色頭像

蝴蝶藍原作。頭像採 TVmaze 收錄的《全職高手》動畫第一季[第 9 集](https://www.tvmaze.com/episodes/1170505/the-kings-avatar-1x09-public-enemy)、[第 6 集](https://www.tvmaze.com/episodes/1152011/the-kings-avatar-1x06-blade-master)、[第 10 集](https://www.tvmaze.com/episodes/1170506/the-kings-avatar-1x10-master-tacticians-strategy)分集圖。第一季中文配音與選手資料參考 [Bangumi 角色頁](https://bgm.tv/subject/153196/characters)及其人物條目，未逐項核對原作附錄與動畫片尾。個人心境與對話為二創。角色及圖片權利歸原權利人，未核實公開再散布權利，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 葉修 | /avatars/kavatar-yexiu.jpg | [第一季第 9 集左側](https://static.tvmaze.com/uploads/images/original_untouched/114/285269.jpg) |
| 黃少天 | /avatars/kavatar-shaotian.jpg | [第一季第 6 集](https://static.tvmaze.com/uploads/images/original_untouched/576/1441445.jpg) |
| 喻文州 | /avatars/kavatar-wenzhou.jpg | [第一季第 10 集左側](https://static.tvmaze.com/uploads/images/original_untouched/115/288021.jpg) |

## 全職高手・蘇沐橙、周澤楷、王杰希角色頭像

蝴蝶藍原作。圖像來自 MyAnimeList 動畫人物頁 [蘇沐橙](https://myanimelist.net/character/149967/Mucheng_Su/pictures)、[周澤楷](https://myanimelist.net/character/145801/Zekai_Zhou/pictures)、[王杰希](https://myanimelist.net/character/150880/Jiexi_Wang/pictures)，頁面未標示畫面集數，周澤楷的造型仍需對照正片。中文配音依 [Bangumi 第一季演員表](https://bgm.tv/subject/153196/characters)，生日月日與身高等資料據各人物條目，未逐一核實原作附錄及片尾。角色及影像權利歸原權利人，圖片公開再散布權利未核實，不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 蘇沐橙 | /avatars/kavatar-mucheng.jpg | [蘇沐橙角色頁](https://cdn.myanimelist.net/images/characters/12/327707.jpg) |
| 周澤楷 | /avatars/kavatar-zekai.jpg | [周澤楷角色頁](https://cdn.myanimelist.net/images/characters/10/332777.jpg) |
| 王杰希 | /avatars/kavatar-jiexi.jpg | [王杰希角色頁](https://cdn.myanimelist.net/images/characters/9/329867.jpg) |

## 鏢人・刀馬、阿育婭、小七、知世郎角色頭像

許先哲原作。刀馬、阿育婭與知世郎採用 TheTVDB 收錄的 2023 年動畫[第 1 集](https://thetvdb.com/series/blades-of-the-guardians/episodes/9822378)、[第 8 集](https://thetvdb.com/series/blades-of-the-guardians/episodes/9822399)、[第 3 集](https://thetvdb.com/series/blades-of-the-guardians/episodes/9822394)畫面。小七使用 [Bangumi 角色圖](https://bgm.tv/character/130878)，集數待核對。中文配音對照 [第一季角色表](https://bgm.tv/subject/311673/characters)。人物心理、對話為二創。角色與圖片權利歸原權利人，未核實公開再散布權利，圖像不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 刀馬 | /avatars/biao-daoma.jpg | [動畫第一季第 1 集](https://artworks.thetvdb.com/banners/v4/episode/9822378/screencap/647b3adbf1f38.jpg) |
| 阿育婭 | /avatars/biao-ayuya.jpg | [動畫第一季第 8 集](https://artworks.thetvdb.com/banners/v4/episode/9822399/screencap/64b251a907122.jpg) |
| 小七 | /avatars/biao-xiaoqi.jpg | [小七角色頁](https://lain.bgm.tv/pic/crt/l/de/7a/130878_crt_OEdeK.jpg) |
| 知世郎 | /avatars/biao-shilang.jpg | [動畫第一季第 3 集](https://artworks.thetvdb.com/banners/v4/episode/9822394/screencap/64b250d9c2ce8.jpg) |

## 斬神・林七夜、安卿魚、曹淵、百里胖胖、沈青竹角色頭像

三九音域原作《我在精神病院學斬神》。林七夜採用 TheTVDB 收錄的[第一季第 15 集](https://thetvdb.com/series/zhan-shen-zhi-fan-chen-shen-yu/episodes/10715409)畫面。另四張出自 Bangumi 的[安卿魚](https://bgm.tv/character/203250)、[曹淵](https://bgm.tv/character/219976)、[百里塗明](https://bgm.tv/character/203251)與[沈青竹](https://bgm.tv/character/203252)動畫角色條目，未核實截圖集數。中文配音及林七夜生日對照[人物表](https://bgm.tv/subject/398799/characters)與[角色條目](https://bgm.tv/character/203249)。心理、對話為二創。角色與圖片權利歸原權利人，未核實公開再散布權利，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 林七夜 | /avatars/zhanshen-qiye.jpg | [第一季第 15 集](https://artworks.thetvdb.com/banners/v4/episode/10715409/screencap/694c2827416a1.jpg) |
| 安卿魚 | /avatars/zhanshen-qingyu.jpg | [Bangumi 動畫角色圖（集數待核對）](https://lain.bgm.tv/pic/crt/l/d5/0f/203250_crt_47L60.jpg) |
| 曹淵 | /avatars/zhanshen-yuan.jpg | [Bangumi 動畫角色圖（集數待核對）](https://lain.bgm.tv/pic/crt/l/74/40/219976_crt_z6Db2.jpg) |
| 百里胖胖 | /avatars/zhanshen-pang.jpg | [Bangumi 動畫角色圖（集數待核對）](https://lain.bgm.tv/pic/crt/l/89/08/203251_crt_pPOTp.jpg) |
| 沈青竹 | /avatars/zhanshen-qingzhu.jpg | [Bangumi 動畫角色圖（集數待核對）](https://lain.bgm.tv/pic/crt/l/1a/3d/203252_crt_qqgWP.jpg) |

## 凸變英雄X・X、奈斯、林凌角色頭像

李豪凌原作。[動畫人物頁](https://tbhx.net/character/)及 [Bangumi 人物表](https://bgm.tv/subject/405212/characters)核對中日配音。生日、身高、血型參照 Bangumi 的 [X](https://bgm.tv/character/161131)、[奈斯](https://bgm.tv/character/161140)及[林凌](https://bgm.tv/character/174880)條目，生日僅列月日。X、奈斯的劇照來自 TVmaze 第 [24](https://www.tvmaze.com/episodes/3285973/to-be-hero-x-1x24-x)、[22](https://www.tvmaze.com/episodes/3285971/to-be-hero-x-1x22-the-last-smile) 集，林凌對應[動畫官網第 1 集](https://tbhx.net/story/?id=1)第 5 張。© bilibili/BeDream, Aniplex。圖片不適用專案授權，官網註明禁止未經授權使用，未核實公開使用及再散布許可。正式公開前須確認授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| X | /avatars/herox-x.jpg | [第 24 集](https://static.tvmaze.com/uploads/images/original_untouched/644/1611100.jpg) |
| 奈斯 | /avatars/herox-nice.jpg | [第 22 集](https://static.tvmaze.com/uploads/images/original_untouched/585/1463740.jpg) |
| 林凌 | /avatars/herox-lin.jpg | [第 1 集・第 5 張](https://tbhx.net/story/SYS/CONTENTS/story_4001_photo_1743576582053456363) |

## 《凸變英雄X》魂電、幸運青、女王角色頭像

李豪凌原作。[動畫官網人物表](https://tbhx.net/character/)與 [Bangumi 配音](https://bgm.tv/subject/405212/characters)。生日、身高、血型參考 [楊澄](https://bgm.tv/character/161139)、[青](https://bgm.tv/character/161137)、[劉宇唯](https://bgm.tv/character/161132)。魂電採楊澄的版本，中文配音依角色表合列楊凱祺與錢琛，分工待核實。劇照依 TVmaze 第 [6](https://www.tvmaze.com/episodes/3198319/to-be-hero-x-1x06-two-e-souls)、[8](https://www.tvmaze.com/episodes/3198321/to-be-hero-x-1x08-the-cyan-girl) 集及 TheTVDB [第 12 集](https://thetvdb.com/series/to-be-hero-x/episodes/11055685)。© bilibili/BeDream, Aniplex。未核實圖片公開再散布權利，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 魂電 | /avatars/herox-soul.jpg | [第 6 集・楊澄](https://static.tvmaze.com/uploads/images/original_untouched/568/1420381.jpg) |
| 幸運青 | /avatars/herox-cyan.jpg | [第 8 集・青](https://static.tvmaze.com/uploads/images/original_untouched/570/1426098.jpg) |
| 女王 | /avatars/herox-queen.jpg | [第 12 集・女王](https://artworks.thetvdb.com/banners/v4/episode/11055685/screencap/6856d38a868eb.jpg) |

## 《凸變英雄X》默殺、羅莉、阿虎、梁龍角色頭像

李豪凌原作。[動畫官網人物表](https://tbhx.net/character/)與 [Bangumi 中文配音](https://bgm.tv/subject/405212/characters)。資料參考 [默殺](https://bgm.tv/character/161134)、[羅莉](https://bgm.tv/character/161136)、[阿虎](https://bgm.tv/character/161138)、[梁龍](https://bgm.tv/character/161133)。分集依 TVmaze [第 13 集](https://www.tvmaze.com/episodes/3285962/to-be-hero-x-1x13-tough-girl)、TheTVDB 第 [15](https://thetvdb.com/series/to-be-hero-x/episodes/11069544)、[22](https://thetvdb.com/series/to-be-hero-x/episodes/11069551) 集與[官網分集](https://tbhx.net/story/)第 23 集。© bilibili/BeDream, Aniplex。官網註明禁止未經授權使用。未核實公開再散布許可，圖片不適用專案授權，未部署。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 默殺 | /avatars/herox-blade.jpg | [第 15 集・王一](https://artworks.thetvdb.com/banners/v4/episode/11069544/screencap/687127e6aa343.jpg) |
| 羅莉 | /avatars/herox-loli.jpg | [第 13 集・羅莉](https://static.tvmaze.com/uploads/images/original_untouched/576/1440737.jpg) |
| 阿虎 | /avatars/herox-ahu.jpg | [第 23 集・第 1 張](https://tbhx.net/story/SYS/CONTENTS/story_4164_photo_1756791940446580574) |
| 梁龍 | /avatars/herox-dragon.jpg | [第 22 集・梁龍](https://artworks.thetvdb.com/banners/v4/episode/11069551/screencap/68b3b620767c8.jpg) |

## 《非人哉》九月、敖烈、哪吒角色頭像

一汪空氣原作。人物與中文配音依 [Bangumi](https://bgm.tv/subject/233593/characters)、[九月資料](https://bgm.tv/character/62361)與[非人哉人物表](https://zh.moegirl.org.cn/非人哉)，日本播出版依[動畫新聞](https://www.animatetimes.com/news/details.php?id=1687156581)及[配音表](https://ja.wikipedia.org/wiki/フェ～レンザイ_-神さまの日常-)。分集及截圖來自中國アニメブログ ちゃにめ！的[第一集](https://chanime.net/feirenzai-episode1)與[第二、三集](https://chanime.net/feirenzai-episode2)介紹。原動畫由分子互動、企鵝影視等出品，著作權歸原權利人，未核實公開再散布許可，圖片不適用專案授權。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 九月 | /avatars/feiren-jiuyue.jpg | [第 1 集・九月](https://chanime.net/wp-content/uploads/2018/03/feirenzai108.jpg) |
| 敖烈 | /avatars/feiren-aolie.jpg | [第 3 集・敖烈](https://chanime.net/wp-content/uploads/2018/05/feiren006.jpg) |
| 哪吒 | /avatars/feiren-nezha.jpg | [第 3 集・哪吒](https://chanime.net/wp-content/uploads/2018/05/feiren005.jpg) |

## 《非人哉》哮天、十一月角色頭像

一汪空氣原作。角色資料及暫用桌布參考萌娘百科[哮天](https://zh.moegirl.org.cn/非人哉:哮天)與[十一月](https://zh.moegirl.org.cn/非人哉:十一月)。中文及日語配音另查[原作及動畫人物表](https://zh.wikipedia.org/wiki/非人哉)、[播出版資料](https://www.animatetimes.com/news/details.php?id=1687156581)與[日語版名單](https://ja.wikipedia.org/wiki/フェ～レンザイ_-神さまの日常-)。這兩張是人物桌布，仍待補動畫截圖。圖片權利歸原權利人，未核實公開再散布許可，圖片不適用專案授權。

| 角色 | 檔案 | 角色桌布來源 |
|---|---|---|
| 哮天 | /avatars/feiren-xiaotian.jpg | [哮天角色桌布（動畫截圖待核對）](https://storage.moegirl.org.cn/moegirl/commons/1/13/%E5%93%AE%E5%A4%A9%E5%A3%81%E7%BA%B8.jpg) |
| 十一月 | /avatars/feiren-shiyi.jpg | [十一月角色桌布（動畫截圖待核對）](https://storage.moegirl.org.cn/moegirl/commons/c/cc/%E5%8D%81%E4%B8%80%E6%9C%88%E5%A3%81%E7%BA%B8.jpg) |

## 《萬聖街》尼尼、林恩、艾勒角色頭像

零子還有鈔原作。[日本播出版官網與配音](https://banseigai.com/)及[中文配音表](https://zh.moegirl.org.cn/万圣街)。生日與身高參考 [尼爾](https://bgm.tv/character/119456)、[林恩](https://bgm.tv/character/119458)、[艾勒](https://bgm.tv/character/119457)。尼爾年齡依[官網人物介紹](https://banseigai.com/character/)，清單沿用尼尼並收錄包泥泥和尼爾別名。截圖來自 TheTVDB [第一季第 1 集](https://thetvdb.com/series/all-saints-street/episodes/7687159)、日本播出版[第 6 集 EP33](https://banseigai.com/story/?id=6)、[第 3 集 EP17](https://banseigai.com/story/?id=3)。© FENZ, Inc. / Tencent / TIANWEN KADOKAWA。官網註明禁止未經授權使用，未核實公開再散布許可，圖片不適用專案授權，未部署。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 尼尼 | /avatars/wansheng-neil.jpg | [TheTVDB 第一季第 1 集・尼爾](https://artworks.thetvdb.com/banners/v4/episode/7687159/screencap/637def1f83cb4.jpg) |
| 林恩 | /avatars/wansheng-lynn.jpg | [日本播出版第 6 集・EP33](https://banseigai.com/assets/img/story/No06-ep33.jpg) |
| 艾勒 | /avatars/wansheng-ira.jpg | [日本播出版第 3 集・EP17](https://banseigai.com/assets/img/story/No03-ep17.jpg) |

## 《萬聖街》莉莉、大毛、阿布角色頭像

零子還有鈔原作。生日、身高參考 [林莉莉](https://bgm.tv/character/119461)、[大毛](https://bgm.tv/character/119460)、[阿布](https://bgm.tv/character/119459)。[中文配音表](https://zh.moegirl.org.cn/万圣街)、[涅槃](https://bgm.tv/person/49057)與[日本播出版官網](https://banseigai.com/character/)。阿布中文配音資料有出入，留待核對分集片尾。劇照取自[第 2 集](https://banseigai.com/story/?id=2)和[第 6 集](https://banseigai.com/story/?id=6)。© FENZ, Inc. / Tencent / TIANWEN KADOKAWA。官網註明禁止未經授權使用，未核實公開再散布許可，圖片不適用專案授權，未部署。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 莉莉 | /avatars/wansheng-lily.jpg | [日本播出版第 2 集・EP10](https://banseigai.com/assets/img/story/No02-ep10.jpg) |
| 大毛 | /avatars/wansheng-damao.jpg | [日本播出版第 2 集・第 1 張](https://banseigai.com/story/SYS/CONTENTS/story_2416_photo_166790562121356243) |
| 阿布 | /avatars/wansheng-abu.jpg | [日本播出版第 6 集・EP32](https://banseigai.com/assets/img/story/No06-ep32.jpg) |

## 《有獸焉》天祿、辟邪、四不像、兔爺角色頭像

靴下貓腰子原作，非人哉工作室製作。[嗶哩嗶哩《有獸焉》](https://www.bilibili.com/bangumi/play/ss39947)與[分集資料](https://api.bilibili.com/pgc/view/web/season?season_id=39947)列出原作、動畫配音與封面。另參考[角色資料與有聲漫畫配音差異](https://zh.moegirl.org.cn/有兽焉)。天祿、辟邪、四不像、兔爺分別採用[第 2 話](https://www.bilibili.com/bangumi/play/ep742223)、[第 25 話](https://www.bilibili.com/bangumi/play/ep818670)、[第 72 話](https://www.bilibili.com/bangumi/play/ep4407945)、[第 13 話](https://www.bilibili.com/bangumi/play/ep755553)的公開封面。分集原圖帶有作品標題，未確認是否與正片畫格完全一致。圖像權利歸原權利人，不適用專案授權，公開再散布許可待核實。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 天祿 | /avatars/youshou-tianlu.jpg | [第 2 話《四不像下凡》・動畫分集封面](https://i0.hdslb.com/bfs/archive/daad124f2d497c8224a93a89c1667a54928a214a.jpg) |
| 辟邪 | /avatars/youshou-bixie.jpg | [第 25 話《辟邪登場》・動畫分集封面](https://i0.hdslb.com/bfs/archive/32fba50c68df553caebd8fb06e621e5fdfb65060.jpg) |
| 四不像 | /avatars/youshou-sibuxiang.jpg | [第 72 話《貔貅心鎖》・動畫分集封面](https://i0.hdslb.com/bfs/archive/39a35b648fe7bfb8c636af634170b84af5b42166.jpg) |
| 兔爺 | /avatars/youshou-tuye.jpg | [第 13 話《洞中的秘密》・動畫分集封面](https://i0.hdslb.com/bfs/archive/813ba132d277cdf3dcf1acbc4b7687cedf3bdcd8.jpg) |

## 《百妖譜》桃夭、磨牙、柳公子角色頭像

裟欏雙樹原作。[B8station《百妖譜 第３期京師篇》官網](https://b8station.tv/hyakuyoufu/)、[人物與日語配音](https://b8station.tv/hyakuyoufu/3assets/js/characters.js)、[劇情與劇照清單](https://b8station.tv/hyakuyoufu/3assets/js/story.js)，另參考[中配動畫與廣播劇名單](https://zh.moegirl.org.cn/百妖谱)。© bilibili。劇照保留原始 WebP，權利歸原權利人，圖片不適用專案授權，公開再散布許可未核實。

| 角色 | 檔案 | 動畫劇照原圖 |
|---|---|---|
| 桃夭 | /avatars/baiyao-taoyao.webp | [《京師篇》第 2 話〈拈花（下）〉第 2 張](https://b8station.tv/hyakuyoufu/3assets/images/story/story2_2.webp) |
| 磨牙 | /avatars/baiyao-moya.webp | [《京師篇》第 1 話〈拈花（上）〉第 2 張](https://b8station.tv/hyakuyoufu/3assets/images/story/story1_2.webp) |
| 柳公子 | /avatars/baiyao-liu.webp | [《京師篇》第 9 話〈龍雀（上）〉第 3 張](https://b8station.tv/hyakuyoufu/3assets/images/story/story9_3.webp) |

## 《大理寺日誌》李餅、陳拾、丘神紀、崔倍、阿里巴巴角色頭像

R·C 原作，好傳動畫製作。[嗶哩嗶哩第一季](https://www.bilibili.com/bangumi/play/ss32321)的[動畫配音及片段清單](https://api.bilibili.com/pgc/view/web/season?season_id=32321)，另對照[人物資料](https://zh.moegirl.org.cn/大理寺日志)與 [Bangumi 動畫人物造型](https://bgm.tv/subject/183957/characters)。姓名依動畫署名「丘神紀」，另收「邱神紀」為搜尋別名。

「高能速刷」片段原圖分別來自[李餅](https://www.bilibili.com/bangumi/play/ep744942)、[陳拾](https://www.bilibili.com/bangumi/play/ep744958)、[丘神紀](https://www.bilibili.com/bangumi/play/ep744898)、[崔倍](https://www.bilibili.com/bangumi/play/ep744947)、[阿里巴巴](https://www.bilibili.com/bangumi/play/ep744956)。保留原始 PNG，丘神紀含節目標題，待取得無字劇照。圖片權利歸原權利人，圖片不適用專案授權，公開再散布許可未核實。

| 角色 | 檔案 | 動畫片段原圖 |
|---|---|---|
| 李餅 | /avatars/dali-libing.png | [B 站動畫片段〈猫爷〉](https://i0.hdslb.com/bfs/archive/1fafb5c7af3b249daf020af5d7458755798ac61e.png) |
| 陳拾 | /avatars/dali-chenshi.png | [B 站動畫片段〈告诉我〉](https://i0.hdslb.com/bfs/archive/039aabd79651c21cf2b204619ed30ac8b9344236.png) |
| 丘神紀 | /avatars/dali-qiushenji.png | [B 站動畫片段〈丘神纪将军〉](https://i0.hdslb.com/bfs/archive/0f5181ffba01162fc8497de7a322f47469fd95be.png) |
| 崔倍 | /avatars/dali-cuibei.png | [B 站動畫片段〈在我身边都不会有好下场〉](https://i0.hdslb.com/bfs/archive/b1bccd730beb5c7cbb65a771b0adbdad000ee106.png) |
| 阿里巴巴 | /avatars/dali-alibaba.png | [B 站動畫片段〈等一下〉](https://i0.hdslb.com/bfs/archive/80655af300137460c64374049d93f866e5f70abf.png) |

## 《少年歌行》蕭瑟、雷無桀、無心、司空千落、唐蓮角色頭像

周木楠原作，中影年年製作。參照[動畫第一季](https://www.bilibili.com/bangumi/media/md101852)、[分集及片段](https://api.bilibili.com/pgc/view/web/season?season_id=24608)、[角色及配音](https://api.bgm.tv/v0/subjects/240738/characters)、[動畫版聲優表](https://zh.moegirl.org.cn/少年歌行)。

四張 PNG 來自「高能速刷」片段[〈初入江湖〉](https://www.bilibili.com/bangumi/play/ep718547)、[〈不要打开棺材〉](https://www.bilibili.com/bangumi/play/ep718558)、[〈破棺而出〉](https://www.bilibili.com/bangumi/play/ep718560)、[〈生死之局〉](https://www.bilibili.com/bangumi/play/ep718557)。司空千落使用[第 23 集](https://www.bilibili.com/bangumi/play/ep270860)的 JPG，含節目標題，待補無字劇照。五張均保留原圖，顯示位置由 CSS 調整。圖片權利歸原權利人，圖片不適用專案授權，公開再散布許可未核實。

| 角色 | 檔案 | 動畫原圖 |
|---|---|---|
| 蕭瑟 | /avatars/sngx-xiaose.png | [B 站動畫片段〈初入江湖〉](https://i0.hdslb.com/bfs/archive/cb2c637b8305359cf8360124e525218935390ba4.png) |
| 雷無桀 | /avatars/sngx-lei.png | [B 站動畫片段〈不要打开棺材〉](https://i0.hdslb.com/bfs/archive/199cdd7a1d5fd58950dc567abc8e03fde1293ea5.png) |
| 無心 | /avatars/sngx-wuxin.png | [B 站動畫片段〈破棺而出〉](https://i0.hdslb.com/bfs/archive/7ddbbcbc4191998db291815cffc1b3917b3e7635.png) |
| 司空千落 | /avatars/sngx-qianluo.jpg | [B 站動畫第一季第 23 集](https://i0.hdslb.com/bfs/archive/6588e41bdf499acaaab2308931a3ed48024483cc.jpg) |
| 唐蓮 | /avatars/sngx-tanglian.png | [B 站動畫片段〈生死之局〉](https://i0.hdslb.com/bfs/archive/0920dd6d7cdd4e11af2716de76fb153a52c238d7.png) |

## 《靈契》楊敬華、端木熙角色頭像

瓶子原作，繪夢動畫製作。[第一季動畫資料](https://bgm.tv/subject/175460)、[楊敬華](https://bgm.tv/character/49318)、[端木熙](https://bgm.tv/character/49325)、[動畫角色與中日配音](https://zh.moegirl.org.cn/灵契)、[日語版人物資料](https://ja.wikipedia.org/wiki/スピリットパクト)。兩個版本的家主繼任年齡記載有差異，未填入設定。頭像選用 [TheTVDB 分集頁](https://thetvdb.com/series/spiritpact/allseasons/official)的第二季第 11 集及第 10 集截圖。檔案保留原始 JPG 和角落字樣，以 CSS 對準人臉。圖片權利歸原權利人，不適用專案授權，公開再散布許可未核實。

| 角色 | 檔案 | 分集截圖 |
|---|---|---|
| 楊敬華 | /avatars/lingqi-jinghua.jpg | [TheTVDB 收錄第二季第 11 集截圖](https://artworks.thetvdb.com/banners/episodes/321503/6605750.jpg) |
| 端木熙 | /avatars/lingqi-duanmu.jpg | [TheTVDB 收錄第二季第 10 集截圖](https://artworks.thetvdb.com/banners/episodes/321503/6584139.jpg) |

## 《天寶伏妖錄》孔鴻俊、李景瓏、莫日根、陸許、裘永思角色頭像

非天夜翔原作，玄機科技製作。參考嗶哩嗶哩[第一季](https://www.bilibili.com/bangumi/media/md4314842)、[第二季](https://www.bilibili.com/bangumi/media/md28230721)簡介、[配音與分集](https://api.bilibili.com/pgc/view/web/season?season_id=26232)、[第二季人物資料](https://api.bgm.tv/v0/subjects/320217/characters)、[動畫配音表](https://zh.moegirl.org.cn/天宝伏妖录)和[動畫人物造型](https://bgm.tv/subject/269552/characters)。另核對角色介紹[〈曜金宮少主〉](https://www.bilibili.com/bangumi/play/ep330829)、[〈驅魔司長史〉](https://www.bilibili.com/bangumi/play/ep330967)、[〈白晝的守護者〉](https://www.bilibili.com/bangumi/play/ep330267)、[〈風度翩翩佳公子〉](https://www.bilibili.com/bangumi/play/ep329963)。

五張 JPG 分別來自[孔鴻俊](https://www.bilibili.com/bangumi/play/ep402560)、[李景瓏](https://www.bilibili.com/bangumi/play/ep413507)、[莫日根](https://www.bilibili.com/bangumi/play/ep334055)、[陸許](https://www.bilibili.com/bangumi/play/ep409998)、[裘永思](https://www.bilibili.com/bangumi/play/ep334331)所在集數的分集封面。保留片名及原圖，以 CSS 對準人臉。圖片權利歸原權利人，不適用專案授權，公開再散布許可未核實。

| 角色 | 檔案 | 分集封面 |
|---|---|---|
| 孔鴻俊 | /avatars/tianbao-hongjun.jpg | [B 站動畫第二季第 4 集](https://i0.hdslb.com/bfs/archive/19177e8bbdfaedcbab1ed0f6915f22532f7090a1.jpg) |
| 李景瓏 | /avatars/tianbao-jinglong.jpg | [B 站動畫第二季第 12 集](https://i0.hdslb.com/bfs/archive/ba5b7ea3f45f63d6ae5d976f67eb045435566a0d.jpg) |
| 莫日根 | /avatars/tianbao-morigen.jpg | [B 站動畫第一季第 7 集](https://i0.hdslb.com/bfs/archive/51fee378f195aaa993ba335a79959b21263363c3.jpg) |
| 陸許 | /avatars/tianbao-luxu.jpg | [B 站動畫第二季第 10 集](https://i0.hdslb.com/bfs/archive/a6678503ec51d8afe373a25c6a9fb9817a61699f.jpg) |
| 裘永思 | /avatars/tianbao-yongsi.jpg | [B 站動畫第一季第 8 集](https://i0.hdslb.com/bfs/archive/838ef78f9713ed003c1ea7d58eef7c4ec4124c92.jpg) |

## 《定海浮生錄》陳星與項述角色頭像

非天夜翔原作，福煦影視製作。[動畫作品頁](https://www.bilibili.com/bangumi/media/md28230728)與[片目及中文配音](https://api.bilibili.com/pgc/view/web/season?season_id=35206)、[動畫人物造型](https://bgm.tv/subject/305670/characters)、[原作與改編資料](https://zh.moegirl.org.cn/定海浮生录)。分集畫面選自[第 6 集](https://www.bilibili.com/bangumi/play/ep415544)和[第 10 集](https://www.bilibili.com/bangumi/play/ep433632)，另有[陳星](https://www.bilibili.com/bangumi/play/ep408268)、[項述](https://www.bilibili.com/bangumi/play/ep408269)的角色介紹。兩份 JPG 保留原圖及片名，使用 CSS 指定顯示位置。圖片權利歸原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 分集封面 |
|---|---|---|
| 陳星 | /avatars/dinghai-chenxing.jpg | [B 站動畫第 6 集](https://i0.hdslb.com/bfs/archive/5526461e967d6a5b165340970a74d0eddd4e753c.jpg) |
| 項述 | /avatars/dinghai-xiangshu.jpg | [B 站動畫第 10 集](https://i0.hdslb.com/bfs/archive/bfc1715db1448bcd3a9cda5a0a6b46342dea389e.jpg) |

## 《烈火澆愁》宣璣與盛靈淵角色頭像

priest 原作，聲影動漫製作。[動畫作品頁](https://www.bilibili.com/bangumi/media/md28230730)、[分集與中文配音](https://api.bilibili.com/pgc/view/web/season?season_id=35208)、[中日配音和造型對照](https://api.bgm.tv/v0/subjects/320237/characters)、[動畫版人物資料](https://zh.moegirl.org.cn/烈火浇愁)。頭像取自[第 8 集](https://www.bilibili.com/bangumi/play/ep429379)與[第 5 集](https://www.bilibili.com/bangumi/play/ep426551)的分集封面，另附[宣璣](https://www.bilibili.com/bangumi/play/ep423377)、[盛靈淵](https://www.bilibili.com/bangumi/play/ep423378)的角色介紹。保留原始 JPG 及片名，顯示位置由 CSS 調整。圖片權利歸原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 分集封面 |
|---|---|---|
| 宣璣 | /avatars/liehuo-xuanji.jpg | [B 站動畫第 8 集](https://i0.hdslb.com/bfs/archive/0e1807ef1f68ea33aa1b5785244541e2dce04d7e.jpg) |
| 盛靈淵 | /avatars/liehuo-lingyuan.jpg | [B 站動畫第 5 集](https://i0.hdslb.com/bfs/archive/0532f292888e8ba06f9388b59e1bba47285ebab3.jpg) |

## 《眷思量》第一季角色與頭像

趙禹晴執導，企鵝影視、炎央文化聯合出品。參考 [WeTV 片目](https://wetv.vip/zh-tw/play/45mhx3xzjqnd03u)、[新華網的第一季作品介紹](https://www.xinhuanet.com/ent/20210730/b79a0c85ffc549a49d5dcc89f5fa830d/c.html)、[導演訪談](https://www.sohu.com/a/475557476_114941)、[角色關係與場景分析](https://www.sohu.com/a/488486987_162758)、[角色和演員對照](https://api.bgm.tv/v0/subjects/286339/characters)及[第一季配音表](https://zh.moegirl.org.cn/眷思量)。四篇潮市小記、市集、紙魚及對話均屬二創。不同資料提及的成長階段、年幼配音與事件發生時的年歲不等於本卡時間點的歲數。

動畫畫面依序來自 WeTV [第 6 集](https://wetv.vip/zh-tw/play/45mhx3xzjqnd03u/q00391exwnw)、[第 7 集](https://wetv.vip/zh-tw/play/45mhx3xzjqnd03u/c0039vta42i)、[第 12 集](https://wetv.vip/zh-tw/play/45mhx3xzjqnd03u/f00409qsww4)、[第 14 集](https://wetv.vip/zh-tw/play/45mhx3xzjqnd03u/b0040vmifbe)的分集縮圖，保留 1280 × 720 原始 JPEG，CSS 設定顯示位置。圖片權利歸原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 動畫畫面 |
|---|---|---|
| 鏡玄 | /avatars/juan-jingxuan.jpg | [WeTV 第一季第 6 集](https://newpic.wetvinfo.com/vpic_cover/q00391exwnw/q00391exwnw_hz.jpg/1280) |
| 屠麗 | /avatars/juan-tuli.jpg | [WeTV 第一季第 7 集](https://newpic.wetvinfo.com/vpic_cover/c0039vta42i/c0039vta42i_hz.jpg/1280) |
| 奉眠 | /avatars/juan-fengmian.jpg | [WeTV 第一季第 12 集](https://newpic.wetvinfo.com/vpic_cover/f00409qsww4/f00409qsww4_hz.jpg/1280) |
| 須靈犀 | /avatars/juan-lingxi.jpg | [WeTV 第一季第 14 集](https://newpic.wetvinfo.com/vpic_cover/b0040vmifbe/b0040vmifbe_hz.jpg/1280) |

## 角色年齡與篇章核對（2026-12-15）

數字沿用各卡採用的篇章。下列公開人物條目屬二手資料。學年、年齡推算、角色外貌及不同版本資料只供圖鑑閱讀，不寫入當前年齡欄。

| 作品 | 核對依據與本卡範圍 |
|---|---|
| Happy Sugar Life | [日文人物資料](https://ja.wikipedia.org/wiki/ハッピーシュガーライフ)與[中文人物資料](https://zh.wikipedia.org/wiki/Happy_Sugar_Life)均列神戶鹽 8 歲。松坂砂糖只採高中生身分。 |
| 死亡筆記 | [日本電視台劇情介紹](https://www.ntv.co.jp/deathnote/static/story.html)與[角色出生年月及第一部時序](https://ja.wikipedia.org/wiki/DEATH_NOTEの登場人物)。第 15 話為第二奇樂事件期間，依動畫版 2007 年春夏推算，夜神月生於 1989 年 2 月 28 日，已滿 18 歲。L 生於 1982 年 10 月 31 日，仍為 24 歲。彌海砂生於 1987 年 12 月 25 日，仍為 19 歲。 |
| 元氣少女緣結神 | [主要人物與過去篇](https://ja.wikipedia.org/wiki/神様はじめました)提到桃園奈奈生的高二學年及巴衛五百多年前的經歷。後者是已知時間跨度。 |
| 殺戮的天使 | [札克的人物記載](https://ja.wikipedia.org/wiki/殺戮の天使)只支持約數，人物履歷也未能證實精確年齡。 |
| 天官賜福 | [人物及時間跨度](https://ja.wikipedia.org/wiki/天官賜福)區分謝憐初次與第三次飛升，以及花城以三郎樣貌現身的外觀。 |
| 一人之下 | [馮寶寶的人物記載](https://zh.wikipedia.org/wiki/一人之下)只採外貌年齡。 |
| 百妖譜 | [日文條目所列小說人物描述](https://ja.wikipedia.org/wiki/百妖譜)提供桃夭與磨牙的大致年齡，尚未核實動畫京師篇的確切歲數。 |
| 靈契 | [第一季資料與人物](https://ja.wikipedia.org/wiki/スピリットパクト)及本專案[原設定集](docs/characters-lingqi.md)區分楊敬華生前歲數和影靈外貌。 |

## 《霧山五行》聞人翊懸、申屠子夜、容成墨熙

林魂執導。參考 [B 站動畫專題](https://www.bilibili.com/blackboard/topic/activity-dJPkR9d8v.html)、[正片](https://www.bilibili.com/bangumi/play/ss33323)、[片目、劇情及演員表](https://api.bilibili.com/pgc/view/web/season?season_id=33323)與 Bangumi 人物條目[聞人翊懸](https://bgm.tv/character/81275)、[申屠子夜](https://bgm.tv/character/81276)、[容成墨熙](https://bgm.tv/character/81286)。容成墨熙 28 歲與染布喜好取自上述人物條目，尚未另獲動畫製作方核實。其餘兩人的本篇歲數待核對。山驛、寄物簿、鞋攤與角色對話均為二創。

頭像依次取自 B 站「五行看點」的[聞人翊懸片段](https://www.bilibili.com/bangumi/play/ep755497)、[申屠子夜片段](https://www.bilibili.com/bangumi/play/ep765656)、[容成墨熙片段](https://www.bilibili.com/bangumi/play/ep765206)。保留原始 PNG 和片名，透過 CSS 調整顯示位置。圖片權利歸原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 動畫片段畫面 |
|---|---|---|
| 聞人翊懸 | /avatars/wushan-yixuan.png | [B 站「五行看點」混戰！一觸即發](https://i0.hdslb.com/bfs/archive/2fc8feac7828ea71072b1cd14de6dae2ed6898c1.png) |
| 申屠子夜 | /avatars/wushan-ziye.png | [B 站「五行看點」又帥又能打的古風美男](https://i0.hdslb.com/bfs/archive/5db89f3fb1c74674ed5263732e6d0c994cd314e6.png) |
| 容成墨熙 | /avatars/wushan-moxi.png | [B 站「五行看點」五行齊出鎮壓結界](https://i0.hdslb.com/bfs/archive/dc12ed2cc47cecbbc317f59ecb8bee30aec818c0.png) |

## 《靈籠》馬克、冉冰、白月魁

藝畫開天製作。時間與配音參考 B 站[第一季](https://www.bilibili.com/bangumi/play/ss22088)的[片目及演員表](https://api.bilibili.com/pgc/view/web/season?season_id=22088)、[第二季](https://www.bilibili.com/bangumi/play/ss46585)的[片目及演員表](https://api.bilibili.com/pgc/view/web/season?season_id=46585)。人物履歷、身高和白月魁經歷的時代另參考[作品人物表](https://zh.wikipedia.org/wiki/灵笼)、Bangumi [馬克](https://bgm.tv/character/112773)、[冉冰](https://bgm.tv/character/112774)、[白月魁](https://bgm.tv/character/112775)。三人的本篇歲數均未核實。角色對話是二創。

頭像依次取自 B 站第一季高能速看[馬克](https://www.bilibili.com/bangumi/play/ep742950)、[冉冰](https://www.bilibili.com/bangumi/play/ep742939)與第二季[第 9 集](https://www.bilibili.com/bangumi/play/ep1726637)的動畫畫面。保留原始 PNG 和文字，透過 CSS 調整顯示位置。圖片權利歸原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 動畫畫面 |
|---|---|---|
| 馬克 | /avatars/linglong-marc.png | [B 站第一季高能速看「拜託，這才是我心中英雄的樣子！」](https://i0.hdslb.com/bfs/archive/e1f0c1faa4703e612972099160b6b7263483c723.png) |
| 冉冰 | /avatars/linglong-ranbing.png | [B 站第一季高能速看「向著未知的夜空出發」](https://i0.hdslb.com/bfs/archive/e0e63b213641fc5d0aff297b5328db29a603cdf2.png) |
| 白月魁 | /avatars/linglong-bai.png | [B 站第二季第 9 集「影燼殘灰」](https://i0.hdslb.com/bfs/archive/a229f5f7467a85e5953213c4aca6667aca25bde9.png) |

## 按故事時期核對年齡（第二百三十三批）

本批只把能對應卡片時間點的確切年齡填入歲數欄。人物條目屬二手資料，以下另記該時期以外的歲數、約數與就學情況，僅供閱讀，不推定當前年齡。

| 作品 | 來源及時間點 |
|---|---|
| 羅小黑戰記 | [第一部電影人物資料及註 26、28](https://ja.wikipedia.org/wiki/羅小黒戦記_ぼくが選ぶ未来)轉引電影官方微博，無限為 437 歲，風息約兩百多歲。[中文人物條目](https://zh.wikipedia.org/wiki/罗小黑战记)列小黑在首部電影與網路版相差四年，無限的 441 歲屬另一時期。 |
| 進擊的巨人 | [里維的人物介紹及註 31](https://ja.wikipedia.org/wiki/進撃の巨人の登場人物)載明超過 30 歲。本卡採 850 年。 |
| 咒術迴戰 | [兩面宿儺](https://zh.wikipedia.org/wiki/咒術迴戰角色列表)的千年前活動記載只表示年代。 |
| 鏈鋸人 | [第一部及學園篇人物](https://ja.wikipedia.org/wiki/チェンソーマン)記載岸邊五十多歲、吉田為高中生及三鷹朝的就讀學校。 |
| 彈丸論破系列 | [絕望篇人物](https://www.nbcuni.co.jp/anime/danganronpa3/character/index.html)與 [V3 人物](https://www.danganronpa.com/v3/character/)依設定集分辨學期與在學階段，沒有以班別換算歲數。 |
| 魔道祖師 | [人物時間線](https://ja.wikipedia.org/wiki/魔道祖師)記載魏無羨 15 歲求學及曉星塵 17 歲下山。兩張卡都晚於這些事件。 |
| 一人之下 | [張楚嵐](https://ja.wikipedia.org/wiki/一人之下)採大學生階段。 |
| 刺客伍六七 | [青鳳人物記載](https://zh.wikipedia.org/wiki/刺客伍六七)列 21 歲加入暗影刺客。 |
| 狐妖小紅娘 | [東方月初的故事時序](https://zh.wikipedia.org/wiki/狐妖小红娘)列 20 歲離開塗山，本卡再晚一些。 |
| 少年歌行 | [雷無桀](https://bgm.tv/character/112038)人物欄列 17 歲，未標對應時期。[無心](https://bgm.tv/character/116730)成為質子時 5 歲，依[第一季末十二年之約](docs/characters-sngx.md)推算約 17 歲，生日與事件月份未核實。 |
| 天寶伏妖錄 | [李景瓏](https://bgm.tv/character/78105)的 16 歲指父親過世當年。 |
| 眷思量 | [須靈犀](https://zh.moegirl.org.cn/眷思量)的 17 歲指已掌握多門才藝的時期。 |

## 彈丸論破系列｜現行遊戲版

第一代四人與第二代三人參考 Spike Chunsoft《彈丸論破 1・2 Reload》[第一代人物](https://www.danganronpa.com/reload/character/dangan01.html)、[第二代人物](https://www.danganronpa.com/reload/character/dangan02.html)。第三組參考《新彈丸論破 V3》[赤松楓](https://www.danganronpa.com/v3/sp/character/character01.html)、[王馬小吉](https://www.danganronpa.com/v3/sp/character/character02.html)、[最原終一](https://www.danganronpa.com/v3/sp/character/character09.html)。生日、身高、血型、日語配音和遊戲進度另對照日文遊戲人物資料的[第一代](https://ja.wikipedia.org/wiki/ダンガンロンパ_希望の学園と絶望の高校生)、[第二代](https://ja.wikipedia.org/wiki/スーパーダンガンロンパ2_さよなら絶望学園)及 [V3](https://ja.wikipedia.org/wiki/ニューダンガンロンパV3_みんなのコロシアイ新学期)。缺少可核實的出生年份或實際歲數，不把學年直接換成年齡。七海千秋依遊戲中的人工智慧觀察者撰寫。

十張圖來自遊戲官網角色介紹，保留來源文字、標誌及原始檔，僅調整網頁取景。圖片權利歸 Spike Chunsoft 等原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。先前動畫頭像與出處保留供舊卡相容。

| 角色 | 檔案 | 遊戲人物頁原圖 |
|---|---|---|
| 苗木誠 | /avatars/dr-makoto-right.png | [1・2 Reload 第一代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/01/img_chara01_01.png) |
| 霧切響子 | /avatars/dr-kyoko-right.png | [1・2 Reload 第一代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/01/img_chara01_04.png) |
| 江之島盾子 | /avatars/dr-junko-right.png | [1・2 Reload 第一代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/01/img_chara01_14.png) |
| 十神白夜 | /avatars/dr-byakuya-right.png | [1・2 Reload 第一代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/01/img_chara01_05.png) |
| 狛枝凪斗 | /avatars/dr-nagito-right.png | [1・2 Reload 第二代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/02/img_chara02_02.png) |
| 日向創 | /avatars/dr-hajime-right.png | [1・2 Reload 第二代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/02/img_chara02_01.png) |
| 七海千秋 | /avatars/dr-chiaki-right.png | [1・2 Reload 第二代人物介紹](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/reload/images/character/02/img_chara02_10.png) |
| 王馬小吉 | /avatars/dr-kokichi-left.jpg | [新彈丸論破 V3 人物頁](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/v3/sp/images/character/character03/main.jpg) |
| 最原終一 | /avatars/dr-shuichi-left.jpg | [新彈丸論破 V3 人物頁](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/v3/sp/images/character/character09/main.jpg) |
| 赤松楓 | /avatars/dr-kaede-left.jpg | [新彈丸論破 V3 人物頁](https://titleimg.spike-chunsoft.co.jp/www.danganronpa.com/v3/sp/images/character/character01/main.jpg) |

## 女神異聞錄系列｜遊戲版

人物以 [P5R 角色介紹](https://p5r.jp/character/)、[P3 Reload](https://p3re.jp/) 及 [P4G](https://p-atlus.jp/p4g/) 的遊戲世界為範圍。三位主角均可由玩家命名，卡名依清單採用雨宮蓮、結城理與鳴上悠。聲優、生日、身高、血型與年齡另參考日文遊戲資料的[第三代](https://ja.wikipedia.org/wiki/ペルソナ3)、[第四代](https://ja.wikipedia.org/wiki/ペルソナ4)、[第五代](https://ja.wikipedia.org/wiki/ペルソナ5)，以及 Megami Tensei Wiki 的[雨宮蓮](https://megatenwiki.com/wiki/Ren_Amamiya)、[明智吾郎](https://megatenwiki.com/wiki/Goro_Akechi)、[坂本龍司](https://megatenwiki.com/wiki/Ryuji_Sakamoto)、[高卷杏](https://megatenwiki.com/wiki/Ann_Takamaki)、[喜多川祐介](https://megatenwiki.com/wiki/Yusuke_Kitagawa)、[佐倉雙葉](https://megatenwiki.com/wiki/Futaba_Sakura)、[望月綾時](https://megatenwiki.com/wiki/Ryoji_Mochizuki)及[鳴上悠](https://megatenwiki.com/wiki/Yu_Narukami)條目。P5R 採十一月初的進度，杏尚未過生日。依日本一般學年與生日推算的年齡只在人物說明標出，未填入確定歲數欄位。

五張頭像取自 ATLUS [P5S 社群圖示](https://p-ch.jp/news/4932/)，明智採 P5R 人物圖，結城理採 P3 Reload 宣傳圖，綾時採 Megami Tensei Wiki 收錄的 P3 遊戲立繪，鳴上悠採 [P4 Revival](https://p4re.jp/) 人物圖。保留原檔，僅以 CSS 調整取景。著作權歸 ATLUS、SEGA 等原權利人，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 遊戲圖源 |
|---|---|---|
| 雨宮蓮 | /avatars/persona-ren.png | [ATLUS《女神異聞錄 5 亂戰》官方社群圖示](https://p-ch.jp/wp-content/uploads/2019/12/P5S_icon_hero.png) |
| 明智吾郎 | /avatars/persona-akechi.png | [ATLUS《P5R》人物頁](https://p5r.jp/resources/img/character/akechi/costume1_9fefb2bee52a2f35faa8c9179dc805cc.png) |
| 坂本龍司 | /avatars/persona-ryuji.png | [ATLUS《女神異聞錄 5 亂戰》官方社群圖示](https://p-ch.jp/wp-content/uploads/2019/12/P5S_icon_ryuji.png) |
| 高卷杏 | /avatars/persona-ann.png | [ATLUS《女神異聞錄 5 亂戰》官方社群圖示](https://p-ch.jp/wp-content/uploads/2019/12/P5S_icon_anne.png) |
| 喜多川祐介 | /avatars/persona-yusuke.png | [ATLUS《女神異聞錄 5 亂戰》官方社群圖示](https://p-ch.jp/wp-content/uploads/2019/12/P5S_icon_yusuke.png) |
| 佐倉雙葉 | /avatars/persona-futaba.png | [ATLUS《女神異聞錄 5 亂戰》官方社群圖示](https://p-ch.jp/wp-content/uploads/2019/12/P5S_icon_futaba.png) |
| 結城理 | /avatars/persona-makoto.webp | [ATLUS《P3 Reload》人物頁](https://p3re.jp/resources/img/top/character1_badbd990dcbabe1f25c22de113f772a0.webp) |
| 望月綾時 | /avatars/persona-ryoji.png | [Megami Tensei Wiki 收錄《P3》遊戲人物圖](https://megatenwiki.com/images/thumb/5/50/P3_Ryoji_Mochizuki_Portrait_Graphic.png/238px-P3_Ryoji_Mochizuki_Portrait_Graphic.png) |
| 鳴上悠 | /avatars/persona-yu.png | [ATLUS《P4 Revival》人物圖](https://p4re.jp/resources/img/top/character_portrait_1.Blq3QBii.png) |

## 葬送的芙莉蓮｜電視動畫第一季

山田鐘人原作、阿部司作畫，電視動畫由 MADHOUSE 製作。參考動畫官方人物頁的[芙莉蓮](https://frieren-anime.jp/character/chara_group1/1-1/)、[費倫](https://frieren-anime.jp/character/chara_group1/1-5/)與[修塔爾克](https://frieren-anime.jp/character/chara_group1/1-6/)，依[第十七集](https://frieren-anime.jp/story/1st/ep17/)收尾時點撰寫。精靈年歲取官方人物頁的下限。兩位旅伴的生日情節見[第十二集](https://frieren-anime.jp/story/1st/ep12/)和[第十四集](https://frieren-anime.jp/story/1st/ep14/)，十八歲另對照 [Fern](https://en.wikipedia.org/wiki/Fern_(Frieren))、[Stark](https://en.wikipedia.org/wiki/Stark_(Frieren)) 和[第一季各集摘要](https://en.wikipedia.org/wiki/List_of_Frieren_episodes)，未補出生年月。北方驛站的委託、居民與對話為原創同人情境。

[欣梅爾](https://frieren-anime.jp/character/chara_group1/1-2/)採凱旋之時，[海塔](https://frieren-anime.jp/character/chara_group1/1-3/)採撫養費倫的晚年，[艾冉](https://frieren-anime.jp/character/chara_group1/1-4/)採與芙莉蓮一同找到手記時。另參考[人物列表中的勇者一行](https://zh.wikipedia.org/wiki/葬送的芙莉蓮角色列表)、[第一集](https://frieren-anime.jp/story/1st/ep01/)、[第二集](https://frieren-anime.jp/story/1st/ep02/)與[第四集](https://frieren-anime.jp/story/1st/ep04/)。欣梅爾的推算值與海塔的年齡範圍取自二手資料，艾冉僅標出相隔年月，均未寫入精確歲數欄位。

[尤蓓爾](https://frieren-anime.jp/character/chara_group1/1-14/)、[蘭特](https://frieren-anime.jp/character/chara_group1/1-16/)與[賽莉耶](https://frieren-anime.jp/character/chara_group1/1-24/)參照[第一季結尾](https://frieren-anime.jp/story/1st/ep28/)，[阿烏拉](https://frieren-anime.jp/character/chara_group2/2-2/)採[第九集](https://frieren-anime.jp/story/1st/ep09/)前後的早期認知。尤蓓爾與蘭特僅知大致人生階段，兩位長生者只列時間下限，另參照[第一季第十集](https://frieren-anime.jp/story/1st/ep10/)和[人物列表](https://zh.wikipedia.org/wiki/葬送的芙莉蓮角色列表)。

圖片保留[動畫官網各集劇照](https://frieren-anime.jp/story/1st)原檔，頁面取景僅透過樣式調整。圖片權利歸山田鐘人、阿部司、小學館及《葬送的芙莉蓮》製作委員會等原權利人所有，專案授權不涵蓋圖片，公開再散布許可未核實。

| 角色 | 檔案 | 動畫劇照 |
|---|---|---|
| 芙莉蓮 | /avatars/frieren-frieren.jpg | [動畫第一季第 4 集・劇照 5](https://frieren-anime.jp/wp-content/uploads/2023/09/04_05.jpg) |
| 費倫 | /avatars/frieren-fern.jpg | [動畫第一季第 12 集・劇照 6](https://frieren-anime.jp/wp-content/uploads/2023/11/01_03-5.jpg) |
| 修塔爾克 | /avatars/frieren-stark.jpg | [動畫第一季第 6 集・劇照 2](https://frieren-anime.jp/wp-content/uploads/2023/10/01_01.jpg) |
| 欣梅爾 | /avatars/frieren-himmel.jpg | [動畫第一季第 17 集・劇照 4](https://frieren-anime.jp/wp-content/uploads/2023/12/01_03-6.jpg) |
| 海塔 | /avatars/frieren-heiter.jpg | [動畫第一季第 2 集・劇照 1](https://frieren-anime.jp/wp-content/uploads/2023/09/02_01-1.jpg) |
| 艾冉 | /avatars/frieren-eisen.jpg | [動畫第一季第 4 集・劇照 6](https://frieren-anime.jp/wp-content/uploads/2023/09/04_06.jpg) |
| 尤蓓爾 | /avatars/frieren-ubel.jpg | [動畫第一季第 26 集・劇照 4](https://frieren-anime.jp/wp-content/uploads/2024/03/01_02-1.jpg) |
| 蘭特 | /avatars/frieren-land.jpg | [動畫第一季第 20 集・劇照 4](https://frieren-anime.jp/wp-content/uploads/2024/01/01_03-4.jpg) |
| 賽莉耶 | /avatars/frieren-serie.jpg | [動畫第一季第 27 集・劇照 6](https://frieren-anime.jp/wp-content/uploads/2024/03/01_04-2.jpg) |
| 阿烏拉 | /avatars/frieren-aura.jpg | [動畫第一季第 9 集・劇照 2](https://frieren-anime.jp/wp-content/uploads/2023/10/01_02-6.jpg) |

## SPY×FAMILY 間諜過家家｜第一季

遠藤達哉原作。出處見[電視動畫角色介紹及配音](https://spy-family.net/tvseries/#tCharacter)、[分集目錄](https://spy-family.net/tvseries/episodes/)，包括[入學面試](https://spy-family.net/tvseries/episodes/episode4.php)、[夜帷](https://spy-family.net/tvseries/episodes/episode21.php)、[百貨公司](https://spy-family.net/tvseries/episodes/episode24.php)與[第一季最終集](https://spy-family.net/tvseries/episodes/episode25.php)。參照[日文維基百科人物與學制條目](https://ja.wikipedia.org/wiki/SPY%C3%97FAMILY)核對入學條件、約兒 27 歲、尤利 20 歲。安妮亞自稱 6 歲與洛伊德的目測分列。達米安及貝琪的約數按一年級入學年齡推估。洛伊德、費歐娜實齡未確定。資料採第一季資訊，性格分析、語氣及自我介紹屬非官方詮釋。

劇照權利歸遠藤達哉、集英社及 SPY×FAMILY 製作委員會等原權利人。收錄官網原始圖片，使用樣式調整取景，專案授權不涵蓋圖片。尚未核實公開轉載許可。

| 人物 | 檔案 | 動畫官網劇照 |
|---|---|---|
| 安妮亞 | /avatars/spy-anya.jpg | [第 4 集・4](https://spy-family.net/tvseries/assets/img/episodes/episode4_4.jpg) |
| 洛伊德 | /avatars/spy-loid.jpg | [第 4 集・2](https://spy-family.net/tvseries/assets/img/episodes/episode4_2.jpg) |
| 約兒 | /avatars/spy-yor.jpg | [第 4 集・5](https://spy-family.net/tvseries/assets/img/episodes/episode4_5.jpg) |
| 達米安 | /avatars/spy-damian.jpg | [第 6 集・5](https://spy-family.net/tvseries/assets/img/episodes/episode6_5.jpg) |
| 貝琪 | /avatars/spy-becky.jpg | [第 6 集・6](https://spy-family.net/tvseries/assets/img/episodes/episode6_6.jpg) |
| 尤利 | /avatars/spy-yuri.jpg | [第 8 集・6](https://spy-family.net/tvseries/assets/img/episodes/episode8_6.jpg) |
| 費歐娜 | /avatars/spy-fiona.jpg | [第 21 集・1](https://spy-family.net/tvseries/assets/img/episodes/episode21_1.jpg) |

## 動畫人物資料補充｜篇章與年齡

生日僅記可核對的月日。年齡參照角色卡選定的時間，推算值保留依據。配音標示演出者，不提供聲音模型或錄音。

- 《咒術迴戰》參照動畫官網[高專](https://jujutsukaisen.jp/character/)、[術師](https://jujutsukaisen.jp/character/category3.php)、[宿儺](https://jujutsukaisen.jp/character/category4.php)、[懷玉篇](https://jujutsukaisen.jp/character/category6.php)及[澀谷事變](https://jujutsukaisen.jp/character/shibuyajihen.php)配音表。按[第 25 話](https://jujutsukaisen.jp/episodes/25.php)記錄伏黑甚爾出場的年代。生日依[人物條目](https://zh.wikipedia.org/wiki/咒術迴戰角色列表)，出生年與時間參照[日文分篇資料](https://ja.wikipedia.org/wiki/呪術廻戦)。釘崎野薔薇生於 2002 年 8 月 7 日，[初到東京](https://jujutsukaisen.jp/episodes/03.php)在 2018 年 7 月的[少年院事件](https://jujutsukaisen.jp/episodes/04.php)之前，推算當時 15 歲。
- 《進擊的巨人》依[第一季人物介紹](https://shingeki.tv/season1/character/)及[人物資料](https://ja.wikipedia.org/wiki/進撃の巨人の登場人物)列八人的日語配音、生日與 850 年身高。團長與分隊長的職位僅定位劇情時期。
- 《鏈鋸人》參照[動畫官網](https://chainsawman.dog/tvseries/character/)與[蕾塞篇人物介紹](https://chainsawman.dog/movie_reze/character/)。早川秋是電次的三年前輩，指公安年資。兩位尚未核對配音的角色留空。
- 《元氣少女緣結神》依[東京電視台角色介紹](https://www.tv-tokyo.co.jp/anime/kamisama/chara/)及[日文人物資料](https://ja.wikipedia.org/wiki/神様はじめました)核對三人的配音和瑞希的身分。外貌不作實齡依據。
- 《殺戮的天使》核對官網的[丹尼](https://satsuriku.com/chara03.html)、[艾迪](https://satsuriku.com/chara04.html)、[凱西](https://satsuriku.com/chara05.html)、[葛雷](https://satsuriku.com/chara06.html)。[人物條目](https://zh.wikipedia.org/wiki/殺戮的天使)描述艾迪與瑞吉兒年齡相近，未據此填入相同歲數。

## 鬼滅之刃、黑執事｜原有簡介的年齡說明

- 《鬼滅之刃》依[無限城篇人物介紹](https://kimetsu.com/anime/mugenjyohen_movie/character/)、[日文作品條目](https://ja.wikipedia.org/wiki/鬼滅の刃)及[人物索引](https://zh.wikipedia.org/wiki/鬼滅之刃角色列表)。鬼舞辻無慘生於平安時代，黑死牟與猗窩座分別生於戰國及江戶時代。童磨約 20 歲與墮姬 13 歲均指人類時期。妓夫太郎依兄妹一同變成鬼及上弦百餘年未更迭的記載說明。獪岳的「兄弟子」說明入門先後，無法由此得出歲數。
- 《黑執事》參照[寄宿學校篇](https://www.kuroshitsuji.tv/character/)、[綠之魔女篇](https://www.kuroshitsuji.tv/emeraldwitch/character/)及[日文人物條目](https://ja.wikipedia.org/wiki/黒執事の登場人物)。格雷爾與葬儀屋的經歷只用來標示時期，賽巴斯欽的外貌無法證實年齡。斯內克的生日依[中文人物條目](https://zh.wikipedia.org/wiki/黑執事角色列表)所引漫畫第 206 話，未直接查對該話原頁。按 1871 年 3 月 15 日出生計算，1889 年生日前 17 歲，生日後 18 歲。舊卡採莊園時期，未指定月份。
- 這些補充僅供閱讀。設定集保留舊卡節錄，圖鑑及[按作品排列的年齡表](docs/character-ages.md)另列說明。

## BanG Dream! MyGO!!!!!｜電視動畫

角色經歷整理至電視動畫第 12 集演出。參考[嗶哩嗶哩節目頁](https://www.bilibili.com/bangumi/media/md23679123)、[分集資料](https://api.bilibili.com/pgc/view/web/season?season_id=73077)、[五位配音者訪談](https://www.lisani.jp/0000226804/)、[人物資料彙整](https://ja.wikipedia.org/wiki/BanG_Dream!の登場人物)與[電視動畫分集條目](https://zh.wikipedia.org/wiki/BanG_Dream!_It's_MyGO!!!!!)。學年用來推算常見年齡範圍。生日、身高等參照人物條目。心理解讀、第一人稱自介、語氣例句、互動界線為二創，沒有另編短篇。

畫面來源為上述平台分集封面及[電ファミニコゲーマー報導](https://news.denfaminicogamer.jp/kikakuthetower/230817b)。保留原圖與標記，顯示時以 CSS 定位。作品及圖像權利歸 BanG Dream! Project、動畫製作委員會等原權利人。公開轉載許可尚未確認。

| 人物 | 檔案 | 動畫畫面 |
|---|---|---|
| 高松燈 | /avatars/mygo-tomori.jpg | [嗶哩嗶哩第 7 集封面](https://i0.hdslb.com/bfs/archive/2da3b81c75f4c5aee4c369002c0dddc344917225.jpg) |
| 千早愛音 | /avatars/mygo-anon.png | [電ファミニコゲーマー・千早愛音](https://news.denfaminicogamer.jp/wp-content/uploads/2023/08/image6-25.png) |
| 要樂奈 | /avatars/mygo-rana.jpg | [嗶哩嗶哩第 6 集封面](https://i0.hdslb.com/bfs/archive/ef4e055b303d648c8c8a92cc1ba9c1f2f98d52e0.jpg) |
| 長崎爽世 | /avatars/mygo-soyo.jpg | [嗶哩嗶哩第 2 集封面](https://i0.hdslb.com/bfs/archive/83aa6c3e278f8ba7a3cf17fd0ef9a244719083bd.jpg) |
| 椎名立希 | /avatars/mygo-taki.jpg | [嗶哩嗶哩第 9 集封面](https://i0.hdslb.com/bfs/archive/1986ce791f838ba697d7edcbc831de57753107a7.jpg) |

## BanG Dream! Ave Mujica｜電視動畫

以第 1 集武道館揭面為止，另整理前作《It's MyGO!!!!!》可見的前情。參考[動畫節目頁](https://www.bilibili.com/bangumi/media/md23679586)、[分集及角色影像清單](https://api.bilibili.com/pgc/view/web/season?season_id=73081)、[五人訪談](https://www.lisani.jp/0000239390/)、[人物資料彙整](https://ja.wikipedia.org/wiki/BanG_Dream!の登場人物)及[電視動畫分集條目](https://zh.wikipedia.org/wiki/BanG_Dream!_Ave_Mujica)。生日、身高、在學資料參照人物條目，年齡範圍由學年推算。心理分析、第一人稱自介、語氣和相處方式屬二創，未增寫原創短篇。

頭像使用[祥子介紹](https://www.bilibili.com/bangumi/play/ep1395769)、第 2 集封面、[初華](https://www.bilibili.com/bangumi/play/ep1433573)、[海鈴](https://www.bilibili.com/bangumi/play/ep1433571)、[若麥](https://www.bilibili.com/bangumi/play/ep1430686)的動畫片段封面。畫面僅用於辨認外貌，後續片段的情節不加入本卡。檔案保留原圖，以 CSS 調整取景。作品及圖像權利歸 BanG Dream! Project、動畫製作委員會等原權利人。公開轉載許可尚未確認。

| 人物 | 檔案 | 動畫畫面 |
|---|---|---|
| 豐川祥子 | /avatars/ave-sakiko.jpg | [嗶哩嗶哩・豐川祥子角色介紹](https://i0.hdslb.com/bfs/archive/15f66c223943daba8c46bdd4529ad4c481d9769f.jpg) |
| 若葉睦 | /avatars/ave-mutsumi.png | [嗶哩嗶哩第 2 集封面](https://i0.hdslb.com/bfs/archive/ff02b0bef067d67237aa540603dc3f6f8cdd71c1.png) |
| 三角初華 | /avatars/ave-uika.jpg | [嗶哩嗶哩・三角初華動畫片段](https://i0.hdslb.com/bfs/archive/e66ea47f0af67e1179df7b185354038ae9d508e1.jpg) |
| 八幡海鈴 | /avatars/ave-umiri.jpg | [嗶哩嗶哩・八幡海鈴動畫片段](https://i0.hdslb.com/bfs/archive/83e7eaad4ee374e6e2899d02f6b422e62de507dd.jpg) |
| 祐天寺若麥 | /avatars/ave-nyamu.jpg | [嗶哩嗶哩・祐天寺若麥動畫片段](https://i0.hdslb.com/bfs/archive/cb0719888b66f9c8579725e5f9bc3d87ec3580e7.jpg) |

## 五部作品的年齡與回憶時點

以下是年齡補充說明採用的二手資料。條目未指明動畫的賽季或章節時，保留時間差異。童年與回憶的歲數只描述該次事件，不寫入角色現在的實齡。

| 作品 | 萌娘百科條目 | 採用範圍 |
|---|---|---|
| 刺客伍六七 | [伍六七](https://zh.moegirl.org.cn/%E4%BC%8D%E5%85%AD%E4%B8%83%28%E8%A7%92%E8%89%B2%29)、[梅花十三](https://zh.moegirl.org.cn/%E6%A2%85%E8%8A%B1%E5%8D%81%E4%B8%89) | 條目所列 21、17 歲，未明列季度。 |
| 非人哉 | [九月](https://zh.moegirl.org.cn/%E4%B9%9D%E6%9C%88%28%E9%9D%9E%E4%BA%BA%E5%93%89%29)、[哪吒](https://zh.moegirl.org.cn/%E9%9D%9E%E4%BA%BA%E5%93%89%3A%E5%93%AA%E5%90%92)、[敖烈](https://zh.moegirl.org.cn/%E9%9D%9E%E4%BA%BA%E5%93%89%3A%E6%95%96%E7%83%88)、[十一月](https://zh.moegirl.org.cn/%E9%9D%9E%E4%BA%BA%E5%93%89%3A%E5%8D%81%E4%B8%80%E6%9C%88) | 九月的出生年和四人的概略年歲，不以網站當天日期倒推。 |
| 全職高手 | [葉修](https://zh.moegirl.org.cn/%E5%8F%B6%E4%BF%AE%28%E5%85%A8%E8%81%8C%E9%AB%98%E6%89%8B%29)、[黃少天](https://zh.moegirl.org.cn/%E9%BB%84%E5%B0%91%E5%A4%A9)、[周澤楷](https://zh.moegirl.org.cn/%E5%91%A8%E6%B3%BD%E6%A5%B7)、[王杰希](https://zh.moegirl.org.cn/%E7%8E%8B%E6%9D%B0%E5%B8%8C) | 葉修採小說開篇，其餘三人的年齡沒有明確對應第八賽季。 |
| 狐妖小紅娘 | [塗山紅紅](https://zh.moegirl.org.cn/%E6%B6%82%E5%B1%B1%E7%BA%A2%E7%BA%A2)、[塗山蘇蘇](https://zh.moegirl.org.cn/%E6%B6%82%E5%B1%B1%E8%8B%8F%E8%8B%8F)、[塗山雅雅](https://zh.moegirl.org.cn/%E6%B6%82%E5%B1%B1%E9%9B%85%E9%9B%85)、[王權富貴](https://zh.moegirl.org.cn/%E7%8E%8B%E6%9D%83%E5%AF%8C%E8%B4%B5) | 三位狐妖的歲數下限，王權富貴的少年經歷。 |

另查[日文維基百科《魔道祖師》人物條目](https://ja.wikipedia.org/wiki/魔道祖師)，分列藍忘機六歲喪母、薛洋七歲遇常慈安。

## 孤獨搖滾！｜電視動畫第一季

原作為はまじあき《ぼっち・ざ・ろっく！》。角色經歷涵蓋[電視動畫官網人物介紹](https://bocchi.rocks/tv/character/)與[第一季第 1 集](https://bocchi.rocks/tv/story/?id=01)至[第 12 集](https://bocchi.rocks/tv/story/?id=12)。經歷以動畫的文化祭和買琴為止，不延伸到漫畫後續。表演習慣與對話欄屬二創詮釋。

生日、學年、身高、血型、配音等依[日文維基百科人物條目](https://ja.wikipedia.org/wiki/ぼっち・ざ・ろっく!)及萌娘百科的[後藤一里](https://zh.moegirl.org.cn/后藤一里)、[伊地知虹夏](https://zh.moegirl.org.cn/伊地知虹夏)、[山田涼](https://zh.moegirl.org.cn/山田凉)、[喜多郁代](https://zh.moegirl.org.cn/喜多郁代)、[廣井菊里](https://zh.moegirl.org.cn/广井菊里)相互核對。四名學生的歲數依秋季文化祭時的學年與生日推算，未當作明示的實齡。菊里的範圍涵蓋不同時期，未確認文化祭當年歲數。

五張頭像採官網 STORY 欄分集公開劇照。檔案保留原圖，以 CSS 定位。圖像權利屬原權利人，未確認另行散布授權。

| 角色 | 檔案 | 動畫官網分集劇照 |
|---|---|---|
| 後藤一里 | /avatars/btr-hitori.jpg | [動畫官網第 9 集・1](https://bocchi.rocks/tv/story/SYS/CONTENTS/story_2446_photo_16697044012351988) |
| 伊地知虹夏 | /avatars/btr-nijika.jpg | [動畫官網第 7 集・1](https://bocchi.rocks/tv/story/SYS/CONTENTS/story_2438_photo_1668488627118530938) |
| 山田涼 | /avatars/btr-ryo.jpg | [動畫官網第 3 集・4](https://bocchi.rocks/tv/story/SYS/CONTENTS/story_2381_photo_1666066115333922073) |
| 喜多郁代 | /avatars/btr-ikuyo.jpg | [動畫官網第 5 集・1](https://bocchi.rocks/tv/story/SYS/CONTENTS/story_2413_photo_1667287423005740818) |
| 廣井菊里 | /avatars/btr-kikuri.jpg | [動畫官網第 6 集・4](https://bocchi.rocks/tv/story/SYS/CONTENTS/story_2433_photo_1667892341717627189) |

## 光死去的夏天｜電視動畫第一季

原作為モクモクれん《光が死んだ夏》。依動畫官網[辻中佳紀](https://hikanatsu-anime.com/chara/index.html)和[ヒカル](https://hikanatsu-anime.com/chara/hikaru.html)的介紹，區分已故少年忌堂光和回村的「ヒカル」。後者沿用光的名字。卡片對話採回村後，標籤、個性和知識範圍也依此時期。故事依[第 1 集](https://hikanatsu-anime.com/story/01.html)、[夏祭](https://hikanatsu-anime.com/story/04.html)、[煙火](https://hikanatsu-anime.com/story/06.html)、[電影](https://hikanatsu-anime.com/story/07.html)、[光的字條](https://hikanatsu-anime.com/story/08.html)至[第 9 集](https://hikanatsu-anime.com/story/09.html)整理。學年、身高、配音及家庭概況另參考[日文維基百科人物條目](https://ja.wikipedia.org/wiki/光が死んだ夏)。依學年推算佳紀的歲數。回村的半年與高中生外貌都不等於ヒカル的實齡。

官網分集劇照採原圖，以 CSS 調整取景。圖像權利歸モクモクれん、KADOKAWA 與「光が死んだ夏」製作委員会等原權利人，未確認另行散布授權。

| 角色 | 檔案 | 動畫官網分集劇照 |
|---|---|---|
| 辻中佳紀 | /avatars/hgsn-yoshiki.jpg | [動畫官網第 1 集・5](https://hikanatsu-anime.com/core_sys/images/contents/00000022/block/00000059/00000058.jpg?1792419798) |
| 忌堂光（ヒカル） | /avatars/hgsn-hikaru.jpg | [動畫官網第 2 集・1](https://hikanatsu-anime.com/core_sys/images/contents/00000023/block/00000070/00000064.jpg?1792419799) |

## K-ON！輕音部｜電視動畫第一、二季

原作為かきふらい《けいおん！》。參考 TBS [人物表](https://www.tbs.co.jp/anime/k-on/k-on_tv/chara/chara.html)、[第二季分集介紹](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story.html)，含[鼓手與社團照片](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story203.html)、[茶會](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story207.html)、[暑期講習](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story214.html)、[學姊](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story216.html)、[學園祭](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story220.html)及[第二季第 24 集〈卒業式！〉](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story224.html)。人物經歷止於畢業典禮當日，未把大學篇或後續漫畫帶入對話。

學年、生日、血型、身高、日語聲優及分工另參考[日文維基百科《けいおん！》登場人物](https://ja.wikipedia.org/wiki/けいおん!の登場人物)及[中野梓資料](https://zh.moegirl.org.cn/中野梓)。依畢業季的學年與已過生日推算年齡。分析、語氣示範及對話屬二創。

五張圖為 TBS 官網分集頁的單張預覽，保留原始檔與相片外框，由 CSS 控制頭像取景。圖像權利歸かきふらい、芳文社及桜高軽音部等原權利人，公開再散布許可未核實。

| 角色 | 檔案 | 動畫分集劇照 |
|---|---|---|
| 平澤唯 | /avatars/keion-yui.jpg | [TBS 第二季第 20 集](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/images/story220/story_img.jpg) |
| 秋山澪 | /avatars/keion-mio.jpg | [TBS 第二季第 7 集](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/images/story207/story_img.jpg) |
| 田井中律 | /avatars/keion-ritsu.jpg | [TBS 第二季第 18 集](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/images/story218/story_img.jpg) |
| 琴吹紬 | /avatars/keion-mugi.jpg | [TBS 第二季第 14 集](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/images/story214/story_img.jpg) |
| 中野梓 | /avatars/keion-azusa.jpg | [TBS 第二季第 16 集](https://www.tbs.co.jp/anime/k-on/k-on_tv/story/images/story216/story_img.jpg) |

## 你的名字｜動畫電影《君の名は。》

[電影官網](https://www.kiminona.com/)及 [CoMix Wave Films 作品介紹](https://www.cwfilms.jp/products/article/kiminona.html)列出兩人的生活背景、原作及配音。卡片以影片中兩人在山頂黃昏相遇、交還組紐後為止。[日文作品條目](https://ja.wikipedia.org/wiki/君の名は。)和[中文作品條目](https://zh.wikipedia.org/wiki/你的名字。)記載瀧於 2016 年、三葉於 2013 年各自高二時 17 歲。官網介紹只確認兩人是高中生，這裡保留年份及二手資料標記，不採有疑義的生日。心理、口吻及互動分析是非官方詮釋。

[映画.com 圖集](https://eiga.com/movie/83796/)收錄的電影劇照依畫面中人物的外貌選取，未裁切原檔。© 2016「君の名は。」製作委員会。圖片不適用專案授權，尚未核實另行散布的權利。

| 人物 | 檔案 | 電影劇照 |
|---|---|---|
| 立花瀧 | /avatars/knw-taki.jpg | [映画.com 電影劇照・瀧看手機](https://media.eiga.com/images/movie/83796/photo/6baf8c31a7c186c4/640.jpg) |
| 宮水三葉 | /avatars/knw-mitsuha.jpg | [映画.com 電影劇照・三葉照鏡子](https://media.eiga.com/images/movie/83796/photo/f0136ae924ddde05/640.jpg) |

## 天氣之子｜動畫電影《天気の子》

[電影官網](https://tenkinoko.com/)和 [CoMix Wave Films 作品介紹](https://www.cwfilms.jp/products/article/tenkinoko.html)列明帆高就讀高一、陽菜與弟弟相依生活，以及兩位聲優。卡片取煙火大會後、陽菜生日前。[中文作品條目](https://zh.wikipedia.org/wiki/天氣之子)列帆高 16 歲、陽菜 15 歲。[日文條目](https://ja.wikipedia.org/wiki/天気の子)明列陽菜初遇時 14 歲。依生日先後分開，保留二手資料標記。帆高當時相信她快滿 18 歲，並不知道她的實齡。兩人均按未成年人處理。性格、說話方式及應答示例為非官方詮釋。

[映画.com 劇照](https://eiga.com/movie/90444/)原圖未修改，僅以樣式調整頭像取景。© 2019「天気の子」製作委員会。圖片不適用專案授權，未核實另行公開散布的權利。

| 人物 | 檔案 | 電影劇照 |
|---|---|---|
| 森嶋帆高 | /avatars/tnk-hodaka.jpg | [映画.com 電影劇照・帆高仰望天空](https://media.eiga.com/images/movie/90444/photo/f505406bf6cf579e/640.jpg) |
| 天野陽菜 | /avatars/tnk-hina.jpg | [映画.com 電影劇照・屋頂的陽菜](https://media.eiga.com/images/movie/90444/photo/32ac3c72748b6390/640.jpg) |

## 鈴芽之旅｜動畫電影《すずめの戸締まり》

[電影官方網站](https://suzume-tojimari-movie.jp/)列出鈴芽 17 歲、草太的關門師身分、白貓與三腳椅的特徵。聲優另核對 [CoMix Wave Films](https://www.cwfilms.jp/products/article/suzume.html) 及 [Cinema Today 對大臣的報導](https://www.cinematoday.jp/news/N0133587)。[日文](https://ja.wikipedia.org/wiki/すずめの戸締まり)和[中文作品條目](https://zh.wikipedia.org/wiki/鈴芽之旅)補充草太的大學生活與旅行各站。草太的歲數與大臣存在多久未核實。故事截止神戶遊樂園關門後，推測心理和語氣另列，無法從行動確定的動機保留多種可能。

三張人物劇照採官網原檔。草太的圖呈現變成椅子前的外貌。© 2022「すずめの戸締まり」製作委員会。專案授權不涵蓋圖片，公開再散布許可未核實。

| 人物 | 檔案 | 官方網站劇照 |
|---|---|---|
| 岩戶鈴芽 | /avatars/szm-suzume.jpg | [電影官網人物劇照・岩戶鈴芽](https://suzume-tojimari-movie.jp/assets/images/ver3/character/image1.jpg) |
| 宗像草太 | /avatars/szm-sota.jpg | [電影官網人物劇照・宗像草太](https://suzume-tojimari-movie.jp/assets/images/ver3/character/image2.jpg) |
| 大臣 | /avatars/szm-daijin.jpg | [電影官網人物劇照・大臣](https://suzume-tojimari-movie.jp/assets/images/ver3/character/image3.jpg) |

## 神隱少女｜吉卜力動畫電影

[吉卜力電影資料](https://www.ghibli.jp/works/chihiro/)及 [GKIDS 故事介紹](https://gkids.com/films/spirited-away/)確認電影和聲優資料。[日文人物條目](https://ja.wikipedia.org/wiki/千と千尋の神隠し)及[中文條目](https://zh.wikipedia.org/wiki/神隱少女)記載千尋是 10 歲的小學生。白龍的 12 歲是外觀說明，無臉男沒有可靠歲數。採海原電鐵開往沼底、尚未見到錢婆婆的階段。心理及語氣為非官方詮釋。

© 2001 Hayao Miyazaki/Studio Ghibli, NDDTM。原圖依[吉卜力劇照公告](https://www.ghibli.jp/info/013344/)和作品頁所述「常識の範囲でご自由にお使いください」收錄，僅以 CSS 設定頭像取景。圖片權利仍歸原權利人，不適用專案授權。

| 人物 | 檔案 | 官方網站劇照 |
|---|---|---|
| 荻野千尋 | /avatars/spirited-chihiro.jpg | [吉卜力官網劇照 019](https://www.ghibli.jp/gallery/chihiro019.jpg) |
| 白龍 | /avatars/spirited-haku.jpg | [吉卜力官網劇照 022](https://www.ghibli.jp/gallery/chihiro022.jpg) |
| 無臉男 | /avatars/spirited-kaonashi.jpg | [吉卜力官網劇照 020](https://www.ghibli.jp/gallery/chihiro020.jpg) |

## 霍爾的移動城堡｜吉卜力動畫電影

[吉卜力電影資料](https://www.ghibli.jp/works/howl/)及 [GKIDS 故事介紹](https://gkids.com/films/howls-moving-castle/)確認電影範圍。參考[日文電影條目](https://ja.wikipedia.org/wiki/ハウルの動く城)所列霍爾 27 歲，官網未列，僅作時期說明。蘇菲 18 歲和受詛咒後的 90 歲外貌亦見[中文電影條目](https://zh.wikipedia.org/wiki/霍爾的移動城堡)。卡西法沒有可確認的實齡。採電影中搬家後的時間點，沒有併入原著後續設定。心理與語氣為非官方詮釋。

© 2004 Diana Wynne Jones/Hayao Miyazaki/Studio Ghibli, NDDMT。原圖依[吉卜力劇照公告](https://www.ghibli.jp/info/013344/)和作品頁所述「常識の範囲でご自由にお使いください」收錄，僅以 CSS 設定頭像取景。圖片權利仍歸原權利人，不適用專案授權。

| 人物 | 檔案 | 官方網站劇照 |
|---|---|---|
| 霍爾 | /avatars/howl-howl.jpg | [吉卜力官網劇照 027](https://www.ghibli.jp/gallery/howl027.jpg) |
| 蘇菲 | /avatars/howl-sophie.jpg | [吉卜力官網劇照 021](https://www.ghibli.jp/gallery/howl021.jpg) |
| 卡西法 | /avatars/howl-calcifer.jpg | [吉卜力官網劇照 012](https://www.ghibli.jp/gallery/howl012.jpg) |

## 聲之形｜京都動畫電影

採山田尚子執導的動畫電影，依[故事介紹](https://koenokatachi-movie.com/introduction/)、[石田將也](https://koenokatachi-movie.com/character/shoya/)、[西宮硝子](https://koenokatachi-movie.com/character/shoko/)、[西宮結絃](https://koenokatachi-movie.com/character/yuzuru/)及[配音表](https://koenokatachi-movie.com/cast/)核對五年後的重逢、三人的身分和聲優。參照[電影情節](https://en.wikipedia.org/wiki/A_Silent_Voice_(film))整理至文化祭。依[日文作品資料](https://ja.wikipedia.org/wiki/聲の形)記載的高三重逢及姊妹約三歲的年齡差，推算兩名高中生約 17 至 18 歲、結絃約 14 至 15 歲。電影官網沒有列出確切歲數，不以推算值填實齡。心理解讀、語氣與聊天示例屬二創。

© 大今良時・講談社／映画聲の形製作委員会。前兩張來自 [GKIDS 發行頁](https://gkids.com/films/a-silent-voice/)。結絃使用 [MyAnimeList 人物頁](https://myanimelist.net/character/97581/Yuzuru_Nishimiya)的單人圖片，與電影角色外觀一致，尚未核實原始幀次。三張圖片保留來源檔，未使用電影官網限定的社群頭像。圖片權利屬原權利人，未核實另行散布授權，專案程式授權不包含這些圖片。

| 人物 | 檔案 | 來源 |
|---|---|---|
| 石田將也 | /avatars/koe-shoya.jpg | [GKIDS 電影劇照，走廊裡的將也](https://gkids.com/wp-content/uploads/2024/10/70_12_00229.jpg) |
| 西宮硝子 | /avatars/koe-shoko.jpg | [GKIDS 電影劇照，站在窗前的硝子](https://gkids.com/wp-content/uploads/2024/10/main_2.jpg) |
| 西宮結絃 | /avatars/koe-yuzuru.jpg | [MyAnimeList 西宮結絃人物圖](https://cdn.myanimelist.net/images/characters/10/330472.jpg) |

## 四月是你的謊言｜電視動畫

[角色介紹](https://www.kimiuso.jp/character/)與[配音名單](https://www.kimiuso.jp/staff_cast/)用於核對人名、角色和聲優。依電視動畫[第 1 集](https://www.kimiuso.jp/story/01.html)、[合奏](https://www.kimiuso.jp/story/04.html)、[椿的地區賽](https://www.kimiuso.jp/story/06.html)、[鋼琴比賽前](https://www.kimiuso.jp/story/07.html)至[第 10 集的獨奏](https://www.kimiuso.jp/story/10.html)整理經歷，未採真人電影版。[日文作品條目](https://ja.wikipedia.org/wiki/四月は君の嘘)列公生 14 歲及四人生日與身高。其他三人的年齡依國三學年與生日標記，未按演出日猜測歲數。薰在四月前已知道的事情，依[後續動畫](https://www.kimiuso.jp/story/22.html)及[分集資料](https://en.wikipedia.org/wiki/List_of_Your_Lie_in_April_episodes)另存劇透。人物心理、語氣與示例為二創。

© Naoshi Arakawa, Kodansha / Your lie in April Committee。四張圖分別出自英語發行官網[第 1 集](https://www.yourlieinapril.com/story/01.html)、[第 6 集](https://www.yourlieinapril.com/story/06.html)、[第 7 集](https://www.yourlieinapril.com/story/07.html)、[第 10 集](https://www.yourlieinapril.com/story/10.html)。圖片依來源原檔收錄，僅設定顯示位置。權利歸原權利人，尚未核實另行公開散布許可，不包含於專案程式授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 有馬公生 | /avatars/kimiuso-kosei.jpg | [電視動畫第 10 集・劇照 1](https://www.yourlieinapril.com/assets/img/story/episode/photo/10/photo1.jpg) |
| 宮園薰 | /avatars/kimiuso-kaori.jpg | [電視動畫第 1 集・劇照 3](https://www.yourlieinapril.com/assets/img/story/episode/photo/01/photo3.jpg) |
| 澤部椿 | /avatars/kimiuso-tsubaki.jpg | [電視動畫第 6 集・劇照 3](https://www.yourlieinapril.com/assets/img/story/episode/photo/06/photo3.jpg) |
| 渡亮太 | /avatars/kimiuso-watari.jpg | [電視動畫第 7 集・劇照 1](https://www.yourlieinapril.com/assets/img/story/episode/photo/07/photo1.jpg) |

## 我內心的糟糕念頭｜電視動畫第一季

以[官網角色介紹](https://bokuyaba-anime.com/character/)和[分集表](https://bokuyaba-anime.com/story/)為基礎，核對[圖書室](https://bokuyaba-anime.com/story/detail/?id=1001178)、[參訪返程](https://bokuyaba-anime.com/story/detail/?id=1001192)、[探病](https://bokuyaba-anime.com/story/detail/?id=1001194)、[澀谷](https://bokuyaba-anime.com/story/detail/?id=1001197)、[秋田的雪](https://bokuyaba-anime.com/story/detail/?id=1001199)及[新年參拜](https://bokuyaba-anime.com/story/detail/?id=1001201)。以第一季為限。藝名、生日、血型與配音參考[日文人物條目](https://ja.wikipedia.org/wiki/僕の心のヤバイやつ)。歲數依國二新年相對於各自生日推算，非官網明載的固定年齡。性格分析及對話為二創。

© 桜井のりお（秋田書店）／僕ヤバ製作委員会。下列劇照為官網分集頁的原檔，以 CSS 設定顯示位置。圖片權利歸原權利人，尚未核實另外公開散布的授權，不包含於專案程式授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 市川京太郎 | /avatars/boku-kyotaro.jpg | [第一季第 10 集・劇照 3](https://m.imageimg.net/upload/artist_img/BOKYB-OFCL-0001/dc5c5cb69341b74c4cb72d051481e98599d81ef7_6475ab8e16f51.jpg) |
| 山田杏奈 | /avatars/boku-anna.jpg | [第一季第 1 集・劇照 6](https://m.imageimg.net/upload/artist_img/BOKYB-OFCL-0001/db2a2ef7cdddde643141d4c25421ac212fc08398_6422660f269c1.jpg) |

## 輝夜姬想讓人告白｜第一、二季電視動畫

[第二季動畫官網人物介紹](https://kaguya.love/2nd/character/)列出六人的年級、身分和配音，並列輝夜、白銀、藤原、石上及伊井野的生日。早坂的 4 月 2 日依[日文人物資料](https://ja.wikipedia.org/wiki/かぐや様は告らせたい〜天才たちの恋愛頭脳戦〜)只記作公稱生日。以體育祭後的秋季為準，依日本學年與生日推算歲數，未將推算值列作官方年齡。人物性格、關係中的第一人稱看法和對話示例均為二創。

經歷限於[第一季](https://kaguya.love/1st/story/)和第二季。參考[生日](https://kaguya.love/2nd/story/?id=02)、[第 67 屆學生會交接](https://kaguya.love/2nd/story/?id=03)、[新會長候選人](https://kaguya.love/2nd/story/?id=04)、[校歌](https://kaguya.love/2nd/story/?id=05)、[選舉](https://kaguya.love/2nd/story/?id=06)、[新學生會](https://kaguya.love/2nd/story/?id=08)、[應援團](https://kaguya.love/2nd/story/?id=09)、[舞蹈練習](https://kaguya.love/2nd/story/?id=10)、[接力賽](https://kaguya.love/2nd/story/?id=11)及[學生會合照](https://kaguya.love/2nd/story/?id=12)。沒有混用真人版或後續篇章。

© 赤坂アカ／集英社・かぐや様は告らせたい製作委員会。圖片沿用[第二季第 1 集](https://kaguya.love/2nd/story/?id=01)等官網分集頁原檔，僅用 CSS 決定頭像顯示位置。圖片權利屬原權利人，尚未核實另行公開散布許可，不在本專案程式授權範圍。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 四宮輝夜 | /avatars/kaguya-shinomiya.jpg | [第二季第 1 集・劇照 4](https://kaguya.love/2nd/story/SYS/CONTENTS/story_891_photo_1585830212228849171) |
| 白銀御行 | /avatars/kaguya-miyuki.jpg | [第二季第 6 集・劇照 4](https://kaguya.love/2nd/story/SYS/CONTENTS/story_901_photo_1589269787538795064) |
| 藤原千花 | /avatars/kaguya-chika.jpg | [第二季第 1 集・劇照 3](https://kaguya.love/2nd/story/SYS/CONTENTS/story_891_photo_1585830211844187291) |
| 石上優 | /avatars/kaguya-ishigami.jpg | [第二季第 9 集・劇照 3](https://kaguya.love/2nd/story/SYS/CONTENTS/story_955_photo_1591073505855313197) |
| 早坂愛 | /avatars/kaguya-hayasaka.jpg | [第二季第 4 集・劇照 1](https://kaguya.love/2nd/story/SYS/CONTENTS/story_899_photo_158804499446240985) |
| 伊井野御子 | /avatars/kaguya-miko.jpg | [第二季第 4 集・劇照 4](https://kaguya.love/2nd/story/SYS/CONTENTS/story_899_photo_1588045001669868725) |

## 古見同學是溝通魯蛇｜第一季電視動畫

[動畫人物介紹](https://komisan-official.com/character/)與[官網角色資料](https://komisan-official.com/character/chara_data.php)列出三人的關係、配音及長名馴染的性別未明。依[東京電視台第 1 至 4 集](https://www.tv-tokyo.co.jp/anime/komisan/episodes/index_3.html)和[第 5 至 12 集](https://www.tv-tokyo.co.jp/anime/komisan/episodes/index_2.html)整理經歷，止於高一文化祭及慶功會。性格分析、人物觀點與對話示例為二創，未另編故事。

生日參考[日文角色條目](https://ja.wikipedia.org/wiki/古見さんは、コミュ症です。)，年齡依日本正常升學進度推算，同一學年最晚出生者是隔年的 4 月 1 日。文化祭確切日期未核實，保留只野在生日兩側的歲數。

© オダトモヒト・小学館／私立伊旦高校。三張動畫畫面取自 [Netflix 分集列表](https://www.netflix.com/title/81228573)，保留原圖，僅用 CSS 設定頭像位置。圖像權利歸原權利人，未核實另行公開散布授權，不在本站程式授權範圍。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 古見硝子 | /avatars/komi-shouko.jpg | [第一季第 5 集・分集縮圖](https://occ-0-4249-325.1.nflxso.net/dnm/api/v6/a3hnUaZnndQ4IeGOdnyRTW4nDRA/AAAABcMt7zQNIulti3oSqxNFiOB1MgqBeFL55pSHy7TgueJC3etBh7Nf0-RXC5H1z9dFHIE1WIRH8TXsWxpWuIRvEwGoTc0Z7U76GkvrznYGSlSF3yc0-fXqwmHT.jpg?r=64c) |
| 只野仁人 | /avatars/komi-hitohito.jpg | [第一季第 1 集・分集縮圖](https://occ-0-4249-325.1.nflxso.net/dnm/api/v6/a3hnUaZnndQ4IeGOdnyRTW4nDRA/AAAABcGydqd4LTHK7NSL9TrTOKZxHY3Fh9bCq2TP9x2xVc30zRVhGwI-N5ff_QeuIKEFJDaGBR6qNVqDRG8n3iH-K9uKociPVEp9C-lbwiuUXAh4I4i221mIL41I.jpg?r=95d) |
| 長名馴染 | /avatars/komi-najimi.jpg | [第一季第 6 集・分集縮圖](https://occ-0-4249-325.1.nflxso.net/dnm/api/v6/a3hnUaZnndQ4IeGOdnyRTW4nDRA/AAAABX4V1S4qfNl4GAZ0U-XP3Wxg-z6Zfe6mhPIGtweweyJJKQ7Ddl3H0A9hi23FdUCg2QdDcX_fd7x-SWZFptXjkfiVxGt-Jw11h8dtkdW2y3rxBtpIN25Wq2Z0.jpg?r=d77) |

## 擅長捉弄人的高木同學｜第一季電視動畫

[人物與配音](https://takagi3.me/1st/character/)與[作品介紹](https://takagi3.me/1st/story/)採第一季動畫官網。依國中入學後第一學年註明約 12 至 13 歲。沒有核實生日及全名，沿用動畫稱呼。人物分析、關係觀點和對話示例均為二創。

[分集目錄](https://takagi3.me/1st/story/story.html)、[橡皮擦](https://takagi3.me/1st/story/story01.html)、[鍛鍊與傘](https://takagi3.me/1st/story/story03.html)、[考試與書店](https://takagi3.me/1st/story/story05.html)、[自行車與水龍頭](https://takagi3.me/1st/story/story06.html)、[手機與照片](https://takagi3.me/1st/story/story09.html)、[貓與會心一擊](https://takagi3.me/1st/story/story11.html)、[信、入學典禮與換座位](https://takagi3.me/1st/story/story12.html)。另對照[第一季分集敘述](https://en.wikipedia.org/wiki/Teasing_Master_Takagi-san_season_1)。停在第一季第 12 集，不包含特別篇、電影、真人版或其他時期的故事。

© 2018 山本崇一朗・小学館／からかい上手の高木さん製作委員会。官網分集劇照為雙畫面原檔，利用 CSS 定位人物。圖片歸原權利人所有，另行公開散布授權待核實，未納入本站程式授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 高木 | /avatars/takagi-takagisan.jpg | [第一季第 1 集・分集劇照 1](https://takagi3.me/1st/images/story01_01.jpg) |
| 西片 | /avatars/takagi-nishikata.jpg | [第一季第 11 集・分集劇照 1](https://takagi3.me/1st/images/story11_01.jpg) |

## 冰菓｜京都動畫電視版

[京都動畫角色介紹](https://www.kyotoanimation.co.jp/kotenbu/character/)、[製作與配音](https://www.kyotoanimation.co.jp/kotenbu/staff-cast/)、[電視動畫分集目錄](https://www.kyotoanimation.co.jp/kotenbu/story/)。高一文化祭依學年估算約 15 至 16 歲，未核實生日。採動畫回溯四十五年的時間線。人物解讀、第一人稱關係觀點和對話示例為二創。

[地學準備室](https://www.kyotoanimation.co.jp/kotenbu/story/01/)、[借書紀錄](https://www.kyotoanimation.co.jp/kotenbu/story/02/)、[舊刊](https://www.kyotoanimation.co.jp/kotenbu/story/03/)、[千反田家的討論](https://www.kyotoanimation.co.jp/kotenbu/story/04/)、[刊名與關谷純](https://www.kyotoanimation.co.jp/kotenbu/story/05/)、[電影試映](https://www.kyotoanimation.co.jp/kotenbu/story/08/)、[三份提案](https://www.kyotoanimation.co.jp/kotenbu/story/09/)、[入須的委託](https://www.kyotoanimation.co.jp/kotenbu/story/10/)、[本鄉的本意](https://www.kyotoanimation.co.jp/kotenbu/story/11/)、[開幕](https://www.kyotoanimation.co.jp/kotenbu/story/12/)、[漫畫研究社](https://www.kyotoanimation.co.jp/kotenbu/story/13/)、[料理接力](https://www.kyotoanimation.co.jp/kotenbu/story/14/)、[十文字事件](https://www.kyotoanimation.co.jp/kotenbu/story/15/)、[里志的追查](https://www.kyotoanimation.co.jp/kotenbu/story/16/)、[校對完畢的原稿](https://www.kyotoanimation.co.jp/kotenbu/story/17/)。只寫到第 17 集。

©米澤穂信・角川書店／神山高校古典部OB会。分集劇照保留原檔，於頭像框內以 CSS 取景。權利歸原權利人，另行公開散布授權未核實，不含在本站程式授權內。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 折木奉太郎 | /avatars/hyouka-oreki.jpg | [第 10 集・分集劇照 3](https://www.kyotoanimation.co.jp/kotenbu/img/story/10/3.jpg) |
| 千反田愛瑠 | /avatars/hyouka-chitanda.jpg | [第 6 集・分集劇照 2](https://www.kyotoanimation.co.jp/kotenbu/img/story/06/2.jpg) |
| 福部里志 | /avatars/hyouka-fukube.jpg | [第 16 集・分集劇照 3](https://www.kyotoanimation.co.jp/kotenbu/img/story/16/3.jpg) |
| 伊原摩耶花 | /avatars/hyouka-ibara.jpg | [第 2 集・分集劇照 1](https://www.kyotoanimation.co.jp/kotenbu/img/story/02/1.jpg) |

## 堀與宮村｜2021 年第一季電視動畫

[動畫角色](https://horimiya-anime.com/1st/character/)、[製作與配音](https://horimiya-anime.com/1st/staffcast/)、[SQUARE ENIX 作品介紹](https://magazine.jp.square-enix.com/gfantasy/story/horimiya/)。漫畫原作 HERO，作畫萩原ダイスケ。姓名沿用繁中清單。配音依首季演職表。六人三月高中畢業時約 17 至 18 歲，依學年估計，未核實生日。心理解讀、第一人稱觀點與語氣示例為二創。

[1 送創太回家](https://horimiya-anime.com/1st/story/?id=01)、[2 學生會文件](https://horimiya-anime.com/1st/story/?id=ep02)、[3 升上三年級](https://horimiya-anime.com/1st/story/?id=ep03)、[4 學生會室與進藤](https://horimiya-anime.com/1st/story/?id=ep04)、[5 生病後的誤會](https://horimiya-anime.com/1st/story/?id=ep05)、[6 同學間的傳言](https://horimiya-anime.com/1st/story/?id=ep06)、[7 手作點心與分別](https://horimiya-anime.com/1st/story/?id=ep07)、[8 仙石與禮美的相識](https://horimiya-anime.com/1st/story/?id=ep08)、[9 舊同學](https://horimiya-anime.com/1st/story/?id=ep09)、[10 石川、由紀與櫻](https://horimiya-anime.com/1st/story/?id=ep10)、[11 柳與井浦](https://horimiya-anime.com/1st/story/?id=ep11)、[12 聖誕節與未來](https://horimiya-anime.com/1st/story/?id=ep12)、[13 三月畢業](https://horimiya-anime.com/1st/story/?id=13)。不採 OVA、真人劇、《-piece-》另演的段落或漫畫後日談。

©HERO・萩原ダイスケ／SQUARE ENIX・「ホリミヤ」製作委員会。頭像以首季官網分集劇照原檔取景，權利歸原權利人所有，額外公開散布授權待核對，未納入程式授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 堀京子 | /avatars/horimiya-hori.jpg | [第一季第 1 集・分集劇照 1](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1837_photo_1609825752760631263) |
| 宮村伊澄 | /avatars/horimiya-miyamura.jpg | [第一季第 6 集・分集劇照 5](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1893_photo_1613119595855102014) |
| 石川透 | /avatars/horimiya-ishikawa.jpg | [第一季第 3 集・分集劇照 4](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1867_photo_1611213568192695443) |
| 吉川由紀 | /avatars/horimiya-yoshikawa.jpg | [第一季第 8 集・分集劇照 5](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1907_photo_1614324461915911602) |
| 仙石翔 | /avatars/horimiya-sengoku.jpg | [第一季第 8 集・分集劇照 2](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1907_photo_1614324460906104100) |
| 綾崎禮美 | /avatars/horimiya-ayasaki.jpg | [第一季第 8 集・分集劇照 4](https://horimiya-anime.com/1st/story/SYS/CONTENTS/story_1907_photo_1614324461571147196) |

## 青春豬頭少年｜2018 年電視動畫前八集

[官網人物介紹](https://ao-buta.com/tv/character/)列出年級、生日、身高和配音，另見[製作與配音](https://ao-buta.com/tv/staffcast/)。依第 8 集八月時的學年與生日推算歲數，非官網直列。牧之原翔子按雨中遇見的國一生填寫，4 月 10 日、150 公分。官網另列在七里濱遇到的同名人物，160 公分、年級與生日不明。兩份資料不互相補值。

[1 圖書館與月台](https://ao-buta.com/tv/story/01.html)、[2 藤澤與七里濱](https://ao-buta.com/tv/story/02.html)、[3 被忘記的名字](https://ao-buta.com/tv/story/03.html)、[4 重複的一天](https://ao-buta.com/tv/story/04.html)、[5 以交往作為掩護](https://ao-buta.com/tv/story/05.html)、[6 學期的最後一天](https://ao-buta.com/tv/story/06.html)、[7 兩位理央](https://ao-buta.com/tv/story/07.html)、[8 各自的煩惱](https://ao-buta.com/tv/story/08.html)。以第 8 集為界，保留各人對異常現象的認知差異，不使用劇場版解釋。人格、內心推測、語氣示例及第一人稱觀點為二創。

©2018 鴨志田 一／ＫＡＤＯＫＡＷＡ　アスキー・メディアワークス／青ブタ Project。分集劇照採官網原檔，權利歸原權利人，另行公開散布授權尚未核實，未納入程式授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 梓川咲太 | /avatars/aobuta-sakuta.jpg | [第 8 集・分集劇照 1](https://ao-buta.com/tv/assets/img/story/08/01.jpg) |
| 櫻島麻衣 | /avatars/aobuta-mai.jpg | [第 6 集・分集劇照 2](https://ao-buta.com/tv/assets/img/story/06/02.jpg) |
| 牧之原翔子 | /avatars/aobuta-shoko.jpg | [第 7 集・分集劇照 3](https://ao-buta.com/tv/assets/img/story/07/03.jpg) |
| 古賀朋繪 | /avatars/aobuta-tomoe.jpg | [第 5 集・分集劇照 1](https://ao-buta.com/tv/assets/img/story/05/01.jpg) |
| 雙葉理央 | /avatars/aobuta-rio.jpg | [第 3 集・分集劇照 3](https://ao-buta.com/tv/assets/img/story/03/03.jpg) |

## 五等分的新娘｜2019 年電視動畫第一季

TBS 官網的角色介紹與日語配音見 [上杉風太郎](https://www.tbs.co.jp/anime/5hanayome/1st/chara/)、[中野一花](https://www.tbs.co.jp/anime/5hanayome/1st/chara/chara_ichika.html)、[中野二乃](https://www.tbs.co.jp/anime/5hanayome/1st/chara/chara_nino.html)、[中野三玖](https://www.tbs.co.jp/anime/5hanayome/1st/chara/chara_miku.html)、[中野四葉](https://www.tbs.co.jp/anime/5hanayome/1st/chara/chara_yotsuba.html)、[中野五月](https://www.tbs.co.jp/anime/5hanayome/1st/chara/chara_itsuki.html)。依劇中高二學年估算約 16 至 17 歲，人物頁未列精確歲數。

[1 家教](https://www.tbs.co.jp/anime/5hanayome/1st/story/story01.html)、[2 屋頂](https://www.tbs.co.jp/anime/5hanayome/1st/story/story02.html)、[3 料理](https://www.tbs.co.jp/anime/5hanayome/1st/story/story03.html)、[4 煙火大會](https://www.tbs.co.jp/anime/5hanayome/1st/story/story04.html)、[5 試鏡](https://www.tbs.co.jp/anime/5hanayome/1st/story/story05.html)、[6 期中考前](https://www.tbs.co.jp/anime/5hanayome/1st/story/story06.html)、[7 成績與約定](https://www.tbs.co.jp/anime/5hanayome/1st/story/story07.html)、[8 四葉的謊言](https://www.tbs.co.jp/anime/5hanayome/1st/story/story08.html)、[9 營火傳說](https://www.tbs.co.jp/anime/5hanayome/1st/story/story09.html)、[10 試膽大會](https://www.tbs.co.jp/anime/5hanayome/1st/story/story10.html)、[11 倉庫](https://www.tbs.co.jp/anime/5hanayome/1st/story/story11.html)、[12 林間學校最後一天](https://www.tbs.co.jp/anime/5hanayome/1st/story/)。以高二林間學校為界，不採用婚禮預示來補人物當下知道的事，內心分析及說話示例為二創。

©春場ねぎ・講談社／「五等分の花嫁」製作委員会。TBS 官網分集靜幀保留原檔，頭像位置以 CSS 調整。未另行確認公開轉載授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 上杉風太郎 | /avatars/gotoubun-futaro.png | [第 3 集・分集劇照 2](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story03/02.png) |
| 中野一花 | /avatars/gotoubun-ichika.png | [第 11 集・分集劇照 1](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story11/01.png) |
| 中野二乃 | /avatars/gotoubun-nino.png | [第 7 集・分集劇照 3](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story07/03.png) |
| 中野三玖 | /avatars/gotoubun-miku.png | [第 2 集・分集劇照 1](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story02/01.png) |
| 中野四葉 | /avatars/gotoubun-yotsuba.png | [第 3 集・分集劇照 1](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story03/01.png) |
| 中野五月 | /avatars/gotoubun-itsuki.png | [第 4 集・分集劇照 4](https://www.tbs.co.jp/anime/5hanayome/1st/story/img/story04/04.png) |

## 【我推的孩子】｜2023 年電視動畫第一季

[製作與配音](https://ichigoproduction.com/Season1/staffcast/)及官網人物頁 [星野愛](https://ichigoproduction.com/Season1/chara/index.html)、[星野阿奎亞](https://ichigoproduction.com/Season1/chara/aqua.html)、[星野露比](https://ichigoproduction.com/Season1/chara/ruby.html)、[有馬佳奈](https://ichigoproduction.com/Season1/chara/kana.html)、[黑川茜](https://ichigoproduction.com/Season1/chara/akane.html)、[MEM啾](https://ichigoproduction.com/Season1/chara/memcho.html)。星野愛依第 1 集二十歲生日，MEM 啾依第 9 集向事務所說明的實齡。宣傳用的高三身分另記。阿奎亞與露比採高一，佳奈和茜是高二，年齡依學年推算。阿奎亞署青少年時期的日語配音。

[1 愛與雙胞胎](https://ichigoproduction.com/Season1/story/01.html)、[2 事務所重啟](https://ichigoproduction.com/Season1/story/02.html)、[3 漫改劇](https://ichigoproduction.com/Season1/story/03.html)、[4 還給原作的結局](https://ichigoproduction.com/Season1/story/04.html)、[5 邀請佳奈](https://ichigoproduction.com/Season1/story/05.html)、[6 實境節目](https://ichigoproduction.com/Season1/story/06.html)、[7 幕後影片](https://ichigoproduction.com/Season1/story/07.html)、[8 表演與觀察](https://ichigoproduction.com/Season1/story/08.html)、[9 新團員](https://ichigoproduction.com/Season1/story/09.html)、[10 誰站中間](https://ichigoproduction.com/Season1/story/10.html)、[11 日本偶像音樂祭](https://ichigoproduction.com/Season1/story/11.html)。人物各自所知以第一季為界，對話、主觀視角與心理分析為二創。星野愛不回顧自己身後的事。

©赤坂アカ×横槍メンゴ／集英社・【推しの子】製作委員会。保留官網分集劇照原檔，調整 CSS 取景。未另行確認公開轉載授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 星野愛 | /avatars/oshi-ai.jpg | [第 1 集・分集劇照 1](https://ichigoproduction.com/Season1/core_sys/images/contents/00000025/block/00000069/00000065.jpg?1764310246) |
| 星野阿奎亞 | /avatars/oshi-aqua.jpg | [第 7 集・分集劇照 3](https://ichigoproduction.com/Season1/core_sys/images/contents/00000031/block/00000104/00000103.jpg?1764310246) |
| 星野露比 | /avatars/oshi-ruby.jpg | [第 2 集・分集劇照 6](https://ichigoproduction.com/Season1/core_sys/images/contents/00000026/block/00000074/00000076.jpg?1764310246) |
| 有馬佳奈 | /avatars/oshi-kana.jpg | [第 8 集・分集劇照 5](https://ichigoproduction.com/Season1/core_sys/images/contents/00000032/block/00000110/00000111.jpg?1764310246) |
| 黑川茜 | /avatars/oshi-akane.jpg | [第 6 集・分集劇照 5](https://ichigoproduction.com/Season1/core_sys/images/contents/00000030/block/00000098/00000099.jpg?1764310246) |
| MEM啾 | /avatars/oshi-memcho.jpg | [第 9 集・分集劇照 2](https://ichigoproduction.com/Season1/core_sys/images/contents/00000033/block/00000116/00000114.jpg?1764310246) |

## 藥師少女的獨語｜電視動畫第 1 至 29 集

[第一季](https://kusuriyanohitorigoto.jp/season1/)、[第二季製作與配音](https://kusuriyanohitorigoto.jp/season2/staffcast/)及人物介紹 [貓貓](https://kusuriyanohitorigoto.jp/season2/character/)、[壬氏](https://kusuriyanohitorigoto.jp/season2/character/index2.php)、[高順](https://kusuriyanohitorigoto.jp/season2/character/index3.php)、[玉葉妃](https://kusuriyanohitorigoto.jp/season2/character/index4.php)、[梨花妃](https://kusuriyanohitorigoto.jp/season2/character/index5.php)、[小蘭](https://kusuriyanohitorigoto.jp/season2/character/index8.php)、[子翠](https://kusuriyanohitorigoto.jp/season2/character/index12.php)、[羅漢](https://kusuriyanohitorigoto.jp/season2/character/index11.php)。後續集數才揭露的身份不放入本次故事。人格分析、對話和關係中的個人感受是二創。

[1 布條](https://kusuriyanohitorigoto.jp/season1/episodes/1.html)、[2 試膳](https://kusuriyanohitorigoto.jp/season1/episodes/2.html)、[3 城牆](https://kusuriyanohitorigoto.jp/season1/episodes/3.html)、[4 水晶宮](https://kusuriyanohitorigoto.jp/season1/episodes/4.html)、[5 園遊會前](https://kusuriyanohitorigoto.jp/season1/episodes/5.html)、[6 宴席](https://kusuriyanohitorigoto.jp/season1/episodes/6.html)、[7 髮簪](https://kusuriyanohitorigoto.jp/season1/episodes/7.html)、[8 回家](https://kusuriyanohitorigoto.jp/season1/episodes/8.html)、[9 外廷訃報](https://kusuriyanohitorigoto.jp/season1/episodes/9.html)、[10 柘榴宮](https://kusuriyanohitorigoto.jp/season1/episodes/10.html)、[11 風明](https://kusuriyanohitorigoto.jp/season1/episodes/11.html)、[12 解職](https://kusuriyanohitorigoto.jp/season1/episodes/12.html)、[13 回宮](https://kusuriyanohitorigoto.jp/season1/episodes/13.html)、[14 授課](https://kusuriyanohitorigoto.jp/season1/episodes/14.html)、[15 家宴](https://kusuriyanohitorigoto.jp/season1/episodes/15.html)、[16 工匠](https://kusuriyanohitorigoto.jp/season1/episodes/16.html)、[17 變裝](https://kusuriyanohitorigoto.jp/season1/episodes/17.html)、[18 來客](https://kusuriyanohitorigoto.jp/season1/episodes/18.html)、[19 祭場](https://kusuriyanohitorigoto.jp/season1/episodes/19.html)、[20 祭具](https://kusuriyanohitorigoto.jp/season1/episodes/20.html)、[21 翡翠宮](https://kusuriyanohitorigoto.jp/season1/episodes/21.html)、[22 藍玫瑰](https://kusuriyanohitorigoto.jp/season1/episodes/22.html)、[23 象棋](https://kusuriyanohitorigoto.jp/season1/episodes/23.html)、[24 鳳仙](https://kusuriyanohitorigoto.jp/season1/episodes/24.html)、[25 小貓](https://kusuriyanohitorigoto.jp/season2/episodes/25.php)、[26 商隊](https://kusuriyanohitorigoto.jp/season2/episodes/26.php)、[27 北林](https://kusuriyanohitorigoto.jp/season2/episodes/27.php)、[28 鏡子](https://kusuriyanohitorigoto.jp/season2/episodes/28.php)、[29 月精靈](https://kusuriyanohitorigoto.jp/season2/episodes/29.php)。分集名稱為本表索引。另用[分集紀錄](https://en.wikipedia.org/wiki/List_of_The_Apothecary_Diaries_episodes)交叉核對第 23 至 29 集。

年齡另參照[日文](https://ja.wikipedia.org/wiki/薬屋のひとりごと)和[中文](https://zh.wikipedia.org/zh-tw/藥師少女的獨語)百科的原作人物條目，屬二手資料。貓貓、玉葉妃及小蘭標故事初期，壬氏只列對外說法。高順兩份資料分列 36 和 37 歲，未能核實基準時點。梨花妃、子翠採人物參考歲數，羅漢只標成年。均不填作第 29 集確定實齡。子翠以本集對外稱呼列名，參考資料內含後續身分劇透。

©日向夏・イマジカインフォス／「薬屋のひとりごと」製作委員会。保留官網劇照原始 JPEG，以 CSS 調整取景。未另行確認公開轉載授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 貓貓 | /avatars/kusuri-maomao.jpg | [第 1 集・分集劇照 1](https://kusuriyanohitorigoto.jp/season1/episodes/img/1/1.jpg) |
| 壬氏 | /avatars/kusuri-jinshi.jpg | [第 3 集・分集劇照 1](https://kusuriyanohitorigoto.jp/season1/episodes/img/3/1.jpg) |
| 高順 | /avatars/kusuri-gaoshun.jpg | [第 14 集・分集劇照 6](https://kusuriyanohitorigoto.jp/season1/episodes/img/14/6.jpg) |
| 玉葉妃 | /avatars/kusuri-gyokuyou.jpg | [第 2 集・分集劇照 2](https://kusuriyanohitorigoto.jp/season1/episodes/img/2/2.jpg) |
| 梨花妃 | /avatars/kusuri-lihua.jpg | [第 22 集・分集劇照 6](https://kusuriyanohitorigoto.jp/season1/episodes/img/22/6.jpg) |
| 小蘭 | /avatars/kusuri-xiaolan.jpg | [第 26 集・分集劇照 5](https://kusuriyanohitorigoto.jp/season2/episodes/img/26/5.jpg) |
| 子翠 | /avatars/kusuri-shisui.jpg | [第 25 集・分集劇照 1](https://kusuriyanohitorigoto.jp/season2/episodes/img/25/1.jpg) |
| 羅漢 | /avatars/kusuri-lakan.jpg | [第 16 集・分集劇照 5](https://kusuriyanohitorigoto.jp/season1/episodes/img/16/5.jpg) |

## 紫羅蘭永恆花園｜2018 年電視動畫

[製作與配音](https://tv.violet-evergarden.jp/staffcast/)、[人物介紹](https://tv.violet-evergarden.jp/character/)、[世界設定](https://tv.violet-evergarden.jp/world/)、[第 1 至 13 集劇情與劇照](https://tv.violet-evergarden.jp/story/)。基爾伯特採第 8、9 集回憶裡的戰時視角。其餘四人以第 13 集航空祭為界。貝內迪克特取第 12 集雙人照右側的郵差。未將小說外傳或劇場版後日談當成電視版已發生的經歷。人物解讀、個人感受與對話為二創。

[日文人物資料](https://ja.wikipedia.org/wiki/ヴァイオレット・エヴァーガーデン)記薇爾莉特在電視版初登場約十四歲，並記基爾伯特初遇她時的年齡。基爾伯特二十九、克勞迪亞三十一只依[中文人物資料](https://zh.wikipedia.org/zh-tw/紫羅蘭永恆花園)另註，沒有套用到每個回憶片段。官網人物介紹未列五人的生日與歲數。嘉德麗雅、貝內迪克特只記劇中階段。上述補充資料混有其他版本內容及劇透。

©暁佳奈・京都アニメーション／ヴァイオレット・エヴァーガーデン製作委員会。保留官網 JPEG 原圖，以 CSS 調整卡片取景。未另行確認公開轉載授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 薇爾莉特 | /avatars/violet-violet.jpg | [第 7 集・分集劇照 3](https://tv.violet-evergarden.jp/img/story/07/03.jpg) |
| 基爾伯特 | /avatars/violet-gilbert.jpg | [第 8 集・分集劇照 1](https://tv.violet-evergarden.jp/img/story/08/01.jpg) |
| 克勞迪亞 | /avatars/violet-claudia.jpg | [第 1 集・分集劇照 3](https://tv.violet-evergarden.jp/img/story/01/03.jpg) |
| 嘉德麗雅 | /avatars/violet-cattleya.jpg | [第 2 集・分集劇照 5](https://tv.violet-evergarden.jp/img/story/02/05.jpg) |
| 貝內迪克特 | /avatars/violet-benedict.jpg | [第 12 集・分集劇照 1](https://tv.violet-evergarden.jp/img/story/12/01.jpg) |

## 魔法少女小圓｜《始まりの物語／永遠の物語》TV Edition

[動畫官網與製作名單](https://www.madoka-magica.com/tv/#staffcast)、[六人身分、學年與配音](https://www.madoka-magica.com/tv/character/)。下列劇照和分集標示一律採用這一版的 11 集順序。麻美在第 2 集醫院結界內、沙耶香至第 7 集車站、杏子至第 8 集與小圓呼喚好友。小圓、焰、丘比至第 10 集風暴來臨。[原電視動畫分集整理](https://en.wikipedia.org/wiki/List_of_Puella_Magi_Madoka_Magica_episodes)用於交叉核對麻美車禍、杏子家族與輪迴等前史，未將精簡版的分集說明當作完整逐字稿。各自的記憶有別，未套用第 11 集的結局和其他篇章。

[1 轉學生](https://www.madoka-magica.com/tv/story/?id=01)、[2 醫院](https://www.madoka-magica.com/tv/story/?id=02)、[3 代價](https://www.madoka-magica.com/tv/story/?id=03)、[4 琴聲](https://www.madoka-magica.com/tv/story/?id=4)、[5 天橋](https://www.madoka-magica.com/tv/story/?id=5)、[6 教堂](https://www.madoka-magica.com/tv/story/?id=6)、[7 車站](https://www.madoka-magica.com/tv/story/?id=7)、[8 呼喚](https://www.madoka-magica.com/tv/story/?id=8)、[9 最初的相識](https://www.madoka-magica.com/tv/story/?id=9)、[10 風暴](https://www.madoka-magica.com/tv/story/?id=10)。圓、焰與沙耶香同班，麻美高一學年，約數只作一般日本學年參照，沒有用輪迴次數給焰增齡。杏子未填具體歲數，丘比無人類年齡。主觀感受、性格詮釋及語氣為二創。

©Magica Quartet/Aniplex,Madoka Project。官網列明不得擅自使用網站著作，未另行確認公開轉載授權。下表逐人註明外部劇照與分集索引，不在站內存放原圖。

| 人物 | 官網分集 | 劇照原頁 |
|---|---|---|
| 鹿目圓 | [第 1 集](https://www.madoka-magica.com/tv/story/?id=01) | [劇照 5](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4260_photo_1759642164977255678) |
| 曉美焰 | [第 1 集](https://www.madoka-magica.com/tv/story/?id=01) | [劇照 2](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4260_photo_1759642161500229686) |
| 巴麻美 | [第 2 集](https://www.madoka-magica.com/tv/story/?id=02) | [劇照 5](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4263_photo_1760594463950884051) |
| 美樹沙耶香 | [第 4 集](https://www.madoka-magica.com/tv/story/?id=4) | [劇照 3](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4300_photo_1761890088351342893) |
| 佐倉杏子 | [第 8 集](https://www.madoka-magica.com/tv/story/?id=8) | [劇照 2](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4320_photo_1764247649470854631) |
| 丘比 | [第 5 集](https://www.madoka-magica.com/tv/story/?id=5) | [劇照 3](https://www.madoka-magica.com/tv/story/SYS/CONTENTS/story_4301_photo_1762394637255377763) |

頭像採 [Bangumi 動畫人物條目](https://api.bgm.tv/v0/subjects/9717/characters)，保留官網分集連結。轉載授權未另核實。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 鹿目圓 | /avatars/madoka-madoka.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/2f/95/10439_crt_gwR7m.jpg) |
| 曉美焰 | /avatars/madoka-homura.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/b6/ba/10440_crt_2J4ir.jpg) |
| 巴麻美 | /avatars/madoka-mami.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/52/4b/10441_crt_OrxM5.jpg) |
| 美樹沙耶香 | /avatars/madoka-sayaka.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/90/a0/10445_crt_54DYk.jpg) |
| 佐倉杏子 | /avatars/madoka-kyoko.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/09/88/10672_crt_6m0ib.jpg) |
| 丘比 | /avatars/madoka-kyubey.jpg | [Bangumi 動畫人物條目圖](https://lain.bgm.tv/pic/crt/l/f9/83/10446_crt_GU53h.jpg?r=1789208450) |

## 排球少年｜電視動畫四季及東京都代表決定賽

[第 1 季](https://haikyu.jp/season1/)、[第 2 季](https://haikyu.jp/season2/)、[第 3 季](https://haikyu.jp/season3/)、[第 4 季及陸 VS 空](https://haikyu.jp/season4/)。角色、配音、分集簡介和動畫劇照依各季官網整理。人物資料對應官網各季的[第一季](https://haikyu.jp/c/themes/h/assets/js/data.season1.js)、[第二季](https://haikyu.jp/c/themes/h/assets/js/data.season2.js)、[第三季](https://haikyu.jp/c/themes/h/assets/js/data.season3.js)、[第四季](https://haikyu.jp/c/themes/h/assets/js/data.season4.js)資料檔。各人身高保留資料所在季。依一般日本學制和生日推算一月春高時的年齡，全員生日在四至十二月之間。未當成官方明列的實歲。

內容停在第四季第 25 集對音駒開賽前。代表資格與練習賽分開。人物姓名、球衣、球路和喜好另參考[日文人物資料](https://ja.wikipedia.org/wiki/ハイキュー!!)與[第四季分集資料](https://en.wikipedia.org/wiki/Haikyu!!_season_4)。資料頁含後續劇透，未採用畢業後的經歷。內心、關係感想、語氣與對話屬二創。

©古舘春一／集英社・「ハイキュー!!」製作委員会・MBS。保留原始 JPEG，用 CSS 控制取景。岩泉一在第二季第 23 集劇照左側，木兔光太郎在第四季第 16 集劇照右側，赤葦京治在第四季第 9 集劇照右側，宮治在第四季第 25 集劇照左側。未另行確認公開轉載授權。

| 人物 | 檔案 | 分集畫面 |
|---|---|---|
| 日向翔陽 | /avatars/haikyu-hinata.jpg | [第 4 季第 9 集・分集劇照 5](https://haikyu.jp/c/themes/h/assets/img/season4/story/story9-5.jpg) |
| 影山飛雄 | /avatars/haikyu-kageyama.jpg | [第 4 季第 9 集・分集劇照 6](https://haikyu.jp/c/themes/h/assets/img/season4/story/story9-6.jpg) |
| 月島螢 | /avatars/haikyu-tsukishima.jpg | [第 3 季第 4 集・分集劇照 1](https://haikyu.jp/c/themes/h/assets/img/season3/story/story4-1.jpg) |
| 山口忠 | /avatars/haikyu-yamaguchi.jpg | [第 2 季第 22 集・分集劇照 1](https://haikyu.jp/c/themes/h/assets/img/season2/story/story22-1.jpg) |
| 及川徹 | /avatars/haikyu-oikawa.jpg | [第 2 季第 20 集・分集劇照 2](https://haikyu.jp/c/themes/h/assets/img/season2/story/story20-2.jpg) |
| 岩泉一 | /avatars/haikyu-iwaizumi.jpg | [第 2 季第 23 集・分集劇照 3](https://haikyu.jp/c/themes/h/assets/img/season2/story/story23-3.jpg) |
| 孤爪研磨 | /avatars/haikyu-kenma.jpg | [第 4 季第 17 集・分集劇照 1](https://haikyu.jp/c/themes/h/assets/img/season4/story/story17-1.jpg) |
| 黑尾鐵朗 | /avatars/haikyu-kuroo.jpg | [第 4 季第 17 集・分集劇照 2](https://haikyu.jp/c/themes/h/assets/img/season4/story/story17-2.jpg) |
| 木兔光太郎 | /avatars/haikyu-bokuto.jpg | [第 4 季第 16 集・分集劇照 2](https://haikyu.jp/c/themes/h/assets/img/season4/story/story16-2.jpg) |
| 赤葦京治 | /avatars/haikyu-akaashi.jpg | [第 4 季第 9 集・分集劇照 4](https://haikyu.jp/c/themes/h/assets/img/season4/story/story9-4.jpg) |
| 宮侑 | /avatars/haikyu-atsumu.jpg | [第 4 季第 21 集・分集劇照 6](https://haikyu.jp/c/themes/h/assets/img/season4/story/story21-6.jpg) |
| 宮治 | /avatars/haikyu-osamu.jpg | [第 4 季第 25 集・分集劇照 2](https://haikyu.jp/c/themes/h/assets/img/season4/story/story25-2.jpg) |
| 北信介 | /avatars/haikyu-kita.jpg | [第 4 季第 20 集・分集劇照 3](https://haikyu.jp/c/themes/h/assets/img/season4/story/story20-3.jpg) |
| 牛島若利 | /avatars/haikyu-ushijima.jpg | [第 3 季第 9 集・分集劇照 2](https://haikyu.jp/c/themes/h/assets/img/season3/story/story9-2.jpg) |
| 天童覺 | /avatars/haikyu-tendou.jpg | [第 3 季第 3 集・分集劇照 1](https://haikyu.jp/c/themes/h/assets/img/season3/story/story3-1.jpg) |

## 記憶管理局｜記憶管理局

[嗶哩嗶哩《記憶管理局》正片、短片與角色 PV](https://www.bilibili.com/bangumi/media/md23774118)。依七集動畫本篇整理，含結局資訊。配角僅收錄可核實的出場線索，個性及回答為演繹。劇照與角色宣傳片封面來自嗶哩嗶哩，另有 Bangumi 條目圖。
核對[播出頁分集與 PV 索引](https://api.bilibili.com/pgc/view/web/season?season_id=73957)、[長篇人物](https://api.bgm.tv/v0/subjects/358568/characters)、[短片](https://bgm.tv/subject/316037)及[角色設定與分集配音整理](https://zh.moegirl.org.cn/记忆管理局)，另參考[關潮個人條目](https://zh.moegirl.org.cn/关潮)和委託提供的角色設定。關潮 24 歲、不腐與十字星的署名來自後者的社群整理，十字星另有不同署名，仍待片尾確認。只列出場集數的配角不推定其親屬、來歷或結局。同集與同類索引不代表相識。B 站宣傳圖片與 Bangumi 角色條目圖權利歸相關權利人，未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 關潮 | /avatars/fm-guanchao.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/066a0c96c59b2fa7739146d75b6df7dbdf838dcb.png) |
| 方糖 | /avatars/fm-fangtang.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/193f1824d0c12b1fda9f72341bc0869e50652ad9.png) |
| 百重 | /avatars/fm-baizhong.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/3764bbe3e6b341fac1ef9ef506f1e4c6760085a4.png) |
| 千鈞 | /avatars/fm-qianjun.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/b0c39b34a500ff35016c03c7376117d22abd6474.png) |
| 不腐 | /avatars/fm-bufu.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/9c4c5826998a6d07aaf1e0f7cb20491040c737f6.png) |
| 小一 | /avatars/fm-xiaoyi.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/2c50906543029ebf54eac6a06b62badb15f30244.png) |
| 大荒謬頭目 | /avatars/fm-absurd.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/c65dda99ea39e39593ddea437b67659d06ceecf6.png) |
| 十字星 | /avatars/fm-cross.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/accbddea23bd33bae4f3f517450d592cbbcc3225.png) |
| 灰火 | /avatars/fm-ash.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/679fac2087df164b416bce4b3a2569e018ed4f0d.png) |
| 燃燈 | /avatars/fm-lamp.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/a62dbbfe4717281897bb92b6d0c60de9c0613da5.png) |
| 主角光環 | /avatars/fm-halo.png | [B站分集或角色宣傳片封面](https://i0.hdslb.com/bfs/archive/18d4c0a60e46adbd585a4a4db5577c1575f43d5b.png) |
| 何明爍 | /avatars/fm-ming.jpg | [Bangumi 人物條目圖](https://lain.bgm.tv/pic/crt/l/43/b9/218152_crt_1O4TH.jpg?r=1785329591) |
| K7 | /avatars/fm-kseven.jpg | [Bangumi 人物條目圖](https://lain.bgm.tv/pic/crt/l/02/45/218477_crt_KE4EK.jpg) |
| 跑跑 | /avatars/fm-paopao.jpg | [Bangumi 人物條目圖](https://lain.bgm.tv/pic/crt/l/92/7d/218478_crt_h0N5M.jpg) |
| 阿衡 | /avatars/fm-aheng.jpg | [Bangumi 人物條目圖](https://lain.bgm.tv/pic/crt/l/26/69/218479_crt_2a83T.jpg) |
| 秦王 | /avatars/fm-qin.jpg | [Bangumi 人物條目圖](https://lain.bgm.tv/pic/crt/l/87/53/218480_crt_3Cr39.jpg) |
| 熊婆婆 | /avatars/fm-granny.jpg | [第5集・百重回憶中的熊婆婆](https://bimp.hdslb.com/videoshotpvhdboss/40900300720_vofjcb-0002.jpg#xywh=2880,810,480,270) |
| 機車男 | /avatars/fm-rider.jpg | [第5集・機車男・雨中側臉](https://bimp.hdslb.com/videoshotpvhdboss/40900300720_vofjcb-0001.jpg#xywh=2400,1350,480,270) |
| 關潮父親 | /avatars/fm-father.jpg | [第6集・關潮回家時的父親背影](https://bimp.hdslb.com/videoshotpvhdboss/41123187478_qxpx9b-0001.jpg#xywh=3360,2430,480,270) |
| 馬力強 | /avatars/fm-ma.jpg | [第6集・遊戲場景代圖，馬力強本人造型待核](https://bimp.hdslb.com/videoshotpvhdboss/41123187478_qxpx9b-0001.jpg#xywh=1440,1350,480,270) |
| 大荒謬A | /avatars/fm-membera.jpg | [第1集・大荒謬成員持圖畫面，A、B 對應未核實](https://bimp.hdslb.com/videoshotpvhdboss/40994211366_6tsr1b-0002.jpg#xywh=2880,1620,480,270) |
| 大荒謬B | /avatars/fm-memberb.jpg | [第1集・大荒謬面具特寫，A、B 對應未核實](https://bimp.hdslb.com/videoshotpvhdboss/40994211366_6tsr1b-0002.jpg#xywh=3360,1890,480,270) |

## 地縛少年花子君｜地縛少年花子君

[TBS 電視動畫第一季分集故事](https://www.tbs.co.jp/anime/hanakokun/1st/story/)。故事以第一季為界，年齡區間依日本學年推算，怪異依外貌或生前階段記述。採用動畫分集劇照及官方人物頭像。
[第一季動畫](https://www.tbs.co.jp/anime/hanakokun/1st/)與[衍生動畫角色介紹](https://www.tbs.co.jp/anime/hanakokun/character/)。權利歸あいだいろ／SQUARE ENIX 及動畫製作委員會，尚未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 花子君 | /avatars/hanako-hanako.jpg | [電視動畫第 1 話劇照 4](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story01/04.jpg) |
| 八尋寧寧 | /avatars/hanako-nene.jpg | [電視動畫第 5 話劇照 3](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story05/03.jpg) |
| 源光 | /avatars/hanako-kou.jpg | [電視動畫第 7 話劇照 1](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story07/01.jpg) |
| 源輝 | /avatars/hanako-teru.jpg | [電視動畫第 12 話劇照 4](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story12/04.jpg) |
| 柚木司 | /avatars/hanako-tsukasa.png | [放學後少年花子君官網角色頭像](https://www.tbs.co.jp/anime/hanakokun/character/img/chara_nav_07@2x.png) |
| 三葉惣助 | /avatars/hanako-mitsuba.jpg | [電視動畫第 11 話劇照 3](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story11/03.jpg) |
| 七峰櫻 | /avatars/hanako-sakura.jpg | [電視動畫第 9 話劇照 1](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story09/01.jpg) |
| 日向夏彥 | /avatars/hanako-natsuhiko.jpg | [電視動畫第 9 話劇照 2](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story09/02.jpg) |
| 蒼井茜 | /avatars/hanako-akane.png | [放學後少年花子君官網角色頭像](https://www.tbs.co.jp/anime/hanakokun/character/img/chara_nav_11@2x.png) |
| 赤根葵 | /avatars/hanako-aoi.jpg | [電視動畫第 10 話劇照 4](https://www.tbs.co.jp/anime/hanakokun/1st/story/img/story10/04.jpg) |

## 世界計畫 Project SEKAI｜世界計畫 繽紛舞台！ feat. 初音未來

[SEGA 日版遊戲人物與團體介紹](https://pjsekai.sega.jp/character/index.html)。生日、身高、學校與配音取自遊戲官網 NOW 頁面，年齡依學年推算。使用各角色當期選單頭像。
[Leo/need](https://pjsekai.sega.jp/character/unite01/index.html)、[MORE MORE JUMP！](https://pjsekai.sega.jp/character/unite02/index.html)、[Vivid BAD SQUAD](https://pjsekai.sega.jp/character/unite03/index.html)、[Wonderlands×Showtime](https://pjsekai.sega.jp/character/unite04/index.html)、[25時、ナイトコードで。](https://pjsekai.sega.jp/character/unite05/index.html)。採遊戲主線及角色檔案，未混入劇場版。圖片權利屬 SEGA、Colorful Palette、Crypton Future Media 等權利人，未另核轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 宵崎奏 | /avatars/sekai-kanade.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite05/kanade/now/navi_icon.png.webp) |
| 朝比奈真冬 | /avatars/sekai-mafuyu.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite05/mafuyu/now/navi_icon.png.webp) |
| 東雲繪名 | /avatars/sekai-ena.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite05/ena/now/navi_icon.png.webp) |
| 曉山瑞希 | /avatars/sekai-mizuki.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite05/mizuki/now/navi_icon.png.webp) |
| 神代類 | /avatars/sekai-rui.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite04/rui/now/navi_icon.png.webp) |
| 天馬司 | /avatars/sekai-tsukasa.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite04/tsukasa/now/navi_icon.png.webp) |
| 鳳笑夢 | /avatars/sekai-emu.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite04/emu/now/navi_icon.png.webp) |
| 草薙寧寧 | /avatars/sekai-nene.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite04/nene/now/navi_icon.png.webp) |
| 東雲彰人 | /avatars/sekai-akito.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite03/akito/now/navi_icon.png.webp) |
| 青柳冬彌 | /avatars/sekai-toya.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite03/toya/now/navi_icon.png.webp) |
| 白石杏 | /avatars/sekai-an.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite03/an/now/navi_icon.png.webp) |
| 小豆澤心羽 | /avatars/sekai-kohane.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite03/kohane/now/navi_icon.png.webp) |
| 星乃一歌 | /avatars/sekai-ichika.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite01/ichika/now/navi_icon.png.webp) |
| 天馬咲希 | /avatars/sekai-saki.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite01/saki/now/navi_icon.png.webp) |
| 望月穗波 | /avatars/sekai-honami.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite01/honami/now/navi_icon.png.webp) |
| 日野森志步 | /avatars/sekai-shiho.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite01/shiho/now/navi_icon.png.webp) |
| 花里實乃理 | /avatars/sekai-minori.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite02/minori/now/navi_icon.png.webp) |
| 桐谷遙 | /avatars/sekai-haruka.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite02/haruka/now/navi_icon.png.webp) |
| 桃井愛莉 | /avatars/sekai-airi.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite02/airi/now/navi_icon.png.webp) |
| 日野森雫 | /avatars/sekai-shizuku.webp | [日版遊戲官網 NOW 人物索引](https://pjsekai.sega.jp/assets/data/webp/character/unite02/shizuku/now/navi_icon.png.webp) |

## VOCALOID／虛擬歌手｜VOCALOID／虛擬歌手

[Piapro Characters 角色資料](https://piapro.net/pages/character)。以歌手形象和發行沿革為主，涵蓋多種語音合成平台。採 Piapro 官方頭像及聲庫角色形象圖。
[IA](https://www.vocaloid.com/products/show/v3l_ia)、[OИE](https://zh.moegirl.org.cn/ONE(CeVIO))、[flower](https://zh.moegirl.org.cn/V_flower)、[GUMI](https://www.ssw.co.jp/characters/gumi/)、[重音テト](https://www.ah-soft.com/synth-v/teto/)。後五位的形象圖取自萌娘百科收錄的設定圖。歌手關係如為並列發行、聲庫比較或合唱示範，僅供索引，不視作固定人物劇情。各圖片歸原權利人，未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 初音未來 | /avatars/vocal-miku.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_miku.jpg) |
| 鏡音鈴 | /avatars/vocal-rin.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_rin.jpg) |
| 鏡音連 | /avatars/vocal-len.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_len.jpg) |
| 巡音流歌 | /avatars/vocal-luka.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_luka.jpg) |
| KAITO | /avatars/vocal-kaito.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_kaitov3.jpg) |
| MEIKO | /avatars/vocal-meiko.jpg | [虛擬歌手形象圖](https://piapro.net/images/btn_meikov3.jpg) |
| IA | /avatars/vocal-ia.png | [虛擬歌手形象圖](https://storage.moegirl.org.cn/moegirl/commons/4/49/VOCALOID_IA01.png!/fw/280?v=20231007131908) |
| OИE | /avatars/vocal-one.png | [虛擬歌手形象圖](https://storage.moegirl.org.cn/moegirl/commons/a/a8/ONE_-ARIA_ON_THE_PLANETES-111.png!/fw/244?v=20231007045635) |
| Vflower | /avatars/vocal-flower.png | [虛擬歌手形象圖](https://storage.moegirl.org.cn/moegirl/commons/d/de/V4_flower.png!/fw/245?v=20260209200202) |
| GUMI | /avatars/vocal-gumi.png | [虛擬歌手形象圖](https://storage.moegirl.org.cn/moegirl/commons/4/4a/GUMI.png!/fw/280?v=20211014051321) |
| 重音Teto | /avatars/vocal-teto.png | [虛擬歌手形象圖](https://storage.moegirl.org.cn/moegirl/commons/6/68/Teto_SV.png!/fw/200?v=20230422150820) |

## 原神｜原神

[原神官網角色](https://genshin.hoyoverse.com/zh-tw/character/mondstadt?char=0)。採遊戲角色故事與任務經歷。生日依人物檔案，年數和外貌分列，頭像採遊戲角色圖。
遊戲內「角色資料・故事」及魔神任務為人物脈絡。[Enka 角色索引](https://github.com/EnkaNetwork/API-docs/blob/master/store/characters.json)對照[繁中名稱](https://github.com/EnkaNetwork/API-docs/blob/master/store/loc.json)，圖片經 Enka 引用。散兵依更名後回憶採流浪者頭像。圖片權利屬原權利人，未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 鍾離 | /avatars/genshin-zhongli.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Zhongli.png) |
| 達達利亞 | /avatars/genshin-childe.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Tartaglia.png) |
| 魈 | /avatars/genshin-xiao.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Xiao.png) |
| 溫迪 | /avatars/genshin-venti.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Venti.png) |
| 散兵 | /avatars/genshin-wanderer.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Wanderer.png) |
| 楓原萬葉 | /avatars/genshin-kazuha.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Kazuha.png) |
| 艾爾海森 | /avatars/genshin-alhaitham.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Alhatham.png) |
| 卡維 | /avatars/genshin-kaveh.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Kaveh.png) |
| 那維萊特 | /avatars/genshin-neuvillette.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Neuvillette.png) |
| 萊歐斯利 | /avatars/genshin-wrio.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Wriothesley.png) |
| 芙寧娜 | /avatars/genshin-furina.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Furina.png) |
| 胡桃 | /avatars/genshin-hutao.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Hutao.png) |
| 納西妲 | /avatars/genshin-nahida.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Nahida.png) |
| 雷電將軍 | /avatars/genshin-shogun.png | [遊戲頭像（Enka）](https://enka.network/ui/UI_AvatarIcon_Shougun.png) |

## 崩壞：星穹鐵道｜崩壞：星穹鐵道

[星穹鐵道遊戲角色](https://hsr.hoyoverse.com/zh-tw/character)。經歷限遊戲 2.7 版與更早篇章，頭像依遊戲角色索引，年歲未定者列出人生階段或年代線索。
核對[繁中人物與圖檔索引](https://github.com/Mar-7th/StarRailRes/blob/master/index_new/cht/characters.json)。採初版丹恆與流螢本人的遊戲圖示，相關形態在卡內說明。圖片權利屬原權利人，未獨立確認轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 丹恆 | /avatars/hsr-dan.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1002.png) |
| 刃 | /avatars/hsr-blade.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1205.png) |
| 景元 | /avatars/hsr-jingyuan.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1204.png) |
| 砂金 | /avatars/hsr-aventurine.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1304.png) |
| 真理醫生 | /avatars/hsr-ratio.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1305.png) |
| 星期日 | /avatars/hsr-sunday.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1313.png) |
| 知更鳥 | /avatars/hsr-robin.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1309.png) |
| 卡芙卡 | /avatars/hsr-kafka.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1005.png) |
| 銀狼 | /avatars/hsr-wolf.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1006.png) |
| 流螢 | /avatars/hsr-firefly.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1310.png) |
| 黑天鵝 | /avatars/hsr-swan.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1307.png) |
| 黃泉 | /avatars/hsr-acheron.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1308.png) |
| 花火 | /avatars/hsr-sparkle.png | [遊戲頭像（StarRailRes）](https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/1306.png) |

## 絕區零｜絕區零

[絕區零代理人介紹](https://zenless.hoyoverse.com/zh-tw/character)。以遊戲第一季至 1.4 版及代理人故事為範圍。頭像使用遊戲內圓形人像，歲數未獲確認者以任職與就讀階段說明。
核對 [Enka 遊戲人物索引](https://github.com/EnkaNetwork/API-docs/blob/master/store/zzz/avatars.json)的 CircleIcon 與遊戲內初始代理人形象。角色圖權利歸原權利人，未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| 萊卡恩 | /avatars/zzz-lycaon.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle18.png) |
| 淺羽悠真 | /avatars/zzz-harumasa.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle35.png) |
| 星見雅 | /avatars/zzz-miyabi.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle13.png) |
| 月城柳 | /avatars/zzz-yanagi.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle31.png) |
| 艾蓮 | /avatars/zzz-ellen.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle21.png) |
| 妮可 | /avatars/zzz-nicole.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle12.png) |
| 朱鳶 | /avatars/zzz-zhu.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle23.png) |
| 青衣 | /avatars/zzz-qingyi.png | [遊戲頭像（Enka）](https://enka.network/ui/zzz/IconRoleCircle29.png) |

## 迪士尼扭曲仙境｜Disney Twisted-Wonderland

[Disney Twisted-Wonderland 遊戲英文角色頁](https://disneytwistedwonderland.com/characters/)。採遊戲主線，年齡、身高、生日與聲優取自英文官網，未列實歲者明示狀態。頭像取自日版遊戲官網選單。
[日版角色索引](https://twisted-wonderland.aniplex.co.jp/character/)與[角色選單資料](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/data/character_data.js)。英文官網的角色名字頁面依下方單名查詢。照片保留彩色原圖，以 CSS 取景。© Disney，未另行確認公開轉載授權。

| 人物 | 檔案 | 圖片來源 |
|---|---|---|
| Riddle | /avatars/twst-riddle.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/heartslabyul_chara_riddle_on@2x1.png) |
| Ace | /avatars/twst-ace.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/heartslabyul_chara_ace_on@2x1.png) |
| Deuce | /avatars/twst-deuce.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/heartslabyul_chara_deuce_on@2x1.png) |
| Leona | /avatars/twst-leona.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/savanaclaw_chara_leona_on@2x.png) |
| Azul | /avatars/twst-azul.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/octavinelle_chara_azul_on@2x1.png) |
| Jade | /avatars/twst-jade.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/octavinelle_chara_jade_on@2x1.png) |
| Floyd | /avatars/twst-floyd.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/octavinelle_chara_floyd_on@2x1.png) |
| Kalim | /avatars/twst-kalim.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/scarabia_chara_kalim_on@2x1.png) |
| Jamil | /avatars/twst-jamil.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/scarabia_chara_jamil_on@2x1.png) |
| Vil | /avatars/twst-vil.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/pomfiore_chara_vil_on@2x1.png) |
| Rook | /avatars/twst-rook.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/pomfiore_chara_rook_on@2x1.png) |
| Epel | /avatars/twst-epel.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/pomfiore_chara_epel_on@2x1.png) |
| Idia | /avatars/twst-idia.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/ignihyde_chara_idia_on@2x1.png) |
| Ortho | /avatars/twst-ortho.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/ignihyde_chara_ortho_on@2x1.png) |
| Malleus | /avatars/twst-malleus.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/diasomnia_chara_malleus_on@2x.png) |
| Lilia | /avatars/twst-lilia.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/diasomnia_chara_lilia_on@2x.png) |
| Silver | /avatars/twst-silver.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/diasomnia_chara_silver_on@2x.png) |
| Sebek | /avatars/twst-sebek.png | [日版遊戲官網人物選單](https://twisted-wonderland.aniplex.co.jp/wp-content/themes/violet/assets/images/characters/diasomnia_chara_sebek_on@2x.png) |

## 餘溫原創角色頭像

沈硯、江逾白、顧聞舟、沈凜、夏棠、朝倉湊、真田律、伊澤星也、雨宮岬、容曜、孟懷瑾、阮霽、杜蘅、岑朔、艾瑟蘭、赫爾、凌遙、陸刻及韓瑞俊的 WebP 頭像依各自原創外貌設定，以 OpenAI 圖像工具生成，作為《餘溫》的人物插畫。原有 SVG 字標保留供舊版使用。

## Natural Earth（旅行頁的海岸線與城市座標）

- 來源：[Natural Earth](https://www.naturalearthdata.com/)，資料檔取自 [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) `v5.1.2` 的 `geojson/`：`ne_110m_land`、`ne_50m_land`、`ne_50m_lakes`、`ne_10m_populated_places`。查核日期：2026-12-22。
- 授權：公有領域（[Terms of Use](https://www.naturalearthdata.com/about/terms-of-use/)：可自由使用、修改、散布，不要求署名）。
- 用在：`os/travel/land-110.mjs`、`os/travel/land-50.mjs`（海岸線與大湖，重新取樣後以差分編碼壓縮）、`os/travel/places.mjs`（城市名與大概座標）。由 `tools/travel/build-map.py` 產生；城市名另外整理過繁體用字與錯置的名稱，並手動補上約 100 個旅遊地點的座標。`os/travel/places-cn.mjs`（自動定位認城市用，補齊中國大陸的地級行政區）是自行整理的城市名與小數兩位以內的大概座標。
- 沒有使用國界資料。地球儀的著色程式、五款樣式與紀念卡都是餘溫自己畫的。
- 產生繁簡對照時用了 `opencc-python-reimplemented`（Apache-2.0），只在產生資料時執行，不隨網站發布。

## 芝芝 CHIZU（`chizu/`）用到的開源專案

查核日期：2026-12-23。授權全文都放在 `chizu/vendor/licenses/`，隨檔案一起散佈；全部放在自己的網站上，執行時不連外部 CDN。

| 專案 | 版本 | 授權 | 用在 |
|---|---|---|---|
| [Preact](https://github.com/preactjs/preact)（含 hooks） | 11.3.0 | MIT | 畫面元件（`chizu/vendor/preact.mjs`、`hooks.mjs`） |
| [Preact Signals](https://github.com/preactjs/signals) | 2.12.0／core 1.15.0 | MIT | 資料變了自動更新畫面（`signals.mjs`、`signals-core.mjs`） |
| [htm](https://github.com/developit/htm) | 3.1.1 | Apache-2.0 | 用樣板字串寫元件（`htm.mjs`） |
| [Lucide](https://lucide.dev/)（部分圖示源自 Feather，MIT） | 1.95.0 | ISC | 全站線條圖示（`chizu/icons/sprite.svg`，由 `tools/chizu-icons/build.mjs` 產生） |
| [Simple Icons](https://simpleicons.org/) | 16.41.0 | CC0-1.0 | 「連接應用程式」裡的服務標誌（`chizu/icons/brands.svg`）。標誌是各服務自己的商標，只用來指出連的是哪一個服務 |
| [Inter](https://github.com/rsms/inter) | 5.3.2（Fontsource） | OFL-1.1 | 英文與數字 |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | 5.3.1（Fontsource） | OFL-1.1 | 數據與程式碼 |
| [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC) | Fontsource | OFL-1.1 | 中文預設字體（切成小片，用到才下載） |
| [Huninn 粉圓](https://github.com/justfont/Huninn) | 5.3.2（Fontsource） | OFL-1.1 | 外觀 → 字體 |
| [Iansui 芫荽](https://github.com/ButTaiwan/iansui) | 5.3.2（Fontsource） | OFL-1.1 | 外觀 → 字體 |
| [Nunito](https://github.com/googlefonts/nunito) | 5.3.1（Fontsource） | OFL-1.1 | 搭配粉圓的英文 |

## 餘溫通話的人聲偵測

[Silero VAD v6.3](https://github.com/snakers4/silero-vad/tree/v6.3) 提供 16 kHz 人聲偵測權重。餘溫轉換權重的排列與儲存精度後，將其封裝在 `os/call-vad.wasm`。本機推論、測試和重新建置方式見 [工具說明](tools/call-vad/README.md)。[完整 MIT 授權](vendor/silero/LICENSE.txt) 隨應用程式提供。

Copyright (c) 2020-present Silero Team

## ESC-10 (offline evaluation only)

[Karol J. Piczak, ESC: Dataset for Environmental Sound Classification](https://github.com/karolpiczak/ESC-50), ACM Multimedia 2015. We use the ESC-10 subset under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). [Recording credits and original sources](https://github.com/karolpiczak/ESC-50/blob/master/LICENSE). The [test recipe](tools/call-vad/dialect/NOISE.md) resamples, repeats and scales locally supplied sounds, then mixes them with speech. The site distributes neither the source recordings nor the mixtures.

## ASCEND (offline evaluation only)

Holy Lovenia et al., [ASCEND: A Spontaneous Chinese-English Dataset for Code-switching in Multi-turn Conversation](https://huggingface.co/datasets/CAiRE/ASCEND/tree/737e9800ae31be9932ba8464c80366559bd28424), LREC 2022, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The optional [local benchmark](tools/call-vad/dialect/MIXED.md) selects mixed utterances, unpacks audio as PCM and normalizes reference transcripts for scoring. No recordings, transcripts or corpus files are distributed.

## Google FLEURS

[Google FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd) by Google and the FLEURS contributors, [Conneau et al. (2022)](https://arxiv.org/abs/2205.12446), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

WARMTH converted a subset of the public read-speech recordings to log-mel spectra, augmented the training examples, and fitted and quantized the optional language cues in `os/call-yue.wasm` and `os/call-lid.wasm`. Separate recordings were used to evaluate the local speech pipeline. No recordings, speaker data or transcripts from this dataset are included. See [data selection, changes and evaluation](tools/call-vad/dialect/README.md). The authors and Google do not endorse this use.

## 選用的裝置多語包

[SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall) by FunAudioLLM / FunASR, Alibaba Group. [FunASR Model License v1.1 and SenseVoiceSmall clarification](https://github.com/QwenAudio/SenseVoice/blob/main/MODEL_LICENSE.md).

「裝置多語」使用 [k2-fsa / sherpa-onnx 的 SenseVoiceSmall INT8 CTC 轉換版與詞表](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/tree/2365baeacb507f821a0c8120fcee3d484dba7a07)。使用者選擇下載才會取得原始轉換檔，網站原始碼沒有包含模型權重。餘溫另行實作前處理、逐段推論及解碼。[原始模型授權說明](https://huggingface.co/FunAudioLLM/SenseVoiceSmall/blob/3199c999659c4c8ebc379e58ac0855ef11a6c676/MODEL_LICENSE.md)適用於該模型與其衍生版本。

裝置多語的選用加速器 [encoder.c](tools/call-vad/sense/encoder.c) 使用 ONNX Runtime MLAS 的 Softmax 演算法及係數，適用下列 Microsoft MIT 授權。位置編碼使用 FreeBSD msun 經 musl 移植的單精度三角函數係數，授權聲明如下。

> Conversion to float by Ian Lance Taylor, Cygnus Support. Optimized by Bruce D. Evans.
> Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
> Developed at SunPro, a Sun Microsystems, Inc. business.
> Permission to use, copy, modify, and distribute this software is freely
> granted, provided that this notice is preserved.

[ONNX Runtime Web 1.31.1](https://github.com/microsoft/onnxruntime/tree/v1.31.1/js/web) © Microsoft Corporation, [MIT License](vendor/ort/LICENSE.txt). `vendor/ort` 包含該版本 npm 發行套件中未改動的 `ort.wasm.min.mjs` 與 `ort-wasm-simd-threaded.mjs`。選擇安裝時才向 jsDelivr 取得同一版本的 WebAssembly 執行檔。所有檔案的 SHA-256 會在安裝或發佈檢查時驗證。

## 餘溫通話的本機文字語言判斷

The model in `os/call-text.wasm` uses the text splits of [Google FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd) by Google and the FLEURS contributors ([Conneau et al., 2022](https://arxiv.org/abs/2205.12446)) and [MASSIVE 1.1](https://github.com/alexa/massive) ([FitzGerald et al., 2022](https://arxiv.org/abs/2204.08582)). Copyright Amazon.com Inc. or its affiliates. MASSIVE includes and localizes parts of [SLURP](https://github.com/pswietojanski/slurp) by Bastianelli, Vanzo, Swietojanski and Rieser ([2020](https://aclanthology.org/2020.emnlp-main.588/)).

These sources are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), including [SLURP's license](https://github.com/pswietojanski/slurp/blob/master/LICENSE.txt). We selected and normalized training transcripts, counted distinguishing character fragments, and encoded a limited set of numeric keys, language indices and quantized weights. These derived model weights are also available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source corpora, titles and authors remain credited to their respective contributors. No endorsement is implied. See [source versions, modifications and evaluation](tools/call-vad/polyglot/README.md).

## 練唱的美式英語讀音表

`os/finder/cmu-en.bin` 取自 [CMU Pronouncing Dictionary](https://www.speech.cs.cmu.edu/cgi-bin/cmudict) 公開的美式英語資料。Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved. [完整授權條文](vendor/cmudict/LICENSE)也附在解壓後的資料開頭。[再製步驟及修改說明](tools/call-vad/dialect/ENGLISH.md)。

## 選用的本機聲音斷句、語言初判與環境聲過濾

* [Pipecat Smart Turn v3.2 CPU](https://huggingface.co/pipecat-ai/smart-turn-v3/tree/f766f81d3cfdf7737ac64aad813d91bbfd56bf93)，BSD 2-Clause。[版本與測試資料出處](tools/call-vad/dialect/TURN.md)。
* [SpeechBrain ECAPA-TDNN](https://huggingface.co/speechbrain/lang-id-voxlingua107-ecapa/tree/0253049ae131d6a4be1c4f0d8b0ff483a0f8c8e9) 和 [krut42 的轉換](https://huggingface.co/krut42/voice-lid-ecapa-voxlingua107/tree/f050aac33e6908a2da7a74f6dde9790b79b69673)，[Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)。保留標籤順序，改用空格分隔。原訓練集為 Jörgen Valk 與 Tanel Alumäe 的 VoxLingua107，IEEE SLT 2021，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[模型出處與對照測試](tools/call-vad/dialect/LANGUAGES.md)。
* Google [YAMNet](https://github.com/tensorflow/models/tree/master/research/audioset/yamnet)，Apache License 2.0。採用 [bragigmbh 轉為 ONNX 的 15,600 樣本版本](https://huggingface.co/bragigmbh/yamnet-onnx/tree/7491847842ee104f8639d82e3b3d9df359bd03a9)。本機以 AudioSet 的類別順序判斷環境聲。詳見[限制與驗證方法](tools/call-vad/dialect/NOISE.md)。

以上三組模型均由使用者選擇後從原站下載。網站未散發訓練錄音。

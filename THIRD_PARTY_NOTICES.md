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

## mrdoob/three.js（WARMTH EATS 的 3D 料理、外賣袋與 Drink Lab）

- 版本：r187，自行用 esbuild 打包成 ES module：`vendor/three/three.min.js`（/preview/ 裡也有一份相同的）（含 `RoomEnvironment`、`mergeGeometries`、`mergeVertices`）。
- 這是 runtime dependency：`os/eats-3d.js` 以 `import * as T from '../vendor/three/three.min.js'` 使用。
- 授權：MIT，Copyright © 2010-2026 three.js authors。授權全文與著作權聲明放在 `vendor/three/LICENSE`，隨檔案一起散佈。
- 料理模型、貼圖、包裝圖案、餐廳標誌都是 WARMTH 自己用程式生成的原創內容，沒有使用 three.js 範例素材。

## 開場動畫 intro/index.html 與 os/Abyss.html

兩個檔案都是網站擁有者提供的同一個開場程式（五個主題與各自的音樂），`os/Abyss.html` 是它在 WARMTH OS 裡當開場層的版本。
這個單檔程式內含 three.js 的程式碼（MIT License，Copyright © 2010–2025 three.js authors），授權條款同上方 three.js 一節。

- `os/dream-wall/*.webp`：用這個開場程式畫出來的五張手機桌布（各主題的場景截圖），是網站擁有者自己的內容。
- `os/fonts/`：從開場程式內嵌的字體取出的子集，給手機主畫面、靈動島與提示訊息用：
  - Jost（`jost-*.woff2`）：Copyright 2020 The Jost Project Authors，SIL Open Font License 1.1，全文在 `os/fonts/OFL-Jost.txt`。
  - Cormorant Garamond（`cormorant-garamond-*.woff2`）：Copyright 2015 The Cormorant Project Authors，SIL Open Font License 1.1，全文在 `os/fonts/OFL-CormorantGaramond.txt`。

## 頭像框素材包（`os/frame-pack/`）

- 內容：16 個圓形頭像框（`f01`～`f16`）與 12 張對話泡泡貼紙（`s01`～`s12`）。
- 來源：網站擁有者提供的素材壓縮檔（「圓形遮罩 16 個」與 12 張貼紙），原本是在小紅書上分享的頭像框素材；著作權屬原創作者。
- 處理：裁掉透明邊、縮到最長邊 1024／512 像素、轉成 WebP；沒有改動圖案。
- 「粉色少女心」系列（`frame-pack.js` 裡的 `girly`）是參考同一份風格圖後，用頭像框工坊自己的形狀、材質與向量裝飾重新組合的原創款，沒有使用參考圖的像素。
- 如果原作者不同意在這裡使用，刪掉 `os/frame-pack/` 與 `frame-pack.js` 裡的 `PACK` 清單即可，其他頭像框不受影響。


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

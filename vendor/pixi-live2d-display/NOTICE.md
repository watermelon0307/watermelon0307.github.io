# vendor/pixi-live2d-display — 來源與授權

`cubism4.patched.min.js` 是餘溫的 Live2D 引擎（`os/l2d.js`）用的顯示函式庫，內容由三個部分組成：

| 部分 | 授權 | 來源 |
|---|---|---|
| pixi-live2d-display 0.4.0（`dist/cubism4.es.js`） | MIT，© 2020 Guan（本資料夾 `LICENSE`） | https://github.com/guansss/pixi-live2d-display |
| 乘色／屏幕色修補（`airi-cubism4.es.patch`，取自 moeru-ai/airi 的 `patches/pixi-live2d-display.patch` 裡 `dist/cubism4.es.js` 那一段） | MIT，© 2024-PRESENT Neko Ayaka | https://github.com/moeru-ai/airi |
| 上面那個套件編譯進去的 **Live2D Cubism Web Framework**（Copyright(c) Live2D Inc. All rights reserved.） | **Live2D Open Software License**（不是 MIT）；框架倉庫的授權說明原文在本資料夾 `CUBISM-FRAMEWORK-LICENSE.md` | https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html |

**不包含 Live2D Cubism Core。** Core（`live2dcubismcore.min.js`）是 Live2D 公司的專有軟體
（Live2D Proprietary Software License，https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html），
不放進這個倉庫：引擎在使用者同意之後，於執行期從官方網址
`https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js` 載入。

另外請留意 Cubism SDK Release License：最近一個會計年度營收達一千萬日圓以上的事業，發行使用 Cubism SDK 的內容前要另外取得授權
（https://www.live2d.com/en/download/cubism-sdk/release-license/）。這跟模型作者的授權是兩回事。

## 這個檔案是怎麼做出來的（可重做）

1. `npm i pixi-live2d-display@0.4.0`，取 `node_modules/pixi-live2d-display/dist/cubism4.es.js`。
2. `patch -p1 < airi-cubism4.es.patch`（讓每個網格的乘色、屏幕色傳進著色器；沒有這一步，用到 Cubism 4.2 乘色的模型會出現黑色或白色方塊）。
3. 把開頭四行 `import` 改成從全域 `PIXI` 取：
   `const { EventEmitter, url } = PIXI.utils; const { Matrix, Transform, Point, ObservablePoint, Texture, Container } = PIXI;`
   結尾的 `export { … }` 改成 `PIXI.live2d = Object.assign(PIXI.live2d || {}, { … })`，整個包進一個立即函式。
4. 遮罩分格（餘溫自己加的）：`CubismClippingManager_WebGL.setupLayoutBounds` 原本每個顏色通道最多切 4×4＝16 格（全部 64 組），超過就只印錯誤、遮罩沒有位置，畫第一幀就當掉。
   把最後的 `else CubismLogError("not supported mask count : {0}", count)` 換成「每個通道切 ⌈√n⌉×⌈√n⌉ 格」，所以齋田綠（98 組，每通道 25 組 → 5×5）也畫得出來；
   格子變小，遮罩貼圖要跟著放大：設定檔寫 `maskBuffer`（例如 2048），引擎用它呼叫 `setClippingMaskBufferSize`。這一步是直接改壓縮後的檔，沒有另外的 patch 檔。
5. `npx terser -c -m`，前面加一行授權註解（含 Live2D Inc. 的著作權聲明：壓縮會把框架原始碼每個檔頭的「Copyright(c) Live2D Inc. … Live2D Open Software license」拿掉，所以補在這一行）。

`CUBISM-FRAMEWORK-LICENSE.md` 是 Live2D CubismWebFramework 倉庫的 `LICENSE.md` 原文（取自 5-r 版的檔案；4.x 框架用的是同一套授權）。
Live2D Open Software License 的條文本身在 live2d.com 上，這個環境連不到，沒有逐字核對散布條件：合併前請協調者或使用者讀一次（上面的網址）。

搭配 `vendor/pixi/pixi.min.js`（PixiJS 6.5.10，MIT，© 2013–2017 Mathew Groves, Chad Engler）。

## 已知限制

- 0.4.0 的框架是 Cubism 4 時代的：遮罩組合原本上限 64 組（已經用上面第 4 步放寬，組數多時每格比較小）；不認得 Cubism 5.1 的參數循環旗標與 5.3 的新混色。
- 引擎把這個函式庫包在一層薄介面後面（`os/l2d.js` 的 `Lib` 區塊），日後要換函式庫只動那一層。

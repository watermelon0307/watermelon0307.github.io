# WEATHER BOTTLE｜天氣瓶

跟著真實天氣走的玻璃小世界。App 在 `os/Weather.html`，主畫面小組件叫「天氣瓶」；瓶子本身是一個獨立模組，放在 `os/weather-bottle/`，任何頁面都能嵌一顆。

## 檔案

| 檔案 | 做什麼 |
|---|---|
| `os/weather-bottle/wb.js` | **入口**。`window.WeatherBottle.mount(el, opts)`；其餘檔案它會自己載 |
| `wb-core.js` | 純邏輯（Node 也能跑）：Open-Meteo 的讀取與快取、14 種狀態的判斷、月相、每種狀態的畫面數值、設定、兌換外觀、收藏 |
| `wb-shapes.js` | 六款瓶身的輪廓 |
| `wb-3d.js`、`wb-3d-glsl.js`、`wb-3d-parts.js` | 3D：Three.js（`vendor/three`，ES module）＋自己寫的著色器。需要時才 `import()` |
| `wb-audio.js` | WebAudio 現場合成的敲擊聲與環境音（沒有音檔） |
| `home-widget.js` | 主畫面小組件與「放在天氣右邊」的邏輯 |
| `os/Weather.html`、`os/weather.js`、`os/weather.css`、`os/skin/Weather.css` | App |
| `tools/device-test/weather-bottle.test.js` | 測試（`node tools/device-test/run.js weather`） |

## 嵌一顆瓶子

```html
<div id="spot" style="width:160px;height:190px"></div>
<script src="weather-bottle/wb.js"></script>   <!-- 路徑相對於你的頁面；os/ 底下的頁面就是這樣寫 -->
<script>
  WeatherBottle.mount(document.getElementById('spot'), { interactive: false, maxTier: 'eco' })
    .then(function (bottle) { /* bottle.info()、bottle.pause()、bottle.destroy() … */ });
</script>
```

瓶子會填滿 `el`（請給它明確的寬高），背景透明。`mount` 回傳 Promise，resolve 出下面這個把手。

### 選項（都可以不給）

| 選項 | 說明 |
|---|---|
| `city` | `{ name, lat, lon }`。不給＝用 App 裡選的城市；`slot: 2`＝雙城的第二座 |
| `source` | `'real'`（Open-Meteo）或 `'neon'`（新霓市，讀 `warmth.neon.save`，永遠標示為虛構）。不給＝跟設定 |
| `skin` `biome` `residents` | 外觀與小世界。不給＝跟設定，設定改了會自己更新 |
| `interactive` | `true` 才能點、拖、搖、擦霧、長按。預設是純擺飾（`pointer-events: none`，不擋你的點擊） |
| `quality` | `'auto'`／`'high'`／`'eco'`。不給＝跟設定（瓶子只有 3D；以前存的 `'2d'` 當成 `'eco'`） |
| `maxTier: 'eco'` | 小尺寸用：最多開到省電 3D |
| `sound` | 這顆瓶子可不可以出聲（還需要設定裡的「環境音」打開、使用者點過） |
| `dark` | 強制深色／淺色的玻璃；不給＝看 `<html>` 有沒有 `wk-night` |
| `onView(info)` `onTap()` `onLongPress()` | 資料或狀態變了、被點、被長按 |

### 把手

| 方法 | 說明 |
|---|---|
| `info()` | 現在的摘要：`status`（`live`／`offline`／`empty`）、`stateId`、`stateName`、`temp`、`tip`、`statusText`（「即時天氣 · 14:20 更新」「離線 · 最後更新 …」）、`preview`、`cityName`、`hourly`、`daily`、`off`（那座城市的時區，秒；預報請用當地時間顯示）、`fictional`… |
| `preview(id, ms)` | 示意預覽某一種狀態；`ms`（預設 12 秒）後自動回即時。`preview(null)` 立刻回去。**畫面上請標「示意預覽，非即時氣象資料」**（`info().preview` 有值時） |
| `update(patch)` | 改選項（換城市、外觀…） |
| `refresh(force)` | 檢查要不要更新（有頻率限制，見下） |
| `pause()` `resume()` `destroy()` | 你自己的頁面有分頁、抽屜蓋住它時用。離開頁面時記得 `destroy()` |
| `snapshot(maxW)` | 現在的樣子 → dataURL 小圖（只留瓶子那一塊） |
| `stats()` | `{ mode, tier, running, avg }`：模式、有沒有在畫、每格毫秒 |
| `WeatherBottle.thumb(canvas, { skin, biome, residents, dark, look })` | （在入口上，不在把手上）畫一張靜態 3D 小圖，外觀商店用；排隊畫、畫過的會留著 |
| `shake(power)` `motion(on)` | 搖一下；開關手機動作感應（iOS 要先在使用者手勢裡 `DeviceMotionEvent.requestPermission()`） |

### 它自己會處理的事

- **只有一個 WebGL context**：不管頁面上有幾顆瓶子，都輪流畫在同一張隱藏畫布上，再貼到各自的 2D 畫布。
- **看不到就停**：分頁到背景（`visibilitychange`）、捲出畫面（IntersectionObserver）、被外殼蓋住或收起（`wos:cover`／`wos:park`）時不畫、不出聲；回來時接著動並檢查資料。
- **只有 3D**（2026-12-23 起拿掉 2D 畫法）：軟體繪圖、`warmth.lowpower = 1`、`warmth.3d.quality = low` → 省電 3D，畫一格很久時自動放慢；3D 程式載好之前是空的（超過 0.9 秒寫「瓶子載入中…」）；沒載到會寫出來，能摸的瓶子可以點一下重試，恢復連線或回到畫面時也會自己再試；顯示卡被系統收走（context lost）→ 留著最後一格，幾秒後重建 3D；裝置完全沒有 WebGL → 寫「這台裝置開不了 3D 瓶子」，天氣文字照常。
- **減少動態**：跟隨系統或設定；開啟後不閃電、不搖晃、粒子很慢、每秒只畫十格左右。
- **更新頻率**：每 15／30／60 分鐘一次（設定），回到畫面時檢查；手動重新整理至少隔一分鐘；失敗後依 2、5、15 分鐘退避。

## 資料誠實

瓶子只畫三種來源，畫面上各有標示，測試守著這幾條：

1. **Open-Meteo 的資料**。只送出兩位小數的經緯度（約一公里），不帶 cookie、不帶來源頁。成功的回應存在這台裝置（`warmth.bottle.wx`，最多四個地點）。
2. **離線**：用存下來的那份，寫明「離線 · 最後更新 HH:MM」。超過三小時就不再把舊的「現在」當現在，改用那份資料裡這個小時的預報格（並寫明）；連預報都涵蓋不到就不顯示任何天氣。
3. **沒有資料**：一顆安靜的中性瓶子（沒有太陽、雲、雨雪）＋「還沒有天氣資料」。**不會隨機生一種天氣**。
4. **示意預覽**：使用者自己按的，一定有期限，畫面標「示意預覽，非即時氣象資料」。
5. **新霓市**：遊戲裡的虛構城市，一律標「虛構的城市」，不顯示溫度。
6. **沙塵**：只在空氣品質 API（CAMS 的 `dust`）回報濃度 ≥ 150 μg/m³ 時出現；拿不到那項資料就照一般天氣。

定位只在使用者按「用目前位置」時做一次，座標四捨五入後只存在裝置上。沒有分析、沒有第三方資源。

## 狀態怎麼判斷（`WBCore.deriveState`）

依序：雷雨（WMO ≥ 95）→ 雪 → 大雨（63、65、66、67、81、82，或小雨代碼但這一刻降水 ≥ 4 mm）→ 小雨 → 霧（45、48）→ 沙塵 → 大風（風速 ≥ 39 或陣風 ≥ 62 km/h）→ 日出（日出前 20 分到後 40 分，天空要夠開）→ 日落（前 45 分到後 25 分）→ 雨後放晴（白天、現在沒降水、最近 90 分鐘內的逐時降水 ≥ 0.2 mm）→ 晴朗夜晚 → 陰 → 多雲 → 晴。

畫面另外跟著：真實的日出日落（太陽位置、夜色）、風速（草與樹的擺動）、雲量、氣溫（3°C 以下玻璃起霧）、月相。

## 還沒接的地方（鉤子都在）

下面幾處這次沒有動到那些頁面（它們正在被別人修改），要接的時候照這樣做：

| 地方 | 怎麼接 |
|---|---|
| **聊天背景** | 在聊天頁的背景層放一個固定大小的 `<div>`，`mount(el, { interactive: false, maxTier: 'eco' })`。打字時建議 `pause()`，鍵盤收起再 `resume()` |
| **個人頁** | 個人卡片上放 96×112 左右的一顆：`mount(el, { interactive: false, maxTier: 'eco' })`。要顯示別人的瓶子時傳 `city`、`skin`（對方同意分享的城市），不要傳精確座標 |
| **日記** | 寫日記那一刻用 `snapshot(300)` 拿一張圖＋`info()` 的 `stateName`、`temp`、`cityName` 存進那篇日記；之後顯示存下來的圖，不要重新畫成「現在」的天氣 |
| **新霓市公寓的窗景** | `mount(el, { source: 'neon', interactive: false, maxTier: 'eco' })`，它會讀 `warmth.neon.save` 的時間與天氣，遊戲存檔一變就跟著換 |
| **預設主畫面** | 預設版面是「天氣＋信箱」並排，天氣右邊已經是信箱，所以沒有把天氣瓶放進預設（不搬任何人的小組件）。使用者自己加的時候：天氣右邊有空位就放那裡，沒有就放到下一個空位。要讓新使用者一開始就看到，把 `os/Home.dc.html` 的 `wDefault()` 改成 `[wx, bottle, mail]`（信箱會換到下一列，沒存過版面的舊使用者也會跟著變，請先確認要不要） |

小組件是 `os/Home.dc.html` 裡一個空的 `<div class="wbt" data-wb data-wb-size>`，`home-widget.js` 看到它就把瓶子放進去；App 的「放到主畫面」寫 `warmth.bottle.addhome`，主畫面看到就加。

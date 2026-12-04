# 宋知遠 Live2D 模型（網頁最佳化版）

官方角色「宋知遠」（`official_songzhiyuan`）的 Live2D 形象，給餘溫的 Live2D 引擎（`os/l2d.js`）用：
視覺小說模式（遠近／高低／大小、全身／半身／特寫）、表情跟著台詞走、對嘴、觸碰反應、通話畫面。

## 來源與授權

- 模型由網站擁有者（使用者）提供，原始資料夾裡的模型名稱是「金 九轴」。
- 作者名：**不詳，待補**（原始資料夾裡沒有授權說明檔，也沒有署名；知道之後請補在這裡與 `profile.json` 的 `credit.author`）。
- **模型本身的著作權屬於原作者，不在本專案的授權範圍內。**上架或公開發布前，請先確認手上有這個模型的使用授權。
  作者若不同意在這裡使用：刪掉 `assets/live2d/songzhiyuan/` 整個資料夾，再把 `index.html` 裡宋知遠那筆的 `stage` 拿掉即可；
  引擎與其他角色不受影響（視覺小說與通話畫面會改回立繪）。
- 這個資料夾**不含 Live2D Cubism Core**。Core 是 Live2D 公司的專有軟體，引擎在使用者同意之後，
  於執行期從 Live2D 官方網址載入（見 `vendor/pixi-live2d-display/NOTICE.md`）。

## 這裡的檔案是怎麼來的

全部由 `tools/live2d/pack.py` 從原始資料夾產生（設定在 `tools/live2d/songzhiyuan.profile.src.json`），沒有手改：

```
python3 -I tools/live2d/pack.py <原始模型資料夾> assets/live2d/songzhiyuan --profile tools/live2d/songzhiyuan.profile.src.json
node tools/live2d/poster.js --model assets/live2d/songzhiyuan --height 1600   # 產生 poster.webp（要瀏覽器；眼鏡固定戴著）
python3 -I tools/live2d/pack.py <原始模型資料夾> assets/live2d/songzhiyuan --profile tools/live2d/songzhiyuan.profile.src.json --skip-textures   # 把 poster 記進檔案清單
```

| 檔案 | 內容 |
|---|---|
| `songzhiyuan.model3.json` | 模型設定。檔名改成 ASCII、補上 LipSync 群組、列出待機動作與表情。貼圖指向標準級 |
| `songzhiyuan.moc3.gz` | 原本的 moc3（Cubism 5.0，908 KB）**原封不動**用 gzip 預壓（364 KB）。引擎下載後自己解開；要給別的檢視器用，`gunzip` 一下就是原檔 |
| `songzhiyuan.physics3.json` | 物理設定。拿掉了胸部那一組，其餘照舊 |
| `tex-lite/`、`tex-std/`、`tex-hi/` | 貼圖三個等級（原本 8192² 的 25%／37.5%／50%，也就是 2048²／3072²／4096²，WebP）。顯示記憶體約 16／36／64 MB |
| `motions/idle.motion3.json` | 原本的 `Scene1`（眼淚流動的時鐘），當待機循環 |
| `expressions/` | 10 個表情檔（眼鏡、生氣、愛心眼、黑眼、黑臉、淚花、眼淚、眼淚動畫、眼淚全開、麥克風）。引擎不用它們（改由 `profile.json` 做有淡入的情緒與眼鏡狀態），留著給別的檢視器 |
| `profile.json` | **餘溫自己寫的設定**（不是模型作者的檔案）：參數白名單、17 種情緒、眼鏡狀態（`props.glasses`）、傾身（`lean`）、台詞動作提示（`textCues`）、觸碰區、氣泡台詞、取景框、檔案清單與大小 |
| `poster.webp` | 用這個模型自己算出來的預設姿勢靜態圖（戴眼鏡；載入中、載入失敗、還沒同意載入 Core 時顯示） |

## 拿掉的東西

- **原始貼圖**（8192² 三張、PNG 共 47 MB；全部解開要 768 MB 顯示記憶體）。`texture_01`、`texture_02` 沒有被 `model3.json` 參照，moc 也只用第 0 張，是舊版留下的，不放。
- 表情檔「外套」「yan」：它們動的 `Param38`、`Param50` 這個 moc 裡沒有，沒有作用。
- 胸部物理（`Param51`、`Param52` 也被引擎擋掉，不讓 AI 控制）。
- VTube Studio 的設定檔（`vtube.json`、`items_pinned_to_model.json`）、`cdi3.json`（參數的顯示名稱）。

## 眼鏡

模型的眼鏡是兩個參數：`Param14`（戴／不戴）與 `Param15`（高度：+1 推到頭頂、負值滑到鼻樑）。
引擎把它當成跟表情分開的「配件」（`profile.json` 的 `props.glasses`），換表情不會把眼鏡洗掉：

- 狀態：`on`（戴著）、`off`（摘下）、`push`（推到頭頂）、`low`（滑到鼻樑，從鏡片上方看人）。
- 預設戴著。認真、想睡會摘下，哭的時候推到頭頂，得意／調侃時滑下來；害羞、思考時推一下鏡框。
- 台詞的動作描寫寫到「摘下眼鏡」「戴上眼鏡」「把眼鏡推到頭頂」「推了推眼鏡」會照做，並維持一陣子。
- 晚上 23 點到早上 7 點（看裝置時間）在「自動」模式下不戴（在家、下班）。
- 視覺小說的「角色形象」裡可以改成一直戴著或不戴（記在這台裝置，通話畫面也照這個）。

## 觸碰

頭（可以摸頭）、臉頰、眼鏡（只有戴著時才算；鏡框很細又被瀏海蓋住，點在鏡框的外框裡就算）、手有專屬反應；
其他地方（西裝、褲子、插在口袋的那隻手）是一般的「嗯？」。這個模型大部分網格沒有放進部件，所以觸碰區直接列網格 id。

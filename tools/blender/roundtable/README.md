# 圓桌會議 3D 會議室 · 模型原始檔

`assets/models/roundtable/*.glb` 是用這裡的 Blender（bpy）腳本產生的，改造型請改腳本再重新匯出，不要手改 GLB。

## 環境

```
python3 -m venv .bpy && .bpy/bin/pip install bpy      # Blender 當成 Python 模組，不需要圖形介面
```

用 bpy 5.3（Python 3.13）做的。預覽圖用 Cycles 的 CPU 算，一張幾秒到十幾秒。

## 執行

```
.bpy/bin/python tools/blender/roundtable/furniture.py    # table.glb、chair.glb
.bpy/bin/python tools/blender/roundtable/halls.py        # hall-ocean.glb、hall-rain.glb、hall-abyss.glb
```

- `--only=ocean|rain|abyss`：只做一個場景（`halls.py`）
- `--preview=資料夾`：順便算預覽圖到那個資料夾（請給 repo 以外的位置）
- `--out=資料夾`：輸出位置，預設是 `assets/models/roundtable/`

## 慣例

- 單位公尺，Blender 的 Z 朝上，匯出時轉成 glTF 的 Y 朝上。桌心在原點；主持人那一側（遠處、窗戶）是 Blender 的 +Y，使用者與鏡頭在 −Y。
- **材質只靠名稱**：`W3D.mat` 的鍵，或 `鍵_變體`（`blackStone_top`、`silver_inlay`、`plastic_frame`…）。網頁端用
  `W3D.assets.applyMaterials` 換成引擎材質，每個場景可以對同一個名稱給不同的材質（`os/roundtable-3d.js` 的 `FURN`）。
  腳本裡的顏色只用來算預覽圖；引擎不認得的名稱（`leaf_*`、`rock_dark`、`fish_body`）會保留腳本裡的顏色當成品材質。
- **重複的零件只匯出一個單元**，放在角度 0（+X）的位置，用自訂屬性告訴網頁端怎麼排（寫進 glTF 的 `extras`，網頁端展開成 InstancedMesh）：
  - `inst_n`、`inst_from`、`inst_to`：繞著中心等距排 n 個，角度單位是度
  - `inst_list`：`'角度:縮放:自轉,…'`，不等距的擺法（植物、藤）
  - `unit`：由網頁端自己決定位置（岩石、海帶、魚）
  - `cast=0`：不投影
- 鏡頭在建築外側往裡看，所以鏡頭那一側（−Y，約 230°–310°）不放牆、肋與玻璃。
- UV 用公尺當單位（1 UV＝1 公尺），引擎的程序貼圖用 `repeat` 調密度。
- 引擎的 GLB 載入器只支援靜態網格與 PBR 材質，不支援骨架、動畫、morph、Draco。

## 檔案

| 檔案 | 內容 |
|---|---|
| `rtlib.py` | 共用工具：材質、車削、掃掠、圓管、鉚釘、葉片、合併、匯出、預覽 |
| `furniture.py` | 圓桌（石面、銀嵌線、中央透光的淺井、沙漏形底座）、玻璃椅（一體成形的殼、坐墊、單柱底座） |
| `halls.py` | 靜海議事廳（環形落地窗）、雨日溫室（尖拱窗、穹頂、吊燈、盆栽）、深海觀測室（鉚接的肋、艙壁、岩石、海帶、魚） |

# 記憶館 · 模型原始檔

`assets/models/memory/*.glb` 是用這裡的 Blender（bpy）腳本產生的，改造型請改腳本再重新匯出，不要手改 GLB。
共用的建模工具在 `../roundtable/rtlib.py`，環境的準備方式見 `../roundtable/README.md`。

## 執行

```
.bpy/bin/python tools/blender/memory/models.py            # core.glb、specimens.glb
```

- `--only=core|specimens`：只做其中一個
- `--preview=資料夾`：順便算預覽圖（請給 repo 以外的位置）
- `--out=資料夾`：輸出位置，預設是 `assets/models/memory/`

## 產出

| 檔案 | 內容 |
| --- | --- |
| `core.glb` | 記憶核心的銀色渾天儀：`ring_outer`／`ring_mid`／`ring_inner` 三道巢狀的環（帶刻度與軸銷），和核心裡那顆切面的 `seed`（記憶的核）。玻璃球本身是網頁端建的。 |
| `specimens.glb` | 六種材質的記憶展品，各一個單元：`spec_crystal` 光學水晶（雙尖六角柱）、`spec_amber` 植物琥珀（水滴形）＋`spec_amber_leaf`（包在裡面的葉子）、`spec_iris` 虹彩玻璃（三稜鏡）、`spec_fog` 霧面玻璃（海玻璃）、`spec_film` 透明膠卷（一格有齒孔的底片）、`spec_obsidian` 黑曜石（薄片）。 |

## 慣例

- 單位是「場景單位」：玻璃核心的半徑 1.18，三道環的半徑 1.46／1.66／1.86；每個展品的大小約 1，網頁端依重要程度縮放。
- 環都平躺在 Blender 的 XY 平面、圓心在原點。`ring_outer` 的軸銷沿 X，`ring_mid` 的軸銷沿 Y（匯出後是 Z）——
  網頁端（`os/memory-3d.js`）把中環掛在外環底下繞 X 轉、內環掛在中環底下繞 Z 轉，就是一組萬向節。
- 展品在網頁端用 `InstancedMesh` 排（每種材質一個 draw call），所以三角形數要省：最多的是膠卷（612）與琥珀（440）。
- 材質只靠名稱：環是 `silver`／`silver_tick`，核是 `gold_seed`；展品的材質由網頁端依物件名稱指定（玻璃是引擎的穿透材質，低畫質自動換便宜版）。

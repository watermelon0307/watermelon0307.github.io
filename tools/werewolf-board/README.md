# 狼人殺棋盤：把一張插畫烘成 3D 場景

`os/werewolf-3d.js` 顯示的村莊，是「插畫＋深度」還原出來的立體浮雕。換一張棋盤插畫時照下面四步重烘。

需要：Python 3、`numpy`、`Pillow`、`onnxruntime`，以及 Depth Anything V2 的 ONNX 模型
（`depth_anything_v2_vitb.onnx`，輸入 518×518；不放進這個 repo）。

```
python3 1-depth.py  原圖.png  模型.onnx  work/depth.npy     # 估深度：整張一次＋分塊對齊後拼起來
python3 2-recon.py  原圖.png  work/depth.npy  work          # 擬合地面、解出相機俯角（讓廣場是正圓），輸出 recon.json 與檢查圖
python3 3-moon.py   原圖.png  work/nomoon.png  ../../assets/werewolf/<棋盤>/moon.webp   # 把月亮拿出來另存，原處補成天空
python3 4-bake.py   work/nomoon.png  work/depth.npy  work/recon.json  ../../assets/werewolf/<棋盤>
```

輸出（放在 `assets/werewolf/<棋盤>/`）：

| 檔案 | 內容 |
| --- | --- |
| `village.webp`、`village-1k.webp` | 插畫本身（2048 與 1024 兩種大小） |
| `depth.bin` | 深度格點，`gw × gh` 個 Uint16（小端），值是正規化後的「1／深度」 |
| `village.json` | 格點大小、焦距、深度範圍、相機座標 → 世界座標的旋轉與原點、相機的位置／視線／上方 |
| `moon.webp` | 單獨的月亮（透明底），執行時可以放在畫面上任何位置 |

腳本裡有幾個數字是對著「黑荊棘村莊」這張圖量的，換圖時要改：

- 四支腳本的 `X0, X1`：原圖左右黑邊以內的範圍。
- `2-recon.py` 的 `PC, PA, PB`：中央圓形廣場在圖上的中心與長短半軸（用來取地面樣本、並要求它還原後是正圓）。
- `3-moon.py` 的搜尋範圍 `reg[:190, 1600:1850]`：月亮大概在哪。
- `4-bake.py` 的 `plane_pt(34, 800)`、`plane_pt(2182, 810)`：棋盤金框最左與最右兩點（定出棋盤的圓心與半徑，半徑會被縮放成 1）。

世界座標：地面是 y＝0、棋盤中心在原點、棋盤半徑 1、+z 朝向相機。

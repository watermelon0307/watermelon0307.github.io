# 狼人殺身份卡：立繪從哪裡來

卡面本身（邊框、拱窗、徽記、名字、能力、陣營底色）是 `os/werewolf-cards.js` 執行時用 canvas 畫的，
只有拱窗裡的角色立繪與卡背中央的狼月是圖檔：`assets/werewolf/cards/<身份>.webp`、`back.webp`。

這些圖是從設計稿（一張 1536×1024、20 個身份排在一起的總覽圖）裁下來再放大的：

```
python3 portraits.py  設計稿.png  RealESRGAN_x4plus_anime_6B.pth  ../../assets/werewolf/cards
```

- 需要 `numpy`、`Pillow`；權重檔來自 Real-ESRGAN 的 release（不放進這個 repo）。
- 設計稿上每張立繪只有大約 85×125 像素，放大 8 倍後約 570×900。線條乾淨，但細節是放大器補出來的，
  比不上原本就畫成大圖的立繪。**之後如果有每個身份各一張的大圖（建議寬 800 以上、直式），
  直接用同樣的檔名蓋掉 `assets/werewolf/cards/` 裡的檔案即可，程式不用改。**
- 引擎裡的「狼王」設計稿上沒有，暫時借用「白狼王」的立繪（`werewolf-cards.js` 的 `art: 'whitewolf'`）。
- 立繪在拱窗裡的上下位置可以用 `CARDS[id].fy` 調（0＝貼齊上緣）。

# 逐音配詞的美式英語讀音表

[通話指南](../../../docs/voice-os.md#逐音配詞) · [讀音表授權](../../../vendor/cmudict/LICENSE)

本功能服務於本機練唱，與語音通話的辨識和語言切換獨立。只在「逐音配詞」切換至英語並輸入拉丁字母時載入一份固定讀音表。請求不帶歌詞、角色、帳戶或查詢詞，也不會在一般通話預載。無法解壓、檔案驗證失敗或查無此詞時保留輸入，顯示原因。確認後，拼讀音節會保留在私人樂譜與匯出的 MIDI。歌房分享不帶入私人配詞。

## 來源與再製

只讀取 [cmudict 1.1.3](https://pypi.org/project/cmudict/1.1.3/) 內由 Carnegie Mellon University 發布的資料和其授權，未引入 Python 套件程式。下載到工作目錄以外的暫存區，於專案根目錄執行以下命令。

```bash
dir=$(mktemp -d)
python3 -m pip download --no-deps --only-binary=:all: cmudict==1.1.3 -d "$dir"
wheel="$dir/cmudict-1.1.3-py3-none-any.whl"
echo "e4d421341bf9fa774bcded8e7d6c5d73a1bf8f88edbe129207713850abac4995  $wheel" | sha256sum -c -
unzip -p "$wheel" cmudict/data/LICENSE | cmp - vendor/cmudict/LICENSE
unzip -p "$wheel" cmudict/data/cmudict.dict > "$dir/cmudict.dict"
node tools/call-vad/dialect/cmu.mjs "$dir/cmudict.dict"
node tools/call-test/english.test.mjs
node tools/call-test/singing.test.mjs
```

來源檔 SHA-256 為 `81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22`。轉換程式預設檢查現有檔案，明確傳入 `--write` 才會重建。採 Node 24.22.3 產生的 gzip 檔共 801,566 位元組，SHA-256 為 `71c99d0fbf51f15aea06b6680a50afac301f11728aefb3e5b391a62f0d566ded`。更換壓縮器可能改變位元組。需要同時覆核瀏覽器檢查、離線內容白名單與服務工作者雜湊。

## 字音和範圍

* 移除註解、單字末端的讀音編號與非英文字母或撇號的詞目，保留含母音的讀法，按來源順序去重。每個音素編碼為一個字元，再按拼字排序。解壓後共 2,047,248 位元組，其中 124,919 個詞有 133,963 種讀法。查詢使用二分搜尋，無須在手機建立十多萬個詞條物件。
* 一個母音核心配一個音符，大小寫分開子音與母音。以常見聲母組合估計音節邊界，保留原有主重音 1、次重音 2、輕音 0。例如 `every` 可選三音或兩音。變更一個詞的讀法後重新計數並清除使用權勾選。輕音與重音改變力度，複合母音在音符內過渡，沿用樂譜原始時值。
* 這是近似音素的本機合成。不同詞義同形詞的讀法需手動選擇。不自動猜測人名、外來語、縮寫及其他在表外的拼法。不代表所有拼讀的連音、子音群、腔調或咬字已通過人耳評估。

# 餘溫 v1.6.16 · ANGEL FM 選段重聽

[手機操作](angel-fm-guide.html#repeat)　[開啟第三集第 37 句](angel-fm-platform.html#cue=37)

## 聽同一句或整段對話

點開「選段重聽」，核對台詞、設定次數和間隔，再按「播放選段」。要練習不連續的句子，先標星，再按「逐句重聽星號標記」。每次的間隔可留給自己跟讀。這份功能不使用麥克風、不計分、不呼叫模型。

手機網頁、ANGEL.NET 電台和新製作的單檔離線版都能使用。想用離線版的讀者請重新製作。原本的檔案不會自行更新。裝置無法保存標記時可直接選起訖句。一般播放與重聽共用語速，跳轉、暫停和換集會結束重聽。

## 驗收

- `node --test tools/air-test/repeat.test.mjs` 核對全部台詞組合、相鄰時間、非法次數及星號順序。
- `node tools/air-test/repeat.e2e.mjs` 檢查真實播放位置、停止、間隔、跨句、自選標記及取消。指定 `PLATFORM_PORTABLE` 時另在隔離環境載入匯出檔，封鎖所有網路並核對音檔來源。
- `node tools/air-test/repeat-account.e2e.mjs` 在餘溫的個人資料庫核對切換集數、手動跳轉、退出連播、登出清除及模型呼叫次數。
- `node tools/air-test/repeat-season.e2e.mjs` 離線載入三集合輯，逐集核對播放器讀到的音檔大小、起訖位置及間隔中切換分頁的停止行為。

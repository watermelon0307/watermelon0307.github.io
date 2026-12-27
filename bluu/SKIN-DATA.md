# 肌膚研究所的資料與授權

從布嚕健康的「找產品」或「成分百科」選「來源與版本」，可取得下面兩份各自獨立的機器可讀資料。應用程式可在本機直接查詢。兩份下載都不含個人紀錄或相片，使用者的用品、成分筆記與使用日誌也不會回傳資料提供者。

## 產品與包裝

[Open Beauty Facts](https://world.openbeautyfacts.org/) contributors · [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · individual contents [Database Contents License 1.0](https://opendatacommons.org/licenses/dbcl/1-0/).

The filtered product database is made available under the Open Database License. A complete machine-readable copy of this derivative database is included as `beauty-obf-libraries.js` and is available as JSON in the source and version dialog. The conversion script accompanies this distribution. These terms apply to the public product database and its contents. The consumer's own records, independent reference tables, application code, illustrations and photos are separately maintained.

[原始 TSV 匯出檔](https://static.openbeautyfacts.org/data/en.openbeautyfacts.org.products.csv.gz) 的快照日期是 2026-12-27。輸入檔的 SHA-256 是 `a26019f1bd4d575fdf7f519e1de87a99704390a750730607f8ba59146e02e5bb`。

- 從產品名稱、品牌、分類和商品條碼擷取個人清潔、護理及美妝資料，正規化空格和日期、檢查 GTIN 格式與檢查碼、排除可疑內容，以條碼去重。資料庫含 29,113 筆，當中 16,712 筆有成分文字。插圖來自布嚕的自製包裝模型。資料庫不含產品攝影。
- JSON 順序為商品條碼、品名、品牌、規格、文字分類推測、成分原文、社群資料最後修改日期。快照日期與每一筆商品的更新時間分開顯示。空字串代表該欄位未提供或資料不適合顯示。
- 社群資料可能含有過時的配方、品名誤植或分類錯誤。查到的產品只會帶入可編輯草稿。請以手邊包裝為準。根據字串比對搜尋無法證明不含某種成分或過敏原。

## 標示成分名稱

© European Union, 2025. [Commission Implementing Decision (EU) 2025/1175](https://eur-lex.europa.eu/eli/dec_impl/2025/1175/oj/eng), OJ L, 2025/1175, 10 July 2025, Annex. See the [EUR-Lex legal notice](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en).

[官方英文全文](https://publications.europa.eu/resource/cellar/e1a01393-5d26-11f0-a9d0-01aa75ed71a1.0006.03/DOC_1) 的 SHA-256 是 `11000119ab7aec1be8e94ead69e4e37516130ea27fda3f1b5ac500f34ffe6546`。

- `beauty-inci-libraries.js` 保留附表完整順序，連續空白已合併。編號從 1 至 30,418。另有兩對同名條目，查詢時合併顯示 30,416 個不同名稱並保留每個編號。
- 163 個常見名稱另附布嚕編寫的中文、別名及一種常見配方用途。沒有對照筆記時只列原文及來源。中文筆記不屬於法規。成分收錄、字串相符或名稱排列均不表示核准用途、濃度、療效、安全性或適合特定使用者。官方規定請查閱 EUR-Lex 及所在地法規。[歐盟委員會的 CosIng 說明](https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database_en)。
- 布嚕只在使用者選擇時於本機逐項比對原文。不將成分用途筆記與第三方商品庫合成一份資料庫。

## 重建與核對

使用 Python 3 和 lxml，從上列版本的英文附件與 TSV 匯出檔重建兩份資料。最後一個參數是產品資料的快照日期。

```sh
python3 tools/skin-index.py list.html obf.csv.gz 2026-12-27
node qa/product-index.cjs
```

新快照可能有不同筆數。更新前需重新檢查來源版本、欄位、授權、類別規則、條碼與對照測試。靜態資料以 UTF-8 JSON 存放，使用 raw DEFLATE 壓縮，再以 Base64 編碼。每個檔案的 `sha` 保留原始 JSON 的 SHA-256，`digest` 對應輸入檔。

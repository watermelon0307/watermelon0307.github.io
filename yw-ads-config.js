/* 餘溫的廣告設定（這些是公開資訊，不是密鑰，可以放在網頁裡）
 *
 * 廣告只出現在一個地方：畫畫時想用還沒解鎖的筆刷，自己選擇「看一支廣告，免費試用 24 小時」。
 * 聊天、通話、一起看、遊戲搭子……都不會有廣告。會員（晨曦以上）不用看廣告，直接試用。
 *
 * provider 空白：顯示「示範廣告」（流程可以走，但不會賺錢）。
 * 申請好之後填上（步驟見 supabase/functions/llm/README.md「廣告」一節）：
 *   adsense：Google AdSense 的「H5 遊戲廣告（Ad Placement API）」獎勵廣告。要在 AdSense 申請 H5 遊戲廣告，並把 ads.txt 放到網站根目錄。
 *   gam：Google Ad Manager 的網頁獎勵廣告（主要支援手機瀏覽器）。
 */
window.YW_ADS_CONFIG = window.YW_ADS_CONFIG || {
  provider: '',            // 'adsense'｜'gam'｜''（空白＝示範廣告）
  adsenseClient: '',       // AdSense 發布商 ID，例如 ca-pub-1234567890123456
  gamAdUnit: '',           // Ad Manager 獎勵廣告單元路徑，例如 /1234567/warmth_rewarded
  test: true,              // 測試模式（AdSense 會播測試廣告）。正式上線前改成 false
  nonPersonalized: false   // true＝只要非個人化廣告（沒有隱私同意管理平台的地區建議開）
};

/* 公開播放器的唯讀 API 位址；不得放入 Cookie、密碼或任何 secret。
   雲端唯讀版（ncm_web/cloud.py）部署在 Render 美國奧勒岡：warmth-ncm-us（2026-12-03）。
   新加坡的 warmth-ncm-api 被網易雲風控擋掉掃碼（-462），不再使用 */
window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({
  apiBase: "https://warmth-ncm-us.onrender.com"
});

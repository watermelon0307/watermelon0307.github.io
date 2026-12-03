/* 公開播放器的唯讀 API 位址；不得放入 Cookie、密碼或任何 secret。
   雲端唯讀版（ncm_web/cloud.py）部署在 Render：warmth-ncm-api（2026-12-03 上線） */
window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({
  apiBase: "https://warmth-ncm-api.onrender.com"
});

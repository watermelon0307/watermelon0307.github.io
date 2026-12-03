/* 公開播放器的唯讀 API 位址；不得放入 Cookie、密碼或任何 secret。
   ncm_web/cloud.py 跑在家裡的 Windows 電腦（ncm_web/windows/start-warmth-music.bat），用 Tailscale Funnel 開公開網址。
   Render 的新加坡、美國機房 IP 掃碼登入都被網易雲擋（-462），2026-12-03 改用家用網路 */
window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({
  apiBase: "https://desktop-6tgjjt7.tailf2f8b0.ts.net"
});

/* 公開前端設定：只能放 project URL、publishable key 與公開的 site key；禁止放 SMTP／secret key／簡訊服務的金鑰。
   怎麼設定：docs/deploy/README.md「登入與帳號」、docs/phone-login.md（手機號登入）。 */
window.YOWEN_AUTH_CONFIG = Object.freeze(window.YOWEN_AUTH_CONFIG ?? {
  provider: "supabase",
  // 開場會先讀取專案公開的登入方式，未啟用的供應商不會顯示。
  googleOAuthEnabled: true,
  appleOAuthEnabled: true,
  siteUrl: "https://watermelon0307.github.io",   // App（Capacitor）裡寄出的確認信、重設密碼信，連結回到這個網站
  supabaseUrl: "https://lsgxrixqabdtlabjqyuz.supabase.co",
  supabasePublishableKey: "sb_publishable_a2uhQo-ZoX7coK5-bk_RRw_JVDyamdb",
  // 手機號登入（簡訊驗證碼）：Supabase 的 Phone 登入與簡訊服務設定好之後才改成 true；false 時只顯示「即將開放」
  phoneEnabled: false,
  // 開放哪些地區的手機號（簡訊要錢，只開真的要用的；簡訊 Hook 在伺服器端也會再擋一次，見 WARMTH_SMS_REGIONS）
  phoneRegions: ["+886", "+852", "+853", "+86", "+81", "+82", "+1", "+65", "+60"],
  // 真人確認（Supabase → Authentication → Attack Protection 開了 CAPTCHA 才填）：provider 填 "turnstile" 或 "hcaptcha"，siteKey 是公開的 site key
  captcha: { provider: "", siteKey: "" },
  // 聊天監控的告知（yw-chat-sync.js）：true＝第一次聊天時跳一次「營運人員可能查看對話」的說明，按「我知道了」之前聊天不送到後端；
  // 「關於與安全」也會出現那一段。2026-12-09 起打開（審計 M9）：聊天副本會存到後端、營運看得到，一定要先告知。
  // 查看紀錄（warmth_config 的 chat_audit）同一次一起打開；不要只關掉這裡，隱私權政策（legal/privacy.html）也照這個寫。說明見 docs/ops-monitor.md。
  chatMonitorNotice: true,
});

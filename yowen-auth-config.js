/* 公開前端設定：只能放 project URL、publishable key 與公開的 site key；禁止放 SMTP／secret key／簡訊服務的金鑰。
   怎麼設定：docs/deploy/README.md「登入與帳號」、docs/phone-login.md（手機號登入）。 */
window.YOWEN_AUTH_CONFIG = Object.freeze(window.YOWEN_AUTH_CONFIG ?? {
  provider: "supabase",
  googleOAuthEnabled: false,
  siteUrl: "https://watermelon0307.github.io",   // App（Capacitor）裡寄出的確認信、重設密碼信，連結回到這個網站
  supabaseUrl: "https://lsgxrixqabdtlabjqyuz.supabase.co",
  supabasePublishableKey: "sb_publishable_a2uhQo-ZoX7coK5-bk_RRw_JVDyamdb",
  // 手機號登入（簡訊驗證碼）：Supabase 的 Phone 登入與簡訊服務設定好之後才改成 true；false 時只顯示「即將開放」
  phoneEnabled: false,
  // 開放哪些地區的手機號（簡訊要錢，只開真的要用的；簡訊 Hook 在伺服器端也會再擋一次，見 WARMTH_SMS_REGIONS）
  phoneRegions: ["+886", "+852", "+853", "+86", "+81", "+82", "+1", "+65", "+60"],
  // 真人確認（Supabase → Authentication → Attack Protection 開了 CAPTCHA 才填）：provider 填 "turnstile" 或 "hcaptcha"，siteKey 是公開的 site key
  captcha: { provider: "", siteKey: "" },
});

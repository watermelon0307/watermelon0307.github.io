/* 真人確認（CAPTCHA）：Supabase 開了 CAPTCHA 保護時，寄驗證碼／簡訊、密碼登入、忘記密碼前先拿一張一次性的通行證。
   由 yowen-supabase.js 在需要時才載入（沒設定 captcha 就完全不載）；設定在 yowen-auth-config.js：
     captcha: { provider: "turnstile" | "hcaptcha", siteKey: "…" }   ← 只有公開的 site key；secret 在 Supabase 後台
   畫面：底部浮出一張小卡「確認你是真人」，放驗證元件；多數人自動通過，卡片一閃就收起。跟著深色／淺色。
   window.YowenCaptcha.token(config) → Promise<string>；按「取消」或失敗會丟出 error.kind = "captcha"。 */
(() => {
  "use strict";
  const SRC = {
    turnstile: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
    hcaptcha: "https://js.hcaptcha.com/1/api.js?render=explicit&recaptchacompat=off",
  };
  const T = {
    "zh-Hant": ["確認你是真人", "為了防止有人冒用你的號碼大量發簡訊，先做個小小的確認。", "取消", "真人確認沒有載入，請檢查網路後再試。", "真人確認沒有通過，請再試一次。"],
    "zh-Hans": ["确认你是真人", "为了防止有人冒用你的号码大量发短信，先做个小小的确认。", "取消", "真人确认没有加载，请检查网络后再试。", "真人确认没有通过，请再试一次。"],
    en: ["Quick check", "To stop people from sending texts with your number, please confirm you are human.", "Cancel", "The check did not load. Please check your connection.", "The check did not pass. Please try again."],
    ja: ["確認", "番号の悪用を防ぐため、ロボットでないことを確認してください。", "キャンセル", "確認を読み込めませんでした。", "確認に失敗しました。もう一度お試しください。"],
    ko: ["확인", "번호 도용을 막기 위해 사람인지 확인해 주세요.", "취소", "확인을 불러오지 못했어요.", "확인에 실패했어요. 다시 시도해 주세요."],
  };
  function lang() {
    let l = ""; try { l = localStorage.getItem("warmth.lang") || ""; } catch { /* 略過 */ }
    l = l || document.documentElement.lang || navigator.language || "zh-Hant";
    if (/^zh-(hans|cn|sg)/i.test(l)) return "zh-Hans";
    if (/^zh/i.test(l)) return "zh-Hant";
    if (/^ja/i.test(l)) return "ja";
    if (/^ko/i.test(l)) return "ko";
    if (/^en/i.test(l)) return "en";
    return "zh-Hant";
  }
  function dark() {
    const h = document.documentElement;
    if (h.classList.contains("wk-night") || h.classList.contains("official") || h.dataset.theme === "dark") return true;
    if (h.classList.contains("wk")) return false;
    return Boolean(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  }
  const fail = (msg) => Object.assign(new Error(msg), { kind: "captcha" });

  let loading = null;
  function load(provider) {
    const g = provider === "hcaptcha" ? "hcaptcha" : "turnstile";
    if (window[g]) return Promise.resolve(window[g]);
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = SRC[g]; s.async = true; s.defer = true;
        s.onload = () => { const t0 = Date.now(); (function wait() { if (window[g]) resolve(window[g]); else if (Date.now() - t0 > 8000) reject(new Error("timeout")); else setTimeout(wait, 50); })(); };
        s.onerror = () => { s.remove(); reject(new Error("load")); };
        document.head.appendChild(s);
      }).catch((e) => { loading = null; throw e; });
    }
    return loading;
  }

  function css() {
    if (document.getElementById("yw-captcha-css")) return;
    const st = document.createElement("style"); st.id = "yw-captcha-css";
    st.textContent = `
.yw-captcha{position:fixed;inset:0;z-index:10050;display:flex;align-items:flex-end;justify-content:center;background:rgba(6,8,20,.28);opacity:0;transition:opacity .25s ease}
.yw-captcha.on{opacity:1}
.yw-captcha-card{width:min(360px,calc(100vw - 24px));margin:0 0 calc(12px + env(safe-area-inset-bottom));padding:16px 16px 12px;border-radius:20px;
  background:#fbf8f4;color:#2a2622;box-shadow:0 18px 48px rgba(0,0,0,.28);transform:translateY(16px);transition:transform .3s cubic-bezier(.2,.8,.2,1);font:14px/1.5 -apple-system,"PingFang TC","Noto Sans TC",sans-serif}
.yw-captcha.on .yw-captcha-card{transform:none}
.yw-captcha.dark .yw-captcha-card{background:#171a2b;color:#e9e6f2;box-shadow:0 18px 48px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.08)}
.yw-captcha-card b{display:block;font-size:15px;margin-bottom:2px}
.yw-captcha-card p{margin:0 0 10px;opacity:.72;font-size:12.5px}
.yw-captcha-box{min-height:68px;display:flex;justify-content:center}
.yw-captcha-x{display:block;margin:8px auto 0;padding:6px 14px;border:0;background:none;color:inherit;opacity:.65;font:inherit;cursor:pointer}`;
    document.head.appendChild(st);
  }

  // 一次只開一張卡；token 是一次性的，每次呼叫都重新拿
  let busy = null;
  async function token(config) {
    if (busy) return busy;
    const provider = config && config.provider === "hcaptcha" ? "hcaptcha" : "turnstile";
    const siteKey = String((config && config.siteKey) || "").trim();
    const L = T[lang()] || T["zh-Hant"];
    if (!siteKey) throw fail(L[3]);
    busy = (async () => {
      let api;
      try { api = await load(provider); } catch { throw fail(L[3]); }
      css();
      const wrap = document.createElement("div");
      wrap.className = "yw-captcha" + (dark() ? " dark" : "");
      wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true");
      wrap.innerHTML = '<div class="yw-captcha-card"><b></b><p></p><div class="yw-captcha-box"></div><button type="button" class="yw-captcha-x"></button></div>';
      wrap.querySelector("b").textContent = L[0]; wrap.querySelector("p").textContent = L[1]; wrap.querySelector(".yw-captcha-x").textContent = L[2];
      document.body.appendChild(wrap);
      requestAnimationFrame(() => wrap.classList.add("on"));
      let id = null;
      const close = () => { try { if (id != null) api.remove ? api.remove(id) : api.reset(id); } catch { /* 略過 */ } wrap.classList.remove("on"); setTimeout(() => wrap.remove(), 260); };
      try {
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(fail(L[4])), 120000);
          const done = (v) => { clearTimeout(timer); resolve(v); };
          const bad = () => { clearTimeout(timer); reject(fail(L[4])); };
          wrap.querySelector(".yw-captcha-x").addEventListener("click", bad);
          const box = wrap.querySelector(".yw-captcha-box");
          const lc = { "zh-Hant": "zh-tw", "zh-Hans": "zh-cn", en: "en", ja: "ja", ko: "ko" }[lang()];
          try {
            id = provider === "hcaptcha"
              ? api.render(box, { sitekey: siteKey, theme: dark() ? "dark" : "light", hl: lc, callback: done, "error-callback": bad, "expired-callback": bad })
              : api.render(box, { sitekey: siteKey, theme: dark() ? "dark" : "light", language: lc, callback: done, "error-callback": bad, "expired-callback": bad, appearance: "always" });
          } catch { bad(); }
        });
      } finally { close(); }
    })();
    try { return await busy; } finally { busy = null; }
  }

  window.YowenCaptcha = Object.freeze({ token });
})();

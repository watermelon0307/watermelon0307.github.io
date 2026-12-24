/* YOWEN ID × Supabase Auth
   瀏覽器只接受 project URL 與 publishable／anon key；嚴禁 secret／service-role key。
   正式寄信、OTP 時效與重發限制由 Supabase 專案設定控制（見 docs/deploy/README.md「登入與帳號」）。
   開場登入頁（intro/）、外殼的 yowen-id.js、設定裡的「帳號與安全」（os/Account.dc.html）都用這一支，錯誤說法只有一份。
   這裡不印出任何郵箱、驗證碼或憑證。 */
(() => {
  "use strict";

  const DEFAULT_LIBRARY_URL = "./vendor/supabase-js.2.119.2.js";
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const clean = value => String(value ?? "").trim();
  const HERE = (document.currentScript && document.currentScript.src) || window.location.href;

  // ---------- 手機號（國際格式 E.164）：開場登入頁、「帳號與安全」共用 ----------
  // re 是去掉國碼、去掉開頭 0 之後的號碼；strip0＝當地習慣寫開頭的 0（台灣 09…、日本 090…、韓國 010…、馬來西亞 01…）
  const REGIONS = Object.freeze({
    "+886": { name: "台灣", re: /^9\d{8}$/, strip0: true, hint: "台灣手機號為 09 開頭的 10 位" },
    "+852": { name: "香港", re: /^[4-9]\d{7}$/, hint: "香港手機號為 8 位" },
    "+853": { name: "澳門", re: /^6\d{7}$/, hint: "澳門手機號為 6 開頭的 8 位" },
    "+86": { name: "中國大陸", re: /^1[3-9]\d{9}$/, hint: "中國大陸手機號為 1 開頭的 11 位" },
    "+81": { name: "日本", re: /^[789]0\d{8}$/, strip0: true, hint: "日本手機號為 070／080／090 開頭" },
    "+82": { name: "韓國", re: /^1[016789]\d{7,8}$/, strip0: true, hint: "韓國手機號為 010 開頭" },
    "+1": { name: "美國／加拿大", re: /^[2-9]\d{2}[2-9]\d{6}$/, hint: "美國、加拿大號碼為 10 位" },
    "+65": { name: "新加坡", re: /^[89]\d{7}$/, hint: "新加坡手機號為 8 或 9 開頭的 8 位" },
    "+60": { name: "馬來西亞", re: /^1\d{8,9}$/, strip0: true, hint: "馬來西亞手機號為 01 開頭" },
  });
  // 輸入的號碼（可以帶空白、橫線、國碼、開頭的 0）→ { e164, ok, empty, hint }
  function normalizePhone(cc, raw) {
    const region = REGIONS[cc];
    let digits = clean(raw).replace(/[\s\-().]/g, "");
    if (!region) return { e164: "", ok: false, empty: !digits, hint: "這個地區還沒開放" };
    if (digits.startsWith(cc)) digits = digits.slice(cc.length);
    else if (digits.startsWith("00" + cc.slice(1))) digits = digits.slice(cc.length + 1);
    else if (cc === "+1" && digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
    else if (cc !== "+1" && digits.startsWith(cc.slice(1)) && digits.length > 10) digits = digits.slice(cc.length - 1);
    if (region.strip0 && digits.startsWith("0")) digits = digits.slice(1);
    const ok = /^\d+$/.test(digits) && region.re.test(digits);
    return { e164: ok ? cc + digits : "", ok, empty: !digits, hint: region.hint };
  }
  // 國碼：最長的那個先比（+852 不會被當成 +85…）
  function regionOf(e164) {
    const v = "+" + clean(e164).replace(/^\+/, "");
    return Object.keys(REGIONS).sort((a, b) => b.length - a.length).find(cc => v.startsWith(cc)) || "";
  }
  // +886 9•• ••• 123：畫面上顯示手機號一律遮住中間
  function maskPhone(e164) {
    const v = "+" + clean(e164).replace(/^\+/, "");
    if (v === "+") return "";
    const cc = regionOf(v) || v.slice(0, 3), rest = v.slice(cc.length);
    if (rest.length < 6) return cc + " " + rest;
    return cc + " " + rest.slice(0, 1) + "•• ••• " + rest.slice(-3);
  }
  function phoneOf(user) { const p = clean(user?.phone); return p ? "+" + p.replace(/^\+/, "") : ""; }

  function assertPublicKey(key) {
    if (/^(?:sb_secret_|service_role)/i.test(key)) throw new Error("Supabase 前端不可使用 secret 或 service-role key");
    const parts = key.split(".");
    if (parts.length !== 3) return;
    let payload;
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      payload = JSON.parse(decodeURIComponent(escape(atob(base64))));
    } catch { throw new Error("Supabase anon key 格式無效"); }
    if (payload.role === "service_role") throw new Error("Supabase 前端不可使用 service-role key");
    if (payload.role && payload.role !== "anon") throw new Error("Supabase 前端只接受 anon 或 publishable key");
  }

  // 錯誤 → 一句看得懂的話；error.kind 給畫面分辨要怎麼接（例如 reauth 就改問驗證碼）
  const EMAIL_TYPO = { "qq.co": "qq.com", "qq.con": "qq.com", "qq.cm": "qq.com", "qq.om": "qq.com", "qq.comm": "qq.com", "qq.cn": "qq.com", "qq.cpm": "qq.com", "qq.vom": "qq.com",
    "163.co": "163.com", "163.con": "163.com", "163.cm": "163.com", "126.co": "126.com", "126.con": "126.com",
    "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com", "gmail.cm": "gmail.com",
    "hotmial.com": "hotmail.com", "hotmail.co": "hotmail.com", "outlook.co": "outlook.com", "outlok.com": "outlook.com", "icloud.co": "icloud.com", "iclould.com": "icloud.com", "yahoo.co": "yahoo.com" };
  function kindError(kind, message, extra = {}) { return Object.assign(new Error(message), { kind }, extra); }
  function isNetwork(error) {
    const name = clean(error?.name), original = clean(error?.message ?? error);
    return name === "AuthRetryableFetchError" || /failed to fetch|networkerror|load failed|network request failed|fetch failed|timed? ?out/i.test(original) ||
      (Number(error?.status) === 0 && /fetch/i.test(name));
  }
  function translated(error) {
    if (error?.kind) return error;
    const code = clean(error?.code ?? error?.error_code);
    const status = Number(error?.status ?? error?.statusCode ?? 0);
    const original = clean(error?.message ?? error);
    if (isNetwork(error)) return kindError("network", "連不上登入服務，請檢查網路後再試。");
    const wait = /after (\d+) seconds?/i.exec(original);
    if (wait) return kindError("rate", `為了安全，請 ${wait[1]} 秒後再試。`, { wait: Number(wait[1]) });
    if (status === 429 || /rate_limit|over_.*_limit/i.test(code)) {
      return kindError("rate", /email/i.test(code) ? "寄信太頻繁了，請過一分鐘再試。" : /sms/i.test(code + original) ? "簡訊發送太頻繁了，請過一會兒再試。" : "嘗試太頻繁了，請過一分鐘再試。");
    }
    // 兩步驟驗證（只有開了的帳號會遇到）
    if (code === "mfa_verification_failed") return kindError("otp", "6 位數不對。看一下驗證 App 上現在的數字。");
    if (code === "mfa_challenge_expired") return kindError("otp", "這組 6 位數過期了，輸入現在顯示的那一組。");
    if (code === "mfa_factor_not_found") return kindError("gone", "這個驗證器已經移除了。");
    if (code === "too_many_enrolled_mfa_factors") return kindError("limit", "驗證器最多 10 個，先移除一個不用的。");
    if (/^mfa_totp_(enroll|verify)_not_enabled$/.test(code)) return kindError("off", "登入服務現在不能新增驗證器，請稍後再試。");
    if (code === "insufficient_aal") return kindError("aal", "要先輸入兩步驟驗證的 6 位數。");
    if (code === "captcha_failed" || /captcha/i.test(original)) return kindError("captcha", "真人確認沒有通過，請再試一次。");
    if (code === "phone_exists" || /phone.*already|already.*phone|phone number already/i.test(original)) return kindError("exists", "這個手機號已經連到別的帳號了。");
    if (code === "phone_provider_disabled" || /unsupported phone provider|phone (logins|signups) are disabled|sms.*(not configured|disabled)/i.test(original)) return kindError("off", "手機簡訊登入還沒開放，請先用郵箱登入。");
    if (/invalid phone|phone number.*(invalid|format)/i.test(original)) return kindError("phone", "手機號碼格式不太對，再檢查一次？");
    if (/region_not_allowed/i.test(original)) return kindError("region", "這個地區的手機號目前還不能收驗證碼，請改用郵箱登入。");
    if (/error sending (confirmation|magic link|recovery|email change|invite|reauthentication)|smtp/i.test(original)) return kindError("mail", "驗證信沒有寄出去（寄信服務暫時出問題），請過幾分鐘再試。");
    if (code === "sms_send_failed" || /error sending (sms|confirmation sms|phone change)|sms_send_failed|sms_provider/i.test(original)) return kindError("sms", "簡訊沒有發出去，請稍後再試，或先用郵箱登入。");
    if (code === "phone_not_confirmed") return kindError("unconfirmed", "這個手機號還沒驗證。用簡訊驗證碼登入一次，就會完成驗證。");
    if (code === "invalid_credentials" || /invalid login credentials/i.test(original)) return kindError("credentials", "郵箱或密碼不對。忘記密碼的話，可以改用驗證碼登入或重設密碼。");
    if (code === "email_not_confirmed" || /email not confirmed/i.test(original)) return kindError("unconfirmed", "這個郵箱還沒驗證。用郵箱驗證碼登入一次，就會完成驗證。");
    if (/otp_expired|invalid_otp/i.test(code) || /token has expired|invalid token|otp.*(expired|invalid)/i.test(original)) return kindError("otp", "驗證碼不對或已過期，請再確認一次，或重新取得一組。");
    if (code === "weak_password" || /weak.?password|password should/i.test(original)) {
      const reasons = (error?.reasons ?? error?.weak_password?.reasons ?? []).map(String);
      if (reasons.includes("pwned") || /pwned|leaked|breach/i.test(original)) return kindError("weak", "這組密碼曾出現在外洩的資料裡，換一組比較安全。");
      return kindError("weak", "密碼太容易被猜到：至少 8 個字，並同時有英文字母和數字。");
    }
    if (code === "same_password" || /different from the old/i.test(original)) return kindError("same", "新密碼跟原本的一樣，換一組吧。");
    if (/reauthentication_needed|reauth_nonce_missing|reauthentication_not_valid/i.test(code) || /reauthenticat/i.test(original)) return kindError("reauth", "為了安全，要先用驗證碼確認是你本人。");
    if (code === "user_already_exists" || code === "email_exists" || /already (registered|been registered)|already exists/i.test(original)) return kindError("exists", "這個郵箱已經有帳號了。");
    if (code === "otp_disabled" && /phone|sms/i.test(original)) return kindError("notfound", "找不到這個手機號的帳號。");
    if (code === "user_not_found" || code === "otp_disabled" || /signups not allowed for otp|user not found/i.test(original)) return kindError("notfound", "找不到這個郵箱的帳號。第一次來的話，用郵箱驗證碼登入就會自動建立。");
    if (code === "signup_disabled" || /signups? (are )?(not allowed|disabled)/i.test(original)) return kindError("signup_off", "目前暫停開放新帳號註冊。");
    if (code === "email_address_invalid" || code === "email_address_not_authorized" || /invalid.*email|email.*invalid/i.test(original)) return kindError("email", "這個郵箱看起來不太對，再檢查一次？");
    if (/session_not_found|refresh_token_not_found|refresh_token_already_used|session_expired|bad_jwt|no_authorization/i.test(code) || /auth session missing|refresh token/i.test(original)) return kindError("session", "登入已過期，請重新登入。");
    if (code === "identity_already_exists") return kindError("exists", "這個 Google 帳號已經連到別的餘溫帳號了。");
    if (code === "manual_linking_disabled") return kindError("off", "連結 Google 還沒開放。");
    if (status >= 500) return kindError("server", "登入服務暫時忙不過來，請稍後再試。");
    return kindError("other", original || "登入服務回應錯誤，請再試一次。");
  }

  function unwrap(result) {
    if (result?.error) throw translated(result.error);
    return result?.data ?? {};
  }

  // ---------- 兩步驟驗證：登入之後、進入之前，問 6 位數 ----------
  // 開了兩步驟驗證的帳號，用密碼、信箱、簡訊、Google 登入拿到的都只算一半（憑證裡的 aal 是 aal1），輸入 6 位數之後才是 aal2。
  // 沒有開的帳號，伺服器回傳的 user 裡根本沒有 factors：下面全部直接放行，不多打一次網路、也不會載入任何東西。
  function claimsOf(token) {
    try { return JSON.parse(decodeURIComponent(escape(atob(clean(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))))); } catch { return null; }
  }
  const provenBy = user => (Array.isArray(user?.factors) ? user.factors : []).filter(f => f?.status === "verified");
  const halfway = session => provenBy(session?.user).length > 0 && claimsOf(session.access_token)?.aal !== "aal2";

  const CODE_PAGE = `<style>
    :host { all: initial; }
    dialog { position: fixed; inset: 0; z-index: 2147483600; box-sizing: border-box; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; border: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
      padding: calc(env(safe-area-inset-top, 0px) + 24px) 28px calc(env(safe-area-inset-bottom, 0px) + 28px); flex-direction: column; align-items: center; text-align: center;
      background: #070B17; color: #E9EEF8; font: 400 15px/1.75 -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif; -webkit-font-smoothing: antialiased; }
    dialog[open] { display: flex; }
    dialog::backdrop { background: #070B17; }
    form { display: block; width: 100%; max-width: 330px; margin: 13vh auto auto; padding: 0 0 24px; }   /* 偏上：鍵盤推上來時 6 格還看得到 */
    h1 { margin: 0; font: 400 27px/1.4 "WarmthSerif", "Songti TC", "Noto Serif TC", serif; letter-spacing: .12em; }
    p { margin: 0; }
    .how { margin-top: 10px; color: #A3AFC6; }
    .cells { position: relative; display: flex; justify-content: space-between; margin-top: 40px; }
    .cells i { width: 42px; height: 60px; box-sizing: border-box; border-bottom: 2px solid rgba(200, 214, 240, .26); font: 400 32px/58px "WarmthLatin", Georgia, "Songti TC", serif; font-variant-numeric: lining-nums tabular-nums; }
    .cells i:nth-child(4) { margin-left: 12px; }
    .cells:focus-within i.at { border-color: #E9EEF8; }
    .busy .cells i { opacity: .45; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border: 0; padding: 0; opacity: 0; font-size: 20px; }
    .say { min-height: 27px; margin-top: 18px; color: #F0A79B; }
    .busy .say { color: #A3AFC6; }
    button { min-height: 44px; padding: 0 16px; border: 0; background: none; color: #C9D6EF; font: 500 15px/1.4 -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif; cursor: pointer; border-radius: 12px; -webkit-tap-highlight-color: transparent; }
    button:focus-visible { outline: 2px solid #C9D6EF; outline-offset: 2px; }
    .lost { max-width: 330px; margin: 0 0 12px; color: #A3AFC6; font-size: 14px; text-align: left; }
    .lost + .lost { margin-bottom: 20px; }
    [hidden] { display: none !important; }
    .no { animation: no .32s ease; }
    @keyframes no { 20%, 60% { transform: translateX(-7px); } 40%, 80% { transform: translateX(7px); } }
    @media (max-height: 480px) { form { margin-top: 0; padding: 0 0 8px; } .cells { margin-top: 16px; } }
    @media (prefers-reduced-motion: reduce) { .no { animation: none; } }
  </style>
  <dialog aria-labelledby="t" aria-describedby="d"><form novalidate>
    <h1 id="t">輸入 6 位數</h1><p class="how" id="d">打開驗證 App，找到 WARMTH 那一列</p>
    <div class="cells"><i class="at"></i><i></i><i></i><i></i><i></i><i></i><input inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" enterkeyhint="done" aria-labelledby="t"></div>
    <p class="say" role="alert"></p></form>
    <p class="lost" hidden>別台還登入著：在那台的「帳號安全」加一個新的驗證器，再從這裡重新登入。</p>
    <p class="lost" hidden>每一台都登出了：換一個帳號進來，到「設定 › 錯誤回報與建議」寫給我們。</p>
    <button type="button" class="help">驗證 App 不在了</button><button type="button" class="out">換一個帳號登入</button></dialog>`;
  // 問 6 位數的那一頁。自己一層（shadow DOM ＋ dialog），開場登入頁、外殼、帳號頁上面都能蓋，也不受別人的樣式影響。
  // submit(6 位數) 成功就關；leave()＝換一個帳號。回傳 { done, close(error) }：done 在關掉的時候完成，有 error 就帶著它失敗
  function codePage({ submit, leave }) {
    const host = document.createElement("div"), root = host.attachShadow({ mode: "open" });
    host.setAttribute("data-yowen-mfa", "");
    root.innerHTML = CODE_PAGE;
    const $ = q => root.querySelector(q), dialog = $("dialog"), form = $("form"), field = $("input"), say = $(".say"), cells = [...root.querySelectorAll("i")];
    let busy = false, ok, no; const done = new Promise((resolve, reject) => { ok = resolve; no = reject; });
    const close = error => { try { dialog.close?.(); } catch { /* 沒有開 */ } host.remove(); if (error) no(error); else ok(); };
    const show = () => cells.forEach((c, i) => { c.textContent = field.value[i] ?? ""; c.className = i === Math.min(field.value.length, 5) ? "at" : ""; });
    const work = on => { busy = on; form.classList.toggle("busy", on); field.readOnly = on; root.querySelectorAll("button").forEach(b => { b.disabled = on; }); };
    async function send() {
      if (busy || field.value.length < 6) return;
      work(true); say.textContent = "確認中…";
      try { await submit(field.value); close(); } catch (error) {
        const e = translated(error);
        if (e.kind === "session") { close(e); await leave(); return; }   // 這次登入被別台作廢了：回到登入頁重來
        work(false); say.textContent = e.message;
        if (e.kind !== "network" && e.kind !== "server") { field.value = ""; show(); const box = $(".cells"); box.classList.remove("no"); void box.offsetWidth; box.classList.add("no"); }
        field.focus();
      }
    }
    field.addEventListener("input", () => { field.value = field.value.replace(/\D/g, "").slice(0, 6); if (field.value) say.textContent = ""; show(); send(); });
    form.addEventListener("submit", event => { event.preventDefault(); send(); });
    dialog.addEventListener("cancel", event => event.preventDefault());   // Esc 不能跳過
    $(".help").addEventListener("click", () => { root.querySelectorAll(".lost").forEach(p => { p.hidden = false; }); $(".help").hidden = true; });
    $(".out").addEventListener("click", async () => { work(true); say.textContent = ""; try { await leave(); } finally { close(); } });
    document.body.appendChild(host);
    if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    field.focus();
    return { done, close };
  }

  function accountFrom(user) {
    if (!user?.id) return null;
    const email = clean(user.email).toLowerCase(), phone = phoneOf(user);
    const login = email || phone;
    if (!login) return null;
    return {
      id: String(user.id), login, ...(email ? {} : { phone: true }),
      // 沒取名字：郵箱帳號用郵箱前半段；只有手機號的帳號不拿號碼當名字（用遮住的號碼）
      nick: clean(user.user_metadata?.nick ?? user.user_metadata?.name ?? user.user_metadata?.full_name) || (email ? email.split("@")[0] : maskPhone(phone)),
    };
  }

  // 「帳號與安全」要顯示的：不帶任何憑證
  function profileFrom(user) {
    if (!user?.id) return null;
    const md = user.user_metadata ?? {};
    const providers = new Set([...(user.app_metadata?.providers ?? []), ...(user.identities ?? []).map(i => i?.provider)].filter(Boolean).map(String));
    return {
      id: String(user.id),
      email: clean(user.email).toLowerCase(),
      newEmail: clean(user.new_email).toLowerCase(),
      confirmed: Boolean(user.email && (user.email_confirmed_at ?? user.confirmed_at)),
      phone: phoneOf(user),
      phoneConfirmed: Boolean(user.phone && user.phone_confirmed_at),
      newPhone: clean(user.new_phone) ? "+" + clean(user.new_phone).replace(/^\+/, "") : "",
      createdAt: clean(user.created_at),
      lastSignInAt: clean(user.last_sign_in_at),
      nick: clean(md.nick ?? md.name ?? md.full_name),
      // 有沒有設過密碼：Supabase 不直接說，用我們自己記的旗標（在這裡設過或改過密碼）；舊帳號用密碼註冊過的會是 null（不確定）
      password: md.pw_set === true ? true : md.pw_set === false ? false : null,
      providers: [...providers],
      google: providers.has("google"),
    };
  }

  function authenticatedAccount(data) {
    if (!data?.session) throw new Error("登入成功但沒有建立有效會話，請檢查 Supabase Auth 設定");
    const account = accountFrom(data.user ?? data.session.user);
    if (!account) throw new Error("Supabase 沒有回傳有效的用戶資料");
    return account;
  }

  // App（Capacitor）裡的網址是 https://localhost 或 capacitor://localhost：信裡的連結要回到網站，不是回到手機自己
  function defaultRedirect(configuration) {
    const here = `${window.location.origin}${window.location.pathname}`;
    const local = /^(capacitor|ionic):\/\/|^https?:\/\/localhost(?::\d+)?$/i.test(window.location.origin) && Boolean(window.Capacitor);
    const site = clean(configuration.siteUrl).replace(/\/+$/, "");
    if (local && site) return site + "/intro/";
    return here;
  }

  function create(configuration = {}) {
    const url = clean(configuration.supabaseUrl).replace(/\/+$/, "");
    const key = clean(configuration.supabasePublishableKey ?? configuration.supabaseAnonKey);
    if (!url || !key) throw new Error("Supabase 尚未填寫 project URL 與 publishable key");
    let parsed;
    try { parsed = new URL(url); } catch { throw new Error("Supabase project URL 格式無效"); }
    const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !local) throw new Error("Supabase project URL 必須使用 HTTPS");
    assertPublicKey(key);

    const redirectTo = clean(configuration.redirectTo) || defaultRedirect(configuration);
    const storageKey = clean(configuration.storageKey) || "yowen_supabase_auth_v1";
    let clientPromise = null;

    async function loadFactory() {
      if (typeof configuration.createClient === "function") return configuration.createClient;
      if (typeof window.supabase?.createClient === "function") return window.supabase.createClient;
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = clean(configuration.supabaseJsUrl) || DEFAULT_LIBRARY_URL;
        script.async = true;
        script.dataset.yowenSupabase = "2.119.2";
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(kindError("library", "登入元件沒有載入完成，請檢查網路後再試。")); };
        document.head.appendChild(script);
      });
      if (typeof window.supabase?.createClient !== "function") throw kindError("library", "登入元件沒有載入完成，請重新整理再試。");
      return window.supabase.createClient;
    }

    // 登入服務不回應時不要一直等：每一次請求最多等 REQUEST_MS，到時間就當成連不上（畫面會說「連不上登入服務」、按鈕恢復可以再按）。
    // 以前沒有上限：登入服務被擋住或很慢時，「發送驗證碼」會一直轉，已登入的人開 App 會一直停在黑畫面。
    const REQUEST_MS = Math.max(3000, Number(configuration.requestTimeoutMs) || 12000);
    const RESTORE_MS = Math.max(2000, Number(configuration.restoreTimeoutMs) || 8000);
    function timedFetch(input, init = {}) {
      if (typeof AbortController !== "function") return fetch(input, init);
      const control = new AbortController(), outer = init.signal;
      if (outer) { if (outer.aborted) control.abort(); else outer.addEventListener("abort", () => control.abort(), { once: true }); }
      const timer = setTimeout(() => control.abort(), REQUEST_MS);
      return fetch(input, { ...init, signal: control.signal }).finally(() => clearTimeout(timer));
    }

    async function client() {
      if (!clientPromise) {
        clientPromise = (async () => {
          const factory = await loadFactory();
          return factory(url, key, { global: { fetch: timedFetch }, auth: {
            persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
            flowType: "pkce", storageKey,
          } });
        })().catch(error => { clientPromise = null; throw translated(error); });
      }
      return clientPromise;
    }

    // 這台裝置上存著的登入（不連網）：離線或登入元件載不進來時，讓 App 先用這台的資料打開
    function storedSession() {
      try {
        let value = JSON.parse(window.localStorage.getItem(storageKey) || "null");
        value = value?.currentSession ?? value;
        return value?.user && value.refresh_token ? value : null;
      } catch { return null; }
    }

    // ---------- 兩步驟驗證 ----------
    async function drop(auth) {
      try { await auth.signOut({ scope: "local" }); } catch { /* 連不上也要離開 */ }
      try { window.localStorage.removeItem(storageKey); } catch { /* 略過 */ }
    }
    // 6 位數對不對。有好幾個驗證器就一個一個試，哪一個的都算
    async function prove(auth, factors, code) {
      let wrong = kindError("gone", "這個帳號的驗證器變了，重新登入一次。");
      for (const { id } of factors) {
        const asked = await auth.mfa.challenge({ factorId: id });
        const result = asked.error ? asked : await auth.mfa.verify({ factorId: id, challengeId: asked.data.id, code: clean(code) });
        if (!result.error) return;
        const error = translated(result.error);
        if (error.kind !== "otp" && error.kind !== "gone") throw error;
        if (error.kind === "otp") wrong = error;
      }
      throw wrong;
    }
    let stepping = null;   // 同時有好幾個地方在等（登入表單、開機恢復）：只問一次
    function stepUp() {
      if (!stepping) stepping = askCode().finally(() => { stepping = null; });
      return stepping;
    }
    async function askCode() {
      const auth = (await client()).auth;
      const asked = await auth.getUser();   // 要最新的：驗證器可能剛在別台移除或增加
      const lost = asked?.error ? translated(asked.error) : null;
      if (lost?.kind === "session") { await drop(auth); throw lost; }
      const factors = provenBy(asked?.data?.user ?? storedSession()?.user);
      if (factors.length) {
        const page = codePage({ submit: code => prove(auth, factors, code), leave: () => drop(auth) });
        // 在別的分頁輸入過了、或在別的分頁登出了：這一頁跟著收起來
        const watch = auth.onAuthStateChange((event, session) => { if (event === "SIGNED_OUT" || (session && !halfway(session))) page.close(); });
        try { await page.done; } finally { watch?.data?.subscription?.unsubscribe?.(); }
      } else unwrap(await auth.refreshSession());
      const { session } = unwrap(await auth.getSession());
      if (!session || halfway(session)) throw kindError("cancel", "還沒有輸入 6 位數，登入沒有完成。");
      return session;
    }
    // 開機時存著的登入還差 6 位數：問完就是完整的帳號；按「換一個帳號登入」＝沒有登入
    async function whole() {
      try { return accountFrom((await stepUp()).user); } catch (error) { if (error?.kind === "cancel") return null; throw error; }
    }
    // 每一種登入方式的結果都從這裡過：還差 6 位數就先問完
    async function settle(data) {
      if (!halfway(data?.session)) return data;
      const session = await stepUp();
      return { ...data, session, user: session.user };
    }

    // 「帳號安全」用的：看有哪些驗證器、加一個、移除一個
    async function factorsNow(auth) { return provenBy(unwrap(await auth.getUser()).user).map(f => ({ id: String(f.id), name: clean(f.friendly_name), at: clean(f.created_at) })); }
    const mfa = Object.freeze({
      list: async () => factorsNow((await client()).auth),
      // 加到一半沒有輸入 6 位數的那些先清掉（同名會被擋下來）；回傳 { id, secret, uri }
      enroll: async name => {
        const auth = (await client()).auth, all = unwrap(await auth.getUser()).user?.factors ?? [];
        for (const f of all) if (f.status !== "verified") await auth.mfa.unenroll({ factorId: f.id });
        const used = provenBy({ factors: all }).map(f => clean(f.friendly_name)), base = clean(name).slice(0, 30) || "驗證器";
        let label = base; for (let n = 2; used.includes(label); n++) label = `${base} ${n}`;
        const data = unwrap(await auth.mfa.enroll({ factorType: "totp", friendlyName: label, issuer: "WARMTH" }));
        return { id: String(data.id), name: label, secret: clean(data.totp?.secret), uri: clean(data.totp?.uri) };
      },
      confirm: async (id, code) => { const auth = (await client()).auth; await prove(auth, [{ id }], code); return factorsNow(auth); },
      cancel: async id => { await (await client()).auth.mfa.unenroll({ factorId: id }); },
      // 移除要輸入現在的 6 位數。還有別的驗證器就用留下來的那個確認：證明它真的能用，這次登入也不會降級
      remove: async (id, code) => {
        const auth = (await client()).auth, now = await factorsNow(auth), rest = now.filter(f => f.id !== id);
        if (rest.length === now.length) return now;
        await prove(auth, rest.length ? rest : now, code);
        unwrap(await auth.mfa.unenroll({ factorId: id }));
        await auth.refreshSession();
        return rest;
      },
    });

    // ---------- 真人確認（CAPTCHA）：Supabase 開了 CAPTCHA 保護時，寄驗證碼、密碼登入、忘記密碼都要帶 ----------
    // 公開設定 captcha: { provider: "turnstile" | "hcaptcha", siteKey }；secret key 在 Supabase 後台，不在這裡
    const captchaConfig = configuration.captcha && clean(configuration.captcha.provider) && clean(configuration.captcha.siteKey) ? configuration.captcha : null;
    async function captchaToken() {
      if (!captchaConfig) return undefined;
      if (typeof configuration.getCaptchaToken === "function") return configuration.getCaptchaToken(captchaConfig);
      if (!window.YowenCaptcha) {
        await new Promise((resolve, reject) => {
          const tag = document.createElement("script");
          tag.src = new URL("yowen-captcha.js", HERE).href;
          tag.onload = resolve; tag.onerror = () => { tag.remove(); reject(kindError("captcha", "真人確認沒有載入，請檢查網路後再試。")); };
          document.head.appendChild(tag);
        });
      }
      return window.YowenCaptcha.token(captchaConfig);
    }
    const withCaptcha = async (options = {}) => { const token = await captchaToken(); return token ? { ...options, captchaToken: token } : options; };

    function requirePhone(target) {
      const e164 = "+" + clean(target).replace(/^\+/, "");
      const cc = regionOf(e164);
      const allowed = Array.isArray(configuration.phoneRegions) && configuration.phoneRegions.length ? configuration.phoneRegions.map(String) : Object.keys(REGIONS);
      if (!cc || !allowed.includes(cc)) throw kindError("region", "這個地區的手機號目前還不能收驗證碼，請改用郵箱登入。");
      const n = normalizePhone(cc, e164);
      if (!n.ok) throw kindError("phone", `手機號碼格式不太對：${n.hint}。`);
      return n.e164;
    }
    function phoneOn() { if (configuration.phoneEnabled !== true) throw kindError("off", "手機簡訊登入還沒開放，請先用郵箱登入。"); }

    // 手機簡訊驗證碼：沒有帳號就建立（create:false 用在刪除帳號前的再次驗證）
    async function sendPhoneCode(target, { create: allowCreate = true } = {}) {
      phoneOn();
      const phone = requirePhone(target);
      unwrap(await (await client()).auth.signInWithOtp({ phone, options: await withCaptcha({ shouldCreateUser: allowCreate, channel: "sms" }) }));
      return { phone, cooldown: 60 };
    }
    async function verifyPhoneCode(target, code) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ phone: requirePhone(target), token: clean(code), type: "sms" })));
      const account = authenticatedAccount(data);
      const user = data.user ?? data.session.user;
      return { account, profile: profileFrom(user), isNew: Date.now() - Date.parse(user.created_at || 0) < 15 * 60000 };
    }
    // 加上或更換手機號：簡訊寄到新號碼，輸入驗證碼後才生效
    async function changePhone(target) {
      phoneOn();
      const phone = requirePhone(target);
      const data = unwrap(await (await client()).auth.updateUser({ phone }));
      return { phone, cooldown: 60, profile: profileFrom(data.user) };
    }
    async function verifyPhoneChange(target, code) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ phone: requirePhone(target), token: clean(code), type: "phone_change" })));
      const user = data.user ?? data.session?.user;
      return user ? profileFrom(user) : null;
    }

    function requireEmail(target) {
      const email = clean(target).toLowerCase();
      if (!EMAIL_PATTERN.test(email)) throw kindError("email", "請輸入有效的郵箱（目前只開放郵箱登入）");
      // 常見的打錯（12/11：有人註冊成 @qq.co，驗證碼當然收不到）
      const dom = email.split("@")[1], fix = EMAIL_TYPO[dom];
      if (fix) throw kindError("email", `郵箱是不是打錯了？應該是 ${email.split("@")[0]}@${fix} 吧`, { suggest: email.split("@")[0] + "@" + fix });
      return email;
    }

    async function requestCode({ target, purpose, password = "", resend = false }) {
      const email = requireEmail(target);
      const auth = (await client()).auth;
      if (purpose === "register") {
        if (resend) {
          unwrap(await auth.resend({ type: "signup", email, options: await withCaptcha({ emailRedirectTo: redirectTo }) }));
        } else {
          const data = unwrap(await auth.signUp({ email, password, options: await withCaptcha({ emailRedirectTo: redirectTo, data: { pw_set: true } }) }));
          // 這個郵箱已經註冊（而且驗證過）：Supabase 為了不洩漏帳號存在，會假裝成功但不寄信 → 直接告訴對方改用登入
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw kindError("exists", "這個郵箱已經註冊過了，不會再寄註冊驗證碼。請改用「登入」，用驗證碼或密碼都可以。");
          if (data.session) {
            await auth.signOut({ scope: "local" }).catch(() => {});
            throw new Error("請先在 Supabase 啟用 Confirm email，再使用郵箱驗證碼註冊");
          }
        }
      } else if (purpose === "login") {
        unwrap(await auth.signInWithOtp({ email, options: await withCaptcha({ shouldCreateUser: false, emailRedirectTo: redirectTo }) }));
      } else throw new Error("不支援的驗證碼用途");
      return { expiresIn: 300, resendAfter: 60 };
    }

    async function register({ target, code }) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" })));
      return authenticatedAccount(data);
    }

    async function loginPassword({ target, password }) {
      const data = await settle(unwrap(await (await client()).auth.signInWithPassword({ email: requireEmail(target), password: String(password ?? ""), options: await withCaptcha() })));
      return authenticatedAccount(data);
    }

    async function loginCode({ target, code }) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" })));
      return authenticatedAccount(data);
    }

    // 郵箱驗證碼（開場登入頁）：create＝沒有帳號就建立；回來的 isNew 讓開場決定要不要問名字
    async function sendEmailCode(target, { create: allowCreate = true, redirect = "" } = {}) {
      const email = requireEmail(target);
      unwrap(await (await client()).auth.signInWithOtp({ email, options: await withCaptcha({ shouldCreateUser: allowCreate, emailRedirectTo: clean(redirect) || redirectTo }) }));
      return { email, cooldown: 60 };
    }
    async function verifyEmailCode(target, code) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" })));
      const account = authenticatedAccount(data);
      const user = data.user ?? data.session.user;
      return { account, profile: profileFrom(user), isNew: Date.now() - Date.parse(user.created_at || 0) < 15 * 60000 };
    }
    async function passwordLogin(target, password) {
      const data = await settle(unwrap(await (await client()).auth.signInWithPassword({ email: requireEmail(target), password: String(password ?? ""), options: await withCaptcha() })));
      return { account: authenticatedAccount(data), profile: profileFrom(data.user ?? data.session.user) };
    }

    // 忘記密碼：寄「重設密碼」的驗證碼（信裡同時有連結）；輸入驗證碼就會登入，接著設新密碼
    async function sendRecovery(target, { redirect = "" } = {}) {
      const email = requireEmail(target);
      unwrap(await (await client()).auth.resetPasswordForEmail(email, await withCaptcha({ redirectTo: clean(redirect) || redirectTo })));
      return { email, cooldown: 60 };
    }
    async function verifyRecovery(target, code) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "recovery" })));
      return { account: authenticatedAccount(data), profile: profileFrom(data.user ?? data.session.user) };
    }

    // 設定或更改密碼。專案開了「Secure password change」時，太久沒登入會要求先收一組驗證碼（nonce）。
    async function setPassword(password, nonce = "") {
      const attrs = { password: String(password ?? ""), data: { pw_set: true } };
      if (clean(nonce)) attrs.nonce = clean(nonce);
      const data = unwrap(await (await client()).auth.updateUser(attrs));
      return profileFrom(data.user);
    }
    async function reauthenticate() { unwrap(await (await client()).auth.reauthenticate()); return { cooldown: 60 }; }

    // 換郵箱：Supabase 寄確認信到新郵箱（專案開了「Secure email change」時舊郵箱也要確認）；確認前帳號仍是舊郵箱
    async function changeEmail(target, { redirect = "" } = {}) {
      const email = requireEmail(target);
      const data = unwrap(await (await client()).auth.updateUser({ email }, { emailRedirectTo: clean(redirect) || redirectTo }));
      return profileFrom(data.user);
    }
    async function verifyEmailChange(target, code) {
      const data = await settle(unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email_change" })));
      const user = data.user ?? data.session?.user;
      return user ? profileFrom(user) : null;
    }

    async function updateProfile({ nick }) {
      const value = clean(nick).slice(0, 24);
      const auth = (await client()).auth;
      // user_metadata 只合併這次給的鍵：只寫 nick；外殼的 yw-profile-sync.js 另存 warmth_profile，
      // 裡面有 name 時一起改成新名字（其他欄位原樣留著），兩邊才不會一個新一個舊
      const patch = { nick: value };
      try {
        const md = (await auth.getUser()).data?.user?.user_metadata ?? {};
        const wp = md.warmth_profile;
        if (wp && typeof wp === "object" && !Array.isArray(wp) && "name" in wp) patch.warmth_profile = { ...wp, name: value };
      } catch { /* 讀不到就只改 nick */ }
      const data = unwrap(await auth.updateUser({ data: patch }));
      return profileFrom(data.user);
    }

    // 向伺服器重新讀一次（郵箱是否換好了、連了哪些登入方式）；離線時退回這台存的
    async function user() {
      const auth = (await client()).auth;
      const result = await auth.getUser();
      if (result?.error) {
        const error = translated(result.error);
        if (error.kind === "network") { const stored = storedSession(); if (stored) return { ...profileFrom(stored.user), offline: true }; }
        throw error;
      }
      return profileFrom(result.data?.user);
    }

    async function linkGoogle({ redirect = "" } = {}) {
      const data = unwrap(await (await client()).auth.linkIdentity({ provider: "google", options: { redirectTo: clean(redirect) || redirectTo } }));
      return { url: clean(data.url) };
    }

    async function loginGoogle() {
      const data = unwrap(await (await client()).auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      }));
      if (!clean(data.url)) throw new Error("Google 登入沒有回傳授權網址");
      return { url: clean(data.url) };
    }

    // 恢復登入。連不上網路或登入元件載不進來、但這台還存著登入：回傳 offline:true 的帳號，App 先用這台的資料打開
    async function restore() {
      let result;
      try {
        // 存著的登入過期了要先跟登入服務換新的；對方不回應時最多等 RESTORE_MS，之後先用這台存的登入打開（上方會提示離線、可以重試）
        let timer = 0;
        const late = new Promise((_, reject) => { timer = setTimeout(() => reject(kindError("network", "連不上登入服務，請檢查網路後再試。")), RESTORE_MS); });
        const work = (async () => (await client()).auth.getSession())();
        work.catch(() => {});   // 超過時間之後才失敗的那一次：已經處理過了，不要變成沒人接的錯誤
        try { result = await Promise.race([work, late]); } finally { clearTimeout(timer); }
        if (result?.error) throw result.error;
        const session = result?.data?.session;
        return halfway(session) ? await whole() : accountFrom(session?.user);
      } catch (error) {
        const status = Number(error?.status ?? error?.statusCode);
        // 服務故障的訊息也可能提及 refresh token，不能據此判定帳號失效。
        const failure = status >= 500 || status === 408
          ? kindError("server", "登入服務暫時無法使用，請稍後再試。")
          : translated(error);
        if (["network", "library", "server", "rate"].includes(failure.kind)) {
          const kept = storedSession();
          if (halfway(kept)) {   // 還差 6 位數的登入不能當成離線帳號打開
            if (failure.kind !== "library") return whole();
            try { window.localStorage.removeItem(storageKey); } catch { /* 略過 */ }
            throw failure;
          }
          const account = accountFrom(kept?.user);
          if (account) return { ...account, offline: true, reason: failure.kind };
        }
        throw failure;
      }
    }

    async function subscribe(callback) {
      const auth = (await client()).auth;
      const result = auth.onAuthStateChange((event, session) => {
        if (halfway(session)) {   // 還差 6 位數：不算登入。用到一半才變成這樣（剛剛那個驗證器在別台被移除了），就現在問
          if (event === "TOKEN_REFRESHED") setTimeout(() => { stepUp().catch(() => {}); }, 0);
          return;
        }
        if (event === "MFA_CHALLENGE_VERIFIED") event = "SIGNED_IN";
        const account = accountFrom(session?.user);
        // 不在 Supabase 回呼中 await 其他 Auth API，避免官方文件所述死鎖。
        setTimeout(() => callback(event, account), 0);
      });
      return () => result?.data?.subscription?.unsubscribe?.();
    }

    async function logout() { unwrap(await (await client()).auth.signOut({ scope: "local" })); }
    // 登出所有裝置：所有裝置的登入憑證都失效（別台下次換憑證時會被登出）
    async function logoutAll() { unwrap(await (await client()).auth.signOut({ scope: "global" })); }
    async function logoutOthers() { unwrap(await (await client()).auth.signOut({ scope: "others" })); }

    // 給後端（例如圖片文字辨識）用的登入憑證；快過期時 Supabase 會自己換新的
    // One authenticated subscription shared by the inbox and embedded chat.
    // Joining the socket can precede the database subscription by seconds.
    // A commit in the gap has no postgres_changes event, so catch up at both edges.
    const observers = new Set();
    let pulse;
    function stopPulse(c, state) {
      if (state !== pulse) return;
      pulse = null;
      c.removeChannel(state.channel).catch(() => {});
    }
    async function watchFriends(cb) {
      const c = await client();
      const { session } = unwrap(await c.auth.getSession());
      if (!session?.user?.id) throw new Error("請先登入");
      if (!pulse) {
        const state = { channel: c.channel("warmth-friends"), stage: null };
        pulse = state;
        observers.add(cb);
        const emit = (event, stage) => {
          if (pulse !== state) return;
          state.stage = stage;
          for (const fn of observers) {
            try { fn(event, stage); } catch { /* a closing frame */ }
          }
        };
        try {
          state.channel.on("postgres_changes", { event: "UPDATE", schema: "public", table: "warmth_friend_pulse" },
              ({new: row}) => emit(row.topic, "ready"))
            .on("system", {}, event => {
              if (event?.extension !== "postgres_changes") return;
              if (event.status === "ok") emit("sync", "ready");
              else if (event.status === "error") emit("fallback");
            })
            .subscribe(status => {
              if (status === "SUBSCRIBED") emit("sync", "joining");
              else emit("fallback");
            });
        } catch (error) {
          observers.delete(cb);
          stopPulse(c, state);
          throw error;
        }
      } else {
        observers.add(cb);
        // A room can start watching between the initial read and a pending join.
        if (pulse.stage) {
          try { cb("sync", pulse.stage); } catch { /* a closing frame */ }
        }
      }
      return () => {
        observers.delete(cb);
        if (!observers.size && pulse) stopPulse(c, pulse);
      };
    }

    async function accessToken() {
      const data = unwrap(await (await client()).auth.getSession());
      return clean(data.session?.access_token);
    }
    // 只有明確的工作階段錯誤才需要重新登入。限流、離線和服務錯誤都可稍後重試。
    async function refreshSessionResult() {
      try {
        const result = await (await client()).auth.refreshSession();
        if (result?.error) throw result.error;
        const session = result?.data?.session;
        const token = clean(session?.access_token);
        return token ? { status: "ready", token, userId: clean(session.user?.id) } : { status: "unavailable" };
      } catch (error) {
        const status = Number(error?.status || error?.statusCode || 0);
        const code = clean(error?.code || error?.error_code);
        const expired = error?.name === "AuthSessionMissingError" ||
          /^(session_not_found|session_expired|refresh_token_not_found|refresh_token_already_used)$/.test(code);
        return { status: expired && status < 500 && status !== 429 && !isNetwork(error) ? "expired" : "unavailable" };
      }
    }
    async function refresh() {
      return (await refreshSessionResult()).token || "";
    }

    return Object.freeze({
      requestCode, register, loginPassword, loginCode, loginGoogle, restore, subscribe, logout, watchFriends, accessToken, refresh, refreshSessionResult,
      sendEmailCode, verifyEmailCode, passwordLogin, sendRecovery, verifyRecovery, setPassword, reauthenticate,
      changeEmail, verifyEmailChange, updateProfile, user, linkGoogle, logoutAll, logoutOthers, mfa, storedSession,
      sendPhoneCode, verifyPhoneCode, changePhone, verifyPhoneChange,
      phoneEnabled: configuration.phoneEnabled === true, captcha: Boolean(captchaConfig),
    });
  }

  window.YowenSupabaseAuth = Object.freeze({ create, translate: translated, profileFrom, phone: Object.freeze({ regions: REGIONS, normalize: normalizePhone, regionOf, mask: maskPhone }) });
})();

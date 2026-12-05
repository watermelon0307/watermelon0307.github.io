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
      return kindError("rate", /email/i.test(code) ? "寄信太頻繁了，請過一分鐘再試。" : "嘗試太頻繁了，請過一分鐘再試。");
    }
    if (code === "invalid_credentials" || /invalid login credentials/i.test(original)) return kindError("credentials", "郵箱或密碼不對。忘記密碼的話，可以改用驗證碼登入或重設密碼。");
    if (code === "email_not_confirmed" || /email not confirmed/i.test(original)) return kindError("unconfirmed", "這個郵箱還沒驗證。用郵箱驗證碼登入一次，就會完成驗證。");
    if (/otp_expired|invalid_otp/i.test(code) || /token has expired|invalid token|otp.*(expired|invalid)/i.test(original)) return kindError("otp", "驗證碼不對或已過期，請再確認一次，或重新取得一組。");
    if (code === "weak_password" || /weak.?password|password should/i.test(original)) {
      const reasons = (error?.reasons ?? error?.weak_password?.reasons ?? []).map(String);
      if (reasons.includes("pwned") || /pwned|leaked|breach/i.test(original)) return kindError("weak", "這組密碼曾出現在外洩的資料裡，換一組比較安全。");
      return kindError("weak", "密碼太容易被猜到：至少 8 個字，並同時有英文字母和數字。");
    }
    if (code === "same_password" || /different from the old/i.test(original)) return kindError("same", "新密碼跟原本的一樣，換一組吧。");
    if (/reauthentication_needed|reauth_nonce_missing|reauthentication_not_valid/i.test(code) || /reauthenticat/i.test(original)) return kindError("reauth", "為了安全，要先用郵箱驗證碼確認是你本人。");
    if (code === "user_already_exists" || code === "email_exists" || /already (registered|been registered)|already exists/i.test(original)) return kindError("exists", "這個郵箱已經有帳號了。");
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

  function accountFrom(user) {
    if (!user?.id) return null;
    const login = clean(user.email ?? user.phone).toLowerCase();
    if (!login) return null;
    return {
      id: String(user.id), login,
      nick: clean(user.user_metadata?.nick ?? user.user_metadata?.name ?? user.user_metadata?.full_name) || login.split("@")[0],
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
      confirmed: Boolean(user.email_confirmed_at ?? user.confirmed_at),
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

    async function client() {
      if (!clientPromise) {
        clientPromise = (async () => {
          const factory = await loadFactory();
          return factory(url, key, { auth: {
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

    function requireEmail(target) {
      const email = clean(target).toLowerCase();
      if (!EMAIL_PATTERN.test(email)) throw kindError("email", "請輸入有效的郵箱（目前只開放郵箱登入）");
      return email;
    }

    async function requestCode({ target, purpose, password = "", resend = false }) {
      const email = requireEmail(target);
      const auth = (await client()).auth;
      if (purpose === "register") {
        if (resend) {
          unwrap(await auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } }));
        } else {
          const data = unwrap(await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo, data: { pw_set: true } } }));
          if (data.session) {
            await auth.signOut({ scope: "local" }).catch(() => {});
            throw new Error("請先在 Supabase 啟用 Confirm email，再使用郵箱驗證碼註冊");
          }
        }
      } else if (purpose === "login") {
        unwrap(await auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } }));
      } else throw new Error("不支援的驗證碼用途");
      return { expiresIn: 300, resendAfter: 60 };
    }

    async function register({ target, code }) {
      const data = unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" }));
      return authenticatedAccount(data);
    }

    async function loginPassword({ target, password }) {
      const data = unwrap(await (await client()).auth.signInWithPassword({ email: requireEmail(target), password: String(password ?? "") }));
      return authenticatedAccount(data);
    }

    async function loginCode({ target, code }) {
      const data = unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" }));
      return authenticatedAccount(data);
    }

    // 郵箱驗證碼（開場登入頁）：create＝沒有帳號就建立；回來的 isNew 讓開場決定要不要問名字
    async function sendEmailCode(target, { create: allowCreate = true, redirect = "" } = {}) {
      const email = requireEmail(target);
      unwrap(await (await client()).auth.signInWithOtp({ email, options: { shouldCreateUser: allowCreate, emailRedirectTo: clean(redirect) || redirectTo } }));
      return { email, cooldown: 60 };
    }
    async function verifyEmailCode(target, code) {
      const data = unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email" }));
      const account = authenticatedAccount(data);
      const user = data.user ?? data.session.user;
      return { account, profile: profileFrom(user), isNew: Date.now() - Date.parse(user.created_at || 0) < 15 * 60000 };
    }
    async function passwordLogin(target, password) {
      const data = unwrap(await (await client()).auth.signInWithPassword({ email: requireEmail(target), password: String(password ?? "") }));
      return { account: authenticatedAccount(data), profile: profileFrom(data.user ?? data.session.user) };
    }

    // 忘記密碼：寄「重設密碼」的驗證碼（信裡同時有連結）；輸入驗證碼就會登入，接著設新密碼
    async function sendRecovery(target, { redirect = "" } = {}) {
      const email = requireEmail(target);
      unwrap(await (await client()).auth.resetPasswordForEmail(email, { redirectTo: clean(redirect) || redirectTo }));
      return { email, cooldown: 60 };
    }
    async function verifyRecovery(target, code) {
      const data = unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "recovery" }));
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
      const data = unwrap(await (await client()).auth.verifyOtp({ email: requireEmail(target), token: clean(code), type: "email_change" }));
      const user = data.user ?? data.session?.user;
      return user ? profileFrom(user) : null;
    }

    async function updateProfile({ nick }) {
      const value = clean(nick).slice(0, 24);
      const data = unwrap(await (await client()).auth.updateUser({ data: { nick: value } }));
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
        result = await (await client()).auth.getSession();
      } catch (error) {
        const e = translated(error), stored = storedSession();
        if ((e.kind === "network" || e.kind === "library") && stored) return { ...accountFrom(stored.user), offline: true, reason: e.kind };
        throw e;
      }
      if (result?.error) {
        const e = translated(result.error), stored = storedSession();
        if (e.kind === "network" && stored) return { ...accountFrom(stored.user), offline: true, reason: "network" };
        throw e;
      }
      return accountFrom(result?.data?.session?.user);
    }

    async function subscribe(callback) {
      const auth = (await client()).auth;
      const result = auth.onAuthStateChange((event, session) => {
        const account = accountFrom(session?.user);
        // 不在 Supabase 回呼中 await 其他 Auth API，避免官方文件所述死鎖。
        setTimeout(() => callback(event, account), 0);
      });
      return () => result?.data?.subscription?.unsubscribe?.();
    }

    async function logout() { unwrap(await (await client()).auth.signOut({ scope: "local" })); }
    // 登出所有裝置：所有裝置的登入憑證都失效（別台下次換憑證時會被登出）
    async function logoutAll() { unwrap(await (await client()).auth.signOut({ scope: "global" })); }

    // 給後端（例如圖片文字辨識）用的登入憑證；快過期時 Supabase 會自己換新的
    async function accessToken() {
      const data = unwrap(await (await client()).auth.getSession());
      return clean(data.session?.access_token);
    }

    return Object.freeze({
      requestCode, register, loginPassword, loginCode, loginGoogle, restore, subscribe, logout, accessToken,
      sendEmailCode, verifyEmailCode, passwordLogin, sendRecovery, verifyRecovery, setPassword, reauthenticate,
      changeEmail, verifyEmailChange, updateProfile, user, linkGoogle, logoutAll, storedSession,
    });
  }

  window.YowenSupabaseAuth = Object.freeze({ create, translate: translated, profileFrom });
})();

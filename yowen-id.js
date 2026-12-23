/* ============================================================
   YOWEN ID — 開機後登入 / 註冊 / 手機與郵箱驗證碼
   ------------------------------------------------------------
   預設為清楚標示的本機示範：驗證碼只顯示在畫面，QQ／微信也是示範授權（只有本機示範模式才出現，正式模式不顯示）。
   正式模式可在本檔載入前設定 window.YOWEN_AUTH_CONFIG = { apiBase }。
   Supabase 模式（正式上線用的）：
     - 登入狀態壞掉（別台按了「登出所有裝置」、憑證失效）時，不硬把人轉走：上方出現「登入已過期，重新登入」，這台的資料照常可用。
     - 離線、或登入元件載不進來，但這台還存著登入：先用這台的資料打開，上方提示「重試」，連上網路後自動恢復。
     - 同一個瀏覽器的其他分頁登出／登入，這一頁跟著變（Supabase 用 BroadcastChannel 通知）。
     - window.YowenID.provider() 給「帳號與安全」（os/Account.dc.html）用：改密碼、換郵箱、登出所有裝置、刪除帳號前的驗證。
   apiBase 例：https://example.com/api/auth（不可在瀏覽器放服務商密鑰）。

   正式服務接點（皆 POST JSON，session 由伺服器以 HttpOnly Cookie 管理）：
     /code/request    { target, purpose } -> { requestId, expiresIn?, resendAfter? }
     /register        { target, password, code, requestId } -> { user }
     /login/password  { target, password } -> { user }
     /login/code      { target, code, requestId } -> { user }
     /logout          {} -> {}
   user 至少包含 id、login，可另含 nick。只有 2xx 才視為發碼或登入成功。
   ============================================================ */
(() => {
  "use strict";

  const LS_ACCOUNTS = "yowen_accounts";
  const LS_SESSION = "yowen_session";
  const LS_OAUTH = "yowen_oauth_demo_identities";
  const LS_INTENT = "yowen_logout_intent";     // 使用者自己按了登出（所有分頁共用）：收到 SIGNED_OUT 時分辨「自己登出」與「登入過期」
  const LS_LAST_EMAIL = "yowen_last_email";    // 上次登入用的郵箱：開場登入頁幫你填好
  const CODE_TTL = 5 * 60 * 1000;
  const CODE_RESEND = 60;
  const MAX_CODE_ATTEMPTS = 5;
  const configured = window.YOWEN_AUTH_CONFIG ?? {};
  const API_BASE = String(
    configured.apiBase ?? document.querySelector('meta[name="yowen-auth-api"]')?.content ?? "",
  ).trim().replace(/\/+$/, "");
  const supabase = configured.provider === "supabase";
  const googleOAuth = supabase && configured.googleOAuthEnabled === true;
  const remote = Boolean(API_BASE) || supabase;
  const authMode = supabase ? "supabase" : API_BASE ? "remote" : "demo";
  let cloudReady = !supabase;
  let cloudAccount = null;
  let supabaseProviderPromise = null;
  let readyPromise = null;
  let lastAuthenticatedId = "";
  let pendingLogout = null;

  function cloudProvider() {
    if (!supabaseProviderPromise) {
      supabaseProviderPromise = Promise.resolve().then(() => {
        if (!window.YowenSupabaseAuth?.create) throw new Error("Supabase 登入元件尚未載入");
        return window.YowenSupabaseAuth.create(configured);
      });
      supabaseProviderPromise.catch(() => { supabaseProviderPromise = null; });   // 失敗不要記住，下次再試
    }
    return supabaseProviderPromise;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = (value) => String(value ?? "").replace(
    /[&<>"']/g,
    (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
  );

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }

  function randomId(prefix = "u_") {
    if (crypto.randomUUID) return prefix + crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return prefix + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function emailTarget(value) {
    const target = String(value ?? "").trim().toLowerCase();
    return target.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target) ? target : null;
  }

  function phoneTarget(value) {
    let target = String(value ?? "").trim().replace(/[\s().-]/g, "");
    if (target.startsWith("00")) target = "+" + target.slice(2);
    if (/^09\d{8}$/.test(target)) target = "+886" + target.slice(1);
    else if (/^1[3-9]\d{9}$/.test(target)) target = "+86" + target;
    return /^\+[1-9]\d{7,14}$/.test(target) ? target : null;
  }

  function normalizeTarget(value) {
    return emailTarget(value) ?? phoneTarget(value) ?? String(value ?? "").trim().toLowerCase();
  }

  function isAccount(value) { return Boolean(emailTarget(value) ?? phoneTarget(value)); }
  function accountKind(value) { return emailTarget(value) ? "email" : "phone"; }

  function maskTarget(value) {
    const target = normalizeTarget(value);
    if (emailTarget(target)) {
      const [name, domain] = target.split("@");
      return `${name.slice(0, 2)}${name.length > 2 ? "***" : ""}@${domain}`;
    }
    return target.length > 7 ? `${target.slice(0, 4)}****${target.slice(-4)}` : target;
  }

  function hex(buffer) {
    return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function legacyHash(text) {
    return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  }

  async function passwordHash(password, salt) {
    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 120000 },
      key,
      256,
    );
    return hex(bits);
  }

  function accounts() {
    const value = readJson(LS_ACCOUNTS, []);
    return Array.isArray(value) ? value.filter((item) => item && item.id && item.login) : [];
  }

  function findAccount(login) {
    const raw = String(login ?? "").trim().toLowerCase();
    const target = normalizeTarget(login);
    return accounts().find((account) => {
      const saved = String(account.login).trim().toLowerCase();
      return saved === raw || normalizeTarget(saved) === target;
    }) ?? null;
  }

  function saveAccount(account) {
    return writeJson(LS_ACCOUNTS, [...accounts().filter((item) => item.id !== account.id), account]);
  }

  function session() {
    // Supabase 驗證完成前，不信任舊版 yowen_session，避免短暫解鎖私人資料。
    if (supabase) return cloudReady && cloudAccount ? { ...cloudAccount } : null;
    const value = readJson(LS_SESSION, null);
    return value && value.id && value.login ? value : null;
  }

  function setSession(account, via) {
    const previous = readJson(LS_SESSION, null);
    if (supabase && previous?.mode === "demo" && previous.id && previous.id !== account.id) {
      // 音樂模組據此複製本機示範帳號資料；原帳號與原始收藏均不刪除。
      writeJson("yowen_demo_music_source_v1", { id: previous.id });
    }
    const value = {
      id: account.id,
      login: account.login,
      nick: account.nick ?? account.login,
      via,
      mode: authMode,
      at: Date.now(),
    };
    if (!writeJson(LS_SESSION, value)) throw new Error("這台裝置無法保存登入狀態，請檢查瀏覽器儲存權限");
    if (supabase) {
      cancelLogoutCheck();
      cloudAccount = { ...value };
      if (emailTarget(account.login)) { try { localStorage.setItem(LS_LAST_EMAIL, account.login); } catch { /* 存不了就算了 */ } }
    }
  }

  function clearSession() {
    cloudAccount = null;
    if (status.closing) setStatus({ closing: 0 });
    lastAuthenticatedId = "";
    localStorage.removeItem(LS_SESSION);
  }

  function localAccount(target, password = "") {
    return (async () => {
      const salt = randomId("salt_");
      const kind = accountKind(target);
      return {
        id: randomId(),
        login: target,
        kind,
        salt,
        hash: password ? await passwordHash(password, salt) : "",
        hashAlgorithm: password ? "PBKDF2-SHA256-120000" : "",
        nick: kind === "phone" ? `用戶 ${target.slice(-4)}` : target.split("@")[0],
        createdAt: Date.now(),
      };
    })();
  }

  async function post(path, body) {
    let response;
    try {
      response = await fetch(API_BASE + path, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error("無法連接登入服務，請檢查網路後再試");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.error?.message ?? data.error ?? data.message;
      throw new Error(typeof detail === "string" && detail ? detail : `登入服務回應錯誤（${response.status}）`);
    }
    return data;
  }

  function remoteAccount(data) {
    const user = data.user ?? data.account ?? data;
    if (!user?.id || !user?.login) throw new Error("登入服務缺少有效的用戶資料");
    return { id: String(user.id), login: String(user.login), nick: String(user.nick ?? user.login) };
  }

  let pendingCode = null;
  let resendAt = 0;
  let ticker = 0;

  function localCode(target, purpose) {
    const values = crypto.getRandomValues(new Uint32Array(1));
    const code = String(100000 + (values[0] % 900000));
    pendingCode = {
      login: target,
      requestId: randomId("local_"),
      code,
      purpose,
      exp: Date.now() + CODE_TTL,
      attempts: 0,
    };
    resendAt = Date.now() + CODE_RESEND * 1000;
  }

  function checkLocalCode(target, input, purpose) {
    if (!pendingCode || pendingCode.login !== target || pendingCode.purpose !== purpose) return "請先取得這個帳號的驗證碼";
    if (Date.now() > pendingCode.exp) { pendingCode = null; return "驗證碼已過期，請重新取得"; }
    if (pendingCode.attempts >= MAX_CODE_ATTEMPTS) { pendingCode = null; return "錯誤次數過多，請重新取得驗證碼"; }
    if (!/^\d{6}$/.test(String(input).trim())) return "請輸入 6 位數字驗證碼";
    if (pendingCode.code !== String(input).trim()) {
      pendingCode.attempts += 1;
      const remaining = MAX_CODE_ATTEMPTS - pendingCode.attempts;
      if (remaining <= 0) { pendingCode = null; return "錯誤次數過多，舊驗證碼已失效，請重新取得"; }
      return `驗證碼不正確，還可嘗試 ${remaining} 次`;
    }
    pendingCode = null;
    return null;
  }

  const G = {
    el: null,
    tab: "login",
    method: "password",
    oauth: null,
    busy: false,
    msg: "",
    msgOk: false,
  };

  function bootDone() { return !document.querySelector(".cy-boot, .ui-boot"); }

  async function gateLoop() {
    if (G.el || !bootDone() || session() || status.expired) return;   // 登入過期：等使用者自己按「重新登入」，不硬轉走
    if (!document.getElementById("root")?.children.length) return;
    mount();
  }

  // 新版登入在開場動畫（window.YOWEN_GATE_URL，由 index.html 設定）：Supabase 恢復完、確定沒有登入才轉過去；
  // 恢復中只留一層暗色遮罩，不顯示舊的登入卡，避免已登入的人被轉走。
  let gateRedirected = false;
  function goNewGate() {
    if (!window.YOWEN_GATE_URL || !supabase) return false;
    if (cloudReady && !session() && !gateRedirected) { gateRedirected = true; window.location.replace(window.YOWEN_GATE_URL); }
    return true;
  }

  function mount() {
    if (G.el || session()) return;
    const element = document.createElement("div");
    element.className = "yid-gate";
    element.innerHTML = '<div class="yid-card" role="dialog" aria-modal="true" aria-labelledby="yidTitle"></div>';
    document.body.appendChild(element);
    G.el = element;
    if (goNewGate()) {
      element.querySelector(".yid-card").hidden = true;
      // 還在跟登入服務確認（存著的登入過期時要換新的）：不要只有一片黑，說明正在做什麼；最多等幾秒（yowen-supabase.js 的 restore 有上限），連不上就先用這台的資料打開
      if (!cloudReady) {
        const note = document.createElement("p");
        note.className = "yid-wait";
        note.setAttribute("role", "status");
        note.textContent = bt("checking");
        element.appendChild(note);
      }
      return;
    }
    render();
    ticker = window.setInterval(updateCountdown, 1000);
  }

  function unmount() {
    window.clearInterval(ticker);
    ticker = 0;
    G.el?.remove();
    G.el = null;
    G.oauth = null;
    G.busy = false;
  }

  function setMsg(text, ok = false) {
    G.msg = text;
    G.msgOk = ok;
    const message = $(".yid-msg", G.el);
    if (message) { message.textContent = text; message.classList.toggle("ok", ok); }
  }

  function render() {
    if (goNewGate()) { const card = G.el?.querySelector(".yid-card"); if (card) card.hidden = true; return; }
    const card = $(".yid-card", G.el);
    if (!card) return;
    const keep = {};
    card.querySelectorAll("[data-f]").forEach((input) => { keep[input.dataset.f] = input.value; });
    const environment = supabase ? "SUPABASE AUTH" : API_BASE ? "REMOTE AUTH" : "LOCAL DEMO";
    card.innerHTML =
      `<div class="yid-brand"><div class="yid-logo" id="yidTitle">餘溫</div><div class="yid-sub">YOWEN ID // IDENTITY GATE</div><span class="yid-environment ${remote ? "remote" : "demo"}">${environment}</span></div>` +
      (!cloudReady
        ? '<p class="yid-notice remote" role="status">正在安全恢復登入狀態…</p>'
        : G.oauth ? oauthHtml(G.oauth) : authHtml());
    card.querySelectorAll("[data-f]").forEach((input) => {
      if (keep[input.dataset.f] != null) input.value = keep[input.dataset.f];
    });
    wire(card);
    updateCountdown();
  }

  function noticeHtml() {
    if (supabase) return '<p class="yid-notice remote">用郵箱驗證碼或密碼登入；驗證碼只寄到你的信箱，不會顯示在畫面。手機號、微信、QQ 登入即將開放。</p>';
    return remote
      ? '<p class="yid-notice remote">由正式登入服務處理帳號與驗證碼；服務回應成功後才會顯示已發送。</p>'
      : '<p class="yid-notice">本機示範（開發用）：不會真的發簡訊、郵件或連接 QQ／微信；帳號只保存在這台裝置。</p>';
  }

  function authHtml() {
    const accountInput = (placeholder = "+886 912345678 / name@example.com") =>
      `<label class="yid-field"><span>${supabase ? "郵箱" : "手機號或郵箱"}</span><input data-f="login" inputmode="email" placeholder="${supabase ? "name@example.com" : placeholder}" autocomplete="username" maxlength="254" /></label>`;
    const accountHint = supabase
      ? '<p class="yid-field-hint">目前雲端登入開放郵箱；手機簡訊尚未配置。</p>'
      : '<p class="yid-field-hint">手機可用國際格式、台灣 09 開頭或中國大陸 11 位號碼。</p>';
    const tabs = [["login", "登入"], ["register", "註冊"]]
      .map(([key, text]) => `<button type="button" data-tab="${key}" aria-pressed="${G.tab === key}" class="${G.tab === key ? "on" : ""}" ${G.busy ? "disabled" : ""}>${text}</button>`).join("");

    if (G.tab === "register") {
      return `<div class="yid-tabs">${tabs}</div>${noticeHtml()}` +
        accountInput() + accountHint +
        '<label class="yid-field"><span>密碼（至少 8 位，含字母與數字）</span><input data-f="pass" type="password" placeholder="設定密碼" autocomplete="new-password" maxlength="128" /></label>' +
        '<label class="yid-field"><span>確認密碼</span><input data-f="pass2" type="password" placeholder="再輸入一次" autocomplete="new-password" maxlength="128" /></label>' +
        '<label class="yid-field"><span>驗證碼</span><div class="yid-code-row"><input data-f="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="6 位數字" /><button type="button" data-send>發送驗證碼</button></div></label>' +
        smsHtml("register") +
        `<div class="yid-msg ${G.msgOk ? "ok" : ""}" role="status" aria-live="polite">${esc(G.msg)}</div>` +
        `<button type="button" class="yid-go" data-submit ${G.busy ? "disabled" : ""}>${G.busy ? "處理中…" : "註冊並登入"}</button>` +
        '<div class="yid-alt">已經有帳號？<button type="button" data-tab="login">直接登入</button></div>';
    }

    // QQ／微信只在本機示範模式出現（標明「示範」）；正式模式沒有接上這兩種登入，不顯示
    const methods = [
      ["password", "密碼"], ["code", "驗證碼"],
      ...(remote ? [] : [["qq", "QQ 示範"], ["wx", "微信示範"]]),
      ...(googleOAuth ? [["google", "Google"]] : []),
    ].map(([key, text]) => `<button type="button" data-method="${key}" aria-pressed="${G.method === key}" class="${key === "qq" ? "yid-qq" : key === "wx" ? "yid-wx" : key === "google" ? "yid-google" : ""} ${G.method === key ? "on" : ""}" ${G.busy ? "disabled" : ""}>${text}</button>`).join("");
    let body = "";
    if (G.method === "password") {
      body = accountInput() +
        '<label class="yid-field"><span>密碼</span><input data-f="pass" type="password" placeholder="密碼" autocomplete="current-password" maxlength="128" /></label>' +
        (supabase ? '<p class="yid-field-hint">忘記密碼？<button type="button" class="yid-inline" data-method="code">改用驗證碼登入</button>，之後在「設定 › 帳號與錢包 › 帳號與安全」重設。</p>' : '');
    } else if (G.method === "code") {
      body = accountInput("用來接收驗證碼") +
        '<label class="yid-field"><span>驗證碼</span><div class="yid-code-row"><input data-f="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="6 位數字" /><button type="button" data-send>發送驗證碼</button></div></label>' +
        smsHtml("login");
    }
    return `<div class="yid-tabs">${tabs}</div>${noticeHtml()}<div class="yid-methods">${methods}</div>` + body +
      `<div class="yid-msg ${G.msgOk ? "ok" : ""}" role="status" aria-live="polite">${esc(G.msg)}</div>` +
      `<button type="button" class="yid-go" data-submit ${G.busy ? "disabled" : ""}>${G.busy ? "處理中…" : G.method === "code" ? "驗證並登入" : "登入"}</button>` +
      '<div class="yid-alt">第一次用？<button type="button" data-tab="register">註冊新帳號</button></div>';
  }

  function smsHtml(purpose) {
    if (remote || !pendingCode || pendingCode.purpose !== purpose || Date.now() > pendingCode.exp) return "";
    const email = accountKind(pendingCode.login) === "email";
    return '<div class="yid-sms">' +
      `<div class="yid-sms-head"><span>${email ? "模擬郵件 // MAIL" : "模擬簡訊 // SMS"}</span><span>5 分鐘內有效</span></div>` +
      `【餘溫 WARMTH】驗證碼 <b>${pendingCode.code}</b>，你正在${purpose === "register" ? "註冊" : "登入"} YOWEN ID，請勿洩露。` +
      `<div class="yid-sms-note">這不是真的${email ? "郵件" : "簡訊"}；示範驗證碼只顯示於此畫面，連續錯誤 ${MAX_CODE_ATTEMPTS} 次會失效。</div></div>`;
  }

  function oauthHtml(kind) {
    const qq = kind === "qq";
    return `<div class="yid-oauth ${kind}">` +
      `<div class="yid-oauth-logo" aria-hidden="true">${qq ? "Q" : "微"}</div>` +
      `<p>「餘溫 WARMTH」申請取得你的${qq ? " QQ " : " 微信 "}公開資料<br>（暱稱、頭像）</p>` +
      '<div class="yid-oauth-btns"><button type="button" class="yid-ghost" data-oauth-cancel>取消</button><button type="button" class="yid-go" data-oauth-ok>同意示範授權</button></div>' +
      `<div class="yid-oauth-note">本機示範：不會連接${qq ? "騰訊 QQ" : "微信"}伺服器；授權身分只保存在這台裝置，重複登入會沿用同一示範帳號。</div></div>`;
  }

  function val(name) { return $(`[data-f="${name}"]`, G.el)?.value?.trim() ?? ""; }

  function wire(card) {
    card.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
      G.tab = button.dataset.tab; G.msg = ""; G.oauth = null; render();
    }));
    card.querySelectorAll("[data-method]").forEach((button) => button.addEventListener("click", () => {
      const method = button.dataset.method;
      if (method === "google") { onGoogle(); return; }
      if (method === "qq" || method === "wx") {
        if (remote) return;   // 正式模式不顯示這兩個按鈕；保險起見也不做任何事
        G.oauth = method; G.msg = ""; render(); return;
      }
      G.method = method; G.msg = ""; render();
    }));
    $("[data-send]", card)?.addEventListener("click", onSendCode);
    $("[data-submit]", card)?.addEventListener("click", onSubmit);
    $("[data-oauth-ok]", card)?.addEventListener("click", () => onOAuth(G.oauth));
    $("[data-oauth-cancel]", card)?.addEventListener("click", () => { G.oauth = null; render(); });
    card.querySelectorAll("input").forEach((input) => input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); onSubmit(); }
    }));
  }

  function updateCountdown() {
    if (!G.el) return;
    if (pendingCode && Date.now() > pendingCode.exp) {
      pendingCode = null;
      resendAt = 0;
      render();
      setMsg("驗證碼已過期，請重新取得");
      return;
    }
    const button = $("[data-send]", G.el);
    if (!button) return;
    const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
    button.disabled = G.busy || seconds > 0;
    button.textContent = seconds > 0 ? `重新發送（${seconds} 秒）` : pendingCode ? "重新發送驗證碼" : "發送驗證碼";
  }

  function validPassword(password) { return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password); }

  async function onSendCode() {
    if (G.busy || !cloudReady) return;
    if (supabase && !emailTarget(val("login"))) return setMsg("目前雲端登入只開放郵箱，請輸入有效郵箱");
    if (!isAccount(val("login"))) return setMsg("請輸入有效的國際手機號或郵箱");
    const target = normalizeTarget(val("login"));
    const purpose = G.tab === "register" ? "register" : "login";
    if (purpose === "register") {
      if (!validPassword(val("pass"))) return setMsg("密碼至少 8 位，且要同時包含字母與數字");
      if (val("pass") !== val("pass2")) return setMsg("兩次輸入的密碼不一致");
    }
    if (purpose === "register" && !remote && findAccount(target)) return setMsg("這個帳號已註冊，請直接登入");
    if (Date.now() < resendAt) return updateCountdown();
    G.busy = true;
    updateCountdown();
    try {
      if (supabase) {
        const provider = await cloudProvider();
        const data = await provider.requestCode({
          target, purpose, password: val("pass"),
          resend: Boolean(pendingCode?.login === target && pendingCode.purpose === purpose),
        });
        const ttl = Math.min(Math.max(Number(data.expiresIn) || 300, 30), 600);
        const wait = Math.min(Math.max(Number(data.resendAfter) || 60, 5), 300);
        pendingCode = { login: target, requestId: "supabase", code: "", purpose, exp: Date.now() + ttl * 1000, attempts: 0 };
        resendAt = Date.now() + wait * 1000;
        setMsg(`驗證碼已發送到 ${maskTarget(target)}`, true);
      } else if (API_BASE) {
        const data = await post("/code/request", { target, purpose });
        if (!data.requestId) throw new Error("發碼服務缺少 requestId");
        const ttl = Math.min(Math.max(Number(data.expiresIn) || 300, 30), 600);
        const wait = Math.min(Math.max(Number(data.resendAfter) || 60, 5), 300);
        pendingCode = { login: target, requestId: String(data.requestId), code: "", purpose, exp: Date.now() + ttl * 1000, attempts: 0 };
        resendAt = Date.now() + wait * 1000;
        setMsg(`驗證碼已發送到 ${maskTarget(target)}`, true);
      } else {
        localCode(target, purpose);
        render();
        setMsg(`本機示範驗證碼已產生（${maskTarget(target)}），並未實際發送`, true);
      }
    } catch (error) {
      setMsg(error?.message ?? String(error));
    } finally {
      G.busy = false;
      if (G.el) { render(); updateCountdown(); }
    }
  }

  async function onSubmit() {
    if (G.busy || !cloudReady) return;
    const rawLogin = val("login");
    if (supabase && !emailTarget(rawLogin)) return setMsg("目前雲端登入只開放郵箱，請輸入有效郵箱");
    if (!isAccount(rawLogin)) return setMsg("請輸入有效的手機號或郵箱");
    const target = normalizeTarget(rawLogin);
    const purpose = G.tab === "register" ? "register" : "login";

    if (purpose === "register") {
      if (!validPassword(val("pass"))) return setMsg("密碼至少 8 位，且要同時包含字母與數字");
      if (val("pass") !== val("pass2")) return setMsg("兩次輸入的密碼不一致");
      if (!remote && findAccount(target)) return setMsg("這個帳號已註冊，請直接登入");
    }
    if (G.method === "password" && purpose === "login" && !val("pass")) return setMsg("請輸入密碼");
    if ((G.method === "code" || purpose === "register") && !/^\d{6}$/.test(val("code"))) return setMsg("請輸入 6 位數字驗證碼");

    G.busy = true;
    render();
    try {
      let account;
      let via;
      if (supabase) {
        const provider = await cloudProvider();
        if (purpose === "register") {
          if (!pendingCode || pendingCode.login !== target || pendingCode.purpose !== purpose) throw new Error("請先取得這個帳號的驗證碼");
          account = await provider.register({ target, code: val("code") });
          via = "email";
        } else if (G.method === "password") {
          account = await provider.loginPassword({ target, password: val("pass") });
          via = "password";
        } else {
          if (!pendingCode || pendingCode.login !== target || pendingCode.purpose !== "login") throw new Error("請先取得這個帳號的驗證碼");
          account = await provider.loginCode({ target, code: val("code") });
          via = "code";
        }
        pendingCode = null;
      } else if (API_BASE) {
        if (purpose === "register") {
          if (!pendingCode || pendingCode.login !== target || pendingCode.purpose !== purpose) throw new Error("請先取得這個帳號的驗證碼");
          account = remoteAccount(await post("/register", { target, password: val("pass"), code: val("code"), requestId: pendingCode.requestId }));
          via = accountKind(target);
        } else if (G.method === "password") {
          account = remoteAccount(await post("/login/password", { target, password: val("pass") }));
          via = "password";
        } else {
          if (!pendingCode || pendingCode.login !== target || pendingCode.purpose !== "login") throw new Error("請先取得這個帳號的驗證碼");
          account = remoteAccount(await post("/login/code", { target, code: val("code"), requestId: pendingCode.requestId }));
          via = "code";
        }
        pendingCode = null;
      } else if (purpose === "register") {
        const error = checkLocalCode(target, val("code"), "register");
        if (error) throw new Error(error);
        account = await localAccount(target, val("pass"));
        if (!saveAccount(account)) throw new Error("無法保存本機帳號");
        via = accountKind(target);
      } else if (G.method === "password") {
        account = findAccount(target);
        if (!account) throw new Error("找不到這個帳號，請先註冊");
        if (!account.hash) throw new Error("這個帳號沒有設定密碼，請使用驗證碼或原授權方式登入");
        const actual = account.hashAlgorithm === "PBKDF2-SHA256-120000"
          ? await passwordHash(val("pass"), account.salt)
          : await legacyHash(account.salt + val("pass"));
        if (actual !== account.hash) throw new Error("帳號或密碼不正確");
        via = "password";
      } else {
        const error = checkLocalCode(target, val("code"), "login");
        if (error) throw new Error(error);
        account = findAccount(target);
        if (!account) {
          account = await localAccount(target);
          if (!saveAccount(account)) throw new Error("無法保存本機帳號");
        }
        via = "code";
      }
      setSession(account, via);
      afterAuth(account, via);
    } catch (error) {
      setMsg(error?.message ?? String(error));
    } finally {
      G.busy = false;
      if (G.el) render();
    }
  }

  async function onGoogle() {
    if (G.busy || !cloudReady || !googleOAuth) return;
    G.busy = true;
    setMsg("正在前往 Google 授權…", true);
    render();
    try {
      await (await cloudProvider()).loginGoogle();
    } catch (error) {
      setMsg(error?.message ?? String(error));
    } finally {
      G.busy = false;
      if (G.el) render();
    }
  }

  function onOAuth(kind) {
    if (G.busy || remote || !["qq", "wx"].includes(kind)) return;
    const identities = readJson(LS_OAUTH, {});
    if (!identities[kind]) identities[kind] = randomId(`${kind}_`);
    const identity = identities[kind];
    writeJson(LS_OAUTH, identities);
    const login = `${kind}:${identity}`;
    let account = accounts().find((item) => item.login === login);
    if (!account) {
      account = {
        id: randomId(), login, kind, salt: "", hash: "", hashAlgorithm: "",
        nick: `${kind === "qq" ? "QQ" : "微信"}示範用戶`, createdAt: Date.now(),
      };
      if (!saveAccount(account)) return setMsg("無法保存本機示範帳號");
    }
    try { setSession(account, kind); afterAuth(account, kind); } catch (error) { setMsg(error.message); }
  }

  function afterAuth(account, via) {
    unmount();
    if (lastAuthenticatedId === account.id) return;
    lastAuthenticatedId = account.id;
    try { localStorage.removeItem(LS_INTENT); } catch { /* 儲存空間不可用 */ }
    document.dispatchEvent(new CustomEvent("yowen:authenticated", {
      detail: { id: account.id, login: account.login, nick: account.nick, via, mode: authMode },
    }));
    if (supabase) setTimeout(() => { if (cloudAccount?.id === account.id && !status.offline) checkClosing(account); }, 3500);
  }

  function emitLogout(previous) {
    document.dispatchEvent(new CustomEvent("yowen:logout", {
      detail: { id: previous?.id ?? "", login: previous?.login ?? "" },
    }));
  }

  function resetGate() {
    pendingCode = null;
    resendAt = 0;
    G.tab = "login";
    G.method = "password";
    G.msg = "";
    unmount();
    if (bootDone()) mount();
  }

  function storedCloudAccount() {
    try {
      let value = JSON.parse(localStorage.getItem(configured.storageKey || "yowen_supabase_auth_v1") || "null");
      value = value?.currentSession ?? value;
      const user = value?.refresh_token ? value.user : null;
      const login = String(user?.email ?? "").trim().toLowerCase();
      if (!user?.id || !login) return null;
      return { id: String(user.id), login, nick: String(user.user_metadata?.nick ?? user.user_metadata?.name ?? "").trim() || login.split("@")[0] };
    } catch { return null; }
  }
  function markIntent() {
    const stamp = String(Date.now());
    try { localStorage.setItem(LS_INTENT, stamp); } catch { /* 略過 */ }
    return stamp;
  }
  function recentIntent(since) {
    try {
      const stamp = Number(localStorage.getItem(LS_INTENT));
      const age = Date.now() - stamp;
      return stamp > 0 && stamp >= since && age >= 0 && age < 60000;
    } catch { return false; }
  }
  function cancelLogoutCheck() {
    if (pendingLogout) clearTimeout(pendingLogout.timer);
    pendingLogout = null;
  }
  function resolveLogout() {
    const check = pendingLogout;
    cancelLogoutCheck();
    if (!check || cloudAccount) return;
    if (recentIntent(check.since)) {
      setStatus({ expired: false, offline: "" });
      resetGate();
    } else setStatus({ expired: true, offline: "" });
  }
  // Supabase 的跨分頁通知可能先於同一裝置的儲存事件。只等候提示文字
  // 所需的資訊，使用者權限在 SIGNED_OUT 當下就會撤銷。
  if (supabase) window.addEventListener("storage", event => {
    if (pendingLogout && event.key === LS_INTENT && recentIntent(pendingLogout.since)) resolveLogout();
  });

  async function logout() {
    const original = cloudAccount;
    const previous = session();
    markIntent();
    if (supabase) {
      try { await (await cloudProvider()).logout(); } catch { /* 本機仍要登出 */ }
      if (original !== cloudAccount) return;
    } else if (API_BASE) {
      try { await post("/logout", {}); } catch { /* 本機仍要登出 */ }
    }
    setStatus({ expired: false, offline: "" });
    clearSession();
    emitLogout(previous);
    resetGate();
  }

  // 登出所有裝置：伺服器讓這個帳號所有的登入憑證失效（別台下次換憑證時就會出現「登入已過期」），這台也登出
  async function logoutAll() {
    if (!supabase) return logout();
    const intent = markIntent();
    const original = cloudAccount;
    try {
      await (await cloudProvider()).logoutAll();
    } catch (error) {
      try {
        if (localStorage.getItem(LS_INTENT) === intent) localStorage.removeItem(LS_INTENT);
      } catch { /* 儲存空間不可用 */ }
      throw error;
    }
    if (original !== cloudAccount) return;
    const previous = session();
    setStatus({ expired: false, offline: "" });
    clearSession();
    emitLogout(previous);
    resetGate();
  }

  // 帳號刪除之後：清掉這台的登入與帳號層級的資料（虹幣快取、身分清單、雲端同步紀錄、記住的郵箱、小號在這台的資料…）
  // 主身分在這台的角色與聊天要不要清，由呼叫的人決定（帳號與安全頁的勾選）
  function forgetAccount() {
    markIntent();
    const previous = session();
    clearSession();
    setStatus({ expired: false, offline: "" });
    const shared = /^(yowen_|yw\.idn|warmth\.coins$|warmth\.coinlog$|warmth\.owned$|warmth\.acct\.|warmth\.cloud\.|warmth\.session$|idn:|sb-)/;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && shared.test(k) && k !== LS_INTENT) keys.push(k); }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch { /* 略過 */ }
    emitLogout(previous);
  }

  // ---------- 狀態列：登入過期、離線（不擋住 App，這台的資料照常可用） ----------
  const status = { expired: false, offline: "", closing: 0 };
  let tokenLost = false;   // 上一次拿登入憑證是不是因為連不上才失敗
  const BANNER = {
    expired: ["登入已過期，雲端功能先暫停了；這台裝置上的資料都還在。", "登录已过期，云端功能先暂停了；这台设备上的数据都还在。", "ログインの有効期限が切れました。クラウド機能は一時停止中です（この端末のデータはそのままです）。", "로그인이 만료되어 클라우드 기능이 잠시 멈췄어요. 이 기기의 데이터는 그대로예요.", "Your sign-in expired, so cloud features are paused. Everything on this device is still here."],
    relogin: ["重新登入", "重新登录", "ログインし直す", "다시 로그인", "Sign in again"],
    server: ["登入服務暫時無法使用，先使用本機資料，稍後會自動重試。", "登录服务暂时无法使用，先使用本机数据，稍后会自动重试。", "ログインサービスに接続できません。端末のデータを使用し、後で再試行します。", "로그인 서비스를 이용할 수 없어 기기 데이터를 사용하고 잠시 후 다시 시도합니다.", "Sign-in is temporarily unavailable. Using local data and retrying shortly."],
    network: ["目前離線：先用這台裝置上的資料，連上網路後雲端功能會自動恢復。", "目前离线：先用这台设备上的数据，连上网络后云端功能会自动恢复。", "オフラインです。この端末のデータで動いています。ネットにつながると自動で戻ります。", "오프라인이에요. 이 기기의 데이터로 쓰는 중이고, 인터넷에 연결되면 자동으로 돌아와요.", "You're offline. Using what's on this device; cloud features come back when you reconnect."],
    library: ["登入元件沒有載入完成：先用這台裝置上的資料。", "登录组件没有加载完成：先用这台设备上的数据。", "ログイン部品を読み込めませんでした。この端末のデータで動いています。", "로그인 구성 요소를 불러오지 못했어요. 이 기기의 데이터로 쓰는 중이에요.", "The sign-in component didn't load. Using what's on this device for now."],
    closing: ["帳號將在 {n} 天後刪除", "账号将在 {n} 天后删除", "アカウントは{n}日後に削除されます。今なら取り消せます。", "계정이 {n}일 후 삭제됩니다. 지금 취소할 수 있습니다.", "Your account will be deleted in {n} days. You can still cancel."],
    soon: ["帳號即將刪除", "账号即将删除", "アカウントはまもなく削除されます。", "계정이 곧 삭제됩니다.", "Your account is about to be deleted."],
    see: ["查看", "查看", "確認", "보기", "View"],
    retry: ["重試", "重试", "再試行", "다시 시도", "Retry"],
    checking: ["正在確認登入…連線慢的話會先用這台裝置上的資料打開。", "正在确认登录…连接慢的话会先用这台设备上的数据打开。", "ログインを確認中…接続が遅いときは、この端末のデータで先に開きます。", "로그인 확인 중… 연결이 느리면 이 기기의 데이터로 먼저 열어요.", "Checking your sign-in… If the connection is slow, we'll open with what's on this device."],
    close: ["關閉", "关闭", "閉じる", "닫기", "Close"],
  };
  function bt(key) {
    let lang = "zh-Hant"; try { lang = localStorage.getItem("warmth.lang") || "zh-Hant"; } catch { /* 略過 */ }
    const i = Math.max(0, ["zh-Hant", "zh-Hans", "ja", "ko", "en"].indexOf(lang));
    return BANNER[key][i] || BANNER[key][0];
  }
  let bannerEl = null, bannerShut = "";
  function paintBanner() {
    const kind = status.expired ? "expired" : status.offline ? status.offline : status.closing ? "closing" : "";
    let top = true; try { top = window.top === window; } catch { top = false; }
    if (!kind || bannerShut === kind || !document.body || !top) { bannerEl?.remove(); bannerEl = null; return; }
    if (!bannerEl) {
      bannerEl = document.createElement("div");
      bannerEl.className = "yid-banner";
      bannerEl.setAttribute("role", "status");
      bannerEl.setAttribute("aria-live", "polite");
      bannerEl.addEventListener("click", (event) => {
        const b = event.target.closest?.("[data-yb]"); if (!b) return;
        const a = b.dataset.yb;
        if (a === "see") { bannerShut = "closing"; paintBanner(); window.WarmthOS?.nav?.("Social.html#close"); }
        else if (a === "close") { bannerShut = bannerEl?.dataset.kind || ""; paintBanner(); }
        else if (a === "relogin") relogin();
        else if (a === "retry") retryRestore(true);
      });
    }
    if (bannerEl.dataset.kind !== kind) {
      bannerEl.dataset.kind = kind;
      const act = kind === "expired" ? ["relogin", bt("relogin")] : kind === "closing" ? ["see", bt("see")] : ["retry", bt("retry")];
      bannerEl.innerHTML = `<span class="yid-banner-dot" aria-hidden="true"></span><span class="yid-banner-tx">${esc(kind === "closing" && status.closing <= Date.now() ? bt("soon") : bt(kind).replace("{n}", String(Math.ceil((status.closing - Date.now()) / 864e5))))}</span>` +
        `<button type="button" class="yid-banner-go" data-yb="${act[0]}">${esc(act[1])}</button>` +
        `<button type="button" class="yid-banner-x" data-yb="close" aria-label="${esc(bt("close"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    }
    if (!bannerEl.isConnected) document.body.appendChild(bannerEl);
  }
  function setStatus(next) {
    const before = JSON.stringify(status);
    Object.assign(status, next);
    if (JSON.stringify(status) === before) return;
    bannerShut = "";
    paintBanner();
    try { window.dispatchEvent(new CustomEvent("yowen:status", { detail: { ...status } })); } catch { /* 略過 */ }
  }
  // 註銷中（10 天）：打開 App 時說一聲。6 小時內問過、而且沒有在註銷，就不再問伺服器
  async function checkClosing(account) {
    const key = "warmth.acct.closing", kept = readJson(key, null);
    if (kept?.u === account.id && !kept.due && Date.now() - kept.t < 6 * 36e5) { setStatus({ closing: 0 }); return; }   // 說有在註銷的一定再問：可能已經在別台取消
    try {
      const token = await (await cloudProvider()).accessToken(); if (!token) return;
      const r = await fetch(String(configured.supabaseUrl).replace(/\/+$/, "") + "/rest/v1/rpc/warmth_account_state", { method: "POST", headers: { apikey: configured.supabasePublishableKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" });
      if (cloudAccount?.id === account.id && (r.ok || r.status === 404)) closingIs(r.ok ? (await r.json())?.closing : null, account.id);   // 404＝伺服器還沒更新
      else if (kept?.u === account.id && kept.due) setStatus({ closing: Date.parse(kept.due) || 0 });
    } catch { if (kept?.u === account.id && kept.due && cloudAccount?.id === account.id) setStatus({ closing: Date.parse(kept.due) || 0 }); }   // 沒問到：先照上次的，下次再問
  }
  function closingIs(c, id = cloudAccount?.id) {
    try { localStorage.setItem("warmth.acct.closing", JSON.stringify({ u: id, t: Date.now(), due: c?.due || null })); } catch { /* 略過 */ }
    setStatus({ closing: (c?.due ? Date.parse(c.due) : 0) });
  }
  window.addEventListener("yowen:closing", (event) => { closingIs(event.detail); if (event.detail) { bannerShut = "closing"; paintBanner(); } });

  // 伺服器說這台已經被別台登出（權杖還沒到期，SDK 不會自己發現）：換證確認一次，真的失效才收掉登入、請他重新登入
  async function dropped() {
    const was = cloudAccount; if (!supabase || !was) return;
    const p = await cloudProvider(); if ((await p.refreshSessionResult()).status !== "expired" || was !== cloudAccount) return;
    const previous = session();
    try { sessionStorage.setItem("yowen_expired", "1"); } catch { /* 略過 */ }   // 登入頁會說明為什麼要重新登入
    try { await p.logout(); } catch { /* 伺服器那邊本來就沒有這筆了 */ }
    if (cloudAccount === was) { clearSession(); emitLogout(previous); }
    setStatus({ offline: "", expired: true });
  }

  function relogin() {
    try { sessionStorage.setItem("yowen_expired", "1"); } catch { /* 略過 */ }
    if (window.YOWEN_GATE_URL) { window.location.href = window.YOWEN_GATE_URL; return; }
    setStatus({ expired: false });
    resetGate();
  }

  function onCloudAuthEvent(event, account) {
    if (event === "INITIAL_SESSION" || (event === "SIGNED_IN" && G.busy)) return;
    if (event === "SIGNED_OUT") {
      const previous = session();
      if (!previous) return; // 登出事件可能比登入畫面更早送達。
      clearSession();
      emitLogout(previous);
      cancelLogoutCheck();
      const since = previous.at || 0;
      pendingLogout = { since };
      // If the SDK key has already disappeared, this renderer has observed
      // the storage changes preceding sign-out, including an explicit intent.
      if (recentIntent(since) || !readJson(configured.storageKey || "yowen_supabase_auth_v1", null)) resolveLogout();
      else pendingLogout.timer = setTimeout(resolveLogout, 120);
      return;
    }
    if (!account || !["SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)) return;
    const previous = session();
    const via = previous?.id === account.id ? previous.via : "code";
    try {
      setSession(account, via);
      setStatus({ expired: false, offline: "" });
      afterAuth(account, via);
    } catch (error) { setMsg(error?.message ?? String(error)); }
  }

  let subscribed = false, retryTimer = 0, retrying = null;
  function subscribeOnce(provider) {
    if (subscribed) return;
    subscribed = true;
    provider.subscribe(onCloudAuthEvent).catch(() => { subscribed = false; });
  }
  function scheduleRetry() {
    clearTimeout(retryTimer);
    if (status.offline) retryTimer = setTimeout(() => retryRestore(false), 30000);
  }
  // 離線或登入元件沒載入時：連上網路、按「重試」、或每 30 秒再試一次
  function retryRestore(manual) {
    if (!supabase || !status.offline || retrying) return retrying || Promise.resolve();
    if (status.offline === "library") supabaseProviderPromise = null;
    // 等待恢復期間可能已收到其他分頁的登入、登出或換證事件。
    const original = cloudAccount;
    retrying = (async () => {
      try {
        if (!window.YowenSupabaseAuth) {   // 連 yowen-supabase.js 都沒載入：再載一次
          await new Promise((resolve, reject) => {
            const tag = document.createElement("script");
            tag.src = new URL("yowen-supabase.js", document.querySelector('script[src$="yowen-id.js"]')?.src || window.location.href).href;
            tag.onload = resolve; tag.onerror = () => { tag.remove(); reject(new Error("load")); };
            document.head.appendChild(tag);
          });
        }
        const provider = await cloudProvider();
        const account = await provider.restore();
        if (original !== cloudAccount || !status.offline) return;
        if (account && !account.offline) {
          const previous = readJson(LS_SESSION, null);
          setSession(account, previous?.id === account.id ? previous.via : "code");
          setStatus({ offline: "" });
          subscribeOnce(provider);
          afterAuth(account, cloudAccount.via);
        } else if (!account) {
          // 這台存的登入已經失效（例如在別台按了「登出所有裝置」）
          const previous = session();
          clearSession(); emitLogout(previous);
          setStatus({ offline: "", expired: true });
        } else if (manual) { bannerShut = ""; paintBanner(); }
      } catch (error) {
        if (original !== cloudAccount || !status.offline) return;
        if (error?.kind === "session") { const previous = session(); clearSession(); emitLogout(previous); setStatus({ offline: "", expired: true }); }
      } finally { retrying = null; scheduleRetry(); }
    })();
    return retrying;
  }
  window.addEventListener("online", () => { retryRestore(false); });

  async function initializeAuth() {
    if (!supabase) { schedule(); return; }
    schedule();
    try {
      const provider = await cloudProvider();
      const account = await provider.restore();
      cloudReady = true;
      if (account) {
        const previous = readJson(LS_SESSION, null);
        const via = previous?.id === account.id ? previous.via : "code";
        setSession(account, via);
        if (account.offline) { setStatus({ offline: ["server", "rate"].includes(account.reason) ? "server" : account.reason === "library" ? "library" : "network" }); scheduleRetry(); }
        afterAuth(account, via);
      } else {
        clearSession();
        schedule();
        if (G.el) render();
      }
      // 恢復完成後才訂閱，避免 INITIAL_SESSION 重複觸發私人資料遷移。登入元件沒載入時等重試成功再訂閱。
      if (!(account?.offline && account.reason === "library")) subscribeOnce(provider);
    } catch (error) {
      cloudReady = true;
      // yowen-supabase.js 本身沒載入（網路斷在半路）：這台還存著登入就先用這台的資料打開
      const stored = !window.YowenSupabaseAuth ? storedCloudAccount() : null;
      if (stored) {
        const previous = readJson(LS_SESSION, null);
        const via = previous?.id === stored.id ? previous.via : "code";
        try { setSession(stored, via); setStatus({ offline: "library" }); scheduleRetry(); afterAuth(stored, via); return; } catch { /* 存不了就照下面 */ }
      }
      clearSession();
      // 存著的登入失效了（憑證被撤銷）：開場登入頁會說「登入已過期」，而不是一句看不懂的錯誤
      if (error?.kind === "session") { try { sessionStorage.setItem("yowen_expired", "1"); } catch { /* 略過 */ } }
      G.msg = error?.kind === "session" ? "登入已過期，請重新登入。" : `無法恢復登入：${error?.message ?? String(error)}`;
      schedule();
      if (G.el) render();
    }
  }

  window.YowenID = Object.freeze({
    logout,
    logoutAll,
    forgetAccount,
    /** Supabase 登入介面（yowen-supabase.js 的 create() 結果）；不是 Supabase 模式時是 null */
    provider: () => (supabase ? cloudProvider() : Promise.resolve(null)),
    /** { expired, offline: ''|'network'|'library'|'server', signedIn, mode, lost } lost＝拿不到憑證是因為連不上，不是登入失效 */
    status: () => ({ ...status, signedIn: Boolean(session()), mode: authMode, lost: tokenLost || Boolean(status.offline) }),
    retry: () => retryRestore(true),
    dropped,
    session: () => ({ ...session() }),
    /** 呼叫自己的後端（Supabase Edge Function）時帶的登入憑證；沒登入回空字串 */
    accessToken: async () => {
      if (!supabase) return "";
      try { const p = await cloudProvider(), t = p.accessToken ? await p.accessToken() : ""; tokenLost = false; return t; } catch (error) { tokenLost = error?.kind !== "session"; return ""; }
    },
    normalizeTarget,
    ready: () => readyPromise ?? Promise.resolve(),
    mode: authMode,
  });

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; gateLoop().catch(() => {}); }, 300);
  }
  const observer = new MutationObserver(() => { if (!G.el) schedule(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", schedule, { once: true });
  readyPromise = initializeAuth();
})();

/* WARMTH OS：讓 TA 在聊天裡幫你記帳（外殼頁載入，掛在 top 的 window.YWLedgerAgent）
   ──────────────────────────────────────────────────────────────
   你說「今天午餐 85」，TA 回覆時在最後帶一個標記：[[記帳 金額=85 類別=餐飲 備註=午餐 日期=今天]]
   （收入多一個 類型=收入）。這裡收到 TA 的訊息就解析標記，在畫面上跳一張確認卡：記下／改一下／不用。
   按了「記下」才寫進歲序簿（os/Ledger.html）的同一個 IndexedDB「warmth-ledger」（結構照 os/ledger-data.js：
   tx 一筆一筆、meta 的 settings.seq 是流水號），寫好改 localStorage「warmth.ledger.rev」，歲序簿開著的話會重新讀。
   聊天畫面上的標記由 os/adapters.js 拿掉，只顯示其餘的文字。

   給 AI 的說明（index.app.js 的 Vi.actionNote 會呼叫 note(角色)）：
     - 這位角色有開「讓 TA 幫我記帳」（每位角色分開，預設開；在聊天室的角色資料卡切換）才加
     - 一併附上這個月到目前的合計（支出、收入、前幾名的類別、今天花了多少、預算），TA 被問「這個月花了多少」時照實回答
     - 示範資料（demo:true）不算進去
   資料都只在這台裝置。 */
(() => {
  "use strict";
  if (window.YWLedgerAgent) return;

  const LS_PERM = "yw_ledger_ta_v1";          // { off: { [角色id]: 1 } }：只記「關掉」的，沒記到的就是開著
  const REV = "warmth.ledger.rev";             // 歲序簿或這裡改了帳：{ t, by:'page'|'ta' }
  const FB_KEY = "warmth.ledger.fallback";     // 歲序簿在 IndexedDB 開不起來時用的備援（同 ledger-data.js）
  const OS = () => window.WarmthOS || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };

  /* ---------- 分類（和 os/ledger-data.js 的 CATS 同一份 id） ---------- */
  const CATS = [
    ["food", "餐飲", "expense", /餐|飯|吃|早點|早餐|午餐|晚餐|宵夜|點心|飲料|咖啡|奶茶|外賣|外送|便當|麵|小吃|零食|甜點|水果/],
    ["transit", "交通", "expense", /交通|車|捷運|地鐵|公車|巴士|計程|打車|uber|油錢|加油|停車|高鐵|火車|機票|悠遊|過路/i],
    ["home", "居家", "expense", /居家|房租|租金|水電|瓦斯|電費|水費|網路費|管理費|日用|家用|清潔|衛生紙/],
    ["shopping", "購物", "expense", /購物|買|網購|蝦皮|淘寶|超市|超商|便利商店/],
    ["leisure", "娛樂", "expense", /娛樂|電影|遊戲|唱歌|ktv|演唱會|展覽|旅遊|訂閱|追劇|課金|抽卡/i],
    ["health", "醫療", "expense", /醫|藥|看病|掛號|診所|牙|保健|健身/],
    ["study", "學習", "expense", /學習|書|課|補習|學費|文具|考試/],
    ["wear", "服飾", "expense", /服飾|衣|褲|裙|鞋|包包|飾品|化妝|保養/],
    ["gift", "禮物", "expense", /禮物|送禮|紅包|請客|生日/],
    ["other", "其他", "expense", null],
    ["salary", "薪資", "income", /薪|工資|月薪|打工/],
    ["bonus", "獎金", "income", /獎金|年終|分紅|獎/],
    ["invest", "投資", "income", /投資|股|基金|利息|配息|收益/],
    ["income", "其他收入", "income", null],
  ];
  const CATBY = {}; CATS.forEach((c) => { CATBY[c[0]] = c; });
  const catZh = (id) => (CATBY[id] ? CATBY[id][1] : "其他");
  /** 類別：先照名字對（餐飲、交通…），對不到再從類別與備註猜；收入／支出不符就退回「其他」 */
  function pickCat(raw, note, type) {
    const s = String(raw || "").trim();
    for (const c of CATS) if (c[2] === type && (s === c[1] || s === c[0])) return c[0];
    const text = s + " " + String(note || "");
    for (const c of CATS) if (c[2] === type && c[3] && c[3].test(text)) return c[0];
    return type === "income" ? "income" : "other";
  }
  const CUR = { TWD: ["NT$", 0], JPY: ["¥", 0], USD: ["$", 2], HKD: ["HK$", 2], CNY: ["¥", 2], EUR: ["€", 2], KRW: ["₩", 0] };
  let currency = "TWD";
  function money(n) {
    const c = CUR[currency] || CUR.TWD, v = Math.abs(+n || 0);
    let s = v.toFixed(c[1]);
    if (c[1] && /\.0+$/.test(s)) s = s.replace(/\.0+$/, "");
    const [i, f] = s.split(".");
    return c[0] + " " + i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? "." + f : "");
  }

  /* ---------- 每位角色的開關（預設開） ---------- */
  function loadPerm() { try { const o = JSON.parse(localStorage.getItem(LS_PERM) || "null"); return o && typeof o === "object" && o.off && typeof o.off === "object" ? o : { off: {} }; } catch { return { off: {} }; } }
  let P = loadPerm();
  const listeners = new Set();
  const perm = (id) => !!id && !P.off[String(id)];
  function setPerm(id, on) {
    if (!id) return;
    P = loadPerm();
    if (on) delete P.off[String(id)]; else P.off[String(id)] = 1;
    try { localStorage.setItem(LS_PERM, JSON.stringify(P)); } catch { /* 略過 */ }
    listeners.forEach((f) => { try { f(); } catch { /* 略過 */ } });
  }
  window.addEventListener("storage", (e) => { if (e.key && e.key.slice(-LS_PERM.length) === LS_PERM) P = loadPerm(); });

  /* ---------- 角色名字與頭像（確認卡用） ---------- */
  const chars = new Map();
  let charsAt = 0, charsP = null;
  function loadChars() {
    if (charsP) return charsP;
    if (chars.size && Date.now() - charsAt < 60000) return Promise.resolve(chars);
    charsP = window.fetch("/api/characters", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((list) => {
      if (Array.isArray(list)) { chars.clear(); for (const c of list) if (c && c.id && c.kind !== "npc") chars.set(c.id, { id: c.id, name: String(c.name || "TA"), avatar: safeImg(c.avatar) }); charsAt = Date.now(); }
      return chars;
    }).catch(() => chars).finally(() => { charsP = null; });
    return charsP;
  }
  const who = (id) => chars.get(id) || { id: id || "", name: "TA", avatar: "" };

  /* ---------- 歲序簿的資料庫（同 os/ledger-data.js：warmth-ledger 第 1 版） ---------- */
  const STORES = ["tx", "accounts", "goals", "specimens", "photos", "meta"];
  function openDB() {
    return new Promise((res) => {
      try {
        const rq = indexedDB.open("warmth-ledger", 1);
        rq.onupgradeneeded = () => { const d = rq.result; STORES.forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: n === "meta" ? "k" : "id" }); }); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
        rq.onblocked = () => res(null);
      } catch { res(null); }
    });
  }
  const reqP = (r) => new Promise((res) => { r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
  /** 讀全部：{ tx, accounts, settings, budget }；開不起來就讀備援 */
  function readAll() {
    return openDB().then((d) => {
      if (!d) {
        let o = null;
        try { o = JSON.parse(localStorage.getItem(FB_KEY) || "null"); } catch { o = null; }
        return { tx: (o && o.tx) || [], accounts: (o && o.accounts) || [], settings: (o && o.settings) || {}, budget: (o && o.budget) || null };
      }
      return new Promise((res) => {
        try {
          const t = d.transaction(["tx", "accounts", "meta"], "readonly");
          Promise.all([reqP(t.objectStore("tx").getAll()), reqP(t.objectStore("accounts").getAll()), reqP(t.objectStore("meta").getAll())]).then(([tx, ac, meta]) => {
            const m = {}; (meta || []).forEach((x) => { if (x && x.k) m[x.k] = x.v; });
            d.close();
            res({ tx: tx || [], accounts: ac || [], settings: m.settings || {}, budget: m.budget || null });
          });
        } catch { try { d.close(); } catch { /* 略過 */ } res({ tx: [], accounts: [], settings: {}, budget: null }); }
      });
    });
  }
  /** 新增一筆（流水號從資料庫裡的 settings.seq 往上加，和歲序簿自己的 addTx 一樣） */
  function writeTx(rec) {
    return openDB().then((d) => {
      if (!d) {
        let o = null;
        try { o = JSON.parse(localStorage.getItem(FB_KEY) || "null"); } catch { o = null; }
        o = o && typeof o === "object" ? o : {};
        o.settings = o.settings || {}; o.tx = Array.isArray(o.tx) ? o.tx : [];
        o.settings.seq = (+o.settings.seq || 0) + 1; rec.no = o.settings.seq;
        if (!rec.account) rec.account = pickAccount(o.accounts || [], o.settings);
        o.tx.push(rec);
        try { localStorage.setItem(FB_KEY, JSON.stringify(o)); return rec; } catch { return null; }
      }
      return new Promise((res) => {
        try {
          // 同一個交易裡讀流水號、寫回去（用回呼，不用 Promise，交易才不會在中間自己結束）
          const t = d.transaction(["tx", "meta", "accounts"], "readwrite"), meta = t.objectStore("meta");
          const ra = t.objectStore("accounts").getAll();
          ra.onsuccess = () => {
            const accts = ra.result || [], rs = meta.get("settings");
            rs.onsuccess = () => {
              const row = rs.result, st = (row && row.v && typeof row.v === "object") ? row.v : {};
              st.seq = (+st.seq || 0) + 1; rec.no = st.seq;
              if (!rec.account) rec.account = pickAccount(accts, st);
              if (rec.account) st.lastAccount = rec.account;
              meta.put({ k: "settings", v: st });
              t.objectStore("tx").put(rec);
            };
          };
          t.oncomplete = () => { d.close(); res(rec); };
          t.onerror = t.onabort = () => { d.close(); res(null); };
        } catch { try { d.close(); } catch { /* 略過 */ } res(null); }
      });
    });
  }
  /** 記到哪個帳戶：歲序簿上次用的那個；沒有就第一個沒封存的；一個都沒有就空著（歲序簿照樣顯示） */
  function pickAccount(accts, st) {
    const live = (accts || []).filter((a) => a && a.id && !a.archived && !a.demo);
    const last = live.find((a) => a.id === st.lastAccount);
    return last ? last.id : live[0] ? live[0].id : "";
  }

  /* ---------- 這個月的合計（給 TA 回答「這個月花了多少」） ---------- */
  let SUM = null, sumAt = 0, sumP = null;
  function refresh() {
    if (sumP) return sumP;
    sumP = readAll().then((a) => {
      if (a.settings && CUR[a.settings.currency]) currency = a.settings.currency;
      const now = new Date(), y = now.getFullYear(), mo = now.getMonth(), from = new Date(y, mo, 1).getTime(), to = new Date(y, mo + 1, 1).getTime(), td = ymd(now);
      let exp = 0, inc = 0, n = 0, today = 0, all = 0;
      const cats = {};
      for (const t of a.tx) {
        if (!t || !t.id || t.demo) continue;
        all++;
        if (!(t.at >= from && t.at < to)) continue;
        const v = Math.abs(+t.amount || 0);
        if (t.type === "expense") { exp += v; n++; cats[t.cat] = (cats[t.cat] || 0) + v; if (ymd(new Date(t.at)) === td) today += v; }
        else if (t.type === "income") { inc += v; n++; }
      }
      const top = Object.keys(cats).sort((p, q) => cats[q] - cats[p]).slice(0, 4).map((k) => ({ cat: k, sum: Math.round(cats[k] * 100) / 100 }));
      const b = a.budget && !a.budget.demo && +a.budget.total > 0 ? +a.budget.total : 0;
      SUM = { month: mo + 1, expense: Math.round(exp * 100) / 100, income: Math.round(inc * 100) / 100, count: n, today: Math.round(today * 100) / 100, top, budget: b, any: all > 0 };
      sumAt = Date.now();
      return SUM;
    }).catch(() => SUM).finally(() => { sumP = null; });
    return sumP;
  }
  window.addEventListener("storage", (e) => { if (e.key && e.key.slice(-REV.length) === REV) refresh(); });
  function summaryLine() {
    const s = SUM;
    if (!s) return "";
    if (!s.count) return "對方這個月（" + s.month + " 月）在歲序簿還沒有記任何一筆" + (s.any ? "" : "（也還沒開始用歲序簿記帳）") + "。";
    let t = "對方這個月（" + s.month + " 月，到今天為止）在歲序簿記的：支出 " + money(s.expense);
    if (s.top.length) t += "（" + s.top.map((x) => catZh(x.cat) + " " + money(x.sum)).join("、") + "）";
    t += "，收入 " + money(s.income) + "，一共 " + s.count + " 筆；今天花了 " + money(s.today) + "。";
    if (s.budget) t += "這個月的預算 " + money(s.budget) + "，" + (s.expense > s.budget ? "已經超出 " + money(s.expense - s.budget) : "還剩 " + money(s.budget - s.expense)) + "。";
    return t;
  }

  /* ---------- 給 AI 的說明（只有這位角色開著才加） ---------- */
  function note(character) {
    const id = character && (character.id || character);
    if (!perm(id)) return "";
    if (!sumAt || Date.now() - sumAt > 15000) refresh();   // 背景更新，下一句就是新的
    const ex = CATS.filter((c) => c[2] === "expense").map((c) => c[1]).join("、"), ix = CATS.filter((c) => c[2] === "income").map((c) => c[1]).join("、");
    return " 【記帳】對方用「歲序簿」記帳，你可以幫他記。當他提到一筆花費或收入、而且是想記下來的意思（例如「今天午餐 85」「幫我記一下剛剛搭車 30」），在回覆最後加一個記帳標記：[[記帳 金額=85 類別=餐飲 備註=午餐 日期=今天]]；收入要加 類型=收入，例如 [[記帳 金額=32000 類型=收入 類別=薪資 備註=十二月薪水 日期=今天]]。" +
      "支出類別只能用：" + ex + "；收入類別只能用：" + ix + "；日期寫今天、昨天，或 12/5 這種月/日。一則回覆最多一個標記；系統會先讓他確認才記進去，所以不要說「已經記好了」，可以說「幫你記上，確認一下」。只是聊到錢、沒有要記的意思就不要加，也不要解釋標記本身。" +
      (SUM ? " " + summaryLine() + "他問這個月花了多少、哪一類花最多時，照這些數字回答，不要自己編；這裡沒有的細節就說要去歲序簿看。" : "");
  }

  /* ---------- 解析 [[記帳 …]] ---------- */
  const MARK_RE = /\[\[\s*記帳\s+([^\]]*?)\s*\]\]/g;
  const KEYS = { "金額": "amount", "錢": "amount", "類別": "cat", "分類": "cat", "備註": "note", "項目": "note", "日期": "date", "類型": "type", "收支": "type" };
  function parseBody(body) {
    const out = {}, re = /(金額|錢|類別|分類|備註|項目|日期|類型|收支)\s*[=＝:：]\s*/g, hits = [];
    let m;
    while ((m = re.exec(body))) hits.push({ k: KEYS[m[1]], at: m.index, end: re.lastIndex });
    hits.forEach((h, i) => { const v = body.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : body.length).trim().replace(/^["「『]|["」』]$/g, ""); if (v && !out[h.k]) out[h.k] = v; });
    return out;
  }
  function parseAmount(s) {
    const t = String(s || "").replace(/[,，\s]/g, "").replace(/^[^\d.\-]+/, "");
    let v = parseFloat(t);
    if (!isFinite(v)) return 0;
    if (/萬/.test(String(s))) v *= 10000;
    else if (/千/.test(String(s)) && v < 1000) v *= 1000;
    return Math.round(Math.abs(v) * 100) / 100;
  }
  /** 日期：今天／昨天／前天／2026-12-05／12/5／12月5日；回傳 YYYY-MM-DD（不會是未來，未來就當去年） */
  function parseDate(s) {
    const now = new Date(), t = String(s || "").trim();
    let d = null;
    if (!t || /今/.test(t)) d = now;
    else if (/前天/.test(t)) d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);
    else if (/昨/.test(t)) d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    else {
      let m = t.match(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
      if (m) d = new Date(+m[1], +m[2] - 1, +m[3]);
      else if ((m = t.match(/(\d{1,2})\s*[/.月]\s*(\d{1,2})/))) {
        d = new Date(now.getFullYear(), +m[1] - 1, +m[2]);
        if (d.getTime() > now.getTime() + 864e5) d = new Date(now.getFullYear() - 1, +m[1] - 1, +m[2]);
      }
    }
    if (!d || isNaN(d.getTime())) d = now;
    if (d.getTime() > now.getTime()) d = now;
    return ymd(d);
  }
  function parseMarks(text) {
    const out = [];
    String(text || "").replace(MARK_RE, (raw, body) => {
      const o = parseBody(body);
      const type = /收入|進帳|入帳|income/i.test(o.type || "") ? "income" : "expense";
      const note = String(o.note || "").slice(0, 60);
      out.push({ raw, type, amount: parseAmount(o.amount), cat: pickCat(o.cat, note, type), note, date: parseDate(o.date) });
      return raw;
    });
    return out;
  }
  const strip = (t) => String(t || "").replace(MARK_RE, "").replace(/[ \t]+\n/g, "\n").trim();
  const dayWord = (s) => { const td = ymd(new Date()), y = new Date(); y.setDate(y.getDate() - 1); return s === td ? "今天" : s === ymd(y) ? "昨天" : (+s.slice(5, 7)) + "/" + (+s.slice(8, 10)); };

  /* ---------- 畫面：確認卡（排在外殼最上層，一次一張） ---------- */
  let root = null, stage = null;
  function geom() {
    const W = window.innerWidth || 390, H = window.innerHeight || 844;
    if (W < 600) return { x: 0, y: 0, w: W, h: H, s: W / 390, r: 0 };
    const m = Math.round(Math.min(22, Math.max(10, H * 0.022))), h = H - m * 2, w = Math.min(W - m * 2, h * 390 / 844);
    return { x: (W - w) / 2, y: m, w, h, s: w / 390, r: Math.round(30 * w / 390) };
  }
  function place() {
    if (!root) return;
    const g = geom();
    Object.assign(root.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px", borderRadius: g.r + "px" });
    Object.assign(stage.style, { width: "390px", height: (g.h / g.s) + "px", transform: "scale(" + g.s + ")" });
  }
  function themeSync() {
    if (!root) return;
    let t = "abyss";
    try { t = (OS() && OS().dreamTheme) || "abyss"; } catch { t = "abyss"; }
    root.setAttribute("data-t", t);
  }
  function build() {
    if (root || !document.body) return;
    const st = document.createElement("style");
    st.id = "ywl-css"; st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "ywl-root";
    stage = document.createElement("div"); stage.className = "ywl-stage";
    root.appendChild(stage); document.body.appendChild(root);
    themeSync(); place();
    window.addEventListener("resize", place);
    window.addEventListener("storage", (e) => { if (e.key === "warmth.intro.settings") themeSync(); });
  }
  const av = (c) => c.avatar ? `<span class="ywl-av"><img alt="" src="${esc(c.avatar)}"></span>` : `<span class="ywl-av" aria-hidden="true">${esc(Array.from(c.name || "T").slice(-1)[0])}</span>`;
  const IC = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  };
  const Q = [];
  let cur = null;
  function show(o) { Q.push(o); if (!cur) next(); }
  function next() {
    const o = Q.shift();
    if (!o) { cur = null; return; }
    cur = o;
    loadChars().then(() => paint(o));
  }
  function ledgerURL() { return new URL("os/Ledger.html", document.baseURI).href; }
  function paint(o) {
    build(); themeSync();
    const c = who(o.by), el = document.createElement("div");
    el.className = "ywl-card"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", c.name + " 想幫你記一筆帳");
    stage.appendChild(el);
    let mode = "ask", done = null, t0 = 0;
    const r = o.rec;
    const body = () => {
      clearTimeout(t0);
      if (mode === "done") {
        el.innerHTML = `<div class="ywl-in">${av(c)}<div class="ywl-tx"><b>${esc(done.ok ? "記好了" : "沒有記成")}</b><p>${esc(done.text)}</p></div><span class="ywl-st ${done.ok ? "ok" : "bad"}">${done.ok ? IC.check : IC.x}</span></div>` +
          (done.ok ? `<div class="ywl-act"><button type="button" class="ywl-b ghost" data-k="open">打開歲序簿</button><button type="button" class="ywl-b" data-k="close">知道了</button></div>` : "");
        t0 = setTimeout(close, 6000);
        return;
      }
      if (mode === "edit") {
        const opts = CATS.filter((x) => x[2] === r.type).map((x) => `<option value="${x[0]}"${x[0] === r.cat ? " selected" : ""}>${esc(x[1])}</option>`).join("");
        el.innerHTML = `<div class="ywl-in">${av(c)}<div class="ywl-tx"><small>改一下再記</small><b>${esc(c.name)} 幫你記的這一筆</b></div></div>` +
          `<form class="ywl-form" novalidate>` +
          `<div class="ywl-seg" role="radiogroup" aria-label="支出或收入"><button type="button" role="radio" data-ty="expense" aria-checked="${r.type === "expense"}">支出</button><button type="button" role="radio" data-ty="income" aria-checked="${r.type === "income"}">收入</button></div>` +
          `<label><span>金額</span><input name="amount" inputmode="decimal" autocomplete="off" value="${esc(r.amount || "")}"></label>` +
          `<label><span>類別</span><select name="cat">${opts}</select></label>` +
          `<label><span>備註</span><input name="note" maxlength="60" autocomplete="off" value="${esc(r.note)}"></label>` +
          `<label><span>日期</span><input name="date" type="date" value="${esc(r.date)}" max="${ymd(new Date())}"></label>` +
          `<p class="ywl-err" hidden></p>` +
          `<div class="ywl-act"><button type="button" class="ywl-b ghost" data-k="back">返回</button><button type="submit" class="ywl-b p">記下</button></div></form>`;
        const f = el.querySelector("form");
        f.addEventListener("submit", (e) => {
          e.preventDefault();
          const amt = parseAmount(f.amount.value);
          if (!(amt > 0)) { const er = el.querySelector(".ywl-err"); er.textContent = "金額要大於 0"; er.hidden = false; f.amount.focus(); return; }
          r.amount = amt; r.cat = f.cat.value; r.note = String(f.note.value || "").trim().slice(0, 60); r.date = /^\d{4}-\d{2}-\d{2}$/.test(f.date.value) ? f.date.value : r.date;
          save();
        });
        setTimeout(() => { try { f.amount.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 60);
        return;
      }
      const line = (r.note ? r.note + " · " : "") + catZh(r.cat);
      el.innerHTML = `<div class="ywl-in">${av(c)}<div class="ywl-tx"><small>${esc(c.name)} 想幫你記一筆</small><b><span class="ywl-amt${r.type === "income" ? " inc" : ""}">${r.type === "income" ? "+" : "−"}${esc(money(r.amount))}</span> ${esc(line)}</b><p>${esc(dayWord(r.date) + " · " + (r.type === "income" ? "收入" : "支出") + " · 記進歲序簿")}</p></div></div>` +
        `<div class="ywl-act"><button type="button" class="ywl-b ghost" data-k="no">不用</button><button type="button" class="ywl-b ghost" data-k="edit">改一下</button><button type="button" class="ywl-b p" data-k="yes">記下</button></div>`;
      setTimeout(() => { const y = el.querySelector('[data-k="yes"]'); if (y) try { y.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 60);
    };
    const close = () => {
      clearTimeout(t0);
      el.classList.remove("on");
      setTimeout(() => { el.remove(); if (cur === o) next(); }, reduced() ? 0 : 240);
    };
    const save = () => {
      el.querySelectorAll("button").forEach((b) => { b.disabled = true; });
      const d = r.date.split("-").map(Number), today = r.date === ymd(new Date());
      const at = today ? Date.now() : new Date(d[0], d[1] - 1, d[2], 12, 0, 0).getTime();
      const rec = { id: "t" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36), created: Date.now(), type: r.type, amount: r.amount, at, account: "", cat: r.cat, note: r.note, item: "", by: o.by, byName: c.name };
      writeTx(rec).then((ok) => {
        if (ok) {
          try { localStorage.setItem(REV, JSON.stringify({ t: Date.now(), by: "ta" })); } catch { /* 略過 */ }
          refresh();
          done = { ok: true, text: (r.type === "income" ? "收入 " : "") + money(r.amount) + " · " + catZh(r.cat) + (r.note ? " · " + r.note : "") + "，歲序簿第 " + ok.no + " 筆" };
        } else done = { ok: false, text: "這台裝置現在存不進去（空間不夠或瀏覽器擋住了），可以到歲序簿手動記" };
        mode = "done"; body();
      });
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-k],[data-ty]");
      if (!b || b.disabled) return;
      if (b.hasAttribute("data-ty")) {
        const ty = b.getAttribute("data-ty");
        if (ty !== r.type) { const f = el.querySelector("form"); if (f) { r.amount = parseAmount(f.amount.value) || r.amount; r.note = f.note.value; r.date = f.date.value || r.date; } r.type = ty; r.cat = pickCat("", r.note, ty); body(); }
        return;
      }
      const k = b.getAttribute("data-k");
      if (k === "yes") save();
      else if (k === "no") close();
      else if (k === "edit") { mode = "edit"; body(); }
      else if (k === "back") { mode = "ask"; body(); }
      else if (k === "close") close();
      else if (k === "open") { close(); try { OS() && OS().nav(ledgerURL(), {}); } catch { /* 略過 */ } }
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape" && mode !== "edit") close(); });
    if (!(r.amount > 0)) mode = "edit";
    body();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
  }

  /* ---------- 收到 TA 的訊息 ---------- */
  const seen = new Set();
  function handleMessage(m) {
    if (!m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String((m.meta && m.meta.transcript) || "") + " " + String(m.content || "");
    if (txt.indexOf("記帳") < 0) return false;
    if (m.id) { if (seen.has(m.id)) return false; if (seen.size > 400) seen.clear(); seen.add(m.id); }
    if (!perm(m.sender)) return false;
    const calls = parseMarks(txt);
    if (!calls.length) return false;
    show({ by: m.sender, rec: calls[0] });   // 一則回覆最多一筆
    return true;
  }
  /** 測試用：假裝某位角色傳了這句話 */
  function simulate(by, text) { return handleMessage({ id: "sim_" + Date.now(), sender: by, kind: "text", content: text || "幫你記上，確認一下。[[記帳 金額=85 類別=餐飲 備註=午餐 日期=今天]]", createdAt: Date.now() }); }

  let started = false;
  function start() {
    const O = OS();
    if (started) return;
    if (!O || !O.subscribe || !document.body) { setTimeout(start, 400); return; }
    started = true;
    O.subscribe((ev) => {
      if (!ev || ev.type !== "message" || !ev.message) return;
      const m = ev.message;
      if (m.createdAt && Date.now() - Number(m.createdAt) > 120000) return;   // 舊訊息不重跑
      handleMessage(m);
    });
    refresh();
  }

  const CSS = `
#ywl-root{--panel:#111D45;--ink:#EAF1FF;--sub:#A9B8DC;--acc:#8FB8FF;--acc-ink:#07102B;--line:rgba(190,215,255,.2);--soft:rgba(255,255,255,.06);--well:rgba(0,0,0,.22);--ok:#7FE3BD;--bad:#FF8EA2;--inc:#7FE3BD;
  position:fixed;z-index:10035;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#ywl-root[data-t="vapor"]{--panel:#2D2048;--ink:#FFF4FA;--sub:#DAC5E3;--acc:#F0B8DA;--acc-ink:#2A1236;--line:rgba(249,222,235,.22)}
#ywl-root[data-t="christmas"]{--panel:#16271F;--ink:#FCF8F0;--sub:#D2CAB3;--acc:#D6BE8C;--acc-ink:#211A0C;--line:rgba(245,232,205,.2)}
#ywl-root[data-t="valentine"]{--panel:#3A201C;--ink:#FFFAF4;--sub:#E3CAC4;--acc:#E9C8C5;--acc-ink:#3A1420;--line:rgba(246,232,226,.22)}
#ywl-root[data-t="gothic"]{--panel:#26111B;--ink:#F6F0EC;--sub:#D0BFBC;--acc:#DDBC7E;--acc-ink:#260B13;--line:rgba(231,223,218,.2)}
#ywl-root[data-t="amethyst"]{--panel:#1C1530;--ink:#F3EEFF;--sub:#C9BDE8;--acc:#C3A8FF;--acc-ink:#1C1430;--line:rgba(214,196,255,.2)}
.ywl-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.ywl-stage>*{pointer-events:auto}
#ywl-root :where(button,input,select){font:inherit;color:inherit;border:0;margin:0;-webkit-tap-highlight-color:transparent}
#ywl-root :where(button){padding:0;background:none;cursor:pointer}
#ywl-root :is(button,input,select):focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#ywl-root svg{display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ywl-card{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 62px);padding:14px;border-radius:22px;background:var(--panel);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.8),inset 0 0 0 1px var(--line);opacity:0;transform:translateY(-14px);transition:opacity .2s ease-out,transform .22s ease-out}
.ywl-card.on{opacity:1;transform:none}
.ywl-in{display:flex;align-items:center;gap:12px}
.ywl-av{flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-size:18px;font-weight:800;color:var(--acc-ink);background:var(--acc);box-shadow:0 0 0 1.5px var(--line)}
.ywl-av img{width:100%;height:100%;object-fit:cover;display:block}
.ywl-tx{flex:1;min-width:0}
.ywl-tx small{display:block;font-size:12px;font-weight:700;color:var(--sub)}
.ywl-tx b{display:block;font-size:15.5px;font-weight:800;line-height:1.4;overflow-wrap:anywhere}
.ywl-tx p{margin:2px 0 0;font-size:12.5px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere}
.ywl-amt{font-variant-numeric:tabular-nums;margin-right:4px}
.ywl-amt.inc{color:var(--inc)}
.ywl-st{width:34px;height:34px;flex:none;border-radius:50%;display:grid;place-items:center}
.ywl-st svg{width:18px;height:18px;stroke-width:2.6}
.ywl-st.ok{background:rgba(127,227,189,.16);color:var(--ok);box-shadow:inset 0 0 0 1px rgba(127,227,189,.4)}
.ywl-st.bad{background:rgba(255,142,162,.14);color:var(--bad);box-shadow:inset 0 0 0 1px rgba(255,142,162,.4)}
.ywl-act{display:flex;gap:8px;margin-top:12px}
.ywl-b{flex:1;min-height:44px;padding:0 12px;border-radius:22px;font-size:14px;font-weight:750;display:inline-flex;align-items:center;justify-content:center;background:transparent;box-shadow:inset 0 0 0 1px var(--line);transition:transform .15s}
.ywl-b:active{transform:scale(.97)}
.ywl-b.p{color:var(--acc-ink);background:var(--acc);box-shadow:none}
.ywl-b.ghost{background:var(--soft)}
.ywl-b[disabled]{opacity:.5;cursor:default}
.ywl-form{display:grid;gap:8px;margin-top:12px}
.ywl-form label{display:grid;grid-template-columns:44px 1fr;align-items:center;gap:10px;font-size:13px;color:var(--sub)}
.ywl-form input,.ywl-form select{min-height:40px;padding:0 12px;border-radius:12px;background:var(--well);box-shadow:inset 0 0 0 1px var(--line);color:var(--ink);font-size:15px;width:100%;box-sizing:border-box;color-scheme:dark}
.ywl-seg{display:flex;padding:3px;border-radius:999px;background:var(--well);box-shadow:inset 0 0 0 1px var(--line)}
.ywl-seg button{flex:1;min-height:34px;border-radius:999px;font-size:13.5px;font-weight:700;color:var(--sub)}
.ywl-seg button[aria-checked="true"]{background:var(--acc);color:var(--acc-ink)}
.ywl-err{margin:0;font-size:12.5px;color:var(--bad)}
.ywl-err[hidden]{display:none}
`;

  /** 別的頁面（周邊收藏）經使用者按過「記下」之後記一筆。{ type, amount, cat, item, note, date:'2026-12-24' } → 那一筆或 null */
  function add(o) {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(o.date || ""), now = Date.now(), amount = Math.round((+o.amount || 0) * 100) / 100; if (!(amount > 0)) return Promise.resolve(null);
    const rec = { id: "t" + now.toString(36) + Math.floor(Math.random() * 46656).toString(36), created: now, type: o.type === "income" ? "income" : "expense", amount, at: d ? new Date(+d[1], d[2] - 1, +d[3], 12).getTime() : now, account: "", cat: pickCat(o.cat || "", "", o.type || "expense"), note: String(o.note || "").slice(0, 200), item: String(o.item || "").slice(0, 60) };
    return writeTx(rec).then((ok) => { if (ok) { try { localStorage.setItem(REV, JSON.stringify({ t: Date.now(), by: "ta" })); } catch { /* 略過 */ } refresh(); } return ok; });
  }
  window.YWLedgerAgent = { add, currency: () => currency, note, perm, setPerm, onChange: (f) => { listeners.add(f); return () => listeners.delete(f); }, refresh, summary: () => SUM, summaryLine, parse: parseMarks, strip, handleMessage, simulate };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();

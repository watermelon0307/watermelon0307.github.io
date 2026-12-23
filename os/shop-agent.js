/* WARMTH OS：角色代購（外殼頁載入，掛在 top 的 window.YWShopAgent）
   ──────────────────────────────────────────────────────────────
   你在聊天裡說「我想要那件外套」「幫我買個香氛蠟燭」，TA 回覆時在最後帶一個標記：
     [[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]
   「給=我」＝買給你（放進背包，衣服也收進衣櫃）；「給=TA」＝你出錢、買來送給 TA。
   TA 也可以偶爾主動「驚喜代購」：[[代購 驚喜 商品=香氛蠟燭 給=我 備註=最近你睡不好]]
   （每位角色可以關；預設開，但每位角色每天最多問 2 次；未成年保護開著就不會有）。

   收到標記就在畫面上跳一張確認卡：商品（從 /api/life/mall 比對）、價格、你的餘額、買完剩多少，
   按鈕「不用」「換一個」「買」。只有按了「買」才呼叫既有的 /api/life/mall/buy 扣虹幣（後端自己會再檢查餘額），
   買到的東西照既有流程進背包／衣櫃，或送到 TA 那裡（送 TA 的話，商城自己會在聊天裡留一則「送了禮物」，TA 會回應）。
   對不上商城商品的：卡片寫清楚「商城裡找不到」，什麼都不扣。
   買好之後聊天留一則系統小字「沈硯 幫你買了 米白針織外套（−680 虹幣）」（POST /api/conversations/:id/action { type:"daigou" }）。

   花費一律照你的設定：登入餘溫的話讀 /llm/limits（每日虹幣花費上限、未成年保護），沒登入就看這台裝置的未成年設定
   （/api/theater/gate 的 minor）。這是虛擬商品與虛擬貨幣，不接任何真實購物平台。

   給 AI 的說明（index.app.js 的 Vi.actionNote 會呼叫 note(角色)）：
     - 這位角色有開「讓 TA 幫我代購」才加（每位角色分開，預設開；在聊天室的角色資料卡切換）
     - 商城的類別與商品（名稱、價格）、你的虹幣「大約區間」（不給精確數字）、最近幾次代購的結果
   紀錄與開關都只在這台裝置（localStorage「yw_daigou_v1」）。 */
(() => {
  "use strict";
  if (window.YWShopAgent) return;

  const LS = "yw_daigou_v1";
  const SURPRISE_MAX = 2;          // 驚喜代購：每位角色每天最多問幾次
  const QTY_MAX = 5;               // 一次最多買幾個
  const RATE = 500;                // 1 元人民幣＝幾虹幣（同 supabase/functions/llm/index.ts 的 RATE；未成年保護的金額換算用）
  const OS = () => window.WarmthOS || null;
  const OF = () => window.YWOfficial || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const nf = (n) => Math.round(+n || 0).toLocaleString("en-US");
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };
  const getJSON = (p) => window.fetch(p, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  /* ---------- 這台裝置的紀錄與開關 ---------- */
  // { off:{角色id:1}（代購關掉）, soff:{角色id:1}（驚喜代購關掉）, asked:{ day, n:{角色id:次數} }, spent:{ day, month, d:0, m:0 }, log:[…] }
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    o.off = o.off && typeof o.off === "object" ? o.off : {};
    o.soff = o.soff && typeof o.soff === "object" ? o.soff : {};
    const td = ymd(new Date()), mo = td.slice(0, 7);
    if (!o.asked || o.asked.day !== td) o.asked = { day: td, n: {} };
    if (!o.spent || typeof o.spent !== "object") o.spent = { day: td, month: mo, d: 0, m: 0 };
    if (o.spent.day !== td) { o.spent.day = td; o.spent.d = 0; }
    if (o.spent.month !== mo) { o.spent.month = mo; o.spent.m = 0; }
    o.log = Array.isArray(o.log) ? o.log.slice(-20) : [];
    return o;
  }
  let D = load();
  const listeners = new Set();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(D)); } catch { /* 略過 */ } listeners.forEach((f) => { try { f(); } catch { /* 略過 */ } }); };
  window.addEventListener("storage", (e) => { if (e.key && e.key.slice(-LS.length) === LS) D = load(); });
  const perm = (id) => !!id && !D.off[String(id)];
  const surprisePerm = (id) => perm(id) && !D.soff[String(id)];
  function setPerm(id, on) { if (!id) return; D = load(); if (on) delete D.off[String(id)]; else D.off[String(id)] = 1; save(); }
  function setSurprise(id, on) { if (!id) return; D = load(); if (on) delete D.soff[String(id)]; else D.soff[String(id)] = 1; save(); }
  const askedToday = (id) => { D = load(); return +(D.asked.n[String(id)] || 0); };
  // TA 請你付款（yw-pay-ask.js）和「驚喜」共用每天能提的次數
  function countAsk(id) { if (!id) return; D = load(); D.asked.n[String(id)] = (+D.asked.n[String(id)] || 0) + 1; save(); }
  function addLog(x) { D = load(); D.log.push(Object.assign({ t: Date.now() }, x)); D.log = D.log.slice(-20); save(); }

  /* ---------- 商城（/api/life/mall：{ categories, items:[{id,name,category,price,desc}], balance }） ---------- */
  let MALL = null, mallAt = 0, mallP = null;
  function loadMall(force) {
    if (mallP) return mallP;
    if (!force && MALL && Date.now() - mallAt < 20000) return Promise.resolve(MALL);
    mallP = getJSON("/api/life/mall").then((r) => {
      if (r && Array.isArray(r.items)) { MALL = { categories: Array.isArray(r.categories) ? r.categories : [], items: r.items.filter((x) => x && x.id && x.name && +x.price > 0), balance: +r.balance || 0 }; mallAt = Date.now(); }
      return MALL;
    }).finally(() => { mallP = null; });
    return mallP;
  }

  /* ---------- 消費上限與未成年保護 ---------- */
  // 登入餘溫：/llm/limits → { caps:{ day_rc, minor… }, used:{ day_rc… }, minor:{ single, month } }（讀不到就用上一次讀到的）
  // 這台裝置：/api/theater/gate 的 minor（你在設定裡說自己未滿 18，或帳號標成未成年）
  const LIM_KEY = "yw_daigou_lim";
  let LIM = null, limAt = 0, limP = null, localMinor = false;
  try { LIM = JSON.parse(localStorage.getItem(LIM_KEY) || "null"); } catch { LIM = null; }
  function loadLimits(force) {
    if (limP) return limP;
    if (!force && limAt && Date.now() - limAt < 60000) return Promise.resolve(LIM);
    const o = OF();
    const a = o && o.limits && o.signedIn ? o.limits().then((L) => { if (L && L.caps) { LIM = { caps: L.caps, used: L.used || {}, minor: L.minor || { single: 50, month: 200 }, at: Date.now() }; try { localStorage.setItem(LIM_KEY, JSON.stringify(LIM)); } catch { /* 略過 */ } } }, () => null) : Promise.resolve(null);
    const b = getJSON("/api/theater/gate").then((g) => { if (g) localMinor = !!g.minor; });
    limP = Promise.all([a, b]).then(() => { limAt = Date.now(); return LIM; }).finally(() => { limP = null; });
    return limP;
  }
  const signedIn = () => { try { return !!(OF() && OF().signedIn); } catch { return false; } };
  const minorOn = () => localMinor || !!(signedIn() && LIM && LIM.caps && LIM.caps.minor);
  /** 這次花 total 虹幣行不行；不行回傳原因（給卡片顯示） */
  function capBlock(total, surprise) {
    D = load();
    if (surprise && minorOn()) return "未成年保護開著：TA 不會主動幫你花虹幣";
    if (minorOn()) {
      const M = (LIM && LIM.minor) || { single: 50, month: 200 };
      if (total > M.single * RATE) return "未成年保護：一次最多 " + nf(M.single * RATE) + " 虹幣";
      if (D.spent.m + total > M.month * RATE) return "未成年保護：這個月代購最多 " + nf(M.month * RATE) + " 虹幣（已經 " + nf(D.spent.m) + "）";
    }
    const cap = signedIn() && LIM && LIM.caps ? +LIM.caps.day_rc || 0 : 0;
    if (cap > 0) {
      if (!Number.isSafeInteger(LIM.used?.day_rc) || LIM.used.day_rc < 0) return "暫時無法核對今日用量，請稍後再試";
      const used = LIM.used.day_rc + D.spent.d;
      if (used + total > cap) return "超過你設定的每日虹幣花費上限（" + nf(cap) + "，今天已經 " + nf(used) + "）";
    }
    return "";
  }

  /* ---------- 角色名字與頭像、對話 ---------- */
  const chars = new Map();
  let charsAt = 0, charsP = null;
  function loadChars() {
    if (charsP) return charsP;
    if (chars.size && Date.now() - charsAt < 60000) return Promise.resolve(chars);
    charsP = getJSON("/api/characters").then((list) => {
      if (Array.isArray(list)) { chars.clear(); for (const c of list) if (c && c.id && c.kind !== "npc") chars.set(c.id, { id: c.id, name: String(c.name || "TA"), avatar: safeImg(c.avatar) }); charsAt = Date.now(); }
      return chars;
    }).finally(() => { charsP = null; });
    return charsP;
  }
  const who = (id) => chars.get(id) || { id: id || "", name: "TA", avatar: "" };
  const convOf = (id) => getJSON("/api/conversations").then((list) => (Array.isArray(list) ? list : []).find((c) => c.type === "direct" && c.members && c.members[0] === id) || null);

  /* ---------- 虹幣區間（給 TA 的，只說大概） ---------- */
  function band(b) {
    const v = +b || 0;
    if (v < 100) return "幾乎沒有了（不到 100）";
    const steps = [500, 1000, 2000, 5000, 10000, 30000];
    let lo = 100;
    for (const s of steps) { if (v < s) return "大約 " + nf(lo) + "～" + nf(s) + " 之間"; lo = s; }
    return "很充裕（3 萬以上）";
  }

  /* ---------- 給 AI 的說明（只有這位角色開著才加） ---------- */
  const dayWord = (t) => { const d = new Date(t), td = ymd(new Date()), y = new Date(); y.setDate(y.getDate() - 1); return ymd(d) === td ? "今天" : ymd(d) === ymd(y) ? "昨天" : (d.getMonth() + 1) + "/" + d.getDate(); };
  function recentLine(id) {
    const since = Date.now() - 2 * 864e5;
    const L = load().log.filter((x) => x.by === id && x.t >= since).slice(-3);
    if (!L.length) return "";
    const s = L.map((x) => {
      const it = x.item + (x.qty > 1 ? " ×" + x.qty : "");
      if (x.r === "bought") return dayWord(x.t) + (x.to === "ta" ? "他用自己的虹幣買了 " + it + " 送你" : "你幫他買了 " + it + "（他確認了）");
      if (x.r === "missing") return dayWord(x.t) + "你想幫他買「" + x.item + "」，但商城沒有，沒買成";
      if (x.r === "failed") return dayWord(x.t) + "幫他買 " + it + " 沒買成（" + (x.why || "扣款失敗") + "）";
      return dayWord(x.t) + "你提了 " + it + "，他說不用";
    });
    return "最近的代購：" + s.join("；") + "。";
  }
  function note(character) {
    const id = character && (character.id || character);
    if (!perm(id)) return "";
    if (!mallAt || Date.now() - mallAt > 15000) loadMall();      // 背景更新，下一句就是新的
    if (!limAt || Date.now() - limAt > 60000) loadLimits();
    if (!MALL || !MALL.items.length) return "";
    const by = {};
    MALL.items.forEach((x) => { (by[x.category] = by[x.category] || []).push(x.name + " " + x.price); });
    const list = Object.keys(by).map((k) => k + "：" + by[k].join("、")).join("；");
    let t = " 【代購】對方在餘溫商城有一個虹幣錢包，你可以幫他從商城買東西（虛擬商品，花的是他的虹幣）。" +
      "他說想要某樣東西、或請你幫忙買的時候，先看商城有沒有：有的話在回覆最後加一個代購標記 [[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]。" +
      "「給=我」是買給他本人（放進他的背包，衣服會收進衣櫃）；「給=TA」是他出錢、買來送給你。商品名稱只能從下面的清單照抄，數量 1～" + QTY_MAX + "。" +
      "清單裡沒有的（例如奶茶、外送、電影票、真實世界的東西）就直接告訴他商城買不到，不要加標記，也不要假裝買了或說已經扣錢。" +
      "系統會先跳卡片讓他確認才扣虹幣，所以不要說「已經買好了」，可以說「幫你挑好了，你確認一下」。一則回覆最多一個標記，不要解釋標記本身。" +
      "這跟你用自己的零錢送禮（[[gift …]]）是兩回事。商城現有（名稱 價格，單位虹幣）：" + list + "。" +
      "對方現在的虹幣" + band(MALL.balance) + "（你不知道確切數字，不要報精確餘額）；他買不起的東西就別推。";
    const r = recentLine(id);
    if (r) t += r;
    const left = SURPRISE_MAX - askedToday(id);
    if (surprisePerm(id) && left > 0 && !minorOn() && !capBlock(1, true)) {
      t += "偶爾（今天最多再 " + left + " 次，大部分的回覆都不需要），如果很符合你的個性、也有理由（例如天冷了、他最近很累、紀念日），你可以主動想買一樣東西送他：" +
        "在標記加「驚喜」，例如 [[代購 驚喜 商品=香氛蠟燭 給=我 備註=最近你睡不好]]。一樣要他確認才會扣他的虹幣，他說不用就算了，不要糾纏。";
    }
    return t;
  }

  /* ---------- 解析 [[代購 …]] ---------- */
  const MARK_RE = /\[\[\s*代購(?:\s+([^\]]*?))?\s*\]\]/g;
  const KEYS = { "商品": "item", "品名": "item", "東西": "item", "項目": "item", "數量": "qty", "個數": "qty", "給": "to", "送給": "to", "對象": "to", "備註": "note", "留言": "note", "類型": "type" };
  function parseBody(body) {
    const out = {}, re = /(商品|品名|東西|項目|數量|個數|送給|給|對象|備註|留言|類型)\s*[=＝:：]\s*/g, hits = [];
    let m;
    while ((m = re.exec(body))) hits.push({ k: KEYS[m[1]], at: m.index, end: re.lastIndex });
    hits.forEach((h, i) => { const v = body.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : body.length).trim().replace(/^["「『]|["」』]$/g, ""); if (v && !out[h.k]) out[h.k] = v; });
    out.head = hits.length ? body.slice(0, hits[0].at) : body;
    return out;
  }
  const CN = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  function parseQty(s) {
    const t = String(s || "").trim();
    let v = parseInt(t.replace(/[^\d]/g, ""), 10);
    if (!isFinite(v)) v = CN[t.charAt(0)] || 1;
    return Math.max(1, Math.min(QTY_MAX, v));
  }
  /** 給誰：我／你／對方 → 使用者；TA／自己／角色名 → 角色 */
  const toWho = (s, name) => { const t = String(s || "").trim(); return t && (/^(ta|TA|他|她|祂|自己|角色)$/.test(t) || (name && t === name)) ? "ta" : "me"; };
  function parseMarks(text) {
    const out = [];
    String(text || "").replace(MARK_RE, (raw, body) => {
      const o = parseBody(body || "");
      out.push({ raw, item: String(o.item || "").slice(0, 40).trim(), qty: parseQty(o.qty), toRaw: o.to || "", note: String(o.note || "").slice(0, 60), surprise: /驚喜|惊喜|surprise/i.test((o.head || "") + " " + (o.type || "")) });
      return raw;
    });
    return out;
  }
  const strip = (t) => String(t || "").replace(MARK_RE, "").replace(/[ \t]+\n/g, "\n").trim();

  /* ---------- 比對商城商品 ---------- */
  const norm = (s) => String(s || "").replace(/[\s「」『』"'“”（）()【】\[\]、，,。.!！?？~～]/g, "").replace(/^(一|兩|二|三|幾)?(杯|件|個|條|雙|組|盒|束|瓶|包|台|臺|支|本|把|頂|副|只|隻|份)/, "").toLowerCase();
  function grams(s) { const a = Array.from(s), g = new Set(); for (let i = 0; i < a.length - 1; i++) g.add(a[i] + a[i + 1]); if (a.length === 1) g.add(a[0]); return g; }
  function dice(a, b) { const A = grams(a), B = grams(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); return 2 * n / (A.size + B.size); }
  const CAT_WORDS = { "服飾": /衣|褲|裙|鞋|襪|帽|圍巾|包|手鍊|項鍊|戒|錶|睡衣|拖鞋|穿/, "家具": /家具|椅|燈|書架|地毯|沙發|相框|盆栽|掛畫|擺設|佈置|布置/, "禮物": /禮物|花|巧克力|蠟燭|卡片|筆|詩集|手帳|拼圖|音樂盒|杯|傘|茶/, "寵物用品": /寵物|貓|狗|魚|逗貓|飼料|罐頭/, "電子": /電子|耳機|音箱|閱讀器|電源|充電|鬧鐘|加濕|鍵盤|遊戲機|手環|補光/ };
  function score(q, it) {
    const n = norm(it.name);
    if (!q) return 0;
    if (q === n) return 100;
    if (q.length >= 2 && n.indexOf(q) >= 0) return 70 + Math.round(q.length / n.length * 20);
    if (n.length >= 2 && q.indexOf(n) >= 0) return 75;
    const d = dice(q, n);
    return d >= 0.3 ? Math.round(d * 60) : 0;
  }
  /** → { best, alts: [其他相近或同類的] } */
  function match(raw, mall) {
    const q = norm(raw), items = (mall && mall.items) || [];
    const ranked = items.map((it) => ({ it, s: score(q, it) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.it.price - b.it.price);
    const best = ranked.length && ranked[0].s >= 30 ? ranked[0].it : null;
    let cat = best ? best.category : "";
    if (!cat) for (const k in CAT_WORDS) if (CAT_WORDS[k].test(String(raw || ""))) { cat = k; break; }
    const seen = new Set(best ? [best.id] : []), alts = [];
    ranked.forEach((x) => { if (!seen.has(x.it.id)) { seen.add(x.it.id); alts.push(x.it); } });
    if (cat) items.filter((it) => it.category === cat).sort((a, b) => a.price - b.price).forEach((it) => { if (!seen.has(it.id)) { seen.add(it.id); alts.push(it); } });
    return { best, alts: alts.slice(0, 8), cat };
  }

  /* ---------- 衣櫃：服飾買給自己的，照餘溫衣間（yw-closet.js）的做法也收進衣櫃 ---------- */
  function wardCat(name) {
    const n = String(name || "");
    if (/外套|大衣|夾克|開衫/.test(n)) return "外套";
    if (/洋裝|連身/.test(n)) return "洋裝";
    if (/褲|裙/.test(n)) return "下身";
    if (/鞋|拖鞋|靴/.test(n)) return "鞋子";
    if (/衣|衫|毛衣|針織|T恤|帽T/.test(n)) return "上衣";
    return "配件";
  }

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
    st.id = "ywd-css"; st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "ywd-root";
    stage = document.createElement("div"); stage.className = "ywd-stage";
    root.appendChild(stage); document.body.appendChild(root);
    themeSync(); place();
    window.addEventListener("resize", place);
    window.addEventListener("storage", (e) => { if (e.key === "warmth.intro.settings") themeSync(); });
  }
  const av = (c) => c.avatar ? `<span class="ywd-av"><img alt="" src="${esc(c.avatar)}"></span>` : `<span class="ywd-av" aria-hidden="true">${esc(Array.from(c.name || "T").slice(-1)[0])}</span>`;
  const IC = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8zM9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
  };
  const Q = [];
  let cur = null;
  function show(o) { Q.push(o); if (!cur) next(); }
  function next() {
    const o = Q.shift();
    if (!o) { cur = null; return; }
    cur = o;
    Promise.all([loadChars(), loadMall(true), loadLimits(true)]).then(() => paint(o), () => paint(o));
  }

  function paint(o) {
    build(); themeSync();
    const c = who(o.by), el = document.createElement("div"), r = o.req;
    const toTa = toWho(r.toRaw, c.name) === "ta";
    const M = match(r.item, MALL);
    let item = M.best, qty = toTa ? 1 : r.qty, mode = MALL ? (item ? "ask" : "missing") : "nomall", done = null, t0 = 0, busy = false;
    el.className = "ywd-card"; el.setAttribute("role", "alertdialog");
    el.setAttribute("aria-label", c.name + (r.surprise ? " 想買個驚喜送你" : " 想幫你買東西"));
    stage.appendChild(el);
    if (!item) addLog({ by: o.by, item: r.item || "（沒寫商品）", qty: r.qty, to: toTa ? "ta" : "me", r: "missing", surprise: r.surprise });

    const head = (small) => `<div class="ywd-in">${av(c)}<div class="ywd-tx"><small>${esc(small)}</small>`;
    const body = () => {
      clearTimeout(t0);
      const bal = MALL ? MALL.balance : 0;
      if (mode === "done") {
        el.innerHTML = `<div class="ywd-in">${av(c)}<div class="ywd-tx"><b>${esc(done.ok ? "買好了" : "沒有買成")}</b><p>${esc(done.text)}</p></div><span class="ywd-st ${done.ok ? "ok" : "bad"}">${done.ok ? IC.check : IC.x}</span></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b" data-k="close">知道了</button></div>`;
        t0 = setTimeout(close, 7000);
        return;
      }
      if (mode === "nomall") {
        el.innerHTML = head(c.name + " 想幫你買「" + (r.item || "東西") + "」") + `<b>商城現在打不開</b><p>讀不到餘溫商城，沒有扣任何虹幣。等一下再請 TA 幫忙，或自己到商城買。</p></div></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b" data-k="close">知道了</button></div>`;
        return;
      }
      if (mode === "missing") {
        const cats = (MALL.categories || []).join("、");
        el.innerHTML = head(c.name + (r.surprise ? " 想買個驚喜送你" : " 想幫你買")) + `<b>商城裡找不到「${esc(r.item || "這個東西")}」</b>` +
          `<p>沒有扣任何虹幣。餘溫商城只賣虛擬商品${cats ? "（" + esc(cats) + "）" : ""}。${M.alts.length ? "要不要看看類似的？" : ""}</p></div></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="no">知道了</button>${M.alts.length ? '<button type="button" class="ywd-b p" data-k="pick">看看類似的</button>' : ""}</div>`;
        return;
      }
      if (mode === "pick") {
        const list = M.alts.concat(M.best && !M.alts.some((x) => x.id === M.best.id) ? [M.best] : []).filter((x) => !item || x.id !== item.id).slice(0, 6);
        el.innerHTML = head("換一個") + `<b>商城裡相近的${M.cat ? "（" + esc(M.cat) + "）" : ""}</b></div></div>` +
          (list.length ? `<div class="ywd-list" role="listbox" aria-label="換一個商品">` + list.map((x) => `<button type="button" role="option" class="ywd-opt" data-id="${esc(x.id)}"${x.price * qty > bal ? ' data-poor="1"' : ""}><span><b>${esc(x.name)}</b><small>${esc(x.desc || x.category)}</small></span><em>${nf(x.price)}</em></button>`).join("") + `</div>`
            : `<p class="ywd-err">商城裡沒有別的相近商品了。</p>`) +
          `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="${item ? "back" : "no"}">${item ? "返回" : "不用"}</button></div>`;
        return;
      }
      // ask
      const total = item.price * qty, after = bal - total;
      const block = total > bal ? "虹幣不夠：還差 " + nf(total - bal) : capBlock(total, r.surprise);
      const dest = toTa ? "送給 " + c.name : item.category === "服飾" ? "給你（放進背包，也收進衣櫃）" : "給你（放進背包）";
      el.innerHTML = head(r.surprise ? c.name + " 想買個驚喜送你" : toTa ? c.name + " 想要這個（你出虹幣送 TA）" : c.name + " 想幫你買") +
        `<b>${esc(item.name)}${qty > 1 ? ` <span class="ywd-q">×${qty}</span>` : ""}</b><p>${esc(item.category + (item.desc ? " · " + item.desc : ""))}</p></div></div>` +
        (r.note ? `<p class="ywd-note">「${esc(r.note)}」</p>` : "") +
        `<dl class="ywd-rows">` +
        `<div><dt>價格</dt><dd><span class="ywd-amt">−${nf(total)}</span> 虹幣${qty > 1 ? `<small>（${nf(item.price)} × ${qty}）</small>` : ""}</dd></div>` +
        (toTa ? "" : `<div><dt>數量</dt><dd><span class="ywd-step"><button type="button" data-k="minus" aria-label="少一個"${qty <= 1 ? " disabled" : ""}>−</button><output aria-live="polite">${qty}</output><button type="button" data-k="plus" aria-label="多一個"${qty >= QTY_MAX ? " disabled" : ""}>＋</button></span></dd></div>`) +
        `<div><dt>給誰</dt><dd>${esc(dest)}</dd></div>` +
        `<div><dt>你的餘額</dt><dd>${nf(bal)} 虹幣${block ? "" : ` → 買完剩 ${nf(after)}`}</dd></div>` +
        `</dl>` +
        (block ? `<p class="ywd-err" role="alert">${esc(block)}，這次買不了，沒有扣錢。</p>` : "") +
        `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="no">不用</button><button type="button" class="ywd-b ghost" data-k="pick">換一個</button>` +
        `<button type="button" class="ywd-b p" data-k="yes"${block || busy ? " disabled" : ""}>${busy ? "購買中…" : IC.bag + "買"}</button></div>`;
      if (!busy) setTimeout(() => { const y = el.querySelector('[data-k="yes"]:not([disabled])') || el.querySelector('[data-k="no"]'); if (y) try { y.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 60);
    };
    const close = () => {
      clearTimeout(t0);
      el.classList.remove("on");
      setTimeout(() => { el.remove(); if (cur === o) next(); }, reduced() ? 0 : 240);
    };
    const buy = async () => {
      if (busy || !item) return;
      await loadLimits(true);
      const total = item.price * qty, block = total > ((MALL && MALL.balance) || 0) ? "虹幣不夠" : capBlock(total, r.surprise);
      if (block) { body(); return; }
      busy = true; body();
      let got = 0, err = "", bal = MALL.balance;
      const op = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);   // 操作編號：同一件重送不會扣兩次（後端 ywOnce）
      for (let i = 0; i < qty; i++) {
        try {
          const res = await window.fetch("/api/life/mall/buy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: item.id, to: toTa ? o.by : "me", note: r.note || "", opId: op + "-" + (got + 1) }) });
          const j = await res.json().catch(() => null);
          if (!res.ok) { err = (j && j.error) === "cannotAfford" ? "虹幣不夠" : (j && j.error) || "商城沒有回應（" + res.status + "）"; break; }
          got++; if (j && isFinite(+j.balance)) bal = +j.balance;
          if (!toTa && item.category === "服飾") {
            window.fetch("/api/life/wardrobe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: item.name, category: wardCat(item.name), color: "", style: "日常", season: "四季", source: "mall", itemId: item.id }) }).catch(() => null);
          }
        } catch (e) { err = "連不上商城"; break; }
      }
      busy = false;
      const spent = got * item.price, it = item.name + (got > 1 ? " ×" + got : "");
      if (got) {
        D = load(); D.spent.d += spent; D.spent.m += spent; save();
        if (MALL) MALL.balance = bal;
        addLog({ by: o.by, item: item.name, qty: got, to: toTa ? "ta" : "me", r: "bought", price: spent, surprise: r.surprise });
        const sys = c.name + " 幫你買了 " + it + (toTa ? "（送給 " + c.name + "，−" + nf(spent) + " 虹幣）" : "（−" + nf(spent) + " 虹幣）");
        const mem = toTa ? "對方讓我代購了 " + it + " 送給我自己（對方出的虹幣）" : (r.surprise ? "我挑了 " + it + " 想送對方，對方答應買了" : "幫對方買了 " + it);
        convOf(o.by).then((cv) => cv && window.fetch("/api/conversations/" + encodeURIComponent(cv.id) + "/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "daigou", system: sys, mem }) })).catch(() => null);
        done = { ok: true, text: it + " · −" + nf(spent) + " 虹幣 · 餘額 " + nf(bal) + (toTa ? " · 已送給 " + c.name : item.category === "服飾" ? " · 放進背包，也收進衣櫃了" : " · 放進背包了") + (err ? "（後面的沒買成：" + err + "）" : "") };
        try { window.dispatchEvent(new CustomEvent("yw-daigou", { detail: { by: o.by, item: item.id, qty: got, spent } })); } catch { /* 略過 */ }
      } else {
        addLog({ by: o.by, item: item.name, qty, to: toTa ? "ta" : "me", r: "failed", why: err, surprise: r.surprise });
        done = { ok: false, text: (err || "商城沒有回應") + "，沒有扣任何虹幣。" };
      }
      mode = "done"; body();
    };
    el.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-id]");
      if (opt) { const it = MALL.items.find((x) => x.id === opt.getAttribute("data-id")); if (it) { item = it; mode = "ask"; body(); } return; }
      const b = e.target.closest("[data-k]");
      if (!b || b.disabled) return;
      const k = b.getAttribute("data-k");
      if (k === "yes") buy();
      else if (k === "no") { if (item && mode !== "missing") addLog({ by: o.by, item: item.name, qty, to: toTa ? "ta" : "me", r: "declined", surprise: r.surprise }); close(); }
      else if (k === "pick") { mode = "pick"; body(); }
      else if (k === "back") { mode = "ask"; body(); }
      else if (k === "minus") { qty = Math.max(1, qty - 1); body(); }
      else if (k === "plus") { qty = Math.min(QTY_MAX, qty + 1); body(); }
      else if (k === "close") close();
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape" && !busy) { if (mode === "pick" && item) { mode = "ask"; body(); } else close(); } });
    body();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
  }

  /* ---------- 收到 TA 的訊息 ---------- */
  const seen = new Set();
  function handleMessage(m) {
    if (!m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String((m.meta && m.meta.transcript) || "") + " " + String(m.content || "");
    if (txt.indexOf("代購") < 0) return false;
    if (m.id) { if (seen.has(m.id)) return false; if (seen.size > 400) seen.clear(); seen.add(m.id); }
    if (!perm(m.sender)) return false;
    const calls = parseMarks(txt);
    if (!calls.length) return false;
    const req = calls[0];   // 一則回覆最多一個
    if (req.surprise) {
      // 驚喜代購：每位角色可以關、每天最多問幾次、未成年保護開著就不問
      if (!surprisePerm(m.sender) || askedToday(m.sender) >= SURPRISE_MAX || minorOn()) return false;
      D = load(); D.asked.n[String(m.sender)] = (+D.asked.n[String(m.sender)] || 0) + 1; save();
    }
    show({ by: m.sender, req });
    return true;
  }
  /** 測試用：假裝某位角色傳了這句話 */
  function simulate(by, text) { return handleMessage({ id: "sim_" + Date.now() + Math.random(), sender: by, kind: "text", content: text || "幫你挑好了，你確認一下。[[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]", createdAt: Date.now() }); }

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
    loadMall(); loadLimits();
  }

  const CSS = `
#ywd-root{--panel:#111D45;--ink:#EAF1FF;--sub:#A9B8DC;--acc:#8FB8FF;--acc-ink:#07102B;--line:rgba(190,215,255,.2);--soft:rgba(255,255,255,.06);--well:rgba(0,0,0,.22);--ok:#7FE3BD;--bad:#FF8EA2;
  position:fixed;z-index:10036;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#ywd-root[data-t="vapor"]{--panel:#2D2048;--ink:#FFF4FA;--sub:#DAC5E3;--acc:#F0B8DA;--acc-ink:#2A1236;--line:rgba(249,222,235,.22)}
#ywd-root[data-t="christmas"]{--panel:#16271F;--ink:#FCF8F0;--sub:#D2CAB3;--acc:#D6BE8C;--acc-ink:#211A0C;--line:rgba(245,232,205,.2)}
#ywd-root[data-t="valentine"]{--panel:#3A201C;--ink:#FFFAF4;--sub:#E3CAC4;--acc:#E9C8C5;--acc-ink:#3A1420;--line:rgba(246,232,226,.22)}
#ywd-root[data-t="gothic"]{--panel:#26111B;--ink:#F6F0EC;--sub:#D0BFBC;--acc:#DDBC7E;--acc-ink:#260B13;--line:rgba(231,223,218,.2)}
#ywd-root[data-t="amethyst"]{--panel:#1C1530;--ink:#F3EEFF;--sub:#C9BDE8;--acc:#C3A8FF;--acc-ink:#1C1430;--line:rgba(214,196,255,.2)}
.ywd-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.ywd-stage>*{pointer-events:auto}
:where(#ywd-root) :where(button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#ywd-root button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#ywd-root svg{display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ywd-card{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 62px);padding:14px;border-radius:22px;background:var(--panel);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.8),inset 0 0 0 1px var(--line);opacity:0;transform:translateY(-14px);transition:opacity .2s ease-out,transform .22s ease-out}
.ywd-card.on{opacity:1;transform:none}
.ywd-in{display:flex;align-items:center;gap:12px}
.ywd-av{flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-size:18px;font-weight:800;color:var(--acc-ink);background:var(--acc);box-shadow:0 0 0 1.5px var(--line)}
.ywd-av img{width:100%;height:100%;object-fit:cover;display:block}
.ywd-tx{flex:1;min-width:0}
.ywd-tx small{display:block;font-size:12px;font-weight:700;color:var(--sub)}
.ywd-tx b{display:block;font-size:15.5px;font-weight:800;line-height:1.4;overflow-wrap:anywhere}
.ywd-tx p{margin:2px 0 0;font-size:12.5px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere}
.ywd-q{font-size:13px;font-weight:700;color:var(--sub)}
.ywd-note{margin:10px 0 0;padding:8px 12px;border-radius:14px;background:var(--soft);font-size:13px;line-height:1.55;overflow-wrap:anywhere}
.ywd-rows{margin:10px 0 0;display:grid;gap:2px}
.ywd-rows>div{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:30px;padding:0 2px;border-bottom:1px solid var(--line)}
.ywd-rows>div:last-child{border-bottom:0}
.ywd-rows dt{font-size:12.5px;color:var(--sub);flex:none}
.ywd-rows dd{margin:0;font-size:13.5px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.ywd-rows dd small{font-weight:500;color:var(--sub);margin-left:4px}
.ywd-amt{font-size:15px}
.ywd-step{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background:var(--well);box-shadow:inset 0 0 0 1px var(--line)}
.ywd-step button{width:28px;height:26px;border-radius:999px;font-size:15px;font-weight:800}
.ywd-step button[disabled]{opacity:.35;cursor:default}
.ywd-step output{min-width:22px;text-align:center}
.ywd-err{margin:10px 0 0;font-size:12.5px;line-height:1.5;color:var(--bad)}
.ywd-list{margin-top:10px;display:grid;gap:6px;max-height:300px;overflow:auto}
.ywd-opt{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:6px 12px;border-radius:14px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);text-align:left}
.ywd-opt span{flex:1;min-width:0}
.ywd-opt b{display:block;font-size:14px;font-weight:700}
.ywd-opt small{display:block;font-size:11.5px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ywd-opt em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}
.ywd-opt[data-poor] em{color:var(--bad)}
.ywd-opt:active{transform:scale(.98)}
.ywd-st{width:34px;height:34px;flex:none;border-radius:50%;display:grid;place-items:center}
.ywd-st svg{width:18px;height:18px;stroke-width:2.6}
.ywd-st.ok{background:rgba(127,227,189,.16);color:var(--ok);box-shadow:inset 0 0 0 1px rgba(127,227,189,.4)}
.ywd-st.bad{background:rgba(255,142,162,.14);color:var(--bad);box-shadow:inset 0 0 0 1px rgba(255,142,162,.4)}
.ywd-act{display:flex;gap:8px;margin-top:12px}
.ywd-b{flex:1;min-height:42px;border-radius:999px;font-size:14px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);transition:transform .12s ease-out}
.ywd-b svg{width:16px;height:16px}
.ywd-b:active{transform:scale(.97)}
.ywd-b.p{color:var(--acc-ink);background:var(--acc);box-shadow:none}
.ywd-b.ghost{background:var(--soft)}
.ywd-b[disabled]{opacity:.45;cursor:default}
@media (prefers-reduced-motion: reduce){.ywd-card{transition:none}}
`;

  window.YWShopAgent = {
    note, perm, setPerm, surprisePerm, setSurprise, askedToday, countAsk, SURPRISE_MAX,
    onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
    parse: parseMarks, strip, match: (q) => match(q, MALL), handleMessage, simulate, refresh: () => Promise.all([loadMall(true), loadLimits(true)]),
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();

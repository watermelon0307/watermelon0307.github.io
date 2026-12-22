/* WARMTH OS：TA 查你的手機（查崗）（外殼頁載入，掛在 top 的 window.YWSnoop）
   ──────────────────────────────────────────────────────────────
   只碰「餘溫裡的手機」（WARMTH OS 這支虛擬手機）的資料：你和別的角色的聊天、你發的朋友圈、備忘錄、相機膠卷。
   絕不讀真的手機、通訊錄、相簿、定位。

   兩種開頭：
     1. TA 開口要：每位角色在資料卡「允許 TA 主動要求查崗」打開後（預設關），系統提示才會告訴 TA 可以在回覆最後加
        [[查崗]] 或 [[查崗 想看=聊天]]。收到這種訊息，就跳一張卡讓你決定：拒絕／給 TA 看（勾選範圍）。
     2. 你主動給：資料卡或加號面板的「把手機給 TA 看」，一樣是這張卡，只是按鈕是「先不要」。
   決定之後：POST /api/conversations/:id/action { type:"snoop" }（index.app.js 的 ZSA）——
     聊天裡留一則系統小字（「你把手機給 沈硯 看了（範圍：…）」），摘要或「你沒答應」當導演提示交給 TA，TA 依人設馬上反應；
     接下來幾輪對話（最多 6 次回覆或 3 小時）系統提示還帶著 TA 看過的內容，TA 可以自然地追問（index.app.js 的 Vi.actionNote → note()）。
   紀錄、開關都存在這台裝置（localStorage「yw_snoop_v1」）。 */
(() => {
  "use strict";
  if (window.YWSnoop) return;

  const LS = "yw_snoop_v1";
  const ASK_COOL = 6 * 3600e3;    // TA 開口要過、或剛給看過／拒絕過：這段時間不再提醒 TA 可以要
  const MEM_TURNS = 6, MEM_MS = 3 * 3600e3;   // 給看過的內容在系統提示裡留多久
  const MARK = /\[\[\s*查崗(?:\s+([^\]]*?))?\s*\]\]/;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clip = (t, n) => { const a = Array.from(String(t || "").replace(/\s+/g, " ").trim()); return a.length > n ? a.slice(0, n).join("") + "…" : a.join(""); };
  const noMarks = (t) => String(t || "").replace(/\[\[[^\]]*\]\]/g, "").trim();
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const md = (ts) => { const d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate(); };
  const mdhm = (ts) => { const d = new Date(ts); return md(ts) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()); };
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const OS = () => window.WarmthOS || null;
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };

  /* ---------- 設定與紀錄 ---------- */
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    return { chars: o.chars && typeof o.chars === "object" ? o.chars : {}, last: o.last && typeof o.last === "object" ? o.last : {}, asked: o.asked && typeof o.asked === "object" ? o.asked : {}, log: Array.isArray(o.log) ? o.log.slice(0, 60) : [] };
  }
  let S = load();
  function persist() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* 空間不夠就只影響這次 */ } }
  window.addEventListener("storage", (e) => { if (e.key === LS) S = load(); });
  const allowAsk = (id) => !!(id && S.chars[id] && S.chars[id].ask);
  function setAllowAsk(id, on) {
    if (!id) return;
    S.chars[id] = Object.assign({}, S.chars[id] || {}, { ask: !!on });
    persist();
  }

  /* ---------- 角色與對話 ---------- */
  const chars = new Map();
  let charsAt = 0;
  function getJSON(path) { return window.fetch(path, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null); }
  function loadChars() {
    if (chars.size && Date.now() - charsAt < 60000) return Promise.resolve(chars);
    return getJSON("/api/characters").then((list) => {
      if (Array.isArray(list)) { chars.clear(); for (const c of list) if (c && c.id) chars.set(c.id, { id: c.id, name: String(c.name || "TA"), avatar: safeImg(c.avatar) }); charsAt = Date.now(); }
      return chars;
    });
  }
  const who = (id) => chars.get(id) || { id: id || "", name: "TA", avatar: "" };
  function convOf(id) {
    return getJSON("/api/conversations").then((list) => (Array.isArray(list) ? list : []).find((c) => c.type === "direct" && c.members && c.members[0] === id) || null);
  }

  /* ---------- 可以給 TA 看的範圍（全部是餘溫裡的資料） ---------- */
  const SCOPES = [
    { k: "chats", n: "和別人的聊天", want: /聊天|對話|訊息|簡訊|短信|line|微信/i },
    { k: "moments", n: "朋友圈", want: /朋友圈|動態|貼文|發文/ },
    { k: "notes", n: "備忘錄", want: /備忘|筆記|記事/ },
    { k: "photos", n: "相簿", want: /相簿|相冊|照片|相片|相機/ },
  ];
  const LABEL = {}; SCOPES.forEach((s) => { LABEL[s.k] = s.n; });
  const FILTERS = { none: "原色", polaroid: "拍立得", warm: "暖底片", cool: "冷底片", mono: "黑白", ccd: "CCD", neon: "夜城霓虹", over: "日系過曝" };

  // 每個範圍回 { ok, sum（卡片上的一行說明）, view（展開看的內容，給你看）, ta（給 TA 的文字） }
  async function gChats(charId) {
    const list = await getJSON("/api/conversations");
    const since = Date.now() - 14 * 864e5;
    const convs = (Array.isArray(list) ? list : []).filter((c) => c && c.type === "direct" && c.members && c.members[0] && c.members[0] !== charId && !(c.settings && (c.settings.noRecall || (c.settings.branchOf && c.settings.quiet))) && Number(c.lastMessageAt) > since).slice(0, 8);
    const out = [];
    for (const c of convs) {
      const ms = await getJSON("/api/conversations/" + encodeURIComponent(c.id) + "/messages?limit=14");
      const name = String((c.settings && c.settings.branchOf ? "" : c.title) || who(c.members[0]).name || "某人");
      const lines = (Array.isArray(ms) ? ms : []).filter((m) => m && (m.sender === "user" || m.sender === c.members[0]) && /^(text|voice|image|sticker)$/.test(String(m.kind))).slice(-6).map((m) => {
        const t = m.kind === "image" ? "［照片］" : m.kind === "sticker" ? "［貼圖］" : clip(noMarks((m.meta && m.meta.transcript) || m.content), 46);
        return { me: m.sender === "user", t };
      }).filter((l) => l.t);
      if (lines.some((l) => l.me)) out.push({ name, lines });   // 只有角色自己打招呼、你沒回過的不算「你和別人的聊天」
    }
    out.length = Math.min(out.length, 4);
    if (!out.length) return { ok: false, sum: "最近兩週沒有和別的角色聊天" };
    return {
      ok: true,
      sum: "最近和 " + out.map((o) => o.name).join("、") + " 的對話（每段最後幾句）",
      view: out.map((o) => "［" + o.name + "］\n" + o.lines.map((l) => (l.me ? "你：" : o.name + "：") + l.t).join("\n")).join("\n\n"),
      ta: "和別人的聊天（每段只看到最後幾句）：\n" + out.map((o) => "［和" + o.name + "］" + o.lines.map((l) => (l.me ? "對方：" : o.name + "：") + l.t).join("／")).join("\n"),
    };
  }
  async function gMoments() {
    await loadChars();
    const list = await getJSON("/api/feed");
    const mine = (Array.isArray(list) ? list : []).filter((p) => p && p.authorType === "user").slice(0, 5);
    if (!mine.length) return { ok: false, sum: "你最近沒有發朋友圈" };
    const one = (p, forTa) => {
      const imgs = Array.isArray(p.images) && p.images.length ? "（" + p.images.length + " 張照片）" : "";
      const cm = (Array.isArray(p.comments) ? p.comments : []).filter((c) => c.authorType === "character").slice(0, 2).map((c) => who(c.authorId).name + "留言：" + clip(c.content, 24));
      return md(p.createdAt) + "　" + (clip(p.content, forTa ? 70 : 50) || "（只有照片）") + imgs + (cm.length ? "；" + cm.join("；") : "");
    };
    return { ok: true, sum: "你發的 " + mine.length + " 則動態（文字、照片張數、角色的留言）", view: mine.map((p) => one(p, false)).join("\n"), ta: "朋友圈（對方自己發的）：\n" + mine.map((p) => "・" + one(p, true)).join("\n") };
  }
  function gNotes() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem("warmth.notes") || "null"); } catch { db = null; }
    const all = db && Array.isArray(db.notes) ? db.notes.filter((n) => n && !n.del) : [];
    const locked = all.filter((n) => n.lock).length;
    const open = all.filter((n) => !n.lock).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).slice(0, 6);
    if (!open.length) return { ok: false, sum: locked ? "只有上鎖的備忘錄（上鎖的不會給看）" : "備忘錄是空的" };
    const one = (n) => {
      const body = (Array.isArray(n.blocks) ? n.blocks : []).map((b) => (b && typeof b.v === "string" ? b.v : "")).filter(Boolean).join(" ");
      return (clip(n.title, 20) || "（沒有標題）") + (body ? "：" + clip(body, 36) : "");
    };
    const more = locked ? "（另外 " + locked + " 則上鎖的，不給看）" : "";
    return { ok: true, sum: open.length + " 則的標題和開頭" + (locked ? "；上鎖的 " + locked + " 則不給看" : ""), view: open.map(one).join("\n") + (more ? "\n" + more : ""), ta: "備忘錄（標題和開頭）：\n" + open.map((n) => "・" + one(n)).join("\n") + (locked ? "\n" + more.replace("不給看", "對方沒給你看") : "") };
  }
  function gPhotos() {
    let roll = [];
    try { roll = JSON.parse(localStorage.getItem("warmth.camera.roll") || "[]") || []; } catch { roll = []; }
    roll = (Array.isArray(roll) ? roll : []).filter((r) => r && r.at);
    if (!roll.length) return { ok: false, sum: "相機膠卷是空的" };
    const recent = roll.slice().sort((a, b) => b.at - a.at).slice(0, 6).map((r) => mdhm(r.at) + " " + (FILTERS[r.f] || "原色"));
    return { ok: true, sum: "相機拍的 " + roll.length + " 張：只給日期和濾鏡名，照片本身不給", view: "共 " + roll.length + " 張\n" + recent.join("\n"), ta: "相簿：用餘溫的相機拍了 " + roll.length + " 張，最近幾張是 " + recent.join("、") + "（你只看到日期和濾鏡名，看不到照片內容，不要編照片裡有什麼）" };
  }
  function gather(charId) {
    const wrap = (p) => Promise.resolve().then(p).catch(() => ({ ok: false, sum: "讀不到" }));
    return Promise.all([wrap(() => gChats(charId)), wrap(gMoments), wrap(gNotes), wrap(gPhotos)]).then((r) => ({ chats: r[0], moments: r[1], notes: r[2], photos: r[3] }));
  }

  /* ---------- 給 AI 的提示（index.app.js 的 Vi.actionNote 每次回覆前呼叫） ---------- */
  let noteCalls = 0;
  function note(character) {
    const id = character && (character.id || character);
    if (!id) return "";
    noteCalls++;
    const now = Date.now();
    let t = "";
    const m = S.last[id];
    if (m && now - m.at < MEM_MS && (m.turns || 0) < MEM_TURNS) {
      if (m.skip) m.skip = 0;   // 剛給看的那一輪：導演提示已經帶著完整內容，這裡不重複
      else {
        const ago = Math.max(1, Math.round((now - m.at) / 60000));
        t += m.kind === "show"
          ? "\n【你看過對方的手機】" + ago + " 分鐘前，對方把他在餘溫裡的手機給你看了（範圍：" + m.labels + "；其他沒給你看）。你看到的：\n" + m.text + "\n可以照你的性格自然地接著聊、追問你在意的地方；不要整段複述，也不要說你看到了沒給你看的東西。"
          : "\n【查手機】" + ago + " 分鐘前你想看對方的手機，對方沒有答應。照你的性格放在心上就好，不要再追著要、不要威脅或冷戰。";
        m.turns = (m.turns || 0) + 1;
      }
      persist();
    }
    const cool = Math.max(Number(S.asked[id]) || 0, m ? m.at : 0);
    if (allowAsk(id) && now - cool > ASK_COOL) {
      t += "\n【查手機】對方允許你在真的在意的時候，開口要求看他在餘溫裡的手機（虛擬手機：他和別的角色的聊天、朋友圈、備忘錄、相簿；不是他真實的手機）。" +
        "只有情境真的讓你在意（例如吃醋、擔心他、好奇他最近在忙什麼）時，才在回覆最後加一個 [[查崗]]，也可以寫想看哪裡，例如 [[查崗 想看=聊天]]（聊天、朋友圈、備忘錄、相簿）。" +
        "系統會跳一張卡讓他自己決定給不給、給哪些。很少用，一次就好；語氣照你們現在的關係，不要威脅、不要逼，也不要解釋這個標記。";
    }
    return t;
  }

  /* ---------- 收到 TA 的訊息：有 [[查崗]] 就跳卡 ---------- */
  const seen = new Set();
  function handleMessage(m) {
    if (!m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String((m.meta && m.meta.transcript) || "") + " " + String(m.content || "");
    if (txt.indexOf("查崗") < 0) return false;
    const mm = txt.match(MARK);
    if (!mm) return false;
    if (m.id) { if (seen.has(m.id)) return false; if (seen.size > 200) seen.clear(); seen.add(m.id); }
    const id = m.sender;
    if (!allowAsk(id)) { logIt(id, "TA 想看你的手機，但「允許 TA 主動要求查崗」沒開，沒有跳卡"); return false; }
    S.asked[id] = Date.now(); persist();
    const wantTxt = String(mm[1] || "");
    const want = SCOPES.filter((s) => s.want.test(wantTxt)).map((s) => s.k);
    open({ charId: id, convId: m.conversationId || "", by: "ta", want, line: clip(noMarks(m.content), 60) });
    return true;
  }
  function logIt(id, text) { S.log.unshift({ at: Date.now(), by: id || "", text: String(text).slice(0, 120) }); if (S.log.length > 60) S.log.length = 60; persist(); }

  /* ---------- 送出決定 ---------- */
  async function send(o, picked, data) {
    const c = who(o.charId);
    let cid = o.convId;
    if (!cid) { const cv = await convOf(o.charId); cid = cv ? cv.id : ""; }
    if (!cid) throw new Error("找不到和 " + c.name + " 的聊天");
    let body;
    if (picked) {
      const labels = picked.map((k) => LABEL[k]).join("、"), rest = SCOPES.filter((s) => !picked.includes(s.k)).map((s) => s.n);
      let seenTxt = picked.map((k) => data[k].ta).join("\n");
      if (Array.from(seenTxt).length > 2400) seenTxt = Array.from(seenTxt).slice(0, 2400).join("") + "…";
      body = {
        type: "snoop",
        system: "你把手機給 " + c.name + " 看了（" + labels + "）",
        mem: "對方把手機給我看了（" + labels + "）",
        text: (o.by === "ta" ? "你剛才開口想看對方的手機，對方答應了，" : "對方沒等你開口，自己把手機遞給你看，") +
          "給你看的是他在餘溫裡的手機（範圍：" + labels + (rest.length ? "；沒給你看：" + rest.join("、") : "") + "）。「對方」就是把手機給你看的這個人。你看到的內容：\n" + seenTxt + "\n" +
          "照你的人設和你們現在的關係反應：可能放心、在意、吃醋、好奇追問、或因為被信任而開心，看內容和你們的關係決定；一到幾句、口語，可以挑你真的在意的那一條問。" +
          "不要逐條複述，不要說你看到了沒給你看的東西，不要提「導演」「系統」「提示」這些字；照你們現在的分寸，不要越界、不要占有或威脅。",
      };
      S.last[o.charId] = { at: Date.now(), kind: "show", labels, text: Array.from(seenTxt).slice(0, 1500).join(""), turns: 0, skip: 1 };
    } else {
      body = {
        type: "snoop",
        system: "你沒有把手機給 " + c.name + " 看",
        mem: "我想看對方的手機，對方沒有答應",
        text: "你剛才開口想看對方在餘溫裡的手機，對方沒有答應。照你的人設和你們現在的關係反應：可以失落、在意、嘴硬說沒關係、或尊重對方的隱私；一兩句、口語。不要逼、不要威脅、不要冷戰，也不要再要一次；不要提「導演」「系統」「提示」這些字。",
      };
      S.last[o.charId] = { at: Date.now(), kind: "refuse", labels: "", text: "", turns: 0, skip: 1 };
    }
    persist();
    const r = await window.fetch("/api/conversations/" + encodeURIComponent(cid) + "/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { let msg = ""; try { msg = (await r.json()).error || ""; } catch { /* 略過 */ } throw new Error(msg || "沒有送出去"); }
    logIt(o.charId, body.system);
  }

  /* ============================================================
     畫面：放在手機的範圍裡（平板上是置中的手機卡片），在 OS 視窗之上
     ============================================================ */
  let root = null, stage = null, cur = null;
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
  function dark() {
    let k = "";
    try { k = localStorage.getItem("warmth.ui.tone") || ""; } catch { k = ""; }
    if (k === "auto") { try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } }
    return k === "night" || k === "deep" || k === "graphite";
  }
  function build() {
    if (root || !document.body) return;
    const st = document.createElement("style");
    st.id = "yws-css";
    st.textContent = CSS;
    document.head.appendChild(st);
    root = document.createElement("div");
    root.id = "yws-root";
    stage = document.createElement("div");
    stage.className = "yws-stage";
    root.appendChild(stage);
    document.body.appendChild(root);
    place();
    window.addEventListener("resize", place);
  }
  const av = (c) => c.avatar ? `<span class="yws-av"><img alt="" src="${esc(c.avatar)}"></span>` : `<span class="yws-av" aria-hidden="true">${esc(Array.from(c.name || "T").slice(-1)[0])}</span>`;

  /** 打開卡片：{ charId, convId?, by:'ta'|'user', want?:[範圍], line?:TA 說的話 } */
  function open(o) {
    if (!o || !o.charId) return false;
    if (cur) { if (o.by === "user") toast("先處理完現在這張卡"); return false; }
    build();
    root.toggleAttribute("data-dark", dark());
    const el = document.createElement("div");
    el.className = "yws-sheet";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    stage.appendChild(el);
    cur = { o, el, data: null, pick: new Set(o.want || []), busy: false, peek: "" };
    loadChars().then(() => paint());
    gather(o.charId).then((d) => {
      if (!cur || cur.o !== o) return;
      cur.data = d;
      for (const k of [...cur.pick]) if (!d[k] || !d[k].ok) cur.pick.delete(k);
      paint();
    });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey, true);
    return true;
  }
  function paint() {
    if (!cur) return;
    const { o, el, data } = cur, c = who(o.charId), ta = o.by === "ta";
    el.setAttribute("aria-label", ta ? c.name + " 想看你的手機" : "把手機給 " + c.name + " 看");
    const rows = SCOPES.map((s) => {
      const d = data && data[s.k], on = cur.pick.has(s.k), dis = !d || !d.ok;
      return `<div class="yws-opt${dis ? " off" : ""}"><label><input type="checkbox" data-k="${s.k}"${on ? " checked" : ""}${dis ? " disabled" : ""}>` +
        `<span class="yws-ck" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>` +
        `<span class="yws-ot"><b>${esc(s.n)}</b><small>${esc(d ? d.sum : "正在整理…")}</small></span></label>` +
        (d && d.ok ? `<button type="button" class="yws-see" data-a="see" data-k="${s.k}" aria-expanded="${cur.peek === s.k}">${cur.peek === s.k ? "收起" : "看內容"}</button>` : "") +
        (cur.peek === s.k && d && d.ok ? `<pre class="yws-pre">${esc(d.view)}</pre>` : "") + `</div>`;
    }).join("");
    const n = cur.pick.size, sc = el.querySelector(".yws-panel"), top = sc ? sc.scrollTop : 0;
    el.innerHTML = `<div class="yws-scrim" data-a="scrim"></div><div class="yws-panel"><div class="yws-grab" aria-hidden="true"></div>` +
      `<div class="yws-head">${av(c)}<div><small>${ta ? esc(c.name) + " 想看你的手機" : "把手機給 " + esc(c.name) + " 看"}</small>` +
      `<b>${ta ? (o.line ? "「" + esc(o.line) + "」" : "可以給我看看你的手機嗎？") : "要給 TA 看哪些？"}</b></div></div>` +
      `<p class="yws-note">只會給 TA 看餘溫裡這支手機的內容，不會讀你真的手機。勾選要給 TA 看的範圍，沒勾的 TA 看不到${ta ? "；不想給也沒關係" : ""}。</p>` +
      `<div class="yws-opts">${rows}</div>` +
      `<div class="yws-act"><button type="button" class="yws-b ghost" data-a="no"${cur.busy ? " disabled" : ""}>${ta ? "拒絕" : "先不要"}</button>` +
      `<button type="button" class="yws-b p" data-a="yes"${!n || cur.busy || !data ? " disabled" : ""}>${cur.busy ? "送出中…" : n ? "給 TA 看（" + n + " 項）" : "給 TA 看"}</button></div>` +
      `<p class="yws-foot">TA 會看到你勾選的摘要，然後照自己的個性反應；聊天裡會留一行小字。</p></div>`;
    if (top) el.querySelector(".yws-panel").scrollTop = top;
  }
  function onChange(e) {
    const b = e.target.closest("input[data-k]");
    if (!b || !cur) return;
    if (b.checked) cur.pick.add(b.getAttribute("data-k")); else cur.pick.delete(b.getAttribute("data-k"));
    paint();
    const f = cur.el.querySelector('input[data-k="' + b.getAttribute("data-k") + '"]');
    if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ }
  }
  function onClick(e) {
    const b = e.target.closest("[data-a]");
    if (!b || !cur || cur.busy) return;
    const a = b.getAttribute("data-a");
    if (a === "see") { const k = b.getAttribute("data-k"); cur.peek = cur.peek === k ? "" : k; paint(); return; }
    if (a === "scrim") { if (cur.o.by === "user") close(); return; }   // TA 開口要的：一定要選一個，不會點旁邊就默默消失
    if (a === "no") { if (cur.o.by === "user") { close(); return; } decide(null); return; }
    if (a === "yes") { if (!cur.pick.size || !cur.data) return; decide(SCOPES.map((s) => s.k).filter((k) => cur.pick.has(k))); }
  }
  function onKey(e) { if (e.key === "Escape" && cur && cur.o.by === "user" && !cur.busy) { e.stopPropagation(); close(); } }
  function decide(picked) {
    const c0 = cur;
    c0.busy = true; paint();
    send(c0.o, picked, c0.data).then(() => {
      toast(picked ? "已經給 " + who(c0.o.charId).name + " 看了" : "你沒有給 " + who(c0.o.charId).name + " 看");
      close();
    }, (err) => {
      if (cur !== c0) return;
      c0.busy = false; paint();
      toast((err && err.message) || "沒有送出去，再試一次");
    });
  }
  function close() {
    if (!cur) return;
    const el = cur.el;
    cur = null;
    document.removeEventListener("keydown", onKey, true);
    el.classList.remove("on");
    setTimeout(() => el.remove(), reduced() ? 0 : 280);
  }

  /* ---------- 啟動 ---------- */
  let started = false;
  function start() {
    const O = OS();
    if (started) return;
    if (!O || !document.body) { setTimeout(start, 400); return; }
    started = true;
    O.subscribe((ev) => {
      if (!ev || ev.type !== "message" || !ev.message) return;
      const m = ev.message;
      if (m.createdAt && Date.now() - Number(m.createdAt) > 120000) return;   // 舊訊息不重跑
      try { handleMessage(m); } catch (e) { console.warn("[snoop]", e); }
    });
  }

  const CSS = `
#yws-root{--panel:#FFFFFF;--ink:#27313D;--sub:#5D6B7B;--dim:#798797;--acc:#557DA6;--btn:#AFC6DD;--btn-ink:#1F3650;--line:rgba(60,84,110,.14);--soft:rgba(84,110,140,.07);--pink:#C4607C;
  position:fixed;z-index:10035;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#yws-root[data-dark]{--panel:#141C36;--ink:#EAF1FF;--sub:#AEBCDC;--dim:#8C9BC2;--acc:#9FCAFF;--btn:#8FB8FF;--btn-ink:#07102B;--line:rgba(190,215,255,.16);--soft:rgba(255,255,255,.06);--pink:#F0A9BC}
.yws-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.yws-stage>*{pointer-events:auto}
:where(#yws-root button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#yws-root :focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.yws-sheet{position:absolute;inset:0;display:flex;align-items:flex-end}
.yws-scrim{position:absolute;inset:0;background:rgba(8,12,24,.5);opacity:0;transition:opacity .24s}
.yws-sheet.on .yws-scrim{opacity:1}
.yws-panel{position:relative;width:100%;max-height:90%;overflow-y:auto;overscroll-behavior:contain;padding:8px 18px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:28px 28px 0 0;background:var(--panel);box-shadow:0 -20px 50px -20px rgba(0,0,0,.5),inset 0 1px 0 var(--line);transform:translateY(100%);transition:transform .32s cubic-bezier(.2,.9,.3,1)}
.yws-sheet.on .yws-panel{transform:none}
.yws-grab{width:38px;height:5px;margin:0 auto 12px;border-radius:3px;background:var(--line)}
.yws-head{display:flex;align-items:center;gap:12px}
.yws-head>div{flex:1;min-width:0}
.yws-head small{display:block;font-size:12.5px;font-weight:700;color:var(--pink)}
.yws-head b{display:block;font-size:17px;line-height:1.45;font-weight:800}
.yws-av{width:48px;height:48px;flex:none;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);font-size:19px;font-weight:800;color:var(--sub)}
.yws-av img{width:100%;height:100%;object-fit:cover}
.yws-note{margin:12px 2px 10px;font-size:12.5px;line-height:1.6;color:var(--sub)}
.yws-opts{border-radius:18px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.yws-opt{position:relative;display:flex;flex-wrap:wrap;align-items:center;padding:4px 10px 4px 4px}
.yws-opt+.yws-opt{box-shadow:inset 0 1px 0 var(--line)}
.yws-opt label{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:56px;padding:6px 6px 6px 10px;cursor:pointer}
.yws-opt.off label{cursor:default;opacity:.55}
.yws-opt input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.yws-ck{width:24px;height:24px;flex:none;border-radius:8px;display:grid;place-items:center;box-shadow:inset 0 0 0 1.5px var(--dim);transition:background .15s}
.yws-ck svg{width:15px;height:15px;fill:none;stroke:var(--btn-ink);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;opacity:0}
.yws-opt input:checked+.yws-ck{background:var(--btn);box-shadow:none}
.yws-opt input:checked+.yws-ck svg{opacity:1}
.yws-opt input:focus-visible+.yws-ck{outline:2px solid var(--acc);outline-offset:2px}
.yws-ot{flex:1;min-width:0}
.yws-ot b{display:block;font-size:14.5px;font-weight:750}
.yws-ot small{display:block;font-size:12px;line-height:1.45;color:var(--sub)}
.yws-see{flex:none;min-height:44px;padding:0 10px;border-radius:12px;font-size:12.5px;font-weight:700;color:var(--acc)}
.yws-pre{flex-basis:100%;margin:0 6px 10px 44px;padding:10px 12px;border-radius:12px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);white-space:pre-wrap;word-break:break-word;font-family:inherit;font-size:12.5px;line-height:1.6;font-weight:500;color:var(--sub);max-height:180px;overflow-y:auto}
.yws-act{display:flex;gap:10px;margin-top:16px}
.yws-b{flex:1;min-height:50px;border-radius:25px;font-size:15px;font-weight:800}
.yws-b.ghost{background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.yws-b.p{flex:1.4;background:var(--btn);color:var(--btn-ink)}
.yws-b:disabled{opacity:.45;cursor:default}
.yws-foot{margin:10px 4px 0;font-size:11.5px;line-height:1.6;color:var(--dim);text-align:center}
@media (prefers-reduced-motion:reduce){.yws-panel,.yws-scrim{transition:none}}
`;

  window.YWSnoop = Object.freeze({
    note, open, handleMessage, allowAsk, setAllowAsk,
    get busy() { return !!cur; },
    get log() { return S.log.slice(); },
    get noteCalls() { return noteCalls; },
    scopes: SCOPES.map((s) => ({ k: s.k, n: s.n })),
    /** 測試用：整理目前會給 TA 看的內容（不送出） */
    preview: (charId) => loadChars().then(() => gather(charId)),
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();

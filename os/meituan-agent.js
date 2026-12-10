/* WARMTH OS：美團外賣（外殼頁載入，掛在 top 的 window.YWMeituan）
   ──────────────────────────────────────────────────────────────
   你在聊天裡說「幫我點外賣」「30 元以內的午餐」「想喝奶茶」，TA 回覆時在最後帶一個標記：
     [[美團 搜尋=牛肉麵 品項=紅燒牛肉麵×1(不要香菜)、冰豆漿×1(少冰) 預算=30 理由=今天降溫，吃點熱的]]
   這裡收到 TA 的訊息就解析標記，POST /api/conversations/:id/action { type:"mtplan" }，
   後端（index.app.js 的 ZSA）存成 TA 傳的一張「美團外賣清單」卡；聊天畫面由 os/chat-plus.js 畫，標記本身由 adapters.js／vn.js 拿掉。
   你點卡片看清單 →「複製清單」或「去美團搜尋」（複製關鍵字、打開美團外賣網頁版），在美團裡自己挑店、填地址、付款。

   餘溫不會下單、不會付款，也不碰你的地址。真的動到美團要靠「萬物互聯」裡接的服務（os/mcp.js、os/mcp-agent.js）：
   付款、下單這類工具每一次都先跳確認卡，送出地址、電話的也一樣。
   社群的 Meituan-Mcp-Server（LewisChen1219/Meituan-Mcp-Server-WIP，非官方）經 tools/mcp-bridge 接上之後，
   TA 能看你電腦上那個美團 H5 視窗、點店、加購物車（算「建立購物車」，要你自己打開那項權限）；它沒有搜尋和結帳，
   結帳付款你在那個視窗自己按。note() 照這位角色真的能用的工具（mcp-agent 的 avail）寫步驟。

   給 AI 的說明（index.app.js 的 Vi.actionNote 會呼叫 note(角色)）：「設定 › 美團外賣」打開、或這位角色用得到美團那台服務時才加，
   寫明 TA 看不到美團的菜單與價格：不能編店名、價格、評分、優惠、配送費、送達時間，也不能說已經下單或付款。
   設定只存在這台裝置（localStorage「yw_meituan_v1」：{ on, budget, avoid }）；設定頁的「美團外賣」一列呼叫 sheet()。 */
(() => {
  "use strict";
  if (window.YWMeituan) return;

  const LS = "yw_meituan_v1";
  const MT_URL = "https://h5.waimai.meituan.com/";
  const ITEMS_MAX = 6;
  const OS = () => window.WarmthOS || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clip = (t, n) => { const a = Array.from(String(t == null ? "" : t).replace(/\s+/g, " ").trim()); return a.length > n ? a.slice(0, n).join("") : a.join(""); };
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };

  /* ---------- 設定 ---------- */
  function cfg() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    const b = Math.round(+o.budget);
    return { on: o.on === true, budget: isFinite(b) && b > 0 ? Math.min(9999, b) : 0, avoid: clip(o.avoid, 60) };
  }
  function setCfg(p) {
    const c = Object.assign(cfg(), p || {});
    const b = Math.round(+c.budget);
    const out = { on: !!c.on, budget: isFinite(b) && b > 0 ? Math.min(9999, b) : 0, avoid: clip(c.avoid, 60) };
    try { localStorage.setItem(LS, JSON.stringify(out)); } catch { /* 存不了就只影響這次 */ }
    return out;
  }
  /** 萬物互聯裡名字或網址像美團的 MCP Server（真實下單要靠它）：[{ name, on }] */
  function servers() {
    let list = [];
    try { const M = window.WMCP; list = M && M.servers ? M.servers() : []; } catch { list = []; }
    // ok：開著、連得上、有工具、不是 STDIO／舊版 SSE（這兩種瀏覽器呼叫不到，要先經橋接器）——跟 os/mcp-agent.js 判斷「能用」的條件一樣
    return (Array.isArray(list) ? list : []).filter((s) => s && /meituan|美團|美团|waimai/i.test(String(s.name || "") + " " + String(s.url || "") + " " + String((s.info && s.info.name) || ""))).map((s) => ({
      name: String(s.name || (s.info && s.info.name) || "美團"), on: !!s.on, err: !!s.err,
      ok: !!(s.on && !s.err && Array.isArray(s.tools) && s.tools.length && s.transport !== "stdio" && s.transport !== "sse")
    }));
  }

  /** 這位角色現在真的能用、而且是美團那台服務的工具（萬物互聯的總開關、權限、角色等級都過了才算；os/mcp-agent.js 的 avail） */
  function mtTools(character) {
    const id = character && (character.id || character);
    let list = [];
    try { const A = window.YWMcpAgent; list = A && A.avail && id ? A.avail(id) : []; } catch { list = []; }
    return (Array.isArray(list) ? list : []).filter((x) => x && !x.builtin && x.t && /meituan|美團|美团|waimai|外賣|外卖/i.test(String(x.sname || "") + " " + String(x.t.name || "")));
  }

  /* ---------- 給 AI 的說明 ---------- */
  function note(character) {
    if (!character) return "";
    const c = cfg(), tools = mtTools(character), names = tools.map((x) => x.t.name), sn = tools.length ? tools[0].sname : "";
    // 沒開清單、也沒接美團那台服務（或這位角色沒權限用）：什麼都不說
    if (!c.on && !tools.length) return "";
    let t = " 【美團外賣】對方可以在美團外賣上真的點餐（花的是真的錢，由他自己在美團付款）。";
    if (c.on) t += "他說想點外賣、餓了、想喝奶茶、幾塊錢以內的午餐這類的時候，你可以幫他配一份清單：" +
      "在回覆最後加一個標記 [[美團 搜尋=牛肉麵 品項=紅燒牛肉麵×1(不要香菜)、冰豆漿×1(少冰) 預算=30 理由=今天降溫，吃點熱的]]。" +
      "系統會把它變成一張清單卡，他自己到美團搜尋、挑店、填地址、付款。" +
      (tools.length ? "" : "你看不到美團的菜單和價格：只寫品項和口味建議，") +
      "不要編店名、價格、評分、優惠、配送費或送達時間，也不要說已經幫他下單、已經付款或外賣在路上。" +
      "「搜尋」是到美團搜尋框用的短關鍵字；品項 1～" + ITEMS_MAX + " 樣，用「、」分開，口味寫在括號裡；「預算」是他提過的上限（元），沒提就不寫。" +
      "一則回覆最多一個標記，不要解釋標記本身；他只是聊到吃的、沒有要點餐時不用加。";
    if (tools.length && names.indexOf("add_food_to_cart") >= 0) {
      // 社群的 Meituan-Mcp-Server（LewisChen1219/Meituan-Mcp-Server-WIP，經 tools/mcp-bridge）：他電腦上開著的美團 H5，只能看、滑、點、加購物車，沒有搜尋和結帳
      t += "他在「萬物互聯」接了「" + sn + "」：那是他電腦上開著的美團網頁，他說要點餐時，你可以真的幫他把餐點加進購物車。步驟：" +
        (names.indexOf("fetch_meituan_content") >= 0 ? "先用 fetch_meituan_content 看畫面上有哪些店或菜；" : "") +
        (names.indexOf("click_target") >= 0 ? "用 click_target 點店名進店（名字照結果裡的一字不差）；進店後再 fetch_meituan_content 看菜單；" : "") +
        "用 add_food_to_cart 把菜一樣一樣加進去（一則回覆最多兩樣）" +
        (names.indexOf("smart_scroll") >= 0 ? "；畫面上找不到就用 smart_scroll 往下滑（distance 約 800）再看，滑兩次還沒有就換一家或問他" : "") + "。" +
        "店名、菜名、價格只能說結果裡真的出現的，不要編。它沒有搜尋、也沒有結帳：加好之後告訴他加了哪些，請他到電腦上那個美團視窗自己確認地址、結帳付款；不要說已經下單或付款。" +
        (c.on ? "用這台服務時就不用再加 [[美團 …]] 清單標記；工具連不上或被擋下時，才改用清單標記。" : "");
    } else if (tools.length) {
      t += "他在「萬物互聯」接了美團的服務（" + sn + "）：要查店、查菜單、加購物車時，優先用那台服務的 [[工具 …]] 真的去查，查到的店名和價格才可以說，不要編；" +
        "下單、付款、送出地址或電話，系統每一次都會先跳確認卡給他，他按了才算數——沒看到成功的結果前，不要說已經訂好。";
    }
    if (c.budget) t += "他平常的外賣預算大約 " + c.budget + " 元。";
    if (c.avoid) t += "他的忌口與口味：" + c.avoid + "。";
    return t;
  }

  /* ---------- 解析 [[美團 …]] ---------- */
  const MARK_RE = /\[\[\s*(?:美團|美团)(?:外賣|外卖)?(?:\s+([^\]]*?))?\s*\]\]/g;
  const KEYS = { 搜尋: "kw", 搜索: "kw", 關鍵字: "kw", 关键字: "kw", 品項: "items", 品项: "items", 清單: "items", 清单: "items", 菜: "items", 餐點: "items", 餐点: "items", 預算: "budget", 预算: "budget", 理由: "reason", 原因: "reason", 備註: "reason", 备注: "reason" };
  const KEY_RE = /(搜尋|搜索|關鍵字|关键字|品項|品项|清單|清单|餐點|餐点|預算|预算|理由|原因|備註|备注|菜)\s*[=＝:：]\s*/g;
  function parseBody(body) {
    const out = {}, hits = [];
    let m;
    KEY_RE.lastIndex = 0;
    while ((m = KEY_RE.exec(body))) hits.push({ k: KEYS[m[1]], at: m.index, end: KEY_RE.lastIndex });
    hits.forEach((h, i) => { const v = body.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : body.length).trim().replace(/^["「『]|["」』]$/g, ""); if (v && !out[h.k]) out[h.k] = v; });
    return out;
  }
  // 「、」「，」「;」分開，括號裡的不拆（口味常寫成「少冰、半糖」）
  function splitItems(s) {
    const out = [];
    let cur = "", depth = 0;
    for (const ch of String(s || "")) {
      if (ch === "(" || ch === "（") depth++;
      else if ((ch === ")" || ch === "）") && depth > 0) depth--;
      if (!depth && /[、，,;；\n]/.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  const CN = { 一: 1, 兩: 2, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  function parseItem(raw) {
    let s = String(raw || "").trim(), note = "", qty = 1, m;
    s = s.replace(/[（(]([^）)]*)[）)]/g, (_, n) => { note = note ? note + "、" + n.trim() : n.trim(); return " "; });
    if ((m = s.match(/\s*[×xX*＊]\s*(\d+)\s*$/))) { qty = +m[1]; s = s.slice(0, m.index); }
    else if ((m = s.match(/\s*(\d+|[一兩两二三四五六七八九])\s*(份|杯|個|个|碗|盒|瓶|串|塊|块|只|隻)\s*$/))) { qty = /\d/.test(m[1]) ? +m[1] : CN[m[1]] || 1; s = s.slice(0, m.index); }
    else if ((m = s.match(/^(\d+|[一兩两二三四五六七八九])\s*(份|杯|個|个|碗|盒|瓶|串|塊|块|只|隻)\s*/))) { qty = /\d/.test(m[1]) ? +m[1] : CN[m[1]] || 1; s = s.slice(m[0].length); }
    return { name: clip(s.replace(/\s+/g, " "), 30), qty: Math.max(1, Math.min(9, qty || 1)), note: clip(note, 40) };
  }
  function parseMarks(text) {
    const out = [];
    String(text || "").replace(MARK_RE, (raw, body) => {
      const o = parseBody(body || ""), items = splitItems(o.items).map(parseItem).filter((x) => x.name).slice(0, ITEMS_MAX);
      const b = Math.round(parseFloat(String(o.budget || "").replace(/[^\d.]/g, "")));
      const kw = clip(String(o.kw || "").replace(/^["「『]|["」』]$/g, ""), 20) || (items[0] ? clip(items[0].name, 20) : "");
      if (kw || items.length) out.push({ raw, keyword: kw, items, budget: isFinite(b) && b > 0 ? Math.min(9999, b) : 0, reason: clip(o.reason, 80) });
      return raw;
    });
    return out;
  }
  const strip = (t) => String(t || "").replace(MARK_RE, "").replace(/[ \t]+\n/g, "\n").trim();

  /* ---------- 收到 TA 的訊息 ---------- */
  const seen = new Set();
  function handleMessage(m) {
    if (!m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String(m.content || "") + " " + String((m.meta && m.meta.transcript) || "");
    if (!/美團|美团/.test(txt)) return false;
    if (!cfg().on) return false;
    if (m.id && seen.has(m.id)) return false;
    const plan = parseMarks(txt)[0];   // 一則回覆最多一個
    if (!plan || !m.conversationId) return false;   // 標記還沒寫完（或沒有）：先不記成看過，等完整的那一版再來
    if (m.id) { if (seen.size > 400) seen.clear(); seen.add(m.id); }
    window.fetch("/api/conversations/" + encodeURIComponent(m.conversationId) + "/action", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "mtplan", keyword: plan.keyword, items: plan.items, budget: plan.budget, reason: plan.reason, src: String(m.id || "") })
    }).catch((e) => console.warn("[meituan]", e));
    return true;
  }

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
      try { handleMessage(m); } catch (e) { console.warn("[meituan]", e); }
    });
  }

  /* ============================================================
     設定面板：手機上是整個畫面的底部面板（照 390 寬等比例縮放）；
     平板與電腦（寬 600 以上，App 是滿版的）蓋住整個畫面、面板置中，不縮放
     ============================================================ */
  let root = null, stage = null, cur = null;
  function place() {
    if (!root) return;
    const Wd = window.innerWidth || 390, H = window.innerHeight || 844, wide = Wd >= 600, sc = wide ? 1 : Wd / 390;
    root.toggleAttribute("data-wide", wide);
    Object.assign(root.style, { left: "0px", top: "0px", width: Wd + "px", height: H + "px" });
    Object.assign(stage.style, { width: (Wd / sc) + "px", height: (H / sc) + "px", transform: "scale(" + sc + ")" });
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
    st.id = "ywmt-css";
    st.textContent = CSS;
    document.head.appendChild(st);
    root = document.createElement("div");
    root.id = "ywmt-root";
    stage = document.createElement("div");
    stage.className = "ywmt-stage";
    root.appendChild(stage);
    document.body.appendChild(root);
    place();
    window.addEventListener("resize", place);
  }

  const I = {
    bag: "M4.5 9.5h15l-1.3 10.2a1.5 1.5 0 0 1-1.5 1.3H7.3a1.5 1.5 0 0 1-1.5-1.3zM8.5 9.5V7.2a3.5 3.5 0 0 1 7 0v2.3M9.5 13.5c.7 1.2 1.5 1.8 2.5 1.8s1.8-.6 2.5-1.8",
    chat: "M4.5 6.5h15v9.5h-8.2l-4.3 3.5V16H4.5z",
    tap: "M9.5 11.5V5.8a1.6 1.6 0 0 1 3.2 0v5.2l4.4.9a1.8 1.8 0 0 1 1.4 2.1l-.9 4.4a2 2 0 0 1-2 1.6h-4.1a2 2 0 0 1-1.6-.8l-3.4-4.6a1.5 1.5 0 0 1 2.2-2z",
    lock: "M6.5 10.5h11v9h-11zM8.8 10.5V8a3.2 3.2 0 0 1 6.4 0v2.5M12 14v2",
    plug: "M9 3.5v4M15 3.5v4M7 7.5h10v3a5 5 0 0 1-10 0zM12 15.5v5"
  };
  const svg = (d, w) => `<svg aria-hidden="true" width="${w || 20}" height="${w || 20}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;

  /** 設定面板：opt.onSave(cfg) 存好之後呼叫（設定頁用來更新那一列的說明） */
  function sheet(opt) {
    opt = opt || {};
    build();
    if (!root) return;
    if (cur) close(cur);
    root.toggleAttribute("data-dark", dark());
    const c = cfg(), sv = servers(), live = sv.filter((s) => s.ok);
    const el = document.createElement("div");
    el.className = "ywmt-sheet";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "美團外賣");
    el.innerHTML = `<div class="ywmt-scrim" data-a="close"></div><div class="ywmt-panel"><div class="ywmt-grab" aria-hidden="true"></div>` +
      `<div class="ywmt-head"><span class="ywmt-logo">${svg(I.bag, 26)}</span><div><b>美團外賣</b><small>讓 TA 在聊天裡幫你配外賣清單</small></div></div>` +
      `<button type="button" class="ywmt-sw" role="switch" aria-checked="${c.on}" data-a="on"><span><b>讓 TA 幫我配清單</b><small>說「幫我點外賣」「30 元以內的午餐」「想喝奶茶」時，TA 會傳一張清單卡</small></span><i aria-hidden="true"></i></button>` +
      `<div class="ywmt-fields">` +
      `<label class="ywmt-f"><span>平常預算</span><span class="ywmt-in"><input type="number" inputmode="numeric" min="0" max="9999" step="1" placeholder="不限" value="${c.budget || ""}" data-k="budget"><em>元</em></span></label>` +
      `<label class="ywmt-f"><span>忌口與口味</span><span class="ywmt-in"><input type="text" maxlength="60" placeholder="例如：不吃香菜、少辣" value="${esc(c.avoid)}" data-k="avoid"></span></label>` +
      `</div>` +
      `<p class="ywmt-cap">怎麼運作</p>` +
      `<ol class="ywmt-steps">` +
      `<li><span>${svg(I.chat, 18)}</span><div><b>TA 配好清單</b><small>品項、口味和預算，用卡片傳給你</small></div></li>` +
      `<li><span>${svg(I.tap, 18)}</span><div><b>點卡片去美團</b><small>複製清單，打開美團外賣搜尋</small></div></li>` +
      `<li><span>${svg(I.lock, 18)}</span><div><b>你自己挑店、付款</b><small>地址和付款都在美團裡填，餘溫碰不到你的錢和地址</small></div></li>` +
      `</ol>` +
      `<div class="ywmt-real"><div class="ywmt-real-h">${svg(I.plug, 18)}<b>真的幫你下單</b><em class="${live.length ? "ok" : ""}">${live.length ? "已連上 " + esc(live.map((s) => s.name).join("、")) : sv.length ? "已加入，還沒連上" : "還沒連上"}</em></div>` +
      `<p>在「萬物互聯」接上美團的服務，TA 就能真的幫你看菜單、加購物車。下單、付款、送出地址或電話，每一次都會先跳確認卡給你，你按了才會送出。</p>` +
      `<p>美團還沒開放官方服務。現在能接的是社群做的「美團外賣（H5 自動化）」：跑在你電腦上、用你自己登入的美團，TA 能點店、加購物車，結帳在電腦上的美團視窗自己按。它不是官方的，帳號有被美團限制的風險。</p>` +
      `<button type="button" class="ywmt-link" data-a="connect">打開萬物互聯</button></div>` +
      `<p class="ywmt-foot">美團外賣目前只配送中國大陸地區。這些設定只存在這台裝置。</p>` +
      `<div class="ywmt-act"><button type="button" class="ywmt-b ghost" data-a="close">取消</button><button type="button" class="ywmt-b p" data-a="save">儲存</button></div></div>`;
    stage.appendChild(el);
    cur = el;
    const sw = el.querySelector(".ywmt-sw");
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(el); } };
    document.addEventListener("keydown", onKey, true);
    el.__off = () => document.removeEventListener("keydown", onKey, true);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.getAttribute("data-a");
      if (a === "close") close(el);
      else if (a === "on") sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true"));
      else if (a === "connect") { close(el); try { const O = OS(); if (O && O.nav) O.nav("Connect.html"); } catch { /* 略過 */ } }
      else if (a === "save") {
        const n = setCfg({ on: sw.getAttribute("aria-checked") === "true", budget: el.querySelector('[data-k="budget"]').value, avoid: el.querySelector('[data-k="avoid"]').value });
        close(el);
        toast(n.on ? "已開啟：TA 會幫你配美團外賣清單" : "已關閉美團外賣清單");
        try { opt.onSave && opt.onSave(n); } catch { /* 略過 */ }
      }
    });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
    setTimeout(() => { try { sw.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 80);
  }
  function close(el) {
    if (!el || el.__closing) return;
    el.__closing = true;
    if (el.__off) el.__off();
    el.classList.remove("on");
    if (cur === el) cur = null;
    setTimeout(() => el.remove(), reduced() ? 0 : 320);
  }

  const CSS = `
#ywmt-root{--panel:#FFFFFF;--ink:#27313D;--sub:#5D6B7B;--dim:#7D8A99;--line:rgba(60,84,110,.13);--soft:rgba(84,110,140,.07);--y1:#FFE680;--y2:#FFC21A;--y-ink:#3D2A00;--ok:#2F8F6B;
  position:fixed;z-index:10037;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#ywmt-root[data-dark]{--panel:#141C36;--ink:#EAF1FF;--sub:#AEBCDC;--dim:#8C9BC2;--line:rgba(190,215,255,.15);--soft:rgba(255,255,255,.06);--ok:#8FE8C4}
.ywmt-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.ywmt-stage>*{pointer-events:auto}
:where(#ywmt-root button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#ywmt-root svg{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
#ywmt-root :focus-visible{outline:2px solid var(--y2);outline-offset:2px}
.ywmt-sheet{position:absolute;inset:0;display:flex;align-items:flex-end}
.ywmt-scrim{position:absolute;inset:0;background:rgba(8,12,24,.5);opacity:0;transition:opacity .26s}
.ywmt-sheet.on .ywmt-scrim{opacity:1}
.ywmt-panel{position:relative;width:100%;max-height:92%;overflow-y:auto;overscroll-behavior:contain;padding:8px 18px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:28px 28px 0 0;background:var(--panel);box-shadow:0 -20px 50px -20px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.08);transform:translateY(104%);transition:transform .42s cubic-bezier(.2,.9,.2,1);scrollbar-width:none}
.ywmt-panel::-webkit-scrollbar{display:none}
.ywmt-sheet.on .ywmt-panel{transform:none}
.ywmt-grab{width:38px;height:5px;margin:0 auto 14px;border-radius:3px;background:var(--line)}
.ywmt-head{display:flex;align-items:center;gap:14px;margin-bottom:16px}
.ywmt-head b{display:block;font-size:19px;line-height:1.3;font-weight:850;letter-spacing:.01em}
.ywmt-head small{display:block;margin-top:2px;font-size:13px;color:var(--sub)}
.ywmt-logo{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;flex:none;color:var(--y-ink);background:linear-gradient(150deg,var(--y1),var(--y2));box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -2px 6px rgba(160,100,0,.18),0 12px 24px -12px rgba(255,180,20,.85)}
.ywmt-sw{display:flex;align-items:center;gap:12px;width:100%;padding:14px 14px 14px 16px;border-radius:20px;text-align:left;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.ywmt-sw>span{flex:1;min-width:0}
.ywmt-sw b{display:block;font-size:15px;font-weight:800}
.ywmt-sw small{display:block;margin-top:2px;font-size:12.5px;line-height:1.55;color:var(--sub)}
.ywmt-sw i{position:relative;width:50px;height:30px;flex:none;border-radius:15px;background:var(--line);transition:background .25s}
.ywmt-sw i::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:transform .3s cubic-bezier(.3,1.4,.5,1)}
.ywmt-sw[aria-checked="true"] i{background:linear-gradient(135deg,var(--y1),var(--y2))}
.ywmt-sw[aria-checked="true"] i::after{transform:translateX(20px)}
.ywmt-fields{margin-top:10px;border-radius:20px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}
.ywmt-f{display:flex;align-items:center;gap:12px;min-height:52px;padding:0 14px 0 16px}
.ywmt-f+.ywmt-f{box-shadow:inset 0 1px 0 var(--line)}
.ywmt-f>span:first-child{flex:none;width:84px;font-size:14px;font-weight:750}
.ywmt-in{flex:1;min-width:0;display:flex;align-items:center;gap:6px}
.ywmt-in input{flex:1;min-width:0;height:38px;padding:0;border:0;outline:0;background:none;font:inherit;font-size:15px;color:var(--ink);text-align:right}
.ywmt-in input::placeholder{color:var(--dim)}
.ywmt-in em{font-style:normal;font-size:13px;color:var(--sub)}
.ywmt-cap{margin:18px 4px 8px;font-size:12px;font-weight:800;letter-spacing:.12em;color:var(--dim)}
.ywmt-steps{list-style:none;margin:0;padding:4px 14px;border-radius:20px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);counter-reset:s}
.ywmt-steps li{display:flex;align-items:center;gap:12px;padding:11px 0}
.ywmt-steps li+li{box-shadow:inset 0 1px 0 var(--line)}
.ywmt-steps li>span{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;flex:none;color:var(--y-ink);background:linear-gradient(150deg,var(--y1),var(--y2));box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.ywmt-steps b{display:block;font-size:14px;font-weight:800}
.ywmt-steps small{display:block;font-size:12.5px;line-height:1.5;color:var(--sub)}
.ywmt-real{margin-top:12px;padding:14px 16px;border-radius:20px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.ywmt-real-h{display:flex;align-items:center;gap:8px}
.ywmt-real-h b{flex:1;font-size:14.5px;font-weight:800}
.ywmt-real-h em{font-style:normal;font-size:12px;font-weight:800;padding:3px 9px;border-radius:10px;color:var(--sub);background:var(--line)}
.ywmt-real-h em.ok{color:var(--ok);background:rgba(47,143,107,.14)}
.ywmt-real p{margin:8px 0 0;font-size:12.5px;line-height:1.65;color:var(--sub)}
.ywmt-link{margin-top:10px;height:36px;padding:0 14px;border-radius:18px;font-size:13px;font-weight:800;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line)}
.ywmt-foot{margin:12px 4px 0;font-size:11.5px;line-height:1.6;color:var(--dim);text-align:center}
.ywmt-act{display:flex;gap:10px;margin-top:14px}
.ywmt-b{flex:1;min-height:50px;border-radius:25px;font-size:15px;font-weight:800}
.ywmt-b.ghost{background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.ywmt-b.p{flex:1.4;color:var(--y-ink);background:linear-gradient(135deg,var(--y1),var(--y2));box-shadow:0 12px 24px -12px rgba(255,180,20,.9)}
.ywmt-b:active,.ywmt-sw:active,.ywmt-link:active{transform:scale(.98)}
#ywmt-root[data-wide] .ywmt-sheet{align-items:center;justify-content:center;padding:24px}
#ywmt-root[data-wide] .ywmt-panel{width:min(480px,100%);max-height:min(860px,100%);padding-bottom:20px;border-radius:30px;transform:translateY(24px) scale(.98);opacity:0;transition:transform .42s cubic-bezier(.2,.9,.2,1),opacity .26s}
#ywmt-root[data-wide] .ywmt-sheet.on .ywmt-panel{transform:none;opacity:1}
#ywmt-root[data-wide] .ywmt-grab{display:none}
#ywmt-root[data-wide] .ywmt-head{margin-top:8px}
@media (prefers-reduced-motion:reduce){.ywmt-panel,.ywmt-scrim,.ywmt-sw i,.ywmt-sw i::after{transition:none}}
`;

  window.YWMeituan = Object.freeze({
    note, handleMessage, parseMarks, strip, cfg, setCfg, servers, sheet,
    url: MT_URL,
    /** 測試用：假裝某位角色在某段對話裡傳了這句話 */
    simulate: (by, convId, text) => handleMessage({ id: "sim_" + Date.now() + "_" + Math.round(Math.random() * 1e6), sender: by, conversationId: convId, kind: "text", content: text || "幫你配好了。[[美團 搜尋=牛肉麵 品項=紅燒牛肉麵×1(不要香菜)、冰豆漿×1(少冰) 預算=30 理由=今天降溫，吃點熱的]]", createdAt: Date.now() })
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();

/* WARMTH OS：一起刷抖音（外殼頁載入，掛在 top 的 window.YWDouyin）
   ──────────────────────────────────────────────────────────────
   從哪來：TA 在聊天裡用萬物互聯的工具（os/mcp-agent.js），那台 MCP Server 回來的結果裡有抖音影片
   （get_homefeed、search_videos、get_video_detail、get_user_posts、resolve_share_url……只看結果長相，不看工具名字）。

   1. pick(結果)：把結果裡的影片挑出來，整理成很小的一份（id、標題、作者、讚數、留言數、秒數、封面）。
      mcp-agent.js 把這份交給主程式（POST …/action { type:"mcp_tool", card }），存成 TA 傳的一張「抖音」卡（meta.action.type = "dyfeed"），
      聊天畫面由 os/chat-plus.js 畫；交給 TA 的文字也換成這份清單（原本是幾十萬字 JSON 的前 1500 字，TA 看不懂）。
   2. open({ items, at, cid })：點卡片打開「一起刷」——蓋在手機範圍裡的直式播放器。
      播放用抖音官方的嵌入播放器（open.douyin.com/player/video?vid=影片 id，放在沙盒 iframe 裡）；
      回傳結果裡的影片直連網址幾分鐘就過期、也擋外站，所以不用。
      （抖音那一頁在桌機上會多一條直的捲軸：滑鼠裝置把 iframe 加寬 18px、多的裁掉。）
      上下滑（影片開始播以後 iframe 會吃掉手勢，所以改滑兩側、下方資訊區，或按右邊的上下鍵、方向鍵、滾輪）。
   3. 讓 TA 跟著看：停在一支影片超過 DWELL_MS，就把「現在在看哪一支」交給 TA（同一個 mcp_tool 動作的導演提示），TA 的回覆浮在播放器下方；
      兩次之間至少隔 NUDGE_GAP_MS，可以在播放器右上角關掉。你在播放器裡打的字就是一般的聊天訊息。
      TA 只拿得到文字（標題、作者、讚數），看不到畫面——提示裡寫明不要假裝看到了。
      聊天時系統提示也會帶一行「你們正在一起看哪一支」（note，由 mcp-agent.js 的 note 帶進去）。
   這台裝置上的紀錄：localStorage「yw_douyin_together_v1」（「讓 TA 跟著看」的開關）。影片清單存在那則訊息裡，不另外存。
   純計算的部分（pick、summary、card、fmt）在 node 裡也能載入：tools/douyin-test/douyin.test.mjs。 */
(function (root) {
  "use strict";
  if (root && root.YWDouyin) return;

  var MAX_ITEMS = 24;
  var DWELL_MS = 6000;          // 停在一支影片多久才告訴 TA
  var NUDGE_GAP_MS = 25000;     // 兩次告訴 TA 之間至少隔多久（每一次都是一次模型回覆）
  var NOTE_MS = 10 * 60e3;      // 關掉播放器之後，系統提示還記得「剛才在看哪支」多久
  var LS = "yw_douyin_together_v1";
  var PLAYER = "https://open.douyin.com/player/video?vid=";
  var PAGE = "https://www.douyin.com/video/";

  /* ============================================================
     純計算：從工具結果挑影片
     ============================================================ */
  function chars(s) { return Array.from(String(s == null ? "" : s)); }
  function clipS(s, n) { var a = chars(String(s == null ? "" : s).replace(/\s+/g, " ").trim()); return a.length > n ? a.slice(0, n).join("") + "…" : a.join(""); }
  function num(v) {
    if (typeof v === "number") return isFinite(v) && v > 0 ? Math.round(v) : 0;
    var s = String(v == null ? "" : v).trim(), m = /^([\d.]+)\s*([wW萬万kK千]?)/.exec(s);
    if (!m) return 0;
    var n = parseFloat(m[1]);
    if (!isFinite(n)) return 0;
    if (/[wW萬万]/.test(m[2])) n *= 1e4; else if (/[kK千]/.test(m[2])) n *= 1e3;
    return Math.round(n);
  }
  function https(u) { u = typeof u === "string" ? u.trim() : ""; return /^https:\/\/[^\s"'<>\\]+$/i.test(u) && u.length <= 1200 ? u : ""; }
  function firstUrl(o) {
    if (!o) return "";
    if (typeof o === "string") return https(o);
    if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) { var u = firstUrl(o[i]); if (u) return u; } return ""; }
    if (typeof o === "object") return firstUrl(o.url_list) || https(o.url) || https(o.uri);
    return "";
  }
  /** 一筆抖音作品（原始 API 的 aweme、或 douyin-mcp 整理過的 DouyinAweme／瀏覽器搜尋結果）→ { id, d, a, l, c, t, cv, w, h, img }；不是影片回 null */
  function norm(a) {
    if (!a || typeof a !== "object" || Array.isArray(a)) return null;
    if (a.cid != null || a.comment_id != null) return null;                      // 留言也帶 aweme_id，不是影片
    var id = typeof a.aweme_id === "string" ? a.aweme_id.trim() : typeof a.aweme_id === "number" && a.aweme_id <= 9007199254740991 ? String(a.aweme_id) : "";
    if (!/^\d{6,24}$/.test(id)) return null;
    var st = a.statistics && typeof a.statistics === "object" ? a.statistics : {}, au = a.author && typeof a.author === "object" ? a.author : {}, v = a.video && typeof a.video === "object" ? a.video : {};
    var img = (Array.isArray(a.images) && a.images.length) || (Array.isArray(a.image_urls) && a.image_urls.length) || num(a.image_count) > 0 || String(a.aweme_type) === "68";
    var title = clipS(a.desc || a.title || "", 120);
    if (a.cell_room || (!a.video && !img && !title && !a.cover_url)) return null;   // 推薦流裡混著的直播間卡片（aweme_type 101）：嵌入播放器放不了
    var dur = num(v.duration != null ? v.duration : a.video_duration != null ? a.video_duration : a.duration);
    return {
      id: id,
      d: title,
      a: clipS(au.nickname || a.nickname || (typeof a.author === "string" ? a.author : "") || "", 24),
      l: num(st.digg_count != null ? st.digg_count : a.liked_count != null ? a.liked_count : a.likes),
      c: num(st.comment_count != null ? st.comment_count : a.comment_count != null ? a.comment_count : a.comments),
      t: Math.round(dur / 1000),                                                   // 抖音給的是毫秒
      cv: firstUrl(v.cover) || firstUrl(v.origin_cover) || firstUrl(v.dynamic_cover) || https(a.cover_url) || firstUrl(a.cover) || (img ? firstUrl(a.image_urls) : ""),
      w: num(v.width), h: num(v.height),
      img: img ? 1 : 0
    };
  }
  function parse(t) {
    t = String(t == null ? "" : t).trim();
    if (t.length < 20 || (t[0] !== "{" && t[0] !== "[") || t.indexOf("aweme_id") < 0) return null;
    try { return JSON.parse(t); } catch (e) { return null; }
  }
  /** 工具結果（os/mcp.js 的 { text, structured }，或直接給物件／JSON 字串）→ 影片陣列（照原本的順序、不重複，最多 MAX_ITEMS 支） */
  function pick(r) {
    var src = r && typeof r === "object" && ("structured" in r || "text" in r) ? (r.structured || parse(r.text)) : typeof r === "string" ? parse(r) : r;
    if (!src || typeof src !== "object") return [];
    var out = [], seen = {}, left = 30000;
    (function walk(o, depth) {
      if (!o || typeof o !== "object" || out.length >= MAX_ITEMS || depth > 7 || --left < 0) return;
      if (Array.isArray(o)) { for (var i = 0; i < o.length && out.length < MAX_ITEMS; i++) walk(o[i], depth + 1); return; }
      if (o.aweme_id != null) {
        var v = norm(o);
        if (v && !seen[v.id]) { seen[v.id] = 1; out.push(v); }
        return;                                                                   // 一筆作品裡面不再往下找（音樂、合集裡的 aweme_id 不算）
      }
      for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) { var x = o[k]; if (x && typeof x === "object") walk(x, depth + 1); } }
    })(src, 0);
    return out;
  }
  /** 存進訊息前再洗一次（主程式那邊也會洗）：只留認得的欄位 */
  function clean(items) {
    var out = [], seen = {};
    (Array.isArray(items) ? items : []).forEach(function (x) {
      if (!x || typeof x !== "object" || out.length >= MAX_ITEMS) return;
      var id = String(x.id || "").trim();
      if (!/^\d{6,24}$/.test(id) || seen[id]) return;
      seen[id] = 1;
      out.push({ id: id, d: clipS(x.d, 120), a: clipS(x.a, 24), l: num(x.l), c: num(x.c), t: Math.min(86400, num(x.t)), cv: https(x.cv), w: num(x.w), h: num(x.h), img: x.img ? 1 : 0 });
    });
    return out;
  }
  function fmtN(n) { n = num(n); if (n >= 1e8) return (n / 1e8).toFixed(n >= 1e9 ? 0 : 1).replace(/\.0$/, "") + "億"; if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e6 ? 0 : 1).replace(/\.0$/, "") + "萬"; return String(n); }
  function fmtT(s) { s = num(s); if (!s) return ""; var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, "0"); return h ? h + ":" + String(m).padStart(2, "0") + ":" + ss : m + ":" + ss; }
  function line(v) { return "《" + (clipS(v.d, 40) || "沒有標題") + "》" + (v.a ? "，作者 " + v.a : "") + (v.l ? "，" + fmtN(v.l) + " 讚" : "") + (v.t ? "，" + fmtT(v.t) : "") + (v.img ? "，圖文" : ""); }
  /** 交給 TA 的文字：取代那一大包 JSON */
  function summary(items, max) {
    var a = (items || []).slice(0, 12), out = "抖音影片 " + items.length + " 支（對方的聊天畫面上已經出現一張抖音卡片，點開可以和你一起看）：";
    for (var i = 0; i < a.length; i++) {
      var l = "\n" + (i + 1) + ". " + line(a[i]) + "（影片 id " + a[i].id + "）";
      if (chars(out + l).length > (max || 1400)) break;
      out += l;
    }
    return out;
  }
  /** 給主程式存成卡片的那一份 */
  function card(items, tool) {
    var a = clean(items);
    if (!a.length) return null;
    return { type: "dyfeed", tool: clipS(tool, 40), items: a };
  }
  var pure = { pick: pick, norm: norm, clean: clean, summary: summary, card: card, fmtN: fmtN, fmtT: fmtT, line: line, playerUrl: function (id, auto) { return PLAYER + encodeURIComponent(String(id)) + "&autoplay=" + (auto ? 1 : 0); } };
  if (!root || !root.document) { if (typeof module !== "undefined" && module.exports) module.exports = pure; return; }

  /* ============================================================
     以下是畫面（只在瀏覽器）
     ============================================================ */
  var window = root, document = root.document;
  var OS = function () { return window.WarmthOS || null; };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  var reduced = function () { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  var toast = function (t) { try { OS() && OS().toast && OS().toast(t); } catch (e) { /* 略過 */ } };
  var safeImg = function (u) { return typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ""; };
  var noMarks = function (t) { return String(t || "").replace(/\[\[[\s\S]*?\]\](?!\])/g, "").replace(/\s+/g, " ").trim(); };

  function cfg() { var o = null; try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { o = null; } return { follow: !(o && o.follow === false) }; }
  function setCfg(p) { var c = Object.assign(cfg(), p); try { localStorage.setItem(LS, JSON.stringify(c)); } catch (e) { /* 略過 */ } return c; }

  function getJSON(path) { return window.fetch(path, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function postJSON(path, body) { return window.fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { if (!r.ok) throw new Error("沒有送出去"); return r; }); }

  /* ---------- 狀態 ---------- */
  var S = null;        // 打開中的播放器：{ items, i, cid, convId, name, avatar, el…… }
  var last = null;     // 最近在看的（給 note 用）：{ cid, v, at, open }
  var ui = null, stage = null;

  function geom() {
    var Wd = window.innerWidth || 390, H = window.innerHeight || 844;
    if (Wd < 600) return { x: 0, y: 0, w: Wd, h: H, s: Wd / 390, r: 0 };
    var mg = Math.round(Math.min(22, Math.max(10, H * 0.022))), h = H - mg * 2, w = Math.min(Wd - mg * 2, h * 390 / 844);
    return { x: (Wd - w) / 2, y: mg, w: w, h: h, s: w / 390, r: Math.round(30 * w / 390) };
  }
  function place() {
    if (!ui) return;
    var g = geom();
    Object.assign(ui.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px", borderRadius: g.r + "px" });
    Object.assign(stage.style, { width: "390px", height: (g.h / g.s) + "px", transform: "scale(" + g.s + ")" });
  }
  function build() {
    if (ui || !document.body) return;
    var st = document.createElement("style");
    st.id = "ywd-css"; st.textContent = CSS;
    document.head.appendChild(st);
    ui = document.createElement("div"); ui.id = "ywd-root";
    stage = document.createElement("div"); stage.className = "ywd-stage";
    ui.appendChild(stage); document.body.appendChild(ui);
    place();
    window.addEventListener("resize", place);
  }

  var IC = {
    back: "M15 5l-7 7 7 7", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", play: "M8 5.5v13l10.5-6.5z",
    heart: "M12 20.5C5 15.4 3.5 12 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.4-8.5 11.5z",
    chat: "M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5a2 2 0 0 1-2-2z",
    send: "M4 12l16-7-6 16-3-6.5z", out: "M14 5h5v5M19 5l-8 8M11 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V13",
    eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z",
    more: "M12 5v14M5 12h14"
  };
  var svg = function (d, w, fill) { return '<svg aria-hidden="true" width="' + (w || 22) + '" height="' + (w || 22) + '" viewBox="0 0 24 24"' + (fill ? ' class="f"' : "") + '><path d="' + d + '"/></svg>'; };
  var avHTML = function (c) { return c.avatar ? '<span class="ywd-av"><img alt="" src="' + esc(c.avatar) + '"></span>' : '<span class="ywd-av" aria-hidden="true">' + esc(chars(c.name || "T").slice(-1)[0] || "T") + "</span>"; };

  function slideHTML(v, i) {
    return '<section class="ywd-s' + (v.img ? " isimg" : "") + '" data-i="' + i + '" aria-hidden="true">' +
      '<div class="ywd-blur" aria-hidden="true"></div>' +
      '<div class="ywd-media"><img class="ywd-cv" alt="" decoding="async" referrerpolicy="no-referrer">' +
      '<button type="button" class="ywd-play" data-a="play" aria-label="播放這支影片">' + svg(IC.play, 30, 1) + "</button>" +
      '<div class="ywd-frame"></div><i class="ywd-edge l" aria-hidden="true"></i><i class="ywd-edge r" aria-hidden="true"></i></div></section>';
  }
  function moreHTML() {
    return '<section class="ywd-s ywd-end" data-end="1" aria-hidden="true"><div class="ywd-endbox"><b>這一批看完了</b><p>再滑一批推薦，或回聊天請 ' + esc(S.name) + " 找別的。</p>" +
      '<button type="button" class="ywd-more" data-a="more">' + svg(IC.more, 18) + "<span>再來幾支推薦</span></button></div></section>";
  }

  /** 打開播放器。o = { items, at, cid, convId, name, avatar } */
  function open(o) {
    var items = clean(o && o.items);
    if (!items.length) { toast("這張卡片裡沒有影片"); return false; }
    build();
    if (!ui) return false;
    if (S) close(true);
    var at = Math.max(0, Math.min(items.length - 1, (o.at | 0) || 0));
    S = { items: items, i: at, cid: String(o.cid || ""), convId: String(o.convId || ""), name: String(o.name || "TA"), avatar: safeImg(o.avatar), nudged: {}, lastNudge: 0, wait: 0, drag: null, feedN: 0, played: false, dry: 0, loading: false, moreAt: 0 };
    var el = document.createElement("div");
    el.className = "ywd-view";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "和 " + S.name + " 一起刷抖音");
    el.innerHTML =
      '<header class="ywd-top"><button type="button" class="ywd-ib" data-a="close" aria-label="關閉，回到聊天">' + svg(IC.back, 22) + "</button>" +
      '<div class="ywd-ttl"><b>一起刷</b><small></small></div>' +
      '<button type="button" class="ywd-fol" data-a="follow" role="switch" aria-checked="true">' + svg(IC.eye, 16) + '<span></span></button></header>' +
      '<div class="ywd-track"></div>' +
      '<nav class="ywd-nav" aria-label="換影片"><button type="button" class="ywd-ib" data-a="prev" aria-label="上一支">' + svg(IC.up, 22) + '</button><button type="button" class="ywd-ib" data-a="next" aria-label="下一支">' + svg(IC.down, 22) + "</button></nav>" +
      '<button type="button" class="ywd-new" data-a="jump" hidden></button>' +
      '<footer class="ywd-bot"><div class="ywd-info"><div class="ywd-meta"><b class="ywd-au"></b><span class="ywd-st"></span></div><p class="ywd-desc"></p>' +
      '<a class="ywd-out" target="_blank" rel="noopener noreferrer">' + svg(IC.out, 14) + "<span>在抖音開啟</span></a></div>" +
      '<div class="ywd-say" aria-live="polite"><span class="ywd-avw"></span><p></p></div>' +
      '<form class="ywd-form" autocomplete="off"><input type="text" class="ywd-in" maxlength="300" enterkeyhint="send" aria-label="跟 ' + esc(S.name) + ' 說話"><button type="submit" class="ywd-ib ywd-send" aria-label="送出">' + svg(IC.send, 20) + "</button></form></footer>";
    stage.appendChild(el);
    S.el = el;
    S.track = el.querySelector(".ywd-track");
    el.querySelector(".ywd-in").placeholder = "跟 " + S.name + " 說點什麼…";
    el.querySelector(".ywd-avw").innerHTML = avHTML(S);
    renderTrack();
    paintFollow();
    say("", "idle");
    bind(el);
    document.addEventListener("keydown", onKey, true);
    void el.offsetWidth;                                                         // 先算一次版面，進場的轉場才會跑；不靠 requestAnimationFrame（分頁在背景時它不會來）
    setTimeout(function () { el.classList.add("on"); }, 20);
    if (S.cid && !S.convId) resolveConv(S.cid);
    go(at, true);
    return true;
  }
  function resolveConv(cid) {
    var my = S;
    getJSON("/api/conversations").then(function (list) {
      if (S !== my || !Array.isArray(list)) return;
      for (var i = 0; i < list.length; i++) { var c = list[i]; if (c && c.id && c.type === "direct" && c.members && c.members[0] === cid) { my.convId = c.id; break; } }
    });
    if (my.name === "TA" || !my.avatar) getJSON("/api/characters").then(function (list) {
      if (S !== my || !Array.isArray(list)) return;
      var c = list.filter(function (x) { return x && x.id === cid; })[0];
      if (!c) return;
      my.name = String(c.name || my.name); my.avatar = safeImg(c.avatar) || my.avatar;
      my.el.querySelector(".ywd-avw").innerHTML = avHTML(my);
      my.el.querySelector(".ywd-in").placeholder = "跟 " + my.name + " 說點什麼…";
      paintFollow();
    });
  }
  function renderTrack() {
    S.track.innerHTML = S.items.map(slideHTML).join("") + moreHTML();
    S.slides = Array.prototype.slice.call(S.track.children);
    S.slides.forEach(function (s, i) { s.style.top = (i * 100) + "%"; });
  }
  function count() { return S.items.length + 1; }                                // 最後多一頁「再來幾支」
  function setY(dragPx, animate) {
    S.track.style.transition = animate && !reduced() ? "transform .36s cubic-bezier(.2,.85,.25,1)" : "none";
    S.track.style.transform = "translate3d(0," + "calc(" + (-S.i * 100) + "% + " + (dragPx || 0) + "px),0)";
  }
  function loadCover(i) {
    var s = S.slides[i], v = S.items[i];
    if (!s || !v || s.__cv) return;
    s.__cv = true;
    var img = s.querySelector(".ywd-cv");
    if (!v.cv) { s.classList.add("nocv"); return; }
    img.onerror = function () { s.classList.add("nocv"); img.removeAttribute("src"); };
    img.onload = function () { s.classList.add("hascv"); var b = s.querySelector(".ywd-blur"); b.style.backgroundImage = 'url("' + img.currentSrc.replace(/["\\\n\r]/g, encodeURIComponent) + '")'; };
    img.src = v.cv;
  }
  function unmount(i) {
    var s = S.slides[i];
    if (!s) return;
    var f = s.querySelector(".ywd-frame");
    if (f && f.firstChild) f.innerHTML = "";
    s.classList.remove("playing");
  }
  function mount(i) {
    var s = S.slides[i], v = S.items[i];
    if (!s || !v || s.classList.contains("playing")) return;
    var f = document.createElement("iframe");
    f.className = "ywd-if";
    f.title = "抖音影片：" + (v.d || v.id);
    f.setAttribute("allow", "autoplay; fullscreen; encrypted-media; picture-in-picture");
    f.setAttribute("allowfullscreen", "");
    // 沙盒：抖音的頁面可以跑自己的程式、開新分頁，但不能把餘溫整頁帶走
    f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.src = pure.playerUrl(v.id, true);
    s.querySelector(".ywd-frame").appendChild(f);
    s.classList.add("playing");
    S.played = true;
  }
  function go(i, first) {
    if (!S) return;
    i = Math.max(0, Math.min(count() - 1, i));
    var prev = S.i;
    if (prev !== i) unmount(prev);
    S.i = i;
    setY(0, !first);
    S.slides.forEach(function (s, k) { s.setAttribute("aria-hidden", k === i ? "false" : "true"); s.classList.toggle("cur", k === i); });
    [i - 1, i, i + 1].forEach(loadCover);
    paintInfo();
    clearTimeout(S.playT); clearTimeout(S.dwellT);
    var v = S.items[i];
    if (!v) { last = last && { cid: last.cid, v: last.v, at: Date.now(), open: true }; return; }
    last = { cid: S.cid, v: v, at: Date.now(), open: true };
    // 第一支要你自己點播放（瀏覽器規定有聲音的影片要先有一次點按）；之後滑到哪支就播哪支
    if (S.played && !v.img) S.playT = setTimeout(function () { if (S && S.i === i) mount(i); }, first ? 0 : 420);
    S.dwellT = setTimeout(function () { if (S && S.i === i) nudge(i); }, DWELL_MS);
    if (!first && i >= S.items.length - 2) more(null);                            // 推薦流一次只給幾支：快看完就先去要下一批
  }
  function paintInfo() {
    var v = S.items[S.i], el = S.el, end = !v;
    el.classList.toggle("at-end", end);
    el.querySelector(".ywd-ttl small").textContent = end ? S.items.length + " 支都看過了" : (S.i + 1) + " / " + S.items.length;
    el.querySelector('[data-a="prev"]').disabled = S.i <= 0;
    el.querySelector('[data-a="next"]').disabled = S.i >= count() - 1;
    if (end) return;
    el.querySelector(".ywd-au").textContent = v.a ? "@" + v.a : "抖音";
    el.querySelector(".ywd-st").innerHTML = (v.l ? '<i class="h">' + svg(IC.heart, 13, 1) + esc(fmtN(v.l)) + "</i>" : "") + (v.c ? "<i>" + svg(IC.chat, 13) + esc(fmtN(v.c)) + "</i>" : "") + (v.t ? "<i>" + esc(fmtT(v.t)) + "</i>" : "") + (v.img ? "<i>圖文</i>" : "");
    el.querySelector(".ywd-desc").textContent = v.d || "（沒有標題）";
    var a = el.querySelector(".ywd-out");
    a.href = PAGE + encodeURIComponent(v.id);
    a.setAttribute("aria-label", "在抖音開啟這支影片（新分頁）");
  }
  function paintFollow() {
    if (!S) return;
    var on = cfg().follow && !!S.cid, b = S.el.querySelector(".ywd-fol");
    b.setAttribute("aria-checked", on ? "true" : "false");
    b.setAttribute("aria-label", "讓 " + S.name + " 跟著看：" + (on ? "開著" : "關著"));
    b.querySelector("span").textContent = on ? S.name + " 跟著看" : "自己看";
    b.hidden = !S.cid;
    S.el.querySelector(".ywd-say").hidden = !S.cid;
    S.el.querySelector(".ywd-form").hidden = !S.cid;
  }
  function say(text, state) {
    if (!S) return;
    var box = S.el.querySelector(".ywd-say"), p = box.querySelector("p");
    box.setAttribute("data-st", state || "said");
    if (state === "wait") p.innerHTML = '<span class="ywd-dots" aria-label="' + esc(S.name) + ' 正在看"><i></i><i></i><i></i></span>';
    else if (state === "idle") p.textContent = cfg().follow ? "停在一支影片幾秒，" + S.name + " 就會跟你聊它。" : S.name + " 現在沒有跟著看；想聊就直接打字。";
    else p.textContent = text;
    if (state === "said" && !reduced()) { box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop"); }
  }
  function waiting() {
    if (!S) return;
    say("", "wait");
    clearTimeout(S.waitT);
    var my = S;
    S.waitT = setTimeout(function () { if (S === my && my.el.querySelector(".ywd-say").getAttribute("data-st") === "wait") say("", "idle"); }, 45000);
  }

  /* ---------- 告訴 TA 現在在看哪支 ---------- */
  function nudge(i) {
    var v = S && S.items[i];
    if (!v || !S.cid || !S.convId || !cfg().follow || S.nudged[v.id]) return;
    var now = Date.now();
    if (now - S.lastNudge < NUDGE_GAP_MS) {                                       // 太密：等間隔到了、而且你還停在這支，再說
      var my = S;
      S.dwellT = setTimeout(function () { if (S === my && my.i === i) nudge(i); }, NUDGE_GAP_MS - (now - S.lastNudge) + 200);
      return;
    }
    S.nudged[v.id] = 1; S.lastNudge = now;
    var nxt = S.items[i + 1];
    var text = "對方正在和你一起刷抖音，現在停在這支影片上：" + line(v) + "。" +
      "你只拿得到這些文字資訊，看不到畫面和聲音：照你的性格說一兩句（好奇、吐槽、聯想到你們的事都可以），不要假裝看到了畫面裡的細節，也不要念數字。" +
      (nxt ? "下一支是" + line(nxt) + "，想看可以叫對方往下滑。" : "這是這一批的最後一支；想再找別的可以用抖音的工具。") +
      "不要提「導演」「系統」「提示」這些字。";
    waiting();
    postJSON("/api/conversations/" + encodeURIComponent(S.convId) + "/action", { type: "mcp_tool", system: "你們一起看了「" + (clipS(v.d, 30) || "一支抖音影片") + "」" + (v.a ? "（" + v.a + "）" : ""), text: text }).catch(function () { if (S) say("", "idle"); });
  }
  /** 系統提示的一行：你們正在（或剛剛）一起看哪支（mcp-agent.js 的 note 會帶上） */
  function note(character) {
    var id = character && (character.id || character);
    if (!id || !last || last.cid !== id || !last.v) return "";
    if (!last.open && Date.now() - last.at > NOTE_MS) return "";
    return "\n【一起刷抖音】對方" + (last.open ? "現在正開著抖音和你一起看" : "剛才和你一起看了") + "：" + line(last.v) + "。你只知道這些文字資訊、看不到畫面；對方提到「這個」「這支」多半是指它。";
  }

  /* ---------- TA 的訊息、TA 又找了新的 ---------- */
  function onMessage(m) {
    if (!S || !m || !S.cid || m.sender !== S.cid) return;
    if (S.convId && m.conversationId && m.conversationId !== S.convId) return;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return;
    var t = noMarks((m.meta && m.meta.transcript) || m.content);
    if (t) { clearTimeout(S.waitT); say(t, "said"); }
  }
  /** TA 又用工具找了影片（mcp-agent.js 呼叫）：播放器開著、而且是同一位角色，就接在後面 */
  function push(cid, items) {
    if (!S || (S.cid && cid && S.cid !== cid)) return false;
    return append(clean(items), S.name + " 又找了");
  }
  function append(items, who, quiet) {
    var have = {}, add = [];
    S.items.forEach(function (v) { have[v.id] = 1; });
    items.forEach(function (v) { if (!have[v.id] && S.items.length + add.length < 120) { have[v.id] = 1; add.push(v); } });
    if (!add.length) return false;
    var from = S.items.length, wasEnd = S.i >= from;
    S.items = S.items.concat(add);
    // 不重畫已經在播的那一頁：只在「再來幾支」那頁前面插新的
    var endEl = S.slides[S.slides.length - 1], tmp = document.createElement("div");
    tmp.innerHTML = add.map(function (v, k) { return slideHTML(v, from + k); }).join("");
    while (tmp.firstChild) S.track.insertBefore(tmp.firstChild, endEl);
    S.slides = Array.prototype.slice.call(S.track.children);
    S.slides.forEach(function (s, i) { s.style.top = (i * 100) + "%"; });
    if (wasEnd) { go(from); return true; }
    paintInfo(); loadCover(S.i + 1);
    if (quiet) return true;
    var b = S.el.querySelector(".ywd-new");
    b.textContent = who + " " + add.length + " 支 ↓";
    b.hidden = false; b.setAttribute("data-to", String(from));
    return true;
  }
  /** 「再來幾支推薦」：直接向你接的那台抖音服務要推薦流（你自己按的，不經過 TA） */
  function more(btn) {
    if (!S || S.loading || (!btn && (S.dry >= 2 || Date.now() - (S.moreAt || 0) < 4000))) return;   // 自動的：連續兩次沒新的就停，等你按
    var M = window.WMCP, srv = null, tool = null;
    if (M && M.servers) M.servers().some(function (s) {
      if (!s || !s.on || s.err) return false;
      var t = (s.tools || []).filter(function (x) { return x && x.name === "get_homefeed"; })[0];
      if (!t) return false;
      if (M.gate && !M.gate(t.need).ok) return false;
      srv = s; tool = t; return true;
    });
    if (!srv) { if (btn) toast("找不到開著的抖音服務（萬物互聯 › MCP Server）"); return; }
    var my = S, eb = my.el.querySelector(".ywd-more");
    my.loading = true; my.moreAt = Date.now();
    eb.disabled = true; eb.classList.add("busy");
    my.feedN++;
    M.callVia(srv, tool.name, { count: 10, refresh_index: my.feedN }).then(function (r) {
      if (S !== my) return;
      var got = pick(r);
      if (got.length && append(got, "", true)) { my.dry = 0; return; }
      my.dry = (my.dry || 0) + 1;
      if (btn) toast(r && r.ok === false ? "抖音沒有回影片，等一下再試" : "這次沒有新的影片");
    }).catch(function (e) { my.dry = (my.dry || 0) + 1; if (S === my && btn) toast((e && e.message) || "沒拿到影片"); })
      .then(function () { my.loading = false; eb.disabled = false; eb.classList.remove("busy"); });
  }

  /* ---------- 操作 ---------- */
  function onKey(e) {
    if (!S) return;
    var typing = e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (typing) return;
    else if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); go(S.i + 1); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); go(S.i - 1); }
  }
  function bind(el) {
    el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-a]");
      if (!b || !S) return;
      var a = b.getAttribute("data-a");
      if (a === "close") close();
      else if (a === "prev") go(S.i - 1);
      else if (a === "next") go(S.i + 1);
      else if (a === "play") { if (S.moved) return; mount(S.i); }
      else if (a === "follow") { var c = setCfg({ follow: !cfg().follow }); paintFollow(); say("", "idle"); if (c.follow) { clearTimeout(S.dwellT); var i = S.i; S.dwellT = setTimeout(function () { if (S && S.i === i) nudge(i); }, 1500); } }
      else if (a === "jump") { var to = +b.getAttribute("data-to") || 0; b.hidden = true; go(to); }
      else if (a === "more") more(b);
    });
    el.querySelector(".ywd-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var inp = el.querySelector(".ywd-in"), t = inp.value.trim();
      if (!t || !S) return;
      if (!S.convId) { toast("還沒找到和 " + S.name + " 的聊天，等一下再試"); return; }
      inp.value = "";
      S.lastNudge = Date.now();                                                   // 你剛說了話，TA 會回：別馬上又推一次
      waiting();
      postJSON("/api/conversations/" + encodeURIComponent(S.convId) + "/messages", { text: t }).catch(function () { if (S) { say("", "idle"); inp.value = t; toast("沒有送出去"); } });
    });
    // 拖著滑：iframe 以外的地方都可以（封面、兩側、下方資訊區、上方列）
    function down(e) {
      if (!S || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest("input,a,.ywd-ib,.ywd-fol,.ywd-more,.ywd-new,.ywd-form")) return;
      S.drag = { id: e.pointerId, y: e.clientY, x: e.clientX, dy: 0, t: Date.now(), on: false };
      S.moved = false;
    }
    function move(e) {
      var d = S && S.drag;
      if (!d || e.pointerId !== d.id) return;
      var dy = (e.clientY - d.y) / (geom().s || 1), dx = e.clientX - d.x;
      if (!d.on) { if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx)) return; d.on = true; S.moved = true; try { el.setPointerCapture(d.id); } catch (er) { /* 略過 */ } }
      var edge = (S.i === 0 && dy > 0) || (S.i === count() - 1 && dy < 0);
      d.dy = edge ? dy * 0.3 : dy;
      setY(d.dy, false);
      if (e.cancelable) e.preventDefault();
    }
    function up(e) {
      var d = S && S.drag;
      if (!d || e.pointerId !== d.id) return;
      S.drag = null;
      if (!d.on) return;
      var fast = Date.now() - d.t < 300 && Math.abs(d.dy) > 24, far = Math.abs(d.dy) > 90;
      if (fast || far) go(S.i + (d.dy < 0 ? 1 : -1)); else setY(0, true);
      setTimeout(function () { if (S) S.moved = false; }, 60);
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    var wheelAt = 0;
    el.addEventListener("wheel", function (e) {
      if (!S || Math.abs(e.deltaY) < 12) return;
      e.preventDefault();
      var now = Date.now();
      if (now - wheelAt < 480) return;
      wheelAt = now; go(S.i + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });
  }
  function close(silent) {
    if (!S) return;
    var my = S;
    S = null;
    clearTimeout(my.playT); clearTimeout(my.dwellT); clearTimeout(my.waitT);
    document.removeEventListener("keydown", onKey, true);
    if (last) last = { cid: last.cid, v: last.v, at: Date.now(), open: false };
    my.el.querySelectorAll("iframe").forEach(function (f) { f.remove(); });      // 先拿掉 iframe，聲音馬上停
    my.el.classList.remove("on");
    setTimeout(function () { my.el.remove(); }, silent || reduced() ? 0 : 300);
  }

  /* ---------- 啟動：聽 TA 的訊息 ---------- */
  var started = false;
  function start() {
    var O = OS();
    if (started) return;
    if (!O || !O.subscribe || !document.body) { setTimeout(start, 500); return; }
    started = true;
    O.subscribe(function (ev) { if (ev && ev.type === "message" && ev.message) { try { onMessage(ev.message); } catch (e) { console.warn("[douyin]", e); } } });
  }

  var CSS = '\
#ywd-root{position:fixed;z-index:10030;overflow:hidden;pointer-events:none;color:#F4F6FB;font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}\
.ywd-stage{position:absolute;left:0;top:0;transform-origin:0 0}\
.ywd-view{position:absolute;inset:0;display:flex;flex-direction:column;background:#07080C;pointer-events:auto;opacity:0;transform:translateY(28px) scale(.985);transition:opacity .26s,transform .34s cubic-bezier(.2,.9,.3,1);touch-action:none;user-select:none;-webkit-user-select:none}\
.ywd-view.on{opacity:1;transform:none}\
:where(#ywd-root button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}\
#ywd-root :focus-visible{outline:2px solid #9FCAFF;outline-offset:2px}\
#ywd-root svg{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}\
#ywd-root svg.f{fill:currentColor;stroke:none}\
.ywd-top{position:relative;z-index:3;flex:none;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 8px}\
.ywd-ib{width:40px;height:40px;flex:none;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);transition:background .2s,opacity .2s,transform .2s}\
.ywd-ib:active{transform:scale(.92)}\
.ywd-ib:disabled{opacity:.28;cursor:default}\
.ywd-ttl{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;padding-left:2px}\
.ywd-ttl b{font-size:16px;font-weight:800;letter-spacing:.02em}\
.ywd-ttl small{font-size:12px;font-weight:600;color:rgba(244,246,251,.56);font-variant-numeric:tabular-nums}\
.ywd-fol{display:inline-flex;align-items:center;gap:6px;height:34px;max-width:150px;padding:0 12px 0 10px;border-radius:17px;font-size:12.5px;font-weight:700;background:rgba(255,255,255,.1);color:rgba(244,246,251,.6);transition:background .25s,color .25s}\
.ywd-fol span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\
.ywd-fol[aria-checked="true"]{background:#FE2C55;color:#fff}\
.ywd-track{position:relative;flex:1;min-height:0;will-change:transform}\
.ywd-s{position:absolute;left:0;width:100%;height:100%;overflow:hidden;contain:layout paint}\
.ywd-blur{position:absolute;inset:-40px;background:#11131A center/cover no-repeat;filter:blur(34px) saturate(1.2) brightness(.5);opacity:0;transition:opacity .5s}\
.ywd-s.hascv .ywd-blur{opacity:1}\
.ywd-media{position:absolute;inset:0;display:grid;place-items:center}\
.ywd-cv{width:100%;height:100%;object-fit:contain;opacity:0;transition:opacity .35s;-webkit-user-drag:none;pointer-events:none}\
.ywd-s.hascv .ywd-cv{opacity:1}\
.ywd-s.nocv .ywd-media{background:radial-gradient(120% 80% at 50% 30%,#2A1B2E,#0B0C12 70%)}\
.ywd-play{position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(10,10,14,.46);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55),0 12px 30px -8px rgba(0,0,0,.6);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:transform .2s,opacity .25s}\
.ywd-play svg{margin-left:4px}\
.ywd-play:active{transform:scale(.93)}\
.ywd-s.isimg .ywd-play{display:none}\
.ywd-frame{position:absolute;inset:0;pointer-events:none}\
.ywd-if{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000;pointer-events:auto}\
@media (hover:hover) and (pointer:fine){.ywd-if{width:calc(100% + 18px)}}\
.ywd-s.playing .ywd-play,.ywd-s.playing .ywd-cv{opacity:0;pointer-events:none}\
.ywd-edge{position:absolute;top:0;bottom:0;width:17%;display:none}\
.ywd-edge.l{left:0}.ywd-edge.r{right:0}\
.ywd-s.playing .ywd-edge{display:block}\
.ywd-view{overflow:hidden}\
.ywd-nav{position:absolute;z-index:4;right:10px;top:50%;display:flex;flex-direction:column;gap:10px;transform:translateY(-70%)}\
.ywd-nav .ywd-ib{background:rgba(10,10,14,.5);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}\
.ywd-new{position:absolute;z-index:5;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);height:34px;padding:0 14px;border-radius:17px;font-size:12.5px;font-weight:800;color:#fff;background:#FE2C55;box-shadow:0 10px 24px -8px rgba(254,44,85,.7);white-space:nowrap}\
.ywd-new[hidden],.ywd-fol[hidden],.ywd-say[hidden],.ywd-form[hidden]{display:none}\
.ywd-bot{position:relative;z-index:3;flex:none;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(180deg,rgba(7,8,12,0),#07080C 22px);margin-top:-22px}\
.ywd-info{padding:22px 2px 0}\
.ywd-meta{display:flex;align-items:center;gap:10px;min-width:0}\
.ywd-au{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;font-weight:800}\
.ywd-st{flex:none;display:flex;gap:10px;font-size:12px;font-weight:600;color:rgba(244,246,251,.62);font-variant-numeric:tabular-nums}\
.ywd-st i{font-style:normal;display:inline-flex;align-items:center;gap:3px}\
.ywd-st i.h{color:#FF6B88}\
.ywd-desc{margin:4px 0 0;font-size:13.5px;line-height:1.5;color:rgba(244,246,251,.86);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}\
.ywd-out{display:inline-flex;align-items:center;gap:4px;margin-top:6px;font-size:12px;font-weight:700;color:rgba(244,246,251,.56);text-decoration:none}\
.ywd-view.at-end .ywd-info{visibility:hidden}\
.ywd-say{display:flex;align-items:flex-start;gap:10px;margin-top:12px;padding:10px 12px;border-radius:18px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}\
.ywd-say p{flex:1;min-width:0;margin:0;align-self:center;font-size:14px;line-height:1.55;max-height:4.65em;overflow-y:auto;overscroll-behavior:contain;word-break:break-word;touch-action:pan-y}\
.ywd-say[data-st="idle"] p{font-size:12.5px;color:rgba(244,246,251,.52)}\
.ywd-say.pop{animation:ywd-pop .42s cubic-bezier(.2,.9,.3,1.2)}\
.ywd-av{width:34px;height:34px;flex:none;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:rgba(255,255,255,.14);font-size:14px;font-weight:800}\
.ywd-av img{width:100%;height:100%;object-fit:cover}\
.ywd-avw{flex:none;display:block}\
.ywd-dots{display:inline-flex;gap:5px;padding:6px 0}\
.ywd-dots i{width:6px;height:6px;border-radius:50%;background:rgba(244,246,251,.7);animation:ywd-dot 1.1s ease-in-out infinite}\
.ywd-dots i:nth-child(2){animation-delay:.15s}.ywd-dots i:nth-child(3){animation-delay:.3s}\
.ywd-form{display:flex;align-items:center;gap:8px;margin-top:10px}\
.ywd-in{flex:1;min-width:0;height:44px;padding:0 16px;border:0;border-radius:22px;font:inherit;font-size:15px;color:#F4F6FB;background:rgba(255,255,255,.1);user-select:text;-webkit-user-select:text;outline:none}\
.ywd-in::placeholder{color:rgba(244,246,251,.42)}\
.ywd-in:focus-visible{box-shadow:inset 0 0 0 1.5px rgba(159,202,255,.8);outline:none}\
.ywd-send{width:44px;height:44px;background:#FE2C55}\
.ywd-end{display:grid;place-items:center;background:radial-gradient(120% 70% at 50% 35%,#231824,#07080C 72%)}\
.ywd-endbox{width:270px;text-align:center}\
.ywd-endbox b{display:block;font-size:19px;font-weight:800}\
.ywd-endbox p{margin:8px 0 18px;font-size:13.5px;line-height:1.6;color:rgba(244,246,251,.62)}\
.ywd-more{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 22px;border-radius:24px;font-size:15px;font-weight:800;color:#fff;background:#FE2C55}\
.ywd-more.busy{opacity:.55}\
@keyframes ywd-dot{0%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}\
@keyframes ywd-pop{0%{transform:scale(.97);background:rgba(254,44,85,.3)}100%{transform:none}}\
@media (prefers-reduced-motion:reduce){.ywd-view,.ywd-track,.ywd-say.pop,.ywd-dots i{transition:none;animation:none}}\
';

  var api = Object.assign({}, pure, { open: open, close: function () { close(); }, push: push, note: note });
  Object.defineProperty(api, "isOpen", { enumerable: true, get: function () { return !!S; } });
  /** 測試用：現在停在哪一支 */
  Object.defineProperty(api, "current", { enumerable: true, get: function () { return S ? { i: S.i, n: S.items.length, id: (S.items[S.i] || {}).id || "", playing: !!(S.slides[S.i] && S.slides[S.i].classList.contains("playing")) } : null; } });
  window.YWDouyin = Object.freeze(api);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(start, 0); }, { once: true });
  else setTimeout(start, 0);
})(typeof window !== "undefined" ? window : null);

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
      TA 拿得到文字（標題、作者、讚數），外加這支影片的封面：模型看得懂圖就直接看那張圖（look）。
      只有封面一格、沒有聲音，不是整支影片——提示裡寫明不要假裝知道沒給的細節。
      聊天時系統提示也會帶一行「你們正在一起看哪一支」（note，由 mcp-agent.js 的 note 帶進去）。
   4. 一直刷：快看完（前面剩不到三支）就自己向那台抖音服務要下一批（推薦流、或同一個搜尋詞的下一頁），不經過 TA。
   5. 右上角放大鏡：搜影片（search_videos）、回推薦流、看「我的收藏」「按過讚的」。
   6. 右側：按讚、收藏——只記在餘溫（TA 會知道你按了），不會動到抖音帳號：這幾台 MCP 服務都是唯讀的，沒有按讚、收藏、發留言的工具。
      留言鍵：讀抖音上真的留言（get_video_comments），並可以請 TA 給這支寫一則評論（只留在餘溫，不會發到抖音）。
   這台裝置上的紀錄：localStorage「yw_douyin_together_v1」（「讓 TA 跟著看」的開關）、「yw_douyin_marks_v1」（讚、收藏、TA 的評論，各最多 200 筆）。
   純計算的部分（pick、summary、card、fmt）在 node 裡也能載入：tools/douyin-test/douyin.test.mjs。 */
(function (root) {
  "use strict";
  if (root && root.YWDouyin) return;

  var MAX_ITEMS = 24;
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
  function clean(items, max) {
    var out = [], seen = {};
    (Array.isArray(items) ? items : []).forEach(function (x) {
      if (!x || typeof x !== "object" || out.length >= (max || MAX_ITEMS)) return;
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
  /** 留言工具的結果（get_video_comments：整理過的 comments[]，或原始 API 的 comments[]）→ [{ u 暱稱, t 內容, l 讚數, r 回覆數, ip 地區 }]，最多 30 則 */
  function pickComments(r) {
    var src = r && typeof r === "object" && ("structured" in r || "text" in r) ? (r.structured || (function () { try { return JSON.parse(String(r.text || "")); } catch (e) { return null; } })()) : r;
    var out = [], left = 4000;
    (function walk(o, depth) {
      if (!o || typeof o !== "object" || out.length >= 30 || depth > 5 || --left < 0) return;
      if (Array.isArray(o)) { for (var i = 0; i < o.length && out.length < 30; i++) walk(o[i], depth + 1); return; }
      if (o.cid != null || o.comment_id != null) {
        var t = clipS(o.content != null ? o.content : o.text, 300), u = o.user && typeof o.user === "object" ? o.user : {};
        if (t) out.push({ u: clipS(o.nickname || u.nickname || "", 24), t: t, l: num(o.like_count != null ? o.like_count : o.digg_count), r: num(o.sub_comment_count != null ? o.sub_comment_count : o.reply_comment_total), ip: clipS(o.ip_location || o.ip_label || "", 12) });
        return;
      }
      for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) { var x = o[k]; if (x && typeof x === "object") walk(x, depth + 1); } }
    })(src, 0);
    return out;
  }
  /** 給主程式存成卡片的那一份 */
  function card(items, tool) {
    var a = clean(items);
    if (!a.length) return null;
    return { type: "dyfeed", tool: clipS(tool, 40), items: a };
  }
  // 掃碼版與唯讀版同時啟用時優先使用掃碼版，不改動已儲存的帳號。
  function preferScan(servers) {
    var scan = function (s) { return s && (s.marketId === "dy2" || /^http:\/\/(localhost|127\.0\.0\.1):8798\/mcp$/.test(s.url || "")); };
    return servers.filter(scan).concat(servers.filter(function (s) { return !scan(s); }));
  }
  var pure = { preferScan: preferScan, pick: pick, pickComments: pickComments, norm: norm, clean: clean, summary: summary, card: card, fmtN: fmtN, fmtT: fmtT, line: line, playerUrl: function (id, auto) { return PLAYER + encodeURIComponent(String(id)) + "&autoplay=" + (auto ? 1 : 0); } };
  if (!root || !root.document) { if (typeof module !== "undefined" && module.exports) module.exports = pure; return; }

  // Keep parsing and summaries synchronous for MCP. The player and all
  // of its listeners are needed only after a user opens a video card.
  let view=null, flight=null, attempt=0, serial=0, hint=0, generation=0;
  function owner(){
    try { return JSON.parse(root.localStorage.getItem('yowen_session')||'{}').id||''; }
    catch (_) { return ''; }
  }
  let activeOwner=owner();
  function current(){
    return root.YWIdn?.isCurrent?.()!==false && owner()===activeOwner;
  }
  function load(){
    if (view) return Promise.resolve(view);
    if (!flight) {
      const suffix=attempt++?'#retry-'+attempt:'';
      let timer;
      const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),15000);});
      flight=Promise.race([import("./douyin-player.mjs"+suffix),timeout]).then(mod=>{
        view=mod.createPlayer(root,{pure,chars,clipS,clean,pick,pickComments,fmtN,fmtT,line,preferScan,PAGE,
          generation:()=>generation,current});
        return view;
      }).finally(()=>{clearTimeout(timer);flight=null;});
    }
    return flight;
  }
  function cancel(){
    serial++;
    clearTimeout(hint);
  }
  function close(){
    cancel();
    view?.close();
  }
  function reset(){
    cancel();
    generation++;
    view?.reset();
  }
  async function open(options,visible){
    cancel();
    if (activeOwner!==owner()) { reset();activeOwner=owner(); }
    const token=serial,db=root.YWVecMemApp?.db;
    function valid(){
      try {
        return serial===token && current() && !root.document.hidden &&
          db===root.YWVecMemApp?.db && (!visible || visible());
      } catch (_) {return false;}
    }
    if (!valid()) return false;
    const items=clean(options?.items);
    if (!items.length) { root.WarmthOS?.toast?.('這張卡片裡沒有影片');return false; }
    const request={...options,items};
    const timer=hint=setTimeout(()=>{if(valid())root.WarmthOS?.toast?.('正在開啟播放器…');},350);
    try {
      const player=view || await load();
      return valid() && player.open(request);
    } catch (_) {
      if (valid()) {
        view?.close();
        root.WarmthOS?.toast?.('播放器載入失敗，請再點一次重試');
      }
      return false;
    } finally {clearTimeout(timer);}
  }
  root.addEventListener('pagehide',reset);
  root.document.addEventListener('yowen:logout',reset);
  root.document.addEventListener('yw:owner-leaving',reset);
  root.document.addEventListener('yowen:authenticated',ev=>{
    if (!current() || (ev.detail?.id && ev.detail.id!==activeOwner)) reset();
  });
  root.addEventListener('storage',ev=>{
    if ((!ev.key || ev.key==='yowen_session') && !current()) reset();
  });
  root.YWDouyin=Object.freeze({
    ...pure, open, close,
    push(cid,items){return !!(view && current() && view.push(cid,items));},
    note(character){return view && current()?view.note(character):'';},
    get isOpen(){return !!(view && current() && view.isOpen);},
    get current(){return view && current()?view.current:null;}
  });
})(typeof window !== "undefined" ? window : null);

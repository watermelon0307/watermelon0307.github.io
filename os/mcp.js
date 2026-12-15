/* 餘溫 WARMTH CONNECT · MCP 用戶端（window.WMCP）
   ------------------------------------------------------------------
   餘溫是純瀏覽器的靜態站，連不了 MCP Server（對方不開跨網域，金鑰也不該放瀏覽器），
   所以所有 JSON-RPC 都交給 Supabase 上的「mcp」小函式轉送。沒部署那支函式的時候，
   這裡會老實說「還沒接上」，不會假裝連上了。

   這個檔不做決定：要不要執行某個工具、要不要付款，是「工具權限」和「任務中心」的事。
   它只負責：記住有哪些 Server、連上去、問有哪些工具、照要求呼叫一個工具。

   存在這台裝置上（localStorage）
     warmth.connect.servers   [{ id, name, url, auth, on, tools, info, at, err }]
     warmth.connect.perms     { search, read, cart, plan, order, pay, post }  都預設關
     warmth.connect.tasks     最近 60 筆任務（等待授權／執行中／等待確認／已完成／失敗／已取消）
     warmth.connect.log       最近 200 筆操作紀錄
     warmth.mcp.roles         每位角色、每個工具的等級 L0–L4（WMCP.role；萬物互聯和聊天裡的 TA 共用）
     warmth.mcp.chat          每位角色「在聊天裡用工具」的總開關（只記關掉的）
     warmth.mcp.mem           內建「餘溫記憶」本機 MCP 服務的開關（WMCP.MEM，預設開）
   Server 上的 memSrc／memWrite：使用者標成「記憶來源」的外部記憶服務（聊天時一起查／同步寫一份）。
   這個檔也在外殼（index.html）載入一份，給聊天裡的 os/mcp-agent.js 用。
   Server 清單、權限、紀錄會跟著雲端存檔同步；金鑰（auth）只存在這台裝置，雲端存檔上傳前會拿掉、取回時保留這台的
   （yw-cloud-save.js 的 SECRET），不會上傳到餘溫自己的伺服器；換一台裝置要重新填。
   呼叫的時候才交給轉送函式帶給那個 MCP Server，轉送函式不記錄它。 */
(function () {
  'use strict';
  if (window.WMCP) return;

  var SK = 'warmth.connect.servers', PK = 'warmth.connect.perms', TK = 'warmth.connect.tasks', LK = 'warmth.connect.log';
  var PROTO = '2025-06-18';
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }

  function ls() { try { return TOP.localStorage || localStorage; } catch (e) { return localStorage; } }
  function get(k, d) { try { var v = ls().getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { ls().setItem(k, v); } catch (e) { /* 存不下就算了 */ } }
  function load(k, d) { try { var v = JSON.parse(get(k, '')); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { set(k, JSON.stringify(v)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- 轉送函式 ---------- */
  function fn() {
    if (window.__wc && window.__wc.base) return { url: window.__wc.base, key: 'test-key' };   // 測試用
    var a = null; try { a = TOP.YOWEN_AUTH_CONFIG; } catch (e) { a = null; }
    a = a || window.YOWEN_AUTH_CONFIG;
    if (!a || !a.supabaseUrl) return null;
    return { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/mcp', key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') };
  }
  // 登入後的 token：轉送函式開著 Verify JWT，沒登入就用不了
  function token() {
    try {
      var raw = ls().getItem('yowen_supabase_auth_v1');
      var j = raw ? JSON.parse(raw) : null;
      return (j && j.access_token) || '';
    } catch (e) { return ''; }
  }
  var readyP = null;
  function ready(force) {
    if (readyP && !force) return readyP;
    var f = fn();
    if (!f) return (readyP = Promise.resolve({ ok: false, why: 'noconf', msg: '這個網站還沒設定 Supabase，連不了外部服務' }));
    readyP = fetch(f.url, { headers: f.key ? { apikey: f.key, Authorization: 'Bearer ' + (token() || f.key) } : {} })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.ok ? { ok: true, v: j.v } : { ok: false, why: 'nofn', msg: '「mcp」小函式還沒部署，連不了 MCP Server' }; })
      .catch(function () { return { ok: false, why: 'net', msg: '連不到轉送函式，等一下再試' }; });
    return readyP;
  }

  /* ---------- 一則 JSON-RPC ---------- */
  var seq = 0;
  function rpc(srv, method, params, opt) {
    opt = opt || {};
    var f = fn();
    if (!f) return Promise.reject(new Error('這個網站還沒設定 Supabase'));
    var msg = { jsonrpc: '2.0', method: method };
    if (!opt.notify) msg.id = ++seq;
    if (params) msg.params = params;
    var body = { url: srv.url, rpc: msg };
    if (srv.auth) body.auth = /^(Bearer|Basic|Token)\s/i.test(srv.auth) ? srv.auth : 'Bearer ' + srv.auth;
    if (srv.session) body.session = srv.session;
    var h = { 'Content-Type': 'application/json' };
    if (f.key) { h.apikey = f.key; h.Authorization = 'Bearer ' + (token() || f.key); }
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, (opt.ms || 28000));
    return fetch(f.url, { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.json().then(function (j) { return { st: r.status, j: j }; }, function () { return { st: r.status, j: null }; }); })
      .then(function (x) {
        var j = x.j;
        if (!j) throw new Error('轉送函式回了看不懂的東西（' + x.st + '）');
        if (j.error) throw new Error(j.error);
        if (j.session) srv.session = j.session;
        var m = j.rpc;
        if (opt.notify) return null;
        if (!m) throw new Error('這個 MCP Server 沒有回應');
        if (m.error) { var e = new Error((m.error && m.error.message) || 'MCP Server 回報錯誤'); e.rpc = m.error; throw e; }
        return m.result;
      }, function (e) {
        clearTimeout(tm);
        throw (e && e.name === 'AbortError') ? new Error('等太久了，這個 MCP Server 沒有回應') : e;
      });
  }

  /* ---------- 連上一台、問它有哪些工具 ---------- */
  function connect(srv) {
    srv.session = '';
    return rpc(srv, 'initialize', {
      protocolVersion: PROTO,
      capabilities: {},
      clientInfo: { name: 'WARMTH CONNECT', version: '1' }
    }).then(function (r) {
      srv.info = {
        name: (r && r.serverInfo && r.serverInfo.name) || '',
        version: (r && r.serverInfo && r.serverInfo.version) || '',
        proto: (r && r.protocolVersion) || '',
        caps: Object.keys((r && r.capabilities) || {})
      };
      // 照規格要回一則「我準備好了」，對方沒收到也不影響後面
      return rpc(srv, 'notifications/initialized', {}, { notify: true, ms: 8000 }).catch(function () { return null; }).then(function () { return srv.info; });
    });
  }
  function list(srv) {
    return rpc(srv, 'tools/list', {}).then(function (r) {
      var raw = (r && r.tools) || [];
      srv.tools = raw.slice(0, 200).map(function (t) {
        return {
          name: String(t.name || ''),
          title: String((t.annotations && t.annotations.title) || t.title || ''),
          desc: String(t.description || '').slice(0, 600),
          schema: t.inputSchema || null,
          ann: t.annotations || {},
          need: needOf(t)
        };
      }).filter(function (t) { return t.name; });
      return srv.tools;
    });
  }
  function call(srv, name, args, opt) {
    return rpc(srv, 'tools/call', { name: name, arguments: args || {} }, opt).then(function (r) {
      var items = (r && r.content) || [];
      var text = items.filter(function (c) { return c && c.type === 'text'; }).map(function (c) { return String(c.text || ''); }).join('\n');
      return { ok: !(r && r.isError), text: text, content: items, structured: (r && r.structuredContent) || null, raw: r };
    });
  }

  /* ---------- 這個工具要哪一種權限 ----------
     MCP 不會告訴我們「這是付款」，所以照名字、說明和 annotations 分類。
     認不出來的一律當成要確認的那一類，不會因為看不懂就放行。 */
  var RULES = [
    ['pay', /pay|payment|checkout|charge|refund|billing|red_?packet|付款|支付|結算|结算|退款|紅包|红包|轉帳|转账/i],
    ['order', /order|submit|book|reserve|purchase|buy|hail|ride|下單|下单|訂單|订单|預訂|预订|叫車|叫车|購買|购买/i],
    ['post', /\b(post|publish|send|reply|share|tweet|broadcast)\b|send_message|發布|发布|發文|发帖|發送|发送|發私訊|发私信|留言/i],
    ['cart', /cart|basket|加入購物車|加入购物车|購物車|购物车/i],
    ['cart', /\b(click|tap|press|scroll|swipe|navigate|goto|open_page|type|fill|select)\b|點擊|点击|滑動|滑动|輸入|输入/i],   // 操作網頁：會動到畫面，但不花錢
    ['plan', /calendar|event|schedule|todo|task|remind|日曆|日历|行程|待辦|待办|提醒/i],
    // 名字開頭就是在「動自己帳號裡的東西」：收藏、紅心、追蹤。不花錢，但會真的寫進去，所以要你先開權限
    ['cart', /^(add|put|save|star|like|unlike|fav|favorite|unfavorite|collect|subscribe|unsubscribe|follow|unfollow|insert)[_\-]/i],
    ['read', /profile|account|history|favorite|collection|inbox|login|session|帳號|帐号|收藏|歷史|历史|我的|登入|登录/i],
    ['read', /friend|contact|group_member|member_list|chat|context|好友|聯絡人|联系人|群成員|群成员|聊天|消息|訊息/i],   // 聊天軟體裡的好友、群、對話：是你帳號裡的東西，不是公開資訊
    ['search', /search|find|query|lookup|list|get|read|fetch|搜尋|搜索|查詢|查询|列表/i]
  ];
  // 名字開頭就寫明是在「讀」的
  // wait_for_reply、poll_…：等對方的新訊息；screenshot_chat：截聊天畫面。都只是讀
  // resolve_share_url（抖音）：把分享短網址解析成影片，也只是讀
  var READV = /^(get|list|read|fetch|search|find|query|lookup|check|show|view|describe|wait|poll|screenshot|resolve)[_\-\s]/i;
  // 名字就寫明在找公開的東西：說明裡提到「收藏」只是在講用途，不是說它會碰你的帳號
  var PUBV = /^(search|find|query|lookup|browse|discover)[_\-\s]/i;
  var MINE = /profile|account|history|favorite|collection|inbox|login|session|status|friend|contact|group|member|chat|message|帳號|帐号|收藏|歷史|历史|我的|登入|登录|私訊|私信|會話|会话|訂單|订单|好友|聯絡人|联系人|群|聊天|消息|訊息/i;
  var MONEY = /pay|payment|checkout|order|purchase|buy|refund|付款|支付|下單|下单|結算|结算|購買|购买|退款/i;
  // 名字就寫明是「傳出去」的：send_…、…_send_…、recall_…（收回訊息）、排程傳訊息。
  // 微信、QQ 的傳文字／圖片／語音／檔案、群公告、收回都在這裡：一律算「發文與傳訊息」，每一次都要你點頭。
  var POSTN = /^(send|recall|retract|forward|broadcast)[_\-]|[_\-](send|recall)[_\-]|^schedule[_\-]\w*(message|msg)/i;
  // 群組管理：禁言、解除禁言、踢人、改群名片。別人看得到，也動到別人：算「發文與傳訊息」，每一次都要你點頭，確認時寫出對象
  var MODN = /^(kick|mute|unmute|ban|unban|set_member_card|set_group_card|set_group_admin|set_admin|remove_member)([_\-]|$)/i;
  // 只有你自己能按的：登入、登出、掃碼，與 QQ 那台的「喚醒規則」「定時器」（會在你電腦上自己動起來）。
  // 角色一律不能用（再怎麼設都是 L0）；你自己在萬物互聯裡用，也每一次都要你確認。
  // xhs_login 這種「服務名_login」也算：小紅書那台的 xhs_login 還能從你電腦上真的瀏覽器（Chrome／Edge）讀出登入 Cookie
  // 微信桥（weixin-bridge-mcp）的 weixin_connect／weixin_initialize 會在你電腦上開掃碼頁、起背景服務、建新的設定檔；
  // weixin_share_file_link／weixin_open_my_files／weixin_open_workbench 會把你電腦上的檔案、工作台用公開的臨時網址傳給微信那一頭。都只有你自己能按
  var USERN = /^(login|logout|log_out|sign_?in|sign_?out)([_\-]|$)|[_\-](login|logout)$|qr_?code|(^|[_\-])(wake|timers?)([_\-]|$)|^weixin_(connect|initiali[sz]e|share_file_link|open_my_files|open_workbench)$/i;
  // 會在你電腦上存檔、或把影片送去語音轉文字（用你自己的 ASR 帳號、會計費、跑很久）：抖音那台的 download_video、
  // download_aweme_images、ocr_aweme_images、transcribe_video、batch_transcribe。不花平台的錢，但每一次都要你點頭
  var LOCALN = /^(download|ocr)[_\-]|(^|[_\-])transcribe([_\-]|$)/i;
  // 名字結尾就是「狀態」：xhs_status 這種（服務名開頭，所以 READV 認不出來）。照讀取算
  var STATN = /[_\-]status$/i;
  // 微信桥（joinwell52-AI/weixin-bridge，npm weixin-bridge-mcp 0.2.9；2026-12-15 讀過原始碼）：工具名字前面都加了 weixin_，
  // 上面看名字開頭的規則認不出來——照規則走，讀訊息會被說明裡的 events、cursor order 帶去「行程」「訂單」，
  // 存附件會被當成「讀取」，英文版的 weixin_window_reply（回覆到微信）甚至會變成「讀取」。所以照原始碼一個一個定（只認這些完整的名字）：
  var NAMED = {
    weixin_connect: 'read',               // 掃碼配對：跟其他登入工具一樣算「帳號」，只有你自己能按（USERN），每次確認
    weixin_initialize: 'order',           // 在你電腦上建一套新的設定檔：只有你自己能按
    weixin_channel_status: 'read',        // 已授權的微信號與狀態
    weixin_read_events: 'read',           // 讀傳給小桥（ClawBot）的訊息；wait_ms 它自己限最多 20 秒
    weixin_delivery_status: 'read',       // 查一則訊息送到了沒
    weixin_get_form_result: 'read',       // 讀手機表單填好的結果
    weixin_window_receive: 'read',        // 等分到這個視窗的訊息（餘溫的啟動設定不會開這個）
    weixin_ack_events: 'cart',            // 標成「已處理」（游標往前推）：不會傳出去，但會真的寫進它的佇列
    weixin_send_message: 'post',          // 傳文字、連結、圖片、檔案到微信
    weixin_window_reply: 'post',          // 把回覆交給它傳回微信
    weixin_create_form: 'post',           // 做一張手機表單傳回微信
    weixin_share_file_link: 'post',       // 下面三個也會把連結傳到微信，而且只有你自己能按（USERN）
    weixin_open_my_files: 'post',
    weixin_open_workbench: 'post',
    weixin_download_attachment: 'order',  // 把收到的附件存到你電腦上
    weixin_save_my_file: 'order'          // 把附件存進你電腦上的「我的檔案」
  };
  function userOnly(t) { return USERN.test(String((t && t.name) || '')); }
  function moderate(t) { return MODN.test(String((t && t.name) || '')); }
  function needOf(t) {
    var a = (t && t.annotations) || {};
    var nm = String((t && t.name) || '');
    var s = nm + ' ' + String((t && t.description) || '');
    if (Object.prototype.hasOwnProperty.call(NAMED, nm)) {
      var h = NAMED[nm];
      // 對方之後自己標了「會刪東西」，就照更嚴的算
      return a.destructiveHint === true && /^(search|read|cart|plan)$/.test(h) ? 'order' : h;
    }
    if (MODN.test(nm)) return 'post';
    if (POSTN.test(nm)) return RULES[0][1].test(s) ? 'pay' : 'post';   // 傳紅包、轉帳：照付款算
    if (LOCALN.test(nm)) return RULES[0][1].test(s) ? 'pay' : 'order';
    // get_video_comments、read_messages 這種：名字就是在讀，說明裡出現「評論」「私信」不代表它會發出去。
    // 對方自己說它會改東西（readOnlyHint === false），或沾到錢，就不走這條捷徑。
    if ((READV.test(nm) || STATN.test(nm)) && !MONEY.test(s)) {
      // 名字說在讀，但對方自己承認會改東西：名不副實，每次都要你點頭
      if (a.readOnlyHint === false) return 'order';
      return MINE.test(nm) || (MINE.test(s) && !PUBV.test(nm)) ? 'read' : 'search';
    }
    var hit = '';
    for (var i = 0; i < RULES.length; i++) {
      if (!RULES[i][1].test(s)) continue;
      // 名字像搜尋，但對方自己說它會改東西：不當成搜尋
      if (RULES[i][0] === 'search' && a.readOnlyHint === false) return 'order';
      hit = RULES[i][0];
      break;
    }
    if (!hit) hit = a.readOnlyHint === true ? 'search' : 'order';   // 看不懂＝要你點頭才做
    // 說明裡有「收藏」不代表它只是在讀：對方自己說會改東西，就不能當成讀取
    if (hit === 'read' && a.readOnlyHint === false) hit = 'cart';
    // 對方自己說它會刪東西：不管歸到哪一類，每次都要你點頭
    if (a.destructiveHint === true && hit !== 'pay' && hit !== 'order') hit = 'order';
    return hit;
  }

  /* ---------- 權限 ---------- */
  var PERMS = [
    { k: 'search', n: '搜尋公開資訊', d: '搜尋餐廳、影片、商品這類公開的東西', risk: 0 },
    { k: 'read', n: '讀取帳號資料', d: '已經授權的收藏與訂單', risk: 0 },
    { k: 'cart', n: '建立購物車', d: '加入商品但不付款', risk: 1 },
    { k: 'plan', n: '建立行程', d: '新增日曆及待辦', risk: 1 },
    { k: 'order', n: '提交訂單', d: '每次下單前都要你確認', risk: 2 },
    { k: 'pay', n: '付款操作', d: '每次付款前都要你確認', risk: 2 },
    { k: 'post', n: '發文與傳訊息', d: '發文、留言、傳訊息、群組管理，每次都要你確認', risk: 2 }
  ];
  var ALWAYS = { order: 1, pay: 1, post: 1 };                  // 開了也還是每次都要確認
  var DEFP = { search: 1, read: 1 };                           // 預設只開這兩項唯讀的
  function perms() {
    var p = load(PK, null), first = !p || typeof p !== 'object';
    var out = {};
    PERMS.forEach(function (x) { out[x.k] = first ? !!DEFP[x.k] : p[x.k] === true; });
    return out;
  }
  function setPerm(k, on) {
    var p = perms();
    if (!(k in p)) return false;
    p[k] = !!on; save(PK, p); return true;
  }
  // 現在可不可以跑這個工具：{ ok, need, confirm, why }
  function gate(need) {
    var p = perms();
    if (!(need in p)) need = 'order';
    if (!p[need]) {
      var it = PERMS.filter(function (x) { return x.k === need; })[0];
      return { ok: false, need: need, confirm: false, why: '還沒開放「' + (it ? it.n : need) + '」這項權限' };
    }
    return { ok: true, need: need, confirm: !!ALWAYS[need], why: '' };
  }

  /* ---------- 固定參數 ----------
     有些社群 Server 的工具預設會「一直等」：QQ 的 send_message 傳完會等對方回（wait_reply 預設 True、不設上限），
     微信 iLink 那台的 get_messages 帶 wait=true 會等到有新訊息（最久七天）。角色叫它的時候不能讓轉送卡住，
     所以照工具自己的參數表把這幾個參數固定成「不等／等一下就好」，不管那台 Server 是怎麼加進來的。 */
  var FIX = [
    { tool: /^send_message$/, prop: 'wait_reply', why: '不等對方回覆', set: function () { return { wait_reply: false }; } },
    { tool: /^get_messages$/, prop: 'wait', why: '不長時間等新訊息', set: function (sc) { var o = { wait: false }; if (sc.timeout) o.timeout = 10000; return o; } },
    { tool: /^wait_for_reply$/, prop: 'timeout', why: '最多等 20 秒', set: function (sc, args) { var v = Number(args && args.timeout); return { timeout: v > 0 && v < 20 ? v : 20 }; } },
    // 抖音那台的下載／OCR 可以指定 save_dir（任意資料夾）：一律存到它自己的預設下載資料夾（~/Downloads/douyinmcp），角色不能挑地方寫檔
    { tool: /^(download|ocr)[_\-]/, prop: 'save_dir', why: '存到它預設的下載資料夾', set: function () { return { save_dir: '' }; } }
  ];
  function props(t) { var sc = t && (t.schema || t.inputSchema); return (sc && sc.properties && typeof sc.properties === 'object') ? sc.properties : {}; }
  // 這個工具會被固定的參數：[{ k, v, why }]
  function fixedArgs(t, args) {
    var nm = String((t && t.name) || ''), pr = props(t), out = [];
    FIX.forEach(function (f) {
      if (!f.tool.test(nm) || !(f.prop in pr)) return;
      var o = f.set(pr, args || {});
      Object.keys(o).forEach(function (k) { out.push({ k: k, v: o[k], why: f.why }); });
    });
    return out;
  }
  // 真的送出去的參數：呼叫端給的＋固定的（固定的蓋過去）
  function argsFor(t, args) {
    var out = {}, a = args && typeof args === 'object' ? args : {};
    Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    fixedArgs(t, a).forEach(function (f) { out[f.k] = f.v; });
    return out;
  }
  // 確認時要寫清楚「傳給誰／對誰做」：收件人、群號、QQ 號、好友名字
  var TOK = ['to', 'to_user', 'to_users', 'contact_name', 'target', 'targets', 'recipient', 'recipients', 'user_id', 'group_id', 'chat_id', 'conversation_id', 'friend', 'friends'];
  function targets(args) {
    var a = args && typeof args === 'object' ? args : {}, out = [];
    TOK.forEach(function (k) {
      var v = a[k]; if (v == null || v === '') return;
      (Array.isArray(v) ? v : [v]).forEach(function (x) {
        var t = typeof x === 'object' && x ? (x.target || x.id || x.name || JSON.stringify(x)) : x;
        t = String(t).slice(0, 60); if (t && out.indexOf(t) < 0) out.push(t);
      });
    });
    return out;
  }

  /* ---------- Server 清單 ---------- */
  function servers() { return load(SK, []) || []; }
  function putServer(s) {
    var all = servers(), i = -1;
    all.forEach(function (x, n) { if (x.id === s.id) i = n; });
    if (i >= 0) all[i] = s; else { s.id = s.id || uid(); s.at = Date.now(); all.push(s); }
    save(SK, all.slice(0, 40));
    return s;
  }
  function delServer(id) { save(SK, servers().filter(function (x) { return x.id !== id; })); return true; }
  function server(id) { return servers().filter(function (x) { return x.id === id; })[0] || null; }
  // 現在能用的工具（Server 開著、而且那項權限開著）
  function tools(opt) {
    opt = opt || {};
    var p = perms(), out = [];
    servers().forEach(function (s) {
      if (!s.on) return;
      (s.tools || []).forEach(function (t) {
        if (!opt.all && !p[t.need]) return;
        out.push({ sid: s.id, sname: s.name || s.info && s.info.name || 'MCP', name: t.name, title: t.title, desc: t.desc, schema: t.schema, need: t.need });
      });
    });
    return out;
  }

  /* ---------- 任務中心 ---------- */
  var ST = { wait_auth: '等待授權', running: '執行中', confirm: '等待確認', done: '已完成', failed: '失敗', cancelled: '已取消' };
  function tasks() { return load(TK, []) || []; }
  function task(t) {
    var all = tasks();
    t.id = t.id || uid(); t.at = t.at || Date.now(); t.state = t.state || 'running';
    all.unshift(t); save(TK, all.slice(0, 60));
    return t;
  }
  function upTask(id, patch) {
    var all = tasks(), hit = null;
    all.forEach(function (t) { if (t.id === id) { for (var k in patch) t[k] = patch[k]; t.upAt = Date.now(); hit = t; } });
    if (hit) save(TK, all);
    return hit;
  }
  function clearTasks() { save(TK, []); return true; }

  /* ---------- 操作紀錄 ---------- */
  function log(e) {
    var all = load(LK, []) || [];
    all.unshift({ id: uid(), at: Date.now(), kind: e.kind || 'call', sid: e.sid || '', tool: e.tool || '', need: e.need || '', ok: e.ok !== false, note: String(e.note || '').slice(0, 200) });
    save(LK, all.slice(0, 200));
  }
  function logs() { return load(LK, []) || []; }
  function clearLogs() { save(LK, []); return true; }

  /* ---------- 執行一個工具（會過權限閘、會寫任務與紀錄） ----------
     confirm：交易類的工具要你先點頭。呼叫端給 opt.confirmed = true 才會真的做。 */
  function run(sid, name, args, opt) {
    opt = opt || {};
    var s = server(sid);
    if (!s) return Promise.reject(new Error('找不到這台 MCP Server'));
    if (!s.on) return Promise.reject(new Error('這台 MCP Server 是關著的'));
    var t = (s.tools || []).filter(function (x) { return x.name === name; })[0];
    if (!t) return Promise.reject(new Error('這台 Server 沒有「' + name + '」這個工具'));
    args = argsFor(t, args);
    var g = userOnly(t) && opt.cid ? { ok: false, need: t.need, confirm: false, why: '「' + name + '」只有你自己能用，角色不能呼叫' } : gate(t.need);
    if (g.ok && (userOnly(t) || moderate(t))) g.confirm = true;
    var job = task({ sid: sid, sname: s.name || '', tool: name, title: t.title || name, need: t.need, args: args || {}, state: g.ok ? (g.confirm && !opt.confirmed ? 'confirm' : 'running') : 'wait_auth', why: g.why });
    if (!g.ok) { log({ kind: 'blocked', sid: sid, tool: name, need: t.need, ok: false, note: g.why }); return Promise.reject(Object.assign(new Error(g.why), { task: job, need: t.need })); }
    if (g.confirm && !opt.confirmed) {
      log({ kind: 'ask', sid: sid, tool: name, need: t.need, note: '等你確認' });
      return Promise.reject(Object.assign(new Error('這個操作要你先確認'), { task: job, confirm: true, need: t.need }));
    }
    return call(s, name, args, opt).then(function (r) {
      putServer(s);                                            // session 可能換了
      upTask(job.id, { state: r.ok ? 'done' : 'failed', result: String(r.text || '').slice(0, 2000) });
      log({ kind: 'call', sid: sid, tool: name, need: t.need, ok: r.ok, note: String(r.text || '').slice(0, 120) });
      return r;
    }, function (e) {
      upTask(job.id, { state: 'failed', result: (e && e.message) || '失敗' });
      log({ kind: 'call', sid: sid, tool: name, need: t.need, ok: false, note: (e && e.message) || '失敗' });
      throw e;
    });
  }

  /* ---------- 瀏覽器直連（對方有開 CORS 才行；本機橋接器 http://localhost 常用這條） ---------- */
  var dseq = 0;
  function directRpc(srv, method, params, notify) {
    var msg = { jsonrpc: '2.0', method: method };
    if (!notify) msg.id = ++dseq;
    if (params) msg.params = params;
    var h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTO };
    if (srv.session) h['Mcp-Session-Id'] = srv.session;
    if (srv.auth) h.Authorization = /^(Bearer|Basic|Token)\s/i.test(srv.auth) ? srv.auth : 'Bearer ' + srv.auth;
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, (srv.ms || 30) * 1000);
    return fetch(srv.url, { method: 'POST', headers: h, body: JSON.stringify(msg), signal: ctl ? ctl.signal : undefined, mode: 'cors' }).then(function (r) {
      clearTimeout(tm);
      var sid = r.headers.get('mcp-session-id'); if (sid) srv.session = sid;
      return r.text().then(function (txt) {
        if (notify) return null;
        if (!r.ok) { var er = new Error('HTTP ' + r.status + (txt ? '：' + txt.slice(0, 160) : '')); er.status = r.status; throw er; }
        var m = null;
        if (/event-stream/i.test(r.headers.get('content-type') || '')) String(txt).split(/\r?\n/).forEach(function (ln) { if (/^data:/.test(ln)) { try { m = JSON.parse(ln.slice(5).trim()); } catch (e) { /* 略過 */ } } });
        else { try { m = txt ? JSON.parse(txt) : null; } catch (e) { m = null; } }
        if (!m) throw new Error('回應不是 JSON-RPC（HTTP ' + r.status + '）');
        if (m.error) throw new Error(m.error.message || 'MCP Server 回報錯誤');
        return m.result;
      });
    }, function (e) {
      clearTimeout(tm);
      if (e && e.name === 'AbortError') throw new Error('等了 ' + (srv.ms || 30) + ' 秒沒有回應');
      throw new Error('瀏覽器擋下了這次請求（多半是對方沒開跨網域 CORS，或連不上）');
    });
  }
  function directInit(srv) {
    srv.session = '';
    return directRpc(srv, 'initialize', { protocolVersion: PROTO, capabilities: {}, clientInfo: { name: 'WARMTH CONNECT', version: '1' } })
      .then(function () { return directRpc(srv, 'notifications/initialized', {}, true).catch(function () { return null; }); });
  }
  function textOf(r) {
    var items = (r && r.content) || [];
    return { ok: !(r && r.isError), text: items.filter(function (c) { return c && c.type === 'text'; }).map(function (c) { return String(c.text || ''); }).join('\n'), content: items, structured: (r && r.structuredContent) || null, raw: r };
  }
  // 照這台 Server 的連線方式呼叫一個工具（經轉送函式或瀏覽器直連）。session 過期（對方重開過）就重新握手再試一次。
  // 不檢查權限：權限由呼叫的一方（萬物互聯的 exec、聊天裡的 mcp-agent.js）先檢查好。
  function callVia(srv, name, args, opt) {
    opt = opt || {};
    if (srv.transport === 'stdio' || srv.transport === 'sse') return Promise.reject(new Error(srv.transport === 'sse' ? '舊版 SSE 還不能呼叫工具' : 'STDIO 要先用橋接器包成 HTTP'));
    var direct = srv.via === 'direct';
    var once = function () { return direct ? directRpc(srv, 'tools/call', { name: name, arguments: args || {} }).then(textOf) : call(srv, name, args || {}, opt); };
    var stale = function (e) { var m = String((e && e.message) || ''); return /session|HTTP 40[04]|not initiali[sz]ed|未初始化/i.test(m); };
    return once().catch(function (e) {
      if (!stale(e)) throw e;
      return (direct ? directInit(srv) : connect(srv)).then(once);
    }).then(function (r) { try { var cur = server(srv.id); if (cur) { cur.session = srv.session; putServer(cur); } } catch (e) { /* 略過 */ } return r; });
  }

  /* ---------- 角色權限 L0–L4（萬物互聯「角色權限」和聊天裡的 TA 共用同一份） ----------
     存在 warmth.mcp.roles：{ 角色 id 或 '*': { 'sid::工具名': 0..4 } } */
  var RK = 'warmth.mcp.roles';
  var LV = [
    { n: 'L0 禁止', d: '完全不能使用' },
    { n: 'L1 唯讀', d: '只允許查詢資料' },
    { n: 'L2 草稿', d: '可以建立草稿、購物車、行程，但不能直接提交' },
    { n: 'L3 確認執行', d: '每次操作前都要你確認' },
    { n: 'L4 有限自動化', d: '在你核准的範圍內自動執行低風險任務' }
  ];
  // 付款、下單、對外發訊息、刪除：再怎麼開都最多 L3（每次都要你確認）
  var DEL = /delete|remove|drop|destroy|erase|purge|unlink|刪除|删除|清空/i;
  function sensitive(t) { if (!t) return false; return t.need === 'pay' || t.need === 'order' || t.need === 'post' || DEL.test(t.name || '') || !!(t.ann && t.ann.destructiveHint); }
  function maxLv(t) { return userOnly(t) ? 0 : sensitive(t) ? 3 : 4; }
  function roles() { return load(RK, {}) || {}; }
  function level(cid, sid, t) {
    var r = roles(), m = r[cid] || r['*'] || {};
    var v = m[sid + '::' + t.name];
    if (v == null) v = (r['*'] || {})[sid + '::' + t.name];
    // 沒設過：唯讀給 L1；購物車、行程給 L2（只能建草稿）；叫車、下單、付款給 L3（每次確認）；發文、刪除、看不懂的禁止
    if (v == null) v = DEL.test(t.name || '') ? 0 : ({ search: 1, read: 1, cart: 2, plan: 2, order: 3, pay: 3 })[t.need] || 0;
    return Math.min(v | 0, maxLv(t));
  }
  function setLevel(cid, sid, t, v) { var r = roles(); r[cid] = r[cid] || {}; r[cid][sid + '::' + t.name] = Math.min(v | 0, maxLv(t)); save(RK, r); }
  // 這個角色現在能不能跑這個工具：{ ok, confirm, why }
  function roleGate(cid, sid, t) {
    var lv = level(cid, sid, t), need = t.need;
    if (userOnly(t)) return { ok: false, why: '「' + t.name + '」只有你自己能用（登入、掃碼、喚醒、定時器這類），角色不能呼叫' };
    if (lv <= 0) return { ok: false, why: '這個角色沒有「' + t.name + '」的權限（L0）' };
    if (lv === 1 && need !== 'search' && need !== 'read') return { ok: false, why: 'L1 只能查資料，這個工具會改東西' };
    if (lv === 2 && !(need === 'search' || need === 'read' || need === 'cart' || need === 'plan')) return { ok: false, why: 'L2 只能建立草稿，不能直接提交' };
    return { ok: true, confirm: lv === 3 || sensitive(t) || moderate(t) };
  }
  // 每位角色「在聊天裡用工具」的總開關（預設開；資料卡可以關）：warmth.mcp.chat { off: { 角色 id: 1 } }
  var CHK = 'warmth.mcp.chat';
  function chatOn(cid) { var o = load(CHK, null); return !!cid && !(o && o.off && o.off[cid]); }
  function setChatOn(cid, on) { var o = load(CHK, null) || {}; o.off = o.off || {}; if (on) delete o.off[cid]; else o.off[cid] = 1; save(CHK, o); }

  /* ---------- 內建：「餘溫記憶」本機 MCP 服務 ----------
     把餘溫自己的長期記憶（事件簿，頁內後端的 /api/characters/:id/memories，記憶館 os/memory.js 用的同一份）
     包成三個工具：memory.search、memory.list、memory.add。不另外開資料庫。
     搜尋的排序用 yw-mind.js 的 ywMind.rank（和聊天時想起相關的事同一套）。
     不走「工具權限」那七項（那是給外部服務的），只看這裡的總開關和每位角色的等級（預設：查 L1、記 L2）。
     「哪一位角色的記憶」由呼叫端給（聊天裡就是正在說話的那位）。
     記憶來源：使用者在萬物互聯把某台外部 MCP Server 標成「記憶來源」（s.memSrc），聊天時也會去查它；
     勾了「TA 記新記憶時也寫一份過去」（s.memWrite）的，memory.add 成功後同步寫一份。 */
  var MEMK = 'warmth.mcp.mem', MEMID = 'warmth-memory';
  var KINDS = ['event', 'fact', 'preference', 'promise'];
  var MEMT = [
    { name: 'memory.search', title: '翻記憶', desc: '在你和對方的長期記憶（事件簿）裡找相關的事，意思相近的也找得到，也會帶出很久以前聊過的片段：對方問「你還記得…嗎」、提到過去時用', need: 'read', ann: { readOnlyHint: true },
      schema: { type: 'object', properties: { query: { type: 'string', description: '要找什麼，例如「生日」「上次吵架」' }, limit: { type: 'integer', description: '最多幾條（預設 5）' } }, required: ['query'] } },
    { name: 'memory.list', title: '最近記下的事', desc: '列出最近記下的幾件事，新的在前', need: 'read', ann: { readOnlyHint: true },
      schema: { type: 'object', properties: { limit: { type: 'integer', description: '幾條（預設 6，最多 20）' }, kind: { type: 'string', description: 'event 事件／fact 事實／preference 偏好／promise 約定' } } } },
    { name: 'memory.add', title: '記下來', desc: '把對方說的一件值得記住的事寫進長期記憶：喜好、習慣、計畫、重要經歷、你們的約定。寒暄不用記', need: 'plan', ann: { readOnlyHint: false },
      schema: { type: 'object', properties: { content: { type: 'string', description: '發生了什麼（平實地寫，一句話）' }, kind: { type: 'string', description: 'event／fact／preference／promise' }, importance: { type: 'integer', description: '1–5，預設 3' }, state: { type: 'string', description: '這件事現在的狀態（選填）' } }, required: ['content'] } }
  ];
  MEMT.forEach(function (t) { t.builtin = true; });
  function memOn() { var o = load(MEMK, null); return !(o && o.on === false); }
  function setMemOn(on) { save(MEMK, { on: !!on, at: Date.now() }); }
  // 頁內後端：在外殼（top）上用 fetch 打 /api/…；從 iframe 呼叫也是交給 top
  function api(path, opt) {
    opt = opt || {};
    var f = null; try { f = TOP.fetch ? TOP.fetch.bind(TOP) : null; } catch (e) { f = null; }
    if (!f) f = window.fetch.bind(window);
    var init = { method: opt.method || (opt.body !== undefined ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, cache: 'no-store' };
    if (opt.body !== undefined) init.body = JSON.stringify(opt.body);
    return f(path, init).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok || !j) throw new Error((j && j.error) || (r.status === 404 ? '要從餘溫主畫面打開才讀得到記憶' : '讀不到記憶（HTTP ' + r.status + '）'));
        return j;
      });
    }, function () { throw new Error('讀不到記憶'); });
  }
  function memLine(m) {
    var d = new Date(Number(m.createdAt) || Date.now());
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(m.content || '').replace(/\s+/g, ' ').slice(0, 120) + (m.state ? '（現在：' + String(m.state).slice(0, 40) + '）' : '');
  }
  function memList(cid) {
    return api('/api/characters/' + encodeURIComponent(cid) + '/memories').then(function (j) {
      return ((j && j.memories) || []).filter(function (m) { return m && m.content && !m.retracted; });
    });
  }
  function memOut(items, empty) {
    var lines = items.map(function (m, i) { return (i + 1) + '. ' + memLine(m); });
    return { ok: true, text: lines.length ? lines.join('\n') : empty, structured: { items: items.map(function (m) { return { id: m.id, content: m.content, state: m.state || '', kind: m.kind, importance: m.importance, at: m.createdAt }; }) } };
  }
  function memRun(name, args, cid) {
    args = args && typeof args === 'object' ? args : {};
    cid = cid || String(args.character_id || '');
    if (!memOn()) return Promise.reject(new Error('「餘溫記憶」在萬物互聯裡關著'));
    if (!cid) return Promise.reject(new Error('要指定是哪一位角色的記憶'));
    if (name === 'memory.search') {
      var q = String(args.query || args.q || '').trim().slice(0, 120), n = Math.max(1, Math.min(10, args.limit | 0 || 5));
      if (!q) return Promise.reject(new Error('要給搜尋的字（query）'));
      return memList(cid).then(function (all) {
        var mind = null; try { mind = TOP.ywMind || window.ywMind || null; } catch (e) { mind = window.ywMind || null; }
        var kw = function () { return mind && mind.rank ? mind.rank(all, q, { limit: n }) : all.filter(function (m) { return String(m.content + ' ' + (m.state || '')).indexOf(q) >= 0; }).slice(0, n); };
        // 優先用向量記憶（os/vecmem.js）：意思相近也找得到；不夠的再用關鍵字補，向量那邊不能用就照舊
        var V = null; try { V = TOP.YWVecMem || window.YWVecMem || null; } catch (e) { V = window.YWVecMem || null; }
        if (!V || !V.search || (V.enabled && !V.enabled(cid))) return memOut(kw(), '沒有找到和「' + q + '」有關的記憶');
        return V.search(cid, q, { limit: n + 2 }).then(function (vh) {
          var byId = {}; all.forEach(function (m) { byId[m.id] = m; });
          var hit = [], seen = {}, chats = [];
          vh.forEach(function (h) {
            if (h.type === 'mem' && byId[h.id] && !seen[h.id] && hit.length < n) { seen[h.id] = 1; hit.push(byId[h.id]); }
            else if (h.type === 'msg' && chats.length < 2) chats.push(h);
          });
          if (hit.length < n) kw().forEach(function (m) { if (!seen[m.id] && hit.length < n) { seen[m.id] = 1; hit.push(m); } });
          var out = memOut(hit, chats.length ? '' : '沒有找到和「' + q + '」有關的記憶');
          if (chats.length) {
            // 很久以前聊過、意思相近的對話片段（不是記憶條目，標成「聊過」）
            var lines = chats.map(function (h) { var d = new Date(Number(h.at) || Date.now()); return '聊過 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (h.sender === 'user' ? '對方說' : '你說') + '「' + String(h.text).slice(0, 80) + '」'; });
            out.text = (out.text ? out.text + '\n' : '') + lines.join('\n');
            out.structured.chats = chats.map(function (h) { return { id: h.id, text: h.text, sender: h.sender === 'user' ? 'user' : 'character', at: h.at }; });
          }
          out.structured.semantic = true;
          return out;
        }, function () { return memOut(kw(), '沒有找到和「' + q + '」有關的記憶'); });
      });
    }
    if (name === 'memory.list') {
      var k = KINDS.indexOf(String(args.kind || '')) >= 0 ? String(args.kind) : '', c = Math.max(1, Math.min(20, args.limit | 0 || 6));
      return memList(cid).then(function (all) {
        var a = all.filter(function (m) { return !k || m.kind === k; }).sort(function (x, y) { return (Number(y.createdAt) || 0) - (Number(x.createdAt) || 0); }).slice(0, c);
        return memOut(a, '事件簿裡還沒有記下任何事');
      });
    }
    if (name === 'memory.add') {
      var content = String(args.content || args.text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!content) return Promise.reject(new Error('沒有內容可以記'));
      var body = { content: content, kind: KINDS.indexOf(String(args.kind || '')) >= 0 ? String(args.kind) : 'event', importance: Math.max(1, Math.min(5, args.importance | 0 || 3)), state: String(args.state || '').slice(0, 120), source: 'chat' };
      return api('/api/characters/' + encodeURIComponent(cid) + '/memories', { body: body }).then(function (m) {
        if (!m || m.id === 'mem_off') return { ok: false, text: '這位角色的長期記憶是關著的，沒有記下來（記憶館裡可以打開）' };
        mirror(cid, content);
        return { ok: true, text: '記下了：「' + content + '」', structured: { id: m.id, content: m.content } };
      });
    }
    return Promise.reject(new Error('「餘溫記憶」沒有「' + name + '」這個工具'));
  }

  /* ---------- 外部的記憶來源 ---------- */
  var SEARCHN = /(^|[_.\-])(search|query|recall|retrieve|find|lookup)([_.\-]|$)|search_memor|搜尋|搜索|查詢|回憶/i;
  var ADDN = /(^|[_.\-])(add|save|store|remember|create|insert|write|upsert)([_.\-]|$)|add_memor|記住|記下|新增/i;
  function memSources() { return servers().filter(function (s) { return s.on && s.memSrc && (s.tools || []).length && s.transport !== 'stdio' && s.transport !== 'sse'; }); }
  function memTool(s, kind) {
    var re = kind === 'add' ? ADDN : SEARCHN, ts = s.tools || [];
    return ts.filter(function (t) { return re.test(t.name) && /memor|記憶|记忆|note|fact/i.test(t.name + ' ' + (t.desc || '')); })[0] || ts.filter(function (t) { return re.test(t.name); })[0] || null;
  }
  // 照工具自己的參數表，把「要找的字／要記的內容」和「這是哪個角色的」填進去
  var QK = ['query', 'q', 'text', 'search', 'keyword', 'keywords', 'question', 'prompt', 'input'];
  var CK = ['content', 'text', 'memory', 'messages', 'message', 'data', 'input', 'note'];
  var UK = ['user_id', 'userId', 'agent_id', 'agentId', 'namespace', 'collection', 'tag', 'tags', 'session_id'];
  function argsFill(t, kind, value, cid) {
    var sc = (t && t.schema) || {}, pr = (sc.properties && typeof sc.properties === 'object') ? sc.properties : {}, req = Array.isArray(sc.required) ? sc.required : [], out = {};
    var keys = Object.keys(pr), main = (kind === 'add' ? CK : QK).filter(function (k) { return k in pr; })[0];
    if (!main) main = req.filter(function (k) { return !pr[k] || !pr[k].type || pr[k].type === 'string'; })[0] || keys[0] || (kind === 'add' ? 'content' : 'query');
    out[main] = main === 'messages' ? [{ role: 'user', content: value }] : (pr[main] && pr[main].type === 'array') ? [value] : value;
    UK.forEach(function (k) { if (k in pr && !(k in out)) out[k] = (pr[k] && pr[k].type === 'array') ? ['warmth_' + cid] : 'warmth_' + cid; });
    if (kind !== 'add') ['limit', 'top_k', 'topK', 'k', 'n'].forEach(function (k) { if (k in pr && !(k in out)) out[k] = 5; });
    return out;
  }
  // 從外部記憶的回應裡挑出一條一條的記憶（JSON 陣列、{ results: [...] }、或一行一條的文字都認得）
  function hitsOf(r) {
    var raw = r && (r.structured || null), txt = String((r && r.text) || '').trim(), out = [];
    if (!raw && /^[\[{]/.test(txt)) { try { raw = JSON.parse(txt); } catch (e) { raw = null; } }
    var arr = Array.isArray(raw) ? raw : raw && (raw.results || raw.memories || raw.items || raw.data || raw.hits);
    if (Array.isArray(arr)) arr.forEach(function (x) { var v = typeof x === 'string' ? x : x && (x.memory || x.content || x.text || x.value || x.fact || x.note); if (v) out.push(String(v)); });
    else if (txt) txt.split(/\n+/).forEach(function (l) { l = l.replace(/^\s*(?:[-*・•]|\d+[.、)])\s*/, '').trim(); if (l.length > 1) out.push(l); });
    return out.map(function (s) { return s.replace(/\s+/g, ' ').slice(0, 160); }).filter(function (s, i, a) { return s && a.indexOf(s) === i; }).slice(0, 6);
  }
  function memSearchExt(cid, query) {
    var list = memSources();
    return Promise.all(list.map(function (s) {
      var t = memTool(s, 'search');
      if (!t) return { sid: s.id, sname: s.name || 'MCP', hits: [], err: '找不到搜尋類的工具' };
      return callVia(s, t.name, argsFill(t, 'search', query, cid), { ms: 12000 }).then(function (r) {
        log({ kind: 'call', sid: s.id, tool: t.name, need: 'read', ok: r.ok, note: '記憶來源：' + hitsOf(r).length + ' 條' });
        return { sid: s.id, sname: s.name || 'MCP', hits: r.ok ? hitsOf(r) : [], err: r.ok ? '' : String(r.text || '').slice(0, 80) };
      }, function (e) { return { sid: s.id, sname: s.name || 'MCP', hits: [], err: (e && e.message) || '連不上' }; });
    }));
  }
  function mirror(cid, content) {
    servers().filter(function (s) { return s.on && s.memSrc && s.memWrite; }).forEach(function (s) {
      var t = memTool(s, 'add'); if (!t) return;
      callVia(s, t.name, argsFill(t, 'add', content, cid), { ms: 12000 }).then(function (r) {
        log({ kind: 'call', sid: s.id, tool: t.name, need: 'cart', ok: r.ok, note: '同步寫入記憶來源' });
      }, function (e) { log({ kind: 'call', sid: s.id, tool: t.name, need: 'cart', ok: false, note: '同步寫入失敗：' + ((e && e.message) || '') }); });
    });
  }
  var MEM = {
    id: MEMID, name: '餘溫記憶', desc: '餘溫自己的長期記憶（事件簿、記憶館），包成本機 MCP 服務', tools: MEMT,
    on: memOn, setOn: setMemOn, run: memRun,
    sources: memSources, searchExt: memSearchExt, toolOf: memTool
  };

  window.WMCP = {
    PERMS: PERMS, ALWAYS: ALWAYS, STATES: ST, PROTO: PROTO,
    ready: ready, relay: fn,
    connect: connect, list: list, call: call, run: run, rpc: rpc, callVia: callVia, direct: directRpc,
    servers: servers, server: server, putServer: putServer, delServer: delServer, tools: tools,
    perms: perms, setPerm: setPerm, gate: gate, needOf: needOf,
    userOnly: userOnly, moderate: moderate, fixedArgs: fixedArgs, argsFor: argsFor, targets: targets,
    tasks: tasks, task: task, upTask: upTask, clearTasks: clearTasks,
    log: log, logs: logs, clearLogs: clearLogs,
    role: { LEVELS: LV, DEL: DEL, level: level, setLevel: setLevel, gate: roleGate, sensitive: sensitive, maxLv: maxLv, roles: roles },
    chatOn: chatOn, setChatOn: setChatOn,
    MEM: MEM
  };
})();

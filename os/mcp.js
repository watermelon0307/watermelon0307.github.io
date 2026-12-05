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
   金鑰（auth）也存在這台裝置上，不會上傳到餘溫自己的伺服器；換一台裝置要重新填。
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
  var READV = /^(get|list|read|fetch|search|find|query|lookup|check|show|view|describe|wait|poll|screenshot)[_\-\s]/i;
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
  var USERN = /^(login|logout|log_out|sign_?in|sign_?out)([_\-]|$)|qr_?code|(^|[_\-])(wake|timers?)([_\-]|$)/i;
  function userOnly(t) { return USERN.test(String((t && t.name) || '')); }
  function moderate(t) { return MODN.test(String((t && t.name) || '')); }
  function needOf(t) {
    var a = (t && t.annotations) || {};
    var nm = String((t && t.name) || '');
    var s = nm + ' ' + String((t && t.description) || '');
    if (MODN.test(nm)) return 'post';
    if (POSTN.test(nm)) return RULES[0][1].test(s) ? 'pay' : 'post';   // 傳紅包、轉帳：照付款算
    // get_video_comments、read_messages 這種：名字就是在讀，說明裡出現「評論」「私信」不代表它會發出去。
    // 對方自己說它會改東西（readOnlyHint === false），或沾到錢，就不走這條捷徑。
    if (READV.test(nm) && !MONEY.test(s)) {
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
    { tool: /^wait_for_reply$/, prop: 'timeout', why: '最多等 20 秒', set: function (sc, args) { var v = Number(args && args.timeout); return { timeout: v > 0 && v < 20 ? v : 20 }; } }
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
  var TOK = ['to', 'to_user', 'to_users', 'contact_name', 'target', 'targets', 'recipient', 'recipients', 'user_id', 'group_id', 'chat_id', 'friend', 'friends'];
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

  window.WMCP = {
    PERMS: PERMS, ALWAYS: ALWAYS, STATES: ST, PROTO: PROTO,
    ready: ready, relay: fn,
    connect: connect, list: list, call: call, run: run, rpc: rpc,
    servers: servers, server: server, putServer: putServer, delServer: delServer, tools: tools,
    perms: perms, setPerm: setPerm, gate: gate, needOf: needOf,
    userOnly: userOnly, moderate: moderate, fixedArgs: fixedArgs, argsFor: argsFor, targets: targets,
    tasks: tasks, task: task, upTask: upTask, clearTasks: clearTasks,
    log: log, logs: logs, clearLogs: clearLogs
  };
})();

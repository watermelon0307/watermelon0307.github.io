/* 餘溫 WARMTH · 身分中心（os/Identity.html）
 *
 * 切換身分、建立小號（身分建立器）、管理、身分詳情、刪除與復原、切換偏好、操作紀錄。
 * 全部經過 window.YWIdn（../yw-idn.js）：伺服器的 warmth_idn_* 函式確認帳號與 identity_id，這裡只負責顯示與輸入。
 * 沒登入雲端帳號時不顯示任何身分，只誠實說明要先登入。這一頁沒有任何示範資料。
 *
 * 可以用網址的 # 直接打開某個畫面：#switch、#create、#manage、#id/<identity_id>、#deleted、#prefs（另有 #audit、#del/<id>）。
 * 建立中的草稿存在 localStorage `yw.idn.draft`（帳號層級，所有身分共用；PIN 不存）。
 */
(function () {
  'use strict';
  var I = window.YWIdn || null;
  var WOS = window.WOS || null;
  function $(id) { return document.getElementById(id); }
  var root = $('idn'), view = $('idnview'), foot = $('idnfoot'), sheetWrap = $('idnsheet'), toastEl = $('idntoast');
  var ttlEl = $('idnttl'), rightEl = $('idnright');
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var DKEY = 'yw.idn.draft';
  var HRE = /^[a-z0-9_]{3,20}$/;

  // ---------------------------------------------------------------- 小工具
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } }
  function uid() { try { var j = JSON.parse(lsGet('yowen_supabase_auth_v1') || 'null'); return (j && j.user && j.user.id) || ''; } catch (e) { return ''; } }
  function uuid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* 舊瀏覽器 */ }
    var b = new Uint8Array(16); try { crypto.getRandomValues(b); } catch (e) { for (var i = 0; i < 16; i++) b[i] = Math.random() * 256 | 0; }
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function chars(s) { return Array.from(String(s == null ? '' : s)); }
  function len(s) { return chars(s).length; }
  function cut(s, n) { return chars(s).slice(0, n).join(''); }
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function pad(n) { return ('0' + n).slice(-2); }
  function fmtDate(t) { var d = new Date(t); return isNaN(d) ? '' : d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function fmtTime(t) { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function daysLeft(t) { var x = new Date(t) - Date.now(); return isNaN(x) ? 0 : Math.max(0, Math.ceil(x / 864e5)); }
  function fmtBytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function noop() {}

  var IC = {
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', list: 'M5 7h14M5 12h14M5 17h9', chev: 'M9 5l7 7-7 7',
    lock: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9h-13zM12 14.5v2', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
    pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
    trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5', archive: 'M4 5h16v4H4zM5.5 9v10h13V9M10 13h4',
    restore: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4', clock: 'M12 7.5V12l3 2M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z',
    copy: 'M8.5 8.5h10.5v11.5H8.5zM5 15.5V4h10.5', dl: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
    star: 'M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8z', crown: 'M4.5 17.5 3.5 8l5 4 3.5-6.5L15.5 12l5-4-1 9.5zM5.5 20.5h13',
    pause: 'M9 6v12M15 6v12', play: 'M8 5.5 18.5 12 8 18.5z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
    swap: 'M5 8h13l-3.5-3.5M19 16H6l3.5 3.5', spark: 'M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.6 2.6M15.4 15.4 18 18M6 18l2.6-2.6M15.4 8.6 18 6',
    file: 'M7 3.5h7l5 5v12H7zM14 3.5v5h5M10 13h6M10 16.5h6', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
    cloud: 'M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.3A3.4 3.4 0 0 0 7 18.5z', shield: 'M12 3.5l7 2.8v5.6c0 4.3-2.9 7.3-7 8.6-4.1-1.3-7-4.3-7-8.6V6.3z',
    refresh: 'M19.5 11A7.5 7.5 0 1 0 17.3 16.3M19.5 5v6h-6', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    chat: 'M4.5 6h15v10h-8l-4 3.5V16h-3z', brain: 'M9 4.5a3 3 0 0 0-3 3 3 3 0 0 0-1.5 5.3A3 3 0 0 0 9 17.5V4.5zM15 4.5a3 3 0 0 1 3 3 3 3 0 0 1 1.5 5.3 3 3 0 0 1-4.5 4.7V4.5z',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3 5.5',
    grid: 'M5 5h5.5v5.5H5zM13.5 5H19v5.5h-5.5zM5 13.5h5.5V19H5zM13.5 13.5H19V19h-5.5z', home: 'M4 11 12 4.5l8 6.5M6 9.5V19.5h12V9.5M10 19.5v-5h4v5',
    book: 'M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h10.5', life: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    coin: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.5 9.5h4a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4h4M12 7.5v1.8M12 17.5v-1.5', gift: 'M4.5 9h15v3.5h-15zM6 12.5v7.5h12v-7.5M12 9v11M12 9S10.5 4.5 8 5.5 9 9 12 9zM12 9s1.5-4.5 4-3.5S15 9 12 9z',
    palette: 'M12 20.5a8.5 8.5 0 1 1 8.5-8.5c0 2.4-2 3-3.5 3H15a2 2 0 0 0-1.4 3.4A1.5 1.5 0 0 1 12 20.5zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
    feather: 'M19 5c-6 0-11 4-11 10v4M8 15h6M5 19l3-4M19 5c0 5-3 9-8 10', moon: 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z',
    brush: 'M14.5 4.5l5 5-8 8-5-5zM6.5 12.5 4 20l7.5-2.5', mask: 'M3.5 7c3-1.5 14-1.5 17 0 0 6-3 11-8.5 11S3.5 13 3.5 7zM8 10.5h2.5M13.5 10.5H16',
    scroll: 'M7 4.5h11v12a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-1.5h11M7 4.5a2 2 0 0 0-2 2V16M10 8.5h5M10 12h5', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    eyeoff: 'M4 4l16 16M10 6c.6-.1 1.3-.2 2-.2 6 0 9.5 6.2 9.5 6.2a17 17 0 0 1-2.7 3.4M6.5 7.6A16 16 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.7 0 3.2-.5 4.4-1.2',
    globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c2.3 2.3 3.5 5.2 3.5 8.5s-1.2 6.2-3.5 8.5c-2.3-2.3-3.5-5.2-3.5-8.5S9.7 5.8 12 3.5z',
    bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M16 9.5h4M4 14.5h4M16 14.5h4',
    hand: 'M12 3.5v8M12 11.5l-4.5 4.5M12 11.5l4.5 4.5M5 20.5h14', disk: 'M5 4.5h11l3 3v12H5zM8 4.5v5h7v-5M8 20v-5h8v5',
    camera: 'M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', arrow: 'M5 12h14M13 6l6 6-6 6', sort: 'M8 5v14M8 5 4.5 8.5M8 5l3.5 3.5M16 19V5M16 19l-3.5-3.5M16 19l3.5-3.5'
  };

  // ---------------------------------------------------------------- 錯誤代碼
  var ERR = {
    IDN_AUTH: '登入狀態已過期，請重新登入雲端帳號後再試',
    IDN_NET: '連不上伺服器，請檢查網路後再試',
    IDN_MISSING: '伺服器的身分功能還沒有啟用（後端尚未部署完成），請稍後再試',
    IDN_NOT_FOUND: '找不到這個身分，可能已經在別的裝置刪除了',
    IDN_HANDLE_BAD: '專屬 ID 要 3–20 個字元，只能用小寫英文、數字和底線',
    IDN_HANDLE_TAKEN: '這個專屬 ID 已經有人使用，換一個試試',
    IDN_PRIMARY: '主身分不能這樣操作：要先把主身分轉移給別的身分',
    IDN_LAST: '這是最後一個可以使用的身分，不能刪除',
    IDN_CONFIRM: '輸入的暱稱和這個身分不一致',
    IDN_STATUS: '這個身分目前的狀態不能這樣操作，重新整理後再試',
    IDN_PIN: 'PIN 不正確',
    IDN_PIN_LOCKED: 'PIN 錯誤太多次，已暫時鎖住，請 15 分鐘後再試',
    IDN_EXPIRED: '已經超過復原期限，無法復原',
    IDN_BUSY: '正在切換身分，請稍候'
  };
  function errMsg(e) {
    var c = e && e.code;
    if (c === 'IDN_LIMIT') return '身分數量已達上限（' + maxN() + ' 個，已封存的也算在內）。先刪除不用的身分再建立。';
    if ((c === 'IDN_PIN' || c === 'IDN_PIN_LOCKED') && e.message && e.message !== c && /PIN/.test(e.message)) return e.message;
    if (c === 'IDN_BAD') return '資料格式不正確' + (e.message && e.message !== c ? '：' + e.message : '');
    return ERR[c] || (e && e.message) || '發生錯誤，請再試一次';
  }

  // ---------------------------------------------------------------- 提示
  var tT = 0;
  function toast(m, kind) {
    toastEl.textContent = m; toastEl.className = 'idn-toast on' + (kind ? ' ' + kind : '');
    clearTimeout(tT); tT = setTimeout(function () { toastEl.className = 'idn-toast'; }, kind === 'bad' ? 4200 : 2800);
  }

  // ---------------------------------------------------------------- 身分資料（YWIdn 的快取）
  function online() { try { return !!(I && typeof I.online === 'function' && typeof I.rpc === 'function' && I.online()); } catch (e) { return false; } }
  function stv() { var s = null; try { s = I && I.state ? I.state() : null; } catch (e) { s = null; } return s && s.acct && s.acct === uid() && Array.isArray(s.list) ? s : null; }
  function all() { var s = stv(); return ((s && s.list) || []).map(disp); }
  function find(id) { var L = all(); for (var i = 0; i < L.length; i++) if (L[i].identity_id === id) return L[i]; return null; }
  function cur() { if (!stv()) return null; var a = null; try { a = I.active(); } catch (e) { a = null; } return disp(a); }
  function primaryId() { var s = stv(); return (s && s.primary) || null; }
  function maxN() { var s = stv(); return (s && s.max) || 20; }
  function restoreDays() { var s = stv(); return (s && +s.restore_days) || 30; }
  function prefs() { var s = stv(); return (s && s.prefs) || {}; }
  function isLive(d) { return !!d && (d.status === 'active' || d.status === 'suspended'); }
  function isActive(d) { var a = cur(); return !!(a && d && a.identity_id === d.identity_id); }
  function ordered(L) {
    return L.slice().sort(function (a, b) {
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (a.sort || 0) - (b.sort || 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
  }
  function used() { return all().filter(function (d) { return d.status !== 'deleted' && d.status !== 'purged'; }).length; }
  function locked(d) { return !!(d && (d.has_pin || (d.privacy && d.privacy.lock))); }
  // 上鎖、這台裝置又沒有用 PIN 解鎖的身分：伺服器只給遮蔽過的資料（redacted：沒有暱稱、ID、頭像、人設……），
  // 畫成「上鎖的身分」。顯示用的名字與 ID 是固定的字，不是真的資料
  var LOCKED_NAME = '上鎖的身分', LOCKED_AT = '••••••';
  function hidden(d) { return !!(d && d.redacted); }
  function disp(d) { return hidden(d) ? Object.assign({}, d, { nickname: LOCKED_NAME, handle: LOCKED_AT }) : d; }

  var TYPES = [
    ['daily', '日常小號', '平常聊天、記錄生活的另一個你', IC.sun],
    ['oc', 'OC 身分', '用自己的原創角色身分生活', IC.feather],
    ['dream', '夢設身分', '和喜歡的角色在一起的夢設', IC.moon],
    ['creator', '創作者身分', '發表作品、經營創作', IC.brush],
    ['anon', '匿名身分', '不想被認出來的時候', IC.mask],
    ['story', '劇情身分', '專門用來跑劇情與角色扮演', IC.scroll]
  ];
  var TYPE_NAME = { main: '主身分', daily: '日常小號', oc: 'OC 身分', dream: '夢設身分', creator: '創作者身分', anon: '匿名身分', story: '劇情身分', standalone: '獨立帳號' };
  function typeName(t) { return TYPE_NAME[t] || '身分'; }
  var MODES = [
    ['public', '公開', '個人頁所有人都看得到', IC.globe],
    ['private', '私人', '只有你允許的人看得到', IC.lock],
    ['hidden', '隱藏', '不出現在搜尋與推薦裡', IC.eyeoff]
  ];
  var MODE_NAME = { public: '公開', private: '私人', hidden: '隱藏' };

  // ---------------------------------------------------------------- 同步
  var SY = { st: 'idle', err: null, done: false };
  function sync() {
    if (!online()) { render(); return Promise.resolve(); }
    SY.st = 'loading'; SY.err = null;
    if (!stv()) render(); else paintSync();
    return I.refresh().then(function () { SY.st = 'ok'; SY.done = true; scheduleRender(true); }, function (e) { SY.st = 'err'; SY.err = e; scheduleRender(true); });
  }
  function paintSync() { var el = $('idnsync'); if (el) el.outerHTML = syncHTML(); }
  function syncHTML() {
    if (SY.st === 'err') return '<div id="idnsync" class="idn-sync bad" role="alert"><span>無法同步最新資料：' + esc(errMsg(SY.err)) + '</span><button type="button" class="idn-link" data-a="retry">重試</button></div>';
    if (SY.st === 'loading') return '<div id="idnsync" class="idn-sync" role="status"><span><i class="idn-spin" aria-hidden="true"></i>正在同步…</span></div>';
    return '<div id="idnsync" hidden></div>';
  }
  var rT = 0;
  function scheduleRender(force) {
    clearTimeout(rT);
    rT = setTimeout(function () {
      // 正在填的表單（已經畫出來了）不要被背景更新洗掉，只更新同步狀態
      if (SHOWN === hashOf(R) && (R.name === 'create' || (R.name === 'del' && DEL.confirm) || (R.name === 'id' && edDirty()))) { paintSync(); return; }
      var y = view.scrollTop; render(); view.scrollTop = y;
    }, 30);
  }

  // ---------------------------------------------------------------- 路由
  var META = {
    'switch': '切換身分', create: '建立新身分', manage: '管理所有身分',
    id: '身分詳情', del: '刪除身分', deleted: '最近刪除',
    prefs: '切換偏好', audit: '操作紀錄'
  };
  var R = { name: 'switch', arg: '' }, STACK = [];
  function parse(h) {
    h = String(h || '').replace(/^#\/?/, '');
    var m = /^(id|del)\/([0-9a-fA-F-]{36})$/.exec(h);
    if (m) return { name: m[1], arg: m[2].toLowerCase() };
    return { name: META[h] && h !== 'id' && h !== 'del' ? h : 'switch', arg: '' };
  }
  function hashOf(r) { return r.arg ? r.name + '/' + r.arg : r.name; }
  function show(r, push) {
    if (push) STACK.push(R);
    R = r;
    try { history.replaceState(null, '', '#' + hashOf(r)); } catch (e) { /* 略過 */ }
    closeSheet(true);
    render(true);
    view.scrollTop = 0;
  }
  function go(name, arg) { show({ name: name, arg: arg || '' }, true); }
  function back() {
    if (!sheetWrap.hidden) { closeSheet(); return; }
    if (STACK.length) { R = STACK.pop(); try { history.replaceState(null, '', '#' + hashOf(R)); } catch (e) { /* 略過 */ } render(true); view.scrollTop = 0; return; }
    if (WOS && typeof WOS.back === 'function') WOS.back(); else if (history.length > 1) history.back();
  }
  window.addEventListener('hashchange', function () {
    var r = parse(location.hash);
    if (hashOf(r) === hashOf(R)) return;
    STACK = []; R = r; closeSheet(true); render(true); view.scrollTop = 0;
  });

  // ---------------------------------------------------------------- 畫面
  var BAR = false;   // 這個畫面沒有宋體大標（身分詳情、未登入、讀取失敗）：頂欄的小標題一直顯示
  function render(anim) {
    var m = META[R.name] || META['switch'];
    ttlEl.textContent = m;
    rightEl.innerHTML = '';
    setFoot('');
    BAR = false;
    var html;
    SHOWN = '';
    if (!online()) html = offlineHTML();
    else if (!stv()) html = SY.st === 'err' ? errorHTML(SY.err) : skeletonHTML(m);
    else { html = syncHTML() + (SCREENS[R.name] || SCREENS['switch'])(); SHOWN = hashOf(R); }
    root.classList.toggle('bar-ttl', BAR);
    view.innerHTML = '<div class="idn-col' + (anim && !REDUCED ? ' anim' : '') + '">' + html + '</div>';
    var p = POST; POST = []; p.forEach(function (f) { try { f(); } catch (e) { console.warn(e); } });
    onScroll();
  }
  var POST = [], SHOWN = '';
  function after(f) { POST.push(f); }
  function setFoot(html) {
    foot.innerHTML = html ? '<div class="idn-foot-in">' + html + '</div>' : '';
    foot.hidden = !html; root.classList.toggle('has-foot', !!html);
  }
  // 內容捲上來之後，頂欄變成磨砂白、小標題淡入
  function onScroll() { root.classList.toggle('scrolled', view.scrollTop > 24); }
  view.addEventListener('scroll', onScroll, { passive: true });

  // 螢幕鍵盤：iPhone 的鍵盤不會把頁面變矮，只會蓋住下面一截。量出這一頁被蓋住多少（看最上層視窗的可視區域），
  // 寫進 --kb，底部操作列與面板就讓到鍵盤上面——數字鍵盤沒有「完成」鍵，主要按鈕一定要一直按得到。
  // 只在這一頁有輸入框在打字時才算；Android 的鍵盤會直接把頁面變矮，量出來是 0，不受影響。
  (function () {
    var T = window, VV = null, KB = 0, VT = 0, raf = 0;
    try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
    try { VV = T.visualViewport || null; } catch (e) { VV = null; }
    if (!VV || !VV.addEventListener) return;
    function typing() { var el = document.activeElement; return !!el && root.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|file|button)$/.test(el.type || ''); }
    function measure() {
      raf = 0;
      var kb = 0, vt = 0;
      try {
        if (typing() && !(VV.scale > 1.01)) {
          var top = 0, bottom = T.innerHeight, sc = 1;
          if (window !== T && window.frameElement) {      // 這一頁（iframe）在最上層視窗的位置；外殼把它縮放時一起換算
            var r = window.frameElement.getBoundingClientRect(), w = window.parent;
            top = r.top; bottom = r.bottom; sc = r.height / window.innerHeight || 1;
            while (w !== T && w.frameElement) { var y = w.frameElement.getBoundingClientRect().top; top += y; bottom += y; w = w.parent; }
          }
          kb = Math.round((bottom - (VV.offsetTop + VV.height)) / sc);
          vt = Math.round((VV.offsetTop - top) / sc);
          if (kb < 60) kb = 0;
          kb = Math.min(kb, Math.round(window.innerHeight * .7));
          vt = kb ? Math.max(0, Math.min(vt, Math.round(window.innerHeight * .5))) : 0;
        }
      } catch (e) { kb = 0; vt = 0; }
      if (kb !== KB || vt !== VT) {
        KB = kb; VT = vt;
        root.style.setProperty('--kb', kb + 'px'); root.style.setProperty('--vt', vt + 'px');
        root.classList.toggle('kb-on', kb > 0);
      }
      if (typing()) reveal();
    }
    // 底部操作列（或面板底的按鈕）讓上來之後，正在打的那一格不能被它蓋住
    function reveal() {
      var el = document.activeElement, sh = sheetWrap.hidden ? null : sheetWrap.querySelector('.idn-sheet'), box, lim;
      if (sh && sh.contains(el)) { var bt = sh.querySelector('.idn-sh-btns'); box = sh; lim = (bt ? bt.getBoundingClientRect().top : sh.getBoundingClientRect().bottom) - 12; }
      else if (view.contains(el)) { box = view; lim = root.getBoundingClientRect().bottom - KB - (foot.hidden ? 0 : foot.offsetHeight) - 16; }
      else return;
      var r = el.getBoundingClientRect();
      if (r.bottom > lim) box.scrollTop += Math.round(r.bottom - lim);
    }
    function queue() { if (!raf) raf = requestAnimationFrame(measure); }
    VV.addEventListener('resize', queue); VV.addEventListener('scroll', queue);
    document.addEventListener('focusin', function () { queue(); setTimeout(queue, 360); });
    document.addEventListener('focusout', function () { setTimeout(queue, 60); setTimeout(queue, 360); });
    window.addEventListener('pagehide', function () { try { VV.removeEventListener('resize', queue); VV.removeEventListener('scroll', queue); } catch (e) { /* 略過 */ } });
  })();

  // 頁首：宋體大標＋一句說明；區塊小標：一行灰字（可帶數字與右側的文字鈕）
  function head(t, lede) { return '<header class="idn-head"><h1>' + t + '</h1>' + (lede ? '<p>' + lede + '</p>' : '') + '</header>'; }
  function sec(t, n, extra) { return '<div class="idn-sec"><b>' + t + '</b>' + (n != null && n !== '' ? '<span>' + n + '</span>' : '') + (extra || '') + '</div>'; }

  function offlineHTML() {
    BAR = true;
    return '<section class="idn-state">' +
      '<i class="idn-state-ic" aria-hidden="true">' + svg(IC.cloud) + '</i>' +
      '<h2>登入雲端帳號後才能使用身分與小號</h2>' +
      '<p>身分清單與 PIN 都存在你的雲端帳號裡。這台裝置現在沒有登入（或登入已經過期），所以這裡不會顯示任何身分。</p>' +
      '<p class="sm">登入後會自動建立你的主身分，之後可以再建立小號。</p>' +
      '<button type="button" class="idn-btn ghost" data-a="recheck">我已經登入了，重新檢查</button>' +
      '</section>';
  }
  function skeletonHTML(t) {
    return head(t) + '<div class="idn-card idn-skcard" aria-hidden="true"><i class="idn-sk av"></i><i class="idn-sk l1"></i><i class="idn-sk l2"></i><i class="idn-sk l3"></i></div>' +
      '<div class="idn-stack idn-skstack" aria-hidden="true">' + [1, 2, 3].map(function () { return '<div class="idn-card slim idn-skrow"><i class="idn-sk av s"></i><div><i class="idn-sk l1"></i><i class="idn-sk l2"></i></div></div>'; }).join('') + '</div>' +
      '<p class="idn-fine center" role="status">正在讀取你的身分…</p>';
  }
  function errorHTML(e, title) {
    BAR = true;
    return '<section class="idn-state"><h2>' + (title || '讀不到你的身分清單') + '</h2><p>' + esc(errMsg(e)) + '</p>' +
      '<button type="button" class="idn-btn" data-a="retry">重試</button></section>';
  }
  // 空狀態：一句宋體標題＋一句說明＋（有的話）一個動作
  function emptyHTML(title, text, action) {
    return '<div class="idn-state slim"><h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + (action || '') + '</div>';
  }

  // 圖片網址只接受圖片 data URL 或 https（避免把奇怪的字串塞進樣式）
  function safeImg(u) {
    u = String(u || '');
    return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u) || /^https:\/\/[^\s"'()<>\\]+$/.test(u) ? u : '';
  }
  // 色調：由 identity_id 決定（FNV-1a → 8 個低飽和色相之一）。沒有封面時卡片上緣的淡水彩暈、沒有頭像時頭像的底色都用它；
  // 飽和度與明度在 identity.css（--ws／--wl*，「夜」另有一組）。外殼的快速切換底板照這個函式算，就會是同一張卡。
  var HUES = [208, 222, 244, 266, 192, 164, 34, 348];
  function tone(id) {
    var s = String(id || ''), h = 2166136261, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    if (!s) return '';                 // 還沒有 id（建立中的預覽）：用 identity.css 的 --h0，跟著系統配色走
    var hue = HUES[h % HUES.length], d = 14 + (h >>> 8) % 14;
    return '--h:' + hue + ';--h2:' + (hue + d) % 360 + ';--h3:' + (hue + 360 - d) % 360 + ';--x1:' + (8 + (h >>> 12) % 30) + '%;--x2:' + (68 + (h >>> 17) % 28) + '%';
  }
  function av(d, size) {
    if (hidden(d)) return '<span class="idn-av lk" style="' + esc('--s:' + size + 'px;' + tone(d.identity_id)) + '" aria-hidden="true">' + svg(IC.lock) + '</span>';
    var u = safeImg(d && d.avatar), n = String((d && d.nickname) || '').trim();
    var st = '--s:' + size + 'px;' + tone(d && d.identity_id) + (u ? ';background-image:url(' + u + ')' : '');
    return '<span class="idn-av" style="' + esc(st) + '" aria-hidden="true">' + (u ? '' : esc(chars(n)[0] || '·')) + '</span>';
  }
  function coverStyle(m) { var u = safeImg(m && m.cover); return u ? ' style="' + esc('background-image:url(' + u + ')') + '"' : ''; }
  // 類型：卡片上唯一的襯線小型大寫（MAIN · 主身分、OC · 原創…）
  var KICK = { main: ['Main', '主身分'], daily: ['Daily', '日常'], oc: ['OC', '原創'], dream: ['Dream', '夢設'], creator: ['Creator', '創作'], anon: ['Anon', '匿名'], story: ['Story', '劇情'], standalone: ['Solo', '獨立'] };
  function kicker(t) { var k = KICK[t]; return k ? '<span class="idn-kicker">' + k[0] + '<i>·</i>' + k[1] + '</span>' : ''; }
  var LOCK_MARK = '<span role="img" aria-label="用 PIN 上鎖" title="用 PIN 上鎖">' + svg(IC.lock) + '</span>';
  // 狀態：一行小字。使用中＝主色小圓點；停用、封存＝文字；上鎖＝細線圖示
  function marksHTML(d, opt) {
    opt = opt || {};
    var s = stv(), h = '';
    if (isActive(d)) h += '<span class="on"><i></i>使用中</span>';
    if (opt.full && s && s.default_identity === d.identity_id) h += '<span>預設登入</span>';
    if (d.status === 'suspended') h += '<span class="warn">已停用</span>';
    if (d.status === 'archived') h += '<span class="warn">已封存</span>';
    if (d.status === 'deleted') h += '<span class="warn">已刪除</span>';
    if (opt.full && d.pinned) h += '<span>' + svg(IC.pin) + '已釘選</span>';
    if (locked(d)) h += opt.full ? '<span>' + svg(IC.lock) + 'PIN 上鎖</span>' : LOCK_MARK;
    return h;
  }
  function tagsLine(d) {
    var t = (d.profile && Array.isArray(d.profile.tags) ? d.profile.tags : []).slice(0, 5);
    return t.length ? '<p class="idn-tags">' + t.map(function (x) { return '#' + esc(x); }).join('　') + '</p>' : '';
  }
  // 身分卡（大）：上緣是封面或同色調的淡水彩暈，圓頭像壓在交界；類型小標、宋體名字、@ID、簡介、最後一行狀態
  // opt.edit：頭像與封面可以點了換圖（建立器的「基本資料」、身分詳情）；opt.preview：建立器／詳情的即時預覽
  function cardHTML(d, opt) {
    opt = opt || {};
    var cv = safeImg(d.cover), mk = opt.marks != null ? opt.marks : marksHTML(d, { full: !!opt.full });
    var who = opt.edit
      ? '<label class="idn-avpick">' + av(d, 72) + '<input type="file" accept="image/*" data-file="avatar" aria-label="上傳頭像"><i class="idn-cam" aria-hidden="true">' + svg(IC.camera) + '</i></label>'
      : av(d, 72);
    return '<section class="idn-card big" style="' + esc(tone(d.identity_id)) + '"' + (opt.preview ? ' data-preview="' + opt.preview + '"' : '') + '>' +
      '<div class="idn-plate' + (cv ? ' img' : '') + '"' + coverStyle(d) + '></div>' +
      (opt.edit ? '<label class="idn-coverpick">' + svg(IC.image) + (cv ? '更換封面' : '加上封面') + '<input type="file" accept="image/*" data-file="cover" aria-label="上傳封面"></label>' : '') +
      '<div class="idn-card-in"><div class="idn-card-top">' + who + kicker(d.identity_type) + '</div>' +
      '<h2 class="idn-name' + (d.nickname ? '' : ' ph') + (wide(d.nickname) > 12 ? ' long' : '') + '">' + esc(d.nickname || '未命名') + '</h2>' +
      '<p class="idn-at">@' + esc(d.handle || 'your_id') + '</p>' +
      (d.bio && opt.bio !== false ? '<p class="idn-bio">' + esc(d.bio) + '</p>' : '') +
      (opt.tags ? tagsLine(d) : '') +
      (mk ? '<div class="idn-marks">' + mk + '</div>' : '') +
      '</div></section>';
  }
  // 名字的視覺寬度（全形算 1、半形約 .56），用來決定長名字要不要換排法
  function wide(s) { return chars(s).reduce(function (n, c) { return n + (c.charCodeAt(0) > 0x2e7f ? 1 : .56); }, 0); }
  // 窄卡與面板共用的兩行字：名字｜類型小標，@ID｜狀態。名字長的時候名字獨佔第一行，類型退到第二行，誰也不擠誰
  function slimTx(d, mk) {
    var long = wide(d.nickname) > 8, k = kicker(d.identity_type);
    return '<span class="idn-slim-tx"><span class="idn-slim-l"><b class="idn-name' + (d.nickname ? '' : ' ph') + '">' + esc(d.nickname || '未命名') + '</b>' + (long ? '' : k) + '</span>' +
      '<span class="idn-slim-l two"><small>@' + esc(d.handle || 'your_id') + '</small>' + (long ? k : '') + (mk ? '<span class="idn-marks">' + mk + '</span>' : '') + '</span></span>';
  }
  // 身分卡（窄）。opt.peek：切換畫面用，點了展開，露出簡介與「切換到這個身分」
  function slimHTML(d, opt) {
    opt = opt || {};
    var id = esc(d.identity_id || ''), mk = opt.marks != null ? opt.marks : marksHTML(d);
    var hd = av(d, 44) + slimTx(d, mk);
    if (!opt.peek) return '<div class="idn-card slim tint" style="' + esc(tone(d.identity_id)) + '"' + (opt.preview ? ' data-preview="' + opt.preview + '"' : '') + '><div class="idn-plate"></div><div class="idn-slim-hd">' + hd + '</div></div>';
    var open = S.peek === d.identity_id, cv = safeImg(d.cover);
    return '<div class="idn-card slim' + (open ? ' open' : '') + '" data-card="' + id + '" data-no-press style="' + esc(tone(d.identity_id)) + '">' +
      '<div class="idn-plate' + (cv ? ' img' : '') + '"' + coverStyle(d) + '></div>' +
      '<button type="button" class="idn-slim-hd" data-a="peek" data-id="' + id + '" aria-expanded="' + open + '">' + hd + '</button>' +
      '<div class="idn-slim-more"><div class="idn-slim-in">' + (d.bio ? '<p class="idn-bio">' + esc(d.bio) + '</p>' : '') +
      '<div class="idn-slim-act"><button type="button" class="idn-btn" data-a="switch" data-id="' + id + '">切換到這個身分</button>' +
      '<button type="button" class="idn-btn text" data-a="open" data-id="' + id + '">查看資料</button></div></div></div></div>';
  }
  // 名字後面的小鎖要跟最後一個字黏在一起，不能自己掉到下一行（照字素切，表情符號不會被切壞）
  function nameLock(n) {
    try {
      if (window.Intl && Intl.Segmenter) {
        var g = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(n)), function (x) { return x.segment; }), last = g.pop() || '';
        return esc(g.join('')) + '<span class="idn-nb">' + esc(last) + LOCK_MARK + '</span>';
      }
    } catch (e) { /* 略過 */ }
    return esc(n) + LOCK_MARK;
  }
  // 編排清單的一列（管理）：頭像、宋體名字、@ID · 類型 · 狀態；整列點了進身分詳情
  function rowHTML(d, opt) {
    opt = opt || {};
    var meta = ['<span class="h">@' + esc(d.handle || '') + '</span>'];
    if (opt.sub && !opt.compact) meta.push('<span>' + opt.sub + '</span>');
    if (isActive(d)) meta.push('<span class="on">使用中</span>');
    if (d.status === 'suspended') meta.push('<span class="warn">已停用</span>');
    if (d.pinned && !opt.compact) meta.push('<span>已釘選</span>');
    return '<div class="idn-row" data-no-press><button type="button" class="idn-row-main" data-a="' + (opt.a || 'open') + '" data-id="' + esc(d.identity_id) + '">' + av(d, 44) +
      '<span class="idn-row-tx"><b class="idn-name">' + (locked(d) ? nameLock(d.nickname || '未命名') : esc(d.nickname || '未命名')) + '</b><small class="idn-meta">' + meta.join('') + '</small></span>' +
      (opt.tail ? '' : '<span class="idn-row-go">' + svg(IC.chev) + '</span>') + '</button>' +
      (opt.tail ? '<span class="idn-row-tail">' + opt.tail + '</span>' : '') + '</div>';
  }
  function navRow(a, icon, title, sub, extra, cls) {
    return '<button type="button" class="idn-nav' + (cls ? ' ' + cls : '') + '" data-no-press ' + a + '><span class="idn-nav-ic">' + svg(icon) + '</span><span class="idn-row-tx"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (extra || '') + '<span class="idn-row-go">' + svg(IC.chev) + '</span></button>';
  }
  function staticRow(icon, title, sub, extra) {
    return '<div class="idn-nav static"><span class="idn-nav-ic">' + svg(icon) + '</span><span class="idn-row-tx"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (extra || '') + '</div>';
  }
  function tog(k, on, title, sub, dis) {
    return '<button type="button" class="idn-tog" role="switch" data-no-press aria-checked="' + !!on + '" data-a="tog" data-k="' + k + '"' + (dis ? ' disabled' : '') + '><span class="idn-row-tx"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="idn-sw" aria-hidden="true"></i></button>';
  }

  var SCREENS = {};

  // ================================================================ 1. 切換身分
  SCREENS['switch'] = function () {
    var a = cur();
    var L = ordered(all().filter(function (d) { return isLive(d) && (!a || d.identity_id !== a.identity_id); }));
    rightEl.innerHTML = '<button type="button" class="idn-round" data-a="go" data-to="manage" aria-label="管理所有身分">' + svg(IC.gear) + '</button>';
    if (S.peek && !L.some(function (d) { return d.identity_id === S.peek; })) S.peek = '';
    var h = head('切換身分', '每個身分各自有自己的聊天、記憶和桌面。');
    if (a) h += sec('現在使用') + cardHTML(a);
    if (a && (hidden(a) || (stv() && stv().relock))) h += '<div class="idn-note"><span>這個身分有上鎖。這台裝置要輸入 PIN 重新解鎖，才會顯示它最新的資料。</span><button type="button" class="idn-link" data-a="relock" data-id="' + esc(a.identity_id) + '">輸入 PIN</button></div>';
    h += sec('其他身分', L.length || null);
    if (L.length) {
      h += '<div class="idn-stack">' + L.map(function (d) { return slimHTML(d, { peek: true }); }).join('') +
        '<button type="button" class="idn-slot" data-a="new">' + svg(IC.plus) + '建立新身分</button></div>';
    } else {
      h += emptyHTML('還沒有其他身分', '建立一個小號，讓不同的你各自擁有自己的聊天、記憶和桌面。',
        '<button type="button" class="idn-btn" data-a="new">' + svg(IC.plus) + '建立新身分</button>');
    }
    h += '<p class="idn-fine center">' + used() + '／' + maxN() + ' 個身分 · 會員與虹幣由帳號共用</p>' +
      '<div class="idn-center"><button type="button" class="idn-link" data-a="go" data-to="manage">管理所有身分' + svg(IC.chev) + '</button></div>';
    return h;
  };
  // 點一張窄卡：展開（同時收起別張），露出簡介與「切換到這個身分」。直接改 class，才有展開的過場
  function peek(id) {
    S.peek = S.peek === id ? '' : id;
    Array.prototype.forEach.call(view.querySelectorAll('[data-card]'), function (c) {
      var on = c.getAttribute('data-card') === S.peek;
      c.classList.toggle('open', on);
      var b = c.querySelector('[data-a="peek"]'); if (b) b.setAttribute('aria-expanded', on);
      if (on) setTimeout(function () { try { if (S.peek === id && c.isConnected) c.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }); } catch (e) { /* 略過 */ } }, REDUCED ? 0 : 260);
    });
  }

  // 面板最上面的一行：要切換／要處理的是哪個身分（from＝現在的身分，畫成「從 → 到」）
  function sheetWho(d, from) {
    return '<div class="idn-sh-who">' + (from ? av(from, 36) + '<span class="idn-sh-arrow">' + svg(IC.arrow) + '</span>' : '') + av(d, 48) +
      slimTx(d, '') + '</div>';
  }
  function shBtns(cancel, ok, k, danger) {
    return '<div class="idn-sh-btns">' + (cancel ? '<button type="button" class="idn-btn text" data-a="shclose">' + cancel + '</button>' : '') +
      '<button type="button" class="idn-btn' + (danger ? ' danger' : '') + '" data-a="shbtn" data-k="' + (k || 'ok') + '">' + ok + '</button></div>';
  }
  var SH_MSG = '<div class="idn-msg" data-sh="msg" role="alert"></div>';

  function trySwitch(id, opt) {
    opt = opt || {};
    var d = find(id); if (!d) { toast(ERR.IDN_NOT_FOUND, 'bad'); return; }
    if (!opt.force && isActive(d)) { toast('你現在就是「' + d.nickname + '」'); return; }
    if (!isLive(d)) { toast('這個身分目前不能切換（' + (d.status === 'archived' ? '已封存' : '狀態不符') + '）', 'bad'); return; }
    if (opt.pin) { doSwitch(d, opt.pin, null); return; }   // 剛建立、剛設好 PIN 的身分：不用再問一次
    var needPin = !!opt.needPin || locked(d);
    var ask = needPin || (!opt.force && prefs().confirm === true);
    if (!ask) { doSwitch(d, opt.pin || null, null); return; }
    var a = cur();
    openSheet(
      sheetWho(d, a && !opt.force ? a : null) +
      '<h3>' + (opt.title || '切換到「' + esc(d.nickname) + '」？') + '</h3>' +
      '<p class="idn-sh-p">' + (opt.text || '切換後整個 App 會重新載入，換成這個身分自己的聊天、記憶與桌面。') + '</p>' +
      (needPin ? pinField('這個身分有上鎖，請輸入 PIN', 'data-sh="pin"') : '') +
      SH_MSG + shBtns('取消', '切換', 'go'),
      {
        go: function (sh, btn) {
          var pin = null;
          if (needPin) {
            pin = (sh.querySelector('[data-sh="pin"]').value || '').trim();
            if (!/^\d{4,8}$/.test(pin)) { shMsg(sh, 'PIN 是 4–8 位數字'); return; }
          }
          btn.disabled = true; btn.innerHTML = '<i class="idn-spin"></i>切換中…';
          doSwitch(d, pin, sh, btn);
        }
      });
  }
  function doSwitch(d, pin, sh, btn) {
    root.classList.add('idn-switching');
    I.switchTo(d.identity_id, { pin: pin }).then(function () {
      if (sh) closeSheet();
      toast('正在切換到「' + d.nickname + '」…');
    }, function (e) {
      root.classList.remove('idn-switching');
      if (sh) {
        if (btn) { btn.disabled = false; btn.innerHTML = '切換'; }
        shMsg(sh, errMsg(e));
        var pi = sh.querySelector('[data-sh="pin"]'); if (pi) { pi.value = ''; pi.focus(); }
        return;
      }
      // 快取說沒上鎖，伺服器卻要 PIN：改問 PIN
      if (e && e.code === 'IDN_PIN') { trySwitch(d.identity_id, { force: true, needPin: true }); return; }
      toast(errMsg(e), 'bad');
    });
  }

  // ================================================================ 2. 身分建立器
  var S = { draft: null, restored: false, pin: '', pin2: '', busy: {}, ed: null, audit: null, auditErr: null, created: null, peek: '', sort: false };
  var STEPS = ['開始', '類型', '基本資料', '人設', '隱私', '確認'];
  function newDraft() {
    return { v: 1, acct: uid(), req: uuid(), step: 0, tpl: '', clone: '', card: null, cardErr: '', cardName: '', type: '', nickname: '', handle: '', bio: '', avatar: '', cover: '', profile: {}, mode: 'private', lock: false, copyDesk: false, copyChat: false, at: Date.now() };
  }
  function draftLoad() {
    var d = null; try { d = JSON.parse(lsGet(DKEY) || 'null'); } catch (e) { d = null; }
    if (!d || d.v !== 1 || d.acct !== uid() || !d.req) return null;
    if (!d.profile || typeof d.profile !== 'object') d.profile = {};
    return d;
  }
  var dT = 0;
  function draftSave(now) {
    clearTimeout(dT);
    var f = function () {
      if (!S.draft) return;
      S.draft.at = Date.now();
      if (!lsSet(DKEY, JSON.stringify(S.draft))) lsSet(DKEY, JSON.stringify(Object.assign({}, S.draft, { avatar: '', cover: '' })));   // 空間不夠：圖片不存
    };
    if (now) f(); else dT = setTimeout(f, 300);
  }
  function draftClear() { clearTimeout(dT); lsDel(DKEY); S.draft = null; S.pin = ''; S.pin2 = ''; S.restored = false; }
  function ensureDraft() {
    if (S.draft && S.draft.acct === uid()) return S.draft;
    S.draft = draftLoad();
    S.restored = !!(S.draft && (S.draft.step > 0 || S.draft.nickname));
    if (!S.draft) S.draft = newDraft();
    return S.draft;
  }
  function draftHasContent(D) { return !!(D.tpl || D.nickname || D.handle || D.bio || D.avatar || D.type); }
  function model() { return R.name === 'create' ? S.draft : (R.name === 'id' && S.ed ? S.ed.m : null); }
  function cloneSrc(D) { return D && D.tpl === 'clone' && D.clone ? find(D.clone) : null; }
  function copySource(D) { var s = cloneSrc(D); return s || cur(); }

  function resetContent(D) {
    D.clone = ''; D.card = null; D.cardErr = ''; D.cardName = ''; D.type = ''; D.nickname = ''; D.handle = ''; D.bio = ''; D.avatar = ''; D.cover = ''; D.profile = {}; D.mode = 'private'; D.copyDesk = false; D.copyChat = false;
  }
  function pickClone(D, src) {
    D.clone = src.identity_id;
    D.type = src.identity_type === 'main' || src.identity_type === 'standalone' || !TYPE_NAME[src.identity_type] ? 'daily' : src.identity_type;
    D.nickname = src.nickname || ''; D.handle = ''; D.bio = src.bio || '';
    D.avatar = safeImg(src.avatar) ? src.avatar : ''; D.cover = safeImg(src.cover) ? src.cover : '';
    D.profile = JSON.parse(JSON.stringify(src.profile || {}));
    if (!Array.isArray(D.profile.tags)) D.profile.tags = [];
    D.mode = (src.privacy && src.privacy.mode) || 'private';
    D.copyDesk = true; D.copyChat = true;
  }

  // 角色卡（JSON）：常見欄位 name／description／personality／scenario／first_mes，也接受 SillyTavern 的 { spec, data:{…} }
  function parseCard(text) {
    var j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('這不是有效的 JSON 檔案，讀不出內容。請確認檔案沒有損壞，或是從原本的工具重新匯出 JSON。'); }
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('JSON 的格式不像角色卡（最外層應該是一個物件）。');
    var d = j.data && typeof j.data === 'object' && !Array.isArray(j.data) ? Object.assign({}, j, j.data) : j;
    var name = str(d.name) || str(d.char_name);
    if (!name) throw new Error('找不到角色名稱（name 欄位），這個檔案看起來不是角色卡。');
    var tags = Array.isArray(d.tags) ? d.tags.filter(function (t) { return typeof t === 'string' && t.trim(); }).map(function (t) { return cut(t.trim(), 16); }).slice(0, 12) : [];
    return {
      name: name, description: str(d.description) || str(d.char_persona), personality: str(d.personality),
      scenario: str(d.scenario) || str(d.world_scenario), first_mes: str(d.first_mes) || str(d.char_greeting),
      mes_example: str(d.mes_example) || str(d.example_dialogue), tags: tags, spec: str(j.spec)
    };
  }
  function applyCard(D, c) {
    // SillyTavern 的 {{char}}／{{user}} 換成名字和「你」，拿掉 <START> 分隔
    var tidy = function (t) { return String(t || '').replace(/<START>/gi, '').replace(/\{\{char\}\}/gi, c.name).replace(/\{\{user\}\}/gi, '你').replace(/\n{3,}/g, '\n\n').trim(); };
    c = Object.assign({}, c, { description: tidy(c.description), personality: tidy(c.personality), scenario: tidy(c.scenario), first_mes: tidy(c.first_mes), mes_example: tidy(c.mes_example) });
    D.nickname = cut(c.name, 24);
    D.bio = cut(c.description.replace(/\s+/g, ' '), 300);
    var p = {};
    if (c.personality) p.personality = cut(c.personality, 500);
    if (c.scenario) p.worldview = cut(c.scenario, 1000);
    if (c.description) p.background = cut(c.description, 2000);
    if (c.mes_example) p.speaking = cut(c.mes_example, 500);
    if (c.first_mes) p.greeting = cut(c.first_mes, 1000);
    p.tags = c.tags.slice();
    D.profile = p;
    if (!D.type) D.type = 'oc';
    // 草稿只留預覽用的摘要
    D.card = { name: cut(c.name, 40), description: cut(c.description, 160), personality: cut(c.personality, 120), scenario: cut(c.scenario, 120), first_mes: cut(c.first_mes, 120), tags: c.tags.slice(0, 8), spec: c.spec };
  }
  function readCard(f) {
    var D = S.draft; if (!D) return;
    var done = function () { draftSave(); rerenderKeep(); };
    if (/\.png$/i.test(f.name) || f.type === 'image/png') { D.card = null; D.cardErr = '這是 PNG 角色卡。目前只支援 JSON 格式：請在原本的工具裡匯出成 JSON 再匯入。'; done(); return; }
    if (f.size > 5e6) { D.card = null; D.cardErr = '檔案太大（超過 5 MB），不像是 JSON 角色卡。'; done(); return; }
    var r = new FileReader();
    r.onload = function () {
      try { var c = parseCard(String(r.result || '')); resetContent(D); applyCard(D, c); D.cardErr = ''; D.cardName = cut(f.name, 60); }
      catch (e) { D.card = null; D.cardErr = e.message; }
      done();
    };
    r.onerror = function () { D.card = null; D.cardErr = '讀不到這個檔案，換一個試試。'; done(); };
    r.readAsText(f);
  }

  // ---- 圖片：頭像 256×256（< 300 KB）、封面寬 1080（< 600 KB），都在這台裝置上先縮小
  function readImg(f) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { res(im); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('讀不到這張圖片，換一張試試')); };
      im.src = u;
    });
  }
  var WEBP = null;
  function canWebp() { if (WEBP === null) { try { var c = document.createElement('canvas'); c.width = c.height = 1; WEBP = c.toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { WEBP = false; } } return WEBP; }
  function encode(c, max) {
    var types = canWebp() ? ['image/webp', 'image/jpeg'] : ['image/jpeg'], qs = [0.88, 0.8, 0.72, 0.64, 0.55, 0.46, 0.38];
    for (var i = 0; i < types.length; i++) for (var j = 0; j < qs.length; j++) { var d = c.toDataURL(types[i], qs[j]); if (d.length <= max) return d; }
    return null;
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function makeAvatar(f) {
    return readImg(f).then(function (im) {
      var iw = im.naturalWidth, ih = im.naturalHeight, s = Math.min(iw, ih);
      if (!s) throw new Error('讀不到這張圖片，換一張試試');
      var c = canvas(256, 256), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.fillStyle = '#0B1130'; x.fillRect(0, 0, 256, 256);
      x.drawImage(im, (iw - s) / 2, (ih - s) / 2, s, s, 0, 0, 256, 256);
      var d = encode(c, 300000);
      if (!d) throw new Error('這張圖片壓不到 300 KB 以下，換一張試試');
      return d;
    });
  }
  function makeCover(f) {
    return readImg(f).then(function (im) {
      var iw = im.naturalWidth, ih = im.naturalHeight;
      if (!iw || !ih) throw new Error('讀不到這張圖片，換一張試試');
      var scales = [1, 0.8, 0.64, 0.5];
      for (var i = 0; i < scales.length; i++) {
        var w = Math.round(Math.min(1080, iw) * scales[i]), h = Math.round(ih * w / iw), sh = ih, sy = 0;
        if (h > w * 1.25) { h = Math.round(w * 1.25); sh = Math.round(iw * 1.25); sy = Math.round((ih - sh) / 2); }
        var c = canvas(w, h), x = c.getContext('2d');
        x.imageSmoothingQuality = 'high'; x.fillStyle = '#0B1130'; x.fillRect(0, 0, w, h);
        x.drawImage(im, 0, sy, iw, sh, 0, 0, w, h);
        var d = encode(c, 600000);
        if (d) return d;
      }
      throw new Error('這張圖片壓不到 600 KB 以下，換一張試試');
    });
  }
  function onFile(t) {
    var k = t.getAttribute('data-file'), f = t.files && t.files[0];
    if (!f) return;
    t.value = '';
    if (k === 'card') { readCard(f); return; }
    if (!/^image\//.test(f.type) && !/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name)) { toast('請選擇一張圖片', 'bad'); return; }
    toast('正在處理圖片…');
    (k === 'avatar' ? makeAvatar(f) : makeCover(f)).then(function (u) {
      var m = model(); if (!m) return;
      m[k] = u; modelChanged(); rerenderKeep();
      toast(k === 'avatar' ? '頭像已更新（壓縮後 ' + fmtBytes(Math.round(u.length * 0.75)) + '）' : '封面已更新（壓縮後 ' + fmtBytes(Math.round(u.length * 0.75)) + '）', 'ok');
    }, function (e) { toast(e.message || '圖片處理失敗', 'bad'); });
  }

  // ---- 專屬 ID 即時檢查
  var HC = { v: '', s: 'empty', orig: '', t: 0, err: null };
  function handleCheck(v, orig) {
    clearTimeout(HC.t);
    if (orig !== undefined) HC.orig = orig || '';
    HC.v = v = String(v || '');
    if (!v) HC.s = 'empty';
    else if (!HRE.test(v)) HC.s = 'bad';
    else if (v === HC.orig) HC.s = 'same';
    else {
      HC.s = 'checking';
      HC.t = setTimeout(function () {
        I.rpc('handle_free', { p_handle: v }).then(function (free) {
          if (HC.v !== v) return;
          HC.s = free === true || free === 'true' || (free && free.free === true) ? 'ok' : 'taken'; hcPaint();
        }, function (e) { if (HC.v !== v) return; HC.s = 'err'; HC.err = e; hcPaint(); });
      }, 450);
    }
    hcPaint();
  }
  function hcHTML() {
    var v = esc(HC.v), M = {
      empty: ['', '3–20 個字元：小寫英文、數字、底線。全站唯一。'],
      bad: ['bad', '只能用小寫英文、數字和底線，長度 3–20 個字元'],
      checking: ['', '<i class="idn-spin"></i>正在檢查 @' + v + '…'],
      ok: ['ok', svg(IC.check) + '@' + v + ' 可以使用'],
      taken: ['bad', '@' + v + ' 已經有人使用了，換一個試試'],
      same: ['', '目前使用中的 ID'],
      err: ['warn', '暫時無法檢查（' + esc(errMsg(HC.err)) + '），送出時伺服器會再確認']
    }[HC.s] || ['', ''];
    return '<div id="idnhc" class="idn-hc ' + M[0] + '" aria-live="polite">' + M[1] + '</div>';
  }
  function hcPaint() { var el = $('idnhc'); if (el) el.outerHTML = hcHTML(); }
  function randHandle() { var s = ''; var a = 'abcdefghijkmnpqrstuvwxyz23456789'; for (var i = 0; i < 6; i++) s += a[Math.random() * a.length | 0]; return 'id_' + s; }

  // ---- 共用表單（建立器與身分詳情都用）
  var PERSONA = [
    ['pronouns', '代名詞', '例如：她／他／祂／they', 24, 'in'],
    ['birthday', '人設生日', '例如：3 月 14 日', 24, 'in'],
    ['mbti', 'MBTI', '', 4, 'mbti'],
    ['personality', '性格', '溫柔、嘴硬、好奇心很重…', 500, 'ta'],
    ['speaking', '說話方式', '語氣、口頭禪、習慣用的稱呼', 500, 'ta'],
    ['worldview', '世界觀', '這個身分生活在什麼樣的世界', 1000, 'ta'],
    ['background', '背景故事', '', 2000, 'ta'],
    ['interests', '興趣', '例如：攝影、深夜散步、甜點', 200, 'in'],
    ['tags', '標籤', '用逗號或空白分隔，最多 12 個', 0, 'tags'],
    ['motto', '座右銘', '', 80, 'in'],
    ['note', '私人備註', '只有你自己看得到', 500, 'ta']
  ];
  var MBTI = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
  function getPath(m, p) { var a = p.split('.'), o = m; for (var i = 0; i < a.length; i++) { if (o == null) return ''; o = o[a[i]]; } return o == null ? '' : o; }
  function setPath(m, p, v) { var a = p.split('.'), o = m; for (var i = 0; i < a.length - 1; i++) { if (!o[a[i]] || typeof o[a[i]] !== 'object') o[a[i]] = {}; o = o[a[i]]; } o[a[a.length - 1]] = v; }
  function splitTags(s) {
    var seen = {}, out = [];
    String(s || '').split(/[,，、#\s]+/).forEach(function (t) { t = cut(t.trim(), 16); if (t && !seen[t.toLowerCase()] && out.length < 12) { seen[t.toLowerCase()] = 1; out.push(t); } });
    return out;
  }
  // 字數：平常不顯示，寫到上限的八成才出現
  function nearMax(n, max) { return !!max && n >= Math.ceil(max * 0.8); }
  function field(path, label, val, max, kind, ph, extra) {
    var n = len(val), cnt = max ? '<em data-cnt="' + path + '"' + (nearMax(n, max) ? ' class="near"' : '') + '>' + n + '／' + max + '</em>' : '';
    var inp = kind === 'ta'
      ? '<textarea class="idn-in ta" data-m="' + path + '" maxlength="' + max + '" rows="3" placeholder="' + esc(ph || '') + '">' + esc(val) + '</textarea>'
      : '<input class="idn-in" data-m="' + path + '"' + (max ? ' maxlength="' + max + '"' : '') + ' value="' + esc(val) + '" placeholder="' + esc(ph || '') + '" autocomplete="off">';
    return '<label class="idn-field"><span>' + label + cnt + '</span>' + inp + (extra || '') + '</label>';
  }
  // 卡片下面那一行：移除頭像／封面，以及圖片大小的說明（換圖是直接點卡片上的頭像與封面鈕）
  function fMedia(m) {
    var cv = safeImg(m.cover), a = safeImg(m.avatar);
    return (a || cv ? '<div class="idn-cardtools">' +
        (a ? '<button type="button" class="idn-link dim" data-a="rmimg" data-k="avatar">移除頭像</button>' : '') +
        (cv ? '<button type="button" class="idn-link dim" data-a="rmimg" data-k="cover">移除封面</button>' : '') + '</div>' : '') +
      '<p class="idn-fine">點卡片上的頭像或「' + (cv ? '更換封面' : '加上封面') + '」可以換圖。頭像會裁成正方形並壓縮到 300 KB 以內；封面寬 1080，600 KB 以內。</p>';
  }
  function fBasics(m, opt) {
    opt = opt || {};
    return field('nickname', '暱稱', m.nickname, 24, 'in', '1–24 個字') +
      '<label class="idn-field"><span>專屬 ID' + (opt.rand ? '<button type="button" class="idn-link" data-a="rand">隨機產生</button>' : '') + '</span>' +
        '<div class="idn-handle"><b>@</b><input class="idn-in" data-m="handle" maxlength="20" value="' + esc(m.handle) + '" placeholder="your_id" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="email"></div></label>' + hcHTML() +
      field('bio', '簡介', m.bio, 300, 'ta', '一句話介紹這個身分');
  }
  function fPersona(m) {
    var p = m.profile || {};
    var h = '';
    PERSONA.forEach(function (f) {
      var k = f[0], path = 'profile.' + k, v = p[k];
      if (f[4] === 'mbti') {
        h += '<label class="idn-field"><span>MBTI</span><select class="idn-in" data-m="' + path + '"><option value="">不設定</option>' +
          MBTI.map(function (t) { return '<option' + (v === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>';
      } else if (f[4] === 'tags') {
        h += field(path, '標籤', Array.isArray(v) ? v.join(', ') : (v || ''), 0, 'in', f[2]);
      } else {
        var extra = k === 'birthday' ? '<small class="idn-help">人設生日只是角色設定，和帳號的真實年齡無關，不會改變任何年齡或安全相關的權限。</small>' : '';
        var label = f[1] + (k === 'note' ? '<i>· 僅自己可見</i>' : '');
        h += field(path, label, v || '', f[3], f[4], f[2], extra);
      }
    });
    if (p.greeting) h += field('profile.greeting', '開場白（從角色卡匯入）', p.greeting, 1000, 'ta', '');
    return '<div class="idn-grid2">' + h + '</div>';
  }
  // 單選清單的一列：前面是斜體羅馬數字、細線圖示或頭像，後面是圓形單選
  function optHTML(a, attr, on, lead, title, sub) {
    return '<button type="button" role="radio" class="idn-opt" data-no-press aria-checked="' + !!on + '" data-a="' + a + '" ' + attr + '>' + lead +
      '<span class="idn-opt-tx"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="idn-radio" aria-hidden="true"></i></button>';
  }
  function optIc(d) { return '<span class="idn-opt-ic" aria-hidden="true">' + svg(d) + '</span>'; }
  // 誰看得到：三選一的分段控制（凹槽裡一顆鼓起的膠囊；os/skin/motion.js 會讓膠囊流到新選的那一顆），底下一行說明現在選的是什麼
  function fMode(m) {
    var cur = MODES.filter(function (x) { return x[0] === m.mode; })[0];
    return '<div class="idn-segc" role="radiogroup" aria-label="誰看得到這個身分" data-wk-capsule="idn-mode">' + MODES.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (m.mode === x[0]) + '" data-a="mode" data-v="' + x[0] + '">' + svg(x[3]) + x[1] + '</button>';
    }).join('') + '</div><p class="idn-segnote" aria-live="polite">' + (cur ? cur[1] + '：' + cur[2] + '。' : '') + '</p>';
  }
  function fType(m) {
    return '<div class="idn-opts" role="radiogroup" aria-label="身分類型">' + TYPES.map(function (t) {
      return optHTML('type', 'data-v="' + t[0] + '"', m.type === t[0], optIc(t[3]), t[1], t[2]);
    }).join('') + '</div>';
  }
  // 即時預覽：建立器的卡片跟著填的內容長出來。slim＝窄卡；edit＝大卡，頭像與封面可以換；full＝確認頁的完整大卡
  function draftView(m) { return { identity_id: '', identity_type: m.type, nickname: m.nickname, handle: m.handle, bio: m.bio, avatar: m.avatar, cover: m.cover, profile: m.profile }; }
  function draftMarks(m) { return (m.mode ? '<span>' + esc(MODE_NAME[m.mode] || '') + '</span>' : '') + (m.lock ? LOCK_MARK : ''); }
  function previewCard(m, kind) {
    var v = draftView(m);
    if (kind === 'slim') return slimHTML(v, { preview: 'slim', marks: draftMarks(m) });
    return cardHTML(v, { preview: kind, edit: kind === 'edit', tags: true, marks: draftMarks(m) });
  }
  function edCard(d, m) { return cardHTML(edView(d, m), { preview: 'edit', edit: true, full: true, tags: true }); }
  function updatePreview() {
    var el = view.querySelector('[data-preview]'); if (!el) return;
    if (R.name === 'create' && S.draft) el.outerHTML = previewCard(S.draft, el.getAttribute('data-preview'));
    else if (R.name === 'id' && S.ed) { var d = find(S.ed.id); if (d) el.outerHTML = edCard(d, S.ed.m); }
  }

  // 每一步只問一件事：宋體的一句話＋一行說明
  var ASK = [
    ['要從哪裡開始？', '三種開始方式，之後每一項都還能修改。'],
    ['這是什麼樣的身分？', '類型只是幫你分類，之後可以改。'],
    ['它叫什麼名字？', '暱稱可以和別人一樣，專屬 ID 是全站唯一的。'],
    ['它是個什麼樣的人？', '都可以不填，之後再慢慢補。'],
    ['誰看得到它？', '隱私和上鎖，之後都能再調整。'],
    ['確認一下', '建立後可以隨時在「管理所有身分」修改、封存或刪除。']
  ];
  SCREENS.create = function () {
    var D = ensureDraft(), st = Math.max(0, Math.min(5, D.step | 0));
    D.step = st;
    var h = '<div class="idn-prog" aria-label="第 ' + (st + 1) + ' 步，共 6 步"><div class="idn-prog-lb"><b>' + (st + 1) + '</b>／6<span>' + STEPS[st] + '</span></div><div class="idn-prog-bar">' + STEPS.map(function (n, i) {
      return '<button type="button" class="idn-seg' + (i === st ? ' on' : i < st ? ' done' : '') + '" data-a="step" data-v="' + i + '"' + (i > st ? ' disabled' : '') + ' aria-label="' + n + '"></button>';
    }).join('') + '</div></div>';
    h += head(ASK[st][0], ASK[st][1]);
    if (S.restored && draftHasContent(D)) h += '<div class="idn-note"><span>已接著上次沒完成的草稿</span><button type="button" class="idn-link" data-a="restart">重新開始</button></div>';
    if (st === 1 || st === 3 || st === 4) h += previewCard(D, 'slim');
    h += ['stStart', 'stType', 'stBasics', 'stPersona', 'stPrivacy', 'stConfirm'].map(function (k, i) { return i === st ? CREATE[k](D) : ''; }).join('');
    var last = st === 5, busy = !!S.busy.create;
    setFoot((st > 0 ? '<button type="button" class="idn-btn text back" data-a="prev"' + (busy ? ' disabled' : '') + '>上一步</button>' : '') +
      '<button type="button" class="idn-btn grow" data-a="' + (last ? 'create' : 'next') + '"' + (busy ? ' disabled' : '') + '>' +
      (last ? (busy ? '<i class="idn-spin"></i>建立中…' : '建立身分') : '下一步') + '</button>');
    return h;
  };
  var CREATE = {
    stStart: function (D) {
      var opts = [['blank', '空白身分', '從零開始，所有資料都是新的'], ['clone', '複製現有身分', '沿用某個身分的個人資料與人設（聊天與記憶不會複製）'], ['card', '匯入角色卡', '讀取 JSON 角色卡，支援 SillyTavern 格式']];
      var NUM = ['i.', 'ii.', 'iii.'];
      var h = '<div class="idn-opts" role="radiogroup" aria-label="開始方式">' + opts.map(function (o, i) {
        return optHTML('tpl', 'data-v="' + o[0] + '"', D.tpl === o[0], '<span class="idn-num" aria-hidden="true">' + NUM[i] + '</span>', o[1], o[2]);
      }).join('') + '</div>';
      if (D.tpl === 'clone') {
        var L = ordered(all().filter(function (d) { return d.status !== 'deleted' && d.status !== 'purged' && !hidden(d); }));
        h += sec('要複製哪一個身分');
        h += L.length ? '<div class="idn-opts" role="radiogroup" aria-label="要複製哪一個身分">' + L.map(function (d) {
          return optHTML('pickclone', 'data-id="' + esc(d.identity_id) + '"', D.clone === d.identity_id, av(d, 44), esc(d.nickname), '@' + esc(d.handle) + ' · ' + esc(typeName(d.identity_type)));
        }).join('') + '</div>' : emptyHTML('沒有可以複製的身分', '');
        h += '<p class="idn-fine">會帶入暱稱、頭像、簡介與人設（之後都能改），專屬 ID 要另外取。聊天紀錄、AI 記憶、好友都不會複製。</p>';
      }
      if (D.tpl === 'card') {
        h += sec('角色卡檔案') +
          '<label class="idn-filepick">' + svg(IC.file) + '<span>' + (D.cardName ? esc(D.cardName) + ' · 換一個' : '選擇 JSON 角色卡') + '</span><input type="file" accept=".json,application/json" data-file="card"></label>';
        if (D.cardErr) h += '<div class="idn-msg show" role="alert">' + esc(D.cardErr) + '</div>';
        if (D.card) {
          var c = D.card;
          h += '<div class="idn-import-hd">' + svg(IC.check) + '讀到了這張角色卡</div>' +
            '<dl class="idn-dl">' + [['名稱', c.name], ['描述', c.description], ['性格', c.personality], ['情境', c.scenario], ['開場白', c.first_mes], ['標籤', (c.tags || []).map(function (t) { return '#' + t; }).join('　')], ['格式', c.spec]].filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + (r[0] !== '標籤' && r[0] !== '格式' && len(r[1]) >= 120 ? '…' : '') + '</dd>'; }).join('') + '</dl>' +
            '<p class="idn-fine">名稱 → 暱稱、描述 → 簡介與背景、性格 → 性格、情境 → 世界觀、對話範例 → 說話方式、開場白另外保留。下一步之後都可以修改。</p>';
        }
      }
      return h;
    },
    stType: function (D) {
      return fType(D) +
        '<p class="idn-fine">想要完全分開的另一個帳號（會員、虹幣、登入都各自獨立）？那是「獨立帳號」：用另一個郵箱登入就是了，不在這裡建立。</p>';
    },
    stBasics: function (D) {
      after(function () { if (HC.v !== D.handle || HC.orig !== '') handleCheck(D.handle, ''); });
      return previewCard(D, 'edit') + fMedia(D) + '<div class="idn-form">' + fBasics(D, { rand: true }) + '</div>';
    },
    stPersona: function (D) {
      return '<div class="idn-form">' + fPersona(D) + '</div>';
    },
    stPrivacy: function (D) {
      var src = copySource(D), sname = src ? '「' + esc(src.nickname) + '」' : '目前的身分';
      return fMode(D) +
        sec('上鎖') + '<div class="idn-set">' + tog('lock', D.lock, '用 PIN 上鎖', '切換到這個身分前，要先輸入 4–8 位數字 PIN') + '</div>' +
        (D.lock ? '<div class="idn-pinrow">' + pinField('PIN', 'data-pin="1" value="' + esc(S.pin) + '"', 'new-password') +
          pinField('再輸入一次', 'data-pin="2" value="' + esc(S.pin2) + '"', 'new-password', '再輸入一次') +
          '<p class="idn-fine">PIN 不會存在草稿裡。忘記時可以在「管理所有身分 → 身分詳情」重新設定。</p></div>' : '') +
        sec('外觀') + '<div class="idn-set">' +
          tog('copyDesk', D.copyDesk, '複製桌面主題', '從' + sname + '複製桌布、圖示與小工具的樣式') +
          tog('copyChat', D.copyChat, '複製聊天外觀', '從' + sname + '複製聊天室的配色、背景圖與氣泡樣式') + '</div>' +
        '<p class="idn-fine">只複製這台裝置上的外觀設定，不含聊天紀錄與記憶。<br>好友與 AI 記憶預設各自獨立，從空白開始。</p>';
    },
    stConfirm: function (D) {
      var src = copySource(D), sname = src ? '「' + esc(src.nickname) + '」' : '目前身分';
      var tplName = { blank: '空白身分', clone: '複製' + (cloneSrc(D) ? '「' + esc(cloneSrc(D).nickname) + '」' : '現有身分'), card: '匯入角色卡' }[D.tpl] || '空白身分';
      var sum = [['開始方式', tplName], ['類型', esc(typeName(D.type))], ['專屬 ID', '@' + esc(D.handle)], ['誰看得到', esc(MODE_NAME[D.mode] || '私人')], ['上鎖', D.lock ? '用 PIN 上鎖' : '不上鎖']];
      // 建立後每一種資料會怎樣：全新的一份／從來源複製／和帳號共用
      var init = [
        ['個人資料', '全新的暱稱、頭像、專屬 ID 與人設', 'new'],
        ['AI 聊天', '空白，從第一句話開始', 'new'],
        ['AI 記憶', '獨立一份，不會讀到其他身分的記憶', 'new'],
        ['好友與關注', '空白', 'new'],
        ['桌面', D.copyDesk ? '複製' + sname + '的桌面主題' : '預設桌面', D.copyDesk ? 'copy' : 'new'],
        ['聊天外觀', D.copyChat ? '複製' + sname + '的聊天外觀' : '預設外觀', D.copyChat ? 'copy' : 'new'],
        ['虛擬住宅', '一間新的住處', 'new'],
        ['日記與相簿', '各自私密的一份', 'new'],
        ['人生模擬', '新的存檔', 'new'],
        ['會員與虹幣', '和主帳號共用', 'shared'],
        ['安全限制', '沿用帳號層級的年齡與安全設定', 'shared'],
        ['新人禮包', '不會重複領取', 'shared']
      ];
      return previewCard(D, 'full') +
        sec('這個身分') + '<dl class="idn-dl sum">' + sum.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>' +
        chap(0, '建立之後') +
        [['new', '全新的一份'], ['copy', '複製過來'], ['shared', '跟著帳號，不另外算']].map(function (g) {
          var rows = init.filter(function (r) { return r[2] === g[0]; });
          return rows.length ? sec(g[1]) + '<dl class="idn-dl">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>' : '';
        }).join('') +
        '<p class="idn-fine">聊天、記憶、桌面這些資料存在各自的裝置上；在別的裝置第一次切換到這個身分時，也是從空白開始。</p>' +
        (used() >= maxN() ? '<div class="idn-msg show" role="alert">' + esc(errMsg({ code: 'IDN_LIMIT' })) + '</div>' : '') +
        '<div class="idn-msg" id="idncmsg" role="alert"></div>';
    }
  };
  function stepError(D, st) {
    if (st === 0) {
      if (!D.tpl) return '先選一種開始方式';
      if (D.tpl === 'clone' && !cloneSrc(D)) return '選一個要複製的身分';
      if (D.tpl === 'card' && !D.card) return D.cardErr || '先選一個角色卡檔案';
    }
    if (st === 1 && !TYPE_NAME[D.type]) return '選一個身分類型';
    if (st === 2) return basicsError(D);
    if (st === 4 && D.lock) {
      if (!/^\d{4,8}$/.test(S.pin)) return 'PIN 要是 4–8 位數字';
      if (S.pin !== S.pin2) return '兩次輸入的 PIN 不一樣';
    }
    return '';
  }
  function basicsError(m) {
    var n = String(m.nickname || '').trim();
    if (len(n) < 1) return '幫這個身分取個暱稱';
    if (len(n) > 24) return '暱稱最多 24 個字';
    if (!HRE.test(m.handle || '')) return ERR.IDN_HANDLE_BAD;
    if (HC.v === m.handle && HC.s === 'checking') return '正在檢查專屬 ID，請稍候一下';
    if (HC.v === m.handle && HC.s === 'taken') return ERR.IDN_HANDLE_TAKEN;
    if (len(m.bio) > 300) return '簡介最多 300 個字';
    return '';
  }
  function cleanProfile(p) {
    var o = {};
    Object.keys(p || {}).forEach(function (k) {
      var v = p[k];
      if (k === 'tags') { v = Array.isArray(v) ? v : splitTags(v); if (v.length) o.tags = v; return; }
      if (typeof v === 'string') { v = v.trim(); if (v) o[k] = v; return; }
      if (v != null && v !== '') o[k] = v;
    });
    return o;
  }

  // 建立前先跟外殼同步一次帳號層級的未成年旗標（/api/safety），失敗也照常建立（年齡限制本來就在伺服器上以帳號計算）
  var SAFE = false;
  function safetySync() {
    if (SAFE) return Promise.resolve();
    SAFE = true;
    var p = null;
    try {
      if (WOS && WOS.live && typeof WOS.api === 'function') p = WOS.api('/api/safety');
      else if (window.parent.WarmthOS && window.parent.WarmthOS.api) p = window.parent.WarmthOS.api('/api/safety');
    } catch (e) { p = null; }
    if (!p || typeof p.then !== 'function') return Promise.resolve();
    return Promise.race([p.then(noop, noop), new Promise(function (r) { setTimeout(r, 2500); })]);
  }

  // 複製「有上鎖」的身分：伺服器要來源身分的 PIN（p_pin），建立前先問
  function clonePinSheet(src) {
    openSheet(sheetWho(src) + '<h3>複製「' + esc(src.nickname) + '」需要 PIN</h3>' +
      '<p class="idn-sh-p">這個身分有上鎖。複製會帶走它的個人資料與人設，請先輸入它目前的 PIN。15 分鐘內錯 5 次會暫時鎖住。</p>' +
      pinField('「' + esc(src.nickname) + '」的 PIN', 'data-sh="pin"') +
      SH_MSG + shBtns('取消', '建立身分'), {
      ok: function (sh, btn) {
        var pin = (sh.querySelector('[data-sh="pin"]').value || '').trim();
        if (!/^\d{4,8}$/.test(pin)) { shMsg(sh, 'PIN 是 4–8 位數字'); return; }
        btn.disabled = true; btn.innerHTML = '<i class="idn-spin"></i>建立中…';
        submitCreate(pin, sh, btn);
      }
    });
  }
  function submitCreate(srcPin, psh, pbtn) {
    var D = S.draft; if (!D || S.busy.create) return;
    for (var i = 0; i < 5; i++) { var er = stepError(D, i); if (er) { if (psh) closeSheet(true); D.step = i; draftSave(true); render(); view.scrollTop = 0; toast(er, 'bad'); return; } }
    var cs = D.tpl === 'clone' ? cloneSrc(D) : null;
    if (cs && cs.has_pin && !srcPin) { clonePinSheet(cs); return; }
    S.busy.create = true; rerenderKeep();
    var pin = D.lock ? S.pin : '';
    var src = copySource(D), srcId = src && src.identity_id;
    var args = {
      p_req: D.req, p_type: D.type, p_handle: D.handle, p_nickname: String(D.nickname).trim(),
      // 複製身分時，沒給的欄位伺服器會從來源身分補上：使用者清掉的頭像／封面／簡介要送空字串，才不會被補回來
      p_avatar: safeImg(D.avatar) || (D.tpl === 'clone' ? '' : null), p_cover: safeImg(D.cover) || (D.tpl === 'clone' ? '' : null),
      p_bio: String(D.bio || '').trim() || (D.tpl === 'clone' ? '' : null),
      p_profile: cleanProfile(D.profile), p_privacy: { mode: D.mode || 'private', lock: false }, p_settings: {},
      p_clone_from: D.tpl === 'clone' && D.clone ? D.clone : null,
      p_pin: cs && srcPin ? srcPin : null
    };
    var warn = [];
    safetySync().then(function () { return I.rpc('create', args); }).then(function (d) {
      if (!d || !d.identity_id) throw Object.assign(new Error('伺服器沒有回傳新的身分'), { code: 'IDN_BAD' });
      var id = d.identity_id;
      // 伺服器規定先建立（不上鎖），再用 set_pin 設定 PIN（同時打開私人鎖）
      var p1 = pin ? I.rpc('set_pin', { p_id: id, p_pin: pin }).then(noop, function (e) {
        warn.push('PIN 沒有設定成功（' + errMsg(e) + '），這個身分目前沒有上鎖，可以到身分詳情再設定一次');
      }) : Promise.resolve();
      return p1.then(function () {
        var groups = []; if (D.copyDesk) groups.push('desktop'); if (D.copyChat) groups.push('chatlook');
        if (groups.length && srcId && I.copyLocal) { try { I.copyLocal(srcId, id, groups); } catch (e) { warn.push('外觀沒有複製成功'); } }
        return I.refresh().catch(noop);
      }).then(function () { return find(id) || d; });
    }).then(function (d) {
      S.busy.create = false;
      S.created = { d: d, pin: pin && !warn.length ? pin : null };
      draftClear();
      render();
      createdSheet(d, warn);
    }, function (e) {
      S.busy.create = false;
      var c = e && e.code;
      // 來源身分的 PIN 錯：留在 PIN 面板顯示剩餘次數；快取不知道來源有 PIN：改問 PIN
      if (pinErr(e) && psh && SH) { rerenderKeep(); if (pbtn) { pbtn.disabled = false; pbtn.innerHTML = '建立身分'; } shMsg(psh, errMsg(e)); pinRetry(psh, '[data-sh="pin"]'); return; }
      if (c === 'IDN_PIN' && cs && !srcPin) { rerenderKeep(); clonePinSheet(cs); return; }
      if (psh) closeSheet(true);
      if (c === 'IDN_HANDLE_TAKEN' || c === 'IDN_HANDLE_BAD') {
        HC.v = D.handle; HC.s = c === 'IDN_HANDLE_TAKEN' ? 'taken' : 'bad';
        D.step = 2; draftSave(true); render(); view.scrollTop = 0; toast(errMsg(e), 'bad'); return;
      }
      rerenderKeep();
      var m = $('idncmsg'); if (m) { m.textContent = errMsg(e); m.classList.add('show'); }
      toast(errMsg(e), 'bad');
    });
  }
  function createdSheet(d, warn) {
    openSheet(
      sheetWho(d) +
      '<h3>「' + esc(d.nickname) + '」建立好了</h3>' +
      '<p class="idn-sh-p">要現在就切換過去嗎？切換後整個 App 會重新載入。</p>' +
      (warn.length ? '<div class="idn-msg show warn">' + warn.map(esc).join('<br>') + '</div>' : '') +
      '<div class="idn-sh-btns"><button type="button" class="idn-btn text" data-a="shbtn" data-k="later">稍後再用</button><button type="button" class="idn-btn" data-a="shbtn" data-k="now">立即切換</button></div>',
      {
        now: function () { var c = S.created; closeSheet(true); if (c) trySwitch(c.d.identity_id, c.pin ? { force: true, pin: c.pin } : {}); },
        later: function () { closeSheet(); STACK = []; show({ name: 'switch', arg: '' }); toast('之後可以在「切換身分」隨時切換', 'ok'); }
      }, { noDismiss: false });
  }

  // ================================================================ 3. 管理中心
  SCREENS.manage = function () {
    var p = find(primaryId());
    var others = ordered(all().filter(function (d) { return isLive(d) && !d.is_primary; }));
    var arch = ordered(all().filter(function (d) { return d.status === 'archived'; }));
    var dels = all().filter(function (d) { return d.status === 'deleted'; });
    var n = used(), mx = maxN(), busy = !!S.busy.reorder;
    if (!others.length) S.sort = false;
    var h = head('管理所有身分', '已建立 ' + n + '／' + mx + ' 個，含已封存、不含最近刪除。');
    h += sec('主身分');
    h += p ? '<div class="idn-list">' + rowHTML(p, { sub: '帳號的代表身分' }) + '</div>' : emptyHTML('還沒有主身分', '');
    // 釘選與上下移平常收著：按「排序」才出現
    h += sec('其他身分', others.length || null, others.length ? '<button type="button" class="idn-link" data-a="sortmode" aria-pressed="' + !!S.sort + '">' + (S.sort ? '完成' : '排序') + '</button>' : '');
    if (others.length) {
      h += '<div class="idn-list">' + others.map(function (d, i) {
        var prev = others[i - 1], next = others[i + 1];
        var canUp = prev && !!prev.pinned === !!d.pinned, canDn = next && !!next.pinned === !!d.pinned;
        var tail = !S.sort ? '' : '<button type="button" class="idn-mini' + (d.pinned ? ' on' : '') + '" data-a="pin" data-id="' + esc(d.identity_id) + '" aria-pressed="' + !!d.pinned + '" aria-label="' + (d.pinned ? '取消釘選' : '釘選到最前面') + '">' + svg(IC.pin) + '</button>' +
          '<button type="button" class="idn-mini" data-a="move" data-dir="-1" data-id="' + esc(d.identity_id) + '" aria-label="往上移"' + (canUp && !busy ? '' : ' disabled') + '>' + svg(IC.up) + '</button>' +
          '<button type="button" class="idn-mini" data-a="move" data-dir="1" data-id="' + esc(d.identity_id) + '" aria-label="往下移"' + (canDn && !busy ? '' : ' disabled') + '>' + svg(IC.down) + '</button>';
        return rowHTML(d, { tail: tail, sub: esc(typeName(d.identity_type)), compact: S.sort });
      }).join('') + '</div>';
    } else h += emptyHTML('還沒有其他身分', '建立的小號會出現在這裡，可以釘選、調整順序。');
    h += '<button type="button" class="idn-add" data-a="new"' + (n >= mx ? ' disabled' : '') + '><i aria-hidden="true">' + svg(IC.plus) + '</i>建立新身分</button>';
    if (n >= mx) h += '<p class="idn-fine">已達上限 ' + mx + ' 個。刪除不用的身分後才能再建立。</p>';
    h += sec('已封存', arch.length || null);
    h += arch.length ? '<div class="idn-list">' + arch.map(function (d) {
      return rowHTML(d, { tail: '<button type="button" class="idn-link" data-a="unarchive" data-id="' + esc(d.identity_id) + '">解除封存</button>', sub: esc(typeName(d.identity_type)) });
    }).join('') + '</div>' : '<p class="idn-fine">沒有封存的身分。封存後的身分不會出現在切換清單，資料都會保留。</p>';
    h += sec('更多');
    h += '<div class="idn-list">' +
      navRow('data-a="go" data-to="deleted"', IC.trash, '最近刪除', restoreDays() + ' 天內可以復原', dels.length ? '<i class="idn-count">' + dels.length + '</i>' : '') +
      navRow('data-a="go" data-to="prefs"', IC.gear, '切換偏好', '轉場動畫、提示音、切換前確認') +
      navRow('data-a="go" data-to="audit"', IC.clock, '操作紀錄', '建立、切換、刪除等紀錄') + '</div>';
    return h;
  };

  function mutate(name, args, okMsg, key) {
    key = key || name;
    if (S.busy[key]) return Promise.reject(Object.assign(new Error('處理中'), { code: 'IDN_BUSY' }));
    S.busy[key] = true;
    return I.rpc(name, args).then(function (r) {
      S.busy[key] = false;
      if (okMsg) toast(okMsg, 'ok');
      return I.refresh().catch(noop).then(function () { scheduleRender(true); return r; });
    }, function (e) { S.busy[key] = false; toast(errMsg(e), 'bad'); scheduleRender(true); throw e; });
  }
  function moveId(id, dir) {
    var others = ordered(all().filter(function (d) { return isLive(d) && !d.is_primary; }));
    var i = others.map(function (d) { return d.identity_id; }).indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= others.length || !!others[i].pinned !== !!others[j].pinned) return;
    var t = others[i]; others[i] = others[j]; others[j] = t;
    var ids = [primaryId()].concat(others.map(function (d) { return d.identity_id; }))
      .concat(ordered(all().filter(function (d) { return d.status === 'archived'; })).map(function (d) { return d.identity_id; }))
      .filter(Boolean);
    S.busy.reorder = true; scheduleRender(true);
    S.busy.reorder = false;
    mutate('reorder', { p_ids: ids }, null).catch(noop);
  }

  // ================================================================ 4. 身分詳情
  function edFrom(d) {
    var p = JSON.parse(JSON.stringify(d.profile || {}));
    if (!Array.isArray(p.tags)) p.tags = p.tags ? splitTags(p.tags) : [];
    var m = { type: d.identity_type, nickname: d.nickname || '', handle: d.handle || '', bio: d.bio || '', avatar: d.avatar || '', cover: d.cover || '', profile: p, mode: (d.privacy && d.privacy.mode) || 'private' };
    return { id: d.identity_id, m: m, orig: JSON.stringify(m) };
  }
  function edDirty() { return !!(S.ed && JSON.stringify(S.ed.m) !== S.ed.orig); }
  // 詳情最上面那張卡：伺服器上的身分＋正在編輯（還沒儲存）的內容，邊改邊看
  function edView(d, m) {
    return Object.assign({}, d, { nickname: m.nickname, handle: m.handle, bio: m.bio, avatar: m.avatar, cover: m.cover, profile: m.profile, identity_type: d.is_primary || !TYPE_NAME[m.type] ? d.identity_type : m.type });
  }
  function edFoot() {
    if (R.name !== 'id') return;
    if (edDirty()) setFoot('<button type="button" class="idn-btn text back" data-a="edreset"' + (S.busy.save ? ' disabled' : '') + '>還原</button><button type="button" class="idn-btn grow" data-a="edsave"' + (S.busy.save ? ' disabled' : '') + '>' + (S.busy.save ? '<i class="idn-spin"></i>儲存中…' : '儲存變更') + '</button>');
    else setFoot('');
  }
  // 章節標題：細線＋斜體羅馬數字＋宋體（身分詳情很長，分成幾章）
  var ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
  function chap(n, t, note) { return '<h2 class="idn-chap">' + (n ? '<i aria-hidden="true">' + ROMAN[n - 1] + '.</i>' : '') + '<span>' + t + '</span>' + (note ? '<small>' + note + '</small>' : '') + '</h2>'; }
  SCREENS.id = function () {
    var d = find(R.arg);
    if (!d) { S.ed = null; return head('找不到這個身分', '可能已經在別的裝置刪除或永久刪除了。') + '<div class="idn-actions"><button type="button" class="idn-btn ghost" data-a="go" data-to="manage">回到管理</button></div>'; }
    if (d.status === 'deleted') {
      S.ed = null;
      return head('這個身分已經刪除', d.purge_at ? fmtDate(d.purge_at) + ' 前（還剩 ' + daysLeft(d.purge_at) + ' 天）可以在「最近刪除」復原。' : '可以在「最近刪除」復原。') + slimHTML(d) +
        '<div class="idn-actions"><button type="button" class="idn-btn" data-a="go" data-to="deleted">前往最近刪除</button></div>';
    }
    var hid = hidden(d);
    if (hid) S.ed = null;
    else if (!S.ed || S.ed.id !== d.identity_id || !edDirty()) { S.ed = edFrom(d); handleCheck(S.ed.m.handle, d.handle || ''); }
    var m = hid ? null : S.ed.m, s = stv(), act = isActive(d), prim = !!d.is_primary, live = isLive(d), id = esc(d.identity_id), c = 0;
    var size = 0; try { size = I.localSize ? I.localSize(d.identity_id) : 0; } catch (e) { size = 0; }
    BAR = true;
    var h = '<div class="idn-gap"></div>' + (hid ? cardHTML(d, { full: true }) +
      '<div class="idn-note"><span>這個身分有上鎖，暱稱、頭像、人設等資料不會顯示在其他身分。切換進去（輸入 PIN）就能查看與修改。</span></div>'
      : edCard(d, m) + fMedia(m));
    if (d.status === 'archived') h += '<div class="idn-note"><span>這個身分已封存，不會出現在切換清單。</span><button type="button" class="idn-link" data-a="unarchive" data-id="' + id + '">解除封存</button></div>';
    if (d.status === 'suspended') h += '<div class="idn-note"><span>這個身分暫時停用中，資料都保留。</span><button type="button" class="idn-link" data-a="resume" data-id="' + id + '">恢復</button></div>';
    if (!hid) {
      h += chap(++c, '個人資料') + '<div class="idn-form">' + fBasics(m) + '</div>';
      h += chap(++c, '類型') + (prim ? '<p class="idn-fine">主身分的類型固定是「主身分」。</p>' : fType(m));
      h += chap(++c, '人設', '都可以不填') + '<div class="idn-form">' + fPersona(m) + '</div>';
      h += chap(++c, '誰看得到這個身分') + fMode(m);
    }
    h += chap(++c, '上鎖') + '<div class="idn-list">' + (locked(d)
      ? navRow('data-a="setpin" data-id="' + id + '"', IC.lock, '變更 PIN', '切換到這個身分前要輸入 PIN') + navRow('data-a="clearpin" data-id="' + id + '"', IC.x, '取消 PIN', '切換時不再需要 PIN')
      : navRow('data-a="setpin" data-id="' + id + '"', IC.lock, '設定 PIN', '4–8 位數字，切換到這個身分前要先輸入')) + '</div>';
    h += chap(++c, '身分') + '<div class="idn-list">' +
      (live && !act ? navRow('data-a="switch" data-id="' + id + '"', IC.swap, '切換到這個身分', '') : '') +
      (hid ? '' : navRow('data-a="clone" data-id="' + id + '"', IC.copy, '複製身分', '用這個身分的資料建立一個新身分')) +
      (s && s.default_identity === d.identity_id ? staticRow(IC.star, '預設登入身分', '登入時（或目前身分失效時）會用這個身分')
        : (live ? navRow('data-a="setdef" data-id="' + id + '"', IC.star, '設為預設登入身分', '登入時（或目前身分失效時）會用這個身分') : '')) +
      (!prim && d.status === 'active' ? navRow('data-a="setprim" data-id="' + id + '"', IC.crown, '設為主身分', '把帳號的代表身分轉移到這裡') : '') +
      (d.status === 'active' ? navRow('data-a="suspend" data-id="' + id + '"', IC.pause, '暫時停用', '標記為停用，資料都保留，隨時可以恢復') : '') +
      (d.status === 'suspended' ? navRow('data-a="resume" data-id="' + id + '"', IC.play, '恢復使用', '') : '') +
      (!prim && live ? navRow('data-a="archive" data-id="' + id + '"', IC.archive, '封存', '從切換清單收起來，資料都保留') : '') +
      (!prim && d.status === 'archived' ? navRow('data-a="unarchive" data-id="' + id + '"', IC.archive, '解除封存', '') : '') +
      '</div>';
    h += chap(++c, '資料') + '<div class="idn-list">' +
      // 上鎖的身分：匯出前一律先輸入 PIN，由伺服器驗證（warmth_idn_unlock），身分資料也從那裡拿（匯出會帶走這台裝置上它的聊天等資料）
      navRow('data-a="export" data-id="' + id + '"', IC.dl, '匯出資料', locked(d) ? '這個身分有上鎖，匯出前要輸入 PIN' : '下載 JSON：身分資料＋這台裝置上的資料') +
      staticRow(IC.disk, '這台裝置上的資料', '這個身分在本機 localStorage 的大小（不含 IndexedDB）', '<b class="idn-val">' + fmtBytes(size) + '</b>') +
      '</div><p class="idn-fine">匯出的檔案只包含「這台裝置」上的資料；在其他裝置上的聊天與記憶不在裡面。</p>';
    h += chap(++c, '刪除');
    h += prim ? '<p class="idn-fine">主身分要先轉移才能刪除：先把另一個身分「設為主身分」，再回來刪除這個身分。</p>'
      : '<div class="idn-list">' + navRow('data-a="go" data-to="del" data-id="' + id + '"', IC.trash, '刪除身分', '先放進「最近刪除」，' + restoreDays() + ' 天內可以復原', '', 'bad') + '</div>';
    after(edFoot);
    return h;
  };
  function saveEd() {
    var d = find(S.ed && S.ed.id); if (!d || S.busy.save) return;
    var m = S.ed.m, o = JSON.parse(S.ed.orig), patch = {};
    var er = basicsError(m); if (er && !(m.handle === o.handle && er === ERR.IDN_HANDLE_BAD)) { toast(er, 'bad'); return; }
    ['nickname', 'handle', 'bio'].forEach(function (k) { if (m[k] !== o[k]) patch[k] = String(m[k] || '').trim(); });
    ['avatar', 'cover'].forEach(function (k) { if (m[k] !== o[k]) patch[k] = safeImg(m[k]) || null; });
    if (JSON.stringify(m.profile) !== JSON.stringify(o.profile)) {
      // 伺服器是淺層合併：清空的欄位要送 null 才會刪掉
      var np = cleanProfile(m.profile), op = cleanProfile(o.profile), pp = {};
      Object.keys(np).forEach(function (k) { if (JSON.stringify(np[k]) !== JSON.stringify(op[k])) pp[k] = np[k]; });
      Object.keys(op).forEach(function (k) { if (!(k in np)) pp[k] = null; });
      if (Object.keys(pp).length) patch.profile = pp;
    }
    if (m.mode !== o.mode) patch.privacy = { mode: m.mode };
    if (m.type !== o.type && !d.is_primary && TYPE_NAME[m.type]) patch.identity_type = m.type;
    if (!Object.keys(patch).length) { S.ed = null; render(); return; }
    S.busy.save = true; edFoot();
    I.rpc('update', { p_id: d.identity_id, p_patch: patch }).then(function () {
      S.busy.save = false; S.ed = null; toast('已儲存', 'ok');
      var y = view.scrollTop; render(); view.scrollTop = y;
    }, function (e) {
      S.busy.save = false; edFoot();
      if (e && (e.code === 'IDN_HANDLE_TAKEN' || e.code === 'IDN_HANDLE_BAD')) { HC.v = m.handle; HC.s = e.code === 'IDN_HANDLE_TAKEN' ? 'taken' : 'bad'; hcPaint(); }
      toast(errMsg(e), 'bad');
    });
  }
  // PIN 輸入框（伺服器規定：已經有 PIN 的身分，變更／取消 PIN、刪除、永久刪除、複製都要先輸入目前的 PIN）
  // 畫成置中的大字距圓點、底下一條細線；仍然是原生的密碼輸入框（數字鍵盤、自動填入都照常）
  function pinField(label, attr, ac, ph) {
    return '<label class="idn-pin"><span>' + label + '</span><input class="idn-pin-in" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="' + (ac || 'off') + '" maxlength="8" ' + attr + ' placeholder="' + (ph || '4–8 位數字') + '"></label>';
  }
  function pinErr(e) { return !!(e && (e.code === 'IDN_PIN' || e.code === 'IDN_PIN_LOCKED')); }
  function pinRetry(sh, sel) { var el = sh && sh.querySelector(sel); if (el) { el.value = ''; try { el.focus(); } catch (er) { /* 略過 */ } } }
  function pinSheet(d, opt) {
    opt = opt || {};
    var needOld = !!(d.has_pin || opt.needOld);
    openSheet('<h3>' + (needOld ? '變更' : '設定') + '「' + esc(d.nickname) + '」的 PIN</h3>' +
      '<p class="idn-sh-p">' + (needOld ? '要先輸入目前的 PIN 才能換成新的。' : '') + '切換到這個身分前要輸入這組 PIN。15 分鐘內錯 5 次會暫時鎖住。</p>' +
      (needOld ? pinField('目前的 PIN', 'data-sh="old"') : '') +
      pinField('新的 PIN', 'data-sh="p1"', 'new-password') +
      pinField('再輸入一次', 'data-sh="p2"', 'new-password', '再輸入一次') +
      SH_MSG + shBtns('取消', '儲存 PIN'), {
      ok: function (sh, btn) {
        var o = needOld ? sh.querySelector('[data-sh="old"]').value.trim() : null;
        var a = sh.querySelector('[data-sh="p1"]').value.trim(), b = sh.querySelector('[data-sh="p2"]').value.trim();
        if (needOld && !/^\d{4,8}$/.test(o)) { shMsg(sh, '請先輸入目前的 PIN（4–8 位數字）'); return; }
        if (!/^\d{4,8}$/.test(a)) { shMsg(sh, '新的 PIN 要是 4–8 位數字'); return; }
        if (a !== b) { shMsg(sh, '兩次輸入的新 PIN 不一樣'); return; }
        btn.disabled = true;
        I.rpc('set_pin', { p_id: d.identity_id, p_pin: a, p_old: o }).then(function () {
          closeSheet(); toast(needOld ? 'PIN 已變更' : 'PIN 已設定', 'ok'); I.refresh().catch(noop).then(function () { scheduleRender(true); });
        }, function (e) {
          btn.disabled = false;
          // 快取說沒有 PIN，伺服器卻要目前的 PIN（別的裝置剛設定）：改成問目前的 PIN
          if (e && e.code === 'IDN_PIN' && !needOld) { I.refresh().catch(noop).then(function () { pinSheet(find(d.identity_id) || d, { needOld: true }); }); return; }
          shMsg(sh, errMsg(e));
          if (pinErr(e)) pinRetry(sh, '[data-sh="old"]');
        });
      }
    });
  }
  function clearPinSheet(d) {
    openSheet('<h3>取消「' + esc(d.nickname) + '」的 PIN？</h3>' +
      '<p class="idn-sh-p">取消後，切換到這個身分不再需要輸入 PIN。為了確認是你本人，請先輸入目前的 PIN。</p>' +
      pinField('目前的 PIN', 'data-sh="old"') +
      SH_MSG + shBtns('返回', '取消 PIN', 'ok', true), {
      ok: function (sh, btn) {
        var o = sh.querySelector('[data-sh="old"]').value.trim();
        if (!/^\d{4,8}$/.test(o)) { shMsg(sh, '請先輸入目前的 PIN（4–8 位數字）'); return; }
        btn.disabled = true;
        I.rpc('set_pin', { p_id: d.identity_id, p_pin: null, p_old: o }).then(function () {
          closeSheet(); toast('已取消 PIN', 'ok'); I.refresh().catch(noop).then(function () { scheduleRender(true); });
        }, function (e) { btn.disabled = false; shMsg(sh, errMsg(e)); if (pinErr(e)) pinRetry(sh, '[data-sh="old"]'); });
      }
    });
  }
  // 輸入 PIN 解鎖（伺服器驗證，不切換）。成功時 done(完整資料)；PIN 錯誤次數跟切換共用
  function unlockSheet(d, title, text, okLabel, done) {
    openSheet(sheetWho(d) + '<h3>' + title + '</h3><p class="idn-sh-p">' + text + '15 分鐘內錯 5 次會暫時鎖住。</p>' +
      pinField('這個身分的 PIN', 'data-sh="pin"') + SH_MSG + shBtns('取消', okLabel), {
      ok: function (sh, btn) {
        var pin = (sh.querySelector('[data-sh="pin"]').value || '').trim();
        if (!/^\d{4,8}$/.test(pin)) { shMsg(sh, 'PIN 是 4–8 位數字'); return; }
        if (!I.unlock) { shMsg(sh, ERR.IDN_MISSING || '請重新整理頁面後再試'); return; }
        btn.disabled = true;
        I.unlock(d.identity_id, pin).then(function (full) {
          if (!full || full.redacted) { btn.disabled = false; shMsg(sh, '伺服器沒有回傳這個身分的資料，請稍後再試'); return; }
          closeSheet(); done(full);
        }, function (e) { btn.disabled = false; shMsg(sh, errMsg(e)); if (pinErr(e)) pinRetry(sh, '[data-sh="pin"]'); });
      }
    });
  }
  function exportId(d) {
    var rec = {};
    Object.keys(d).forEach(function (k) { if (!/^(pin(?!ned$)|req_id|secret|(?:unlock|access|refresh|session)_token$)/i.test(k)) rec[k] = d[k]; });
    var out = {
      format: 'warmth-identity', version: 1, exported_at: new Date().toISOString(),
      note: 'identity 為身分資料。local 僅包含此裝置上這個身分的部分 localStorage 資料，略過服務憑證、裝置授權、上鎖的月汐紀錄與 IndexedDB。檔案為明文，請妥善保存。',
      identity: rec
    };
    var t = new Date(), name = 'warmth-identity-' + (d.handle || 'identity') + '-' + t.getFullYear() + pad(t.getMonth() + 1) + pad(t.getDate()) + '.json';
    try {
      if (!I || !I.exportLocal || (I.isCurrent && !I.isCurrent())) throw new Error('身分資料無法讀取');
      out.local = I.exportLocal(d.identity_id);
      var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      toast('已匯出 ' + name, 'ok');
    } catch (e) { toast('匯出失敗：' + (e.message || e), 'bad'); }
  }
  function startClone(id) {
    var src = find(id); if (!src) return;
    if (used() >= maxN()) { toast(errMsg({ code: 'IDN_LIMIT' }), 'bad'); return; }
    var D = newDraft(); D.tpl = 'clone'; pickClone(D, src); D.step = 2;
    S.draft = D; S.restored = false; S.pin = S.pin2 = ''; draftSave(true);
    go('create');
  }

  // ================================================================ 5. 刪除流程
  var DEL = { confirm: '', ack: false, reason: '', pin: '' };
  SCREENS.del = function () {
    var d = find(R.arg);
    if (!d) return head('找不到這個身分');
    if (d.is_primary) return head('主身分不能刪除', '主身分要先轉移才能刪除：先把另一個身分「設為主身分」，再回來刪除。');
    if (d.status === 'deleted') return head('這個身分已經刪除', '可以在「最近刪除」復原。');
    if (DEL.id !== d.identity_id) DEL = { id: d.identity_id, confirm: '', ack: false, reason: '', pin: '' };
    var gone = ['AI 聊天紀錄及專屬記憶', '好友、關注及社交關係', '貼文、日記及相簿', '虛擬住宅及專屬道具', '遊戲進度與人生存檔', '桌面及自訂設定'];
    var kept = ['主帳號', '其他身分', '共享虹幣及會員資格'];
    var li = function (t) { return '<li>' + t + '</li>'; };
    var ok = delOk(d), needPin = delNeedPin(d);
    var h = head('刪除身分', '刪除後會先放進「最近刪除」，期限內都可以復原；實際的復原期限以伺服器回傳的日期為準。') + slimHTML(d);
    if (isActive(d)) h += '<div class="idn-note"><span><b>這是你目前使用中的身分</b>，刪除後會自動切換回主身分。</span></div>';
    h += '<div class="idn-two"><div class="gone"><h3>會一起移除</h3><ul class="idn-dash">' + gone.map(li).join('') + '</ul></div>' +
      '<div><h3>不受影響</h3><ul class="idn-dash">' + kept.map(li).join('') + '</ul></div></div>';
    h += chap(0, '確認刪除') + '<div class="idn-form"><label class="idn-field"><span>為什麼要刪除？<i>· 可以不填</i></span><select class="idn-in" data-del="reason">' +
      [['', '不想說'], ['unused', '不再需要這個身分'], ['restart', '想重新開始'], ['privacy', '隱私考量'], ['too_many', '身分太多難管理'], ['other', '其他']].map(function (o) { return '<option value="' + o[0] + '"' + (DEL.reason === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="idn-field"><span>' + (hidden(d) ? '輸入這個身分的暱稱確認' : '輸入暱稱「' + esc(d.nickname) + '」確認') + '</span><input class="idn-in" data-del="confirm" value="' + esc(DEL.confirm) + '" autocomplete="off" placeholder="' + (hidden(d) ? '' : esc(d.nickname)) + '"></label>' +
      (needPin ? pinField('這個身分有上鎖，請輸入目前的 PIN', 'data-del="pin" value="' + esc(DEL.pin || '') + '"') : '') +
      '<label class="idn-check"><input type="checkbox" data-del="ack"' + (DEL.ack ? ' checked' : '') + '><i aria-hidden="true">' + svg(IC.check) + '</i><span>我了解超過 ' + restoreDays() + ' 天復原期限後將無法恢復</span></label></div>';
    h += '<div class="idn-msg" id="idndmsg" role="alert"></div>';
    h += '<div class="idn-actions col"><button type="button" class="idn-btn danger" data-a="delgo" id="idndelgo"' + (ok && !S.busy.del ? '' : ' disabled') + '>' + (S.busy.del ? '<i class="idn-spin"></i>刪除中…' : '確認刪除') + '</button>' +
      (d.status !== 'archived' ? '<button type="button" class="idn-btn text" data-a="delarch">改為封存（資料都保留）</button>' : '') + '</div>';
    return h;
  };
  function delNeedPin(d) { return !!(d && (d.has_pin || (DEL.id === d.identity_id && DEL.needPin))); }
  function delOk(d) {
    // 上鎖（遮蔽）的身分這裡不知道暱稱：只要有填，由伺服器比對
    return (hidden(d) ? !!DEL.confirm.trim() : DEL.confirm.trim() === String(d.nickname || '').trim()) && DEL.ack && (!delNeedPin(d) || /^\d{4,8}$/.test(DEL.pin || ''));
  }
  function delState() {
    var d = find(R.arg), b = $('idndelgo');
    if (b && d) b.disabled = !delOk(d) || !!S.busy.del;
  }
  function doDelete() {
    var d = find(R.arg); if (!d || S.busy.del) return;
    var wasActive = isActive(d);
    S.busy.del = true; rerenderKeep();
    I.rpc('delete', { p_id: d.identity_id, p_confirm: DEL.confirm.trim(), p_reason: DEL.reason || null, p_pin: delNeedPin(d) ? DEL.pin : null }).then(function (r) {
      S.busy.del = false; DEL = { confirm: '', ack: false, reason: '', pin: '' };
      var when = r && r.purge_at ? fmtDate(r.purge_at) : '';
      var msg = '已刪除「' + d.nickname + '」。' + (when ? when + ' 前可以在「最近刪除」復原。' : '可以在「最近刪除」復原。');
      if (wasActive) {
        toast(msg + '正在切換回主身分…', 'ok');
        var p = primaryId();
        try { history.replaceState(null, '', '#manage'); } catch (e) { /* 略過 */ }   // 重新載入後回到管理，而不是已刪除身分的刪除頁
        if (p) trySwitch(p, { force: true, title: '切換回主身分', text: msg + '<br>現在要切換回主身分。' });
        return;
      }
      toast(msg, 'ok');
      I.refresh().catch(noop).then(function () { STACK = []; show({ name: 'manage', arg: '' }); });
    }, function (e) {
      S.busy.del = false;
      // PIN 錯（或快取不知道這個身分有 PIN）：清掉 PIN 欄位、顯示伺服器回的剩餘次數
      if (pinErr(e)) { DEL.pin = ''; if (!d.has_pin) DEL.needPin = true; }
      rerenderKeep();
      if (pinErr(e)) { var pi = view.querySelector('[data-del="pin"]'); if (pi) try { pi.focus(); } catch (er) { /* 略過 */ } }
      var m = $('idndmsg'); if (m) { m.textContent = errMsg(e); m.classList.add('show'); }
      toast(errMsg(e), 'bad');
    });
  }
  function archiveId(d) {
    var wasActive = isActive(d);
    return mutate('archive', { p_id: d.identity_id }, '已封存「' + d.nickname + '」').then(function () {
      if (wasActive && primaryId()) { trySwitch(primaryId(), { force: true, title: '切換回主身分', text: '「' + esc(d.nickname) + '」已封存，現在要切換回主身分。' }); return; }
      if (R.name === 'del') { STACK = []; show({ name: 'manage', arg: '' }); }
    }).catch(noop);
  }

  // ================================================================ 6. 最近刪除
  SCREENS.deleted = function () {
    var L = all().filter(function (d) { return d.status === 'deleted'; }).sort(function (a, b) { return String(b.deleted_at || '').localeCompare(String(a.deleted_at || '')); });
    if (!L.length) return head('最近刪除', '最近沒有刪除的身分。刪除的身分會在這裡保留 ' + restoreDays() + ' 天，期限內都可以復原。');
    return head('最近刪除', '刪除的身分會保留到下面的日期，期限內可以復原；也可以提前永久刪除。') +
      '<div class="idn-list idn-dels">' + L.map(function (d) {
        var left = d.purge_at ? daysLeft(d.purge_at) : null, id = esc(d.identity_id);
        return '<div class="idn-delrow">' + av(d, 44) + '<span class="idn-row-tx"><b class="idn-name">' + esc(d.nickname) + '</b>' +
          '<small>@' + esc(d.handle || '') + ' · 刪除於 ' + esc(fmtDate(d.deleted_at) || '—') + '</small>' +
          (d.purge_at ? '<small>保留到 ' + esc(fmtDate(d.purge_at)) + ' · <b' + (left <= 3 ? ' class="bad"' : '') + '>還剩 ' + left + ' 天</b></small>' : '') +
          '<span class="idn-delrow-act"><button type="button" class="idn-link" data-a="restore" data-id="' + id + '">復原</button>' +
          '<button type="button" class="idn-link bad" data-a="purge" data-id="' + id + '">永久刪除</button></span></span></div>';
      }).join('') + '</div>';
  };
  function restoreId(d) {
    if (S.busy.restore) return;
    S.busy.restore = true;
    I.rpc('restore', { p_id: d.identity_id }).then(function () {
      S.busy.restore = false; toast('已復原「' + d.nickname + '」', 'ok');
      I.refresh().catch(noop).then(function () { scheduleRender(true); });
    }, function (e) {
      S.busy.restore = false;
      // 刪除期間專屬 ID 照理會保留；真的被占用時，伺服器不允許修改已刪除身分的 ID，只能老實說明
      if (e && e.code === 'IDN_HANDLE_TAKEN') { confirmSheet({ av: d, title: '暫時無法復原', text: '「' + esc(d.nickname) + '」原本的專屬 ID @' + esc(d.handle) + ' 現在被占用了，而已刪除的身分不能修改 ID，所以暫時無法復原。可以透過「錯誤回報與建議」聯絡我們處理。', ok: '知道了', single: true }, function (done) { done(); }); return; }
      toast(errMsg(e), 'bad');
    });
  }
  function purgeSheet(d, opt) {
    var needPin = !!(d.has_pin || (opt && opt.needPin));
    openSheet('<h3>永久刪除「' + esc(d.nickname) + '」？</h3>' +
      '<p class="idn-sh-p">永久刪除後<b>無法復原</b>：伺服器上的個人資料會清空、專屬 ID @' + esc(d.handle) + ' 會釋出，這台裝置上這個身分的資料也會一起清掉。</p>' +
      '<label class="idn-field"><span>' + (hidden(d) ? '輸入這個身分的暱稱確認' : '輸入暱稱「' + esc(d.nickname) + '」確認') + '</span><input class="idn-in" data-sh="confirm" autocomplete="off" placeholder="' + (hidden(d) ? '' : esc(d.nickname)) + '"></label>' +
      (needPin ? pinField('這個身分有上鎖，請輸入它的 PIN', 'data-sh="pin"') : '') +
      SH_MSG + shBtns('取消', '永久刪除', 'ok', true), {
      ok: function (sh, btn) {
        var c = (sh.querySelector('[data-sh="confirm"]').value || '').trim();
        if (hidden(d) ? !c : c !== String(d.nickname || '').trim()) { shMsg(sh, ERR.IDN_CONFIRM); return; }
        var pin = needPin ? (sh.querySelector('[data-sh="pin"]').value || '').trim() : null;
        if (needPin && !/^\d{4,8}$/.test(pin)) { shMsg(sh, 'PIN 是 4–8 位數字'); return; }
        btn.disabled = true;
        I.rpc('purge', { p_id: d.identity_id, p_confirm: c, p_pin: pin }).then(function () {
          var p = I.purgeLocal ? I.purgeLocal(d.identity_id) : Promise.resolve(0);
          return Promise.resolve(p).catch(noop);
        }).then(function () {
          closeSheet(); toast('已永久刪除「' + d.nickname + '」', 'ok');
          I.refresh().catch(noop).then(function () { scheduleRender(true); });
        }, function (e) {
          btn.disabled = false;
          if (e && e.code === 'IDN_PIN' && !needPin) { purgeSheet(d, { needPin: true }); return; }
          shMsg(sh, errMsg(e));
          if (pinErr(e)) pinRetry(sh, '[data-sh="pin"]');
        });
      }
    });
  }

  // ================================================================ 8. 切換偏好
  SCREENS.prefs = function () {
    var p = prefs(), b = !!S.busy.prefs;
    return head('切換偏好', '這些偏好跟著帳號走，所有身分與裝置共用。') + '<div class="idn-set idn-prefs">' +
      tog('anim', p.anim !== false, '播放轉場動畫', '切換身分時的液態玻璃轉場', b) +
      tog('sound', p.sound !== false, '提示音', '切換時播放一聲輕柔的提示音', b) +
      tog('confirm', p.confirm === true, '切換前先確認', '點了身分之後先跳出確認視窗，避免誤觸', b) + '</div>';
  };
  function setPref(k, v) {
    if (S.busy.prefs) return;
    var np = Object.assign({}, prefs()); np[k] = v;
    S.busy.prefs = true; rerenderKeep();
    I.rpc('prefs_set', { p_prefs: np }).then(function () { return I.refresh(); }).then(function () {
      S.busy.prefs = false; toast('已儲存', 'ok'); rerenderKeep();
    }, function (e) { S.busy.prefs = false; toast(errMsg(e), 'bad'); rerenderKeep(); });
  }

  // ================================================================ 操作紀錄
  var ACTION = {
    create: '建立身分', auto_create: '自動建立主身分', update: '修改資料', 'switch': '切換身分', archive: '封存', unarchive: '解除封存',
    suspend: '暫時停用', resume: '恢復使用', 'delete': '刪除', restore: '復原', purge: '永久刪除', purge_due: '到期自動永久刪除',
    set_primary: '設為主身分', set_default: '設為預設登入身分', set_pin: '設定 PIN', clear_pin: '取消 PIN', pin: '設定 PIN',
    pin_fail: 'PIN 輸入錯誤', pin_ok: 'PIN 驗證通過', pin_locked: 'PIN 錯誤太多次，暫時鎖住', reorder: '調整順序', prefs: '更新切換偏好', prefs_set: '更新切換偏好'
  };
  SCREENS.audit = function () {
    if (S.audit === null && !S.busy.audit) after(loadAudit);
    if (S.busy.audit || S.audit === null) {
      if (S.auditErr) return errorHTML(S.auditErr, '讀不到操作紀錄');
      return head('操作紀錄') + '<div class="idn-list idn-skaudit" aria-hidden="true">' + [1, 2, 3, 4].map(function () { return '<div class="idn-skline"><div><i class="idn-sk l1"></i><i class="idn-sk l2"></i></div></div>'; }).join('') + '</div><p class="idn-fine center" role="status">正在讀取操作紀錄…</p>';
    }
    rightEl.innerHTML = '<button type="button" class="idn-round" data-a="auditload" aria-label="重新整理">' + svg(IC.refresh) + '</button>';
    if (!S.audit.length) return head('操作紀錄', '還沒有操作紀錄。建立、切換、刪除身分時都會記在這裡。');
    return head('操作紀錄', '顯示最近 50 筆。') + '<div class="idn-list">' + S.audit.map(function (r) {
      var d = r.identity_id ? find(r.identity_id) : null, det = r.detail || {};
      var who = d ? d.nickname : (det.nickname || '');
      return '<div class="idn-audit"><span class="idn-row-tx"><b>' + esc(r.action === 'set_pin' && det.set === false ? '取消 PIN' : (ACTION[r.action] || r.action || '操作')) + '</b>' + (who ? '<small>「' + esc(who) + '」</small>' : '') + '</span>' +
        '<time>' + esc(fmtTime(r.at || r.created_at)) + '</time></div>';
    }).join('') + '</div>';
  };
  function loadAudit() {
    S.busy.audit = true; S.auditErr = null;
    I.rpc('audit', { p_id: null, p_limit: 50 }).then(function (r) {
      S.busy.audit = false;
      S.audit = Array.isArray(r) ? r : (r && (r.items || r.audit || r.rows)) || [];
      if (R.name === 'audit') rerenderKeep();
    }, function (e) { S.busy.audit = false; S.audit = null; S.auditErr = e; if (R.name === 'audit') rerenderKeep(); });
  }

  // ---------------------------------------------------------------- 底部面板（sheet）
  var SH = null;
  function openSheet(html, handlers, opt) {
    SH = { on: handlers || {}, opt: opt || {} };
    sheetWrap.innerHTML = '<div class="idn-scrim" data-a="shclose"></div><div class="idn-sheet" role="dialog" aria-modal="true" data-no-press><i class="idn-grab" aria-hidden="true"></i>' + html + '</div>';
    sheetWrap.hidden = false;
    void sheetWrap.offsetWidth;
    sheetWrap.classList.add('on');
    var f = sheetWrap.querySelector('input:not([type=checkbox])'); if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* 略過 */ } }, REDUCED ? 0 : 280);
  }
  function closeSheet(now) {
    if (sheetWrap.hidden) return;
    SH = null;
    sheetWrap.classList.remove('on');
    var done = function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } };
    if (now || REDUCED) done(); else setTimeout(done, 280);
  }
  function shMsg(sh, m) { var el = sh.querySelector('[data-sh="msg"]'); if (el) { el.textContent = m; el.classList.add('show'); } }
  function confirmSheet(o, run) {
    openSheet((o.av ? sheetWho(o.av) : '') + '<h3>' + o.title + '</h3><p class="idn-sh-p">' + o.text + '</p>' +
      SH_MSG + shBtns(o.single ? '' : '取消', o.ok, 'ok', o.danger), {
      ok: function (sh, btn) {
        btn.disabled = true;
        run(function () { closeSheet(); }, function (e) { btn.disabled = false; shMsg(sh, errMsg(e)); });
      }
    });
  }

  // ---------------------------------------------------------------- 互動
  function rerenderKeep() { var y = view.scrollTop; render(); view.scrollTop = y; }
  function modelChanged() {
    if (R.name === 'create') { draftSave(); updatePreview(); }
    else if (R.name === 'id') { edFoot(); updatePreview(); }
  }
  function newIdentity() {
    if (used() >= maxN()) { toast(errMsg({ code: 'IDN_LIMIT' }), 'bad'); return; }
    go('create');
  }
  var ACT = {
    back: back,
    retry: function () { sync(); },
    recheck: function () { if (online()) sync(); else { render(); toast('還沒有偵測到雲端帳號的登入'); } },
    go: function (b) { var to = b.getAttribute('data-to'), id = b.getAttribute('data-id'); if (to === 'audit') S.audit = null; go(to, id || ''); },
    open: function (b) { go('id', b.getAttribute('data-id')); },
    'new': newIdentity,
    'switch': function (b) { trySwitch(b.getAttribute('data-id')); },
    peek: function (b) { peek(b.getAttribute('data-id')); },
    sortmode: function () { S.sort = !S.sort; rerenderKeep(); },
    // 建立器
    tpl: function (b) {
      var D = S.draft, v = b.getAttribute('data-v'); if (!D || D.tpl === v) return;
      D.tpl = v; resetContent(D);
      if (v === 'clone') { var a = cur(); if (a) pickClone(D, a); }
      draftSave(); rerenderKeep();
    },
    pickclone: function (b) { var D = S.draft, s = find(b.getAttribute('data-id')); if (!D || !s) return; pickClone(D, s); draftSave(); rerenderKeep(); },
    step: function (b) { var D = S.draft, v = +b.getAttribute('data-v'); if (!D || v >= D.step) return; D.step = v; draftSave(); render(); view.scrollTop = 0; },
    next: function () {
      var D = S.draft; if (!D) return;
      var er = stepError(D, D.step);
      if (er) { toast(er, 'bad'); return; }
      D.step = Math.min(5, D.step + 1); S.restored = false; draftSave(true); render(); view.scrollTop = 0;
    },
    prev: function () { var D = S.draft; if (!D || D.step <= 0) return; D.step--; draftSave(true); render(); view.scrollTop = 0; },
    restart: function () {
      confirmSheet({ title: '捨棄草稿，重新開始？', text: '目前填好的內容都會清掉。', ok: '重新開始', danger: true }, function (done) {
        draftClear(); ensureDraft(); S.restored = false; done(); render(); view.scrollTop = 0;
      });
    },
    rand: function () { var m = model(); if (!m) return; m.handle = randHandle(); var el = view.querySelector('[data-m="handle"]'); if (el) el.value = m.handle; handleCheck(m.handle); modelChanged(); },
    rmimg: function (b) { var m = model(); if (!m) return; m[b.getAttribute('data-k')] = ''; modelChanged(); rerenderKeep(); },
    mode: function (b) { var m = model(); if (!m) return; m.mode = b.getAttribute('data-v'); modelChanged(); rerenderKeep(); },
    type: function (b) { var m = model(); if (!m) return; m.type = b.getAttribute('data-v'); modelChanged(); rerenderKeep(); },
    tog: function (b) {
      var k = b.getAttribute('data-k');
      if (R.name === 'prefs') { var p = prefs(); setPref(k, k === 'confirm' ? !(p.confirm === true) : p[k] === false); return; }
      var D = S.draft; if (!D) return;
      D[k] = !D[k]; if (k === 'lock' && !D.lock) { S.pin = ''; S.pin2 = ''; }
      draftSave(); rerenderKeep();
    },
    create: function () { submitCreate(); },
    // 管理
    pin: function (b) { var d = find(b.getAttribute('data-id')); if (!d || S.busy.pin) return; S.busy.pin = true; I.rpc('update', { p_id: d.identity_id, p_patch: { pinned: !d.pinned } }).then(function () { S.busy.pin = false; toast(d.pinned ? '已取消釘選' : '已釘選到最前面', 'ok'); scheduleRender(true); }, function (e) { S.busy.pin = false; toast(errMsg(e), 'bad'); }); },
    move: function (b) { moveId(b.getAttribute('data-id'), +b.getAttribute('data-dir')); },
    unarchive: function (b) { var d = find(b.getAttribute('data-id')); if (d) mutate('unarchive', { p_id: d.identity_id }, '已解除封存「' + d.nickname + '」').catch(noop); },
    archive: function (b) { var d = find(b.getAttribute('data-id')); if (d) archiveId(d); },
    suspend: function (b) {
      var d = find(b.getAttribute('data-id')); if (!d) return;
      confirmSheet({ av: d, title: '暫時停用「' + esc(d.nickname) + '」？', text: '停用後資料都會保留，之後可以隨時恢復。', ok: '暫時停用' }, function (done, fail) {
        mutate('suspend', { p_id: d.identity_id }, '已暫時停用「' + d.nickname + '」').then(done, fail);
      });
    },
    resume: function (b) { var d = find(b.getAttribute('data-id')); if (d) mutate('resume', { p_id: d.identity_id }, '已恢復「' + d.nickname + '」').catch(noop); },
    setdef: function (b) { var d = find(b.getAttribute('data-id')); if (d) mutate('set_default', { p_id: d.identity_id }, '已把「' + d.nickname + '」設為預設登入身分').catch(noop); },
    setprim: function (b) {
      var d = find(b.getAttribute('data-id')), p = find(primaryId()); if (!d) return;
      confirmSheet({ av: d, title: '把「' + esc(d.nickname) + '」設為主身分？', text: '主身分是帳號的代表身分，不能刪除也不能封存。' + (p ? '原本的主身分「' + esc(p.nickname) + '」會變成「日常小號」，之後可以封存或刪除。' : '') + '這台裝置上各身分的資料不會因此對調。', ok: '設為主身分' }, function (done, fail) {
        mutate('set_primary', { p_id: d.identity_id }, '「' + d.nickname + '」現在是主身分').then(done, fail);
      });
    },
    setpin: function (b) { var d = find(b.getAttribute('data-id')); if (d) pinSheet(d); },
    clearpin: function (b) { var d = find(b.getAttribute('data-id')); if (d) clearPinSheet(d); },
    clone: function (b) { startClone(b.getAttribute('data-id')); },
    'export': function (b) {
      var d = find(b.getAttribute('data-id')); if (!d) return;
      if (!locked(d)) { exportId(d); return; }
      unlockSheet(d, '匯出上鎖的身分', '匯出會帶走這個身分的資料與這台裝置上它的聊天等資料，請先輸入 PIN。', '匯出', exportId);
    },
    relock: function (b) {
      var d = find(b.getAttribute('data-id')); if (!d) return;
      unlockSheet(d, '重新解鎖這台裝置', '輸入 PIN 後，這台裝置會再次顯示這個身分的資料。', '解鎖', function () {
        toast('已解鎖', 'ok'); I.refresh().catch(noop).then(function () { scheduleRender(true); });
      });
    },
    edsave: saveEd,
    edreset: function () { S.ed = null; rerenderKeep(); toast('已還原成目前的資料'); },
    // 刪除與復原
    delgo: doDelete,
    delarch: function () { var d = find(R.arg); if (d) archiveId(d); },
    restore: function (b) { var d = find(b.getAttribute('data-id')); if (d) restoreId(d); },
    purge: function (b) { var d = find(b.getAttribute('data-id')); if (d) purgeSheet(d); },
    auditload: function () { S.audit = null; rerenderKeep(); },
    // 面板
    shclose: function () { if (SH && SH.opt.noDismiss) return; closeSheet(); },
    shbtn: function (b) { var k = b.getAttribute('data-k'), f = SH && SH.on[k]; if (f) f(sheetWrap.querySelector('.idn-sheet'), b); }
  };
  root.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-a]') : null;
    if (!b || !root.contains(b) || b.disabled || root.classList.contains('idn-switching')) return;
    var f = ACT[b.getAttribute('data-a')];
    if (f) { e.preventDefault(); f(b, e); }
  });
  function onInput(e) {
    var t = e.target;
    var p = t.getAttribute && t.getAttribute('data-m');
    if (p) {
      var m = model(); if (!m) return;
      var v = t.value;
      if (p === 'handle') { var lv = v.toLowerCase(); if (lv !== v) { var pos = t.selectionStart; t.value = lv; try { t.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } } v = lv; }
      if (p === 'profile.tags') v = splitTags(v);
      setPath(m, p, v);
      var c = view.querySelector('[data-cnt="' + p + '"]'); if (c) { var mx = +t.getAttribute('maxlength'), n = len(t.value); c.textContent = n + '／' + mx; c.classList.toggle('near', nearMax(n, mx)); }
      if (p === 'handle') handleCheck(v);
      modelChanged();
      return;
    }
    var pn = t.getAttribute && t.getAttribute('data-pin');
    if (pn) { t.value = t.value.replace(/\D/g, ''); if (pn === '1') S.pin = t.value; else S.pin2 = t.value; return; }
    var dl = t.getAttribute && t.getAttribute('data-del');
    if (dl === 'confirm') { DEL.confirm = t.value; delState(); return; }
    if (dl === 'pin') { t.value = t.value.replace(/\D/g, ''); DEL.pin = t.value; delState(); return; }
    if (dl === 'reason') { DEL.reason = t.value; return; }
    if (dl === 'ack') { DEL.ack = t.checked; delState(); return; }
    var sh = t.getAttribute && t.getAttribute('data-sh');
    if (sh === 'pin' || sh === 'p1' || sh === 'p2' || sh === 'old') { t.value = t.value.replace(/\D/g, ''); }
  }
  root.addEventListener('input', onInput);
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-file')) { onFile(t); return; }
    if (t.getAttribute && t.getAttribute('data-del') === 'ack') onInput(e);
  });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !sheetWrap.hidden) { e.preventDefault(); ACT.shclose(); return; }
    if (e.key === 'Enter' && !sheetWrap.hidden && e.target.tagName === 'INPUT') { var b = sheetWrap.querySelector('[data-a="shbtn"]:last-of-type'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  });
  // 在別的畫面登入、登出、切換：跟著更新
  window.addEventListener('storage', function (e) { if (e.key === 'yowen_supabase_auth_v1') { if (online()) sync(); else render(); } });
  if (I && typeof I.on === 'function') {
    const subscribe=()=>I.on(()=>scheduleRender(false));
    if(WOS?.bindHost) WOS.bindHost(subscribe);
    else {
      const release=subscribe();
      window.addEventListener('pagehide',()=>release?.(),{once:true});
    }
  }

  // ---------------------------------------------------------------- 開始
  R = parse(location.hash);
  try { history.replaceState(null, '', '#' + hashOf(R)); } catch (e) { /* 略過 */ }
  render(true);
  if (online()) sync();
})();

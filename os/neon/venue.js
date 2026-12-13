// 新霓市・場所畫面與物件互動（NeonVenue）
// 接口與欄位：docs/neon-city/world.md 第 3、4 節。資料包（os/neon/w/*.js）只寫資料，這裡負責：
//   這一帶的場所清單 NeonVenue.area()、進場所 NeonVenue.open(id)（門票、營業時間、樓層、2.5D 場景／清單）、
//   物件卡 NeonVenue.card(code)、共用行為（開關、換款式、貨架結帳、收納、閱讀、小遊戲、系統畫面、交談、拍照、圖鑑、人生紀錄、移動）。
// 規則跟 place.js 是同一套語意（九種狀態、同樣的檢查順序、冷卻、每日次數、需要的東西、營業時間、停電、先算好再一次結算），
// 在這裡自己實作（NeonVenue.R，純函式、不碰畫面），不去改 place.js。
//   - 改遊戲數值只走 NeonWorld.apply／pay：一個動作一次結算，失敗就整筆不生效，原因直接顯示在卡片上。
//   - 物件狀態、冷卻、每日次數、收納的東西、門票、去過的場所都存在每區的 store（NeonWorld.wst）。
//   - 還沒做好的東西（小遊戲、系統畫面、NPC…）一律顯示「開發中」而且不能按。
//   - 檔案最上層不碰 document（Node vm 規則測試要載得起來）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonVenue && G.NeonVenue.v)) return;
  var SOON = W.SOON || '開發中', WAIT = '準備中…', SRC = 'venue';

  // ================= 小工具與對照表 =================
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function each(o, f) { if (isObj(o)) Object.keys(o).forEach(function (k) { f(k, o[k]); }); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sg(n) { return (n > 0 ? '+' : '−') + Math.abs(n); }
  function UI() { return G.NeonUI; }
  function CAT() { return G.NeonCatalog; }
  function LIB() { return G.NeonLib; }
  function NPC() { return G.NeonNPC; }
  function nm(id) { var C = CAT(); return (C && C.name(id)) || id; }
  function warn() { try { console.warn.apply(console, ['[新霓市場所]'].concat([].slice.call(arguments))); } catch (e) {} }
  function hnd(kind, name) { return name ? W.handler(kind, name) : null; }
  function hasItem(s, id) { return !!(s && Array.isArray(s.items) && s.items.some(function (it) { return it && it.id === id; })); }

  var TYPES = { move: '移動', scene: '場景', furn: '家具', device: '設備', goods: '商品', npc: '人物', collect: '收藏', env: '環境', create: '創作', event: '事件', biz: '經營', puzzle: '謎題' };
  // 九種狀態：[顯示文字, 燈號]
  var STATES = { locked: ['未解鎖', 'off'], ready: ['可使用', 'ok'], busy: ['使用中', 'warn'], cool: ['冷卻中', 'warn'], taken: ['已被占用', 'warn'], lack: ['缺少材料', 'warn'], fix: ['需要維護', 'bad'], closed: ['暫停營業', 'off'], done: ['完成', 'ok'] };
  var SK = { cook: '料理', paint: '繪畫', music: '音樂', dance: '舞蹈', act: '演技', code: '程式', biz: '商業', photo: '攝影', lang: '語言', garden: '園藝', design: '設計', craft: '手作' };
  var AT = { cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '財商', hp: '健康' };
  var DN = { core: '霓虹中心', alley: '舊巷', port: '星港', academy: '瀾核', green: '灰線', sea: '海堤' };
  var ROLE = { owner: '老闆', staff: '員工', visitor: '訪客' };
  var CATICON = { '購物': '🛍️', '餐飲': '🍽️', '街道': '🚏', '公園': '🌳', '交通': '🚉', '住宅': '🏠', '娛樂': '🎡', '文化': '🏛️', '學習': '📚', '工作': '💼', '服務': '🏥', '創作': '🎨', '演藝': '🎤', '科技': '🔬', '自然': '🌿', '旅宿': '🏨', '寵物': '🐾', '節慶': '🎉', '公共': '🏙️', '休閒': '☕' };
  // 文字裡的代換：{dist} 區的代號、{distName} 區名、{loc} 地點名稱、{li} 地點序號（到處都有的場所用來分辨「這是哪裡的」）
  function tpl(str, s) {
    str = String(str == null ? '' : str);
    if (!s || str.indexOf('{') < 0) return str;
    return str.replace(/\{(dist|distName|loc|li)\}/g, function (m, k) { return k === 'dist' ? String(s.dist || '') : k === 'distName' ? String(s.distName || '') : k === 'loc' ? String(s.locName || '') : String(s.loc == null ? '' : s.loc); });
  }

  // ================= 規則（純函式，不碰畫面） =================
  var R = {};
  R.TYPES = TYPES; R.STATES = STATES;
  R.hrs = function (h) { return W.hm(h[0] * 60) + '–' + W.hm(h[1] * 60); };
  R.isOpen = function (h, min) { if (!Array.isArray(h) || h.length < 2) return true; var o = h[0] * 60, c = h[1] * 60; if (o <= 0 && c >= 1440) return true; return o < c ? (min >= o && min < c) : (min >= o || min < c); };
  R.blackout = function (s) { var f = s && s.flags && s.flags['city.blackout']; return f != null && f !== false && Number(f) === s.day; };
  R.adult = function (s) { var a = s && s.me && s.me.age; return typeof a === 'number' && isFinite(a) && a >= 18; };
  R.lv = function (s, k) { var xp = (s && s.skill && s.skill[k]) || 0; return cl(1 + Math.floor(Math.sqrt(Math.max(0, xp) / 12)), 1, 100); };
  // 出現條件（場所、物件、動作都可以寫 when）：列出的條件全部符合才出現
  R.when = function (w, s) {
    if (!isObj(w)) return true;
    if (!s) return false;
    var c = W.cal(s);
    if (Array.isArray(w.season) && w.season.indexOf(c.season) < 0) return false;
    if (Array.isArray(w.m) && w.m.indexOf(c.m) < 0) return false;
    if (Array.isArray(w.d) && w.d.length === 2 && !(w.d[0] <= w.d[1] ? (c.d >= w.d[0] && c.d <= w.d[1]) : (c.d >= w.d[0] || c.d <= w.d[1]))) return false;
    if (w.fest != null) { var N = G.NeonNews, f = null; try { f = N && typeof N.fest === 'function' ? N.fest(s) : null; } catch (e) { f = null; } if (!Array.isArray(f) || f.indexOf(w.fest) < 0) return false; }
    if (Array.isArray(w.wx) && w.wx.indexOf(s.wx) < 0) return false;
    if (Array.isArray(w.hrs) && !R.isOpen(w.hrs, s.min)) return false;
    return true;
  };
  // 這次互動的背景：s 快照、v 場所、role 身分、dist 算物價用的區（到處都有的場所用玩家所在的區）、x 場所所屬那一區的 store 資料
  R.ctx = function (snap, venue) {
    var s = snap || W.snap(), v = typeof venue === 'string' ? W.venue(venue) : venue;
    var c = { s: s, v: v || null, W: W, role: 'visitor', dist: s ? s.dist : '', x: null };
    if (v && v.id) { c.role = W.role(v.id, s); if (v.dist && v.dist !== '*') c.dist = v.dist; c.x = W.wst(v.id).get(); }
    return c;
  };
  // 價格＝基準價 × 當區倍率 × W.mod('price')，四捨五入、最少 1（基準價 0 就是免費）
  R.mult = function (c, item, cat) { var C = CAT(), m = (C && C.MULT && C.MULT[c.dist]) || 1; return m * W.mod('price', { dist: c.dist, venue: c.v ? c.v.id : '', item: item || '', cat: cat || '' }); };
  R.price = function (c, base, item, cat) { base = Number(base) || 0; if (base <= 0) return 0; return Math.max(1, Math.round(base * R.mult(c, item, cat))); };
  R.rooms = function (v) { var out = []; (v && Array.isArray(v.rooms) ? v.rooms : []).forEach(function (r) { if (Array.isArray(r) && r[0]) out.push([String(r[0]), String(r[1] || r[0])]); }); return out; };
  function roomName(v, key) { var rs = R.rooms(v), i; for (i = 0; i < rs.length; i++) if (rs[i][0] === key) return rs[i][1]; return ''; }
  function roomOf(v, o) { var rs = R.rooms(v); return o.room != null ? String(o.room) : (rs.length ? rs[0][0] : ''); }
  R.venueVisible = function (v, s) { return !!v && (!v.when || R.when(v.when, s)); };
  R.objVisible = function (c, o) { return !o.when || R.when(o.when, c.s); };
  // 某個房間裡現在看得到的物件
  R.objs = function (c, v, room) {
    var rs = R.rooms(v), key = room != null && room !== '' ? String(room) : (rs.length ? rs[0][0] : '');
    return (v && Array.isArray(v.objs) ? v.objs : []).filter(function (o) { return (!rs.length || roomOf(v, o) === key) && R.objVisible(c, o); });
  };
  // 營業狀態：{ open, text, why }（why 是不能進去的原因）
  R.openInfo = function (v, s) {
    var h = v && v.hours, min = s ? s.min : 0;
    if (v && v.power && R.blackout(s)) return { open: false, text: '停電中', why: '暫停營業（停電）' };
    if (!Array.isArray(h) || (h[0] <= 0 && h[1] >= 24)) return { open: true, text: '全天開放', why: '' };
    if (R.isOpen(h, min)) return { open: true, text: '營業中（到 ' + W.hm(h[1] * 60) + '）', why: '' };
    return { open: false, text: '休息中（' + W.hm(h[0] * 60) + ' 開）', why: '暫停營業（營業時間 ' + R.hrs(h) + '）' };
  };
  // 門票：當天第一次進去要買（員工、老闆、持有通行證的人不用）
  R.ticket = function (c) {
    var v = c.v, t = v && v.ticket;
    if (!isObj(t) || !(t.price > 0) || !c.x) return null;
    var paid = c.x.tk[v.id] === c.s.day, free = c.role !== 'visitor' || (t.pass != null && hasItem(c.s, t.pass));
    return { n: String(t.n || (v.name + '門票')), price: R.price(c, t.price, '', '票券'), paid: paid, free: free, need: !paid && !free };
  };
  R.buyTicket = function (c) {
    var t = R.ticket(c);
    if (!t || !t.need) return { ok: true, err: '', price: 0 };
    var r = W.pay(t.price, t.n, null, SRC + '.ticket');
    if (!r.ok) return { ok: false, err: r.err || '沒有成功', price: t.price };
    c.x.tk[c.v.id] = c.s.day; W.wst(c.v.id).save();
    return { ok: true, err: '', price: t.price };
  };

  // —— 動作 ——
  // 冷卻與每日次數的鍵：'代號:動作'；到處都有的場所（dist '*'）每個地點各算各的，後面多一段 '@區+地點序號'
  R.key = function (o, a, c) {
    var k = o.code + ':' + a.id, v = c && c.v;
    if (v && v.dist === '*' && c.s && !(Array.isArray(v.near) && v.near.length === 1 && v.near[0] === '我的家')) k += '@' + c.s.dist + c.s.loc;
    return k;
  };
  function ox(o) { return W.wst(o.code).get(); }
  R.coolLeft = function (c, o, a) { var t = ox(o).cd[R.key(o, a, c)]; return t ? Math.max(0, t - W.T(c.s)) : 0; };
  R.capUsed = function (c, o, a) { var u = ox(o).cap[R.key(o, a, c)]; return Array.isArray(u) && u[0] === c.s.day ? u[1] : 0; };
  R.busyLeft = function (c, o) { var b = W.st(o.code)._busy; return typeof b === 'number' ? Math.max(0, b - W.T(c.s)) : 0; };
  R.missing = function (s, inv) { var miss = ''; each(inv, function (k, n) { if (!miss && (((s.inv || {})[k]) || 0) < n) miss = nm(k); }); return miss; };
  // 座位上有沒有人（問 NeonNPC）：回傳那個人或 null
  R.seatNpc = function (c, o) {
    var N = NPC();
    if (!N || typeof N.seatTaken !== 'function' || !(o.seats > 0)) return null;
    try { return N.seatTaken(o.code, c.s, o.seats) || null; } catch (e) { warn('座位查詢出錯', e); return null; }
  };
  R.ost = function (c, o) {
    var f = hnd('OST', o.ost) || W.handler('OST', o.code);
    if (!f) return null;
    try { var r = f(c, o); return r && STATES[r.k] ? { k: r.k, why: String(r.why || '') } : null; } catch (e) { warn('OST 出錯', o.code, e); return null; }
  };
  // 動作屬於哪一種行為（決定按了之後開什麼）
  R.kind = function (a) { return a.shop ? 'shop' : a.box ? 'box' : a.mini != null ? 'mini' : a.ui != null ? 'ui' : a.talk != null ? 'talk' : a.read != null ? 'read' : a.pick != null ? 'pick' : 'plain'; };
  function roleOk(want, role) { return want === 'owner' ? role === 'owner' : want === 'staff' ? role !== 'visitor' : want === 'visitor' ? role === 'visitor' : true; }
  function isHere(venueId, s) { return W.here(s).some(function (v) { return v.id === venueId; }); }
  R.visible = function (c, o, a) {
    if (!a || !a.id) return false;
    if (a.role && !roleOk(a.role, c.role)) return false;
    if (a.when && !R.when(a.when, c.s)) return false;
    if (a.go != null && W.venue(a.go) && !isHere(a.go, c.s)) return false;       // 這個地點沒有那個場所，就不會有這條路
    var f = hnd('VIS', a.vis);
    if (f) { try { return !!f(c, o, a); } catch (e) { warn('VIS 出錯', o.code, a.id, e); return false; } }
    return true;
  };
  R.label = function (c, o, a) { var f = hnd('LAB', a.lab), t = ''; if (f) { try { t = f(c, o, a); } catch (e) { t = ''; } } return String(t || a.label || a.id); };
  // 貨架上的商品：[{ id, p（基準價）, it（目錄資料） }]
  R.goods = function (o, a) {
    var C = CAT(), src = isObj(a && a.shop) && Array.isArray(a.shop.goods) ? a.shop.goods : (o && Array.isArray(o.goods) ? o.goods : []), out = [], seen = {};
    src.forEach(function (g) {
      var id = isObj(g) ? g.id : g, it = C && id ? C.get(id) : null;
      if (!it || seen[id]) return; seen[id] = 1;
      out.push({ id: id, p: isObj(g) && typeof g.p === 'number' ? g.p : it.p, it: it });
    });
    return out;
  };
  // 小遊戲在不在：'ok' 可以玩 · 'no' 沒有這個遊戲或模式 · 'wait' 還在載 · 'idle' 還沒試著載
  var MINI = {};
  function miniState(name, mode) {
    var NM = G.NeonMini, g = NM && NM[name];
    if (g && typeof g.open === 'function') return (mode != null && mode !== '' && isObj(g.modes) && !g.modes[mode]) ? 'no' : 'ok';
    if (MINI[name] === 'no' || !NM || typeof NM.load !== 'function') return 'no';
    return MINI[name] === 'wait' ? 'wait' : 'idle';
  }
  function miniWarm(name) {
    var st = miniState(name);
    if (st !== 'idle') return Promise.resolve(st === 'ok');
    MINI[name] = 'wait';
    var p; try { p = G.NeonMini.load(name); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function () { delete MINI[name]; if (miniState(name) !== 'ok') MINI[name] = 'no'; return MINI[name] !== 'no'; }, function () { MINI[name] = 'no'; return false; });
  }
  // 缺了什麼才做得起來：'' 都有 · '開發中' · '準備中…'
  R.feature = function (c, o, a) {
    if (a.soon) return SOON;
    if (a.mini != null) { var ms = miniState(a.mini, a.arg && a.arg.mode); if (ms === 'no') return SOON; if (ms !== 'ok') return WAIT; }
    if (a.ui != null && !W.ui.has(a.ui)) return SOON;
    if (a.talk != null && !(NPC() && typeof NPC().talk === 'function')) return SOON;
    if (a.photo && !(LIB() && LIB().album && typeof LIB().album.add === 'function')) return SOON;
    if (a.pick != null && !(isObj(o.vars) && Array.isArray(o.vars[a.pick]) && o.vars[a.pick].length >= 2)) return SOON;
    if (a.shop && !R.goods(o, a).length) return SOON;
    if (a.box && !(isObj(a.box) && a.box.cap > 0)) return SOON;
    if (a.read != null && !W.txt(a.read)) return SOON;
    if (a.go != null && !W.venue(a.go)) return SOON;
    if (a.room != null && !roomName(c.v, String(a.room))) return SOON;
    if ((a.can && !hnd('CAN', a.can)) || (a.dyn && !hnd('DYN', a.dyn)) || (a.post && !hnd('POST', a.post))) return SOON;
    return '';
  };
  function stMiss(st, need) {
    var why = '';
    each(need, function (k, v) {
      if (why || JSON.stringify(st[k]) === JSON.stringify(v)) return;
      why = k === 'on' && v === true ? '要先打開' : k === 'on' && v === false ? '要先關掉' : '現在的狀態還不能這樣做';
    });
    return why;
  }
  // 只有「收進圖鑑」這一個效果、而且已經收過了：不再讓人白按
  function otherFx(a) { return !!((isObj(a.fx) && Object.keys(a.fx).length) || a.min || a.ap || a.set || a.toggle != null || a.photo || a.emit || a.post || a.dyn || a.go != null || a.room != null || a.busy || a.memo || (a.needs && (a.needs.coin || a.needs.inv))); }
  R.spent = function (c, o, a) {
    if (!a.coll || R.kind(a) !== 'plain' || otherFx(a)) return false;
    var L = LIB();
    return !!(L && L.coll && L.coll.has(tpl(a.coll.id, c.s)));
  };
  function bad(k, why, left) { return { ok: false, k: k, why: why, left: left || 0 }; }
  // 檢查一個動作能不能做：{ ok: true, k: '', why: '', dry? } 或 { ok: false, k, why, left }
  //   dry（只有 read 會有）：可以看，但這次沒有效果（今天看過了、太晚了），值是原因
  R.check = function (c, o, a) {
    var s = c.s, v = c.v || {}, n = a.needs || {}, st = W.st(o.code), f, t, r1, dry = '';
    if (!s) return bad('soon', '還沒進城');
    f = R.feature(c, o, a); if (f) return bad(f === WAIT ? 'wait' : 'soon', f);
    if (!R.objVisible(c, o)) return bad('closed', '現在沒有開放');
    if (R.blackout(s) && (v.power || o.power || o.needPower || a.power || a.needPower)) return bad('closed', '暫停營業（停電）');
    var hrs = o.hours || (c.role === 'visitor' ? v.hours : null);
    if (!a.always && hrs && !R.isOpen(hrs, s.min)) return bad('closed', '暫停營業（營業時間 ' + R.hrs(hrs) + '）');
    if (!a.always) { t = R.ticket(c); if (t && t.need) return bad('locked', '要先買票進場（' + W.nc(t.price) + '）'); }
    if (st.broken && !a.fixAct) return bad('fix', '需要維護（' + (o.fixWhy || '故障了，等修好再來') + '）');
    if (n.flag && !(s.flags && s.flags[n.flag])) return bad('locked', a.lockWhy || '還沒解鎖');
    if (n.adult && !R.adult(s)) return bad('locked', '成年市民才可以');
    if (isObj(n.skill)) { t = ''; each(n.skill, function (k, lv) { if (!t && R.lv(s, k) < lv) t = (SK[k] || k) + '要 ' + lv + ' 級（現在 ' + R.lv(s, k) + ' 級）'; }); if (t) return bad('locked', t); }
    if (n.item != null) { var iid = Array.isArray(n.item) ? n.item[0] : n.item, inm = Array.isArray(n.item) ? n.item[1] : ''; if (!hasItem(s, iid)) return bad('locked', a.lockWhy || (inm ? '要先有「' + inm + '」' : '還沒有需要的東西')); }
    if (isObj(n.st)) { t = stMiss(st, n.st); if (t) return bad('st', a.lockWhy || t); }
    var bl = R.busyLeft(c, o); if (bl > 0 && !a.aux) return bad('busy', '使用中（還要 ' + bl + ' 分）', bl);
    if (a.sit) { var who = R.seatNpc(c, o); if (who) return bad('taken', '已被占用（' + (who.n || '有人') + '在這裡）'); }
    var ost = R.ost(c, o); if (ost && ost.k === 'taken' && !a.aux) return bad('taken', '已被占用（' + ost.why + '）');
    if (a.hours && !R.isOpen(a.hours, s.min)) return bad('time', '只在 ' + R.hrs(a.hours) + ' 可以做');
    f = hnd('CAN', a.can); if (f) { var w = null; try { w = f(c, o, a); } catch (e) { w = '現在不能做'; warn('CAN 出錯', o.code, a.id, e); } if (w) return Array.isArray(w) ? bad(String(w[0]), String(w[1])) : bad('can', String(w)); }
    if (a.room != null) { t = W.gate(c.v, String(a.room), s); if (t) return bad('locked', t); }
    if (a.go != null) { var tv = W.venue(a.go), trs = R.rooms(tv); t = W.gate(tv, trs.length ? trs[0][0] : '', s); if (t) return bad('locked', t); }
    if (a.talk != null && typeof NPC().staff === 'function') { var who2 = null; try { who2 = NPC().staff(v.id, a.talk, s); } catch (e) { who2 = null; } if (!who2) return bad('can', '現在沒有' + a.talk + '在'); }
    var kind = R.kind(a), left = R.coolLeft(c, o, a);
    if (left > 0) {
      r1 = (a.cool === 'day' || (a.cool == null && a.photo)) ? bad('day', a.photo ? '今天拍過了（明天再來）' : '今天已經做過了（明天再來）', left) : bad('cool', '冷卻中（還要 ' + left + ' 分）', left);
      if (kind !== 'read') return r1; dry = '今天已經看過了，再看一次沒有額外的效果';
    }
    if (!dry && a.cap && R.capUsed(c, o, a) >= a.cap) { if (kind !== 'read') return bad('cap', '今天的次數用完了（每天 ' + a.cap + ' 次）'); dry = '今天已經看過了，再看一次沒有額外的效果'; }
    if (R.spent(c, o, a)) return bad('done', '已經收進圖鑑了');
    if (a.photo && LIB().album.full && LIB().album.full()) return bad('full', '相簿滿了，先到相簿整理一下');
    if (kind === 'plain' || kind === 'read' || kind === 'pick') {
      var fx = R.plan(c, o, a).fx;
      if (fx.min && s.min + fx.min > 1440) { if (kind !== 'read') return bad('late', '太晚了，今天來不及'); dry = dry || '太晚了，只能匆匆看一眼'; }
      if (!dry) {
        if (fx.coin < 0 && s.coin + fx.coin < 0) return bad('coin', '霓幣不夠（要 ' + W.nc(-fx.coin) + '）');
        if (isObj(n.inv)) { t = R.missing(s, n.inv); if (t) return bad('lack', '缺少材料：' + t); }
        if (fx.ap && s.ap < fx.ap) return bad('ap', '行動力不夠');
        if (Object.keys(fx).length) { var hr = W.can(fx); if (!hr.ok) return bad('host', hr.err || '現在不能做'); }
      }
    }
    return dry ? { ok: true, k: '', why: '', dry: dry } : { ok: true, k: '', why: '' };
  };
  // 物件狀態：一定是九種之一 → { k, label, tone, why }
  R.state = function (c, o) {
    var mk = function (k, why) { var S = STATES[k]; return { k: k, label: S[0] + (why ? '（' + why + '）' : ''), tone: S[1], why: why || '' }; };
    var s = c.s, v = c.v || {};
    if (R.blackout(s) && (v.power || o.power || o.needPower)) return mk('closed', '停電');
    var hrs = o.hours || (c.role === 'visitor' ? v.hours : null); if (hrs && !R.isOpen(hrs, s.min)) return mk('closed', '營業時間 ' + R.hrs(hrs));
    if (W.st(o.code).broken) return mk('fix', o.fixWhy || '故障了');
    if (o.lock && !(s.flags && s.flags[o.lock])) return mk('locked', o.lockWhy || '還沒解鎖');
    var bl = R.busyLeft(c, o); if (bl > 0) return mk('busy', '還要 ' + bl + ' 分');
    var who = R.seatNpc(c, o); if (who) return mk('taken', (who.n || '有人') + '在這裡');
    var ost = R.ost(c, o); if (ost) return mk(ost.k, ost.why);
    var acts = [], ck = [];
    (o.actions || []).forEach(function (a) { if (!R.visible(c, o, a)) return; var r = R.check(c, o, a); if (r.k === 'soon' || r.k === 'wait') return; acts.push(a); ck.push(r); });
    if (!acts.length) return (o.actions || []).some(function (a) { return R.visible(c, o, a); }) ? mk('locked', SOON) : mk('ready');
    if (ck.some(function (r) { return r.ok; })) return mk('ready');
    var main = ck.filter(function (r, i) { return !acts[i].aux; });
    if (main.length && main.every(function (r) { return r.k === 'day' || r.k === 'cap' || r.k === 'done'; })) return mk('done', '今天的份做完了');
    var cool = main.filter(function (r) { return r.k === 'cool' || r.k === 'day'; });
    if (cool.length && main.every(function (r) { return r.k === 'cool' || r.k === 'day' || r.k === 'cap' || r.k === 'done'; })) return mk('cool', '還要 ' + Math.min.apply(null, cool.map(function (r) { return r.left; })) + ' 分');
    var lack = main.filter(function (r) { return r.k === 'lack'; })[0]; if (lack) return mk('lack', lack.why.replace(/^缺少材料：?/, ''));
    var lock = main.filter(function (r) { return r.k === 'role' || r.k === 'locked' || r.k === 'st'; })[0]; if (lock) return mk('locked', lock.why);
    var coin = main.filter(function (r) { return r.k === 'coin' || r.k === 'ap'; })[0]; if (coin) return mk('lack', coin.why);
    if (main.length) { var w0 = main[0]; return mk(w0.k === 'closed' || w0.k === 'time' || w0.k === 'late' ? 'closed' : w0.k === 'taken' ? 'taken' : w0.k === 'fix' ? 'fix' : w0.k === 'busy' ? 'busy' : w0.k === 'can' ? 'locked' : 'cool', w0.why); }
    return mk('cool', ck[0].why);
  };
  // fx 寫成一句話：精力 +10、心情 +2、−30 NC、料理經驗 +3、用掉 咖啡豆 ×1、花 10 分
  R.fxText = function (fx) {
    var p = [], L = { en: '精力', food: '飽食', mood: '心情' };
    fx = fx || {};
    ['en', 'food', 'mood'].forEach(function (k) { if (fx[k]) p.push(L[k] + ' ' + sg(fx[k])); });
    if (fx.coin) p.push(sg(fx.coin) + ' NC');
    each(fx.skill, function (k, n) { if (n) p.push((SK[k] || k) + '經驗 +' + n); });
    each(fx.attr, function (k, n) { if (n) p.push((AT[k] || k) + ' ' + sg(n)); });
    each(fx.rep, function (k, n) { if (n) p.push((DN[k] || k) + '聲望 ' + sg(n)); });
    if (fx.fans) p.push('粉絲 ' + sg(fx.fans));
    if (fx.clues) p.push('線索 +' + fx.clues);
    each(fx.inv, function (k, n) { if (n) p.push((n > 0 ? '得到 ' : '用掉 ') + nm(k) + ' ×' + Math.abs(n)); });
    (Array.isArray(fx.items) ? fx.items : []).forEach(function (it) { p.push('收藏：' + it.n); });
    if (fx.ap) p.push('行動力 −' + fx.ap);
    if (fx.min) p.push('花 ' + fx.min + ' 分');
    return p.join('、');
  };
  // 做完之後「真的變了什麼」：比較結算前後的快照（本體會夾值、時間經過也會消耗精力和飽食，所以用實際的差）
  R.diff = function (a, b) {
    var p = [], d;
    if (!a || !b) return p;
    [['en', '精力'], ['food', '飽食'], ['mood', '心情']].forEach(function (k) { d = Math.round(b[k[0]]) - Math.round(a[k[0]]); if (d) p.push(k[1] + ' ' + sg(d)); });
    if (b.coin !== a.coin) p.push(sg(b.coin - a.coin) + ' NC');
    each(b.skill, function (k, n) { d = n - ((a.skill || {})[k] || 0); if (d) p.push((SK[k] || k) + '經驗 ' + sg(d)); });
    each(b.attr, function (k, n) { d = n - ((a.attr || {})[k] || 0); if (d) p.push((AT[k] || k) + ' ' + sg(d)); });
    each(b.rep, function (k, n) { d = n - ((a.rep || {})[k] || 0); if (d) p.push((DN[k] || k) + '聲望 ' + sg(d)); });
    if ((b.fans || 0) !== (a.fans || 0)) p.push('粉絲 ' + sg(b.fans - a.fans));
    if ((b.clues || 0) !== (a.clues || 0)) p.push('線索 ' + sg((b.clues || 0) - (a.clues || 0)));
    var ids = {}; each(a.inv, function (k) { ids[k] = 1; }); each(b.inv, function (k) { ids[k] = 1; });
    Object.keys(ids).forEach(function (k) { d = ((b.inv || {})[k] || 0) - ((a.inv || {})[k] || 0); if (d) p.push((d > 0 ? '得到 ' : '用掉 ') + nm(k) + ' ×' + Math.abs(d)); });
    var had = {}; (a.items || []).forEach(function (it) { had[it.id] = 1; });
    var now = {}; (b.items || []).forEach(function (it) { now[it.id] = 1; if (!had[it.id]) p.push('收藏：' + it.n); });
    (a.items || []).forEach(function (it) { if (!now[it.id]) p.push('交出：' + it.n); });
    if (b.ap !== a.ap) p.push('行動力 ' + sg(b.ap - a.ap));
    if (b.day === a.day && b.min !== a.min) p.push('過了 ' + (b.min - a.min) + ' 分');
    return p;
  };
  R.tidy = function (fx) {
    ['en', 'food', 'mood'].forEach(function (k) { if (fx[k] != null) { fx[k] = cl(Math.round(fx[k]), -40, 40); if (!fx[k]) delete fx[k]; } });
    ['coin', 'min', 'ap'].forEach(function (k) { if (fx[k] != null) { fx[k] = Math.round(fx[k]); if (!fx[k]) delete fx[k]; } });
    if (fx.min) fx.min = cl(fx.min, 0, 240);
    ['inv', 'attr', 'rep', 'skill'].forEach(function (k) { if (fx[k]) { each(fx[k], function (kk, n) { if (!n) delete fx[k][kk]; }); if (!Object.keys(fx[k]).length) delete fx[k]; } });
    return fx;
  };
  // 先算好這次要結算什麼：{ fx, log, price }（純計算，沒有副作用；副標和結算用同一份，所以預告和結果不會不一樣）
  R.plan = function (c, o, a) {
    var fx = cp(a.fx || {}), n = a.needs || {}, P = { fx: fx, log: tpl(a.log || '', c.s), price: 0 }, f;
    ['en', 'food', 'mood'].forEach(function (k) { fx[k] = fx[k] || 0; });
    if (a.min) fx.min = (fx.min || 0) + a.min;
    if (a.ap) fx.ap = (fx.ap || 0) + a.ap;
    if (n.coin) { P.price = R.price(c, n.coin, '', TYPES[o.type] || ''); fx.coin = (fx.coin || 0) - P.price; }
    if (isObj(n.inv)) { fx.inv = fx.inv || {}; each(n.inv, function (k, q) { fx.inv[k] = (fx.inv[k] || 0) - q; }); }
    if (Array.isArray(fx.items)) fx.items.forEach(function (it) { if (it && !it.from && c.v) it.from = String(c.v.name || '').slice(0, 24); });
    f = hnd('DYN', a.dyn); if (f) { try { f(c, o, a, P); } catch (e) { warn('DYN 出錯', o.code, a.id, e); } }
    R.tidy(P.fx);
    return P;
  };
  function gains(fx) { var g = cp(fx || {}); delete g.min; delete g.ap; if (g.coin < 0) delete g.coin; return R.fxText(g); }
  // 按鈕右邊的花費：'10 分 · 54 NC'
  R.cost = function (c, o, a) {
    var k = R.kind(a), p = [], fx;
    if (k === 'plain' || k === 'read' || k === 'pick') { fx = R.plan(c, o, a).fx; if (fx.min) p.push(fx.min + ' 分'); if (fx.coin < 0) p.push(W.nc(-fx.coin)); if (fx.ap) p.push('行動力 ' + fx.ap); }
    else if (k === 'mini') { if (a.min) p.push(a.min + ' 分'); if (a.needs && a.needs.coin) p.push(W.nc(R.price(c, a.needs.coin, '', ''))); }
    return p.join(' · ');
  };
  function readKey(o, a) { return o.code + ':' + a.id; }
  function wasRead(o, a) { var rd = ox(o).tk.rd; return !!(isObj(rd) && rd[readKey(o, a)]); }
  // 按鈕的副標：資料包寫的 sub，沒寫就照效果自動產生
  R.sub = function (c, o, a, ck) {
    var k = R.kind(a), t = a.sub ? tpl(a.sub, c.s) : '';
    if (k === 'read') { if (ck && ck.dry) return ck.dry; return (wasRead(o, a) ? '看過了 · ' : '') + (t || gains(R.plan(c, o, a).fx) || '看看上面寫了什麼'); }
    if (t) return t;
    if (k === 'shop') return '看商品、放進購物袋、結帳';
    if (k === 'box') return '放東西、拿東西（最多 ' + a.box.cap + ' 件）';
    if (k === 'pick') return (o.vars[a.pick] || []).map(function (x) { return x[1]; }).join('、');
    if (k === 'mini' || k === 'ui' || k === 'talk') return '';
    var p = []; t = gains(R.plan(c, o, a).fx); if (t) p.push(t);
    if (a.photo) p.push('拍一張照片'); if (a.coll) p.push('收進圖鑑');
    if (a.go != null && W.venue(a.go)) p.push('到' + W.venue(a.go).name); if (a.room != null) p.push('到' + roomName(c.v, String(a.room)));
    return p.join('、');
  };
  R.tierFx = function (tiers, score) {
    var best = null, bt = -1;
    (Array.isArray(tiers) ? tiers : []).forEach(function (t) { if (Array.isArray(t) && typeof t[0] === 'number' && score >= t[0] && t[0] > bt && isObj(t[1])) { bt = t[0]; best = t[1]; } });
    return best ? cp(best) : {};
  };
  // 結算成功之後：記冷卻、每日次數、物件狀態；回傳有沒有存好
  function commit(c, o, a, P, opt) {
    var x = ox(o), key = R.key(o, a, c), T1 = W.T(c.s) + ((P && P.fx && P.fx.min) || 0), st = W.st(o.code), f;
    var cool = a.cool != null ? a.cool : (a.photo ? 'day' : null);
    if (cool === 'day') x.cd[key] = (c.s.day + 1) * 1440; else if (cool > 0) x.cd[key] = T1 + cool;
    if (a.cap) { var u = x.cap[key]; x.cap[key] = [c.s.day, (Array.isArray(u) && u[0] === c.s.day ? u[1] : 0) + 1]; }
    if (isObj(a.set)) each(a.set, function (k, val) { st[k] = cp(val); });
    if (a.toggle != null) st[a.toggle] = !st[a.toggle];
    if (a.pick != null && opt && opt.pick != null) st[a.pick] = opt.pick;
    if (a.busy > 0) st._busy = T1 + a.busy; else if (typeof st._busy === 'number' && st._busy <= T1) delete st._busy;
    if (R.kind(a) === 'read') { if (!isObj(x.tk.rd)) x.tk.rd = {}; x.tk.rd[readKey(o, a)] = 1; }
    f = hnd('POST', a.post); if (f) { try { f(c, o, a, P || { fx: {} }); } catch (e) { warn('POST 出錯', o.code, a.id, e); } }
    return W.wst(o.code).save();
  }
  // 相簿、圖鑑、人生紀錄、自訂事件（都在數值結算成功之後才做）；回傳要顯示的句子
  function extras(c, o, a) {
    var L = LIB(), s = c.s, v = c.v || {}, out = [], n;
    if (a.photo && L && L.album) {
      n = tpl(a.photo.n || o.name, s).slice(0, 20);
      var pid = L.album.add({ n: n, where: String(v.name || '').slice(0, 16), who: String(a.photo.who || ''), tone: a.photo.tone || ((s.wx === 'rain' || s.wx === 'storm') ? 'rain' : undefined) });
      out.push(pid ? '相簿多了一張「' + n + '」' : '照片沒有存成功（' + (L.album.err || '相簿滿了') + '）');
    }
    if (a.coll && L && L.coll) {
      n = tpl(a.coll.n, s).slice(0, 24);
      if (L.coll.add(tpl(a.coll.id, s), { n: n, cat: a.coll.cat, rare: a.coll.rare, from: String(a.coll.from || v.name || '').slice(0, 16), story: tpl(a.coll.story || '', s).slice(0, 100) })) out.push('圖鑑新增：' + n);
    }
    if (Array.isArray(a.memo) && a.memo.length >= 2 && L && L.life) { if (L.life.add(a.memo[2] || '城市', tpl(a.memo[1], s).slice(0, 60), tpl(a.memo[0], s))) out.push('寫進了人生紀錄'); }
    if (a.emit) W.emit(String(a.emit), { venue: v.id, obj: o.code, act: a.id });
    return out;
  }
  function fail(err, k) { return { ok: false, err: err || '沒有成功', k: k || '' }; }
  // 做一個動作（不需要畫面的部分都在這裡）：
  //   { ok: true, err: '', fx, text, lines, log, nav: { go } | { room } | null, sit }      做完了
  //   { ok: false, err: 原因, k }                                                             不能做（什麼都沒有改）
  //   { ok: false, err: '', need: 'shop' | 'box' | 'mini' | 'ui' | 'talk' | 'read' | 'pick' } 要先開畫面（NeonVenue.card 會處理）
  //   opt.pick：換款式時選的值；opt.done：閱讀時表示「讀完了」
  R.run = function (c, o, a, opt) {
    opt = opt || {};
    if (!c || !c.s || !o || !a) return fail('沒有這個動作');
    if (!R.visible(c, o, a)) return fail('這個動作現在不能做');
    var ck = R.check(c, o, a), kind = R.kind(a);
    if (!ck.ok) return fail(ck.why, ck.k);
    if (kind === 'shop' || kind === 'box' || kind === 'mini' || kind === 'ui' || kind === 'talk') return { ok: false, err: '', need: kind };
    if (kind === 'read' && !opt.done) return { ok: false, err: '', need: 'read' };
    var st = W.st(o.code), lines = [], pickName = '';
    if (kind === 'pick') {
      if (opt.pick == null) return { ok: false, err: '', need: 'pick' };
      var optn = (o.vars[a.pick] || []).filter(function (x) { return Array.isArray(x) && x[0] === opt.pick; })[0];
      if (!optn) return fail('沒有這個款式');
      if (st[a.pick] === opt.pick) return fail('已經是「' + optn[1] + '」了');
      pickName = optn[1];
    }
    var s0 = c.s, P = R.plan(c, o, a), dry = !!ck.dry, did = !dry;
    if (did && Object.keys(P.fx).length) {
      var r = W.apply(P.fx, String((c.v && c.v.name) || '') + '・' + R.label(c, o, a), SRC);
      if (!r.ok) return fail(r.err);
    }
    var s1 = W.snap() || s0;
    if (did) {
      lines = R.diff(s0, s1);
      if (pickName) lines.unshift('換成「' + pickName + '」');
      var saved = commit(c, o, a, P, opt);
      if (isObj(a.set) || a.toggle != null) { var stx = R.stText(o, W.st(o.code)); if (stx.length) lines.push('現在' + stx[0]); }
      lines = lines.concat(extras(c, o, a));
      if (!saved) lines.push('（存檔空間不夠，這次的狀態沒有記下來）');
      if (P.log && W.H) W.H.log(P.log, 'act');
    } else {
      commit(c, o, { id: a.id, read: a.read }, null, opt);       // 沒有效果的重看：只記「看過了」
      lines.push(ck.dry);
    }
    W.emit('use', { venue: c.v ? c.v.id : '', obj: o.code, act: a.id, fx: did ? cp(P.fx) : {} });
    // 結果：先是故事裡的那句話（有寫 log 的話），再是實際變了什麼
    var text = lines.join('、'), lg = did ? P.log : '';
    return { ok: true, err: '', fx: did ? P.fx : {}, lines: lines, text: (lg ? lg + (text ? '（' + text + '）' : '') : text) || '完成', log: lg, nav: a.go != null ? { go: String(a.go) } : a.room != null ? { room: String(a.room) } : null, sit: !!a.sit };
  };
  // 物件目前的樣子（開關、款式）寫成文字陣列；stText：{ 鍵: [否, 是] } 或 { 鍵: { 值: 文字 } }
  R.stText = function (o, st) {
    var out = [], T = isObj(o.stText) ? o.stText : {};
    Object.keys(T).forEach(function (k) { var m = T[k], val = st[k]; if (Array.isArray(m)) { if (m[val ? 1 : 0]) out.push(String(m[val ? 1 : 0])); } else if (isObj(m) && m[val] != null) out.push(String(m[val])); });
    if (!has(T, 'on') && typeof st.on === 'boolean') out.push(st.on ? '開著' : '關著');
    each(o.vars, function (k, opts) { (Array.isArray(opts) ? opts : []).forEach(function (x) { if (Array.isArray(x) && x[0] === st[k]) out.push(String(x[1])); }); });
    return out;
  };
  // 一個物件現在看得到的動作與檢查結果（畫面、測試、走訪工具都用這個）
  R.acts = function (c, o) {
    var out = [];
    (o.actions || []).forEach(function (a) {
      if (!R.visible(c, o, a)) return;
      var ck = R.check(c, o, a);
      out.push({ id: a.id, a: a, kind: R.kind(a), label: R.label(c, o, a), ok: ck.ok, k: ck.k, why: ck.why, dry: ck.dry || '', sub: ck.ok ? R.sub(c, o, a, ck) : '', cost: ck.ok ? R.cost(c, o, a) : '' });
    });
    return out;
  };

  // —— 貨架與購物袋 ——
  // 購物袋：{ 物品代號: { n: 數量, p: 基準價 } }（同一個場所的貨架共用一個袋子）
  R.cart = function (c, bag) {
    var s = c.s, C = CAT(), lines = [], errs = [], total = 0, count = 0;
    each(bag, function (id, b) {
      var n = Math.floor(Number(isObj(b) ? b.n : b) || 0), it = C ? C.get(id) : null;
      if (n <= 0 || !it) return;
      var price = R.price(c, isObj(b) && typeof b.p === 'number' ? b.p : it.p, id, it.cat);
      lines.push({ id: id, name: it.n, n: n, price: price, sum: price * n }); total += price * n; count += n;
    });
    if (!lines.length) errs.push('購物袋是空的');
    if (lines.length > 12) errs.push('一次最多結帳 12 種商品，請先拿掉幾種');
    lines.forEach(function (l) {
      if (l.n > 30) errs.push('「' + l.name + '」一次最多買 30 個');
      if ((((s.inv || {})[l.id]) || 0) + l.n > 999) errs.push('背包放不下這麼多「' + l.name + '」');
    });
    if (total > s.coin) errs.push('霓幣不夠，還差 ' + W.nc(total - s.coin) + '，請拿掉一些商品');
    return { lines: lines, total: total, count: count, errs: errs, ok: !errs.length };
  };
  // 結帳：全部先檢查過，再用一次 W.pay 同時扣錢、把東西放進背包（失敗就整筆不生效）。成功會發 'buy'
  R.buy = function (c, bag, opt) {
    opt = opt || {};
    var cart = R.cart(c, bag);
    if (!cart.ok) return { ok: false, err: cart.errs[0], cart: cart };
    var fx = { inv: {} };
    cart.lines.forEach(function (l) { fx.inv[l.id] = l.n; });
    if (opt.min > 0) fx.min = Math.min(240, Math.round(opt.min));
    var memo = String(opt.memo || (((c.v && c.v.name) || '商店') + ' 購物'));
    var r = W.pay(cart.total, memo, fx, SRC + '.shop');
    if (!r.ok) return { ok: false, err: r.err || '沒有成功', cart: cart };
    var s1 = W.snap() || c.s, lines = cart.lines.map(function (l) { return { id: l.id, n: l.n, price: l.price, name: l.name }; });
    W.emit('buy', { venue: c.v ? c.v.id : '', lines: cp(lines), total: cart.total });
    return { ok: true, err: '', lines: lines, total: cart.total, bal: s1.coin, day: c.s.day, hm: W.hm(c.s.min + (fx.min || 0)), memo: memo, where: String((c.v && c.v.name) || '') };
  };

  // —— 收納 ——
  R.boxInfo = function (c, o, a) {
    var C = CAT(), B = a.box || {}, st = W.st(o.code), box = isObj(st.box) ? st.box : {}, cats = Array.isArray(B.cats) && B.cats.length ? B.cats : null, used = 0, inside = [], bring = [];
    each(box, function (id, n) { if (n > 0) { used += n; inside.push({ id: id, name: nm(id), n: n }); } });
    each(c.s.inv, function (id, n) { var it = C ? C.get(id) : null; if (n > 0 && it && (!cats || cats.indexOf(it.cat) >= 0)) bring.push({ id: id, name: it.n, n: n }); });
    return { cap: B.cap || 0, cats: cats, used: used, free: Math.max(0, (B.cap || 0) - used), inside: inside, bring: bring };
  };
  function boxMove(c, o, a, id, n, dir) {
    var ck = R.check(c, o, a), C = CAT(), it = C ? C.get(id) : null, st = W.st(o.code), info, have, r, old;
    if (!ck.ok) return fail(ck.why, ck.k);
    if (!a.box) return fail('這裡不能放東西');
    n = Math.floor(Number(n) || 0);
    if (!it || n < 1 || n > 30) return fail('數量不對');
    info = R.boxInfo(c, o, a); old = isObj(st.box) ? cp(st.box) : null; have = (old && old[id]) || 0;
    if (dir > 0) {
      if (info.cats && info.cats.indexOf(it.cat) < 0) return fail('這裡只能放：' + info.cats.join('、'));
      if ((((c.s.inv || {})[id]) || 0) < n) return fail('背包裡沒有這麼多「' + it.n + '」');
      if (n > info.free) return fail(info.free ? '放不下了（還能放 ' + info.free + ' 件）' : '已經放滿了（最多 ' + info.cap + ' 件）');
    } else if (have < n) return fail('裡面沒有這麼多「' + it.n + '」');
    var fx = { inv: {} }; fx.inv[id] = -dir * n;
    r = W.apply(fx, '', SRC + '.box'); if (!r.ok) return fail(r.err);
    if (!isObj(st.box)) st.box = {};
    st.box[id] = have + dir * n; if (st.box[id] <= 0) delete st.box[id];
    if (!Object.keys(st.box).length) delete st.box;
    if (!W.wst(o.code).save()) {          // 存不下來：把東西原樣還回去，當作沒發生
      fx.inv[id] = dir * n; W.apply(fx, '', SRC + '.box:undo');
      if (old) st.box = old; else delete st.box;
      return fail('存檔空間不夠，這次沒有放成功');
    }
    fx.inv[id] = -dir * n;
    W.emit('use', { venue: c.v ? c.v.id : '', obj: o.code, act: a.id, fx: cp(fx) });
    return { ok: true, err: '', fx: fx, text: (dir > 0 ? '放進去：' : '拿出來：') + it.n + ' ×' + n };
  }
  R.boxPut = function (c, o, a, id, n) { return boxMove(c, o, a, id, n, 1); };
  R.boxTake = function (c, o, a, id, n) { return boxMove(c, o, a, id, n, -1); };

  // ================= 畫面 =================
  var SC = [], BAG = {}, DOC = null, HOLD = 0, holdT = 0, flashT = 0, SCN = 'idle', VIEW = '';
  function doc() { var N = UI(); if (!N) return null; if (!DOC) { try { DOC = N.el('i').ownerDocument || null; } catch (e) { DOC = null; } } return DOC; }
  var CSS = [
    '.nvn-flash{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 14px);transform:translateX(-50%);z-index:9600;max-width:min(92vw,520px);padding:10px 16px;border-radius:18px;background:rgba(14,10,38,.96);box-shadow:inset 0 0 0 1px rgba(143,246,255,.5),0 10px 30px rgba(0,0,0,.5);color:#F2F4FF;font:600 13.5px/20px "Noto Sans TC",system-ui,sans-serif;text-align:center;pointer-events:none}',
    '.nvn-flash.bad{box-shadow:inset 0 0 0 1px rgba(255,140,140,.7),0 10px 30px rgba(0,0,0,.5)}',
    '.nvn-res{margin:8px 0;padding:10px 14px;border-radius:14px;font-size:13.5px;line-height:21px;color:#E9FFF6;background:rgba(80,220,170,.12);box-shadow:inset 0 0 0 1px rgba(120,240,190,.4)}',
    '.nvn-res.bad{color:#FFE9E9;background:rgba(255,120,120,.12);box-shadow:inset 0 0 0 1px rgba(255,140,140,.5)}',
    '.nvn-sec{margin:16px 2px 6px;font:700 11px/16px Orbitron,"Noto Sans TC",sans-serif;letter-spacing:.2em;color:#8FF6FF}',
    '.nvn-list{display:flex;flex-direction:column;gap:8px}',
    '.nvn-tabs{display:flex;gap:8px;overflow-x:auto;margin:6px -16px;padding:2px 16px;scrollbar-width:none}.nvn-tabs::-webkit-scrollbar{display:none}',
    '.nvn-tab{flex:none;min-height:44px;padding:0 16px;border-radius:22px;border:0;font:inherit;font-size:14px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer;white-space:nowrap}',
    '.nvn-tab[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}',
    '.nvn-tab.lock{opacity:.6}',
    '.nvn-bar{display:flex;align-items:center;gap:8px;margin:8px 0}.nvn-bar .sp{flex:1;min-width:0;font-size:12px;line-height:17px;color:#9AA3C6}',
    '.nvn-seg{flex:none;display:inline-flex;gap:2px;border-radius:24px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);padding:2px}',
    '.nvn-seg button{min-height:44px;min-width:64px;padding:0 14px;border-radius:22px;border:0;font:inherit;font-size:13.5px;color:#B7BEDA;background:transparent;cursor:pointer}',
    '.nvn-seg button[aria-pressed="true"]{color:#fff;background:rgba(255,255,255,.16)}',
    '.nvn-mini{flex:none;min-height:44px;padding:0 14px;border-radius:22px;border:0;font:inherit;font-size:13.5px;color:#E6E9FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer}',
    '.nvn-mini[disabled]{opacity:.42;cursor:default}',
    '.nvn-scene{position:relative;margin:6px 0 10px;border-radius:18px;overflow:hidden;background:#15121f}',
    '.nvn-o .nvn-a{flex:none;width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;background:rgba(255,255,255,.06)}',
    '.nvn-o .nvn-a svg{width:28px;height:28px}',
    '.nvn-stl{display:flex!important;align-items:center;gap:6px}',
    '.nvn-stl i{flex:none;width:7px;height:7px;border-radius:4px;background:#9BE38B;box-shadow:0 0 8px #9BE38B}',
    '.nvn-stl i.warn{background:#FFD86B;box-shadow:0 0 8px #FFD86B}.nvn-stl i.off{background:#7F88AE;box-shadow:none}.nvn-stl i.bad{background:#FF8C8C;box-shadow:0 0 8px #FF8C8C}',
    '.nvn-new{display:inline-block;margin-left:8px;padding:0 7px;border-radius:9px;font:700 11px/18px "Noto Sans TC",sans-serif;font-style:normal;color:#1a1036;background:#8FF6FF;vertical-align:2px}',
    '.nvn-role{display:inline-block;margin-left:8px;padding:0 7px;border-radius:9px;font:700 11px/18px "Noto Sans TC",sans-serif;font-style:normal;color:#fff;background:rgba(255,79,216,.55);vertical-align:2px}',
    '.nvn-line{display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 10px 8px 14px;border-radius:16px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.nvn-line .t{flex:1;min-width:0}.nvn-line .t b{display:block;font-size:15px;font-weight:700}.nvn-line .t span{display:block;font-size:12px;line-height:17px;color:#9AA3C6;margin-top:2px}',
    '.nvn-step{flex:none;display:flex;align-items:center;gap:2px}.nvn-step b{min-width:26px;text-align:center;font-size:15px}',
    '.nvn-sb{width:44px;height:44px;border-radius:22px;border:0;font:700 20px/44px system-ui,sans-serif;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer}',
    '.nvn-sb[disabled]{opacity:.35;cursor:default}',
    '.nvn-rc{margin:8px 0;padding:14px;border-radius:16px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);font-size:13.5px;line-height:22px}',
    '.nvn-rc .l{display:flex;gap:10px}.nvn-rc .l span:first-child{flex:1;min-width:0}.nvn-rc .tot{margin-top:8px;padding-top:8px;border-top:1px dashed rgba(190,200,255,.3);font-weight:700}',
    '.nvn-txt{font-size:15px;line-height:27px;color:#E6E9FF;margin:8px 2px;white-space:pre-wrap}'
  ].join('\n');
  function css() { var d = doc(); if (!d || !d.head || d.getElementById('nvn-css')) return; var s = d.createElement('style'); s.id = 'nvn-css'; s.textContent = CSS; d.head.appendChild(s); }
  function flash(msg, isBad) {
    var d = doc(), N = UI();
    if (!d || !N || !msg) return;
    css();
    var old = d.getElementById('nvn-flash'); if (old) old.remove();
    var e = N.el('div', { id: 'nvn-flash', class: 'nvn-flash' + (isBad ? ' bad' : ''), role: 'status', 'aria-live': 'polite', text: String(msg) });
    d.body.appendChild(e);
    clearTimeout(flashT); flashT = setTimeout(function () { e.remove(); }, isBad ? 3200 : 2400);
    if (flashT && flashT.unref) flashT.unref();
  }
  // 結算後短暫鎖住畫面：連點的第二下不會落在剛重畫出來的按鈕上
  function hold(ms) {
    ms = ms || 350; HOLD = Date.now() + ms;
    SC.forEach(function (sc) { sc.h.el.style.pointerEvents = 'none'; });
    clearTimeout(holdT); holdT = setTimeout(function () { HOLD = 0; SC.forEach(function (sc) { sc.h.el.style.pointerEvents = ''; }); }, ms);
    if (holdT && holdT.unref) holdT.unref();
  }
  function openScreen(o, draw) {
    css();
    var sc = { draw: draw, o: o, kind: o.id, res: null };
    each(o.data, function (k, val) { sc[k] = val; });
    sc.h = UI().open({ kick: o.kick, title: o.title, sub: o.sub, back: !!o.back, onClose: function () {
      var i = SC.indexOf(sc); if (i >= 0) SC.splice(i, 1);
      if (o.onClose) { try { o.onClose(sc); } catch (e) { warn(e); } }
      redrawAll();
    } });
    sc.h.el.classList.add('nvn'); sc.h.el.setAttribute('data-nvn', o.id);
    SC.push(sc); redraw(sc);
    return sc;
  }
  function redraw(sc) {
    if (!sc || sc.h.closed) return;
    var top = sc.h.body.scrollTop;
    sc.h.clear();
    sc.h.el.style.pointerEvents = HOLD && Date.now() < HOLD ? 'none' : '';
    try { sc.draw(sc.h, sc); } catch (e) { warn('畫面出錯', e); sc.h.body.appendChild(UI().note('畫面出了點問題：' + (e && e.message))); }
    sc.h.body.scrollTop = top;
  }
  function redrawAll() { SC.slice().forEach(redraw); }
  function find(kind) { for (var i = SC.length - 1; i >= 0; i--) if (SC[i].kind === kind) return SC[i]; return null; }
  function closeKind(kind) { SC.slice().forEach(function (sc) { if (sc.kind === kind) sc.h.close(); }); }
  function closeAll() { SC.slice().reverse().forEach(function (sc) { sc.h.close(); }); }
  function sec(h, text) { h.body.appendChild(UI().el('div', { class: 'nvn-sec', text: text })); }
  function resBox(res) { return UI().el('div', { class: 'nvn-res' + (res.ok ? '' : ' bad'), role: res.ok ? 'status' : 'alert', 'data-res': res.ok ? 'ok' : 'bad', text: res.t }); }
  function head(c) { var s = c.s; return s.hhmm + ' · ' + s.wxName + ' · ' + W.nc(s.coin); }
  function refresh() { if (W.H && typeof W.H.refresh === 'function') { try { W.H.refresh(); } catch (e) {} } }
  function stepper(val, min, max, on, k) {
    var N = UI();
    var minus = N.el('button', { class: 'nvn-sb', type: 'button', 'aria-label': '少一個', 'data-k': k + '-', text: '−' });
    var plus = N.el('button', { class: 'nvn-sb', type: 'button', 'aria-label': '多一個', 'data-k': k + '+', text: '+' });
    if (val <= min) minus.disabled = true; if (val >= max) plus.disabled = true;
    minus.addEventListener('click', function () { if (!minus.disabled) on(val - 1); });
    plus.addEventListener('click', function () { if (!plus.disabled) on(val + 1); });
    return N.el('div', { class: 'nvn-step' }, [minus, N.el('b', { text: String(val) }), plus]);
  }
  function artEl(art) { var N = UI(), e = N.el('span', { class: 'nvn-a', 'aria-hidden': 'true' }); if (art && /^\s*</.test(art)) e.innerHTML = art; else e.textContent = art || '◆'; return e; }
  // 清單的一列（物件、場所）：圖、名稱（可以帶小標籤）、有燈號的副標
  function listRow(o) {
    var N = UI();
    var b = N.el('b', {}, [o.title || ''].concat(o.tags || []));
    var sub = N.el('span', { class: 'nvn-stl' }, [o.tone ? N.el('i', { class: o.tone, 'aria-hidden': 'true' }) : null, o.sub || '']);
    var r = N.el('button', { class: 'nui-row nvn-o', type: 'button' }, [artEl(o.art), N.el('span', { class: 'rt' }, [b, sub]), N.el('span', { class: 'rr', 'aria-hidden': 'true', text: o.right || '›' })]);
    each(o.data, function (k, val) { r.setAttribute('data-' + k, val); });
    if (o.dis) r.disabled = true;
    r.addEventListener('click', function () { if (r.disabled) return; try { if (o.run) o.run(r); } catch (e) { warn(e); } });
    return r;
  }

  // —— 2.5D 場景（NeonScene；沒有或出錯就安靜地改用清單）——
  function sceneReady() { var NS = G.NeonScene; return !!(NS && typeof NS.mount === 'function' && typeof NS.layout === 'function'); }
  function sceneWarm() {
    if (sceneReady()) { SCN = 'ok'; return; }
    if (SCN !== 'idle') return;
    SCN = 'wait';
    var p; try { p = W.load('scene.js'); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(function () { SCN = sceneReady() ? 'ok' : 'no'; }, function () { SCN = 'no'; }).then(redrawAll);
  }
  function view() {
    if (!VIEW) { var val = null; try { val = W.H && W.H.opt ? W.H.opt('venue.view') : null; } catch (e) { val = null; } VIEW = val === 'list' ? 'list' : 'scene'; }
    return VIEW;
  }
  function setView(val) { VIEW = val === 'list' ? 'list' : 'scene'; try { if (W.H && W.H.setOpt) W.H.setOpt('venue.view', VIEW); } catch (e) {} }
  function killScene(sc) { if (sc.scene) { try { sc.scene.destroy(); } catch (e) {} } sc.scene = null; sc.sceneEl = null; sc.sceneKey = ''; sc.decor = false; }
  function nightLevel(min) { var h = min / 60; return (h >= 7 && h < 17) ? 0 : (h >= 19 || h < 5) ? 1 : h >= 17 ? (h - 17) / 2 : 1 - (h - 5) / 2; }
  function posKey(v, room) { return 'pos:' + v.id + ':' + (room || ''); }
  function peopleAt(v, s) { var N = NPC(); if (!N || typeof N.at !== 'function') return null; try { var a = N.at(v.id, s); return Array.isArray(a) ? a : []; } catch (e) { warn('NPC 位置出錯', e); return []; } }
  function npcRoom(v, p) { var rs = R.rooms(v); if (!rs.length) return ''; if (p.room != null && roomName(v, String(p.room))) return String(p.room); return rs[W.hash(String(p.id) + '|' + v.id) % rs.length][0]; }
  function sceneModel(c, v, room, objs, decor) {
    var NS = G.NeonScene, s = c.s, saved = cp(isObj(c.x.tk[posKey(v, room)]) ? c.x.tk[posKey(v, room)] : {}), list = [];
    objs.forEach(function (o) { list.push({ code: o.code, name: o.name, art: o.art, sprite: o.sprite, type: o.type, size: o.size, seats: o.seats, vars: o.vars, st: cp(W.st(o.code)), x: o.x, y: o.y, tone: o.tone, tint: o.tint }); });
    decor.forEach(function (d) { list.push({ code: d.code, name: d.name, art: d.art, sprite: d.sprite, size: d.size, tone: d.tone, tint: d.tint, seats: d.seats }); if (typeof d.x === 'number' && typeof d.y === 'number') saved[d.code] = [d.x, d.y, d.rot || 0]; });
    var m = NS.layout({ name: v.name, cat: v.cat, blurb: v.blurb, floor: v.floor, wall: v.wall, outdoor: v.outdoor, objs: list }, null, saved);
    m.light = { night: nightLevel(s.min), wx: s.wx, season: s.season };
    var gear = []; try { var M = G.NeonMall; (M && typeof M.gear === 'function' ? M.gear() || [] : []).forEach(function (g) { var k = g.slot === 'bag' ? 'bag' : g.slot === 'head' ? 'hat' : g.slot === 'inst' ? 'instrument' : /umbrella/.test(String(g.id)) ? 'umbrella' : ''; if (k && gear.indexOf(k) < 0) gear.push(k); }); } catch (e) { gear = []; }
    m.me = { av: s.av, gear: gear };
    if (Array.isArray(m.entry)) { m.me.x = m.entry[0]; m.me.y = m.entry[1]; }
    m.npcs = [];
    (peopleAt(v, s) || []).forEach(function (p) {
      if (!p || p.id == null || npcRoom(v, p) !== (room || '')) return;
      var seat = null; objs.forEach(function (o) { if (seat || !(o.seats > 0)) return; var who = R.seatNpc(c, o); if (who && who.id === p.id) seat = o.code; });
      m.npcs.push({ id: p.id, n: p.n, look: p.look, doing: p.doing || '', seat: seat });
    });
    return m;
  }

  // —— 這一帶 ——
  function areaScreen() {
    var old = find('area'); if (old) old.h.close();
    return openScreen({ id: 'area', kick: 'NEON CITY · AROUND', title: '探索這一帶' }, function (h) {
      var N = UI(), s = W.snap(), list = W.here(s).filter(function (v) { return R.venueVisible(v, s); }), groups = [], by = {};
      h.setTitle('探索這一帶', s.virt ? '靈網裡' : (s.distName + '・' + s.locName + ' · ' + s.hhmm));
      if (!list.length) {
        h.body.appendChild(N.p(s.virt ? '你現在在靈網裡，這裡沒有可以走進去的場所。' : '這附近還沒有可以進去的場所。'));
        h.body.appendChild(N.note('換個地點看看，或是晚一點再來。'));
        return;
      }
      list.forEach(function (v) { var k = v.cat || '其他'; if (!by[k]) { by[k] = []; groups.push(k); } by[k].push(v); });
      groups.forEach(function (k) {
        sec(h, k);
        var box = N.el('div', { class: 'nvn-list' }); h.body.appendChild(box);
        by[k].forEach(function (v) {
          var c = R.ctx(s, v), oi = R.openInfo(v, s), tags = [], tk = R.ticket(c);
          if (!c.x.seen[v.id]) tags.push(N.el('em', { class: 'nvn-new', text: '新' }));
          if (c.role !== 'visitor') tags.push(N.el('em', { class: 'nvn-role', text: ROLE[c.role] }));
          var sub = (v.en ? v.en + ' · ' : '') + oi.text + (tk && tk.need ? ' · 門票 ' + W.nc(tk.price) : '');
          box.appendChild(listRow({ art: v.icon || CATICON[k] || '📍', title: v.name, tags: tags, sub: sub, tone: oi.open ? 'ok' : 'off', data: { venue: v.id, open: oi.open ? '1' : '0', role: c.role, seen: c.x.seen[v.id] ? '1' : '0' }, run: function () { open(v.id); } }));
        });
      });
      h.body.appendChild(N.note('清單是照你現在站的地點列的；走到別的地點會看到不一樣的場所。'));
    });
  }
  function area() {
    var s = W.snap();
    if (!UI() || !s || s.scr !== 'city') return Promise.resolve(null);
    sceneWarm();
    return Promise.all([W.loadDist('*'), W.loadDist(s.dist)]).then(function () { return areaScreen(); }, function (e) { warn('資料包載入出錯', e); return areaScreen(); });
  }

  // —— 進場所 ——
  function doorSheet(v, c, why, text) {
    closeKind('door');
    return openScreen({ id: 'door', kick: v.en || 'NEON CITY', title: v.name, sub: why, back: SC.length > 0, data: { v: v } }, function (h) {
      var N = UI(), cc = R.ctx(null, v), outs = [];
      h.setTitle(v.name, why);
      if (v.blurb) h.body.appendChild(N.p(v.blurb));
      var kv = [['現在', cc.s.hhmm]]; if (Array.isArray(v.hours)) kv.unshift(['營業時間', R.hrs(v.hours)]);
      h.body.appendChild(N.kv(kv));
      h.body.appendChild(N.note(text || '門口掛著「休息中」的牌子，營業時間再來吧。'));
      (v.objs || []).forEach(function (o) { if (R.objVisible(cc, o) && (o.actions || []).some(function (a) { return a.always && R.visible(cc, o, a); })) outs.push(o); });
      if (outs.length) {
        sec(h, '門口看得到的');
        var box = N.el('div', { class: 'nvn-list' }); h.body.appendChild(box);
        outs.forEach(function (o) { var st = R.state(cc, o); box.appendChild(listRow({ art: o.art, title: o.name, sub: st.label, tone: st.tone, data: { obj: o.code, state: st.k }, run: function () { card(o.code); } })); });
      }
    });
  }
  function ticketSheet(v, opt) {
    closeKind('ticket');
    return openScreen({ id: 'ticket', kick: 'TICKET', title: v.name, back: SC.length > 0, data: { v: v } }, function (h, sc) {
      var N = UI(), c = R.ctx(null, v), t = R.ticket(c);
      h.setTitle(v.name, '需要門票');
      if (v.blurb) h.body.appendChild(N.p(v.blurb));
      if (sc.res) h.body.appendChild(resBox(sc.res));
      if (!t || !t.need) { h.body.appendChild(N.note('今天已經買過票了，可以直接進場。')); h.foot([N.btn('進場', function () { sc.h.close(); enter(v, opt); }, { primary: true })]); return; }
      h.body.appendChild(N.kv([['票種', t.n], ['票價', W.nc(t.price)], ['你的霓幣', W.nc(c.s.coin)]]));
      h.body.appendChild(N.note('當天第一次進場要買票，買了之後今天可以自由進出。'));
      var lack = c.s.coin < t.price;
      h.foot([N.btn('買票進場（' + W.nc(t.price) + '）', function () {
        var r = R.buyTicket(R.ctx(null, v));
        if (!r.ok) { sc.res = { ok: false, t: '沒有買成：' + r.err }; redrawAll(); return; }
        refresh(); sc.h.close(); flash('買了' + t.n + '：−' + W.nc(r.price)); enter(v, opt);
      }, { primary: !lack, dis: lack, why: '霓幣不夠' })]);
    });
  }
  function firstRoom(v, c, want) {
    var rs = R.rooms(v), i, why = '', w0 = '';
    if (!rs.length) { why = W.gate(v, '', c.s); return { room: '', why: why }; }
    if (want != null && roomName(v, String(want))) { w0 = W.gate(v, String(want), c.s); if (!w0) return { room: String(want), why: '' }; }
    for (i = 0; i < rs.length; i++) { why = W.gate(v, rs[i][0], c.s); if (!why) return { room: rs[i][0], why: '', note: w0 }; }
    return { room: null, why: w0 || why };
  }
  function enter(v, opt) {
    opt = opt || {};
    var c = R.ctx(null, v), fr = firstRoom(v, c, opt.room);
    if (fr.room == null) return doorSheet(v, c, '現在不能進去', fr.why);
    SC.slice().forEach(function (sc) { if (sc.kind !== 'area') sc.h.close(); });
    if (!c.x.seen[v.id]) { c.x.seen[v.id] = 1; W.wst(v.id).save(); }
    sceneWarm();
    var sc = openScreen({ id: 'venue', kick: v.en || 'NEON CITY', title: v.name, back: SC.length > 0, data: { v: v, room: fr.room, msg: fr.note || '', scene: null, sceneEl: null, sceneKey: '', decor: false, noScene: false },
      onClose: function (x) { killScene(x); W.emit('leave', { venue: v.id }); refresh(); } }, drawVenue);
    W.emit('enter', { venue: v.id });
    refresh();
    return sc;
  }
  function open(id, opt) {
    opt = opt || {};
    var v = W.venue(String(id || '')), N = UI(), s = W.snap();
    if (!N || !s || s.scr !== 'city') return null;
    if (!v) return W.soon('場所', '這個場所還在開發中，或是不在這一帶。');
    var c = R.ctx(s, v);
    if (!R.venueVisible(v, s)) return doorSheet(v, c, '現在沒有開放', v.whenWhy || '這裡只在特定的季節或活動期間開放。');
    var oi = R.openInfo(v, s);
    if (!oi.open && c.role === 'visitor') return doorSheet(v, c, oi.why, '');
    var t = R.ticket(c);
    if (t && t.need) return ticketSheet(v, opt);
    return enter(v, opt);
  }
  function setRoom(sc, key) {
    var v = sc.v, why = W.gate(v, key, W.snap());
    if (why) { sc.msg = why; flash(why, true); redraw(sc); return false; }
    sc.room = key; sc.msg = ''; sc.h.body.scrollTop = 0; redraw(sc);
    return true;
  }
  function drawVenue(h, sc) {
    var N = UI(), v = sc.v, c = R.ctx(null, v), s = c.s, rs = R.rooms(v);
    h.setTitle(v.name, head(c));
    if (rs.length > 1) {
      var tabs = N.el('div', { class: 'nvn-tabs', role: 'group', 'aria-label': '樓層與房間' });
      rs.forEach(function (r) {
        var why = W.gate(v, r[0], s);
        var b = N.el('button', { class: 'nvn-tab' + (why ? ' lock' : ''), type: 'button', 'aria-pressed': String(r[0] === sc.room), 'data-room': r[0], 'data-lock': why ? '1' : '0', text: (why ? '🔒 ' : '') + r[1] });
        b.addEventListener('click', function () { setRoom(sc, r[0]); });
        tabs.appendChild(b);
      });
      h.body.appendChild(tabs);
    }
    if (sc.msg) h.body.appendChild(resBox({ ok: false, t: sc.msg }));
    var oi = R.openInfo(v, s), objs = R.objs(c, v, sc.room), decor = [], wantScene = view() === 'scene', showScene = false;
    try { decor = W.decorOf(v.id, sc.room, s) || []; } catch (e) { decor = []; }
    // 工具列：身分／營業狀態、裝修、場景／清單
    var bar = N.el('div', { class: 'nvn-bar' }), tip = (c.role !== 'visitor' ? '你是這裡的' + ROLE[c.role] + ' · ' : '') + oi.text;
    bar.appendChild(N.el('span', { class: 'sp', text: tip }));
    var canScene = SCN === 'ok' && !sc.noScene;
    if (canScene && wantScene && (c.role === 'owner' || v.decor === true)) {
      var db = N.el('button', { class: 'nvn-mini', type: 'button', 'data-k': 'decor', 'aria-pressed': String(!!sc.decor), text: sc.decor ? '完成裝修' : '裝修' });
      db.addEventListener('click', function () { sc.decor = !sc.decor; if (sc.scene) { try { sc.scene.setMode(sc.decor ? 'decor' : 'play'); } catch (e) {} } redraw(sc); });
      bar.appendChild(db);
    }
    if (canScene) {
      var seg = N.el('div', { class: 'nvn-seg', role: 'group', 'aria-label': '顯示方式' });
      [['scene', '場景'], ['list', '清單']].forEach(function (x) {
        var b = N.el('button', { type: 'button', 'aria-pressed': String(view() === x[0]), 'data-view': x[0], text: x[1] });
        b.addEventListener('click', function () { if (view() === x[0]) return; setView(x[0]); redrawAll(); });
        seg.appendChild(b);
      });
      bar.appendChild(seg);
    }
    h.body.appendChild(bar);
    if (canScene && wantScene) showScene = drawScene(h, sc, c, objs, decor);
    if (!showScene) {
      killScene(sc);
      var box = N.el('div', { class: 'nvn-list', 'data-list': 'objs' }); h.body.appendChild(box);
      objs.forEach(function (o) { var st = R.state(c, o); box.appendChild(listRow({ art: o.art, title: o.name, sub: st.label, tone: st.tone, data: { obj: o.code, state: st.k }, run: function () { card(o.code); } })); });
      decor.forEach(function (d) { box.appendChild(listRow({ art: d.art, title: d.name, sub: '你放在這裡的', tone: 'ok', data: { obj: d.code, decor: '1' }, dis: typeof d.card !== 'function', run: function () { d.card(); } })); });
      if (!objs.length && !decor.length) box.appendChild(N.note('這一區現在沒有東西。'));
    } else h.body.appendChild(N.note(sc.decor ? '裝修模式：點家具選起來，再點地板放下。' : '點地板走過去，點東西就會走到旁邊。看不清楚可以切到「清單」。'));
    // 在這裡的人
    var ppl = peopleAt(v, s);
    if (ppl && ppl.length) {
      sec(h, '在這裡的人');
      var pb = N.el('div', { class: 'nvn-list' }); h.body.appendChild(pb);
      ppl.forEach(function (p) { if (!p || p.id == null) return; pb.appendChild(listRow({ art: p.art || '🧑', title: p.n || '市民', sub: p.doing || p.job || '', data: { npc: p.id }, run: function () { try { NPC().card(p.id); } catch (e) { warn(e); } } })); });
    } else if (!ppl && Array.isArray(v.npcs) && v.npcs.length) {
      sec(h, '在這裡的人');
      h.body.appendChild(N.row({ icon: '🧑', title: v.npcs.map(function (p) { return p.role + (p.n > 1 ? ' ×' + p.n : ''); }).join('、'), dis: true, why: '市民系統' + SOON, right: SOON }));
    }
    // 工作與經營（資料給 sys/career.js、sys/biz.js；這裡只放入口）
    var extra = [];
    if (Array.isArray(v.jobs) && v.jobs.length) extra.push({ icon: '💼', title: '這裡在徵人', sub: v.jobs.map(function (j) { return j.n; }).join('、'), hook: 'job.board', data: 'jobs' });
    if (isObj(v.biz)) extra.push(c.role === 'owner' ? { icon: '📒', title: '經營管理', sub: '訂單、成本、庫存、員工', hook: 'biz.manage', data: 'biz' } : { icon: '🏪', title: String(v.biz.n || '可以經營'), sub: '租下來自己當老闆', hook: 'biz.register', data: 'biz' });
    if (extra.length) {
      sec(h, '工作與經營');
      var eb = N.el('div', { class: 'nvn-list' }); h.body.appendChild(eb);
      extra.forEach(function (x) {
        var okh = W.ui.has(x.hook);
        var r = N.row({ icon: x.icon, title: x.title, sub: x.sub, dis: !okh, why: SOON, right: okh ? null : SOON, run: function () { if (!W.ui.open(x.hook, { venue: v.id, arg: x.hook === 'job.board' ? { jobs: v.jobs } : v.biz, done: function () { redrawAll(); refresh(); } })) flash(SOON, true); } });
        r.setAttribute('data-k', x.data); eb.appendChild(r);
      });
    }
    var cart = R.cart(c, BAG[v.id] || {});
    if (cart.count) h.foot([N.btn('購物袋 ' + cart.count + ' 件 · ' + W.nc(cart.total) + ' → 結帳', function () { openCheckout(v, {}); }, { primary: true, once: false })]);
  }
  function drawScene(h, sc, c, objs, decor) {
    var NS = G.NeonScene, N = UI(), v = sc.v, key = v.id + '|' + sc.room, model = null, byCode = {};
    decor.forEach(function (d) { byCode[d.code] = d; });
    try { model = sceneModel(c, v, sc.room, objs, decor); } catch (e) { warn('場景排不出來，改用清單', e); sc.noScene = true; return false; }
    if (sc.scene && sc.sceneKey !== key) killScene(sc);
    if (!sc.sceneEl) sc.sceneEl = N.el('div', { class: 'nvn-scene', style: { height: '300px' }, 'data-scene': key });
    h.body.appendChild(sc.sceneEl);
    sc.decorBy = byCode;
    if (!sc.scene) {
      var hd = null;
      try {
        hd = NS.mount(sc.sceneEl, model, {
          onObj: function (code) { var d = sc.decorBy[code]; if (d) { if (typeof d.card === 'function') d.card(); return; } card(code); },
          onNpc: function (id) { try { if (NPC() && NPC().card) NPC().card(id); } catch (e) { warn(e); } },
          onExit: function () { sc.h.close(); },
          onMove: function (code, x, y, rot) {
            var d = sc.decorBy[code];
            if (d) { if (typeof d.move === 'function') { try { d.move(x, y, rot); } catch (e) { warn(e); } } return; }
            var st = W.wst(v.id), xx = st.get(), k = posKey(v, sc.room);
            if (!isObj(xx.tk[k])) xx.tk[k] = {};
            xx.tk[k][code] = [x, y, rot]; st.save();
          }
        });
      } catch (e) { warn('場景開不起來，改用清單', e); hd = null; }
      if (!hd) { sc.noScene = true; sc.sceneEl.remove(); sc.sceneEl = null; return false; }
      sc.scene = hd; sc.sceneKey = key;
      if (sc.decor) { try { hd.setMode('decor'); } catch (e) {} }
    } else { try { sc.scene.update(model); } catch (e) { warn('場景更新出錯', e); } }
    return true;
  }

  // —— 物件卡 ——
  function warm(code) {
    var o = W.obj(code), ps = [];
    (o && o.actions ? o.actions : []).forEach(function (a) { if (a.mini != null && miniState(a.mini) === 'idle') ps.push(miniWarm(a.mini)); });
    return Promise.all(ps);
  }
  function card(code) {
    var o = W.obj(String(code || '')), v = o ? W.venue(o.v) : null, s = W.snap();
    if (!UI() || !o || !v || !s || s.scr !== 'city') return null;
    SC.slice().forEach(function (sc) { if (sc.kind !== 'area' && sc.kind !== 'venue' && sc.kind !== 'door') sc.h.close(); });
    var sc = openScreen({ id: 'card', kick: v.en || 'NEON CITY', title: v.name, back: SC.length > 0, data: { o: o, v: v } }, drawCard);
    var w = warm(code); if ((o.actions || []).some(function (a) { return a.mini != null; })) w.then(function () { redraw(sc); });
    return sc;
  }
  function drawCard(h, sc) {
    var N = UI(), o = sc.o, v = sc.v, c = R.ctx(null, v), st = R.state(c, o), list = R.acts(c, o), acts = [];
    h.setTitle(v.name, head(c));
    list.forEach(function (x) {
      acts.push({ n: x.label, sub: x.sub, right: x.ok ? (x.cost || null) : (x.k === 'soon' ? SOON : ''), dis: !x.ok, why: x.why, once: true, run: function () { doAct(sc, o, x.a); } });
    });
    var el = N.card({ code: o.code + ' · ' + (TYPES[o.type] || '物件'), title: o.name, state: st.label, tone: st.tone, art: o.art, desc: tpl(o.desc || '', c.s), actions: acts });
    el.setAttribute('data-obj', o.code); el.setAttribute('data-state', st.k);
    var rows = el.querySelectorAll('.nui-row');
    list.forEach(function (x, i) { if (rows[i]) { rows[i].setAttribute('data-act', x.id); rows[i].setAttribute('data-kind', x.kind); rows[i].setAttribute('data-ok', x.ok ? '1' : '0'); } });
    if (sc.res) h.body.appendChild(resBox(sc.res));
    h.body.appendChild(el);
    var now = R.stText(o, W.st(o.code)); if (now.length) { var nn = N.note('現在：' + now.join('、')); nn.setAttribute('data-k', 'now'); h.body.appendChild(nn); }
    if (!list.length) h.body.appendChild(N.note('現在沒有可以做的事。'));
  }
  function done(sc, o, a, r) {
    var c = R.ctx(null, sc.v);
    if (!r.ok) { sc.res = { ok: false, t: r.err }; redrawAll(); return; }
    sc.res = { ok: true, t: R.label(c, o, a) + '：' + r.text };
    refresh(); hold();
    var vs = find('venue');
    if (r.sit && vs && vs.scene) { try { vs.scene.pose('sit', o.code); } catch (e) {} }
    if (r.nav && r.nav.room != null) { flash(sc.res.t); sc.h.close(); if (vs && vs.v === sc.v) setRoom(vs, r.nav.room); else open(sc.v.id, { room: r.nav.room }); return; }
    if (r.nav && r.nav.go) { flash(sc.res.t); sc.h.close(); open(r.nav.go, {}); return; }
    redrawAll();
  }
  function doAct(sc, o, a) {
    var v = sc.v, c = R.ctx(null, v), r = R.run(c, o, a, {});
    if (!r.need) { done(sc, o, a, r); return; }
    sc.res = null;
    if (r.need === 'shop') { openShelf({ v: v, o: o, a: a, title: (isObj(a.shop) && a.shop.title) || o.name, goods: R.goods(o, a), min: a.min || 0 }); redraw(sc); return; }
    if (r.need === 'box') { openBox(sc, o, a); redraw(sc); return; }
    if (r.need === 'read') { openReader(sc, o, a); redraw(sc); return; }
    if (r.need === 'pick') { openPicker(sc, o, a); redraw(sc); return; }
    if (r.need === 'mini') { startMini(sc, o, a); return; }
    if (r.need === 'ui') {
      var okh = W.ui.open(a.ui, { venue: v.id, obj: o.code, act: a.id, arg: cp(a.arg || null), done: function (changed) {
        if (changed) { var c2 = R.ctx(null, v), ok2 = commit(c2, o, a, null, {}), ex = extras(c2, o, a); W.emit('use', { venue: v.id, obj: o.code, act: a.id, fx: {} }); if (ex.length || !ok2) sc.res = { ok: true, t: R.label(c2, o, a) + '：' + (ex.join('、') || '完成') }; }
        refresh(); redrawAll();
      } });
      if (!okh) sc.res = { ok: false, t: R.label(c, o, a) + '：' + SOON };
      redrawAll(); return;
    }
    if (r.need === 'talk') {
      var who = null; try { who = typeof NPC().staff === 'function' ? NPC().staff(v.id, a.talk, c.s) : null; } catch (e) { who = null; }
      try { NPC().talk(who ? who.id : a.talk, { venue: v.id, obj: o.code, role: a.talk }); W.emit('use', { venue: v.id, obj: o.code, act: a.id, fx: {} }); } catch (e) { warn(e); sc.res = { ok: false, t: '現在沒辦法說話' }; }
      redrawAll();
    }
  }
  function startMini(sc, o, a) {
    var v = sc.v, c = R.ctx(null, v), g = G.NeonMini && G.NeonMini[a.mini], hd = null;
    var opt = { H: W.H, mode: a.arg && a.arg.mode, where: v.id, order: null, arg: cp(a.arg || {}), reward: function (score) { return R.tierFx(a.tiers, score); }, onDone: function (res) {
      if (res && res.ok) {
        var c2 = R.ctx(null, v), ok2 = commit(c2, o, a, null, {}), ex = extras(c2, o, a);
        W.emit('use', { venue: v.id, obj: o.code, act: a.id, fx: {}, score: res.score });
        sc.res = { ok: true, t: R.label(c2, o, a) + '：完成' + (typeof res.score === 'number' ? '（' + res.score + ' 分）' : '') + (ex.length ? '、' + ex.join('、') : '') + (ok2 ? '' : '（存檔空間不夠，狀態沒有記下來）') };
      }
      refresh(); redrawAll();
    } };
    if (a.min != null) opt.min = a.min; if (a.ap != null) opt.ap = a.ap;
    if (a.needs && a.needs.coin) opt.cost = { coin: R.price(c, a.needs.coin, '', '') };
    try { hd = g && typeof g.open === 'function' ? g.open(opt) : null; } catch (e) { warn('小遊戲開不起來', e); hd = null; }
    if (!hd) { sc.res = { ok: false, t: R.label(c, o, a) + '：小遊戲現在打不開' }; redrawAll(); }
  }
  function openReader(sc, o, a) {
    closeKind('read');
    openScreen({ id: 'read', kick: 'READ', title: o.name, back: true }, function (h, rs) {
      var N = UI(), c = R.ctx(null, sc.v), ck = R.check(c, o, a), fx = ck.ok && !ck.dry ? R.plan(c, o, a).fx : {};
      h.setTitle(o.name, R.label(c, o, a));
      h.body.appendChild(N.el('div', { class: 'nvn-txt', text: tpl(W.txt(a.read), c.s) }));
      if (!ck.ok) h.body.appendChild(resBox({ ok: false, t: ck.why }));
      else if (ck.dry) h.body.appendChild(N.note(ck.dry));
      var t = R.fxText(fx);
      h.foot([N.btn(ck.ok && t ? '看完了（' + t + '）' : '看完了', function () {
        var r = ck.ok ? R.run(R.ctx(null, sc.v), o, a, { done: true }) : { ok: false, err: ck.why };
        rs.h.close(); done(sc, o, a, r);
      }, { primary: true })]);
    });
  }
  function openPicker(sc, o, a) {
    closeKind('pick');
    openScreen({ id: 'pick', kick: 'CHOOSE', title: o.name, back: true }, function (h, ps) {
      var N = UI(), c = R.ctx(null, sc.v), cur = W.st(o.code)[a.pick], cost = R.cost(c, o, a);
      h.setTitle(o.name, R.label(c, o, a) + (cost ? ' · ' + cost : ''));
      var box = N.el('div', { class: 'nvn-list' }); h.body.appendChild(box);
      (o.vars[a.pick] || []).forEach(function (x) {
        var r = N.row({ title: x[1], sub: x[0] === cur ? '現在是這一款' : '', dis: x[0] === cur, why: '現在是這一款', right: x[0] === cur ? '✓' : null, once: true, run: function () {
          var res = R.run(R.ctx(null, sc.v), o, a, { pick: x[0] });
          ps.h.close(); done(sc, o, a, res);
        } });
        r.setAttribute('data-pick', String(x[0])); box.appendChild(r);
      });
    });
  }
  // 貨架：ctx { v 場所, o 物件（可以沒有）, a 動作（可以沒有）, title, goods: [{ id, p }], min, memo, done(res) }
  function openShelf(x) {
    closeKind('shop');
    var v = x.v;
    return openScreen({ id: 'shop', kick: 'SHOP · ' + (v.en || v.name || ''), title: x.title, back: SC.length > 0, data: { v: v } }, function (h, ss) {
      var N = UI(), c = R.ctx(null, v), bag = BAG[v.id] || (BAG[v.id] = {}), cart = R.cart(c, bag), ck = x.o && x.a ? R.check(c, x.o, x.a) : { ok: true };
      h.setTitle(x.title, head(c));
      if (!ck.ok) { h.body.appendChild(resBox({ ok: false, t: ck.why })); return; }
      if (ss.res) h.body.appendChild(resBox(ss.res));
      var box = N.el('div', { class: 'nvn-list' }); h.body.appendChild(box);
      x.goods.forEach(function (g) {
        var q = bag[g.id] ? bag[g.id].n : 0, price = R.price(c, g.p, g.id, g.it.cat), own = ((c.s.inv || {})[g.id]) || 0, use = g.it.use ? R.fxText(g.it.use) : '';
        var line = N.el('div', { class: 'nvn-line', 'data-item': g.id }, [
          N.el('div', { class: 't' }, [N.el('b', { text: g.it.n }), N.el('span', { text: W.nc(price) + (own ? ' · 背包有 ' + own : '') + (use ? ' · ' + use : (g.it.desc ? ' · ' + g.it.desc : '')) })]),
          stepper(q, 0, Math.min(30, 999 - own), function (n) { if (n > 0) bag[g.id] = { n: n, p: g.p }; else delete bag[g.id]; ss.res = null; redrawAll(); }, 'q')
        ]);
        box.appendChild(line);
      });
      h.body.appendChild(N.note('價錢已經照' + (DN[c.dist] || '這一區') + '的物價算好了。霓幣是遊戲裡的虛擬貨幣。'));
      h.foot([N.btn(cart.count ? '購物袋 ' + cart.count + ' 件 · ' + W.nc(cart.total) + ' → 結帳' : '購物袋是空的', function () { openCheckout(v, x); }, { primary: !!cart.count, dis: !cart.count, once: false })]);
    });
  }
  function openCheckout(v, x) {
    closeKind('checkout');
    return openScreen({ id: 'checkout', kick: 'CHECKOUT', title: '結帳', back: true, data: { v: v } }, function (h, cs) {
      var N = UI(), c = R.ctx(null, v), bag = BAG[v.id] || (BAG[v.id] = {}), cart = R.cart(c, bag);
      h.setTitle('結帳', (v.name || '') + ' · ' + head(c));
      if (cs.res) h.body.appendChild(resBox(cs.res));
      var box = N.el('div', { class: 'nvn-list' }); h.body.appendChild(box);
      cart.lines.forEach(function (l) {
        var own = ((c.s.inv || {})[l.id]) || 0;
        box.appendChild(N.el('div', { class: 'nvn-line', 'data-item': l.id }, [
          N.el('div', { class: 't' }, [N.el('b', { text: l.name }), N.el('span', { text: W.nc(l.price) + ' × ' + l.n + ' ＝ ' + W.nc(l.sum) })]),
          stepper(l.n, 0, Math.min(30, 999 - own), function (n) { if (n > 0) bag[l.id].n = n; else delete bag[l.id]; cs.res = null; redrawAll(); }, 'q')
        ]));
      });
      h.body.appendChild(N.kv([['合計', W.nc(cart.total)], ['你的霓幣', W.nc(c.s.coin)], ['付款後', cart.total > c.s.coin ? '不夠' : W.nc(c.s.coin - cart.total)]]));
      cart.errs.forEach(function (e) { if (cart.lines.length) h.body.appendChild(resBox({ ok: false, t: e })); });
      if (!cart.lines.length) h.body.appendChild(N.note('購物袋是空的。'));
      h.foot([N.btn('付款 ' + W.nc(cart.total), function () {
        var r = R.buy(R.ctx(null, v), bag, { min: x && x.min, memo: x && x.memo });
        if (!r.ok) { cs.res = { ok: false, t: '沒有結帳成功：' + r.err }; redrawAll(); return; }
        BAG[v.id] = {};
        if (W.H) W.H.log('你在' + (v.name || '店裡') + '買了' + r.lines.map(function (l) { return l.name + ' ×' + l.n; }).join('、') + '，一共 ' + W.nc(r.total) + '。', 'act');
        refresh(); hold();
        cs.h.close(); closeKind('shop');
        openReceipt(r);
        if (x && typeof x.done === 'function') { try { x.done(r); } catch (e) { warn(e); } }
      }, { primary: cart.ok, dis: !cart.ok, why: cart.lines.length ? '先調整購物袋' : '購物袋是空的' })]);
    });
  }
  function openReceipt(r) {
    return openScreen({ id: 'receipt', kick: 'RECEIPT', title: '電子收據', sub: r.where + ' · 第 ' + r.day + ' 天 ' + r.hm, back: SC.length > 0 }, function (h, rs) {
      var N = UI(), kids = [];
      r.lines.forEach(function (l) { kids.push(N.el('div', { class: 'l' }, [N.el('span', { text: l.name + ' ×' + l.n }), N.el('span', { text: W.nc(l.price * l.n) })])); });
      kids.push(N.el('div', { class: 'l tot' }, [N.el('span', { text: '合計' }), N.el('span', { text: W.nc(r.total) })]));
      kids.push(N.el('div', { class: 'l' }, [N.el('span', { text: '付款後餘額' }), N.el('span', { text: W.nc(r.bal) })]));
      h.body.appendChild(N.el('div', { class: 'nvn-rc', 'data-k': 'receipt' }, kids));
      h.body.appendChild(N.note('東西已經放進背包，這筆也記在帳本裡了。霓幣是遊戲裡的虛擬貨幣。'));
      h.foot([N.btn('好', function () { rs.h.close(); }, { primary: true })]);
    });
  }
  function openBox(sc, o, a) {
    closeKind('box');
    openScreen({ id: 'box', kick: 'STORAGE', title: o.name, back: true }, function (h, bs) {
      var N = UI(), c = R.ctx(null, sc.v), info = R.boxInfo(c, o, a);
      h.setTitle(o.name, '放了 ' + info.used + ' ／ ' + info.cap + ' 件' + (info.cats ? ' · 只收' + info.cats.join('、') : ''));
      if (bs.res) h.body.appendChild(resBox(bs.res));
      function line(it, dir) {
        var one = N.el('button', { class: 'nvn-mini', type: 'button', 'data-k': dir > 0 ? 'put' : 'take', text: dir > 0 ? '放 1 個' : '拿 1 個' });
        var all = N.el('button', { class: 'nvn-mini', type: 'button', 'data-k': dir > 0 ? 'putall' : 'takeall', text: '全部' });
        var maxN = Math.min(30, it.n, dir > 0 ? info.free : 30);
        if (dir > 0 && !info.free) { one.disabled = true; all.disabled = true; }
        function go(n) { var r = boxMove(R.ctx(null, sc.v), o, a, it.id, n, dir); bs.res = { ok: r.ok, t: r.ok ? r.text : r.err }; if (r.ok) { refresh(); hold(200); } redrawAll(); }
        one.addEventListener('click', function () { if (!one.disabled) go(1); });
        all.addEventListener('click', function () { if (!all.disabled) go(Math.max(1, maxN)); });
        return N.el('div', { class: 'nvn-line', 'data-item': it.id }, [N.el('div', { class: 't' }, [N.el('b', { text: it.name }), N.el('span', { text: (dir > 0 ? '背包裡有 ' : '這裡放了 ') + it.n + ' 個' })]), one, all]);
      }
      sec(h, '放在這裡的');
      var b1 = N.el('div', { class: 'nvn-list', 'data-list': 'inside' }); h.body.appendChild(b1);
      info.inside.forEach(function (it) { b1.appendChild(line(it, -1)); });
      if (!info.inside.length) b1.appendChild(N.note('現在是空的。'));
      sec(h, '背包裡可以放的');
      var b2 = N.el('div', { class: 'nvn-list', 'data-list': 'bring' }); h.body.appendChild(b2);
      info.bring.forEach(function (it) { b2.appendChild(line(it, 1)); });
      if (!info.bring.length) b2.appendChild(N.note(info.cats ? '背包裡沒有可以放在這裡的東西（只收' + info.cats.join('、') + '）。' : '背包是空的。'));
      h.body.appendChild(N.note('放在這裡的東西會一直留著，重新整理也不會不見。'));
    });
  }
  // 共用貨架（系統也可以叫）：ctx { venue: 場所 id 或場所物件, title, goods: [代號 或 { id, p }], memo, min, done(收據) }
  function shop(ctx) {
    ctx = ctx || {};
    var s = W.snap(); if (!UI() || !s || s.scr !== 'city') return null;
    var v = typeof ctx.venue === 'string' ? W.venue(ctx.venue) : ctx.venue;
    if (!isObj(v) || !v.id) v = { id: String(ctx.id || 'shop'), name: String(ctx.title || '商店'), en: '', dist: '*' };
    var goods = R.goods(null, { shop: { goods: ctx.goods || [] } });
    if (!goods.length) return W.soon(String(ctx.title || '商店'), '這裡的貨架還在開發中。');
    return openShelf({ v: v, title: String(ctx.title || v.name || '商店'), goods: goods, min: ctx.min || 0, memo: ctx.memo, done: ctx.done });
  }

  // 開新人生／讀檔：購物袋清空、關掉自己的畫面、顯示方式重新讀
  W.on('life', function () { BAG = {}; VIEW = ''; closeAll(); });
  W.on('load', function () { BAG = {}; VIEW = ''; closeAll(); });
  W.on('day', function () { redrawAll(); });

  G.NeonVenue = {
    v: 1, R: R, TYPES: TYPES, STATES: STATES,
    area: area, open: open, card: card, shop: shop,
    warm: warm,                                                  // 先把這個物件用到的小遊戲載好（Promise）；測試和走訪工具用
    close: closeAll,
    bag: function (venueId) { return cp(BAG[venueId] || {}); },
    screens: function () { return SC.map(function (sc) { return sc.kind; }); },
    view: function (val) { if (val != null) { setView(val); redrawAll(); } return view(); },
    scene: function () { var vs = find('venue'); return vs ? vs.scene : null; }
  };
})();

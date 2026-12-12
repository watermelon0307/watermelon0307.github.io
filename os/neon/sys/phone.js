// 新霓市・手機 NEON OS（NeonPhone）：桌面、通知中心、主題、設定、時鐘（等一下、鬧鐘）、備忘錄、計算機、天氣、地圖與幾個捷徑
// 接口：docs/neon-city/world.md 第 6 節、world-systems.md 第 4 節。掛點：phone.open
//
// API（別的系統用）：
//   NeonPhone.app({ id, n, icon, sub, open: function (ctx) {}, badge: function () { return 數字; }, order })  → 有沒有登記成功
//       同一個 id 再登記一次就是更新（位置不變）；打開手機之前或之後登記都可以，桌面會跟著重畫。
//       id 要在下面的保留清單裡（保留的 App 位置固定）；不在清單裡的 id 也收（^[a-z][a-z0-9_.-]{0,23}$），排在最後一頁、照 order 排。
//       不收：'food'（NEON FOOD 外賣，這一輪固定是「開發中」）、手機內建而且鎖定的 'settings' 'clock' 'notes' 'calc'。
//       open(ctx) 的 ctx＝{ app, src: 'phone', snap }；App 自己用 NeonUI 開畫面（疊在手機桌面上，關掉就回到桌面）。
//   NeonPhone.open(appId?) → 有沒有打開（不在城裡是 false）；給 appId 會先開桌面、再開那個 App（「開發中」的 App 回傳 false）
//   NeonPhone.notify({ app, text, key }) → 有沒有收下（最多留 60 則；key 一樣的只收第一次；那個 App 的通知被關掉就不收）
//   NeonPhone.close() ; NeonPhone.apps() → [{ id, n, s, icon, by, ok, why, reg, page, dock, badge }]
//   NeonPhone.sound() → 聲音開關（小遊戲 kit 會問）; NeonPhone.settings() → { theme, wall, size, sound, banner, dynamic }
//   NeonPhone.APPS（保留清單，[{ id, n, s, by }]）、NeonPhone.RESERVED（id 陣列）、NeonPhone.R（純規則，測試用）
//
// 保留的 App id（規格書 18.2 的 24 個 App ＋ 手機的工具與 20 個 App 清單裡多出來的幾個）：
//   id        規格名稱         由誰登記（還沒登記時桌面上的樣子）
//   angel     ANGEL.NET        sys/social.js（有 social.feed 掛點就先開掛點，否則開發中）
//   msg       NEON MESSAGE     sys/social.js（msg.open）
//   call      NEON CALL        sys/social.js（call.open）
//   news      NEON NEWS        sys/news.js（news.open）
//   map       NEON MAP         phone.js 內建：六區、這一帶的場所
//   wallet    NEON WALLET      sys/money.js（wallet.open）
//   bank      NEON BANK        sys/money.js
//   shop      NEON SHOP        sys/mall.js（mall.open）
//   food      NEON FOOD        不做：固定「開發中」，不接受登記（要重做外賣之前先問站長）
//   job       NEON JOB         sys/career.js
//   home      NEON HOME        sys/housing.js
//   calendar  NEON CALENDAR    sys/news.js（cal.open）
//   music     NEON MUSIC       sys/studio.js
//   camera    NEON CAMERA      sys/life.js
//   album     NEON ALBUM       sys/life.js（album.open；都沒有時 phone.js 開 NeonLib.album）
//   diary     NEON DIARY       sys/life.js（diary.open）
//   closet    NEON CLOSET      sys/mall.js（gear.open）
//   pet       NEON PET         sys/pets.js
//   transit   NEON TRANSIT     phone.js 內建捷徑：transit.js 的城市導航與地鐵（NeonTransit）
//   school    NEON SCHOOL      sys/school.js
//   biz       NEON BUSINESS    sys/biz.js（biz.manage）
//   stock     NEON STOCK       sys/money.js（stock.board）
//   weather   NEON WEATHER     sys/news.js（wx.open）；都沒有時 phone.js 內建的天氣
//   settings  NEON SETTINGS    phone.js 內建（鎖定）
//   clock     時鐘             phone.js 內建（鎖定）：現在時間、等一下、鬧鐘
//   notes     備忘錄           phone.js 內建（鎖定）
//   calc      計算機           phone.js 內建（鎖定）
//   bag       背包             phone.js 捷徑：place.js 的背包（NeonPlace.open.bag）
//   dex       圖鑑             phone.js 捷徑：NeonLib.coll
//   works     創作中心         sys/studio.js（works.open）；都沒有時 phone.js 開 NeonLib.works
//   life      人生檔案         sys/life.js（life.archive）；都沒有時 phone.js 開 NeonLib.life
//   forum     城市論壇         sys/social.js（forum.open）
//   smart     智慧家居         sys/housing.js
//   games     遊戲中心         還沒有指定（之後由 guide.js 或小遊戲那邊登記）
//   idcard    市民證           sys/start.js（id.card）
//   saves     存檔             sys/start.js（start.saves）
//   quest     任務日誌         sys/guide.js（quest.log）
//   wiki      城市百科         sys/guide.js（wiki.open）
//   contacts  通訊錄           sys/npc.js（npc.list）
//   trip      旅行             sys/travel.js
//   notify 的 app 也收這些別名：message／messages／chat → msg、cal → calendar、neonnews／daily → news、npc → contacts。
//   順序：系統登記的 App ＞ phone.js 內建的備用畫面 ＞ 括號裡的掛點（W.ui.has 為真時，用 W.ui.open(掛點, { src: 'phone' }) 打開）＞「開發中」。
//
// 存檔：store 'phone' ＝ { v, set: { th 主題, wp 桌布, fs 字級, snd 聲音, ban 橫幅, dyn 動態桌布, off: { appId: 1 } 關掉通知的 App },
//                         notes: [{ id, t 內容, c 建立, u 修改（絕對分鐘） }], nseq, al: [{ id, hm, n, rep 'day'|'once', on, at 下次響的絕對分鐘 }], aseq,
//                         nf: [{ id, app, text, t, rd }]（新的在前，最多 60）, nfseq, keys: [最近 80 個通知的 key] }
//   備忘錄最多 30 則 × 300 字、鬧鐘最多 3 個；全部放滿也在 40,000 字元以內（tools/neon-test/rules/phone.test.js 有測）。
// 規則：
//   - 「等一下」用 NeonWorld.apply({ min }) 讓時間過去（本體的規則：一次最多 240 分、不能跨過 24:00、精力飽食照常下降）。
//   - 設定、備忘、鬧鐘、通知只存在這份存檔，不碰遊戲數值。手機裡沒有任何可以拿到霓幣或物品的按鈕。
//   - 檔案最上層不碰 document；畫面都用 NeonUI（元素用 NeonUI.el 建立，所以 Node 的假 DOM 也開得起來）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonPhone && G.NeonPhone.v)) return;
  var SOON = W.SOON || '開發中';

  // ================= 小工具 =================
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function yes(o) { o = o || {}; o.ok = true; o.err = ''; return o; }
  function no(err) { return { ok: false, err: err || '沒有成功' }; }
  function hasDoc() { return typeof document !== 'undefined' && !!document.body; }
  function N() { return G.NeonUI || null; }
  function snapNow() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }
  function warn() { try { console.warn.apply(console, ['[新霓市手機]'].concat([].slice.call(arguments))); } catch (e) {} }
  function toast(t) { try { if (W.H && t) W.H.toast(t); } catch (e) {} }
  function logLine(t) { try { if (W.H && t) W.H.log(t, 'act'); } catch (e) {} }
  function problem(t) { warn(t); try { if (Array.isArray(W.problems) && W.problems.indexOf('[手機] ' + t) < 0) W.problems.push('[手機] ' + t); } catch (e) {} }
  function reduced() { try { return !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }

  var R = {};
  var APP_ID = /^[a-z][a-z0-9_.-]{0,23}$/;
  var NOTE_MAX = 30, NOTE_LEN = 300, NF_MAX = 60, NF_LEN = 80, KEY_MAX = 80, KEY_LEN = 40, AL_MAX = 3;
  R.LIM = { NOTE_MAX: NOTE_MAX, NOTE_LEN: NOTE_LEN, NF_MAX: NF_MAX, NF_LEN: NF_LEN, KEY_MAX: KEY_MAX, AL_MAX: AL_MAX };

  // ================= App 保留清單 =================
  // [id, 桌面上的名字, 圖示, 規格名稱, 由誰登記, 沒登記時可以用的掛點, 漸層色 1, 漸層色 2]
  var TABLE = [
    ['angel', 'ANGEL.NET', '✨', 'ANGEL.NET', 'social.js', 'social.feed', '#FF7AC6', '#8B5CFF'],
    ['msg', '訊息', '💬', 'NEON MESSAGE', 'social.js', 'msg.open', '#45E08A', '#12A46B'],
    ['call', '通話', '📞', 'NEON CALL', 'social.js', 'call.open', '#5BE37A', '#1E9E57'],
    ['news', '新聞', '📰', 'NEON NEWS', 'news.js', 'news.open', '#FF8A65', '#E0405A'],
    ['map', '地圖', '🗺️', 'NEON MAP', 'phone.js', '', '#62E6C9', '#2F86E8'],
    ['wallet', '錢包', '👛', 'NEON WALLET', 'money.js', 'wallet.open', '#2B2F45', '#11131F'],
    ['bank', '銀行', '🏦', 'NEON BANK', 'money.js', '', '#5C8DFF', '#2B4FCB'],
    ['shop', '商城', '🛍️', 'NEON SHOP', 'mall.js', 'mall.open', '#FFB547', '#FF6A3D'],
    ['food', '外賣', '🍱', 'NEON FOOD', '（不做）', '', '#FFC56E', '#F08A3E'],
    ['job', '求職', '💼', 'NEON JOB', 'career.js', '', '#8E9BB5', '#4D5870'],
    ['home', '房屋', '🏠', 'NEON HOME', 'housing.js', '', '#FFD36E', '#F59E3B'],
    ['calendar', '行事曆', '🗓️', 'NEON CALENDAR', 'news.js', 'cal.open', '#FFFFFF', '#E3E7F2'],
    ['music', '音樂', '🎵', 'NEON MUSIC', 'studio.js', '', '#FF5F8F', '#C42D7A'],
    ['camera', '相機', '📷', 'NEON CAMERA', 'life.js', '', '#5E6577', '#2C303C'],
    ['album', '相簿', '🖼️', 'NEON ALBUM', 'life.js', 'album.open', '#FFE27A', '#FF8FB1'],
    ['diary', '手帳', '📔', 'NEON DIARY', 'life.js', 'diary.open', '#F7C98B', '#D9925A'],
    ['closet', '衣櫃', '👗', 'NEON CLOSET', 'mall.js', 'gear.open', '#D8A6FF', '#8F5BE0'],
    ['pet', '寵物', '🐾', 'NEON PET', 'pets.js', '', '#FFC9A0', '#F08C6B'],
    ['transit', '交通', '🚇', 'NEON TRANSIT', 'phone.js', '', '#47C6FF', '#2C6FE0'],
    ['school', '校園', '🎓', 'NEON SCHOOL', 'school.js', '', '#7AB8FF', '#4256D6'],
    ['biz', '商業', '📊', 'NEON BUSINESS', 'biz.js', 'biz.manage', '#6FE3B2', '#239A7B'],
    ['stock', '證券', '📈', 'NEON STOCK', 'money.js', 'stock.board', '#2E3550', '#141828'],
    ['weather', '天氣', '🌤️', 'NEON WEATHER', 'news.js', 'wx.open', '#69C8FF', '#3C7BF0'],
    ['settings', '設定', '⚙️', 'NEON SETTINGS', 'phone.js', '', '#A3AAB9', '#5F6677'],
    ['clock', '時鐘', '⏰', '時鐘', 'phone.js', '', '#30344A', '#0E1020'],
    ['notes', '備忘錄', '📝', '備忘錄', 'phone.js', '', '#FFE98A', '#F7C744'],
    ['calc', '計算機', '🧮', '計算機', 'phone.js', '', '#3A3F52', '#1A1D29'],
    ['bag', '背包', '🎒', '背包', 'phone.js', '', '#C9A27A', '#8C6440'],
    ['dex', '圖鑑', '📚', '圖鑑', 'phone.js', '', '#B49CFF', '#6E4FE0'],
    ['works', '創作中心', '🎨', '創作中心', 'studio.js', 'works.open', '#FF9AD5', '#B85CFF'],
    ['life', '人生檔案', '📜', '人生檔案', 'life.js', 'life.archive', '#F2D7A6', '#C49A5E'],
    ['forum', '論壇', '🗨️', '城市論壇', 'social.js', 'forum.open', '#7FD6FF', '#3A8FD9'],
    ['smart', '智慧家居', '💡', '智慧家居', 'housing.js', '', '#FFF08A', '#F2B233'],
    ['games', '遊戲中心', '🎮', '遊戲中心', '（未指定）', '', '#8C7BFF', '#E05CC8'],
    ['idcard', '市民證', '🪪', '市民證', 'start.js', 'id.card', '#9FE6FF', '#5A9BE8'],
    ['saves', '存檔', '💾', '存檔', 'start.js', 'start.saves', '#9AA6C4', '#56607E'],
    ['quest', '任務', '✅', '任務日誌', 'guide.js', 'quest.log', '#7EE3A0', '#2FAE6A'],
    ['wiki', '百科', '📖', '城市百科', 'guide.js', 'wiki.open', '#FFB38A', '#E86F5A'],
    ['contacts', '通訊錄', '👥', '通訊錄', 'npc.js', 'npc.list', '#C2C8D8', '#7D869C'],
    ['trip', '旅行', '🧳', '旅行', 'travel.js', '', '#7DE0E6', '#2E9DB8']
  ];
  var T_BY = {}; TABLE.forEach(function (r, i) { T_BY[r[0]] = { id: r[0], s: r[1], icon: r[2], n: r[3], by: r[4], hook: r[5], c1: r[6], c2: r[7], ix: i }; });
  var SPEC24 = TABLE.slice(0, 24).map(function (r) { return r[0]; });
  var DOCK = ['msg', 'map', 'wallet', 'settings'];
  var LOCKED = { settings: 1, clock: 1, notes: 1, calc: 1 };
  var PER_PAGE = 20;
  R.TABLE = TABLE; R.SPEC24 = SPEC24; R.DOCK = DOCK;

  // 桌面的頁：第 1 頁＝規格的 24 個 App 扣掉停靠列的 4 個；之後是手機工具與其他保留的 App；再來是清單外的 App（照 order）
  R.pages = function (extra) {
    var p1 = SPEC24.filter(function (id) { return DOCK.indexOf(id) < 0; });
    var rest = TABLE.slice(24).map(function (r) { return r[0]; }).concat(extra || []), out = [p1];
    for (var i = 0; i < rest.length; i += PER_PAGE) out.push(rest.slice(i, i + PER_PAGE));
    return out;
  };

  // ================= 規則：存檔 =================
  var THEMES = [['neon', '霓虹'], ['dark', '深色'], ['light', '淺色']];
  var SIZES = [['s', '小'], ['m', '標準'], ['l', '大']];
  // 桌布（全部是程式畫的漸層）：[id, 名字, CSS 背景, 字的顏色 'l' 淺字／'d' 深字]
  var WALLS = [
    ['night', '霓虹夜', 'radial-gradient(120% 60% at 15% 0%,rgba(255,79,216,.55),transparent 60%),radial-gradient(90% 55% at 100% 35%,rgba(65,232,255,.42),transparent 62%),linear-gradient(165deg,#24124F 0%,#0E0A2A 55%,#05040F 100%)', 'l'],
    ['dawn', '海堤晨光', 'radial-gradient(110% 50% at 80% 8%,rgba(255,236,170,.9),transparent 60%),linear-gradient(175deg,#FFB38A 0%,#F27C8A 38%,#7B4AA8 72%,#2B2160 100%)', 'l'],
    ['lane', '舊巷暖燈', 'radial-gradient(70% 40% at 25% 78%,rgba(255,196,110,.55),transparent 70%),radial-gradient(60% 35% at 85% 20%,rgba(255,120,90,.35),transparent 70%),linear-gradient(165deg,#3E2A1E 0%,#21160F 60%,#120C08 100%)', 'l'],
    ['aurora', '瀾核極光', 'radial-gradient(120% 45% at 30% 18%,rgba(90,255,190,.5),transparent 62%),radial-gradient(90% 40% at 85% 40%,rgba(120,140,255,.45),transparent 65%),linear-gradient(170deg,#0F2430 0%,#0B1A2A 50%,#060B14 100%)', 'l'],
    ['mist', '灰線薄霧', 'radial-gradient(100% 50% at 50% 0%,rgba(220,220,255,.28),transparent 65%),linear-gradient(170deg,#5A5D78 0%,#34364A 50%,#1A1B25 100%)', 'l'],
    ['mint', '薄荷汽水', 'radial-gradient(90% 45% at 20% 10%,rgba(255,255,255,.9),transparent 60%),radial-gradient(80% 45% at 90% 85%,rgba(120,220,255,.6),transparent 65%),linear-gradient(165deg,#E6FFF6 0%,#B4F0DE 50%,#7FD3C6 100%)', 'd']
  ];
  var WBY = {}; WALLS.forEach(function (w) { WBY[w[0]] = w; });
  function okVal(list, v) { for (var i = 0; i < list.length; i++) if (list[i][0] === v) return true; return false; }
  R.THEMES = THEMES; R.SIZES = SIZES; R.WALLS = WALLS;
  R.blank = function () { return { v: 1, set: { th: 'neon', wp: 'night', fs: 'm', snd: true, ban: true, dyn: false, off: {} }, notes: [], nseq: 0, al: [], aseq: 0, nf: [], nfseq: 0, keys: [] }; };
  // 舊存檔或壞掉的欄位補好（W.store 只補最上層）
  R.norm = function (x) {
    var s = x.set;
    if (!okVal(THEMES, s.th)) s.th = 'neon';
    if (!WBY[s.wp]) s.wp = 'night';
    if (!okVal(SIZES, s.fs)) s.fs = 'm';
    if (typeof s.snd !== 'boolean') s.snd = true;
    if (typeof s.ban !== 'boolean') s.ban = true;
    if (typeof s.dyn !== 'boolean') s.dyn = false;
    if (!isObj(s.off)) s.off = {};
    x.notes = x.notes.filter(function (n) { return isObj(n) && isInt(n.id) && typeof n.t === 'string'; });
    x.al = x.al.filter(function (a) { return isObj(a) && isInt(a.id) && isInt(a.hm) && isInt(a.at); });
    x.nf = x.nf.filter(function (n) { return isObj(n) && isInt(n.id) && typeof n.text === 'string'; });
    if (!isInt(x.nseq)) x.nseq = 0; if (!isInt(x.aseq)) x.aseq = 0; if (!isInt(x.nfseq)) x.nfseq = 0;
    x.keys = x.keys.filter(function (k) { return typeof k === 'string'; });
    return x;
  };
  R.size = function (x) { try { return JSON.stringify(x).length; } catch (e) { return Infinity; } };
  // 設定：只收認得的值
  R.setOpt = function (x, k, v) {
    var s = x.set;
    if (k === 'th') { if (!okVal(THEMES, v)) return no('沒有這個主題'); s.th = v; }
    else if (k === 'wp') { if (!WBY[v]) return no('沒有這張桌布'); s.wp = v; }
    else if (k === 'fs') { if (!okVal(SIZES, v)) return no('沒有這個字級'); s.fs = v; }
    else if (k === 'snd' || k === 'ban' || k === 'dyn') s[k] = !!v;
    else return no('沒有這個設定');
    return yes();
  };
  R.mute = function (x, app, off) { if (!APP_ID.test(String(app || ''))) return no('App 不對'); if (off) x.set.off[app] = 1; else delete x.set.off[app]; return yes(); };

  // ================= 規則：通知 =================
  // 別的系統可能用的別名 → 保留清單的 id
  var ALIAS = { message: 'msg', messages: 'msg', chat: 'msg', cal: 'calendar', neonnews: 'news', daily: 'news', npc: 'contacts' };
  R.ALIAS = ALIAS;
  R.notify = function (x, o, T) {
    o = isObj(o) ? o : {};
    var app = String(o.app == null ? '' : o.app); if (ALIAS[app]) app = ALIAS[app]; if (!APP_ID.test(app)) app = 'phone';
    var text = str(o.text, NF_LEN), key = o.key == null || o.key === '' ? '' : str(o.key, KEY_LEN);
    if (!text) return no('通知沒有內容');
    if (x.set.off[app]) return no('這個 App 的通知關掉了');
    if (key) {
      if (x.keys.indexOf(key) >= 0) return no('同一則通知已經收過了');
    } else {
      // 沒給 key：同一個時間、同一個 App、同樣的字只收一次（避免同一件事連發兩次）
      for (var i = 0; i < Math.min(5, x.nf.length); i++) if (x.nf[i].app === app && x.nf[i].text === text && x.nf[i].t === T) return no('同一則通知已經收過了');
    }
    if (key) { x.keys.push(key); if (x.keys.length > KEY_MAX) x.keys.splice(0, x.keys.length - KEY_MAX); }
    var it = { id: ++x.nfseq, app: app, text: text, t: T, rd: 0 };
    x.nf.unshift(it);
    if (x.nf.length > NF_MAX) x.nf.length = NF_MAX;
    return yes({ item: it });
  };
  R.unread = function (x, app) { var n = 0; x.nf.forEach(function (f) { if (!f.rd && (!app || f.app === app)) n++; }); return n; };
  R.readApp = function (x, app) { var n = 0; x.nf.forEach(function (f) { if (!f.rd && f.app === app) { f.rd = 1; n++; } }); return n; };
  R.readAll = function (x) { var n = 0; x.nf.forEach(function (f) { if (!f.rd) { f.rd = 1; n++; } }); return n; };
  R.clearAll = function (x) { var n = x.nf.length; x.nf = []; return n; };

  // ================= 規則：備忘錄 =================
  function noteText(t) { return String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, ''); }
  R.addNote = function (x, text, T) {
    var t = noteText(text);
    if (!t) return no('先寫點內容再存');
    if (t.length > NOTE_LEN) return no('一則最多 ' + NOTE_LEN + ' 字');
    if (x.notes.length >= NOTE_MAX) return no('備忘錄最多 ' + NOTE_MAX + ' 則，先刪掉一些');
    var n = { id: ++x.nseq, t: t, c: T, u: T };
    x.notes.unshift(n);
    return yes({ id: n.id });
  };
  R.editNote = function (x, id, text, T) {
    var t = noteText(text), i = -1;
    x.notes.forEach(function (n, j) { if (n.id === id) i = j; });
    if (i < 0) return no('找不到這則備忘');
    if (!t) return no('內容是空的；不要這則的話請按「刪除」');
    if (t.length > NOTE_LEN) return no('一則最多 ' + NOTE_LEN + ' 字');
    var n = x.notes.splice(i, 1)[0]; n.t = t; n.u = T; x.notes.unshift(n);
    return yes({ id: id });
  };
  R.delNote = function (x, id) {
    var before = x.notes.length;
    x.notes = x.notes.filter(function (n) { return n.id !== id; });
    return x.notes.length < before ? yes() : no('找不到這則備忘');
  };

  // ================= 規則：鬧鐘 =================
  // 下一次響的絕對分鐘：一定在 T 之後
  R.nextAt = function (hm, T) { var at = Math.floor(T / 1440) * 1440 + hm; return at > T ? at : at + 1440; };
  R.addAlarm = function (x, hm, label, rep, T) {
    if (x.al.length >= AL_MAX) return no('鬧鐘最多 ' + AL_MAX + ' 個');
    if (!isInt(hm) || hm < 0 || hm > 1439) return no('時間不對');
    var a = { id: ++x.aseq, hm: hm, n: str(label, 12), rep: rep === 'once' ? 'once' : 'day', on: 1, at: R.nextAt(hm, T) };
    x.al.push(a);
    x.al.sort(function (p, q) { return p.hm - q.hm || p.id - q.id; });
    return yes({ id: a.id });
  };
  R.setAlarm = function (x, id, on, T) {
    var a = null; x.al.forEach(function (b) { if (b.id === id) a = b; });
    if (!a) return no('找不到這個鬧鐘');
    a.on = on ? 1 : 0; if (on) a.at = R.nextAt(a.hm, T);
    return yes();
  };
  R.delAlarm = function (x, id) { var b = x.al.length; x.al = x.al.filter(function (a) { return a.id !== id; }); return x.al.length < b ? yes() : no('找不到這個鬧鐘'); };
  // 遊戲時間走到（或走過）鬧鐘的時間：回傳要響的鬧鐘，並排好下一次（只響一次的就關掉）。中間跳過好幾天也只響一次
  R.due = function (x, T) {
    var out = [];
    x.al.forEach(function (a) {
      if (!a.on || a.at > T) return;
      out.push({ id: a.id, hm: a.hm, n: a.n, at: a.at });
      if (a.rep === 'once') a.on = 0; else a.at = R.nextAt(a.hm, T);
    });
    return out;
  };

  // ================= 規則：等一下 =================
  R.WAITS = [10, 30, 60, 120];
  R.waits = function (s) { return R.WAITS.map(function (m) { var to = s.min + m; return { m: m, to: to, ok: to <= 1440, why: to <= 1440 ? '' : '太晚了，今天來不及' }; }); };
  function minText(m) { return m >= 60 ? (m % 60 ? Math.floor(m / 60) + ' 小時 ' + (m % 60) + ' 分鐘' : (m / 60) + ' 小時') : m + ' 分鐘'; }
  R.minText = minText;

  // ================= 規則：天氣（跟本體同一個算法：W.rng('wx' + 第幾天)，第 1 天是晴） =================
  var WX = [['clear', '晴', 35, '☀️', '曬曬太陽吧'], ['rain', '雨', 22, '🌧️', '出門記得帶傘'], ['fog', '霧', 14, '🌫️', '能見度低，走路小心'], ['storm', '雷雨', 9, '⛈️', '別待在空曠的地方'], ['neon', '霓虹夜', 20, '🌃', '很適合去看夜景']];
  var WXBY = {}; WX.forEach(function (w) { WXBY[w[0]] = w; });
  var TEMP = [6, 8, 13, 18, 22, 26, 29, 29, 25, 20, 14, 8];
  R.wxOf = function (day) {
    day = Math.max(1, Math.floor(day) || 1);
    if (day === 1) return 'clear';
    var t = W.rng('wx' + day)() * 100, acc = 0, out = 'clear';
    WX.forEach(function (w) { if (t >= acc) out = w[0]; acc += w[2]; });
    return out;
  };
  // { day, k, n, art, tip, lo, hi, rain }；k 給了就用（今天用本體實際的天氣）。有 NeonNews 就照它的（兩邊算法一樣）
  R.wxDay = function (day, k) {
    day = Math.max(1, Math.floor(day) || 1);
    var NW = G.NeonNews;
    if (NW && typeof NW.wx === 'function' && NW.R && typeof NW.R.wxInfo === 'function') {
      try { var i = NW.R.wxInfo(day, k || null); if (i && typeof i.lo === 'number') return { day: day, k: i.k, n: i.n, art: i.art, tip: i.tip, lo: i.lo, hi: i.hi, rain: i.rain }; } catch (e) {}
    }
    var w = WXBY[k] || WXBY[R.wxOf(day)], c = W.cal(day), r = W.rng('wxt' + day);
    var mid = TEMP[c.m - 1] + Math.round((r() - 0.5) * 5) + (w[0] === 'clear' ? 1 : w[0] === 'rain' ? -2 : w[0] === 'storm' ? -3 : w[0] === 'fog' ? -1 : 0);
    var lo = mid - 3 - Math.floor(r() * 2), hi = mid + 3 + Math.floor(r() * 3);
    var rain = w[0] === 'clear' ? 5 + Math.floor(r() * 11) : w[0] === 'neon' ? 10 + Math.floor(r() * 11) : w[0] === 'fog' ? 20 + Math.floor(r() * 16) : w[0] === 'rain' ? 70 + Math.floor(r() * 21) : 85 + Math.floor(r() * 14);
    return { day: day, k: w[0], n: w[1], art: w[3], tip: w[4], lo: lo, hi: hi, rain: rain };
  };
  // 今天＋之後 n 天（之後的是預報）
  R.forecast = function (day, n, todayK) { var out = []; for (var i = 0; i <= n; i++) out.push(R.wxDay(day + i, i ? null : todayK)); return out; };
  // 現在大概幾度：下午兩點最熱、清晨最冷
  R.tempNow = function (w, min) { var h = (min || 0) / 60, f = Math.max(0, 1 - Math.abs(h - 14) / 9); return Math.round(w.lo + (w.hi - w.lo) * f); };

  // ================= 規則：計算機 =================
  R.calc0 = function () { return { d: '0', a: null, op: '', nw: true, e: '' }; };
  function calcFmt(v) {
    if (!isFinite(v)) return null;
    var r = parseFloat(v.toPrecision(12)), s = String(r);
    if (s.length > 14) s = r.toExponential(6).replace(/\.?0+e/, 'e');
    return s;
  }
  function calcDo(a, op, b) { return op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : op === '÷' ? (b === 0 ? NaN : a / b) : b; }
  R.calcKey = function (st0, k) {
    var st = { d: st0.d, a: st0.a, op: st0.op, nw: st0.nw, e: '' };
    if (st0.e) st = R.calc0();
    var cur = parseFloat(st.d) || 0, out;
    if (/^[0-9]$/.test(k)) {
      if (st.nw) { st.d = k; st.nw = false; }
      else if (st.d === '0') st.d = k;
      else if (st.d === '-0') st.d = '-' + k;
      else if (st.d.replace(/[-.]/g, '').length < 12) st.d += k;
    } else if (k === '.') {
      if (st.nw) { st.d = '0.'; st.nw = false; } else if (st.d.indexOf('.') < 0) st.d += '.';
    } else if (k === '+' || k === '−' || k === '×' || k === '÷') {
      if (st.a != null && st.op && !st.nw) {
        out = calcFmt(calcDo(st.a, st.op, cur));
        if (out == null) { st = R.calc0(); st.d = '錯誤'; st.e = '不能除以 0'; return st; }
        st.d = out; st.a = parseFloat(out);
      } else st.a = cur;
      st.op = k; st.nw = true;
    } else if (k === '=') {
      if (st.op && st.a != null) {
        out = calcFmt(calcDo(st.a, st.op, cur));
        if (out == null) { st = R.calc0(); st.d = '錯誤'; st.e = '不能除以 0'; return st; }
        st.d = out; st.a = null; st.op = ''; st.nw = true;
      }
    } else if (k === 'C') st = R.calc0();
    else if (k === '±') { if (st.d !== '0') st.d = st.d.charAt(0) === '-' ? st.d.slice(1) : '-' + st.d; }
    else if (k === '%') { out = calcFmt(cur / 100); st.d = out == null ? '0' : out; st.nw = true; }
    else if (k === '⌫') { if (!st.nw) { st.d = st.d.slice(0, -1); if (!st.d || st.d === '-') { st.d = '0'; st.nw = true; } } }
    return st;
  };

  // ================= 存檔 =================
  function store() { return W.store('phone', R.blank); }
  function X() { return R.norm(store().get()); }
  function save() { var ok = store().save(); if (!ok) toast('手機的資料沒有存成功'); return ok; }

  // ================= App 登記 =================
  var REG = {}, EXTRA = [];   // REG：系統登記的 App；EXTRA：保留清單外的 id（登記順序）
  var refreshQ = false;
  function app(def) {
    if (!isObj(def)) { problem('NeonPhone.app 要給一個物件'); return false; }
    var id = String(def.id == null ? '' : def.id);
    if (!APP_ID.test(id)) { problem('App 的 id 不對：' + id); return false; }
    if (id === 'food') { problem('NEON FOOD（外賣）這一輪固定是「開發中」，不接受登記'); return false; }
    if (LOCKED[id]) { problem('「' + T_BY[id].s + '」是手機內建的 App，不能換掉'); return false; }
    if (typeof def.open !== 'function') { problem('App 沒有 open 函式：' + id); return false; }
    var t = T_BY[id];
    REG[id] = { id: id, n: str(def.n, 20) || (t ? t.n : id), icon: str(def.icon, 8) || (t ? t.icon : '📱'), sub: str(def.sub, 40), open: def.open, badge: typeof def.badge === 'function' ? def.badge : null, order: typeof def.order === 'number' && isFinite(def.order) ? def.order : 50 };
    if (!t && EXTRA.indexOf(id) < 0) EXTRA.push(id);
    if (!refreshQ) { refreshQ = true; Promise.resolve().then(function () { refreshQ = false; refreshHome(); }); }
    return true;
  }
  function extraIds() { return EXTRA.slice().sort(function (a, b) { return REG[a].order - REG[b].order || EXTRA.indexOf(a) - EXTRA.indexOf(b); }); }

  // 內建的畫面與捷徑：ok() 回傳 '' 表示可以開，否則是原因
  function libOk(k) { return function () { var L = G.NeonLib; return L && L[k] && typeof L[k].open === 'function' ? '' : SOON; }; }
  function libOpen(k) { return function () { return G.NeonLib[k].open(); }; }
  var BI = {
    settings: { open: function () { return openSettings(); } },
    clock: { open: function () { return openClock(); } },
    notes: { open: function () { return openNotes(); } },
    calc: { open: function () { return openCalc(); } },
    map: { open: function () { return openMap(); } },
    weather: { open: function () { return openWeather(); } },
    transit: { ok: function () { var T = G.NeonTransit; return T && T.open && typeof T.open.nav === 'function' ? '' : SOON; }, open: function () { return openTransit(); } },
    bag: { ok: function () { var P = G.NeonPlace; return P && P.open && typeof P.open.bag === 'function' ? '' : SOON; }, open: function () { return G.NeonPlace.open.bag(); } },
    dex: { ok: libOk('coll'), open: libOpen('coll') },
    works: { ok: libOk('works'), open: libOpen('works') },
    life: { ok: libOk('life'), open: libOpen('life') },
    album: { ok: libOk('album'), open: libOpen('album') }
  };
  // 一個 App 現在怎麼開：{ id, ok, why, by: 'sys'|'phone'|'hook'|'', open, n, s, icon, sub, badge }
  function resolve(id) {
    var t = T_BY[id], r = REG[id], b = BI[id], out = { id: id, ok: false, why: SOON, by: '', open: null, n: t ? t.n : (r ? r.n : id), s: t ? t.s : (r ? r.n : id), icon: t ? t.icon : (r ? r.icon : '📱'), sub: '', badge: null };
    if (id === 'food') { out.why = SOON + '・外賣這一輪不做'; return out; }
    if (r && !LOCKED[id]) { out.ok = true; out.why = ''; out.by = 'sys'; out.open = r.open; out.icon = r.icon || out.icon; out.sub = r.sub; out.badge = r.badge; if (!t) { out.n = r.n; out.s = r.n; } return out; }
    if (b) { var why = b.ok ? b.ok() : ''; if (!why) { out.ok = true; out.why = ''; out.by = 'phone'; out.open = b.open; return out; } }
    if (t && t.hook && W.ui && W.ui.has(t.hook)) { out.ok = true; out.why = ''; out.by = 'hook'; out.open = function () { if (!W.ui.open(t.hook, { src: 'phone', arg: { app: id } })) throw new Error('打不開'); return true; }; return out; }
    return out;
  }
  function badgeOf(a, x) {
    var n = R.unread(x, a.id), b = 0;
    if (a.ok && typeof a.badge === 'function') { try { b = Math.floor(Number(a.badge())) || 0; } catch (e) { b = 0; } }
    return Math.max(0, n, b);
  }
  function apps() {
    var s = snapNow(), x = s ? X() : null, pages = R.pages(extraIds()), out = [];
    pages.forEach(function (pg, pi) { pg.forEach(function (id) { var a = resolve(id); out.push({ id: id, n: a.n, s: a.s, icon: a.icon, by: T_BY[id] ? T_BY[id].by : 'sys', ok: a.ok, why: a.why, reg: !!REG[id], via: a.by, page: pi + 1, dock: false, badge: x && a.ok ? badgeOf(a, x) : 0 }); }); });
    DOCK.forEach(function (id) { var a = resolve(id); out.push({ id: id, n: a.n, s: a.s, icon: a.icon, by: T_BY[id].by, ok: a.ok, why: a.why, reg: !!REG[id], via: a.by, page: 0, dock: true, badge: x && a.ok ? badgeOf(a, x) : 0 }); });
    return out;
  }

  // ================= 通知 =================
  function notify(o) {
    var s = snapNow(); if (!s) return false;
    var x = X(), r = R.notify(x, o, W.T(s));
    if (!r.ok) return false;
    save();
    if (x.set.ban) banner(r.item);
    refreshHome();
    return true;
  }
  function appLabel(id) { var t = T_BY[id]; return t ? t.s : REG[id] ? REG[id].n : id === 'phone' ? '手機' : id; }
  function appIcon(id) { var r = REG[id], t = T_BY[id]; return r && r.icon ? r.icon : t ? t.icon : '📱'; }
  function whenText(t, s) {
    var d = Math.floor(t / 1440), m = t - d * 1440;
    if (d === s.day) return '今天 ' + W.hm(m);
    if (d === s.day - 1) return '昨天 ' + W.hm(m);
    var c = W.cal(d); return c.m + '/' + c.d + ' ' + W.hm(m);
  }

  // ================= 聲音（WebAudio 合成） =================
  var ACX = null;
  function chime(kind) {
    try {
      var AC = G.AudioContext || G.webkitAudioContext; if (!AC) return false;
      if (!ACX) ACX = new AC();
      if (ACX.state === 'suspended' && ACX.resume) ACX.resume();
      var t0 = ACX.currentTime + 0.02, notes = kind === 'alarm' ? [[988, 0], [784, 0.16], [988, 0.32], [784, 0.48]] : [[880, 0], [1318.5, 0.14]];
      notes.forEach(function (n) {
        var o = ACX.createOscillator(), g = ACX.createGain(), t = t0 + n[1];
        o.type = 'sine'; o.frequency.setValueAtTime(n[0], t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        o.connect(g); g.connect(ACX.destination); o.start(t); o.stop(t + 0.36);
      });
      return true;
    } catch (e) { return false; }
  }
  function soundOn() { var s = snapNow(); if (!s) return true; try { return X().set.snd !== false; } catch (e) { return true; } }

  // ================= 鬧鐘檢查 =================
  function checkAlarms(s) {
    if (!s || s.scr !== 'city') return 0;
    var x = X(), T = W.T(s), fired = R.due(x, T);
    if (!fired.length) return 0;
    save();
    fired.forEach(function (a) {
      var late = T - a.at, text = '⏰ ' + W.hm(a.hm) + ' 的鬧鐘響了' + (a.n ? '：' + a.n : '') + (late > 15 ? '（現在 ' + W.hm(s.min) + '）' : '');
      notify({ app: 'clock', text: text, key: 'al:' + a.id + ':' + a.at });
    });
    if (soundOn()) chime('alarm');
    return fired.length;
  }

  // ================= 畫面：樣式 =================
  var CSS = [
    '.nph{--k:1;--fg:#F2F4FF;--sub:#A9B3D8;--card:rgba(255,255,255,.05);--line:rgba(190,200,255,.14);--acc:#8FF6FF}',
    '.nph.fs-s{--k:.92}.nph.fs-l{--k:1.14}',
    '.nph.t-dark{background:#111319;--fg:#ECEEF4;--sub:#9097A6;--card:rgba(255,255,255,.06);--line:rgba(255,255,255,.1);--acc:#6AB4FF}',
    '.nph.t-light{background:#F3F4F9;color:#1B1E2B;--fg:#1B1E2B;--sub:#5D6478;--card:#FFFFFF;--line:rgba(20,30,70,.12);--acc:#2F64E8;box-shadow:inset 0 0 0 1px rgba(20,30,70,.08),0 -18px 50px rgba(0,0,0,.35)}',
    '.nph .nui-bd{font-size:calc(14px*var(--k))}',
    '.nph .nui-p{font-size:calc(14.5px*var(--k));line-height:1.65}.nph .nui-note{font-size:calc(12px*var(--k))}',
    '.nph .nui-row .rt b{font-size:calc(15px*var(--k))}.nph .nui-row .rt span{font-size:calc(12px*var(--k))}',
    '.nph.t-dark .nui-row{background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}',
    '.nph.t-dark .nui-b.pri{background:linear-gradient(110deg,#3C7BFF,#36C2FF);box-shadow:0 8px 22px -10px rgba(60,123,255,.8)}',
    '.nph.t-dark .nui-chip[aria-pressed="true"]{background:#3C7BFF;box-shadow:none}.nph.t-dark .nui-k{color:#8DB8FF}',
    '.nph.t-light .nui-h{color:#1B1E2B}.nph.t-light .nui-s,.nph.t-light .nui-note{color:#5D6478}.nph.t-light .nui-k{color:#2F64E8}.nph.t-light .nui-p{color:#2A2F42}',
    '.nph.t-light .nui-x{background:rgba(20,30,70,.06);color:#2A2F42;box-shadow:inset 0 0 0 1px rgba(20,30,70,.12)}',
    '.nph.t-light .nui-row{background:#FFFFFF;color:#1B1E2B;box-shadow:inset 0 0 0 1px rgba(20,30,70,.1),0 1px 2px rgba(20,30,70,.06)}.nph.t-light .nui-row .rt span{color:#5D6478}.nph.t-light .nui-row .rr{color:#5D6478}',
    '.nph.t-light .nui-b{background:#FFFFFF;color:#1B1E2B;box-shadow:inset 0 0 0 1px rgba(20,30,70,.14)}.nph.t-light .nui-b .w{color:#5D6478}',
    '.nph.t-light .nui-b.pri{color:#fff;background:linear-gradient(110deg,#2F64E8,#2FA8F0);box-shadow:0 8px 22px -12px rgba(47,100,232,.9)}',
    '.nph.t-light .nui-chip{background:rgba(20,30,70,.06);color:#39405A;box-shadow:inset 0 0 0 1px rgba(20,30,70,.1)}.nph.t-light .nui-chip[aria-pressed="true"]{background:#2F64E8;color:#fff;box-shadow:none}',
    '.nph.t-light .nui-card{background:#fff;box-shadow:inset 0 0 0 1px rgba(20,30,70,.1)}.nph.t-light .nui-kv dt{color:#5D6478}.nph.t-light .nui-kv dd{color:#1B1E2B}.nph.t-light .nui-bar{background:rgba(20,30,70,.1)}',
    // 桌面
    '.nph.nph-home{background-size:cover;color:#fff}.nph.nph-home.ink-d{color:#14202A}',
    '.nph.nph-home .nui-hd,.nph.nph-home .nui-bd{position:relative;z-index:1}',
    '.nph.nph-home.t-dark:before{content:"";position:absolute;inset:0;border-radius:inherit;background:rgba(0,0,0,.34);pointer-events:none}',
    '.nph.nph-home.t-light:before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,0) 40%);pointer-events:none}',
    '.nph.nph-home .nui-hd{padding:8px 12px 0;align-items:center}.nph.nph-home .nui-k{color:inherit;opacity:.75}',
    '.nph.nph-home .nui-x{background:rgba(255,255,255,.16);color:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '.nph.nph-home.ink-d .nui-x{background:rgba(255,255,255,.5);box-shadow:inset 0 0 0 1px rgba(20,40,60,.14)}',
    '.nph.nph-home .nui-bd{padding:0 14px 14px;overflow-x:hidden}',
    '.nph-wp-dyn{background-size:160% 160%!important;animation:nphWp 24s ease-in-out infinite alternate}',
    '@keyframes nphWp{from{background-position:0% 0%}to{background-position:100% 100%}}',
    '.nph-sb{display:flex;align-items:center;gap:8px;height:24px;font-size:12px;font-weight:700;letter-spacing:.02em;font-variant-numeric:tabular-nums;padding:0 4px}',
    '.nph-sb .sp{flex:1}.nph-sb .bat{display:inline-flex;align-items:center;gap:4px}',
    '.nph-bat{display:inline-block;position:relative;width:24px;height:12px;border-radius:3px;box-shadow:inset 0 0 0 1.5px currentColor;opacity:.92}',
    '.nph-bat:after{content:"";position:absolute;right:-3px;top:4px;width:2px;height:4px;border-radius:0 1px 1px 0;background:currentColor}',
    '.nph-bat i{position:absolute;left:2px;top:2px;bottom:2px;border-radius:1.5px;background:currentColor}.nph-bat.low i{background:#FF5A5A}',
    '.nph-lock{display:flex;align-items:flex-start;gap:10px;padding:10px 4px 6px}',
    '.nph-lock .lt{flex:1;min-width:0}',
    '.nph-lock .tm{font-size:54px;line-height:58px;font-weight:300;letter-spacing:-.02em;font-variant-numeric:tabular-nums;text-shadow:0 2px 18px rgba(0,0,0,.25)}',
    '.nph-home.ink-d .nph-lock .tm{text-shadow:none}',
    '.nph-lock .dt{font-size:14px;font-weight:700;margin-top:2px}.nph-lock .lo{font-size:12.5px;opacity:.8;margin-top:3px;line-height:18px}',
    '.nph-bell{position:relative;flex:none;width:48px;height:48px;border-radius:24px;border:0;cursor:pointer;font-size:20px;color:inherit;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.24);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);margin-top:8px}',
    '.nph-home.ink-d .nph-bell{background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 1px rgba(20,40,60,.12)}',
    '.nph-bell b{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#FF3B5C;color:#fff;font-size:11.5px;line-height:20px;font-weight:800;box-shadow:0 0 0 2px rgba(0,0,0,.18)}',
    '.nph-pages{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;margin:6px -14px 0;scroll-behavior:smooth}',
    '.nph-pages::-webkit-scrollbar{display:none}',
    '.nph-page{flex:0 0 100%;box-sizing:border-box;padding:4px 14px;scroll-snap-align:start;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:84px;gap:2px 4px;align-content:start}',
    '.nph-ic{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:5px;min-height:84px;padding:4px 0 0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.nph-ic .g{position:relative;display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:15px;font-size:29px;line-height:1;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 6px rgba(0,0,0,.16),0 6px 14px -6px rgba(0,0,0,.55);transition:transform .16s}',
    '.nph-ic .g:before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,0) 48%);pointer-events:none}',
    '.nph-ic:not([disabled]):active .g{transform:scale(.9)}',
    '.nph-ic .l{max-width:82px;font-size:11.5px;line-height:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px rgba(0,0,0,.45)}',
    '.nph-home.ink-d .nph-ic .l{text-shadow:none}',
    '.nph-ic .bd{position:absolute;top:-5px;right:-6px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;background:#FF3B5C;color:#fff;font-size:11.5px;line-height:20px;font-weight:800;text-align:center;box-shadow:0 0 0 2px rgba(0,0,0,.15)}',
    '.nph-ic[disabled]{cursor:default}.nph-ic[disabled] .g{filter:grayscale(1) brightness(.85);opacity:.5}.nph-ic[disabled] .l{opacity:.6}',
    '.nph-ic .sn{position:absolute;left:50%;bottom:-3px;transform:translateX(-50%);padding:1px 6px;border-radius:7px;font-size:9.5px;line-height:13px;font-weight:700;white-space:nowrap;color:#fff;background:rgba(20,20,40,.82);box-shadow:0 0 0 1px rgba(255,255,255,.2)}',
    '.nph-dots{display:flex;justify-content:center;gap:0;margin:0 0 2px}',
    '.nph-dot{display:flex;align-items:center;justify-content:center;width:30px;height:44px;border:0;background:none;padding:0;cursor:pointer}',
    '.nph-dot i{display:block;width:7px;height:7px;border-radius:4px;background:currentColor;opacity:.38;transition:width .25s,opacity .25s}',
    '.nph-dot[aria-current="true"] i{width:18px;opacity:.95}',
    '.nph-dock{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:10px 6px 8px;border-radius:28px;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)}',
    '.nph-home.ink-d .nph-dock,.nph.nph-home.t-light .nph-dock{background:rgba(255,255,255,.5);box-shadow:inset 0 0 0 1px rgba(20,40,60,.1)}',
    '.nph.nph-home.t-dark .nph-dock{background:rgba(10,10,16,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}',
    '.nph.nph-home.t-light .nph-bell{background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 1px rgba(20,40,60,.12)}',
    '.nph-dock .nph-ic{min-height:60px;padding:0}',
    // 內建 App
    '.nph-big{font-size:calc(56px*var(--k));line-height:1.1;font-weight:300;letter-spacing:-.02em;font-variant-numeric:tabular-nums;text-align:center;margin:8px 0 0}',
    '.nph-cap{text-align:center;color:var(--sub);font-size:calc(13px*var(--k));margin:2px 0 10px}',
    '.nph-h3{font-size:calc(12px*var(--k));font-weight:800;letter-spacing:.14em;color:var(--sub);margin:18px 4px 8px}',
    '.nph-list{display:flex;flex-direction:column;gap:8px}',
    '.nph-box{border-radius:18px;padding:12px 14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line)}',
    '.nph-line{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line);font-size:calc(14px*var(--k))}',
    '.nph-line .x{flex:1;min-width:0}.nph-line .x b{display:block;font-weight:700}.nph-line .x span{display:block;font-size:calc(12px*var(--k));color:var(--sub);margin-top:2px}.nph-line .r{flex:none;color:var(--sub);font-size:calc(12.5px*var(--k))}',
    '.nph-line .e{flex:none;font-size:22px;width:28px;text-align:center}',
    '.nph-row2{display:flex;gap:8px;margin-top:10px}.nph-row2>*{flex:1}',
    '.nph-in{box-sizing:border-box;width:100%;min-height:46px;padding:10px 12px;border-radius:14px;border:0;font:inherit;font-size:16px;color:var(--fg);background:var(--card);box-shadow:inset 0 0 0 1px var(--line);outline:none}',
    '.nph-in:focus{box-shadow:inset 0 0 0 2px var(--acc)}',
    'textarea.nph-in{min-height:170px;resize:vertical;line-height:1.6}',
    '.nph-cnt{text-align:right;font-size:12px;color:var(--sub);margin:4px 4px 0}',
    '.nph-walls{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}',
    '.nph-wall{display:flex;flex-direction:column;align-items:center;gap:6px;border:0;background:none;padding:0;color:inherit;font:inherit;font-size:12px;cursor:pointer}',
    '.nph-wall i{display:block;width:100%;height:92px;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}',
    '.nph-wall[aria-pressed="true"] i{box-shadow:0 0 0 3px var(--acc),inset 0 0 0 1px rgba(255,255,255,.3)}',
    '.nph-calc .disp{font-size:calc(46px*var(--k));line-height:1.15;font-weight:300;text-align:right;padding:16px 8px 4px;font-variant-numeric:tabular-nums;word-break:break-all;min-height:62px}',
    '.nph-calc .opx{text-align:right;color:var(--sub);font-size:13px;min-height:18px;padding:0 8px 8px}',
    '.nph-keys{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}',
    '.nph-key{height:60px;border:0;border-radius:30px;font:inherit;font-size:22px;font-weight:600;color:var(--fg);background:var(--card);box-shadow:inset 0 0 0 1px var(--line);cursor:pointer}',
    '.nph-key.op{background:#FF9F2E;color:#fff;box-shadow:none}.nph-key.fn{opacity:.85}.nph-key:active{filter:brightness(1.25)}',
    '.nph-wx{display:flex;align-items:center;gap:14px}.nph-wx .a{font-size:58px;line-height:1}.nph-wx .t{font-size:calc(44px*var(--k));font-weight:300;line-height:1}',
    '.nph-ban{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);transform:translateX(-50%);z-index:8990;display:flex;align-items:center;gap:10px;width:calc(100% - 20px);max-width:420px;min-height:58px;padding:9px 14px;border:0;border-radius:20px;text-align:left;font-family:"Noto Sans TC",system-ui,sans-serif;color:#F2F4FF;background:rgba(22,18,48,.92);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2),0 14px 34px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);cursor:pointer;animation:nphBan .32s cubic-bezier(.2,.8,.2,1)}',
    '.nph-ban .e{flex:none;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:20px}',
    '.nph-ban .x{flex:1;min-width:0}.nph-ban .x b{display:block;font-size:12px;color:#A9B3D8;font-weight:700}.nph-ban .x span{display:block;font-size:14px;line-height:19px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
    '@keyframes nphBan{from{transform:translate(-50%,-30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}',
    '@media (prefers-reduced-motion:reduce){.nph-wp-dyn,.nph-ban{animation:none}.nph-pages{scroll-behavior:auto}.nph-dot i,.nph-ic .g{transition:none}}'
  ].join('\n');
  function css() {
    if (!hasDoc() || document.getElementById('nph-css')) return;
    var s = document.createElement('style'); s.id = 'nph-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  function grad(id) { var t = T_BY[id]; return t ? 'linear-gradient(145deg,' + t.c1 + ',' + t.c2 + ')' : 'linear-gradient(145deg,#7C86A8,#3E4661)'; }
  function theme(el, set, home) {
    var cls = el.className.split(/\s+/).filter(function (c) { return c && !/^(t-|fs-|ink-|nph)/.test(c); });
    cls.push('nph', 't-' + set.th, 'fs-' + set.fs);
    if (home) { var w = WBY[set.wp] || WALLS[0]; cls.push('nph-home', 'ink-' + w[3]); if (set.dyn) cls.push('nph-wp-dyn'); el.style.background = w[2]; }
    el.className = cls.join(' ');
  }
  function el(tag, a, kids) { return N().el(tag, a, kids); }
  function h3(t) { return el('div', { class: 'nph-h3', text: t }); }
  function line(icon, title, sub, right, attrs) {
    var a = { class: 'nph-line' }; Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    return el('div', a, [icon ? el('span', { class: 'e', text: icon, 'aria-hidden': 'true' }) : null, el('div', { class: 'x' }, [el('b', { text: title }), sub ? el('span', { text: sub }) : null]), right != null ? el('span', { class: 'r', text: String(right) }) : null]);
  }

  // ================= 畫面：桌面 =================
  var HOME = { h: null, page: 0 };
  var MINE = [];   // 手機自己開的 App 畫面
  function homeOpen() { return !!(HOME.h && !HOME.h.closed); }
  function statusBar(s) {
    var c = W.cal(s), w = R.wxDay(s.day, s.wx), en = Math.max(0, Math.min(100, Math.round(s.en || 0)));
    var bat = el('span', { class: 'nph-bat' + (en < 20 ? ' low' : ''), 'aria-hidden': 'true' }, [el('i', { style: { width: Math.max(2, Math.round(en / 100 * 18)) + 'px' } })]);
    return el('div', { class: 'nph-sb', 'data-k': 'status' }, [
      el('span', { text: s.hhmm || W.hm(s.min) }),
      el('span', { text: c.m + '/' + c.d + ' ' + c.wdName.replace('星期', '週') }),
      el('span', { class: 'sp' }),
      el('span', { text: w.art + ' ' + R.tempNow(w, s.min) + '°' }),
      el('span', { class: 'bat', title: '電量＝精力 ' + en + '%', 'aria-label': '電量（精力）' + en + '%' }, [el('span', { text: en + '%' }), bat])
    ]);
  }
  function todayPlans(s) {
    var NW = G.NeonNews;
    try { if (NW && NW.cal && typeof NW.cal.list === 'function') { var L = NW.cal.list(s.day) || []; return L.filter(function (e) { return !e.done; }).length; } } catch (e) {}
    return -1;
  }
  function lockHead(s, x) {
    var c = W.cal(s), w = R.wxDay(s.day, s.wx), n = R.unread(x), plans = todayPlans(s);
    var where = s.virt ? '靈網' : (s.distName || '') + (s.locName ? ' · ' + s.locName : '');
    var bell = el('button', { class: 'nph-bell', type: 'button', 'data-k': 'bell', 'aria-label': '通知中心' + (n ? '，' + n + ' 則未讀' : '') }, ['🔔', n ? el('b', { text: n > 99 ? '99+' : String(n) }) : null]);
    bell.addEventListener('click', function () { openCenter(); });
    return el('div', { class: 'nph-lock' }, [
      el('div', { class: 'lt' }, [
        el('div', { class: 'tm', text: s.hhmm || W.hm(s.min) }),
        el('div', { class: 'dt', text: c.m + '月' + c.d + '日 ' + c.wdName }),
        el('div', { class: 'lo', text: '新霓市 · ' + where }),
        el('div', { class: 'lo', text: R.tempNow(w, s.min) + '° ' + (s.wxName || w.n) + (plans > 0 ? ' · 今日有 ' + plans + ' 項行程安排' : plans === 0 ? ' · 今天沒有排行程' : '') })
      ]),
      bell
    ]);
  }
  function iconBtn(id, x, dock) {
    var a = resolve(id), bd = a.ok ? badgeOf(a, x) : 0;
    var b = el('button', { class: 'nph-ic', type: 'button', 'data-app': id, title: a.ok ? (a.sub ? a.n + '：' + a.sub : a.n) : a.n + '・' + SOON, 'aria-label': a.s + (a.ok ? '' : '（' + SOON + '）') + (bd ? '，' + bd + ' 則' : '') }, [
      el('span', { class: 'g', style: { background: grad(id) }, 'aria-hidden': 'true' }, [a.icon, bd ? el('span', { class: 'bd', text: bd > 99 ? '99+' : String(bd) }) : null, a.ok ? null : el('span', { class: 'sn', text: SOON })]),
      dock ? null : el('span', { class: 'l', text: a.s })
    ]);
    if (!a.ok) b.disabled = true;
    else b.addEventListener('click', function () { launch(id); });
    return b;
  }
  function openHome() {
    var U = N(); if (!U) return null;
    css();
    var h = U.open({ kick: 'NEON OS', title: '', closeLabel: '關閉手機', onClose: function () { if (HOME.h === h) HOME.h = null; } });
    try { h.el.setAttribute('aria-label', '手機'); h.el.setAttribute('data-k', 'phone-home'); } catch (e) {}
    HOME.h = h;
    renderHome();
    return h;
  }
  function renderHome() {
    var h = HOME.h, s = snapNow(); if (!h || h.closed || !s || !N()) return;
    var x = X(), b = h.body, pages = R.pages(extraIds()), cur = Math.min(HOME.page, pages.length - 1);
    h.clear(); theme(h.el, x.set, true);
    b.appendChild(statusBar(s));
    b.appendChild(lockHead(s, x));
    var wrap = el('div', { class: 'nph-pages', 'data-k': 'pages' }), dots = el('div', { class: 'nph-dots', role: 'tablist', 'aria-label': '桌面頁' });
    pages.forEach(function (pg, i) {
      wrap.appendChild(el('div', { class: 'nph-page', 'data-page': String(i + 1), role: 'group', 'aria-label': '第 ' + (i + 1) + ' 頁' }, pg.map(function (id) { return iconBtn(id, x, false); })));
      var d = el('button', { class: 'nph-dot', type: 'button', role: 'tab', 'aria-label': '第 ' + (i + 1) + ' 頁', 'aria-current': String(i === cur) }, [el('i')]);
      d.addEventListener('click', function () { goPage(wrap, dots, i, true); });
      dots.appendChild(d);
    });
    b.appendChild(wrap); b.appendChild(dots);
    b.appendChild(el('div', { class: 'nph-dock', 'data-k': 'dock' }, DOCK.map(function (id) { return iconBtn(id, x, true); })));
    var raf = 0;
    wrap.addEventListener('scroll', function () {
      if (raf) return;
      raf = setTimeout(function () { raf = 0; var w = wrap.clientWidth || 1, i = Math.round(wrap.scrollLeft / w); if (i !== HOME.page) { HOME.page = i; markDots(dots, i); } }, 80);
    });
    if (cur > 0) setTimeout(function () { goPage(wrap, dots, cur, false); }, 0);
  }
  function markDots(dots, i) { [].forEach.call(dots.children, function (d, j) { d.setAttribute('aria-current', String(i === j)); }); }
  function goPage(wrap, dots, i, smooth) {
    HOME.page = i; markDots(dots, i);
    var left = (wrap.clientWidth || 0) * i;
    try { if (smooth && !reduced() && wrap.scrollTo) wrap.scrollTo({ left: left, behavior: 'smooth' }); else wrap.scrollLeft = left; } catch (e) { wrap.scrollLeft = left; }
  }
  function refreshHome() { if (homeOpen()) try { renderHome(); } catch (e) { warn('桌面重畫出錯：', e); } }
  // 把疊在桌面上面的畫面一層一層關掉（跟玩家按右上角一樣）
  function closeAbove() {
    var h = HOME.h; if (!h || h.closed) return;
    var ov = h.el.parentNode, body = ov && ov.parentNode; if (!body) return;
    for (var guard = 0; guard < 20; guard++) {
      var kids = body.children ? [].slice.call(body.children) : [], i = kids.indexOf(ov), top = null;
      if (i < 0) return;
      for (var j = kids.length - 1; j > i; j--) if (kids[j].classList && kids[j].classList.contains('nui-ov')) { top = kids[j]; break; }
      if (!top) return;
      var x = top.querySelector('.nui-x'); if (x) x.click(); else top.remove();
    }
  }
  function launch(id) {
    var a = resolve(id), s = snapNow();
    if (!s) return false;
    if (!a.ok) { toast(a.s + '・' + SOON); return false; }
    var x = X(); if (R.readApp(x, id)) save();
    try {
      var r = a.open({ app: id, src: 'phone', snap: s });
      if (r === false) { toast(a.s + ' 現在打不開'); return false; }
    } catch (e) { warn('App 打不開：', id, e); toast(a.s + ' 現在打不開'); return false; }
    refreshHome();
    return true;
  }
  function open(appId) {
    var s = snapNow(), U = N(); if (!s || !U) return false;
    if (homeOpen()) { closeAbove(); renderHome(); } else openHome();
    if (appId != null && appId !== '') return launch(String(appId));
    return true;
  }
  function close() {
    if (homeOpen()) { closeAbove(); HOME.h.close('phone'); }
    MINE.slice().forEach(function (h) { if (!h.closed) h.close('phone'); });
    MINE.length = 0;
    return true;
  }

  // 手機自己的 App 畫面（套主題、關掉就回桌面）
  function sheet(id, title, sub, onBack) {
    var U = N(), x = X(), t = T_BY[id];
    css();
    var h = U.open({ kick: 'NEON OS · ' + (t ? t.n : '手機'), title: title, sub: sub || '', back: true, closeLabel: '返回', onClose: function () { var i = MINE.indexOf(h); if (i >= 0) MINE.splice(i, 1); if (onBack) try { onBack(); } catch (e) { warn(e); } refreshHome(); } });
    theme(h.el, x.set, false);
    try { h.el.setAttribute('data-k', 'app-' + id); } catch (e) {}
    MINE.push(h);
    return h;
  }

  // ================= 通知中心 =================
  function openCenter() {
    if (!snapNow()) return null;
    var h = sheet('phone', '通知中心', '');
    try { h.el.setAttribute('data-k', 'center'); } catch (e) {}
    function draw() {
      var s = snapNow(), x = X(), U = N(); if (!s) return;
      h.clear(); h.setTitle('通知中心', x.nf.length ? x.nf.length + ' 則・' + R.unread(x) + ' 則未讀' : '沒有通知');
      if (!x.nf.length) { h.body.appendChild(U.p('目前沒有新的通知。帳單、包裹、鬧鐘、行程提醒都會出現在這裡。')); return; }
      h.body.appendChild(el('div', { class: 'nph-row2' }, [
        U.btn('全部標為已讀', function () { R.readAll(X()); save(); draw(); }, { dis: !R.unread(x), why: '都讀過了' }),
        U.btn('全部清除', function () { R.clearAll(X()); save(); draw(); })
      ]));
      var list = el('div', { class: 'nph-list', style: { marginTop: '12px' } });
      x.nf.forEach(function (f) {
        var a = resolve(f.app);
        list.appendChild(U.row({ icon: appIcon(f.app), title: appLabel(f.app) + '・' + whenText(f.t, s), sub: f.text, right: f.rd ? (a.ok ? '›' : '') : '●', run: function () {
          var y = X(), n = null; y.nf.forEach(function (g) { if (g.id === f.id) n = g; }); if (n && !n.rd) { n.rd = 1; save(); }
          if (a.ok) { h.close('open'); launch(f.app); } else draw();
        } }));
      });
      h.body.appendChild(list);
      h.body.appendChild(U.note('最多保留最近 ' + NF_MAX + ' 則；可以在「設定 › 通知」關掉某個 App 的通知。'));
    }
    draw();
    return h;
  }

  // 城市裡的橫幅（沒有任何 NeonUI 畫面開著時才出現）
  var banT = 0;
  function banner(it) {
    var U = N(); if (!hasDoc() || !U || U.isOpen() || !it) return false;
    css();
    var old = document.getElementById('nph-ban'); if (old) old.remove();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'nph-ban'; b.className = 'nph-ban'; b.setAttribute('data-app', it.app);
    var e = document.createElement('span'); e.className = 'e'; e.style.background = grad(it.app); e.textContent = appIcon(it.app); e.setAttribute('aria-hidden', 'true');
    var x = document.createElement('span'); x.className = 'x';
    var t1 = document.createElement('b'), t2 = document.createElement('span'); t1.textContent = appLabel(it.app) + '・現在'; t2.textContent = it.text;
    x.appendChild(t1); x.appendChild(t2); b.appendChild(e); b.appendChild(x);
    b.addEventListener('click', function () { b.remove(); var a = resolve(it.app); if (a.ok) open(it.app); else { open(); openCenter(); } });
    document.body.appendChild(b);
    clearTimeout(banT); banT = setTimeout(function () { if (b.parentNode) b.remove(); }, 5200);
    return true;
  }

  // ================= 設定 =================
  function setAndSave(k, v) { var x = X(), r = R.setOpt(x, k, v); if (!r.ok) { toast(r.err); return false; } save(); return true; }
  function openSettings() {
    var h = sheet('settings', '設定', '外觀、聲音、通知、關於手機');
    function draw() {
      var x = X(), U = N(), set = x.set, b = h.body, top = b.scrollTop;
      h.clear(); theme(h.el, set, false);
      b.appendChild(h3('主題'));
      b.appendChild(U.chips(THEMES, set.th, function (v) { if (setAndSave('th', v)) { draw(); refreshHome(); } }));
      b.appendChild(h3('桌布'));
      var walls = el('div', { class: 'nph-walls' });
      WALLS.forEach(function (w) {
        var wb = el('button', { class: 'nph-wall', type: 'button', 'data-wall': w[0], 'aria-pressed': String(set.wp === w[0]) }, [el('i', { style: { background: w[2] }, 'aria-hidden': 'true' }), w[1]]);
        wb.addEventListener('click', function () { if (setAndSave('wp', w[0])) { draw(); refreshHome(); } });
        walls.appendChild(wb);
      });
      b.appendChild(walls);
      b.appendChild(el('div', { class: 'nph-list', style: { marginTop: '10px' } }, [
        U.row({ icon: '🌊', title: '動態桌布', sub: '桌布的光會慢慢流動（裝置設定減少動態時不會動）', right: set.dyn ? '開' : '關', run: function () { if (setAndSave('dyn', !X().set.dyn)) { draw(); refreshHome(); } } })
      ]));
      b.appendChild(h3('字級'));
      b.appendChild(U.chips(SIZES, set.fs, function (v) { if (setAndSave('fs', v)) { draw(); refreshHome(); } }));
      b.appendChild(h3('聲音'));
      b.appendChild(el('div', { class: 'nph-list' }, [
        U.row({ icon: set.snd ? '🔔' : '🔕', title: '聲音', sub: '手機提示音、鬧鐘，也包含小遊戲的音效', right: set.snd ? '開' : '關', run: function () { if (setAndSave('snd', !X().set.snd)) draw(); } })
      ]));
      b.appendChild(el('div', { class: 'nph-row2' }, [U.btn('▶ 播放測試音', function () { if (!chime('test')) toast('這台裝置現在放不出聲音'); }, { once: false, dis: !set.snd, why: '聲音已關閉' })]));
      b.appendChild(h3('通知'));
      var muted = Object.keys(set.off).length;
      b.appendChild(el('div', { class: 'nph-list' }, [
        U.row({ icon: '📣', title: '城市裡的橫幅', sub: '沒開任何畫面時，新通知會在畫面上方出現幾秒', right: set.ban ? '開' : '關', run: function () { if (setAndSave('ban', !X().set.ban)) draw(); } }),
        U.row({ icon: '🔕', title: '各個 App 的通知', sub: muted ? '關掉了 ' + muted + ' 個 App' : '全部都開著', run: function () { openMutes(function () { draw(); }); } })
      ]));
      b.appendChild(h3('關於'));
      b.appendChild(el('div', { class: 'nph-list' }, [U.row({ icon: 'ℹ️', title: '關於手機', sub: '版本、App 數量、存檔使用量', run: function () { openAbout(); } })]));
      b.scrollTop = top;
    }
    draw();
    return h;
  }
  function openMutes(back) {
    var h = sheet('settings', '各個 App 的通知', '關掉的 App 不會再送通知，已經收到的不受影響', back);
    function draw() {
      var x = X(), U = N(), list = el('div', { class: 'nph-list' }), top = h.body.scrollTop;
      h.clear();
      var ids = TABLE.map(function (r) { return r[0]; }).filter(function (id) { return id !== 'food'; }).concat(extraIds());
      ids.forEach(function (id) {
        var a = resolve(id), off = !!x.set.off[id];
        list.appendChild(U.row({ icon: a.icon, title: a.s, sub: a.ok ? a.n : a.n + '・' + SOON, right: off ? '關' : '開', run: function () { var y = X(); R.mute(y, id, !y.set.off[id]); save(); draw(); } }));
      });
      h.body.appendChild(list); h.body.scrollTop = top;
    }
    draw();
    return h;
  }
  // 存檔使用量：照實際存檔裡每一份資料的 JSON 長度
  var KNOWN_STORES = ['world', 'w.core', 'w.alley', 'w.port', 'w.academy', 'w.green', 'w.sea', 'w.any', 'phone', 'lib.coll', 'lib.coll1', 'lib.coll2', 'lib.coll3', 'lib.coll4', 'lib.coll5', 'lib.life', 'lib.album', 'lib.stat', 'money', 'money.stk', 'money.wal', 'news', 'news.cal', 'news.fest', 'mall', 'start', 'npc'];
  R.storeIds = function () {
    var ids = KNOWN_STORES.slice(), L = G.NeonLib;
    if (L && L.KINDS) Object.keys(L.KINDS).forEach(function (k) { ids.push('lib.w.' + k, 'lib.w.' + k + '.b'); });
    try { var raw = G.localStorage && G.localStorage.getItem('warmth.neon.save'), sv = raw ? JSON.parse(raw) : null; if (sv && isObj(sv.ext)) Object.keys(sv.ext).forEach(function (k) { if (ids.indexOf(k) < 0) ids.push(k); }); } catch (e) {}
    return ids;
  };
  R.storeSizes = function () {
    var out = [], H = W.H; if (!H) return out;
    R.storeIds().forEach(function (id) { var v = null; try { v = H.ext(id); } catch (e) { v = null; } if (v == null) return; var n = 0; try { n = JSON.stringify(v).length; } catch (e2) { n = 0; } out.push({ id: id, n: n }); });
    return out.sort(function (a, b) { return b.n - a.n || (a.id < b.id ? -1 : 1); });
  };
  function openAbout() {
    var s = snapNow(); if (!s) return null;
    var h = sheet('settings', '關於手機', 'NEON OS 1.0'), U = N(), x = X(), list = apps().filter(function (a) { return a.id !== 'phone'; });
    var okN = list.filter(function (a) { return a.ok; }).length, sizes = R.storeSizes(), total = 0;
    sizes.forEach(function (z) { total += z.n; });
    h.body.appendChild(U.kv([['系統', 'NEON OS 1.0'], ['使用者', (s.me && s.me.name) || '市民'], ['App', okN + ' 個可以用・' + (list.length - okN) + ' 個' + SOON], ['通知', x.nf.length + ' 則（最多 ' + NF_MAX + '）'], ['備忘錄', x.notes.length + ' / ' + NOTE_MAX + ' 則'], ['鬧鐘', x.al.length + ' / ' + AL_MAX + ' 個']]));
    h.body.appendChild(h3('存檔使用量'));
    h.body.appendChild(U.note('下面是這段人生的存檔裡，每一份資料實際用掉的字元數（JSON 長度）。每一份的上限是 ' + (W.MAXLEN || 58000).toLocaleString('en-US') + ' 字元；合計 ' + total.toLocaleString('en-US') + ' 字元。'));
    var box = el('div', { class: 'nph-list', 'data-k': 'stores' });
    if (!sizes.length) box.appendChild(U.p('還沒有任何系統存資料。'));
    sizes.forEach(function (z) {
      var pct = Math.min(100, z.n / (W.MAXLEN || 58000) * 100);
      box.appendChild(el('div', { class: 'nph-box' }, [
        el('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '6px', fontSize: '13px' } }, [el('b', { text: z.id }), el('span', { text: z.n.toLocaleString('en-US') + ' 字元・' + (pct < 1 && z.n ? '<1' : Math.round(pct)) + '%' })]),
        U.bar(pct)
      ]));
    });
    h.body.appendChild(box);
    return h;
  }

  // ================= 時鐘 =================
  function openClock() {
    var h = sheet('clock', '時鐘', '');
    function draw() {
      var s = snapNow(), U = N(), x = X(); if (!s) return;
      var c = W.cal(s), top = h.body.scrollTop;
      h.clear(); h.setTitle('時鐘', c.text);
      h.body.appendChild(el('div', { class: 'nph-big', 'data-k': 'now', text: s.hhmm || W.hm(s.min) }));
      h.body.appendChild(el('div', { class: 'nph-cap', text: '第 ' + s.day + ' 天・精力 ' + Math.round(s.en) + '・飽食 ' + Math.round(s.food) }));
      h.body.appendChild(h3('等一下'));
      h.body.appendChild(U.note('讓時間過去：精力和飽食會照常慢慢下降；不能等過午夜。'));
      var wl = el('div', { class: 'nph-list', 'data-k': 'waits' });
      R.waits(s).forEach(function (o) {
        var why = o.why; if (!why) { var c2 = W.can({ min: o.m }); if (!c2.ok) why = c2.err; }
        wl.appendChild(U.row({ icon: '⏳', title: '等 ' + minText(o.m), sub: '到 ' + W.hm(o.to), dis: !!why, why: why, once: true, run: function () {
          var r = W.apply({ min: o.m }, '等了 ' + minText(o.m), 'phone');
          if (!r.ok) { toast(r.err); draw(); return; }
          var s2 = snapNow();
          logLine('你滑著手機等了 ' + minText(o.m) + '，現在是 ' + (s2 ? s2.hhmm || W.hm(s2.min) : '') + '。');
          toast('過了 ' + minText(o.m));
          if (s2) checkAlarms(s2);
          draw();
        } }));
      });
      h.body.appendChild(wl);
      h.body.appendChild(h3('鬧鐘（' + x.al.length + ' / ' + AL_MAX + '）'));
      var al = el('div', { class: 'nph-list', 'data-k': 'alarms' });
      if (!x.al.length) al.appendChild(U.note('還沒有鬧鐘。遊戲時間走到（或走過）設定的時間，手機會送一則通知。'));
      x.al.forEach(function (a) {
        var nx = Math.floor(a.at / 1440), nt = a.on ? (nx === s.day ? '今天' : nx === s.day + 1 ? '明天' : '第 ' + nx + ' 天') + ' ' + W.hm(a.hm) + ' 響' : '關閉中';
        al.appendChild(el('div', { class: 'nph-box', 'data-alarm': String(a.id) }, [
          el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '10px' } }, [el('b', { style: { fontSize: 'calc(30px*var(--k))', fontWeight: '300', opacity: a.on ? '1' : '.5' }, text: W.hm(a.hm) }), el('span', { style: { color: 'var(--sub)', fontSize: '13px' }, text: (a.rep === 'once' ? '只響一次' : '每天') + (a.n ? '・' + a.n : '') })]),
          el('div', { style: { color: 'var(--sub)', fontSize: '12.5px', margin: '2px 0 0' }, text: nt }),
          el('div', { class: 'nph-row2' }, [
            U.btn(a.on ? '關掉' : '打開', function () { var y = X(), r = R.setAlarm(y, a.id, !a.on, W.T(snapNow())); if (!r.ok) toast(r.err); else save(); draw(); }),
            U.btn('刪除', function () { var y = X(), r = R.delAlarm(y, a.id); if (!r.ok) toast(r.err); else save(); draw(); })
          ])
        ]));
      });
      h.body.appendChild(al);
      if (x.al.length < AL_MAX) {
        var dflt = W.hm(Math.min(1439, Math.ceil((s.min + 60) / 5) * 5) % 1440);
        var tin = el('input', { class: 'nph-in', type: 'time', step: '300', value: dflt, 'aria-label': '鬧鐘時間', 'data-k': 'al-time' });
        var nin = el('input', { class: 'nph-in', type: 'text', maxlength: '12', placeholder: '名稱（可以不填，例如：上班）', 'aria-label': '鬧鐘名稱', 'data-k': 'al-name' });
        var rep = 'day';
        var form = el('div', { class: 'nph-box', style: { marginTop: '8px' } }, [
          el('div', { style: { display: 'flex', gap: '8px' } }, [el('div', { style: { flex: '0 0 130px' } }, [tin]), el('div', { style: { flex: '1' } }, [nin])]),
          U.chips([['day', '每天'], ['once', '只響一次']], rep, function (v) { rep = v; }),
          U.btn('新增鬧鐘', function () {
            var m = /^(\d{1,2}):(\d{2})/.exec(String(tin.value || '')), y = X();
            if (!m) { toast('先選一個時間'); draw(); return; }
            var r = R.addAlarm(y, (+m[1]) * 60 + (+m[2]), nin.value, rep, W.T(snapNow()));
            if (!r.ok) toast(r.err); else { save(); toast('鬧鐘設好了'); }
            draw();
          }, { primary: true })
        ]);
        h.body.appendChild(form);
      }
      h.body.scrollTop = top;
    }
    draw();
    return h;
  }

  // ================= 備忘錄 =================
  function openNotes() {
    var h = sheet('notes', '備忘錄', '');
    function draw() {
      var s = snapNow(), U = N(), x = X(); if (!s) return;
      h.clear(); h.setTitle('備忘錄', x.notes.length + ' / ' + NOTE_MAX + ' 則');
      h.body.appendChild(el('div', { class: 'nph-row2', style: { marginTop: '0' } }, [U.btn('＋ 新增備忘', function () { openNote(null, draw); }, { primary: true, once: false, dis: x.notes.length >= NOTE_MAX, why: '最多 ' + NOTE_MAX + ' 則' })]));
      var list = el('div', { class: 'nph-list', 'data-k': 'notes', style: { marginTop: '12px' } });
      if (!x.notes.length) list.appendChild(U.note('還沒有備忘。可以記下想去的地方、要買的東西、朋友提過的事。'));
      x.notes.forEach(function (n) {
        var first = n.t.split('\n')[0].slice(0, 24), more = n.t.length > first.length;
        list.appendChild(U.row({ title: first + (more ? '…' : ''), sub: whenText(n.u, s) + '・' + n.t.length + ' 字', run: function () { openNote(n.id, draw); } }));
      });
      h.body.appendChild(list);
    }
    draw();
    return h;
  }
  function openNote(id, back) {
    var x = X(), n = null; x.notes.forEach(function (m) { if (m.id === id) n = m; });
    var U = N(), h = sheet('notes', n ? '編輯備忘' : '新增備忘', n ? '最後修改：' + whenText(n.u, snapNow()) : '最多 ' + NOTE_LEN + ' 字');
    var ta = el('textarea', { class: 'nph-in', maxlength: String(NOTE_LEN), placeholder: '寫點什麼…', 'aria-label': '備忘內容', 'data-k': 'note-text' });
    ta.value = n ? n.t : '';
    var cnt = el('div', { class: 'nph-cnt', text: ta.value.length + ' / ' + NOTE_LEN });
    ta.addEventListener('input', function () { cnt.textContent = String(ta.value || '').length + ' / ' + NOTE_LEN; });
    h.body.appendChild(ta); h.body.appendChild(cnt);
    var row = el('div', { class: 'nph-row2' }, [
      U.btn('儲存', function (b) {
        var y = X(), T = W.T(snapNow()), r = n ? R.editNote(y, n.id, ta.value, T) : R.addNote(y, ta.value, T);
        if (!r.ok) { toast(r.err); b.disabled = false; return; }
        save(); h.close('saved'); if (back) back();
      }, { primary: true }),
      n ? U.btn('刪除', function () { var y = X(), r = R.delNote(y, n.id); if (!r.ok) toast(r.err); else save(); h.close('deleted'); if (back) back(); }) : null
    ]);
    h.body.appendChild(row);
    setTimeout(function () { try { if (ta.focus) ta.focus({ preventScroll: true }); } catch (e) {} }, 60);
    return h;
  }

  // ================= 計算機 =================
  function openCalc() {
    var h = sheet('calc', '計算機', ''), st = R.calc0();
    var disp = el('div', { class: 'disp', 'data-k': 'calc-disp', 'aria-live': 'polite', text: '0' }), opx = el('div', { class: 'opx', text: '' });
    var KEYS = [['C', 'fn'], ['±', 'fn'], ['%', 'fn'], ['÷', 'op'], ['7'], ['8'], ['9'], ['×', 'op'], ['4'], ['5'], ['6'], ['−', 'op'], ['1'], ['2'], ['3'], ['+', 'op'], ['0'], ['.'], ['⌫', 'fn'], ['=', 'op']];
    var pad = el('div', { class: 'nph-keys' });
    function show() { disp.textContent = st.d; opx.textContent = st.e || (st.op && st.a != null ? st.a + ' ' + st.op : ''); }
    KEYS.forEach(function (k) {
      var b = el('button', { class: 'nph-key' + (k[1] ? ' ' + k[1] : ''), type: 'button', 'data-key': k[0], 'aria-label': k[0] === '⌫' ? '退格' : k[0] }, [k[0]]);
      b.addEventListener('click', function () { st = R.calcKey(st, k[0]); show(); });
      pad.appendChild(b);
    });
    h.body.appendChild(el('div', { class: 'nph-calc' }, [disp, opx, pad]));
    return h;
  }

  // ================= 天氣（NeonNews 沒有登記天氣 App 時用） =================
  function openWeather() {
    var s = snapNow(); if (!s) return null;
    var h = sheet('weather', '天氣', (s.distName || '新霓市') + '・今天與未來五天'), U = N();
    var fc = R.forecast(s.day, 5, s.wx), t = fc[0], c = W.cal(s);
    h.body.appendChild(el('div', { class: 'nph-box' }, [
      el('div', { class: 'nph-wx' }, [el('span', { class: 'a', text: t.art, 'aria-hidden': 'true' }), el('div', {}, [el('div', { class: 't', text: R.tempNow(t, s.min) + '°' }), el('div', { style: { color: 'var(--sub)', fontSize: '13px', marginTop: '4px' }, text: (s.wxName || t.n) + '・' + t.lo + '° / ' + t.hi + '°・降雨 ' + t.rain + '%' })])]),
      U.p('今天 ' + c.m + '月' + c.d + '日：' + t.tip + '。')
    ]));
    h.body.appendChild(h3('未來五天（預報）'));
    var list = el('div', { class: 'nph-list', 'data-k': 'forecast' });
    fc.slice(1).forEach(function (d) { var cd = W.cal(d.day); list.appendChild(line(d.art, cd.m + '/' + cd.d + ' ' + cd.wdName, d.n + '・降雨 ' + d.rain + '%', d.lo + '° / ' + d.hi + '°')); });
    h.body.appendChild(list);
    h.body.appendChild(U.note('這是預報，實際的天氣以當天早上為準。'));
    return h;
  }

  // ================= 地圖 =================
  function openMap() {
    var s = snapNow(); if (!s) return null;
    var h = sheet('map', '地圖', s.virt ? '你現在在靈網裡' : '你在 ' + s.distName + '・' + s.locName), U = N(), dists = [];
    try { dists = W.H.dists() || []; } catch (e) { dists = []; }
    var here = W.here(s) || [];
    h.body.appendChild(h3('這一帶的場所'));
    var hl = el('div', { class: 'nph-list', 'data-k': 'here' });
    if (!here.length) hl.appendChild(U.note(s.virt ? '靈網裡沒有實體場所。' : '這一帶還沒有可以進去的場所。'));
    here.forEach(function (v) {
      var hrs = Array.isArray(v.hours) && v.hours.length === 2 ? v.hours[0] + ':00–' + v.hours[1] + ':00' : '全天開放';
      hl.appendChild(U.row({ icon: '📍', title: v.name, sub: (v.cat || '場所') + '・' + hrs, run: function () { close(); W.open(v.id); } }));
    });
    h.body.appendChild(hl);
    if (!s.virt) {
      var near = W.venues({ dist: s.dist }).filter(function (v) { return here.indexOf(v) < 0 && (v.near || []).indexOf('*') < 0; });
      if (near.length) {
        h.body.appendChild(h3('這一區的其他地方'));
        var nl = el('div', { class: 'nph-list' });
        near.slice(0, 24).forEach(function (v) { nl.appendChild(line('🏙️', v.name, '在「' + (v.near || []).join('、') + '」附近', v.cat || '')); });
        h.body.appendChild(nl);
      }
    }
    h.body.appendChild(h3('六個區'));
    var dl = el('div', { class: 'nph-list', 'data-k': 'dists' });
    dists.forEach(function (d) {
      var n = W.venues({ dist: d.k }).filter(function (v) { return (v.near || []).indexOf('*') < 0; }).length;
      dl.appendChild(line(d.k === s.dist ? '📍' : '🗺️', d.n + (d.en ? '　' + d.en : ''), (d.locs || []).slice(0, 4).map(function (L) { return L.n; }).join('、') + ((d.locs || []).length > 4 ? '…' : ''), d.k === s.dist ? '你在這裡' : n ? n + ' 個場所' : ''));
    });
    h.body.appendChild(dl);
    h.body.appendChild(U.note('要去別的地點或別區，請回到城市地圖點那個地點（走路或搭地鐵都從那裡出發）。手機地圖只顯示資訊。'));
    var T = G.NeonTransit;
    if (T && T.open && typeof T.open.nav === 'function') h.body.appendChild(el('div', { class: 'nph-list' }, [U.row({ icon: '🧭', title: '城市導航', sub: '找地點、看營業時間、規劃路線', run: function () { T.open.nav(); } })]));
    return h;
  }
  function openTransit() {
    var h = sheet('transit', '交通', '地鐵與城市導航'), U = N(), T = G.NeonTransit, p = null;
    try { p = T.pass ? T.pass() : null; } catch (e) { p = null; }
    h.body.appendChild(el('div', { class: 'nph-list' }, [
      U.row({ icon: '🧭', title: '城市導航', sub: '找地點、看營業時間、規劃路線', run: function () { T.open.nav(); } }),
      U.row({ icon: '🚇', title: '地鐵', sub: '路線、班次、買票、乘車紀錄', run: function () { T.open.metro(); } })
    ]));
    if (p && p.k) h.body.appendChild(U.note(p.k === 'month' ? '月票有效到第 ' + p.until + ' 天。' : '一日票今天有效。'));
    return h;
  }

  // ================= 匯出與登記 =================
  G.NeonPhone = {
    v: 1, R: R,
    // sys＝負責登記的系統 id（'phone' 是手機自己；'' 是還沒指定或不做）
    APPS: TABLE.map(function (r) { var m = /^([a-z]+)\.js$/.exec(r[4]); return { id: r[0], n: r[3], s: r[1], by: r[4], sys: m ? m[1] : '' }; }),
    RESERVED: TABLE.map(function (r) { return r[0]; }),
    app: app,
    apps: apps,
    open: open,
    close: close,
    notify: notify,
    sound: soundOn,
    settings: function () { if (!snapNow()) return null; var s = X().set; return { theme: s.th, wall: s.wp, size: s.fs, sound: s.snd, banner: s.ban, dynamic: s.dyn, off: Object.keys(s.off) }; },
    unread: function (appId) { return snapNow() ? R.unread(X(), appId) : 0; },
    isOpen: homeOpen,
    // 測試用
    T: { store: store, checkAlarms: checkAlarms, resolve: function (id) { var a = resolve(id); return { ok: a.ok, why: a.why, by: a.by }; }, center: function () { return openCenter(); }, banner: banner }
  };

  // 本體事件：只處理認得的幾種（鬧鐘、桌面上的時間）；其他的一律略過
  function onEvt(type, snap) {
    if (type !== 'tick' && type !== 'act' && type !== 'arrive' && type !== 'day' && type !== 'load' && type !== 'life' && type !== 'apply') return;
    if (!snap || snap.scr !== 'city') return;
    checkAlarms(snap);
    if (type === 'apply' || type === 'day' || type === 'load' || type === 'life') refreshHome();
  }
  G.NeonPhone.T.on = onEvt;
  W.sys({
    id: 'phone',
    init: function () {},
    on: onEvt,
    ui: { 'phone.open': function (ctx) { var a = ctx && (ctx.app || (isObj(ctx.arg) && ctx.arg.app)); return open(a || null); } }
  });
})();

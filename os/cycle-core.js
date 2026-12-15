/* 月汐 · Moon Diary 的資料核心（window.MoonCore）
   月汐 App（Cycle.dc.html）與主畫面的月汐小組件（Home.dc.html）共用；只讀寫這台裝置的 localStorage。
   ─ 存在哪裡 ─
   warmth.cycle          全部紀錄與設定（v2；v1 會在第一次打開時原地升級，原本那份另外留在 warmth.cycle.v1bak）
   warmth.cycle.img.<日期>[.<版本>] 日記照片（沿用 v1，更新時先寫入獨立版本）
   warmth.cycle.share    只給「AI 角色聯動」用的最小摘要：哪些角色可以知道哪幾種資訊，加上那幾種資訊本身。
                         親密紀錄、私人日記、照片永遠不會放進來。後端（index.app.js 的 ywCycle*）只讀這一份。
   自動雲端存檔遵守本機隱私選項。角色摘要、權限及裝置鎖不隨雲端設定轉移。
   ─ 預測 ─
   用你自己的紀錄：最近 6 次週期長度的加權平均（越近的權重越高）；不到 2 次週期時用你設定的「平常大約幾天」；
   沒設定也沒有紀錄時不給單一日期，只說常見範圍 21～35 天。可能範圍＝± 標準差（至少 2 天），並標出可信度。 */
(function () {
  'use strict';
  if (window.MoonCore) return;
  var KEY = 'warmth.cycle', SHARE = 'warmth.cycle.share', IMG = 'warmth.cycle.img.', BAK = 'warmth.cycle.v1bak';
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  function lsGet(k) { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (LS) { LS.setItem(k, v); return true; } } catch (e) { /* 空間不足 */ } return false; }
  function lsDel(k) { try { if (LS) LS.removeItem(k); } catch (e) { /* 略過 */ } }

  // ---------- 日期（一律用本地日期字串 YYYY-MM-DD） ----------
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dOf(s) { var a = String(s).split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function add(s, n) { var d = dOf(s); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { return Math.round((dOf(b).getTime() - dOf(a).getTime()) / 86400000); }
  function today() { return iso(new Date()); }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(dOf(s)) === s; }
  var WK = ['日', '一', '二', '三', '四', '五', '六'];
  function md(s) { var d = dOf(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function mdz(s) { var d = dOf(s); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function wk(s) { return '星期' + WK[dOf(s).getDay()]; }

  // ---------- 目錄 ----------
  var FLOW = [['none', '無'], ['light', '少量'], ['medium', '中等'], ['heavy', '較多'], ['spot', '點狀出血']];
  var SYM = [['cramp', '腹痛'], ['back', '腰痠'], ['head', '頭痛'], ['tired', '疲倦'], ['bloat', '腹脹'], ['nausea', '噁心'], ['breast', '乳房不適'], ['acne', '痘痘'], ['none', '無明顯不適']];
  // v1 就有的症狀（名字照舊），放在「更多症狀」
  var SYM_MORE = [['ache', '全身痠痛'], ['dizzy', '頭暈'], ['insom', '失眠'], ['dry', '皮膚乾燥'], ['appet', '沒胃口'], ['cold', '想吃冰'], ['diar', '腹瀉'], ['const', '便秘'], ['swell', '水腫'], ['crave', '嘴饞'], ['brown', '褐色分泌物'], ['spot', '點狀出血'], ['clot', '有血塊'], ['more', '分泌物增多']];
  var MOOD = [['happy', '開心'], ['calm', '平靜'], ['low', '低落'], ['anxious', '焦慮'], ['irritable', '煩躁'], ['sensitive', '敏感'], ['weary', '疲憊'], ['energetic', '有活力']];
  // v1 的心情（沒有對應到上面八種的，原樣保留，放在「更多心情」）
  var MOOD_MORE = [['sup', '超開心'], ['meh', '普通'], ['unh', '不開心'], ['sad', '好難過'], ['exc', '興奮'], ['wow', '驚喜'], ['con', '滿足'], ['lov', '心動'], ['cof', '自信'], ['rel', '放鬆'], ['tch', '易怒'], ['ang', '生氣'], ['ove', '內耗'], ['str', '壓力大'], ['fea', '害怕'], ['col', '冷淡']];
  var MOOD_V = { happy: 1, calm: 0.5, energetic: 1, sup: 1, exc: 1, wow: 1, con: 1, lov: 1, cof: 1, rel: 0.5, meh: 0, low: -1, anxious: -1, irritable: -1, sensitive: -0.5, weary: -0.5, unh: -1, sad: -1, tch: -1, ang: -1, ove: -1, str: -1, fea: -1, col: -0.5 };
  var SLEEP = [['great', '很好'], ['ok', '普通'], ['poor', '較差'], ['wake', '容易醒來']];
  var DIS = [['none', '沒有'], ['sticky', '黏稠'], ['creamy', '乳白'], ['egg', '蛋清狀'], ['watery', '水樣'], ['lots', '量多']];
  var LOVE = [['safe', '有防護措施'], ['unsafe', '沒有防護措施']];
  var PAIN_T = ['沒有疼痛', '幾乎不痛', '輕微', '輕微', '有點痛', '中度', '中度', '明顯疼痛', '很痛', '非常痛', '非常疼痛'];
  function nameOf(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return ''; }
  function symName(k, db) { var n = nameOf(SYM, k) || nameOf(SYM_MORE, k); if (n) return n; var c = (db && db.custom) || []; for (var i = 0; i < c.length; i++) if (c[i].k === k) return c[i].n; return ''; }
  function moodName(k) { return nameOf(MOOD, k) || nameOf(MOOD_MORE, k); }

  // ---------- 六個月汐主題（顏色都量過 WCAG：內文 ≥ 4.5、按鈕字 ≥ 4.5、圖形 ≥ 3） ----------
  // em：徽章（24×24）；s＝描線、f＝填色。全部是向量，不用表情符號字型。
  var EM = {
    berry: { s: 'M12 20.6c-3.8-2.2-6.4-5.8-6.4-9 0-2.7 2-4.1 3.8-4.1 1 0 1.9.3 2.6.8.7-.5 1.6-.8 2.6-.8 1.8 0 3.8 1.4 3.8 4.1 0 3.2-2.6 6.8-6.4 9zM12 7.3c-.7-1.4-2.2-2.3-3.9-2.2M12 7.3c.7-1.4 2.2-2.3 3.9-2.2M12 7.3V4.2', f: 'M9.6 11.2a.75.75 0 1 0 1.5 0a.75.75 0 1 0-1.5 0zM12.9 11.2a.75.75 0 1 0 1.5 0a.75.75 0 1 0-1.5 0zM11.25 14.1a.75.75 0 1 0 1.5 0a.75.75 0 1 0-1.5 0zM9.2 16a.7.7 0 1 0 1.4 0a.7.7 0 1 0-1.4 0zM13.4 16a.7.7 0 1 0 1.4 0a.7.7 0 1 0-1.4 0z' },
    aqua: { s: 'M12 3.6c3.2 4.1 5.6 7.2 5.6 10.2a5.6 5.6 0 0 1-11.2 0c0-3 2.4-6.1 5.6-10.2zM8.9 14.6q1.55.9 3.1 0t3.1 0', f: 'M13.6 9.2a1.6 1.6 0 1 0 1.9 1.6a1.25 1.25 0 0 1-1.9-1.6z' },
    wist: { s: 'M12 3.4c.7 4.7 3.9 7.9 8.6 8.6-4.7.7-7.9 3.9-8.6 8.6-.7-4.7-3.9-7.9-8.6-8.6 4.7-.7 7.9-3.9 8.6-8.6z', f: '' },
    goth: { s: 'M12 5.6v13M7.4 10.3h9.2M12 5.6c-.9-.2-1.4-.9-1.4-1.5S11.2 2.9 12 2.9s1.4.6 1.4 1.2-.5 1.3-1.4 1.5zM12 18.6c-.9.2-1.4.9-1.4 1.5s.6 1.2 1.4 1.2 1.4-.6 1.4-1.2-.5-1.3-1.4-1.5zM7.4 10.3c-.2-.9-.9-1.4-1.5-1.4s-1.2.6-1.2 1.4.6 1.4 1.2 1.4 1.3-.5 1.5-1.4zM16.6 10.3c.2-.9.9-1.4 1.5-1.4s1.2.6 1.2 1.4-.6 1.4-1.2 1.4-1.3-.5-1.5-1.4z', f: 'M12 8.9l1.4 1.4-1.4 1.4-1.4-1.4z' },
    matcha: { s: 'M12 19.2a6.1 5.6 0 1 0 0-11.2a6.1 5.6 0 1 0 0 11.2zM7.6 9.2a2.3 2.3 0 1 1 2.6-2.4M16.4 9.2a2.3 2.3 0 1 0-2.6-2.4M10.4 15.6q1.6 1.3 3.2 0', f: 'M9.1 12.6a.9.9 0 1 0 1.8 0a.9.9 0 1 0-1.8 0zM13.1 12.6a.9.9 0 1 0 1.8 0a.9.9 0 1 0-1.8 0zM11 14.4q1-.8 2 0q-.2.9-1 .9t-1-.9z' },
    ocean: { s: '', f: 'M12 3.2c.75 5 3.8 8.05 8.8 8.8-5 .75-8.05 3.8-8.8 8.8-.75-5-3.8-8.05-8.8-8.8 5-.75 8.05-3.8 8.8-8.8z' }
  };
  var MOON = 'M15.4 3.9A8.3 8.3 0 1 0 20.1 15.3 6.7 6.7 0 0 1 15.4 3.9z';
  var THEMES = {
    berry: { n: '草莓奶霜', dark: false, bg: '#F8E3E8', bg2: '#FBEEF1', card: '#FFF6F8', well: '#F5E1E7', line: 'rgba(150,80,105,.14)', ink: '#4A2A35', ink2: '#7A4F5E', ink3: '#9C7482', acc: '#BC6086', accSoft: 'rgba(188,96,134,.14)', accInk: '#A24A6C', btn: '#AE5279', btnInk: '#FFFFFF', per: '#B44D76', perInk: '#FFFFFF', pred: '#B44D76', predInk: '#9C4A68', range: 'rgba(188,96,134,.13)', fert: '#5F86B3', title: '#93566E', track: 'rgba(188,96,134,.22)' },
    aqua: { n: '水色月光', dark: false, bg: '#E3EDF7', bg2: '#EEF4FA', card: '#F7FAFD', well: '#E2EBF5', line: 'rgba(60,96,140,.14)', ink: '#22344A', ink2: '#4E6379', ink3: '#70859C', acc: '#5B86BA', accSoft: 'rgba(91,134,186,.14)', accInk: '#3F6C9E', btn: '#4675AA', btnInk: '#FFFFFF', per: '#B44D76', perInk: '#FFFFFF', pred: '#B44D76', predInk: '#9C4A68', range: 'rgba(180,77,118,.11)', fert: '#3E8F8A', title: '#4B6889', track: 'rgba(91,134,186,.24)' },
    wist: { n: '紫藤夢境', dark: false, bg: '#ECE5F6', bg2: '#F4EFFA', card: '#FBF8FE', well: '#ECE5F5', line: 'rgba(100,80,150,.14)', ink: '#33284A', ink2: '#63577C', ink3: '#867BA0', acc: '#8B6DC0', accSoft: 'rgba(139,109,192,.14)', accInk: '#7255A8', btn: '#7E62B6', btnInk: '#FFFFFF', per: '#B44D76', perInk: '#FFFFFF', pred: '#B44D76', predInk: '#9C4A68', range: 'rgba(180,77,118,.11)', fert: '#4F86B0', title: '#6D5796', track: 'rgba(139,109,192,.24)' },
    goth: { n: '黑粉哥德', dark: true, bg: '#241B22', bg2: '#2B2029', card: '#30242D', well: '#3A2D37', line: 'rgba(240,190,215,.13)', ink: '#F6E7EE', ink2: '#CFB6C3', ink3: '#A48C99', acc: '#D486A6', accSoft: 'rgba(212,134,166,.16)', accInk: '#E9A5C0', btn: '#A8466E', btnInk: '#FFFFFF', per: '#D47A9E', perInk: '#2A0F1C', pred: '#D47A9E', predInk: '#E9A5C0', range: 'rgba(212,122,158,.16)', fert: '#9DB4E0', title: '#EBA3BF', track: 'rgba(212,134,166,.26)' },
    matcha: { n: '抹茶奶熊', dark: false, bg: '#E5EBDC', bg2: '#EEF2E8', card: '#F7F9F2', well: '#E5EBDB', line: 'rgba(80,100,60,.15)', ink: '#2C3826', ink2: '#55634C', ink3: '#76846C', acc: '#6F8A59', accSoft: 'rgba(111,138,89,.15)', accInk: '#55703F', btn: '#5D7A4B', btnInk: '#FFFFFF', per: '#B44D76', perInk: '#FFFFFF', pred: '#B44D76', predInk: '#9C4A68', range: 'rgba(180,77,118,.11)', fert: '#4C82A6', title: '#566945', track: 'rgba(111,138,89,.26)' },
    ocean: { n: '深海星空', dark: true, bg: '#171C3A', bg2: '#1C2245', card: '#222A52', well: '#2B3360', line: 'rgba(190,200,255,.13)', ink: '#E9ECFB', ink2: '#B6BDE0', ink3: '#8D95BD', acc: '#8E9CE2', accSoft: 'rgba(142,156,226,.16)', accInk: '#AEB9F0', btn: '#5B69BD', btnInk: '#FFFFFF', per: '#E58FAD', perInk: '#2A0F1C', pred: '#E58FAD', predInk: '#F2B3C8', range: 'rgba(229,143,173,.15)', fert: '#7FD0C6', title: '#DCE1F8', track: 'rgba(142,156,226,.26)' }
  };
  var THEME_ORDER = ['berry', 'aqua', 'wist', 'goth', 'matcha', 'ocean'];
  // 餘溫的系統配色（warmth.ui.tone，bridge.js 寫在 <html data-wos-tone>）→ 最接近的月汐主題
  var TONE_MAP = { mist: 'berry', sakura: 'berry', amber: 'berry', ocean: 'aqua', aero: 'aqua', lagoon: 'wist', violet: 'wist', mint: 'matcha', night: 'ocean', deep: 'ocean', graphite: 'goth' };
  function globalTone() {
    var de = document.documentElement, k = de && de.getAttribute('data-wos-tone');
    if (!k) { try { k = LS ? LS.getItem('warmth.ui.tone') : ''; } catch (e) { k = ''; } if (k === 'auto') { try { k = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'mist'; } catch (e) { k = 'mist'; } } }
    return k || 'mist';
  }
  function resolveTheme(pick) {
    if (pick && THEMES[pick]) return pick;
    return TONE_MAP[globalTone()] || 'berry';   // 沒選過＝跟著餘溫的主題（預設的「霧」配草莓奶霜）
  }
  function themeVars(id) {
    var t = THEMES[id] || THEMES.berry, o = [];
    ['bg', 'bg2', 'card', 'well', 'line', 'ink', 'ink2', 'ink3', 'acc', 'accSoft', 'accInk', 'btn', 'btnInk', 'per', 'perInk', 'pred', 'predInk', 'range', 'fert', 'title', 'track'].forEach(function (k) { o.push('--m-' + k + ':' + t[k]); });
    return o.join(';');
  }

  // ---------- 讀、升級、存 ----------
  function defCfg() {
    return { cycleLen: 0, periodLen: 0, auto: true, predict: true, fertile: false, unit: 'kg', remind: { period: true, before: 2, log: false, logAt: '21:00', supplies: true }, theme: '', wtheme: '', tips: true };
  }
  function blank() {
    return { v: 2, setup: 0, periods: [], days: {}, custom: [], cfg: defCfg(), privacy: { pin: '', widget: 'show' }, supplies: { items: [], log: [], quick: true, shop: [] }, care: { on: false, who: 'zhou' }, ai: { decided: false, asked: false, mode: 'chosen', chars: {} }, imported: { legacy: [] } };
  }
  var MOOD_MAP = { hap: 'happy', cal: 'calm', anx: 'anxious', irr: 'irritable' };
  var FLOW_MAP = { 1: 'light', 2: 'medium', 3: 'heavy' };
  var PAIN_MAP = { 1: 3, 2: 5, 3: 8 };
  var AC_MAP = { lav: 'wist', peach: 'berry', mint: 'matcha' };
  // v1 → v2：每一筆都保留。換了表示法的欄位（流量 1–3、痛經 1–3、心情）原值另外記在 _v1。
  function migrateDay(r) {
    var o = {}, v1 = {};
    Object.keys(r || {}).forEach(function (k) { o[k] = r[k]; });
    if (typeof r.flow === 'number') { v1.flow = r.flow; o.flow = FLOW_MAP[r.flow] || 'medium'; }
    if (typeof r.pain === 'number' && r.pain >= 1 && r.pain <= 3 && !r._p10) { v1.pain = r.pain; o.pain = PAIN_MAP[r.pain]; }
    if (Array.isArray(r.moods)) { v1.moods = r.moods.slice(); o.mood = r.moods.map(function (k) { return MOOD_MAP[k] || k; }); delete o.moods; }
    if (Array.isArray(r.sym) && r.sym.indexOf('spot') >= 0 && !o.flow) o.flow = 'spot';
    if (Object.keys(v1).length) o._v1 = v1;
    return o;
  }
  function migrate(d) {
    var n = blank();
    n.setup = d.setup ? 1 : 0;
    n.periods = (Array.isArray(d.periods) ? d.periods : []).filter(function (p) { return p && isISO(p.s); }).map(function (p) { return { s: p.s, e: isISO(p.e) ? p.e : null }; });
    Object.keys(d.days || {}).forEach(function (k) { if (isISO(k) && d.days[k] && typeof d.days[k] === 'object') n.days[k] = migrateDay(d.days[k]); });
    n.custom = Array.isArray(d.custom) ? d.custom.filter(function (c) { return c && c.k && c.n; }) : [];
    n.cfg.cycleLen = +d.cycleLen || 0; n.cfg.periodLen = +d.periodLen || 0; n.cfg.auto = d.auto !== false;
    if (d.remind && typeof d.remind === 'object') { n.cfg.remind.period = d.remind.on !== false; n.cfg.remind.before = Math.max(1, Math.min(7, +d.remind.before || 2)); }
    if (d.unit === 'jin') n.cfg.unit = 'jin';
    if (d.ac && AC_MAP[d.ac]) n.cfg.theme = AC_MAP[d.ac];   // v1 選過的主題色（玫瑰是預設，不算選過）
    n.privacy.pin = typeof d.pin === 'string' ? d.pin : '';
    if (n.privacy.pin) n.privacy.widget = 'hide';
    if (d.care && typeof d.care === 'object') n.care = { on: !!d.care.on, who: d.care.who || 'zhou' };
    n.careAsked = !!d.careAsked;
    n.migratedFrom = 1; n.migratedAt = Date.now();
    return n;
  }
  function fix(n) {
    var b = blank();
    Object.keys(b).forEach(function (k) { if (n[k] === undefined || n[k] === null || typeof n[k] !== typeof b[k]) n[k] = b[k]; });
    n.cfg = Object.assign(defCfg(), n.cfg); n.cfg.remind = Object.assign(defCfg().remind, n.cfg.remind || {});
    n.privacy = Object.assign(b.privacy, n.privacy); n.supplies = Object.assign(b.supplies, n.supplies); n.ai = Object.assign(b.ai, n.ai);
    if (!Array.isArray(n.periods)) n.periods = []; if (!Array.isArray(n.supplies.items)) n.supplies.items = []; if (!Array.isArray(n.supplies.log)) n.supplies.log = []; if (!Array.isArray(n.supplies.shop)) n.supplies.shop = [];
    if (!n.ai.chars || typeof n.ai.chars !== 'object') n.ai.chars = {};
    return n;
  }
  var cache = { raw: null, db: null, blocked:false };
  var lastError = '';
  function localOnly(value) {
    var key='warmth.local.cyclePrivate';
    if (typeof value==='boolean' && !lsSet(key,value?'1':'0')) return null;
    return lsGet(key)==='1';
  }
  function load() {
    var raw = lsGet(KEY), d = null;
    if (raw && raw === cache.raw && cache.db) return JSON.parse(JSON.stringify(cache.db));
    try { d = JSON.parse(raw || 'null'); } catch (e) { d = null; }
    var out;
    cache.blocked=false;
    if (d && d.v === 2 && Array.isArray(d.periods) && record(d.days)) out = fix(d);
    else if (d && d.v === 1 && Array.isArray(d.periods)) {
      var backed = !!lsGet(BAK) || lsSet(BAK,raw);
      out = migrate(d);
      if (backed) lsSet(KEY,JSON.stringify(out)); else cache.blocked=true;
    } else { out = blank(); cache.blocked = raw != null; }
    cache.raw = lsGet(KEY); cache.db = out;
    return JSON.parse(JSON.stringify(out));
  }
  function record(o) { return o && typeof o==='object' && !Array.isArray(o); }
  function photoKey(day,r) {
    return IMG + day + (r && typeof r.imgKey==='string' && /^[a-f0-9]{24}$/.test(r.imgKey) ? '.'+r.imgKey : '');
  }
  function validImage(url) {
    return typeof url==='string' && /^data:image\/(?:png|webp|jpe?g);base64,[a-z0-9+/]+={0,2}$/i.test(url);
  }
  // Each new image has a separate key. The final setItem(KEY) publishes all
  // references at once. Only then can superseded image keys be removed.
  function save(db,photos,replace) {
    lastError='';
    if (cache.blocked && !replace) { lastError='damaged'; return false; }
    if (!LS || lsGet(KEY)!==cache.raw) { lastError='changed'; return false; }
    var staged=[], next=db, raw;
    var old=cache.db || blank(), obsolete=[];
    try {
      if (photos || replace) {
        next=Object.assign({},db,{days:Object.assign({},db.days)});
        Object.keys(photos || {}).forEach(function(day) {
          var url=photos[day];
          if (!isISO(day)) throw Error();
          var r=next.days[day];
          if (url && (!r || !validImage(url))) throw Error();
          if (r) {
            r=next.days[day]=Object.assign({},r);
            delete r.imgKey; delete r.img;
            if (url) {
              r.imgKey=Array.from(window.crypto.getRandomValues(new Uint8Array(12)),function(n){return n.toString(16).padStart(2,'0');}).join('');
              r.img=1;
              var key=photoKey(day,r);
              if (lsGet(key)!=null || !lsSet(key,url)) throw Error();
              staged.push(key);
            }
          }
        });
        Object.keys(old.days).forEach(function(day) {
          var before=old.days[day], after=next.days[day];
          if (before && before.img && (!after || !after.img || photoKey(day,before)!==photoKey(day,after))) obsolete.push(photoKey(day,before));
        });
      }
      raw=JSON.stringify(next);
      if (lsGet(KEY)!==cache.raw) { lastError='changed'; throw Error(); }
      if (!lsSet(KEY,raw)) throw Error();
    } catch (_) {
      staged.forEach(lsDel);
      if (!lastError) lastError='space';
      return false;
    }
    db.days=next.days;
    cache.raw=raw; cache.db=JSON.parse(raw); cache.blocked=false;
    obsolete.forEach(lsDel);
    return true;
  }
  function imgGet(day) {
    var r=cache.db && cache.db.days[day];
    return lsGet(photoKey(day,r)) || '';
  }
  function imgPut(day,v) {
    if (!isISO(day) || (v && !validImage(v))) return false;
    var key=photoKey(day,cache.db && cache.db.days[day]);
    if (v) return lsSet(key,v);
    lsDel(key); return lsGet(key)==null;
  }
  function backup(db) {
    var img={}, data=JSON.parse(JSON.stringify(db));
    Object.keys(data.days).forEach(function(day) {
      var r=data.days[day];
      if (r.img) { var url=imgGet(day); if (!validImage(url)) throw new Error('部分照片讀不到，請檢查後再匯出'); img[day]=url; }
      delete r.imgKey;
    });
    // A PIN and the authority to send data to a character belong to this device.
    data.privacy.pin='';
    data.ai={mode:'chosen',decided:true,checked:true,asked:true,chars:{}};
    return {app:'warmth.cycle',v:2,at:new Date().toISOString(),data:data,img:img};
  }
  function prepareBackup(o,current) {
    var input=o && o.app==='warmth.cycle' ? o.data : o;
    var error=new Error('備份格式、日期或照片不完整，原資料沒有變動');
    if (!record(input) || ![1,2].includes(input.v) || !Array.isArray(input.periods) || !record(input.days || {})) throw error;
    var copy=JSON.parse(JSON.stringify(input,function(k,v) {
      if (['__proto__','prototype','constructor'].includes(k)) throw error;
      return v;
    }));
    if (copy.periods.some(function(p){return !record(p) || !isISO(p.s) || (p.e && (!isISO(p.e)||p.e<p.s));})) throw error;
    var images=o.img || {};
    if (!record(images)) throw error;
    if (copy.v===2 && !record(copy.days)) throw error;
    Object.keys(copy.days||{}).forEach(function(d) {
      var r=copy.days[d];
      if (!isISO(d) || !record(r) || (r.img && !validImage(images[d]))) throw error;
      ['mood','moods','sym'].forEach(function(k) {
        if (r[k]!=null && !Array.isArray(r[k])) throw error;
      });
      if (r.note!=null && typeof r.note!=='string') throw error;
      delete r.imgKey;
    });
    Object.keys(images).forEach(function(day){
      if (!isISO(day) || !copy.days || !copy.days[day] || !validImage(images[day])) throw error;
    });
    if (copy.v===2) {
      ['cfg','care','supplies','privacy','imported'].forEach(function(k){ if (copy[k]!=null && !record(copy[k])) throw error; });
      var sup=copy.supplies||{};
      [sup.items,sup.log,sup.shop,copy.custom].forEach(function(list){if (list!=null && (!Array.isArray(list)||list.some(function(it){return it==null;}))) throw error;});
    }
    var data=copy.v===1 ? migrate(copy) : fix(copy);
    data.ai={mode:'chosen',decided:true,checked:true,asked:true,chars:{}};
    data.privacy.pin=current?.privacy?.pin || '';
    data.privacy.widget='hide';
    return {db:data,photos:images};
  }

  // ---------- 統計與預測 ----------
  function sorted(db) { return (db.periods || []).slice().sort(function (a, b) { return a.s < b.s ? -1 : a.s > b.s ? 1 : 0; }); }
  function wmean(a) { if (!a.length) return 0; var s = 0, w = 0; a.forEach(function (v, i) { s += v * (i + 1); w += i + 1; }); return s / w; }
  function sdev(a) { if (a.length < 2) return 0; var m = a.reduce(function (x, y) { return x + y; }, 0) / a.length; return Math.sqrt(a.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / (a.length - 1)); }
  function stats(db, T) {
    T = T || today();
    var cfg = db.cfg || defCfg(), typP = cfg.periodLen || 0, P0 = sorted(db), P = [];
    // 經期：沒有結束日期、又已經過了 10 天以上的，當成照平常天數結束（只用在顯示與計算，不改紀錄）
    P0.forEach(function (p) {
      var e = p.e, est = false;
      if (!e && diff(p.s, T) >= 10) { e = add(p.s, Math.max(1, (typP || 5)) - 1); est = true; }
      if (e && e < p.s) e = p.s;
      P.push({ s: p.s, e: e, est: est, open: !e });
    });
    var gaps = [], all = [];
    for (var i = 1; i < P.length; i++) { var g = diff(P[i - 1].s, P[i].s); all.push({ s: P[i - 1].s, len: g, ok: g >= 15 && g <= 90 }); if (g >= 15 && g <= 90) gaps.push(g); }
    var lens = P.filter(function (p) { return p.e && !p.est; }).map(function (p) { return diff(p.s, p.e) + 1; }).filter(function (n) { return n >= 1 && n <= 15; });
    var auto = cfg.auto !== false, g6 = gaps.slice(-6), l6 = lens.slice(-6), n = g6.length;
    var useHist = auto && n >= 2, cyc = 0, sd = 0, r = 0, conf = 'none', basis = 'none';
    if (useHist) { cyc = wmean(g6); sd = sdev(g6); r = Math.max(2, Math.round(sd)); basis = 'history'; conf = n >= 4 && sd <= 2 ? 'high' : sd <= 4 ? 'mid' : 'low'; if (n < 4 && conf === 'high') conf = 'mid'; }
    else if (cfg.cycleLen) { cyc = cfg.cycleLen; r = 4; basis = 'typical'; conf = 'low'; }
    else { cyc = 28; r = 7; basis = 'common'; conf = 'low'; }   // 沒有紀錄也沒設定：只給 21～35 天的常見範圍，不給單一日期
    var per = auto && l6.length >= 2 ? Math.round(wmean(l6)) : (typP || (l6.length ? Math.round(wmean(l6)) : 5));
    var last = P.length ? P[P.length - 1] : null, inPer = null;
    if (last && T >= last.s && (!last.e || T <= last.e)) inPer = last;
    var next = null, lo = null, hi = null, late = 0, beyond = 0;
    if (last && conf !== 'none') {
      var cR = Math.round(cyc);
      if (basis === 'common') { lo = add(last.s, 21); hi = add(last.s, 35); next = null; }
      else { next = add(last.s, cR); lo = add(next, -r); hi = add(next, r); }
      var ref = basis === 'common' ? hi : next;
      if (!inPer && T > ref) late = diff(ref, T);
      if (!inPer && T > hi) beyond = diff(hi, T);
    }
    if (!last) conf = 'none';
    return { P: P, gaps: gaps, all: all, lens: lens, cyc: cyc, cycR: Math.round(cyc), sd: sd, r: r, n: n, per: Math.max(1, per), conf: conf, basis: basis, last: last, inPer: inPer, next: next, lo: lo, hi: hi, late: late, beyond: beyond, T: T };
  }
  function perAt(st, d) { for (var i = st.P.length - 1; i >= 0; i--) { var p = st.P[i], e = p.e || st.T; if (d >= p.s && d <= e) return p; if (p.s < d) break; } return null; }
  function cycleDay(st, d) { var s = null; for (var i = st.P.length - 1; i >= 0; i--) if (st.P[i].s <= d) { s = st.P[i].s; break; } return s ? diff(s, d) + 1 : 0; }
  // 日曆上的標記：per＝經期、pred＝預測經期、rng＝可能範圍、fert＝易孕期（估計，預設不顯示）、ovu＝排卵日（估計）
  function marks(db, st, from, to) {
    var M = {}, cfg = db.cfg || defCfg();
    function set(d, k) { if (d >= from && d <= to) { M[d] = M[d] || {}; M[d][k] = 1; } }
    st.P.forEach(function (p) { var e = p.e || st.T; for (var d = p.s; d <= e && d <= to; d = add(d, 1)) set(d, 'per'); });
    if (st.inPer && st.inPer.open) { for (var d0 = add(st.T, 1), k0 = diff(st.inPer.s, st.T) + 1; k0 < st.per; d0 = add(d0, 1), k0++) set(d0, 'predPer'); }
    if (cfg.predict === false || !st.last || st.conf === 'none') return M;
    var cR = st.cycR, base = st.next, lo = st.lo, hi = st.hi;
    for (var c = 0; c < 4; c++) {
      var s = base ? add(base, c * cR) : null, l = lo ? add(lo, c * cR) : null, h = hi ? add(hi, c * cR) : null, w = c;
      if (c > 0 && l) { l = add(l, -w); h = add(h, w); }
      if ((l && l > to) || (st.basis === 'common' && c > 0)) break;
      if (c === 0 && st.beyond > 0) continue;   // 已經超過可能範圍：這一次不再畫
      if (l) for (var x = l; x <= h; x = add(x, 1)) if (x > st.T) set(x, 'rng');
      if (s) for (var k = 0; k < st.per; k++) { var y = add(s, k); if (y > st.T) set(y, 'pred'); }
      if (cfg.fertile && s) { var ov = add(s, -14); for (var f = -5; f <= 1; f++) set(add(ov, f), 'fert'); set(ov, 'ovu'); }
    }
    if (cfg.fertile && st.last) {   // 已經過去的週期也標出估計（下次經期開始日往前推 14 天）
      for (var i = 1; i < st.P.length; i++) { var ov2 = add(st.P[i].s, -14); for (var f2 = -5; f2 <= 1; f2++) set(add(ov2, f2), 'fert'); set(ov2, 'ovu'); }
    }
    return M;
  }
  // 階段（給首頁、小提醒、小組件）：period 經期中、post 經期剛結束、mid 平穩期、pre 經前一週、late 比預計晚、none 沒有紀錄
  function phase(db, st) {
    if (!st.last) return { k: 'none' };
    if (st.inPer) return { k: 'period', day: diff(st.inPer.s, st.T) + 1 };
    if ((db.cfg || {}).predict === false) return { k: 'mid', cd: cycleDay(st, st.T) };
    if (st.late > 0) return { k: 'late', late: st.late, beyond: st.beyond };
    var left = st.next ? diff(st.T, st.next) : 99, sinceEnd = st.last.e ? diff(st.last.e, st.T) : 99;
    if (st.basis !== 'common' && left <= 7) return { k: 'pre', left: left };
    if (sinceEnd >= 1 && sinceEnd <= 6) return { k: 'post', cd: cycleDay(st, st.T) };
    return { k: 'mid', cd: cycleDay(st, st.T), left: left };
  }
  var CONF_T = { high: '你的週期很穩定', mid: '大致可以參考', low: '紀錄還少或變化較大，僅供參考', none: '' };
  function predText(st) {
    if (!st.last) return { main: '還沒有記錄', sub: '記下一次月經，月汐就會開始估計' };
    if (st.basis === 'common') return { main: '大約 ' + md(st.lo) + '～' + md(st.hi), sub: '還沒有足夠紀錄，先用常見的 21～35 天估計' };
    var rng = md(st.lo) + '～' + md(st.hi);
    return { main: mdz(st.next), sub: '可能在 ' + rng + ' 之間（± ' + st.r + ' 天）', conf: CONF_T[st.conf] };
  }

  // ---------- 用品 ----------
  var SUP_KIND = [['pad', '衛生棉（日用）', '片'], ['night', '衛生棉（夜用）', '片'], ['liner', '護墊', '片'], ['tampon', '棉條', '條'], ['cup', '月亮杯', '個'], ['pants', '安心褲', '件'], ['pain', '止痛藥', '顆'], ['heat', '暖暖包／熱敷貼', '個'], ['other', '其他', '個']];
  function supLow(db) { return (db.supplies.items || []).filter(function (it) { return it.track !== false && it.kind !== 'cup' && it.n <= (it.low || 0); }); }

  // ---------- 一天的紀錄 → 文字（複製、匯出、AI 整理都用這個；親密不在這裡） ----------
  function dayText(db, d, opt) {
    opt = opt || {};
    var r = db.days[d] || {}, st = opt.st || stats(db), L = [], p = perAt(st, d);
    L.push(mdz(d) + '（' + wk(d) + '）' + (p ? ' · 經期第 ' + (diff(p.s, d) + 1) + ' 天' : ''));
    if (r.flow) L.push('經血量：' + nameOf(FLOW, r.flow));
    if (r.sym && r.sym.length) L.push('身體症狀：' + r.sym.map(function (k) { return symName(k, db); }).filter(Boolean).join('、'));
    if (typeof r.pain === 'number') L.push('疼痛程度：' + r.pain + ' / 10（' + PAIN_T[r.pain] + '）');
    if (r.mood && r.mood.length) L.push('心情：' + r.mood.map(moodName).filter(Boolean).join('、'));
    if (typeof r.stress === 'number') L.push('壓力：' + r.stress + ' / 10');
    var sl = [];
    if (r.sleepQ) sl.push(nameOf(SLEEP, r.sleepQ));
    if (r.bed && r.wake) sl.push(r.bed + ' 睡、' + r.wake + ' 起（約 ' + sleepHours(r.bed, r.wake) + ' 小時）');
    if (typeof r.wakes === 'number') sl.push('夜裡醒來 ' + r.wakes + ' 次');
    if (sl.length) L.push('睡眠：' + sl.join('，'));
    if (r.water) L.push('喝水：' + r.water + ' 杯');
    if (r.w && !opt.lean) L.push('體重：' + (db.cfg.unit === 'jin' ? +(r.w * 2).toFixed(1) + ' 斤' : r.w + ' 公斤'));
    if (r.t && !opt.lean) L.push('基礎體溫：' + r.t + ' °C');
    if (r.dis && !opt.lean) L.push('分泌物：' + nameOf(DIS, r.dis));
    if (opt.diary && r.note) L.push('日記：' + r.note);
    if (L.length === 1) L.push('尚無身體狀態記錄');
    return L.join('\n');
  }
  function sleepHours(bed, wake) {
    var a = String(bed).split(':'), b = String(wake).split(':'), m = (+b[0] * 60 + +b[1]) - (+a[0] * 60 + +a[1]);
    if (m <= 0) m += 1440;
    return Math.round(m / 30) / 2;
  }
  function hasRec(r) { if (!r) return false; return Object.keys(r).some(function (k) { return k !== 'at' && k !== '_v1' && k !== 'imgKey'; }); }

  // ---------- AI 角色聯動：只把勾選的資訊寫進 warmth.cycle.share ----------
  var FIELDS = [['status', '經期狀態', '在不在經期、第幾天、距離下次幾天'], ['body', '身體症狀與疼痛', '今天的經血量、症狀和疼痛程度'], ['mood', '心情', '今天的心情和壓力'], ['sleep', '睡眠', '昨晚睡得好不好、醒來幾次'], ['supplies', '用品庫存', '衛生棉等用品還剩多少']];
  var BEHAV = [['care', '主動關心', '經期中主動問問你身體舒不舒服', 'status'], ['remind', '經期提醒', '經期快到時提醒你準備用品', 'status'], ['life', '生活照護', '提醒喝水、休息、熱敷', 'status'], ['journal', '心情手帳', '你請 TA 幫忙時，陪你整理今天的心情', 'mood']];
  function anyField(db, f) { var C = db.ai.chars || {}; return Object.keys(C).some(function (id) { return C[id] && C[id].f && C[id].f[f]; }); }
  function buildShare(db) {
    var st = stats(db), T = st.T, mode = db.ai.decided ? 'chosen' : (db.ai.mode === 'legacy' ? 'legacy' : 'chosen');
    var chars = {};
    Object.keys(db.ai.chars || {}).forEach(function (id) {
      var c = db.ai.chars[id]; if (!c || !c.f) return;
      var f = {}, b = {}, on = false;
      FIELDS.forEach(function (x) { if (c.f[x[0]]) { f[x[0]] = true; on = true; } });
      BEHAV.forEach(function (x) { if (c.b && c.b[x[0]] && f[x[3]]) b[x[0]] = true; });
      if (on) chars[id] = { n: String(c.n || '').slice(0, 40), f: f, b: b };
    });
    var need = { status: mode === 'legacy', body: false, mood: false, sleep: false, supplies: false };
    Object.keys(chars).forEach(function (id) { Object.keys(chars[id].f).forEach(function (k) { need[k] = true; }); });
    var snap = { today: T, predOn: db.cfg.predict !== false };
    if (need.status && st.last) {
      snap.per = { s: st.last.s, e: st.last.open ? null : st.last.e, len: st.per, cyc: st.cycR, next: snap.predOn ? st.next : null, lo: snap.predOn ? st.lo : null, hi: snap.predOn ? st.hi : null, conf: st.conf, before: db.cfg.remind.before || 2 };
    }
    var days = {};
    [T, add(T, -1)].forEach(function (d) {
      var r = db.days[d]; if (!r) return;
      var o = {};
      if (need.body) { if (r.flow) o.flow = nameOf(FLOW, r.flow); if (r.sym && r.sym.length) o.sym = r.sym.map(function (k) { return symName(k, db); }).filter(Boolean); if (typeof r.pain === 'number') o.pain = r.pain; }
      if (need.mood) { if (r.mood && r.mood.length) o.mood = r.mood.map(moodName).filter(Boolean); if (typeof r.stress === 'number') o.stress = r.stress; }
      if (need.sleep) { if (r.sleepQ) o.sleepQ = nameOf(SLEEP, r.sleepQ); if (r.bed && r.wake) o.sleepH = sleepHours(r.bed, r.wake); if (typeof r.wakes === 'number') o.wakes = r.wakes; }
      if (Object.keys(o).length) days[d] = o;
    });
    if (Object.keys(days).length) snap.days = days;
    if (need.supplies) snap.supplies = (db.supplies.items || []).filter(function (it) { return it.track !== false; }).slice(0, 12).map(function (it) { return { name: it.name, n: it.n, low: it.low || 0, unit: it.unit || '個' }; });
    return { v: 1, mode: mode, at: Date.now(), chars: chars, snap: snap };
  }
  function writeShare(db) {
    var s = buildShare(db), raw = JSON.stringify(s);
    var prev=lsGet(SHARE);
    if (prev) {
      try {
        var value=JSON.parse(prev); value.at=s.at;
        if (JSON.stringify(value)===raw) return s;
      } catch (_) {}
    }
    if (!lsSet(SHARE,raw)) { lsDel(SHARE); return null; }
    return s;
  }

  // ---------- 主畫面小組件 ----------
  var wcache = { key: '', vm: null };
  function widget(sz) {
    var raw = lsGet(KEY) || '', T = today(), tone = globalTone(), key = T + '|' + tone + '|' + sz;
    if (wcache.key === key && wcache.raw === raw && wcache.vm) return wcache.vm;
    var db = load(), id = resolveTheme(db.cfg.wtheme || db.cfg.theme), t = THEMES[id], st = stats(db, T), ph = phase(db, st), hide = db.privacy.widget === 'hide';
    var line = '還沒有記錄', btn = '記錄今日', pct = 0, sub = '';
    if (hide) { line = '點一下打開月汐'; }
    else if (ph.k === 'period') { line = '經期第 ' + ph.day + ' 天'; pct = Math.min(1, ph.day / Math.max(st.cycR, ph.day)); sub = '多休息，記得喝溫水'; }
    else if (ph.k === 'none') { line = '還沒有記錄'; sub = '記下一次月經就能開始估計'; }
    else if (db.cfg.predict === false) { var cd = cycleDay(st, T); line = '週期第 ' + cd + ' 天'; pct = Math.min(1, cd / Math.max(st.cycR, cd)); }
    else {
      var cd2 = cycleDay(st, T); pct = Math.min(1, cd2 / Math.max(st.cycR || 28, cd2));
      if (st.basis === 'common') { line = '週期第 ' + cd2 + ' 天'; sub = '紀錄兩次以上就能估計'; }
      else if (ph.k === 'late') { line = st.beyond > 0 ? '已超過預估範圍' : '比預計晚 ' + ph.late + ' 天'; sub = '作息和壓力都可能影響週期'; }
      else { var left = diff(T, st.next); line = left === 0 ? '預計今天開始' : '距離預計經期 ' + left + ' 天'; sub = '大約 ' + md(st.lo) + '～' + md(st.hi); }
    }
    var C = 2 * Math.PI * 26;
    wcache.key = key; wcache.raw = raw;
    wcache.vm = { theme: id, name: t.n, bg: t.bg, card: t.card, title: t.title, ink: t.ink, ink2: t.ink2, acc: t.acc, track: t.track, btn: t.btn, btnInk: t.btnInk, dark: t.dark,
      emS: EM[id].s || 'M0 0', emF: EM[id].f || 'M0 0', moon: MOON, line: line, sub: hide ? '' : sub, btnT: btn, pct: pct, da: (pct * C).toFixed(1) + ' ' + C.toFixed(1), hide: hide,
      aria: '月汐，' + (hide ? '點一下打開' : line) };
    return wcache.vm;
  }

  window.MoonCore = {
    saveError: function() { return lastError; }, readable: function() { return !cache.blocked; },
    localOnly:localOnly, backup:backup, prepareBackup:prepareBackup,
    KEY: KEY, SHARE: SHARE, IMG: IMG, BAK: BAK,
    p2: p2, iso: iso, dOf: dOf, add: add, diff: diff, today: today, isISO: isISO, md: md, mdz: mdz, wk: wk, WK: WK,
    FLOW: FLOW, SYM: SYM, SYM_MORE: SYM_MORE, MOOD: MOOD, MOOD_MORE: MOOD_MORE, MOOD_V: MOOD_V, SLEEP: SLEEP, DIS: DIS, LOVE: LOVE, PAIN_T: PAIN_T, SUP_KIND: SUP_KIND, FIELDS: FIELDS, BEHAV: BEHAV,
    nameOf: nameOf, symName: symName, moodName: moodName,
    THEMES: THEMES, THEME_ORDER: THEME_ORDER, EM: EM, MOON: MOON, TONE_MAP: TONE_MAP, globalTone: globalTone, resolveTheme: resolveTheme, themeVars: themeVars,
    blank: blank, defCfg: defCfg, migrate: migrate, migrateDay: migrateDay, load: load, save: save, imgGet: imgGet, imgPut: imgPut,
    stats: stats, perAt: perAt, cycleDay: cycleDay, marks: marks, phase: phase, predText: predText, supLow: supLow,
    dayText: dayText, sleepHours: sleepHours, hasRec: hasRec, anyField: anyField, buildShare: buildShare, writeShare: writeShare, widget: widget
  };
})();

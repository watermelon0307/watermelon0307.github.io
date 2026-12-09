/* 時光番茄鐘共用核心（yw-timelab.js，window.YWTimeLab）
 * App 頁 os/TimeLab.html 和主畫面的「時光番茄鐘」組件讀寫同一份資料（localStorage warmth.timelab.v1），
 * 所以在桌面按開始、進 App 看到的是同一個計時器。
 *
 * 計時只記時間戳（acc＝暫停前已經跑了幾毫秒、from＝這一段從什麼時候開始跑），不靠 setInterval 累加：
 * 關掉頁面、切到別的 App 也照算，回來時用 settle() 補結算。
 * 自動循環只在「剛好看著」的時候接下一段（結束後 90 秒內有頁面開著）；離開好幾個小時回來，不會替你連跑好幾輪。
 *
 * 遊戲規則（EXP、專注寶石、BOSS）都在這裡。專注寶石是遊戲內貨幣，不能跟虹幣互換；
 * 休息、漏打卡、暫停都不會扣分，寵物不會死，拿到的獎勵不會消失。
 * 雲端存檔（yw-cloud-save.js）會把這個 key 一起帶走，不用另外接。 */
(function () {
  'use strict';
  var KEY = 'warmth.timelab.v1';
  var MIN = 60000;

  // [id, 名稱, 分鐘, 用途]
  var MODES = [
    ['micro', '微型專注', 5, '快速開始任務'],
    ['light', '輕量專注', 15, '背單字、整理資料'],
    ['classic', '經典番茄鐘', 25, '日常學習'],
    ['deep', '深度專注', 45, '閱讀、創作'],
    ['long', '長時間專注', 60, '專案開發'],
    ['free', '自由計時', 0, '正計時或自訂倒數']
  ];
  // [id, 名稱, 顏色]
  var CATS = [['study', '學習', '#7FA37A'], ['lang', '語言', '#E39AAC'], ['read', '閱讀', '#9C8BD6'], ['art', '創作', '#E3A35F'],
    ['write', '寫作', '#6FA6CF'], ['dev', '開發', '#5E8C9E'], ['life', '生活', '#D98D74'], ['hobby', '興趣', '#B58ACB']];
  // [id, 職業, 對應的現實任務, 加成分類]
  var JOBS = [['scholar', '星夜學者', '閱讀、複習、考試', ['study', 'read']], ['lingo', '語言魔法師', '背單字、外語學習', ['lang']],
    ['artist', '幻想畫師', '繪畫、立繪設計', ['art']], ['engineer', '機械工程師', '程式設計、開發', ['dev']],
    ['writer', '夢境作家', '寫作、劇本創作', ['write']], ['gardener', '森林園丁', '生活整理、植物照顧', ['life']],
    ['traveler', '時光旅人', '綜合任務，每種都有一點加成', []], ['alchemist', '星辰鍊金師', '自訂技能與興趣', ['hobby']]];
  var TIERS = ['見習', '初階', '熟練', '資深', '精英', '大師', '傳說', '神話', '星辰', '永恆'];
  // 每月 BOSS：[名字, 主題, 主色]
  var BOSSES = [['冰霜巨龍', '新年目標與學習計畫', '#8EC5E8'], ['章魚博士', '知識與語言學習', '#C58BD8'], ['花園魔女', '生活習慣與創作', '#8FC48B'],
    ['時鐘守衛', '時間管理與專注', '#D8B46A'], ['夢境水母', '閱讀', '#9FB7F0'], ['考試魔王', '考試複習', '#E07A7A'],
    ['深海幽靈', '興趣探索', '#6FA7B8'], ['星際機械獸', '技能學習', '#9AA5C8'], ['遺忘書靈', '開學計畫', '#C9A57E'],
    ['南瓜魔女', '創意挑戰', '#F0A050'], ['黑貓公爵', '專注管理', '#8B7FA8'], ['冬夜雪精靈', '年度回顧', '#B8D8F0']];
  // 專注場景：[id, 名稱, 專注寶石, 需要等級, 專屬環境音配方]
  var SCENES = [['rain', '雨夜書房', 0, 1, { rain: 60, page: 25, clock: 20 }], ['cafe', '草莓奶油咖啡廳', 0, 1, { cafe: 55, keys: 20 }],
    ['class', '放學後的教室', 60, 2, { clock: 35, birds: 25, page: 20 }], ['jelly', '深海水母館', 90, 3, { waves: 50, wind: 15 }],
    ['goth', '黑粉哥德房間', 120, 5, { fire: 40, rain: 35, cat: 20 }], ['neon', '新霓市公寓', 120, 5, { rain: 45, keys: 35, thunder: 20 }],
    ['rabbit', '白兔森林小屋', 160, 8, { wind: 45, birds: 45, fire: 20 }], ['star', '星空魔法圖書館', 220, 12, { library: 45, page: 30, clock: 25 }]];
  // 像素寵物：[id, 名稱, 專注寶石, 需要等級]
  var PETS = [['cat', '奶油貓', 0, 1], ['bunny', '白兔', 40, 2], ['owl', '貓頭鷹', 80, 4], ['slime', '果凍史萊姆', 100, 6], ['fox', '星狐', 150, 10], ['dragon', '小龍', 300, 20]];
  // 徽章：[id, 名稱, 說明]
  var BADGES = [['first', '第一顆番茄', '完成第一次專注'], ['s10', '十顆番茄', '完成 10 次專注'], ['s100', '番茄農場主', '完成 100 次專注'],
    ['deep', '心流潛水員', '一次專注 45 分鐘以上'], ['early', '晨光研究員', '早上 8 點前完成專注'], ['night', '星夜守望者', '晚上 11 點後完成專注'],
    ['streak7', '七日連續', '連續 7 天都有專注'], ['task50', '任務達人', '完成 50 個任務'], ['boss', '討伐者', '打倒一隻每月 BOSS'],
    ['h10', '十小時', '累計專注 10 小時'], ['h100', '百小時', '累計專注 100 小時'], ['mixer', '調音師', '存一組自己的環境音配方']];

  var listeners = [];
  function now() { return Date.now(); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function monKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1); }
  // 週一開始的那一天當這週的代號
  function weekKey(d) { d = new Date(d instanceof Date ? d.getTime() : d == null ? now() : d); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dayKey(d); }
  function addDays(k, n) { var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + n); return dayKey(d); }
  function uid() { return Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4); }
  function find(L, id) { for (var i = 0; i < L.length; i++) if (L[i][0] === id) return L[i]; return null; }
  function clamp(v, a, b) { v = +v; if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }

  function blank() {
    var t = now();
    var task = function (n, cat, min, rep) { return { id: uid(), t: n, cat: cat, min: min, rep: rep, pri: 1, sub: [], done: {}, doneAt: 0, at: t, arch: false }; };
    var hab = function (n) { return { id: uid(), n: n, m: {}, rest: {} }; };
    return {
      v: 1, born: t,
      me: { name: '冒險者', job: 'scholar', exp: 0, gem: 0, badges: {}, tasks: 0, pet: 'cat', scene: 'rain', owned: { rain: 1, cafe: 1, cat: 1 } },
      cfg: { mode: 'classic', free: 30, freeUp: true, sb: 5, lb: 15, every: 4, auto: true, autoFocus: false, goal: 50, cat: 'study',
        guard: 'light', style: 'hand', chime: true, vib: true, notify: false, stamp: 'stamp', comp: '', cmode: 'quiet' },
      t: null,
      tasks: [task('背日文單字', 'lang', 15, 'daily'), task('JLPT 閱讀練習', 'study', 25, 'daily'), task('完成角色立繪草稿', 'art', 25, 'once'),
        task('開發餘溫新功能', 'dev', 25, 'once'), task('寫一篇日記', 'write', 0, 'daily'), task('補充水分', 'life', 0, 'daily'), task('準備休息', 'life', 0, 'daily')],
      habits: [hab('背單字'), hab('閱讀'), hab('整理桌面'), hab('休息放鬆')],
      log: [], days: {}, goals: {}, weeks: {},
      boss: null, bossWon: {},
      mix: { tr: {}, pan: {}, master: 80, presets: [] },
      seen: 0
    };
  }

  function norm(s) {
    var b = blank();
    if (!s || typeof s !== 'object' || s.v !== 1) return b;
    ['me', 'cfg', 'mix'].forEach(function (k) { s[k] = Object.assign({}, b[k], s[k] && typeof s[k] === 'object' ? s[k] : {}); });
    s.me.badges = s.me.badges || {}; s.me.owned = Object.assign({ rain: 1, cafe: 1, cat: 1 }, s.me.owned || {});
    ['tasks', 'habits', 'log'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    ['days', 'goals', 'weeks', 'bossWon'].forEach(function (k) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; });
    if (!Array.isArray(s.mix.presets)) s.mix.presets = [];
    s.mix.tr = s.mix.tr || {}; s.mix.pan = s.mix.pan || {};
    return s;
  }
  function load() { var s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; } return norm(s); }
  function save(s) {
    if (s.log.length > 1500) s.log = s.log.slice(-1500);
    try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  // ---------- 等級 ----------
  function need(lv) { return Math.round((50 + 37.5 * lv) / 10) * 10; }
  function level(exp) {
    var lv = 1, left = Math.max(0, Math.floor(+exp || 0));
    while (lv < 100 && left >= need(lv)) { left -= need(lv); lv++; }
    return { lv: lv, cur: lv >= 100 ? need(99) : left, need: lv >= 100 ? need(99) : need(lv), tier: TIERS[Math.min(9, Math.floor((lv - 1) / 10))], max: lv >= 100 };
  }
  function title(s) { var j = find(JOBS, s.me.job) || JOBS[0], L = level(s.me.exp); return { lv: L.lv, name: j[1], tier: L.tier, text: 'Lv.' + L.lv + ' ' + j[1] }; }

  // ---------- 計時 ----------
  function phaseMin(s, ph, mode) {
    if (ph === 'short') return s.cfg.sb;
    if (ph === 'long') return s.cfg.lb;
    if (mode === 'free') return s.cfg.free;
    var m = find(MODES, mode || s.cfg.mode); return m ? m[2] : 25;
  }
  function elapsed(t, at) { if (!t) return 0; return (t.acc || 0) + (t.from ? Math.max(0, (at || now()) - t.from) : 0); }
  function remain(t, at) { if (!t) return 0; return t.up ? 0 : Math.max(0, t.dur - elapsed(t, at)); }
  function running(t) { return !!(t && t.from); }
  function fresh(s, ph, mode) {
    mode = mode || s.cfg.mode;
    var up = ph === 'focus' && mode === 'free' && s.cfg.freeUp;
    return { ph: ph, mode: mode, up: up, dur: up ? 0 : phaseMin(s, ph, mode) * MIN, acc: 0, from: 0, s: 0, task: s.t ? s.t.task : '', cat: s.t ? s.t.cat : s.cfg.cat, cyc: s.t ? s.t.cyc || 0 : 0, away: 0, awayMs: 0, last: s.t ? s.t.last : null };
  }

  function jobMatch(s, cat) { var j = find(JOBS, s.me.job); if (!j) return 1; if (j[0] === 'traveler') return 1.1; return j[3].indexOf(cat) >= 0 ? 1.2 : 1; }
  function gain(s, exp, gem, ev, why) {
    exp = Math.round(exp); gem = Math.round(gem);
    var before = level(s.me.exp).lv;
    s.me.exp = Math.max(0, s.me.exp + exp); s.me.gem = Math.max(0, s.me.gem + gem);
    var after = level(s.me.exp).lv;
    if (ev && (exp || gem)) ev.push({ k: 'gain', exp: exp, gem: gem, why: why });
    if (ev && after > before) ev.push({ k: 'lv', lv: after, outfit: Math.floor((after - 1) / 10) > Math.floor((before - 1) / 10) });
  }
  function badge(s, id, ev) { if (s.me.badges[id]) return; s.me.badges[id] = now(); var b = find(BADGES, id); if (ev && b) ev.push({ k: 'badge', id: id, n: b[1] }); }
  function streak(s, k) { var n = 0; k = k || dayKey(); if (!(s.days[k] && s.days[k].m)) k = addDays(k, -1); while (s.days[k] && s.days[k].m > 0) { n++; k = addDays(k, -1); } return n; }
  function totalMin(s) { var t = 0; for (var k in s.days) t += s.days[k].m || 0; return t; }
  function sessions(s) { var t = 0; for (var k in s.days) t += s.days[k].n || 0; return t; }

  // 記一筆專注；min 用實際跑了幾分鐘（可以有小數，存一位）
  function record(s, t, endAt, ok, ev) {
    var ms = t.up ? elapsed(t, endAt) : Math.min(t.dur, elapsed(t, endAt)), min = Math.round(ms / MIN * 10) / 10;
    if (min < 1) return null;
    var cat = t.cat || s.cfg.cat, task = t.task ? s.tasks.filter(function (x) { return x.id === t.task; })[0] : null;
    if (task) cat = task.cat;
    var k = dayKey(endAt), d = s.days[k] || (s.days[k] = { m: 0, n: 0, c: {} });
    d.m = Math.round((d.m + min) * 10) / 10; d.n++; d.c[cat] = Math.round(((d.c[cat] || 0) + min) * 10) / 10;
    s.log.push({ s: endAt - ms, e: endAt, m: min, mode: t.mode, cat: cat, task: task ? task.t : '', ok: !!ok, away: t.away || 0 });
    var fm = Math.floor(min);
    gain(s, fm * jobMatch(s, cat), Math.floor(fm / 5), ev, '專注 ' + fm + ' 分鐘');
    hitBoss(s, fm, ev, '專注 ' + fm + ' 分鐘');
    // 徽章
    var h = new Date(endAt).getHours(), n = sessions(s), tm = totalMin(s);
    badge(s, 'first', ev); if (n >= 10) badge(s, 's10', ev); if (n >= 100) badge(s, 's100', ev);
    if (min >= 45) badge(s, 'deep', ev); if (h < 8 && h >= 4) badge(s, 'early', ev); if (h >= 23 || h < 4) badge(s, 'night', ev);
    if (streak(s, k) >= 7) badge(s, 'streak7', ev); if (tm >= 600) badge(s, 'h10', ev); if (tm >= 6000) badge(s, 'h100', ev);
    // 每日目標、每週挑戰（一天／一週只給一次）
    if (d.m >= s.cfg.goal && !s.goals[k]) { s.goals[k] = 1; gain(s, 30, 10, ev, '達成今天的專注目標'); if (ev) ev.push({ k: 'goal' }); }
    var wk = weekKey(endAt), days = 0;
    for (var i = 0; i < 7; i++) { var dd = s.days[addDays(wk, i)]; if (dd && dd.m > 0) days++; }
    if (days >= 5 && !s.weeks[wk]) { s.weeks[wk] = 1; gain(s, 100, 30, ev, '每週挑戰：這週專注滿 5 天'); }
    return min;
  }

  // 把已經到點的段落結算掉（可能一次結算好幾段：例如開著頁面，休息自動接專注）
  function settle(s, at, ev) {
    at = at || now(); var guard = 0;
    while (s.t && !s.t.up && s.t.from && elapsed(s.t, at) >= s.t.dur && guard++ < 6) {
      var t = s.t, endAt = t.from + (t.dur - (t.acc || 0)), min = Math.round(t.dur / MIN);
      var watching = at - endAt < 90000, next, info = { ph: t.ph, at: endAt, min: min, exp0: s.me.exp, gem0: s.me.gem };
      if (t.ph === 'focus') {
        record(s, t, endAt, true, ev);
        var cyc = (t.cyc || 0) + 1;
        next = cyc % Math.max(1, s.cfg.every) === 0 ? 'long' : 'short';
        s.t = fresh(s, next, t.mode); s.t.cyc = cyc;
        if (s.cfg.auto && watching) { s.t.from = endAt; s.t.s = endAt; }
      } else {
        s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'long' ? 0 : t.cyc || 0;
        if (s.cfg.auto && s.cfg.autoFocus && watching) { s.t.from = endAt; s.t.s = endAt; }
      }
      info.exp = s.me.exp - info.exp0; info.gem = s.me.gem - info.gem0;
      s.t.last = info;
      if (ev) ev.push({ k: 'done', ph: t.ph, min: min, next: s.t.ph, auto: !!s.t.from, late: !watching });
    }
    // 換月了：上個月的挑戰收起來（沒打完也不會怎樣）
    if (s.boss && s.boss.m !== monKey(at) && !s.boss.won) { s.boss.ended = true; }
    return s;
  }

  // ---------- 任務 ----------
  function occKey(task, at) { return task.rep === 'weekly' ? weekKey(at) : dayKey(at); }
  function taskDone(task, at) { return task.rep === 'once' ? !!task.doneAt : !!(task.done && task.done[occKey(task, at)]); }
  function todayTasks(s, at) {
    var k = dayKey(at);
    return s.tasks.filter(function (x) { return !x.arch && (x.rep !== 'once' || !x.doneAt || dayKey(x.doneAt) === k); });
  }
  function toggleTask(s, id, ev) {
    var x = s.tasks.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var on = !taskDone(x, now());
    if (x.rep === 'once') x.doneAt = on ? now() : 0; else { x.done = x.done || {}; var k = occKey(x, now()); if (on) x.done[k] = 1; else delete x.done[k]; trimDone(x); }
    s.me.tasks = Math.max(0, (s.me.tasks || 0) + (on ? 1 : -1));
    gain(s, on ? 10 : -10, on ? 2 : -2, ev, on ? '完成任務「' + x.t + '」' : '');
    if (on) { hitBoss(s, 10, ev, '完成任務'); if (s.me.tasks >= 50) badge(s, 'task50', ev); if (ev) ev.push({ k: 'task', t: x.t }); }
    else if (s.boss && !s.boss.won && !s.boss.ended) s.boss.hp = Math.min(s.boss.max, s.boss.hp + 10);
  }
  function trimDone(x) { var ks = Object.keys(x.done).sort(); while (ks.length > 120) delete x.done[ks.shift()]; }

  // ---------- 每月 BOSS ----------
  function bossOf(at) { return BOSSES[new Date(at || now()).getMonth()]; }
  function startBoss(s, len) {
    len = [7, 14, 21, 30].indexOf(+len) >= 0 ? +len : 14;
    var b = bossOf(), max = len * 50;
    s.boss = { m: monKey(), len: len, max: max, hp: max, start: dayKey(), n: b[0], won: false, ended: false, hits: 0 };
  }
  function hitBoss(s, dmg, ev, why) {
    var b = s.boss; if (!b || b.won || b.ended || !dmg) return;
    if (b.m !== monKey()) { b.ended = true; return; }
    b.hp = Math.max(0, b.hp - dmg); b.hits++;
    if (ev) ev.push({ k: 'hit', dmg: dmg, why: why });
    if (b.hp <= 0) { b.won = true; s.bossWon[b.m] = b.n; gain(s, 500, 100, ev, '打倒 ' + b.n); badge(s, 'boss', ev); if (ev) ev.push({ k: 'boss', n: b.n }); }
  }
  function bossDay(s, at) { var b = s.boss; if (!b) return 0; var p = b.start.split('-'), d0 = new Date(+p[0], +p[1] - 1, +p[2]).getTime(); return Math.floor(((at || now()) - d0) / 86400000) + 1; }

  // ---------- 動作（頁面和組件都走這裡） ----------
  function act(name, arg) {
    var s = load(), ev = [], at = now();
    settle(s, at, ev);
    var t = s.t;
    switch (name) {
      case 'start': {   // arg: {mode, task, cat, ph}
        arg = arg || {};
        if (running(t)) break;
        if (t && (t.acc || 0) > 0 && !arg.mode) { t.from = at; break; }   // 暫停中：繼續
        var mode = arg.mode || (t && t.ph === 'focus' ? t.mode : null) || s.cfg.mode;
        if (arg.mode) s.cfg.mode = arg.mode;
        var ph = arg.ph || (t && !arg.mode ? t.ph : 'focus');
        s.t = fresh(s, ph, mode); if (t) { s.t.cyc = t.cyc || 0; s.t.last = t.last; }
        if (arg.task !== undefined) s.t.task = arg.task; if (arg.cat) s.t.cat = arg.cat;
        s.t.from = at; s.t.s = at;
        break;
      }
      case 'pause': if (running(t)) { t.acc = elapsed(t, at); t.from = 0; } break;
      case 'resume': if (t && !running(t)) t.from = at; break;
      case 'toggle': return act(running(t) ? 'pause' : 'start', arg);
      case 'skip': {    // 跳過這一段：專注跑過的時間照樣記（滿 1 分鐘），直接進下一段
        if (!t) break;
        if (t.ph === 'focus') {
          record(s, t, at, t.up, ev);
          var cyc = (t.cyc || 0) + 1, nx = cyc % Math.max(1, s.cfg.every) === 0 ? 'long' : 'short';
          s.t = fresh(s, nx, t.mode); s.t.cyc = cyc;
        } else { s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'long' ? 0 : t.cyc || 0; }
        s.t.last = t.last;
        if (s.cfg.auto && (s.t.ph !== 'focus' || s.cfg.autoFocus)) { s.t.from = at; s.t.s = at; }
        break;
      }
      case 'stop': {    // 結束：專注跑過的時間照樣記，回到待機
        if (!t) break;
        if (t.ph === 'focus') { var m = record(s, t, at, t.up, ev); if (m) ev.push({ k: 'done', ph: 'focus', min: Math.floor(m), next: 'focus', stop: true }); }
        s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'focus' ? t.cyc || 0 : t.cyc || 0; s.t.last = t.last;
        break;
      }
      case 'mode': if (!running(t) && find(MODES, arg)) { s.cfg.mode = arg; if (!t || t.ph === 'focus') { s.t = fresh(s, 'focus', arg); if (t) s.t.cyc = t.cyc || 0; } } break;
      case 'bind': if (s.t) { s.t.task = arg || ''; } else { s.t = fresh(s, 'focus'); s.t.task = arg || ''; } break;
      case 'cat': s.cfg.cat = arg; if (s.t) s.t.cat = arg; break;
      case 'away': if (running(t) && t.ph === 'focus') { t.away = (t.away || 0) + 1; t.awayMs = (t.awayMs || 0) + (+arg || 0); } break;
      case 'task': toggleTask(s, arg, ev); break;
      case 'boss': startBoss(s, arg); break;
      case 'seen': if (s.t && s.t.last) s.t.last.seen = 1; break;
      default: break;
    }
    save(s); emit(s, ev);
    return { s: s, ev: ev };
  }
  // 自由改資料（設定、任務清單、習慣、混音……）：fn(s, ev)
  function update(fn) { var s = load(), ev = []; settle(s, now(), ev); fn(s, ev); save(s); emit(s, ev); return { s: s, ev: ev }; }
  function get() { var s = load(), ev = []; settle(s, now(), ev); if (ev.length) { save(s); emit(s, ev); } return s; }
  function emit(s, ev) { listeners.slice().forEach(function (f) { try { f(s, ev || []); } catch (e) { console.warn('[timelab]', e); } }); }
  function on(fn) {
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  // 別的畫面（桌面組件／App）改了：重新讀
  window.addEventListener('storage', function (e) { if (e.key === null || /(^|:)warmth\.timelab\.v1$/.test(String(e.key))) emit(load(), []); });

  window.YWTimeLab = {
    KEY: KEY, MODES: MODES, CATS: CATS, JOBS: JOBS, TIERS: TIERS, BOSSES: BOSSES, SCENES: SCENES, PETS: PETS, BADGES: BADGES,
    load: load, save: save, get: get, act: act, update: update, on: on, norm: norm, blank: blank,
    elapsed: elapsed, remain: remain, running: running, phaseMin: phaseMin, level: level, need: need, title: title,
    dayKey: dayKey, weekKey: weekKey, monKey: monKey, addDays: addDays, uid: uid, find: find, clamp: clamp,
    taskDone: taskDone, todayTasks: todayTasks, streak: streak, totalMin: totalMin, sessions: sessions, bossOf: bossOf, bossDay: bossDay,
    installed: function () { try { var a = JSON.parse(localStorage.getItem('warmth.market.builtin') || '[]'); return Array.isArray(a) && a.indexOf('timelab') >= 0; } catch (e) { return false; } }
  };
})();

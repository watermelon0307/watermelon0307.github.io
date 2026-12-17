/* 心情日曆的資料（window.YWMoodStore）
 *
 * 兩份不同的心情，各自一個來源，不另建第三份：
 * 1. 你自己的心情：存在這台裝置的 localStorage「warmth.mood.v1」，心情日曆（Mood.dc.html）寫、聊天的心情面板讀。
 *    格式 { v:1, days:{ 'YYYY-MM-DD': { mood:0–7, note:'…', lock:bool, at:最後修改時間 } } }。
 *    多重身分：yw-idn.js 自動把鍵換成各身分自己的（小號是 idn:<id>:warmth.mood.v1），不在雲端存檔的排除清單裡，照常同步。
 *    最多 MAX 天；滿了就不再新增並照實說（不默默丟掉舊的），已經有的那一天照樣可以改。
 *    整份讀不懂的舊資料：下次寫入前先整份另存 warmth.mood.v1.bak，不直接蓋掉；讀不懂的某幾天、不認得的欄位原樣留在存檔裡。
 * 2. TA 的模擬心情：不在這裡存。每天取 WarmthState（os/state-engine.js，IndexedDB 的狀態快照，保留 90 天）
 *    當天最後一筆快照，五個基礎情緒（喜悅、悲傷、憤怒、驚訝、平靜）裡最高的那一項。沒有快照的日子就是沒有。
 *
 *   YWMoodStore.MOODS                  你的八種心情（名字、顏色；順序跟 Mood.dc.html 一樣）
 *   YWMoodStore.month(y, m0)           → { 日: 紀錄 }（m0 從 0 起算）
 *   YWMoodStore.get(y, m0, d)          → 紀錄或 null
 *   YWMoodStore.set(y, m0, d, rec)     → { ok, rec } 或 { ok:false, code:'cap'|'future'|'bad'|'storage', text }
 *   YWMoodStore.remove(y, m0, d)       → { ok } 或 { ok:false, code:'storage', text }
 *   YWMoodStore.status()               → { count, max, full, near }
 *   YWMoodStore.on(fn)                 這一頁或別的分頁改了就呼叫；回傳取消函式
 *   YWMoodStore.sim.days(cid, y, m0)   → Promise<{ ok:true, days:{ 日: { key, zh, c, v, at } } } | { ok:false, why }>
 *   YWMoodStore.sim.pick(values)       快照的 24 項數值 → 最高的基礎情緒 { key, zh, c, v }，沒有就 null
 */
(function () {
  'use strict';
  if (window.YWMoodStore) return;

  var KEY = 'warmth.mood.v1';
  var MAX = 1500;            // 大約四年；雲端存檔會上傳整個 localStorage，不讓它無限長
  var NEAR = 30;             // 剩不到 30 天時先提醒
  var NOTE = 60;             // 一句話的長度（跟輸入框一樣）
  var MOODS = [
    { name: '開心', c: '#F7D35C' }, { name: '心動', c: '#F5A9BC' }, { name: '平靜', c: '#A8D49A' }, { name: '想念', c: '#C3B3EE' },
    { name: '疲倦', c: '#AEBCDD' }, { name: '難過', c: '#96C8EC' }, { name: '生氣', c: '#F08A68' }, { name: '煩躁', c: '#B5B8C6' }
  ];
  var listeners = [], bakDone = false;

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(y, m0, d) { return y + '-' + p2(m0 + 1) + '-' + p2(d); }
  function validDay(y, m0, d) {
    if (!(y >= 1970 && y <= 9999) || !(m0 >= 0 && m0 <= 11) || !(d >= 1 && d <= 31)) return false;
    var t = new Date(y, m0, d);
    return t.getFullYear() === y && t.getMonth() === m0 && t.getDate() === d;
  }
  function isFuture(y, m0, d) {
    var n = new Date();
    return new Date(y, m0, d).getTime() > new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  }
  function norm(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    var mood = Math.floor(Number(r.mood));
    if (!(mood >= 0 && mood < MOODS.length)) return null;
    // 之後的版本多加的欄位原樣留著（退回舊版再存也不會弄丟）
    return Object.assign({}, r, { mood: mood, note: String(r.note == null ? '' : r.note).slice(0, NOTE), lock: !!r.lock, at: Math.max(0, Number(r.at) || 0) });
  }
  var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  function read() {
    var raw = null, o = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) { try { o = JSON.parse(raw); } catch (e) { o = null; } }
    var ok = !!o && typeof o === 'object' && !!o.days && typeof o.days === 'object' && !Array.isArray(o.days);
    var days = {}, keep = {}, extra = {};
    if (ok) Object.keys(o.days).forEach(function (k) {
      var m = DAY_RE.exec(k), r = norm(o.days[k]);
      // 讀不懂的那幾天（例如之後的版本多了新的心情）：不顯示，但原樣留在存檔裡
      if (!m || !r || !validDay(+m[1], +m[2] - 1, +m[3])) { keep[k] = o.days[k]; return; }
      days[k] = r;
    });
    if (ok) Object.keys(o).forEach(function (k) { if (k !== 'v' && k !== 'days') extra[k] = o[k]; });
    // 整份讀不懂的舊資料：下次寫入前先另存一份，不默默丟掉
    return { days: days, keep: keep, extra: extra, bad: raw && !ok ? raw : '' };
  }
  function write(st) {
    try {
      // 整份另存（不截斷）；存不下就整個不寫，原本的資料留著
      if (st.bad && !bakDone) { localStorage.setItem(KEY + '.bak', st.bad); bakDone = true; }
      localStorage.setItem(KEY, JSON.stringify(Object.assign({}, st.extra || {}, { v: 1, days: Object.assign({}, st.keep || {}, st.days) })));
    } catch (e) {
      return { ok: false, code: 'storage', text: '沒有存起來：這台裝置的空間不足，或瀏覽器不讓網頁存資料' };
    }
    emit();
    return { ok: true };
  }
  function emit() { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { /* 略過 */ } }); }
  function copy(r) { return r ? { mood: r.mood, note: r.note, lock: r.lock, at: r.at } : null; }

  function month(y, m0) {
    var days = read().days, out = {}, pre = y + '-' + p2(m0 + 1) + '-';
    Object.keys(days).forEach(function (k) { if (k.indexOf(pre) === 0) out[+k.slice(pre.length)] = copy(days[k]); });
    return out;
  }
  function get(y, m0, d) { return copy(read().days[keyOf(y, m0, d)] || null); }
  function set(y, m0, d, rec) {
    if (!validDay(y, m0, d)) return { ok: false, code: 'bad', text: '日期不對，沒有存' };
    if (isFuture(y, m0, d)) return { ok: false, code: 'future', text: '還沒到這一天，不能先記' };
    var st = read(), k = keyOf(y, m0, d);
    var r = norm(Object.assign({}, st.days[k] || {}, { mood: rec && rec.mood, note: rec && String(rec.note || '').trim(), lock: rec && rec.lock, at: Date.now() }));
    if (!r) return { ok: false, code: 'bad', text: '先選一個心情' };
    if (!st.days[k] && Object.keys(st.days).length >= MAX) return { ok: false, code: 'cap', text: '心情日曆最多存 ' + MAX + ' 天，已經滿了。先刪掉一些舊的紀錄，才能記新的一天' };
    // 這一天原本有一筆讀不懂的紀錄：換掉之前先收進 replaced，不默默蓋掉
    if (st.keep[k] !== undefined) { st.extra.replaced = Object.assign({}, st.extra.replaced || {}); st.extra.replaced[k] = st.keep[k]; delete st.keep[k]; }
    st.days[k] = r;
    var w = write(st);
    return w.ok ? { ok: true, rec: copy(r) } : w;
  }
  function remove(y, m0, d) {
    var st = read(), k = keyOf(y, m0, d);
    if (!st.days[k]) return { ok: true };
    delete st.days[k];
    delete st.keep[k];
    return write(st);
  }
  function status() {
    var n = Object.keys(read().days).length;
    return { count: n, max: MAX, full: n >= MAX, near: n >= MAX - NEAR };
  }
  function on(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  // 別的分頁（或雲端存檔還原）改了：小號的鍵有 idn:… 前綴
  var KEY_RE = /(^|:)warmth\.mood\.v1$/;
  try { window.addEventListener('storage', function (e) { if (!e || !e.key || KEY_RE.test(e.key)) emit(); }); } catch (e) { /* 略過 */ }

  // ---------- TA 的模擬心情：WarmthState 的快照 ----------
  var BASIC = ['delight', 'sadness', 'anger', 'surprise', 'serenity'];
  function engine() { return window.WarmthState || null; }
  function pick(values) {
    var WS = engine();
    if (!WS || !WS.BY || !Array.isArray(values)) return null;
    var best = null;
    BASIC.forEach(function (k) {
      var d = WS.BY[k], v = d ? Number(values[d.i]) : NaN;
      if (!isFinite(v)) return;
      if (!best || v > best.v) best = { key: k, zh: d.zh, c: d.c, v: Math.round(v) };
    });
    return best;
  }
  function days(cid, y, m0) {
    var WS = engine();
    if (!cid) return Promise.resolve({ ok: false, why: 'none' });
    if (!WS) return Promise.resolve({ ok: false, why: 'engine' });
    var from = new Date(y, m0, 1).getTime(), to = new Date(y, m0 + 1, 1).getTime() - 1;
    // readHistory 讀不到（私密瀏覽、清掉網站資料、換了身分）會丟錯：跟「這個月沒有快照」分開講
    var q = typeof WS.readHistory === 'function' ? WS.readHistory(cid, from, to) : WS.history(cid, from, to);
    return Promise.resolve(q).then(function (rows) {
      var out = {};
      (Array.isArray(rows) ? rows : []).forEach(function (row) {
        if (!row || row.cid !== cid || !(row.at >= from && row.at <= to)) return;
        var p = pick(row.v);
        if (!p) return;
        var day = new Date(row.at).getDate();
        if (!out[day] || out[day].at <= row.at) { p.at = row.at; out[day] = p; }   // 當天最後一筆
      });
      return { ok: true, days: out };
    }, function () { return { ok: false, why: 'store' }; });
  }

  window.YWMoodStore = {
    KEY: KEY, MAX: MAX, MOODS: MOODS,
    keyOf: keyOf, month: month, get: get, set: set, remove: remove, status: status, on: on,
    sim: { pick: pick, days: days }
  };
})();

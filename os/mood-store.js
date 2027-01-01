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
 *   YWMoodStore.set(y, m0, d, rec, expected?) → { ok, rec } 或 { ok:false, code, text }
 *   YWMoodStore.remove(y, m0, d, expected?) → { ok } 或 { ok:false, code, text }
 *   expected 可傳進編輯時的 get() 結果。null 表示新增，內容已變更則保留對方的紀錄。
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
  var listeners = [];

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
    return Object.assign(Object.create(null), r, { mood: mood, note: String(r.note == null ? '' : r.note).slice(0, NOTE), lock: !!r.lock, at: Math.max(0, Number(r.at) || 0) });
  }
  var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  // Keep one bounded, page-local parse. The actual storage value still
  // decides every read (a restore can have the same size and timestamp).
  // Never retain a caller's mutable copy or reuse the cache after a failed read.
  var cache = null;
  function forget() { cache = null; }
  function current() {
    try { return !window.YWIdn || !window.YWIdn.isCurrent || window.YWIdn.isCurrent(); }
    catch (e) { return false; }
  }
  function unavailable() {
    return { ok: false, code: 'storage', text: '暫時讀不到心情紀錄，請確認登入身分與瀏覽器儲存權限後再試。' };
  }
  function changed() {
    return { ok: false, code: 'changed', text: '這天的紀錄已變更。請先複製想保留的文字，再關閉並重新開啟這一天。' };
  }
  function remember(st) {
    cache = st.raw && st.raw.length <= 1024 * 1024 && !st.bad &&
      !(window.document && window.document.hidden) ? st : null;
    return st;
  }
  function read() {
    var raw, file;
    try {
      if (!current()) throw new Error();
      raw = localStorage.getItem(KEY);
    } catch (e) {
      forget();
      return { days: {}, count: 0, error: unavailable() };
    }
    if (cache && cache.raw === raw) return cache;
    forget();
    if (raw !== null) { try { file = JSON.parse(raw); } catch (e) {} }
    var ok = file && file.days && typeof file.days === 'object' && !Array.isArray(file.days);
    // Preserve all source records verbatim in the document. Normalisation
    // is for the screen only, never for rewriting other dates.
    var st = { raw: raw, file: ok ? file : { v: 1, days: {} },
      bad: !ok && raw !== null, days: Object.create(null), count: 0 };
    if (ok) {
      if (file.v != null && file.v !== 1) st.error = {
        ok: false, code: 'version', text: '這份心情紀錄使用其他版本。請更新餘溫再編輯，原檔已保留。'
      };
      Object.keys(file.days).forEach(function (k) {
        var m = DAY_RE.exec(k), r;
        if (!m || !validDay(+m[1], +m[2] - 1, +m[3])) return;
        try { r = norm(file.days[k]); } catch (e) { return; }
        if (r) { st.days[k] = r; st.count++; }
      });
    }
    return remember(st);
  }
  // Keep existing rescue copies, even across reloads. A full backup
  // area must not cause an old backup or the current data to be replaced.
  function preserve(raw) {
    for (var i = 1; i <= 3; ++i) {
      var key = KEY + '.bak' + (i === 1 ? '' : '.' + i);
      var prior = localStorage.getItem(key);
      if (prior === raw) return true;
      if (prior === null) {
        localStorage.setItem(key, raw);
        return localStorage.getItem(key) === raw;
      }
    }
    return false;
  }
  function write(st) {
    try {
      if (!current()) return unavailable();
      if (st.bad && !preserve(st.raw)) return {
        ok: false, code: 'storage', text: '無法備份原本的心情紀錄。請先匯出資料，原檔已保留。'
      };
      st.file.v = 1;
      var next = JSON.stringify(st.file);
      if (!current() || localStorage.getItem(KEY) !== st.raw) return changed();
      localStorage.setItem(KEY, next);
      if (!current() || localStorage.getItem(KEY) !== next) return unavailable();
      st.raw = next;
      st.bad = false;
      remember(st);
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
    // Calendar keys are validated on read. Look up at most 31 slots.
    for (var d = 1; d <= 31; ++d) {
      var rec = days[pre + p2(d)];
      if (rec) out[d] = copy(rec);
    }
    return out;
  }
  function get(y, m0, d) { return copy(read().days[keyOf(y, m0, d)] || null); }
  // A picker supplies the record that it opened, or null for a new
  // day. Existing integrations without an expected value still work.
  function same(a, b) {
    return b === undefined || (!a && !b) ||
      !!(a && b && a.at === b.at && a.mood === b.mood && a.note === b.note && a.lock === b.lock);
  }
  function set(y, m0, d, rec, expected) {
    if (!validDay(y, m0, d)) return { ok: false, code: 'bad', text: '日期不對，沒有存' };
    if (isFuture(y, m0, d)) return { ok: false, code: 'future', text: '還沒到這一天，不能先記' };
    var st = read(), k = keyOf(y, m0, d);
    if (st.error) return Object.assign({}, st.error);
    if (!same(st.days[k], expected)) return changed();
    var r = norm(Object.assign(Object.create(null), st.days[k] || {}, {
      mood: rec && rec.mood, note: rec && String(rec.note || '').trim(), lock: rec && rec.lock, at: Date.now()
    }));
    if (!r) return { ok: false, code: 'bad', text: '先選一個心情' };
    if (!st.days[k] && st.count >= MAX) return { ok: false, code: 'cap', text: '心情日曆最多存 ' + MAX + ' 天，已經滿了。先刪掉一些舊的紀錄，才能記新的一天' };
    // Mutate only detached state. A quota error must leave reads unchanged.
    forget();
    if (!st.days[k]) {
      if (Object.prototype.hasOwnProperty.call(st.file.days, k)) {
        var old = st.file.replaced;
        if (old != null && (typeof old !== 'object' || Array.isArray(old) ||
            Object.prototype.hasOwnProperty.call(old, k))) {
          return { ok: false, code: 'version', text: '這一天有無法辨識的舊紀錄與備份，已保留原檔。' };
        }
        st.file.replaced = old || {};
        st.file.replaced[k] = st.file.days[k];
      }
      st.count++;
    }
    st.file.days[k] = st.days[k] = r;
    var w = write(st);
    return w.ok ? { ok: true, rec: copy(r) } : w;
  }
  function remove(y, m0, d, expected) {
    if (!validDay(y, m0, d)) return { ok: false, code: 'bad', text: '日期不對，沒有刪除' };
    var st = read(), k = keyOf(y, m0, d);
    if (st.error) return Object.assign({}, st.error);
    if (!same(st.days[k], expected)) return changed();
    if (!st.days[k]) return st.bad ? unavailable() : { ok: true };
    forget();
    delete st.file.days[k];
    delete st.days[k];
    st.count--;
    return write(st);
  }
  function status() {
    var st = read(), n = st.count;
    var view = { count: n, max: MAX, full: n >= MAX, near: n >= MAX - NEAR };
    if (st.error) view.error = st.error.text;
    return view;
  }
  function on(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  // 別的分頁（或雲端存檔還原）改了：小號的鍵有 idn:… 前綴
  var KEY_RE = /(^|:)warmth\.mood\.v1$/;
  try { window.addEventListener('storage', function (e) { if (!e || !e.key || KEY_RE.test(e.key)) { forget(); emit(); } }); } catch (e) { /* 略過 */ }

  if (window.addEventListener) window.addEventListener('pagehide', forget);
  if (window.document && window.document.addEventListener) {
    window.document.addEventListener('wos:hidden', forget);
    window.document.addEventListener('visibilitychange', function () { if (window.document.hidden) forget(); });
  }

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
    keyOf: keyOf, month: month, get: get, set: set, remove: remove, same: same, status: status, on: on,
    sim: { pick: pick, days: days }
  };
})();

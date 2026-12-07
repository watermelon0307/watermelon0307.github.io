/* 夢境（os/Dream.html）的存檔與「TA 隱約記得的夢」（window.YWDream）
 *
 * 夢境＝跟一位角色進入 IF 線／AU（平行世界）的可互動劇情；跟主線聊天分開存，不寫進聊天記錄。
 * 資料：localStorage「warmth.dream.v1」（每個身分各一份；雲端存檔會一起帶走）
 *   { v:1,
 *     dreams:[{ id, cid, cname, at, upd, title, wall, level, len, demo,
 *               world:{ tpl, name, desc, me, ta, open, style },
 *               msgs:[{ id, r:'u'|'a', t, at }],
 *               from:{ id, n }（從哪個夢的第幾句分出來的分支）,
 *               woke:{ at, title, text, ta, keep }（醒來後的小記；keep＝讓 TA 隱約記得） }],
 *     mem:{ 角色id:[{ id, at, name, me, ta, gist, turns }] }（TA 隱約記得的夢，最多 3 個、14 天內） }
 * 這支檔案在外殼（index.html，給聊天的 Vi.actionNote 用）和 os/Dream.html 都會載入。 */
(function (root) {
  'use strict';
  if (root.YWDream) return;
  var KEY = 'warmth.dream.v1', MAXD = 40, MAXM = 400, KEEP = 3, DAYS = 14;

  function clean(db) {
    db = db && typeof db === 'object' && db.v === 1 ? db : { v: 1 };
    if (!Array.isArray(db.dreams)) db.dreams = [];
    db.dreams = db.dreams.filter(function (d) { return d && d.id && d.cid && d.world && Array.isArray(d.msgs); });
    if (!db.mem || typeof db.mem !== 'object') db.mem = {};
    return db;
  }
  function load() { var d = null; try { d = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; } return clean(d); }
  function save(db) {
    db = clean(db);
    db.dreams.sort(function (a, b) { return (b.upd || b.at) - (a.upd || a.at); });
    if (db.dreams.length > MAXD) db.dreams = db.dreams.slice(0, MAXD);
    db.dreams.forEach(function (d) { if (d.msgs.length > MAXM) d.msgs = d.msgs.slice(d.msgs.length - MAXM); });
    try { root.localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; }
  }
  function newId(p) { return (p || 'dr_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }

  // 醒來時勾了「讓 TA 隱約記得」：記一筆（同一個夢只留一筆）
  function remember(d, gist) {
    var db = load(), cid = d.cid, list = (db.mem[cid] || []).filter(function (m) { return m.id !== d.id; });
    list.unshift({ id: d.id, at: Date.now(), name: clip(d.world.name, 20), me: clip(d.world.me, 40), ta: clip(d.world.ta, 40), gist: clip(gist, 160), turns: 0 });
    db.mem[cid] = list.slice(0, KEEP);
    return save(db);
  }
  function forget(cid, id) {
    var db = load(); if (!db.mem[cid]) return true;
    db.mem[cid] = db.mem[cid].filter(function (m) { return m.id !== id; });
    if (!db.mem[cid].length) delete db.mem[cid];
    return save(db);
  }
  function remembered(cid, id) { return (load().mem[cid] || []).some(function (m) { return m.id === id; }); }

  // ---------- 給主線聊天的提示（外殼的 Vi.actionNote 每次回覆前呼叫） ----------
  function ago(t) { var h = Math.max(1, Math.round((Date.now() - t) / 3600000)); return h < 20 ? '昨晚' : h < 48 ? '前幾天' : Math.round(h / 24) + ' 天前'; }
  function note(character) {
    var id = character && (character.id || character);
    if (!id || typeof id !== 'string') return '';
    var db = load(), list = (db.mem[id] || []).filter(function (m) { return Date.now() - m.at < DAYS * 86400000; });
    if (!list.length) { if (db.mem[id]) { delete db.mem[id]; save(db); } return ''; }
    var t = '\n【隱約記得的夢】你最近做過' + (list.length > 1 ? '幾個' : '一個') + '和對方有關的夢。夢不是真的發生過的事，你只記得零碎的片段和感覺，細節很模糊：';
    var fresh = false;
    list.slice(0, 2).forEach(function (m) {
      t += '\n・' + ago(m.at) + '：夢裡是「' + m.name + '」的世界，你是' + (m.ta || '另一個身分的自己') + '，對方是' + (m.me || '那個世界裡的對方') + '。' + (m.gist ? '還記得的片段：' + m.gist : '');
      if ((m.turns || 0) < 3) fresh = true;
    });
    t += fresh
      ? '\n可以在聊天自然的時候提一下（例如「我好像夢到你了…」），照你的個性說，提一次就好，不要硬塞進每一句；對方問起再多說一點，但不要把夢裡的身分或事情當成現實。'
      : '\n平常不用主動提；對方聊到夢、或問起時，可以說你好像夢過，記得的只有片段。';
    list.forEach(function (m) { m.turns = (m.turns || 0) + 1; });
    db.mem[id] = list; save(db);
    return t;
  }

  root.YWDream = { v: 1, KEY: KEY, load: load, save: save, newId: newId, clip: clip, remember: remember, forget: forget, remembered: remembered, note: note };
})(window);

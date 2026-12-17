/* ANGEL.NET 2 房間引擎（yw-angel-room.js）：直播、電台、深夜故事、讀書會、聊天室共用的資料層
 *
 * 誰在用：index.app.js 的 ywAnRoomApp（/api/an/rooms…，緊接在 ywAnApp 後面，共用 ywAnD）。之後的直播、電台、深夜故事、讀書會
 * 只寫自己的內容生成和畫面，房間本身（開房、在場名單、禁言、檢舉、關房、軟刪除）都走這裡，不要各做一套。
 * 這個檔不碰網路、不碰 DOM、不呼叫模型，Node 也載得進來（tools/device-test/angel-room.test.js 用 node:sqlite 測）。
 * 要先載入 yw-angel.js（index.html 裡排在它後面；Node 裡會自己 require）。
 *
 * 資料表（yw-angel.js 的具名遷移步驟 an:mig:rooms，CREATE IF NOT EXISTS，不動任何舊表）
 *   an_rooms      id、kind（live 直播｜radio 電台｜story 深夜故事｜book 讀書會｜chat 聊天室）、host（帳號 id，'me' 是你）、title、
 *                 state（open｜closed）、community（主題社群 id，可空）、cfg（JSON：topic 主題、muted 禁言名單 {帳號: 時間}、
 *                 here 在場名單 {帳號: {at, why}}）、created_at、closed_at、deleted_at（軟刪除）
 *   an_room_msgs  id、room、author、text、gen（user 你寫的｜ai AI 生成｜sys 依資料整理）、basis（JSON：根據哪些事實 {facts:[…]}）、
 *                 kind（msg 一般｜sys 系統｜report 檢舉，ref 指向被檢舉的那則）、ref、created_at
 *
 * 規則
 * - 只有你（host 是 'me'）或你的角色（mine=1）當主持人的房間，你才能禁言、關房、刪除；主持人和你自己不能被禁言。
 * - 關掉的房間不能再加入、發言、禁言；檢舉照樣可以（事後發現也要能檢舉）。刪除是軟刪除：房間和訊息留在資料庫，匯出帶得走。
 * - 發言：你寫的一律 gen='user'；別的帳號必須在場（或是主持人）、沒被禁言，而且只能是 'ai'（要附 basis.facts）或 'sys'。
 *   這裡不生成任何內容；AI 帳號的話由之後的功能用角色自己的模型寫好再交進來。
 * - 檢舉：記一則 kind='report' 的訊息（誰檢舉、檢舉哪一則、理由），被檢舉的那則從畫面拿掉（資料還在，可以取消檢舉）。
 * - 封鎖的帳號：它的房間和訊息不出現在清單裡（和動態一樣）。
 * - 上限都會照實說，不會默默丟資料：同時開著的房間最多 MAX_OPEN 個、每個房間最多 MAX_MSGS 則訊息。
 *
 * D：和 yw-angel.js 一樣（db、now()、id(prefix)、crisis(text)…），由 index.app.js 的 ywAnD 準備。
 */
(function (G) {
  'use strict';

  var KINDS = ['live', 'radio', 'story', 'book', 'chat'];
  var KIND_LABEL = { live: '直播', radio: '電台', story: '深夜故事', book: '讀書會', chat: '聊天室' };
  var MAX_OPEN = 12, MAX_MSGS = 2000, HERE_TTL = 15 * 6e4, PAGE = 50;
  var STEP = {
    name: 'rooms',
    src: 'yw-angel-room.js',
    tables: ['an_rooms', 'an_room_msgs'],
    up: function (db) {
      db.raw.exec([
        "CREATE TABLE IF NOT EXISTS an_rooms (id TEXT PRIMARY KEY, kind TEXT NOT NULL, host TEXT NOT NULL, title TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', community TEXT, cfg TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, closed_at INTEGER, deleted_at INTEGER);",
        'CREATE INDEX IF NOT EXISTS idx_an_rooms_at ON an_rooms(created_at, id);',
        'CREATE INDEX IF NOT EXISTS idx_an_rooms_state ON an_rooms(state, deleted_at);',
        "CREATE TABLE IF NOT EXISTS an_room_msgs (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, gen TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '{}', kind TEXT NOT NULL DEFAULT 'msg', ref TEXT, created_at INTEGER NOT NULL);",
        'CREATE INDEX IF NOT EXISTS idx_an_room_msgs_room ON an_room_msgs(room, created_at, id);',
        'CREATE INDEX IF NOT EXISTS idx_an_room_msgs_ref ON an_room_msgs(ref) WHERE ref IS NOT NULL;'
      ].join('\n'));
    }
  };

  function core() {
    if (G && G.YWAngel) return G.YWAngel;
    if (typeof require === 'function') { try { return require('./yw-angel.js'); } catch (e) { return null; } }
    return null;
  }
  function N() {
    var n = core();
    if (!n || typeof n.addStep !== 'function') throw new Error('ANGEL.NET 引擎（yw-angel.js）還沒載入');
    n.addStep(STEP);   // 同一步重複登記沒關係
    return n;
  }
  function ensure(db) { return N().migrate(db); }
  (function () { var n = core(); if (n && typeof n.addStep === 'function') n.addStep(STEP); })();

  // ---------- 小工具 ----------
  function L() { return N().lib; }
  function J(s, d) { return L().json(s, d); }
  function clip(s, n) { return L().clip(s, n); }
  function cfgOf(r) {
    var c = J(r && r.cfg, {}) || {};
    return { topic: typeof c.topic === 'string' ? c.topic : '', muted: c.muted && typeof c.muted === 'object' ? c.muted : {}, here: c.here && typeof c.here === 'object' ? c.here : {} };
  }
  function putCfg(db, id, c) { db.run('UPDATE an_rooms SET cfg = ? WHERE id = ?', JSON.stringify(c), id); }
  function roomRow(db, id) {
    if (typeof id !== 'string' || !id || id.length > 120) return null;
    var r = db.get('SELECT * FROM an_rooms WHERE id = ?', id);
    return r && r.deleted_at == null ? r : null;
  }
  function account(db, id) { return db.get('SELECT * FROM an_accounts WHERE id = ?', id) || null; }
  function canManage(db, r) {
    if (r.host === 'me') return true;
    var a = account(db, r.host);
    return !!(a && a.mine && a.active);
  }
  function hereNow(r, c, now) {   // 在場名單：TTL 內有出現過的；AI 主持人在開著的房間裡一直算在場
    var out = {};
    Object.keys(c.here).forEach(function (k) { var h = c.here[k]; if (h && +h.at > now - HERE_TTL) out[k] = h; });
    if (r.state === 'open' && r.host !== 'me' && !out[r.host]) out[r.host] = { at: +r.created_at, why: '主持人' };
    return out;
  }
  function msgCount(db, id) { return Number((db.get("SELECT COUNT(*) AS n FROM an_room_msgs WHERE room = ? AND kind <> 'report'", id) || {}).n) || 0; }
  function err(text, status) { return { error: text, status: status || 400 }; }

  function roomView(db, r, now, acc, blocks) {
    var lib = L(), c = cfgOf(r), here = hereNow(r, c, now), cm = r.community ? db.get('SELECT id, name FROM an_communities WHERE id = ?', r.community) : null;
    acc = acc || lib.accounts(db, true); blocks = blocks || lib.blocks(db);
    var people = Object.keys(here).filter(function (k) { return blocks[k] !== 'block'; }).map(function (k) {
      var v = lib.view(acc.get(k)); v.why = clip(here[k].why || '', 40); v.at = +here[k].at || 0; v.host = k === r.host; v.muted = !!c.muted[k]; return v;
    }).sort(function (a, b) { return (b.host - a.host) || (a.id === 'me' ? -1 : b.id === 'me' ? 1 : 0) || (a.at - b.at); });
    return {
      id: r.id, kind: r.kind, kindLabel: KIND_LABEL[r.kind] || r.kind, title: r.title, topic: c.topic, state: r.state, open: r.state === 'open',
      host: lib.view(acc.get(r.host)), community: cm ? { id: cm.id, name: cm.name } : null,
      at: Number(r.created_at), closedAt: r.closed_at == null ? null : Number(r.closed_at),
      here: people, joined: !!here.me, muted: Object.keys(c.muted).map(function (k) { return lib.view(acc.get(k)); }),
      canManage: canManage(db, r), count: msgCount(db, r.id)
    };
  }
  function msgView(m, acc) {
    var lib = L();
    return { id: m.id, author: lib.view(acc.get(m.author)), text: m.text, gen: m.gen, genLabel: lib.genLabel(m.gen), basis: lib.basisText(m), kind: m.kind, at: Number(m.created_at), mine: m.author === 'me' };
  }

  // ---------- 開房 ----------
  // body：{ kind, title, host?（預設 'me'）, community?, topic? }；opt.by：'user'（預設，畫面送來的）或 'sys'（之後的自主功能）。
  function create(D, body, opt) {
    var db = ensure(D.db), now = D.now(), by = opt && opt.by === 'sys' ? 'sys' : 'user';
    body = body || {};
    var kind = String(body.kind || '');
    if (KINDS.indexOf(kind) < 0) return err('不支援這種房間');
    var title = clip(body.title, 40);
    if (!title) return err('幫房間取個名字');
    var host = typeof body.host === 'string' && body.host ? body.host : 'me';
    if (host !== 'me') {
      var a = account(db, host);
      if (!a || !a.active || a.kind === 'news') return err('找不到這個帳號', 404);
      if (by === 'user' && !a.mine) return err('只能請你自己的角色開房', 403);
      if (L().blocks(db)[host] === 'block') return err('這個帳號被你封鎖了', 403);
    }
    var community = null;
    if (body.community) {
      if (typeof body.community !== 'string' || !db.get('SELECT id FROM an_communities WHERE id = ?', body.community)) return err('找不到這個社群', 404);
      community = body.community;
    }
    var open = Number((db.get("SELECT COUNT(*) AS n FROM an_rooms WHERE state = 'open' AND deleted_at IS NULL") || {}).n) || 0;
    if (open >= MAX_OPEN) return err('已經同時開著 ' + MAX_OPEN + ' 個房間了，先關掉一個再開新的', 409);
    var id = D.id('rm_'), c = { topic: clip(body.topic, 60), muted: {}, here: {} };
    c.here[host] = { at: now, why: '主持人' };
    if (host !== 'me' && by === 'user') c.here.me = { at: now, why: '你請 TA 開的' };
    db.run("INSERT INTO an_rooms(id, kind, host, title, state, community, cfg, created_at) VALUES(?,?,?,?,'open',?,?,?)", id, kind, host, title, community, JSON.stringify(c), now);
    return { id: id, room: roomView(db, roomRow(db, id), now) };
  }

  // ---------- 讀 ----------
  // q：{ kind?, state?（open｜closed）, before?, beforeId?, limit? }；由新到舊，游標和動態同一套（yw-angel.js cursorOf）
  function list(D, q) {
    var db = ensure(D.db), lib = L(), now = D.now();
    q = q || {};
    var cur = lib.cursorOf(q);
    if (cur.bad) return err(lib.BAD_CURSOR);
    var lim = Math.max(1, Math.min(40, Math.floor(+q.limit || 20))), where = ['deleted_at IS NULL'], args = [];
    if (q.kind) { if (KINDS.indexOf(q.kind) < 0) return err('不支援這種房間'); where.push('kind = ?'); args.push(q.kind); }
    if (q.state) { if (q.state !== 'open' && q.state !== 'closed') return err('房間狀態只有 open、closed'); where.push('state = ?'); args.push(q.state); }
    if (!cur.first) {
      if (cur.id) { where.push('(created_at < ? OR (created_at = ? AND id < ?))'); args.push(cur.before, cur.before, cur.id); }
      else { where.push('created_at < ?'); args.push(cur.before); }
    }
    var b = lib.blocks(db), acc = lib.accounts(db, true);
    var rows = db.all.apply(db, ['SELECT * FROM an_rooms WHERE ' + where.join(' AND ') + ' ORDER BY created_at DESC, id DESC LIMIT ?'].concat(args, [lim + 1]));
    var more = rows.length > lim; rows = rows.slice(0, lim);
    var last = rows[rows.length - 1];
    return {
      rooms: rows.filter(function (r) { return b[r.host] !== 'block'; }).map(function (r) { return roomView(db, r, now, acc, b); }),
      more: more && last ? Number(last.created_at) : null, moreId: more && last ? last.id : null
    };
  }
  // 一個房間＋一頁訊息（由舊到新排好給畫面）。before／beforeId：更早的一頁；after／afterId：比游標新的（輪詢用）。
  function get(D, id, q) {
    var db = ensure(D.db), lib = L(), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    q = q || {};
    var b = lib.blocks(db), acc = lib.accounts(db, true);
    if (b[r.host] === 'block') return null;
    var after = q.after != null && q.after !== '' ? lib.cursorOf({ before: q.after, beforeId: q.afterId }) : null;
    var cur = lib.cursorOf(q);
    if (cur.bad || (after && after.bad)) return err(lib.BAD_CURSOR);
    var lim = Math.max(1, Math.min(100, Math.floor(+q.limit || PAGE)));
    var where = ["m.room = ?", "m.kind <> 'report'", "NOT EXISTS (SELECT 1 FROM an_room_msgs x WHERE x.kind = 'report' AND x.ref = m.id AND x.room = m.room)"], args = [r.id], order = 'DESC';
    if (after) {
      if (after.id) { where.push('(m.created_at > ? OR (m.created_at = ? AND m.id > ?))'); args.push(after.before, after.before, after.id); }
      else { where.push('m.created_at > ?'); args.push(after.before); }
      order = 'ASC';
    } else if (!cur.first) {
      if (cur.id) { where.push('(m.created_at < ? OR (m.created_at = ? AND m.id < ?))'); args.push(cur.before, cur.before, cur.id); }
      else { where.push('m.created_at < ?'); args.push(cur.before); }
    }
    var rows = db.all.apply(db, ['SELECT m.* FROM an_room_msgs m WHERE ' + where.join(' AND ') + ' ORDER BY m.created_at ' + order + ', m.id ' + order + ' LIMIT ?'].concat(args, [lim + 1]));
    var more = rows.length > lim; rows = rows.slice(0, lim);
    if (order === 'DESC') rows.reverse();
    var oldest = rows[0];
    var hidden = Number((db.get("SELECT COUNT(*) AS n FROM an_room_msgs WHERE room = ? AND kind = 'report'", r.id) || {}).n) || 0;
    return {
      room: roomView(db, r, now, acc, b),
      msgs: rows.filter(function (m) { return b[m.author] !== 'block'; }).map(function (m) { return msgView(m, acc); }),
      more: !after && more && oldest ? Number(oldest.created_at) : null, moreId: !after && more && oldest ? oldest.id : null,
      newer: after ? more : false, hidden: hidden
    };
  }

  // ---------- 在場 ----------
  function join(D, id, who, why) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    who = who || 'me';
    if (r.state !== 'open') return err('這個房間已經關了', 409);
    if (who !== 'me') {
      var a = account(db, who);
      if (!a || !a.active || a.kind === 'news') return err('找不到這個帳號', 404);
      if (L().blocks(db)[who] === 'block') return err('這個帳號被你封鎖了', 403);
    }
    var c = cfgOf(r), here = hereNow(r, c, now), prev = here[who];
    here[who] = { at: now, why: clip(why || (prev && prev.why) || (who === 'me' ? '你' : ''), 40) };
    c.here = here; putCfg(db, r.id, c);
    return { ok: true, room: roomView(db, roomRow(db, r.id), now) };
  }
  function leave(D, id, who) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    who = who || 'me';
    var c = cfgOf(r), here = hereNow(r, c, now);
    delete here[who];
    c.here = r.state === 'open' ? here : {};
    putCfg(db, r.id, c);
    return { ok: true, room: roomView(db, roomRow(db, r.id), now) };
  }

  // ---------- 發言 ----------
  // m：{ text, author?（預設 'me'）, gen?, basis?, kind?（msg｜sys）, operationId? }
  function say(D, id, m) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    m = m || {};
    if (r.state !== 'open') return err('這個房間已經關了，不能再發言', 409);
    var author = typeof m.author === 'string' && m.author ? m.author : 'me', gen = 'user', basis = {};
    var c = cfgOf(r), here = hereNow(r, c, now);
    if (author !== 'me') {
      var a = account(db, author);
      if (!a || !a.active || a.kind === 'news') return err('找不到這個帳號', 404);
      if (!here[author]) return err('不在這個房間裡的帳號不能發言', 403);
      if (m.gen !== 'ai' && m.gen !== 'sys') return err('這個帳號的發言要標明是 AI 生成或依資料整理');
      gen = m.gen;
      basis = m.basis && typeof m.basis === 'object' ? m.basis : {};
      var facts = Array.isArray(basis.facts) ? basis.facts.filter(function (f) { return typeof f === 'string' && f.trim(); }) : [];
      if (gen === 'ai' && !facts.length) return err('AI 寫的內容要附上根據（basis.facts）');
      basis = { facts: facts.slice(0, 6).map(function (f) { return clip(f, 80); }) };
    }
    if (c.muted[author]) return err('TA 在這個房間被禁言了，不能發言', 403);
    var text = clip(m.text, author === 'me' ? 300 : 500);
    if (!text) return err('寫點什麼再送出');
    var kind = m.kind === 'sys' && author !== 'me' ? 'sys' : 'msg';
    var token = author === 'me' && typeof m.operationId === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(m.operationId) ? m.operationId : '';
    var mid = token ? 'rmm_request_' + token : D.id('rmm_');
    if (token) {
      var prior = db.get('SELECT * FROM an_room_msgs WHERE id = ?', mid);
      if (prior) return prior.room === r.id && prior.author === 'me' && prior.text === text ? { id: mid, duplicate: true } : err('這則訊息已有不同的紀錄，請先核對房間裡的訊息。', 409);
    }
    if (msgCount(db, r.id) >= MAX_MSGS) return err('這個房間的訊息已經滿 ' + MAX_MSGS + ' 則（舊訊息都還在），開一個新房間再聊吧', 409);
    db.run('INSERT INTO an_room_msgs(id, room, author, text, gen, basis, kind, ref, created_at) VALUES(?,?,?,?,?,?,?,NULL,?)', mid, r.id, author, text, gen, JSON.stringify(basis), kind, now);
    if (author === 'me' && !here.me) { here.me = { at: now, why: '你' }; c.here = here; putCfg(db, r.id, c); }
    else if (here[author]) { here[author].at = now; c.here = here; putCfg(db, r.id, c); }
    var crisis = author === 'me' && D.crisis ? D.crisis(text) || '' : '';
    return { id: mid, msg: msgView(db.get('SELECT * FROM an_room_msgs WHERE id = ?', mid), L().accounts(db, true)), crisis: crisis };
  }

  // ---------- 主持人的管理：禁言、關房、刪除 ----------
  function mute(D, id, target, on) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    if (!canManage(db, r)) return err('只有你或你的角色當主持人的房間才能禁言', 403);
    if (r.state !== 'open') return err('這個房間已經關了', 409);
    if (typeof target !== 'string' || !target || target === 'me' || target === r.host) return err('不能禁言你自己或主持人');
    if (!account(db, target)) return err('找不到這個帳號', 404);
    var c = cfgOf(r);
    if (on === false) delete c.muted[target]; else c.muted[target] = now;
    putCfg(db, r.id, c);
    return { ok: true, muted: Object.keys(c.muted) };
  }
  function close(D, id) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    if (!canManage(db, r)) return err('只有你或你的角色當主持人的房間才能關掉', 403);
    if (r.state === 'closed') return { ok: true, duplicate: true, room: roomView(db, r, now) };
    var c = cfgOf(r); c.here = {};
    db.run("UPDATE an_rooms SET state = 'closed', closed_at = ?, cfg = ? WHERE id = ?", now, JSON.stringify(c), r.id);
    return { ok: true, room: roomView(db, roomRow(db, r.id), now) };
  }
  function remove(D, id) {   // 軟刪除：不出現在清單和網址裡，資料留著（匯出帶得走）
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    if (!canManage(db, r)) return err('只有你或你的角色當主持人的房間才能刪除', 403);
    var c = cfgOf(r); c.here = {};
    db.run("UPDATE an_rooms SET state = 'closed', closed_at = COALESCE(closed_at, ?), deleted_at = ?, cfg = ? WHERE id = ?", now, now, JSON.stringify(c), r.id);
    return { ok: true };
  }

  // ---------- 檢舉 ----------
  // 每則訊息你只會有一筆檢舉（id 固定是 rr_<訊息 id>）；on:false 取消。關掉的房間照樣可以檢舉。
  function report(D, id, msgId, reason, on) {
    var db = ensure(D.db), now = D.now(), r = roomRow(db, id);
    if (!r) return null;
    var m = typeof msgId === 'string' && msgId ? db.get('SELECT * FROM an_room_msgs WHERE id = ? AND room = ?', msgId, r.id) : null;
    if (!m || m.kind === 'report') return err('找不到這則訊息', 404);
    if (m.author === 'me') return err('不能檢舉自己的訊息');
    var rid = 'rr_' + m.id;
    if (on === false) { db.run("DELETE FROM an_room_msgs WHERE id = ? AND kind = 'report'", rid); return { ok: true, reported: false }; }
    var basis = { target: m.id, author: m.author, gen: m.gen, text: clip(m.text, 120) };
    db.run("INSERT OR IGNORE INTO an_room_msgs(id, room, author, text, gen, basis, kind, ref, created_at) VALUES(?,?,'me',?,'user',?,'report',?,?)", rid, r.id, clip(reason, 120), JSON.stringify(basis), m.id, now);
    return { ok: true, reported: true };
  }
  function reports(D, id) {   // 你在這個房間檢舉過的（給設定裡「已檢舉」清單和取消用）
    var db = ensure(D.db), r = roomRow(db, id);
    if (!r) return null;
    return { reports: db.all("SELECT id, ref, text, basis, created_at FROM an_room_msgs WHERE room = ? AND kind = 'report' ORDER BY created_at DESC", r.id).map(function (x) {
      var b = J(x.basis, {}); return { id: x.id, msg: x.ref, reason: x.text, author: b.author || '', text: b.text || '', at: Number(x.created_at) };
    }) };
  }

  var API = {
    KINDS: KINDS, KIND_LABEL: KIND_LABEL, MAX_OPEN: MAX_OPEN, MAX_MSGS: MAX_MSGS, HERE_TTL: HERE_TTL, STEP: STEP,
    migrate: ensure, create: create, list: list, get: get, join: join, leave: leave, say: say, mute: mute, close: close, remove: remove,
    report: report, reports: reports
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (G) G.YWAngelRoom = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);

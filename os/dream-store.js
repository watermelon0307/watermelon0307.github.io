/* 夢境（os/Dream.html）的存檔與「TA 隱約記得的夢」（window.YWDream）
 *
 * 夢境＝跟一位角色進入 IF 線／AU（平行世界）的可互動劇情；跟主線聊天分開存，不寫進聊天記錄。
 * 資料：localStorage「warmth.dream.v1」（每個身分各一份：yw-idn.js 自動加前綴；雲端存檔會一起帶走）
 *   { v:1,
 *     dreams:[{ id, cid, cname, at, upd, title, wall, level, len, demo,
 *               roleStamp:{ v, born, revision, profile }（新線與重新授權時核對原角色、帳號與身分）,
 *               world:{ tpl, name, desc, me, ta, open, style },
 *               msgs:[{ id, r:'u'|'a', t, at, demo（示範模式的內建句）, alt（上一個版本）, alts:[其他版本，新→舊] }],
 *               from:{ id, n }（從哪個夢的第幾句分出來的分支）, seen（上次換到這條世界線的時間；只給清單標「上次在這裡」，不算活動）,
 *               woke:{ at, title, text, ta, keep, demo }（醒來後的小記；keep＝讓 TA 隱約記得）,
 *               wakes:[{ at, title, text, ta, demo, n, back }]（「回到夢裡」之前的小記：n＝寫的時候有幾句，back＝什麼時候回到夢裡）,
 *               saga:{ text, upto, at, by:'ai'|'user' }（這條世界線到第 upto 句為止的經歷，SAGA_MAX 字內）, rel:{ text, upto, at, by }（你們在這條線的關係，REL_MAX 字內）,
 *               mhist:[{ saga, rel, at }]（換掉之前的經歷與關係，新→舊，最多 MEMO_HIST 份）,
 *               persona:{ ver, verName, mix, mixName, at }（這條線的 TA 用哪個性格版本／人格調配：'chat'＝跟著聊天、'none'＝不用人格調配、其他＝那個版本或槽的 id） }],
 *     other:[讀不懂的舊項目，原樣留著],
 *     mem:{ 角色id:[{ id, at, name, me, ta, gist, turns, lineAt, wakeAt, roleStamp }] }（TA 隱約記得的夢，最多 3 個、14 天內） }
 * 封存：localStorage「warmth.dream.archive.v1」＝{ v:1, dreams:[同上，多一個 arc＝封存的時間] }（同一個身分、也跟雲端存檔走）
 * 讀不懂的存檔（JSON 壞掉）在覆寫前先原樣搬到「warmth.dream.broken.v1」。
 *
 * 上限（MAXD 個夢、每個夢 MAXM 句）只是「建議」：超過了一個字都不刪，save() 回 over，畫面請使用者匯出或封存舊的夢。
 * save() 一律回結果物件 { ok, over:'dreams'|'lines'|null, count, long:{id,n}|null, quota, error, db }，
 *   ok=false 時 error＝quota（空間滿了）／write（不讓寫）／read（讀不到原本的存檔，為了不蓋掉它所以沒寫）／newer（新版 App 寫的存檔）。
 * 世界線：每個夢就是那位角色的一條世界線。lines(cid)／cast() 只讀整理（給夢境清單、聊天資料卡、生命檔案），mark(id) 只寫 seen。
 * 每條世界線自己的經歷、關係、人格（2026-12-17）：只存在這條線（這個夢）上，不寫進主線的記憶、關係，也不會出現在別條線；
 *   沒有這些欄位的舊夢照舊（不帶經歷、不帶人格調配）。setMemo／undoMemo／setPersona 寫，memoOf 只讀。
 * 存在哪（2026-12-17，HANDOVER 7ax）：外殼的頁內後端開好之後（index.app.js 掛上 window.YWDreamDB），夢改存這個身分的資料庫（dl_lines、dl_msgs）。
 *   第一次用到時自動搬：localStorage 的原檔原封不動留著，資料庫那份逐條核對一樣才改讀資料庫；搬不成功就照舊用 localStorage，where()／info() 照實說原因。
 *   這裡的 load()／save() 和所有函式都沒改：只有 KEY、AKEY 兩個鍵的讀寫改由 YWDreamDB.storage 做（同步的），BKEY 等其他鍵照舊在 localStorage。
 *   夢境的 iframe 用外殼同一個 YWDreamDB（同一份快取）；獨立打開、測試（沒有外殼）＝照舊 localStorage。
 *   where()：'db'｜'ls'；info()：{ where, err, moved, stay, db:{lines,arch,msgs}, local:{lines,arch,msgs,bytes,ok}|null }；
 *   move()（再試一次搬）、dropLocal()（使用者確認後移除 localStorage 裡搬家前的那一份）、rollback()（資料庫 → localStorage，再 DROP）、importData(檔案內容)、localRaw()（搬家前那一份的原文）。
 * 這支檔案在外殼（index.html，給聊天的 Vi.actionNote 用）和 os/Dream.html 都會載入。 */
(function (root) {
  'use strict';
  if (root.YWDream) return;
  var KEY = 'warmth.dream.v1', AKEY = 'warmth.dream.archive.v1', BKEY = 'warmth.dream.broken.v1';
  var MAXD = 40, MAXM = 400, KEEP = 3, DAYS = 14;
  var DEMO_GIST = '好像夢到一個很遠的地方，你也在。';   // 舊版示範模式寫進「隱約記得」的固定句：不注入主線

  // 資料庫那一份（外殼的 index.app.js 掛的 YWDreamDB；夢境的 iframe 用外殼的）。沒有＝照舊 localStorage
  function ADB() {
    var a = null;
    try { a = root.YWDreamDB || (root.top && root.top !== root ? root.top.YWDreamDB : null) || null; } catch (e) { a = null; }
    return a && typeof a.where === 'function' && a.storage ? a : null;
  }
  function LS() {
    var a = ADB();
    // The old browser copy may still contain a revoked permission.
    // Use it only after the host positively identifies it as authoritative.
    if (a) {
      var mode=a.where();
      if (mode==='db') return a.storage;
      if (mode!=='ls') throw Error('無法核對夢境存檔');
    }
    return root.localStorage;
  }
  function okDream(d) { return !!(d && d.id && d.cid && d.world && Array.isArray(d.msgs)); }
  function clean(db) {
    db = db && typeof db === 'object' && db.v === 1 ? db : { v: 1 };
    if (!Array.isArray(db.dreams)) db.dreams = [];
    var bad = db.dreams.filter(function (d) { return !okDream(d); });
    if (bad.length) { db.other = (Array.isArray(db.other) ? db.other : []).concat(bad); db.dreams = db.dreams.filter(okDream); }
    if (!db.mem || typeof db.mem !== 'object') db.mem = {};
    return db;
  }
  function parse(raw) { if (raw == null || raw === '') return { ok: true, v: null }; try { return { ok: true, v: JSON.parse(raw) }; } catch (e) { return { ok: false }; } }
  var health = '';   // 上一次 load()：''＝正常、read＝讀不到（瀏覽器擋住）、parse＝存檔讀不懂（下次存之前會先備份）、newer＝新版 App 寫的
  function load() {
    var d = null; health = '';
    try { var p = parse(LS().getItem(KEY)); if (p.ok) d = p.v; else health = 'parse'; } catch (e) { health = 'read'; }
    if (d && typeof d === 'object' && typeof d.v === 'number' && d.v > 1) health = 'newer';
    return clean(d);
  }
  function isQuota(e) { return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014 || /quota/i.test(String(e.message || ''))); }
  function fail(e, db) { var q = isQuota(e); return { ok: false, over: null, quota: q, error: q ? 'quota' : 'write', db: db }; }
  function overOf(db) {
    var long = null;
    db.dreams.forEach(function (d) { if (d.msgs.length > MAXM && (!long || d.msgs.length > long.n)) long = { id: d.id, n: d.msgs.length }; });
    return { over: db.dreams.length > MAXD ? 'dreams' : long ? 'lines' : null, count: db.dreams.length, long: long };
  }
  // 寫之前先看一眼原本的：讀不到就不寫（免得空白蓋掉真的存檔）；JSON 壞掉先原樣備份；新版 App 寫的不蓋
  function guard(key) {
    var raw;
    try { raw = LS().getItem(key); } catch (e) { return 'read'; }
    if (raw == null || (raw.slice(0, 7) === '{"v":1,' && raw.charAt(raw.length - 1) === '}')) return '';   // 這支程式自己寫的（最常見）：不用再解析一次
    var p = parse(raw);
    if (!p.ok) {
      try { if (LS().getItem(BKEY) !== raw) LS().setItem(BKEY, raw); } catch (e) { return isQuota(e) ? 'quota' : 'read'; }
      return '';
    }
    if (p.v && typeof p.v === 'object' && typeof p.v.v === 'number' && p.v.v > 1) return 'newer';
    return '';
  }
  // 新建、另存分支、切換世界線時，把選取記錄和夢境放在同一次寫入。
  function save(db, selected) {
    db = clean(db);
    if (selected && db.dreams.indexOf(selected) >= 0) markSeen(db, selected);
    db.dreams.sort(function (a, b) { return (b.upd || b.at) - (a.upd || a.at); });
    var o = overOf(db), g = guard(KEY);
    if (g) return { ok: false, over: o.over, count: o.count, long: o.long, quota: g === 'quota', error: g, db: db };
    try { LS().setItem(KEY, JSON.stringify(db)); } catch (e) { var r = fail(e, db); r.over = o.over; r.count = o.count; r.long = o.long; return r; }
    return { ok: true, over: o.over, count: o.count, long: o.long, quota: false, error: '', db: db };
  }
  // A failed save is an exportable draft, never permission to overwrite a
  // newer grant, a different role or a more recent story on manual retry.
  function prepareRetry(pending) {
    try {
      if (!pending) return null;
      var host=ADB(), store=LS(), owners=Array.from(new Set(pending.dreams.map(function(d){return d.cid;})));
      function epoch() {
        var key=host?.retryKey?.();
        if (key===null || (host?.roleScope && !key)) return null;
        return JSON.stringify([key,owners.map(scope)]);
      }
      var token=epoch(), main=store.getItem(KEY), archive=store.getItem(AKEY);
      if (!token) return null;
      return function () {
        var stale={ok:false,error:'stale'};
        try {
          if (host!==ADB() || store!==LS() || token!==epoch() || main!==store.getItem(KEY) ||
              archive!==store.getItem(AKEY)) return stale;
          var before=parse(main).v?.mem||{}, after=pending.mem||{};
          var result=save(pending);
          if (result.ok) new Set(Object.keys(before).concat(Object.keys(after))).forEach(function(cid){
            if (JSON.stringify(before[cid])!==JSON.stringify(after[cid]))changed(cid);
          });
          return result;
        } catch (e) { return stale; }
      };
    } catch (e) { return null; }
  }
  function status(db) { return overOf(db ? clean(db) : load()); }
  function newId(p) { return (p || 'dr_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }

  // ---------- 封存：把夢移到另一個 key（不刪），可以再拿回來 ----------
  function cleanA(a) { a = a && typeof a === 'object' && a.v === 1 ? a : { v: 1 }; if (!Array.isArray(a.dreams)) a.dreams = []; a.dreams = a.dreams.filter(okDream); return a; }
  function loadArchive() { var a = null; try { var p = parse(LS().getItem(AKEY)); a = p.ok ? p.v : null; } catch (e) { a = null; } return cleanA(a); }
  function rawOf(k) { try { return { ok: true, v: LS().getItem(k) }; } catch (e) { return { ok: false }; } }
  function put(k, v) { try { if (v == null) LS().removeItem(k); else LS().setItem(k, v); return null; } catch (e) { return e; } }
  // 兩個 key 都要寫成功才算數：第二個失敗就把第一個還原，什麼都不會只剩一半
  function both(first, second) {
    var s = LS();
    if (s && typeof s.setPair === 'function') { try { s.setPair([first.k, first.v], [second.k, second.v]); return null; } catch (er) { return fail(er); } }   // 資料庫：兩邊同一個交易
    var e = put(first.k, first.v);
    if (e) return fail(e);
    e = put(second.k, second.v);
    if (e) { put(first.k, first.old); return fail(e); }
    return null;
  }
  // 另一邊已經有同一個 id（兩次寫入中間斷掉、雲端合併…）：兩份都留，搬過去的換一個新 id
  function uniq(d, have) { if (have[d.id]) d.id = newId(); have[d.id] = 1; return d; }
  function archive(ids) {
    ids = [].concat(ids || []);
    var g = guard(KEY) || guard(AKEY); if (g) return { ok: false, quota: g === 'quota', error: g, moved: 0 };
    var m0 = rawOf(KEY), a0 = rawOf(AKEY); if (!m0.ok || !a0.ok) return { ok: false, quota: false, error: 'read', moved: 0 };
    var db = load(), ar = loadArchive(), now = Date.now(), moved = [];
    db.dreams = db.dreams.filter(function (d) { if (ids.indexOf(d.id) < 0) return true; d.arc = now; moved.push(d); return false; });
    if (!moved.length) return { ok: true, moved: 0 };
    var have = {}; ar.dreams.forEach(function (d) { have[d.id] = 1; });
    ar.dreams = moved.map(function (d) { return uniq(d, have); }).concat(ar.dreams);
    var r = both({ k: AKEY, v: JSON.stringify(ar), old: a0.v }, { k: KEY, v: JSON.stringify(db), old: m0.v });
    if (r) { r.moved = 0; return r; }
    new Set(moved.map(function(d){return d.cid;})).forEach(changed);
    var o = overOf(db);
    return { ok: true, moved: moved.length, over: o.over, count: o.count };
  }
  // 最久沒動的 n 個（不含 skip 這個夢）
  function oldest(n, skip) {
    return load().dreams.filter(function (d) { return d.id !== skip; })
      .sort(function (a, b) { return (a.upd || a.at) - (b.upd || b.at); }).slice(0, Math.max(0, n)).map(function (d) { return d.id; });
  }
  function restore(ids) {
    ids = [].concat(ids || []);
    var g = guard(KEY) || guard(AKEY); if (g) return { ok: false, quota: g === 'quota', error: g, moved: 0 };
    var m0 = rawOf(KEY), a0 = rawOf(AKEY); if (!m0.ok || !a0.ok) return { ok: false, quota: false, error: 'read', moved: 0 };
    var db = load(), ar = loadArchive(), moved = [], have = {};
    db.dreams.forEach(function (d) { have[d.id] = 1; });
    ar.dreams = ar.dreams.filter(function (d) { if (ids.indexOf(d.id) < 0) return true; delete d.arc; moved.push(uniq(d, have)); return false; });
    db.dreams = moved.concat(db.dreams);
    db.dreams.sort(function (a, b) { return (b.upd || b.at) - (a.upd || a.at); });
    var r = both({ k: KEY, v: JSON.stringify(db), old: m0.v }, { k: AKEY, v: ar.dreams.length ? JSON.stringify(ar) : null, old: a0.v });
    if (r) { r.moved = 0; return r; }
    new Set(moved.map(function(d){return d.cid;})).forEach(changed);
    var o = overOf(db);
    return { ok: true, moved: moved.length, over: o.over, count: o.count };
  }
  // 從封存裡刪掉（畫面要先問過）
  function dropArchived(id) {
    var g = guard(AKEY); if (g) return { ok: false, quota: g === 'quota', error: g };
    var ar = loadArchive(), d = ar.dreams.filter(function (x) { return x.id === id; })[0];
    if (!d) return { ok: true };
    ar.dreams = ar.dreams.filter(function (x) { return x.id !== id; });
    var e = put(AKEY, ar.dreams.length ? JSON.stringify(ar) : null);
    if (e) return fail(e);
    forget(d.cid, d.id);
    return { ok: true };
  }
  // 匯出：所有的夢＋封存＋隱約記得的夢（db 可以傳「剛剛沒存成功的那份」，讓還沒存進去的內容也在檔案裡）
  function exportData(db) {
    db = db ? clean(db) : load();
    return { app: 'warmth.dream', v: 1, exported: new Date().toISOString(), dreams: db.dreams, archive: loadArchive().dreams, mem: db.mem, other: db.other || [] };
  }

  // ---------- 世界線：每位角色的夢＝那位角色的世界線（只讀整理，不搬資料、不改格式） ----------
  // 每個夢本來就是一條世界線（world.tpl＝哪一種世界、msgs＝這條線自己的對話），這裡只是照角色整理出清單：
  // 沒有「預設世界線」要遷移，舊存檔（沒有 tpl、seen、from 的夢）照樣列得出來；換線只是打開另一個夢，不會動到別條線的內容。
  // KINDS：世界的種類名稱（給外殼、生命檔案、聊天資料卡顯示用；os/dream.js 的 TPL 要跟這裡一致，dream-store.test 會檢查）
  var KINDS = { campus: '校園', modern: '現代', ancient: '古風', apoc: '末日', cyber: '賽博', fantasy: '西幻', office: '職場', nomeet: '如果當初沒相遇', swap: '角色立場互換',
    fairy: '童話', detective: '偵探', star: '星際', contract: '契約戀人', reunion: '久別重逢', custom: '自己寫', ai: 'AI 想的' };
  function act(d) { return Math.max(+d.upd || 0, +d.at || 0); }
  function lineOf(d, depth) {
    var w = d.world || {}, last = d.msgs[d.msgs.length - 1];
    return { id: d.id, cid: d.cid, cname: String(d.cname || ''), name: clip(w.name || '平行世界', 24), tpl: String(w.tpl || ''), kind: KINDS[w.tpl] || '', n: d.msgs.length,
      at: +d.at || 0, upd: act(d), seen: +d.seen || 0, from: d.from && d.from.id ? { id: d.from.id, n: +d.from.n || 0 } : null, depth: depth || 0,
      woke: !!d.woke, demo: !!d.demo, wall: d.wall || '', hue: d.hue || '', last: last ? clip(last.t, 60) : '',
      rel: d.rel && d.rel.text ? clip(d.rel.text, 40) : '', saga: d.saga && d.saga.text ? +d.saga.upto || 0 : 0 };
  }
  // 一位角色的世界線：依最近的活動排；分支接在原本那條下面（原本那條刪掉或封存了，就自己算一條）
  // 回傳 { cid, count, lines:[{ id, name, tpl, kind, n, upd, seen, from, depth, … }], cur（上次在哪一條）, archived（封存了幾條） }
  function lines(cid, db) {
    db = db ? clean(db) : load();
    var owner=scope(cid), own=function(d){return d.cid===cid && sameRole(d.roleStamp,owner,d.at);};
    var mine = db.dreams.filter(own), has = Object.create(null), kids = Object.create(null), roots = [], out = [], seen = Object.create(null);
    mine.forEach(function (d) { has[d.id] = 1; });
    mine.forEach(function (d) { var p = d.from && d.from.id; if (p && has[p] && p !== d.id) (kids[p] = kids[p] || []).push(d); else roots.push(d); });
    var by = function (a, b) { return act(b) - act(a); };
    roots.sort(by);
    function walk(d, depth) { if (seen[d.id]) return; seen[d.id] = 1; out.push(lineOf(d, depth)); (kids[d.id] || []).slice().sort(by).forEach(function (k) { walk(k, depth + 1); }); }
    roots.forEach(function (d) { walk(d, 0); });
    mine.slice().sort(by).forEach(function (d) { walk(d, 0); });   // 分支互相指來指去（雲端合併等）：一條都不漏
    var cur = null;
    out.forEach(function (l) { if (!cur || Math.max(l.seen, l.upd) > Math.max(cur.seen, cur.upd)) cur = l; });
    var arc = 0; try { arc = loadArchive().dreams.filter(own).length; } catch (e) { arc = 0; }
    return { cid: cid, count: out.length, lines: out, cur: cur, archived: arc };
  }
  // 有世界線的角色（「我的夢」上方的角色列）：[{ cid, cname, count, upd }]，最近有動的在前
  function cast(db) {
    db = db ? clean(db) : load();
    var m = Object.create(null), list = [];
    db.dreams.forEach(function (d) {
      if (!linked(d)) return;
      var x = m[d.cid]; if (!x) { x = m[d.cid] = { cid: d.cid, cname: String(d.cname || ''), count: 0, upd: 0 }; list.push(x); }
      x.count++; if (act(d) >= x.upd) { x.upd = act(d); if (d.cname) x.cname = String(d.cname); }
    });
    return list.sort(function (a, b) { return b.upd - a.upd; });
  }
  // 換到這條線：只記「上次在這條」（seen），不改 upd、不動任何一句；存不進去（空間滿了）也照樣能打開，只是下次不會記得
  function mark(id) {
    var db = load(), d = db.dreams.filter(function (x) { return x.id === id; })[0];
    if (!d || !linked(d)) return { ok: false, quota: false, error: 'gone' };
    return save(db, d);
  }
  function markSeen(db, d) {
    // seen 只用來決定「上次在哪裡」。同一毫秒內換線或裝置時鐘往回走時，
    // 新選擇仍要排在同一角色的舊活動之後，不能由分支／清單順序決定。
    var stamp = Date.now();
    db.dreams.forEach(function (other) {
      if (other.cid !== d.cid || other === d) return;
      var last = Math.max(act(other), +other.seen || 0);
      if (Number.isSafeInteger(last) && last >= stamp && last < Number.MAX_SAFE_INTEGER) stamp = last + 1;
    });
    d.seen = stamp;
  }

  // ---------- 每條世界線自己的經歷、關係、人格 ----------
  // 這些只寫在這條線（這個夢）上：主線的記憶、主線的關係、別條世界線都看不到。
  // 上限照實擋：太長就不存（回 error:'long'），不默默截掉；換掉的舊版本留在 mhist（最多 MEMO_HIST 份，畫面會先說最舊的那份會被拿掉）。
  var SAGA_MAX = 600, REL_MAX = 120, MEMO_HIST = 3;
  function memoPart(x, max) {
    if (!x || typeof x !== 'object' || typeof x.text !== 'string' || !x.text.trim()) return null;
    return { text: x.text.slice(0, max * 2), upto: Math.max(0, +x.upto || 0), at: +x.at || 0, by: x.by === 'user' ? 'user' : 'ai' };
  }
  // 只讀：{ saga, rel, hist, persona }（舊夢沒有這些＝null／空陣列／跟以前一樣：性格跟著聊天、不帶人格調配）
  function memoOf(d) {
    d = d || {};
    var h = Array.isArray(d.mhist) ? d.mhist.filter(function (x) { return x && (memoPart(x.saga, SAGA_MAX) || memoPart(x.rel, REL_MAX)); }) : [];
    var p = d.persona && typeof d.persona === 'object' ? d.persona : null;
    return { saga: memoPart(d.saga, SAGA_MAX), rel: memoPart(d.rel, REL_MAX), hist: h,
      persona: { ver: p && typeof p.ver === 'string' && p.ver ? p.ver : 'chat', verName: p ? String(p.verName || '') : '', mix: p && typeof p.mix === 'string' && p.mix ? p.mix : 'none', mixName: p ? String(p.mixName || '') : '', set: !!p } };
  }
  function findIn(db, id) { return db.dreams.filter(function (x) { return x.id === id; })[0] || null; }
  function sameMemo(a, b) { return (a ? a.text : '') === (b ? b.text : ''); }
  // patch：{ saga?:{ text, upto, by }|null, rel?:{ text, upto, by }|null }（null＝清掉；沒給的欄位不動）
  // 回 save() 的結果，加上 dropped（因為超過 MEMO_HIST 份而拿掉的舊版本數）；太長回 { ok:false, error:'long', field, max, n }
  function setMemo(id, patch) {
    patch = patch || {};
    var lim = { saga: SAGA_MAX, rel: REL_MAX }, keys = ['saga', 'rel'].filter(function (k) { return k in patch; });
    for (var i = 0; i < keys.length; i++) {
      var v = patch[keys[i]];
      if (v && String(v.text || '').length > lim[keys[i]]) return { ok: false, quota: false, error: 'long', field: keys[i], max: lim[keys[i]], n: String(v.text).length };
    }
    var db = load(), d = findIn(db, id);
    if (!d || !linked(d)) return { ok: false, quota: false, error: health || 'gone' };
    var now = Date.now(), old = { saga: memoPart(d.saga, SAGA_MAX), rel: memoPart(d.rel, REL_MAX) }, changed = false, moved = false;
    keys.forEach(function (k) {
      var v = patch[k], nv = v && String(v.text || '').trim() ? { text: String(v.text).trim(), upto: Math.max(0, Math.min(d.msgs.length, +v.upto || 0)), at: now, by: v.by === 'user' ? 'user' : 'ai' } : null;
      if (sameMemo(old[k], nv)) {   // 字一樣：只更新整理到第幾句（不多存一份一樣的舊版本）
        if (nv && old[k] && old[k].upto !== nv.upto) { d[k].upto = nv.upto; d[k].at = now; changed = true; }
        return;
      }
      changed = true; if (old[k]) moved = true;
      if (nv) d[k] = nv; else delete d[k];
    });
    if (!changed) return { ok: true, over: null, quota: false, error: '', dropped: 0, same: true };
    var dropped = 0;
    if (moved) {
      var h = (Array.isArray(d.mhist) ? d.mhist : []).slice();
      h.unshift({ saga: old.saga, rel: old.rel, at: now });
      dropped = Math.max(0, h.length - MEMO_HIST);
      d.mhist = h.slice(0, MEMO_HIST);
    }
    d.upd = now;
    var r = save(db); r.dropped = r.ok ? dropped : 0;
    return r;
  }
  // 換回第 k 份舊版本：現在這份放回舊版本裡（不丟）
  function undoMemo(id, k) {
    var db = load(), d = findIn(db, id);
    if (!d || !linked(d)) return { ok: false, quota: false, error: health || 'gone' };
    var h = Array.isArray(d.mhist) ? d.mhist.slice() : [], pick = h[k];
    if (!pick) return { ok: false, quota: false, error: 'gone' };
    h.splice(k, 1);
    var cur = { saga: memoPart(d.saga, SAGA_MAX), rel: memoPart(d.rel, REL_MAX) };
    if (cur.saga || cur.rel) h.unshift({ saga: cur.saga, rel: cur.rel, at: Date.now() });
    if (pick.saga) d.saga = pick.saga; else delete d.saga;
    if (pick.rel) d.rel = pick.rel; else delete d.rel;
    if (h.length) d.mhist = h; else delete d.mhist;
    d.upd = Date.now();
    return save(db);
  }
  // 這條線的 TA 用哪個人格：p＝{ ver, verName, mix, mixName }（ver：'chat' 或性格版本 id；mix：'chat'／'none' 或人格調配槽 id）
  function setPersona(id, p) {
    var db = load(), d = findIn(db, id);
    if (!d || !linked(d)) return { ok: false, quota: false, error: health || 'gone' };
    var s = function (v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n); };
    d.persona = { ver: s(p && p.ver, 40) || 'chat', verName: s(p && p.verName, 24), mix: s(p && p.mix, 40) || 'none', mixName: s(p && p.mixName, 24), at: Date.now() };
    d.upd = Date.now();
    return save(db);
  }

  // ---------- 系統提示的組裝：固定的部分（分級）一定整段送出，其他照優先順序放，放不下的截掉並回報 ----------
  // parts：[{ k, t, fixed, p（數字越小越先放）, tail（放不下時可以只放前面）, min, label }]；輸出照陣列順序，用空一行接起來
  function fit(parts, max) {
    var SEP = '\n\n', list = [], used = 0, cut = [];
    (parts || []).forEach(function (x, i) { var t = String((x && x.t) || ''); if (t) list.push({ x: x, t: t, i: i, on: false }); });
    var order = list.slice().sort(function (a, b) { var fa = a.x.fixed ? 0 : 1, fb = b.x.fixed ? 0 : 1; return fa - fb || (a.x.p || 0) - (b.x.p || 0) || a.i - b.i; });
    order.forEach(function (y) {
      var sep = used ? SEP.length : 0, room = max - used - sep;
      if (y.x.fixed || y.t.length <= room) { y.on = true; used += sep + y.t.length; return; }
      if (y.x.tail && room - 1 >= (y.x.min || 120)) { y.t = y.t.slice(0, room - 1) + '…'; y.on = true; used += sep + y.t.length; }
      cut.push(y.x.label || y.x.k);
    });
    // 分隔一共是「放進去的段數 − 1」個，跟放的先後無關：總長不會超過 max（固定的部分本身就超過時例外）
    var text = list.filter(function (y) { return y.on; }).map(function (y) { return y.t; }).join(SEP);
    return { text: text, cut: cut };
  }
  // 可以中止的請求：call(signal) 是真的送出（signal 傳給 fetch）；按「停」時馬上結束（AbortError），就算後端晚一點才回也不用它
  function ask(call, signal) {
    function ab() { var e = new Error('aborted'); e.name = 'AbortError'; return e; }
    if (signal && signal.aborted) return Promise.reject(ab());
    var p;
    try { p = Promise.resolve(call(signal)); } catch (e) { return Promise.reject(e); }
    if (!signal || !signal.addEventListener) return p;
    return new Promise(function (res, rej) {
      var done = false, on = function () { if (done) return; done = true; rej(ab()); };
      signal.addEventListener('abort', on);
      p.then(function (v) { signal.removeEventListener('abort', on); if (!done) { done = true; if (signal.aborted) rej(ab()); else res(v); } },
        function (e) { signal.removeEventListener('abort', on); if (!done) { done = true; rej(signal.aborted ? ab() : e); } });
    });
  }

  // A dream is owned by its save, not by whichever character reuses
  // its old id. Standalone archives have no live profile to attach to.
  function scope(id) {
    try {
      var a = ADB();
      if (a && typeof a.roleScope === 'function') return a.roleScope(id) || null;
      if (root.YWVecMemApp || (root.top && root.top.YWVecMemApp)) return null;
      return undefined;
    } catch (e) { return null; }
  }
  function sameRole(stamp, owner, at) {
    if (owner === undefined) return true;
    if (!owner) return false;
    if (stamp === undefined) return !owner.revision && Number.isSafeInteger(at) && at >= owner.born;
    return !!(stamp && stamp.v === 1 && stamp.profile === owner.profile &&
      stamp.born === owner.born && stamp.revision === owner.revision);
  }
  function linked(d, character) {
    if (!d || !d.cid) return false;
    var owner = scope(d.cid);
    if (character && (character.id !== d.cid || (owner && character.createdAt !== owner.born))) return false;
    return sameRole(d.roleStamp,owner,d.at);
  }
  function attach(d, character) {
    if (!d || character?.id !== d.cid) return false;
    var owner = scope(d.cid);
    if (owner === undefined) return true;
    if (!owner || character.createdAt !== owner.born ||
        (d.roleStamp!==undefined && !sameRole(d.roleStamp,owner,d.at))) return false;
    d.roleStamp = owner;
    return true;
  }
  function fragments(db,cid) {
    return Object.prototype.hasOwnProperty.call(db.mem,cid) && Array.isArray(db.mem[cid]) ? db.mem[cid] : [];
  }
  function putFragments(db,cid,list) {
    if (list.length) Object.defineProperty(db.mem,cid,{configurable:true,enumerable:true,writable:true,value:list});
    else delete db.mem[cid];
  }
  function activeFragment(db,cid,m,owner,now) {
    if (!m || typeof m.id !== 'string' || !Number.isSafeInteger(m.at) || m.at>now ||
        now-m.at>=DAYS*86400000 || m.gist===DEMO_GIST || !sameRole(m.roleStamp,owner,m.at)) return false;
    if (owner===undefined) return true;
    // Only the matching live line can supply the grant. Resuming the same
    // story moves the approved wake-up note to wakes, without copying it.
    var matches=db.dreams.filter(function (d) { return d.id===m.id; });
    return sourceMatches(cid,m,owner,matches.length===1 && matches[0]);
  }
  function sourceMatches(cid,m,owner,d) {
    if (!d || d.cid!==cid || !sameRole(d.roleStamp,owner,d.at) || !d.world ||
        clip(d.world.name,20)!==m.name || clip(d.world.me,40)!==m.me || clip(d.world.ta,40)!==m.ta ||
        (m.lineAt!==undefined && d.at!==m.lineAt)) return false;
    var note=d.woke || (Array.isArray(d.wakes) && d.wakes[d.wakes.length-1]);
    return !!(note && !note.demo && (!d.woke || note.keep===true) &&
      (m.wakeAt===undefined || note.at===m.wakeAt) && clip(note.ta||note.text,160)===m.gist);
  }
  // Shared validation for the permission sheet and chat. No prompt
  // counter or seen time is changed while reviewing permissions.
  function grantStatus(cid,m,owner,row,now) {
    if (!owner || !m || !m.id || !Number.isSafeInteger(m.at) || m.gist===DEMO_GIST ||
        !sameRole(m.roleStamp,owner,m.at) || !sourceMatches(cid,m,owner,row?.d)) return 'unmatched';
    if (m.at>now) return 'clock';
    if (now-m.at>=DAYS*86400000) return 'expired';
    return row.archived ? 'archived' : 'ready';
  }
  // Stage the source's keep flag and the exact fragment together. Callers
  // commit this copy once, so a failed write never changes just one side.
  function stageShare(db,d,enable) {
    if (!d || !d.cid || !d.id || !db.dreams.includes(d)) return false;
    var cid=d.cid, list=fragments(db,cid).filter(function(m){return m && m.id!==d.id;});
    if (enable) {
      var owner=scope(cid);
      if (!sameRole(d.roleStamp,owner,d.at) || !d.woke || d.woke.demo || !d.world) return false;
      var entry={id:d.id,at:Date.now(),name:clip(d.world.name,20),me:clip(d.world.me,40),ta:clip(d.world.ta,40),
        gist:clip(d.woke.ta||d.woke.text,160),turns:0,grant:newId('dg_'),lineAt:d.at,wakeAt:d.woke.at};
      if (!entry.gist || entry.gist===DEMO_GIST) return false;
      if (owner) entry.roleStamp=d.roleStamp=owner;
      list.unshift(entry);
    }
    if (d.woke) d.woke.keep=!!enable;
    putFragments(db,cid,list.slice(0,KEEP));
    return true;
  }
  function changed(cid) {
    try { ADB()?.revokeMemory?.(cid); } catch (e) { /* commit already completed */ }
  }
  function setKeep(d,enable) {
    if (!d || !d.woke || (enable && d.woke.demo)) return {ok:false,error:'demo'};
    var db=load(), item=db.dreams.find(function(x){return x.id===d.id;});
    if (health || !item || item.cid!==d.cid || item.at!==d.at || JSON.stringify(item.roleStamp)!==JSON.stringify(d.roleStamp) ||
        JSON.stringify(item.woke)!==JSON.stringify(d.woke) ||
        !stageShare(db,item,enable)) return {ok:false,error:'stale'};
    item.upd=Date.now();
    var result=save(db);
    if (result.ok) changed(d.cid);
    return result;
  }
  function remember(d) { return setKeep(d,true); }
  function forget(cid,id) {
    var db=load();
    if (health) return {ok:false,error:health};
    if (!fragments(db,cid).some(function(m){return m && m.id===id;})) return {ok:true};
    var d=db.dreams.find(function(x){return x.id===id && x.cid===cid;});
    if (d) stageShare(db,d,false);
    else putFragments(db,cid,fragments(db,cid).filter(function(m){return m && m.id!==id;}));
    var result=save(db);
    if (result.ok) changed(cid);
    return result;
  }
  function shares(cid) {
    try {
      var slice=ADB()?.shareSlice?.(cid);
      if (slice!==undefined) return slice;
      var db=load();
      return health ? null : db;
    } catch (e) { return null; }
  }
  function remembered(cid,id) {
    var owner=scope(cid), db=owner!==null && shares(cid);
    return !!db && fragments(db,cid).some(function(m){return m && m.id===id && activeFragment(db,cid,m,owner,Date.now());});
  }

  // ---------- 給主線聊天的提示（限已核對的一對一主線） ----------
  function ago(t) { var h = Math.max(1, Math.round((Date.now() - t) / 3600000)); return h < 20 ? '昨晚' : h < 48 ? '前幾天' : Math.round(h / 24) + ' 天前'; }
  // A chat may wait for other context or a model slot. Re-check the selected
  // grants at dispatch, continuation and save boundaries, excluding only
  // the soft mention counter. A later re-share is a different permission.
  function selection(character) {
    var id=character && (character.id || character);
    if (!id || typeof id!=='string') return null;
    var owner=scope(id);
    if (owner && ADB()?.promptAllowed?.(id)===false) return null;
    if (owner===null || (typeof character==='object' && (!owner || character.createdAt!==owner.born))) return null;
    var db=shares(id), now=Date.now();
    if (!db) return null;
    var list=fragments(db,id);
    if (list.length>KEEP || new Set(list.map(function(m){return m && m.id;})).size!==list.length) return null;
    var use=list.filter(function(m){return activeFragment(db,id,m,owner,now);}).slice(0,2);
    if (!use.length) return null;
    var key=JSON.stringify([owner,use.map(function(m){return [m.id,m.at,m.grant,m.lineAt,m.wakeAt,m.name,m.me,m.ta,m.gist];})]);
    return {db:db,use:use,key:key};
  }
  function countUse(pick) {
    var use=pick.use,db=pick.db;
    if (!use.some(function(m){return (m.turns||0)<3;})) return true;
    if (typeof db.advance==='function') return db.advance(use.map(function(m){return m.id;}));
    use.forEach(function(m){m.turns=Math.min(3,(Number(m.turns)||0)+1);});
    return save(db).ok;
  }
  function prompt(character,immediate) {
    var pick=selection(character);
    if (!pick) return null;
    var use=pick.use,key=pick.key;
    var t = '\n【隱約記得的夢】你最近做過' + (use.length > 1 ? '幾個' : '一個') + '和對方有關的夢。夢不是真的發生過的事，你只記得零碎的片段和感覺，細節很模糊：';
    var fresh = false;
    use.slice(0, 2).forEach(function (m) {
      t += '\n・' + ago(m.at) + '：夢裡是「' + m.name + '」的世界，你是' + (m.ta || '另一個身分的自己') + '，對方是' + (m.me || '那個世界裡的對方') + '。' + (m.gist ? '還記得的片段：' + m.gist : '');
      if ((m.turns || 0) < 3) fresh = true;
    });
    t += fresh
      ? '\n可以在聊天自然的時候提一下（例如「我好像夢到你了…」），照你的個性說，提一次就好，不要硬塞進每一句；對方問起再多說一點，但不要把夢裡的身分或事情當成現實。'
      : '\n平常不用主動提；對方聊到夢、或問起時，可以說你好像夢過，記得的只有片段。';
    // Synchronous consumers have no gap between verification and use.
    if (immediate) return countUse(pick) ? {text:t} : null;
    var counted=false;
    return {text:t,
      until:Math.min.apply(null,use.map(function(m){return m.at+DAYS*86400000;})),
      current:function(dispatch){
        var freshPick=selection(character);
        if (!freshPick || freshPick.key!==key) return false;
        if (dispatch && !counted) {
          if (!countUse(freshPick)) return false;
          counted=true;
        }
        return true;
      }};
  }
  function note(character) {
    var grant=prompt(character,true);
    return grant ? grant.text : '';
  }

  // ---------- 存在哪：資料庫或 localStorage（index.app.js 的 ywDreamStore） ----------
  function where() { var a = ADB(); if (!a) return 'ls'; try { return a.where(); } catch (e) { return 'unknown'; } }
  function info() {
    var a = ADB();
    if (!a) return { where: 'ls', err: '', moved: null, stay: false, db: null, local: null, none: true };
    try { return a.info(); } catch (e) { return { where: 'unknown', err: '讀不到資料庫：' + String(e && e.message || e).slice(0, 80), moved: null, stay: false, db: null, local: null }; }
  }
  function call(name, arg) {
    var a = ADB();
    if (!a) return { ok: false, error: 'none' };
    try { return a[name](arg); } catch (e) { return { ok: false, error: 'write', message: String(e && e.message || e).slice(0, 120) }; }
  }
  function move() { var a = ADB(); if (!a) return 'ls'; try { return a.move(); } catch (e) { return 'ls'; } }
  // 搬家前那一份的原文（給「先存成檔案」）：{ main, archive }，讀不到＝null
  function localRaw() { try { var L = root.localStorage; return { main: L.getItem(KEY), archive: L.getItem(AKEY) }; } catch (e) { return null; } }

  root.YWDream = { v: 1, KEY: KEY, AKEY: AKEY, BKEY: BKEY, MAXD: MAXD, MAXM: MAXM, load: load, save: save, prepareRetry: prepareRetry, status: status, health: function () { return health; }, newId: newId, clip: clip,
    loadArchive: loadArchive, archive: archive, oldest: oldest, restore: restore, dropArchived: dropArchived, exportData: exportData,
    linked: linked, attach: attach, grantStatus: grantStatus, shareDays:DAYS, stageShare: stageShare, setKeep: setKeep, changed: changed,
    fit: fit, ask: ask, remember: remember, forget: forget, remembered: remembered, note: note, prompt: prompt,
    KINDS: KINDS, lines: lines, cast: cast, mark: mark,
    SAGA_MAX: SAGA_MAX, REL_MAX: REL_MAX, MEMO_HIST: MEMO_HIST, memoOf: memoOf, setMemo: setMemo, undoMemo: undoMemo, setPersona: setPersona,
    where: where, info: info, move: move, storage: LS, localRaw: localRaw,
    dropLocal: function () { return call('dropLocal'); }, rollback: function () { return call('rollback'); }, importData: function (p) { return call('importData', p); } };
})(window);

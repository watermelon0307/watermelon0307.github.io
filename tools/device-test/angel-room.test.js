/* ANGEL.NET 2 房間引擎（yw-angel-room.js）和具名遷移（yw-angel.js 的 an:mig:<name>）：用 Node 內建的 SQLite 跑真的資料庫。
   - 遷移：跑兩次不重建、舊的 SCHEMA 1 資料庫升級後資料一筆不少、回滾一步只刪那一步的表和 an:mig 鍵、整個回滾只動 an_* 和 an:*、
     晚登記的步驟下一次 migrate 會補跑、addColumn 先看 PRAGMA table_info。
   - 房間：開房的權限、在場名單（會過期）、發言規則（禁言、不在場、AI 要附根據）、檢舉（存下來、從畫面拿掉、可以取消）、
     關房後不能寫、軟刪除、上限照實說、分頁游標、重送去重。
   遷移的測試在獨立的 vm 裡載入引擎（不污染其他測試共用的步驟清單）；房間的測試用一般的 require（和 index.html 一樣兩個檔都載入）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async function (t) {
  const roomRoutes = require('./angel-routes')(t.root, 'room');
  let Sqlite = null;
  try { Sqlite = require('node:sqlite'); } catch (e) { Sqlite = null; }
  if (!Sqlite || !Sqlite.DatabaseSync) { t.section('ANGEL.NET 房間（這版 Node 沒有 node:sqlite，略過）'); t.ok(true, '略過'); return; }
  const angelSrc = fs.readFileSync(path.join(t.root, 'yw-angel.js'), 'utf8');
  const roomSrc = fs.readFileSync(path.join(t.root, 'yw-angel-room.js'), 'utf8');
  const A = require(path.join(t.root, 'yw-angel.js'));
  const R = require(path.join(t.root, 'yw-angel-room.js'));

  // 獨立的一份引擎：自己的步驟清單，不影響別的測試
  function isolated(withRoom = true) {
    const ctx = vm.createContext({ console });
    vm.runInContext(angelSrc, ctx, { filename: 'yw-angel.js' });
    if (withRoom) vm.runInContext(roomSrc, ctx, { filename: 'yw-angel-room.js' });
    return { A: ctx.YWAngel, R: ctx.YWAngelRoom };
  }
  function wrap(raw, spy) {
    return {
      raw: spy ? { exec: (s) => { spy.push(s); return raw.exec(s); } } : raw,
      all: (s, ...a) => raw.prepare(s).all(...a),
      get: (s, ...a) => raw.prepare(s).get(...a),
      run: (s, ...a) => { raw.prepare(s).run(...a); },
      getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
      setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
    };
  }
  function mkRaw() {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE posts (id TEXT PRIMARY KEY, text TEXT);');
    return raw;
  }
  const tables = (db) => db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'an_%' ORDER BY name").map((r) => r.name);
  const cnt = (db, sql, ...a) => Number(db.get(sql, ...a).n);
  const BASE = A.TABLES.slice(0, 11);

  t.section('具名遷移：base、rooms 兩步都記下來；跑兩次不會重建');
  {
    const { A: X } = isolated();
    const raw = mkRaw(), db = wrap(raw);
    X.migrate(db);
    t.eq(tables(db), A.TABLES.slice().sort(), 'an_* 表包含房間、活動出席與世界事件');
    t.ok(db.getSetting('an:mig:base', null) && db.getSetting('an:mig:rooms', null), '設定裡有 an:mig:base、an:mig:rooms');
    t.eq(db.getSetting('an:schema', 0), 1, 'an:schema 照舊是 1（舊程式只看它）');
    t.eq(X.migrations(db).map((m) => [m.name, m.done, m.present.length]), [['base', true, 11], ['clubs', true, 0], ['events', true, 1], ['books', true, 1], ['attendance', true, 1], ['world', true, 1], ['comment_counts', true, 0], ['rooms', true, 2], ['fm', true, 1]], 'migrations() 回每一步的狀態（clubs 是 K1 的補欄位步驟，沒有自己的表；events 是 K2 的 an_rsvp）');
    db.run("INSERT INTO an_rooms(id, kind, host, title, created_at) VALUES('rm_keep','chat','me','留著',1)");
    const at = db.getSetting('an:mig:rooms', {}).at;
    const spy = [], db2 = wrap(raw, spy);   // 新的包裝＝不走快取，真的再對一次
    X.migrate(db2); X.migrate(db2);
    t.eq(spy.length, 0, '第二次 migrate：每一步都已經記過、表都在 → 一句 DDL 都沒跑');
    t.eq(db.getSetting('an:mig:rooms', {}).at, at, '步驟紀錄沒被改寫');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_rooms WHERE id = 'rm_keep'"), 1, '房間資料還在');
    raw.exec('DROP TABLE an_room_msgs');
    X.migrate(wrap(raw));
    t.ok(tables(db).includes('an_room_msgs') && db.getSetting('an:mig:rooms', {}).at === at, '記過但表被刪了：補建，紀錄不改寫');
    t.eq(cnt(db, "SELECT COUNT(*) n FROM an_rooms WHERE id = 'rm_keep'"), 1, '補建時另一張表的資料不動');
  }

  t.section('舊的 SCHEMA 1 資料庫：升級後 an_posts、留言、設定一筆不少');
  {
    // 照舊版的樣子做一個資料庫：只有 11 張 base 表、an:schema = 1、沒有任何 an:mig 鍵
    const tmp = wrap(mkRaw()); isolated(false).A.migrate(tmp);
    const ddl = tmp.all("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL AND tbl_name LIKE 'an_%' ORDER BY type DESC").filter((r) => BASE.includes(r.tbl_name)).map((r) => r.sql + ';').join('\n');
    const raw = mkRaw(), db = wrap(raw);
    raw.exec(ddl);
    db.setSetting('an:schema', 1);
    db.setSetting('an:cfg', { freq: 'low' });
    const ins = raw.prepare("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES(?, 'c_a', 'post', ?, 'ai', '{}', 'public', ?)");
    for (let i = 0; i < 37; i++) ins.run('p' + i, '舊貼文 ' + i, 1000 + i);
    db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('c1','p1','me','我的留言','user',5)");
    t.eq(tables(db), BASE.slice().sort(), '升級前：只有舊的 11 張表');
    t.eq(db.getSetting('an:mig:base', null), null, '升級前：沒有 an:mig 鍵');
    const { A: X } = isolated();
    X.migrate(db);
    t.eq(cnt(db, 'SELECT COUNT(*) n FROM an_posts'), 37, 'an_posts 還是 37 則');
    t.eq(cnt(db, 'SELECT COUNT(*) n FROM an_comments'), 1, '你的留言還在');
    t.eq(db.getSetting('an:cfg', {}).freq, 'low', '你的設定還在');
    t.eq(tables(db), A.TABLES.slice().sort(), '補上 an_rooms、an_room_msgs');
    t.ok(db.getSetting('an:mig:base', null) && db.getSetting('an:mig:rooms', null), '補記 an:mig:base、an:mig:rooms');
    t.eq(db.getSetting('an:schema', 0), 1, 'an:schema 不變');
  }

  t.section('回滾：一步只刪那一步的表和鍵；整個回滾只動 an_* 和 an:*');
  {
    const { A: X, R: Y } = isolated();
    const db = wrap(mkRaw());
    X.migrate(db);
    db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('p1','me','post','我的貼文','user','{}','public',1)");
    db.run("INSERT INTO an_rooms(id, kind, host, title, created_at) VALUES('rm1','live','me','直播',1)");
    db.setSetting('an:cfg', { freq: 'high' }); db.setSetting('other:key', 7);
    const ex = X.exportAll(db);
    t.ok(Array.isArray(ex.an_rooms) && ex.an_rooms.length === 1 && Array.isArray(ex.an_room_msgs), '回滾前先匯出：exportAll 帶 an_rooms、an_room_msgs');
    t.eq(ex.migrations, ['base', 'clubs', 'events', 'books', 'attendance', 'world', 'comment_counts', 'rooms', 'fm'], '匯出也記下跑過哪些步驟');
    const r = X.rollbackStep(db, 'rooms');
    t.eq(r.dropped, ['an_rooms', 'an_room_msgs'], 'rollbackStep(rooms) 回報刪了哪兩張');
    t.eq(tables(db), BASE.concat(['an_rsvp', 'an_books', 'an_visits', 'an_world', 'an_shows']).sort(), '只剩 base 的 11 張、K2 的 an_rsvp 、K3 的 an_books、出席的 an_visits、世界事件與電台步驟 fm 自己的 an_shows');
    t.ok(db.get("SELECT 1 AS x FROM sqlite_master WHERE type='index' AND name='idx_an_comments_active'") &&
      db.getSetting('an:mig:comment_counts', null), '回滾房間保留留言統計索引和升級紀錄');
    t.eq(db.getSetting('an:mig:rooms', null), null, 'an:mig:rooms 刪了');
    t.ok(db.getSetting('an:mig:base', null), 'an:mig:base 還在');
    t.eq(cnt(db, 'SELECT COUNT(*) n FROM an_posts'), 1, '貼文還在');
    t.eq([db.getSetting('an:cfg', {}).freq, db.getSetting('other:key', 0)], ['high', 7], '設定都還在');
    t.eq(X.rollbackStep(db, 'nope').status, 404, '沒有這一步 → 404，什麼都不動');
    const ex2 = X.exportAll(db);   // exportAll 會 migrate：程式還在，所以 rooms 補建回來（空的）
    t.ok(Array.isArray(ex2.an_rooms) && ex2.an_rooms.length === 0, '程式還在的話，下次用到會重新建立（空的）');
    Y.create({ db, now: () => 5, id: (p) => p + 'x' }, { kind: 'chat', title: '再開一間' });
    const all = X.rollback(db);
    t.eq(all.steps, ['fm', 'rooms', 'comment_counts', 'world', 'attendance', 'books', 'events', 'clubs', 'base'], '整個回滾倒著跑每一步');
    t.eq(tables(db), [], 'an_* 都刪了');
    t.eq(db.all("SELECT key FROM settings WHERE key LIKE 'an:%'").length, 0, 'an:* 設定（含 an:mig:*）都清掉');
    t.eq(db.getSetting('other:key', 0), 7, '其他設定還在');
  }

  t.section('沒載入房間檔：rollback 一樣清得掉房間表，exportAll 略過還沒建的表');
  {
    const full = isolated(), db = wrap(mkRaw());
    full.A.migrate(db);
    const { A: X } = isolated(false);
    const ex = X.exportAll(db);
    t.ok(Array.isArray(ex.an_rooms), '表已經在：照樣匯出');
    const db2 = wrap(mkRaw()), ex2 = X.exportAll(db2);
    t.ok(!('an_rooms' in ex2) && Array.isArray(ex2.an_posts), '表不在：略過，不會出錯');
    X.rollback(db);
    t.eq(tables(db), [], '只有 base 步驟的程式也會刪掉 an_rooms、an_room_msgs（TABLES 裡有）');
  }

  t.section('晚登記的步驟：下一次 migrate 會補跑；addColumn 先看 PRAGMA table_info');
  {
    const { A: X } = isolated(false);
    const db = wrap(mkRaw());
    X.migrate(db);
    t.eq(db.getSetting('an:mig:rooms', null), null, '房間檔還沒載入：沒有 rooms 步驟');
    let ran = 0;
    X.addStep({ name: 'later', tables: ['an_later'], up: (d, h) => { ran++; d.raw.exec('CREATE TABLE IF NOT EXISTS an_later (id TEXT PRIMARY KEY)'); h.addColumn(d, 'an_later', 'note', "TEXT NOT NULL DEFAULT ''"); h.addColumn(d, 'an_later', 'note', "TEXT NOT NULL DEFAULT ''"); } });
    X.migrate(db); X.migrate(db);
    t.eq(ran, 1, '登記之後的第一次 migrate 補跑一次，之後不再跑');
    t.eq(db.all('PRAGMA table_info(an_later)').map((c) => c.name), ['id', 'note'], 'addColumn 第二次看到欄位已經在，不再 ALTER');
    t.eq(X.addColumn(db, 'an_posts', 'gen', 'TEXT'), false, '已經有的欄位：回 false');
    let bad = 0;
    for (const s of [{ name: 'Bad Name', up() {} }, { name: 'x', tables: ['rooms'], up() {} }, { name: 'y' }, { name: 'later', up() {} }]) { try { X.addStep(s); } catch (e) { bad++; } }
    t.eq(bad, 4, '名字不對、表不是 an_ 開頭、沒有 up、和別的檔撞名：都拒絕');
    let injected = false;
    try { X.addColumn(db, 'an_posts; DROP TABLE posts', 'x', 'TEXT'); } catch (e) { injected = true; }
    t.ok(injected && db.get("SELECT name FROM sqlite_master WHERE name = 'posts'"), '表名不合格就拒絕，不會拼進 SQL');
    t.eq(X.rollbackStep(db, 'later').dropped, ['an_later'], '回滾這一步只刪 an_later');
    t.ok(tables(db).includes('an_posts'), 'base 的表還在');
  }

  // ---------- 房間 ----------
  let T = new Date(2026, 11, 17, 21, 0, 0).getTime();
  function mkD() {
    let n = 0;
    const db = wrap(mkRaw());
    const D = { db, now: () => T, id: (p) => p + (++n).toString(36).padStart(4, '0'), crisis: (s) => (/不想活/.test(s) ? 'self' : '') };
    A.migrate(db);
    const acc = (id, name, mine, ai, kind) => db.run('INSERT INTO an_accounts(id, kind, name, handle, ai, mine, created_at, updated_at) VALUES(?,?,?,?,?,?,1,1)', id, kind || 'char', name, id.replace(/\W/g, ''), ai, mine);
    acc('me', '小雨', 0, 0, 'me'); acc('news', '城市新聞', 0, 1, 'news');
    acc('c_a', '江嶼', 1, 1); acc('c_b', '沈霖', 1, 1); acc('npc:lin', '林叔', 0, 1, 'npc');
    return D;
  }
  const fact = { facts: ['江嶼的作息：在暗房沖洗底片'] };

  t.section('開房：誰能當主持人、名字和種類要對、你請 TA 開的你也在場');
  {
    const D = mkD();
    const r = R.create(D, { kind: 'live', title: '  今晚的暗房  ', topic: '底片' });
    t.ok(r.id && r.room.open && r.room.title === '今晚的暗房' && r.room.kindLabel === '直播', '你開的直播：開著、標題去掉空白');
    t.ok(r.room.canManage && r.room.joined && r.room.here.length === 1 && r.room.here[0].id === 'me', '你是主持人、在場');
    t.eq(R.create(D, { kind: 'party', title: 'x' }).status, 400, '不認得的種類 → 400');
    t.eq(R.create(D, { kind: 'chat', title: '   ' }).error, '幫房間取個名字', '沒有名字 → 要你取名字');
    t.eq(R.create(D, { kind: 'chat', title: 'x', host: 'npc:lin' }).status, 403, '畫面不能替別人的角色開房');
    t.eq(R.create(D, { kind: 'chat', title: 'x', host: 'news' }).status, 404, '城市新聞不能當主持人');
    t.eq(R.create(D, { kind: 'chat', title: 'x', community: 'cm_nope' }).status, 404, '社群不存在 → 404');
    const c = R.create(D, { kind: 'radio', title: '深夜電台', host: 'c_a' });
    t.ok(c.room.host.id === 'c_a' && c.room.canManage, '你的角色當主持人：你可以管理');
    t.eq(c.room.here.map((h) => [h.id, h.host, h.why]), [['c_a', true, '主持人'], ['me', false, '你請 TA 開的']], '在場：主持人在前、你附理由');
    const s = R.create(D, { kind: 'story', title: '林叔的故事', host: 'npc:lin' }, { by: 'sys' });
    t.ok(s.id && !s.room.canManage && s.room.here.length === 1, '之後的自主功能（by sys）可以讓別人的角色開房，你不能管理、也不算在場');
  }

  t.section('在場名單：加入、離開、15 分鐘沒出現就不算在場');
  {
    const D = mkD(), id = R.create(D, { kind: 'chat', title: '聊天室' }).id;
    const j = R.join(D, id, 'c_b', '練團休息，進來看看');
    t.eq(j.room.here.map((h) => h.id), ['me', 'c_b'], '沈霖加入');
    t.eq(j.room.here[1].why, '練團休息，進來看看', '在場理由照存');
    t.eq(R.join(D, id, 'nobody').status, 404, '不存在的帳號不能加入');
    T += R.HERE_TTL + 1000;
    t.eq(R.get(D, id).room.here.length, 0, '15 分鐘沒出現：名單是空的（不灌人數）');
    R.join(D, id, 'me');
    t.ok(R.get(D, id).room.joined, '你再加入一次就回來了');
    const l = R.leave(D, id, 'me');
    t.ok(!l.room.joined, '離開');
  }

  t.section('發言：你的是 user；AI 帳號要在場、附根據；被禁言的不能說');
  {
    const D = mkD(), id = R.create(D, { kind: 'live', title: '直播' }).id;
    const m = R.say(D, id, { text: '  晚安大家 ', gen: 'ai', author: 'me' });
    t.ok(m.id && m.msg.gen === 'user' && m.msg.genLabel === '' && m.msg.text === '晚安大家', '你的發言一律 gen=user、沒有 AI 標示');
    t.eq(R.say(D, id, { text: '' }).error, '寫點什麼再送出', '空白不送');
    t.eq(R.say(D, id, { author: 'c_a', gen: 'ai', text: '我來了', basis: fact }).status, 403, '不在場的帳號不能發言');
    R.join(D, id, 'c_a', '你的角色');
    t.eq(R.say(D, id, { author: 'c_a', text: '我來了' }).status, 400, 'AI 帳號沒標 gen → 拒絕');
    t.eq(R.say(D, id, { author: 'c_a', gen: 'ai', text: '我來了' }).error, 'AI 寫的內容要附上根據（basis.facts）', 'AI 生成沒附根據 → 拒絕');
    const ai = R.say(D, id, { author: 'c_a', gen: 'ai', text: '剛從暗房出來', basis: fact });
    t.ok(ai.id && ai.msg.genLabel === 'AI 生成' && ai.msg.basis === '根據：江嶼的作息：在暗房沖洗底片', 'AI 發言標「AI 生成」並附根據');
    const sys = R.say(D, id, { author: 'c_a', gen: 'sys', kind: 'sys', text: '江嶼加入了直播' });
    t.ok(sys.msg.genLabel === '依資料整理' && sys.msg.kind === 'sys', '系統訊息標「依資料整理」');
    const mu = R.mute(D, id, 'c_a', true);
    t.eq(mu.muted, ['c_a'], '禁言江嶼');
    const no = R.say(D, id, { author: 'c_a', gen: 'ai', text: '還想說', basis: fact });
    t.ok(no.status === 403 && /禁言/.test(no.error), '被禁言的發言被拒');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_room_msgs WHERE text = '還想說'"), 0, '沒有寫進資料庫');
    t.ok(R.get(D, id).room.here.find((h) => h.id === 'c_a').muted, '在場名單標出被禁言');
    t.eq(R.mute(D, id, 'me').status, 400, '不能禁言你自己');
    R.mute(D, id, 'c_a', false);
    t.ok(R.say(D, id, { author: 'c_a', gen: 'ai', text: '謝謝', basis: fact }).id, '解除禁言後可以再說');
    const lin = R.create(D, { kind: 'story', title: '林叔', host: 'npc:lin' }, { by: 'sys' }).id;
    t.eq(R.mute(D, lin, 'c_a').status, 403, '別人當主持人的房間不能禁言');
    t.eq(R.mute(D, lin, 'npc:lin').status, 403, '主持人也不能被禁言（先擋在權限）');
    const own = R.create(D, { kind: 'chat', title: '我的', host: 'c_b' }).id;
    t.eq(R.mute(D, own, 'c_b').error, '不能禁言你自己或主持人', '自己角色的房間：主持人不能被禁言');
    const hurt = R.say(D, id, { text: '我不想活了' });
    t.eq(hurt.crisis, 'self', '很難受的話：標出來，路由會附上求助資訊');
  }

  t.section('檢舉：存下來、從畫面拿掉、可以取消；不能檢舉自己');
  {
    const D = mkD(), id = R.create(D, { kind: 'chat', title: '聊天室' }).id;
    R.join(D, id, 'c_b', '路過');
    const bad = R.say(D, id, { author: 'c_b', gen: 'ai', text: '一句不舒服的話', basis: { facts: ['沈霖的作息：練團'] } }).id;
    const mine = R.say(D, id, { text: '我說的' }).id;
    const rp = R.report(D, id, bad, '讓人不舒服');
    t.eq(rp, { ok: true, reported: true }, '檢舉成功');
    const row = D.db.get("SELECT * FROM an_room_msgs WHERE kind = 'report'");
    t.ok(row && row.ref === bad && row.author === 'me' && row.text === '讓人不舒服' && JSON.parse(row.basis).author === 'c_b', '檢舉存成一則 report：誰、哪一則、理由');
    R.report(D, id, bad, '再按一次');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_room_msgs WHERE kind = 'report'"), 1, '同一則只記一次');
    const g = R.get(D, id);
    t.ok(!g.msgs.some((m) => m.id === bad) && g.msgs.some((m) => m.id === mine) && g.hidden === 1, '被檢舉的那則從畫面拿掉，hidden = 1');
    t.ok(!g.msgs.some((m) => m.kind === 'report') && g.room.count === 2, '檢舉紀錄本身不當成訊息');
    t.eq(R.reports(D, id).reports.map((x) => [x.msg, x.reason, x.author]), [[bad, '讓人不舒服', 'c_b']], '已檢舉清單');
    t.eq(R.report(D, id, mine).status, 400, '不能檢舉自己的訊息');
    t.eq(R.report(D, id, 'rmm_nope').status, 404, '找不到的訊息 → 404');
    R.report(D, id, bad, '', false);
    t.ok(R.get(D, id).msgs.some((m) => m.id === bad), '取消檢舉：那則回來了');
  }

  t.section('關房：不能再加入、發言、禁言；檢舉照樣可以；刪除是軟刪除');
  {
    const D = mkD(), id = R.create(D, { kind: 'live', title: '直播' }).id;
    R.join(D, id, 'c_a', '你的角色');
    const said = R.say(D, id, { author: 'c_a', gen: 'ai', text: '下播前最後一句', basis: fact }).id;
    T += 1000;
    const c = R.close(D, id);
    t.ok(c.room.state === 'closed' && c.room.closedAt === T && c.room.here.length === 0, '關房：closed、記下時間、在場名單清空');
    t.ok(R.close(D, id).duplicate, '再關一次沒事');
    t.eq(R.say(D, id, { text: '還在嗎' }).status, 409, '關掉的房間不能發言');
    t.eq(R.say(D, id, { author: 'c_a', gen: 'ai', text: '還在', basis: fact }).status, 409, 'AI 也不能');
    t.eq(R.join(D, id, 'me').status, 409, '不能加入');
    t.eq(R.mute(D, id, 'c_a').status, 409, '不能禁言');
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_room_msgs WHERE room = ?', id), 1, '資料庫裡只有關房前那一則');
    t.ok(R.report(D, id, said, '事後才看到').reported, '關掉之後照樣可以檢舉');
    t.eq(cnt(D.db, "SELECT COUNT(*) n FROM an_room_msgs WHERE kind = 'report' AND room = ?", id), 1, '檢舉存下來了');
    t.ok(R.get(D, id).room.state === 'closed', '關掉的房間還讀得到（紀錄）');
    const lin = R.create(D, { kind: 'story', title: '林叔', host: 'npc:lin' }, { by: 'sys' }).id;
    t.eq(R.close(D, lin).status, 403, '別人當主持人的房間不能替 TA 關');
    t.ok(R.remove(D, id).ok, '刪除');
    t.eq(R.get(D, id), null, '刪除後讀不到（路由回 404）');
    t.ok(!R.list(D).rooms.some((r) => r.id === id), '清單裡沒有了');
    t.ok(D.db.get('SELECT deleted_at FROM an_rooms WHERE id = ?', id).deleted_at === T && cnt(D.db, 'SELECT COUNT(*) n FROM an_room_msgs WHERE room = ?', id) === 2, '資料還在（軟刪除，匯出帶得走）');
    t.eq(R.say(D, id, { text: 'x' }), null, '刪除的房間不能寫');
  }

  t.section('清單、分頁、上限、封鎖、重送');
  {
    const D = mkD();
    for (let i = 0; i < R.MAX_OPEN; i++) R.create(D, { kind: i % 2 ? 'chat' : 'live', title: '房間 ' + i });
    const over = R.create(D, { kind: 'chat', title: '再一間' });
    t.ok(over.status === 409 && over.error.includes(String(R.MAX_OPEN)), '同時開著的房間到上限：照實說要先關一個');
    const first = R.list(D, { limit: 5 }), seen = new Set(first.rooms.map((r) => r.id));
    let p = first, pages = 1;
    while (p.more) { p = R.list(D, { limit: 5, before: p.more, beforeId: p.moreId }); p.rooms.forEach((r) => seen.add(r.id)); pages++; }
    t.eq([seen.size, pages], [R.MAX_OPEN, 3], '同一毫秒開的 12 間：三頁讀完、不重複不漏');
    t.eq(R.list(D, { kind: 'live' }).rooms.length, R.MAX_OPEN / 2, '依種類篩選');
    t.eq(R.list(D, { before: 'abc' }).status, 400, '游標不對 → 400');
    t.eq(R.list(D, { state: 'gone' }).status, 400, '狀態不對 → 400');

    const D2 = mkD(), id = R.create(D2, { kind: 'chat', title: '聊天室' }).id;
    for (let i = 0; i < 120; i++) R.say(D2, id, { text: '第 ' + i + ' 句' });
    const pg1 = R.get(D2, id);
    t.ok(pg1.msgs.length === 50 && pg1.msgs[49].text === '第 119 句' && pg1.msgs[0].text === '第 70 句', '第一頁：最新 50 則，由舊到新排');
    const ids = new Set(pg1.msgs.map((m) => m.id));
    let q = pg1;
    while (q.more) { q = R.get(D2, id, { before: q.more, beforeId: q.moreId }); q.msgs.forEach((m) => ids.add(m.id)); }
    t.eq(ids.size, 120, '往前翻：120 則都讀到、不重複');
    const last = pg1.msgs[49];
    R.say(D2, id, { text: '新的一句' });
    const nw = R.get(D2, id, { after: last.at, afterId: last.id });
    t.eq(nw.msgs.map((m) => m.text), ['新的一句'], 'after 游標：只拿比它新的');
    const op = 'op_' + 'a'.repeat(20);
    const s1 = R.say(D2, id, { text: '只送一次', operationId: op }), s2 = R.say(D2, id, { text: '只送一次', operationId: op });
    t.ok(s1.id === s2.id && s2.duplicate, '同一個 operationId 重送：不重複寫');
    t.eq(R.say(D2, id, { text: '不一樣', operationId: op }).status, 409, '同一個 operationId 內容不同 → 409');

    const D3 = mkD(), lin = R.create(D3, { kind: 'live', title: '林叔的直播', host: 'npc:lin' }, { by: 'sys' }).id;
    D3.db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('npc:lin','block',1)");
    t.ok(!R.list(D3).rooms.some((r) => r.id === lin) && R.get(D3, lin) === null, '封鎖的帳號開的房間：不出現、網址也打不開');
    t.eq(R.create(D3, { kind: 'chat', title: 'x', host: 'npc:lin' }, { by: 'sys' }).status, 403, '封鎖的帳號不能開房');
  }

  t.section('訊息上限：照實說，不默默刪舊的');
  {
    const D = mkD(), id = R.create(D, { kind: 'chat', title: '聊天室' }).id;
    const ins = D.db.raw.prepare("INSERT INTO an_room_msgs(id, room, author, text, gen, created_at) VALUES(?, ?, 'me', 'x', 'user', ?)");
    D.db.raw.exec('BEGIN'); for (let i = 0; i < R.MAX_MSGS; i++) ins.run('fill' + i, id, i); D.db.raw.exec('COMMIT');
    const r = R.say(D, id, { text: '再一句' });
    t.ok(r.status === 409 && r.error.includes('舊訊息都還在'), '滿了：409，說舊訊息都還在、開新房間');
    t.eq(cnt(D.db, 'SELECT COUNT(*) n FROM an_room_msgs WHERE room = ?', id), R.MAX_MSGS, '一則都沒刪');
  }

  t.section('路由與檔案：掛在 ywAnApp 後面、載入順序、沒有模型呼叫、沒有他／她');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8'), html = fs.readFileSync(path.join(t.root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(t.root, 'sw.js'), 'utf8');
    const a = app.indexOf('function ywAnApp('), b = app.indexOf('function ywAnRoomApp('), end = app.indexOf('/* ===================== ANGEL.NET 2 結束');
    t.ok(a > 0 && b > a && end > b, 'ywAnRoomApp 緊接在 ywAnApp 後面、在 ANGEL.NET 區段裡');
    t.ok(app.includes('i.route("/", ywAnApp(e)), i.route("/", ywAnRoomApp(e))'), '路由有掛上');
    const blk = app.slice(b, end);
    for (const r of ['t.get("/api/an/rooms"', 't.post("/api/an/rooms"', 't.get("/api/an/rooms/:id"', '/join"', '/leave"', '/msgs"', '/mute"', '/report"', '/close"', 't.delete("/api/an/rooms/:id"']) t.ok(blk.includes(r), '路由 ' + r);
    t.ok(/R\.say\(D, id, \{ text: b\.text, operationId: b\.operationId \}\)/.test(roomRoutes.post('rooms/:id/msgs')), '畫面送來的發言不能指定 author／gen（一律是你）');
    t.ok(roomRoutes.post('rooms').includes('D.db.tx(() => R.create') && roomRoutes.post('rooms/:id/close').includes('D.db.tx(() => R.close'), '寫入包在交易裡');
    t.ok(html.includes('src="./yw-angel.js"') && !html.includes('src="./yw-angel-room.js"'), '首頁只載入 ANGEL 核心');
    t.ok(app.includes('globalThis.YWAngel?.registerRoomTables?.()') && app.includes('import("./yw-angel-room.js"') && roomRoutes.source.includes('await ywRoomEngine(signal)'), '先登記房間資料表，請求時才共用載入房間程式');
    const pins=JSON.parse(sw.match(/^const ENTRY_MODULE_FILES = (\[.*\]);$/m)[1]).map(row=>row[0]);
    t.ok(['yw-angel.js','yw-angel-room.js','yw-room-routes.mjs','yw-social-routes.mjs'].every(name=>pins.includes(name)) &&
      sw.slice(sw.indexOf('const SHELL_LIST'),sw.indexOf('const IN_SHELL')).includes('...ENTRY_MODULES') &&
      sw.slice(sw.indexOf('const REOPEN = [')).includes('...ENTRY_MODULES'), '房間與社群核心使用同一批完整性驗證，兩個預存清單都有');
    t.ok(!/\bfetch\(|XMLHttpRequest|document\.|window\./.test(roomSrc), 'yw-angel-room.js 不碰網路、DOM');
    const roomOnly = roomSrc.slice(0, roomSrc.indexOf('直播的內容（RL1）：主持人的段落'));
    t.ok(roomOnly.length > 1000 && !/\.llm\b|llmFor/.test(roomOnly.slice(roomOnly.indexOf('(function (G)'))), '房間本身不碰模型（只有檔尾的直播內容經 D.llmFor 拿模型）');
    const strings = (roomSrc.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strings), '畫面會看到的字沒有他／她');
  }

  // ---------- 直播的內容（RL1）：liveStep／liveStatus ----------
  // 假的模型只在這裡：llmFor 交出去的物件記下每次 stream 的參數，回我們指定的文字。真的路由（ywAnLiveLlm）在最後用原始碼檢查。
  let liveDay = 18;
  function mkLive(o = {}) {
    T = new Date(2026, 11, liveDay++, 21, 0, 0).getTime();   // 每一組從晚上 9 點開始（深夜放慢、安靜時段的測試都看鐘點）
    const D = mkD(), db = D.db, calls = [], asked = [];
    const tie = (a, b, fam) => db.run('INSERT INTO an_ties(a, b, follow, fam, updated_at) VALUES(?,?,1,?,1)', a, b, fam);
    db.run("UPDATE an_accounts SET bio = '攝影師｜安靜', tag = '你的角色' WHERE id = 'c_a'");
    db.run("UPDATE an_accounts SET bio = '樂手', interests = '[\"music\"]' WHERE id = 'c_b'");
    tie('c_b', 'c_a', 0.5); tie('npc:lin', 'c_a', 0.2); tie('c_b', 'me', 0.7); tie('npc:lin', 'me', 0.4);
    const L = {
      reply: o.reply || (() => JSON.stringify({ lines: [] })),
      llm: o.llm === undefined ? { name: 'test', model: 'm1', ywSrc: { providerId: 'pv1' }, stream: async (a) => { calls.push(a); if (L.during) L.during(a); return typeof L.reply === 'function' ? L.reply(a) : L.reply; } } : o.llm
    };
    Object.assign(D, {
      llmFor: (id) => { asked.push(id); return L.llm ? { llm: L.llm, route: { mode: 'own', provider: 'P', model: 'm1', bound: false } } : { llm: null, route: null, why: L.why || 'no-model' }; },
      schedule: async (id) => (id === 'c_a' ? '在暗房沖洗底片（工作室）' : null),
      awake: (a) => !(a && a.sleep === 'always'),
      bad: (s) => /不雅/.test(s), userText: (s) => String(s).replace(/https?:\/\/\S+/g, '（連結）'), me: () => ({ name: '小雨', call: '小雨' })
    });
    D.allowed=()=>true;
    A.setCfg(db,{soul:true});
    return { D, db, calls, asked, L };
  }
  const aiRows = (db, room) => db.all("SELECT * FROM an_room_msgs WHERE room = ? AND author <> 'me' AND kind = 'msg'", room);
  const lines = (...a) => JSON.stringify({ lines: a.map(([who, text]) => ({ who, text })) });

  t.section('直播：沒有模型（沒設定、示範用的假模型、教學角色）→ 一句都不寫，照實說原因');
  {
    const { D, db, calls } = mkLive({ llm: null });
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a', topic: '底片' }).id;
    const r = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(r.why === 'no-model' && r.made === 0 && r.notice && r.notice.title === '還沒有可用的模型' && r.notice.acts.includes('ai'), '沒有模型：why no-model、橫幅照實說、按鈕去 AI 設定');
    t.eq(aiRows(db, id).length, 0, '0 則 AI 的話（沒有範本句）');
    t.eq([r.calls, r.day.used], [0, 0], '沒有呼叫就不算次數');
    const mk = mkLive({ llm: { name: 'mock', model: 'mock', stream: async () => lines(['江嶼', '範本句']) } });
    const id2 = R.create(mk.D, { kind: 'live', title: '直播', host: 'c_a' }).id;
    const r2 = await R.liveStep(mk.D, id2, { by: 'auto', visible: true });
    t.ok(r2.why === 'no-model' && aiRows(mk.db, id2).length === 0, 'mock 模型：一樣算沒有模型，0 則假留言');
    const sb = mkLive({ llm: null }); sb.L.why = 'sandbox';
    const id3 = R.create(sb.D, { kind: 'live', title: '直播', host: 'c_a' }).id;
    t.eq((await R.liveStep(sb.D, id3, { by: 'auto', visible: true })).why, 'sandbox', '新手教學角色：照實說只用示範內容');
    R.say(D, id, { text: '有人在嗎' });
    const rr = await R.liveStep(D, id, { by: 'reply' });
    t.ok(rr.why === 'no-model' && aiRows(db, id).length === 0 && calls.length === 0, '你說話後要回覆：沒有模型也一句都不寫');
    const st = R.liveStatus(D, id);
    t.ok(st.ready === false && st.why === 'no-model' && st.notice.kind === 'no-model', '狀態：ready false、原因 no-model');
  }

  t.section('直播：主持人段落＋觀眾留言，只用在場的真帳號；每則 gen=ai 附根據；計費用 ANGEL 的常數');
  {
    const { D, db, calls, asked, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a', topic: '底片' }).id;
    L.reply = lines(['江嶼', '晚上好，今天在暗房沖底片。'], ['江嶼', '這卷是上週拍的街景。'], ['沈霖', '想看那卷街景！'], ['林叔', '我也來了'], ['路人', '冒充的'], ['沈霖', '第二句']);
    const r = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.eq(r.made, 3, '寫成 3 則：主持人兩句、沈霖一句（林叔不在場、路人不存在、沈霖第二句都不收）');
    t.eq(asked, ['c_a'], '用主持人自己的模型（llmFor 帶主持人 id，路由走 characterId）');
    const a = calls[0];
    t.ok(a.purpose === 'task' && a.ywK === A.BILL_K && a.ywK === 'angel' && a.tag === 'angel_live' && !a.mock, '計費：purpose task、ywK = YWAngel.BILL_K（angel）、tag angel_live、不帶 mock');
    t.ok(a.system.includes('作息：在暗房沖洗底片（工作室）') && a.system.includes('沈霖') && !a.system.includes('林叔'), '提示詞：主持人的作息事實、在場的沈霖；不在場的林叔不出現');
    t.ok(a.system.includes('適合所有年齡') && a.system.includes('不談戀愛、親密、性') && a.system.includes('不要自稱真人'), '提示詞：公開場合全年齡、不談戀愛、不自稱真人');
    const rows = aiRows(db, id);
    t.ok(rows.length === 3 && rows.every((m) => m.gen === 'ai' && JSON.parse(m.basis).facts.length > 0), '每一則都是 gen=ai、basis.facts 不是空的');
    const host = rows.filter((m) => m.author === 'c_a'), cb = rows.find((m) => m.author === 'c_b');
    t.ok(JSON.parse(host[0].basis).facts.includes('直播：暗房直播') && JSON.parse(host[0].basis).facts.includes('作息：在暗房沖洗底片（工作室）'), '主持人那句的根據：直播、作息');
    t.eq(JSON.parse(cb.basis).facts, ['在場：追蹤江嶼', '直播：暗房直播'], '觀眾那句的根據：在場理由、直播');
    t.ok(r.msgs.every((m) => m.genLabel === 'AI 生成' && /^根據：/.test(m.basis)), '回傳的訊息畫面上標「AI 生成」＋「根據：…」');
    const g = R.get(D, id);
    t.ok(g.room.here.some((h) => h.id === 'c_b' && h.why === '追蹤江嶼') && !g.room.here.some((h) => h.id === 'npc:lin'), '在場名單：沈霖附理由；熟悉度不夠的林叔沒被灌進來');
    t.eq([r.calls, r.cap, r.day.used, r.day.cap], [1, R.LIVE.roomCap, 1, R.LIVE.dayCap], '這一場 1/12、今天 1/20');
    t.ok(r.route && r.route.mode === 'own', '回傳用的是哪個模型（route）');
    t.eq(aiRows(db, id).filter((m) => m.author === 'npc:lin' || m.author === 'me').length, 0, '沒有替不在場的帳號或你說話');
  }

  t.section('直播：只在畫面看得見、你在房間、沒在打字時往下；間隔與越久沒人說話越慢');
  {
    const { D, calls, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    let k = 0; L.reply = () => lines(['江嶼', ['先講顯影液的溫度', '底片要避光收好', '接著換定影', '最後掛起來晾乾'][k++]]);
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: false })).why, 'hidden', '畫面看不見（visible 不是 true）：不往下');
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true, typing: true })).why, 'typing', '你在打字：不插話');
    t.eq(calls.length, 0, '都沒有呼叫模型');
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).made, 1, '看得見：寫一段');
    T += 30e3;
    const g1 = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(g1.why === 'gap' && g1.wait === R.LIVE.autoGap - 30e3 && g1.notice === null, '自動段落之間至少 75 秒：回 wait，沒有橫幅');
    T += 45e3;
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).made, 1, '到了就再寫一段');
    T += R.LIVE.autoGap;
    const g2 = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(g2.why === 'gap' && g2.wait === R.LIVE.autoGap, '連續兩段沒人說話：間隔變兩倍');
    R.say(D, id, { text: '我在看' });
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).made, 1, '你說話之後：回到一般的間隔');
    R.leave(D, id, 'me');
    T += 10 * 6e4;
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'away', '你離開直播間：不往下');
    const n0 = calls.length;
    R.join(D, id, 'me');
    const st = R.liveStatus(D, id);
    t.ok(st.why === '' && st.ready && calls.length === n0, '狀態：現在可以往下、而且不呼叫模型');
  }

  t.section('直播：連續沒人說話就停下來等你；你說話或按再試一次才繼續');
  {
    const { D, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    let k = 0; L.reply = () => lines(['江嶼', ['先講顯影液的溫度', '底片要避光收好', '接著換定影', '最後掛起來晾乾', '剪成六張一條', '放進保存袋', '再掃描成檔案', '明天繼續'][k++]]);
    for (let i = 0; i < R.LIVE.idle; i++) { const r = await R.liveStep(D, id, { by: 'auto', visible: true }); t.ok(r.made === 1, '第 ' + (i + 1) + ' 段'); T += 10 * 6e4; }
    const s = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(s.why === 'idle' && s.notice.title === '直播先停在這裡' && s.notice.acts.includes('retry'), '連續 ' + R.LIVE.idle + ' 段沒人說話：停下來，照實說');
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true, force: true })).made, 1, '按「再試一次」（force）：繼續');
  }

  t.section('直播：回你的話（ref 指回你那則、只回一次）；很難受的話不交給模型');
  {
    const { D, db, calls, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    const my = R.say(D, id, { text: '底片要放多久？ https://example.com/x' }).id;
    L.reply = lines(['沈霖', '我也想知道'], ['江嶼', '大概十分鐘，看溫度。'], ['沈霖', '第二則']);
    const r = await R.liveStep(D, id, { by: 'reply', msg: my });
    const rep = aiRows(db, id).find((m) => m.author === 'c_a');
    t.ok(r.replied && rep && rep.ref === my && r.msgs.find((m) => m.author.id === 'c_a').replyTo === my, '主持人回你那則：ref 指回你的訊息、畫面拿得到 replyTo');
    t.eq(JSON.parse(rep.basis).facts, ['你在直播間說的話', '主持人'], '回覆的根據：你說的話');
    t.ok(calls[0].system.includes('底片要放多久？ （連結）') && !calls[0].system.includes('example.com'), '你的話先經過 userText（網址不進提示詞）');
    t.eq(aiRows(db, id).filter((m) => m.author === 'c_b').length, 1, '觀眾最多一則');
    T += R.LIVE.gap;
    t.eq((await R.liveStep(D, id, { by: 'reply', msg: my })).why, 'nothing', '同一則已經回過：不再回');
    T += R.LIVE.gap;
    const n0 = calls.length, hurt = R.say(D, id, { text: '我不想活了' });
    t.eq(hurt.crisis, 'self', '很難受的話：發言本身照存、路由附專線');
    const c = await R.liveStep(D, id, { by: 'reply', msg: hurt.id });
    t.ok(c.why === 'crisis' && c.crisis === 'self' && calls.length === n0, '不交給模型回');
    T += R.LIVE.autoGap;
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'crisis', '之後 10 分鐘自動段落也先停');
    T += 11 * 6e4;
    const ok = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(ok.why === '' && !calls[calls.length - 1].system.includes('不想活'), '10 分鐘後繼續，那句話不在提示詞裡');
    T += 11 * 6e4;
    t.eq((await R.liveStep(D, id, { by: 'reply' })).why, 'nothing', '最近 10 分鐘沒說話：沒有要回的');
  }

  t.section('直播：每天上限到了就停、回報原因；每場上限；0＝關掉');
  {
    const { D, db, calls, L } = mkLive();
    t.eq(R.liveCfg(D).dayCap, R.LIVE.dayCap, '每天上限預設 ' + R.LIVE.dayCap);
    t.eq(R.setLiveCfg(D, { dayCap: 99 }).status, 400, '超過 ' + R.LIVE.dayMax + ' → 400');
    t.eq(R.setLiveCfg(D, { dayCap: '2' }).status, 400, '不是整數 → 400');
    t.eq(R.setLiveCfg(D, { dayCap: 2 }).dayCap, 2, '設成每天 2 次');
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    let k = 0; L.reply = () => lines(['江嶼', ['第一段的內容', '換個話題聊相機', '最後一段'][k++]]);
    await R.liveStep(D, id, { by: 'auto', visible: true }); T += 2 * 6e4;
    await R.liveStep(D, id, { by: 'auto', visible: true }); T += 2 * 6e4;
    const cap = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(cap.why === 'day-cap' && cap.notice.title === '今天直播的生成用完了' && cap.notice.text.includes('2 次') && cap.day.used === 2, '超過每天上限：停止生成、照實說（今天的 2 次都用過了）');
    t.eq(calls.length, 2, '第三次沒有呼叫模型');
    R.say(D, id, { text: '還在嗎' });
    t.eq((await R.liveStep(D, id, { by: 'reply' })).why, 'day-cap', '你說話也一樣：不超過每天上限');
    t.eq(aiRows(db, id).length, 2, '只有兩段');
    T += 864e5;
    R.join(D, id, 'me');
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).made, 1, '隔天歸零，繼續');
    R.setLiveCfg(D, { dayCap: 0 });
    T += 2 * 6e4;
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'live-off', '設成 0：直播的生成關掉');
    R.setLiveCfg(D, { dayCap: 20 });
    const raw = db.get('SELECT cfg FROM an_rooms WHERE id = ?', id).cfg, c = JSON.parse(raw);
    c.live.calls = R.LIVE.roomCap; db.run('UPDATE an_rooms SET cfg = ? WHERE id = ?', JSON.stringify(c), id);
    const rc = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(rc.why === 'room-cap' && rc.notice.text.includes(String(R.LIVE.roomCap)), '每一場最多 ' + R.LIVE.roomCap + ' 次：用完照實說');
    R.join(D, id, 'c_b', '路過'); R.say(D, id, { text: 'x' });
    t.ok(JSON.parse(db.get('SELECT cfg FROM an_rooms WHERE id = ?', id).cfg).live.calls === R.LIVE.roomCap, '加入、發言不會蓋掉這一場的次數（cfg.live 留著）');
  }

  t.section('直播：暫停、關掉模型、安靜時段都不呼叫模型');
  {
    const { D, db, calls, L } = mkLive();
    L.reply = lines(['江嶼', '會被丟掉的一句']);
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    db.setSetting('an:cfg', { freq: 'off' });
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'paused', 'ANGEL.NET 生成暫停：不說話');
    db.setSetting('yw:pauseAll', { at: T, prev: {} });
    const p = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(p.why === 'paused-all' && p.notice.acts.includes('pause'), '暫停所有自主活動：照實說、按鈕回到「誰可以主動找你」');
    db.run("DELETE FROM settings WHERE key = 'yw:pauseAll'");
    db.setSetting('an:cfg', { ai: false });
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'ai-off', '關掉模型：不說話');
    db.setSetting('an:cfg', { quiet: { on: true, from: '20:00', to: '23:30' } });
    const q = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(q.why === 'quiet' && q.notice.text.includes('20:00–23:30'), '安靜時段：不說話、寫出時段');
    R.say(D, id, { text: '安靜時段問一句' });
    t.eq((await R.liveStep(D, id, { by: 'reply' })).why, 'quiet', '你說話也照你設的安靜時段');
    t.eq(calls.length, 0, '都沒有呼叫模型');
    db.setSetting('an:cfg', {});
    L.during = () => db.setSetting('an:cfg', { freq: 'off' });
    const mid = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(mid.why === 'paused' && aiRows(db, id).length === 0, '生成到一半按了暫停：寫好的也不放進去');
  }

  t.section('直播：模型出錯照實說、停止自動推進；格式不對、全部被擋都不寫');
  {
    const { D, db, calls, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    L.reply = () => { throw Object.assign(new Error('API 錯誤 402: 今天的「其他背景工作」額度（100 次）用完了'), { status: 402 }); };
    const f = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(f.why === 'held' && f.fail.kind === 'quota' && f.notice.title === '直播間的 AI 帳號沒有說成' && f.notice.text.includes('其他背景工作') && f.notice.acts.includes('quota'), '額度用完：照登哪一類額度、按鈕查看額度');
    t.eq(aiRows(db, id).length, 0, '一句都沒寫');
    T += 10 * 6e4;
    const n0 = calls.length;
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).why, 'held', '之後自動推進先停');
    R.say(D, id, { text: '怎麼了' });
    t.eq((await R.liveStep(D, id, { by: 'reply' })).why, 'held', '要你處理的原因：回覆也先不送');
    t.eq(calls.length, n0, '沒有自己重試');
    t.ok(R.liveStatus(D, id).notice.kind === 'quota', '狀態也帶著原因');
    L.reply = lines(['江嶼', '好了，回來了。']);
    const ok = await R.liveStep(D, id, { by: 'auto', visible: true, force: true });
    t.ok(ok.made === 1 && R.liveStatus(D, id).notice === null, '按「再試一次」：寫成了就清掉原因');
    T += 10 * 6e4;
    L.reply = 'not json';
    const fm = await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(fm.why === 'held' && fm.fail.kind === 'format' && aiRows(db, id).length === 1, '格式不對：不寫，照實說');
    T += 10 * 6e4;
    L.reply = lines(['江嶼', '好了，回來了。'], ['江嶼', '這句不雅'], ['沈霖', '']);
    const rj = await R.liveStep(D, id, { by: 'auto', visible: true, force: true });
    t.ok(rj.why === 'rejected' && rj.notice.title === '這次沒有寫成' && aiRows(db, id).length === 1, '重複的、D.bad 擋掉的、空的：一句都不放、照實說');
    T += 10 * 6e4;
    L.reply = () => new Promise(() => {});
    const ac = new AbortController();
    const pr = R.liveStep(D, id, { by: 'auto', visible: true, force: true, signal: ac.signal });
    const busy = await R.liveStep(D, id, { by: 'auto', visible: true, force: true });
    t.eq(busy.why, 'busy', '上一段還在寫：同一個房間不會同時再叫一次');
    ac.abort();
    const cx = await pr;
    t.ok(cx.why === 'cancelled' && !JSON.parse(db.get('SELECT cfg FROM an_rooms WHERE id = ?', id).cfg).live.fail, '你離開（請求取消）：不記成失敗');
    T += 10 * 6e4;
    const tmo = await R.liveStep(D, id, { by: 'auto', visible: true, force: true, timeout: 20 });
    t.ok(tmo.why === 'held' && tmo.fail.kind === 'timeout', '等太久：記成逾時，照實說');
  }

  t.section('直播：禁言、封鎖、靜音的帳號不說話；你開播時由最熟你的在場帳號回你');
  {
    const { D, db, calls, asked, L } = mkLive();
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    R.join(D, id, 'c_b', '追蹤江嶼');
    R.mute(D, id, 'c_b', true);
    L.reply = lines(['江嶼', '今天聊顯影液。'], ['沈霖', '被禁言還想說']);
    await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(!calls[0].system.includes('沈霖') && aiRows(db, id).every((m) => m.author !== 'c_b'), '房間禁言：不在提示詞裡、說了也不收');
    R.mute(D, id, 'c_b', false);
    db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_b','mute',1)");
    T += 10 * 6e4;
    L.reply = lines(['江嶼', '換個話題：相機保養。'], ['沈霖', '靜音了還想說']);
    await R.liveStep(D, id, { by: 'auto', visible: true });
    t.ok(!calls[1].system.includes('沈霖') && aiRows(db, id).every((m) => m.author !== 'c_b'), 'ANGEL.NET 靜音的帳號：也不說話');
    db.run("DELETE FROM an_blocks WHERE target = 'c_b'");

    const mine = mkLive();
    const me = R.create(mine.D, { kind: 'live', title: '我的直播' }).id;
    mine.L.reply = lines(['沈霖', '我也想看']);
    const a0 = await R.liveStep(mine.D, me, { by: 'auto', visible: true });
    t.ok(a0.made === 1 && mine.asked[0] === '' && mine.calls[0].system.includes('使用者本人是主持人'), '你開播：用預設的模型（llmFor 帶空字串），只寫觀眾留言、不替你說話');
    const hh = R.get(mine.D, me).room.here.map((h) => [h.id, h.why]);
    t.eq(hh, [['me', '主持人'], ['c_b', '追蹤你，很熟'], ['npc:lin', '追蹤你']], '觀眾是追蹤你、夠熟的帳號，各附在場理由（江嶼沒追蹤你，不會被拉進來）');
    const q = R.say(mine.D, me, { text: '大家晚安' }).id;
    T += R.LIVE.gap;
    mine.L.reply = lines(['沈霖', '晚安！'], ['林叔', '晚安啊']);
    const rp = await R.liveStep(mine.D, me, { by: 'reply', msg: q });
    t.ok(rp.replied && aiRows(mine.db, me).find((m) => m.ref === q).author === 'c_b', '你開播時：由在場、最熟你的沈霖回你');
    const nob = mkLive();
    nob.db.run("DELETE FROM an_ties WHERE b = 'me'");
    const nid = R.create(nob.D, { kind: 'live', title: '沒人看' }).id;
    const nb = await R.liveStep(nob.D, nid, { by: 'auto', visible: true });
    t.ok(nb.why === 'nobody' && nb.notice.title === '沒有 AI 帳號在場' && nob.calls.length === 0 && R.get(nob.D, nid).room.here.length === 1, '沒有人追蹤你：照實說沒有 AI 帳號在場，不灌人數、不呼叫模型');
    const sl = mkLive();
    sl.db.run(`UPDATE an_accounts SET habit = '{"sleep":"always"}' WHERE id = 'c_a'`);
    const sid = R.create(sl.D, { kind: 'live', title: '睡著的主持人', host: 'c_a' }).id;
    t.eq((await R.liveStep(sl.D, sid, { by: 'auto', visible: true })).why, 'host-asleep', '主持人照作息在睡覺：照實說');
  }

  t.section('直播：房間種類、關掉、刪除');
  {
    const { D } = mkLive();
    const chat = R.create(D, { kind: 'chat', title: '聊天室' }).id;
    t.eq((await R.liveStep(D, chat, { by: 'auto', visible: true })).status, 400, '不是直播間 → 400');
    t.eq(R.liveStatus(D, chat).status, 400, '狀態也是 400');
    const id = R.create(D, { kind: 'live', title: '暗房直播', host: 'c_a' }).id;
    R.close(D, id);
    t.eq((await R.liveStep(D, id, { by: 'auto', visible: true })).status, 409, '結束的直播 → 409');
    t.ok(R.liveStatus(D, id).why === 'closed' && R.liveStatus(D, id).notice === null, '結束的直播：狀態 closed');
    R.remove(D, id);
    t.eq(await R.liveStep(D, id, { by: 'auto', visible: true }), null, '刪除的 → 404');
  }

  t.section('直播：路由、模型的路、用量標籤、文案');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const b = app.indexOf('function ywAnLiveLlm('), end = app.indexOf('/* ===================== ANGEL.NET 2 結束');
    const blk = app.slice(b, end);
    t.ok(b > 0 && app.indexOf('function ywAnRoomApp(') > b, 'ywAnLiveLlm 在 ywAnRoomApp 前面');
    t.ok(/ywRoutingRole\(A\.db, id\)/.test(blk) && /A\.llm\.get\(role \? \{ characterId: id \} : \{\}\)/.test(blk) && blk.includes('ywDesignRoute(A,'), '主持人的模型：和 /api/ai/design 帶 characterId 同一條路，回 route');
    t.ok(/l\.name === "mock" \|\| A\.llm\.forceMock\) return \{ llm: null/.test(blk) && /l\.name === "sandbox"\) return \{ llm: null/.test(blk), 'mock、sandbox 都算沒有模型（不給假模型）');
    for (const r of ['t.get("/api/an/live/cfg"', 't.post("/api/an/live/cfg"', 't.get("/api/an/rooms/:id/live"', 't.post("/api/an/rooms/:id/live"']) t.ok(blk.includes(r), '路由 ' + r);
    t.ok(roomRoutes.post('rooms/:id/live').includes('visible: b.visible === true') && roomRoutes.post('rooms/:id/live').includes('signal: c.req.raw.signal'), 'visible 只認 true；你離開時請求取消會傳下去');
    t.ok(/angel_live: "ANGEL Live 直播"/.test(app), '用量頁有「ANGEL Live 直播」的名稱');
    const live = roomSrc.slice(roomSrc.indexOf('直播的內容（RL1）：主持人的段落'), roomSrc.indexOf('角色依作息自己開播（RL3）：預設關閉') > 0 ? roomSrc.indexOf('角色依作息自己開播（RL3）：預設關閉') : undefined);   // RL3 的開場白另外測
    t.ok(!/templates|clubChat|dmReplies|Math\.random/.test(live), '直播內容沒有範本句庫、沒有亂數');
    t.ok((live.match(/say\(D, /g) || []).length === 1 && /say\(D, r\.id, \{ author: g1\.who, gen: 'ai', text: g1\.text, basis: \{ facts: g1\.facts \}/.test(live), '只有一個寫入點：gen=ai＋basis.facts');
    t.ok(!/[他她]/.test((live.match(/'[^'\n]*'/g) || []).join('')), '直播的文字沒有他／她');
  }
  // ---------- 直播的畫面（RL2：os/angel/an-room.js）；瀏覽器那一半在 tools/perf-test/angel-live.e2e.mjs ----------
  t.section('直播的畫面：退出即停、只在看得見時往下、照實說、文案');
  {
    const ui = fs.readFileSync(path.join(t.root, 'os/angel/an-room.js'), 'utf8');
    const html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8'), main = fs.readFileSync(path.join(t.root, 'os/angel/an-main.js'), 'utf8');
    t.ok(/AN\.addSub\('live', 'live', SUB\)/.test(ui) && /AN\.openRoom = openRoom/.test(ui), '登記「直播」子頁、提供深連結用的 AN.openRoom');
    t.ok(html.indexOf('angel/an-room.js') > html.indexOf('angel/an-core.js') && html.indexOf('angel/an-room.js') < html.indexOf('angel/an-main.js'), 'Angel.html 在 an-core.js 之後、an-main.js 之前載入 an-room.js');
    t.ok(/AN\.room\.stopAll\('tab'\)/.test(main), '換分頁時停（an-main.js 的 setTab）');
    for (const ev of ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered']) t.ok(ui.includes("'" + ev + "'"), '跟著 ' + ev + ' 停或接著往下');
    t.ok(/window\.addEventListener\('pagehide', function \(\) \{ stopAll\(\); \}\)/.test(ui), 'pagehide 時停');
    const stop = ui.slice(ui.indexOf('function stopAll('), ui.indexOf('function resume('));
    t.ok(/clearTimeout\(c\.timer\)/.test(stop) && /c\.ctl\.abort\(\)/.test(stop) && /speechSynthesis/.test(stop) && /audio,video/.test(stop), 'stopAll：清計時、取消請求、停聲音');
    t.ok(/visible: shown\(\)/.test(ui) && !/visible: true/.test(ui), '自動段落的 visible 由畫面真的看不看得見決定（不寫死 true）');
    t.ok(/AN\.api\('\/api\/an\/rooms\/' \+ encodeURIComponent\(c\.id\) \+ '\/join'/.test(ui.slice(ui.indexOf('function resume('))), '回到畫面先 join 再往下');
    t.ok(!/setInterval/.test(ui), '不自己輪詢：只照後端回的 wait／next 排下一次');
    for (const k of ['angel', 'live', 'pause', 'ai', 'retry', 'quota', 'ledger', 'topup', 'login']) t.ok(new RegExp('\\b' + k + ": \\['").test(ui), 'notice 的按鈕代號 ' + k + ' 有對應的動作');
    t.ok(!/templates|Math\.random\(\) - 0\.5|範例句/.test(ui), '畫面沒有範本句、不亂挑帳號');
    t.ok(!/[他她]/.test((ui.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '畫面上的字沒有他／她');
  }

  // ---------- 角色依作息自己開播（RL3）：tick 的格子 live_open（N8）、預設關、上限、暫停、停用時結束、重開不補 ----------
  // 用真的 YWAngel.tick（和 index.html 一樣兩個檔都載入），假的只有 D 的資料來源和模型（照提示裡的格子回 JSON）。
  let autoDay = 4;
  const SAY = ['大家好，剛把底片放進顯影液', '今天的鼓點有點亂，邊練邊聊', '燈光調暗了，先聽一段貝斯', '水溫剛好二十度，慢慢等', '剛換了新的弦，音色亮很多', '這卷拍的是雨後的老街', '再來一遍副歌，這次慢一點', '定影完先晾著，聊聊構圖'];
  function mkAuto(o = {}) {
    let now = new Date(2027, 0, autoDay++, 15, 0, 0).getTime(), n = 0, k = 0;
    const db = wrap(mkRaw()), calls = [];
    const cast = [
      { id: 'c_a', name: '江嶼', mine: true, kind: 'char', tag: '你的角色', job: '攝影師', persona: '嘴硬心軟', cp: [], sleep: ['01:00', '08:00'], likes: [] },
      { id: 'c_b', name: '沈霖', mine: true, kind: 'char', tag: '你的角色', job: '樂團主唱', persona: '安靜', cp: [], sleep: ['02:00', '09:00'], likes: [] },
      { id: 'npc:lin', name: '林叔', mine: false, kind: 'npc', tag: '新霓市居民', job: '咖啡店老闆', persona: '話少', cp: [], sleep: ['00:30', '06:30'] }
    ];
    const S = { sched: Object.assign({ c_a: '在暗房沖洗底片（工作室）', c_b: '練團（地下室）' }, o.sched || {}), life: {}, during: null };
    const L = { name: 'test', model: 'm1', stream: async (req) => {
      calls.push(req);
      if (S.during) S.during(req);
      const out = {};
      [...req.system.matchAll(/^(s\d+)｜(.+?)（共 (\d+) 句，依序由 (.+?) 說/mg)].forEach((m) => { out[m[1]] = m[4].split('→').map((w) => ({ who: w, text: SAY[(k++) % SAY.length] + '（' + k + '）', stance: 'neutral' })); });
      return JSON.stringify(out);
    } };
    const D = {
      db, now: () => now, set: (t) => { now = t; }, id: (p) => p + (++n).toString(36).padStart(4, '0'),
      cast: () => cast, me: () => ({ name: '小雨', call: '小雨', avatar: null }),
      awake: (a, t) => { const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(), f = (x) => { const [h, mm] = x.split(':').map(Number); return h * 60 + mm; }, s = f(a.sleep[0]), w = f(a.sleep[1]); return s < w ? !(m >= s && m < w) : !(m >= s || m < w); },
      schedule: async (id) => S.sched[id] || null, rels: () => [], bond: () => 0.5, worldFriends: () => [], worldTeams: () => [],
      llm: () => L, bad: (s) => /不雅/.test(s), crisis: (s) => (/不想活/.test(s) ? 'self' : ''), userText: (s) => String(s),
      life: (id) => S.life[id] || { ok: true, items: [], mood: null }
    };
    // 依作息開播除了直播開關，也需要公開生活類別的授權。
    D.allowed=()=>true;
    A.setCfg(db,{soul:true});
    return { D, db, calls, S, L, go: (min) => { now += min * 6e4; } };
  }
  const lives = (db) => db.all("SELECT * FROM an_rooms WHERE kind = 'live' ORDER BY created_at, id").map((r) => Object.assign(r, { c: JSON.parse(r.cfg) }));
  const autoLives = (db) => lives(db).filter((r) => r.c.auto);

  t.section('RL3 依作息開播：預設關閉，tick 不排直播格子、不開房、不通知');
  {
    const X = mkAuto();
    t.ok(A.slotKind('live_open') && A.slotKind('live_open').dailyCap === R.AUTO.capMax && A.slotKind('live_open').perTick === 1, '登記成 N8 的格子種類 live_open（一天最多 ' + R.AUTO.capMax + ' 格、一次 tick 一格）');
    const v = R.liveCfg(X.D);
    t.ok(v.auto.on === false && v.auto.cap === 1 && v.stage.voice === false && v.stage.avatar === false, '預設：依作息開播關、每天 1 場；舞台的聲音、形象都關');
    t.eq(v.dayCap, R.LIVE.dayCap, '直播每天的上限照舊（沒有改預設）');
    for (let i = 0; i < 3; i++) { const r = await A.tick(X.D, { force: true }); t.ok(!(r.kinds && r.kinds.live_open), '第 ' + (i + 1) + ' 次 tick：沒有直播格子'); X.go(40); }
    t.eq(lives(X.db).length, 0, '一場直播都沒開');
    t.ok(X.calls.length > 0 && X.calls.every((c) => !c.system.includes('開了一場 ANGEL.NET 直播')), '模型照常寫別的格子，提示裡沒有開播');
    t.eq(cnt(X.db, "SELECT COUNT(*) n FROM an_notes WHERE kind = 'live'"), 0, '沒有開播通知');
  }

  t.section('RL3 依作息開播：打開後照作息開一場，開場白 AI 生成附根據，不另外多叫模型');
  {
    const X = mkAuto();
    await A.tick(X.D, { syncOnly: true });
    const on = R.setLiveCfg(X.D, { auto: { on: true } });
    t.ok(on.auto.on && on.auto.cap === 1 && on.dayCap === R.LIVE.dayCap, '打開：只改開關，每天上限照舊');
    t.eq(X.db.getSetting('an:live.cfg', {}).auto.since, X.D.now(), '記下從什麼時候開始（關著時錯過的不補）');
    const c0 = X.calls.length, r = await A.tick(X.D, {});
    t.ok(r.kinds && r.kinds.live_open === 1 && X.calls.length - c0 === 1, '這次 tick 開了一場，而且只呼叫一次模型（開場白和其他格子同一次寫）');
    const al = autoLives(X.db);
    t.eq(al.length, 1, '一場依作息開的直播');
    const room = al[0], first = X.db.all('SELECT * FROM an_room_msgs WHERE room = ?', room.id);
    t.ok(room.state === 'open' && room.c.auto.by === 'schedule' && /暗房|練團/.test(room.title) && room.c.auto.topic, '房間：開著、標題是作息、記下 auto（作息、主題）');
    t.ok(first.length === 1 && first[0].author === room.host && first[0].gen === 'ai' && JSON.parse(first[0].basis).facts.some((f) => f.includes('的作息：')), '開場白：主持人說的、gen=ai、根據寫作息');
    t.ok(X.calls[X.calls.length - 1].system.includes('開了一場 ANGEL.NET 直播') && X.calls[X.calls.length - 1].system.includes('不要說有多少人在看'), '提示詞：只寫作息裡的事，不灌觀眾人數');
    const nt = X.db.get("SELECT * FROM an_notes WHERE kind = 'live'");
    t.ok(nt && nt.post === room.id && nt.text.includes('依作息開了直播'), '通知你：「某某 依作息開了直播：…」，點了進那個直播間');
    const v = R.list(X.D, { kind: 'live', state: 'open' }).rooms[0];
    t.ok(v.auto && v.auto.act && v.auto.seen === false && v.auto.end === '', '清單上看得出是依作息開的、你還沒進來過');
    t.eq(X.db.get("SELECT kind FROM an_posts WHERE author = ? AND created_at = ? AND kind = 'post' AND gen = 'ai'", room.host, X.D.now()), undefined, '開播的那位這次不另外發依作息的動態（格子先給直播）');
  }

  t.section('RL3 依作息開播：每天上限、最短間隔、同時只開一場、沒人進來 2 小時後結束、隔天歸零');
  {
    const X = mkAuto();
    await A.tick(X.D, { syncOnly: true });
    R.setLiveCfg(X.D, { auto: { on: true } });
    await A.tick(X.D, {}); X.go(40);
    t.eq(autoLives(X.db).length, 1, '第一場');
    await A.tick(X.D, {}); X.go(40);
    t.ok(autoLives(X.db).length === 1 && R.liveCfg(X.D).auto.why === 'cap', '上限 1 場：不開第二場（why cap）');
    R.setLiveCfg(X.D, { auto: { cap: 2 } });
    t.eq(R.liveCfg(X.D).auto.why, 'open', '調成 2 場：第一場還開著（沒人進來），先不開第二場');
    X.go(60);   // 開播後 2 小時多
    const s = R.list(X.D, { kind: 'live' }).rooms.find((x) => x.auto);
    t.ok(s && s.state === 'closed' && s.auto.end === 'idle', '沒人進來：開播 2 小時後自動結束（auto.end idle）');
    t.eq(cnt(X.db, "SELECT COUNT(*) n FROM an_room_msgs WHERE room = ? AND gen <> 'ai'", s.id), 0, '自動結束不寫任何假訊息');
    t.eq(R.liveCfg(X.D).auto.why, 'gap', '離上一場不到 3 小時：不開（why gap）');
    X.go(70);
    await A.tick(X.D, {}); X.go(40);
    const al = autoLives(X.db);
    t.ok(al.length === 2 && al[0].host !== al[1].host, '隔 3 小時：第二場，換另一位（同一位一天只依作息開一場）');
    R.join(X.D, al[1].id, 'me');
    X.go(200);
    t.ok(R.get(X.D, al[1].id).room.state === 'open' && R.get(X.D, al[1].id).room.auto.seen, '你進來過的那場：不會被自動結束');
    R.setLiveCfg(X.D, { auto: { cap: 3 } });
    await A.tick(X.D, {}); X.go(40);
    t.eq(autoLives(X.db).length, 2, '上限 3：兩位今天都開過、第二場還開著 → 不開第三場');
    let max = 0;
    for (let i = 0; i < 6; i++) { await A.tick(X.D, { force: true }); X.go(200); max = Math.max(max, autoLives(X.db).filter((r) => r.created_at >= new Date(X.D.now()).setHours(0, 0, 0, 0)).length); }
    t.ok(max <= 3, '一直 tick：同一天依作息開的場數不超過上限（最多 ' + max + ' 場）');
    const all = autoLives(X.db), byDay = {};
    all.forEach((r) => { const d = new Date(+r.created_at).toDateString(); byDay[d] = (byDay[d] || 0) + 1; });
    t.ok(Object.values(byDay).every((n) => n <= 3), '每一天都不超過上限');
    t.ok(Object.keys(byDay).length >= 2, '隔天歸零，又可以開');
  }

  t.section('RL3 依作息開播：一鍵暫停（G1）期間 0 場，還沒人進來的那場結束；暫停時 ANGEL 頻率被調回來也不開');
  {
    const X = mkAuto();
    await A.tick(X.D, { syncOnly: true });
    R.setLiveCfg(X.D, { auto: { on: true, cap: 3 } });
    await A.tick(X.D, {}); X.go(40);
    const first = autoLives(X.db)[0];
    // 照 G1 的做法：yw:pauseAll ＋ an:cfg.freq off（ywAnLife 這時也回 paused）
    X.db.setSetting('yw:pauseAll', { at: X.D.now(), prev: { angel: { had: false } } });
    A.setCfg(X.db, { freq: 'off' });
    X.S.life.c_a = X.S.life.c_b = { ok: false, why: 'paused' };
    t.ok(R.list(X.D, { kind: 'live' }).rooms.find((x) => x.id === first.id).auto.end === 'paused', '按下暫停：還沒人進來的依作息直播結束（auto.end paused）');
    const c0 = X.calls.length;
    for (let i = 0; i < 4; i++) { const r = await A.tick(X.D, { force: true }); t.ok(r.paused, '暫停中 tick 不往下（paused）'); X.go(200); }
    t.ok(autoLives(X.db).length === 1 && X.calls.length === c0, '暫停期間 0 場、0 次模型');
    A.setCfg(X.db, { freq: 'normal' });   // 暫停中你自己在 ANGEL.NET 把頻率調回來（G1：照你改的）
    await A.tick(X.D, { force: true }); X.go(200);
    t.ok(autoLives(X.db).length === 1 && R.liveCfg(X.D).auto.why === 'paused-all', '還在「暫停所有自主活動」：一樣不開（why paused-all）');
    X.db.run("DELETE FROM settings WHERE key = 'yw:pauseAll'"); X.S.life = {};
    await A.tick(X.D, { force: true });
    t.eq(autoLives(X.db).length, 2, '恢復之後才又開（只開一場，不補暫停期間的）');
  }

  t.section('RL3 依作息開播：「誰可以主動找你」、安靜時段、作息對不上、直播上限 0、睡著都不開');
  {
    const X = mkAuto();
    await A.tick(X.D, { syncOnly: true });
    R.setLiveCfg(X.D, { auto: { on: true, cap: 3 } });
    X.S.life.c_a = { ok: false, why: 'off' }; X.S.life.c_b = { ok: false, why: 'rel' };
    await A.tick(X.D, {}); X.go(40);
    t.eq(autoLives(X.db).length, 0, '不讓 TA 主動、限制主動：不開');
    X.S.life = {};
    A.setCfg(X.db, { quiet: { on: true, from: '00:00', to: '23:59' } });
    const q = await A.tick(X.D, { force: true }); X.go(40);
    t.ok(q.quiet && autoLives(X.db).length === 0 && R.liveCfg(X.D).auto.why === 'quiet', '安靜時段：不開');
    A.setCfg(X.db, { quiet: { on: false } });
    X.S.sched = { c_a: '在家睡午覺', c_b: '整理房間' };
    await A.tick(X.D, { force: true }); X.go(40);
    t.eq(autoLives(X.db).length, 0, '作息不是可以直播的事（睡午覺、整理房間）：不開');
    X.S.sched = { c_a: '在暗房沖洗底片（工作室）', c_b: '練團（地下室）' };
    R.setLiveCfg(X.D, { dayCap: 0 });
    await A.tick(X.D, { force: true }); X.go(40);
    t.ok(autoLives(X.db).length === 0 && R.liveCfg(X.D).auto.why === 'live-off', '直播每天的上限是 0：開了也沒人說話，所以不開');
    R.setLiveCfg(X.D, { dayCap: 20 });
    const Y = mkAuto();
    await A.tick(Y.D, { syncOnly: true });
    R.setLiveCfg(Y.D, { auto: { on: true } });
    Y.D.set(new Date(Y.D.now()).setHours(3, 0, 0, 0) + 864e5);   // 凌晨 3 點：兩位都在睡
    await A.tick(Y.D, { force: true });
    t.eq(autoLives(Y.db).length, 0, '照作息在睡覺：不開');
    const Z = mkAuto();
    await A.tick(Z.D, { syncOnly: true });
    R.setLiveCfg(Z.D, { auto: { on: true } });
    Z.db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_a','mute',1),('c_b','block',1)");
    await A.tick(Z.D, { force: true });
    t.eq(autoLives(Z.db).length, 0, '靜音、封鎖的帳號：不開');
    const W2 = mkAuto();
    await A.tick(W2.D, { syncOnly: true });
    R.setLiveCfg(W2.D, { auto: { on: true } });
    delete W2.D.life;
    await A.tick(W2.D, { force: true });
    t.eq(autoLives(W2.db).length, 0, '問不到「誰可以主動找你」（舊的 D 沒有 life）：寧可不開');
  }

  t.section('RL3 依作息開播：停用時結束還沒人進來的那場、生成到一半關掉不開、重開後不補發');
  {
    const X = mkAuto();
    await A.tick(X.D, { syncOnly: true });
    R.setLiveCfg(X.D, { auto: { on: true, cap: 3 } });
    await A.tick(X.D, {}); X.go(40);
    const a1 = autoLives(X.db)[0];
    const off = R.setLiveCfg(X.D, { auto: { on: false } });
    t.ok(!off.auto.on && R.get(X.D, a1.id).room.state === 'closed' && R.get(X.D, a1.id).room.auto.end === 'off', '關掉開關：還沒人進來的那場馬上結束（auto.end off）');
    t.eq(off.dayCap, R.LIVE.dayCap, '只改開關，直播每天上限不動');
    const c0 = X.calls.length;
    for (let i = 0; i < 3; i++) { await A.tick(X.D, { force: true }); X.go(200); }
    t.ok(autoLives(X.db).length === 1 && X.calls.slice(c0).every((c) => !c.system.includes('開了一場 ANGEL.NET 直播')), '關著時：不排開播的格子、不開');
    R.setLiveCfg(X.D, { auto: { on: true } });
    const r = await A.tick(X.D, { force: true });
    t.ok(r.kinds.live_open === 1 && autoLives(X.db).length === 2, '重新打開：只看現在的作息開一場，關著時錯過的不補');
    // 生成期間你關掉了：寫好的開場白不用、不開房
    const Y = mkAuto();
    await A.tick(Y.D, { syncOnly: true });
    R.setLiveCfg(Y.D, { auto: { on: true } });
    Y.S.during = (req) => { if (req.system.includes('開了一場 ANGEL.NET 直播')) R.setLiveCfg(Y.D, { auto: { on: false } }); };
    const ry = await A.tick(Y.D, {});
    t.ok(autoLives(Y.db).length === 0 && !(ry.kinds && ry.kinds.live_open), '模型寫到一半你關掉了：不開房、不算這一格');
    // 你進來過的不會因為關掉開關而被結束
    const Z = mkAuto();
    await A.tick(Z.D, { syncOnly: true });
    R.setLiveCfg(Z.D, { auto: { on: true } });
    await A.tick(Z.D, {});
    const z1 = autoLives(Z.db)[0];
    R.join(Z.D, z1.id, 'me');
    R.setLiveCfg(Z.D, { auto: { on: false } });
    t.eq(R.get(Z.D, z1.id).room.state, 'open', '你正在看的那場：關掉開關不會把你踢出去');
  }

  t.section('RL3 設定：驗證、只改給的欄位、舞台的聲音和形象');
  {
    const X = mkAuto();
    t.eq(R.setLiveCfg(X.D, { auto: { on: 'yes' } }).status, 400, '開關不是 true／false → 400');
    t.eq(R.setLiveCfg(X.D, { auto: { cap: 9 } }).status, 400, '每天場數超過 ' + R.AUTO.capMax + ' → 400');
    t.eq(R.setLiveCfg(X.D, { stage: { voice: 1 } }).status, 400, '舞台開關不是 true／false → 400');
    t.eq(R.setLiveCfg(X.D, {}).status, 400, '什麼都沒給 → 400');
    R.setLiveCfg(X.D, { dayCap: 7 });
    const s = R.setLiveCfg(X.D, { stage: { voice: true } });
    t.ok(s.stage.voice && !s.stage.avatar && s.dayCap === 7 && !s.auto.on, '打開舞台的聲音：其他設定不動');
    t.ok(R.setLiveCfg(X.D, { stage: { avatar: true } }).stage.voice === true, '分開存（改形象不影響聲音）');
    t.eq(R.setLiveCfg(X.D, { dayCap: 9 }).stage.avatar, true, '改每天上限：舞台設定還在（以前只存 dayCap 會蓋掉）');
  }

  t.section('RL3 原始碼：路由、設定頁、直播間的舞台、退出即停、文案');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    t.ok(/R\.setLiveCfg\(D, \{ dayCap: b\.dayCap, auto: b\.auto, stage: b\.stage \}\)/.test(roomRoutes.post('live/cfg')), 'POST /api/an/live/cfg 把 auto、stage 交給 setLiveCfg');
    const blk = roomSrc.slice(roomSrc.indexOf('角色依作息自己開播（RL3）：預設關閉'), roomSrc.indexOf('  var API = {'));
    t.ok(blk.length > 2000 && /n\.slotKind\('live_open'/.test(blk) && /typeof D\.life !== 'function'/.test(blk) && /by: 'sys'/.test(blk), '登記 N8 格子、問 D.life、用 by:sys 開房');
    t.ok(!/Math\.random|templates/.test(blk), '沒有亂數、範本句');
    t.ok(!/[他她]/.test((blk.match(/'[^'\n]*'/g) || []).join('')), '文字沒有他／她');
    const set = fs.readFileSync(path.join(t.root, 'os/angel/an-settings.js'), 'utf8');
    t.ok(set.includes('角色依作息自己開播') && set.includes("auto: { on: on }") && set.includes('/api/an/live/cfg'), '設定頁有「角色依作息自己開播」開關，存到 /api/an/live/cfg');
    t.ok(/250 虹幣/.test(set) && set.includes('不另外多叫一次模型'), '設定頁照實寫費用');
    t.ok(!/[他她]/.test((set.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '設定頁沒有他／她');
    const ui = fs.readFileSync(path.join(t.root, 'os/angel/an-room.js'), 'utf8');
    const stage = ui.slice(ui.indexOf('舞台的聲音與形象（RL3）'));
    t.ok(stage.length > 1000 && /hook\('stop'/.test(stage) && /\.stop\(\)/.test(stage) && /destroy\(\)/.test(stage), '直播間的聲音、形象跟著 stopAll 停（離開時拿掉形象）');
    t.ok(/fire\('stop', c, why\)/.test(ui.slice(ui.indexOf('function stopAll('), ui.indexOf('function resume('))), 'stopAll 會通知舞台');
    t.ok(/250 虹幣/.test(stage) && /data-a="lv-voice-go"/.test(stage), '念出來之前先顯示語音費用，按了才念');
    t.ok(!/setInterval|Math\.random/.test(stage), '舞台不輪詢、不亂數');
    t.ok(!/[他她]/.test((stage.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '舞台的字沒有他／她');
  }
};

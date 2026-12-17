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
    t.eq(tables(db), A.TABLES.slice().sort(), '13 張 an_* 表（含 an_rooms、an_room_msgs）');
    t.ok(db.getSetting('an:mig:base', null) && db.getSetting('an:mig:rooms', null), '設定裡有 an:mig:base、an:mig:rooms');
    t.eq(db.getSetting('an:schema', 0), 1, 'an:schema 照舊是 1（舊程式只看它）');
    t.eq(X.migrations(db).map((m) => [m.name, m.done, m.present.length]), [['base', true, 11], ['clubs', true, 0], ['rooms', true, 2]], 'migrations() 回每一步的狀態（clubs 是 K1 的補欄位步驟，沒有自己的表）');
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
    t.eq(ex.migrations, ['base', 'clubs', 'rooms'], '匯出也記下跑過哪些步驟');
    const r = X.rollbackStep(db, 'rooms');
    t.eq(r.dropped, ['an_rooms', 'an_room_msgs'], 'rollbackStep(rooms) 回報刪了哪兩張');
    t.eq(tables(db), BASE.slice().sort(), '只剩 base 的 11 張');
    t.eq(db.getSetting('an:mig:rooms', null), null, 'an:mig:rooms 刪了');
    t.ok(db.getSetting('an:mig:base', null), 'an:mig:base 還在');
    t.eq(cnt(db, 'SELECT COUNT(*) n FROM an_posts'), 1, '貼文還在');
    t.eq([db.getSetting('an:cfg', {}).freq, db.getSetting('other:key', 0)], ['high', 7], '設定都還在');
    t.eq(X.rollbackStep(db, 'nope').status, 404, '沒有這一步 → 404，什麼都不動');
    const ex2 = X.exportAll(db);   // exportAll 會 migrate：程式還在，所以 rooms 補建回來（空的）
    t.ok(Array.isArray(ex2.an_rooms) && ex2.an_rooms.length === 0, '程式還在的話，下次用到會重新建立（空的）');
    Y.create({ db, now: () => 5, id: (p) => p + 'x' }, { kind: 'chat', title: '再開一間' });
    const all = X.rollback(db);
    t.eq(all.steps, ['rooms', 'clubs', 'base'], '整個回滾倒著跑每一步');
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
    t.ok(/R\.say\(D, id, \{ text: b\.text, operationId: b\.operationId \}\)/.test(blk), '畫面送來的發言不能指定 author／gen（一律是你）');
    t.ok(blk.includes('D.db.tx(() => R.create') && blk.includes('D.db.tx(() => R.close'), '寫入包在交易裡');
    t.ok(html.indexOf('src="./yw-angel.js"') > 0 && html.indexOf('src="./yw-angel-room.js"') > html.indexOf('src="./yw-angel.js"'), 'index.html 在 yw-angel.js 後面載入');
    t.eq((sw.match(/"yw-angel-room\.js"/g) || []).length, 2, 'sw.js 兩個預存清單都有');
    t.ok(!/\bfetch\(|XMLHttpRequest|\.llm\b|document\.|window\./.test(roomSrc), 'yw-angel-room.js 不碰網路、DOM、模型');
    const strings = (roomSrc.match(/'[^'\n]*'/g) || []).join('');
    t.ok(!/[他她]/.test(strings), '畫面會看到的字沒有他／她');
  }
};

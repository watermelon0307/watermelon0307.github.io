// 開 App 時「收拾上次沒收尾的串門」（index.app.js 的 ywVisitBoot）：
// 以前每次開 App 都把整張訊息表掃一遍、逐則解析 meta 找「還寫著進行中」的串門開頭，而平常一筆都沒有；
// 這一段排在主畫面第一次繪製之前。現在只替這種訊息建一個小索引（idx_messages_visit_run）。
// 核對：1. 全新的資料庫有索引；已經有資料的舊資料庫重開之後會補上，資料不動；
//       2. 查詢真的走索引，不再整張掃也不另外排序；
//       3. 被關掉的串門照樣補上結尾（開頭改成中斷、多一則說明），已經結束的、刪掉的不動；
//       4. meta 壞掉的系統訊息寫得進去，也不會讓收拾的動作出錯；
//       5. 有沒有索引，查到的資料一樣。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const bundle = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const BOOT = "SELECT * FROM messages WHERE kind = 'system' AND json_valid(meta) AND json_extract(meta, '$.visit.st') = 'run' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 20";
assert.ok(bundle.includes(BOOT), 'index.app.js 裡找不到這條查詢（原文改了？）');

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [], warns = [];
page.on('pageerror', error => errors.push(String(error)));
page.on('console', message => { if (/\[visit\]/.test(message.text())) warns.push(message.text()); });
// App 開起來之後會把網址上的 ?from=intro 拿掉，所以重開也用同一個網址，不用 reload。
const open = async () => {
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && globalThis.YWVecMemApp?.db, null, {timeout: 60000});
};
const INDEX = "SELECT sql FROM sqlite_master WHERE type='index' AND name='idx_messages_visit_run'";
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  });
  await open();

  // 舊版留下來的資料庫：有聊天紀錄、沒有索引；其中一次串門開了頭就被關掉。存檔後整頁重開。
  const seeded = await page.evaluate(async ({INDEX}) => {
    const db = globalThis.YWVecMemApp.db, now = Date.now(), rows = [];
    const visit = (id, more) => JSON.stringify({visit: {id, host: 'ch_a', guest: 'ch_b', hn: '阿澈', gn: '小滿', ...more}});
    for (let i = 0; i < 1200; i++) rows.push(['m_' + i, i % 2 ? 'cv_a' : 'cv_b', i % 2 ? 'user' : 'ch_a', 'text', '訊息 ' + i, '{}', now - 9e6 - i * 6e4, null]);
    rows.push(['s_done', 'cv_a', 'system', 'system', '（阿澈 去找 小滿 聊天）', visit('v_done', {head: 1, st: 'done', by: 'auto'}), now - 8e6, null]);
    rows.push(['s_end', 'cv_a', 'system', 'system', '（聊完了）', visit('v_done', {end: 'done', n: 4}), now - 79e5, null]);
    rows.push(['s_gone', 'cv_a', 'system', 'system', '（阿澈 去找 小滿 聊天）', visit('v_gone', {head: 1, st: 'run', by: 'auto'}), now - 7e6, now - 69e5]);   // 開頭被使用者刪掉了
    rows.push(['s_cut_a', 'cv_a', 'system', 'system', '（阿澈 去找 小滿 聊天）', visit('v_cut', {head: 1, st: 'run', by: 'user'}), now - 6e6, null]);
    rows.push(['s_cut_b', 'cv_b', 'system', 'system', '（阿澈 去找 小滿 聊天）', visit('v_cut', {head: 1, st: 'run', by: 'user'}), now - 6e6 + 1, null]);
    rows.push(['s_note', 'cv_b', 'system', 'system', '（一般的系統說明）', '{}', now - 5e6, null]);
    const fresh = db.all(INDEX).length;
    db.raw.exec('DROP INDEX IF EXISTS idx_messages_visit_run');
    db.tx(() => {
      db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', 'cv_a', 'direct', '["ch_a"]', now - 1e8);
      db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', 'cv_b', 'direct', '["ch_b"]', now - 1e8);
      db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),
          json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]'),json_extract(value,'$[7]') FROM json_each(?)`, JSON.stringify(rows));
      // meta 不是 JSON 的系統訊息（很舊的資料或匯入壞掉的）：沒有索引時寫得進去，有索引之後也要寫得進去。
      db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 's_bad', 'cv_b', 'system', 'system', '（壞掉的）', '{oops', now - 4e6);
    });
    localStorage.removeItem('yw.visit.lock');
    await window.__yuwenLocal.flush();
    return {rows: rows.length + 1, fresh};
  }, {INDEX});
  await open();
  // 收拾排在背景工作的第一輪裡；等開頭被改掉。
  await page.waitForFunction(() => globalThis.YWVecMemApp.db.get("SELECT json_extract(meta,'$.visit.st') st FROM messages WHERE id = 's_cut_a'")?.st === 'cut', null, {timeout: 20000});

  const got = await page.evaluate(async ({BOOT, INDEX}) => {
    const db = globalThis.YWVecMemApp.db;
    const plan = sql => db.all('EXPLAIN QUERY PLAN ' + sql).map(row => row.detail).join(' | ');
    const st = id => db.get("SELECT json_extract(meta,'$.visit.st') st, deleted_at d FROM messages WHERE id = ?", id);
    const out = {
      index: db.all(INDEX).map(row => row.sql), plan: plan(BOOT),
      kept: db.get("SELECT COUNT(*) n FROM messages WHERE id LIKE 'm_%' OR id LIKE 's_%'").n,
      cutA: st('s_cut_a'), cutB: st('s_cut_b'), done: st('s_done'), gone: st('s_gone'),
      tails: db.all("SELECT conversation_id c, content, json_extract(meta,'$.visit.id') v, json_extract(meta,'$.visit.end') e FROM messages WHERE kind = 'system' AND json_valid(meta) AND json_extract(meta,'$.visit.end') = 'cut' ORDER BY conversation_id"),
      open: db.all(BOOT).map(row => row.id),
    };
    // 有索引之後：再開一次串門的開頭、壞掉的 meta 都寫得進去；開頭會被查到。
    const now = Date.now();
    db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 's_new', 'cv_a', 'system', 'system', '（阿澈 去找 小滿 聊天）', JSON.stringify({visit: {id: 'v_new', head: 1, st: 'run'}}), now);
    db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 's_bad2', 'cv_a', 'system', 'system', '（壞掉的）', 'nope', now + 1);
    db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 's_user', 'cv_a', 'user', 'text', '不是系統訊息', JSON.stringify({visit: {st: 'run'}}), now + 2);
    out.withIndex = db.all(BOOT).map(row => row.id);
    db.raw.exec('DROP INDEX idx_messages_visit_run');
    out.plainPlan = plan(BOOT);
    out.withoutIndex = db.all(BOOT).map(row => row.id);
    db.migrate();
    db.migrate();
    out.again = db.all(INDEX).length;
    // 串門結束（開頭改成 done）之後就查不到了。
    db.run("UPDATE messages SET meta = json_set(meta, '$.visit.st', 'done') WHERE id = 's_new'");
    out.afterEnd = db.all(BOOT).map(row => row.id);
    return out;
  }, {BOOT, INDEX});

  assert.equal(seeded.fresh, 1, '全新的資料庫一開始就有 idx_messages_visit_run');
  assert.equal(got.index.length, 1, '舊資料庫重開之後要補上 idx_messages_visit_run');
  assert.equal(got.kept, seeded.rows + 2, '舊資料都在，只多了兩則結尾說明');
  console.log('✓ 全新的資料庫有 idx_messages_visit_run；已經有資料的舊資料庫重開之後也會補上，資料不動');

  assert.match(got.plan, /USING INDEX idx_messages_visit_run/, '開 App 的收拾要走新索引：' + got.plan);
  assert.doesNotMatch(got.plan, /TEMP B-TREE/, '不另外排序：' + got.plan);
  assert.match(got.plainPlan, /SCAN messages(?! USING)/, '對照組：拆掉索引就是整張掃');
  console.log('✓ 開 App 時找沒收尾的串門改走索引（' + got.plan + '）');

  assert.equal(got.cutA.st, 'cut');
  assert.equal(got.cutB.st, 'cut', '兩邊對話的開頭都改成中斷');
  assert.equal(got.done.st, 'done', '已經結束的串門不動');
  assert.equal(got.gone.st, 'run', '刪掉的開頭不動');
  assert.deepEqual(got.tails.map(row => [row.c, row.v, row.e]), [['cv_a', 'v_cut', 'cut'], ['cv_b', 'v_cut', 'cut']], '每段對話補一則結尾');
  assert.ok(got.tails.every(row => /^（串門中斷了/.test(row.content)), '結尾寫的是中斷');
  assert.deepEqual(got.open, [], '收拾完就沒有進行中的串門了');
  assert.deepEqual(warns, [], '壞掉的 meta 不會讓收拾出錯');
  console.log('✓ 被關掉的串門照樣補上結尾；已結束的、刪掉的不動；meta 壞掉的系統訊息不影響');

  assert.deepEqual(got.withIndex, ['s_new'], '新開的串門查得到；壞掉的 meta、不是系統訊息的都不算');
  assert.deepEqual(got.withoutIndex, got.withIndex, '有沒有索引，查到的一樣');
  assert.equal(got.again, 1, '升級程序重跑不會出錯，也不會多建');
  assert.deepEqual(got.afterEnd, [], '串門結束後就查不到了');
  console.log('✓ 有索引之後各種訊息都寫得進去；有沒有索引查到的一樣；升級程序可以重跑');

  assert.deepEqual(errors, []);
} finally {
  await made.browser.close();
  made.srv.close();
}
process.exit(0);

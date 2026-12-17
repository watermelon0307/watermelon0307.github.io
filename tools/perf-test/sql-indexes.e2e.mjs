// 資料庫升級時補上的索引（index.app.js 的 dCA.migrate），在 App 裡真正的 sql.js 上核對：
// idx_messages_user_at：學作息、晚安偵測、「你最後一次說話」這幾條不分對話的查詢，以前每次都把整張訊息表掃一遍
//   （學作息那條每送一則訊息就跑一次）。
// idx_turns_variants：聊天室每收到一則訊息就問一次「這段對話哪幾輪有重新生成過」（畫切換版本的箭頭用），
//   以前每次把所有對話的每一輪都掃一遍。
// 核對三件事：1. 舊資料庫（沒有這個索引、已經有資料）重開之後索引會補上，資料不動；
//             2. 這幾條查詢的計畫真的改走新索引，同一段對話內的查詢照舊走原本的索引；
//             3. 有沒有索引，查出來的結果一樣。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const bundle = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
// 下面的 SQL 都照 index.app.js 的原文抄。原文改了這裡要跟著改，不然計畫核對的就不是 App 真的在跑的查詢。
const used = sql => { assert.ok(bundle.includes(sql), 'index.app.js 裡找不到這條查詢（原文改了？）：' + sql.slice(0, 80)); return sql; };

const RHYTHM = used("SELECT created_at t FROM messages WHERE sender = 'user' AND created_at > ? AND json_extract(meta, '$.imported') IS NULL");
const GOODNIGHT = used("SELECT content, created_at FROM messages WHERE sender = 'user' AND kind IN ('text','voice') AND deleted_at IS NULL AND created_at > ? AND json_extract(meta, '$.imported') IS NULL ORDER BY created_at DESC LIMIT 60");
const LAST_SAID = used("SELECT MAX(created_at) t FROM messages WHERE sender = 'user' AND deleted_at IS NULL");
const LAST_DIRECT = used("SELECT m.conversation_id cid FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.type = 'direct' AND m.sender = 'user' AND m.deleted_at IS NULL AND m.created_at > ? ORDER BY m.created_at DESC LIMIT 1");
// 同一段對話內的查詢：計畫不能被新索引帶走。
const IN_CONVERSATION = [
  used("SELECT meta, created_at FROM messages WHERE conversation_id = ? AND sender = 'user' AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1"),
  used("SELECT id FROM messages WHERE conversation_id=? AND sender='user' AND deleted_at IS NULL AND created_at>? LIMIT 1"),
  used("SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = 'user' AND deleted_at IS NULL"),
];
const VARIANTS = used("SELECT id, active_variant, variant_count FROM turns WHERE conversation_id = ? AND variant_count > 1");
const REGENERATE = used("UPDATE turns SET variant_count = variant_count + 1, active_variant = ? WHERE id = ?");
const CHATTED = used("SELECT m.id FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.type = 'direct' AND c.members = ? AND m.sender = 'user' AND m.kind NOT IN ('system', 'action') AND m.deleted_at IS NULL AND json_extract(m.meta, '$.imported') IS NULL LIMIT 1");

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
// App 開起來之後會把網址上的 ?from=intro 拿掉，所以重開也用同一個網址，不用 reload。
const open = async () => {
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && globalThis.YWVecMemApp?.db, null, {timeout: 60000});
};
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

  // 舊版留下來的資料庫：有聊天紀錄、沒有新索引。存檔後整頁重開，走一次真正的升級。
  const seeded = await page.evaluate(async () => {
    const db = globalThis.YWVecMemApp.db, now = Date.now(), DAY = 864e5, rows = [];
    const convs = [['cv_a', 'direct', ['ch_a']], ['cv_b', 'direct', ['ch_b']], ['cv_g', 'group', ['ch_a', 'ch_b']]];
    // 20 天、每天 60 則（時間都不重複）：使用者和角色輪流；有刪掉的、有匯入的、有語音和貼圖。
    for (let day = 0; day < 20; day++) for (let n = 0; n < 60; n++) {
      const i = day * 60 + n, at = now - day * DAY - 5 * 6e4 - n * 7 * 6e4 - i;
      const conv = convs[i % 3], mine = i % 2 === 0;
      rows.push(['m_' + i, conv[0], mine ? 'user' : conv[2][0], i % 11 === 0 ? 'voice' : i % 13 === 0 ? 'sticker' : 'text', '訊息 ' + i,
        mine && i % 10 === 0 ? '{"imported":true}' : '{}', at, i % 17 === 0 ? at + 1 : null]);
    }
    // 每段對話 200 輪；cv_a 有 3 輪重新生成過，cv_b 1 輪，群聊沒有。
    const turns = [];
    for (let i = 0; i < 600; i++) turns.push(['t_' + i, convs[i % 3][0], i === 30 || i === 300 || i === 570 ? 2 : i === 31 ? 3 : 1, i === 300 ? 1 : 0, now - i * 6e4]);
    db.tx(() => {
      for (const [id, type, members] of convs) db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', id, type, JSON.stringify(members), now - 30 * DAY);
      db.run(`INSERT INTO turns(id,conversation_id,variant_count,active_variant,created_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]') FROM json_each(?)`, JSON.stringify(turns));
      db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),
          json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]'),json_extract(value,'$[7]') FROM json_each(?)`, JSON.stringify(rows));
    });
    const fresh = db.all("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_messages_user_at'").length;
    const freshTurns = db.all("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_turns_variants'").length;
    db.raw.exec('DROP INDEX IF EXISTS idx_messages_user_at');
    db.raw.exec('DROP INDEX IF EXISTS idx_turns_variants');
    await window.__yuwenLocal.flush();
    return {rows: rows.length, turns: turns.length, fresh, freshTurns};
  });
  await open();

  const got = await page.evaluate(async ({RHYTHM, GOODNIGHT, LAST_SAID, LAST_DIRECT, IN_CONVERSATION, CHATTED, VARIANTS, REGENERATE}) => {
    const db = globalThis.YWVecMemApp.db, now = Date.now(), DAY = 864e5;
    const plan = (sql, ...args) => db.all('EXPLAIN QUERY PLAN ' + sql, ...args).map(row => row.detail).join(' | ');
    const index = (name = 'idx_messages_user_at') => db.all("SELECT sql FROM sqlite_master WHERE type='index' AND name=?", name).map(row => row.sql);
    const variants = async id => (await (await fetch('/api/conversations/' + id + '/variants')).json()).sort((a, b) => a.turnId < b.turnId ? -1 : 1);
    const allVariants = async () => ({a: await variants('cv_a'), b: await variants('cv_b'), g: await variants('cv_g')});
    const rhythm = async () => (await (await fetch('/api/diagnostics')).json()).rhythm;
    const answers = () => ({
      rhythm: db.all(RHYTHM, now - 14 * DAY).map(row => row.t).sort((a, b) => a - b),
      goodnight: db.all(GOODNIGHT, now - 3 * DAY),
      lastSaid: db.get(LAST_SAID),
      lastDirect: db.get(LAST_DIRECT, now - DAY),
      noDirect: db.get(LAST_DIRECT, now + DAY) ?? null,
    });
    const out = {
      messages: db.get('SELECT COUNT(*) n FROM messages').n,
      index: index(),
      plans: {
        rhythm: plan(RHYTHM, now - 14 * DAY), goodnight: plan(GOODNIGHT, now - 3 * DAY), lastSaid: plan(LAST_SAID), lastDirect: plan(LAST_DIRECT, now - DAY),
        inConversation: [plan(IN_CONVERSATION[0], 'cv_a'), plan(IN_CONVERSATION[1], 'cv_a', now - DAY), plan(IN_CONVERSATION[2], 'cv_a')],
        chatted: plan(CHATTED, '["ch_a"]'),
      },
      withIndex: answers(), learned: await rhythm(),
      turns: db.get('SELECT COUNT(*) n FROM turns').n, turnsIndex: index('idx_turns_variants'),
      variantsPlan: plan(VARIANTS, 'cv_a'), turnPlan: plan('SELECT active_variant, variant_count FROM turns WHERE id = ?', 't_30'),
      variants: await allVariants(),
    };
    // 再重新生成一輪：這一輪要馬上出現在清單裡（索引跟著更新）。
    db.run(REGENERATE, 1, 't_3');
    out.afterRegenerate = await variants('cv_a');
    // 同一份資料拆掉索引再查一次：答案要一樣。之後照 App 的升級程序補回來，連跑兩次也不能出錯。
    db.raw.exec('DROP INDEX IF EXISTS idx_messages_user_at');
    db.raw.exec('DROP INDEX IF EXISTS idx_turns_variants');
    out.plainPlan = plan(RHYTHM, now - 14 * DAY);
    out.plainVariantsPlan = plan(VARIANTS, 'cv_a');
    out.withoutIndex = answers();
    out.learnedWithout = await rhythm();
    out.variantsWithout = await variants('cv_a');
    db.migrate();
    db.migrate();
    out.again = index();
    out.turnsAgain = index('idx_turns_variants');
    return out;
  }, {RHYTHM, GOODNIGHT, LAST_SAID, LAST_DIRECT, IN_CONVERSATION, CHATTED, VARIANTS, REGENERATE});

  assert.equal(seeded.fresh, 1, '全新的資料庫一開始就有 idx_messages_user_at');
  assert.equal(got.messages, seeded.rows, '重開之後舊資料都在');
  assert.equal(got.index.length, 1, '舊資料庫重開之後要補上 idx_messages_user_at');
  assert.match(got.index[0], /ON messages\(created_at\) WHERE sender = 'user'/);
  console.log('✓ 全新的資料庫有 idx_messages_user_at；已經有資料的舊資料庫重開之後也會補上，資料不動');

  for (const [name, text] of Object.entries({rhythm: got.plans.rhythm, goodnight: got.plans.goodnight, lastSaid: got.plans.lastSaid, lastDirect: got.plans.lastDirect})) {
    assert.match(text, /USING INDEX idx_messages_user_at/, name + ' 要走新索引：' + text);
    assert.doesNotMatch(text, /SCAN messages|SCAN m\b|TEMP B-TREE/, name + ' 不該再整張掃或另外排序：' + text);
  }
  for (const text of [...got.plans.inConversation, got.plans.chatted]) assert.match(text, /idx_user_direct_msg \(conversation_id=\?/, '同一段對話內的查詢照舊：' + text);
  console.log('✓ 學作息、晚安偵測、最後一次說話、最近的私聊都改走新索引；同一段對話內的查詢計畫沒變');

  assert.match(got.plainPlan, /SCAN messages/, '對照組：拆掉索引就是整張掃');
  assert.ok(got.withIndex.rhythm.length > 300 && got.withIndex.goodnight.length === 60 && got.withIndex.lastSaid.t > 0 && got.withIndex.lastDirect.cid);
  assert.deepEqual(got.withIndex, got.withoutIndex, '有沒有索引，查到的資料一樣');
  assert.equal(got.learned.source, 'learned', '作息是從訊息學出來的');
  assert.deepEqual(got.learned, got.learnedWithout, '學到的作息一樣');
  assert.equal(got.again.length, 1, '升級程序重跑不會出錯，也不會多建');
  console.log('✓ 有沒有索引查到的結果一樣（學到的作息 ' + got.learned.rhythm.wake + '–' + got.learned.rhythm.sleep + '）；升級程序可以重跑');

  assert.equal(seeded.freshTurns, 1, '全新的資料庫一開始就有 idx_turns_variants');
  assert.equal(got.turns, seeded.turns, '重開之後每一輪都在');
  assert.equal(got.turnsIndex.length, 1, '舊資料庫重開之後要補上 idx_turns_variants');
  assert.match(got.turnsIndex[0], /ON turns\(conversation_id\) WHERE variant_count > 1/);
  assert.match(got.variantsPlan, /SEARCH turns USING INDEX idx_turns_variants \(conversation_id=\?\)/, '版本清單要走新索引：' + got.variantsPlan);
  assert.match(got.turnPlan, /sqlite_autoindex_turns_1 \(id=\?\)/, '用編號查單一輪照舊走主鍵：' + got.turnPlan);
  assert.match(got.plainVariantsPlan, /SCAN turns/, '對照組：拆掉索引就是整張掃');
  assert.deepEqual(got.variants, {
    a: [{turnId: 't_30', active: 0, count: 2}, {turnId: 't_300', active: 1, count: 2}, {turnId: 't_570', active: 0, count: 2}],
    b: [{turnId: 't_31', active: 0, count: 3}], g: [],
  }, '版本清單只列這段對話重新生成過的那幾輪');
  assert.deepEqual(got.afterRegenerate.map(row => row.turnId), ['t_3', 't_30', 't_300', 't_570'], '剛重新生成的那一輪馬上列進來');
  assert.deepEqual(got.afterRegenerate[0], {turnId: 't_3', active: 1, count: 2});
  assert.deepEqual(got.variantsWithout, got.afterRegenerate, '有沒有索引，版本清單一樣');
  assert.equal(got.turnsAgain.length, 1);
  console.log('✓ 舊資料庫重開之後補上 idx_turns_variants；版本清單改走索引、內容一樣，剛重新生成的那一輪馬上出現');

  assert.deepEqual(errors, []);
} finally {
  await made.browser.close();
  made.srv.close();
}
process.exit(0);

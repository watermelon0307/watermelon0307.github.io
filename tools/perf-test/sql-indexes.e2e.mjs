// 資料庫升級時補上的索引（index.app.js 的 dCA.migrate），在 App 裡真正的 sql.js 上核對：
// idx_turns_variants：聊天室每收到一則訊息就問一次「這段對話哪幾輪有重新生成過」（畫切換版本的箭頭用），
//   以前每次把所有對話的每一輪都掃一遍。
// 核對三件事：1. 舊資料庫（沒有這個索引、已經有資料）重開之後索引會補上，資料不動；
//             2. 這條查詢的計畫真的改走新索引，用編號查單一輪照舊走主鍵；
//             3. 有沒有索引，查出來的結果一樣；剛重新生成的那一輪馬上出現。
// （開 App 時找沒收尾的串門用的 idx_messages_visit_run 在 visit-boot.e2e.mjs。）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const bundle = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
// 下面的 SQL 都照 index.app.js 的原文抄。原文改了這裡要跟著改，不然計畫核對的就不是 App 真的在跑的查詢。
const used = sql => { assert.ok(bundle.includes(sql), 'index.app.js 裡找不到這條查詢（原文改了？）：' + sql.slice(0, 80)); return sql; };
const VARIANTS = used("SELECT id, active_variant, variant_count FROM turns WHERE conversation_id = ? AND variant_count > 1");
const REGENERATE = used("UPDATE turns SET variant_count = variant_count + 1, active_variant = ? WHERE id = ?");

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

  // 舊版留下來的資料庫：有很多輪對話、沒有新索引。存檔後整頁重開，走一次真正的升級。
  const seeded = await page.evaluate(async () => {
    const db = globalThis.YWVecMemApp.db, now = Date.now(), DAY = 864e5;
    const convs = [['cv_a', 'direct', ['ch_a']], ['cv_b', 'direct', ['ch_b']], ['cv_g', 'group', ['ch_a', 'ch_b']]];
    // 每段對話 200 輪；cv_a 有 3 輪重新生成過，cv_b 1 輪，群聊沒有。
    const turns = [];
    for (let i = 0; i < 600; i++) turns.push(['t_' + i, convs[i % 3][0], i === 30 || i === 300 || i === 570 ? 2 : i === 31 ? 3 : 1, i === 300 ? 1 : 0, now - i * 6e4]);
    db.tx(() => {
      for (const [id, type, members] of convs) db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', id, type, JSON.stringify(members), now - 30 * DAY);
      db.run(`INSERT INTO turns(id,conversation_id,variant_count,active_variant,created_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]') FROM json_each(?)`, JSON.stringify(turns));
    });
    const fresh = db.all("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_turns_variants'").length;
    db.raw.exec('DROP INDEX IF EXISTS idx_turns_variants');
    await window.__yuwenLocal.flush();
    return {turns: turns.length, fresh};
  });
  await open();

  const got = await page.evaluate(async ({VARIANTS, REGENERATE}) => {
    const db = globalThis.YWVecMemApp.db;
    const plan = (sql, ...args) => db.all('EXPLAIN QUERY PLAN ' + sql, ...args).map(row => row.detail).join(' | ');
    const index = () => db.all("SELECT sql FROM sqlite_master WHERE type='index' AND name='idx_turns_variants'").map(row => row.sql);
    const variants = async id => (await (await fetch('/api/conversations/' + id + '/variants')).json()).sort((a, b) => a.turnId < b.turnId ? -1 : 1);
    const out = {
      turns: db.get('SELECT COUNT(*) n FROM turns').n, index: index(),
      plan: plan(VARIANTS, 'cv_a'), turnPlan: plan('SELECT active_variant, variant_count FROM turns WHERE id = ?', 't_30'),
      variants: {a: await variants('cv_a'), b: await variants('cv_b'), g: await variants('cv_g')},
    };
    // 再重新生成一輪：這一輪要馬上出現在清單裡（索引跟著更新）。
    db.run(REGENERATE, 1, 't_3');
    out.afterRegenerate = await variants('cv_a');
    // 同一份資料拆掉索引再查一次：答案要一樣。之後照 App 的升級程序補回來，連跑兩次也不能出錯。
    db.raw.exec('DROP INDEX IF EXISTS idx_turns_variants');
    out.plainPlan = plan(VARIANTS, 'cv_a');
    out.without = await variants('cv_a');
    db.migrate();
    db.migrate();
    out.again = index();
    return out;
  }, {VARIANTS, REGENERATE});

  assert.equal(seeded.fresh, 1, '全新的資料庫一開始就有 idx_turns_variants');
  assert.equal(got.turns, seeded.turns, '重開之後每一輪都在');
  assert.equal(got.index.length, 1, '舊資料庫重開之後要補上 idx_turns_variants');
  assert.match(got.index[0], /ON turns\(conversation_id\) WHERE variant_count > 1/);
  console.log('✓ 全新的資料庫有 idx_turns_variants；已經有資料的舊資料庫重開之後也會補上，資料不動');

  assert.match(got.plan, /SEARCH turns USING INDEX idx_turns_variants \(conversation_id=\?\)/, '版本清單要走新索引：' + got.plan);
  assert.match(got.turnPlan, /sqlite_autoindex_turns_1 \(id=\?\)/, '用編號查單一輪照舊走主鍵：' + got.turnPlan);
  assert.match(got.plainPlan, /SCAN turns/, '對照組：拆掉索引就是整張掃');
  console.log('✓ 版本清單改走索引；用編號查單一輪的計畫沒變');

  assert.deepEqual(got.variants, {
    a: [{turnId: 't_30', active: 0, count: 2}, {turnId: 't_300', active: 1, count: 2}, {turnId: 't_570', active: 0, count: 2}],
    b: [{turnId: 't_31', active: 0, count: 3}], g: [],
  }, '版本清單只列這段對話重新生成過的那幾輪');
  assert.deepEqual(got.afterRegenerate.map(row => row.turnId), ['t_3', 't_30', 't_300', 't_570'], '剛重新生成的那一輪馬上列進來');
  assert.deepEqual(got.afterRegenerate[0], {turnId: 't_3', active: 1, count: 2});
  assert.deepEqual(got.without, got.afterRegenerate, '有沒有索引，版本清單一樣');
  assert.equal(got.again.length, 1, '升級程序重跑不會出錯，也不會多建');
  console.log('✓ 版本清單內容一樣，剛重新生成的那一輪馬上出現；升級程序可以重跑');

  assert.deepEqual(errors, []);
} finally {
  await made.browser.close();
  made.srv.close();
}
process.exit(0);

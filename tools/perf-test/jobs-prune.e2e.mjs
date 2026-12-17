// 排程工作表的清理（index.app.js 的 GxA 建構式）：
// 取消的工作以前永遠留在資料庫裡——每送一則訊息就多一筆「已取消的主動訊息」，
// 跟著每次存檔整份複製、上傳，掃工作表的查詢也跟著變慢。現在開機時把 14 天以前取消的清掉。
// 在瀏覽器裡開 App、塞各種狀態的工作、存檔後重開，核對：
//   清掉的：14 天以前取消的；
//   留下的：做完和失敗的（不管多舊：診斷畫面要列失敗的，舊存檔的搬移也要找得到做完的那幾列）、
//           等著跑的和跑到一半的、14 天內取消的、主動訊息紀錄。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
// App 開起來之後會把網址上的 ?from=intro 拿掉，所以重開也用同一個網址，不用 reload。
const open = async () => {
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && globalThis.YWVecMemApp?.db, null, {timeout: 60000});
};
const DAY = 864e5;
// [編號, 類型, 角色, 幾天前該跑（負的＝還沒到）, 狀態, 錯誤]
const JOBS = [
  // 14 天以前取消的：清掉
  ['old_cancelled', 'proactive', 'ch_a', 15, 'cancelled', null],
  ['old_stale', 'proactive', 'ch_b', 100, 'cancelled', 'stale'],
  // 14 天以前做完、失敗的：留著
  ['old_done', 'memory_extract', 'ch_a', 30, 'done', null],
  ['old_done_daily', 'daily', null, 400, 'done', null],
  ['old_failed', 'memory_extract', 'ch_a', 20, 'failed', 'HTTP 500'],
  // 14 天內的：留著
  ['new_cancelled', 'proactive', 'ch_a', 13, 'cancelled', null],
  ['new_done', 'memory_extract', 'ch_a', 1, 'done', null],
  ['new_failed', 'memory_extract', 'ch_b', 13, 'failed', 'HTTP 401'],
  ['new_failed_today', 'greeting', 'ch_a', 0.05, 'failed', 'HTTP 429'],
  // 還沒結束的：不管多舊都留著
  ['wait_future', 'proactive', 'ch_a', -30, 'pending', null],
  ['run_future', 'reminder', 'ch_a', -30, 'running', null],
  ['wait_overdue', 'zz_probe', null, 30, 'pending', null],
  ['run_overdue', 'zz_probe', null, 30, 'running', null],
  // 主動訊息紀錄：有自己的保留天數（下次記錄時才修剪），這裡不刪
  ['log_old', 'proactive_log', 'ch_a', 20, 'done', null],
  ['log_new', 'proactive_log', 'ch_a', 1, 'done', null],
];
const read = () => page.evaluate(async () => {
  const db = globalThis.YWVecMemApp.db;
  const diagnostics = await (await fetch('/api/diagnostics')).json();
  return {
    rows: Object.fromEntries(db.all("SELECT id, status FROM jobs WHERE id LIKE 'jt_%' ORDER BY id").map(row => [row.id.slice(3), row.status])),
    own: db.all("SELECT type FROM jobs WHERE id NOT LIKE 'jt_%' AND status = 'pending' ORDER BY type").map(row => row.type),
    failed: diagnostics.scheduler.failed.map(row => row.last_error),
    upcoming: diagnostics.scheduler.upcoming.map(row => row.type),
    log: db.all("SELECT run_at FROM jobs WHERE type = 'proactive_log' AND character_id = 'ch_a' ORDER BY run_at").length,
  };
});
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
  await page.evaluate(async ({JOBS, DAY}) => {
    const db = globalThis.YWVecMemApp.db, now = Date.now();
    db.tx(() => {
      for (const [id, type, who, daysAgo, status, error] of JOBS) db.run('INSERT INTO jobs(id, type, character_id, run_at, payload, status, last_error, created_at) VALUES(?,?,?,?,?,?,?,?)',
        'jt_' + id, type, who, Math.round(now - daysAgo * DAY), '{}', status, error, Math.round(now - daysAgo * DAY) - 6e4);
    });
    await window.__yuwenLocal.flush();
  }, {JOBS, DAY});

  await open();
  const first = await read();
  const kept = Object.keys(first.rows).sort();
  assert.deepEqual(kept.filter(id => id.startsWith('old_')), ['old_done', 'old_done_daily', 'old_failed'], '14 天以前取消的清掉；做完、失敗的留著');
  console.log('✓ 14 天以前取消的工作開機時清掉了；做完和失敗的沒動');

  assert.deepEqual(kept, ['log_new', 'log_old', 'new_cancelled', 'new_done', 'new_failed', 'new_failed_today', 'old_done', 'old_done_daily', 'old_failed', 'run_future', 'run_overdue', 'wait_future', 'wait_overdue']);
  assert.equal(first.rows.old_done, 'done');
  assert.equal(first.rows.old_failed, 'failed');
  assert.equal(first.rows.new_cancelled, 'cancelled');
  assert.equal(first.rows.new_done, 'done');
  assert.equal(first.rows.new_failed, 'failed');
  assert.equal(first.rows.new_failed_today, 'failed');
  assert.equal(first.rows.wait_future, 'pending');
  assert.equal(first.rows.run_future, 'pending', '跑到一半的工作照舊排回去等');
  assert.equal(first.log, 2, '主動訊息紀錄不在這裡刪');
  assert.deepEqual(first.own, ['daily', 'outreach_tick'], 'App 自己排的每日工作還在');
  // 診斷畫面讀到的：失敗的工作不管新舊都還看得到；等著跑的照樣列出來。
  for (const error of ['HTTP 401', 'HTTP 429', 'HTTP 500']) assert.ok(first.failed.includes(error), '失敗的工作還看得到：' + error + '／' + first.failed);
  for (const type of ['daily', 'outreach_tick', 'proactive', 'reminder']) assert.ok(first.upcoming.includes(type), '等著跑的工作還列得出來：' + type);
  console.log('✓ 等著跑的、跑到一半的、14 天內取消的、主動訊息紀錄都留著；診斷畫面照樣看得到失敗的工作');

  // 再開一次：已經清過，留下來的那些不會再少。
  await page.evaluate(() => window.__yuwenLocal.flush());
  await open();
  const second = await read();
  for (const id of ['log_new', 'log_old', 'new_cancelled', 'new_done', 'new_failed', 'new_failed_today', 'old_done', 'old_done_daily', 'old_failed', 'run_future', 'wait_future'])
    assert.equal(second.rows[id], first.rows[id], '再開一次也還在：' + id);
  assert.deepEqual(second.own, ['daily', 'outreach_tick']);
  // 清理用的那句 SQL 走現有的索引，不是把工作表掃一遍。
  const bundle = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
  const PRUNE = "DELETE FROM jobs WHERE status = 'cancelled' AND run_at < ?";
  assert.ok(bundle.includes(PRUNE), 'index.app.js 裡找不到清理的那句 SQL（原文改了？）');
  const plan = await page.evaluate(sql => globalThis.YWVecMemApp.db.all('EXPLAIN QUERY PLAN ' + sql, Date.now()).map(row => row.detail).join(' | '), PRUNE);
  assert.match(plan, /SEARCH jobs USING INDEX idx_jobs_due \(status=\? AND run_at<\?\)/, plan);
  console.log('✓ 再開一次不會多刪；清理走 idx_jobs_due，不必掃整張工作表');

  assert.deepEqual(errors, []);
} finally {
  await made.browser.close();
  made.srv.close();
}
process.exit(0);

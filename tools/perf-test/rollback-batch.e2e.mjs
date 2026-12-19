// 回溯對話（POST /api/messages/:id/rollback，聊天選單的「回溯」和視覺小說的「回檔」）：
// 之後的訊息標成刪除、從它們記下的事撤回、還在排隊的整理工作取消。
// 以前一則一則做，每一則都把整張記憶表掃一遍；回溯兩千則、記憶兩萬筆要好幾秒，畫面整個卡住。
// 核對兩件事：1. 結果跟「一則一則做」完全一樣（已經刪掉的訊息、已經撤回的記憶、別段對話、做完的工作都不動）；
//             2. 兩千則、兩萬筆記憶在 1.5 秒內做完。
// 用法：node tools/perf-test/rollback-batch.e2e.mjs
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  });
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && globalThis.YWVecMemApp?.db, null, {timeout: 60000});

  const got = await page.evaluate(async () => {
    const db = globalThis.YWVecMemApp.db, T0 = Date.now() - 40 * 864e5;
    const M = 2400, KEEP = 400, MEM = 20000;          // 回溯到第 400 則：之後的 2000 則（扣掉本來就刪掉的）要處理
    const msgs = [], mems = [], jobs = [];
    for (let i = 0; i < M; i++) msgs.push(['rb_m' + i, 'rb_c1', i % 2 ? 'rb_ch' : 'user', 'text', '訊息 ' + i, '{}', T0 + i * 1000, i % 97 === 0 ? 5 : null]);
    for (let i = 0; i < 300; i++) msgs.push(['rb_o' + i, 'rb_c2', i % 2 ? 'rb_ch' : 'user', 'text', '別段 ' + i, '{}', T0 + i * 1000 + 500, null]);   // 另一段對話，時間交錯
    // 記憶：五分之一沒有來源；其餘來源輪流指向這段對話的每一則和另一段對話；十一分之一本來就撤回了
    for (let i = 0; i < MEM; i++) mems.push(['rb_e' + i, 'rb_ch', '記下的事 ' + i, i % 5 === 0 ? null : i % 7 === 0 ? 'rb_o' + (i % 300) : 'rb_m' + (i % M), i % 11 === 0 ? 7 : null, T0]);
    // 工作：三分之二帶來源訊息；四分之一已經做完
    for (let i = 0; i < 400; i++) jobs.push(['rb_j' + i, 'memory_extract', 'rb_ch', T0 + 9e12, JSON.stringify(i % 3 ? {sourceMessageId: 'rb_m' + (M - 1 - i * 5)} : {}), i % 4 ? 'pending' : 'done', T0]);
    db.tx(() => {
      db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', 'rb_c1', 'direct', '["rb_ch"]', T0);
      db.run('INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)', 'rb_c2', 'direct', '["rb_ch"]', T0);
      db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),
          json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]'),json_extract(value,'$[7]') FROM json_each(?)`, JSON.stringify(msgs));
      db.run(`INSERT INTO memories(id,character_id,content,source_message_id,retracted_at,created_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]') FROM json_each(?)`, JSON.stringify(mems));
      db.run(`INSERT INTO jobs(id,type,character_id,run_at,payload,status,created_at)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]') FROM json_each(?)`, JSON.stringify(jobs));
    });
    // 「一則一則做」會得到的結果，在這裡用同一份資料算出來當標準答案
    const gone = new Set(msgs.filter((m, i) => i < M && i > KEEP && m[7] === null).map(m => m[0]));
    const want = {
      messages: msgs.map(m => [m[0], gone.has(m[0]) ? 'now' : m[7]]),
      memories: mems.map(m => [m[0], m[4] === null && gone.has(m[3]) ? 'now' : m[4]]),
      jobs: jobs.map(j => [j[0], j[5] === 'pending' && gone.has(JSON.parse(j[4]).sourceMessageId) ? 'cancelled' : j[5]]),
    };
    const before = Date.now(), t0 = performance.now();
    const res = await fetch('/api/messages/rb_m' + KEEP + '/rollback', {method: 'POST'});
    const body = await res.json(), ms = performance.now() - t0, after = Date.now();
    const stamp = v => v === null ? null : v >= before && v <= after ? 'now' : v;
    const order = (rows, key) => Object.fromEntries(rows.map(r => [r.id, r[key]]));
    const m = order(db.all("SELECT id, deleted_at v FROM messages WHERE id LIKE 'rb_%'"), 'v'),
      e = order(db.all("SELECT id, retracted_at v FROM memories WHERE id LIKE 'rb_%'"), 'v'),
      j = order(db.all("SELECT id, status v FROM jobs WHERE id LIKE 'rb_%'"), 'v');
    const diff = (rows, have, map) => rows.filter(([id, v]) => map(have[id]) !== v).slice(0, 3).map(([id, v]) => id + '：應該是 ' + v + '，實際 ' + have[id]);
    const stamps = new Set(Object.values(m).concat(Object.values(e)).filter(v => v !== null && v >= before && v <= after));
    return {
      status: res.status, ms, removed: body.removed, expectRemoved: [...gone],
      wrong: {messages: diff(want.messages, m, stamp), memories: diff(want.memories, e, stamp), jobs: diff(want.jobs, j, v => v)},
      counts: {messages: want.messages.filter(r => r[1] === 'now').length, memories: want.memories.filter(r => r[1] === 'now').length, jobs: want.jobs.filter(r => r[1] === 'cancelled').length},
      stamps: stamps.size,
    };
  });

  assert.equal(got.status, 200);
  assert.ok(got.counts.messages > 1900 && got.counts.memories > 9000 && got.counts.jobs > 150, '測試資料要夠大：' + JSON.stringify(got.counts));
  assert.deepEqual([...got.removed].sort(), [...got.expectRemoved].sort(), '回傳的是這次刪掉的那些訊息');
  assert.deepEqual(got.wrong, {messages: [], memories: [], jobs: []}, '結果要跟一則一則做完全一樣');
  assert.equal(got.stamps, 1, '同一次回溯用同一個時間');
  console.log('回溯 ' + got.counts.messages + ' 則、撤回 ' + got.counts.memories + ' 筆記憶、取消 ' + got.counts.jobs + ' 個工作：' + Math.round(got.ms) + ' ms');
  assert.ok(got.ms < 1500, '回溯兩千則不該讓畫面卡住：' + Math.round(got.ms) + ' ms');
  assert.deepEqual(errors, []);
  console.log('✓ 回溯對話：結果跟逐則處理一樣，兩千則、兩萬筆記憶在 1.5 秒內做完');
} finally {
  await made.browser.close();
  made.srv.close();
}

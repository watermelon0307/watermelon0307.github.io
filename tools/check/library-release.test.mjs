import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyRelease } from './library-release.mjs';

const markers = ['index.html', 'sw.js', 'roles/catalog.json'];
const files = ['book', 'avatar'];
function fixture() {
  let time = 0;
  const now = () => time;
  const sleep = async ms => { time += ms; };
  const calls = [];
  const run = (check, opts = {}, paths = files) => verifyRelease(markers, paths, (path, timeout) => {
    calls.push(path);
    return check(path, timeout);
  }, { now, sleep, warn() {}, ...opts });
  return { calls, run, now, sleep };
}

test('部署等待 350 秒期間不下載舊版人物資料，完成後再次核對三份版本檔', async () => {
  const { calls, run, now } = fixture();
  await run(path => {
    if (path === 'sw.js' && now() < 350_000) throw Error('old');
  });
  assert.equal(now(), 350_000);
  assert.deepEqual(calls.filter(p => files.includes(p)), files);
  assert.deepEqual(calls.slice(-8), [...markers, ...files, ...markers]);
});

test('只重試尚未同步的頭像', async () => {
  const { calls, run, now } = fixture();
  await run(path => {
    if (path === 'avatar' && !now()) throw Error('HTTP 404');
  });
  assert.deepEqual(calls, [...markers, ...files, ...markers, 'avatar', ...markers]);
});

test('結束前版本切換須整批再驗，不能混合兩版結果', async () => {
  const { calls, run } = fixture();
  let reads = 0;
  await run(path => {
    if (path === 'index.html' && ++reads === 2) throw Error('old');
  });
  const scan = [...markers, ...files, ...markers];
  assert.deepEqual(calls, [...scan, ...scan]);
});

test('舊版未更新時不核准發佈，也不請求設定集', async () => {
  const { calls, run, now } = fixture();
  await assert.rejects(run(path => {
    if (path === 'roles/catalog.json') throw Error('old');
  }), /roles\/catalog\.json/);
  assert.equal(now(), 500_000);
  assert.ok(calls.every(p => markers.includes(p)));
});

test('持續缺檔仍會失敗並指明檔名', async () => {
  const { run } = fixture();
  await assert.rejects(run(path => {
    if (path === 'avatar') throw Error('HTTP 404');
  }), /avatar/);
});

test('每個請求受剩餘時間限制，讀完內容但無時間複核時不能通過', async () => {
  const { run, sleep } = fixture();
  const timeouts = [];
  await assert.rejects(run(async (path, timeout) => {
    timeouts.push(timeout);
    if (path === 'sw.js') await sleep(1800);
    if (path === 'avatar') await sleep(200);
  }, { budget: 2000 }), /index\.html/);
  assert.deepEqual(timeouts, [2000, 2000, 200, 200, 200]);
});

test('大型設定集同時最多四個請求，單次上限三十秒', async () => {
  const { run } = fixture();
  let readers = 0, peak = 0;
  await run(async (_, timeout) => {
    assert.equal(timeout, 30_000);
    peak = Math.max(peak, ++readers);
    await Promise.resolve();
    readers--;
  }, {}, Array.from({ length: 52 }, (_, i) => 'book' + i));
  assert.equal(peak, 4);
});

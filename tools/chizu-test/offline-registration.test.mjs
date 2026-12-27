import test from 'node:test';
import assert from 'node:assert/strict';
import { startOffline } from '../../chizu/shell/offline.mjs';

const registration = fields => Object.assign(new EventTarget(), fields);
async function fixture(...registrations) {
  const timers = [], hourly = [], offers = [], calls = [];
  const host = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    setTimeout(fn, ms) { assert.equal(ms, 330000); timers.push(fn); },
    setInterval(fn, ms) { assert.equal(ms, 3600000); hourly.push(fn); }
  });
  const service = {
    // 餘溫外層的 service worker 仍可能控制首次進入芝芝的分頁。
    controller: { scriptURL: '/sw.js' },
    async register(url, { scope }) {
      calls.push([url.pathname, scope]);
      return registrations.shift();
    }
  };
  await startOffline(service, r => offers.push(r), host);
  const run = async () => {
    assert.equal(timers.length, 1);
    await timers.shift()();
  };
  assert.ok(calls[0][0].endsWith('/chizu/sw.js'));
  assert.equal(calls[0][0], calls[0][1] + 'sw.js');
  return { timers, hourly, offers, calls, host, run };
}

test('首次安裝被中止後，只重試兩次，更新計時器始終只有一個', async () => {
  let checks = 0;
  const last = registration({ update: async () => checks++ });
  const { run, calls, timers, hourly } = await fixture(registration(), registration(), last);
  await run();
  await run();
  assert.deepEqual(calls, Array(3).fill(calls[0]));
  assert.equal(timers.length, 0);
  assert.equal(hourly.length, 1);
  await hourly[0]();
  assert.equal(checks, 1);
});

test('中斷時若仍離線，連線恢復後才接續一次', async () => {
  const next = registration({ active: {} });
  const { host, run, calls, timers } = await fixture(registration(), next);
  host.navigator.onLine = false;
  await run();
  assert.equal(calls.length, 1);
  host.navigator.onLine = true;
  for (let n = 0; n < 2; n++) host.dispatchEvent(new Event('online'));
  await Promise.resolve();
  assert.equal(calls.length, 2);
  assert.equal(timers.length, 0);
});

test('仍在安裝、已啟用或等待使用者確認時不重新註冊', async () => {
  for (const state of ['installing','active','waiting']) {
    const r = registration();
    const { run, calls } = await fixture(r);
    r[state] = { state };
    await run();
    assert.equal(calls.length, 1);
  }
});

test('新版本待命時只交給既有更新提示，不會自行切換', async () => {
  const installing = new EventTarget();
  const r = registration({ active: {}, installing });
  const { offers, timers } = await fixture(r);
  assert.equal(timers.length, 0);
  r.waiting = installing;
  r.installing = null;
  installing.dispatchEvent(new Event('statechange'));
  assert.deepEqual(offers, [r]);
});

test('瀏覽器停用離線功能時不啟動輪詢', async () => {
  const { timers, hourly, offers } = await fixture(undefined);
  assert.deepEqual([timers, hourly, offers], [[], [], []]);
});

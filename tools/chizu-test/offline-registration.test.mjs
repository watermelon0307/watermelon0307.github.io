import test from 'node:test';
import assert from 'node:assert/strict';
import { startOffline, watchController } from '../../chizu/shell/offline.mjs';

const registration = fields => Object.assign(new EventTarget(), fields);
async function fixture(...registrations) {
  const timers = [], hourly = [], offers = [], calls = [], statuses = [];
  const host = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    setTimeout(fn, ms) { assert.equal(ms, 330000); timers.push(fn); },
    setInterval(fn, ms) { assert.equal(ms, 3600000); hourly.push(fn); }
  });
  const service = registration({
    // 餘溫外層的 service worker 仍可能控制首次進入芝芝的分頁。
    controller: { scriptURL: '/sw.js' },
    async register(url, { scope }) {
      calls.push([url.pathname, scope]);
      return registrations.shift();
    }
  });
  await startOffline(service, r => offers.push(r), host, state => statuses.push(state));
  const run = async () => {
    assert.equal(timers.length, 1);
    await timers.shift()();
  };
  assert.ok(calls[0][0].endsWith('/chizu/sw.js'));
  assert.equal(calls[0][0], calls[0][1] + 'sw.js');
  return { timers, hourly, offers, calls, host, run, statuses, service };
}

test('餘溫首次切到芝芝不算更新，重複事件與無關的外層更新也不算', () => {
  const url = new URL('../../chizu/sw.js',import.meta.url).href;
  for (const initial of [null, {scriptURL:'/sw.js'}]) {
    const service=registration({controller:initial}), events=[];
    watchController(service, replaced=>events.push(replaced));
    const change=controller=>{
      service.controller=controller;
      service.dispatchEvent(new Event('controllerchange'));
    };
    change({scriptURL:'/sw.js'});
    change({scriptURL:url});
    change(service.controller);
    change({scriptURL:url+'?v=2'});
    change(null);
    change({scriptURL:'/sw.js'});
    assert.deepEqual(events,[false,true]);
  }
});

test('只有安裝與啟用都完成才顯示可離線，現用版本更新不重複通知', async () => {
  const sw=registration({state:'installing'}), r=registration({installing:sw});
  const {statuses,offers}=await fixture(r);
  const transition=state=>{sw.state=state;sw.dispatchEvent(new Event('statechange'));};
  assert.equal(statuses.at(-1).state,'installing');
  r.installing=null;r.waiting=sw;transition('installed');
  assert.equal(offers.length,0);
  r.waiting=null;r.active=sw;transition('activating');
  assert.equal(statuses.at(-1).state,'installing');
  transition('activated');
  assert.equal(statuses.at(-1).state,'ready');
  const next=registration({state:'installing'});
  r.installing=next;
  r.dispatchEvent(new Event('updatefound'));
  assert.equal(statuses.at(-1).state,'updating');
  r.waiting=next;r.installing=null;
  next.state='installed';
  for(let i=0;i<2;i++)next.dispatchEvent(new Event('statechange'));
  assert.equal(statuses.at(-1).state,'waiting');
  assert.deepEqual(offers,[r]);
});

test('進度只採用正在安裝的版本，切換版本會歸零，完成後忽略遲到的訊息',async()=>{
  const sw=registration({state:'installing'}),r=registration({installing:sw});
  const {service,statuses}=await fixture(r);
  const send=(source,done,total=100)=>service.dispatchEvent(Object.assign(new Event('message'),{
    source,data:{type:'cz-offline-progress',done,total}
  }));
  send(sw,25);
  assert.deepEqual(statuses.at(-1),{state:'installing',done:25,total:100,retry:null});
  const n=statuses.length;
  send(service.controller,50);send(sw,10);send(sw,'50');send(sw,400);send(sw,75,0);send(sw,100);
  assert.equal(statuses.length,n);
  r.active=sw;r.installing=null;sw.state='activated';sw.dispatchEvent(new Event('statechange'));
  send(sw,80);
  assert.deepEqual(statuses.at(-1),{state:'ready',retry:null});
  const next=registration({state:'installing'});
  r.installing=next;r.dispatchEvent(new Event('updatefound'));
  send(sw,95);send(next,5);
  assert.deepEqual(statuses.at(-1),{state:'updating',done:5,total:100,retry:null});
});

test('中斷可手動續傳，連按兩次只註冊一次，已啟用時不重抓', async () => {
  const sw=registration({state:'installing'}), r=registration({installing:sw});
  const {statuses,calls,run}=await fixture(r,registration({active:{state:'activated'}}));
  sw.state='redundant';
  sw.dispatchEvent(new Event('statechange'));
  const paused=statuses.at(-1);
  assert.equal(paused.state,'paused');
  await Promise.all([paused.retry(),paused.retry()]);
  assert.equal(statuses.at(-1).state,'ready');
  await run();
  assert.equal(calls.length,2);
});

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

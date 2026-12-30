import test from 'node:test';
import assert from 'node:assert/strict';
import { startOffline, watchController } from '../../chizu/shell/offline.mjs';

const registration = fields => Object.assign(new EventTarget(), fields);
async function fixture(...registrations) {
  const timers = [], hourly = [], offers = [], calls = [], statuses = [];
  const host = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    setTimeout(fn, ms) {
      assert.ok(ms===3000||ms===15000);
      const token={fn,ms};timers.push(token);return token;
    },
    clearTimeout(token) {
      const index=timers.indexOf(token);
      if(index>=0)timers.splice(index,1);
    },
    setInterval(fn, ms) { assert.equal(ms, 3600000); hourly.push(fn); }
  });
  const service = registration({
    // 餘溫外層的 service worker 仍可能控制首次進入芝芝的分頁。
    controller: { scriptURL: '/sw.js' },
    async register(url, { scope, updateViaCache }) {
      assert.equal(updateViaCache,'none','每次檢查都要向網站核對匯入的 files.js');
      calls.push([url.pathname, scope]);
      return registrations.shift();
    }
  });
  await startOffline(service, r => offers.push(r), host, state => statuses.push(state));
  const run = async () => {
    assert.equal(timers.length, 1);
    await timers.shift().fn();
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
  const {check,...ready}=statuses.at(-1);
  assert.equal(typeof check,'function');
  assert.deepEqual(ready,{state:'ready',retry:null});
  const next=registration({state:'installing'});
  r.installing=next;r.dispatchEvent(new Event('updatefound'));
  send(sw,95);send(next,5);
  assert.deepEqual(statuses.at(-1),{state:'updating',done:5,total:100,retry:null});
});

test('直達頁沒有控制者時仍能確認更新，不重複提示或自行啟用', async () => {
  const active=registration({state:'activated'}), r=registration({active});
  const {service,offers,statuses}=await fixture(r);
  service.controller=null;
  assert.equal(offers.length,0);
  r.waiting=registration({state:'installed'});
  for (let i=0;i<2;i++) r.dispatchEvent(new Event('updatefound'));
  assert.deepEqual(offers,[r]);
  assert.equal(r.active,active);
  assert.equal(statuses.at(-1).state,'waiting');
});

test('手動與定時檢查共用請求，無網路與正在下載時不重新啟動，也不自動套用',async()=>{
  let calls=0,finish;
  const r=registration({active:registration({state:'activated'}),update(){
    calls++;
    return new Promise(ok=>{finish=ok;});
  }});
  const {statuses,host,hourly,offers}=await fixture(r);
  const {check}=statuses.at(-1);
  host.navigator.onLine=false;
  assert.equal(await check(),'offline');
  assert.equal(calls,0);
  host.navigator.onLine=true;
  const a=check(),b=hourly[0]();
  await Promise.resolve();
  assert.equal(a,b);assert.equal(calls,1);
  finish();
  assert.equal(await a,'unchanged');
  const c=check();
  await Promise.resolve();
  r.installing=registration({state:'installing'});
  r.dispatchEvent(new Event('updatefound'));
  finish();
  assert.equal(await c,'pending');
  assert.equal(await check(),'pending');
  r.waiting=r.installing;r.installing=null;r.waiting.state='installed';
  r.waiting.dispatchEvent(new Event('statechange'));
  assert.equal(await check(),'pending');
  assert.equal(calls,2);
  assert.deepEqual(offers,[r]);
  assert.equal(statuses.at(-1).state,'waiting');
});

test('檢查失敗和新版下載中斷仍保留現有版本，重試由使用者發起',async()=>{
  const active=registration({state:'activated'});
  const r=registration({active,update:async()=>{throw Error('offline');}});
  const {statuses,offers}=await fixture(r);
  assert.equal(await statuses.at(-1).check(),'failed');
  const next=registration({state:'installing'});
  r.installing=next;r.dispatchEvent(new Event('updatefound'));
  assert.equal(statuses.at(-1).state,'updating');
  r.installing=null;next.state='redundant';next.dispatchEvent(new Event('statechange'));
  assert.equal(statuses.at(-1).state,'interrupted');
  r.update=async()=>{
    const retry=registration({state:'installing'});
    r.installing=retry;r.dispatchEvent(new Event('updatefound'));
    r.installing=null;retry.state='redundant';retry.dispatchEvent(new Event('statechange'));
  };
  assert.equal(await statuses.at(-1).check(),'failed');
  assert.equal(statuses.at(-1).state,'interrupted');
  r.update=async()=>{};
  assert.equal(await statuses.at(-1).check(),'unchanged');
  assert.equal(statuses.at(-1).state,'ready');
  assert.equal(r.active,active);
  assert.deepEqual(offers,[]);
});

test('中斷可手動續傳，連按兩次只註冊一次，已啟用時不重抓', async () => {
  const sw=registration({state:'installing'}), r=registration({installing:sw});
  const {statuses,calls,timers}=await fixture(r,registration({active:{state:'activated'}}));
  sw.state='redundant';
  sw.dispatchEvent(new Event('statechange'));
  const paused=statuses.at(-1);
  assert.equal(paused.state,'paused');
  await Promise.all([paused.retry(),paused.retry()]);
  assert.equal(statuses.at(-1).state,'ready');
  assert.equal(timers.length,0);
  assert.equal(calls.length,2);
});

test('首裝明確中斷後短暫退避再續傳，同一註冊物件也會重查狀態', async () => {
  const sw=registration({state:'installing'}), r=registration({installing:sw});
  const {calls,statuses,timers,hourly,run}=await fixture(r,r,r);
  assert.equal(timers.length,0,'下載進度慢時不推測失敗');
  sw.state='redundant';
  for (let i=0;i<2;i++) sw.dispatchEvent(new Event('statechange'));
  assert.equal(statuses.at(-1).state,'paused');
  assert.equal(statuses.at(-1).autoRetry,true);
  assert.deepEqual(timers.map(t=>t.ms),[3000]);
  await run();
  assert.deepEqual(timers.map(t=>t.ms),[15000]);
  assert.equal(statuses.at(-1).state,'paused');
  r.installing=null;
  r.active=registration({state:'activated'});
  sw.dispatchEvent(new Event('statechange'));
  assert.equal(statuses.at(-1).state,'ready');
  assert.equal(timers.length,0);
  assert.equal(calls.length,2);
  assert.equal(hourly.length,1);
});

test('首次中斷遇到斷網就等恢復，不必等幾分鐘或重複按續傳', async () => {
  const sw=registration({state:'installing'}), r=registration({installing:sw});
  const {calls,host,statuses,timers}=await fixture(r,r);
  host.navigator.onLine=false;
  r.installing=null;
  sw.state='redundant';
  sw.dispatchEvent(new Event('statechange'));
  assert.equal(timers.length,0);
  assert.equal(statuses.at(-1).state,'paused');
  host.navigator.onLine=true;
  for (let i=0;i<2;i++) host.dispatchEvent(new Event('online'));
  await Promise.resolve();
  assert.equal(calls.length,2);
  assert.deepEqual(timers.map(t=>t.ms),[15000]);
});

test('用完自動重試次數後仍可在斷網時要求手動續傳', async () => {
  const {calls,host,statuses,timers,run}=await fixture(registration(),registration(),registration(),registration({active:{}}));
  await run();await run();
  assert.equal(timers.length,0);
  host.navigator.onLine=false;
  const paused=statuses.at(-1);
  assert.ok(!paused.autoRetry);
  paused.retry();paused.retry();
  assert.equal(calls.length,3);
  host.navigator.onLine=true;
  host.dispatchEvent(new Event('online'));
  await Promise.resolve();
  assert.equal(statuses.at(-1).state,'ready');
  assert.equal(calls.length,4);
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

// Exercise the real weather cache against delayed and out-of-order responses.
// No real locations, network requests, credentials or account data.
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../../os/weather-bottle/wb-core.js');
const place={name:'測試 A',lat:12.31,lon:45.67};
const sample=temp=>({current:{weather_code:0,temperature_2m:temp}});
const ok=data=>({ok:true,status:200,json:async()=>data});
const store=new Map();
function setup(options={}) {
  let time=Date.UTC(2026,11,14,11);
  const tasks=[];
  const wx=C.makeWeather({
    now:()=>time, online:()=>true,
    store:{read:k=>structuredClone(store.get(k)),write:(k,v)=>{store.set(k,structuredClone(v));return true;}},
    fetch:(url,opts={})=>new Promise(resolve=>tasks.push({url,signal:opts.signal,send:data=>resolve(ok(data)),resolve})),
    ...options
  });
  return {wx,tasks,advance:()=>{time+=3600000;}};
}
{
  const {wx,tasks}=setup();
  const job=wx.refresh(place);
  assert.equal(wx.refresh(place),job);
  await tick();
  assert.equal(tasks.length,1);
  wx.forget(place);
  tasks[0].send(sample(19));
  await job;
  await tick();
  console.log(JSON.stringify({afterForget:wx.view(place).status,requests:tasks.length,
    aborted:!!tasks[0].signal?.aborted}));
  if (process.argv.includes('--baseline')) process.exit(0);
  assert.equal(wx.entry(place),null);
  assert.equal(tasks.length,1);
  assert.equal(tasks[0].signal.aborted,true);
  const next=wx.refresh(place);
  await tick();
  tasks[1].send(sample(21));
  assert.equal((await next).snap.temp,21);
  await tick();
  assert.equal(tasks.length,3);
  wx.forget(place);
  assert.ok(tasks[2].signal.aborted);
  tasks[2].send({current:{dust:34}});
  await tick();
  assert.equal(wx.entry(place),null);
}
{
  const {wx,tasks,advance}=setup();
  const first=wx.refresh(place);
  await tick();
  tasks[0].send(sample(17));
  await first;
  await tick();
  advance();
  const second=wx.refresh(place,{force:true});
  await tick();
  tasks[2].send(sample(20));
  await second;
  await tick();
  tasks[3].send({current:{dust:10}});
  await tick();
  tasks[1].send({current:{dust:99}});
  await tick();
  assert.equal(wx.entry(place).dust,10);
  advance();
  const third=wx.refresh(place);
  await tick();
  const key=C.locKey(place);
  const other=store.get(C.WX_KEY);
  other[key].at+=4000000;
  other[key].data.cur.temp=23;
  wx._reset();
  tasks[4].send(sample(13));
  await third;
  assert.equal(wx.entry(place).data.cur.temp,23);
  assert.ok(tasks[4].signal.aborted);
}
{
  store.clear();
  const {wx,tasks}=setup({timeoutMs:35});
  const job=wx.refresh(place);
  await tick();
  tasks[0].resolve({ok:true,status:200,json:()=>new Promise(()=>{})});
  const timed=await job;
  assert.equal(timed.status,'empty');
  assert.equal(timed.err,'timeout');
  assert.ok(tasks[0].signal.aborted);
  await wx.refresh(place,{force:true});
  assert.equal(tasks.length,1,'連線逾時後遵循退避');
  const controller=new AbortController();
  const query=wx.search('測試地區',{signal:controller.signal});
  await tick();
  controller.abort();
  await assert.rejects(query,{name:'AbortError'});
  assert.equal(tasks[1].signal.aborted,true);
  const repeated=wx.search('測試地區');
  await tick();
  tasks[2].resolve({ok:false,status:429,json:async()=>{throw Error('not JSON');}});
  await assert.rejects(repeated,e=>e.limit===true && e.status===429);
}
{
  store.clear();
  const {wx,tasks}=setup();
  const job=wx.refresh(place);
  await tick();
  wx.cancel();
  assert.equal((await job).status,'empty');
  assert.ok(tasks[0].signal.aborted);
  const res=wx.refresh(place);
  await tick();
  tasks[1].send(sample(20));
  assert.equal((await res).status,'live');
  wx.cancel();
  assert.ok(!wx.entry(place).err);
}
console.log('✓ 移除後不復活、空氣資料順序、跨分頁更新、逾時與退避、搜尋取消、限流、收起視窗及重新整理');

// 用隔離的 Cache Storage 模擬空間不足、斷線、版本驗證與儲存政策。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const scope = 'https://example.invalid/';
const listeners = {}, stores = new Map();
let usage = 85, estimates = 0, now = Date.now(), status = 200, policy = '', size=0, vary='';
const worker = {
  registration: {scope}, location: new URL(scope),
  navigator: {storage: {async estimate() { estimates++; return {quota:100, usage}; }}},
  addEventListener(name, fn) { listeners[name] = fn; }
};
const caches = {
  async open(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const items = stores.get(name);
    return {
      put: async (k,v)=>items.set(k,v), match: async k=>items.get(k),
      keys: async ()=>[...items.keys()], delete: async k=>items.delete(k)
    };
  },
  async match() { return null; }
};
const fakeDate = class extends Date { static now() { return now; } };
const fetch = async request => {
  const path=new URL(request.url||request).pathname;
  const type=path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'application/octet-stream';
  const r = new Response('資料', {status,headers:{'Cache-Control':policy,'Vary':vary,'Content-Type':type,'Content-Length':String(size||6)}});
  Object.defineProperty(r,'type',{value:'basic'});
  return r;
};
vm.runInNewContext(readFileSync(new URL('../../sw.js',import.meta.url),'utf8'),
  {self:worker, caches, fetch, URL, Response, AbortController, setTimeout, clearTimeout, Date:fakeDate, navigator:worker.navigator}, {filename:'sw.js'});

async function get(path, options={}) {
  let response;
  const pending=[];
  listeners.fetch({
    request:new Request(scope+path,options),
    waitUntil(p){pending.push(p);},respondWith(p){response=p;}
  });
  const r=await response;
  await Promise.all(pending);
  return r;
}
const count = name=>[...stores].find(([k])=>k.startsWith('yw-'+name+'-'))?.[1].size || 0;
await Promise.all(['extra.js','extra2.js','extra.css'].map(path=>get(path)));
assert.equal(estimates,1);
assert.equal(count('pages'),0);
await get('index.app.js');
assert.equal(count('shell'),1);
usage=30;
now+=31000;
await get('extra.js');
assert.equal(count('pages'),1);
policy='private, no-store';
await get('private.json');
assert.equal(count('pages'),1);
assert.equal(await get('skip.css',{cache:'no-store'}),undefined);
assert.equal(await get('partial.png',{headers:{Range:'bytes=0-10'}}),undefined);
policy='private, max-age=600';
await get('personal.json');
assert.equal(count('pages'),1,'private documents must not enter the shared offline cache');
policy='';
for(const v of ['Origin, Cookie','Authorization','*']){
  vary=v;
  await get('varies.json');
  assert.equal(count('pages'),1,'ignoreVary must never bypass account boundaries');
}
vary='';
for(const path of ['api/messages.json','api/me/photo.jpg','state.json?access_token=fixture','item.svg?Key=fixture','photo.jpg?signature=fixture']){
  assert.equal(await get(path),undefined,path);
}
for(const name of ['Authorization','X-API-Key','X-Goog-Api-Key']){
  assert.equal(await get('auth.json',{headers:{[name]:'fixture'}}),undefined,name);
}
assert.equal(count('pages'),1);
console.log('✓ 登入授權、私人回應、帶密鑰網址與本機 API 均不進入共用離線快取');
status=503;
assert.equal((await get('extra.js')).status,200);
assert.equal((await get('missing.js')).status,503);
status=404;
assert.equal((await get('extra.js')).status,404);
status=200;
for(let i=0;i<161;i++) await get('icons/'+i+'.svg');
assert.equal(count('pages'),160);
assert.equal(count('shell'),1);
// Only explicitly listed meshes and lighting data should be cached as binaries.
const floor='os/manor/houses/rose-cellar.bin';
assert.equal(await get('other.bin'),undefined);
assert.equal((await get(floor)).status,200);
const lights=['os/w3d-warm-room.bin','os/w3d-perfume.bin'];
for(const light of lights)assert.equal((await get(light)).status,200);
assert.equal(count('shell'),2);
status=503;
assert.equal((await get(floor)).status,200);
for(const light of lights)assert.equal((await get(light)).status,200);
// The production entry point is larger than the usual 12 MiB limit.
// This exception must not apply to arbitrary paths or query-string variants.
status=200;
const appKey=scope+'index.app.js';
const appCache=[...stores].find(([k])=>k.startsWith('yw-shell-'))[1];
for(const [mib,allowed] of [[15,true],[25,false]]){
  appCache.delete(appKey);
  size=mib*1024*1024;
  await get('index.app.js');
  assert.equal(appCache.has(appKey),allowed);
  for(const path of ['mirror/index.app.js','index.app.js?copy=1','large.js']){
    await get(path);
    assert.ok(![...stores.values()].some(store=>store.has(scope+path)));
  }
}
console.log('離線快取通過空間不足、恢復寫入、快取上限、no-store、分段與 5xx 備援測試');

// 舊外殼觸發重載時，瀏覽器仍可能執行同一支 bridge.js 後面的圖片模組。
// 刻意讓 reload 只記錄呼叫，確保測到舊文件仍在執行的情況。
{
  const values = new Map();
  let reloads = 0;
  const location = {origin:new URL(scope).origin, reload() { reloads++; }};
  const top = {
    location, WarmthOS:{rev:1, fetch() { assert.fail('升級中的文件不得讀取圖片'); }},
    sessionStorage:{getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)}
  };
  const window = {top, MutationObserver:class { constructor() { assert.fail('舊文件不應訂閱變動'); } }};
  vm.runInNewContext(readFileSync(new URL('../../os/bridge.js',import.meta.url),'utf8'),
    {window, location}, {filename:'os/bridge.js'});
  assert.equal(reloads, 1);
  assert.equal(values.get('warmth.shellRev'), '2');
  assert.equal(window.WOS, undefined);
  console.log('舊外殼換版期間不初始化圖片橋接');
}

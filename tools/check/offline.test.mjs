// 用隔離的 Cache Storage 模擬空間不足、斷線、版本驗證與儲存政策。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const scope = 'https://example.invalid/';
const listeners = {}, stores = new Map();
let usage = 85, estimates = 0, now = Date.now(), status = 200, policy = '';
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
const fetch = async () => {
  const r = new Response('資料', {status,headers:{'Cache-Control':policy}});
  Object.defineProperty(r,'type',{value:'basic'});
  return r;
};
vm.runInNewContext(readFileSync(new URL('../../sw.js',import.meta.url),'utf8'),
  {self:worker, caches, fetch, URL, Response, Date:fakeDate, navigator:worker.navigator}, {filename:'sw.js'});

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
policy='';
status=503;
assert.equal((await get('extra.js')).status,200);
assert.equal((await get('missing.js')).status,503);
status=404;
assert.equal((await get('extra.js')).status,404);
status=200;
for(let i=0;i<161;i++) await get('icons/'+i+'.svg');
assert.equal(count('pages'),160);
assert.equal(count('shell'),1);
// Only the explicitly listed 3D floor meshes should be cached as binaries.
const floor='os/manor/houses/rose-cellar.bin';
assert.equal(await get('other.bin'),undefined);
assert.equal((await get(floor)).status,200);
assert.equal(count('shell'),2);
status=503;
assert.equal((await get(floor)).status,200);
console.log('離線快取通過空間不足、恢復寫入、快取上限、no-store、分段與 5xx 備援測試');

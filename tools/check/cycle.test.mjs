import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
const src=await readFile(new URL('../../os/cycle-core.js',import.meta.url),'utf8');
const l=new Map();
let fail=()=>false;
function start() {
  const window={crypto:webcrypto,localStorage:{
    getItem:k=>l.get(k)??null, setItem(k,v){if (fail(k,v)) throw Error('quota');l.set(k,v);},
    removeItem:k=>l.delete(k)
  }};
  vm.runInNewContext(src,{window,document:{documentElement:{getAttribute:()=>null}}});
  return window.MoonCore;
}
const d='2024-02-29', d2='2024-03-03', img='data:image/jpeg;base64,QUJD', img2='data:image/png;base64,QUJERA==';
const m=start(),db=m.load();
assert.ok(m.isISO(d));
assert.ok(!m.isISO('2023-02-29'));
assert.ok(!m.isISO('2026-04-31'));
db.privacy.pin='local';
db.ai.chars.private={f:{body:true}};
db.days[d]={img:1,note:'舊'};
l.set(m.IMG+d,img);
assert.ok(m.save(db));
const legacy=m.backup(db);
assert.equal(legacy.data.privacy.pin,'');
assert.equal(legacy.data.ai.chars.private,undefined);
assert.equal(legacy.img[d],img);
const backup=structuredClone(legacy);
backup.data.days[d].note='新';
backup.data.days[d2]={img:1}; backup.img[d2]=img;
backup.img[d]=img2;
backup.data.privacy.pin='remote';backup.data.ai.chars.extra={f:{body:true}};
backup.data.days[d].imgKey='111111111111111111111111';
const {db:next,photos}=m.prepareBackup(backup,db);
assert.equal(next.privacy.pin,'local');
assert.equal(next.privacy.widget,'hide');
assert.deepEqual(Object.keys(next.ai.chars),[]);
assert.equal(next.days[d].imgKey,undefined);
const before=Array.from(l);
for (const key of [m.KEY,m.IMG+d2]) {
  fail=k=>k.startsWith(key) && (key!==m.KEY || k===m.KEY);
  assert.equal(m.save(next,photos,true),false);
  assert.equal(m.saveError(),'space');
  assert.deepEqual(Array.from(l),before);
  assert.equal(m.imgGet(d),img);
}
fail=()=>false;
for (const invalid of [null,{v:2,periods:[null]}, {v:2,periods:[],days:{'2023-02-29':{}}},
  {...backup,img:{}},{...backup,img:{[d]:'data:text/plain,not-an-image'}},{v:2,periods:[],days:{[d]:{mood:'x'}}}]) {
  assert.throws(()=>m.prepareBackup(invalid,db));
}
assert.deepEqual(Array.from(l),before);
const competing=start(),stale=competing.load();
assert.ok(m.save(next,photos,true));
assert.equal(m.imgGet(d),img2);
assert.equal(m.imgGet(d2),img);
assert.equal(l.has(m.IMG+d),false);
assert.equal(competing.save(stale),false);
assert.equal(competing.saveError(),'changed');
const reopened=start(),r=reopened.load();
assert.equal(r.days[d].note,'新');
assert.equal(reopened.imgGet(d),img2);
assert.ok(reopened.save(r,{[d]:''}));
assert.equal(reopened.imgGet(d),'');
assert.equal(reopened.imgGet(d2),img);
assert.equal(reopened.localOnly(true),true);
assert.equal(start().localOnly(),true);
assert.equal(start().localOnly(false),false);
const v1={v:1,periods:[{s:d,e:d2}],days:{[d]:{moods:['hap'],flow:2}}};
const migrated=m.prepareBackup(v1,db);
assert.equal(migrated.db.days[d].mood[0],'happy');
assert.equal(migrated.db.days[d].flow,'medium');
l.set(m.KEY,'{damaged');
const damaged=start();
damaged.load();
assert.ok(!damaged.save(damaged.blank()));
assert.equal(l.get(m.KEY),'{damaged');
console.log('月汐日期、照片、容量失敗回復、隱私、舊版備份及跨分頁寫入通過');

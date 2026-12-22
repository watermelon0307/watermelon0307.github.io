// The browser helper is pure apart from timestamps and IDs for explicit copies.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const window = {};
vm.runInNewContext(await readFile(new URL('../../os/notes-merge.js',import.meta.url),'utf8'), { window, crypto });
const { merge, valid } = window.WarmthNoteMerge;
const note = id => ({ id, title: id, order: 7, blocks: [{ t: 'p', v: '範例' }], tags: ['讀書會'] });
const first = { v: 2, pass: 'local', notes: [note('a'), note('b')], folders: [], extra: { theme: 'old' } };
const copy = x => JSON.parse(JSON.stringify(x));
const ok = (...args) => {
  const snapshot = JSON.stringify(args);
  const result = merge(...args);
  assert.equal(JSON.stringify(args),snapshot,'inputs are immutable');
  assert.equal(result.issue,undefined);
  assert.ok(valid(result.db));
  return result;
};
for (const bad of [null,{}, {...first, v:3}, {...first, notes:[null]}, {...first,notes:[note('a'),note('a')]},
    {...first,notes:[{id:'a',blocks:[null]}]}, {...first,notes:[note('')]}, {...first,vers:{a:'?'}},
    {...first,notes:[{id:'b'}]}, {...first,folders:'bad'}]) {
  assert.equal(valid(bad),false);
  assert.equal(merge(first,first,bad).issue,'format');
}
assert.deepEqual(copy(ok(first,first,first).db),first);
const local=copy(first), disk=copy(first);
local.notes[0].title='本頁修改';
local.notes[0].order=-5;
local.vers={a:[{at:1}]};
disk.notes[1].title='另一頁修改';
disk.vers={b:[{at:2}]};
disk.extra.theme='new';
disk.notes.unshift(note('added'));
const joined=copy(ok(first,local,disk).db);
assert.deepEqual(joined.notes,[disk.notes[0],local.notes[0],disk.notes[2]]);
assert.deepEqual(joined.vers,{...local.vers,...disk.vers});
assert.equal(joined.extra.theme,'new');
const stale=copy(disk);
stale.notes[1].title='另一頁也修改';
stale.vers.a=[{at:3}];
Object.assign(local.notes[0], {share:{abc:true},sugs:[{}],cmts:[{}],remind:80,pin:true});
assert.equal(merge(first,local,stale).issue,'both');
const result=ok(first,local,stale,true);
const saved=copy(result.db), clone=saved.notes.shift();
assert.equal(result.copies.get('a'),clone.id);
assert.match(clone.id,/^n/);
assert.ok(!stale.notes.some(n=>n.id===clone.id));
assert.equal(clone.title,'本頁修改（本機副本）');
assert.deepEqual(clone.blocks,local.notes[0].blocks);
assert.deepEqual([clone.share,clone.cmts,clone.sugs,clone.remind,clone.pin],[{},[],[],0,false]);
assert.deepEqual(saved,stale);
for (const change of [
  (b,l,r)=>{r.notes[1].lock=true;},
  (b,l,r)=>{l.notes[0].lock=true;},
  (b,l,r)=>{b.notes[0].lock=true;},
  (b,l,r)=>{l.notes[0].del=1;},
  (b,l,r)=>{r.notes.splice(1,1);},
  (b,l,r)=>{delete r.pass;},
  (b,l,r)=>{l.notes.unshift({...note('added'),title:'colliding addition'});},
  (b,l,r)=>{l.extra.theme='local';}
]) {
  const [b,l,r]=[first,local,stale].map(copy);
  change(b,l,r);
  for (const keep of [false,true]) assert.equal(merge(b,l,r,keep).issue,'changed');
}
const removed=copy(first);
removed.notes.shift();
const versions=copy(first);
versions.vers={a:[{at:1,s:'old'}]};
const pruned=copy(ok(first,versions,removed).db);
assert.equal(pruned.notes.length,1);
assert.ok(!pruned.vers?.a,'a removed note must not regain its snapshots');
console.log('Notes merge, disjoint updates, version history, explicit copy, changed access, deletion and invalid formats passed.');
const {prune,unusedImages}=window.WarmthNoteMerge;
const image=key=>({t:'img',src:'img:'+key});
const savedBlocks=(...keys)=>JSON.stringify({blocks:keys.map(image)});
const snapshot=(...keys)=>({s:savedBlocks(...keys)});
const active={...note('kept'),blocks:[image('share')]};
const doomed={...note('removed'),del:42,blocks:['share','template','history','later','just','trash','undo'].map(image)};
const refs={v:2,notes:[active,doomed,{...note('pending'),del:44,lock:true,blocks:[image('trash')]}],
  tpls:[{id:'sample',blocks:[image('template')]}],vers:{kept:[snapshot('history')],removed:[snapshot('old','just')]}};
const stacks={kept:{p:[savedBlocks('undo')],f:[]},removed:{p:[],f:[savedBlocks('redo')]}};
const old=copy(refs);
const staged=prune(refs,n=>n.id!=='pending',stacks);
const candidates=staged.keys;
assert.deepEqual(refs,old);
assert.ok(staged.complete);
assert.deepEqual(copy(staged.db.notes).map(n=>n.id),['kept','pending']);
assert.deepEqual(copy(staged.db.vers),{kept:refs.vers.kept});
assert.deepEqual(copy(staged.db.purgedIds),['removed']);
const atCapacity=prune({...refs,purgedIds:Array.from({length:2048},(_,i)=>'old'+i)},n=>n.id==='removed').db;
assert.equal(atCapacity.purgedIds.length,2048);
assert.equal(atCapacity.purgedIds[0],'old1');
assert.equal(atCapacity.purgedIds.at(-1),'removed');
assert.equal(window.WarmthNoteMerge.valid({...refs,purgedIds:['wrong format']}),false);
assert.deepEqual([...unusedImages(staged.db,candidates,stacks)].sort(),['just','later','old','redo']);
assert.equal(prune(staged.db,n=>n.id==='kept',null).db,staged.db);
const recent=copy(staged.db);
recent.notes.push({...note('new'),blocks:[image('later')]});
assert.deepEqual([...unusedImages(recent,candidates,stacks)].sort(),['just','old','redo']);
recent.vers.kept[0].s='{';
assert.equal(unusedImages(recent,candidates,null),null,'uncertain references must be retained');
const bad=copy(refs);
bad.vers.removed[0].s=JSON.stringify({blocks:[image('old.key')]});
assert.equal(prune(bad,n=>n.id==='removed',null).complete,false);
assert.deepEqual([...unusedImages(refs,new Set(['bad/key','../x','', 'x'.repeat(500)]))],[]);
console.log('Permanent deletion stages changes without mutating the book and preserves referenced images.');
const protectedTemplate={id:'p',blocks:[image('private'),image('shared')]};
const collection={...first,tpls:[{id:'u',blocks:[image('shared')]}],privateTpls:[protectedTemplate]};
const free=window.WarmthNoteMerge.pruneTemplate(collection,protectedTemplate,'privateTpls');
assert.ok(free.complete);
assert.deepEqual([...free.keys],['private','shared']);
assert.deepEqual([...unusedImages(free.db,free.keys)],['private']);
assert.deepEqual([...unusedImages(collection,free.keys)],[]);
assert.equal(free.db.privateTpls.length,0);
assert.equal(collection.privateTpls.length,1);
assert.equal(valid({...first,privateTpls:'unknown'}),false);
console.log('Template removal preserves in-use images in both template collections.');

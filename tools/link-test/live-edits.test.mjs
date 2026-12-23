import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../../os/link.js',import.meta.url),'utf8');
const body=source.split('// BEGIN Link revision reader')[1].split('// END Link revision reader')[0];
const {changePages,readChanges,applyChanges,sameRoomLabels}=runInNewContext(body+
  '\n;({changePages,readChanges,applyChanges,sameRoomLabels})',{},{timeout:1500});
const message=(id,patch={})=>({id,body:'舊稿',reactions:[],...patch});
const edited=(id,patch={})=>({[id]:{edited:'edit A',body:'新稿',reactions:[],...patch}});

test('a fixed newest-first snapshot never skips an ID when a page arrives or an older page is prepended',async()=>{
  const rows=Array.from({length:501},(_,i)=>message(i+1));
  rows[50].recalled=true;
  const pages=changePages(rows);
  rows.unshift(message(-1));rows.push(message(800));
  const seen=new Set(),order=[];
  let busy=0,max=0,applied=0;
  await readChanges(pages,async(name,{p_ids:ids})=>{
    assert.equal(name,'changes');assert(ids.length<=100);
    order.push(ids.at(-1));
    for(const id of ids){
      assert(!seen.has(id));assert(id>=1&&id<=501&&id!==51);
      seen.add(id);
    }
    max=Math.max(max,++busy);
    await new Promise(done=>setImmediate(done));busy--;
    return Object.fromEntries(ids.map(id=>[id,{reactions:[]}]));
  },()=>true,(page,data)=>{
    assert(!applyChanges(page,data,{}));
    applied+=page.length;
  });
  assert.equal(seen.size,500);assert.equal(applied,500);
  assert.deepEqual(order,[501,401,301,201,101,1]);
  assert.equal(max,2);
});

test('a revision retired during a read cannot update the screen or issue a third query',async()=>{
  const pages=changePages(Array.from({length:301},(_,i)=>message(i+1)));
  let current=true,reads=0;
  await readChanges(pages,async()=>{
    reads++;
    await new Promise(done=>setImmediate(done));
    current=false;
    return {};
  },()=>current,()=>assert.fail('must not apply'));
  assert.equal(reads,2);
  await assert.rejects(readChanges(pages,async()=>null,()=>true,()=>assert.fail('malformed data')),/無法核對/);
  await assert.rejects(readChanges(pages,async()=>[],()=>true,()=>assert.fail('malformed data')),/無法核對/);
});

test('preserve an acknowledged local change, redact invisible rows and discard only affected message nodes',()=>{
  const a=message(1),b=message(2),c=message(3),d=message(4),e=message(5);
  const nodes={m1:{},m2:{},m3:{},m4:{},m5:{}};
  const [page]=changePages([a,b,c,d,e]);
  b.edited='local';b.body='剛在這個分頁修改';
  c.reactions=[{emoji:'⭐',n:1,mine:true}];
  const row={...edited(1),...edited(2),3:{reactions:[]},4:{reactions:[]}};
  assert(applyChanges(page,row,nodes));
  assert.equal(a.body,'新稿');assert.equal(b.body,'剛在這個分頁修改');
  assert.equal(c.reactions[0].emoji,'⭐');assert.equal(d.body,'舊稿');
  assert.equal(e.recalled,true);assert.equal(e.body,'');assert.equal(e.reactions.length,0);
  assert.deepEqual(Object.keys(nodes),['m2','m3','m4']);
  assert(!applyChanges(page,{...row,...edited(5)},nodes));
  assert.equal(e.body,'');
});

test('reaction ownership, emoji and count each invalidate the row, equal content keeps the same DOM reference',()=>{
  const r={emoji:'👍',n:1,mine:false};
  for(const patch of [{emoji:'⭐'},{n:2},{mine:true},null]){
    const m=message(1,{reactions:[r]}),nodes={m1:{}},old=nodes.m1;
    const [page]=changePages([m]);
    assert(!applyChanges(page,{1:{reactions:[{...r}]}},nodes));
    assert.equal(nodes.m1,old);
    assert(applyChanges(page,{1:{reactions:patch?[{...r,...patch}]:[]}},nodes));
    assert(!nodes.m1);
  }
});

test('a changed speaker or invitation invalidates cached labels, a room revision by itself does not',()=>{
  const m={id:'1',joined_at:'a',me:false,owner:true,nickname:'小文',remark:'阿文',avatar:'a',blocked:false};
  const g={owner:'1',key:'g',name:'小澄',avatar:'a'};
  const data={kind:'group',rev:7,members:[m,{...m,id:'2'}],guests:[g]};
  const next={...structuredClone(data),rev:8};
  assert(sameRoomLabels(data,next));assert(!sameRoomLabels(null,data));
  for(const k of Object.keys(m)) {
    const other=structuredClone(next);other.members[0][k]='different';
    assert(!sameRoomLabels(data,other),k);
  }
  for(const k of Object.keys(g)){
    const other=structuredClone(next);other.guests[0][k]='different';
    assert(!sameRoomLabels(data,other),k);
  }
  for(const patch of [{kind:'direct'},{members:[]},{members:[...data.members].reverse()},{guests:[]}]){
    assert(!sameRoomLabels(data,{...next,...patch}));
  }
});

test('a revision retires only a newly edited or withdrawn invitation',()=>{
  const rows=[1,2,3,4].map(id=>message(id)),[page]=changePages(rows)
  const retired=[]
  rows[3].edited='local edit'
  const changes={...edited(1),3:{reactions:[{emoji:'📚',n:1}]},...edited(4)}
  assert(applyChanges(page,changes,{},id=>retired.push(id)))
  assert.deepEqual(retired.sort(),[1,2])
  assert.equal(rows[3].edited,'local edit')
  assert(!applyChanges(page,changes,{},id=>retired.push(id)))
  assert.deepEqual(retired,[1,2])
})

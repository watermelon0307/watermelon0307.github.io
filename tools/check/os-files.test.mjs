import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import '../../yw-files.js';

function fixture(t) {
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  const db={
    get:(q,...args)=>raw.prepare(q).get(...args),all:(q,...args)=>raw.prepare(q).all(...args),
    run:(q,...args)=>raw.prepare(q).run(...args),
    tx(fn){raw.exec('BEGIN');try{const result=fn();raw.exec('COMMIT');return result;}catch(e){raw.exec('ROLLBACK');throw e;}}
  };
  const state={now:1,current:true,signals:[]};
  const host={db,now:()=>state.now++,current:()=>state.current,changed:({id,rev},op)=>state.signals.push({id,rev,op})};
  const files=YWFiles.open(host);
  const add=(title,kind='text',parent='',text='')=>files.write({op:'create',id:randomUUID(),title,kind,parent,text});
  const edit=(op,{id,rev},payload)=>files.write({op,id,rev,...payload});
  return {...files,state,add,edit,reopen:()=>YWFiles.open(host)};
}
test('virtual document revisions and account isolation',t=>{
  const f=fixture(t);
  const a=f.add('讀書計畫','text','','一');
  const b=f.edit('edit',a,{text:'二'});
  assert.throws(()=>f.edit('edit',a,{text:'三'}),/file_changed/);
  const d=f.reopen().read(a.id);
  assert.equal(d.body,'二');assert.equal(d.history.length,1);
  assert.equal(f.read(a.id,1).body,'一');
  f.edit('revert',b,{at:1});
  assert.equal(f.read(a.id).body,'一');
  assert.equal(f.read(a.id,b.rev).body,'二');
  f.state.current=false;
  for(const action of [()=>f.read(a.id),()=>f.listing(),()=>f.add('題目'),()=>f.visible(a.id)])
    assert.throws(action,/profile_changed/);
});
test('tree visibility, trash restoration, guarded purge and cycles',t=>{
  const f=fixture(t);
  const a=f.add('文件','folder'),b=f.add('旅行','folder',a.id);
  const c=f.add('北方之旅','table',b.id,'資料');
  assert.ok(f.visible(c.id,'table.saved'));
  assert.throws(()=>f.edit('edit',c,{text:'other'}),/read_only/);
  assert.throws(()=>f.edit('move',a,{parent:b.id}),/invalid_folder/);
  const trash=f.edit('trash',a);
  assert.equal(f.listing({q:'北'}).total,0);
  assert.equal(f.listing({trash:true}).total,1);
  assert.ok(!f.visible(c.id));
  assert.throws(()=>f.read(c.id),/missing_file/);
  assert.throws(()=>f.edit('move',b,{parent:''}),/missing_file/);
  assert.throws(()=>f.edit('purge',trash,{confirm:'文件'}),/not_empty/);
  f.add('文件','folder');
  assert.throws(()=>f.edit('restore',trash),/name_conflict/);
  f.edit('restore',trash,{title:'文件 2'});
  assert.equal(f.listing({q:'北'}).total,1);
  assert.equal(f.listing({parent:b.id}).dir.length,2);
  const gone=f.edit('trash',c);
  assert.throws(()=>f.edit('purge',gone,{confirm:'other'}),/confirm_required/);
  f.edit('purge',gone,{confirm:gone.title});
  assert.equal(f.listing({trash:true}).total,0);
  assert.throws(()=>f.read(c.id),/missing_file/);
});
test('name normalization, retries, pagination, quota and depth limits',t=>{
  const f=fixture(t);
  const input={op:'create',kind:'text',title:'File',text:'備忘',id:randomUUID()};
  f.write(input);assert.ok(f.write(input).duplicate);
  assert.equal(f.state.signals.length,1);
  assert.throws(()=>f.add('ＦＩＬＥ'),/name_conflict/);
  for (const s of ['  ','..','a/b','a\\b','a\nb','a\u202eb']) assert.throws(()=>f.add(s),/bad_filename/);
  assert.throws(()=>f.add('too much','text','','很'.repeat(50000)),/too_large/);
  for(let i=0;i<56;i++) f.add('item '+i);
  const one=f.listing(),two=f.listing({cursor:one.next});
  assert.equal(one.items.length,50);assert.equal(two.items.length,7);
  assert.ok(!JSON.stringify(one).includes('備忘'));
  let parent='';
  for(let i=0;i<12;i++)parent=f.add('aa','folder',parent).id;
  assert.throws(()=>f.add('a','folder',parent),/folder_depth/);
  const top=f.add('outer','folder');
  f.add('inner','folder',top.id);
  assert.throws(()=>f.edit('move',top,{parent}),/folder_depth/);
});

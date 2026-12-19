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

test('Agent sees only visible TABLE archives, never the surrounding file system or a stale selection',t=>{
  const f=fixture(t);
  const privateDoc=f.add('私人筆記','text','','PRIVATE BODY');
  const dir=f.add('PRIVATE FOLDER','folder');
  const save=f.add('海邊 Ｒ','table',dir.id,'選擇的文字');
  const another=f.add('站台','table','','空白列車');
  const ref=({id,rev})=>({id,rev});
  const picker=f.tableCatalog();
  assert.equal(picker.items.length,2);
  assert.deepEqual(Object.keys(picker.items[0]).sort(),['id','rev','size','title','updated']);
  assert.doesNotMatch(JSON.stringify(picker),/PRIVATE|私人筆記|選擇的文字|空白列車/);
  assert.equal(f.tableCatalog('r').items[0].id,save.id);
  assert.deepEqual(f.tableArchive([ref(save),ref(another)]).items.map(d=>d.body),['選擇的文字','空白列車']);
  for (const refs of [[],[ref(privateDoc)],[ref(save),ref(privateDoc)],[ref(dir)],[ref(save),ref(save)],[null],[{id:save.id,rev:'1'}],Array(5).fill(save)])
    assert.throws(()=>f.tableArchive(refs));
  const trash=f.edit('trash',dir);
  assert.equal(f.tableCatalog().items.length,1);
  assert.throws(()=>f.tableArchive([ref(another),ref(save)]),/missing_file/);
  f.edit('restore',trash);
  assert.equal(f.reopen().tableCatalog().items.length,2);
  const renamed=f.edit('rename',save,{title:'新標記'});
  assert.throws(()=>f.tableArchive([ref(save)]),/file_changed/);
  assert.equal(f.tableArchive([ref(renamed)]).items[0].body,'選擇的文字');
  for(let i=0;i<30;i++) f.add('片段'+i,'table','','開場');
  assert.equal(f.tableCatalog().next,30);
  assert.equal(f.tableCatalog('',30).items.length,2);
  assert.throws(()=>f.tableCatalog('',-1));
  f.state.current=false;
  assert.throws(()=>f.tableArchive([ref(renamed)]),/profile_changed/);
  assert.throws(()=>f.tableCatalog(),/profile_changed/);
});

test('writing picker spans visible folders and excludes directories, archives and hidden ancestors',t=>{
  const f=fixture(t);
  const vault=f.add('文庫','folder');
  const inner=f.add('稿件','folder',vault.id);
  const text=f.add('航海','text',inner.id,'PRIVATE_TEXT');
  const log=f.add('航海日誌','table','','PRIVATE_LOG');
  const stage=f.commitScript({id:randomUUID(),title:'月光',rev:0,text:'PRIVATE_STAGE'},()=>{});
  let picker=f.listing({writing:true});
  assert.deepEqual(picker.items.map(r=>r.id),[stage.id,text.id]);
  assert.doesNotMatch(JSON.stringify(picker),/PRIVATE|日誌/);
  assert.equal(f.listing({writing:true,q:'航海'}).total,1);
  const hidden=f.edit('trash',vault);
  assert.equal(f.listing({writing:true}).total,1);
  assert.throws(()=>f.read(text.id),/missing_file/);
  f.edit('restore',hidden);
  assert.equal(f.listing({writing:true}).total,2);
  assert.ok(!f.listing({writing:true}).items.find(x=>x.id===log.id));
  const other=Array.from({length:62},(_,i)=>f.add('稿件 '+i,'text',inner.id));
  picker=f.listing({writing:true});
  const page=f.listing({writing:true,cursor:picker.next});
  assert.equal(page.next,null);
  assert.equal(new Set([...picker.items,...page.items].map(x=>x.id)).size,other.length+2);
});

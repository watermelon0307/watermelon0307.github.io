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
test('folder grants resolve from the live tree and never leak a parent',t=>{
  const f=fixture(t);
  const top=f.add('私人','folder'),job=f.add('旅行計畫','folder',top.id),deep=f.add('東京','folder',job.id);
  const note=f.add('行程.md','text',deep.id,'第一天'),secret=f.add('日記.txt','text',top.id,'不能看');
  assert.deepEqual(f.agentList('c1'),{items:[],total:0});
  f.share({id:job.id,actor:'c1',mode:'r'});
  const seen=f.agentList('c1');
  assert.deepEqual(seen.items.map(i=>i.path).sort(),['旅行計畫','旅行計畫/東京','旅行計畫/東京/行程.md']);
  assert.ok(!JSON.stringify(seen).includes('私人'));
  assert.equal(f.agentRead('c1','旅行計畫/東京/行程.md').body,'第一天');
  for(const at of ['私人/日記.txt','日記.txt',secret.id,'旅行計畫/../私人/日記.txt',''])
    assert.throws(()=>f.agentRead('c1',at),/missing_file/);
  assert.equal(f.agentList('c2').total,0);
  const go=body=>f.agentWrite('c1',{confirmed:true,id:randomUUID(),...body});
  assert.throws(()=>go({op:'edit',path:'旅行計畫/東京/行程.md',rev:1,text:'x'}),/read_only/);
  assert.throws(()=>go({op:'create',path:'旅行計畫/新.md',text:'x'}),/read_only/);
  f.share({id:job.id,actor:'c1',mode:'w'});
  assert.throws(()=>f.agentWrite('c1',{op:'edit',path:'旅行計畫/東京/行程.md',rev:1,text:'x'}),/confirm_required/);
  const next=go({op:'edit',path:'旅行計畫/東京/行程.md',rev:1,text:'第二天'});
  assert.equal(next.rev,2);
  assert.throws(()=>go({op:'edit',path:'旅行計畫/東京/行程.md',rev:1,text:'x'}),/file_changed/);
  assert.equal(f.read(note.id).edits[2],'c1');
  f.write({op:'revert',id:note.id,rev:2,at:1});
  assert.equal(f.read(note.id).body,'第一天');
  assert.throws(()=>go({op:'create',path:'逃出.md',text:'x'}),/missing_file/);
  assert.throws(()=>go({op:'trash',path:'旅行計畫/東京/行程.md'}),/invalid_file/);
  go({op:'mkdir',path:'旅行計畫/大阪'});
  // An exception inside a shared parent, then a move out of it.
  f.share({id:deep.id,actor:'c1',mode:''});
  assert.ok(!f.agentList('c1').items.some(i=>i.path.includes('東京')));
  f.share({id:deep.id,actor:'c1',mode:'w'});
  assert.equal(f.sharing(deep.id).grants[0].from,'旅行計畫');
  f.write({op:'move',id:deep.id,rev:deep.rev,parent:''});
  assert.throws(()=>f.agentRead('c1','東京/行程.md'),/missing_file/);
  assert.deepEqual(f.agentList('c1').items.map(i=>i.path).sort(),['旅行計畫','旅行計畫/大阪']);
  f.write({op:'trash',id:top.id,rev:top.rev});
  assert.equal(f.agentList('c1').total,0);
  assert.throws(()=>f.share({id:job.id,actor:'c1',mode:'r'}),/missing_file/);
});
test('same-title projects stay distinct and purge drops the grant',t=>{
  const f=fixture(t),a=f.add('甲','folder'),b=f.add('乙','folder');
  const x=f.add('專案','folder',a.id),y=f.add('專案','folder',b.id);
  for(const d of [x,y])f.share({id:d.id,actor:'c1',mode:'w'});
  assert.deepEqual(f.agentList('c1').items.map(i=>i.path).sort(),['專案','專案 (2)']);
  assert.equal(f.listing({parent:a.id}).shares[x.id],1);
  // Counts are what each character can really reach, not rows on the folder.
  const sub=f.add('子','folder',x.id);
  f.share({id:sub.id,actor:'c2',mode:'r'});
  assert.equal(f.listing({parent:x.id}).shares[sub.id],2);
  assert.equal(f.listing({parent:sub.id}).inherited,false);
  f.share({id:sub.id,actor:'c2',mode:''});f.share({id:sub.id,actor:'c1',mode:''});
  assert.equal(f.listing({parent:sub.id}).shares[sub.id],undefined);
  f.share({id:sub.id,actor:'c1',mode:'w'});
  assert.deepEqual([f.listing({parent:sub.id}).inherited,f.listing({folders:true}).shares[sub.id]],[true,1]);
  f.write({op:'purge',id:sub.id,rev:f.write({op:'trash',id:sub.id,rev:sub.rev}).rev,confirm:'子'});
  const gone=f.write({op:'trash',id:x.id,rev:x.rev});
  f.write({op:'purge',id:x.id,rev:gone.rev,confirm:'專案'});
  assert.equal(f.agentList('c1').total,1);
  f.forget('c1');assert.equal(f.agentList('c1').total,0);
});
test('binary receipts keep versions, budgets and generated documents',t=>{
  const f=fixture(t),asset=(n,bytes=100,src)=>({url:'/uploads/wf_abcdef'+n+'.docx',bytes,ext:'docx',mime:'application/msword',...(src?{src}:{})});
  const id=randomUUID();
  const a=f.commitFile({id,title:'報告.docx',asset:asset(1)});
  assert.equal(a.kind,'file');
  const b=f.commitFile({id,title:'報告.docx',rev:1,asset:asset(2)});
  assert.equal(JSON.parse(f.read(id,1).body).url,'/uploads/wf_abcdef1.docx');
  assert.equal(f.listing().assets,200);
  f.write({op:'revert',id,rev:b.rev,at:1});
  assert.equal(JSON.parse(f.read(id).body).url,'/uploads/wf_abcdef1.docx');
  assert.throws(()=>f.commitFile({id:randomUUID(),title:'x',asset:{...asset(3),url:'/uploads/../a.docx'}}),/invalid_file/);
  assert.throws(()=>f.commitFile({id:randomUUID(),title:'x',asset:asset(3,9e6)}),/too_large/);
  assert.throws(()=>f.agentAsset('c1',{path:'信.docx',id:randomUUID(),asset:asset(4)}),/confirm_required/);
  const made=()=>f.agentAsset('c1',{confirmed:true,path:'信.docx',id:randomUUID(),asset:asset(4,100,'# 信')});
  assert.equal(made().path,'TA 做的文件/信.docx');
  assert.equal(made().title,'信 (2).docx');
  assert.equal(f.agentList('c1').total,0);
  const dir=f.listing().items.find(i=>i.title==='TA 做的文件');
  f.share({id:dir.id,actor:'c1',mode:'w'});
  assert.equal(f.agentAsset('c1',{confirmed:true,path:'TA 做的文件/信.docx',rev:1,id:randomUUID(),asset:asset(5,100,'# 改')}).rev,2);
});

test('permission edits compare folder lineage and the selected grant inside the write',t=>{
  const f=fixture(t);
  const root=f.add('資料','folder'),folder=f.add('清單','folder',root.id);
  const pick=(actor)=>{
    const {tree,grants}=f.sharing(folder.id);
    return {tree,stamp:grants.find(g=>g.actor===actor)?.stamp||''};
  };
  const set=(actor,mode,expected)=>f.share({id:folder.id,actor,mode,expected});
  const a0=pick('a'), b0=pick('b');
  set('a','w',a0);
  set('b','r',b0); // A different actor may change without blocking B.
  const a1=pick('a');
  set('a','',a1);
  const changed=f.state.signals.length;
  assert.throws(()=>set('a','w',a1),/file_changed/);
  assert.equal(f.state.signals.length,changed);
  assert.equal(f.agentList('a').total,0);
  f.share({id:root.id,actor:'a',mode:'r'});
  assert.throws(()=>set('a','w',a0),/file_changed/);
  set('a','',pick('a'));
  const excluded=pick('a');
  f.share({id:root.id,actor:'a',mode:'w'});
  assert.throws(()=>set('a','w',excluded),/file_changed/);
  assert.equal(f.agentList('a').total,1);
  const before=pick('b');
  f.edit('rename',root,{title:'資料夾已更名'});
  assert.throws(()=>set('b','w',before),/file_changed/);
  const after=pick('b');
  const other=f.add('別處','folder');
  f.edit('move',folder,{parent:other.id});
  assert.throws(()=>set('b','w',after),/file_changed/);
  assert.equal(f.reopen().sharing(folder.id).grants.find(g=>g.actor==='b').mode,'r');
});

test('workspace review follows the selected file, directory and revision',t=>{
  const f=fixture(t),dir=f.add('共享','folder'),file=f.add('筆記.md','text',dir.id,'原文');
  const actor='test-role',grant=(row,mode)=>f.share({id:row.id,actor,mode});
  grant(dir,'w');
  const path='共享/筆記.md';
  const edit={op:'edit',id:file.id,rev:file.rev,path};
  const read={...edit,op:'read'},place={op:'place',...f.agentPlace(actor,'共享/新檔.md')};
  const list={op:'list',path:'',...f.agentList(actor)};
  assert.equal(f.agentCheck(actor,[edit,place]),true);
  assert.equal(f.agentCheck(actor,[list,read]),true);
  assert.equal(f.agentCheck(actor,[list,read,place]),false);
  const write=ref=>f.agentWrite(actor,{id:randomUUID(),op:ref.op==='edit'?'edit':'create',
    path:ref.path,rev:ref.op==='edit'?ref.rev:undefined,confirmed:true,text:'更新',workspace:{refs:[ref]}});
  grant(dir,'r');
  assert.equal(f.agentCheck(actor,[read]),true);
  for(const ref of [edit,place,list])assert.equal(f.agentCheck(actor,[ref]),false);
  assert.throws(()=>write(edit),/file_changed/);
  grant(dir,'w');
  f.edit('rename',file,{title:'舊筆記.md'});
  const newer=f.add('筆記.md','text',dir.id,'不應被改寫');
  assert.equal(newer.rev,edit.rev);
  assert.equal(f.agentCheck(actor,[read]),false);
  assert.throws(()=>write(edit),/file_changed/);
  assert.equal(f.read(newer.id).body,'不應被改寫');
  f.edit('rename',dir,{title:'原來分享的資料夾'});
  const other=f.add('共享','folder');
  grant(other,'w');
  assert.equal(f.agentPlace(actor,place.path).rev,place.rev);
  assert.throws(()=>write(place),/file_changed/);
  assert.equal(f.agentCheck(actor,[list]),false);
  const saved=write({op:'place',...f.agentPlace(actor,place.path)});
  assert.equal(f.read(saved.id).parent,other.id);
  assert.equal(f.read(saved.id).body,'更新');
  assert.throws(()=>f.agentWrite(actor,{op:'edit',path:42,confirmed:true,workspace:{refs:[]}}),/file_changed/);
});
test('a private document cannot silently land in a shared inbox',t=>{
  const f=fixture(t),inbox=f.agentInbox();
  const asset={url:'/uploads/wf_abcdef6.docx',bytes:100,ext:'docx',mime:'application/msword',src:'私人稿'};
  const save=(target,path='信.docx')=>f.agentAsset('role-A',{confirmed:true,path,asset,
    id:randomUUID(),workspace:{refs:[],inbox:target}});
  const first=save(inbox);
  assert.equal(first.path,'TA 做的文件/信.docx');
  const seen=f.agentInbox();
  assert.ok(seen.id);
  assert.throws(()=>save(inbox),/file_changed/);
  f.share({id:seen.id,actor:'role-B',mode:'r'});
  assert.throws(()=>save(seen),/file_changed/);
  const next=f.agentInbox();
  assert.equal(next.title,'TA 做的文件 (2)');
  const second=save(next);
  assert.equal(second.path,'TA 做的文件 (2)/信.docx');
  assert.ok(!f.agentList('role-B').items.some(item=>item.id===second.id));
  assert.equal(f.agentList('role-A').total,0);
  assert.equal(save(f.agentInbox()).path,'TA 做的文件 (2)/信 (2).docx');
  assert.throws(()=>save(f.agentInbox(),'TA 做的文件/信.docx'),/file_changed/);
});

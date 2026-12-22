import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID as uuid,createHash} from 'node:crypto';
import '../../yw-files.js';
import {open} from '../../os/knowledge/core.mjs';
import {limits,validate,unpack,empty,change,without,move,spare} from '../../os/knowledge/document.mjs';
import {rank,query,references} from '../../os/knowledge/search.mjs';
const card=(data={})=>({id:uuid(),kind:'card',title:'研究問題',text:'木屋的花架做完了。',slot:49,color:1,phase:0,tags:['裝修'],...data});
const subject=(item,slot=49)=>({id:uuid(),kind:item.kind,ref:item.ref,digest:item.digest,slot,color:2,phase:1,tags:[]});
const hash=s=>createHash('sha256').update(s).digest('hex');
function fixture(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const state={now:20000,live:true,write:true,notes:{v:2,notes:[]},destination:'provider-1',calls:[],changes:[]};
  const input={
    db:{
      get:(q,...p)=>db.prepare(q).get(...p),all:(q,...p)=>db.prepare(q).all(...p),run:(q,...p)=>db.prepare(q).run(...p),
      tx(fn){db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
    },
    changed:(r,k)=>state.changes.push([r.id,k]),now:()=>state.now,current:()=>state.live
  };
  const files=YWFiles.open(input);
  const host={files,hash,current:input.current,clock:input.now,writable:()=>state.write,uuid,
    memos:()=>state.broken?'bad':state.notes===null?null:JSON.stringify(state.notes),
    route:()=>state.destination?{mode:'own',key:hash(state.destination),model:'test-model',provider:'test-provider'}:null,
    generate:async(data,r,signal)=>{
      state.calls.push([data,r.key,signal]);
      if(state.hold)await state.hold(signal);
      return 'TEST ONLY [1][99]';
    }
  };
  const {request}=open(host);
  const add=(title,text,kind='text',parent='')=>files.write({id:uuid(),op:'create',title,text,kind,parent});
  const edit=(file,op,data={})=>files.write({id:file.id,rev:file.rev,op,...data});
  const save=(doc,meta={})=>request({op:'save',title:meta.title||'海邊的觀察',id:meta.id||uuid(),rev:meta.rev||0,doc});
  const view=id=>request({op:'view',id});
  const inspect=(ref,kind='file')=>request({op:'inspect',kind,ref});
  const search=(p,text,signal)=>request({op:'search',id:p.id,rev:p.rev,text},signal);
  const permit=(p,text,items)=>request({op:'review',id:p.id,rev:p.rev,text,items:items.map(({id,key})=>({id,key})),lang:'zh-Hant'});
  const ask=({ticket,proof},signal)=>request({op:'ask',ticket,proof,confirm:true},signal);
  return {db,state,files,host,request,add,edit,save,view,inspect,search,permit,ask};
}
test('bounded schema, swap, tags, graph relationships, orphan cleanup and future formats',()=>{
  const a=card(),b=card({slot:50});
  const p={v:1,cards:[a,b],links:[{from:a.id,to:b.id,label:'參考'}]};
  assert.deepEqual(validate(p),p);
  assert.deepEqual(move(p,a.id,50).cards.map(c=>c.slot),[50,49]);
  assert.deepEqual(without(p,a.id).links,[]);
  assert.equal(change(p,{...a,text:'edited'}).cards[0].text,'edited');
  for(const bad of [
    {...p,v:65},{...p,body:''},{...p,cards:[a,a]}, {...p,links:[p.links[0],p.links[0]]},
    {...p,links:[{...p.links[0],from:b.id}]},{...p,links:[{...p.links[0],to:uuid()}]},
    ...[{title:''},{id:'constructor'},{slot:-1},{color:8},{text:'A'.repeat(5001)},{phase:7},{tags:['K','Ｋ']},
      {tags:['#書房']},{tags:['a','b','c','d','e','f']},{kind:'file',ref:uuid(),digest:hash('')},
      {link:'https://example.invalid'}].map(data=>change(empty(),card(data)))
  ])assert.throws(()=>validate(bad));
  assert.throws(()=>unpack('{broken'),/newer_project/);
  const project=empty();
  for(let i=0;i<limits.cards;i++)project.cards.push(card({slot:spare(project)}));
  assert.equal(validate(project).cards.length,60);
  assert.throws(()=>validate(change(project,card({slot:spare(project)}))),/project_full/);
  assert.throws(()=>validate({...project,cards:project.cards.map(c=>({...c,text:'界'.repeat(1500)}))}),/project_full/);
});
test('typed books reuse document revisions, CAS, receipt replay, visibility, rollback and account scope',t=>{
  const f=fixture(t);
  const a=card(),id=uuid(),one=change(empty(),a);
  const first=f.save(one,{id});
  assert.equal(f.save(one,{id}).rev,1);
  assert.equal(f.files.read(id).kind,'knowledge');
  assert.equal(f.state.changes.length,1);
  assert.throws(()=>f.edit(first,'edit',{text:'none'}),/read_only/);
  assert.throws(()=>f.add('forged','{}','knowledge'));
  assert.throws(()=>f.save(empty()),/name_conflict/);
  const two=change(one,{...a,phase:1});
  const rev=f.save(two,first);
  assert.equal(rev.rev,2);assert.equal(f.save(two,first).rev,2);
  assert.equal(unpack(f.files.read(id,1).body).cards[0].phase,0);
  assert.throws(()=>f.save(empty(),first),/file_changed/);
  assert.deepEqual(f.files.tableCatalog().items,[]);
  assert.deepEqual(f.files.catalog('text').items,[]);
  assert.equal(f.request({op:'list'}).items[0].id,id);
  assert.throws(()=>f.files.tableArchive([{id,rev:2}]));
  f.state.write=false;
  assert.throws(()=>f.save(empty(),rev),/not_writable/);
  f.state.write=true;
  f.db.exec("CREATE TRIGGER simulate_capacity BEFORE UPDATE ON os_documents BEGIN SELECT RAISE(ABORT,'full'); END");
  assert.throws(()=>f.save(empty(),rev),/full/);
  assert.equal(f.files.read(id).history.length,1);
  f.db.exec('DROP TRIGGER simulate_capacity');
  const folder=f.add('歸檔','','folder');
  f.edit(rev,'move',{parent:folder.id});
  const trash=f.edit(folder,'trash');
  assert.deepEqual(f.request({op:'list'}).items,[]);
  assert.throws(()=>f.view(id),/missing_file/);
  f.edit(trash,'restore');
  assert.equal(open(f.host).request({op:'view',id}).doc.cards[0].phase,1);
  f.state.live=false;
  assert.throws(()=>f.view(id),/profile_changed/);
  assert.throws(()=>f.request({op:'list'}),/profile_changed/);
});
test('linked text and unlocked memos stay references. Removal, lock, revision, archive, parent trash and corrupt settings fail closed',async t=>{
  const f=fixture(t),folder=f.add('甲','','folder'),source=f.add('hidden title','SOURCE_INDIGO','text',folder.id);
  f.state.notes.notes.push({id:'memo7',at:23,title:'memo headline',blocks:[{t:'p',v:'MEMO_INDIGO'},{t:'img',v:'NO_IMAGES'},{t:'voice',v:'NO_AUDIO'},{t:'link',v:'NO_URL'}]});
  f.state.notes.notes.push({id:'memo8',lock:true,title:'private',blocks:[{t:'text',v:'never'}]});
  const memo=f.state.notes.notes[0];
  const internal=f.add('不開放','TABLE','table');
  assert.throws(()=>f.inspect(internal.id),/missing_source/);
  assert.throws(()=>f.inspect(folder.id),/missing_source/);
  assert.throws(()=>f.inspect('memo8','memo'),/missing_source/);
  assert.equal(f.request({op:'sources',kind:'memo'}).items.length,1);
  assert.equal(f.request({op:'sources',kind:'file'}).items.length,1);
  const a=subject(f.inspect(source.id)),b=subject(f.inspect('memo7','memo'),48);
  const p=f.save({v:1,cards:[a,b],links:[]});
  assert.doesNotMatch(f.files.read(p.id).body,/MEMO_|SOURCE_|NO_IMAGES|headline|hidden title/);
  assert.doesNotMatch(JSON.stringify(p.heads),/NO_IMAGES|NO_AUDIO|NO_URL/);
  assert.equal((await f.search(p,'indigo')).items.length,2);
  for(const prop of ['del','lock','arch','smart','hidden','private']){
    memo[prop]=prop==='smart'?'diary':true;
    assert.equal((await f.search(p,'indigo')).items.length,1);
    assert.deepEqual(f.view(p.id).heads[1],{id:b.id,state:'missing'});
    delete memo[prop];
  }
  f.state.broken=true;
  assert.throws(()=>f.inspect('memo7','memo'),/notes_unavailable/);
  assert.equal(f.view(p.id).heads[1].state,'missing');
  f.state.broken=false;
  const gone=f.edit(folder,'trash');
  assert.equal(f.view(p.id).heads[0].state,'missing');
  assert.equal((await f.search(p,'indigo')).items.length,1);
  f.edit(gone,'restore');
  f.edit(source,'edit',{text:'UPDATED'});
  memo.title='RENAMED';
  assert.deepEqual(f.view(p.id).heads.map(h=>h.state),['changed','changed']);
  assert.doesNotMatch(JSON.stringify(f.view(p.id)),/UPDATED|RENAMED/);
  assert.equal((await f.search(p,'updated')).items.length,0);
  assert.throws(()=>f.save(change(empty(),a),{title:'不同專案'}),/source_changed/);
  const copy=f.save(change(p.doc,{...a,digest:f.inspect(source.id).digest}),p);
  assert.equal(copy.heads[0].preview,'UPDATED');
  assert.equal(copy.heads[1].state,'changed');
  assert.equal(f.save(without(copy.doc,b.id),copy).heads.length,1);
  assert.doesNotMatch(f.files.read(p.id,1).body,/MEMO_|SOURCE_|RENAMED/);
});
test('NFKC search, unbroken emoji windows, title and tag ranking, explicit bracket references',()=>{
  for(const text of ['木屋週五幾點開會','図書室','독서회','Book','ｂｏｏｋ','✨']){
    const hay='字'.repeat(339)+'🌿木屋週五開會，図書室，독서회，book✨'+('x'.repeat(600));
    const result=rank({body:hay,tags:[],title:''},query(text));
    assert.ok(result?.snippet.isWellFormed());
  }
  const entry={body:'一段學習紀錄',title:'多肉植物',tags:['盆栽']};
  assert.equal(rank(entry,query('科學報告')),null);
  assert.ok(rank(entry,query('盆栽')).points>0);
  assert.throws(()=>query('\n'),/bad_query/);
  assert.deepEqual(references('xx[1][3][1] [00] [999][2]',2),[1,2]);
});

async function sample(t){
  const f=fixture(t);
  const a=card({title:'private title',text:'木屋集合 10:15 '+('A'.repeat(480))+'NEVER_INCLUDE_END'}),
    memo={id:'m12',title:'memo name',at:10,blocks:[{t:'text',v:'木屋集合帶筆記本'}]};
  f.state.notes.notes=[memo];
  const b=subject(f.inspect(memo.id,'memo'),53);
  const p=f.save({v:1,cards:[a,b,card({slot:39,title:'other',text:'NEVER_INCLUDE_OTHER'})],links:[]});
  const text='木屋集合',items=(await f.search(p,text)).items;
  assert.equal(items.length,2);
  return {...f,p,text,items,memo,a,b,review:(rows=items)=>f.permit(p,text,rows)};
}
test('one-shot, preview-exact, selected-only model requests. No background work or extra fields',async t=>{
  const f=await sample(t);
  const rows=f.items.filter(x=>x.id===f.a.id);
  const approved=f.review(rows);
  assert.equal(f.state.calls.length,0);
  assert.doesNotMatch(JSON.stringify(approved),/provider-1|NEVER_INCLUDE|memo name|帶筆記本/);
  assert.throws(()=>f.review([{...rows[0],key:hash('altered')}]),/source_changed/);
  assert.throws(()=>f.review([...rows,...rows]),/invalid_project/);
  assert.throws(()=>f.permit(f.p,'changed query',rows),/source_changed/);
  await assert.rejects(f.request({op:'ask',...approved,confirm:true}),/approval_required/);
  const answer=await f.ask(approved);
  assert.deepEqual(answer.used,[1]);assert.equal(f.state.calls.length,1);
  const payload=JSON.parse(f.state.calls[0][0].prompt);
  assert.deepEqual(payload,{question:f.text,references:[{number:1,passage:approved.hits[0].snippet}]});
  assert.doesNotMatch(JSON.stringify(payload),/private title|memo name|NEVER_INCLUDE|帶筆記本/);
  await assert.rejects(f.ask(approved),/approval_ended/);
  assert.equal(f.state.calls.length,1);
  const next=f.review();f.request({op:'discard',ticket:next.ticket});
  await assert.rejects(f.ask(next),/approval_ended/);
  assert.equal(f.state.calls.length,1);
});
test('stale document, locked source, new endpoint or profile, lost route, time travel and expired tickets fail before inference',async t=>{
  const f=await sample(t);
  const a=f.review();
  f.state.now+=120000;await assert.rejects(f.ask(a),/approval_ended/);
  const b=f.review();
  f.state.now--;await assert.rejects(f.ask(b),/approval_ended/);
  const c=f.review();
  f.state.destination='another';await assert.rejects(f.ask(c),/model_changed/);
  f.state.destination='';assert.throws(()=>f.review(),/model_off/);
  f.state.destination='new';const d=f.review();f.memo.lock=true;
  await assert.rejects(f.ask(d),/source_changed/);
  f.memo.lock=false;const e=f.review();
  f.state.live=false;assert.throws(()=>f.ask(e),/profile_changed/);
  f.state.live=true;
  f.save(empty(),f.p);
  await assert.rejects(f.ask(e),/file_changed/);
  assert.equal(f.state.calls.length,0);
});
test('a late answer cannot survive withdrawal or generation cancellation; double submits are spent exactly once',async t=>{
  const f=await sample(t);
  let resolve;
  f.state.hold=()=>new Promise(done=>{resolve=done;});
  const first=f.review();
  const reply=f.ask(first);
  await assert.rejects(f.ask(first),/approval_ended/);
  await assert.rejects(f.ask(f.review()),/model_busy/);
  assert.equal(f.state.calls.length,1);
  f.memo.lock=true;resolve();
  await assert.rejects(reply,/source_changed/);
  f.memo.lock=false;
  const second=f.review(),ac=new AbortController();
  const late=f.ask(second,ac.signal);
  ac.abort();
  assert.ok(f.state.calls[1][2].aborted);
  resolve();
  await assert.rejects(late,/stopped/);
  await assert.rejects(f.ask(second),/approval_ended/);
  f.state.hold=()=>{throw Error('PROVIDER_SECRET');};
  await assert.rejects(f.ask(f.review()),e=>e.message==='model_failed');
  assert.equal(f.state.calls.length,3);
  f.state.hold=null;
  for(let i=0;i<9;i++)await f.ask(f.review());
  await assert.rejects(f.ask(f.review()),/model_limit/);
  f.state.now+=600000;await f.ask(f.review());
  assert.equal(f.state.calls.length,13);
});
test('many files, language-aware titles and query and read cancellation remain scoped',async t=>{
  const f=fixture(t),doc=empty(),body='開放日🪴'.repeat(6200);
  for(let i=0;i<40;i++){
    const x=f.add('ＡＢＣ '+i,body);
    doc.cards.push(subject(f.inspect(x.id),i));
  }
  const p=f.save(doc);
  const a=f.request({op:'sources',kind:'file',q:'abc'});
  assert.equal(a.items.length,30);
  assert.equal(f.request({op:'sources',kind:'file',q:'abc',cursor:a.next}).items.length,10);
  assert.equal((await f.search(p,'開放日')).items.length,40);
  const kill=new AbortController();
  f.host.pause=async()=>kill.abort();
  await assert.rejects(f.search(p,'開放日',kill.signal),/stopped/);
  f.host.pause=async()=>{f.state.live=false;};
  await assert.rejects(f.search(p,'開放日'),/profile_changed/);
});

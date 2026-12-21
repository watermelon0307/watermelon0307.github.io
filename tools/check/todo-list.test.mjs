import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import TaskList from '../../yw-todo.js';
const day=864e5;
function fixture(t){
  const raw=new DatabaseSync(':memory:');
  raw.exec("CREATE TABLE todos(id TEXT PRIMARY KEY,title TEXT NOT NULL,note TEXT,due_at INTEGER,done_at INTEGER,created_by TEXT NOT NULL DEFAULT 'user',created_at INTEGER NOT NULL)");
  const data={now:Date.UTC(2026,11,20),ok:true,changes:[]};
  const db={get:(s,...args)=>raw.prepare(s).get(...args),all:(s,...args)=>raw.prepare(s).all(...args),
    run:(s,...args)=>raw.prepare(s).run(...args),
    tx(fn){raw.exec('BEGIN');try{const r=fn();raw.exec('COMMIT');return r;}catch(err){raw.exec('ROLLBACK');throw err;}}};
  let n=0;
  const service=()=>TaskList.open({db,current:()=>data.ok,now:()=>data.now,createId:()=>'td_manual_'+(++n),
    hash:s=>createHash('sha256').update(s).digest('hex'),
    item:r=>({id:r.id,title:r.title,note:r.note??'',createdAt:r.created_at,createdBy:r.created_by,dueAt:r.due_at,doneAt:r.done_at}),
    changed:(r,dated)=>data.changes.push([r.id,dated])});
  t.after(()=>raw.close());
  return {raw,data,db,service,list:service()};
}
const status=code=>e=>e.status===code;
test('legacy schema and share metadata are untouched on read, versioned on first actual change',t=>{
  const {list,db,service,data}=fixture(t);
  db.run("INSERT INTO todos VALUES('td_a','還書',NULL,?,NULL,'user',?)",data.now+day,data.now);
  const a=list.list()[0];
  assert.equal(a.revision.length,64);
  assert.equal(service().read(a.id).revision,a.revision);
  assert.deepEqual(db.all("SELECT name FROM sqlite_master WHERE type='table'").map(r=>r.name),['todos']);
  const b=list.update(a.id,{title:'還書',revision:a.revision});
  assert.equal(b.changed,false);
  const c=list.update(a.id,{done:true,revision:a.revision});
  assert.equal(c.first,true);
  ++data.now;
  const d=service().update(a.id,{done:true,revision:a.revision});
  assert.equal(d.changed,false);
  assert.equal(d.task.doneAt,c.task.doneAt);
  assert.equal(d.task.revision,c.task.revision);
  const e=service().update(a.id,{done:false,revision:c.task.revision});
  assert.equal(e.first,false);
  assert.equal(e.task.doneAt,null);
  assert.notEqual(e.task.revision,a.revision);
  assert.throws(()=>list.update(a.id,{done:true,revision:a.revision}),status(409));
  assert.equal(list.update(a.id,{done:true,revision:e.task.revision}).first,false);
  assert.deepEqual(data.changes,Array(3).fill([a.id,true]));
  assert.equal(db.all('PRAGMA table_info(todos)').length,7);
});
test('lost creation response, concurrent edits, deletion, unchanged content and tombstone privacy',t=>{
  const {data,service,db,list}=fixture(t);
  const opts={operationId:'a'.repeat(32)}, form={title:'PRIVATE_TASK',note:'PRIVATE_NOTE'};
  const a=list.add(form,opts);
  assert.equal(service().add(form,opts).id,a.id);
  assert.throws(()=>list.add({...form,title:'changed'},opts),status(409));
  assert.equal(data.changes.length,1);
  assert.equal(list.list().length,1);
  const b=list.update(a.id,{revision:a.revision,title:'PRIVATE_EDIT',due:new Date(data.now+day).toISOString()}).task;
  assert.throws(()=>service().remove(b.id,a.revision),status(409));
  assert.throws(()=>service().update(b.id,{revision:a.revision,note:'stale'}),status(409));
  assert.equal(list.read(a.id).note,form.note);
  const c=list.update(a.id,{revision:b.revision,due:null}).task;
  assert.equal(c.dueAt,null);
  assert.deepEqual(list.remove(a.id,c.revision),{ok:true});
  assert.deepEqual(service().remove(a.id,c.revision),{ok:true,duplicate:true});
  assert.throws(()=>service().add(form,opts),status(409));
  assert.equal(list.list().length,0);
  assert.doesNotMatch(JSON.stringify(db.all('SELECT * FROM yw_todo_revisions')),/PRIVATE_/);
  assert.deepEqual(data.changes.map(x=>x[1]),[false,true,true,false]);
});
test('malformed edits and profile changes are rejected, failed version writes roll back the task',t=>{
  const {data,list,raw}=fixture(t);
  const r=list.add({title:'素描'});
  for(const bad of [null,{},[],{due:'??'},{due:1.2},{due:'2'},{due:'2026-02-29T09:00'},{due:'2027-02-30T10:00:00Z'},{due:'2027-04-09T24:00'},{due:{}},{due:false},{title:'   '},{done:'false'},{done:0},{note:'a'.repeat(501)},
    {done:true,createdBy:'foreign'},{title:'a'.repeat(121)},{title:'\u202eX'},{note:'\u0000X'}])
    assert.throws(()=>list.update(r.id,bad),status(400));
  assert.throws(()=>list.add({title:'x'},{operationId:'wrong'}),status(400));
  assert.throws(()=>list.update('unavailable',{done:true}),status(404));
  data.ok=false;
  for(const f of [()=>list.remove(r.id),()=>list.read(r.id),()=>list.list(),()=>list.update(r.id,{title:'abc'}),()=>list.add({title:'y'})])
    assert.throws(f,status(409));
  data.ok=true;
  assert.deepEqual(list.read(r.id),r);
  const edit=list.update(r.id,{note:'hold'}).task;
  raw.exec("CREATE TRIGGER deny BEFORE INSERT ON yw_todo_revisions BEGIN SELECT RAISE(ABORT,'disk full');END");
  assert.throws(()=>list.update(r.id,{done:true}),/disk full/);
  assert.deepEqual(list.read(r.id),edit);
  assert.equal(data.changes.length,2);
});
test('completed legacy tasks, direct imported changes and same-name tasks',t=>{
  const {db,data,list}=fixture(t);
  db.run("INSERT INTO todos VALUES('td_keep','同名',NULL,?,?,'author',?)",data.now,data.now,data.now);
  const a=list.add({title:'同名',note:'私人'}, {eventKey:'1'.repeat(32)});
  assert.equal(list.list().length,2);
  assert.equal(list.list()[0].id,a.id);
  db.run("UPDATE todos SET title='另一台編輯' WHERE id=?",a.id);
  assert.throws(()=>list.update(a.id,{revision:a.revision,done:true}),status(409));
  list.update('td_keep',{done:false});
  assert.equal(list.update('td_keep',{done:true}).first,false);
  assert.equal(list.read(a.id).doneAt,null);
});

test('shared poster and local dates keep their instants, and titles are single-line',t=>{
  const {list}=fixture(t);
  assert.throws(()=>list.add({title:'上下\n兩行'}),status(400));
  const before='2028-02-29T15:30:00.125+05:45';
  const after='2028-02-29T09:45:00.125Z';
  const eventKey='c'.repeat(32);
  const first=list.add({title:'看展覽',dueAt:before},{eventKey});
  assert.equal(first.dueAt,Date.parse(after));
  assert.equal(list.add({title:'看展覽',dueAt:after},{eventKey}).duplicate,true);
  assert.throws(()=>list.add({title:'猜錯的展覽',dueAt:before},{eventKey}),status(409));
  assert.equal(list.list().length,1);
  assert.equal(list.update(first.id,{due:after,revision:first.revision}).task.revision,first.revision);
});
test('both editors retain exact seconds of an unchanged DST fold and reject skipped hours',async t=>{
  const tz=process.env.TZ;
  t.after(()=>{if(tz===undefined)delete process.env.TZ;else process.env.TZ=tz;});
  process.env.TZ='America/New_York';
  const {list}=fixture(t);
  const {localMinute,dueTime}=(await client());
  for(const suffix of ['-04:00','-05:00']){
    const ms=Date.parse('2026-11-01T01:05:33.120'+suffix);
    assert.equal(localMinute(ms),'2026-11-01T01:05');
    assert.equal(dueTime(localMinute(ms),ms),ms);
  }
  for(const [zone,s] of [['America/New_York','2026-03-08T02:30'],['Australia/Lord_Howe','2026-10-04T02:15']]){
    process.env.TZ=zone;
    assert.throws(()=>dueTime(s),/不存在/);
    assert.throws(()=>list.add({title:'畫展',dueAt:s}),status(400));
  }
  process.env.TZ='Asia/Kathmandu';
  const local='2026-11-04T08:15';
  assert.equal(dueTime(local),Date.parse('2026-11-04T02:30:00Z'));
  assert.equal(list.add({title:'畫展',dueAt:local}).dueAt,dueTime(local));
  assert.equal(dueTime(''),null);
});
async function client(){
  const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
  const window={};
  runInNewContext(await readFile(new URL('../../os/todo-core.js',import.meta.url),'utf8'),{window,Date,crypto});
  return window.YWTodoCore;
}
test('pending retries share an operation, ambiguous saves reuse its ID and users never share draft keys',async()=>{
  const {add,list}=await client();
  const ids=[];
  let owner='first',attempt=0;
  const W={draftOwner:()=>owner,api:async(path,opts)=>{
    assert.equal(path,'/api/todos');
    if(!opts)return {todos:null};
    const id=opts.body.operationId;
    ids.push(id);
    attempt++;
    if(attempt===1||attempt===5)throw Error('Response lost');
    if(attempt===2)return {};
    return {id,revision:'hash'};
  }};
  const input={title:'一樣的標題',note:'共用表單'};
  const p=add(W,input);
  assert.equal(add(W,input),p);
  await assert.rejects(p,/Response lost/);
  await assert.rejects(add(W,input),/待辦資料/);
  await add(W,input);
  await add(W,input);
  await assert.rejects(add(W,input),/Response lost/);
  owner='second';
  await add(W,input);
  assert.match(ids[0],/^[a-f0-9]{32}$/);
  assert.equal(new Set(ids.slice(0,3)).size,1);
  assert.equal(new Set(ids.slice(2)).size,4);
  await assert.rejects(list(W),/完整載入/);
});

test('narrow page, search, pins, notifications and last-page deletion share revisions',t=>{
  const {list,db,data}=fixture(t);
  for(let i=0;i<135;i++){
    const done=i>=42;
    db.run('INSERT INTO todos VALUES(?,?,?,?,?,?,?)','td_'+i,i===33?'Poem 100%_':'同名',i===32?'Abc%_':'私密備註',
      null,done?data.now+i:null,i%2?'writer':'user',data.now+i);
  }
  const basic=list.query({view:'workspace',pins:['td_3','td_43','td_41','td_43','missing']});
  assert.deepEqual([basic.open,basic.done,basic.todos.length],[42,93,10]);
  assert.deepEqual(basic.todos.slice(0,8),list.list().slice(0,8));
  assert.equal(basic.todos.filter(t=>t.id==='td_43').length,1);
  const page=opts=>list.query({view:'settings',...opts});
  assert.equal(page().todos.length,20);
  assert.equal(page({expand:true}).todos.length,40);
  const end=page({pending:3,finished:6,expand:true});
  assert.deepEqual([end.openPage,end.donePage,end.todos.length],[2,4,15]);
  assert.equal(page({expand:true}).todos.at(20).id,'td_134');
  for(const task of end.todos.slice(0,2))list.remove(task.id,task.revision);
  assert.equal(page({pending:2}).openPage,1);
  assert.deepEqual(page({text:'%_'}).todos.map(t=>t.id),['td_32','td_33']);
  assert.equal(page({text:'abc'}).todos[0].id,'td_32');
  assert.equal(page({text:'POEM'}).openTotal,40);
  assert.deepEqual(page({text:'不存在'}).todos,[]);
  assert.deepEqual(list.query({view:'record',id:'td_32'}).todos,[list.read('td_32')]);
  const notices=list.query({view:'notify',since:data.now+35});
  assert.deepEqual(notices.todos.map(row=>row.id),['td_39','td_37']);
  assert.doesNotMatch(JSON.stringify(notices),/note|revision|私密備註|title|dueAt|同名/);
  const peek=list.query({view:'notify',since:data.now+39,inclusive:true,tracked:['td_7','td_43','td_8'],preview:true});
  assert.deepEqual(peek.todos.map(t=>t.id),['td_39']);
  assert.deepEqual(peek.visible.map(t=>t.id),['td_7']);
  assert.equal(peek.visible[0].title,'同名');
  assert.doesNotMatch(JSON.stringify(peek),/note|revision|私密備註/);
  for(const bad of [null,{},[],{view:'record'},{view:'workspace',pins:['']},{view:'workspace',pins:Array(25).fill('t')},
    {view:'settings',pending:-1},{view:'settings',finished:1.5},{view:'settings',text:{x:1}},{view:'settings',pins:[]},
    {view:'notify',since:0,preview:1},{view:'notify',since:0,tracked:['']},{view:'notify',since:'now'},{view:'notify',title:'x'},{view:'other'}])assert.throws(()=>list.query(bad),status(400));
  data.ok=false;
  assert.throws(()=>page(),status(409));
});

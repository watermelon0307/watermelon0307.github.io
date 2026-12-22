import {test} from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {messageScope,compareMessages} from '../../yw-cloud-text.mjs'
import '../../yw-files.js'

const at=1810017000000
const original='第一版的橘色紙船。'
const changed='最新的折法與藍色紙。'
function fixture(t,mode){
  const c=new DatabaseSync(':memory:')
  t.after(()=>c.close())
  c.exec(`CREATE TABLE characters(id TEXT PRIMARY KEY,kind TEXT,name TEXT,data TEXT,pinned INTEGER,created_at INTEGER);
    CREATE TABLE conversations(id TEXT PRIMARY KEY,type TEXT,members TEXT,settings TEXT,title TEXT,created_at INTEGER,pinned INTEGER,last_message_at INTEGER);
    CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,sender TEXT,kind TEXT,content TEXT,meta TEXT,created_at INTEGER,turn_id TEXT,variant INTEGER,deleted_at INTEGER);
    INSERT INTO characters VALUES('sail','custom','阿澄','{"persona":"PRIVATE_CARD"}',0,15000);
    INSERT INTO conversations VALUES('main','direct','["sail"]','{}','PRIVATE_ROOM',16000,0,20000);`)
  let seq=0
  const db={
    all:(q,...p)=>c.prepare(q).all(...p),get:(q,...p)=>c.prepare(q).get(...p),
    run:(q,...p)=>c.prepare(q).run(...p),
    tx(f){
      const name='t'+(++seq)
      c.exec('SAVEPOINT '+name)
      try{const result=f();c.exec('RELEASE '+name);return result}
      catch(e){c.exec('ROLLBACK TO '+name+'; RELEASE '+name);throw e}
    }
  }
  const events=[]
  const host={db,now:()=>at,current:()=>true,hash:s=>createHash('sha256').update(s).digest('hex'),
    changed:r=>events.push(r),allow:value=>!value.includes('SECRET')}
  const lib=YWFiles.open({db,now:host.now,current:()=>host.current()})
  host.file=data=>lib.write(data)
  function add(id='inside',sent=17000,room='main'){
    const meta=mode==='past'?{manual:17000}:{edited:19000,original:'PRIVATE_ORIGINAL'}
    const text=mode==='past'?original:mode==='head'?'PRIVATE_HEAD':changed
    db.run("INSERT INTO messages VALUES(?,?,'user','text',?,?,?,NULL,0,NULL)",id,room,text,JSON.stringify(meta),sent)
  }
  add()
  return {db,host,c,events,add}
}
function setup(t){
  const local=fixture(t,'local'),latest=fixture(t,'head'),older=fixture(t,'past')
  const scope=()=>messageScope(local.host,latest.db)
  const plan=()=>compareMessages(local.host,older.db,8,scope())
  return {local,latest,older,scope,plan}
}
const picks=p=>p.entries.map(r=>r.stamp)
test('only old and currently visible text, detached display data, atomic copy and deduplication',t=>{
  const {local:{db,events},plan}=setup(t)
  const m=plan()
  assert.equal(m.entries.length,1)
  const r=m.entries[0]
  assert.equal(r.remote.text,original)
  assert.equal(r.local.text,changed)
  assert.match(r.local.title,/阿澄/)
  assert.doesNotMatch(JSON.stringify(m),/inside|PRIVATE|sail/)
  assert.doesNotMatch(r.title,/阿澄|紙船/)
  r.remote.text='client attempt'
  assert.throws(()=>m.apply([r.stamp,r.stamp]),{code:'SAVE_MERGE_LIMIT'})
  assert.throws(()=>m.apply(['unknown']),{code:'SAVE_STALE'})
  assert.throws(()=>m.apply([r.stamp],false,true),{code:'SAVE_STALE'})
  assert.equal(m.current(),true)
  assert.deepEqual(m.apply([r.stamp]),{files:1,tasks:0})
  assert.deepEqual(events,[{files:1,tasks:0}])
  const copy=db.get('SELECT * FROM os_documents')
  assert.equal(copy.body,original)
  assert.equal(copy.kind,'text')
  assert.equal(copy.parent,'')
  assert.equal(db.get('SELECT count(*) n FROM messages').n,1)
  assert.equal(db.get('SELECT content FROM messages').content,changed)
  assert.throws(()=>m.apply([r.stamp]),{code:'SAVE_STALE'})
  db.run('UPDATE os_documents SET removed=?',at)
  assert.equal(plan().entries.length,0,'deleting a copy does not silently reimport it')
  assert.doesNotMatch(JSON.stringify(db.all('SELECT * FROM os_merge_receipts')),/阿澄|inside|sail|紙船/)
})
const changes=[
  ["DELETE FROM messages"],["UPDATE messages SET deleted_at=1"],["UPDATE messages SET sender='sail'"],
  ["UPDATE messages SET kind='voice'"],["UPDATE messages SET variant=1"],["UPDATE messages SET turn_id='other'"],
  ["UPDATE messages SET created_at=123456"],["UPDATE messages SET id='other'"],
  ["UPDATE conversations SET type='group'"],["UPDATE conversations SET created_at=123456"],
  ["UPDATE characters SET created_at=123456"],["UPDATE characters SET kind='npc'"],
  ["UPDATE characters SET kind='official'"],["UPDATE conversations SET members='[]'"],
  ["UPDATE characters SET data='bad'"],["UPDATE conversations SET settings='bad'"],
  ["UPDATE conversations SET settings=?",JSON.stringify({mode:'novel'})],
  ["UPDATE conversations SET settings=?",JSON.stringify({branchOf:''})],
  ...['hidden','locked','quiet','branchOf','sealAt','archived','deleted'].map(k=>["UPDATE conversations SET settings=?",JSON.stringify({[k]:at})]),
  ...[{blocked:true},{blockedMe:{until:at+500}},{rel:{hidden:true}},{rel:{unfriend:true}},
     {rel:{pause:{autoResume:false}}},{rel:{restrict:{dm:false}}},{sandbox:true}].map(o=>["UPDATE characters SET data=?",JSON.stringify(o)]),
  ...['noMem','recalled','private','visit','hidden','forgot','whisper','imported','fwd','rejected','quote','reply','crisis','unknown']
    .map(k=>['UPDATE messages SET meta=?',JSON.stringify({edited:19000,[k]:1})]),
  ['UPDATE messages SET meta=?','{"edited":3,"edited":7}'],['UPDATE messages SET meta=?','not-json'],
  ['UPDATE messages SET meta=?','[]']
]
for(const source of ['local','latest','older'])test(source+' hides changes of identity, boundary, visibility, kind and metadata',t=>{
  const f=setup(t)
  for(const change of changes){
    const {db,c}=f[source]
    c.exec('SAVEPOINT change_row')
    db.run(...change)
    assert.equal(f.plan().entries.length,0,JSON.stringify(change))
    c.exec('ROLLBACK TO change_row; RELEASE change_row')
  }
})
test('sensitive, identical, newer, oversized or unedited content stays out',t=>{
  const {local,older,plan}=setup(t)
  for(const text of ['SECRET',changed,'x'.repeat(4001),'','\0','\u202eHello']){
    older.db.run('UPDATE messages SET content=?',text)
    assert.equal(plan().entries.length,0)
  }
  older.db.run('UPDATE messages SET content=?,meta=?',original,JSON.stringify({edited:22000}))
  assert.equal(plan().entries.length,0)
  older.db.run("UPDATE messages SET meta='{}'")
  local.db.run("UPDATE messages SET meta='{}'")
  assert.equal(plan().entries.length,0)
})
test('same display name and time do not change the recipient or overwrite files',t=>{
  const {local,latest,older,plan}=setup(t)
  for(const f of [local,latest,older]){
    f.c.exec(`INSERT INTO characters VALUES('other','custom','阿澄','{}',0,15001);
      INSERT INTO conversations VALUES('separate','direct','["other"]','{}','other',16001,0,20000)`)
    f.add('second',17000,'separate')
  }
  older.db.run("UPDATE messages SET content='山邊的手作教室。' WHERE id='second'")
  const first=plan()
  assert.equal(first.entries.length,2)
  assert.notEqual(first.entries[0].remote.title,first.entries[1].remote.title)
  const title=first.entries[0].title
  local.host.file({op:'create',kind:'text',id:'document_example',title,text:'keep'})
  assert.equal(first.current(),false)
  const p=plan()
  assert.equal(new Set([title,...p.entries.map(r=>r.title)]).size,3)
  const item=p.entries.find(r=>r.remote.text===original)
  p.apply([item.stamp])
  assert.deepEqual(local.db.all('SELECT body FROM os_documents ORDER BY rowid').map(r=>r.body),['keep',original])
  assert.equal(plan().entries.length,1)
})
test('revocation and an interrupted second write invalidate preview or roll back all copies',t=>{
  const {local,latest,older,plan}=setup(t)
  for(const d of [local,latest,older])d.add('second',17100)
  const p=plan()
  local.db.run("UPDATE conversations SET settings='{\"locked\":true}'")
  assert.equal(p.current(),false)
  assert.throws(()=>p.apply(picks(p)),{code:'SAVE_STALE'})
  local.db.run("UPDATE conversations SET settings='{}'")
  const h=plan(),write=local.host.file
  let writes=0
  local.host.file=d=>{write(d);if(++writes===2)throw Error('stopped')}
  assert.throws(()=>h.apply(picks(h)),/stopped/)
  assert.equal(local.db.get('SELECT count(*) n FROM os_documents').n,0)
  assert.equal(local.events.length,0)
  assert.equal(plan().entries.length,2)
  local.host.current=()=>false
  assert.throws(()=>plan(),{code:'SAVE_STALE'})
})
test('a hidden or mismatched id never returns its body from SQLite, including during download',t=>{
  const {local,latest,older,scope,plan}=setup(t)
  const seen=[]
  for(const [label,f] of Object.entries({local,latest,older})){
    const query=f.db.all
    f.db.all=(...args)=>{
      const rows=query(...args)
      if(rows.some(r=>'text' in r||'content' in r))seen.push([label,rows.map(r=>r.id)])
      return rows
    }
  }
  latest.db.run('UPDATE conversations SET settings=?',JSON.stringify({hidden:true}))
  assert.equal(plan().entries.length,0)
  latest.db.run("UPDATE conversations SET settings='{}'")
  older.db.run('UPDATE messages SET created_at=16001')
  assert.equal(plan().entries.length,0)
  older.db.run('UPDATE messages SET created_at=17000')
  const pending=scope()
  local.db.run('UPDATE conversations SET settings=?',JSON.stringify({sealAt:19000}))
  assert.equal(compareMessages(local.host,older.db,8,pending).entries.length,0)
  assert.deepEqual(seen,[])
  local.db.run("UPDATE conversations SET settings='{}'")
  for(const d of [local,latest,older])d.add('second',17100)
  older.db.run("UPDATE messages SET deleted_at=16000 WHERE id='second'")
  assert.equal(plan().entries.length,1)
  assert.deepEqual(seen,[['local',['inside']],['older',['inside']]])
})
test('only real SQLite tables with required fields are accepted',t=>{
  const {latest,plan}=setup(t)
  latest.c.exec('ALTER TABLE messages RENAME TO old_table;CREATE VIEW messages AS SELECT * FROM old_table')
  assert.throws(()=>plan(),{code:'SAVE_OLD'})
})

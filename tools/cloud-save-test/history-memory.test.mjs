import {test} from 'node:test'
import assert from 'node:assert/strict'
import {at,excerptDatabase} from './excerpt-db.mjs'
import {memoryScope,compareMemories,memorySettings} from '../../yw-cloud-memory.mjs'

const old='七月在天文社做紙星星。',current='八月在手作社做紙帆船。'
const root='mem_original',privateKey='warmth.mem.meta.sail'
function source(t,mode){
  const store=excerptDatabase(t)
  const {c,db,host}=store
  c.exec(`CREATE TABLE memories(
      id TEXT PRIMARY KEY,character_id TEXT,content TEXT,kind TEXT,state TEXT,source TEXT,created_at INTEGER,
      card TEXT,source_message_id TEXT,source_quote TEXT,fix_quote TEXT,fix_kind TEXT,fixed_at INTEGER,
      retracted_at INTEGER,superseded_by TEXT);
    CREATE TABLE memory_inputs(memory_id TEXT,message_id TEXT,conversation_id TEXT,sent_at INTEGER,edited_at INTEGER,
      PRIMARY KEY(memory_id,message_id)) WITHOUT ROWID;`)
  function add(id,text,born=18000,prior=null){
    db.run("INSERT INTO memories(id,character_id,content,kind,state,source,created_at) VALUES(?,'sail',?,'fact','','user',?)",id,text,born)
    if(prior)db.run("UPDATE memories SET superseded_by=?,retracted_at=?,fixed_at=?,fix_kind='user' WHERE id=?",id,born,born,prior)
  }
  const data={}
  host.memoryMeta=id=>data['warmth.mem.meta.'+id]??null
  add(root,old)
  if(mode!=='older')add('mem_'+mode,mode==='local'?current:'PRIVATE_LATEST',19000,root)
  return {...store,add,data}
}
function setup(t){
  const local=source(t,'local'),latest=source(t,'head'),older=source(t,'older')
  const scope=()=>memoryScope(local.host,latest.db,memorySettings(latest.data))
  const plan=(r=8,s=scope())=>compareMemories(local.host,older.db,memorySettings(older.data),r,s)
  return {local,latest,older,plan,scope}
}
const stamps=p=>p.entries.map(e=>e.stamp)
test('private copies only, separate version and live file, durable deduplication after Trash',t=>{
  const {local:{db,events},plan}=setup(t)
  const before=db.all('SELECT * FROM memories')
  const p=plan()
  assert.equal(p.entries.length,1)
  const r=p.entries[0]
  assert.match(r.title,/^Memory /)
  assert.doesNotMatch(r.title,/阿澄|星星/)
  assert.match(r.remote.title,/阿澄/)
  assert.equal(r.remote.text,old)
  assert.equal(r.local.text,current)
  assert.doesNotMatch(JSON.stringify(p),/mem_|PRIVATE|sail/)
  assert.throws(()=>p.apply([r.stamp,r.stamp]),{code:'SAVE_MERGE_LIMIT'})
  assert.throws(()=>p.apply([r.stamp],false,true),{code:'SAVE_STALE'})
  assert.throws(()=>p.apply(['other']),{code:'SAVE_STALE'})
  assert.equal(p.current(),true)
  r.remote.text='page mutation'
  assert.deepEqual(p.apply([r.stamp]),{files:1,tasks:0})
  assert.deepEqual(events,[{files:1,tasks:0}])
  assert.deepEqual(db.all('SELECT * FROM memories'),before)
  assert.equal(db.get("SELECT body FROM os_documents WHERE kind='text' AND parent=''").body,old)
  assert.throws(()=>p.apply([r.stamp]),{code:'SAVE_STALE'})
  db.run('UPDATE os_documents SET removed=?',at)
  assert.equal(plan(9).entries.length,0)
  assert.doesNotMatch(JSON.stringify(db.all('SELECT * FROM os_merge_receipts')),/mem_|阿澄|PRIVATE|星星/)
})
test('a saved intermediate edit is matched with the active line only',t=>{
  const {local,latest,older,plan}=setup(t)
  for(const s of [local,latest,older])s.add('mem_middle','第二版的紙月亮。',18500,root)
  for(const s of [local,latest])s.db.run("UPDATE memories SET superseded_by=?,retracted_at=19000,fixed_at=19000,fix_kind='user' WHERE id='mem_middle'",s===local?'mem_local':'mem_head')
  const p=plan()
  assert.equal(p.entries.length,1)
  assert.equal(p.entries[0].remote.text,'第二版的紙月亮。')
  assert.equal(p.entries[0].local.text,current)
  assert.doesNotMatch(JSON.stringify(p),/星星|PRIVATE/)
})
const excluded=[
  "DELETE FROM memories WHERE id='mem_original'",
  "UPDATE memories SET character_id='different'",
  "UPDATE memories SET card='{}'",
  "UPDATE memories SET source='chat'",
  "UPDATE memories SET source='import'",
  "UPDATE memories SET source_message_id='linked'",
  "UPDATE memories SET source_quote='private'",
  "UPDATE memories SET fix_quote='private'",
  "UPDATE memories SET state='待你同意'",
  "UPDATE memories SET kind='dream'",
  "UPDATE memories SET kind='milestone'",
  "UPDATE memories SET created_at=23456 WHERE id='mem_original'",
  "UPDATE memories SET retracted_at=20000,superseded_by=NULL",
  "INSERT INTO memory_inputs VALUES('mem_original','msg','main',5000,0)",
  "UPDATE conversations SET type='group'",
  "UPDATE conversations SET settings='{\"branchOf\":\"p\"}'",
  "UPDATE conversations SET settings='{\"quiet\":true}'",
  "UPDATE conversations SET settings='{\"sealAt\":18000}'",
  "UPDATE conversations SET settings='{\"locked\":true}'",
  "UPDATE conversations SET settings='{\"archived\":true}'",
  "UPDATE conversations SET created_at=23456",
  "UPDATE characters SET created_at=23456",
  "UPDATE characters SET data='{\"rel\":{\"hidden\":true}}'",
  "UPDATE characters SET data='{\"memoryPrefs\":{\"trace\":false}}'",
  "UPDATE characters SET data='{\"memoryPrefs\":{\"longTerm\":false}}'",
  "UPDATE characters SET data='bad'",
  "UPDATE characters SET data='{\"blocked\":true}'"
]
for(const which of ['local','latest','older']){
  test('do not read old text before checking all three saves, restrictions on '+which,t=>{
    const a=setup(t),d=a[which]
    const all=a.older.db.all
    a.older.db.all=(sql,...args)=>{
      const result=all(sql,...args)
      assert(!JSON.stringify(result).includes(old),'hidden old text returned to script')
      return result
    }
    for(const stmt of excluded){
      d.c.exec('SAVEPOINT x')
      d.c.exec(stmt)
      assert.equal(a.plan().entries.length,0,stmt)
      d.c.exec('ROLLBACK TO x; RELEASE x')
    }
    for(const raw of ['bad','null','[]','{"exp":[]}','{"defExp":7}',
      '{"locks":{"mem_original":true}}','{"exp":{"mem_original":123}}','{"exp":{"mem_original":9999999999999}}']){
      d.data[privateKey]=raw
      assert.equal(a.plan().entries.length,0,raw)
    }
    d.data[privateKey]='{"exp":{},"locks":{"mem_else":true}}'
    a.older.db.all=all
    assert.equal(a.plan().entries.length,1)
  })
}
test('no derived, merged, missing, timed, locked or corrupted replacements',t=>{
  for(const which of ['local','latest']){
    const a=setup(t),d=a[which]
    const leaf=which==='local'?'mem_local':'mem_head'
    for(const stmt of [
      "UPDATE memories SET fix_kind='tidy' WHERE id='mem_original'",
      "UPDATE memories SET fix_kind='restore' WHERE id='mem_original'",
      "UPDATE memories SET fixed_at=NULL WHERE id='mem_original'",
      `DELETE FROM memories WHERE id='${leaf}'`,
      `UPDATE memories SET source='chat' WHERE id='${leaf}'`,
      `UPDATE memories SET retracted_at=20001 WHERE id='${leaf}'`,
      `UPDATE memories SET character_id='alt' WHERE id='${leaf}'`,
      `INSERT INTO memory_inputs VALUES('${leaf}','msg','main',5000,0)`,
      `INSERT INTO memories(id,source,superseded_by) VALUES('mem_bad','chat','${leaf}')`,
      `UPDATE memories SET superseded_by='mem_original' WHERE id='${leaf}'`
    ]){
      d.c.exec('SAVEPOINT x')
      d.c.exec(stmt)
      assert.equal(a.plan().entries.length,0,stmt)
      d.c.exec('ROLLBACK TO x; RELEASE x')
    }
    d.data[privateKey]=JSON.stringify({locks:{[leaf]:true}})
    assert.equal(a.plan().entries.length,0)
  }
})
test('changing local authority between reads and between confirmation and apply invalidates the preview',t=>{
  const {local,plan,scope}=setup(t)
  const s=scope(),p=plan(7,s)
  local.data[privateKey]='{"locks":{"mem_local":true}}'
  assert.equal(plan(7,s).entries.length,0)
  assert.equal(p.current(),false)
  assert.throws(()=>p.apply(stamps(p)),{code:'SAVE_STALE'})
  delete local.data[privateKey]
  const q=plan()
  local.db.run("UPDATE memories SET content='新一版' WHERE id='mem_local'")
  assert.equal(q.current(),false)
  assert.throws(()=>q.apply(stamps(q)),{code:'SAVE_STALE'})
  local.host.current=()=>false
  assert.throws(()=>plan(),{code:'SAVE_STALE'})
  assert.equal(local.events.length,0)
})
test('matching text, sensitive content, old source tables and a failed file write',t=>{
  const {local,older,latest,plan}=setup(t)
  for(const text of [current,'SECRET','a'.repeat(501),'ab\u202eabc']){
    older.db.run('UPDATE memories SET content=?',text)
    assert.equal(plan().entries.length,0)
  }
  older.db.run('UPDATE memories SET content=?',old)
  const p=plan()
  local.host.file=()=>{throw Error('write failed')}
  assert.throws(()=>p.apply(stamps(p)),/write failed/)
  assert.equal(plan().entries.length,1)
  assert.equal(local.events.length,0)
  latest.c.exec('DROP TABLE memory_inputs')
  assert.throws(()=>plan(),{code:'SAVE_OLD'})
})
test('the current cloud save exposes only the permitted version IDs',t=>{
  const {latest,plan}=setup(t)
  const all=latest.db.all
  latest.db.all=(q,...a)=>{
    const r=all(q,...a)
    assert.doesNotMatch(JSON.stringify(r),/PRIVATE_LATEST|星星|PRIVATE_CARD|PRIVATE_ROOM/)
    return r
  }
  assert.equal(plan().entries.length,1)
  assert.deepEqual([...memorySettings({[privateKey]:'{}','warmth.notes':'PRIVATE'})],[['sail','{}']])
})
test('disabling preferences in any revision excludes preferences only',t=>{
  const a=setup(t)
  a.older.db.run(`UPDATE characters SET data='{"memoryPrefs":{"prefs":false}}'`)
  assert.equal(a.plan().entries.length,1)
  for(const d of [a.local,a.latest,a.older])d.db.run("UPDATE memories SET kind='preference'")
  assert.equal(a.plan().entries.length,0)
})

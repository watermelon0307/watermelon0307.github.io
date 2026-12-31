import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const {runInNewContext}=await import('node:vm')
const start=source.indexOf('function ywBranchRows(')
assert.ok(start>=0)
const guard=source.indexOf('function ywWorldVisibleSql(')
assert.ok(guard>=0)
const branch=runInNewContext(source.slice(guard,source.indexOf('\n}',guard)+2)+'\n('+
  source.slice(start,source.indexOf('\n}',start)+2)+')')
const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT, sender TEXT, content TEXT,kind TEXT, created_at INTEGER, deleted_at INTEGER, turn_id TEXT, variant INTEGER, meta TEXT);
CREATE TABLE turns(id TEXT,active_variant INTEGER,conversation_id TEXT);
INSERT INTO turns VALUES('t',1,'source'),('f',1,'other');
`)
const ids=['first','active','private','sealed','deleted','recalled','visit','inactive','error','hidden','rejected','last']
for(const id of ids){
  db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,?,?,?)').run(
    id,id==='private'?'other':'source',id==='active'?'role':'user',id,'text',id==='sealed'?50:51,id==='deleted'?52:null,
    ['active','inactive'].includes(id)?'t':null,id==='active'?1:0,JSON.stringify({[id]:true}))
}
db.prepare("INSERT INTO messages VALUES('foreign','source','role','other','text',51,NULL,'f',1,'{}')").run()
// A large internal rowid must survive JSON round trips without becoming
// its neighbour, including when timestamps cannot break the tie.
for(const [i,meta] of ['{','[1]','null','"invalid"'].entries())
  db.prepare("INSERT INTO messages VALUES(?,'source','user','invalid','text',51,NULL,NULL,0,?)").run('invalid_'+i,meta)
db.prepare("UPDATE messages SET rowid=9007199254740993 WHERE id='last'").run()
const changes=()=>db.prepare('SELECT total_changes() n').get().n
const before=changes()
const read=pivot=>{
  const get=(sql,...params)=>db.prepare(sql).get(...params)
  const room={id:'source',settings:{sealAt:50},members:['role']}
  const copy=branch({get},room,pivot,'copy')
  const backup=branch({get},room,pivot,'undo')
  assert.equal(backup?.ids.length??0,pivot==='active'||pivot==='first'?3:0)
  if (!copy) return []
  assert.ok(copy.ids.every(x=>typeof x==='string'))
  return Array.from(copy.ids,pos=>get('SELECT id FROM messages WHERE rowid=?',pos).id)
}
assert.deepEqual(read('last'),['first','active','last'])
assert.deepEqual(read('first'),['first'])
assert.deepEqual(read('foreign'),[])
assert.deepEqual(read('inactive'),[])
assert.deepEqual(read('active'),['first','active'])
assert.deepEqual(read('private'),[])
assert.deepEqual(read('hidden'),[])
assert.deepEqual(read('rejected'),[])
for(let i=0;i<4;i++)assert.deepEqual(read('invalid_'+i),[])
assert.equal(changes(),before)
db.close()
console.log('Branch visibility, tie order, pivot and read-only query passed')

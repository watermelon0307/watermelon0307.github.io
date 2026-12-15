import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const sql=source.match(/function ywBranchRows[^]+?db\.all\(`([^`]+)`/)[1]
const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT, sender TEXT, content TEXT,kind TEXT, created_at INTEGER, deleted_at INTEGER, turn_id TEXT, variant INTEGER, meta TEXT);
CREATE TABLE turns(id TEXT,active_variant INTEGER);
INSERT INTO turns VALUES('t',1);
`)
const ids=['first','active','private','sealed','deleted','recalled','visit','inactive','error','last']
for(const id of ids){
  db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,?,?,?)').run(
    id,id==='private'?'other':'source',id==='active'?'role':'user',id,'text',id==='sealed'?50:51,id==='deleted'?52:null,
    ['active','inactive'].includes(id)?'t':null,id==='active'?1:0,JSON.stringify({[id]:true}))
}
const changes=()=>db.prepare('SELECT total_changes() n').get().n
const before=changes()
const read=pivot=>db.prepare(sql).all(pivot,'source',50,pivot,'role').map(row=>row.id)
assert.deepEqual(read(null),['first','active','last'])
assert.deepEqual(read('active'),['first','active'])
assert.deepEqual(read('private'),[])
assert.equal(changes(),before)
db.close()
console.log('Branch visibility, tie order, pivot and read-only query passed')

import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const groupInfo=source.slice(source.indexOf('function ywGI('),source.indexOf('function ywPick('))
const sql=groupInfo.match(/db\.all\(`(SELECT m.id FROM messages[^`]+)`/)[1]
const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE messages(id TEXT, conversation_id TEXT, created_at INTEGER, deleted_at INTEGER, turn_id TEXT, variant INTEGER, meta TEXT);
CREATE TABLE turns(id TEXT,active_variant INTEGER);
INSERT INTO turns VALUES('t',1);
`)
const ids=['user','active','private','sealed','deleted','recalled','visit','inactive','missing']
for(const id of ids.slice(0,-1)){
  const meta=id==='visit'?{visit:'v'}:id==='recalled'?{recalled:true}:{}
  db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?)').run(
    id,id==='private'?'dm':'group',id==='sealed'?50:51,id==='deleted'?52:null,
    ['active','inactive'].includes(id)?'t':null,id==='active'?1:0,JSON.stringify(meta))
}
const query=sql.replace(/\$\{[^}]+\}/,ids.map(()=>'?').join(','))
assert.deepEqual(db.prepare(query).all('group',50,...ids).map(row=>row.id).sort(),['active','user'])
db.close()
console.log('Group memory visibility passed')

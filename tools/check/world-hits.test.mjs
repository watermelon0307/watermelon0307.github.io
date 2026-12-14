import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const sql=source.match(/const visible = new Set\(A.db.all\(`(SELECT DISTINCT m.turn_id[^`]+)`/)[1]
const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE conversations(id TEXT,settings TEXT);
CREATE TABLE turns(id TEXT,active_variant INTEGER);
CREATE TABLE messages(turn_id TEXT,conversation_id TEXT,deleted_at INTEGER,variant INTEGER,created_at INTEGER,meta TEXT);
INSERT INTO conversations VALUES('one','{"sealAt":50}');
`)
const ids=['visible','deleted','recalled','sealed','inactive']
for(const id of ids){
  db.prepare('INSERT INTO turns VALUES(?,0)').run(id)
  db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?)').run(id,'one',id==='deleted'?1:null,id==='inactive'?1:0,id==='sealed'?50:51,JSON.stringify({recalled:id==='recalled'}))
}
const query=sql.replace(/\$\{[^}]+\}/,ids.map(()=>'?').join(','))
assert.deepEqual(db.prepare(query).all(...ids).map(r=>r.turn_id),['visible'])
db.close()
console.log('World trigger history visibility passed')

import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {create} from '../../yw-editor-routes.mjs'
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
// Exercise the actual mounted handler against SQLite, including the
// filtering and response projection that surround its SQL query.
const hits=ids.map((turn,i)=>({id:'sky',turn,at:80+i,cost:i+1,position:'top',extra:'private'}))
hits.push({id:'other',turn:'visible',at:1},{id:'sky',turn:'visible',at:null},{id:'sky',turn:'unknown',at:81})
const app={db:{
  getSetting(key){assert.equal(key,'world.hits.v1');return hits},
  all(sql,...args){return db.prepare(sql).all(...args)}
}}
const routes=create(app,{})
const read=entry=>routes.get_world_studio_hits({req:{query:k=>k==='entry'?entry:null},json:v=>v})
assert.deepEqual(read('sky'),[{at:80,cost:1,position:'top'}])
assert.deepEqual(read(''),[])
assert.deepEqual(read('missing'),[])
db.exec("UPDATE messages SET deleted_at=101 WHERE turn_id='visible'")
assert.deepEqual(read('sky'),[])
db.close()
console.log('World trigger history visibility passed')

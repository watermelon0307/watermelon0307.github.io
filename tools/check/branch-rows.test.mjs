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
// Compare two real cursors with a divergence just before a 64-bit tie.
// A rounded rowid at line ten would count that last preview line twice.
const cmp=source.indexOf('function ywCompareBranches(')
assert.ok(cmp>start)
const compare=runInNewContext(source.slice(guard,source.indexOf('\n}',guard)+2)+'\n'+
  source.slice(start,source.indexOf('\n}',start)+2)+'\n('+
  source.slice(cmp,source.indexOf('\n}',cmp)+2)+')')
let open=0,reads=0
const adapter={
  get:(sql,...args)=>db.prepare(sql).get(...args),
  raw:{prepare:sql=>({stmt(args){
    const iter=db.prepare(sql).iterate(...args)
    let row
    open++
    return {
      step(){reads++;row=iter.next();return !row.done},
      get(){return Object.values(row.value)},
      free(){iter.return();open--}
    }
  }})}
}
const room=id=>({id,settings:{sealAt:50},members:['role']})
const insert=db.prepare("INSERT INTO messages(rowid,id,conversation_id,sender,content,kind,created_at,meta) VALUES(?,?,?,'user',?,'text',51,?)")
for (const [n,key] of ['a','b'].entries()) {
  for (let j=0;j<2200;j++) {
    insert.run(9007199254742000n+BigInt(5000*n+j),key+j,key,(j===4?key:'line')+j,
      j===175?'{"hidden":true}':j===182?'{"rejected":true}':j===300?'{':'{}')
  }
}
const written=changes()
const paired=compare(adapter,room('a'),room('b'))
assert.equal(paired.common,4)
for(const [key,prefix] of [['left','a'],['right','b']]) {
  const item=paired[key]
  assert.equal(item.total,2197)
  assert.deepEqual(Array.from(item.lines,x=>x.text),Array.from({length:10},(_,i)=>i?'line'+(4+i):prefix+'4'))
}
assert.equal(open,0)
assert.equal(reads,28)
const same=compare(adapter,room('a'),room('a'))
assert.equal(same.common,2197)
assert.equal(same.left.lines.length+same.right.lines.length,0)
assert.equal(open,0)
assert.equal(reads,28)
assert.equal(changes(),written)
db.close()
console.log('Branch visibility, tie order, pivot and read-only query passed')

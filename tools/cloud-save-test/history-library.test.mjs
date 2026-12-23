import {test} from 'node:test'
import assert from 'node:assert/strict'
import {excerptDatabase} from './excerpt-db.mjs'
import {libraryScope,compareLibrary} from '../../yw-cloud-library.mjs'

const entryId='adbe7c93-7327-41cd-a68f-d9ee54989c7b'
const bookId='0301a75b-317a-47c6-9411-0dc7a53ac890'
const old='塔頂的鐘只在週日響。',current='塔頂的鐘每天傍晚響。'
function version(t,earlier){
  const {db,host,c,events}=excerptDatabase(t)
  c.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)')
  const entry={id:entryId,enabled:true,title:'報時',keys:'PRIVATE_KEY',category:'地理',content:earlier?old:current}
  const book={id:bookId,title:'岸邊的鐘樓',enabled:true,entries:[entry]}
  const data={books:[book],revision:earlier?1:3,testCases:[{line:'PRIVATE_TEST'}]}
  const store=()=>db.run("INSERT OR REPLACE INTO settings VALUES('world.studio',?)",JSON.stringify(data))
  store()
  return {db,host,c,events,book,entry,data,store}
}
function fixture(t){
  const local=version(t,false),latest=version(t,false),earlier=version(t,true)
  const scope=()=>libraryScope(local.host,latest.db)
  const plan=()=>compareLibrary(local.host,earlier.db,12,scope())
  return {local,latest,earlier,plan,scope}
}

test('plain text only, deduplicated by identity and content even after renames',t=>{
  const {plan,local,earlier}=fixture(t)
  earlier.book.title='過去的書名'
  earlier.entry.title='舊標題'
  earlier.store()
  const before=local.db.get("SELECT value FROM settings WHERE key='world.studio'").value
  const p=plan()
  assert.equal(p.entries.length,1)
  const r=p.entries[0]
  assert.equal(r.local.title,'岸邊的鐘樓 · 報時')
  assert.equal(r.local.text,current)
  assert.equal(r.remote.text,old)
  for(const token of ['舊標題','過去的書名','PRIVATE_',bookId,entryId])assert.ok(!JSON.stringify(p).includes(token))
  assert.equal(r.title,'Worldbook 001.txt')
  assert.throws(()=>p.apply([r.stamp],false,true),{code:'SAVE_STALE'})
  r.remote.text='altered preview'
  assert.deepEqual(p.apply([r.stamp]),{files:1,tasks:0})
  assert.equal(p.current(),false)
  const file=local.db.get("SELECT title,body FROM os_documents WHERE kind='text'")
  assert.equal(file.title,r.title)
  assert.equal(file.body,old)
  assert.equal(local.db.get("SELECT value FROM settings WHERE key='world.studio'").value,before)
  assert.throws(()=>p.apply([r.stamp]),{code:'SAVE_STALE'})
  local.book.title='新的書名'
  local.store()
  assert.equal(plan().entries.length,0)
  local.db.run('UPDATE os_documents SET removed=99999')
  assert.equal(plan().entries.length,0)
  assert.equal(local.events.length,1)
})

test('skip entries restricted or disabled in any one copy, even if an ID still matches',t=>{
  const store=fixture(t)
  for(const side of ['earlier','latest','local']){
    const s=store[side]
    for(const thing of ['book','entry']){
      const x=s[thing],base=structuredClone(x)
      for(const [key,value] of [['id','old-name'],['title','SECRET'],['enabled',false],['enabled',1],
          ['deleted',true],['locked',true],['imported',true],['hidden',true],['private',true],
          ['character','sail'],['conversation','chat'],['dream','d'],['dreamKind','night'],['line','forest']]){
        x[key]=value
        s.store()
        assert.equal(store.plan().entries.length,0,side+' '+thing+' '+key)
        if(key in base)x[key]=base[key]
        else delete x[key]
      }
    }
    for(const [key,value] of [['content','SECRET'],['content','a'.repeat(4001)],['content','\u202e正文'],
        ['place','北門'],['chapter',1],['weather','雨'],['after','12:30']]){
      const orig=s.entry[key]
      s.entry[key]=value
      s.store()
      assert.equal(store.plan().entries.length,0,side+' '+key)
      s.entry[key]=orig
    }
    s.book.entries.push({...s.entry,deleted:true})
    s.store()
    assert.equal(store.plan().entries.length,0)
    s.book.entries.pop()
    s.data.books.push({...s.book,enabled:false,entries:[]})
    s.store()
    assert.equal(store.plan().entries.length,0)
    s.data.books.pop()
    s.store()
    assert.equal(store.plan().entries.length,1)
  }
})

test('switching identity, changing the current entry or withdrawing access stops an open picker',t=>{
  for(const update of [
    s=>{s.host.current=()=>false},s=>{s.entry.enabled=false},s=>{s.entry.content='已更新'},
    s=>{s.book.character='sail'},s=>{s.data.revision++},s=>{s.host.allow=()=>false}
  ]){
    const {local,plan}=fixture(t)
    const p=plan()
    const [row]=p.entries
    assert.equal(p.current(),true)
    update(local)
    local.store()
    assert.equal(p.current(),false)
    assert.throws(()=>p.apply([row.stamp]),{code:'SAVE_STALE'})
    assert.deepEqual(local.events,[])
  }
})

test('a missing library, malformed settings, oversized books and unchanged text cannot reveal content',t=>{
  const {earlier,plan}=fixture(t)
  earlier.entry.content=current
  earlier.store()
  assert.equal(plan().entries.length,0)
  earlier.db.run("DELETE FROM settings WHERE key='world.studio'")
  assert.equal(plan().entries.length,0)
  earlier.data.books[0].entries=Array(20001).fill({})
  earlier.store()
  assert.throws(plan,{code:'SAVE_MERGE_LIMIT'})
  for(const raw of ['not JSON','{}','[1]','{"revision":1,"books":[null]}']){
    earlier.db.run('UPDATE settings SET value=?',raw)
    assert.throws(plan,{code:'SAVE_CORRUPT'})
  }
  earlier.c.exec("DROP TABLE settings; CREATE VIEW settings AS SELECT 'world.studio' key,'{}' value")
  assert.throws(plan,{code:'SAVE_OLD'})
})

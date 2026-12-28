// Exercise the bundled schema and transaction code on disposable SQLite
// files. Keep the historical layouts frozen independently of fresh DDL.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const schema=source.indexOf('ECA = `')
const store=source.indexOf('class dCA {',schema)
const end=source.indexOf('\nQCA.push(',store)
assert.ok(schema>0&&store>schema&&end>store)
const legacy=`CREATE TABLE IF NOT EXISTS footprints (
  id TEXT PRIMARY KEY, character_id TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'event',           -- event | fact | preference | promise
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '',               -- 這件事「現在」的狀態
  importance INTEGER NOT NULL DEFAULT 3,
  hits INTEGER NOT NULL DEFAULT 0,
  last_hit_at INTEGER,
  pinned INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'chat',          -- chat | import | user | call
  source_message_id TEXT,
  retracted_at INTEGER,
  superseded_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pay_drafts (
  id TEXT PRIMARY KEY, at INTEGER NOT NULL, amount REAL NOT NULL, dir TEXT NOT NULL DEFAULT 'out', cat TEXT NOT NULL, title TEXT NOT NULL, char_id TEXT, msg_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY, author_type TEXT NOT NULL, author_id TEXT NOT NULL,
  content TEXT NOT NULL, mood TEXT, likes TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY, character_id TEXT, content TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stickers_ai (
  id TEXT PRIMARY KEY, character_id TEXT, name TEXT NOT NULL, meaning TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS unresolved (
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL, content TEXT NOT NULL,
  due_at INTEGER, created_at INTEGER NOT NULL, closed_at INTEGER
);`
const seed=`
  INSERT INTO footprints(id,kind,title,created_at) VALUES('f','post','舊足跡',10);
  INSERT INTO memories(id,character_id,content,created_at) VALUES('m','r','舊記憶',11);
  INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('p','character','r','舊貼文',12);
  INSERT INTO rules(id,content,created_at) VALUES('r','舊規則',13);
  INSERT INTO stickers_ai(id,name,url,created_at) VALUES('s','貼圖','local',14);
  INSERT INTO unresolved(id,character_id,content,created_at) VALUES('u','r','待處理',15);
  INSERT INTO pay_drafts(id,at,amount,cat,title) VALUES('d',16,0,'test','舊紀錄');
`
const tables=[...legacy.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map(m=>m[1])
const database=()=>{
  const db=new DatabaseSync(':memory:')
  const all=sql=>db.prepare(sql).all()
  const run=sql=>db.exec(sql)
  const events=[]
  let failAt=0,adds=0
  class FIA {
    exec(sql){
      if (/^ALTER TABLE/i.test(sql)) {
        events.push('add')
        if (++adds===failAt) throw Error('interrupted')
      }else if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql)) events.push(sql)
      else if (/^PRAGMA /.test(sql)) return
      run(sql)
    }
    prepare(sql){return db.prepare(sql)}
    initDeviceSettings(){events.push('device')}
  }
  const ctx={FIA,window:{}}
  vm.runInNewContext('const '+source.slice(schema,end)+'\n'+
    [...source.matchAll(/^QCA\.push\((\[.*?\])\);/gm)].map(m=>m[0]).join('\n')+
    '\nthis.open=()=>new dCA(":memory:")',ctx)
  const describe=()=>({
    columns:tables.map(name=>all('PRAGMA table_info('+name+')')),
    objects:all("SELECT type,name,sql FROM sqlite_schema WHERE type IN ('trigger','index') ORDER BY type,name"),
    rows:tables.map(name=>all('SELECT * FROM '+name)),
    check:all('PRAGMA integrity_check')
  })
  function open(at=0) {
    events.length=0
    failAt=at
    adds=0
    ctx.open()
    return events.slice()
  }
  return {run,open,describe,events,close:()=>db.close()}
}
const first=database(),old=database()
try{
  const noAdds=['BEGIN','COMMIT','device']
  assert.deepEqual(first.open(),noAdds,'new profiles must not replay ALTERs')
  first.run(seed)
  const expected=first.describe()
  assert.equal(expected.check[0].integrity_check,'ok')
  old.run(legacy+seed)
  const before=old.describe()
  assert.throws(()=>old.open(7),/interrupted/)
  assert.deepEqual(old.events,['BEGIN',...Array(7).fill('add'),'ROLLBACK'])
  assert.deepEqual(old.describe(),before,'failed migration left a schema or data change')
  const migrated=old.open()
  assert.equal(migrated.filter(k=>k==='add').length,40)
  assert.deepEqual(old.describe(),expected,'new and migrated databases differ')
  assert.deepEqual(old.open(),noAdds)
  assert.deepEqual(old.describe(),expected,'reopening lost or rewrote data')
  console.log('✓ seven legacy tables, 40 persisted column migrations, rollback and retry, identical indexes, triggers and rows')
}finally{first.close();old.close()}

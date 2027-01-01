// Use production selectors and migration statements. The plans should stay
// bounded even before the local SQLite database has ANALYZE statistics.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const section=(a,b,offset=0)=>{
  const i=src.indexOf(a,offset),j=src.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,a);
  return src.slice(i,j);
};
const db=new DatabaseSync(':memory:');
const actors=[],probe={rows:[],sql:[]};
const raw={
  exec:s=>db.exec(s),
  all:(s,...args)=>{
    probe.sql.push([s,args]);
    const result=db.prepare(s).all(...args);
    probe.rows.push(result.length);
    return result;
  }
};
// Start from an older wallet as well. Its kind column must precede
// creation of the partial request index, even on a second opening.
const wallet=[...src.matchAll(/\["pay_drafts",\s*"[^"]+",\s*"[^"]+"\]/g)].map(m=>JSON.parse(m[0]));
assert.deepEqual(wallet.map(x=>x[1]),['kind','note','expires_at','done_at','src']);
const category=src.match(/\["stickers_ai",\s*"cat_id",\s*"[^"]+"\]/);
assert.ok(category);
const ctx={raw,QCA:[['unresolved','source_message_id','TEXT'],...wallet,JSON.parse(category[0])],ec:r=>r,pS:'dream',
  ywMP:()=>({longTerm:true}),ywMemoryChanged:(e,id)=>actors.push(id)};
vm.runInNewContext([
  section('function ywHiddenSourceMeta(', 'class dCA {'),
  'class Store {',
  section('get inactiveMemorySource()', '  constructor(',src.indexOf('class dCA {')),
  section('  migrate() {','  all(A, ...t)',src.indexOf('class dCA {')),
  '} this.store=Object.assign(new Store(),{raw,all:raw.all});',
  section('function yJ(e)', 'function s$(e)'),
  section('function ywRecallRows(', 'function Gm('),
  section('function pc(e, A, manage=', 'function Um('),
  section('function ywSourceChanged(', 'function ywPMSheet(')
].join('\n'),ctx);
const store=ctx.store,app={db:store};
try {
  db.exec(`CREATE TABLE characters(id TEXT PRIMARY KEY,kind TEXT NOT NULL,pinned INTEGER,data TEXT,created_at INTEGER);
    CREATE TABLE conversations(id TEXT PRIMARY KEY,type TEXT,members TEXT,settings TEXT);
    INSERT INTO conversations VALUES('room','direct','["A"]','{}');
    CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,meta TEXT,turn_id TEXT,variant INT,deleted_at INT,created_at INT);
    CREATE TABLE turns(id TEXT PRIMARY KEY,active_variant INT);
    CREATE TABLE pay_drafts(id TEXT PRIMARY KEY,char_id TEXT,at INTEGER,status TEXT DEFAULT 'pending');
    INSERT INTO pay_drafts(id,char_id,at) VALUES('prior','A',9876);
    CREATE TABLE memories(id TEXT PRIMARY KEY,character_id TEXT,source_message_id TEXT,created_at INT,
      kind TEXT,state TEXT,pinned INT,retracted_at INT,superseded_by TEXT,scope TEXT);
    CREATE INDEX idx_memories_char ON memories(character_id,retracted_at);
    CREATE TABLE stickers_ai(id TEXT PRIMARY KEY,character_id TEXT,name TEXT NOT NULL,meaning TEXT NOT NULL DEFAULT '',url TEXT NOT NULL,created_at INTEGER NOT NULL);
    INSERT INTO stickers_ai(id,name,url,created_at) VALUES('original','雲','/cloud.png',1);
    CREATE TABLE rules(id TEXT PRIMARY KEY,character_id TEXT,content TEXT,created_at INT,source TEXT,ooc_room TEXT,ooc_message TEXT);
    CREATE TABLE unresolved(id TEXT PRIMARY KEY,character_id TEXT,content TEXT,created_at INT,due_at INT,closed_at INT);
    WITH RECURSIVE n(k) AS (VALUES(1) UNION ALL SELECT k+1 FROM n WHERE k<20000)
      INSERT INTO messages SELECT 's'||k,'room','{}',NULL,0,NULL,k FROM n;
    ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
    ALTER TABLE messages ADD COLUMN sender TEXT NOT NULL DEFAULT 'user';
    INSERT INTO memories(id,character_id,source_message_id,created_at,kind,state,pinned,retracted_at,superseded_by) SELECT 'm'||created_at,'A',id,created_at,'event','',0,NULL,NULL FROM messages;
    INSERT INTO unresolved SELECT 'u'||created_at,'A','讀書會',created_at,NULL,NULL FROM messages;
  `);
  store.migrate();
  store.migrate();
  assert.equal(db.prepare("SELECT kind FROM pay_drafts WHERE id='prior'").get().kind,'bill');
  // The original sticker must remain uncategorized after both migrations.
  assert.equal(db.prepare("SELECT cat_id FROM stickers_ai WHERE id='original'").get().cat_id,null);
  const categoryPlan=db.prepare("EXPLAIN QUERY PLAN SELECT id FROM stickers_ai WHERE cat_id=? ORDER BY created_at,id").all('pack');
  assert.ok(categoryPlan.some(row=>row.detail.includes('idx_sticker_category')));
  assert.ok(!categoryPlan.some(row=>row.detail.includes('TEMP B-TREE')));
  const lookup=db.prepare("EXPLAIN QUERY PLAN SELECT * FROM pay_drafts WHERE kind='request' AND char_id='A' ORDER BY at DESC").all();
  assert.ok(lookup.some(row=>row.detail.includes('idx_pay_request_by_char')));
  db.exec("UPDATE unresolved SET source_message_id='s'||created_at");
  db.exec("INSERT INTO memory_inputs SELECT 'm'||created_at,id,conversation_id,created_at,0 FROM messages");
  const result={};
  function measure(label,fn) {
    probe.sql.length=0;
    probe.rows.length=0;
    const value=fn();
    const plan=probe.sql.flatMap(([query,args])=>db.prepare('EXPLAIN QUERY PLAN '+query).all(...args)
      .map(x=>x.detail).filter(s=>/\b(?:SCAN|SEARCH) (?:memories|unresolved|mi)\b|USE TEMP B-TREE/.test(s)));
    result[label]={rows:probe.rows.slice(),plan};
    return value;
  }
  measure('flag',()=>ctx.ywSourceChanged(app,{members:['B']},'s105'));
  const one=measure('fact',()=>ctx.ywRecallRows(app,'A',['m20000','m20000','missing']));
  const eligible=measure('ordered',()=>ctx.ywRecallRows(app,'A'));
  assert.equal(eligible.length,20000);
  assert.equal(eligible[0].id,'m20000');
  assert.equal(eligible.at(-1).id,'m1');
  assert.ok(result.ordered.plan.some(s=>s.includes('idx_memories_recall')));
  assert.ok(!result.ordered.plan.some(s=>s.includes('USE TEMP B-TREE')));
  const hook=measure('hook',()=>ctx.pc(app,'A',false,['u20000','u20000','missing']));
  const recent=measure('schedule',()=>ctx.pc(app,'A',false,null,-5));
  const open=measure('tidy',()=>ctx.pc(app,'A',false,null,30));
  console.log(JSON.stringify(result));
  assert.deepEqual(actors.sort(),['A','B']);
  assert.deepEqual(Array.from(one,m=>m.id),['m20000']);
  assert.deepEqual(Array.from(hook,m=>m.id),['u20000']);
  assert.deepEqual(Array.from(recent,m=>m.createdAt),[20000,19999,19998,19997,19996]);
  assert.equal(open.length,30);
  assert.equal(open.at(-1).createdAt,30);
  assert.ok(result.flag.plan.some(s=>/SEARCH memories .*source_message_id=\?/.test(s)));
  assert.ok(result.flag.plan.some(s=>/SEARCH unresolved .*source_message_id=\?/.test(s)));
  assert.ok(result.flag.plan.some(s=>/SEARCH mi .*idx_memory_inputs_message/.test(s)));
  assert.ok(result.fact.plan.some(s=>/SEARCH mi .*PRIMARY KEY/.test(s)));
  assert.ok(Object.values(result).every(r=>!r.plan.some(s=>/SCAN mi\b/.test(s))));
  assert.ok(result.fact.plan.some(s=>/SEARCH memories .* \(id=\?\)/.test(s)));
  assert.ok(result.hook.plan.some(s=>/SEARCH unresolved .* \(id=\?\)/.test(s)));
  for(const item of [result.schedule,result.tidy])
    assert.ok(item.plan.some(s=>/SEARCH unresolved .*character_id=\?/.test(s)));
  db.exec("UPDATE messages SET meta='{\"noMem\":123}' WHERE id='s20000'");
  assert.equal(ctx.ywRecallRows(app,'A',['m20000']).length,0);
  assert.equal(ctx.pc(app,'A',false,['u20000']).length,0);
  assert.equal(ctx.pc(app,'A',false,null,-5)[0].createdAt,19999);
  assert.equal(ctx.pc(app,'A',false,['u20000','u19999'])[0].id,'u19999');
  assert.equal(ctx.pc(app,'B',false,['u19999']).length,0);
  assert.equal(ctx.ywRecallRows(app,'B',['m19999']).length,0);
  console.log('✓ 舊表重複升級，兩萬筆記憶與兩萬個未完事項下，來源和指定 ID 都走索引，日程與整理在資料庫端限量');
} finally {db.close();}

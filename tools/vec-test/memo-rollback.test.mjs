// Reuse the shipped synchronous SQLite handlers. Count statements at the
// database boundary so timing noise cannot hide a query per deleted line.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
const code=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const between=(start,end)=>{
  const a=code.indexOf(start),b=code.indexOf(end,a+start.length);
  assert.ok(a>0&&b>a,start);
  return code.slice(a,b);
};
const schema=code.includes('CREATE TABLE IF NOT EXISTS memory_inputs (')
  ? between('CREATE TABLE IF NOT EXISTS memory_inputs (','`);'):'';
function run(n,mode='rollback',fail=''){
  const raw=new DatabaseSync(':memory:');
  try{
    const ids=[],invalidations=[],notices=[];
    const ctx={Xn:()=>({id:'room',members:['A']}),ywSourceChanged:()=>invalidations.push(1)};
    vm.runInNewContext(between('function onA(e, A) {','async function jx(e, A) {')+between('function ywKeepMemories(','// 真的刪掉：訊息、版本'),ctx);
    let statements=0;
    const db={
      tx(fn){
        raw.exec('BEGIN');
        try {const out=fn();raw.exec('COMMIT');return out;}
        catch(e){raw.exec('ROLLBACK');throw e;}
      },
      run(q,...args){statements++;return raw.prepare(q).run(...args);},
      all(q,...args){statements++;return raw.prepare(q).all(...args);},
      get(q,...args){statements++;return raw.prepare(q).get(...args);},
      visibleSourceFor:()=>'',setSetting(){}
    };
    const e={db,now:()=>new Date(70000),bus:{publish:event=>{notices.push(1);ids.push(...event.ids);}}};
    raw.exec(`CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,created_at INTEGER,deleted_at INTEGER,content TEXT,meta TEXT,kind TEXT DEFAULT 'text');
      CREATE TABLE unresolved(id TEXT PRIMARY KEY,source_message_id TEXT);
      CREATE INDEX msg ON messages(conversation_id,created_at);
      CREATE TABLE memories(id TEXT PRIMARY KEY,character_id TEXT,source_message_id TEXT,retracted_at INTEGER);
      CREATE INDEX mem ON memories(source_message_id,character_id) WHERE source_message_id IS NOT NULL;
      CREATE TABLE threads(conversation_id TEXT PRIMARY KEY);
      CREATE TABLE settings(key TEXT PRIMARY KEY);
      CREATE TABLE conversations(id TEXT PRIMARY KEY,last_read_at INTEGER,settings TEXT);
      CREATE TABLE jobs(id TEXT PRIMARY KEY,status TEXT,payload TEXT);
      CREATE INDEX idx_jobs_due ON jobs(status);
      ${schema}
      INSERT INTO messages(id,conversation_id,created_at,deleted_at,content,meta) VALUES('start','room',0,NULL,'先前','{}'),('other','different',3,NULL,'另一段','{}'),('gone','room',6,8,'已刪除','{}');
      WITH RECURSIVE numbers(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM numbers WHERE x<${n})
        INSERT INTO messages(id,conversation_id,created_at,deleted_at,content,meta) SELECT 's'||x,'room',x,NULL,'閱讀','{}' FROM numbers;
      INSERT INTO memories SELECT 'm'||id,'A',id,NULL FROM messages;
      INSERT INTO memories VALUES('independent','A',NULL,NULL),('retired','A','s1',5);
      INSERT INTO jobs SELECT 'j'||id,'pending',json_object('sourceMessageId',id) FROM messages;
      INSERT INTO jobs VALUES('active','running','{"sourceMessageId":"s1"}'),('anonymous','pending','{}');
      INSERT INTO conversations VALUES('room',NULL,'{"sealAt":3,"sealMem":true,"think":true}');
      INSERT INTO threads VALUES('room');
      INSERT INTO settings VALUES('chat:manual:room');`);
    if(schema) raw.exec(`INSERT INTO memories VALUES('selected','A','start',NULL);
      INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at)
        VALUES('selected','start','room',0,0),('selected','s1','room',1,0);`);
    if(fail){
      const [table,col,key]=({line:['messages','deleted_at','s1'],memory:['memories','retracted_at','ms1'],job:['jobs','status','js1']})[fail];
      raw.exec(`CREATE TRIGGER interrupted BEFORE UPDATE OF ${col} ON ${table} WHEN OLD.id='${key}' BEGIN SELECT RAISE(IGNORE); END;`);
    }
    let error=false;
    try {
      if(mode==='rollback')ctx.onA(e,'start');
      else ctx.ywWipeConv(e,'room',{forget:mode==='forget'});
    }catch{error=true;}
    const count=q=>raw.prepare('SELECT count(*) n FROM '+q).get().n;
    const state={n,mode,statements,notices:notices.length,invalidations:invalidations.length,error,emitted:ids.length,
      linked:count("memories WHERE id IN (SELECT 'ms'||x.value FROM json_each('[1,2,3]') x) AND source_message_id IS NOT NULL"),settings:raw.prepare("SELECT settings FROM conversations WHERE id='room'").get().settings,
      deleted:count('messages WHERE deleted_at=70000'),retracted:count('memories WHERE retracted_at=70000'),
      cancelled:count("jobs WHERE status='cancelled'"),preserved:count("jobs WHERE id IN ('active','jother','anonymous') AND status!='cancelled'")===3&&
        count("memories WHERE (id IN ('mother','independent') AND retracted_at IS NULL) OR (id='retired' AND retracted_at=5)")===3&&
        count("messages WHERE id='other' AND deleted_at IS NULL AND content='另一段'")===1};
    return state;
  }finally{raw.close();}
}
const rows=[run(20),run(2400),run(2400,'wipe'),run(2400,'forget')];
const failures=['line','memory','job'].map(f=>run(20,'rollback',f));
console.log(JSON.stringify({rows,failures}));
for(const r of rows){
  const more=r.mode==='rollback'?0:1;
  assert.ok(r.preserved&&!r.error&&r.notices===1&&r.invalidations===1);
  assert.equal(r.emitted,r.n+more);
  assert.equal(r.deleted,r.n+more);
  assert.equal(r.retracted,r.mode==='wipe'?0:r.n+1+more*2);
  assert.equal(r.cancelled,r.n+more*2);
  assert.ok(r.statements<=16);
  // 只清聊天：留下的記憶脫離來源，TA 才真的還想得起來；封檔線歸零，別的設定不動
  if(r.mode==='wipe')assert.equal(r.linked,0);
  if(more)assert.equal(r.settings,'{"think":true}');
}
assert.equal(rows[0].statements,rows[1].statements);
for(const r of failures){
  assert.ok(r.error&&r.preserved);
  assert.equal(r.deleted+r.retracted+r.cancelled+r.invalidations+r.notices+r.emitted,0);
}
console.log('✓ 2,400 則回溯使用固定次數的 SQL，清空與忘記分開核對，任一步驟被略過會回滾');

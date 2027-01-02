// Execute the shipped SQL and turn filters against an isolated SQLite database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import humanSense from '../../yw-human-sense.js';
const app=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const vec=readFileSync(new URL('../../os/vecmem.js',import.meta.url),'utf8');
function section(text,start,stop){
  const i=text.indexOf(start),j=text.indexOf(stop,i+start.length);
  assert.ok(i>=0 && j>i,start);
  return text.slice(i,j);
}

const sql=new DatabaseSync(':memory:');
sql.exec(`CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT, created_at INT, sender TEXT, content TEXT,
    kind TEXT DEFAULT 'text', deleted_at INT, turn_id TEXT, variant INT, meta TEXT);
  CREATE TABLE turns(id TEXT PRIMARY KEY, active_variant INT);
  CREATE TABLE conversations(id TEXT PRIMARY KEY,type TEXT,members TEXT,settings TEXT);
  INSERT INTO conversations VALUES('chat','direct','["A"]','{}');
  INSERT INTO conversations VALUES('different','direct','["B"]','{}');
  CREATE TABLE memories(id TEXT PRIMARY KEY,character_id TEXT,source TEXT,source_message_id TEXT,content TEXT,kind TEXT,
    pinned INT,state TEXT,created_at INT,flash_at INT,importance INT,retracted_at INT,superseded_by TEXT,scope TEXT,
    title TEXT,brief TEXT,kwords TEXT,image_name TEXT);
  INSERT INTO turns VALUES('t',1);`);
sql.exec(section(app,'CREATE TABLE IF NOT EXISTS memory_inputs (','`);'));
const db={
  all:(q,...args)=>sql.prepare(q).all(...args),
  memorySourceFilter:vm.runInNewContext(
    section(app,'function ywHiddenSourceMeta(', 'class dCA {')+
    '(new class {'+section(app,'get memorySourceFilter()', '  constructor(')+'}).memorySourceFilter')
};
const ctx={
  YWHumanSense:humanSense,
  APP:{db},q1:(q,...args)=>sql.prepare(q).get(...args),qa:db.all,jp:JSON.parse,str:String,
  secretOk:v=>v,pS:'dream',ec:m=>m,ywMP:e=>({longTerm:e.enabled})
};
vm.runInNewContext([
  section(app,'function yJ(e)', 'function s$(e)'),
  section(app,'function ywPMKeep(', 'function ywPMVoice('),
  section(app,'function ywRecallRows(', 'function Gm('),
  section(app,'const ywRecallVersions =', 'function ywPMSheet('),
  section(app,'function ywMemoryChanged(', 'function l$('),
  section(app,'function ywTurnMems(', '// 選項卡：'),
  section(vec,'function msgText(', '// 這位角色的一對一對話'),
  section(vec,'function neighbor(', 'var GRP')
].join('\n'),ctx);
const runtime={db,enabled:true,bus:{publish(){}}};
const message=sql.prepare(`INSERT INTO messages (id,conversation_id,created_at,sender,content,deleted_at,turn_id,variant,meta)
  VALUES(?,?,?,?,?,?,?,?,?)`);
const save=sql.prepare('INSERT INTO memories(id,character_id,source,source_message_id,content,kind,pinned,state,created_at,flash_at,importance,retracted_at,superseded_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
const ids=['active','other','quiet','recall','draft','old','archived','removed','branch','dream','visit','broken','hidden','rejected','forgot','error','invalid'];
for(const id of ids){
  message.run(id,'chat',20,'user','我喜歡這本書',id==='removed'?30:null,'t',id==='branch'?0:1,
    id==='broken'?'{' : JSON.stringify({
      quiet:{noMem:123},recall:{recalled:true},visit:{visit:'v'},hidden:{hidden:true},
      rejected:{rejected:true},forgot:{forgot:1},error:{error:1},invalid:[]
    }[id]||{}));
  save.run(id,id==='other'?'B':'A','keep',id,`說：「${id}」（對方特地收藏了這句話）`,
    id==='dream'?'dream':'milestone',1,id==='draft'?'待你同意':'',20,null,2,
    id==='archived'?21:null,id==='old'?'active':null);
}
save.run('independent','A','user',null,'我喜歡圖書館','preference',0,null,10,null,3,null,null);
message.run('elsewhere','different',20,'user','不屬於這位角色的對話',null,null,0,'{}');
save.run('wrong-link','A','chat','elsewhere','錯誤來源','fact',0,'',20,null,3,null,null);
const rows=()=>Array.from(ctx.ywRecallRows(runtime,'A'),m=>m.id);
assert.deepEqual(rows(),['active','independent']);
assert.deepEqual(Array.from(await ctx.activeMems('A'),m=>m.id),rows());
assert.deepEqual(Array.from(ctx.ywPMKeep(runtime,'A')),['active']);
for (const field of ['title','brief','kwords','image_name']) {
  sql.prepare(`UPDATE memories SET ${field}=? WHERE id='active'`).run('（心想：私下的念頭）');
  assert.equal(ctx.ywPMKeep(runtime,'A').length,0,field);
  sql.exec(`UPDATE memories SET ${field}=NULL WHERE id='active'`);
}
assert.deepEqual(Array.from(ctx.ywPMKeep(runtime,'A')),['active']);
// 「只有我看得到」：關鍵字、向量索引、語氣例句都拿不到
sql.exec("UPDATE memories SET scope='me' WHERE id IN ('active','independent')");
assert.deepEqual(rows(),[]);
assert.deepEqual(Array.from(await ctx.activeMems('A'),m=>m.id),[]);
assert.equal(ctx.ywPMKeep(runtime,'A').length,0);
sql.exec("UPDATE memories SET scope='all' WHERE id='active'; UPDATE memories SET scope=NULL WHERE id='independent'");
assert.deepEqual(rows(),['active','independent']);
sql.exec(`UPDATE conversations SET settings='{"sealAt":20}' WHERE id='chat'`);
assert.deepEqual(rows(),['independent']);
sql.exec(`UPDATE conversations SET settings='{}' WHERE id='chat'`);
runtime.enabled=false;
assert.equal(ctx.ywPMKeep(runtime,'A').length,0);
assert.equal(rows().length,0);
runtime.enabled=true;
sql.prepare("UPDATE messages SET meta=? WHERE id='active'").run('{"noMem":123}');
assert.deepEqual(rows(),['independent']);
assert.deepEqual(Array.from(await ctx.activeMems('A'),m=>m.id),rows());
assert.equal(ctx.ywPMKeep(runtime,'A').length,0);
console.log('✓ 本機記憶、向量索引與語氣例句遵守來源權限和當前分支');

const add=(id,at,sender,meta='{}',variant=1)=>message.run(id,'direct',at,sender,'我們去圖書館',null,'t',variant,meta);
const near=(at,sender,seal=0,before=99)=>ctx.neighbor({type:'msg',at,sender,conv:'direct'},'A',seal,before)?.id;
add('first',1,'user');
add('next',2,'user');
add('inactive',3,'A','{}',0);
add('answer',4,'A');
add('neighbor-blocked',5,'user','{"noMem":1}');
add('last',6,'A');
assert.equal(near(1,'user'),undefined);
assert.equal(near(2,'user'),'answer');
assert.equal(near(2,'user',0,4),undefined);
assert.equal(near(4,'A'),'next');
assert.equal(near(4,'A',2),undefined);
assert.equal(near(6,'A'),undefined);
const ticket=ctx.ywRecallGuard(db,'A');
const trace={current:ticket,refs:[{t:'我們去圖書館',id:'m'}],valid:()=>true,vector:[{line:'- 借書日期',type:'mem',id:'v'}]};
const visible=()=>Object.values(ctx.ywTurnMems(trace,'圖書館的書').memIds);
assert.deepEqual(visible(),['m','v']);
ctx.ywMemoryChanged(runtime,'B');
assert.deepEqual(visible(),['m','v']);
ctx.ywMemoryChanged(runtime,'A');
assert.deepEqual(visible(),[]);
assert.ok(ctx.ywRecallGuard(db,'A')());
assert.equal(ticket(),false);
sql.close();
console.log('✓ 前後句不跨輪次或時限，修改記憶只撤銷同角色的舊引用');

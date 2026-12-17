// Real SQLite, generated characters, no model service.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const A=require('../../yw-angel.js');
const R=require('../../yw-angel-room.js');

function setup(t,n=1) {
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  raw.exec('CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const db={
    raw, run:(q,...p)=>raw.prepare(q).run(...p), get:(q,...p)=>raw.prepare(q).get(...p),
    all:(q,...p)=>raw.prepare(q).all(...p), getSetting(k,def){const r=this.get('SELECT value FROM settings WHERE key=?',k);return r?JSON.parse(r.value):def;},
    setSetting(k,v){this.run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)',k,JSON.stringify(v));},
    tx(fn){raw.exec('BEGIN');try{const r=fn();raw.exec('COMMIT');return r;}catch(e){raw.exec('ROLLBACK');throw e;}}
  };
  let serial=0;
  const env={now:new Date(2026,11,18,15,0,0).getTime(),denied:new Set(),owner:true,requests:[],reads:[]};
  const cast=Array.from({length:n},(_,i)=>({id:'r'+i,name:'角色'+i,kind:'char',mine:true,likes:[]}));
  const D={db,id:p=>p+ ++serial,now:()=>env.now,cast:()=>cast,me:()=>({name:'使用者'}),
    worldTeams:()=>[],worldFriends:()=>[],rels:()=>[],bond:()=>0,
    bad:()=>false,crisis:()=>false,awake:()=>true,
    current:()=>env.owner,allowed:a=>!env.denied.has(a.id),
    schedule:id=>{env.reads.push(id);return '音樂練習';},
    life:()=>({ok:true,items:[],mood:null}),llm:()=>null};
  A.sync(D);
  const cfg=p=>A.setCfg(db,p);
  function start(){
    let resolve, ready;
    const wait=new Promise(ok=>ready=ok);
    D.llm=()=>({name:'local-fixture',stream(req){
      env.requests.push(req);
      const data=Object.fromEntries([...req.system.matchAll(/^(s\d+)｜(.+?)（共 (\d+) 句，依序由 (.+?) 說/mg)].map(m=>[m[1],m[4].split('→').map(w=>({who:w,text:'窗邊可以聽見鋼琴的旋律。',stance:'agree'}))]));
      const pending=new Promise(ok=>{resolve=()=>ok(JSON.stringify(data));});
      ready(req);
      return pending;
    }});
    const tick=A.tick(D,{force:true,timeout:2000});
    return {tick,request:Promise.race([wait,tick.then(x=>{throw Error('No request '+JSON.stringify(x));})]),finish:()=>resolve()};
  }
  return {D,env,db,cfg,start};
}

test('default off and unrecognised adapter fail closed even with a prior grant', async t=>{
  const {D,db,env,cfg}=setup(t);
  D.life=()=>({ok:true,items:[{id:'a',title:'秘密'}]});
  assert.equal(A.cfg(db).soul,false);
  await A.tick(D);
  cfg({soul:'true'});
  assert.equal(A.cfg(db).soul,false);
  await A.tick(D);
  cfg({soul:true});delete D.allowed;
  await A.tick(D);
  assert.deepEqual(env.reads,[]);
  assert.equal(db.get('SELECT count(*) n FROM an_posts').n,0);
});
test('role reads rotate with a 12 actor ceiling; no extra model calls',async t=>{
  const {D,db,env,cfg}=setup(t,31);
  cfg({soul:true,ai:false});env.denied.add('r13');
  const seen=[];
  for(let i=0;i<3;i++){
    env.reads=[];
    const a=await A.tick(D);
    assert.ok(env.reads.length<=12);assert.equal(a.ai,0);
    seen.push(...env.reads);
  }
  assert.equal(new Set(seen).size,30);
  assert.equal(seen.includes('r13'),false);
  assert.equal(db.get("SELECT count(*) n FROM an_posts WHERE kind='story'").n,30);
});
test('a blocked or muted actor never becomes a story or a life post while reading the schedule',async t=>{
  for (const kind of ['mute','block','freq','quiet','owner','role','abort']) {
    const {D,db,env,cfg}=setup(t);
    const controller=new AbortController();
    cfg({soul:true});
    D.life=()=>({ok:true,items:[{id:'i',title:'拍照'}]});
    D.schedule=async id=>{
      if(kind==='freq') cfg({freq:'off'});
      else if(kind==='quiet') cfg({quiet:{on:true,from:'14:00',to:'16:00'}});
      else if(kind==='owner') env.owner=false;
      else if(kind==='role') env.denied.add(id);
      else if(kind==='abort') controller.abort();
      else A.block(D,id,kind);
      return '閱讀與寫作';
    };
    await A.tick(D,{signal:controller.signal});
    assert.equal(db.get('SELECT count(*) n FROM an_posts').n,0,kind);
  }
});

for (const flag of ['soul','ai','quiet','freq','role','mute','block','live_open','live_cap','owner','clock']) {
  test('drop late simulated model output after '+flag+' revocation',async t=>{
    const {D,env,db,cfg,start}=setup(t);
    cfg({soul:true});
    const live=flag.startsWith('live');
    if(live) R.setLiveCfg(D,{auto:{on:true},dayCap:4});
    if(flag==='clock') cfg({quiet:{on:true,from:'15:01',to:'16:00'}});
    const job=start();
    const q=await job.request;
    assert.match(q.system,live?/開了一場 ANGEL.NET 直播/:/音樂練習/);
    assert.equal((await A.tick(D)).busy,true);
    if (flag==='owner') env.owner=false;
    else if(flag==='clock') env.now+=60000;
    else if(flag==='role'){
      env.denied.add('r0');A.review(db,'r0');env.denied.clear();
    } else if(['soul','ai'].includes(flag)) {cfg({[flag]:false});cfg({[flag]:true});}
    else if(flag==='quiet'){cfg({quiet:{from:'14:00',to:'16:00',on:true}});cfg({quiet:{on:false}});}
    else if(flag==='freq'){cfg({freq:'off'});cfg({freq:'normal'});}
    else if(live) {
      R.setLiveCfg(D,flag==='live_open'?{auto:{on:false}}:{dayCap:0});
      R.setLiveCfg(D,{auto:{on:true},dayCap:4});
    } else {A.block(D,'r0',flag);A.block(D,'r0','none');}
    if(!['owner','clock'].includes(flag)) assert.equal(q.signal.aborted,true);
    job.finish();const r=await job.tick;
    assert.equal(r.ai,0);
    assert.equal(env.requests.length,1);
    assert.equal(db.get("SELECT count(*) n FROM an_posts WHERE gen='ai'").n,0);
    assert.equal(db.get('SELECT count(*) n FROM an_rooms').n,0);
    assert.equal(db.get('SELECT count(*) n FROM an_notes').n,0);
    assert.equal(A.home(D,{}).model.used,1,'不要把已送出的請求退回每日用量');
  });
}
test('the same generated text succeeds when consent stays on',async t=>{
  const {D,db,cfg,start}=setup(t);
  cfg({soul:true});
  const job=start();
  const q=await job.request;
  A.review(db,'other');cfg({notify:false});assert.equal(q.signal.aborted,false);
  job.finish();const result=await job.tick;
  assert.equal(result.ai,1);
  assert.equal(db.get("SELECT count(*) n FROM an_posts WHERE gen='ai'").n,1);
});

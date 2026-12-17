// In-memory SQLite for ANGEL.NET integration checks.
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

export {A,R,setup};

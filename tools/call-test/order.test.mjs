// In-memory SQLite with the application's call handlers and deliberately
// delayed model promises. No account, credit or real provider is used.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const between=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a);
  return source.slice(a,b);
};
const pending=[],cards=[],memories=[],stores=[];
const context={
  AbortController,st:(x,fallback)=>x==null?fallback:JSON.parse(x),cv:String,Wi(){},ywCrOn:()=>false,ywCallMark(){},ywTouchCtx(){},ywMP:()=>({longTerm:true}),
  Rt:()=>({id:'chat'}),ot:()=>({nickname:'測試'}),zA:()=>null,
  Et(e,m){cards.push(m.meta.callId);},
  // Hangup now goes through the privacy-checked note writer. Its policy
  // permutations have a separate test in notes.test.mjs.
  ywMainRow:db=>db.get("SELECT settings FROM conversations WHERE id='chat'"),
  ywPMSecret:text=>text,ywSensHold:()=>false,ywMemoryChanged(){},
  ywMemPut(e,id,m,opts){memories.push({id,text:m.content,source:opts.source});return 'added';},
  OJ(e,c,text,ctrl){
    return new Promise(resolve=>pending.push({id:c.id,text,resolve,signal:ctrl?.ac.signal}));
  },
  cGA(c,write){return write({onAbort(fn){c.abort=fn;},async writeSSE(data){c.out.push(JSON.parse(data.data));}});}
};
const calls=runInNewContext([
  between('function ou(e, A) {','async function Kf('),
  between('/** 接起來的第一句（不是串流）','function ywCallRules('),
  between('function ywNoMemWhy(e, convId) {','// ───────── 悄悄話（12/12）：隨訊息'),
  between('/** 你拍的還沒送出去的照片','/** 通話留影：'),
  between('function ywCallReceipt(e, call, index) {','async function SAA('),
  '({get:ou,save:ru,dial:pAA,cancel:ywCancelDial,accept:wAA,say:yAA,stream:ywCallSay,end:DAA,decline:bAA,receipt:ywCallReceipt})'
].join('\n'),context);
const create=()=>{
  const sql=new DatabaseSync(':memory:');
  stores.push(sql);
  sql.exec(`CREATE TABLE collection(kind TEXT,id TEXT,data TEXT,created_at INTEGER,PRIMARY KEY(kind,id));
    CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
    CREATE TABLE conversations(id TEXT PRIMARY KEY,settings TEXT,type TEXT,members TEXT);`);
  return {now:()=>new Date(1000),db:{
    run:(query,...args)=>sql.prepare(query).run(...args),
    get:(query,...args)=>sql.prepare(query).get(...args),
    getSetting:()=>null
  }};
};
const add=(e,id,status='active')=>calls.save(e,{id,characterId:'c',status,createdAt:10,startedAt:15,kind:'user',transcript:[]});
const record=(e,id)=>calls.get(e,id).transcript.map(x=>x.text);
const jobs=id=>pending.filter(x=>x.id===id);
const last=id=>jobs(id).at(-1);
const stream=()=>({req:{raw:{signal:new AbortController().signal}},out:[]});
try {
  const e=create(),other=create(),report={};
  add(e,'reject','ringing');
  const answer=calls.accept(e,'reject'),second=calls.accept(e,'reject');
  await calls.decline(e,'reject');
  jobs('reject').forEach(x=>x.resolve('太遲'));
  await Promise.all([answer,second]);
  report.rejected={requests:jobs('reject').length,status:calls.get(e,'reject').status,
    stopped:!!last('reject').signal?.aborted,lines:record(e,'reject')};

  add(e,'pick','ringing');
  const both=[calls.accept(e,'pick'),calls.accept(e,'pick')];
  jobs('pick').forEach(x=>x.resolve('你好'));
  await Promise.all(both);
  report.pick={requests:jobs('pick').length,status:calls.get(e,'pick').status,lines:record(e,'pick')};

  add(e,'close');
  const late=calls.say(e,'close','收到');
  await Promise.all([calls.end(e,'close'),calls.end(e,'close')]);
  last('close').resolve('延遲回覆');
  const value=await late;
  report.closed={status:calls.get(e,'close').status,stopped:!!last('close').signal?.aborted,
    lines:record(e,'close'),value,cards:cards.filter(x=>x==='close').length,memories:memories.length};

  assert.equal(memories.length,0,'a previous device default never grants memory consent');
  context.localStorage={getItem:key=>key==='warmth.local.call.memory'?'on':null};
  e.db.run("INSERT INTO conversations(id,settings,type,members) VALUES('chat','{}','direct','[\"c\"]')");
  add(e,'consented');
  const consented=calls.say(e,'consented','記得這個測試');
  last('consented').resolve('好');
  await consented;await calls.end(e,'consented');
  assert.equal(memories.length,1,'explicit opt-in can save a note');
  assert.equal(memories[0].source,'call');
  assert.equal(memories[0].id,'c');
  assert.match(memories[0].text,/記得這個測試/);

  const hidden=create();
  hidden.db.run("INSERT INTO conversations(id,settings) VALUES('chat',?)",JSON.stringify({noRecall:true}));
  add(hidden,'noRecall');
  const detail=calls.say(hidden,'noRecall','不加入回憶');
  last('noRecall').resolve('好');await detail;await calls.end(hidden,'noRecall');
  assert.equal(memories.length,1,'the main conversation can block consent');

  // 聊天設成「只看不記」：掛斷照樣留通話卡片，但不寫進 TA 的記憶
  const quiet=create();quiet.db.run("INSERT INTO conversations(id,settings) VALUES('chat','{\"quiet\":true}')");
  add(quiet,'hush');const hush=calls.say(quiet,'hush','這句別記');last('hush').resolve('好');await hush;
  await calls.end(quiet,'hush');
  report.quiet={cards:cards.filter(x=>x==='hush').length,memories:memories.length};

  add(e,'next');add(other,'next');
  const old=calls.say(e,'next','第一句'),unrelated=calls.say(other,'next','另一個帳號');
  const newer=calls.say(e,'next','第二句');
  const [one,two,three]=jobs('next');
  three.resolve('較新的答案');two.resolve('獨立答案');one.resolve('舊的答案');
  await Promise.all([old,unrelated,newer]);
  report.ordered={lines:record(e,'next'),other:record(other,'next'),
    stopped:[!!one.signal?.aborted,!!two.signal?.aborted]};

  add(e,'mixed');
  const plain=calls.say(e,'mixed','先打字'),first=last('mixed');
  const req=stream(),next=calls.stream(req,e,'mixed',{text:'再說話'});
  last('mixed').resolve('最新回覆');
  await next;
  first.resolve('延遲');await plain;
  report.mixed={lines:record(e,'mixed'),stopped:!!first.signal?.aborted,done:req.out.filter(x=>x.done).length};

  add(e,'live');
  const outgoing=stream(),live=calls.stream(outgoing,e,'live',{text:'還在說話'});
  await calls.end(e,'live');
  last('live').resolve('太遲');await live;
  report.streamEnd={status:calls.get(e,'live').status,stopped:!!last('live').signal?.aborted,lines:record(e,'live')};

  add(e,'deleted');
  const stale=calls.say(e,'deleted','刪除前');
  await calls.end(e,'deleted');
  e.db.run("DELETE FROM collection WHERE kind='call' AND id=?",'deleted');
  last('deleted').resolve('遲到');await stale;
  report.recreated=!!calls.get(e,'deleted');

  add(e,'cancel');
  const ac=new AbortController();
  const aborted=calls.say(e,'cancel','已送出',ac.signal);
  ac.abort();
  last('cancel').resolve('已取消');await aborted;
  report.cancelled={lines:record(e,'cancel'),stopped:!!last('cancel').signal?.aborted};

  let receipt;
  context.YWCall={track(id,n,fn){ assert.equal(id,'partial');assert.equal(n,9);receipt=fn; }};
  add(e,'partial');
  const partial=calls.stream(stream(),e,'partial',{text:'說吧',playback:9});
  last('partial').resolve('前半段。未聽到。');
  await partial;
  assert.equal(receipt('前半段。'),true);
  assert.equal(receipt('重複'),false);
  await calls.end(e,'partial');
  assert.deepEqual([...record(e,'partial')],['說吧','前半段。——']);
  const earlier=calls.receipt(e,calls.get(e,'next'),2);
  const later=calls.say(e,'next','新的話輪');
  assert.equal(earlier('過時'),false);
  last('next').resolve('只留正確的內容');await later;
  assert.equal(record(e,'next').at(-1),'只留正確的內容');
  const result=JSON.parse(JSON.stringify(report));
  console.log(JSON.stringify(result));
  if(process.env.CALL_ORDER_OUT)writeFileSync(process.env.CALL_ORDER_OUT,JSON.stringify(result,null,2)+'\n');
  if(process.env.CALL_ORDER_BASELINE!=='1')assert.deepEqual(result,{
    rejected:{requests:1,status:'declined',stopped:true,lines:[]},
    pick:{requests:1,status:'active',lines:['你好']},
    closed:{status:'ended',stopped:true,lines:['收到'],value:'',cards:1,memories:0},
    quiet:{cards:1,memories:1},
    ordered:{lines:['第一句','第二句','較新的答案'],other:['另一個帳號','獨立答案'],stopped:[true,false]},
    mixed:{lines:['先打字','再說話','最新回覆'],stopped:true,done:1},
    streamEnd:{status:'ended',stopped:true,lines:['還在說話']},
    recreated:false,cancelled:{lines:['已送出'],stopped:true}
  });
  {
    // Re-use the actual handlers with real independent SQLite profiles.
    // The provider intentionally ignores abort to exercise the late path.
    let seq=0;
    const dials=[];
    const a=create(),b=create();
    context.Ze=prefix=>prefix+(++seq);
    context.zA=(db,id)=>id==='dial_role'&&!db.removed ? {voice:!db.revoked} : null;
    context.ywRelOf=(_app,ch)=>ch;
    context.OJ=(_app,call,_text,task)=>new Promise(resolve=>{
      dials.push({id:call.id,signal:task.ac.signal,finish(text){task.raw=text;resolve(text);}});
    });
    const dial=(profile=a,ctrl=new AbortController())=>calls.dial(profile,'dial_role',false,ctrl.signal,true);
    const stop=new AbortController();
    const old=dial(a,stop),independent=dial(b);
    assert.equal((await dial()).status,409);
    assert.equal(dials.length,2);
    stop.abort();
    const current=dial();
    assert.equal(dials.length,3);
    assert.equal((await old).status,499);
    assert.equal((await dial(a,stop)).status,499);
    assert.equal(dials.length,3);
    assert.deepEqual(dials.map(d=>d.signal.aborted),[true,false,false]);
    dials.forEach(d=>d.finish('接通'));
    const one=await current,two=await independent;
    assert.equal(calls.get(a,dials[0].id),null);
    assert.equal(calls.get(b,one.call.id),null);
    assert.equal(calls.cancel(b,two.call.id,one.dialReceipt),false);
    assert.equal(calls.cancel(a,one.call.id,two.dialReceipt),false);
    assert.equal(calls.cancel(a,one.call.id,one.dialReceipt),true);
    assert.equal(calls.cancel(a,one.call.id,one.dialReceipt),false);
    assert.deepEqual(record(a,one.call.id),['接通']);
    assert.equal(calls.get(a,one.call.id).cancelledBeforeConnect,true);
    assert.equal(calls.get(a,one.call.id).startedAt,null);
    // A stale attempt to cancel may never retract a genuine conversation.
    const received=calls.get(b,two.call.id);
    received.transcript.push({who:'user',text:'保留此訊息'});
    calls.save(b,received);
    assert.equal(calls.cancel(b,two.call.id,two.dialReceipt),false);
    assert.deepEqual(record(b,two.call.id),['接通','保留此訊息']);
    assert.equal(calls.get(b,two.call.id).status,'active');
    for (const key of ['revoked','removed']) {
      const pending=dial(),job=dials.at(-1);
      a.db[key]=true;
      job.finish('過期的開場白');
      assert.equal((await pending).status,403);
      assert.equal(calls.get(a,job.id),null);
      a.db[key]=false;
    }
    for(const [lang,prefix] of [['zh-Hant','正在撥'],['zh-Hans','正在拨'],['en','A call'],['ja','すでに'],['ko','이미']]){
      context.WarmthI18n={lang:()=>lang};
      const first=dial();
      assert.ok((await dial()).error.startsWith(prefix));
      dials.at(-1).finish('收到');
      await first;
    }
    const moved=dial();
    context.YWVecMemApp={db:b.db};
    dials.at(-1).finish('另一份存檔');
    assert.equal((await moved).status,499);
    assert.equal(calls.get(a,dials.at(-1).id),null);
    delete context.YWVecMemApp;
    const empty=dial();
    dials.at(-1).finish('   ');
    assert.equal((await empty).status,502);
    assert.equal(calls.get(a,dials.at(-1).id),null);
    const retired=dial();
    context.YWIdn={isCurrent:()=>false};
    dials.at(-1).finish('舊帳號');
    assert.equal((await retired).status,499);
    assert.equal(calls.get(a,dials.at(-1).id),null);
    console.log('✓ Opening isolation, stale receipt, empty reply, revocation and retirement');
  }
} finally {for(const db of stores)db.close();}

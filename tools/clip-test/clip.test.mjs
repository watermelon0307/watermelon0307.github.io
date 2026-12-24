// TA 拍的影片（yw-clip.js）：沒按就不送、只送一次、關掉重開接著等、各種失敗怎麼說、金鑰與描述以外的東西不外送。
// 對方的服務是假的（不連外、不花錢）；真的外殼和畫面在 clip.e2e.mjs。
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../../yw-clip.js');
Object.assign(C.T,{first:5,step:5,late:5,send:300});
C.poster=async()=>({jpg:new Blob(['jpg']),dur:5,w:1280,h:720}); C.keep=async()=>{};
let n=0; const ok=async(name,run)=>{try{await run();n++;console.log('ok '+name);}catch(e){console.error('✗ '+name);throw e;}};
const until=async f=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}throw Error('等不到');};
function world(o={}){
  let id=0,now=1e12; const set={},msgs=[],calls=[],w={set,msgs,calls,now:v=>now+=v,saves:true,live:true};
  const e={now:()=>new Date(now),box:{encrypt:x=>'enc:'+x,decrypt:x=>x?String(x).slice(4):''},llm:{configs:()=>o.providers??[{baseUrl:'https://open.bigmodel.cn/api/paas/v4',apiKey:'k-llm'}]},
    db:{getSetting:(k,d)=>k in set?structuredClone(set[k]):d,setSetting:(k,v)=>{set[k]=structuredClone(v);},
      all:(q,room)=>msgs.filter(m=>m.conversationId===room&&!m.gone&&m.meta.action?.type==='clip').reverse().map(m=>({id:m.id,meta:JSON.stringify(m.meta),created_at:m.createdAt}))}};
  const rooms={r1:{id:'r1',type:'direct',members:['mei']},g:{id:'g',type:'group',members:['mei','a']}};
  const D={id:p=>p+(++id),find:(_,i)=>msgs.find(m=>m.id===i&&!m.gone)??null,edit:(_,i,content,meta)=>Object.assign(msgs.find(m=>m.id===i),{content,meta}),
    post:(_,m)=>{const x={id:'m'+(++id),createdAt:now,...m};msgs.push(x);return x;},conv:(_,i)=>rooms[i],stage:()=>o.stage!==false,last:()=>w.last??'今天好累',tint:()=>'dusk',
    unfit:d=>/她|人|裸/.test(d)?'person':null,live:()=>w.live,flush:async()=>w.saves,commit:async()=>'/uploads/g_1.jpg',
    watch:()=>{const ac=new AbortController();return {signal:ac.signal,current:()=>w.live,check(){if(!w.live)throw Error('stale');},done(){}};}};
  w.reply=()=>({b:{}});
  globalThis.fetch=async(url,init={})=>{calls.push({url:String(url),init});const r=await w.reply(String(url),init);if(r.blob)return {ok:true,status:200,blob:async()=>r.blob};const s=r.http??200;return {ok:s<400,status:s,text:async()=>JSON.stringify(r.b)};};
  w.e=e;w.D=D;w.room=rooms;
  w.ask=(desc='海浪慢慢打上沙灘')=>{const p=C.propose(e,D,rooms.r1,{id:'mei'},desc);return p&&D.post(e,{conversationId:'r1',sender:'mei',...p});};
  w.act=async(i,act)=>{let out;const c={req:{url:'https://x/api/clip/'+i,json:async()=>({act})},json:(b,s=200)=>(out={status:s,...b})};await C.handle(e,c,D);return out;};
  w.st=i=>msgs.find(m=>m.id===i).meta.action;
  return w;
}
const good=(url)=>/generations$/.test(url)?{b:{id:'task-1',task_status:'PROCESSING'}}:/async-result/.test(url)?{b:{task_status:'SUCCESS',video_result:[{url:'https://cdn.example/v.mp4'}]}}:{blob:new Blob(['video'])};

await ok('提議只放卡片，不連網；沒按就什麼都不送；不用了也不送',async()=>{
  const w=world(), m=w.ask(); assert.equal(m.meta.action.st,'ask'); assert.equal(w.calls.length,0);
  const r=await w.act(m.id,'no'); assert.equal(r.card.meta.action.st,'no'); assert.equal(w.calls.length,0);
  assert.equal((await w.act(m.id,'go')).status,409,'說過不用的卡不能再送'); assert.equal(w.calls.length,0);
});
await ok('按了：先存「已送出」才送，只送那一句；拍好變成 TA 傳來的一則',async()=>{
  const w=world(), m=w.ask(); w.reply=(u,i)=>{if(/generations/.test(u)){assert.equal(w.st(m.id).st,'sent');assert.deepEqual(w.set.clip_run,[m.id]);}return good(u);};
  const r=await w.act(m.id,'go'); assert.equal(r.card.meta.action.st,'sent');
  await until(()=>w.st(m.id).st==='done');
  const post=w.calls.filter(c=>c.init.method==='POST'); assert.equal(post.length,1);
  const body=JSON.parse(post[0].init.body); assert.deepEqual(Object.keys(body),['model','prompt']); assert.match(body.prompt,/海浪慢慢打上沙灘/);
  assert.equal(post[0].init.headers.authorization,'Bearer k-llm'); assert.ok(post[0].url.startsWith('https://open.bigmodel.cn/'));
  const file=w.calls.find(c=>c.url.includes('cdn.example')); assert.ok(!file.init.headers,'下載影片不帶金鑰'); assert.equal(file.init.credentials,'omit');
  const v=w.msgs.at(-1); assert.equal(v.sender,'mei'); assert.equal(v.meta.action.type,'photo'); assert.equal(v.meta.video.ai,true); assert.match(v.meta.video.key,/^v_\w+$/); assert.deepEqual(v.meta.video.frames,['/uploads/g_1.jpg']);
  assert.deepEqual(w.set.clip_run,[]); assert.equal(w.st(m.id).doneId,v.id);
});
await ok('連按兩次只送一次；一次只拍一段',async()=>{
  const w=world(), m=w.ask(); w.reply=u=>/generations/.test(u)?good(u):{b:{task_status:'PROCESSING'}};
  const [a,b]=await Promise.all([w.act(m.id,'go'),w.act(m.id,'go')]); assert.deepEqual([a.status,b.status].sort(),[200,409]);
  await until(()=>w.st(m.id).task); assert.equal(w.calls.filter(c=>c.init.method==='POST').length,1);
  assert.equal(w.ask(),null,'拍的時候不再提'); w.msgs.find(x=>x.id===m.id).gone=true; await until(()=>!w.set.clip_run.length);
});
await ok('存不下來就不送；卡片留在原樣',async()=>{
  const w=world(), m=w.ask(); w.saves=false; const r=await w.act(m.id,'go');
  assert.equal(r.status,507); assert.equal(w.calls.length,0); assert.equal(w.st(m.id).st,'ask'); assert.deepEqual(w.set.clip_run,[]);
});
await ok('斷線：說不確定，不自己重送；你再按才送',async()=>{
  const w=world(), m=w.ask(); w.reply=()=>{throw Error('offline');}; await w.act(m.id,'go'); await until(()=>w.st(m.id).st==='lost');
  C.resume(w.e,w.D); await new Promise(r=>setTimeout(r,40)); assert.equal(w.calls.length,1);
  w.reply=good; await w.act(m.id,'go'); await until(()=>w.st(m.id).st==='done');
});
await ok('對方退回：只留原因代號，不留原文',async()=>{
  for(const [http,code,why] of [[401,'1002','key'],[400,'1301','content'],[429,'1302','busy'],[429,'1113','account'],[400,'1211','closed'],[500,'','other']]){
    const w=world(), m=w.ask(); w.reply=()=>({http,b:{error:{code,message:'SECRET raw text'}}}); await w.act(m.id,'go'); await until(()=>w.st(m.id).st==='fail');
    assert.equal(w.st(m.id).why,why); assert.ok(!JSON.stringify(w.msgs).includes('SECRET')); assert.deepEqual(w.set.clip_run,[]);
  }
});
await ok('關掉再打開：有編號的接著等；沒編號的說不確定；另一個分頁不搶',async()=>{
  const w=world(), m=w.ask(); w.reply=good; Object.assign(w.st(m.id),{st:'sent',at:w.e.now().getTime(),task:'task-9'}); w.set.clip_run=[m.id];
  w.live=false; C.resume(w.e,w.D); await new Promise(r=>setTimeout(r,20)); assert.equal(w.calls.length,0);
  w.live=true; C.resume(w.e,w.D); C.resume(w.e,w.D); await until(()=>w.st(m.id).st==='done'); assert.ok(!w.calls.some(c=>c.init.method==='POST')); assert.equal(w.msgs.length,2,'只多一則影片');
  const m2=w.ask(); Object.assign(w.st(m2.id),{st:'sent',at:w.e.now().getTime()}); w.set.clip_run=[m2.id]; w.now(9e4); C.resume(w.e,w.D); assert.equal(w.st(m2.id).st,'lost');
});
await ok('等太久先停；「再看一次」只查不送',async()=>{
  const w=world(), m=w.ask(); w.reply=()=>({b:{task_status:'PROCESSING'}}); Object.assign(w.st(m.id),{st:'sent',at:w.e.now().getTime(),task:'t'}); w.set.clip_run=[m.id]; w.now(C.T.giveUp+1);
  C.resume(w.e,w.D); await until(()=>w.st(m.id).st==='slow'); w.reply=good; await w.act(m.id,'look'); await until(()=>w.st(m.id).st==='done'); assert.ok(!w.calls.some(c=>c.init.method==='POST'));
});
await ok('影片存不進裝置：給連結，不假裝存好',async()=>{
  const w=world(), m=w.ask(); w.reply=u=>{if(/cdn/.test(u))throw Error('cors');return good(u);}; await w.act(m.id,'go'); await until(()=>w.st(m.id).st==='done');
  assert.equal(w.st(m.id).url,'https://cdn.example/v.mp4'); assert.equal(w.msgs.length,1);
});
await ok('什麼時候可以提：沒設定、關掉、群聊、關係不夠、拍人、剛說過不用',()=>{
  assert.equal(world({providers:[]}).ask(),null); assert.equal(world({stage:false}).ask(),null); assert.equal(world().ask('她在笑'),null); assert.equal(world().ask('  '),null);
  let w=world(); assert.equal(C.propose(w.e,w.D,w.room.g,{id:'mei'},'海'),null); C.save(w.e,{on:false}); assert.equal(w.ask(),null);
  w=world(); const m=w.ask(); Object.assign(w.st(m.id),{st:'no',at:w.e.now().getTime()}); assert.equal(w.ask(),null); w.last='拍一段影片給我看'; assert.ok(w.ask(),'自己開口就可以');
  w=world(); const a=w.ask(), b=w.ask('雨打在窗上'); assert.equal(w.st(a.id).st,'old'); assert.equal(w.st(b.id).st,'ask');
});
await ok('給 TA 的說明：可以拍才教；不能拍又被問到，叫 TA 老實說',()=>{
  const w=world(), ch={id:'mei'}; assert.match(C.note(w.e,w.D,ch,'',{room:'r1'}),/\[\[clip desc=/); assert.equal(C.note(w.e,w.D,ch,'',{room:'r1',isolated:true}),''); assert.equal(C.note(w.e,w.D,ch,'',{room:'g'}),'');
  const x=world({providers:[]}); assert.equal(C.note(x.e,x.D,ch,'今天好累',{room:'r1'}),''); assert.match(C.note(x.e,x.D,ch,'拍段影片給我',{room:'r1'}),/老實說/);
});
await ok('設定：自己的金鑰先用、加密存、狀態不含金鑰；只認智譜的網址',()=>{
  const w=world(); let s=C.save(w.e,{key:' mine '}); assert.deepEqual(s,{ready:true,own:true,on:true}); assert.equal(w.set.clip_gen.key,'enc:mine'); assert.equal(C.save(w.e,{key:''}).own,false);
  assert.equal(C.status(world({providers:[{baseUrl:'https://open.bigmodel.cn.evil.example/v4',apiKey:'x'}]}).e).ready,false);
});
console.log('全部通過（'+n+' 項）');

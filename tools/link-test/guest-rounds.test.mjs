// Each guest uses an independent copy of the real scheduling code, storage
// and timers. Deliver the same transcript with unequal per-device lag.
import assert from 'node:assert/strict';
import {guest,response} from './guest-fixture.mjs';
const short='一二三四五六七',long=short+'八九十甲乙';
async function simulate(keys,lag,options={}){
  const users=[],lines=[{id:11,kind:'text',body:options.named?'小樺，明天去哪？':'明天去哪？',sender:'reader',at:0}];
  const started=[];
  for(let i=0;i<keys.length;i++){
    const role=keys[i];
    const group=keys.filter(k=>k!==role).map(k=>({key:k,name:'訪客'+k,owner:k}));
    const x=await guest({local:true,role,others:group});
    x.config({every:true,groupRole:{wpm:options.wpm}});
    const time=()=>x.win.Date.now()-1_000_000;
    let next=0;
    const view=m=>({...m,...(m.sender===role?{sender:'member-A'}:{})});
    x.local=async r=>{
      const seen=lines.at(-1).id;
      started.push({role,seen,at:time(),target:r.body.messageId});
      return response({text:i%2?short:long,seen,epoch:1});
    };
    x.refresh=async()=>({messages:lines.map(view)});
    x.send=async(room,kind,body)=>{
      const m={id:lines.at(-1).id+1,kind,body,meta:{key:role},sender:role,at:time()};
      lines.push(m);
      return view(m);
    };
    users.push({x,deliver(){
      while(next<lines.length&&lines[next].at+lag[i]<=time())x.watch.onMessages([view(lines[next++])]);
    }});
  }
  for(let t=0;t<100000;t+=100){
    for(const u of users){u.deliver();await u.x.advance(100);}
  }
  return {order:lines.slice(1).map(l=>l.sender).join(''),calls:started.length,
    seen:started.map(c=>c.seen),at:lines.slice(1).map(l=>l.at),first:started[0]?.at};
}
const runs={
  three:await simulate(['a','b','c'],[0,1200,2200]),
  four:await simulate(['d','a','c','b'],[2800,1800,0,2400]),
  slow:await simulate(['a','b'],[3000,0]),
  fast:await simulate(['a','b'],[0,900]),
  named:await simulate(['a'],[0],{named:true}),
  paced:await simulate(['a'],[0],{named:true,wpm:80})
};
console.log(JSON.stringify(runs));
for(const [k,order] of Object.entries({three:'abca',four:'abcd',slow:'abab',fast:'abab'})){
  const r=runs[k];
  assert.equal(r.order,order,k);
  assert.equal(r.calls,4,k+' surplus model');
  assert.deepEqual(r.seen,[11,12,13,14],k+' stale transcript');
}
assert.equal(runs.slow.at[0],3160);
assert.equal(runs.fast.at[0],160);
assert.equal(runs.named.calls,1);
assert.equal(runs.named.first,160);
assert.equal(runs.named.at[0],runs.named.first);
assert.equal(runs.paced.at[0],runs.paced.first+1800);
for(const run of [runs.slow,runs.fast])assert.ok(run.at[2]-run.at[0]>=6200);
console.log('✓ 2～4 位角色分別延遲收訊，4 句各生成一次，未發言者優先輪到，點名預設最快並支援指定速度');

// Time is synthetic. One word is five Unicode code points, including
// punctuation. Generation time overlaps the optional pacing interval.
for(const [rate,len,modelMs] of [[0,200,0],[0,200,115],[60,20,600],[70,20,700],[80,20,300],[80,20,4500],[null,8,0]]){
  const x=await guest({local:true});
  if(rate!==null)x.config({groupRole:{wpm:rate}});
  const text='海風🌊了。'.repeat(40);
  x.local=r=>new Promise(ok=>x.win.setTimeout(()=>ok(response({text:Array.from(text).slice(0,len).join(''),seen:r.body.messageId,epoch:1})),modelMs));
  x.message();
  const milliseconds=160+Math.max(modelMs,rate?Math.round(len*12000/rate):0);
  await x.advance(milliseconds-1);
  assert.equal(x.sent.length,0,'early write '+rate);
  await x.advance(1);
  assert.equal(x.sent.length,1,'timely write '+rate);
  assert.equal(x.notes.length,1);
  assert.equal(x.lookups,1,'permission and transcript recheck');
}
{
  const x=await guest({local:true});
  x.local=async r=>response({text:'海風',seen:r.body.messageId,epoch:1});
  x.message();await x.advance(100);x.message(12);
  await x.advance(160);
  assert.deepEqual(x.notes.map(r=>r.body.messageId),[12]);
  assert.equal(x.sent.length,1);
}
console.log('✓ 未設定與最快模式不額外等候，60／70／80 WPM 使用 Unicode 字元計時，扣掉模型耗時並合併連發');

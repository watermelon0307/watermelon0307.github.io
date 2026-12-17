// Each guest uses an independent copy of the real scheduling code, storage
// and timers. Deliver the same transcript with unequal per-device lag.
import assert from 'node:assert/strict';
import {guest,response} from './guest-fixture.mjs';
const short='一二三四五六七',long=short+'八九十甲乙';
async function simulate(keys,lag,speed,options={}){
  const users=[],lines=[{id:11,kind:'text',body:options.named?'小樺，明天去哪？':'明天去哪？',sender:'reader',at:0}];
  const started=[];
  for(let i=0;i<keys.length;i++){
    const role=keys[i];
    const group=keys.filter(k=>k!==role).map(k=>({key:k,name:'訪客'+k,owner:k}));
    const x=await guest({local:true,role,others:group});
    x.config({every:true});
    x.win.Math=Object.create(Math);
    x.win.Math.random=()=>speed[i];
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
  three:await simulate(['a','b','c'],[0,1200,2200],[.999,.001,.8]),
  four:await simulate(['d','a','c','b'],[2800,1800,0,2400],[.1,.999,.1,.999]),
  slow:await simulate(['a','b'],[3000,0],[.999,.999]),
  fast:await simulate(['a','b'],[0,900],[0,0]),
  named:await simulate(['a'],[0],[.999],{named:true})
};
console.log(JSON.stringify(runs));
for(const [k,order] of Object.entries({three:'abca',four:'abcd',slow:'abab',fast:'abab'})){
  const r=runs[k];
  assert.equal(r.order,order,k);
  assert.equal(r.calls,4,k+' surplus model');
  assert.deepEqual(r.seen,[11,12,13,14],k+' stale transcript');
}
assert.ok(runs.slow.at[0]>=12000&&runs.slow.at[0]<=14500);
assert.ok(runs.fast.at[0]>=9500);
assert.equal(runs.named.calls,1);
assert.equal(runs.named.first,600);
assert.ok(runs.named.at[0]>=14900&&runs.named.at[0]<=15000);
console.log('✓ 2～4 位角色分別延遲收訊，4 句各生成一次，未發言者優先輪到，點名仍依原速');

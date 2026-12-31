// ROOM_CASE=inboxMany INBOX_ROSTER=500 node tools/perf-test/chat-recovery.e2e.mjs
import assert from 'node:assert/strict';
export async function probeInbox(frame,count){
  const field=frame.locator('#wx-q');
  await field.waitFor({state:'visible'});
  await frame.waitForFunction(count=>Object.keys(WOS.instance().__live?.convOf||{}).length>=count,count);
  const samples=await frame.evaluate(async count=>{
    const db=top.YWVecMemApp.db,api=WOS.api,field=document.getElementById('wx-q'),root=WOS.root();
    const samples=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
    const get=db.get,all=db.all,round=n=>Math.round(n*10)/10;
    let stats;
    for(const [key,fn] of [['get',get],['all',all]]){
      db[key]=function(sql,...args){
        const start=performance.now(),data=fn.call(this,sql,...args);
        if(!stats)return data;
        let k=sql.includes('1 AS more')?'len':sql.includes('FROM characters WHERE')?'actors':
          sql.includes('FROM conversations WHERE type')?'channels':sql.includes('matched AS MATERIALIZED')?'matched':
          sql.includes('messages m')?'batch':'other';
        const d=stats[k]??=[0,0,0];d[0]++; d[1]+=performance.now()-start;d[2]+=data?.length||0;
        return data;
      };
    }
    WOS.api=async function(path,...args){
      if(!stats||path!=='/api/chat/previews')return api.call(this,path,...args);
      const t=performance.now();
      if(!stats.calls++)stats.start=t;
      const result=await api.call(this,path,...args);
      stats.last=performance.now();
      stats.api+=stats.last-t;
      return result;
    };
    const hit=()=>root.querySelectorAll('.wx-sres [data-wx=q-open]');
    try{
      for(let i=0;i<2;i++){
        for(const [q,hits] of [['第 7 間 · 38 號',1],['號訊息',72],['熊貓不在',0]]){
          const start=performance.now();
          stats={calls:0,api:0};
          let first;
          const done=new Promise((resolve,reject)=>{
            const observer=new MutationObserver(()=>{
              if(!stats.calls)return;
              if(first===undefined && hit().length) first=performance.now();
              if(!root.querySelector('.wx-sres[aria-busy=false]'))return;
              const rows=hit();
              if(rows.length!==hits || (hits===1&&rows[0].dataset.sid!=='read_7_38'))return;
              observer.disconnect();clearTimeout(timer);resolve(performance.now());
            });
            const timer=setTimeout(()=>{observer.disconnect();reject(Error('Results '+hits+' got '+hit().length));},30000);
            observer.observe(field.closest('.wx-sbox').parentElement,{childList:true,subtree:true});
          });
          field.value=q;
          field.dispatchEvent(new Event('input',{bubbles:true}));
          field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
          const end=await done;
          const {calls,api,start:begin,last,...other}=stats;
          samples.push({n:hits,first:round((first??end)-start),ms:round(end-start),pre:round(begin-start),post:round(end-last),
            calls,api:round(api),sql:Object.fromEntries(Object.entries(other).map(([k,v])=>[k,v.map(round)]))});
          stats=null;
          await wait(40);
        }
      }
    }finally{db.get=get;db.all=all;WOS.api=api;}
    return samples;
  },count);
  for(const r of samples)console.log('Inbox sample',JSON.stringify(r));
  assert.ok(samples.every(x=>x.calls===Math.ceil(count/32)));
  if(!process.env.ROOM_BASELINE && count>=100){
    assert.ok(samples.every(x=>!x.sql.len && !x.sql.matched && (x.sql.batch?.[0]||0)<count/3));
    assert.ok((samples.at(-1).sql.batch?.[0]||0)<count/10);
  }
}

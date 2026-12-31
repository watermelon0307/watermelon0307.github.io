// ROOM_CASE=inboxMany INBOX_ROSTER=500 node tools/perf-test/chat-recovery.e2e.mjs
import assert from 'node:assert/strict';
export async function probeInbox(frame,count){
  const field=frame.locator('#wx-q');
  await field.waitFor({state:'visible'});
  await frame.waitForFunction(count=>Object.keys(WOS.instance().__live?.convOf||{}).length>=count,count);
  if(process.env.INBOX_PREPARE) {
    const samples=await frame.evaluate(async count=>{
      const fluid=top.WarmthFluid,original=fluid.config;
      const local=top.__yuwenLocal,db=top.YWVecMemApp.db;
      const input=document.getElementById('wx-q'),root=WOS.root();
      const pins=Object.values(WOS.instance().__live.convOf).filter(c=>['room_17','room_93'].includes(c.id));
      const wasPinned=pins.map(c=>c.pinned);
      if(pins.length!==2)throw Error('Missing pinned examples');
      for(const c of pins)c.pinned=true;
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const until=async test=>{
        const stop=performance.now()+20000;
        while(!test()){
          if(performance.now()>stop)throw Error('Timed out '+JSON.stringify(jobs));
          await wait(15);
        }
      };
      let scans=0,summaries=0,blur=false;
      const all=db.all,jobs=[],prepare=local.prepareInbox;
      db.all=function(sql,...args) {
        if(sql.includes('yw_inbox_page(')){
          scans++;
          if(blur){blur=false;queueMicrotask(()=>input.blur());}
        }
        if(sql.includes('rowid AS pos, conversation_id AS room'))summaries++;
        return all.call(this,sql,...args);
      };
      local.prepareInbox=async function(first,signal,next){
        const t=performance.now(),before=scans;
        const job={first:first.length,tail:next?.length,pins:first.slice(0,2).every(([id])=>pins.some(c=>c.id===id))};
        jobs.push(job);
        const output=await prepare(first,signal,next);
        if(output!==undefined)throw Error('Preparation returned private data');
        Object.assign(job,{ms:Math.round(performance.now()-t),scans:scans-before,
          stopped:signal.aborted,pages:db.raw.previewPages?.size||0});
      };
      try{
        input.blur();
        for(const config of [{...original,mode:'eco'},{...original,lowMemory:true},{...original,saveData:true}]){
          if(!fluid.save(config)||fluid.policy.preload)throw Error('Saving policy');
          input.focus();await wait(285);input.blur();
        }
        if(scans||summaries||jobs.length)throw Error('Read during limited mode');
        fluid.save({...original,mode:'fast',preload:true});
        if(!fluid.policy.preload)throw Error('Need local prefetch');
        db.raw.previewPages?.release();
        blur=true;
        input.focus();
        await until(()=>jobs[0]?.ms!=null);
        if(!jobs[0].stopped || !scans || scans>6)throw Error('Missed focus loss '+JSON.stringify(jobs));
        db.raw.previewPages?.release();
        input.focus();
        await until(()=>jobs[1]?.ms!=null);
        if(!jobs[1].pins || !jobs[1].pages || summaries || jobs[1].tail!==Math.min(count-32,224))
          throw Error('Expected only negative hints '+JSON.stringify(jobs));
        const before=scans,start=performance.now();
        input.value='第 7 間 · 38 號';
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        const hit=()=>root.querySelector('.wx-sres [data-wx=q-open]');
        let first;
        await until(()=>{
          if(hit()&&first==null)first=Math.round(performance.now()-start);
          return hit()&&root.querySelector('.wx-sres[aria-busy=false]');
        });
        if(hit().dataset.sid!=='read_7_38'||!summaries)throw Error('Incorrect hit');
        const full=Math.ceil(count/32)*6;
        if(scans-before>full-jobs[1].pages+4)throw Error('Preparation ignored '+JSON.stringify([jobs,scans-before]));
        const result={jobs,first,total:Math.round(performance.now()-start),scans:scans-before,summaries};
        db.run("UPDATE messages SET content='更新後沒有原文' WHERE id='read_7_38'");
        if(db.raw.previewPages)throw Error('Stale hint after edit');
        await until(()=>!hit()&&root.querySelector('.wx-sres[aria-busy=false]'));
        return result;
      }finally{
        pins.forEach((c,i)=>{c.pinned=wasPinned[i];});
        local.prepareInbox=prepare;db.all=all;
        fluid.save(original);
      }
    },count);
    console.log('Warm inbox',JSON.stringify(samples));
    return;
  }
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

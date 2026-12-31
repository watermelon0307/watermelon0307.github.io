// SEARCH_VARIANT=focus ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// 20 direct rooms, one with 100k imported messages. Record the time in
// focus separately from Enter to results. No network fixtures or AI.
import assert from 'node:assert/strict';
export async function verifySearchFocus(page,frame,cid,baseline){
  await frame.locator('#wx-q').waitFor({state:'visible'});
  await frame.waitForFunction(()=>WOS.instance()?.__live?.keyOfConv?.room_20);
  const samples=await frame.evaluate(async({cid,baseline,benchmark})=>{
    const local=top.__yuwenLocal, prepare=local.prepareInbox, fluid=top.WarmthFluid;
    const db=top.YWVecMemApp.db, get=db.get, api=WOS.api, config=fluid.config;
    const root=WOS.root(), field=root.querySelector('#wx-q');
    const jobs=[],calls=[],samples=[];
    let probe=0,onPage;
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(test,name)=>{
      const limit=performance.now()+15000;
      while(!test()){
        if(performance.now()>limit)throw Error('Timed out '+name+' '+JSON.stringify(jobs));
        await wait(15);
      }
    };
    WOS.api=async function(path,...args){
      if(path!=='/api/chat/previews') return api.call(this,path,...args);
      const call={start:performance.now()};
      calls.push(call);
      try{return await api.call(this,path,...args);}
      finally{call.end=performance.now();}
    };
    db.get=function(sql,...args){
      const value=get.call(this,sql,...args);
      if(sql.includes(' AS possible')){
        ++probe;
        if(onPage){queueMicrotask(onPage);onPage=null;}
      }
      return value;
    };
    const pages=()=>db.raw.previewPages?.size||0;
    if(prepare)local.prepareInbox=async function(pairs,signal){
      const job={start:performance.now(),before:probe};
      jobs.push(job);
      if(pairs.length>32 || !pairs.some(p=>p[0]===cid))throw Error('Unexpected roster');
      if(await prepare(pairs,signal)!==undefined)throw Error('Preparation returned data');
      Object.assign(job,{ms:Math.round(performance.now()-job.start),
        aborted:signal.aborted,scans:probe-job.before,pages:pages(),done:true});
    };
    const input=value=>{
      field.value=value;
      field.dispatchEvent(new Event('input',{bubbles:true}));
    };
    const query=(q='第1則',id='large_1',count=id?1:0)=>new Promise((resolve,reject)=>{
      const start=performance.now(),before=calls.length,reads=probe;
      const observer=new MutationObserver(()=>{
        if(calls.length===before || !root.querySelector('.wx-sres') || root.querySelector('.wx-snote'))return;
        const rows=root.querySelectorAll('.wx-sres [data-wx=q-open]');
        if(!rows.length&&!root.querySelector('.wx-sres .wx-empty'))return;
        observer.disconnect();clearTimeout(timer);
        if(calls.length!==before+1 || rows.length!==count || (id&&rows[0].dataset.sid!==id))
          return reject(Error('Wrong or repeated search result'));
        const {start:from,end}=calls[before];
        resolve({ms:+(performance.now()-start).toFixed(1),api:+(end-from).toFixed(1),scans:probe-reads});
      });
      const timer=setTimeout(()=>{observer.disconnect();reject(Error('Timed out waiting for matches'));},20000);
      observer.observe(field.closest('.wx-sbox').parentElement,{childList:true,subtree:true});
      input(q);
      field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    });
    try{
      if(!fluid.policy.preload || (!baseline && !prepare))throw Error('Need preloading enabled');
      field.blur();
      if(benchmark){
        for(const delay of benchmark){
          field.blur();input('');db.raw.previewPages?.release();
          const before=jobs.length,t=performance.now();
          field.focus();
          if(delay<0&&prepare)await until(()=>jobs[before]?.done,'full');
          else if(delay)await wait(delay<0?2600:delay);
          const ready=pages(),elapsed=Math.round(performance.now()-t);
          const result=await query();
          samples.push({delay,elapsed,ready,prep:jobs[before]?.ms||0,...result});
        }
        return samples;
      }
      if(baseline)return [await query()];
      // A tap then blur, an unfinished IME candidate or a resource limit
      // must not inspect a large room.
      field.focus();field.blur();
      await wait(150);
      field.focus();field.dispatchEvent(new Event('compositionstart',{bubbles:true}));
      await wait(290);field.blur();
      for(const mode of [{mode:'eco'},{lowMemory:true},{saveData:true}]){
        if(!fluid.save(mode)||fluid.policy.preload)throw Error('Saving policy');
        field.focus();await wait(295);field.blur();
      }
      fluid.save(config);
      if(jobs.length || calls.length || probe || pages())throw Error('Unsolicited reads');
      // Mismatched actor, small room and duplicate pair. No snapshot must
      // be returned to the frame, even when a valid search field has focus.
      field.focus();
      for(const ids of [[[cid,'reader_9']],[['room_1','reader_1']],[[cid,'reader_17'],[cid,'reader_17']]]){
        if(await prepare(ids,new AbortController().signal)!==undefined)throw Error('Returned private data');
      }
      field.blur();
      if(probe || pages())throw Error('Unexpected scan');
      onPage=()=>field.blur();
      field.focus();
      await until(()=>jobs.at(-1)?.done,'cancel');
      if(!jobs.at(-1).aborted || !probe || probe>=12 || calls.length)throw Error('Late blur '+JSON.stringify(jobs));
      db.raw.previewPages?.release();
      const next=jobs.length;
      field.focus();
      await until(()=>jobs[next]?.done,'prepare');
      const ready=jobs[next];
      if(!ready.pages || ready.aborted || calls.length)throw Error('No pages prepared');
      field.blur();field.focus();
      await until(()=>jobs[next+1]?.done,'resume');
      const resume=jobs[next+1];
      if(ready.pages>=87 && resume.scans)throw Error('Re-read prepared pages');
      const result=await query();
      if(result.scans>89-resume.pages)throw Error('Discarded page cache');
      samples.push({prep:ready.ms,ready:ready.pages,extra:resume.scans,...result});
      await query('第96005則',null);
      await query('abcd','large_51001');
      // Type while preparing. A normal search cancels immediately and
      // never waits for a complete directory before reading recent hits.
      field.blur();input('');db.raw.previewPages?.release();
      const n=jobs.length;
      const recent=new Promise((resolve,reject)=>{
        onPage=()=>query('午後散步去看海','large_100000',3).then(resolve,reject);
      });
      field.focus();
      const [latest]=await Promise.all([recent,until(()=>jobs[n]?.done,'handoff')]);
      if(!jobs[n].aborted || latest.scans)throw Error('Delayed recent result '+JSON.stringify([jobs[n],latest]));
      return samples;
    }finally{
      db.get=get;WOS.api=api;
      if(prepare)local.prepareInbox=prepare;
      if(fluid.config!==config)fluid.save(config);
    }
  },{cid,baseline,benchmark:process.env.FOCUS_DELAYS?.split(',').map(Number)});
  console.log('Focus search',JSON.stringify(samples));
  assert.ok(samples.length && samples.every(x=>Number.isFinite(x.api)&&x.ms>=0));
}

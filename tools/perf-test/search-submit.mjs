// Exercise the real search, delaying only delivery of its first result.
import assert from 'node:assert/strict';
export async function searchSubmit(frame) {
  await frame.waitForFunction(()=>typeof WOS.instance()?.__xmSearch==='function');
  const data=await frame.evaluate(async()=>{
    const inst=WOS.instance(), initial=inst.state.who;
    const nap=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const query=()=>document.querySelector('.xm-sheet:not(.out) [data-in=q]');
    const btn=()=>document.querySelector('.xm-sheet:not(.out) [data-xm=go]');
    const results=()=>document.querySelector('.xm-sheet:not(.out) .xm-results');
    const submit=(opts={})=>query().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...opts}));
    const fill=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))};
    const open=value=>inst.__xmSearch(value,initial);
    const close=()=>inst.__xmApi.closeSheet();
    const until=async fn=>{
      const start=performance.now();
      while(!fn()){if(performance.now()-start>8000)throw Error('Search did not settle');await nap(20)}
    };
    const api=WOS.api, calls=[];
    let release,hold=true,fail=false;
    let blocked=new Promise(resolve=>release=resolve);
    WOS.api=async(path,opts)=>{
      if(!path.includes('/search?'))return api(path,opts);
      const record={path,signal:opts?.signal,at:performance.now()};
      calls.push(record);
      if(fail){fail=false;throw Error('One unavailable search')}
      const items=await api(path,opts);
      if(hold)await blocked;
      return items;
    };
    try{
      // A populated command followed by a manual click and a keyboard
      // submit used to schedule three reads for exactly the same query.
      open('1 間 · 14');
      btn().click();
      submit();
      await nap(250);
      const initialReads=calls.length;
      const first=calls.at(-1);
      const cancelledEarly=first.signal.aborted;
      fill(query(),'1 間 · 12');
      const changed=first.signal.aborted;
      hold=false;release();
      await nap(120);
      const stale=!!results().querySelector('.xm-hit');
      const n=calls.length;
      query().dispatchEvent(new Event('compositionstart',{bubbles:true}));
      submit();
      query().dispatchEvent(new Event('compositionend',{bubbles:true}));
      submit({isComposing:true});
      submit({repeat:true});
      const held=calls.length-n;
      submit();
      await until(()=>results()?.querySelector('.xm-hit'));
      const valid=Array.from(results().querySelectorAll('.xm-hit p')).every(el=>el.textContent.includes('1 間 · 12'));
      const day=document.querySelector('.xm-sheet:not(.out) [data-in=d]');
      fill(day,'2000-01-01');
      const dateCleared=!results().querySelector('.xm-hit');
      fill(day,'');
      fail=true;btn().click();
      await until(()=>results()?.querySelector('.xm-retry'));
      results().querySelector('.xm-retry').click();
      await until(()=>results()?.querySelector('.xm-hit'));
      const before=calls.length;
      close();
      // A detached field cannot submit a different sheet.
      const started=performance.now();
      open('1 間 · 13');
      const previous=query();
      await until(()=>results()?.querySelector('.xm-hit'));
      const delay=Math.round(calls[before].at-started);
      const one=calls.length-before;
      // A fresh identical search after settlement is not an answer cache.
      // Changing filters cancels the text-only read, and closing cancels
      // the filtered read even if both replies arrive in the next drawer.
      blocked=new Promise(resolve=>release=resolve);
      hold=true;
      submit();
      const fresh=calls.length-before;
      const text=calls.at(-1);
      document.querySelector('.xm-sheet:not(.out) [data-xm=kind][data-v=text]').click();
      const filtered=calls.at(-1);
      const kind=text!==filtered && text.signal.aborted && !filtered.signal.aborted && filtered.path.includes('&kind=text');
      close();
      const aborted=filtered.signal.aborted;
      open('');
      query().value='another';
      const count=calls.length;
      previous.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      const rerouted=calls.length-count;
      release();
      await nap(90);
      const clean=!results().textContent.trim();
      const limit=calls.length;
      fill(query(),'光'.repeat(61));submit();
      if(calls.length!==limit||!results().textContent.includes('60'))throw Error('Long query was truncated');
      fill(query(),'風'.repeat(41));
      document.querySelector('.xm-sheet:not(.out) [data-xm=kind][data-v=text]').click();
      if(calls.length!==limit||!results().textContent.includes('40'))throw Error('Long filtered query was truncated');
      return {initialReads,cancelledEarly,changed,stale,held,valid,dateCleared,one,rerouted,delay,fresh,kind,aborted,clean,
        scoped:calls.every(r=>r.path.startsWith('/api/conversations/room_1/search?q=') && r.path.endsWith('&preview=1'))};
    } finally {release();WOS.api=api;close()}
  });
  console.log('Search transitions',data);
  const {delay,...result}=data;
  assert.deepEqual(result,{initialReads:1,cancelledEarly:false,changed:true,stale:false,held:0,valid:true,
    dateCleared:true,one:1,rerouted:0,fresh:2,kind:true,aborted:true,clean:true,scoped:true});
  return data;
}

// Measure the local sent bubble, not the first model token or the next draft
// keystroke. This is a pre-paint geometry check, not physical display latency.
import assert from 'node:assert/strict';

export async function verifyDisplay(page,frame) {
  const count=Number(process.env.DISPLAY_COUNT||12),cpu=Number(process.env.PERF_CPU||1);
  assert.ok(Number.isInteger(count)&&count>=1&&count<=100);
  assert.ok(Number.isFinite(cpu)&&cpu>=1&&cpu<=8);
  // Populate earlier rows within the 24-hour legacy send-dedup window.
  const history=10000;
  await page.evaluate(async history=>{
    const {db}=YWVecMemApp;
    const at=db.get("SELECT MIN(created_at) AS t FROM messages WHERE conversation_id='room_1'").t;
    db.tx(()=>{
      for(let j=0;j<history;j++){
        const id='history_'+j;
        const key='operation_index_test_'+j;
        const meta=j%2 ? {} : j%4 ? {cid:key} : {cid:key,operationId:key};
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'room_1',?,'text',?,?,?)",
          id,j%2?'reader_1':'user','歷史 '+j,JSON.stringify(meta),at-history+j);
      }
    });
    await __yuwenLocal.flush();
    const get=db.get;
    window.localReads=[];
    let lookup;
    window.lookupPlan=()=>db.all('EXPLAIN QUERY PLAN '+lookup.sql,...lookup.args).map(row=>row.detail);
    db.get=function(sql,...args) {
      if(!sql.includes("json_extract(meta,'$.cid')"))return get.call(this,sql,...args);
      lookup??={sql,args};
      const start=performance.now();
      const row=get.call(this,sql,...args);
      localReads.push(+(performance.now()-start).toFixed(2));
      return row;
    };
  },history);
  // The default rate needs no DevTools instrumentation. Keep this path
  // portable to WebKit, and require Chromium for explicit CPU throttling.
  const cdp=cpu>1 ? await page.context().newCDPSession(page) : null;
  await cdp?.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  await frame.evaluate(async()=>{
    await WOS.api('/api/conversations/room_1',{method:'PUT',body:{settings:{burst:'manual'}}});
    await WOS.instance().__threadReady(WOS.instance().state.who);
  });
  await frame.waitForFunction(()=>WOS.chatScroll.atLatest() && Math.abs(WOS.chatScroll.state().gap)<3);
  const samples=[];
  // Optional phase diagnostics add layout reads. Keep them out of comparison runs.
  const phases=process.env.DISPLAY_PHASES==='1';
  const touch=process.env.DISPLAY_TOUCH==='1';
  if(touch){
    assert.equal(phases,false,'Do not mix phase diagnostics into the touch measurements');
    // WebKit on Linux can report zero maxTouchPoints in a touch context.
    // Require the coarse 2x viewport and actual trusted touchend below.
    assert.ok(await page.evaluate(()=>devicePixelRatio===2 && matchMedia('(pointer:coarse)').matches &&
      (navigator.maxTouchPoints>0 || 'ontouchend' in window)));
  }
  if(phases) await frame.evaluate(()=>{
    window.displayPhases=({list,find,start})=>{
      const readings=[];
      const read=phase=>{
        const bubble=find();
        const bounds=list.getBoundingClientRect();
        const rect=bubble?.getBoundingClientRect();
        readings.push({
          phase,ms:+(performance.now()-start).toFixed(1),
          gap:+(list.scrollHeight-list.clientHeight-list.scrollTop).toFixed(1),
          bottomOffset:rect?+(rect.bottom-bounds.bottom).toFixed(1):null,
          fits:!!rect?.height && rect.top>=bounds.top-1 && rect.bottom<=bounds.bottom+1
        });
      };
      // An initial ResizeObserver notification samples layout after the frame's
      // animation callbacks. Neither observation measures a physical display.
      const layout=new Promise(resolve=>{
        const observer=new ResizeObserver(()=>{
          observer.disconnect();
          clearTimeout(timer);
          read('layout');
          resolve();
        });
        const timer=setTimeout(()=>{observer.disconnect();resolve();},3000);
        observer.observe(list);
      });
      return {read,layout,readings};
    };
  });
  for(let n=1;n<=count;n++){
    const text='週日讀書會 '+String(n).padStart(3,'0');
    await frame.locator('#draft').fill(text);
    await frame.evaluate(({text,touch})=>{
      const send=document.querySelector('.cr-send');
      window.displayProbe=new Promise((resolve,reject)=>{
        // Keep the extra input stage separate. Playwright's touch release
        // and browser-generated click can have different timestamps.
        let released;
        if(touch)send.addEventListener('touchend',event=>{
          if(event.isTrusted && event.changedTouches?.length===1)released=event.timeStamp;
        },{once:true,capture:true,passive:true});
        send.addEventListener('click',event=>{
          const start=event.timeStamp;
          const received=touch?performance.now():0;
          if(touch && (!event.isTrusted || !Number.isFinite(released) || start<released)){
            reject(Error('Expected touchend followed by a trusted click'));
            return;
          }
          const probe=window.displayPhases?.({
            list:document.getElementById('msglist'),start,
            find:()=>{
              const bubble=Array.from(document.querySelectorAll('#msglist .cr-mine .xp-bub')).at(-1);
              return bubble?.textContent.includes(text)?bubble:null;
            }
          });
          let ready=null,frames=0;
          const tick=()=>{
            frames++;
            probe?.read('rAF');
            const list=document.getElementById('msglist');
            const bubble=Array.from(list.querySelectorAll('.cr-mine .xp-bub')).at(-1);
            if(bubble?.textContent.includes(text)){
              const r=bubble.getBoundingClientRect(),bounds=list.getBoundingClientRect();
              if(ready===null)ready=performance.now()-start;
              if(r.height && r.top>=bounds.top-1 && r.bottom<=bounds.bottom+1) {
                const end=performance.now();
                const sample={ready:+ready.toFixed(1),visible:+(end-start).toFixed(1),frames};
                if(touch) Object.assign(sample,{toClick:+(start-released).toFixed(1),
                  dispatch:+(received-released).toFixed(1),fromRelease:+(end-released).toFixed(1)});
                if(probe) probe.layout.then(()=>resolve({...sample,phases:probe.readings}));
                else resolve(sample);
                return;
              }
            }
            if(performance.now()-start>8000)reject(Error('Sent bubble did not reach the viewport'));
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },{once:true,capture:true});
      });
    },{text,touch});
    if(touch)await frame.locator('.cr-send').tap();
    else await frame.locator('.cr-send').click();
    samples.push(await frame.evaluate(async()=>{
      let timeout;
      try {
        return await Promise.race([displayProbe,new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('No send click or visible bubble after input')),10000);
        })]);
      } finally {clearTimeout(timeout);}
    }));
    if(touch) {
      const {visible,toClick,dispatch,fromRelease}=samples.at(-1);
      assert.ok(toClick>=0 && fromRelease>=visible && Math.abs(visible+toClick-fromRelease)<0.11);
      assert.ok(dispatch>=0 && fromRelease>=dispatch);
    }
    if(phases) {
      const sample=samples.at(-1);
      assert.equal(sample.phases.filter(p=>p.phase==='layout').length,1);
      assert.equal(sample.phases.filter(p=>p.phase==='rAF').length,sample.frames);
      assert.equal(sample.phases.filter(p=>p.phase==='rAF').at(-1).fits,true);
    }
    await frame.waitForFunction(text=>{
      const i=WOS.instance(),s=i.state;
      const matching=s.threads[s.who].filter(m=>m.from==='me'&&m.text===text);
      return !s.draft && matching.length===1 && !!matching[0].sid && !matching[0].failed;
    },text);
  }
  if(process.env.DISPLAY_SHOT)await page.screenshot({path:process.env.DISPLAY_SHOT});
  const baseline=process.env.ROOM_BASELINE==='1';
  if(!baseline) await page.waitForFunction(n=>WarmthFluid.snapshot()['send-visible']?.n===n,count);
  const metric=await page.evaluate(()=>WarmthFluid.snapshot()['send-visible']);
  if(!baseline){
    assert.deepEqual(Object.keys(metric).sort(),['max','n','over100','p50','p95','p99']);
    assert.ok(metric.p50>=0 && metric.p95>=metric.p50 && metric.max>=metric.p95 && metric.over100<=count);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(WarmthFluid.snapshot())),/週日讀書會|room_1|reader_1|operation_index_test/);
  }
  if(!baseline){
    const first=await page.evaluate(()=>WarmthFluid.snapshot()['send-entry']);
    assert.deepEqual(Object.keys(first).sort(),['max','n','p50','p95','p99']);
    assert.equal(first.n,1,'one visible entry send over the entire visit');
    assert.ok(first.max>=0 && first.p50===first.max);
  }
  const reads=await page.evaluate(()=>localReads);
  assert.equal(reads.length,count);
  await cdp?.detach();
  const plan=await page.evaluate(()=>lookupPlan());
  if(!baseline)assert.match(plan.join(' '),/USING INDEX idx_messages_cid/);
  const legacy=await frame.evaluate(async()=>{
    const url='/api/conversations/room_1/messages';
    const body={text:'歷史 2',cid:'operation_index_test_2'};
    const r=await WOS.api(url,{body});
    let conflict=false;
    try { await WOS.api(url,{body:{...body,text:'另一則訊息'}}); }
    catch(error) { conflict=String(error.message).includes('已有紀錄'); }
    return {duplicate:r.dup===true && r.id==='history_2',conflict};
  });
  assert.deepEqual(legacy,{duplicate:true,conflict:true});
  // A duplicate string may be two genuine sends. Hold API acknowledgements
  // and release events one at a time; the first event belongs on the first row.
  const pair=await frame.evaluate(async()=>{
    const i=WOS.instance(),key=i.state.who,api=WOS.api;
    const text='我會準時到';
    const requests=[],events=[],gate=Promise.withResolvers();
    const second=Promise.withResolvers(),first=Promise.withResolvers(),both=Promise.withResolvers();
    const off=WOS.on(e=>{
      if(e.type!=='message'||e.message.content!==text||e.message.conversationId!=='room_1')return;
      events.push(e.message.id);
      if(events.length===1)first.resolve();
      if(events.length===2)both.resolve();
    });
    WOS.api=async function(url,opts){
      if(url!=='/api/conversations/room_1/messages'||opts?.body?.text!==text)return api.call(this,url,opts);
      requests.push(opts.body);
      if(requests.length===2)await second.promise;
      const reply=await api.call(this,url,opts);
      await gate.promise;
      return reply;
    };
    let timeout;
    const limit=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Send fixture stalled')),8000);});
    const rows=()=>i.state.threads[key].filter(m=>m.text===text);
    try {
      i.send(text);
      i.send(text);
      const ids=rows().map(m=>m.id);
      await Promise.race([first.promise,limit]);
      const firstMatched=rows()[0]?.sid===events[0]&&!rows()[1]?.sid;
      second.resolve();
      await Promise.race([both.promise,limit]);
      const ordered=rows().length===2&&rows().every((m,n)=>m.sid===events[n]);
      await i.__loadThread(key);
      const same=rows().length===2&&rows().every((m,n)=>m.sid===events[n]&&m.id===ids[n]);
      gate.resolve();
      const replay=await api('/api/conversations/room_1/messages',{body:requests[0]});
      return {firstMatched,ordered,same,replay:replay.dup===true&&replay.id===events[0],events:events.length};
    } finally {
      clearTimeout(timeout);
      off(); WOS.api=api; second.resolve(); gate.resolve();
    }
  });
  console.log('Same text, separate sends',pair);
  const duringRead=await frame.evaluate(async()=>{
    const i=WOS.instance(),key=i.state.who,api=WOS.api;
    const path='/api/conversations/room_1/messages',text='翻頁期間確認送達';
    const send=Promise.withResolvers(),captured=Promise.withResolvers(),resume=Promise.withResolvers();
    const recorded=Promise.withResolvers();
    const off=WOS.on(e=>{
      if(e.type==='message' && e.message.content===text)recorded.resolve(e.message.id);
    });
    let timeout;
    const limit=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Overlapping send fixture stalled')),8000);});
    WOS.api=async function(url,opts){
      if(url===path && opts?.body?.text===text)await send.promise;
      const reply=await api.call(this,url,opts);
      if(url===path+'?limit=60'){
        captured.resolve();
        await resume.promise;
      }
      return reply;
    };
    try {
      i.send(text);
      const id=i.state.threads[key].at(-1).id;
      const loading=i.__loadThread(key);
      await Promise.race([captured.promise,limit]);
      send.resolve();
      const sid=await Promise.race([recorded.promise,limit]);
      resume.resolve();
      await Promise.race([loading,limit]);
      const rows=i.state.threads[key].filter(m=>m.text===text);
      return {count:rows.length,matched:rows[0]?.sid===sid && rows[0]?.id===id};
    } finally {
      WOS.api=api;off();clearTimeout(timeout);send.resolve();resume.resolve();
    }
  });
  console.log('Send confirmed during older snapshot',duringRead);
  if(!baseline) {
    assert.deepEqual(pair,{firstMatched:true,ordered:true,same:true,replay:true,events:2});
    assert.deepEqual(duringRead,{count:1,matched:true});
    // Programmatic sends and a newline are not physical sends.
    await frame.locator('#draft').fill('按鍵測試');
    await frame.locator('#draft').press('Shift+Enter');
    assert.equal(await page.evaluate(()=>WarmthFluid.snapshot()['send-visible'].n),count);
    assert.equal(await page.evaluate(()=>WarmthFluid.snapshot()['send-entry'].n),1);
    await frame.locator('#draft').press('Enter');
    await page.waitForFunction(n=>WarmthFluid.snapshot()['send-visible']?.n===n,count+1);
    await frame.waitForFunction(()=>{
      const {threads,who}=WOS.instance().state;
      return threads[who].some(m=>m.text==='按鍵測試' && m.sid);
    });
  }

  if(!baseline && process.env.DISPLAY_REENTER==='1'){
    await frame.evaluate(async()=>{
      await WOS.api('/api/conversations/room_2',{method:'PUT',body:{settings:{burst:'manual'}}});
      WOS.instance().__openConv('room_2');
    });
    await frame.waitForFunction(()=>{
      const i=WOS.instance();
      return i.__viewingConv()==='room_2' && i.state.threads[i.state.who].at(-1)?.sid==='read_2_150' && WOS.chatScroll.atLatest();
    });
    const draft=frame.locator('#draft');
    await draft.fill('換房後的第一則');
    await draft.press('Enter');
    await page.waitForFunction(n=>{
      const data=WarmthFluid.snapshot();
      return data['send-entry'].n===2 && data['send-visible'].n===n+2;
    },count);
    await frame.waitForFunction(()=>{
      const i=WOS.instance(),m=i.state.threads[i.state.who].at(-1);
      return m.text==='換房後的第一則' && !!m.sid;
    });
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(WarmthFluid.snapshot()['send-entry'])),/換房|reader|room_2/);
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  if(!baseline && process.env.DISPLAY_DIAGNOSTICS){
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
    const settings=page.frameLocator('iframe[src*="Settings.dc"]');
    await settings.locator('[data-wos=fluid]').click();
    const panel=settings.locator('.wf-panel');
    await panel.locator('summary').click();
    const row=panel.locator('tbody tr').filter({hasText:/送出至氣泡可見|发送至气泡可见|Send to visible bubble/});
    await row.waitFor();
    const visits=process.env.DISPLAY_REENTER==='1'?2:1;
    assert.equal(await row.locator('td').first().innerText(),String(count+visits));
    const entry=panel.locator('tbody tr').filter({hasText:/進入私聊後首次送出|进入私聊后首次发送|First send after opening a chat/});
    assert.equal(await entry.locator('td').first().innerText(),String(visits));
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    const aligned=await panel.evaluate(el=>{
      const head=el.querySelector('header').getBoundingClientRect();
      const label=el.querySelector('thead th').getBoundingClientRect();
      return label.top>=head.bottom-1 && label.bottom<el.getBoundingClientRect().bottom;
    });
    assert.ok(aligned);
    await panel.locator('.wf-delivery').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.screenshot({path:process.env.DISPLAY_DIAGNOSTICS,animations:'disabled'});
  }
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.YWVecMemApp && window.__yuwenLocal?.ok,null,{timeout:45000});
  const persisted=await page.evaluate(()=>YWVecMemApp.db.all(
    "SELECT content FROM messages WHERE conversation_id='room_1' AND sender='user' AND content LIKE '週日讀書會 %' AND deleted_at IS NULL ORDER BY created_at, rowid"
  ).map(m=>m.content));
  assert.deepEqual(persisted,Array.from({length:count},(_,i)=>'週日讀書會 '+String(i+1).padStart(3,'0')));
  const visible=samples.map(s=>s.visible).sort((a,b)=>a-b);
  const summary={cpu,count,history,first:samples[0].visible,lookupMs:+reads.reduce((sum,n)=>sum+n,0).toFixed(2),p50:visible[Math.ceil(count*.5)-1],p95:visible[Math.ceil(count*.95)-1],
    max:visible.at(-1),over100:visible.filter(ms=>ms>100).length,reopened:persisted.length};
  console.log('Local send to visible bubble (ms)',summary);
  if(touch){
    const delays=samples.map(s=>s.fromRelease).sort((a,b)=>a-b);
    summary.touch={first:samples[0].fromRelease,p95:delays[Math.ceil(count*.95)-1],max:delays.at(-1),over100:delays.filter(ms=>ms>100).length};
    console.log('Trusted touchend to visible bubble (ms)',summary.touch);
  }
  return {...summary,samples,reads,plan,legacy,pair,duringRead,metric};
}

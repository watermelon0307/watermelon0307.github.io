// PERF_ONLY=stream-load PERF_OUT=... node tools/perf-test/perf.mjs
// FLOW_TOUCH=1 sends Chromium touch events. FLOW_TRACE=1 times slow frames.
// FLOW_STORAGE=1 adds SQLite snapshot and IndexedDB clone times.
// Five independent local conversations, no provider connections or paid requests.
import assert from 'node:assert/strict';

function stats(values){
  const sorted=values.toSorted((a,b)=>a-b);
  const at=q=>sorted[Math.ceil(sorted.length*q)-1];
  return {count:sorted.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
}

export async function verifyLoad({p,mf,cid,ch,api,errs,LLM}){
  const count=10000;
  const touch=process.env.FLOW_TOUCH==='1';
  const trace=process.env.FLOW_TRACE==='1';
  const cdp=touch?await p.context().newCDPSession(p):null;
  if(cdp)await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const baseline=process.env.FLOW_BASELINE==='1';
  const join=process.env.FLOW_JOIN==='1';
  // Occurs through the same model adapter as a normal day request. Use a
  // valid timeline so a silent fallback cannot make the check pass.
  LLM.day=JSON.stringify(['00:00','08:00','12:00','14:00','18:00','21:00'].map((time,i)=>({
    time,activity:'觀測時段'+i,place:'河堤',mood:'平靜',busy:false,inner:'當日私密資料'
  })));
  const rooms=await p.evaluate(async({cid,who,count,baseline,existing})=>{
    const {db,now}=YWVecMemApp;
    const start=now().getTime()-count-10000;
    const send=window.fetch;
    window.dayCalls=0;
    window.fetch=function(url,options) {
      if(String(url?.url||url).includes('/chat/completions') && typeof options?.body==='string' &&
          options.body.includes('你負責替小說角色安排真實')) dayCalls++;
      return send.apply(this,arguments);
    };
    // Track planner calls independently of HTTP and of prompt wording.
    // A local fallback that rewrites daily would also violate this check.
    window.planStarts=[];
    const get=YWVecMemApp.llm.get.bind(YWVecMemApp.llm);
    YWVecMemApp.llm.get=options=>{
      const original=get(options);
      const wrapped=Object.create(original);
      wrapped.stream=(request,...args)=>{
        if(request.mock?.kind==='schedule') planStarts.push(options?.characterId);
        return original.stream(request,...args);
      };
      return wrapped;
    };
    const ids=[{cid,who}];
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=1;i<=count;i++){
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
          'sload_'+i,cid,i%2?who:'user','回顧 '+i+' '+('岸邊的候鳥。'.repeat(1+i%5)),start+i);
      }
      for(let n=1;n<=4;n++){
        const id='load_person_'+n,conv='load_room_'+n;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) SELECT ?,?,'custom',json_set(data,'$.persona',?,'$.growth.enabled',json('false'),'$.timezone','UTC'),?,? FROM characters WHERE id=?",
          id,'測試人物'+n,'識別標記_'+n,start,start,who);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          conv,JSON.stringify([id]),start+n,start+n,start+n);
        ids.push({cid:conv,who:id});
        if(!baseline && n===2) db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",
          now().toISOString().slice(0,10),id,existing);
      }
    });
    await __yuwenLocal.flush();
    return ids;
  },{cid,who:ch.id,count,baseline,existing:LLM.day});
  for(const room of rooms) {
    const r=await api(p,'/api/conversations/'+room.cid,{method:'PUT',body:{settings:{mode:'novel',burst:'off'}}});
    assert.equal(r.status,200);
  }
  await mf.evaluate(()=>WOS.instance().__live.reload());
  await mf.waitForFunction(cid=>{
    const i=WOS.instance(),s=i.state;
    return i.__viewingConv()===cid && s.threads[s.who].length>=60 && WOS.chatScroll.state().gap<3;
  },cid,{timeout:30000});
  await mf.evaluate(()=>{
    const i=WOS.instance(),el=document.getElementById('msglist');
    const state=window.loadStats={events:0,previews:0,whole:0,frames:[],inputs:[],long:[],maxMounted:0};
    const update=i.setState;
    state.background=0;
    i.setState=function(p,...args) {
      const s=i.state;
      if(p?.threads && s.view==='chat' && p.threads[s.who]===s.threads[s.who])state.background++;
      return update.call(this,p,...args);
    };
    const render=i.renderVals;
    i.renderVals=function(...args){state.whole++;return render.apply(this,args);};
    WOS.on(e=>{
      if(e.type==='message_preview'){
        state.events++;
        if(e.conversationId===i.__viewingConv())state.previews++;
      }
    });
    document.addEventListener('input',e=>{
      if(e.target.id!=='draft')return;
      requestAnimationFrame(()=>state.inputs.push(+(performance.now()-e.timeStamp).toFixed(1)));
    },true);
    if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
      state.long.push(...list.getEntries().map(x=>Math.round(x.duration)));
    }).observe({type:'longtask'});
    window.loadWatch=()=>{
      state.start={whole:state.whole,background:state.background};
      const origin=top.loadTraceStart;
      const offset=origin==null?0:performance.timeOrigin-top.performance.timeOrigin-origin;
      if(origin!=null)state.gaps=[];
      let prior=0;
      const tick=t=>{
        if(state.done)return;
        if(prior){
          const ms=+(t-prior).toFixed(1);
          state.frames.push(ms);
          if(state.gaps&&ms>33.5)state.gaps.push({t:Math.round(offset+prior),ms});
        }
        prior=t;
        if(state.frames.length%8===0)state.maxMounted=Math.max(state.maxMounted,el.querySelectorAll('.xp-bub').length);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    window.position=()=>{
      const s=i.state,rows=s.threads[s.who],bounds=el.getBoundingClientRect();
      for (const cell of el.querySelectorAll('[data-xmid]')){
        const box=(cell.closest('.cr-row')||cell).getBoundingClientRect();
        if (!box.height||box.bottom<=bounds.top+2||box.top>=bounds.bottom)continue;
        const id=rows.find(r=>String(r.id)===cell.dataset.xmid)?.sid;
        if(id)return {id,offset:+(box.top-bounds.top).toFixed(2)};
      }
      return null;
    };
  });
  // Count real SQLite operations and the synchronous structured clone cost.
  // No SQL text, user input, file names or message bodies are exported.
  if(process.env.FLOW_STORAGE==='1')await p.evaluate(async()=>{
    // Drain setup snapshots before counting writes. A previously staged put
    // can otherwise be attributed to the first measured export.
    await __yuwenLocal.flush();
    const {db}=YWVecMemApp, sql=db.raw.db;
    const write=IDBObjectStore.prototype.put, dump=sql.export, prepare=sql.prepare;
    const metrics={snapshots:[],puts:[],dispatch:[],commits:[],bytes:0,prepared:0,checkpoints:0,readChecks:0};
    const post=Worker.prototype.postMessage, watched=new Set(), active=new Set();
    function ack({data}) {
      if (active.delete(data?.nonce) && data.ok) metrics.commits.push(data.ms);
    }
    Worker.prototype.postMessage=function(data) {
      if (data?.key!==db.raw.key || !data.nonce || !(data.bytes instanceof Uint8Array)) return Reflect.apply(post,this,arguments);
      if (!watched.has(this)) { watched.add(this); this.addEventListener("message",ack); }
      active.add(data.nonce);
      metrics.bytes+=data.bytes.byteLength;
      return timed(metrics.dispatch,post,this,arguments);
    };
    function timed(list,fn,self,args){
      const start=performance.now();
      try{return Reflect.apply(fn,self,args);}
      finally{
        const ms=+(performance.now()-start).toFixed(2);
        list.push(ms);
        if(window.loadTraceStart!=null)(metrics.spans??=[]).push({
          t:Math.round(start-loadTraceStart),ms,op:list===metrics.puts?'put':list===metrics.dispatch?'dispatch':'export'
        });
      }
    }
    IDBObjectStore.prototype.put=function(bytes,key){
      if(key!==db.raw.key)return Reflect.apply(write,this,arguments);
      metrics.bytes+=bytes.byteLength;
      return timed(metrics.puts,write,this,arguments);
    };
    sql.export=function(){return timed(metrics.snapshots,dump,this,arguments);};
    sql.prepare=function(query){
      metrics.prepared++;
      if(typeof query==='string'){
        if(query.startsWith('UPDATE messages SET content = ?'))metrics.checkpoints++;
        if(/^(?:SELECT (?:active_variant FROM turns|tr\.active_variant|content,meta FROM messages WHERE id=\? AND conversation_id=|content, meta FROM messages WHERE id=\? AND conversation_id=))/.test(query))metrics.readChecks++;
      }
      return Reflect.apply(prepare,this,arguments);
    };
    window.endStorageTrace=()=>{
      Worker.prototype.postMessage=post;
      for (const writer of watched) writer.removeEventListener("message",ack);
      IDBObjectStore.prototype.put=write;
      sql.export=dump;
      sql.prepare=prepare;
      return metrics;
    };
  });
  const started=Date.now();
  const openTimes=[],submitted=[];
  for(const [n,room] of rooms.entries()){
    if(join && n===4) {
      // Hold an explicit planner request while four unrelated replies
      // stream. Chat five must open without waiting for the planner.
      await p.evaluate(({who,baseline})=>{
        const {llm}=YWVecMemApp;
        const get=llm.get.bind(llm);
        window.joinStarted=0;
        const hold=new Promise(done=>{ window.releasePlan=done; });
        llm.get=function(opts) {
          const provider=get(opts);
          if(opts?.characterId!==who)return provider;
          const model=Object.create(provider);
          model.stream=(request,...args)=>{
            if(request.mock?.kind==='schedule'){
              joinStarted++;
              if(!baseline)return hold.then(()=>provider.stream(request,...args));
            }
            return provider.stream(request,...args);
          };
          return model;
        };
        window.joinedSchedule=fetch('/api/characters/'+who+'/schedule').then(async r=>{
          const view=await r.json();
          window.joinStatus={status:r.status,locked:!!view?.locked,rows:view?.today?.length};
          return view;
        });
      },{who:room.who,baseline});
      await p.waitForFunction(()=>window.joinStarted===1||window.joinStatus,undefined,{timeout:6000});
      const result=await p.evaluate(()=>[joinStarted,window.joinStatus]);
      assert.equal(result[0],1,JSON.stringify(result));
    }
    const sent=await api(p,'/api/conversations/'+room.cid+'/messages',{body:{
      text:'測試海風 記錄'+n,replyAs:'text',operationId:'load_turn_00'+n}});
    assert.equal(sent.status,200);
    submitted.push(Date.now()-started);
    await p.waitForFunction(n=>window.__chunks?.length>=n,n+1,{timeout:47000});
    openTimes.push(Date.now()-started);
  }
  if(join) {
    if(!baseline) assert.equal(await p.evaluate(()=>!!window.joinStatus),false);
    await p.evaluate(()=>releasePlan());
    const joined=await p.evaluate(async()=>({calls:joinStarted,rows:(await joinedSchedule).today.length}));
    assert.equal(joined.calls,1);
    assert.ok(joined.rows>0);
  }
  const dayCalls=LLM.calls.filter(c=>c.sys.includes('你負責替小說角色安排真實')).length;
  assert.equal(dayCalls,baseline?5:Number(join));
  if(!baseline)assert.deepEqual(await p.evaluate(()=>planStarts),join?[rooms[4].who]:[]);
  assert.ok(await p.evaluate(({rooms,join,baseline,existing})=>rooms.every(({who},n)=>{
    const rows=YWVecMemApp.db.all("SELECT data FROM daily WHERE kind='schedule' AND ref=?",who);
    if(!baseline && n===2)return rows.length===1 && rows[0].data===existing;
    if(!baseline && !(join && n===4))return rows.length===0;
    return rows.length===1 && JSON.parse(rows[0].data).every(x=>x.activity.startsWith('觀測時段'));
  }),{rooms,join,baseline,existing:LLM.day}));
  const pending=await mf.evaluate(()=>{
    const i=WOS.instance(),s=i.state;
    return {visible:s.typing===s.who,
      generating:i.ORDER.filter(k=>i.__generating(k)).length,
      waiting:i.ORDER.filter(k=>i.__isTyping?i.__isTyping(k):k===s.typing).length};
  });
  console.log('waiting',pending,openTimes);
  assert.equal(pending.generating,5);
  if(!baseline) {
    // Regression guard for the 15 s wait behind unrelated conversations.
    assert.ok(openTimes[4]-submitted[4]<12000,'day generation stayed in background queue');
    assert.equal(pending.visible,true);
    assert.equal(pending.waiting,5);
  }
  console.log('all five request streams are open');
  const initial=await p.evaluate(baseline=>{
    const jobs=__chunks.map((c,n)=>{
      if(!JSON.stringify(c.messages).includes('記錄'+n))throw Error('wrong stream order '+n);
      const prompt=JSON.stringify(c.messages);
      if(prompt.includes('觀測時段')!==(baseline || n===2))throw Error('wrong schedule scope '+n);
      if(!baseline && prompt.includes('當日私密資料'))throw Error('private plan in prompt '+n);
      const head='開頭'+n+'。';
      c.data(head);
      return {n,text:head};
    });
    window.streamWork=jobs;
    return jobs.length;
  },baseline);
  assert.equal(initial,5);
  await mf.waitForFunction(()=>WOS.instance().__textStreams.size>=5,null,{timeout:14000}).catch(async e=>{
    console.log(await mf.evaluate(()=>[WOS.instance().__textStreams.size,WOS.instance().ORDER.length]));
    throw e;
  });
  // Optional local diagnostics. Only script names, source offsets and
  // timings from this loopback test are retained, without any payloads.
  if(trace)await p.evaluate(()=>{
    const frames=[];
    const origin=window.loadTraceStart=performance.now();
    const observer=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?
      new PerformanceObserver(list=>collect(list.getEntries())):null;
    function collect(entries){
      for(const e of entries)if(e.startTime>=origin){
        const scripts=e.scripts.filter(s=>s.duration>5).map(s=>({
          source:s.sourceURL?.split('/').pop()?.split(/[?#]/)[0]?.slice(0,80)||'',
          offset:s.sourceCharPosition,ms:Math.round(s.duration),forced:Math.round(s.forcedStyleAndLayoutDuration)
        }));
        frames.push({t:Math.round(e.startTime-origin),ms:Math.round(e.duration),
          blocked:Math.round(e.blockingDuration),layout:e.styleAndLayoutStart?Math.round(e.startTime+e.duration-e.styleAndLayoutStart):0,
          scripts});
      }
    }
    observer?.observe({type:'long-animation-frame'});
    const marks={};
    window.loadMark=key=>{marks[key]=Math.round(performance.now()-origin);};
    window.loadStop=()=>{
      if(observer){collect(observer.takeRecords());observer.disconnect();}
      delete window.loadTraceStart;
      return {supported:!!observer,marks,frames};
    };
  });
  const mark=async key=>{if(trace)await p.evaluate(key=>loadMark(key),key);};
  const draft=mf.locator('#draft');
  await draft.focus();
  await mark('typing');
  await mf.evaluate(()=>loadWatch());
  // Keep event counts and text identical across devices, independent of frame rate.
  async function pump(){
    await p.evaluate(()=>{
      const start=window.streamCounter||0;
      for(let k=start+1;k<=start+4;k++) {
        for(const task of streamWork){
          if(task.n && k%6)continue;
          const piece=task.n?'組'+task.n+'第'+k+'步。':'潮聲第'+k+'段，沿岸步道。';
          task.text+=piece;
          __chunks[task.n].data(piece);
        }
      }
      window.streamCounter=start+4;
    });
  }
  let typed='';
  for(const ch of '一邊收訊息一邊寫自己的內容，明天想去河堤看夕陽。把今天讀到的幾句話寫進筆記裡，也記下散步時看見的鳥、橋下的小船和路邊的新芽。'){
    await pump();
    await p.keyboard.insertText(ch);
    typed+=ch;
    await p.waitForTimeout(31);
  }
  assert.equal(await draft.inputValue(),typed);
  assert.ok(await mf.evaluate(()=>document.activeElement.id==='draft'&&WOS.instance().state.draft===document.getElementById('draft').value));
  const checkpoint=await mf.evaluate(()=>({
    background:loadStats.background-loadStats.start.background,whole:loadStats.whole-loadStats.start.whole,events:loadStats.events,streams:WOS.instance().__textStreams.size,
    previews:loadStats.previews,stick:WOS.chatScroll.state().stick}));
  console.log('while typing',checkpoint);
  assert.ok(checkpoint.stick && checkpoint.previews>0 && checkpoint.events>checkpoint.previews && checkpoint.streams===5);
  const cached=await mf.evaluate(()=>{
    const host=WOS.instance(), room=host.__viewingConv();
    return [...host.__textStreams.values()].filter(x=>x.id!==room).every(store=>{
      const first=store.read();
      return first?.text.includes("步。") && first===store.read();
    });
  });
  assert.ok(cached, "offscreen stream did not retain the latest preview");
  const region=await mf.locator('#msglist').boundingBox();
  const x=region.x+region.width/2,y=region.y+region.height/2;
  if(!touch){
    // Input may target a covering layer, or scroll may have reached the
    // element and then snapped back. Diagnose those failures separately.
    await mf.evaluate(()=>{
      const el=document.getElementById('msglist');
      const counts=loadStats.wheel={received:0,inList:0,up:0,scrolls:0};
      function observe(event){
        if(!event.isTrusted)return;
        counts.received++;
        if(!el.contains(event.target))return;
        counts.inList++;
        if(event.deltaY<0)counts.up++;
      }
      const scroll=()=>counts.scrolls++;
      window.addEventListener('wheel',observe,{capture:true,passive:true});
      el.addEventListener('scroll',scroll,{passive:true});
      window.stopWheelProbe=()=>{
        window.removeEventListener('wheel',observe,true);
        el.removeEventListener('scroll',scroll);
        delete window.stopWheelProbe;
      };
    });
    await p.mouse.move(x,y);
  }
  else await mf.evaluate(()=>{
    const el=document.getElementById('msglist');
    loadStats.gestures={starts:0,ends:0,moves:0,scrolls:0,furthest:0,stops:0,completed:0};
    const totals=loadStats.gestures;
    for(const [type,key] of [['touchstart','starts'],['touchend','ends'],['touchmove','moves'],['scroll','scrolls']]){
      el.addEventListener(type,event=>{
        if(!event.isTrusted)return;
        totals[key]++;
        if(type==='touchend')totals.releasedAt=performance.now();
        if(type==='scroll')totals.furthest=Math.max(totals.furthest,WOS.chatScroll.state().gap);
      },{passive:true});
    }
    el.addEventListener('scrollend',event=>{
      if(event.isTrusted){
        totals.stops++;
        totals.completed=totals.ends;
        totals.atRest=performance.now();
      }
    },{passive:true});
  });
  const finger=(type,pos)=>cdp.send('Input.dispatchTouchEvent',
    {type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y:pos}]});
  await mark('scrolling');
  for(let i=0;i<55;i++){
    const delta=i<10||i>=38||i>=22&&i<32 ? -202 : 124;
    await pump();
    if(touch){
      const dy=Math.sign(delta)*Math.min(Math.abs(delta),region.height*.55);
      await finger('touchStart',y+dy/2);
      for(let k=1;k<=3;k++)await finger('touchMove',y+dy*(.5-k/3));
      await finger('touchEnd');
    }else await p.mouse.wheel(0,delta);
    await p.waitForTimeout(24);
  }
  await mark('settling');
  try{
    await mf.waitForFunction(()=>!WOS.chatScroll.atLatest()&&WOS.chatScroll.state().gap>250);
  }catch(error){
    console.error('Scroll input at timeout',await mf.evaluate(()=>({
      input:loadStats.wheel||loadStats.gestures,scroll:WOS.chatScroll.state()
    })).catch(()=>null));
    throw error;
  }finally{
    if(!touch)await mf.evaluate(()=>window.stopWheelProbe?.()).catch(()=>{});
  }
  const anchor=await mf.evaluate(async()=>{
    // A flick can coast for longer than 60 frames. A moving row must
    // never be silently accepted as the fixed point for later app updates.
    const gestures=loadStats.gestures;
    const waitForEnd=gestures&&'onscrollend' in document.getElementById('msglist');
    let before,stable=0;
    const start=performance.now();
    for(let n=0;performance.now()-start<6000;n++){
      await new Promise(requestAnimationFrame);
      const r=position();
      const moving=waitForEnd&&gestures.completed!==gestures.starts;
      if(gestures&&n===59)gestures.frame60={...r,moving,stable};
      if(!moving&&r&&before?.id===r.id&&Math.abs(r.offset-before.offset)<1){
        if(++stable>=5){
          if(gestures){
            gestures.endSupported=!!waitForEnd;
            gestures.settleFrames=n+1;
            gestures.settleMs=Math.round(performance.now()-start);
            gestures.coastMs=Math.round(gestures.atRest-gestures.releasedAt);
            delete gestures.atRest;
            delete gestures.releasedAt;
          }
          return r;
        }
      }else stable=0;
      before=r;
    }
    throw Error('message list did not settle '+JSON.stringify({gestures,stable,before}));
  });
  assert.ok(anchor?.id);
  const pre=await mf.evaluate(()=>loadStats.previews);
  await p.evaluate(()=>{
    __chunks[0].data('結尾前一段。');
    streamWork[0].text+='結尾前一段。';
  });
  await mf.waitForFunction(pre=>loadStats.previews>pre,pre);
  const onScreen=await mf.evaluate(()=>position());
  await mark('finishing');
  const lengths=await p.evaluate(()=>{
    for(const task of streamWork){
      task.text+='尾聲'+task.n+'。';
      __chunks[task.n].data('尾聲'+task.n+'。');
      __chunks[task.n].end();
    }
    return streamWork.map(t=>t.text.length);
  });
  await mf.waitForFunction(()=>WOS.instance().__textStreams.size===0,null,{timeout:25000});
  await mark('committed');
  const check=await p.evaluate(rooms=>{
    const {db}=YWVecMemApp;
    return rooms.map(({cid,who},n)=>{
      const expected=streamWork[n].text;
      const rows=db.all("SELECT id,sender,content FROM messages WHERE conversation_id=? AND deleted_at IS NULL AND content LIKE '開頭%'",cid);
      return {id:rows[0]?.id,rows:rows.length,same:rows[0]?.sender===who && rows[0].content===expected,
        size:rows[0]?.content.length};
    });
  },rooms);
  console.log('saved',check.map(x=>x.same && x.size));
  const observation=await mf.evaluate(async()=>{
    for(let n=0;n<6;n++)await new Promise(requestAnimationFrame);
    loadStats.done=true;
    const i=WOS.instance();
    return {...loadStats,after:position(),scroll:WOS.chatScroll.state(),loaded:i.state.threads[i.state.who].length,
      active:document.activeElement?.id==='draft'};
  });
  await mark('settled');
  const timeline=trace?await p.evaluate(()=>loadStop()):undefined;
  if(timeline)timeline.gaps=observation.gaps;
  const storage=await p.evaluate(()=>window.endStorageTrace?.());
  if(cdp)await cdp.detach();
  if(storage){
    console.log('storage',storage.prepared,storage.checkpoints,storage.readChecks,storage.snapshots.length,storage.puts.length,storage.commits.length,storage.bytes);
    assert.ok(storage.prepared>0&&storage.readChecks>0&&storage.checkpoints>=5);
    assert.ok(storage.puts.length+storage.commits.length>0&&storage.snapshots.length>=storage.puts.length+storage.commits.length);
    if (storage.dispatch.length) assert.ok(storage.commits.length>0, "worker did not commit a snapshot");
  }
  const {after,scroll,loaded,active,inputs,frames,long,previews,events,whole,maxMounted}=observation;
  const idle=await mf.evaluate(()=>{
    const i=WOS.instance();
    return i.ORDER.every(k=>!i.__generating(k)&&!i.__isTyping?.(k))&&!i.state.typing;
  });
  const data={count,initial,join,dayCalls,openTimes,submitted,pending,idle,checkpoint,lengths,check:check.map(({id,...row})=>row),anchor,onScreen,after,scroll,loaded,active,
    events,previews,whole,during:whole-observation.start.whole,background:observation.background-observation.start.background,maxMounted,input:stats(inputs),frame:stats(frames),
    long:stats(long),over33:frames.filter(t=>t>33.5).length,frames,inputs,errors:errs};
  if(touch){
    console.log('gestures',observation.gestures);
    assert.equal(observation.gestures.starts,55);
    assert.equal(observation.gestures.ends,55);
    if(observation.gestures.endSupported)assert.equal(observation.gestures.completed,55);
    assert.ok(observation.gestures.moves>=55&&observation.gestures.scrolls>0&&observation.gestures.furthest>250);
  }
  if(timeline)console.log('phases',timeline.marks,'slow frames',timeline.frames.length);
  console.log('reading',anchor,onScreen,after,scroll,loaded,'mounted',maxMounted,'input',data.input,'frames',data.frame);
  assert.deepEqual(errs,[]);
  assert.ok(check.every(x=>x.rows===1&&x.same));
  assert.equal(await draft.inputValue(),typed);
  assert.equal(await p.evaluate(()=>__chunks.length),5);
  assert.equal(inputs.length,typed.length);
  assert.ok(loaded<200&&maxMounted>0&&maxMounted<90);
  assert.ok(!scroll.stick && scroll.gap>250);
  for(const anchorNow of [onScreen,after]){
    assert.equal(anchorNow?.id,anchor.id);
    assert.ok(Math.abs(anchorNow.offset-anchor.offset)<5);
  }
  assert.ok(idle);
  if(!baseline)assert.equal(data.background,0);
  const revisited=[];
  for (const room of [...rooms.slice(1),rooms[0]]) {
    await mf.evaluate(id=>WOS.instance().__openConv(id),room.cid);
    const n=rooms.indexOf(room);
    // A real character may send a sticker after the reply. Follow the
    // saved message ID and check the full text even when it is off screen.
    const expected=await p.evaluate(n=>streamWork[n].text,n);
    await mf.waitForFunction(({id,mid,expected})=>{
      const i=WOS.instance(),s=i.state;
      const match=s.threads[s.who]?.filter(x=>x.sid===mid);
      return i.__viewingConv()===id && match?.length===1 && match[0].text===expected;
    },{id:room.cid,mid:check[n].id,expected},{timeout:10000});
    if(n){
      await mf.waitForFunction(n=>document.getElementById('msglist').textContent.includes('尾聲'+n+'。'),n,{timeout:8500});
      assert.equal(await draft.inputValue(),'');
    }else await mf.waitForFunction(v=>document.getElementById('draft').value===v,typed);
    revisited.push(n);
  }
  return {...data,storage,revisited,gestures:observation.gestures,timeline};
}

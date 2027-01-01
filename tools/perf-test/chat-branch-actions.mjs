// Withhold real loopback responses. A confirmed write should finish even if
// the reader has moved away, but never move them out of their new view.
import assert from 'node:assert/strict';

export async function checkBranchActions(page,frame,baseline) {
  await frame.waitForFunction(()=>!!window.YWQuickChat && !!WOS.instance().__xmRun);
  await frame.waitForFunction(()=>WOS.instance().__ywcv && document.querySelector('[data-yvp]'));
  const voice=await frame.evaluate(()=>{
    const i=WOS.instance(),list=i.state.threads[i.state.who];
    const buttons=new Set([...document.querySelectorAll('[data-yvp]')].map(b=>b.dataset.yvp));
    return [145,146,147,148].map(n=>{
      const m=list.find(item=>item.sid==='read_1_'+n);
      return m ? [m.from,!!m.branchBlocked,buttons.has(String(m.id))] : null;
    });
  });
  console.log('Voice buttons in the chat adapter',voice);
  assert.deepEqual(voice[0],['npc',false,true]);
  for(const row of voice.slice(1))if(row)assert.deepEqual(row,['npc',true,false]);
  if (process.env.CHECK_VOICE_OWNER==='1') {
    const result=await frame.evaluate(async()=>{
      const i=WOS.instance(),who=i.state.who,p=i.__xpVoice;
      const wait=()=>new Promise(resolve=>setTimeout(resolve,80));
      const requests=[];
      let held;
      i.__ttsFake=(_,text)=>{requests.push(text);return new Promise(resolve=>held=resolve)};
      const {db,bus}=top.YWVecMemApp,sid='read_1_143';
      const current=()=>i.state.threads[who].find(m=>m.sid===sid);
      const msg=current();
      if(!msg?.voice)throw Error('voice not loaded');
      // Observe cancellation inside the event dispatch. Slow devices can
      // postpone paint and an unrelated animation frame must not be needed.
      const observed=type=>new Promise(resolve=>{
        const off=WOS.on(ev=>{
          if(ev.type!==type || (type==='message_update'?ev.message?.id!==sid:!ev.ids?.includes(sid)))return;
          off();resolve(!!p.state().id);
        });
      });
      const mark=(patch)=>{
        const row=db.get('SELECT * FROM messages WHERE id=?',sid);
        const meta=patch.branchBlocked?{hidden:true}:patch.reactions?{reactions:patch.reactions}:{};
        const content=patch.voice?.tx||row.content;
        db.run('UPDATE messages SET meta=?,content=? WHERE id=?',JSON.stringify(meta),content,sid);
        const active=observed('message_update');
        bus.publish({type:'message_update',message:{conversationId:row.conversation_id,id:sid,sender:row.sender,
          kind:'voice',content,meta,turnId:row.turn_id,createdAt:row.created_at}});
        return active;
      };
      p.restart(msg,who);
      await wait();
      const started=p.state().id===msg.id;
      const same=await mark({reactions:{'🌿':1}});
      const liveWhenHidden=await mark({branchBlocked:true});
      await wait();
      const dropped=!p.state().id;
      p.stop();held?.(null);
      p.restart(msg,who);await wait();p.stop();held?.(null);
      p.restart(current(),who);await wait();p.stop();held?.(null);
      const saving=p.blob(msg,who);
      await wait();held?.(null);await saving;
      const before=requests.length;
      mark({branchBlocked:false});
      await wait();
      const next=current();
      p.restart(next,who);await wait();
      const loading=p.state().id===msg.id;
      const liveWhenEdited=await mark({voice:{...next.voice,tx:'這段已經改寫'}});
      await wait();
      const edited=!p.state().id;
      p.stop();held?.(null);
      p.restart(current(),who);await wait();
      i.__live.charOf[who].data.voice={provider:'fixture',voiceId:'revised'};
      i.setState({});
      await wait();
      const switched=!p.state().id;
      p.stop();held?.(null);
      // On-demand downloads use the same API, but need a full file. Revoke
      // one after delivery of the response headers and another while playing.
      const provider=i.__ttsFake, fetch=top.fetch, aborted=[];
      i.__ttsFake=null;
      const jobs=[];
      top.fetch=function(url,init){
        if(url!=='/api/tts')return fetch.apply(this,arguments);
        const job={headers:false,cancel:false,signal:init.signal,stream:JSON.parse(init.body).stream};
        jobs.push(job);
        return Promise.resolve(new Response(new ReadableStream({
          start(c){job.ctl=c;c.enqueue(Uint8Array.of(1))},
          pull(){job.headers=true},cancel(){job.cancel=true}
        },{highWaterMark:0}),{headers:{'content-type':'audio/mpeg'}}));
      };
      try{
        for(const save of [true,false]){
          const item=current();
          const task=save?p.blob(item,who).then(b=>b?.size||0,e=>e.name):p.restart(item,who);
          const limit=performance.now()+3500;
          while(!jobs.at(-1)?.headers && performance.now()<limit)await wait();
          const job=jobs.at(-1);
          if(!job?.headers)throw Error('file delivery did not start');
          await mark({branchBlocked:true});
          const stopped=!!job.signal?.aborted;
          await wait();
          aborted.push([stopped && job.signal?.aborted,job.cancel,!p.state().id,!!job.stream]);
          if(!job.cancel)job.ctl.close();
          if(save && await task!=='AbortError')throw Error('stale voice file returned');
          mark({branchBlocked:false});await wait();
        }
      }finally{top.fetch=fetch;i.__ttsFake=provider}
      if(jobs.length!==2)throw Error('unexpected synthesis retry');
      const reqBefore=requests.length;
      const item=current();
      p.restart(item,who);await wait();
      const playing=p.state().id===msg.id;
      db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),sid);
      const liveWhenRemoved=observed('messages_removed');
      bus.publish({type:'messages_removed',conversationId:'room_1',ids:[sid]});
      await wait();
      const removed=!p.state().id;
      p.stop();held?.(null);
      const dispatch=[same,liveWhenHidden,liveWhenEdited,await liveWhenRemoved];
      return {started,dropped,before,loading,edited,switched,playing,removed,last:requests.length-reqBefore,aborted,dispatch};
    });
    console.log('Voice message stopped on underlying changes',result);
    const {aborted,dispatch,...flags}=result;
    assert.deepEqual(dispatch,[true,false,false,false]);
    assert.deepEqual(flags,{started:true,dropped:true,before:1,loading:true,edited:true,switched:true,playing:true,removed:true,last:1});
    assert.deepEqual(aborted[0],[true,true,true,false]);
    assert.deepEqual(aborted[1].slice(0,3),[true,true,true]);
    return;
  }
  const rows=()=>page.evaluate(()=>YWVecMemApp.db.all(`SELECT id,title FROM conversations
    WHERE json_extract(settings,'$.branchOf')='room_1' ORDER BY rowid`));
  const draft=frame.locator('#draft');
  await draft.fill('改天再聊');
  await frame.waitForFunction(()=>WOS.instance().state.draft==='改天再聊');
  await frame.evaluate(repeatAfterReceipt=>{
    const inst=WOS.instance(),api=WOS.api,live=inst.__live;
    const p=window.saves={requests:0,returns:0,reloads:0,hops:0,alerts:[],reads:[]};
    const save=live.saveBranch;
    live.saveBranch=function(...args){
      return p.task=save.apply(this,args);
    };
    p.hold=()=>{p.gate=new Promise(r=>{p.resume=r})};
    inst.flash=t=>{
      p.alerts.push(t);
      if (repeatAfterReceipt && t.startsWith('存好了')) {
        repeatAfterReceipt=false;
        queueMicrotask(()=>{
          YWQuickChat.run('save','第一頁');
          p.second=p.requests;
        });
      }
    };
    const open=inst.__openConv;
    inst.__openConv=function(id){
      if(!/^room_/.test(id)) p.hops++;
      return open.call(this,id);
    };
    let prompts=0;
    window.prompt=()=>{prompts++;return p.title;};
    const who=inst.state.who;
    const blocked=inst.state.threads[who].find(m=>m.sid==='m_rejected');
    if (!blocked?.rejected) throw Error('missing rejected message');
    inst.__xmRun('branch',null,who,blocked,blocked.sid,blocked.text,live.charOf[who]);
    if(prompts)throw Error('offered to copy rejected message');
    p.branch=(title)=>{
      p.title=title;
      const who=inst.state.who;
      const m=inst.state.threads[who].find(x=>x.sid==='m_read_1_149');
      inst.__xmRun('branch',null,who,m,m.sid,m.text,live.charOf[who]);
    };
    const reload=live.reload;
    live.reload=async(...args)=>{
      p.reloads++;
      if(p.reloadError)throw Error('fixture roster error');
      return reload.call(live,...args);
    };
    WOS.api=async function(path,opts){
      if(!path.endsWith('/branches')){
        const result=await api.call(this,path,opts);
        const stale=p.stale;
        if(stale && !stale.waiting && (stale.mode==='roster' ? path==='/api/conversations?latest=1' :
            /^\/api\/conversations\/room_1\/messages\?limit=60/.test(path))){
          stale.waiting=true;
          stale.signal=opts?.signal;
          await new Promise(resolve=>stale.release=resolve);
          // Simulate a local provider which resolved before abort. The
          // old result must also fail the reader's own visibility check.
          stale.returned=true;
        }
        if(p.trace && /^(?:\/api\/characters\?view=inbox|\/api\/conversations\?latest=|\/api\/conversations\/[^/]+\/messages\?)/.test(path))
          p.reads.push([path.split('?')[0],new TextEncoder().encode(JSON.stringify(result)).length]);
        return result;
      }
      if (!p.requests) p.pivot=opts.body.messageId;
      ++p.requests;
      try {
        if(p.saveError)throw Error('fixture write failed');
        const result=await api.call(this,path,opts);
        p.saved=result.id;
        p.row=result.inboxRow;
        if(p.reloadError||p.stale?.mode==='messages')delete result.inboxRow;
        if(p.stale?.mode==='roster' && result.inboxRow){
          result.inboxRow.settings.branchOf='other-room';
          result.inboxRow.title='不應該出現的分支';
        }
        await p.gate;
        return result;
      }finally{++p.returns;}
    };
    p.hold();
    for(let i=0;i<4;i++)YWQuickChat.run('save','第一頁');
  },!baseline);
  await frame.waitForFunction(()=>saves.saved);
  const rapid=await frame.evaluate(()=>saves.requests);
  const before=await rows();
  assert.equal(await frame.evaluate(()=>saves.pivot),'m_read_1_149','skip the rejected message at the end');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get(
    "SELECT 1 AS found FROM messages WHERE conversation_id<>? AND content=(SELECT content FROM messages WHERE id='m_rejected') LIMIT 1",
    'room_1')?.found || 0),0,'no rejected text in a branch');
  console.log('Quick save burst',rapid,'requests,',before.length,'rooms');
  if(!baseline) {
    assert.equal(rapid,1);
    assert.equal(before.length,1);
  }
  if(!baseline){
    await frame.evaluate(async()=>{
      const list=document.querySelector('#msglist'),i=WOS.instance();
      list.dispatchEvent(new WheelEvent('wheel',{deltaY:-380,bubbles:true}));
      list.scrollTop-=380;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      if(WOS.chatScroll.state().stick || WOS.chatScroll.state().gap<280)throw Error('not reading earlier messages');
      const b=list.getBoundingClientRect();
      const cell=[...list.querySelectorAll('[data-xmid]')].find(c=>{
        const rect=c.getBoundingClientRect();
        // The first branch creates a tab strip above the list. Measure
        // where the actual text is on screen, away from either edge.
        return rect.top>b.top+b.height/3 && rect.bottom<b.bottom-2;
      });
      if(!cell)throw Error('no visible message to anchor');
      saves.position={gap:WOS.chatScroll.state().gap,node:cell.dataset.xmid,
        y:cell.getBoundingClientRect().top,who:i.state.who,
        list:i.state.threads[i.state.who]};
    });
  }
  await frame.evaluate(()=>{saves.trace=true;saves.resume();});
  await frame.waitForFunction(()=>saves.returns===saves.requests &&
    !!WOS.instance().__live.keyOfConv[saves.saved]);
  assert.equal(await draft.inputValue(),'改天再聊');
  if (!baseline) {
    await frame.waitForFunction(()=>saves.second!=null);
    assert.equal(await frame.evaluate(()=>saves.second),1,'double tap arrived immediately after receipt');
    const trace=await frame.evaluate(()=>{
      const s=saves,inst=WOS.instance(),live=inst.__live,slot=live.keyOfConv[s.saved];
      s.trace=false;
      return {requests:s.reads.length,bytes:s.reads.reduce((n,v)=>n+v[1],0),reloads:s.reloads,
        matches:inst.ORDER.filter(x=>x===slot).length,
        source:live.convOf[slot].settings.branchOf,
        preview:inst.state.threads[slot]?.[0]?.sid,
        receipt:s.row?.latest?.id,readonly:inst.__viewingConv()};
    });
    console.log('Branch save after receipt',trace);
    assert.equal(trace.matches,1);
    assert.equal(trace.source,'room_1');
    assert.equal(trace.readonly,'room_1');
    assert.deepEqual([trace.requests,trace.bytes,trace.reloads],[0,0,0]);
    assert.ok(trace.preview && trace.preview===trace.receipt);
    const offset=await frame.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const box=document.querySelector('#msglist'),p=saves.position,i=WOS.instance();
      const cell=box.querySelector('[data-xmid="'+p.node+'"]');
      if(!cell || p.who!==i.state.who || p.list!==i.state.threads[p.who])return null;
      const b=box.getBoundingClientRect(),r=cell.getBoundingClientRect();
      const after=WOS.chatScroll.state();
      return {y:r.top-p.y,visible:r.top>=b.top && r.bottom<=b.bottom,
        reading:!after.stick && Math.abs(after.gap-p.gap)<2};
    });
    console.log('Read position',offset);
    assert.ok(offset?.visible && offset.reading && Math.abs(offset.y)<2,'branch displaced the active reader by '+offset?.y);
  }
  await frame.evaluate(()=>{
    const p=saves;p.hold();p.saved=null;
    p.branch('第二頁');
  });
  await frame.waitForFunction(()=>saves.saved);
  await frame.evaluate(()=>{
    const inst=WOS.instance();
    inst.__openConv('room_2');
    inst.__openConv('room_1');
    saves.resume();
  });
  await frame.waitForFunction(()=>saves.returns===saves.requests &&
    !!WOS.instance().__live.keyOfConv[saves.saved]);
  const late=await frame.evaluate(()=>({hops:saves.hops,room:WOS.instance().__viewingConv()}));
  console.log('Late navigation after A → B → A',late);
  if (baseline)return;
  assert.deepEqual(late,{hops:0,room:'room_1'});
  assert.equal(await draft.inputValue(),'改天再聊');
  await frame.evaluate(()=>{
    saves.reloadError=true;saves.gate=null;
    YWQuickChat.run('save','第三頁');
  });
  await frame.waitForFunction(()=>saves.alerts.some(t=>t.includes('已儲存') && t.includes('重新整理')));
  assert.equal(await frame.evaluate(()=>saves.alerts.some(t=>t.includes('fixture roster error'))),false);
  const three=await rows();
  assert.equal(three.length,3);
  await frame.evaluate(()=>{
    saves.reloadError=false;saves.saveError=true;
    saves.branch('第四頁');
  });
  await frame.waitForFunction(()=>saves.alerts.some(t=>t.includes('fixture write failed')));
  assert.deepEqual(await rows(),three);
  await frame.evaluate(()=>{
    saves.saveError=false;
    saves.branch('第四頁');
  });
  await frame.waitForFunction(()=>WOS.instance().__viewingConv()===saves.saved && saves.hops===1);
  assert.deepEqual((await rows()).map(r=>r.title),['第一頁','第二頁','第三頁','第四頁']);
  await frame.evaluate(()=>WOS.instance().__openConv('room_1'));
  await frame.waitForFunction(()=>{
    const i=WOS.instance();
    return i.__viewingConv()==='room_1' && i.state.threads[i.state.who]?.some(m=>m.sid==='m_read_1_149');
  });
  await frame.evaluate(()=>{
    saves.hold();saves.saved=null;
    saves.branch('背景完成');
  });
  await frame.waitForFunction(()=>saves.saved);
  const covered=await frame.evaluate(async()=>{
    const inst=WOS.instance(), p=saves;
    const before=p.reloads, alerts=p.alerts.length;
    dispatchEvent(new Event('wos:park'));
    p.resume();
    await p.task;
    const result={reloads:p.reloads-before,alerts:p.alerts.slice(alerts),pending:p.requests-p.returns};
    dispatchEvent(new Event('wos:unpark'));
    return result;
  });
  assert.deepEqual(covered,{reloads:0,alerts:[],pending:0},'a parked reader should not reload or toast');
  await frame.waitForFunction(()=>!!WOS.instance().__live.keyOfConv[saves.saved]);
  assert.equal(await frame.evaluate(()=>WOS.instance().__viewingConv()),'room_1');
  for (const mode of ['roster','messages']) {
    const initial=await frame.evaluate(mode=>{
      const p=saves;
      p.gate=null;p.saved=null;p.stale={mode};p.events=0;p.testMode=mode;
      p.watch=()=>{ p.events++; };
      document.addEventListener('wos:chat-roster',p.watch);
      p.branch('重讀至一半 '+mode);
      return {reloads:p.reloads,hops:p.hops};
    },mode);
    await frame.waitForFunction(()=>saves.stale?.release!=null);
    const pending=await frame.evaluate(async()=>{
      const p=saves,i=WOS.instance(),roster=p.events,alerts=p.alerts.length,t=p.stale;
      const records=i.state.threads[i.state.who];
      dispatchEvent(new Event('wos:park'));
      const stopped=t.signal?.aborted;
      // A delayed provider cannot keep the save button locked once hidden.
      await p.task;
      t.release();
      await new Promise(resolve=>setTimeout(resolve,0));
      const result={stopped,returned:t.returned,events:p.events-roster,
        alerts:p.alerts.slice(alerts),unchanged:records===i.state.threads[i.state.who],
        reloads:p.reloads,hops:p.hops};
      p.stale=null;p.events=0;
      dispatchEvent(new Event('wos:unpark'));
      return result;
    });
    console.log('Branch refresh interrupted at '+mode,pending);
    assert.deepEqual(pending,{stopped:true,returned:true,events:0,alerts:[],unchanged:true,
      reloads:initial.reloads+1,hops:initial.hops},mode);
    await frame.waitForFunction(()=>{
      const p=saves, i=WOS.instance(), key=i.__live.keyOfConv[p.saved];
      return p.events>0 && key && i.__live.convOf[key].title==='重讀至一半 '+(p.testMode||'') &&
        i.__threadLoaded(i.state.who);
    });
    await frame.evaluate(()=>document.removeEventListener('wos:chat-roster',saves.watch));
    assert.equal(await frame.evaluate(()=>WOS.instance().__viewingConv()),'room_1');
    assert.equal(await draft.inputValue(),'改天再聊');
  }
  await frame.evaluate(()=>{
    saves.hold();saves.saved=null;
    saves.branch('其他帳號不可見');
  });
  await frame.waitForFunction(()=>saves.saved);
  const retired=await frame.evaluate(async()=>{
    const p=saves;
    top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'new_reader'}}));
    const before=p.reloads,alerts=p.alerts.length;
    p.resume();
    await p.task;
    return p.reloads===before && p.alerts.length===alerts && p.hops===1 && p.requests===p.returns;
  });
  assert.ok(retired,'retired account received old room updates');
  console.log('✓ One save, current room only, failed refresh, write retry, parking and owner change');
}

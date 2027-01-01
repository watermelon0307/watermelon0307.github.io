// PERF_ONLY=stream node tools/perf-test/perf.mjs
// Drive deterministic SSE boundaries without any provider, account or actual charge.
import assert from 'node:assert/strict';
export function installStreamFixture(host) {
  if (window !== top) return;
  const request = window.fetch;
  const encoder = new TextEncoder();
  window.__chunks = [];
  window.fetch = function (url, options) {
    const full = String(url?.url || url);
    if (!full.startsWith('https://' + host + '/') || !full.includes('/chat/completions') || !options?.body)
      return request.call(this, url, options);
    const b=JSON.parse(options.body);
    if (!b.stream || !JSON.stringify(b.messages).includes('測試海風'))
      return request.call(this, url, options);
    let controller;
    const scenario = {
      messages:b.messages,
      bytes(text) { controller.enqueue(encoder.encode(text)); },
      close(){controller.close();},
      data(content,stop=false) {
        const chunk={id:'stream', model:b.model, choices:[{index:0, delta:content ? {content} : {},finish_reason:stop?'stop':null}]};
        controller.enqueue(encoder.encode('data: '+JSON.stringify(chunk)+'\n\n'));
      },
      end() {
        scenario.data('',true);
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
      cut(){ controller.error(new TypeError('Failed to fetch')); }
    };
    const body=new ReadableStream({
      start(c) {
        controller=c;
        options.signal?.addEventListener('abort',()=>{
          if(scenario.ignoreAbort)return;
          scenario.aborted=true;
          c.error(new DOMException('aborted','AbortError'));
        },{once:true});
      },
      cancel() { scenario.readerCancelled=true; }
    });
    window.__chunks.push(scenario);
    return Promise.resolve(new Response(body,{headers:{'Content-Type':'text/event-stream'}}));
  };
}
export async function verifyStream({p,mf,cid,api,errs}) {
  await mf.waitForFunction(()=>window.WOS?.instance()?.__xp && WOS.instance().__xm);
  const base='/api/conversations/'+cid;
  const res=await api(p,base,{method:'PUT',body:{settings:{mode:'novel'}}});
  assert.equal(res.status,200);
  await mf.evaluate(()=>{
    const i=WOS.instance();
    window.__observed={events:[],renders:0};
    WOS.on(e=>{
      if (e.type==='message_preview') __observed.events.push(e);
    });
    const orig=i.renderVals;
    i.renderVals=function(...args){__observed.renders++;return orig.apply(this,args)};
  });
  const view=()=>mf.evaluate(()=>Array.from(document.querySelectorAll('.cr-their .xs-orig'),e=>e.textContent));
  const waitText=async text=>{
    try { await mf.waitForFunction(text=>Array.from(document.querySelectorAll('.cr-their .xs-orig')).some(e=>e.textContent.includes(text)),text,{timeout:6000}); }
    catch(e){ console.error(await view(),errs,await mf.evaluate(()=>[WOS.instance().__textStreams.size,__observed,WOS.instance().state.view])); throw e; }
  };
  const start=async n=>{
    const m=await api(p,base+'/messages',{body:{text:'測試海風 '+n,replyAs:'text',operationId:'stream_test_'+n}});
    assert.equal(m.status,200);
    await p.waitForFunction(n=>__chunks.length>=n,n,{timeout:18000});
    await p.evaluate(n=>__chunks[n-1].data('風來了'+n),n);
    await waitText('風來了'+n);
  };
  const done=async()=>{
    await mf.waitForFunction(()=>!WOS.instance().__textStreams.size && !WOS.instance().__generating(WOS.instance().state.who),null,{timeout:13000});
    return (await api(p,base+'/messages?limit=60')).body;
  };
  await mf.waitForFunction(()=>WOS.instance().__refreshComposer && document.querySelector('#draft'));
  const composer=await mf.evaluate(()=>{
    const input=document.querySelector('#draft'), logic=WOS.instance();
    const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
    const before=__observed.renders;
    const rows=['好','好呀',' ','','晚點回來',''].map(value=>{
      set.call(input,value);
      input.dispatchEvent(new Event('input',{bubbles:true}));
      const send=document.querySelector('.cr-send');
      const {xmic,sendOp}=logic.__composerState(value);
      return input.value===value && logic.state.draft===value && +send.style.opacity===sendOp &&
        !!document.querySelector('.xp-mic')===!!xmic.on && (send.style.display==='none')===!!xmic.on;
    });
    return {rows,renders:__observed.renders-before};
  });
  assert.deepEqual(composer,{rows:Array(6).fill(true),renders:0});
  if (process.env.STREAM_VOICE==='1') {
    // Route real assistant events through the room and its automatic reader.
    // Only the speech device is replaced. No external service or speaker.
    await mf.waitForFunction(()=>WOS.instance()?.__ywcv);
    await mf.evaluate(()=>{
      const i=WOS.instance(),ch=i.__live.charOf[i.state.who];
      ch.data.voice={provider:'browser'};
      window.spoken=[];
      Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text}}});
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices(){return []},cancel(){},speak(s){
          spoken.push(s.text);s.onstart?.();queueMicrotask(()=>s.onend?.());
        }
      }});
      localStorage.setItem('warmth.voice.autoplay','1');
      i.renderVals();
    });
    const heard=()=>mf.evaluate(()=>[...spoken]);
    // Stored responses queue after 180 ms. A temporary bubble may still
    // be using the 1200 ms fallback when generation ends. Wait in the
    // document for the real callback and observe the full quiet window
    // for negative cases, including a delayed duplicate.
    const spokenCount=n=>mf.waitForFunction(n=>spoken.length>=n,n,{timeout:6000});
    const settled=()=>mf.evaluate(()=>new Promise(done=>setTimeout(done,1500)));
    await start(1);
    await p.waitForTimeout(780);
    const early=await heard();
    const first=await mf.evaluate(()=>{
      const i=WOS.instance(),m=i.state.threads[i.state.who].at(-1);
      return {live:i.__textStreams.has(m.sid),button:[...document.querySelectorAll('[data-yvp]')].some(el=>el.dataset.yvp===String(m.id))};
    });
    await p.evaluate(()=>{__chunks[0].data('，海鳥飛來。');__chunks[0].end()});
    await done();
    await waitText('海鳥飛來');
    await spokenCount(1);
    const final=await heard();
    console.log('Speech before and after final text',early,first,final);
    assert.equal(first.live,true);
    assert.deepEqual(early,[]);
    assert.equal(first.button,false);
    assert.equal(final.length,1);
    assert.match(final[0],/^風來了[一1]，海鳥飛來。?$/);
    await start(2);
    await mf.fill('#draft','我先打字');
    await p.evaluate(()=>{__chunks[1].data('，無須朗讀。');__chunks[1].end()});
    await done();
    await settled();
    assert.deepEqual(await heard(),final);
    assert.equal(await mf.inputValue('#draft'),'我先打字');
    await mf.fill('#draft','');
    const results=[];
    for (const n of [3,4,5,6]) {
      await start(n);
      await mf.waitForFunction(()=>WOS.instance().__textStreams.size>0);
      if(n===3) await mf.locator('[aria-label="停止 TA 這次的回覆"]').click({timeout:5000});
      else {
        const sid=await mf.evaluate(()=>[...WOS.instance().__textStreams.keys()][0]);
        await p.evaluate(({n,sid,cid})=>{
          const {db}=YWVecMemApp;
          if(n===4){
            const row=db.get("SELECT id,meta FROM messages WHERE conversation_id=? AND sender='user' AND content=?",cid,'測試海風 '+n);
            db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({...JSON.parse(row.meta),hidden:true}),row.id);
          }
          if(n===5)db.run("UPDATE messages SET meta='[]' WHERE id=?",sid);
          __chunks[n-1].data('，留到明天。');__chunks[n-1].end();
        },{n,sid,cid});
      }
      await done();
      if(n===6)await spokenCount(2);
      await settled();
      results.push(await heard());
    }
    console.log('Autoplay after stop, obsolete source, invalid reply and recovery',results);
    assert.deepEqual(results.slice(0,3),[final,final,final]);
    assert.equal(results[3].length,2);
    assert.match(results[3][1],/^風來了[六6]，留到明天。?$/);
    assert.deepEqual(errs,[]);
    console.log('✓ Read the completed reply once. Typing cancelled the next pending reply.');
    return;
  }
  await start(1);
  await mf.fill('#draft','未送出');
  // Cross an actual SQL checkpoint before the next group of chunks.
  await new Promise(done=>setTimeout(done,850));
  await p.evaluate(()=>{for(const c of '，海面上閃著柔和的光。')__chunks[0].data(c)});
  await waitText('柔和的光。');
  const seq=await mf.evaluate(()=> {
    const last=__observed.events.at(-1);
    if (!last) return null;
    const store=WOS.instance().__textStreams.get(last.id);
    const accepted=store.read();
    for (const bad of [{seq:0},{conversationId:'other'},{generation:'other'},{turnId:'other'},{sender:'other'}])
      store.accept({...last,seq:last.seq+1,...bad,text:'錯誤的過時內容'});
    return [__observed.events.length,store.read()===accepted];
  });
  assert.ok(seq && seq[0]>=1 && seq[0]<10 && seq[1],JSON.stringify(seq));
  assert.equal(await mf.inputValue('#draft'),'未送出');
  const before=await mf.evaluate(()=>__observed.renders);
  await p.evaluate(()=>__chunks[0].data('海鳥'));
  await waitText('海鳥');
  const after=await mf.evaluate(()=>__observed.renders);
  const timings=await p.evaluate(()=>WarmthFluid.snapshot().stream);
  assert.ok(timings?.n>0,JSON.stringify(timings));
  console.log('✓ 串流預覽合併、過時事件隔離、保留草稿', {timings,hostRenders:after-before});
  await p.evaluate(()=>{__chunks[0].data('飛來');__chunks[0].end()});
  const complete=await done();
  const first=complete.filter(m=>m.content.includes('風來了1'));
  assert.equal(first.length,1);
  assert.equal(first[0].content,'風來了1，海面上閃著柔和的光。海鳥飛來');
  await waitText('海鳥飛來');
  console.log('✓ 結尾不等待計時器，實際資料庫只落一則完整訊息');
  await start(2);
  await p.evaluate(()=>__chunks[1].data('保留停止前的字'));
  await waitText('保留停止前的字');
  assert.equal((await api(p,'/api/generation/stop',{body:{}})).status,400);
  assert.equal((await api(p,'/api/generation/stop',{body:{conversationId:'wrong'}})).body.stopped,0);
  await mf.locator('[aria-label="停止 TA 這次的回覆"]').click({timeout:5000});
  const stopped=await done();
  assert.ok(await p.evaluate(()=>__chunks[1].aborted));
  assert.equal(stopped.filter(m=>m.content==='風來了2保留停止前的字').length,1);
  console.log('✓ 其他對話無法取消，首段後仍可停止，保留部分內容');
  await start(3);
  await p.evaluate(()=>{__chunks[2].data('最後一段');__chunks[2].cut()});
  const partial=await done();
  assert.equal(partial.filter(m=>m.content==='風來了3最後一段').length,1);
  assert.ok(partial.some(m=>m.kind==='system' && m.meta.cut && m.meta.errActs?.includes('continue')));
  assert.equal(await p.evaluate(()=>__chunks.length),3);
  assert.deepEqual(errs,[]);
  const metrics=await p.evaluate(()=>WarmthFluid.snapshot().models);
  assert.equal(metrics.n,3);
  assert.equal(metrics.first.n,3);
  assert.deepEqual([metrics.ok,metrics.cancelled,metrics.failed],[1,1,1]);
  assert.equal(metrics.adapters.length,1);
  assert.equal(metrics.tokens,null);
  console.log('✓ 斷線保留最後一段，可繼續，沒有自動重複發送');
  console.log('✓ 三次串流首字各計一次，成功、停止、服務失敗各一，沒有推估用量');
  await start(4);
  const streaming=await mf.evaluate(()=>[...WOS.instance().__textStreams.keys()][0]);
  assert.ok(streaming);
  const removed=await api(p,'/api/messages/'+streaming,{method:'DELETE'});
  assert.equal(removed.status,200);
  await p.evaluate(()=>{__chunks[3].data('刪除後不該寫入');__chunks[3].end()});
  const gone=await done();
  assert.ok(!gone.some(m=>m.id===streaming || m.content.includes('刪除後不該寫入')));
  const trash=await p.evaluate(id=>YWVecMemApp.db.get('SELECT content,deleted_at FROM messages WHERE id=?',id),streaming);
  assert.ok(!trash || (trash.deleted_at && trash.content==='風來了4'));
  console.log('✓ 刪除串流中的訊息後，晚到的內容也不覆寫垃圾桶');
  // Interleave a change after the first SQLite checkpoint, before the last
  // chunk. The pending writer must never undo a newer edit or a withdrawal.
  let n=4;
  for(const kind of ['source-edit','source-recall','source-delete','reply-edit','reply-recall','variant',
    'source-hidden','reply-hidden','source-rejected','reply-rejected','source-error','reply-error','source-invalid','reply-invalid']){
    await start(++n);
    const mid=await mf.evaluate(()=>[...WOS.instance().__textStreams.keys()][0]);
    assert.ok(mid,kind);
    await p.evaluate(({mid,cid,n,kind})=>{
      const {db}=YWVecMemApp;
      const reply=db.get('SELECT * FROM messages WHERE id=? AND conversation_id=?',mid,cid);
      const source=db.get("SELECT * FROM messages WHERE conversation_id=? AND sender='user' AND content=? AND deleted_at IS NULL",cid,'測試海風 '+n);
      if(!reply||!source)throw Error('lost test turn');
      if(kind==='variant')db.run('UPDATE turns SET active_variant=active_variant+1 WHERE id=?',reply.turn_id);
      else if(kind==='source-delete')db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),source.id);
      else if(kind==='source-edit')db.run('UPDATE messages SET content=? WHERE id=?','修改後的原文',source.id);
      else{
        const row=kind.startsWith('source')?source:reply;
        const key=kind.split('-')[1];
        const field=key==='edit'?'edited':key==='recall'?'recalled':key;
        db.run('UPDATE messages SET meta=? WHERE id=?',
          field==='invalid'?'[]':JSON.stringify({...JSON.parse(row.meta),[field]:true}),row.id);
      }
      __chunks[n-1].data('已過時的尾段');
      __chunks[n-1].end();
    },{mid,cid,n,kind});
    await done();
    const saved=await p.evaluate(({mid,cid})=>{
      const {db}=YWVecMemApp;
      const row=db.get('SELECT content,meta FROM messages WHERE id=?',mid);
      return {...row,meta:JSON.parse(row.meta),extras:db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND content LIKE '%已過時的尾段%'",cid).n};
    },{mid,cid});
    assert.equal(saved.content,'風來了'+n,kind);
    assert.equal(saved.extras,0,kind);
    if(kind==='reply-edit')assert.ok(saved.meta.edited);
    if(kind==='reply-recall')assert.ok(saved.meta.recalled);
    console.log('✓ 避免過時串流覆寫',kind);
  }
  await p.evaluate(()=>localStorage.setItem('warmth.ai.idle','10'));
  await start(++n);
  // Both comments and valid empty deltas are common while a proxy waits.
  // Neither justifies an unbounded wait or another charge for a new request.
  const idle=await p.evaluate(async n=>{
    const test=__chunks[n-1],start=performance.now();
    test.data('，請保留。');
    let pulses=0;
    while(!test.aborted && performance.now()-start<13500){
      await new Promise(done=>setTimeout(done,450));
      if(test.aborted)break;
      test.bytes(': keepalive\r\n\r\ndata: {"choices":[{"delta":{"content":""}}]}\n\n');
      pulses++;
    }
    localStorage.removeItem('warmth.ai.idle');
    return {aborted:!!test.aborted,pulses,ms:Math.round(performance.now()-start)};
  },n);
  console.log('heartbeat',idle);
  assert.equal(idle.aborted,true,'empty deltas kept an interrupted stream alive');
  assert.ok(idle.ms>=9900 && idle.pulses>1);
  const afterIdle=await done();
  assert.equal(afterIdle.filter(m=>m.content==='風來了'+n+'，請保留。').length,1);
  assert.equal(await p.evaluate(()=>__chunks.length),n,'no automatic replay after an idle timeout');
  assert.ok(afterIdle.slice(-3).some(m=>m.kind==='system' && m.meta.cut && m.meta.errActs?.includes('continue')));
  console.log('✓ 空串流不延長等待，逾時保留已顯示內容，由使用者選擇接續');
  await start(++n);
  await p.evaluate(n=>{
    const test=__chunks[n-1];
    test.bytes('data: {"choices":[{"delta":{"content":"，潮水🌊"}}]}\r\rdata: [DO');
    test.bytes('NE]\r\r');
    test.data('結束後的多餘資料');
    test.close();
  },n);
  const cr=await done();
  assert.equal(cr.filter(m=>m.content==='風來了'+n+'，潮水🌊').length,1);
  assert.ok(!cr.some(m=>m.content.includes('結束後的多餘資料')));
  assert.equal(await p.evaluate(()=>__chunks.length),n);
  console.log('✓ 支援 CR 換行，忽略結束標記後的多餘文字');
  await start(++n);
  await p.evaluate(n=>{__chunks[n-1].ignoreAbort=true;},n);
  await mf.locator('[aria-label="停止 TA 這次的回覆"]').click({timeout:5000});
  const ignored=await done();
  assert.ok(await p.evaluate(n=>__chunks[n-1].readerCancelled,n));
  assert.equal(ignored.filter(m=>m.content==='風來了'+n).length,1);
  assert.equal(await p.evaluate(()=>__chunks.length),n);
  console.log('✓ 轉接器忽略取消訊號時，按停止仍可釋放讀取並保留文字');
  await start(++n);
  await p.evaluate(n=>{
    const t=__chunks[n-1];
    t.bytes('id: 1\r\ndata: {"choices":\r');
    t.bytes('\n: pulse\r\ndata: [{"delta":{"content":"，清晨🌿"},\r\n');
    t.bytes('data: "finish_reason":"stop"}]}\r\n\r\ndata: [DONE]\r');
    t.close();
  },n);
  const multi=await done();
  assert.equal(multi.filter(m=>m.content==='風來了'+n+'，清晨🌿').length,1);
  assert.equal(await p.evaluate(()=>__chunks.length),n);
  console.log('✓ 跨行資料在聊天記錄只寫入一則，保留表情與標點');
  for(const broken of [false,true]) {
    await start(++n);
    const before=await p.evaluate(()=>WarmthFluid.snapshot().models.failed);
    await p.evaluate(({n,broken})=>{
      const t=__chunks[n-1];
      t.data('，保留前段。');
      if (broken) t.bytes('data: {"choices":\r\n\r\ndata: [DONE]\n\n');
      t.close();
    },{n,broken});
    const cut=await done();
    assert.equal(cut.filter(m=>m.content==='風來了'+n+'，保留前段。').length,1);
    assert.ok(cut.slice(-2).some(m=>m.kind==='system' && m.meta.cut && m.meta.errActs?.includes('continue')));
    assert.equal(await p.evaluate(()=>__chunks.length),n,'interrupted request must not replay');
    assert.equal(await p.evaluate(()=>WarmthFluid.snapshot().models.failed),before+1);
  }
  console.log('✓ 意外結束和損壞分段都保留前段與手動接續，不會另送請求或列為成功');
  // A foreground reply that already spans several screens must not be
  // converted to a folded history preview at a checkpoint or final save.
  await start(++n);
  const prose='沿著河岸散步，記下橋旁的白花與樹影。'.repeat(180)+'步道的盡頭';
  await p.evaluate(({n,prose})=>__chunks[n-1].data(prose),{n,prose});
  await waitText('步道的盡頭');
  const viewOfLongReply=async scroll=>{
    const list=document.querySelector('#msglist');
    const reply=()=>[...list.querySelectorAll('.cr-their .xp-bub')].find(b=>b.textContent.includes('步道的盡頭'));
    if(scroll)WOS.instance().setState({});
    const settle=async()=>{for(let i=0;i<10;i++)await new Promise(requestAnimationFrame);};
    await settle();
    if(scroll){
      if(!reply() || reply().hasAttribute('data-yq-fold'))return {folded:true};
      list.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-500}));
      list.scrollTop=list.scrollHeight-list.clientHeight-1600;
      await settle();
    }
    const b=reply();
    return {folded:!b || b.hasAttribute('data-yq-fold'),height:b?.clientHeight,
      top:b?.getBoundingClientRect().top-list.getBoundingClientRect().top,...WOS.chatScroll.state()};
  };
  const reading=await mf.evaluate(viewOfLongReply,true);
  assert.equal(reading.folded,false,'running reply was folded');
  assert.ok(!reading.stick && reading.gap>1300 && reading.height>2500,JSON.stringify(reading));
  await p.evaluate(n=>{__chunks[n-1].data('。');__chunks[n-1].end();},n);
  const saved=await done(),finished=await mf.evaluate(viewOfLongReply,false);
  assert.equal(saved.filter(m=>m.content==='風來了'+n+prose+'。').length,1);
  assert.equal(finished.folded,false,'commit folded the reply');
  assert.ok(!finished.stick && finished.gap>1300 && finished.height>2500,JSON.stringify(finished));
  assert.ok(Math.abs(finished.top-reading.top)<5,JSON.stringify({reading,finished}));
  console.log('✓ 長篇回覆途中與落盤都不摺疊，保留讀到的段落', {reading,finished});
  assert.deepEqual(errs,[]);
}

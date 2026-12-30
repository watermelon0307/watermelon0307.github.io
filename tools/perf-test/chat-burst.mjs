// Hold both sides of the "I'm done" interaction. The message rows and queue
// notifications come from the app's local API. No model is called.
import assert from 'node:assert/strict';

// A saved message must remain actionable even if the tab is reloaded before
// "I'm done". Exercise the real API, a fresh JS heap and the actual button.
export async function verifyBurstReload(page,frame,openMain){
  const before=await frame.evaluate(async()=>{
    const url='/api/conversations/room_1';
    await WOS.api(url,{method:'PUT',body:{settings:{burst:'manual'}}});
    for(const text of ['第一段要點','第二段要點']){
      await WOS.api(url+'/messages',{body:{text}});
    }
    return WOS.api(url+'/burst');
  });
  assert.equal(before.n,2);
  await page.evaluate(()=>__yuwenLocal.flush());
  // The app replaces the visible path with /. The fixture serves files only.
  const {origin}=new URL(page.url());
  await page.route(u=>u.origin===origin&&u.pathname==='/',r=>r.continue({url:origin+'/index.html'}));
  await page.addInitScript(()=>{
    if(window===top)localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({
      user:{id:'u_test'},refresh_token:'fixture-only'
    }));
  });
  const reopen=async()=>{
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    const current=await openMain();
    await current.evaluate(()=>WOS.instance().__openConv('room_1'));
    await current.waitForFunction(()=>WOS.instance().__viewingConv?.()==='room_1' && !!document.querySelector('#draft'));
    return current;
  };
  const current=await reopen();
  const status=async frame=>frame.evaluate(async()=>{
    const {mode,n,until}=await WOS.api('/api/conversations/room_1/burst');
    return {mode,n,until};
  });
  const after=await status(current);
  console.log('manual reload',JSON.stringify({before,after}));
  assert.deepEqual(after,{mode:'manual',n:2,until:0});
  const button=current.locator('.xl-burst.on .xl-bgo');
  await button.waitFor({state:'visible'});
  assert.equal(await button.innerText(),'說完了');
  await current.waitForFunction(()=>document.querySelector('.xl-burst.on .xl-bt')?.textContent.includes('已傳 2 則'));
  await current.evaluate(async()=>{
    const path='/api/conversations/room_1';
    const first=WOS.instance().state.threads[WOS.instance().state.who].find(m=>m.text==='第一段要點');
    await WOS.api('/api/messages/'+first.sid+'/recall',{body:{}});
    await WOS.api(path+'/messages',{body:{text:'第三段要點'}});
  });
  assert.deepEqual(await status(current),after);
  const sealed=await current.evaluate(async()=>{
    const path='/api/conversations/room_1';
    const second=WOS.instance().state.threads[WOS.instance().state.who].find(m=>m.text==='第二段要點');
    const end=(await WOS.api(path+'/messages',{body:{text:'封檔邊界'} })).id;
    const pending=async()=>(await WOS.api(path+'/burst')).n;
    const counts=[await pending()];
    await WOS.api('/api/messages/'+second.sid+'/seal',{body:{}});
    counts.push(await pending());
    await WOS.api('/api/messages/'+end+'/seal',{body:{}});
    counts.push(await pending());
    await WOS.api(path+'/unseal',{body:{}});
    counts.push(await pending());
    return counts;
  });
  console.log('manual seal',sealed);
  assert.deepEqual(sealed,[3,2,0,0]);
  await current.evaluate(()=>WOS.api('/api/conversations/room_1/messages',{body:{text:'清空前的待回覆'}}));
  await button.waitFor({state:'visible'});
  await current.evaluate(()=>WOS.api('/api/conversations/room_1/wipe',{body:{forget:true}}));
  await button.waitFor({state:'hidden'});
  await page.evaluate(()=>__yuwenLocal.flush());
  const cleared=await status(await reopen());
  assert.deepEqual(cleared,{mode:'manual',n:0,until:0});
  return {after,sealed,cleared};
}

export async function verifyBurst(frame,select){
  const setup=await frame.evaluate(async()=>{
    const api=WOS.api;
    const path='/api/conversations/room_1';
    await api(path,{method:'PUT',body:{settings:{burst:'manual'}}});
    const read=Promise.withResolvers(),sent=Promise.withResolvers();
    window.burstProbe={read,sent,api,reads:0,posts:0,
      pill:()=>document.querySelector('.xl-burst.on .xl-bt')?.textContent||'',
      button:()=>document.querySelector('.xl-bgo'),
      settle:()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))};
    WOS.api=async function(url,options){
      if(url!==path+'/burst')return api.call(this,url,options);
      if(options?.body){
        burstProbe.posts++;
        return burstProbe.sent.promise;
      }
      const value=await api.call(this,url,options);
      burstProbe.reads++;
      if(burstProbe.reads===1)await read.promise;
      return value;
    };
    return (await api(path+'/burst')).mode;
  });
  assert.equal(setup,'manual');
  const send=async n=>{
    await frame.locator('#draft').fill('讀書會筆記 '+n);
    await frame.locator('.cr-send').click();
    await frame.waitForFunction(n=>burstProbe.pill().includes('已傳 '+n+' 則'),n);
    assert.equal(await frame.locator('#draft').inputValue(),'');
  };
  try{
    await select(frame,1);
    await frame.waitForFunction(()=>burstProbe.reads===1);
    await frame.locator('#draft').fill('輸入法尚未選字');
    const protectedDraft=await frame.evaluate(async()=>{
      const editor=document.getElementById('draft'),i=WOS.instance();
      const {seq,draft}=i.state;
      const begin=WOS.beginMessage;
      let attempts=0;
      WOS.beginMessage=()=>{attempts++;return null;};
      try{
        for(const flags of [{isComposing:true},{keyCode:229},{repeat:true},{ctrlKey:true,repeat:true}]){
          editor.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter',...flags}));
        }
        const handled=new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter'});
        handled.preventDefault();
        editor.dispatchEvent(handled);
        const newline=new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter',shiftKey:true,repeat:true});
        editor.dispatchEvent(newline);
        const skipped=attempts===0 && !newline.defaultPrevented;
        document.querySelector('.cr-send').click();
        await burstProbe.settle();
        return {skipped,attempts,retained:!!draft&&seq===i.state.seq&&editor.value===draft&&i.state.draft===draft};
      }finally{WOS.beginMessage=begin;}
    });
    console.log('Draft guard',protectedDraft);
    assert.deepEqual(protectedDraft,{skipped:true,attempts:1,retained:true});
    await send(1);
    const retained=await frame.evaluate(async()=>{
      burstProbe.read.resolve();
      await burstProbe.settle();
      return burstProbe.pill().includes('已傳 1 則');
    });
    await send(2);
    await frame.locator('.xl-bgo').click();
    await frame.waitForFunction(()=>burstProbe.posts===1);
    const pending=await frame.evaluate(async()=>{
      const before=burstProbe.button().firstChild;
      WOS.instance().setState({});
      await burstProbe.settle();
      burstProbe.button().dispatchEvent(new MouseEvent('click',{bubbles:true}));
      return {disabled:burstProbe.button().disabled,stable:before===burstProbe.button().firstChild};
    });
    await send(3);
    const current=await frame.evaluate(async()=>{
      burstProbe.sent.resolve({went:true});
      await burstProbe.settle();
      return {retained:burstProbe.pill().includes('已傳 3 則'),enabled:!burstProbe.button().disabled,
        posts:burstProbe.posts};
    });
    const retry=await frame.evaluate(async()=>{
      burstProbe.sent=Promise.withResolvers();
      burstProbe.button().click();
      burstProbe.sent.reject(Error('模擬離線'));
      await burstProbe.settle();
      const recovered=burstProbe.pill().includes('已傳 3 則') && !burstProbe.button().disabled;
      burstProbe.sent=Promise.withResolvers();
      burstProbe.button().click();
      burstProbe.sent.resolve({went:true});
      await burstProbe.settle();
      return {recovered,hidden:!burstProbe.pill(),posts:burstProbe.posts};
    });
    const result={retained,pending,current,retry,protectedDraft};
    console.log('burst',JSON.stringify(result));
    assert.deepEqual(result,{protectedDraft,retained:true,pending:{disabled:true,stable:true},
      current:{retained:true,enabled:true,posts:1},retry:{recovered:true,hidden:true,posts:3}});
    // The earlier POSTs were held at the UI boundary. Check that deleting
    // queued sources updates the real service state, not only the badge.
    const queue=await frame.evaluate(async()=>{
      WOS.api=burstProbe.api;
      const path='/api/conversations/room_1';
      const rows=()=>WOS.api(path+'/burst');
      const i=WOS.instance();
      const ids=i.state.threads[i.state.who].filter(m=>m.from==='me'&&m.text.startsWith('讀書會筆記 ')).map(m=>m.sid);
      const initial=await rows();
      await WOS.api('/api/messages/'+ids[0],{method:'DELETE'});
      const afterDelete=await rows();
      await WOS.api('/api/messages/'+ids[1]+'/recall',{body:{}});
      const afterRecall=await rows();
      await WOS.api(path+'/wipe',{body:{forget:true}});
      const wiped=await rows();
      return {until:initial.until,counts:[initial.n,afterDelete.n,afterRecall.n,wiped.n]};
    });
    console.log('manual queue',JSON.stringify(queue));
    assert.deepEqual(queue,{until:0,counts:[3,2,1,0]});
    await frame.waitForFunction(()=>!burstProbe.pill());
    result.queue=queue;
    const modeChange=await frame.evaluate(async()=>{
      const path='/api/conversations/room_1';
      const change=burst=>WOS.api(path,{method:'PUT',body:{settings:{burst}}});
      await change('auto');
      try{
        await WOS.api(path+'/messages',{body:{text:'下一本書我想選，'}});
        const before=await WOS.api(path+'/burst');
        await change('manual');
        const after=await WOS.api(path+'/burst');
        return {timer:before.until>0,kept:after.n===1,manual:after.mode==='manual',stopped:after.until===0};
      }finally{await WOS.api(path+'/wipe',{body:{forget:true}});}
    });
    assert.deepEqual(modeChange,{timer:true,kept:true,manual:true,stopped:true});
    result.modeChange=modeChange;
    await frame.evaluate(async()=>{
      await WOS.api('/api/conversations/room_3',{method:'PUT',body:{settings:{burst:'auto'}}});
    });
    await select(frame,3);
    const timing=await frame.evaluate(async()=>{
      const path='/api/conversations/room_3';
      const api=WOS.api, pings=[];
      let tap;
      const held=Promise.withResolvers();
      WOS.api=async function(url,options){
        if(url===path+'/typing') pings.push(options.body);
        if(url===path+'/burst' && options?.body){
          tap=options.body;
          return held.promise;
        }
        return api.call(this,url,options);
      };
      try{
        const editor=document.getElementById('draft');
        const compose=on=>editor.dispatchEvent(new CompositionEvent('composition'+(on?'start':'end'),{bubbles:true}));
        compose(true);
        compose(false);
        const idle=pings.length;
        const send=async text=>{
          await api(path+'/messages',{body:{text}});
          await burstProbe.settle();
          return api(path+'/burst');
        };
        // A continuation marker preserves the long wait even on slow CI.
        const first=await send('我跟你說，');
        compose(true);
        compose(false);
        burstProbe.button().click();
        if (!tap) throw Error('Expected a tagged manual submission');
        const second=await send('還有，');
        compose(true);
        compose(false);
        const stale=await api(path+'/burst',{body:tap});
        held.resolve(stale);
        await burstProbe.settle();
        const remaining=await api(path+'/burst');
        return {idle,tagged:!!first.batch && first.batch===tap.batch && tap.batch!==second.batch,
          pings:pings.map((v,i)=>[v.on,v.batch===(i<2?first.batch:second.batch)]),
          stale:stale.went,count:remaining.n,kept:remaining.batch===second.batch,
          enabled:!burstProbe.button().disabled};
      }finally{
        held.resolve({went:false});
        WOS.api=api;
        await api(path+'/wipe',{body:{forget:true}});
        await api(path,{method:'PUT',body:{settings:{burst:'manual'}}});
      }
    });
    console.log('IME and delayed reply',timing);
    assert.deepEqual(timing,{idle:0,tagged:true,pings:[[true,true],[false,true],[true,true],[false,true]],
      stale:false,count:2,kept:true,enabled:true});
    result.timing=timing;
    return result;
  }finally{
    await frame.evaluate(()=>{
      burstProbe.read.resolve();
      burstProbe.sent.resolve({went:true});
      WOS.api=burstProbe.api;
    });
  }
}

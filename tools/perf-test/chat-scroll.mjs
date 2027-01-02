// Exercise short native pans in a live WARMTH room. Large swipes alone
// miss the case where auto-follow keeps reclaiming the last few pixels.
import assert from 'node:assert/strict';

export async function verifyScroll(page, frame, baseline) {
  // Only Chromium can dispatch trusted multi-step touch input through CDP.
  // Use the engine's own wheel input on WebKit and check the same anchors.
  const webkit=page.context().browser()?.browserType().name()==='webkit';
  const cdp=webkit?null:await page.context().newCDPSession(page);
  const list=frame.locator('#msglist');
  const state=()=>frame.evaluate(()=>{
    const el=document.getElementById('msglist');
    return {...WOS.chatScroll.state(),top:el.scrollTop,height:el.scrollHeight,viewport:el.clientHeight};
  });
  const latest=async()=>{
    await frame.evaluate(()=>WOS.chatScroll.force());
    await frame.waitForFunction(()=>WOS.chatScroll.atLatest() && Math.abs(WOS.chatScroll.state().gap)<2);
  };
  // A cached chat can be mounted while the desktop transition still covers
  // its iframe. Wait for an actionable list and a real hit in both documents.
  await list.click({trial:true,timeout:25000});
  const point=await frame.waitForFunction(()=>{
    const el=document.getElementById('msglist'),host=window.frameElement;
    if (!el || !host || el.scrollHeight<=el.clientHeight) return false;
    const box=el.getBoundingClientRect(), view=host.getBoundingClientRect();
    const a=box.left+box.width*.48, b=box.top+box.height*.38;
    const x=view.left+a*view.width/window.innerWidth;
    const y=view.top+b*view.height/window.innerHeight;
    if (!el.contains(document.elementFromPoint(a,b)) || top.document.elementFromPoint(x,y)!==host) return false;
    return {x,y};
  },null,{timeout:25000});
  const {x,y}=await point.jsonValue();
  await point.dispose();
  const finger=(type,dy=0)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y:y+dy}]
  });
  await frame.evaluate(()=>{
    const el=document.getElementById('msglist');
    const counts=window.scrollTest={cancels:0,moves:0,scrolls:0,ends:0,travel:[],wheel:0};
    // The finger's displacement is not the scroll distance. Record the
    // trusted touch in CSS pixels, separately from the reading position.
    let y0;
    el.addEventListener('touchstart',ev=>{
      if (!ev.isTrusted) return;
      y0=ev.touches[0].clientY;
      counts.travel.push(0);
    },{passive:true});
    el.addEventListener('touchmove',ev=>{
      if (!ev.isTrusted) return;
      const k=counts.travel.length-1;
      counts.travel[k]=Math.max(counts.travel[k],ev.touches[0].clientY-y0);
    },{passive:true});
    for (const [type,k] of Object.entries({wheel:'wheel',pointercancel:'cancels',touchmove:'moves',scroll:'scrolls',touchend:'ends'})) {
      el.addEventListener(type,ev=>{if(ev.isTrusted)counts[k]++;},{passive:true});
    }
  });
  const swipes=[];
  if (webkit) await page.mouse.move(x,y);
  for(let i=0;i<3;i++) {
    const start=webkit && !baseline ? (await state()).gap : 0;
    if (!webkit) await finger('touchStart');
    for(const dy of [12,24,36,48]) {
      if (webkit) await page.mouse.wheel(0,-12);
      else await finger('touchMove',dy);
      await page.waitForTimeout(56);
    }
    // A WebKit wheel event can arrive after the next animation frame. Wait
    // for the full 4 × 12 px pan, then check that the reader stays there.
    if (webkit && !baseline) await frame.waitForFunction(
      gap=>Math.abs(WOS.chatScroll.state().gap-gap)<2,start+48,{timeout:5000});
    await page.waitForTimeout(160);
    const held=await state();
    if (!webkit) await finger('touchEnd');
    await page.waitForTimeout(610);
    swipes.push({held,rest:await state()});
  }
  const counts=await frame.evaluate(()=>scrollTest);
  await latest();
  await page.mouse.move(x,y);
  const started=performance.now();
  await page.mouse.wheel(0,-28);
  // WebKit may return from mouse.wheel before delivering the event to
  // this iframe. Measure settling from the trusted event, never from the
  // automation call. A lost event or an unwanted jump must still fail.
  if (!baseline) await frame.waitForFunction(before=>scrollTest.wheel>before,counts.wheel,{timeout:5000});
  const deliveredMs=Math.round(performance.now()-started);
  // WebKit delivers one 28px wheel notch over multiple compositor
  // frames. A trusted input event alone is not a settled scroll anchor.
  // Match the full travel before measuring the incoming row's effect.
  if (webkit && !baseline) await frame.waitForFunction(
    ()=>Math.abs(WOS.chatScroll.state().gap-28)<2, undefined,{timeout:5000});
  await page.waitForTimeout(640);
  const wheel=await state();
  const result={swipes,counts,wheel,deliveredMs};
  console.log('Slow scroll',JSON.stringify(result));
  if(!baseline) {
    if (webkit) {
      assert.ok(counts.wheel>=3 && counts.scrolls>=3,'Native wheel events must move the list');
    } else {
      assert.equal(counts.ends,3);
      assert.ok(counts.moves>=3 && counts.scrolls>=3);
      assert.equal(counts.travel.length,3);
      assert.ok(counts.travel.every(pixels=>pixels>5 && pixels<72));
    }
    assert.ok(swipes[0].held.gap<72,'First pan must leave the reader within the old 72px snap zone');
    let prior=0;
    for(const {held,rest} of swipes) {
      assert.ok(!held.stick && held.gap>prior+5 && held.gap-prior<held.viewport/2);
      assert.ok(!rest.stick && Math.abs(rest.gap-held.gap)<3 && Math.abs(rest.top-held.top)<3);
      prior=rest.gap;
    }
    assert.ok(!wheel.stick && wheel.gap>5 && wheel.gap<72, JSON.stringify({counts,wheel,deliveredMs}));

    // Cause a real message-row mount, then a layout check and two alignment
    // passes, while reading just one wheel notch above the newest reply.
    const append=async text=>{
      const count=await frame.evaluate(text=>{
        const i=WOS.instance(), who=i.state.who;
        const before=i.state.threads[who].length;
        i.push(who,[{from:'npc',text}]);
        return before;
      },text);
      await frame.waitForFunction(n=>{
        const i=WOS.instance();
        return i.state.threads[i.state.who].length===n+1;
      },count);
    };
    const top=()=>list.evaluate(el=>el.scrollTop);
    const before=await top();
    await append('捲動閱讀時收到的新訊息');
    await frame.waitForFunction(()=>WOS.chatScroll.state().unseen===1);
    await page.waitForTimeout(1050);
    assert.ok(Math.abs(await top()-before)<3, 'New message moved the reader');
    assert.equal((await state()).stick,false);
    // A reply can also arrive on the very first scroll frame. Measure
    // from the settled position so the rest of the wheel gesture still
    // counts, while the added row must not contribute any travel.
    if (webkit) {
      const origin=await list.evaluate(el=>{
        const start=el.scrollTop;
        function receive(){
          if (start-el.scrollTop<=1) return;
          el.removeEventListener('scroll',receive);
          const i=WOS.instance();
          i.push(i.state.who,[{from:'npc',text:'捲動途中收到的新訊息'}]);
        }
        el.addEventListener('scroll',receive,{passive:true});
        return start;
      });
      await page.mouse.wheel(0,-28);
      await frame.waitForFunction(start=>WOS.chatScroll.state().unseen===2 &&
        Math.abs(document.getElementById('msglist').scrollTop-(start-28))<2,origin,{timeout:5000});
      await page.waitForTimeout(1050);
      const reading=await state();
      assert.equal(reading.stick,false);
      assert.equal(reading.unseen,2);
      assert.ok(Math.abs(reading.top-(origin-28))<3,JSON.stringify({origin,reading}));
      console.log('A reply during the first scroll frame preserved the full wheel travel.');
    }
    await frame.locator('.yw-newmsg.has').click();
    await frame.waitForFunction(()=>WOS.chatScroll.atLatest() && WOS.chatScroll.state().gap<=1);
    await page.waitForTimeout(750);
    assert.equal((await state()).unseen,0);
    // The incoming row includes the avatar, voice chip and text. They should
    // settle back into normal layout even after jumping from the unread badge.
    const rowLayers=await list.evaluate(el=>{
      const row=Array.from(el.querySelectorAll('.cr-row.cr-their:not(.cr-typing)')).at(-1);
      const style=getComputedStyle(row);
      return [getComputedStyle(el).transform,style.transform,style.filter,style.opacity,
        row.getAnimations().some(a=>a.playState==='finished' && a.effect.getTiming().fill==='both')];
    });
    assert.deepEqual(rowLayers,['none','none','none','1',false]);
    console.log('Newest reply cleared its animation and scale after the jump.');
    // Freeze the actual incoming animation at its first frame. Do not depend
    // on the test runner sampling within a particular frame budget.
    await frame.evaluate(()=>{
      const paused=document.createElement('style');
      paused.id='pause-test-reply';
      paused.textContent='#msglist>.cr-their.xm-rise{animation-play-state:paused!important}';
      document.head.appendChild(paused);
    });
    const bottom=await top();
    await append('回到最新時收到的新訊息');
    await frame.waitForFunction(previous=>document.getElementById('msglist').scrollTop>previous &&
      WOS.chatScroll.atLatest() && WOS.chatScroll.state().gap<=1,bottom);
    const effects=await list.evaluate(el=>{
      const row=Array.from(el.querySelectorAll('.cr-row.cr-their:not(.cr-typing)')).at(-1);
      const nodes=[row,row.querySelector('.cr-av'),row.querySelector('.xp-bub')];
      const result={fresh:row.classList.contains('xm-rise'),
        filters:nodes.map(node=>getComputedStyle(node).filter),
        keyframes:row.getAnimations().flatMap(a=>a.effect.getKeyframes().map(f=>[f.filter,f.transform]))};
      document.getElementById('pause-test-reply').remove();
      return result;
    });
    assert.ok(effects.fresh && effects.keyframes.length>0,'A fresh incoming message must be exercised');
    assert.deepEqual(effects.filters,['none','none','none']);
    assert.doesNotMatch(JSON.stringify(effects.keyframes),/blur|scale/);
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,-20);
    await frame.waitForFunction(()=>!WOS.chatScroll.atLatest());
    if (webkit) await frame.waitForFunction(()=>Math.abs(WOS.chatScroll.state().gap-20)<2,undefined,{timeout:5000});
    await page.mouse.wheel(0,10);
    if (webkit) await frame.waitForFunction(()=>Math.abs(WOS.chatScroll.state().gap-10)<2,undefined,{timeout:5000});
    await page.waitForTimeout(620);
    const partial=await state();
    if (partial.stick || !(partial.gap>2 && partial.gap<20))
      assert.fail('partial return '+JSON.stringify({partial,counts:await frame.evaluate(()=>window.scrollTest)}));
    await page.mouse.wheel(0,60);
    await frame.waitForFunction(()=>WOS.chatScroll.atLatest() && WOS.chatScroll.state().gap<=1);
    console.log('New message preserved anchor, explicit jump and manual return restored following.');
  }
  await cdp?.detach();
  if(!baseline) await checkIdleRows(page,frame);
  return result;
}

// A zoom where one trip through CSS length -> layout -> ResizeObserver
// can lose a fraction of a pixel. At integer scale the old feedback loop hid.
async function checkIdleRows(page,frame) {
  await frame.evaluate(()=>{
    const i=WOS.instance();
    const rows=Array.from({length:5},(_,n)=>[
      {from:'npc',type:'stk',stkName:'貼圖',stkUrl:'assets/stk/s002.webp'},
      {from:'npc',text:'第 '+n+' 組訊息，測試畫面停穩後的文字位置。'},
      {from:'npc',voice:{dur:6,tx:'這是已展開的語音文字，收合時需要更新高度。',autoText:true}},
      {from:'npc',text:'最後一行也要保持清晰。'}
    ]).flat();
    i.push(i.state.who,rows);
    WCS.set('green');
    document.querySelector('.cr-room').style.zoom='1.035';
    WOS.chatScroll.force();
  });
  const list=frame.locator('#msglist');
  const voice=list.locator('.xp-vtt').last();
  await voice.waitFor();
  await frame.evaluate(()=>document.fonts.ready.then(()=>true));
  // The other stickers can legitimately stay lazy off screen.
  await frame.waitForFunction(()=>Array.from(document.querySelectorAll('#msglist .stkm img')).at(-1)?.naturalWidth>0);
  async function checkPosition(location) {
    const sample=await list.evaluate(async el=>{
      const tick=()=>new Promise(done=>requestAnimationFrame(done));
      for(let i=0;i<18;i++) await tick();
      const bounds=el.getBoundingClientRect();
      const visible=selector=>Array.from(el.querySelectorAll(selector)).findLast(node=>{
        const r=node.getBoundingClientRect();
        return r.height && r.top>=bounds.top && r.bottom<=bounds.bottom;
      });
      const bubble=visible('.xp-bub'), bar=visible('.xp-voice');
      if(!bubble || !bar) throw Error('Missing visible chat bubble or voice bar');
      const values=[];
      let writes=0;
      const observer=new MutationObserver(records=>{writes+=records.length;});
      observer.observe(el,{attributes:true,attributeFilter:['data-row-size'],subtree:true});
      try {
        for(let i=0;i<30;i++) {
          await tick();
          if(!bubble.isConnected || !bar.isConnected) throw Error('Idle chat remounted');
          values.push([el.scrollHeight,el.scrollTop,bubble.getBoundingClientRect().top,bar.getBoundingClientRect().top]);
        }
      } finally { observer.disconnect(); }
      const range=k=>Math.max(...values.map(v=>v[k]))-Math.min(...values.map(v=>v[k]));
      return {virtual:el.querySelectorAll('[data-window-mid]').length,writes,height:range(0),
        scroll:range(1),bubble:range(2),voice:range(3),gap:WOS.chatScroll.state().gap};
    });
    console.log('Idle chat at fractional zoom ('+location+')',JSON.stringify(sample));
    assert.ok(sample.virtual>0,'Must exercise windowed rows');
    assert.equal(sample.writes,0,'Idle rows rewrote their cached dimensions');
    assert.equal(sample.height,0,'Idle chat height changed');
    assert.equal(sample.scroll,0,'Idle list scrolled');
    assert.ok(sample.bubble<0.05 && sample.voice<0.05,'Idle message moved');
    return sample.gap;
  }
  async function checkLimit(phase) {
    // Compare with the offset the browser can actually reach, independent
    // of scrollHeight/clientHeight rounding or chatScroll's own state.
    const {before,after,raw,distance,reported}=await list.evaluate(el=>{
      const before=el.scrollTop,raw=el.scrollHeight-el.clientHeight-before;
      const reported=WOS.chatScroll.state().gap;
      el.scrollTo({top:el.scrollHeight,behavior:'instant'});
      return {before,after:el.scrollTop,raw,distance:el.scrollTop-before,reported};
    });
    console.log('Native scroll limit ('+phase+')',JSON.stringify({before,after,raw,distance,reported}));
    assert.ok(Math.abs(distance)<=1,'The chat did not reach the native scroll limit');
    assert.ok(reported>=0 && Math.abs(reported-distance)<=1,'Distance cannot extend beyond the last message');
  }
  assert.ok(Math.abs(await checkPosition('latest'))<=1);
  await checkLimit('latest');
  const before=await voice.evaluate(el=>el.closest('.cr-row').getBoundingClientRect().height);
  await voice.click();
  await frame.waitForFunction(h=>Array.from(document.querySelectorAll('#msglist .xp-vtt')).at(-1)
    .closest('.cr-row').getBoundingClientRect().height<h-10,before);
  assert.ok(Math.abs(await checkPosition('collapsed'))<=1);
  await checkLimit('collapsed');
  await frame.waitForFunction(()=>Math.abs(WOS.chatScroll.state().gap)<=1);
  await page.mouse.wheel(0,-64);
  await frame.waitForFunction(()=>!WOS.chatScroll.atLatest());
  assert.ok(await checkPosition('history')>10);
}

// Run on touch WebKit too. This checks the actual measurements after a
// programmatic jump, independently of the input actions available to a driver.
export async function verifyWindowed(frame) {
  await frame.evaluate(()=>{
    const i=WOS.instance();
    i.push(i.state.who,Array.from({length:40},(_,n)=>({
      from:'npc',text:'閱讀位置 '+n+'。'+('換行測試。'.repeat(4+n%9))
    })));
    WOS.chatScroll.force();
  });
  const list=frame.locator('#msglist');
  await frame.waitForFunction(()=>document.querySelectorAll('#msglist [data-window-mid]').length>12);
  const start=await list.evaluate(el=>{
    const rows=Array.from(el.querySelectorAll('[data-window-mid]'));
    const row=rows[Math.floor(rows.length*.58)];
    const offset=()=>row.getBoundingClientRect().top-el.getBoundingClientRect().top;
    const mid=row.dataset.windowMid;
    WOS.chatScroll.release();
    el.scrollTop+=offset()-el.clientHeight*.35;
    return {mid,count:rows.length,offset:offset(),height:el.scrollHeight};
  });
  assert.ok(start.offset>0,'The target is not at the pagination boundary');
  const anchor=list.locator('[data-xmid="'+start.mid+'"]').first();
  await anchor.waitFor({state:'visible'});
  const after=await anchor.evaluate(async el=>{
    for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
    const box=document.getElementById('msglist'),row=el.closest('.cr-row');
    return {offset:row.getBoundingClientRect().top-box.getBoundingClientRect().top,
      height:box.scrollHeight,content:row.innerText};
  });
  assert.ok(Math.abs(start.offset-after.offset)<2,'Row remount moved the reading position');
  assert.ok(Math.abs(start.height-after.height)<2,'Windowed rows changed the list height');
  assert.match(after.content,/號訊息|閱讀位置/);
  // Keep the previous tail out of the render window. A second reply by
  // the same speaker moves the timestamp to the new group tail. Keeping
  // the previous height would move the list on a subsequent scroll.
  const edge=await list.evaluate(el=>{
    const last=Array.from(el.querySelectorAll('.cr-row')).at(-1);
    const id=last.dataset.windowMid || last.querySelector('[data-xmid]')?.dataset.xmid;
    return {id,group:last.classList.contains('g-last'),h:last.getBoundingClientRect().height};
  });
  assert.ok(edge.id && edge.group);
  await frame.waitForFunction(id=>document.querySelector('#msglist [data-window-mid="'+id+'"]'),edge.id);
  await frame.evaluate(()=>{
    const i=WOS.instance();
    i.push(i.state.who,[{from:'npc',text:'同一組的新訊息'}]);
  });
  await frame.waitForFunction(id=>{
    const row=document.querySelector('#msglist [data-window-mid="'+id+'"]');
    return row && !row.classList.contains('g-last');
  },edge.id);
  const grouped=await list.evaluate(async (el,{id,mid})=>{
    for(let i=0;i<6;i++)await new Promise(done=>requestAnimationFrame(done));
    const row=el.querySelector('[data-window-mid="'+id+'"]');
    const anchor=el.querySelector('[data-xmid="'+mid+'"]')?.closest('.cr-row');
    return {h:row.getBoundingClientRect().height,height:el.scrollHeight,
      offset:anchor.getBoundingClientRect().top-el.getBoundingClientRect().top};
  },{id:edge.id,mid:start.mid});
  console.log('Offscreen timestamp moved',edge.h,grouped.h,'anchor drift',grouped.offset-start.offset);
  assert.ok(Math.abs(grouped.offset-start.offset)<2,'Incoming replies moved the reader');
  assert.ok(grouped.h<edge.h-5,'A hidden row should lose its timestamp before scrolling into view');
  await frame.evaluate(()=>WOS.chatScroll.force());
  await frame.waitForFunction(id=>WOS.chatScroll.atLatest()&&Math.abs(WOS.chatScroll.state().gap)<2&&
    Array.from(document.querySelectorAll('#msglist [data-window-mid]')).some(el=>el.dataset.windowMid===id),start.mid);
  const restored=await list.evaluate(async (el,id)=>{
    for(let i=0;i<6;i++)await new Promise(done=>requestAnimationFrame(done));
    return {h:el.querySelector('[data-xmid="'+id+'"]').closest('.cr-row').getBoundingClientRect().height,
      height:el.scrollHeight};
  },edge.id);
  assert.ok(Math.abs(restored.h-grouped.h)<2 && Math.abs(restored.height-grouped.height)<2,
    'Remounting the former tail changed the list height');
  console.log('Restored virtual row and returned to latest', {offScreen:start.count,drift:after.offset-start.offset});
}

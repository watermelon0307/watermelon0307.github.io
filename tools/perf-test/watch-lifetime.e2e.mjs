// Run only with the disposable offline shell. No player, network stream,
// device inbox, camera or remote model is needed for this test.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(45000);
  await page.evaluate(()=>{
    angelAdd('c_watch_fixture',{name:'測試角色'});
    sessionStorage.setItem('warmth.watch.char','c_watch_fixture');
    const transcripts=window.practise={on:true,calls:[],aborted:0,stopped:0};
    window.YWSTT={
      use:()=>transcripts.on,
      listen(final){
        const stop=()=>{transcripts.stopped++;};
        stop.abort=()=>{transcripts.aborted++;};
        transcripts.calls.push(final);
        return stop;
      }
    };
    const inbox=window.YWInbox;
    const stats=window.__mail={watch:0,starts:0,stops:0,manual:0};
    window.YWInbox={...inbox,
      pull(){stats.manual++;return inbox.pull();},
      watching(on){stats.watch+=on?1:-1;stats[on?'starts':'stops']++;return inbox.watching(on);}
    };
    WarmthOS.nav('Watch.html');
  });
  const shown='.wos-win.top.ready[data-page="Watch"] iframe';
  const view=page.frameLocator(shown);
  const frame=await (await page.locator(shown).elementHandle()).contentFrame();
  await view.locator('#wturl').waitFor({timeout:20000}).catch(async err=>{
    console.error(await frame.evaluate(()=>[!!window.__wt,window.__wt?.S.ch?.id,!!window.WOS?.live,document.getElementById('wtview')?.className,document.getElementById('wtview')?.textContent.slice(0,48)]));
    throw err;
  });
  await frame.evaluate(()=>{
    if(!__wt.S.conv)throw Error('Missing disposable conversation');
    __wt.S.talk=false;
  });
  await view.locator('#wturl').fill('https://local.invalid/reading');
  await view.locator('#wttitle').fill('城市散步');
  await view.locator('#wtgo').click();
  const clock=view.locator('#wtman');
  await clock.waitFor({timeout:15000});
  if(!await frame.evaluate(()=>__wt.S.room.playing))await clock.click();
  await frame.waitForFunction(()=>__wt.S.room.playing && __wt.S.room.t>0);
  await view.locator('#wtin').fill('下次從這裡繼續');
  // The deliberate Start action runs once against withAngel's local model
  // guard. Covering or resuming must never dispatch the action again.
  await page.waitForFunction(()=>sim.calls===1);
  const fresh=await frame.evaluate(()=>__wt.S.room.sid);
  const state=async()=>frame.evaluate(()=>({
    timers:[...window.__intervals.values()].sort((a,b)=>a-b),
    room:__wt.S.room?.sid,draft:document.querySelector('#wtin')?.value,
    clock:__wt.S.room?.t,tick:__wt.S.room?.lastTick,
    ...top.__mail
  }));
  const before=await state();
  const say=view.locator('#wtmic');
  // Simulate late speech recognition without requesting a microphone.
  // A result must not overwrite or send a typed draft, even if its room
  // still exists in the cache after a switch.
  await say.click();
  await view.locator('#wtin').fill('改好的草稿');
  await page.evaluate(()=>practise.calls[0]('過期的辨識'));
  assert.equal(await view.locator('#wtin').inputValue(),'改好的草稿');
  assert.equal(await page.evaluate(()=>practise.aborted),1);
  await say.click();
  await page.evaluate(()=>practise.calls[1]('補一句'));
  assert.equal(await view.locator('#wtin').inputValue(),'改好的草稿 補一句');
  await view.locator('#wtin').fill('下次從這裡繼續');
  await say.click();
  await page.evaluate(()=>practise.calls[0]('很晚才回來'));
  assert.equal(await say.getAttribute('aria-pressed'),'true');
  for(let i=0;i<3;i++){
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
    await page.locator('.wos-win.top.ready[data-page="Notes"] iframe').first().waitFor();
    await frame.waitForFunction(()=>document.documentElement.classList.contains('wos-covered')||
      document.documentElement.classList.contains('wos-hidden')||top.WarmthOS.current==='Notes');
    const inactive=await state();
    await page.waitForTimeout(i===0?1600:190);
    const held=await state();
    if(i===0)console.log('Watch opened / covered',before.timers,held.timers,before.watch,held.watch,
      'clock advanced behind Notes',held.tick-inactive.tick);
    if(process.env.WATCH_BEFORE)return;
    if(i===0) {
      assert.equal(await page.evaluate(()=>practise.aborted),2);
      await page.evaluate(()=>practise.calls[2]('蓋住後才出現'));
      assert.equal((await state()).draft,'下次從這裡繼續');
    }
    assert.deepEqual(held.timers,[]);
    assert.equal(held.watch,0);
    assert.equal(held.tick,inactive.tick);
    assert.equal(held.stops,held.starts);
    await page.evaluate(()=>WarmthOS.back());
    await page.locator(shown).first().waitFor();
    await frame.waitForFunction(()=>top.__mail.watch===1 && !!__wt.S.room?.loop);
    await frame.waitForFunction(t=>__wt.S.room.t>t,held.clock);
    const next=await state();
    assert.deepEqual(next.timers,[1000]);
    assert.equal(next.room,fresh);
    assert.equal(next.draft,'下次從這裡繼續');
    assert.equal(next.watch,1);
    assert.equal(next.starts-next.stops,1);
    assert.equal(next.manual,0);
  }
  await page.evaluate(()=>{practise.on=false;});
  await say.click();
  await frame.evaluate(()=>{
    window.browserSTT.result('片段',false);
  });
  assert.equal(await view.locator('#wtin').inputValue(),'下次從這裡繼續');
  await view.locator('#wtin').fill('改一下');
  await frame.evaluate(()=>window.browserSTT.result('晚到',true));
  assert.equal(await view.locator('#wtin').inputValue(),'改一下');
  await say.click();
  await frame.evaluate(()=>window.browserSTT.result('完成',true));
  assert.equal(await view.locator('#wtin').inputValue(),'改一下 完成');
  await view.locator('#wtin').fill('下次從這裡繼續');
  assert.equal(await frame.evaluate(()=>browserSTT.aborted),1);
  await say.click();
  // Simulate page-cache lifecycle callbacks in the child frame while the
  // parent stays up. This is not a claim about physical Safari caching.
  for(const event of ['pagehide','pageshow','pageshow']) {
    await frame.evaluate(type=>{
      window.dispatchEvent(new PageTransitionEvent(type,{persisted:true}));
    },event);
    await frame.evaluate(()=>window.browserSTT.result('前一頁的錄音',true));
    const cached=await state();
    assert.equal(cached.room,fresh);
    assert.equal(cached.draft,'下次從這裡繼續');
    assert.equal(cached.watch,event==='pagehide'?0:1);
    assert.deepEqual(cached.timers,event==='pagehide'?[]:[1000]);
  }
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>__mail.watch===0);
  const check=await page.evaluate(()=>[__mail.starts,__mail.stops,sim.calls]);
  assert.equal(check[0],check[1]);assert.equal(check[2],1);
  console.log('Released covered clock and inbox subscriptions, restored one timer and the same draft.',check);
},{width:390,height:844},async page=>{
  await page.addInitScript(()=>{
    if(window===top)return;
    window.browserSTT={aborted:0};
    class NoMicrophone extends EventTarget {
      start(){
        const cb=this.onresult;
        browserSTT.result=(text,final)=>{cb({results:[Object.assign([{transcript:text}],{isFinal:final})]});if(final)this.stop();};
      }
      stop(){this.dispatchEvent(new Event('end'));this.onend?.();}
      abort(){browserSTT.aborted++;this.stop();}
    }
    window.SpeechRecognition=NoMicrophone;
    window.webkitSpeechRecognition=NoMicrophone;
    const set=window.setInterval,clear=window.clearInterval;
    const active=window.__intervals=new Map();
    window.setInterval=function(fn,ms,...args){
      const key=set.call(window,fn,ms,...args);
      if(fn?.name==='tick'||ms===15000)active.set(key,ms);
      return key;
    };
    window.clearInterval=function(key){active.delete(key);return clear.call(window,key);};
  });
});

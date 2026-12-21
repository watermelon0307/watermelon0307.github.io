import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
const service=storyServer();
await withAngel(async page=>{
  const q=s=>page.locator(s), frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>frame.locator(s), music=()=>page.evaluate(()=>WarmthOS.music.state);
  const room=k=>f('#anmain [data-a=fm-'+k+']').tap();
  const enter=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').waitFor();
    if(await f('#ansheet.on .an-sh-h [data-a=close]').count()){
      await f('#ansheet .an-sh-h [data-a=close]').tap();
      await f('#ansheet.on').waitFor({state:'hidden'});
    }
    await f('#annav [data-tab=live]').tap();
    await f('#anmain [data-sub=fm]').tap();
  };
  const sheet=q('#wos-fm'), r=k=>sheet.locator('[data-'+k+']'), visible=()=>sheet.waitFor({state:'visible'});
  const press=k=>r(k).tap(), ride=()=>f('[data-ride]').tap();
  const ready=()=>sheet.locator('[data-hide]:enabled').waitFor();
  const at=ms=>page.waitForFunction(x=>{
    const m=WarmthOS.music.state;
    return m.radio&&m.playing&&m.at*1000>x;
  },ms);
  const inspect=async label=>{
    const bad=await sheet.evaluate(el=>[el,...el.querySelectorAll('button,select,header,nav,footer,section,label')]
      .filter(b=>b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1||
        b.matches('button,select')&&b.clientHeight<42)).map(b=>[b.outerHTML.slice(0,64),b.clientWidth,b.scrollWidth,b.clientHeight]));
    assert.deepEqual(bad,[]);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'carry-'+width+'-'+label+'.png'),scale:'css'});
  };
  try{
    await page.evaluate(()=>{
      // Probe the actual audio graph, not the progress label.
      window.AudioContext=class extends AudioContext{
        constructor(...args){
          super(...args);
          window.lastGraph=this;
        }
        close(){this.wasClosed=true;return super.close();}
        createGain(){
          const gain=super.createGain();
          const wire=gain.connect;
          gain.connect=function(to,...args){
            if(to===this.context.destination){
              const probe=window.radioProbe=this.context.createAnalyser();
              probe.fftSize=4096;
              wire.call(this,probe);
            }
            return wire.call(this,to,...args);
          };
          return gain;
        }
      };
    });
    await enter();
    await room('narrated');
    await f('[data-mark="0"]:enabled').waitFor();
    assert.equal(service.requests.length,0);
    assert.equal((await music()).radio,undefined);
    await f('[data-speed]').selectOption('1.15');
    await f('[data-part="1"]').first().tap();
    await f('[data-phase]').getByText('播放中').waitFor();
    await f('.af-story audio').evaluate(a=>a.dispatchEvent(new Event('waiting')));
    await f('[data-phase]').getByText('播放中').waitFor();
    await ride();await visible();await ready();
    await sheet.locator('audio').evaluate(a=>{window.lastMedia=a;});
    const initial=await music();
    assert.equal(initial.radio,'tide1');assert(!initial.playing);
    assert(initial.at>=47.95&&initial.at<54,String(initial.at));
    assert(await f('.af-story audio').evaluate(a=>a.paused));
    await inspect('story');

    await press('toggle');await at(initial.at*1000+200);
    await press('hide');
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0&&!document.querySelector('.wos-moving'));
    const last=await music();
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html',{}));
    await q('iframe[src*="Notes.dc.html"]').last().waitFor();
    await at(last.at*1000+550);
    const playback=await page.evaluate(()=>({
      position:lastMedia.currentTime,rate:lastMedia.playbackRate,audible:!lastMedia.muted&&!lastMedia.paused,
      island:WarmthIsland.showsMusic(),active:WarmthOS.music.state
    }));
    console.log('left ANGEL',width,playback.position,playback.island);
    assert(playback.audible&&playback.position>last.at);
    assert(Math.abs(playback.rate-1.15)<.01);
    assert.equal(await page.evaluate(()=>WarmthOS.music.takeBack()),null);
    await page.evaluate(()=>WarmthOS.music.carryUpdate({playing:false,at:0,song:{name:'外部播放器'}}));
    assert((await music()).playing);
    const island=q('#wos-island .isl');
    if(playback.island){
      await island.press('ArrowDown');
      await island.getByText('ANGEL FM',{exact:true}).waitFor();
      await island.getByText('潮線郵局',{exact:true}).waitFor();
      await page.waitForFunction(()=>{
        const menu=document.querySelector('#wos-island .isl');
        return menu.getBoundingClientRect().height>168&&!menu.querySelector('.out')&&
          getComputedStyle(menu.querySelector('.isl-v')).opacity==='1'&&
          !menu.getAnimations().some(a=>a.playState==='running');
      });
      if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'island-'+width+'.png'),scale:'css'});
      const oldButton=await island.locator('.isl-v:not(.out) [data-a=m-toggle]').elementHandle();
      // A desktop style update must not collapse the open FM control
      // between pointer positioning and the actual touch.
      await page.evaluate(async()=>{
        const html=document.documentElement;
        html.classList.add('fm-test-layout-change');
        await new Promise(done=>requestAnimationFrame(done));
        html.classList.remove('fm-test-layout-change');
      });
      assert(await oldButton.evaluate(el=>el.isConnected&&!el.closest('.out')),'An unrelated desktop class closed the FM controls.');
      await island.locator('.isl-v:not(.out) [data-a=m-toggle]').tap();
      await island.locator('.isl-v:not(.out) [data-a=m-toggle][aria-label="播放"]').waitFor();
      assert(await oldButton.evaluate(el=>el.isConnected&&!el.closest('.out')));
    }else await page.evaluate(()=>WarmthOS.music.control('toggle'));
    const paused=await music();
    assert(!paused.playing);
    if(playback.island)await island.locator('.isl-v:not(.out) [data-a=m-open]').tap();
    else await q('#wos-mpill').tap();
    await visible();
    await r('part').selectOption('96000');
    await press('jump="10000"');
    assert.equal((await music()).at,106);
    await press('toggle');await at(106230);
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert(!(await music()).playing);
    assert(await page.evaluate(()=>lastMedia.paused));
    await press('stop');
    assert.equal((await music()).song,null);
    assert.equal(await sheet.count(),0);
    assert(await page.evaluate(()=>lastMedia.paused&&!lastMedia.hasAttribute('src')));
    await enter();
    await room('album');
    await f('[data-ride]').waitFor();
    await f('[data-timer]').selectOption('song');
    await ride();
    await f('[data-issue]').getByText(/取消定時/).waitFor();
    assert.equal(await sheet.count(),0);
    await f('[data-timer]').selectOption('');
    await f('[data-record=choose][data-id=kite]').tap();
    await f('[data-status]').getByText(/播放中/).waitFor();
    await ride();await ready();
    assert.equal((await music()).radio,'fair');
    assert(Math.abs((await music()).at-144)<4);
    assert(service.requests.length>0);
    await r('part').selectOption('288000');
    await inspect('album');
    await press('toggle');await at(288100);
    await page.waitForFunction(()=>{
      if(!window.radioProbe||radioProbe.context!==lastGraph||lastGraph.state!=='running')return false;
      const samples=new Float32Array(radioProbe.fftSize);
      radioProbe.getFloatTimeDomainData(samples);
      return samples.some(n=>Math.abs(n)>.00001);
    });
    await sheet.locator('input').evaluate(el=>{el.value=335450;el.dispatchEvent(new Event('change'));});
    await at(336180);
    assert.equal((await music()).song.name,'紙飛機');
    await press('hide');
    await f('[data-record=toggle]').tap();
    await sheet.waitFor({state:'detached'});
    assert.equal((await music()).song,null);
    await ride();await ready();
    await r('end').selectOption('chapter');
    await sheet.locator('input').evaluate(el=>{el.value=191290;el.dispatchEvent(new Event('change'));});
    await press('toggle');
    await sheet.waitFor({state:'detached',timeout:7000});
    assert.equal((await music()).song,null);
    await page.waitForFunction(()=>lastGraph.state==='closed');
    await ride();await ready();
    await press('toggle');await at(10);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    const stopped=await page.evaluate(()=>{
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_next'}));
      dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}));
      // The OS will reload after identity changes. Check BEFORE unload.
      return {
        silent:lastGraph.wasClosed===true,
        clear:!document.querySelector('#wos-fm'),song:WarmthOS.music.state.song
      };
    });
    assert.deepEqual(stopped,{silent:true,clear:true,song:null});
  }catch(e){
    console.log('Radio',JSON.stringify(await music().catch(()=>null)),(await sheet.textContent({timeout:600}).catch(()=>'')).slice(-223));
    console.log('Sheet',(await f('#ansheet').innerText({timeout:600}).catch(()=>'-')).slice(0,311));
    throw e;
  }
},viewport,async page=>{
  await page.addInitScript(dark=>{
    if(window!==top)return;
    if(dark)localStorage.setItem('warmth.fx',JSON.stringify({island:false}));
  },width===320);
},service);

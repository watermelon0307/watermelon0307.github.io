import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';

const service=storyServer();
await withAngel(async page=>{
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last(),f=s=>frame.locator(s);
  const panel=f('.af-mixdown'),el=k=>panel.locator('[data-mix-'+k+']');
  const record=k=>f('[data-record="'+k+'"]').tap(),click=k=>el(k).tap();
  const sheet=page.locator('#wos-fm'),button=k=>sheet.locator('[data-'+k+']');
  const verify=async label=>{
    const bad=await panel.evaluate(p=>[p,...p.querySelectorAll('button,a,label,select,summary,input,p,strong,time,section')].filter(b=>
      b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1||
      b.matches('button,select,a,summary,input')&&b.getBoundingClientRect().height<43.5)).map(b=>[b.tagName,b.textContent.slice(0,22),b.clientWidth,b.scrollWidth]));
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'mixdown-app-'+width+'-'+label+'.png'),scale:'css'});
    assert.deepEqual(bad,[]);
  };
  const status=hasText=>el('status').filter({hasText}).waitFor();
  const deck=name=>f('[data-record=toggle][aria-label="'+name+'"]').waitFor();
  const preview=hasText=>el('preview').filter({hasText}).waitFor();
  const move=ms=>page.waitForFunction(value=>Number(document.querySelector('iframe[src*="Angel.html"]')?.contentDocument
    ?.querySelector('[data-mix-seek]')?.value)>value,ms);
  const current=()=>page.evaluate(()=>api('an/fm/album'));
  const produce=async()=>{await click('start');await status('已完成');await el('audio').waitFor();};
  const cover=hidden=>panel.evaluate((p,hidden)=>{
    document.documentElement.classList.toggle('wos-covered',hidden);
    document.dispatchEvent(new Event(hidden?'wos:covered':'wos:uncovered'));
  },hidden);
  try{
    await page.evaluate(async()=>{
      const item=await api('an/fm/album');
      await api('an/fm/album',{...item,likes:['signal','rain'],point:null});
      WarmthOS.nav('Angel.html',{});
    });
    const original=await current();
    await f('#annav [data-tab=live]').tap();await f('#anmain [data-sub=fm]').tap();
    await f('#anmain [data-a=fm-album]').tap();await f('[data-record=like]:enabled').waitFor();
    await record('filter');await panel.locator('summary').tap();
    await el('fade').selectOption('2');
    assert.equal(await el('order').textContent(),'雨巷散步　→　海岸訊號');
    assert.match(await el('size').innerText(),/1:34/);
    // Change the foreground app during a real render. A late callback must
    // not win over the next attempt or expose a partial file.
    await panel.evaluate(()=>{
      const old=OfflineAudioContext.prototype.startRendering;
      OfflineAudioContext.prototype.startRendering=function(...args){
        OfflineAudioContext.prototype.startRendering=old;
        const result=old.apply(this,args);
        document.documentElement.classList.add('wos-covered');
        document.dispatchEvent(new Event('wos:covered'));
        return result;
      };
    });
    await click('start');await cover(false);await status('已停止');
    assert.equal(await el('audio').getAttribute('href'),null);
    await produce();await verify('ready');
    const url=await el('audio').getAttribute('href');
    assert.match(url,/^blob:/);
    await record('toggle');await deck('暫停');
    await panel.locator('[data-transition=signal]').tap();await move(44100);
    await deck('播放');await preview('暫停試聽');
    await cover(true);await cover(false);await preview('繼續試聽');
    assert.equal(await el('audio').getAttribute('href'),url);
    await click('preview');await preview('暫停試聽');
    await record('toggle');await deck('暫停');await preview('繼續試聽');
    await f('[data-ride]').tap();await button('toggle').tap();
    await page.waitForFunction(()=>WarmthOS.music.state.playing);
    await button('hide').tap();await click('preview');await preview('暫停試聽');
    await sheet.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.song),null);
    await deck('播放');
    await record('all');await status('清單已改變');
    assert.equal(await el('audio').getAttribute('href'),null);
    assert.equal(await el('caption').getAttribute('href'),null);
    assert(await el('output').isHidden());
    await record('filter');await produce();
    assert.notEqual(await el('audio').getAttribute('href'),url);
    await click('preview');await move(150);
    assert.deepEqual(await current(),original);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    assert.deepEqual(service.requests,[]);
    // Auth and the cross-tab storage listener live on the host. Check
    // synchronous disposal from the frame, and access from the next owner.
    // Keep the retiring document alive briefly while its real SQLite write
    // finishes. Otherwise a reload alone would revoke every blob URL, hiding
    // a broken cleanup listener. Production still owns its 1800 ms cutoff.
    const before=await panel.evaluate(p=>[...p.querySelectorAll('a')].map(x=>x.href));
    const accessible=urls=>page.evaluate(urls=>Promise.all(urls.map(url=>
      fetch(url).then(r=>r.ok,()=>false))),urls);
    assert.deepEqual(await accessible(before),[true,true]);
    const closed=await panel.evaluate((p,w)=>{
      const local=top.__yuwenLocal,flush=local.flush;
      const pending=new Promise(resolve=>{top.finishWrite=resolve;});
      local.flush=async function(...args){
        await flush.apply(this,args);
        return pending;
      };
      const expected=[...p.querySelectorAll('a')].map(x=>x.href);
      if(w===320)top.document.dispatchEvent(new top.Event('yowen:logout'));
      else{
        localStorage.setItem('yowen_session',JSON.stringify({id:'u_next'}));
        if(w===390)top.dispatchEvent(new top.StorageEvent('storage',{key:'yowen_session'}));
        else top.document.dispatchEvent(new top.CustomEvent('yowen:authenticated',{detail:{id:'u_next'}}));
      }
      return {expected,connected:p.isConnected,links:p.querySelectorAll('a[href]').length};
    },width);
    assert.equal(closed.connected,false);
    assert.equal(closed.links,0);
    assert.equal(closed.expected.length,2);
    assert.deepEqual(closed.expected,before);
    assert.deepEqual(await accessible(before),[false,false]);
    await page.evaluate(()=>finishWrite());
    console.log('Real album mixdown, local playback handover, app focus, playlist invalidation and logout',width);
  }catch(e){
    console.log('State',await panel.innerText({timeout:600}).catch(()=>'-'),await sheet.innerText({timeout:600}).catch(()=>'-'));
    throw e;
  }
},viewport,null,service);

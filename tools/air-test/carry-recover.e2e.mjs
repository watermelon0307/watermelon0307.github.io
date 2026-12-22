// Drop or delay only the second MP3. No synthetic playback, no external requests.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';

const media=storyServer();
let mode='retry',arrive,release,held,returnError;
const minimized=new Promise(resolve=>{returnError=resolve;});
const server={mobileTouch:true,async serve(req,res,name){
  if(name==='os/air/weather.mp3'){
    if(mode==='retry'){
      // Wait for the real hide action before sending the error, otherwise
      // a busy browser can close the error sheet after it has reopened.
      await minimized;
      if(!res.destroyed)res.writeHead(503).end();
      return true;
    }
    if(mode==='wait'){
      arrive();
      await held;
      if(res.destroyed)return true;
    }
  }
  return media.serve(req,res,name);
}};
await withAngel(async page=>{
  const sheet=page.locator('#wos-fm'),tap=k=>sheet.locator('[data-'+k+']').tap();
  const controls=k=>sheet.locator('[data-'+k+']');
  const show=async()=>{
    await page.evaluate(()=>WarmthOS.music.openRadio('tide1',()=>({ms:190000,rate:1.3})));
    await controls('through').selectOption('tide3');
    await controls('end').selectOption('60');
    await tap('toggle');
  };
  const playing=id=>page.waitForFunction(id=>{
    const m=WarmthOS.music.state,a=document.querySelector('#wos-fm audio');
    return m.playing&&m.radio===id&&a&&!a.paused&&!a.muted&&a.currentTime>.12;
  },id,{timeout:15000});
  const waitForNext=async()=>{
    mode='wait';
    const hit=new Promise(resolve=>{arrive=resolve;});
    held=new Promise(resolve=>{release=resolve;});
    await show();
    let timer;
    try{
      await Promise.race([hit,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('no handoff')),15000);})]);
    }finally{clearTimeout(timer);}
  };
  const closed=async()=>{
    await sheet.waitFor({state:'detached',timeout:5000});
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.song),null);
    assert(!media.editions.includes('tide3'));
  };
  try{
    await show();await playing('tide1');
    await tap('hide');
    await sheet.waitFor({state:'hidden'});
    returnError();
    await controls('toggle').filter({hasText:'重試'}).waitFor({timeout:18000});
    assert.equal(await sheet.locator('h2').innerText(),'三點，山頂有海');
    assert.equal(await controls('through').inputValue(),'tide3');
    assert.equal(await controls('end').inputValue(),'60');
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.playing),false);
    mode='ok';
    await tap('toggle');await playing('tide2');
    assert.equal(await sheet.locator('audio').evaluate(el=>el.playbackRate.toFixed(1)),'1.3');
    // Advance only the wall clock. The player's decoder and media timers
    // are live. Expiry during the second recording must stop the whole run.
    await page.evaluate(()=>{
      window.wallClock=Date.now;
      Date.now=()=>window.wallClock()+61000;
    });
    await closed();
    await page.evaluate(()=>{Date.now=window.wallClock;delete window.wallClock;});

    await waitForNext();
    await page.evaluate(()=>WarmthOS.music.stopRadio());release();
    await closed();
    await page.evaluate(()=>WarmthOS.music.openRadio('fair',()=>({ms:500})));
    await sheet.waitFor();assert(!await controls('queue').isVisible());
    assert.equal(await sheet.locator('audio').count(),0);
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.radio),'fair');
    await tap('stop');await closed();

    await waitForNext();
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
    release();await closed();
    console.log('Carry 503 on the second episode, correct retry, session expiry, cancellation and logout',width);
  }catch(e){
    console.log('OS radio',await page.evaluate(()=>[WarmthOS.music.state.radio,
      document.querySelector('#wos-fm [role=status]')?.textContent]),mode,[...new Set(media.editions)]);
    throw e;
  }finally{returnError();release?.();}
},viewport,null,server);

// Verify that disabling app music avoids real audio startup on unrelated input.
// Loopback only, no microphone permissions. The browser's audio output is muted.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const host='<!doctype html><html class="wos-on"><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<button id="action">test</button><iframe width="365" height="630" src="/button.html"></iframe></html>';
const {browser,context,page,base,srv}=await localBrowser({width:412,height:844},['--mute-audio'],{
  mobileTouch:true,
  serve(req,res,path){
    if(!['host.html','button.html'].includes(path))return false;
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(path==='host.html'?host:'<button id="go">test</button>');
    return true;
  }
});
// Linux WebKit deliberately uses direct media output. Routing two
// element sources through its Web Audio implementation can exit the tab.
const direct=await page.evaluate(()=>/AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome|Chromium|Android|Edg\//.test(navigator.userAgent) &&
  (/Linux/.test(navigator.platform) || (/iPhone|iPad|iPod/.test(navigator.platform) && !navigator.audioSession)));
const expected=direct?0:1;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const button=page.frameLocator('iframe').locator('#go');
const frame=page.frameLocator('iframe');
const on=frame.locator('label:has(#cOn)');
const state=()=>page.evaluate(()=>{
  const s=WarmthOST.state;
  return {on:s.on,waiting:s.waiting,preview:s.preview,playing:s.playing,id:s.id,block:s.block,...counters};
});
async function start(enabled=false,legacy=false){
  await page.goto(base+'/host.html');
  await page.evaluate(({enabled,legacy})=>{
    localStorage.setItem('warmth.ost',JSON.stringify({v:1,on:enabled}));
    window.WarmthOS={rev:2,current:'Main',screenReady(){}};
    window.counters={contexts:0,resumes:0,plays:0};
    if(legacy){
      Object.defineProperty(navigator,'platform',{value:'iPhone'});
      Object.defineProperty(navigator,'audioSession',{value:null});
    }
    window.AudioContext=class extends AudioContext{
      constructor(...args){super(...args);window.measured=this;counters.contexts++;}
      resume(){counters.resumes++;return super.resume();}
    };
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      counters.plays++;
      return play.apply(this,args);
    };
  },{enabled,legacy});
  await page.addScriptTag({url:'/os/ost.js'});
  await page.evaluate(async()=>{await WarmthOST.localReady;WarmthOST.sync();});
  await button.waitFor();
}
async function settings(){
  await page.evaluate(()=>{
    WarmthOS.current='OST';
    WarmthOST.sync();
    document.querySelector('iframe').src='/os/OST.html';
  });
  await on.waitFor();
}
async function main(){
  await page.evaluate(()=>{WarmthOS.current='Main';WarmthOST.sync();});
}
function idle(s){
  assert.deepEqual([s.contexts,s.resumes,s.plays,s.on,s.waiting,s.playing,s.preview,s.id],[0,0,0,false,true,false,null,null]);
}
async function playing(){
  await page.waitForFunction(()=>WarmthOST.state.playing && WarmthOST.state.id===WarmthOST.trackFor('Main'));
}
try{
  await start();
  idle(await state());
  await button.tap();
  await page.locator('#action').click();
  await button.press('Space');
  await page.evaluate(()=>WarmthOST.unlock());
  const initial=await state();
  console.log('disabled',JSON.stringify(initial));
  idle(initial);
  console.log('✓ 其他操作不建立配樂音訊環境、不嘗試播放靜音檔');

  await settings();
  await on.click();
  const enabled=await state();
  console.log('enabled',JSON.stringify(enabled));
  assert.ok(enabled.on && !enabled.waiting);
  assert.equal(enabled.contexts,expected);
  if (direct && !enabled.id) assert.equal(enabled.plays,0); // No silent priming of idle Linux WebKit players.
  else assert.ok(enabled.plays>0);
  await main();
  await playing();
  assert.ok((await state()).plays>0);
  await page.evaluate(()=>WarmthOST.duck('mic',true));
  assert.equal((await state()).block,'mic');
  await page.evaluate(()=>WarmthOST.duck('mic',false));
  await playing();
  assert.equal((await state()).contexts,expected);
  console.log('✓ 在設定開啟配樂後無須再點一次，錄音避讓解除後不重建音訊環境');

  await settings();
  await on.click();
  if (!direct) await page.evaluate(()=>measured.suspend());
  const paused=await state();
  assert.equal(paused.on,false);
  await page.locator('#action').click();
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const quiet=await state();
  assert.deepEqual([quiet.resumes,quiet.plays],[paused.resumes,paused.plays]);
  if (direct) assert.equal(quiet.contexts,0);
  else assert.equal(await page.evaluate(()=>measured.state),'suspended');
  await on.click();
  await main();
  await playing();
  assert.equal((await state()).contexts,expected);
  console.log('✓ 關閉配樂後的一般操作與回前景不恢復已暫停的音訊，重開沿用原有環境');

  await start();
  await settings();
  const preview=frame.locator('button[data-act="pv"]').first();
  const track=await preview.getAttribute('data-id');
  await preview.click();
  await page.waitForFunction(id=>WarmthOST.previewing===id && WarmthOST.state.playing,track);
  assert.equal((await state()).on,false);
  await main();
  const done=await state();
  assert.ok(!done.on && !done.playing && !done.preview && !done.id);
  console.log('✓ 明確試聽可播放，離開設定自動停止，不更改總開關');

  await start();
  await settings();
  await frame.locator('#resetAll').click();
  await frame.locator('#resetAll').click();
  const reset=await state();
  assert.ok(reset.on && !reset.waiting && reset.contexts===expected);
  await main();
  await playing();
  console.log('✓ 重設偏好後可正常播放');

  await start();
  const other=await context.newPage();
  await other.goto(base+'/button.html');
  await other.evaluate(()=>localStorage.setItem('warmth.ost',JSON.stringify({v:1,on:true})));
  await page.waitForFunction(()=>WarmthOST.config.on);
  assert.equal((await state()).contexts,0);
  await other.close();
  await page.bringToFront();
  await button.tap();
  await playing();
  assert.equal((await state()).contexts,expected);
  console.log('✓ 另一分頁開啟配樂不代替本頁操作，回到本頁輕觸即可啟動');

  await start(false,true);
  await button.tap();
  idle(await state());
  await settings();
  await on.tap();
  await main();
  await playing();
  const fallback=await state();
  assert.ok(fallback.plays>0 && fallback.contexts===0);
  console.log('✓ 模擬無 audioSession 的舊 iOS 路徑，開啟後使用媒體播放器');

  await start(true);
  await button.tap();
  await playing();
  assert.equal((await state()).contexts,expected);
  assert.deepEqual(errors,[]);
  console.log('✓ 原有開啟偏好繼續在首次受信任的觸控時播放');
}finally{
  await browser.close();
  srv.close();
}

import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,storyServer,inspect} from './story-fixture.mjs';
import {platform} from '../../os/air/letters.mjs';

const service=storyServer();
const {browser,page,base,srv}=await localBrowser(viewport,[],service);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const q=s=>page.locator(s),ctl=k=>q('.af-repeat [data-'+k+']'),tap=k=>ctl(k).tap();
const player=q('.af-story audio');
const state=()=>player.evaluate(a=>({paused:a.paused,at:a.currentTime,events:window.historyOfSound}));
const watch=()=>player.evaluate(a=>{
  const list=window.historyOfSound=[];
  for(const k of ['seeking','seeked','pause','playing'])a.addEventListener(k,()=>list.push([k,a.currentTime,performance.now()]));
});
const status=text=>ctl('progress').filter({hasText:text}).waitFor({timeout:17000});
const count=n=>ctl('times').selectOption(String(n));
const still=()=>page.waitForFunction(()=>document.querySelector('.af-story audio').paused);
const show=()=>q('.af-repeat summary').tap();
const choose=(k,n)=>ctl(k).selectOption(String(n));
const repeat=()=>tap('run-repeat');
const shot=async name=>{
  await inspect(page,page,'drill-'+name);
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'drill-'+width+'-'+name+'.png'),scale:'css'});
};
try{
  await page.goto(base+'/docs/angel-fm-platform.html#cue=1');
  await q('.af-story').waitFor();
  await watch();await show();
  await ctl('first').waitFor();
  await choose('last',1);
  assert.equal(await ctl('lines').locator('p').count(),2);
  assert.match(await ctl('lines').innerText(),/台呼/);
  await choose('first',4);
  assert.equal(await ctl('last').inputValue(),'4');
  await choose('last',0);
  assert.equal(await ctl('first').inputValue(),'0');
  await q('[data-speed]').selectOption('1.3');
  await choose('gap',2);
  const keys=()=>page.evaluate(()=>Object.keys(localStorage));
  const prior=await keys();
  await shot('range');
  assert.deepEqual(service.requests,[]);
  await repeat();await status('留 2 秒');
  await still();
  const pause=await state();
  assert(Math.abs(pause.at-platform.cues[0].to/1000)<.1);
  await status('第 2 / 2');
  await status('已播放 2 次');await still();
  const result=await state();
  const pauses=result.events.filter(r=>r[0]==='pause');
  const starts=result.events.filter(r=>r[0]==='seeked'&&Math.abs(r[1]-.22)<.12);
  assert.equal(pauses.length,2,JSON.stringify(result));
  assert.equal(starts.length,2,JSON.stringify(result));
  assert(starts[1][2]-pauses[0][2]>1780);
  assert(result.paused&&Math.abs(result.at-2.12)<.1);
  assert.deepEqual(await keys(),prior);

  // Zero gap uses a real backwards seek. Closing the panel during the
  // next round must stop the audio, including a pending repeat timer.
  await choose('gap',0);await count(3);
  await repeat();await status('第 2 / 3');
  await show();await still();
  assert.equal(await ctl('progress').textContent(),'已停止重聽');
  await show();
  const pair=platform.cues.findIndex((a,i)=>a.to===platform.cues[i+1]?.from);
  assert(pair>=0);
  await choose('first',pair);await count(1);await repeat();
  await status('已播放 1 次');
  await still();
  assert(Math.abs((await state()).at*1000-platform.cues[pair].to)<90);
  await choose('last',pair+1);
  assert.equal(await ctl('lines').locator('p').count(),2);
  await repeat();await status('第 1 / 1');
  await q('[data-story=play]').tap();await still();
  assert.equal(await ctl('run-repeat').innerText(),'播放選段');
  await tap('current-line');
  assert.equal(await ctl('lines').locator('p').count(),1);
  assert.deepEqual([...new Set(service.editions)],['tide3']);

  // Mark two non-adjacent phrases through the ordinary reader. The
  // private mark set is not modified by playback.
  const mark=async i=>{
    const button=q('[data-mark="'+i+'"]');
    await button.tap();
    await q('[data-mark="'+i+'"][aria-pressed=true]:enabled').waitFor();
  };
  await mark(4);await mark(0);
  const snapshot=()=>page.evaluate(()=>JSON.stringify(localStorage));
  const saved=await snapshot();
  await tap('picks');
  assert.equal(await ctl('first').isVisible(),false);
  assert.equal(await ctl('lines').locator('p').count(),2);
  await count(1);await watch();await repeat();
  await status('標記 2 / 2');
  await status('已完成 2 句標記');await still();
  const trace=(await state()).events.filter(e=>e[0]==='seeked');
  for(const i of [0,4])assert(trace.some(r=>Math.abs(r[1]*1000-platform.cues[i].from)<110),JSON.stringify(trace));
  assert(!trace.some(r=>r[1]>3&&r[1]<18));
  assert.equal(saved,await snapshot());
  await q('[data-mark="4"]').tap();
  await ctl('lines').locator('p').nth(1).waitFor({state:'detached'});
  await q('[data-mark="0"]').tap();
  await ctl('picks').waitFor({state:'hidden'});
  assert(await ctl('first').isVisible());
  if(process.env.PLATFORM_PORTABLE){
    const isolated=await browser.newContext({viewport,locale:'zh-TW',isMobile:true,hasTouch:true});
    const other=await isolated.newPage(),sent=[];
    try{
      other.on('pageerror',e=>errors.push(e.message));
      await isolated.route('**/*',route=>{sent.push(route.request().url());return route.abort();});
      await isolated.setOffline(true);
      await other.setContent(await readFile(process.env.PLATFORM_PORTABLE,'utf8'));
      const panel=other.locator('.af-repeat');
      await panel.locator('summary').tap();
      await panel.locator('[data-times]').selectOption('1');
      await panel.locator('[data-run-repeat]').tap();
      await panel.locator('[data-progress]').filter({hasText:'已播放 1 次'}).waitFor({timeout:17000});
      assert(await other.locator('.af-story audio').evaluate(a=>a.paused&&a.currentSrc.startsWith('data:audio/mpeg')));
      assert.deepEqual(sent,[]);
    }finally{await isolated.close();}
  }
  assert.deepEqual(errors,[]);
  console.log('Segment playback, two passes, actual silence, consecutive cues, cancellation and offline audio',width);
}catch(e){
  console.log('Practice state',await state().catch(()=>null),await ctl('progress').innerText({timeout:700}).catch(()=>'-'),errors.slice(-3));
  throw e;
}finally{await browser.close();srv.close();}

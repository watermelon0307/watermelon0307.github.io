// Exercise the actual three MP3s inside the portable file. No remote player,
// storage service or microphone is available in this context.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,storyServer,inspect} from './story-fixture.mjs';
import {storyList} from '../../os/air/letters.mjs';

const service=storyServer();
const {srv,browser}=await localBrowser(viewport,[],service);
const tmp=await mkdtemp(join(tmpdir(),'repeat-season-'));
const errors=[],requests=[];
try{
  let path=process.env.SEASON_PORTABLE;
  if(!path){
    path=join(tmp,'season.html');
    const env={...process.env,SEASON_PORTABLE:path,STORY_PORTABLE:'',WEATHER_PORTABLE:'',PLATFORM_PORTABLE:''};
    execFileSync(process.execPath,['tools/air-test/story-build.mjs'],{env});
  }
  const offline=await browser.newContext({viewport,hasTouch:true,isMobile:true,locale:'zh-TW',serviceWorkers:'block'});
  await offline.route(/^https?:/i,r=>{requests.push(r.request().url());return r.abort();});
  await offline.setOffline(true);
  const page=await offline.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.setContent(await readFile(path,'utf8'));
  const q=s=>page.locator(s),part=k=>q('.af-repeat [data-'+k+']'),audio=q('.af-story audio');
  const progress=hasText=>part('progress').filter({hasText}).waitFor();
  await page.evaluate(()=>{
    window.starts=0;
    document.addEventListener('playing',e=>{if(e.target.tagName==='AUDIO')++window.starts;},true);
  });
  const episodes=storyList();
  for(const [i,e] of episodes.entries()){
    if(i)await q('[data-edition="'+e.id+'"]').tap();
    await q('[data-episode="'+e.id+'"]').waitFor();
    assert.equal(await audio.count(),1);
    assert.equal(await audio.getAttribute('src'),null);
    if(i===0){
      await q('[data-chain]').check();
      await q('[data-through]').check();
    }
    await q('[data-speed]').selectOption('1.3');
    await q('.af-repeat summary').tap();
    await part('first').selectOption('0');
    await part('last').selectOption('0');
    await part('times').selectOption('1');
    const cue=e.cues[0];
    assert.equal(await part('lines').innerText(),cue.text);
    await inspect(page,page,'repeat-season-'+e.id);
    await part('run-repeat').tap();
    await progress('第 1 / 1');
    await page.waitForFunction(from=>{
      const a=document.querySelector('.af-story audio');
      return !a.paused&&!a.seeking&&a.currentTime>from+.05;
    },cue.from/1000);
    if(i===0)assert.equal(await q('[data-chain]').isChecked(),false);
    await progress('已播放 1 次');
    await page.waitForFunction(end=>{
      const a=document.querySelector('.af-story audio');
      return a.paused&&!a.seeking&&Math.abs(a.currentTime-end)<.1;
    },cue.to/1000);
    const bytes=await audio.evaluate(a=>{
      if(!a.currentSrc.startsWith('data:audio/mpeg;base64,'))return 0;
      return atob(a.currentSrc.split(',')[1]).length;
    });
    assert.equal(bytes,e.bytes);
  }
  // Switch away mid-gap and return before the timer would have fired.
  await part('times').selectOption('2');
  await part('gap').selectOption('2');
  await part('run-repeat').tap();
  await progress('留 2 秒');
  const starts=await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return window.starts;
  });
  await progress('已停止重聽');
  await page.waitForTimeout(2300);
  assert.equal(await page.evaluate(()=>window.starts),starts);
  assert(await audio.evaluate(a=>a.paused));
  assert.deepEqual(requests,[]);
  assert.deepEqual(service.requests,[]);
  assert.deepEqual(errors,[]);
  await offline.close();
  console.log('Offline selection played in all three episodes, zero network, gap dismissed on tab change',width);
}finally{
  await browser.close();srv.close();await rm(tmp,{recursive:true,force:true});
}

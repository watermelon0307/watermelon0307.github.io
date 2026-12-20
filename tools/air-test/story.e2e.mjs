// Actual byte ranges, the browser's MP3 decoder and an isolated public origin.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,path,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {letters} from '../../os/air/letters.mjs';
const service=storyServer();
const {browser,page,srv,base,context}=await localBrowser(viewport,[],service);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const url=base+'/docs/angel-fm-story.html';
const q=s=>page.locator(s),btn=k=>q('[data-story="'+k+'"]'),tap=k=>btn(k).tap();
const cue=i=>q('[data-cue="'+i+'"]');
const pos=()=>q('audio').evaluate(el=>Math.round(el.currentTime*1000));
const paused=()=>q('[data-story=play][aria-pressed=false]').waitFor();
const ready=()=>q('[data-mark="0"]:enabled').waitFor();
try{
  await page.goto(url);
  await ready();
  assert.equal(await cue(0).innerText(),letters.cues[0].text);
  assert.equal(await q('audio').getAttribute('src'),null);
  assert.equal(await q('[data-cue]').count(),12);
  assert.equal(await q('[data-part]').count(),4);
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  await inspect(page,page,'begin');
  assert.equal(service.requests.length,0);
  await cue(4).tap();
  await waitPosition(page,65.8);
  await q('[data-cue="4"][aria-current=true]').waitFor();
  assert.equal(await q('[data-words]').textContent(),letters.cues[4].text);
  await tap('mini');await paused();
  assert(await pos()>65200&&await pos()<71700);
  await tap('pin');
  await btn('recall').waitFor({state:'visible'});
  await q('[data-mark="4"]').tap();
  await q('[data-mark="4"][aria-pressed=true]').waitFor();
  await tap('filter');
  assert.equal(await q('[data-cue]:visible').count(),1);
  await inspect(page,page,'marked');
  const second=await context.newPage();
  await second.goto(url);
  await second.locator('[data-mark="4"][aria-pressed=true]').waitFor();
  await second.locator('[data-mark="1"]').tap();
  await q('[data-mark="1"][aria-pressed=true]').waitFor();
  await second.close();
  await page.reload();
  await ready();
  await btn('recall').waitFor();
  assert.equal(await q('[data-mark][aria-pressed=true]').count(),2);
  assert.equal(await q('audio').getAttribute('src'),null);
  await tap('recall');
  await waitPosition(page,65.9,73);
  await q('[data-speed]').selectOption('1.15');
  assert(Math.abs(await q('audio').evaluate(el=>el.playbackRate)-1.15)<.01);
  await tap('next');await waitPosition(page,75.7,84);
  await tap('prev');await waitPosition(page,65.6,75);
  await q('[data-part="3"]').tap();await waitPosition(page,144);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await paused();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  assert(await q('audio').evaluate(el=>el.paused));
  await tap('forget');
  await btn('recall').waitFor({state:'hidden'});
  assert.equal(await q('[data-mark][aria-pressed=true]').count(),2);
  await page.reload();
  await ready();
  service.fail=true;
  await tap('play');await q('[data-problem]:visible').waitFor({timeout:26000});
  await paused();
  service.fail=false;
  await tap('play');await waitPosition(page,.12);
  await tap('play');
  const bytes=await readFile(path);
  bytes[500]^=1;
  const upload=q('input[type=file]');
  await upload.setInputFiles({name:'letters.mp3',mimeType:'audio/mpeg',buffer:bytes});
  await q('[data-problem]').filter({hasText:'不符'}).waitFor();
  if(process.env.STORY_TRACE){
    page.on('console',m=>{if(m.text().startsWith('audio'))console.log(m.text().slice(0,158));});
    await q('audio').evaluate(a=>{
      for(const e of 'loadstart loadedmetadata loadeddata canplay emptied playing pause waiting seeking seeked timeupdate error durationchange abort stalled'.split(' ')){
        a.addEventListener(e,()=>console.log('audio',e,Math.round(performance.now()),a.error?.code,a.currentTime,a.duration,a.readyState,a.paused,a.currentSrc.slice(0,9)));
      }
    });
  }
  await upload.setInputFiles(path);
  await q('[data-source]').filter({hasText:'正在使用'}).waitFor();
  const count=service.requests.length;
  const blocked=[];
  await context.route(/^https?:/,route=>{blocked.push(route.request().url());return route.abort();});
  await context.setOffline(true);
  await cue(11).tap();await waitPosition(page,174.3);
  assert.equal(await q('audio').evaluate(el=>el.currentSrc.startsWith('data:audio/mpeg')),true);
  assert.equal(service.requests.length,count);
  assert.deepEqual(blocked,[]);
  await tap('mini');await paused();
  assert.equal(await q('audio').evaluate(el=>el.muted),false);
  if(process.env.STORY_PORTABLE){
    const local=await browser.newContext({viewport,locale:'zh-TW',isMobile:true,hasTouch:true,offline:process.env.CHECK_WEBKIT!=='1'});
    const p=await local.newPage();
    const hits=[];
    const offlineURL=base+'/embedded.html';
    const file=await readFile(process.env.STORY_PORTABLE);
    await local.route('**/*',r=>{
      if(r.request().isNavigationRequest()&&r.request().url()===offlineURL)
        return r.fulfill({contentType:'text/html; charset=utf-8',body:file});
      hits.push(r.request().url());return r.abort();
    });
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(offlineURL);
    await p.locator('[data-story=play]').tap();
    await waitPosition(p,.21);
    await p.locator('[data-cue="8"]').tap();
    await waitPosition(p,116.1);
    assert.equal(await p.locator('[data-local]').isVisible(),false);
    assert.deepEqual(hits,[]);
    await inspect(p,p,'offline');
    await local.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Story',width,'verified media, seek, marks across tabs, retry, wrong and correct local MP3, no preload, embedded reader',!!process.env.STORY_PORTABLE);
} catch(e) {
  console.log('Player',await q('[data-phase],[data-save],[data-problem]').allTextContents(),errors);
  throw e;
} finally {await browser.close();srv.close();}

// Real personal mark storage, source changes and session retirement.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect} from './story-fixture.mjs';

const service=storyServer();
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Angel.html"]').last(),q=s=>f.locator(s);
  const state=id=>q('body').evaluate((_,id)=>AN.api('/api/an/fm/story/'+id),id);
  const open=async id=>{
    await q('[data-episode="'+id+'"] [data-mark="0"]:enabled').waitFor({timeout:17000});
    await q('.af-repeat summary').tap();
    await q('[data-first]').waitFor();
  };
  const press=()=>q('[data-run-repeat]').tap();
  const audio=q('.af-story audio');
  const hear=()=>q('.af-story [data-phase]').filter({hasText:'播放中'}).waitFor({timeout:14000});
  const progress=q('.af-repeat [data-progress]');
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('#anmain [data-a=fm-platform]').tap();
  await open('tide3');
  await q('[data-mark="0"]').tap();
  await q('[data-mark="0"][aria-pressed=true]:enabled').waitFor();
  const expected=await state('tide3');
  assert.deepEqual(expected.marks,[0]);
  await q('[data-picks]').tap();
  await q('[data-gap]').selectOption('5');
  assert(!service.requests.length);
  await press();
  await progress.filter({hasText:'留 5 秒跟讀'}).waitFor({timeout:16000});
  assert(await audio.evaluate(a=>a.paused));
  await q('[data-edition=tide2]').tap();
  await open('tide2');
  assert.equal(await q('[data-picks]').isVisible(),false);
  assert.equal(await q('[data-gap]').inputValue(),'0');
  await q('[data-chain]').check();
  await press();await hear();
  assert.equal(await q('[data-chain]').isChecked(),false);
  await inspect(page,f,'repeat-account');
  await q('[data-story=next]').tap();
  assert.equal(await q('[data-run-repeat]').textContent(),'播放選段');
  await q('[data-story=play]').tap();
  assert.deepEqual(await state('tide3'),expected);
  assert.equal((await state('tide2')).rev,0);
  await q('[data-edition=tide3]').tap();await open('tide3');
  await q('[data-picks]').tap();
  await q('[data-times]').selectOption('5');await press();await hear();
  await audio.evaluate(a=>{window.formerReader=a;});
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  await q('.af-story').waitFor({state:'detached',timeout:6000});
  assert(await q('body').evaluate(()=>!window.formerReader||
    formerReader.paused&&!formerReader.isConnected&&!formerReader.hasAttribute('src')));
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert.deepEqual([...new Set(service.editions)],['tide3','tide2']);
  console.log('Original personal cues, interrupted gap, episode change, manual seeking, opt-out from continuous play and account logout',width);
},viewport,null,service);

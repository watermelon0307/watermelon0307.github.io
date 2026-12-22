// Check the actual ANGEL sheet and a private SQLite mark. A public cue
// link never carries the listener's bookmark, speed, file or search input.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {publicCue} from '../../os/air/cue-index.mjs';
import {platform,weather} from '../../os/air/letters.mjs';

const service=storyServer(),empty={v:1,rev:0,point:null,marks:[]};
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>f.locator(s),btn=k=>q('[data-story="'+k+'"]');
  const input=q('.af-find input[type=search]');
  const openFind=async()=>{
    await q('.af-find summary').tap();await input.waitFor();
    assert.equal(await input.inputValue(),'');
  };
  const active=id=>q('[data-episode="'+id+'"] [data-mark="0"]:enabled').waitFor({timeout:14000});
  const state=id=>q('body').evaluate((_,id)=>AN.api('/api/an/fm/story/'+id),id);
  const copy=()=>q('.af-link input[readonly]');
  const noises=[];
  page.context().on('request',req=>{
    if(req.url().includes('PERSONAL_FM_509')||req.postData()?.includes('PERSONAL_FM_509'))noises.push(req.method());
  });
  try{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('#anmain [data-a=fm-narrated]').tap();
    await active('tide1');
    await q('body').evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})&&true);
    await q('[data-mark="11"]').tap();
    await q('[data-mark="11"][aria-pressed=true]').waitFor();
    const saved={...empty,rev:1,marks:[11]};
    assert.deepEqual(await state('tide1'),saved);
    await q('[data-speed]').selectOption('1.15');
    await q('[data-chain]').check();await q('[data-through]').check();
    await openFind();
    await input.fill('PERSONAL_FM_509');
    await q('.af-outcome').getByText(/找不到/).waitFor();
    await input.fill('邮差 剪成');
    await q('[data-cue-link=tide3-36]').tap();
    await copy().waitFor();
    assert.equal(await copy().inputValue(),publicCue('tide3',36));
    assert.deepEqual(service.editions,[]);
    await inspect(page,f,'cue-angel');
    await q('[data-locate=tide3-36]').tap();await active('tide3');
    assert(await q('[data-cue="36"][aria-current=true]').count());
    assert.equal(await q('[data-words]').textContent(),platform.cues[36].text);
    assert.equal(await btn('play').textContent(),'從這句聽');
    assert.equal(await q('[data-speed]').inputValue(),'1.15');
    assert.deepEqual(await state('tide3'),empty);
    assert.equal(await q('.af-story audio').getAttribute('src'),null);
    assert.deepEqual(service.editions,[]);
    await inspect(page,f,'cue-angel-arrival');
    await btn('play').tap();await waitPosition(f,platform.cues[36].from/1000+.05);
    await openFind();
    await input.fill('气象员 山顶');
    await q('[data-locate=tide2-0]').tap();
    await active('tide2');
    assert.equal(await q('[data-speed]').inputValue(),'1.15');
    assert(!await q('[data-chain]').isChecked());
    assert.equal(await q('.af-story audio').getAttribute('src'),null);
    assert.equal(await q('[data-words]').textContent(),weather.cues[0].text);
    assert.deepEqual([...new Set(service.editions)],['tide3']);
    await openFind();await input.fill('PERSONAL_FM_509');
    await q('#ansheet .an-sh-h [data-a=close]').tap();
    await q('.af-story').waitFor({state:'detached'});
    await q('#anmain [data-a=fm-weather]').tap();
    await active('tide2');await openFind();
    assert.equal(await q('.af-link').count(),0);
    assert.equal(await q('[data-speaker]').inputValue(),'');
    assert.deepEqual(await state('tide2'),empty);
    assert.deepEqual(await state('tide1'),saved);
    assert.deepEqual(await state('tide3'),empty);
    assert.deepEqual(noises,[]);
    assert(await page.evaluate(()=>!JSON.stringify([localStorage,sessionStorage]).includes('PERSONAL_FM_509')));
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('ANGEL cue index',width,'scoped search, link without account data, handoff while playing, no persistence or model call.');
  }catch(e){
    console.error(await q('.af-outcome').textContent({timeout:500}).catch(()=>'-'),service.editions.slice(-4));throw e;
  }
},viewport,null,service);

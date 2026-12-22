import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {dialStep} from '../../os/air/dial-plan.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';

const service=storyServer();
await withAngel(async page=>{
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>frame.locator(s),p=f('.af-dial');
  const state=s=>f('.af-dial[data-state="'+s+'"]').waitFor();
  const tap=k=>f('[data-dial-'+k+']').tap();
  const cover=on=>p.evaluate((p,on)=>{
    document.documentElement.classList.toggle('wos-covered',on);
    document.dispatchEvent(new Event(on?'wos:covered':'wos:uncovered'));
  },on);
  const verify=async name=>{
    const bad=await p.evaluate(node=>[node,...node.querySelectorAll('summary,button,select,input,h2,p,li,div')]
      .filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+2||el.getBoundingClientRect().right>innerWidth+1||
        el.matches('summary,button,select,input')&&el.getBoundingClientRect().height<43.5))
      .map(el=>[el.tagName,el.className,el.clientWidth,el.scrollWidth]));
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'dial-app-'+width+'-'+name+'.png'),scale:'css'});
    assert.deepEqual(bad,[]);
  };
  const counts=()=>page.evaluate(async()=>[await api('an/fm/album'),await api('an/fm/cfg'),await api('an/fm/story/tide1')]);
  try{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').tap();
    await f('#anmain [data-sub=fm]').tap();
    const before=await counts();
    await f('#anmain [data-a=fm-dial]').tap();
    await state('idle');await verify('home');
    assert.equal(service.requests.length,0);
    await tap('toggle');await state('playing');await verify('music');
    await cover(true);await state('paused');await cover(false);
    assert.equal(await p.getAttribute('data-state'),'paused');
    // Save the public episode through the production device store.
    await p.evaluate(async()=>{
      const {saveEpisode}=await import('./air/offline-story.mjs');
      await saveEpisode('tide1');
      const now=Date.now,offset=Date.UTC(2026,11,21)+2900-now();
      Date.now=()=>now()+offset;
    });
    assert.deepEqual(service.editions,['tide1']);
    service.fail=true;
    await f('.af-dial [data-band=tide]').tap();await state('idle');
    await tap('toggle');await state('playing');await verify('saved');
    assert.deepEqual(service.editions,['tide1']);
    await tap('end');
    await p.evaluate((el,step)=>{
      const now=Date.now;
      Date.now=()=>now()+step;
    },dialStep);
    await tap('toggle');await state('network');
    assert.deepEqual(service.editions,['tide1','tide2']);
    service.fail=false;
    await tap('toggle');await state('playing');
    assert.deepEqual(service.editions,['tide1','tide2','tide2']);
    await verify('restored');
    assert.deepEqual(await counts(),before);
    await p.evaluate(()=>top.document.dispatchEvent(new top.Event('yowen:logout')));
    await p.waitFor({state:'detached'});
    console.log('Real device recording, audio focus, session isolation, no library mutation or model quota use',width);
  }catch(e){
    console.log('dial account',await p.innerText({timeout:550}).catch(()=>'-'),service.editions);
    throw e;
  }
},viewport,null,service);

import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {weather} from '../../os/air/letters.mjs';

const service=storyServer(),empty={v:1,rev:0,point:null,marks:[]};
await withAngel(async (page,base)=>{
  const path='an/fm/story/';
  const send=(id,body)=>page.evaluate(async([route,body])=>{
    const r=await fetch('/api/'+route,body===undefined?{}:{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    });
    return {code:r.status,body:await r.json()};
  },[path+id,body]);
  const state=async id=>{
    const result=await send(id);
    assert.equal(result.code,200);
    return result.body;
  };
  const first={...empty,point:120731,marks:[0,4,11]};
  assert.deepEqual(await state('tide1'),empty);
  assert.deepEqual(await state('tide2'),empty);
  for(const id of ['tide4','constructor','__proto__','%20tide2','tide1.json']){
    assert.equal((await send(id)).code,404);
    assert.equal((await send(id,first)).code,404);
  }
  const rejected=[{marks:[30]},{marks:[-1]},{marks:[2,1]},{marks:[1,1]},
    {marks:['29']},{point:-1},{point:192000},{point:.8},{extra:true},{v:2}];
  for(const bad of rejected)assert.equal((await send('tide2',{...empty,...bad})).code,400);
  assert.equal((await send('tide1',{...empty,marks:[29]})).code,400);
  assert.equal((await send('tide1',first)).code,200);
  const original=await state('tide1');
  assert.deepEqual(original,{...first,rev:1});
  assert.deepEqual(await state('tide2'),empty);
  const person=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>person.locator(s),btn=k=>f('[data-story="'+k+'"]');
  const active=id=>f('[data-episode="'+id+'"] [data-mark="0"]:enabled').waitFor({timeout:12000});
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').tap();
    await f('#anmain [data-sub=fm]').tap();
    await f('#anmain [data-a=fm-weather]').tap();
    await active('tide2');
  };
  const os=page.locator('#wos-fm'),music=()=>page.evaluate(()=>WarmthOS.music.state);
  try{
    await open();
    assert.equal(await f('[data-cue]').count(),30);
    assert.equal(service.requests.length,0);
    assert(!await btn('recall').isVisible());
    await inspect(page,person,'account-weather');
    await f('[data-mark="29"]').tap();
    await f('[data-mark="29"][aria-pressed=true]').waitFor();
    await f('[data-cue="11"]').tap();
    const from=weather.cues[11].from;
    await waitPosition(person,from/1000);
    await btn('mini').tap();
    const ms=await f('.af-story audio').evaluate(a=>a.currentTime*1000);
    await btn('pin').tap();
    await btn('recall').waitFor();
    const saved=await state('tide2');
    assert.equal(saved.rev,2);assert.deepEqual(saved.marks,[29]);
    assert(Math.abs(saved.point-ms)<75);
    assert.deepEqual(await state('tide1'),original);
    assert.deepEqual([...new Set(service.editions)],['tide2']);
    const stale=await send('tide2',{...empty,marks:[1]});
    assert.equal(stale.code,409);
    await f('[data-edition=tide1]').tap();await active('tide1');
    await f('[data-mark="4"][aria-pressed=true]').waitFor();
    await f('[data-speed]').selectOption('1.15');
    await f('[data-chain]').check();
    await f('.af-story input[type=range]').evaluate(el=>{
      el.value='190400';
      for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
    });
    await btn('play').tap();
    await active('tide2');await waitPosition(person,.06);
    assert.deepEqual(await state('tide2'),saved);
    await f('[data-cue="4"]').tap();await waitPosition(person,weather.cues[4].from/1000);
    await f('.af-story [data-ride]').tap();
    await os.locator('[data-toggle]').waitFor();
    const initial=await music();
    assert.equal(initial.radio,'tide2');
    assert.equal(initial.song.artist,weather.title);
    assert(!initial.playing&&initial.at>=22.6&&initial.at<32);
    await os.locator('[data-toggle]').tap();
    await page.waitForFunction(t=>WarmthOS.music.state.at>t+.15&&WarmthOS.music.state.playing,initial.at);
    const playing=await os.locator('audio').evaluate(a=>[a.currentSrc,a.playbackRate,a.paused,a.muted]);
    assert(playing[0].endsWith('/os/air/weather.mp3'));assert.deepEqual(playing.slice(1),[1.15,false,false]);
    await os.locator('[data-line]').getByText(/郵差/).waitFor({timeout:5400});
    await os.locator('[data-stop]').tap();
    assert.equal((await music()).song,null);
    assert.deepEqual(await state('tide2'),saved);
    assert.deepEqual(await state('tide1'),original);
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('warmth:fm:public:'))),false);
    await page.evaluate(()=>__yuwenLocal.flush());
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:40000});
    await open();
    assert.deepEqual(await state('tide2'),saved);
    await btn('recall').tap();await waitPosition(person,saved.point/1000-.03);
    await btn('play').tap();
    await btn('forget').tap();await btn('recall').waitFor({state:'hidden'});
    assert.deepEqual(await state('tide2'),{...empty,rev:3,marks:[29]});
    assert.deepEqual(await state('tide1'),original);
    const damaged={...empty,v:8,rev:41,marks:[88]};
    await page.evaluate(value=>YWVecMemApp.db.setSetting('an:fm.story.tide2',value),damaged);
    assert.equal((await send('tide2')).code,409);
    assert.equal((await send('tide2',empty)).code,409);
    assert.deepEqual(await page.evaluate(()=>YWVecMemApp.db.getSetting('an:fm.story.tide2')),damaged);
    assert.deepEqual(await state('tide1'),original);
    console.log('Series profile',width,'separate SQLite markers, optional next, correct carry file, restore, corruption & stale revision protection.');
  }catch(e){
    console.log('Episode',await f('.af-story h1').textContent({timeout:500}).catch(()=>'-'),await f('[data-phase]').textContent({timeout:500}).catch(()=>'-'),service.editions.slice(-6));
    throw e;
  }
},viewport,null,service);

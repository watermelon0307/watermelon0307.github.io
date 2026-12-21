// Isolated full application. Persist all three, cold-open Angel then
// physically disable browser networking and reach both MP3 ended events.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {platform} from '../../os/air/letters.mjs';
const service=storyServer(),empty={v:1,rev:0,point:null,marks:[]};
// Hold the OS player graph on the second, cold visit. The story should
// remain usable and must not declare offline handoff readiness too early.
const serve=service.serve;
let releaseOS,holdOS;
service.serve=async(req,res,name)=>{
  if(holdOS&&name==='os/air/carry.mjs')await holdOS;
  return serve(req,res,name);
};
await withAngel(async(page,base)=>{
  const person=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>person.locator(s),btn=k=>f('[data-story="'+k+'"]');
  const os=page.locator('#wos-fm'),call=k=>f('[data-offline="'+k+'"]');
  const active=id=>f('[data-episode="'+id+'"] [data-mark="0"]:enabled').waitFor({timeout:18000});
  const open=async(key,id)=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').tap();
    await f('#anmain [data-sub=fm]').tap();
    await f('#anmain [data-a="fm-'+key+'"]').tap();
    await active(id);
  };
  const state=async id=>f('body').evaluate((_,id)=>AN.api('/api/an/fm/story/'+id),id);
  const write=async(id,value)=>page.evaluate(async([id,value])=>{
    const r=await fetch('/api/an/fm/story/'+id,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)
    });
    return r.status;
  },[id,value]);
  const switchTo=async id=>{await f('[data-edition="'+id+'"]').tap();await active(id);};
  const saved=()=>f('[data-offline-status]').filter({hasText:'已儲存本集'}).waitFor();
  const save=async()=>{await call('save').tap();await saved();};
  const copies=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('warmth-fm-public-1',1);
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('episodes');
      const names=tx.objectStore('episodes').getAllKeys();
      tx.oncomplete=()=>{db.close();resolve(names.result);};
      tx.onabort=()=>reject(tx.error);
    };
  }));
  const stored=node=>node.evaluate(el=>el.currentSrc.startsWith('data:audio/mpeg;base64,')&&!el.paused&&!el.muted);
  const advance=async id=>{
    await f('.af-story input[type=range]').evaluate(el=>{
      el.value='190400';
      for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
    });
    await btn('play').tap();
    await active(id);await saved();await waitPosition(person,.08);
    assert(await stored(f('.af-story audio')));
    assert.equal(await f('.af-story audio').evaluate(el=>el.playbackRate),1.15);
    await btn('play').tap();
  };
  const hits=[],failed=[];
  page.context().on('requestfailed',req=>failed.push([new URL(req.url()).pathname,req.failure()?.errorText]));
  page.context().on('request',req=>{if(/\.mp3(?:$|\?)/.test(req.url()))hits.push(req.url());});
  try{
    await open('platform','tide3');
    assert.equal(await f('[data-cue]').count(),42);
    assert.deepEqual(await state('tide3'),empty);
    assert.deepEqual(service.requests,[]);
    await inspect(page,person,'account-platform');
    for(const bad of [[42],[0,0],[41,1],['41']]){
      assert.equal(await write('tide3',{...empty,marks:bad}),400);
    }
    for(const id of ['tide1','tide2']){
      assert.equal(await write(id,{...empty,marks:[41]}),400);
      assert.deepEqual(await state(id),empty);
    }
    await f('[data-mark="41"]').tap();
    await f('[data-mark="41"][aria-pressed=true]').waitFor();
    assert.equal(await write('tide3',{...empty,marks:[1]}),409);
    await save();await switchTo('tide2');await save();await switchTo('tide1');await save();
    assert.deepEqual(service.editions,['tide3','tide2','tide1']);
    assert.deepEqual(service.requests,['all','all','all']);
    assert.deepEqual(await copies(),['letters.mp3','platform.mp3','weather.mp3']);
    await page.evaluate(()=>__yuwenLocal.flush());
    service.fail=true;
    holdOS=new Promise(done=>{releaseOS=done;});
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:40000});
    await open('narrated','tide1');
    await f('[data-offline-status]').filter({hasText:'正在準備隨行收聽'}).waitFor({timeout:5400});
    assert(await call('remove').isVisible());
    assert(await btn('play').isEnabled());
    releaseOS();
    await saved();
    const before=hits.slice();
    await page.context().setOffline(true);
    await f('[data-speed]').selectOption('1.15');
    await f('[data-chain]').check();
    await f('[data-through]').check();
    await advance('tide2');
    assert(await f('[data-chain]').isChecked());
    await advance('tide3');
    assert.deepEqual(await state('tide3'),{...empty,rev:1,marks:[41]});
    await f('[data-mark="41"][aria-pressed=true]').waitFor();
    await f('[data-cue="21"]').tap();
    const from=platform.cues[21].from;
    await waitPosition(person,from/1000+.08);
    await btn('mini').tap();
    await btn('pin').tap();await btn('recall').waitFor();
    const recorded=await state('tide3');
    assert.equal(recorded.rev,2);assert.deepEqual(recorded.marks,[41]);
    assert(recorded.point>=from);
    await f('.af-story [data-ride]').tap();
    await os.locator('[data-toggle]').waitFor();
    const initial=await page.evaluate(()=>WarmthOS.music.state);
    assert.equal(initial.radio,'tide3');
    assert.equal(initial.song.artist,platform.title);
    assert(!initial.playing&&Math.abs(initial.at-recorded.point/1000)<.2);
    await os.locator('[data-toggle]').tap();
    await page.waitForFunction(t=>WarmthOS.music.state.at>t+.12&&WarmthOS.music.state.playing,initial.at);
    assert(await stored(os.locator('audio')));
    assert.equal(await os.locator('audio').evaluate(a=>a.playbackRate),1.15);
    assert(await f('.af-story audio').evaluate(a=>a.paused));
    await os.locator('[data-line]').getByText(/郵差/).waitFor({timeout:5200});
    await inspect(page,person,'account-platform-ride');
    await os.locator('[data-stop]').tap();
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.song),null);
    await call('remove').tap();await call('confirm').tap();
    await f('[data-offline-status]').filter({hasText:'已移除'}).waitFor();
    assert.deepEqual(await copies(),['letters.mp3','weather.mp3']);
    assert.deepEqual(await state('tide3'),recorded);
    await switchTo('tide2');await saved();
    assert.deepEqual(await state('tide2'),empty);
    assert.deepEqual(await state('tide1'),empty);
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('warmth:fm:public:'))),false);
    assert.deepEqual(hits,before);
    assert.deepEqual(service.requests,['all','all','all']);
    await page.context().setOffline(false);
    console.log('Platform profile',width,'SQLite scope and conflicts, three explicit copies, offline continuous playlist, OS resume, deletion without mark loss.');
  }catch(e){
    console.error('Episode',await f('.af-story h1').textContent({timeout:750}).catch(()=>'-'),
      await f('[data-phase]').textContent({timeout:750}).catch(()=>'-'),service.editions.slice(-6),
      await f('[data-problem]').textContent({timeout:750}).catch(()=>'-'),failed.slice(-8));
    throw e;
  }finally{releaseOS?.();}
},viewport,null,service);

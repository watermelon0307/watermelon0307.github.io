// Full app, isolated profile, real public MP3s and IndexedDB.
// Explicit saves only. Check that main playback, transition and WOS handoff
// all decode the verified copy with the connection disabled.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
import {letters,weather} from '../../os/air/letters.mjs';

const service=storyServer(),bucket='warmth-fm-public-1',files=[letters,weather];
const hits=[];
await withAngel(async(page,base)=>{
  const person=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>person.locator(s),btn=k=>f('[data-story="'+k+'"]');
  const os=page.locator('#wos-fm'),call=k=>f('[data-offline="'+k+'"]');
  const text=re=>f('[data-offline-status]').filter({hasText:re}).waitFor();
  const active=id=>f('[data-episode="'+id+'"] [data-mark="0"]:enabled').waitFor({timeout:18000});
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').tap();
    await f('#anmain [data-sub=fm]').tap();
    await f('#anmain [data-a=fm-narrated]').tap();
    await active('tide1');
  };
  const swap=async id=>{await f('[data-edition="'+id+'"]').tap();await active(id);};
  const cached=()=>page.evaluate(bucket=>new Promise((resolve,reject)=>{
    const req=indexedDB.open(bucket,1);
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('episodes'),store=tx.objectStore('episodes');
      const keys=store.getAllKeys(),values=store.getAll();
      tx.oncomplete=()=>{
        db.close();
        resolve(keys.result.map((key,i)=>[key,values.result[i] instanceof Uint8Array,values.result[i].byteLength]));
      };
      tx.onabort=()=>reject(tx.error);
    };
  }),bucket);
  const expected=files.map(x=>[x.src,true,x.bytes]);
  page.context().on('request',req=>{
    if(/\.mp3(?:$|\?)/.test(req.url()))hits.push(req.url());
  });
  const dataSource=node=>node.evaluate(el=>el.currentSrc.startsWith('data:audio/mpeg;base64,')&&!el.muted&&!el.paused);
  const audio=f('.af-story audio');
  const saved=async()=>{
    await text(/已儲存本集/);assert(await call('remove').isVisible());
    assert.match(await f('[data-ride]').textContent(),/已儲存/);
  };
  try{
    await open();
    await call('save').waitFor();
    assert.deepEqual(await cached(),[]);
    assert.deepEqual(service.requests,[]);
    await f('[data-mark="2"]').tap();
    await f('[data-mark="2"][aria-pressed=true]').waitFor();
    await call('save').tap();await saved();
    assert.deepEqual(await cached(),expected.slice(0,1));
    await call('remove').tap();await text(/所有帳號/);
    await inspect(page,person,'device-confirm');
    await call('keep').tap();await saved();
    await swap('tide2');
    await call('save').tap();await saved();
    assert.deepEqual(await cached(),expected);
    assert.deepEqual(service.requests,['all','all']);
    assert.deepEqual(service.editions,['tide1','tide2']);
    assert.equal(await audio.getAttribute('src'),null);
    await page.evaluate(()=>__yuwenLocal.flush());
    // Reload the entire app to drop all in-memory copies. Its worker
    // cold boot is exercised separately in check/offline-fm.mjs.
    service.fail=true;
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:40000});
    assert.deepEqual(await cached(),expected);
    await open();await saved();
    await f('[data-mark="2"][aria-pressed=true]').waitFor();
    const before=hits.slice();
    await page.context().setOffline(true);
    await f('[data-cue="2"]').tap();
    await waitPosition(person,letters.cues[2].from/1000+.1);
    assert(await dataSource(audio));
    await btn('play').tap();
    await call('remove').scrollIntoViewIfNeeded();
    await inspect(page,person,'device-ready');
    await f('[data-speed]').selectOption('1.15');
    await f('[data-chain]').check();
    await f('.af-story input[type=range]').evaluate(el=>{
      el.value='190400';
      for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
    });
    await btn('play').tap();
    await active('tide2');await saved();await waitPosition(person,.09);
    assert(await dataSource(audio));
    await f('[data-cue="11"]').tap();
    await waitPosition(person,weather.cues[11].from/1000+.08);
    await btn('pin').tap();
    await btn('recall').waitFor();
    await f('.af-story [data-ride]').tap();
    await os.locator('[data-toggle]').tap();
    await page.waitForFunction(t=>WarmthOS.music.state.at>t+.2&&WarmthOS.music.state.playing,
      weather.cues[11].from/1000);
    assert(await dataSource(os.locator('audio')));
    assert.equal(await os.locator('audio').evaluate(el=>el.playbackRate),1.15);
    assert(await audio.evaluate(el=>el.paused));
    await os.locator('[data-stop]').tap();
    // Removing one copy affects no other episode or private profile data.
    await call('remove').tap();await call('confirm').tap();await text(/已移除/);
    assert.deepEqual(await cached(),expected.slice(0,1));
    assert(await btn('recall').isVisible());
    await swap('tide1');await saved();
    await f('[data-mark="2"][aria-pressed=true]').waitFor();
    await btn('play').tap();await waitPosition(person,.08);
    assert(await dataSource(audio));await btn('play').tap();
    await swap('tide2');await call('save').waitFor();await btn('recall').waitFor();
    assert.deepEqual(hits,before);
    assert.deepEqual(service.requests,['all','all']);
    await page.context().setOffline(false);
    console.log('Offline FM',width,'two exact copies, cold reader, actual offline seek, chain and OS, no third request, confirmed deletion preserves marks');
  }catch(e){
    console.error('Offline FM state',service.requests.length,await f('[data-offline-status]').textContent({timeout:750}).catch(()=>'-'),
      await f('[data-phase]').textContent({timeout:750}).catch(()=>'-'));
    throw e;
  }
},viewport,null,service);

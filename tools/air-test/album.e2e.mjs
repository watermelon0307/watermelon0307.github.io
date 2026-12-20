import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';

const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async(page,base)=>{
  let f;
  const q=selector=>f.locator(selector);
  const btn=key=>q('[data-record="'+key+'"]');
  const read=()=>page.evaluate(async()=>(await fetch('/api/an/fm/album')).json());
  const tap=key=>btn(key).tap();
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    f=page.frameLocator('iframe[src*="Angel.html"]').last();
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('#anmain [data-a=fm-album]').waitFor();
  };
  const enter=async()=>{
    await q('#anmain [data-a=fm-album]').tap();
    await q('#ansheet [data-record=like]:enabled').waitFor();
  };
  const inspect=async stage=>{
    const bad=await q('#anroot').evaluate(root=>[...root.querySelectorAll('.an-fm-original,.af-records,.af-deck,.af-main,.af-rail,.af-modes,.af-tools,.af-level,.af-foot,.af-records button,.af-records select')]
      .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1||
        n.matches('button,select')&&(n.getBoundingClientRect().height<43.5||n.getBoundingClientRect().width<43.5)))
      .map(n=>[n.className,n.dataset.record,n.clientWidth,n.scrollWidth]));
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'channel-'+width+'-'+stage+'.png'),scale:'css'});
    assert.deepEqual(bad,[]);
  };
  const playback=()=>q('[data-record=toggle][aria-label="暫停"]').waitFor();
  const pause=()=>q('[data-record=toggle][aria-label="播放"]').waitFor();
  const close=async()=>{
    await q('#ansheet .an-sh-h [data-a=close]').tap();
    await btn('toggle').waitFor({state:'detached'});
  };
  const track=t=>q('[data-track="'+t+'"] button');
  try{
    const initial=await read();
    assert.deepEqual(initial,{v:1,rev:0,likes:[],point:null});
    const wrong=await page.evaluate(async()=>{
      const write=async p=>(await fetch('/api/an/fm/album',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})).status;
      const empty={v:1,rev:0,likes:[],point:null};
      return [await write({...empty,likes:['invalid']}),await write({...empty,likes:['kite','kite']}),
        await write({...empty,point:{track:'kite',ms:48000}}),await write({...empty,rev:44}),
        YWAngelRoom.fmAlbum({db:YWVecMemApp.db,current:()=>false},empty).status];
    });
    assert.deepEqual(wrong,[400,400,400,409,409]);
    await open();
    assert.equal(await q('[data-a=fm-open]').count(),0);
    await inspect('list');
    await q('#anroot').evaluate(()=>{
      const clear=AN.invalidateTabs;
      window.feedDrops=0;
      AN.invalidateTabs=()=>{window.feedDrops++;return clear();};
    });
    await enter();await inspect('initial');
    await track('sunrise').tap();
    await playback();
    await page.waitForFunction(()=>Number(document.querySelector('iframe[src*="Angel.html"]')?.contentDocument?.querySelector('[data-seek]')?.value)>310);
    await tap('toggle');
    assert.deepEqual(await read(),initial);
    await tap('like');
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:fm.album',null)?.likes.includes('sunrise'));
    await tap('next');await playback();
    await tap('like');
    await q('[data-remember]').check();
    await q('[data-seek]').press('ArrowRight');
    await playback();await inspect('listening');
    await q('body').evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await q('body').evaluate(()=>{document.documentElement.classList.add('wos-covered');document.dispatchEvent(new Event('wos:covered'));});
    await pause();
    await q('body').evaluate(()=>{document.documentElement.classList.remove('wos-covered');document.dispatchEvent(new Event('wos:uncovered'));});
    await pause();
    await close();
    assert.equal(await q('#anroot').evaluate(()=>window.feedDrops),0,'album saves must not clear the feed cache');
    const before=await read();
    assert.deepEqual(before.likes,['sunrise','pool']);
    assert.equal(before.point.track,'pool');
    assert(before.point.ms>=5000&&before.point.ms<16000,JSON.stringify(before.point));
    const privateUse=await page.evaluate(async()=>{
      const db=YWVecMemApp.db;
      await __yuwenLocal.flush();
      return {usage:db.getSetting('an:fm.st',null),calls:sim.calls,shows:db.get('SELECT count(*) n FROM an_shows').n,
        local:localStorage.getItem('warmth.angel.fm.preview.v1')};
    });
    assert.deepEqual(privateUse,{usage:null,calls:0,shows:0,local:null});
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:45000});
    await open();await enter();
    assert.equal(await q('[data-title]').innerText(),'潮池倒影');
    assert.equal(+await q('[data-seek]').inputValue(),before.point.ms);
    await pause();
    await q('[data-remember]').uncheck();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:fm.album',{}).point===null);
    await tap('filter');
    assert.equal(await q('[data-track]:visible').count(),2);
    await inspect('likes');
    const state=await read();
    const later=await page.evaluate(async s=>(await fetch('/api/an/fm/album',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...s,likes:['kite']})})).json(),state);
    await tap('like');
    await q('[data-store-issue]').filter({hasText:'重新開啟'}).waitFor();
    assert.deepEqual(await read(),later);
    await close();
    await enter();await tap('filter');
    assert.equal(await q('[data-track]:visible').count(),1);
    await track('kite').tap();await playback();
    await q('body').evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    await pause();
    await q('body').evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    await pause();
    await tap('toggle');await playback();
    await close();
    assert.deepEqual(await read(),later);
    console.log('Personal original station',width,'real app, isolated opt-in, no model charges, focus, reload and stale save passed.');
  }catch(e){
    console.log(await q('#anroot').innerText({timeout:1000}).then(v=>v.slice(-340)).catch(()=>'-'));
    throw e;
  }
},{width,height:844},null,{mobileTouch:true});

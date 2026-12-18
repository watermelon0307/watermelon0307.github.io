import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';

const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.VOYAGE_SHOTS;
await withAngel(async page=>{
  const tap=async el=>wk?el.tap():el.click();
  const frame=k=>page.frameLocator('iframe[src*="'+k+'.html"]').last();
  const v=frame('Voyage'),city=frame('NeonEntry'),room=frame('Space');
  const button=(k,id)=>v.locator('[data-act="'+k+'"]'+(id?'[data-id="'+id+'"]':'')).first();
  const ready=()=>v.locator('#voyage[aria-busy=false]:not([hidden])').waitFor();
  const enter=async()=>{
    await ready();
    if(!await button('take').count()){
      await tap(button('open',world.line));await ready();
    }
    await button('take').waitFor();
  };
  const get=()=>page.evaluate(l=>api('core/voyage/read',l),world);
  const shot=async name=>{if(dir)await page.screenshot({path:dir+'/'+(wk?'w-':'c-')+name+'.png',scale:'css'})};
  page.setDefaultTimeout(18000);
  const world=await page.evaluate(async()=>{
    angelAdd('shared-traveler');
    const a=(await api('core/voyage')).actors.find(o=>o.cid==='shared-traveler');
    const {line,cid,created,born}=await api('core/voyage/create',{cid:a.cid,born:a.born,title:'風從海邊來',confirm:true,key:crypto.randomUUID()});
    WarmthOS.nav('Voyage.html',{});
    return {line,cid,born,created};
  });
  try{
    await ready();await tap(button('open',world.line));await ready();
    await tap(button('app','NeonEntry'));
    await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.src.includes('NeonEntry.html')&&f.contentWindow.NeonJourney&&f.contentWindow.NCB));
    await city.locator('body').evaluate(el=>{
      const w=el.ownerDocument.defaultView;
      w.NCB.newLife();
      w.NCB.applyReg({name:'城市姓名',job:'free'});
      Object.assign(w.NNC.life(),{entered:true,residence:'入口測試寓所',district:'alley',homeView:'side',loc:'home',day:2,min:780});
      w.NCB.cont();
    });
    await tap(city.locator('#hudTime'));
    const row=city.locator('button.nui-row').filter({hasText:'帶地區章到旅途手帳'}).last();
    await row.waitFor();
    assert((await row.textContent()).includes('舊巷市集'));
    assert.equal((await get()).offer,null);
    await tap(row);await enter();
    const before=await get();
    assert(!JSON.stringify(before).match(/城市姓名|入口測試寓所/));
    assert.equal(before.offer.code,'city-alley');
    assert.deepEqual(Object.keys(before.offer).sort(),['code','token']);
    assert.equal(before.revision,0);
    await shot('neon');
    await tap(button('take'));await ready();
    const after=await get();
    assert.equal(after.offer,null);
    assert.equal(after.state.album[0].code,'city-alley');
    assert.equal(after.revision,1);
    assert.equal(await page.evaluate(()=>YWVoyage.present(window)),false);
    await tap(button('next-stop'));await ready();
    console.log('Real pixel city to pending district stamp to selected timeline. No citizen or address copied.');
    await tap(button('app','Space'));
    // The header is present at opacity zero during GPU warm-up. Wait for
    // real interactive state or the failure panel, not DOM visibility alone.
    await room.locator('#sp[data-mode="live"] #spmore,#spskip:not([hidden]) button,#spfail:not([hidden])').first().waitFor({timeout:105000});
    if(await room.locator('#spfail:not([hidden])').count()){
      assert(!process.env.REQUIRE_SPACE,'The 3D room did not start.');
      assert.equal((await get()).offer,null);
      console.log('3D unavailable. Did not create any theme stamp.');
      return;
    }
    if(await room.locator('#spskip:not([hidden])').count())await tap(room.locator('#spskip button'));
    await room.locator('#sp[data-mode="live"] #spmore').waitFor({timeout:30000});
    await tap(room.locator('#spmore'));
    const theme=await room.locator('body').evaluate(el=>el.ownerDocument.defaultView.__space.state.room);
    await tap(room.locator('[data-do=voyage]'));await enter();
    assert.equal((await get()).offer.code,'room-'+theme);
    await shot('space');
    await tap(button('take'));await ready();
    assert.deepEqual((await get()).state.album.map(a=>a.code),['room-'+theme,'city-alley']);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('Active W3D scene handed off a verified stamp. Both stamps persisted and no AI ran.');
  }catch(e){
    await shot('portals-error');
    const status=await page.evaluate(()=>[...document.querySelectorAll('.wos-win.top iframe')].map(f=>({
      page:f.closest('.wos-win').dataset.page,name:f.contentDocument.title,fail:f.contentDocument.querySelector('#spfail:not([hidden]),#sptoast,.nj-message')?.innerText.slice(0,180)
    })));
    console.log(status);
    throw e;
  }
},{width:390,height:844});

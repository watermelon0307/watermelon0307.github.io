// Production Home component, market, App Library and OS navigation with a disposable SQLite save.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1';
const tap=el=>wk?el.tap():el.click();
const ids=['knowledge','developer','quill','festival','isles','voyage','play'];
await withAngel(async (page,base)=>{
  page.setDefaultTimeout(13500);
  const frame=async name=>(await page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe').elementHandle()).contentFrame();
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
    return frame('Home');
  };
  const market=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Market.html',{}));
    return frame('Market');
  };
  const layout=async h=>h.evaluate(()=>{
    const {L,F,lib}=WOS.instance().state;
    return {pages:L.pages,dock:L.dock,folders:F,lib};
  });
  const verify=async(h,expect)=>{
    await h.waitForFunction(expect=>{
      const {L}=WOS.instance().state;
      return expect.every(id=>L.pages.flat().filter(x=>x===id).length===1);
    },expect);
    const actual=await layout(h);
    assert.deepEqual(actual.dock,initial.dock);
    assert.deepEqual(actual.folders,initial.folders);
    assert.deepEqual(actual.pages.flat().filter(x=>!ids.includes(x)),initial.pages.flat());
    assert.deepEqual(actual.pages.flat().filter(x=>ids.includes(x)).sort(),[...expect].sort());
  };
  const initial=await layout(await home());
  assert.deepEqual(initial.pages.flat().filter(x=>ids.includes(x)),[]);
  let m=await market();
  const btn=(act,id)=>m.locator('[data-bi="'+act+'"][data-id="'+id+'"]').first();
  for(const id of ids){
    assert.equal(await m.evaluate(id=>{
      const x=YWBuiltin.get(id),a=WarmthIcons.APPS[id];
      return !!a?.d&&x.href===a.market&&x.n===a.n;
    },id),true);
    await tap(btn('get',id));
    await btn('open',id).waitFor();
  }
  await tap(btn('open','knowledge'));
  const notebook=await frame('Knowledge');
  await notebook.locator('[data-act=new]').waitFor();
  const policy=await (await notebook.frameElement()).getAttribute('allow');
  for(const p of ['camera','microphone','display-capture','geolocation','payment'])assert.ok(policy.includes(p+" 'none'"));
  await home();
  m=await market();
  await tap(btn('open','isles'));
  const map=await frame('Isles');
  await map.locator('#isles[aria-busy=false] [data-act="solo"]').waitFor();
  const allow=await (await map.frameElement()).getAttribute('allow');
  for(const p of ['camera','microphone','display-capture','geolocation','payment'])assert.ok(allow.includes(p+" 'none'"));
  const access=await map.evaluate(()=>{
    const p=document.permissionsPolicy||document.featurePolicy;
    if(!p?.allowsFeature)return null;
    return ['camera','microphone','display-capture','geolocation','payment'].filter(x=>p.allowsFeature(x));
  });
  if(!wk||access)assert.deepEqual(access,[]);
  const saved=await page.evaluate(()=>api('core/isles',{op:'avatar',data:{avatar:17},id:crypto.randomUUID(),base:0}));
  await verify(await home(),ids);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&!!window.YWVecMemApp?.db,null,{timeout:48000});
  const h=await home();
  await verify(h,ids);
  await tap(h.locator('.hl-btn:not(.hl-manor)').first());
  const lib=h.locator('.hl-pane');
  for(const id of ids)await lib.locator('.hl-app[data-id="'+id+'"]').waitFor({state:'attached'});
  await lib.locator('input').fill('voyage');
  await tap(lib.locator('.hl-app[data-id=voyage]'));
  const voyage=await frame('Voyage');
  await tap(voyage.locator('[data-act=app][data-id=Isles]'));
  const second=await frame('Isles');
  await second.locator('[data-act=solo]').waitFor();
  await home();
  await page.evaluate(()=>WarmthOS.nav('Workspace.html',{}));
  const work=await frame('Workspace');
  await tap(work.locator('[data-go="Knowledge.html"]').first());
  const again=await frame('Knowledge');
  await again.locator('[data-act=new]').waitFor();
  await home();
  m=await market();
  await tap(btn('del','isles'));await btn('get','isles').waitFor();
  await verify(await home(),ids.filter(id=>id!=='isles'));
  const after=await page.evaluate(async()=>await (await fetch('/api/core/isles')).json());
  assert.deepEqual(after,saved);
  console.log('Home + market: installed, retained order, reloaded, searched, visited, removed; map retained. Permissions API:',!!access);
},{width:390,height:844});

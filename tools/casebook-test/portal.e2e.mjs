// Production shell and official catalogue in a disposable guest profile.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';

const tap=el=>process.env.CHECK_WEBKIT==='1'?el.tap():el.click();
await withAngel(async(page)=>{
  page.setDefaultTimeout(14300);
  const traffic=[];
  page.on('request',r=>{
    if(/warmth_link_casebook|api\/core\/casebook|\/rpc\/warmth_link_init/.test(r.url()))traffic.push(r.method());
  });
  const frame=async name=>(await page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe').elementHandle()).contentFrame();
  const visit=async name=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
    if(name!=='Home')await page.evaluate(n=>WarmthOS.nav(n+'.html',{}),name);
    return frame(name);
  };
  async function inspect(){
    const f=await frame('Casebook');
    await f.locator('#cases[aria-busy=false] .stories').waitFor();
    const posters=f.locator('button.poster');
    assert.equal(await posters.count(),3);
    const allow=await (await f.frameElement()).getAttribute('allow');
    for(const p of ['camera','microphone','display-capture','geolocation','payment'])
      assert.ok(allow.includes(p+" 'none'"));
    await tap(posters.first());
    await f.locator('#sheet[open] [data-act=account]').waitFor();
    assert.equal(await f.locator('#sheet [data-act=send]').count(),0);
    await tap(f.locator('#sheet button[data-act=dismiss]').first());
    await f.locator('#sheet[open]').waitFor({state:'hidden'});
  }
  const installed=async flag=>{
    const f=await visit('Home');
    await f.waitForFunction(n=>WOS.instance().state.L.pages.flat().filter(x=>x==='casebook').length===n,flag?1:0);
  };
  await installed(false);
  let market=await visit('Market');
  const btn=act=>market.locator('[data-bi="'+act+'"][data-id=casebook]').first();
  assert.ok(await market.evaluate(()=>{
    const x=YWBuiltin.get('casebook'),a=WarmthIcons.APPS.casebook;
    return a.d&&x.href===a.market&&x.n===a.n;
  }));
  await tap(btn('get'));await tap(btn('open'));await inspect();
  await installed(true);
  const play=await visit('Play');
  await tap(play.locator('[data-act=app][data-id=Casebook]'));
  await inspect();
  market=await visit('Market');
  await tap(btn('del'));await btn('get').waitFor();
  await installed(false);
  const theater=await visit('Mystery');
  await tap(theater.locator('[data-a=casebook]').first());
  await inspect();
  await installed(false);
  assert.deepEqual(traffic,[]);
  console.log('Market, Home, PLAY and Mystery: guest access, denied device features, no cloud request or implicit install.');
},{width:390,height:844});

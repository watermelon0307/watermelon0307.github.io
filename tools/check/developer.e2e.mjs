import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
import pkg from '../../os/developer/example.mjs';

const width=Number(process.env.SDK_WIDTH||390),height=width<=390?780:910;
const layout=process.env.SDK_LAYOUT==='1';
await withAngel(async page=>{
  page.setDefaultTimeout(11000);
  const frame=name=>page.frameLocator('iframe[src*="'+name+'.html"]').last();
  const f=frame('Developer'),app=frame('MyApp');
  const go=target=>page.evaluate(target=>WarmthOS.nav(target),target);
  const btn=k=>f.locator('[data-do="'+k+'"]');
  const shot=async name=>{if(process.env.SDK_SHOTS)await page.screenshot({path:process.env.SDK_SHOTS+'/'+name+'-'+width+'.png'});};
  const db=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db,docs=db.get("SELECT 1 FROM sqlite_master WHERE name='os_documents'");
    return {text:docs?db.all("SELECT title,body FROM os_documents WHERE title='葉子'"):[],
      todo:db.all("SELECT title FROM todos WHERE title LIKE '%葉子'"),model:sim.calls};
  });
  const nothing={text:[],todo:[],model:0};
  async function check(locator,label){
    const range=await locator.evaluate(el=>[el.clientWidth,el.scrollWidth,el.clientHeight]);
    assert(range[0]>0&&range[2]>0&&range[0]+2>=range[1],label+JSON.stringify(range));
    await shot(label);
  }
  const approve=async()=>{
    await btn('approve').waitFor();
    assert(await btn('approve').isDisabled());
    await f.locator('#accept').check();
    await btn('approve').click();
    await f.locator('#sheet[open]').waitFor({state:'detached'});
  };
  try {
    if(process.env.SDK_LANG)await page.evaluate(code=>localStorage.setItem('warmth.lang',code),process.env.SDK_LANG);
    await go('Developer.html');
    await btn('sample').waitFor();
    if(process.env.SDK_LANG)assert.equal(await f.locator('#content').evaluate(()=>WarmthI18n.lang()),process.env.SDK_LANG);
    await check(f.locator('#content'),'library');
    await btn('sample').click();
    await f.locator('#source').waitFor();
    await check(f.locator('#content'),'editor');
    await btn('preview').click();
    const pre=f.frameLocator('#testbox iframe');
    await pre.locator('#title').fill('葉子');
    await pre.locator('#line').fill('預覽不落地');
    await pre.locator('#note').click();
    await f.locator('#trace').filter({hasText:'預覽不落地'}).waitFor();
    await check(f.locator('#content'),'preview');
    assert.deepEqual(await db(),nothing);
    await btn('install').click();
    await btn('approve').waitFor();
    await check(f.locator('#sheet'),'install');
    await approve();
    await btn('access').waitFor();
    assert.equal(await btn('open').count(),0);
    await btn('access').click();await approve();
    await btn('open').waitFor();
    await check(f.locator('#content'),'installed');
    await btn('open').click();
    const start=app.locator('[data-start]'),end=app.locator('[data-stop]');
    await start.waitFor();
    await check(app.locator('#ma-stage'),'gate');
    assert.equal(await app.locator('input:checked').count(),0);
    const child=app.frameLocator('#ma-stage iframe');
    async function enter(allow=true) {
      if(allow){
        await app.locator('input[value="notes.propose"]').check();
        await app.locator('input[value="agenda.propose"]').check();
      }
      await start.click();
      await child.locator('#title').fill('葉子');
      await child.locator('#line').fill('午後 <em>綠</em>');
    }
    const dialog=app.locator('dialog[open]');
    if(!layout){
      await enter(false);
      await child.locator('#note').click();
      await child.locator('#status').filter({hasText:'permission_denied'}).waitFor();
      assert.equal(await dialog.count(),0);
      await end.click();
    }
    await enter();
    await check(app.locator('#ma-stage'),'player');
    const childInfo=await child.locator('body').evaluate(()=>{
      let hidden=false;try{void parent.document;}catch{hidden=true;}
      return {hidden,env:Object.keys(window.WarmthSDK).sort(),storage:window.appStorage.length};
    });
    assert.deepEqual(childInfo,{hidden:true,env:['info','proposeNote','proposeReminder'],storage:0});
    await child.locator('#note').click();
    await dialog.waitFor();
    await check(dialog,'review');
    assert.equal(await dialog.locator('em').count(),0);
    assert.equal(await dialog.locator('.sheet strong').textContent(),'葉子');
    assert.equal(await dialog.locator('.sheet pre').textContent(),'午後 <em>綠</em>');
    const yes=app.locator('[data-approve]'),ack=app.locator('[data-ack]');
    assert(await yes.isDisabled());
    await app.locator('[data-deny]').click();
    await child.locator('#status').filter({hasText:'denied'}).waitFor();
    assert.deepEqual(await db(),nothing);
    await child.locator('#note').click();
    await ack.check();await yes.click();
    await child.locator('#status').filter({hasText:'已收到儲存確認'}).waitFor();
    await child.locator('#later').click();
    await dialog.waitFor();
    await ack.check();await yes.click();
    await child.locator('#status').filter({hasText:'已收到儲存確認'}).waitFor();
    const two={text:[{title:'葉子',body:'午後 <em>綠</em>'}],todo:[{title:'回看今天的顏色 · 葉子'}],model:0};
    assert.deepEqual(await db(),two);
    await child.locator('#later').click();await dialog.waitFor();
    await app.locator('body').evaluate(()=>window.dispatchEvent(new CustomEvent('wos:cover')));
    await dialog.waitFor({state:'detached'});
    assert.equal(await app.locator('#ma-stage iframe').count(),0);
    await app.locator('body').evaluate(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
    await start.waitFor();
    assert.equal(await app.locator('input:checked').count(),0);
    assert.deepEqual(await db(),two);
    await app.locator('#ma-back').click();
    await btn('open').waitFor();
    await btn('log').click();
    await f.locator('#content details').first().waitFor();
    const body=await f.locator('#content').textContent();
    assert(!body.includes('葉子')&&!body.includes('午後'));
    await check(f.locator('#content'),'audit');
    if(layout){console.log('SDK layout',width);return;}
    await btn('library').click();
    await btn('access').click();
    await btn('open').waitFor({state:'detached'});
    await btn('code').click();
    await btn('install').click();
    await f.locator('#issue:not([hidden])').waitFor();
    assert.equal(await f.locator('#sheet[open]').count(),0);
    await f.locator('[name=version]').fill('1.1.0');
    await btn('install').click();
    await approve();
    await btn('access').waitFor();
    assert.equal(await btn('open').count(),0);
    assert.equal(await f.locator('#content').evaluate(()=>YWApps.list().filter(m=>m.sdk).length),1);
    await btn('access').click();
    await approve();
    const home=await f.locator('#content').evaluate(()=>YWApps.list().find(m=>m.sdk).id);
    await btn('open').click();await enter();await child.locator('#later').click();await dialog.waitFor();
    // A second OS client revokes while the review is in view.
    await page.evaluate(async aid=>{
      const {pin,generation}=await api('core/extensions/inspect/'+aid);
      await api('core/extensions/enable',{aid,pin,generation,enabled:false});
    },home);
    await dialog.waitFor({state:'detached'});
    await app.locator('[data-retry]').waitFor();
    assert.deepEqual(await db(),two);
    await app.locator('#ma-back').click();
    await btn('remove').click();
    await btn('delete').click();
    await btn('remove').waitFor({state:'detached'});
    assert.deepEqual(await db(),two);
    assert.equal(await f.locator('#content').evaluate(()=>YWApps.list().filter(m=>m.sdk).length),0);
    console.log('SDK demo, limited launch, decline, approve, cover, receipt, update, separate-client revocation and removal',width,pkg.sdk.version);
  } catch(e) {
    await shot('error');
    for(const fr of [f,app])if(await fr.locator('body').count()){
      console.log((await fr.locator('body').innerText({timeout:1500}).catch(()=>''))?.slice(-400));
    }
    throw e;
  }
},{width,height},undefined,{
  // Playwright's normal SW blocker itself reads navigator.serviceWorker in
  // opaque sandbox children. Block script delivery at loopback instead.
  serviceWorkers:'allow',
  serve(req,res,path){
    if(path!=='sw.js')return false;
    res.writeHead(404).end();
    return true;
  }
});

// Disposable localhost only. No app cookies, login or external calls.
import {localBrowser} from '../check/browser-fixture.mjs';
import {readFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=await mkdtemp(resolve(tmpdir(),'universe-plan-'));
const uri='/docs/universe/checklist.html';
let outage=0,copy='';
const {page,context,base,browser,srv}=await localBrowser({width:390,height:844},[],{
  serviceWorkers:'allow',mobileTouch:!!process.env.CHECK_WEBKIT,
  serve(req,res,path){
    if(copy&&path==='portable.html'){res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(copy);return true;}
    if(!outage||path!==uri.slice(1))return false;
    if(outage===-1){req.socket.destroy();return true;}
    res.writeHead(outage,{'content-type':'text/html'}).end('partial page');
    return true;
  }
});
const url=base+uri;
const shot=process.env.CHECKLIST_PICTURES;
const faults=[],requests=[];
page.on('pageerror',err=>faults.push(err.message));
context.on('request',r=>{if(![base,'file://','blob:'].some(x=>r.url().startsWith(x)))requests.push(r.url().slice(0,20));});
const id=k=>page.locator('#'+k);
const check=k=>id('f'+k).check();
const text=async(k,v)=>{await page.waitForFunction(([k,v])=>document.getElementById(k)?.textContent.includes(v),[k,v],{timeout:6000});};
const click=sel=>page.locator(sel).click();
const download=async sel=>{
  const item=page.waitForEvent('download');
  await click(sel);
  const doc=await item;
  const file=resolve(root,doc.suggestedFilename());
  assert.equal(file.startsWith(root+'/'),true);
  await doc.saveAs(file);
  return file;
};
const waitForShell=async()=>{
  await text('saved','儲存');
  await text('network','可離線開啟');
};
try{
  if(shot)await mkdir(shot,{recursive:true});
  await page.goto(url);
  await waitForShell();
  assert.equal(await page.locator('article.check').count(),64);
  assert.equal(await page.locator('#modules li').count(),30);
  assert.equal(await page.locator('#phases li').count(),9);
  assert.equal(await page.locator('#core li').count(),12);
  for(const width of [320,360,390,768,1280]){
    await page.setViewportSize({width,height:width>800?960:844});
    const boxes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,
      [...document.querySelectorAll('.check,.grid>li')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id)]);
    assert.deepEqual(boxes,[width,width,[]]);
    if(shot&&[320,390,1280].includes(width)){
      await page.screenshot({path:resolve(shot,width+'.png')});
      if(width===1280&&browser.browserType().name()==='chromium'){
        await page.pdf({path:resolve(shot,'warmth-universe.pdf'),printBackground:true,preferCSSPageSize:true,tagged:true,
          displayHeaderFooter:true,headerTemplate:'<div></div>',
          footerTemplate:'<div style="font:8px Arial;color:#5b6c73;margin:0 14mm;width:100%">W A R M T H　 U N I V E R S E　　 /　　 2 0 2 7 <span style="float:right"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'});
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>localStorage.setItem('warmth.docs.2027.v1','["prior"]'));
  await check('U01');await check('U09');await check('L22');
  await text('score','2 / 41');await text('priorScore','1 / 23');
  await id('query').fill('VTT');
  assert.equal(await page.locator('#sections article:visible').count(),1);
  await click('#L01 [href="#U08"]');
  assert.equal(await id('query').inputValue(),'');
  await id('view').selectOption('ok');
  assert.equal(await page.locator('#sections article:visible').count(),2);
  await click('#resetFilter');
  const peer=await context.newPage();
  await peer.goto(url);
  await peer.waitForFunction(()=>document.getElementById('fU01').checked);
  await Promise.all([peer.check('#fU21'),check('U41')]);
  await text('score','4 / 41');
  await peer.waitForFunction(()=>document.getElementById('fU41').checked);
  await click('#clear');
  await peer.check('#fU25');
  await click('#overwrite');
  await text('toast','已在其他分頁更新');
  await text('score','5 / 41');
  assert.equal(await id('fU25').isChecked(),true);
  await peer.close();
  for(const code of [503,200]){
    outage=code;
    await page.goto(url);
    await waitForShell();
    await text('score','5 / 41');
  }
  outage=0;
  // Playwright WebKit's offline emulation can also stop the service worker.
  // Refuse every server connection to the page instead on that engine.
  if(browser.browserType().name()==='webkit')outage=-1;
  else await context.setOffline(true);
  await page.goto(url);
  await waitForShell();
  await text('score','5 / 41');
  await check('L07');
  await text('priorScore','2 / 23');
  console.log('✓ 41 項與原 23 項分開儲存，雙分頁衝突保護，降級、截斷與離線重開保留進度');
  if(browser.browserType().name()==='chromium'){
    const json=await download('#export'),data=JSON.parse(await readFile(json,'utf8'));
    assert.deepEqual(data.checked,['U01','U09','U21','U25','U41','L07','L22']);
    const md=await readFile(await download('#md'),'utf8');
    assert.equal((md.match(/^- \[[ x]\]/gm)||[]).length,64);
    assert.equal((md.match(/^- \[x\]/gm)||[]).length,7);
    const html=await download('#portable'),f=await readFile(html,'utf8');
    assert.ok(!f.includes('["prior"]'));
    // Load exactly the downloaded bytes on loopback in a new, empty
    // profile. Managed browsers may disable all file: navigations.
    copy=f;
    const too=await browser.newPage();
    await too.goto(base+'/portable.html');
    assert.equal(await too.locator('#score').textContent(),'5 / 41');
    await too.uncheck('#fU21');
    await too.reload();
    assert.equal(await too.locator('#score').textContent(),'4 / 41');
    await too.close();copy='';
    await click('#clear');await click('#overwrite');await text('score','0 / 41');
    await id('incoming').setInputFiles(json);
    await text('detail','新版 5 / 41');
    await click('#cancel');await text('score','0 / 41');
    await check('U38');
    await id('incoming').setInputFiles(json);
    await click('#merge');await text('score','6 / 41');
    await click('#undo');await text('score','1 / 41');
    await id('incoming').setInputFiles(json);
    await click('#overwrite');await text('score','5 / 41');
    assert.equal(await id('fU38').isChecked(),false);
    console.log('✓ 匯出 JSON、Markdown 與可另存進度的單檔網頁，取消、合併、完整套用及復原');
  }
  await click('#paste');
  const packet={format:'warmth.universe.progress',version:1,checked:['U06']};
  for(const invalid of ['null','{', ' '.repeat(34000), ...[{...packet,version:2},{...packet,checked:['U06','U06']},
    {...packet,checked:['U42']},{...packet,checked:['L00']},{...packet,checked:[1]},{...packet,checked:['<script>']}].map(x=>JSON.stringify(x))]){
    await id('buffer').fill(invalid);
    await click('#read');await text('advice','原有進度已保留');
    await text('score','5 / 41');
  }
  await id('buffer').fill(JSON.stringify(packet));
  await click('#read');
  await page.locator('#confirm[open]').waitFor();
  await text('detail','合併會新增 1 個勾選');
  await click('#merge');
  await page.locator('#confirm[open]').waitFor({state:'detached'});
  await text('score','6 / 41');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:null,configurable:true}));
  for(const [key,n] of [['U',41],['L',23]]){
    await click('[data-copy="'+key+'"]');
    assert.equal(((await id('buffer').inputValue()).match(/^- \[[ x]\]/gm)||[]).length,n);
    await click('#close');
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.docs.2027.v1')),'["prior"]');
  await page.evaluate(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}));
  await check('U33');await text('saved','請先匯出');
  await text('score','7 / 41');
  await click('[data-copy="json"]');
  assert.ok(JSON.parse(await id('buffer').inputValue()).checked.includes('U33'));
  await click('#close');
  assert.deepEqual(faults,[]);assert.deepEqual(requests,[]);
  console.log('✓ 拒絕錯檔與未知編號，儲存與剪貼簿受限時仍可帶走進度，原 12 項未變更。',browser.version());
}finally{
  await browser.close();srv.close();
  await rm(root,{recursive:true,force:true});
}

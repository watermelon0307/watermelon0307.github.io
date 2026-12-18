// The public entry works signed out. Stress real renderers separately with
// oversized fields. All submissions and installs run in editions.e2e.mjs.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser({width:320,height:707},[],{mobileTouch:true});
const api=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET')api.push(new URL(r.url()).pathname);});
const act=(key,id)=>page.locator('[data-act="'+key+'"]'+(id?'[data-id="'+id+'"]':'')).first();
async function layout(context){
  const result=await page.evaluate(()=>[...document.querySelectorAll('#table,#stage,#view,.shell,.panel,dialog[open],.sheetTop,#sheetBody,.front,.foot,.row,.find,#notice,.ack')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2)
    .map(el=>[el.id||el.className,el.scrollWidth,el.clientWidth]));
  assert.deepEqual(result,[],context+' overflow '+JSON.stringify(result));
}
let checks=0;
try{
  await page.goto(base+'/os/Modules.html');
  await act('connect').waitFor();
  await act('connect').tap();
  await page.locator('#notice').waitFor();
  assert.match(await page.locator('#notice').textContent(),/請先.*登入/);
  await act('tab','local').tap();
  assert.equal(await page.locator('[data-local]').count(),0);
  await page.evaluate(()=>localStorage.setItem('warmth.trpg.mods','[{'));
  await act('tab','local').tap();
  await page.locator('#view .error').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.trpg.mods')),'[{');
  await page.evaluate(()=>localStorage.removeItem('warmth.trpg.mods'));
  for(const lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    for(const width of [320,390,768,1365]){
      await page.setViewportSize({width,height:width>500?917:740});
      await page.evaluate(lang=>WarmthI18n.setLang(lang),lang);
      await page.reload();
      await act('connect').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      await layout(lang+' '+width+' intro');
      if(process.env.EDITION_SHOTS && ((width===320 && lang==='en')||(width===1365 && lang==='zh-Hant'))){
        await page.screenshot({path:join(process.env.EDITION_SHOTS,'layout-'+lang+width+'.png'),scale:'css'});
      }
      await page.evaluate(async()=>{
        const ui=await import('./modules/views.mjs');
        const {h,set}=await import('./table/ui.mjs');
        const row={title:'Q'.repeat(46),summary:'<a href="/unexpected">test</a>'+'z'.repeat(200),id:'17',status:'approved',available:true,
          players:[2,4],minutes:[25,45],likes:612,downloads:32,credit:'w'.repeat(60),author:'123456789abc',license:'x'.repeat(240),
          revision:54,sha:'7'.repeat(64),rights:'licensed',warnings:['r'.repeat(70)],translator:'p'.repeat(47),tags:['x'.repeat(24)]};
        set(document.getElementById('head'),ui.header('mine',true));
        set(document.getElementById('view'),h`${ui.lookup('test')}${ui.listing([row,{...row,id:'18'}],null,'test')}`);
        window.openTestDialog=()=>{
          const sheet=document.getElementById('sheet');
          set(sheet,h`<div class="sheetTop line"><h2>${row.title}</h2></div><div id="sheetBody">${ui.detail(row,false)}</div>`);
          sheet.showModal();
        };
      });
      await layout(lang+' '+width+' items');
      assert.equal(await page.locator('a[href="/unexpected"]').count(),0);
      await page.evaluate(()=>window.openTestDialog());
      await layout(lang+' '+width+' review');
      await page.keyboard.press('Escape');
      await page.locator('dialog').waitFor({state:'hidden'});
      checks+=3;
    }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(api,[]);
  console.log('No calls before sign-in. Broken shelf preserved, escaped metadata, '+checks+' responsive layout checks in five languages.');
} finally{await browser.close();srv.close();}

// A translated app with its own back button must not get a second shell
// button on top of it. This checks the real OS frame stack and native taps.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1';
await withAngel(async page=>{
  const ready=(name,depth)=>page.waitForFunction(([k,n])=>{
    const top=document.querySelector('.wos-win.top.ready');
    return WarmthOS.depth===n&&top?.dataset.page===k&&!!top.querySelector('iframe')?.contentWindow?.WOS&&
      !document.querySelector('.wos-moving,.wos-slash');
  },[name,depth]);
  for(const lang of ['zh-Hant','ja','ko','en','zh-Hans']){
    await page.evaluate(l=>localStorage.setItem('warmth.lang',l),lang);
    for(const name of ['Stage','Files','Modules','Universe']){
      await page.evaluate(k=>WarmthOS.nav(k+'.html',{}),name);
      await ready(name,1);
      const f=page.frameLocator('.wos-win.top iframe').first();
      const b=f.locator(name==='Modules'?'button[data-act=back]':'#back').first();
      await b.waitFor();
      await b.evaluate((el,l)=>el.ownerDocument.defaultView.WarmthI18n.setLang(l),lang);
      await page.waitForFunction(lang=>{
        const w=document.querySelector('.wos-win.top iframe')?.contentWindow;
        return w?.WarmthI18n?.lang()===lang&&w?.WOS?.hasBack()&&!w.document.querySelector('[aria-busy=true]');
      },lang);
      assert.equal(await page.locator('.wos-win.top .wos-crumb:visible').count(),0,name+' · '+lang);
      const box=await b.boundingBox();
      assert(box&&box.width>=35&&box.height>=35,name+' · '+lang+' · usable header');
      if(wk)await b.tap();else await b.click();
      await ready('Home',0);
    }
    console.log(lang,'· Stage, Files, Modules and Universe opened and returned to Home once each.');
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
},{width:390,height:844});

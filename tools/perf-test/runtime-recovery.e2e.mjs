// A missing DC renderer must not leave a blank, cacheable screen.
// Disposable local profile only. Never contact external services.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
let errors=0,missing='os/lib/dc-runtime.js';
const outside=[];
const attempts=[];
await withAngel(async page=>{
  page.on('request',r=>{
    if(new URL(r.url()).hostname==='cdn.jsdelivr.net')outside.push(new URL(r.url()).pathname);
  });
  const start=await page.evaluate(()=>performance.timeOrigin);
  const top=async key=>{
    const el=page.locator('.wos-win.top.ready iframe[src*="'+key+'.dc.html"]');
    await el.waitFor();
    return (await el.elementHandle()).contentFrame();
  };
  async function open(name){
    await page.evaluate(n=>WarmthOS.nav(n+'.dc.html'),name);
    return top(name);
  }
  const home=await top('Home');
  const boot=await home.evaluate(()=>performance.timeOrigin);
  errors=5;
  const main=await open('Main');
  console.log('Main after download failure',JSON.stringify(await main.evaluate(()=>({
    live:WOS.live,canvas:!!WOS.root(),marked:!!document.documentElement.dataset.wosRetry,
    alert:!!document.querySelector('section[role=alert]')
  }))),attempts);
  const alert=frame=>frame.getByRole('alert').filter({hasText:'畫面的檔案尚未載入'});
  await alert(main).waitFor({timeout:5500});
  assert.equal(await main.locator('#dc-root').count(),0);
  assert.equal(attempts.length,2);
  await alert(main).getByRole('button',{name:'返回'}).click();
  await top('Home');
  errors=1;
  const reopened=await open('Main');
  await reopened.waitForFunction(()=>typeof WOS.instance()?.__openConv==='function');
  assert.equal(await reopened.locator('[data-wos-retry]').count(),0);
  assert.equal(await reopened.locator('#dc-root').count(),1);
  assert.equal(attempts.length,4);
  await page.evaluate(()=>WarmthOS.home());
  await top('Home');
  errors=5;
  const settings=await open('Settings');
  await alert(settings).waitFor({timeout:5500});
  assert.equal(attempts.length,6);
  errors=0;
  await alert(settings).getByRole('button',{name:'重新載入'}).click();
  await settings.locator('#stpool').waitFor({state:'attached'});
  assert.equal(await settings.locator('[data-wos-retry]').count(),0);
  await page.evaluate(()=>WarmthOS.home());
  await top('Home');
  missing='os/lib/react-dom.production.min.js';
  errors=1;
  const lesson=await open('FirstChat');
  await lesson.waitForFunction(()=>document.querySelector('#draft')?.readOnly && !document.documentElement.dataset.wosRetry);
  assert.equal(await lesson.locator('#draft').inputValue(),'你好！');
  assert.equal(attempts.filter(url=>url.includes('react-dom.production.min.js')).length,2);
  assert.deepEqual(outside,[]);
  assert.equal(await page.evaluate(()=>performance.timeOrigin),start);
  assert.equal(await home.evaluate(()=>performance.timeOrigin),boot);
  console.log('PASS renderer reload, automatic recovery and back keep the desktop intact',attempts);
}, {width:390,height:844}, p=>p.setDefaultTimeout(28000),{
  mobileTouch:true,
  serve(req,res,path){
    if(path===missing && (errors||attempts.length)){
      attempts.push(req.url);
      if(errors>0){
        errors--;
        res.writeHead(503,{'cache-control':'no-store'}).end();
        return true;
      }
    }
  }
});

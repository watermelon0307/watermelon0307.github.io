// The Clock sheet must leave enough scrollable room for the test and delete
// controls above the OS swipe target. Exercise a real pointer in the shell.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const width=Number(process.env.ALARM_WIDTH||390),height=Number(process.env.ALARM_HEIGHT||844);
const {browser,context,page,base,srv}=await localBrowser({width,height},[],{mobileTouch:true,timezoneId:'Asia/Taipei'});
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.YWPhoneAgent?.clock,null,{timeout:45000});
  await page.evaluate(n=>{
    const {db}=YWVecMemApp,t=Date.now();
    for(let i=0;i<n;i++)db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',?,?)",'clock'+i,['沈硯','日光'][i]||'同行者'+i,t,t);
    WarmthOS.nav('Clock.dc.html');
  },Number(process.env.ALARM_CAST||2));
  await page.waitForFunction(()=>WarmthOS.current==='Clock');
  const frame=page.frameLocator('iframe[src*="Clock.dc.html"]');
  await frame.locator('[data-wk-capsule="clock-tabs"] button',{hasText:'鬧鐘'}).tap();
  await frame.locator('button.pbtn',{hasText:'新增鬧鐘'}).tap();
  const dialog=frame.getByRole('dialog',{name:'新增鬧鐘'});
  await dialog.getByRole('button',{name:'沈硯'}).tap();
  await dialog.getByLabel('標籤').fill('出門');
  await dialog.getByLabel('標籤').dispatchEvent('change');
  const test=dialog.getByRole('button',{name:'試響一次'});
  await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await test.waitFor();
  const box=await test.boundingBox(),bar=await page.locator('.wos-win.top .wos-homebar').boundingBox();
  const sheet=await dialog.boundingBox();
  console.log(JSON.stringify({width,height,box,bar,sheet}));
  assert.ok(sheet && sheet.y>=0 && sheet.y+sheet.height<=height+1,'both ends of the sheet are on screen');
  assert.ok(box && bar && box.y>0 && box.y+box.height<=bar.y+1,'the whole control clears the home bar');
  await test.tap();
  const ring=frame.getByRole('alertdialog',{name:'出門 · 試響'});
  await ring.getByRole('button',{name:'或點這裡停止'}).tap();
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.clock.alarms.v1')||'{}').list||[]);
  assert.deepEqual(await records(),[],'testing an alarm does not save it');
  // The default is the next wall-clock minute. If this run straddles
  // :00 it can legitimately ring just as we tap Edit. Choose a later hour.
  const hour=await dialog.locator('#whAH').evaluate(el=>{
    const next=(new Date().getHours()+2)%24;
    el.scrollTop=40*next;
    return next;
  });
  await page.waitForFunction(h=>document.querySelector('iframe[src*="Clock.dc.html"]')
    ?.contentWindow?.WOS?.instance()?.state.ed?.h===h,hour);
  await dialog.getByRole('button',{name:'儲存',exact:true}).tap();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual((await records()).map(a=>[a.label,a.h]),[['出門',hour]]);
  await frame.getByRole('button',{name:/^編輯 .*的鬧鐘/}).tap();
  const edit=frame.getByRole('dialog',{name:'編輯鬧鐘'});
  await edit.getByRole('button',{name:'儲存',exact:true}).waitFor();
  assert.equal(await edit.evaluate(el=>el.scrollTop),0);
  await edit.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const del=edit.getByRole('button',{name:'刪除鬧鐘'});
  const pos=await del.boundingBox();
  assert.ok(pos && pos.y>0 && pos.y+pos.height<=bar.y+1,'delete clears the home bar too');
  await del.tap();
  await edit.waitFor({state:'hidden'});
  assert.deepEqual(await records(),[]);
  assert.deepEqual(errors,[]);
} finally {
  await context.close();await browser.close();srv.close();
}

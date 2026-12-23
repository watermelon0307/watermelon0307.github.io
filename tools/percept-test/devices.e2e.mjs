// 感知頁「我的裝置」：假的耳機清單與假的藍牙，不碰真的硬體。
// PLAYWRIGHT_MODULE=… node tools/percept-test/devices.e2e.mjs   （SHOT=資料夾 會順便存截圖）
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const SHOT=process.env.SHOT||'';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{
  serve(req,res,path){
    if(path!=='devices-test.html')return;
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    res.end(`<!doctype html><meta name="viewport" content="width=device-width"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style>
      <script src="yw-idn.js"></script><script src="yw-percept.js"></script>
      <script src="yw-device.js"></script><script src="yw-percept-collect.js"></script><iframe src="os/Percept.html"></iframe>`);
    return true;
  }
});
const errors=[];
try {
  await context.addInitScript(()=>{
    if(top!==window)return;
    localStorage.setItem('__warmth_origin_owner_v1','root_fixture');
    localStorage.setItem('yowen_session',JSON.stringify({id:'gear_fixture'}));
    window.outs=[];
    const md=new EventTarget(); md.enumerateDevices=async()=>window.outs.map(l=>({kind:'audiooutput',label:l,deviceId:l}));
    Object.defineProperty(navigator,'mediaDevices',{value:md,configurable:true});
    window.plug=(...n)=>{window.outs=n;md.dispatchEvent(new Event('devicechange'));};
    window.asked=0;
    const gatt={connected:false,async connect(){this.connected=true;return {async getPrimaryService(){return {async getCharacteristic(){return {properties:{},async readValue(){return new DataView(Uint8Array.of(76).buffer);}};}};}};},disconnect(){this.connected=false;dev.cb();}};
    const dev=window.dev={id:'b1',name:'小圓音箱',gatt,addEventListener(_t,f){this.cb=f;}};
    Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{async requestDevice(o){
      if(!navigator.userActivation.isActive)throw Object.assign(new Error('gesture'),{name:'SecurityError'});
      window.asked++;window.askOpt=o;return dev;}}});
    window.YWPerceptChars=()=>[{id:'alpha',name:'角色 A'}];
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/devices-test.html');
  const f=page.frameLocator('iframe');
  await f.locator('#gear .empty').waitFor();
  const shot=async name=>{
    if(!SHOT)return;
    await f.locator('#toast').evaluate(async el=>{while(el.classList.contains('show'))await new Promise(r=>setTimeout(r,100));});
    for(const [w,h,tag] of [[390,844,'phone'],[820,1180,'ipad']])for(const scheme of ['light','dark']){
      await page.setViewportSize({width:w,height:h});await page.emulateMedia({colorScheme:scheme});
      await f.locator('html').evaluate((el,on)=>el.classList.toggle('wk-night',on),scheme==='dark');
      await f.locator('#gearSec').evaluate(el=>el.scrollIntoView({block:'start'}));
      await f.locator('#main').evaluate(el=>el.scrollBy(0,-90));
      await page.waitForTimeout(500);
      await page.screenshot({path:SHOT+'/'+name+'-'+tag+'-'+scheme+'.png'});
    }
    await page.setViewportSize({width:390,height:844});await page.emulateMedia({colorScheme:'light'});
  };
  // 沒打開也能先寫備註
  await f.locator('[data-gnew]').click();
  await f.locator('#gname').fill('車上音響');
  await f.locator('#gmemo').fill('連上就是我在開車，先別發語音');
  assert.equal(await f.locator('#gcnt').textContent(),'14／80');
  await page.evaluate(()=>YWPercept.configure({gapMin:20}));   // 背景更新不能把打到一半的字弄丟
  assert.equal(await f.locator('#gmemo').inputValue(),'連上就是我在開車，先別發語音');
  await f.locator('#gform [type=submit]').click();
  await f.locator('.gnote').waitFor();
  assert.match(await f.locator('#gear').innerText(),/還沒連過/);
  // 藍牙：感知沒開不開清單
  await f.locator('[data-gbt]').click();
  assert.equal(await page.evaluate(()=>asked),0);
  await f.locator('[data-gsrc]').click();
  await f.locator('#master').click();
  await page.waitForFunction(()=>YWPercept.enabled('headphones'));
  await page.waitForTimeout(50);
  await page.evaluate(()=>plug('車上音響','AirPods Pro (Bluetooth)'));
  await page.waitForFunction(()=>YWPercept.devices().filter(d=>d.on).length===2);
  assert.ok(await page.evaluate(()=>YWPercept.status().wakes.length===1 && /先別發語音/.test(YWPercept.take().note)),'有備註的裝置連上會叫醒');
  await f.locator('[data-gbt]').click();
  await page.waitForFunction(()=>YWPercept.devices().some(d=>d.name==='小圓音箱'&&d.battery===76));
  assert.deepEqual(await page.evaluate(()=>askOpt.optionalServices),['battery_service']);
  assert.match(await f.locator('#gear').innerText(),/電量 76%/);
  await shot('gear-list');
  await f.locator('[data-gdrop]').click();
  await page.waitForFunction(()=>!YWPercept.devices().find(d=>d.name==='小圓音箱').on);
  const row=f.locator('#gear .row',{hasText:'AirPods Pro'});
  await row.locator('[data-gedit]').click();
  await f.locator('#gmemo').fill('只有想靜一靜的時候才戴');
  await shot('gear-edit');
  await f.locator('#gtell').click();
  await f.locator('#gform [type=submit]').click();
  assert.ok(await page.evaluate(()=>!/AirPods/.test(YWPercept.note('alpha')) && /車上音響/.test(YWPercept.note('alpha'))));
  // 每個可以點的東西都夠大；窄手機不會橫向捲動
  await page.setViewportSize({width:320,height:640});
  const bad=await f.locator('#gear').evaluate(el=>[...el.querySelectorAll('button')].filter(b=>!b.matches('.lg-sw')&&b.offsetHeight<40).length+(document.scrollingElement.scrollWidth>innerWidth?100:0));
  assert.equal(bad,0);
  page.on('dialog',d=>d.accept());
  await f.locator('#gear .row',{hasText:'車上音響'}).locator('[data-gedit]').click();
  await f.locator('[data-gdel]').click();
  assert.equal(await page.evaluate(()=>YWPercept.devices().length),2);
  // 城市用內建的座標表比對：不連外（這個測試擋掉了所有外部網址）
  assert.deepEqual(await page.evaluate(async()=>[await YWPerceptCollect.cityNear({lat:30.3,lon:120.2}),await YWPerceptCollect.cityNear({lat:0,lon:-30})]),['杭州','']);
  assert.deepEqual(errors,[]);
  console.log('✓ 我的裝置：備註、連上叫醒、藍牙挑選與電量、斷開、不告訴 TA、刪除、320px 版面');
} finally { await browser.close(); srv.close(); }

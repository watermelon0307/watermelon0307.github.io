// 天氣瓶只有 3D：設定沒有 2D、舊的 2D 設定換成省電 3D、外觀小圖也是 3D；
// 沒載到會說並能重試、顯示卡被收走會自己重建、裝置沒有 WebGL 時天氣文字照常。不連外網。
//   node tools/perf-test/weather-bottle.e2e.mjs      WEATHER_SHOTS=<資料夾>：另存截圖
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS=process.env.WEATHER_SHOTS||'';
if(SHOTS)mkdirSync(SHOTS,{recursive:true});
const {browser,base,srv}=await localBrowser({width:390,height:844});
const W3=/\/vendor\/three\/three\.min\.js/;
async function open({cfg={},night=false,noGL=false,breakable=false,size={width:390,height:844}}={}) {
  const context=await browser.newContext({viewport:size,deviceScaleFactor:SHOTS?2:1,hasTouch:true,serviceWorkers:'block',locale:'zh-TW',timezoneId:'Asia/Taipei'});
  const page=await context.newPage(),errors=[],seen=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>seen.push(new URL(r.url()).pathname));
  const net={down:breakable};
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==base)return r.abort();
    return net.down&&(typeof breakable==='string'?u.pathname.endsWith(breakable):W3.test(u.pathname))?r.abort():r.continue();
  });
  await page.addInitScript(({cfg,night,noGL})=>{
    localStorage.setItem('warmth.bottle.v1',JSON.stringify({src:'real',refresh:30,city:{name:'測試市',lat:25,lon:121.5},...cfg}));
    localStorage.setItem('warmth.bottle.wx',JSON.stringify({'25.00,121.50':{at:Date.now()-20*60000,err:'offline',data:{cur:{code:1,temp:21,isDay:true,wind:2,precip:0},hourly:[],daily:[],off:0}}}));
    if(night)document.documentElement?.classList.add('wk-night');
    const get=HTMLCanvasElement.prototype.getContext;
    window.__gl=[];
    HTMLCanvasElement.prototype.getContext=function(k,...a){
      if(/^webgl/.test(k)){if(noGL)return null;const g=get.call(this,k,...a);if(g&&!__gl.includes(g))__gl.push(g);return g;}
      return get.call(this,k,...a);
    };
  },{cfg,night,noGL});
  await page.goto(base+'/os/Weather.html',{waitUntil:'domcontentloaded'});
  return {page,context,errors,seen,net};
}
const three=(p,ms=40000)=>p.waitForFunction(()=>window.__wx?.b1()?.stats().mode==='3d'&&__wx.b1().stats().frames>1,null,{timeout:ms});
// 畫布上有東西（中間那一塊有不透明的像素）
const inked=(p,sel)=>p.evaluate(sel=>[...document.querySelectorAll(sel)].map(c=>{
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=16)if(d[i]>20)n++;return n/(d.length/16);
}),sel);
const shot=(p,n)=>SHOTS&&p.screenshot({path:join(SHOTS,n+'.png')});

async function normal(){
  const {page,context,errors,seen}=await open({cfg:{quality:'2d'}});
  await three(page);
  const s=await page.evaluate(()=>({t:__wx.b1().stats().tier,old:!!window.WB2D,q:WBCore.cleanCfg({quality:'2d'}).quality,def:WBCore.cleanCfg({}).quality}));
  assert.deepEqual(s,{t:'eco',old:false,q:'eco',def:'auto'},'以前選 2D 的人換成省電 3D');
  assert.ok(!seen.some(p=>p.includes('wb-2d')));
  assert.ok((await inked(page,'#wx-b1 canvas'))[0]>.05,'大瓶子有畫出來');
  await page.waitForFunction(()=>[...document.querySelectorAll('#wx-shop canvas')].length>=6);
  await page.locator('#wx-shop').scrollIntoViewIfNeeded();
  for(let i=0;i<60&&(await inked(page,'#wx-shop canvas')).some(v=>v<.03);i++)await page.waitForTimeout(400);
  const small=await inked(page,'#wx-shop canvas');
  assert.ok(small.every(v=>v>.03),'每一款小圖都有 3D 瓶子 '+small);
  await shot(page,'shop-day');
  await page.evaluate(()=>scrollTo(0,0));
  await page.locator('[aria-label="設定"],#wx-set').first().click();
  const seg=page.locator('[data-seg="quality"] button');await seg.first().waitFor();
  assert.deepEqual(await seg.allTextContents(),['自動','高','省電']);
  assert.ok(!/2D/.test(await page.locator('.wx-setp').innerText()));
  await shot(page,'settings-day');
  assert.deepEqual(errors,[]);await context.close();
  console.log('✓ 只有 3D：舊設定、設定選項、六款小圖');
}
async function lost(){
  const {page,context,errors}=await open({cfg:{quality:'eco'}});
  await three(page);
  const preserved=await page.evaluate(()=>{
    const b=__wx.b1(),before=b.canvas.toDataURL();
    window.__old=__gl.length;
    __gl.at(-1).getExtension('WEBGL_lose_context').loseContext();
    // 在瀏覽器送出 webglcontextlost 之前，再畫一次並嘗試收藏。
    try{b.snapshot();return false;}catch(e){return e.message==='not ready' && b.canvas.toDataURL()===before;}
  });
  assert.equal(preserved,true,'失效當下不覆蓋最後一格，也不存空圖');
  await page.waitForFunction(()=>__wx.b1().stats().mode==='');
  assert.ok((await inked(page,'#wx-b1 canvas'))[0]>.05,'等待時留著最後一格');
  await page.waitForFunction(()=>__wx.b1().stats().mode==='3d'&&__gl.length>__old,null,{timeout:30000});
  assert.deepEqual(errors,[]);await context.close();
  console.log('✓ 顯示卡被收走：留住畫面，自己重建 3D');
}
async function broken(){
  const {page,context,net}=await open({breakable:true});
  const again=page.locator('#wx-b1 button.wb-note');await again.waitFor({timeout:20000});
  assert.match(await again.innerText(),/再試/);assert.ok((await again.boundingBox()).height>=44);
  await page.locator('#wx-keep').click();
  await page.getByText('瓶子還沒準備好').first().waitFor();
  await shot(page,'retry-day');
  net.down=false;await again.click();await three(page);
  assert.equal(await page.locator('.wb-note').count(),0);
  for(let i=0;i<60&&(await inked(page,'#wx-shop canvas')).some(v=>v<.03);i++)await page.waitForTimeout(400);
  assert.ok((await inked(page,'#wx-shop canvas')).every(v=>v>.03),'重試成功後小圖也補上');
  await context.close();
  console.log('✓ 沒載到：照實說、可以重試、不收藏空白圖');
}
async function parts(){
  const files=['/wb-3d.js','/wb-3d-glsl.js','/wb-3d-parts.js','/three.min.js'];
  for(const file of files){
    const {page,context,net,seen,errors}=await open({breakable:file,noGL:true});
    const again=page.locator('#wx-b1 button.wb-note');
    await again.waitFor({timeout:20000});
    const attempts=()=>seen.filter(u=>u.endsWith(file)).length;
    const before=attempts();
    assert.ok(before>=1,file);
    // 第一次再試也斷線，必須還能重試。縮圖不得各自重送。
    await again.click();
    await again.waitFor({timeout:20000});
    assert.equal(attempts(),before+1,file);
    net.down=false;
    await again.click();
    await page.waitForFunction(()=>!!window.WB3D && window.WB3D.none,null,{timeout:20000});
    assert.match(await page.locator('#wx-b1 .wb-note').innerText(),/開不了 3D/);
    assert.equal(attempts(),before+2,file);
    for(const other of files)if(other!==file)assert.equal(seen.filter(u=>u.endsWith(other)).length,1,other);
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('✓ 四個模組各斷兩次，只重載失敗的檔案');
}
async function none(){
  const {page,context,errors}=await open({noGL:true,night:true});
  const n=page.locator('#wx-b1 .wb-note');await n.waitFor({timeout:20000});
  assert.match(await n.innerText(),/開不了 3D/);
  assert.match(await page.locator('body').innerText(),/測試市/);
  await shot(page,'none-night');
  assert.deepEqual(errors,[]);await context.close();
  console.log('✓ 裝置沒有 WebGL：寫明，天氣文字照常');
}
async function pad(){
  if(!SHOTS)return;
  const {page,context}=await open({cfg:{quality:'high'},night:true,size:{width:834,height:1112}});
  await three(page);await page.waitForTimeout(5000);await shot(page,'ipad-night');await context.close();
}
try{
  const only=process.argv[2],all={normal,lost,broken,parts,none,pad};
  for(const [k,f] of Object.entries(all))if(!only||only===k)await f();
  console.log('天氣瓶 3D 全部通過');
}finally{await browser.close();srv.close?.();}
process.exit(0);

// Open the real WARMTH shortcut. Pause one resource at a time without
// adding a network delay to every browser request. All data is synthetic.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

function gate() {
  let release;
  const wait=new Promise(done=>{release=done});
  return {wait, release};
}
const entry=gate(), late=gate(), hits=[], attempts=[];
const together=gate(), splitAttempts=[];
let split=false;
async function serve(req,res){
  const path=new URL(req.url,'http://localhost').pathname;
  if (!path.startsWith('/chizu/'))return;
  hits.push(path);
  if(path==='/chizu/modules/notes/view.mjs')await entry.wait;
  if(path==='/chizu/modules/notes/page.mjs'){
    const log=split?splitAttempts:attempts;
    log.push(new URL(req.url,'http://localhost').search);
    if(log.length===1){
      if(split)await together.wait;
      res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('offline');
      return true;
    }
    if(!split)await late.wait;
  }
}
const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true,serve});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function init(page){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_quickmemo',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

try {
  await init(page);
  await enter();
  const wait=page.waitForRequest('**/chizu/modules/notes/view.mjs');
  await page.evaluate(()=>WarmthOS.nav('Chizu.html#/notes?view=memo'));
  await wait;
  await page.waitForFunction(()=>!!document.querySelector('.wos-win.top[data-page="Chizu"] iframe')
    ?.contentDocument?.querySelector('#ch-app iframe')?.contentWindow?.WOS?.open);
  const f=page.frames().find(frame=>frame.url().includes('/chizu/index.html'));
  const go=hash=>f.evaluate(hash=>WOS.open(hash),hash);
  const memo='#/notes?view=memo';
  const quick=f.getByRole('textbox',{name:'記一則備忘',exact:true});
  // The first window can be parked before the entry module finishes.
  await go('#/tasks');
  await f.locator('.p-tasks .ts-bar').first().waitFor();
  assert.ok(hits.includes('/chizu/modules/notes/view.mjs'));
  entry.release();
  await f.waitForFunction(()=>document.documentElement.hasAttribute('data-ready'));
  await go(memo);
  await quick.waitFor();
  assert.deepEqual(hits.filter(p=>/\/editor\/|\/notes\/(list|page)\.mjs/.test(p)),[]);
  // A restored pane keeps the same input and no second entry animation.
  // Only a real route change should re-arm the pane transition.
  await f.waitForFunction(()=>document.querySelector('.p-notes > .sh-view[data-arrived]'))
  await quick.fill('霧裡的書店')
  await quick.evaluate(el=>{
    window.savedMemo=el
    window.paneEvents=[]
    document.addEventListener('animationstart',e=>{
      if(e.target.matches('.sh-view'))paneEvents.push(e.animationName)
    })
  })
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(()=>WarmthOS.home())
  await page.waitForFunction(()=>document.querySelector('.wos-win.warm[data-page="Chizu"]'))
  await page.evaluate(()=>WarmthOS.nav('Chizu.html#/notes?view=memo'))
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Chizu"]') &&
    !document.querySelector('.wos-moving,.wos-slash'))
  assert.deepEqual(await quick.evaluate(el=>[el===savedMemo,el.value,
    getComputedStyle(el.closest('.sh-view')).opacity,paneEvents]),[true,'霧裡的書店','1',[]])
  await quick.fill('')
  await go('#/tasks')
  await f.waitForFunction(()=>document.querySelector('.p-tasks > .sh-view[data-arrived]'))
  assert.ok(await f.evaluate(()=>paneEvents.length>0))
  await go(memo)
  await quick.waitFor()
  console.log('✓ 重開時沿用原備忘錄與草稿，不重播進場，換頁時轉場照常')
  const note=await f.evaluate(async()=>{
    const {makeNote}=await import('/chizu/modules/notes/data.mjs');
    const n=makeNote({title:'測試筆記'});
    await __yuwenLocal.flush();
    return '#/notes/'+n.id;
  });
  await go(note);
  const retry=f.getByRole('button',{name:'再試一次',exact:true});
  await retry.waitFor();
  assert.deepEqual(attempts,['']);
  const requested=page.waitForRequest('**/chizu/modules/notes/page.mjs?retry=1');
  await retry.click();
  await requested;
  await go(memo);
  await quick.fill('等編輯器載入時的輸入');
  const finished=page.waitForEvent('requestfinished',request=>request.url().endsWith('/chizu/modules/notes/page.mjs?retry=1'));
  late.release();
  await finished;
  await f.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.equal(await quick.inputValue(),'等編輯器載入時的輸入');
  assert.equal(await f.locator('.nt-title').count(),0);
  await go(note);
  const title=f.locator('.nt-title').first();
  await title.waitFor();
  assert.equal(await title.inputValue(),'測試筆記');
  await title.fill('重試後仍可修改');
  await title.blur();
  await f.evaluate(async()=>{await __yuwenLocal.flush()});
  await go('#/notes');
  await f.locator('.nt-row').filter({hasText:'重試後仍可修改'}).first().waitFor();
  assert.deepEqual(attempts,['','?retry=1']);
  assert.deepEqual(errors,[]);
}finally{
  entry.release();
  late.release();
  await browser.close();
  srv.close();
}

// WebKit 有時會沿用上一個文件的失敗模組，連請求都不發，導致本來
// 要模擬的首次 503 落在重試上。另開乾淨的來源，確認兩欄都在等同一個請求。
async function splitCheck(){
  split=true;
  const {browser,page,srv,base}=await localBrowser({width:1200,height:800},[],{mobileTouch:true,serve});
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await init(page);
    await page.goto(base+'/chizu/index.html#/today',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-ready'));
    await page.evaluate(async()=>{
      const {makeNote}=await import('/chizu/modules/notes/data.mjs');
      const {go,openSplit}=await import('/chizu/core/router.mjs');
      const left=makeNote({title:'主畫面'}), right=makeNote({title:'另一側'});
      await __yuwenLocal.flush();
      openSplit('#/notes/'+right.id);
      go('#/notes/'+left.id);
    });
    await page.waitForFunction(()=>document.querySelectorAll('.p-notes [aria-label="正在載入筆記"]').length===2);
    together.release();
    const both=page.getByRole('button',{name:'再試一次',exact:true});
    await both.nth(1).waitFor();
    assert.deepEqual(splitAttempts,['']);
    await both.nth(0).click();
    await page.locator('.nt-title').nth(1).waitFor();
    assert.deepEqual(await page.locator('.nt-title').evaluateAll(nodes=>nodes.map(n=>n.value)),['主畫面','另一側']);
    const long=page.locator('.nt-title').first();
    const singleLine=await long.evaluate(el=>el.clientHeight);
    await long.fill('這是一段會換行的標題'.repeat(6));
    await page.waitForFunction(h=>{
      const t=document.querySelector('.nt-title');
      return t.clientHeight>h && t.scrollHeight<=t.clientHeight+1;
    },singleLine);
    await long.fill('短標題');
    await page.waitForFunction(h=>document.querySelector('.nt-title').clientHeight<=h+1,singleLine);
    assert.equal(await page.locator('.nt-title').nth(1).inputValue(),'另一側');
    assert.deepEqual(splitAttempts,['','?retry=1']);
    assert.deepEqual(errors,[]);
    console.log('✓ 備忘錄按需載入、慢網路切換工具、筆記重試、過期頁面保護、雙欄共用下載且分別編輯');
  }finally{
    together.release();
    await browser.close();
    srv.close();
  }
}
await splitCheck();

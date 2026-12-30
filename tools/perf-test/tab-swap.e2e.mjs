// A pending tab is outside the navigation stack until the handoff. Verify that
// its own bridge can settle it and no unrelated or cancelled frame can do so.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const probe=Number(process.env.TAB_PROBE || 0);
assert.ok(Number.isInteger(probe) && probe>=0 && probe<=100);
const root=new URL('../../',import.meta.url);
const shell=await readFile(new URL('warmth-os.js',root),'utf8');
const bridge=await readFile(new URL('os/bridge.js',root),'utf8');
const signal='screenReady(page, title, win) {';
assert.ok(shell.includes(signal));
const observed=shell.replace(signal,signal+`
  if (page==='Forum' && window.measured) {
    const el=[...document.querySelectorAll('.wos-win iframe')].find(el=>el.contentWindow===win);
    if (el) {
      const box=el.closest('.wos-win');
      measured.pending=box.classList.contains('pre');
      measured.notified=Math.round(performance.now()-measured.start);
      queueMicrotask(()=>{measured.accepted=box.classList.contains('ready');});
    }
  }`);
const gated=bridge+`
if (window.WOS?.page==='WorldBook') {
  const api=WOS.api;
  WOS.api=(path,...rest)=>path==='/api/world-studio' ? new Promise((resolve,reject)=>{
    window.settleWorld=ok=>ok?resolve(api(path,...rest)):reject(Error('fixture read failed'));
  }) : api(path,...rest);
}`;
const {browser,srv,base}=await localBrowser(undefined,[],{serve(_req,res,path,type) {
  const body=path==='warmth-os.js'?observed:path==='os/bridge.js'&&!probe?gated:null;
  if (body===null) return false;
  res.writeHead(200,{'content-type':type}).end(body);
  return true;
}});
const output={engine:browser.version(),samples:[],errors:[]};
async function run(width) {
  const context=await browser.newContext({viewport:{width,height:width<600?844:960},locale:'zh-TW',serviceWorkers:'block'});
  try {
    await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>output.errors.push(error.message));
    await page.addInitScript(()=>{
      if (window!==top) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for (const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'tab_test',login:'fixture',nick:'分頁測試'}));
    });
    const active=name=>page.waitForFunction(name=>{
      const [el,other]=document.querySelectorAll('.wos-win.top');
      return !other && el?.dataset.page===name && el.classList.contains('ready') && WarmthOS.depth===1 &&
        !document.querySelector('.wos-moving,.wos-slash');
    },name);
    const swap=url=>page.evaluate(url=>WarmthOS.nav(url,{mode:'tab'}),url);
    const frame=async name=>(await page.locator('.wos-win[data-page="'+name+'"] iframe').elementHandle()).contentFrame();
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
    await active('Settings');
    const me=await frame('Settings');
    // 「我的」不再有底部導覽，分頁列原地切換改用這條測試用的連結量
    await me.evaluate(()=>{const nav=document.createElement('div');nav.style.cssText='position:absolute;z-index:9;left:0;right:0;bottom:0;height:64px;display:flex';
      nav.innerHTML='<a href="Home.dc.html">1</a><a href="Moments.dc.html">2</a><a href="Forum.dc.html" style="flex:1">3</a><a href="Closet.dc.html">4</a>';document.querySelector('#stlayer').append(nav);});
    const anchor=me.locator('[href="Forum.dc.html"]');
    await anchor.evaluate(a=>a.addEventListener('click',event=>{
      if (!event.isTrusted) return;
      const s=top.measured={start:performance.timeOrigin-top.performance.timeOrigin+event.timeStamp};
      const observer=new MutationObserver(()=>{
        if (!top.document.querySelector('.wos-win.top.ready[data-page="Forum"]')) return;
        s.ready=Math.round(top.performance.now()-s.start);
        observer.disconnect();
      });
      observer.observe(top.document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    },{capture:true,once:true}));
    await anchor.click();
    await active('Forum');
    const sample=await page.evaluate(()=>{
      const {start,...row}=measured;
      window.measured=null;
      return {...row,settled:Math.round(performance.now()-start)};
    });
    output.samples.push({width,...sample});
    console.log(JSON.stringify(output.samples.at(-1)));
    assert.ok(Number.isInteger(sample.notified) && sample.notified>=0);
    assert.ok(Number.isInteger(sample.ready) && sample.ready>=sample.notified);
    if (probe) return;
    assert.equal(sample.pending,true);
    assert.equal(sample.accepted,true);
    const forum=await frame('Forum');
    await forum.locator('#athome button[aria-label="搜尋"]').click();
    await forum.waitForFunction(()=>document.activeElement?.id==='atq');
    // Both directions must preserve the actual documents when already warm.
    await swap('Settings.dc.html');await active('Settings');
    assert.equal(await frame('Settings'),me);
    await swap('Forum.dc.html');await active('Forum');
    assert.equal(await frame('Forum'),forum);
    // Keep an old, usable tab alive beyond the former 900 ms cutoff.
    // Use a real pointer on the source document to change our mind.
    let release,requests=0,started;
    const gate=new Promise(resolve=>{release=resolve;});
    const hit=new Promise(resolve=>{started=resolve;});
    await page.route('**/os/Album.html?slow',async route=>{
      ++requests;started();
      await gate;
      await route.fulfill({contentType:'text/html',body:'<p>Late document</p>'}).catch(()=>{});
    });
    await forum.evaluate(()=>{
      const b=document.createElement('button');
      b.id='cancel-swap';
      b.textContent='取消切換';
      b.style.cssText='position:fixed;z-index:2147483646;top:50%;left:40px;padding:12px';
      b.onclick=()=>{b.remove();top.WarmthOS.nav('Forum.dc.html',{mode:'tab'});};
      document.body.appendChild(b);
    });
    try {
      await swap('Album.html?slow');await hit;
      await swap('Album.html?slow');
      await page.waitForFunction(t=>performance.now()-t>1050,await page.evaluate(()=>performance.now()));
      assert.deepEqual(await page.evaluate(()=>[
        !!document.querySelector('.wos-tab-pending.top[data-page="Forum"]'),
        !!document.querySelector('.wos-win.pre[inert][data-page="Album"]')
      ]),[true,true]);
      await forum.locator('#cancel-swap').click();
      await active('Forum');
      assert.equal((await frame('Forum')),forum);
      assert.equal(await page.locator('.wos-tab-pending,.wos-win[data-page="Album"]').count(),0);
      assert.equal(requests,1);
    } finally {release();}
    await page.route('**/os/Album.html?empty',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await swap('Album.html?empty');
    await active('Forum');
    assert.equal((await frame('Forum')),forum);
    assert.equal(await page.locator('.wos-tab-pending,.wos-win[data-page="Album"]').count(),0);
    // Hold a real read, cancel this swap, then deliver a stale signal.
    await swap('WorldBook.html');
    const pending=await frame('WorldBook');
    await pending.waitForFunction(()=>!!window.settleWorld);
    const ignored=await page.evaluate(()=>{
      const doc=document.querySelector('.wos-win[data-page="WorldBook"]');
      window.oldTab=doc.querySelector('iframe').contentWindow;
      WarmthOS.screenReady('WorldBook','',window);
      return doc.classList.contains('pre') && !doc.classList.contains('ready');
    });
    assert.ok(ignored);
    await swap('Notes.dc.html');await active('Notes');
    assert.ok(pending.isDetached());
    await swap('WorldBook.html');
    const retry=await frame('WorldBook');
    await retry.waitForFunction(()=>!!window.settleWorld);
    assert.equal(await page.evaluate(()=>{
      WarmthOS.screenReady('WorldBook','',oldTab);window.oldTab=null;
      return !!document.querySelector('.wos-win.ready[data-page="WorldBook"]');
    }),false);
    await retry.evaluate(()=>settleWorld(false));
    await active('WorldBook');
    await retry.locator('main [role=alert]').waitFor();
    await retry.evaluate(()=>{window.settleWorld=null;});
    await retry.getByText('重新載入',{exact:true}).click();
    await retry.waitForFunction(()=>!!window.settleWorld);
    await retry.evaluate(()=>settleWorld(true));
    await retry.locator('.library [data-action="create"]').waitFor();
    // A page without a bridge must still be revealed by the shell fallback.
    await page.route('**/os/Album.html?fallback',route=>route.fulfill({
      contentType:'text/html',body:'<!doctype html><p id="fallback">No bridge</p>'}));
    await swap('Album.html?fallback');await active('Album');
    assert.equal(await (await frame('Album')).locator('#fallback').textContent(),'No bridge');
    console.log(width,'px, tab click, reuse, cancellation, stale notification, retry and fallback passed');
  } finally { await context.close(); }
}
try {
  for (let i=0;i<(probe||2);i++) await run(i%2?390:1440);
  assert.deepEqual(output.errors,[]);
  if (process.env.TAB_OUT) await writeFile(process.env.TAB_OUT,JSON.stringify(output,null,2)+'\n');
} finally {await browser.close();srv.close();}

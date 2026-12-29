// Real anonymous entry on loopback. Never start a media or model request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const root=readFileSync('index.html'),intro=readFileSync('intro/index.html');
// Static modulepreload can start before the inline guest check runs.
// Real network speculation is measured separately with RECORE_GUEST.
assert.doesNotMatch(root.toString(),/<link\b[^>]*rel="modulepreload"[^>]*index\.app\.js/i);
const requests=[],media=[],errors=[];
const {browser,base,page,srv}=await localBrowser(undefined,[],{
  mobileTouch:true,serve(req,res,path){
    requests.push(req.url);
    if(req.method!=='GET'||/\.(?:mp3|m4a|wav|aac|ogg)$/.test(path)){
      media.push(path);res.writeHead(403).end();return true;
    }
    if(path==='intro'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end(intro);return true;
    }
    return false;
  }
});
await page.route(base+'/',route=>{
  requests.push('/');
  return route.fulfill({contentType:'text/html; charset=utf-8',body:root});
});
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  if(location.pathname==='/probe')return;
  if(location.pathname==='/index.html')window.requestAnimationFrame=()=>0;
  localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'abyss',intro:'full',quality:'low',sound:false}));
  localStorage.setItem('warmth.intro.v3','1');
  // The returning signed-out visitor takes the sign-in path. Fresh launches enter the guide.
  localStorage.setItem('warmth.intro.v2','1');
  localStorage.setItem('warmth.intro.seen','1');
  localStorage.setItem('warmth.lang','zh-Hant');
  Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return /webgl/i.test(kind)?null:get.call(this,kind,...args);
  };
});
try{
  // Hold the first redirect. During the pending navigation Playwright
  // locators target the new document, so measure the link in its own page.
  await page.addInitScript(()=>{
    if(location.pathname!=='/')return;
    const observer=new MutationObserver(()=>{
      const a=document.querySelector('a');
      if(!a)return;
      observer.disconnect();
      requestAnimationFrame(()=>{
        const {width,height}=a.getBoundingClientRect();
        console.log('entry-link '+JSON.stringify([a.getAttribute('href'),a.innerText,width,height]));
      });
    });
    observer.observe(document,{childList:true,subtree:true});
  });
  let finish;
  const waiting=new Promise(resolve=>{finish=resolve});
  await page.route(base+'/intro/**',async route=>{
    await waiting;
    await route.fallback();
  },{times:1});
  try{
    const [message]=await Promise.all([
      page.waitForEvent('console',m=>m.text().startsWith('entry-link ')),
      page.goto(base+'/',{waitUntil:'commit'})
    ]);
    const [href,label,width,height]=JSON.parse(message.text().slice('entry-link '.length));
    assert.equal(href,'/intro/?next=%2F');
    assert.equal(label,'WARMTH · 開啟登入頁');
    assert.ok(width>=44&&height>=44);
    assert.ok(!requests.some(p=>p.startsWith('/yw-sqlite.wasm')),'guest should not start SQLite');
  }finally{finish();}
  await page.waitForURL(u=>u.pathname==='/intro/');
  await page.waitForFunction(()=>window.__ready);
  for(const suffix of ['/','/index.html','/#/']){
    requests.length=0;
    const target=base+suffix;
    await page.goto(target,{waitUntil:'domcontentloaded'});
    await page.waitForURL(u=>u.pathname==='/intro/');
    await page.waitForFunction(()=>window.__ready);
    assert.equal(new URL(page.url()).searchParams.get('next'),'/');
    const state=await page.evaluate(()=>document.querySelector('#app').dataset.state);
    assert.equal(state,'gate');
    assert.equal(requests.filter(p=>p.startsWith('/intro/?')).length,1);
    assert.equal(requests.filter(p=>p==='/yw-idn.js').length,1,'standalone storage script only in intro');
  }
  await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  await page.evaluate(()=>window.WarmthIntro.skip());
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='auth');
  await page.locator('#emailInput').waitFor({state:'visible'});

  // Run the real document up to the gate, excluding subsequent desktop
  // modules, so the test can cover account hand-off without any auth API.
  const entry=root.indexOf('location.replace(gate)');
  assert.ok(entry>0);
  const end=root.indexOf('</script>',entry);
  assert.ok(end>0);
  const prelude=root.subarray(0,end+9).toString()+'<body id="past-gate">';
  await page.route(base+'/probe**',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:prelude}));
  async function check(path,stored,expected,boot=false){
    await page.evaluate(data=>{
      sessionStorage.removeItem('yw_boot');
      sessionStorage.removeItem('warmth.intro.session');
      if(data) localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(data));
      else localStorage.removeItem('yowen_supabase_auth_v1');
    },stored);
    await page.goto(base+path);
    assert.equal(page.url(),base+expected);
    await page.locator('#past-gate').waitFor({state:'attached'});
    assert.equal(await page.evaluate(()=>!!window.YWIdn?.isCurrent()),true);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('yw_boot')==='1'),boot);
  }
  await check('/probe?open=chat',null,'/probe?open=chat');
  await check('/probe#notes',null,'/probe#notes');
  await check('/probe?from=intro#diary',null,'/probe#diary',true);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.intro.session')),'1');
  const local={user:{id:'test-entry'},refresh_token:'only-on-loopback'};
  await check('/probe',local,'/probe',true);
  await check('/probe',{currentSession:local},'/probe',true);
  assert.equal(await page.evaluate(()=>window.YWIdn.account),local.user.id);
  await check('/probe?frame',null,'/probe?frame');
  await page.evaluate(()=>{
    const f=document.createElement('iframe');
    f.src='/probe';
    document.body.appendChild(f);
  });
  await page.frameLocator('iframe').locator('#past-gate').waitFor({state:'attached'});
  assert.equal(await page.frames()[1].evaluate(()=>window.YOWEN_GATE_URL),undefined);
  await page.addInitScript(()=>{
    if(location.pathname==='/probe')Object.defineProperty(window,'localStorage',{
      configurable:true,get(){throw new DOMException('Unavailable','SecurityError');}
    });
  });
  await page.goto(base+'/probe');
  await page.locator('#past-gate').waitFor({state:'attached'});
  assert.equal(page.url(),base+'/probe');
  console.log('✓ anonymous, direct links, session hand-off, subframes and unavailable storage');
  assert.deepEqual(errors,[]);
  assert.deepEqual(media,[]);
}finally{
  await browser.close();
  srv.close();
}

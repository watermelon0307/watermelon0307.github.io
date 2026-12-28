// Page-specific adapters run in the real shell. Disallow external services.
// Also exercise a cached document, an interrupted script and a duplicate tag.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';

const cases = {Main:'chat', Settings:'settings', Clock:'clock', Letters:'letters', Moments:'moments', Music:'music'};
const files = new Map();
for (const name of ['adapters', ...Object.values(cases).map(k=>'adapt/'+k)]) {
  const code=await readFile(new URL('../../os/'+name+'.js',import.meta.url),'utf8');
  files.set(name,code);
}
const common = files.get('adapters');
assert.ok(gzipSync(common).length < 30*1024,'shared script grew beyond the home budget');
const counts = {};
for (const [page,name] of Object.entries(cases)) {
  assert.ok(!common.includes("W.adapt('"+page+"'"),'unexpected eager adapter for '+page);
  const registrations=[...files.get('adapt/'+name).matchAll(/\bW\.adapt\('(\w+)'/g)].map(m=>m[1]);
  assert.deepEqual([...new Set(registrations)],[page]);
  counts[page]=registrations.length;
}
const seen=[], errors=[];
let simulateOffline=false, missingCommon=false;
const {srv,base,browser,page}=await localBrowser(undefined,[],{
  mobileTouch:true,
  async serve(req,res,path,type) {
    if (missingCommon && path==='os/adapters.js') {
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return true;
    }
    if (path.startsWith('os/adapt/')) {
      seen.push(path);
      if (simulateOffline || (path.endsWith('/letters.js') && !seen.slice(0,-1).includes(path))) {
        res.writeHead(503,{'Cache-Control':'no-store'}).end();
        return true;
      }
    }
    if(path==='os/Clock.dc.html') {
      const html=await readFile(new URL('../../'+path,import.meta.url),'utf8');
      res.writeHead(200,{'Content-Type':type}).end(html.replace('<script src="adapt/clock.js"></script>',''));
      return true;
    }
  }
});
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.text().includes('[WOS] adapter failed'))errors.push(m.text())});
  await page.addInitScript(()=>{
    if (window===top) {
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for (const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.ost','{"on":false}');
      localStorage.setItem('yowen_session',JSON.stringify({id:'modules_local',login:'tester',nick:'測試'}));
      sessionStorage.setItem('warmth.intro.session','1');
      return;
    }
    // Count registrations and their execution without replacing any adapters.
    let target;
    window.registrations={};
    window.activations={};
    Object.defineProperty(window,'WOS',{
      configurable:true,
      get(){return target},
      set(value) {
        target=value;
        if (!value?.adapt) return;
        const adapt=value.adapt;
        value.adapt=function (key,fn) {
          const script=document.currentScript?.getAttribute('src')||'';
          if (!script.startsWith('adapt/')) return adapt.apply(this,arguments);
          registrations[key]=(registrations[key]||0)+1;
          return adapt.call(this,key,function(){
            activations[key]=(activations[key]||0)+1;
            return fn.apply(this,arguments);
          });
        };
      }
    });
  });
  await page.goto(base+'/index.html?from=intro');
  const top=async key=>{
    const fr=page.locator('.wos-win.top.ready iframe[src*="'+key+'.dc.html"]');
    await fr.waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
    return (await fr.elementHandle()).contentFrame();
  };
  await top('Home');
  assert.deepEqual(seen,[],'Home must not fetch any page-specific adapters');
  for (const [key,name] of Object.entries(cases)) {
    const start=seen.length;
    await page.evaluate(k=>WarmthOS.nav(k+'.dc.html'),key);
    const fr=await top(key);
    const expected='os/adapt/'+name+'.js';
    await fr.waitForFunction(k=>WOS.live && WOS.instance() && window.activations[k],key,{timeout:6500});
    assert.deepEqual(seen.slice(start),key==='Letters'?[expected,expected]:[expected]);
    if (key==='Main') await fr.waitForFunction(()=>typeof WOS.instance().__openConv==='function');
    if (key==='Clock') await fr.locator('#wos-clock-type').waitFor({state:'attached'});
    if (key==='Settings') await fr.locator('#stpool').waitFor({state:'attached'});
    if (key==='Letters') await fr.waitForFunction(()=>window.WarmthLetters);
    const check = async()=>assert.deepEqual(await fr.evaluate(()=>({
      registered:registrations,active:activations,usable:!WOS.root()?.inert
    })),{registered:{[key]:counts[key]},active:{[key]:counts[key]},usable:true},key);
    await check();
    const source=await fr.evaluate(()=>[...document.scripts].filter(s=>s.src.includes('/adapt/')).at(-1).src);
    assert.equal(new URL(source).pathname,'/'+expected);
    await fr.addScriptTag({url:source});
    await check();
    assert.deepEqual(errors,[]);
    console.log('✓', key, counts[key], 'initializers once, no unrelated modules');
    await page.evaluate(()=>WarmthOS.home());
    await top('Home');
  }
  // When the public asset is persistently missing, don't show a demo
  // conversation behind the failure. No retry loop, and Back remains usable.
  // Use a fresh local foreground document. The fixture has no cloud
  // account, so reloading the canonical URL would request the login site.
  await page.goto(base+'/index.html?from=intro');
  await top('Home');
  const n=seen.length;
  simulateOffline=true;
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const blocked=await top('Main');
  const error=blocked.getByRole('alert').filter({hasText:'畫面的檔案尚未載入'});
  await error.waitFor({state:'visible'});
  assert.equal(await blocked.evaluate(()=>!!WOS.instance().__openConv),false);
  assert.equal(await blocked.evaluate(()=>!!WOS.root()?.closest('[inert]')),true);
  assert.deepEqual(seen.slice(n),['os/adapt/chat.js','os/adapt/chat.js']);
  await error.getByRole('button',{name:'返回'}).click();
  await top('Home');
  simulateOffline=false;
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const again=await top('Main');
  await again.waitForFunction(()=>typeof WOS.instance()?.__openConv==='function',null,{timeout:6000});
  // Losing the shared file must provide the same escape route even when
  // the page script is present. Test explicit retry without a shell reload.
  await page.evaluate(()=>WarmthOS.home());
  await top('Home');
  missingCommon=true;
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  const broken=await top('Settings');
  const alert=broken.getByRole('alert').filter({hasText:'畫面的檔案尚未載入'});
  await alert.waitFor({state:'visible',timeout:6000});
  assert.equal(await broken.evaluate(()=>!!WOS.root()?.closest('[inert]')),true);
  missingCommon=false;
  const started=await page.evaluate(()=>performance.timeOrigin);
  await alert.getByRole('button',{name:'重新載入'}).click();
  await broken.locator('#stpool').waitFor({state:'attached',timeout:6000});
  assert.equal(await page.evaluate(()=>performance.timeOrigin),started);
  assert.equal(await broken.locator('[data-wos-retry]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS', browser.version(), 'home shared gzip bytes',gzipSync(common).length);
} finally {
  await browser.close();srv.close();
}

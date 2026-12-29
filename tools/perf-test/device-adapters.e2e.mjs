// Run the real entry script tags in a private fixture. Simulate only the
// platform boundary. Do not request device permissions or use any real data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const entry=await readFile('index.html','utf8');
const scripts=entry.match(/<script [^>]*src="\.\/yw-device(?:-\w+)?\.js[^"]*"[^>]*><\/script>/g).join('\n');
const {page,context,base,browser,srv}=await localBrowser();
const errors=[],loads=[];
const mark=p=>p.on('pageerror',e=>errors.push(e.message));
mark(page);
try {
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(/\/yw-device(?:-\w+)?\.js$/.test(path))loads.push(path);
  });
  page.setDefaultTimeout(40000);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:1,list:[]}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_load',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  console.log('Web device assets',loads);
  assert.equal(loads.filter(p=>/-(?:ios|android)\./.test(p)).length,0);
  assert.equal(loads.length,3);
  assert.deepEqual(await page.evaluate(()=>YWDevice.adapters.sort()),['iphone','web']);
  for(const mode of ['ios','android','retry','revoke','switch','unavailable']){
    const tab=await context.newPage(), ios=mode==='ios';
    mark(tab);
    const paths=[];
    let proceed;
    const hold=new Promise(r=>proceed=r);
    try{
      await tab.route(base+'/platform.html',route=>route.fulfill({contentType:'text/html',body:
        '<!doctype html><html><head><meta charset="utf-8">'+scripts+'</head><body></body></html>'}));
      await tab.addInitScript(os=>{
        window.YWIdn={scope:'initial',isCurrent:()=>true};
        window.probes={usage:0, permission:0};
        window.Capacitor={
          isNativePlatform:()=>true,getPlatform:()=>os,Plugins:{WarmthDevice:{
            capabilities:async()=>({ok:true,caps:{install:{level:'yes'}}}),
            usageToday:async()=>{probes.usage++;return {ok:true,items:[]}},
            permissionRequest:async()=>{probes.permission++;return {ok:true}}
          }}
        };
      },ios?'ios':'android');
      await tab.route(/\/yw-device-(android|ios)\.js(?:\?.*)?$/,async route=>{
        paths.push(new URL(route.request().url()).pathname);
        await hold;
        if(mode==='unavailable'||mode==='retry'&&paths.length===1) return route.abort();
        return route.continue();
      });
      await tab.goto(base+'/platform.html',{waitUntil:'domcontentloaded'});
      const provisional=await tab.evaluate(async mode=>{
        const d=YWDevice;
        window.caps=d.capabilities();
        d.privacy.set('usage',true);
        if(mode!=='ios')window.read=d.usage.today();
        if(mode==='revoke'){d.privacy.set('usage',false);d.privacy.set('usage',true)}
        if(mode==='switch')YWIdn.scope='different';
        return (await d.permission.request('push')).code;
      },mode);
      assert.equal(provisional,'starting');
      proceed();
      const state=await tab.evaluate(async()=>{
        const caps=await window.caps, read=await window.read;
        return {adapters:YWDevice.adapters,by:caps.install.by,read:read?.code || read?.ok,probes};
      });
      const os=ios?'ios':'android';
      const skipped=mode==='revoke'||mode==='switch';
      assert.deepEqual(paths,Array(['retry','unavailable'].includes(mode)?2:1).fill('/yw-device-'+os+'.js'));
      assert.equal(state.adapters.includes('iphone'),true);
      assert.equal(state.adapters.includes(os),mode!=='unavailable');
      if(mode!=='unavailable')assert.equal(state.by,os);
      if(skipped)assert.equal(state.read,'off');
      assert.equal(state.probes.permission,0);
      assert.equal(state.probes.usage,+(mode==='android'||mode==='retry'));
      console.log('PASS',mode,paths.length,state.adapters);
    }finally{proceed();await tab.close()}
  }
  // A previous document may still have both static tags. It must never
  // fetch a second copy while HTTP and worker caches are rolling forward.
  const legacy=await context.newPage();
  mark(legacy);
  const received=[];
  legacy.on('request',r=>{
    const p=new URL(r.url()).pathname;
    if(/yw-device-(android|ios)\.js$/.test(p))received.push(p);
  });
  try {
    const tags=scripts.replace(' data-native-adapter','')+
      '<script defer src="/yw-device-android.js"></script><script defer src="/yw-device-ios.js"></script>';
    await legacy.route(base+'/legacy.html',r=>r.fulfill({contentType:'text/html',body:tags}));
    await legacy.addInitScript(()=>{ window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'} });
    await legacy.goto(base+'/legacy.html');
    assert.ok(await legacy.evaluate(()=>YWDevice.adapters.includes('android')));
    assert.deepEqual(received.sort(),['/yw-device-android.js','/yw-device-ios.js']);
  }finally{await legacy.close()}
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close()}

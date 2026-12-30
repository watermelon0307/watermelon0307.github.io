// Hold a chat asset in the real shell. Check the bridge signal, dependency
// order, and actual tab interaction in both the themed and base inboxes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,base,srv}=await localBrowser();
const friends=['link-api.js','friends.js'];
const assets=['wx-themes.js','wx-liquid.js','wx-manage.js',...friends,'wx.js','wx.css','wx-liquid.css'];
const shell=await readFile(new URL('../../warmth-os.js',import.meta.url),'utf8');
const bridge=await readFile(new URL('../../os/bridge.js',import.meta.url),'utf8');
const fallback='setTimeout(go, 1500);';
assert.equal(bridge.split(fallback).length,2,'Track the actual inbox bridge deadline');
const signal='screenReady(page, title, win) {';
assert.ok(shell.includes(signal));

async function check({delay='',fail='',disabled=false,data='',preload=true}={}) {
  const context=await browser.newContext({serviceWorkers:'block',locale:'zh-TW',viewport:{width:390,height:844}});
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const requests=[],shellRequests=[],errors=[];
  // Resource order and the deadline are separate races. A Playwright round
  // trip can take >1.5s on a busy host. In the order cases, hold just this
  // deadline until the actual data, styles and scripts have settled. Leave
  // the independent timeout case and the shell's own timer untouched.
  const controlDeadline=data!=='timeout' && !!(data || delay || fail);
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(16000);
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if (url.origin!==base) return route.abort();
      if ((controlDeadline || data==='timeout') && url.pathname==='/os/bridge.js' &&
          new URL(route.request().frame().url()).pathname==='/os/Main.dc.html') {
        return route.fulfill({contentType:'text/javascript',
          body:bridge.replace(fallback,'window.inboxTimerAt=performance.now(); '+
            (controlDeadline?'window.expireInboxBridge=go;':fallback))});
      }
      if (url.pathname==='/warmth-os.js') {
        return route.fulfill({contentType:'text/javascript',body:shell.replace(signal,signal+`
          if (page==="Main") {
            const doc=win.document;
            window.inboxSignals.push({
              ...(win.inboxTimerAt!=null?{timerMs:win.performance.now()-win.inboxTimerAt}:{}),
              base:!!doc.querySelector('.wos-chatnav [data-wos-tab]'),
              themed:!!doc.querySelector('.wx-on .wx-nav') && !!doc.querySelector('#wx-q'),
              friends:!!doc.querySelector('.wf-add[data-wx="friends"]') && !!win.WarmthLink && !!win.WarmthFriends,
              styles:['wx-css','wxl-css'].every(id=>!!doc.getElementById(id)?.sheet),
              order:win.chatOrder||[],
              fixture:!!win.WOS.instance()?.__live?.keyOfConv?.check_inbox,
              retry:!!doc.querySelector('#yw-loaderr button')
            });
          }`)});
      }
      const file=url.pathname.split('/').pop();
      if (!assets.includes(file)) return route.continue();
      // The shell now loads its own Link client for guests while the
      // inbox is closed. A blocked iframe asset must not break shell boot.
      if (route.request().frame()===page.mainFrame()) {
        shellRequests.push(file);
        return route.continue();
      }
      requests.push(file);
      if (file===delay) await gate;
      if (file===fail) return route.abort('failed');
      if (file.endsWith('.js')) {
        const body=await readFile(new URL('../../os/'+file,import.meta.url),'utf8');
        return route.fulfill({contentType:'text/javascript',body:body+
          '\n;(window.chatOrder ||= []).push('+JSON.stringify(file)+');'});
      }
      return route.continue();
    });
    await page.addInitScript(({disabled,preload})=>{
      if (top!==window) return;
      window.inboxSignals=[];
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for (const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.fx',JSON.stringify({wxui:!disabled}));
      // GPU detection can independently disable preload on a CI machine.
      // Exercise the two policies explicitly against the same adapter.
      localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload}));
      localStorage.setItem('yowen_session',JSON.stringify({id:'launch_test',login:'fixture',nick:'聊天載入測試'}));
    },{disabled,preload});
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    if (data) await page.evaluate(mode=>{
      const {db,now}=YWVecMemApp, at=now().getTime();
      db.setSetting('yw:initMode','none');
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'check_person','測試用角色',JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        'check_inbox','["check_person"]',at,at,at);
      const origin=window.fetch;
      window.inboxAttempts=0;
      window.fetch=async function(path,options) {
        if (path==='/api/conversations?latest=1' && ++window.inboxAttempts===1) {
          await new Promise(resolve=>{ window.unblockInbox=resolve; });
          if (mode==='retry') return new Response(JSON.stringify({error:'連線中斷'}),{status:503});
        }
        return origin.call(this,path,options);
      };
    },data);
    await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
    const frame=await (await page.locator('.wos-win[data-page="Main"] iframe').elementHandle()).contentFrame();
    if (data) {
      await page.waitForFunction(()=>!!window.unblockInbox);
      await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live && document.querySelector('.wos-chatnav'));
      assert.deepEqual(await frame.evaluate(()=>{
        const {ORDER,state}=WOS.instance();
        return [ORDER,Object.keys(state.threads),Object.keys(state.unread)];
      }),[[],[],[]]);
      if (data==='timeout') {
        await page.waitForFunction(()=>inboxSignals.length===1);
        const [timed]=await page.evaluate(()=>inboxSignals);
        assert(timed.timerMs>=1490,'A pending inbox must wait for the real 1.5s bridge timer '+JSON.stringify(timed));
        assert.equal(timed.fixture,false);
        assert.equal(timed.retry,false);
      } else assert.deepEqual(await page.evaluate(()=>inboxSignals),[]);
      await page.evaluate(()=>unblockInbox());
    }
    if (delay) {
      await frame.waitForFunction(()=>document.querySelector('.wos-chatnav') && document.querySelector('#wxl-css'));
      // Without hints the adapter needs the styles and dependencies first.
      // The renderer must still load exactly once after the gate is released.
      const expected=preload?assets:assets.filter(name=>name!=='wx.js');
      assert.deepEqual([...new Set(requests)].sort(),expected.toSorted());
      assert.deepEqual(await page.evaluate(()=>inboxSignals),[]);
      assert.equal(await frame.locator('.wx-on').count(),0);
      if (delay==='wx-themes.js') assert.deepEqual(await frame.evaluate(()=>window.chatOrder||[]),[]);
      if (delay==='link-api.js') assert.equal(await frame.evaluate(()=>!!window.WarmthFriends),false);
      release();
    }
    // An outer window can show after the shell's 1500ms fallback timer
    // even if an intentionally delayed resource is still loading.
    await page.waitForFunction(()=>inboxSignals.length>0 &&
      document.querySelector('.wos-win.top.ready[data-page="Main"]') &&
      !document.querySelector('.wos-moving,.wos-slash'));
    const signals=await page.evaluate(()=>inboxSignals);
    assert.equal(signals.length,1,JSON.stringify({signals,requests,errors}));
    if (controlDeadline) {
      await frame.evaluate(()=>window.expireInboxBridge());
      assert.equal(await page.evaluate(()=>inboxSignals.length),1,'Late timer must not announce the inbox twice');
    }
    assert.equal(signals[0].base,true);
    assert.equal(signals[0].themed,!disabled && (!fail || friends.includes(fail)));
    assert.equal(signals[0].friends,!disabled && !fail);
    if (data) {
      assert.equal(signals[0].fixture,data==='delay');
      assert.equal(signals[0].retry,data==='retry');
      if (data==='retry') {
        const alert=frame.locator('#yw-loaderr');
        assert.match(await alert.textContent(),/連線中斷/);
        await alert.locator('button').click();
        await alert.waitFor({state:'detached'});
      }
      await frame.waitForFunction(()=>!!WOS.instance()?.__live?.keyOfConv?.check_inbox);
      const attempts=await page.evaluate(()=>inboxAttempts);
      assert.equal(attempts,data==='retry'?2:1);
      if (!disabled) await frame.locator('[data-wx="open"]').filter({hasText:'測試用角色'}).first().waitFor();
      assert.equal(await page.evaluate(()=>inboxSignals.length),1);
    }
    assert.deepEqual(shellRequests,['link-api.js'],'主程式只載入混合群聊共用的聯機模組');
    if (disabled) assert.ok(requests.every(file=>file==='wx-themes.js'));
    if (fail) assert.ok(requests.includes(fail));
    if (signals[0].themed) {
      assert.equal(signals[0].styles,true);
      if (!preload) {
        assert.deepEqual([...new Set(requests)].sort(),assets.toSorted());
        assert.equal(requests.filter(file=>file==='wx.js').length,1);
      }
      assert.deepEqual(signals[0].order,assets.filter(file=>file.endsWith('.js') && file!==fail));
      if (signals[0].friends) {
        const tabs=frame.locator('.wf-tabs [data-wx="filter"]');
        assert.deepEqual(await tabs.evaluateAll(rows=>rows.map(b=>b.dataset.f)),['all','ai','friend','group','unread']);
        if (data) {
          await frame.locator('.wf-tabs [data-f="friend"]').click();
          await frame.locator('.wf-tabs [data-f="friend"][aria-pressed="true"]').waitFor();
          assert.equal(await frame.locator('[data-wx="open"]').filter({hasText:'測試用角色'}).count(),0);
          await frame.locator('.wf-tabs [data-f="ai"]').click();
          await frame.locator('[data-wx="open"]').filter({hasText:'測試用角色'}).first().waitFor();
        }
      }
      assert.equal(await frame.locator('.wos-chatnav.wx-nav').count(),1);
      assert.equal(await frame.locator('#wx-q').count(),1);
      await frame.locator('#wx-q').fill('測試');
      assert.equal(await frame.locator('#wx-q').inputValue(),'測試');
    } else {
      await frame.locator('[data-wos-tab="discover"]').click();
      await frame.locator('[data-wos-tab="discover"].on').waitFor();
      await frame.locator('[data-wos-tab="inbox"]').click();
      await frame.locator('[data-wos-tab="inbox"].on').waitFor();
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({delay,fail,disabled,data,preload,shellRequests,requests,signal:signals[0]}));
  } finally { release();await context.close(); }
}
try {
  await check({data:'delay'});
  await check({data:'retry'});
  await check({data:'timeout',disabled:true});
  await check({delay:'wx-themes.js'});
  await check({delay:'wx-themes.js',preload:false});
  await check({delay:'wx.css'});
  await check({delay:'link-api.js'});
  await check({fail:'link-api.js'});
  await check({fail:'friends.js'});
  await check({fail:'wx-liquid.css'});
  await check({fail:'wx.js'});
  await check({fail:'wx-manage.js'});
  await check({disabled:true});
} finally { await browser.close();srv.close(); }

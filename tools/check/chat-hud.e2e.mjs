// Run against the app's own SQLite database, offline provider and message stream.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {srv,page,base,browser}=await localBrowser();
const panel=page.locator('#yw-hud'), sheet=page.locator('#yw-hud-settings');
const errors=[];
const shot=async name=>{
  if (process.env.HUD_SHOTS) await page.screenshot({path:process.env.HUD_SHOTS+'/'+name+'.png'});
};
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'hud_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthChatHUD && window.__yuwenLocal && document.querySelector('.wos-win.ready'));
  const state=()=>page.evaluate(()=>WarmthChatHUD.status());
  assert.equal((await state()).prefs.enabled,false);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#companion'));
  const settings=page.frameLocator('iframe[src*="Settings.dc"]');
  await settings.locator('[data-wos=chathud]').click();
  await sheet.waitFor();
  await shot('hud-settings');
  await sheet.locator('[data-done]').first().click();
  const id=await page.evaluate(async()=>{
    const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'小秋',data:{age:24,persona:'觀察海浪與季節的插畫家',proactiveOff:true,alive:{typo:false,recall:false}}})});
    const result=await r.json();
    WarmthOS.nav('Main.dc.html',{});
    return result.conversationId;
  });
  assert(id);
  const main=page.frameLocator('iframe[src*="Main.dc.html"]').first();
  await main.locator('.wx-ibody [data-k]',{hasText:'小秋'}).first().click();
  await main.locator('.cr-inbar button.cr-plus:visible').click();
  const entry=main.getByText('對話浮窗',{exact:true});
  await entry.waitFor();
  if (process.env.HUD_SHOTS) await page.waitForTimeout(450);
  await shot('hud-menu');
  await entry.click();
  await sheet.locator('[data-bind]').click();
  await panel.waitFor();
  assert.equal((await state()).prefs.boundChatId,id);
  assert.equal((await state()).prefs.compact,true);
  await panel.locator('[data-fold]').click();
  const grip=await panel.locator('.yh-grab').boundingBox();
  await page.mouse.move(grip.x+8,grip.y+8);
  await page.mouse.down();
  await page.mouse.move(64,405,{steps:8});
  await page.mouse.up();
  await page.waitForFunction(()=>WarmthChatHUD.status().prefs.y>340);
  await panel.locator('[data-config]').click();
  await sheet.locator('[data-reset]').click();
  await sheet.locator('[data-done]').last().click();
  assert.equal((await state()).prefs.y,-1);
  const send=async text=>{
    const code=await page.evaluate(async({id,text})=>{
      const r=await fetch('/api/conversations/'+id+'/messages',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
      return r.status;
    },{id,text});
    assert.equal(code,200);
  };
  await send('幫我記住週末要帶畫筆。');
  await page.waitForFunction(()=>WarmthChatHUD.status().tools>0 && WarmthChatHUD.status().state==='completed',null,{timeout:25000});
  await panel.locator('[role=status]',{hasText:'回覆完成'}).waitFor();
  const text=await panel.innerText();
  assert.match(text,/小秋/);
  assert.match(text,/記下重要的事 · 完成/);
  assert.equal(text.match(/幫我記住週末要帶畫筆/g)?.length,1);
  assert.match(text,/offline-demo/);
  if (process.env.HUD_SHOTS) {
    const g=await panel.locator('.yh-grab').boundingBox();
    await page.mouse.move(g.x+10,g.y+10);
    await page.mouse.down();
    await page.mouse.move(66,454,{steps:5});
    await page.mouse.up();
    await shot('hud-chat');
  }
  await panel.waitFor({state:'hidden',timeout:7000});
  assert.equal((await panel.textContent()).trim(),'');
  const result=await page.evaluate(()=>WarmthChatHUD.sync());
  assert(result);
  await panel.waitFor();
  assert.match(await panel.innerText(),/週末要帶畫筆/);
  await panel.locator('[data-hide]').click();
  assert((await state()).dismissed);
  await send('幫我記住還有水彩。');
  await page.waitForFunction(()=>WarmthChatHUD.status().tools>1,null,{timeout:20000});
  assert(!(await state()).visible);
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('warmth.local.chatHUD.v1')),/小秋|畫筆|水彩/);
  await page.evaluate(()=>WarmthChatHUD.settings());
  await sheet.locator('[name=enabled]').uncheck();
  assert.equal((await state()).count,0);
  await sheet.locator('[data-done]').first().click();
  // Chromium supports document PiP only on desktop. A manual action is mandatory.
  await page.setViewportSize({width:1160,height:740});
  await page.evaluate(()=>{document.documentElement.classList.add('wk-night'); WarmthChatHUD.settings();});
  const pop=sheet.locator('[data-pop]');
  if (await pop.isVisible()) {
    await pop.click();
    await page.waitForFunction(()=>documentPictureInPicture.window?.document.querySelector('#yw-hud')?.offsetWidth>0);
    await page.waitForFunction(()=>documentPictureInPicture.window?.document.styleSheets.length>0);
    assert.equal(await page.evaluate(()=>!document.querySelector('#yw-hud')),true);
    assert.equal(await page.evaluate(()=>{
      const w=documentPictureInPicture.window;
      return w.getComputedStyle(w.document.querySelector('#yw-hud')).color===
        getComputedStyle(document.documentElement).getPropertyValue('--wk-ink').trim()
          .replace(/#(..)(..)(..)/,(_,a,b,c)=>'rgb('+[a,b,c].map(v=>parseInt(v,16)).join(', ')+')');
    }),true);
    await page.evaluate(()=>WarmthChatHUD.hide());
    await page.waitForFunction(()=>!documentPictureInPicture.window && document.querySelector('#yw-hud[hidden]'));
    console.log('✓ Standalone desktop picture-in-picture, dark theme and teardown');
  }
  assert.deepEqual(errors,[]);
  console.log('✓ Both UI entries, drag/reset, local AI tool and messages, completion, 5s hide, sync, dismiss and opt-out');
} catch (error) {
  await shot('hud-error');
  throw error;
} finally { await browser.close();srv.close(); }

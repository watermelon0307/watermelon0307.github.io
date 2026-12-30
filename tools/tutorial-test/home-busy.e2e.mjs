// A first visit on a slow device. Hold real launcher surfaces longer than
// both automatic delays. A modal outside the frame would steal this click.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    window.YOWEN_AUTH_CONFIG={};
    if (self!==top) return;
    for (const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1'])
      localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'busy_home',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    sessionStorage.setItem('warmth.notice.shown','1');
    Object.defineProperty(navigator,'platform',{configurable:true,value:'iPhone'});
    Object.defineProperty(navigator,'userAgent',{configurable:true,value:navigator.userAgent+' iPhone'});
    // Remove a real shell blocker only when the controls are ready.
    document.addEventListener('DOMContentLoaded',()=>{
      const el=document.createElement('div'); el.id='ywgift'; document.body.appendChild(el);
    },{once:true});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.locator('.wos-win.top.ready[data-page=Home]').waitFor();
  const home=page.frameLocator('iframe[src*="Home.dc"]');
  await home.locator('[data-icon-menus=ready]').waitFor({state:'attached'});
  const widget=home.locator('[data-wg=w1]');
  const menu=home.getByRole('menu');
  const offer=page.locator('.wos-beta:not(.off)');
  const install=page.locator('.wos-inst-card:not(.off)');
  const hold=async (name)=>{
    await page.waitForTimeout(4750);
    assert.equal(await offer.count(),0,name+' suppressed the invitation');
    assert.equal(await install.count(),0,name+' suppressed the install prompt');
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.install.hint')),null);
  };
  await page.evaluate(()=>document.getElementById('ywgift').remove());
  await widget.press('Shift+F10');
  await menu.getByText('移除小組件').click();
  await hold('widget confirmation');
  await home.getByRole('alertdialog').locator('[data-confirm=no]').click();
  await menu.getByText('進入拖曳編輯').click();
  await home.locator('.pbtn.ebd').waitFor();
  await hold('editing');
  await home.locator('.pbtn.ebd').click();
  await home.locator('.hl-btn[aria-label*="App"]').first().click();
  const field=home.locator('.hl-pane.on input').first();
  await field.fill('筆記');
  await hold('search');
  assert.equal(await field.inputValue(),'筆記');
  await field.fill('');
  await field.press('Escape');
  await home.locator('.hl-pane.on').waitFor({state:'detached'});
  await offer.locator('[data-b=tour]').waitFor();
  assert.equal(await offer.count(),1);
  assert.equal(await install.count(),0);
  await offer.locator('[data-b=tour]').click();
  await page.locator('.wos-win.top.ready[data-page=FirstChat]').waitFor();
  await page.frameLocator('.wos-win.top iframe').locator('.fc-skip').click();
  await page.locator('.wos-win.top.ready[data-page=Home]').waitFor();
  await widget.dispatchEvent('contextmenu');
  await menu.waitFor();
  await hold('menu after lesson');
  await page.keyboard.press('Escape');
  await install.waitFor();
  assert.equal(await install.count(),1);
  assert.equal(await offer.count(),0);
  assert.deepEqual(errors,[]);
  console.log('✓ No interruption during confirmation, edit mode, search or a long menu. One invitation, then one install prompt.');
} finally {await browser.close();srv.close();}

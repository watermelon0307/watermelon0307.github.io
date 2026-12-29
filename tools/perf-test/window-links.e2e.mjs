// Existing links must open the active app, even when it is already on
// the stack. Run with an isolated local session and no purchase actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[],documents=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if (r.resourceType()==='document')documents.push(new URL(r.url()).pathname)});
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_links',login:'fixture',nick:'連結測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const topFrame='.wos-win.top.ready iframe';
  async function open(file,expected,selector){
    await page.evaluate(file=>WarmthOS.nav(file),file);
    await page.waitForFunction(({expected,selector,topFrame})=>{
      const win=document.querySelector(topFrame)?.contentWindow;
      return win?.location.pathname==='/os/'+expected+'.html' &&
        !document.querySelector('.wos-moving,.wos-slash') &&
        win.document.querySelector(selector)?.isConnected;
    },{expected,selector,topFrame});
    console.log(file,await page.evaluate(topFrame=>{
      const el=document.querySelector(topFrame);
      return [el.closest('.wos-win').dataset.page,WarmthOS.depth,el.contentWindow.location.pathname];
    },topFrame));
  }
  async function home(){
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  await open('Photos.dc.html','Album','#al.wos-fit');
  await home();
  await open('NeonCity.dc.html','NeonEntry','#app .screen');
  await home();
  await open('Wallet.dc.html#local','Pay','#pyroot.wos-fit');
  await home();
  const tab=t=>'[role=tab][aria-selected=true][data-t="'+t+'"]';
  await open('Store.html#member','Store',tab('member'));
  const store=await (await page.locator(topFrame).elementHandle()).contentFrame();
  assert.deepEqual(await store.evaluate(()=>[
    '#code','#wallet-chat-bill','#usage','#item=x','https://invalid.example/#wallet'
  ].map(hash=>WOS.openTabLink(hash))),[false,false,false,false,false]);
  await open('Wallet.dc.html','Store',tab('topup'));
  assert.equal(await page.evaluate(()=>WarmthOS.depth),1);
  assert.equal(await store.locator(tab('topup')).count(),1);
  await open('Store.html#member','Store',tab('member'));
  await open('Store.html#wallet','Store',tab('topup'));
  // Explicit links must work even if the hash is already #wallet.
  await store.locator('[role=tab][data-t=member]').click();
  await open('Wallet.dc.html','Store',tab('topup'));
  await open('Notes.dc.html','Notes.dc','[data-wos-root=Notes].wos-fit');
  await open('Store.html#mine','Store',tab('me'));
  assert.equal(await page.evaluate(()=>WarmthOS.depth),1);
  await home();
  await open('Store.html#member','Store',tab('member'));
  await home();
  await open('Wallet.dc.html','Store',tab('topup'));
  assert.equal(await store.locator(tab('topup')).count(),1);
  assert.equal(documents.filter(f=>f==='/os/Store.html').length,1);
  assert.equal(documents.filter(f=>/\/(?:Photos|NeonCity|Wallet)\.dc\.html$/.test(f)).length,0);
  assert.deepEqual(errors,[]);
  console.log('✓ 舊相簿、城市、錢包與生活錢包連結，重用商城分頁、沒有重複下載');
}finally{await browser.close();srv.close();}

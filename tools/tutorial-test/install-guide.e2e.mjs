// The real Home and install guide in a fresh profile. No access to a
// device clipboard, system installer, account or network beyond loopback.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser({width:320,height:568},[],{mobileTouch:true});
const errors=[],large=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.route('**/icons/apple-touch-icon.png',route=>{
    // Chromium also asks for the document's apple-touch-icon as "other".
    // Count only the img elements rendered by this sheet.
    if(route.request().resourceType()==='image') large.push(true);
    return route.fulfill({status:503,body:'unavailable'});
  });
  await page.addInitScript(()=>{
    if (self!==top)return;
    window.YOWEN_AUTH_CONFIG={};
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.install.hint','done');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.lang','en');
    localStorage.setItem('yowen_session',JSON.stringify({id:'install_only',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    sessionStorage.setItem('warmth.notice.shown','1');
    const android=sessionStorage.getItem('test.android')==='1';
    Object.defineProperty(navigator,'platform',{configurable:true,value:android?'Linux':'iPhone'});
    Object.defineProperty(navigator,'userAgent',{configurable:true,value:android?'Android Chrome':'iPhone Safari'});
    const stub=value=>Object.defineProperty(navigator,'onLine',{configurable:true,value});
    window.testNetwork=stub;
    // A rejected fallback must release the temporary textarea.
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
    document.execCommand=()=>{throw Error('no permission');};
  });
  page.setDefaultTimeout(25000);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.current==='Home' && document.querySelector('.wos-win.top.ready[data-page="Home"]'));
  const modal=page.locator('.wos-inst-wrap:not(.off):has(#wos-inst-h)');
  const show=async(lang,online=false)=>{
    await page.evaluate(({lang,online})=>{
      localStorage.setItem('warmth.lang',lang);
      testNetwork(online);
      WarmthOS.installGuide();
    },{lang,online});
    await modal.waitFor();
    await modal.locator('img').evaluate(img=>new Promise(resolve=>{
      if(img.complete)return resolve();
      for(const name of ['load','error'])img.addEventListener(name,()=>resolve(),{once:true});
    }));
  };
  const titles={
    en:['Add to Home Screen','Back up to a file'],
    'zh-Hans':['添加到主屏幕','备份到文件'],
    ja:['ホーム画面に追加','ファイルにバックアップ'],
    ko:['홈 화면에 추가','파일로 백업'],
    'zh-Hant':['加入主畫面','備份到檔案']
  };
  const start=large.length;
  for(const [lang,[title,backup]] of Object.entries(titles)){
    await show(lang);
    assert.equal(await modal.getAttribute('lang'),lang);
    assert.equal(await modal.locator('h2').textContent(),title);
    assert.ok((await modal.locator('.wos-inst-data').innerText()).includes(backup));
    const icon=await modal.locator('img').evaluate(img=>[new URL(img.src).pathname,img.naturalWidth]);
    assert.deepEqual(icon,['/icons/icon-96.png',96]);
    const layout=await modal.locator('.wos-inst-sheet').evaluate(el=>{
      const buttons=[...el.querySelectorAll('button:not(.wos-inst-x)')];
      return el.scrollWidth<=el.clientWidth+1&&buttons.every(b=>b.scrollWidth<=b.clientWidth+1 && b.getBoundingClientRect().height>=43.9);
    });
    assert.equal(layout,true,'touch targets and text at 320px '+lang);
    await modal.locator('.wos-inst-done').focus();
    await page.keyboard.press('Tab');
    assert.equal(await modal.locator('.wos-inst-x').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await modal.locator('.wos-inst-done').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'detached'});
  }
  assert.equal(large.length,start,'an offline hint should only request its bundled icon');
  // A connected phone gets a sharper image, or the bundled copy on error.
  await show('en',true);
  await page.waitForFunction(()=>document.querySelector('.wos-inst-wrap:not(.off) img')?.naturalWidth===96);
  assert.equal(large.length,start+1);
  const count=await page.locator('body>textarea').count();
  await modal.locator('[data-i=copy]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('body>textarea').count(),count);
  assert.equal(await modal.locator('[data-i=copy]').evaluate(el=>el===document.activeElement),true);
  assert.ok((await modal.locator('[role=status]').innerText()).includes(base+'/'));
  assert.ok(!(await modal.locator('[role=status]').innerText()).includes('from=intro'));
  assert.equal(await modal.locator('.wos-inst-fallback bdi').textContent(),base+'/');
  await modal.locator('[data-i=settings]').click();
  const settings=page.frameLocator('.wos-win.top.ready[data-page=Settings] iframe');
  await settings.locator('[data-wos=backup]').waitFor();
  assert.equal(await settings.locator('[data-wos=restore]').isVisible(),true);
  await page.evaluate(()=>{sessionStorage.setItem('test.android','1'); WarmthOS.home();});
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('.wos-moving,.wos-slash'));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.installGuide && !!document.querySelector('.wos-win.top.ready')).catch(async error=>{
    console.error('Android guide startup',await page.evaluate(()=>[location.pathname,document.readyState,window.WarmthOS?.current,document.body?.className,document.querySelector('iframe')?.src]),errors);
    throw error;
  });
  await page.evaluate(()=>{
    window.systemRequests=0;
    window.offer=mode=>{
      const evt=new Event('beforeinstallprompt',{cancelable:true});
      evt.prompt=()=>{
        window.systemRequests++;
        return mode==='denied' ? Promise.reject(Error('blocked by browser')) : Promise.resolve();
      };
      evt.userChoice=new Promise(resolve=>{window.accept=()=>resolve({outcome:'accepted'});});
      window.dispatchEvent(evt);
    };
    offer('denied');
  });
  await show('en');
  await modal.locator('[data-i=prompt]').click();
  assert.match(await modal.locator('[role=status]').innerText(),/Select Install app/);
  await modal.locator('.wos-inst-done').click();
  await page.evaluate(()=>offer('delayed'));
  await show('en');
  await modal.locator('[data-i=prompt]').click();
  await modal.locator('.wos-inst-done').click();
  await show('en');
  await page.evaluate(()=>accept());
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  assert.equal(await page.evaluate(()=>window.systemRequests),2);
  assert.equal(await modal.count(),1,'an earlier result cannot close the next sheet');
  assert.equal(await modal.locator('[data-i=prompt]').count(),0);
  await modal.locator('.wos-inst-done').click();
  await page.evaluate(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Android Line/14'}));
  await show('ko');
  assert.match(await modal.innerText(),/LINE.*Chrome/);
  assert.doesNotMatch(await modal.innerText(),/Safari/);
  assert.deepEqual(errors,[]);
  console.log('✓ five offline install guides, small icon, keyboard loop, clipboard failure, data settings');
} finally { await browser.close(); srv.close(); }

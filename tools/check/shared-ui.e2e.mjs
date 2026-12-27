// 各頁由本機專案載入，封鎖對外請求與寫入。
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../',import.meta.url));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const ctx = await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:740}});
  const errors=[], writes=[];
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=resolve(root,'.'+url.pathname);
    if(req.method()!=='GET')writes.push(url.pathname);
    if(req.method()!=='GET'||url.origin!=='https://warmth.test'||!path.startsWith(resolve(root)+sep))return route.abort();
    try{await route.fulfill({path});}catch{await route.abort();}
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(5000);
  // 載入整頁沿用 Playwright 的 30 秒，元件互動仍限 5 秒。
  page.setDefaultNavigationTimeout(30000);
  page.on('pageerror',e=>errors.push([page.url(),e.message]));
  async function open(name) {
    await page.goto('https://warmth.test/os/'+name+'.html');
    assert.deepEqual(errors,[],name+' 載入異常 '+JSON.stringify(errors));
  }
  // 在頁面腳本執行前紀錄實際掛載的節點及參數，仍呼叫真正的共用元件。
  await page.addInitScript(()=>{
    let bridge;
    Object.defineProperty(window,'WOS',{configurable:true,get:()=>bridge,set(value){
      bridge=value;
      if(!value?.ui)return;
      const make=value.ui.notice;
      window.boundNotices={};
      value.ui.notice=(el,ms)=>{
        const show=make(el,ms);
        window.boundNotices[el.id]={show,ms};
        return show;
      };
    }});
  });
  // 舊入口不應恢復。分開核對，避免已下架的頁面中斷後續的介面測試。
  for(const name of ['World','Quill','Festival']){
    await assert.rejects(access(resolve(root,'os',name+'.html')),{code:'ENOENT'},name+' 已下架');
  }
  const notices = [
    ['Alts','altoast',2800],['Connect','cntoast',3200],['Creator','cmtoast',3000],
    ['Feedback','fbtoast',3000],['Guide','gdtoast',2400],['Memory','mtoast',2400],
    ['Persona','pstoast',2400],['Proactive','pvtoast',2600],['Shadow','shtoast',2600],
    ['Watch','wttoast',2800],['Academy','actoast',2600]
  ];
  for(const [name,id,duration] of notices){
    await open(name);
    const data=await page.evaluate(id=>{
      const {show,ms}=boundNotices[id],el=document.getElementById(id);
      show('<b>文字</b>');
      const result=[ms,el.getAttribute('role'),el.getAttribute('aria-live'),el.innerHTML,el.classList.contains('on')];
      show.hide();
      return result.concat(el.classList.contains('on'));
    },id);
    assert.deepEqual(data,[duration,'status','polite','&lt;b&gt;文字&lt;/b&gt;',true,false],name);
  }
  console.log('✓ 已下架入口、'+notices.length+' 頁掛載、個別時長、文字轉義、朗讀與手動隱藏');
  await page.evaluate(()=>{
    const show=boundNotices.actoast.show;
    show('第一條',10);
    show('第二條',2000);
    WOS.toast('另一路',15);
  });
  await page.waitForFunction(()=>!document.querySelector('.wos-toast').classList.contains('on'));
  assert.equal(await page.locator('#actoast.on').textContent(),'第二條');
  await page.evaluate(()=>boundNotices.actoast.show.hide());
  const openAcademy=page.locator('[data-a=buysheet]').first();
  await openAcademy.click();
  await page.locator('#acsheet [role=dialog]').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.a),'close');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.a),'buy');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.a),'close');
  await page.keyboard.press('Escape');
  assert.ok(await openAcademy.evaluate(el=>el===document.activeElement));
  await openAcademy.click();
  await page.locator('#acsheet [data-a=close].ac-btn').click();
  assert.ok(await page.locator('#acsheet').isHidden());
  console.log('✓ 獨立計時、學院按鈕事件、雙向焦點循環、Escape、焦點復原');
  await open('Library');
  await page.waitForFunction(()=>!!window.WarmthLibrary?.sheet);
  await page.evaluate(()=>{
    const b=document.createElement('button');
    b.id='opener'; document.body.append(b); b.focus();
    const lib=WarmthLibrary;
    lib.sheet('舊頁','','舊頁');
    lib.close();lib.close();
    lib.sheet('<b>新頁</b>','<button data-a="close">完成</button>','"><b>標題</b>');
  });
  await page.waitForTimeout(360); // 舊抽屜的關閉動畫為 300 ms。
  const panel=page.locator('#lbsheet .lb-sheet');
  assert.ok(await panel.isVisible());
  assert.equal(await panel.getAttribute('aria-label'),'"><b>標題</b>');
  assert.equal(await panel.locator('b').count(),1);
  assert.equal(await panel.locator('.lb-sbody').textContent(),'新頁');
  assert.ok(await panel.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'完成');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.activeElement.id==='opener' && WarmthLibrary.sheetWrap.hidden);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>WarmthLibrary.sheet('<input type="radio" name="avatar" checked><input type="radio" name="avatar">','','選頭像'));
  for (const key of ['Tab','Tab','Shift+Tab']) {
    await page.keyboard.press(key);
    assert.ok(await page.evaluate(()=>document.activeElement.checked));
  }
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>{
    const lib=WarmthLibrary;
    lib.sheet('內容','','測試');
    document.querySelector('#lbsheet .lb-dim').click();
    return [lib.sheetWrap.hidden,lib.sheetWrap.childElementCount,lib.close()];
  }),[true,0,false]);
  // 讓 close() 和下一次右鍵在同一個工作中發生，確實走到舊 close 事件尚未派送的情形。
  const reopened=await page.evaluate(async()=>{
    const {registerMenu}=await import('./context-menu.js');
    const item=document.createElement('button');
    item.id='quick-reopen'; document.body.appendChild(item);
    let value=0;
    const off=registerMenu('#quick-reopen',()=>[{label:'次數'+value,run:()=>value++}]);
    const open=()=>item.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    open();
    document.querySelector('.warmth-context[open] button').click();
    open();
    const current=document.querySelector('.warmth-context[open]');
    const count=document.querySelectorAll('.warmth-context').length;
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    const result=[value,count,current?.textContent.trim(),current?.open,current?.contains(document.activeElement)];
    current?.close(); off(); item.remove();
    return result;
  });
  assert.deepEqual(reopened,[1,1,'次數1',true,true]);
  console.log('✓ 同步重開快捷選單，舊視窗關閉事件沒有移走新焦點');
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log('✓ 角色庫連續關閉與重開、標題轉義、鍵盤與遮罩、減少動態、未寫入外部服務');
}finally{await browser.close();}

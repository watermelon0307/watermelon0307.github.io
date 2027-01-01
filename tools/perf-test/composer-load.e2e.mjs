// A user can begin typing before the optional microphone and message
// controls arrive. Keep the actual field, its IME session and selection.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function check(mode) {
  const {browser,page,base,srv}=await localBrowser({width:820,height:1180},[],{mobileTouch:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(20000);
  let resume,paused=false;
  try {
    await page.addInitScript(()=>{
      if(window!==top||!location.protocol.startsWith('http'))return
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
      localStorage.setItem('warmth.intro.v3','1')
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}))
      localStorage.setItem('warmth.intro.seen','1')
      localStorage.setItem('warmth.create.auto','off')
      localStorage.setItem('yowen_session',localStorage.getItem('yowen_session')||JSON.stringify({id:'u_w5',login:'tester_w5',nick:'測試'}))
      sessionStorage.setItem('warmth.intro.session','1')
    })
    const ready=new Promise(done=>{resume=done});
    await page.route('**/os/chat-plus.js*',async route=>{
      paused=true;
      await ready;
      return route.continue().catch(()=>{});
    });
    await page.goto(base+'/index.html?from=intro')
    await page.waitForFunction(()=>window.WarmthOS&&document.querySelector('.wos-win.ready')&&window.YWVecMemApp&&window.__yuwenLocal)
    // 一位角色、一段私聊（跟後端建立的一樣寫進資料庫）
    await page.evaluate(async()=>{
      const {db,now}=YWVecMemApp,at=now().getTime()
      db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",'w5_yan','沈硯',JSON.stringify({proactiveOff:true}),at,at)
      db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",'w5_cv',JSON.stringify(['w5_yan']),at,at)
      await __yuwenLocal.flush()
    })
    const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving'))
    await page.evaluate(()=>WarmthOS.nav('Main.dc.html'))
    await page.locator('.wos-win.top.ready[data-page=Main]').waitFor()
    await settle()
    const chat=page.frames().find(f=>f.url().includes('/Main.dc.html'))
    await chat.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.w5_cv)
    await chat.evaluate(()=>WOS.instance().__openConv('w5_cv'))
    await chat.locator('#draft').waitFor()
    const field=chat.locator('#draft');
    const selected=mode==='selection',ime=mode==='composition';
    const input=ime?await page.context().newCDPSession(page):null;
    await field.focus();
    if(selected)await field.fill('剛輸入的文字');
    if(ime)await input.send('Input.imeSetComposition',{text:'ㄋㄧ',selectionStart:2,selectionEnd:2});
    const before=await field.evaluate((el,select)=>{
      if(select)el.setSelectionRange(1,4);
      window.firstInput=el;
      return {late:!WOS.instance().__xp,focus:el===document.activeElement,value:el.value};
    },selected);
    assert.ok(before.focus && before.late);
    assert.equal(before.value,selected?'剛輸入的文字':ime?'ㄋㄧ':'');
    resume();
    await chat.waitForFunction(()=>!!WOS.instance().__xp);
    assert.ok(paused);
    await chat.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const after=await field.evaluate(el=>({
      same:el===window.firstInput,focus:document.activeElement===el,
      value:el.value,selection:[el.selectionStart,el.selectionEnd]
    }));
    assert.ok(after.same && after.focus,'optional controls remounted the input');
    assert.equal(after.value,before.value);
    if(selected)assert.deepEqual(after.selection,[1,4]);
    await page.keyboard.insertText(selected?'好':'你好');
    const expected=selected?'剛好文字':'你好';
    assert.equal(await field.inputValue(),expected);
    assert.equal(await chat.evaluate(()=>WOS.instance().state.draft),expected);
    await chat.locator('.cr-send').last().waitFor({state:'visible'});
    await field.fill('  ');
    assert.ok(await chat.evaluate(()=>{
      const inst=WOS.instance(),on=!!inst.__composerState(inst.state.draft).xmic.on;
      return !!document.querySelector('.xp-mic')===on &&
        !!document.querySelector('.cr-send').getClientRects().length===!on;
    }));
    assert.deepEqual(errors,[]);
    console.log('✓ Late chat controls retain the original input,',mode,'and send/mic state');
  }finally{
    resume?.();
    await browser.close();
    srv.close();
  }
}
for(const mode of ['empty','selection'])await check(mode);
if(process.env.CHECK_WEBKIT!=='1')await check('composition');

// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);

  await page.evaluate(()=>{
    const raw='{"clips":["我的剪貼簿"],'
    localStorage.setItem('warmth.local.quick',raw)
    YWQuick.local()
    if(YWQuick.setLocal({padAt:{x:4,y:4}})!==false)throw Error('broken local store was accepted')
    if(localStorage.getItem('warmth.local.quick')!==raw)throw Error('overwrote unreadable quick data')
    localStorage.removeItem('warmth.local.quick')
  })
  const pad=page.locator('.yq-pad'), field=pad.locator('textarea')
  const close=pad.locator('[data-p=x]'), save=pad.locator('[data-p=save]')
  const toggle=()=>page.evaluate(()=>YWQuickHub.open('pad'))
  const saved=()=>page.evaluate(()=>YWQuick.local().pad)
  const typeAndHide=()=>page.evaluate(()=>{
    const t=document.querySelector('.yq-pad textarea')
    t.value='還在輸入，第二行\n東京'
    t.dispatchEvent(new Event('input',{bubbles:true}))
    YWQuickHub.open('pad')
    YWQuickHub.open('pad')
    return document.querySelector('.yq-pad textarea').value
  })
  await page.evaluate(()=>YWQuick.setLocal({pad:'原本',padAt:{x:28,y:60},clips:['keep']}))
  await toggle()
  assert.equal(await typeAndHide(),'還在輸入，第二行\n東京')
  await field.press('Escape')
  await pad.waitFor({state:'detached'})
  await page.waitForTimeout(350)
  assert.equal(await saved(),'還在輸入，第二行\n東京')
  console.log('PASS close and reopen in the same input task, no stale timer overwrote the draft')
  await toggle()
  page.once('dialog',async d=>{
    if(d.type()==='beforeunload')await d.accept()
    else {errors.push('Unexpected '+d.type());await d.dismiss()}
  })
  const reloaded=page.waitForEvent('domcontentloaded')
  await page.evaluate(()=>{
    // Reload through the same local guest entry, with no remote login.
    history.replaceState(history.state,'','?from=intro')
    window.padReloading=true
    const input=document.querySelector('.yq-pad textarea')
    input.value='重新載入前'
    input.dispatchEvent(new Event('input',{bubbles:true}))
    location.reload()
  })
  await reloaded
  await page.waitForFunction(()=>!window.padReloading&&window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&window.YWQuickHub,null,{timeout:30000})
  await toggle()
  assert.equal(await field.inputValue(),'重新載入前')
  await field.fill('還在輸入，第二行\n東京')
  await close.click()
  console.log('PASS last keystroke survives a real reload')
  await page.evaluate(()=>{
    const fault=window.padFault={read:false,write:false,writes:0}
    const proto=Storage.prototype,get=proto.getItem,set=proto.setItem
    proto.getItem=function(k){
      if(fault.read && k==='warmth.local.quick')throw new DOMException('Unavailable','SecurityError')
      return get.apply(this,arguments)
    }
    proto.setItem=function(k){
      if(k==='warmth.local.quick'){
        ++fault.writes
        if(fault.write)throw new DOMException('No space','QuotaExceededError')
      }
      return set.apply(this,arguments)
    }
  })
  await toggle()
  await page.evaluate(()=>{padFault.write=true})
  await field.fill('未寫入')
  await close.click()
  assert.ok(await pad.isVisible())
  assert.equal(await field.inputValue(),'未寫入')
  await pad.locator('[role=status]').waitFor()
  assert.equal(await saved(),'還在輸入，第二行\n東京')
  await page.evaluate(()=>{padFault.write=false;padFault.read=true;padFault.writes=0})
  await toggle()
  assert.equal(await field.inputValue(),'未寫入')
  assert.equal(await page.evaluate(()=>padFault.writes),0)
  await page.evaluate(()=>{padFault.read=false})
  await close.click()
  assert.equal(await saved(),'未寫入')
  assert.deepEqual(await page.evaluate(()=>YWQuick.local().clips),['keep'])
  console.log('PASS write and read failures keep the editor open, recovery preserves other quick settings')

  await toggle()
  await field.fill('這一頁的想法')
  await page.evaluate(()=>YWQuick.setLocal({pad:'新分頁已經編輯'}))
  await close.click()
  assert.equal(await field.inputValue(),'這一頁的想法')
  assert.equal(await saved(),'新分頁已經編輯')
  await save.click()
  await pad.waitFor({state:'detached'})
  assert.equal(await saved(),'新分頁已經編輯')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes.filter(n=>n.blocks[0]?.v==='這一頁的想法').length),1)
  console.log('PASS concurrent edit retained, explicit save creates one note')
  await toggle()
  await field.fill('鎖屏前最後一筆')
  await page.evaluate(()=>dispatchEvent(new CustomEvent('wos:lock',{detail:{locked:true}})))
  assert.equal(await pad.isVisible(),false)
  assert.equal(await saved(),'鎖屏前最後一筆')
  await page.evaluate(()=>dispatchEvent(new CustomEvent('wos:lock',{detail:{locked:false}})))
  assert.equal(await field.inputValue(),'鎖屏前最後一筆')
  for(const type of ['yw:writer-paused','yw:owner-leaving']){
    await page.evaluate(type=>{
      const t=document.querySelector('.yq-pad textarea')
      t.value='舊視窗'
      t.dispatchEvent(new Event('input',{bubbles:true}))
      document.dispatchEvent(new CustomEvent(type))
    },type)
    await pad.waitFor({state:'detached'})
    await page.waitForTimeout(350)
    assert.equal(await saved(),'鎖屏前最後一筆')
    if(type==='yw:writer-paused')await toggle()
  }
  assert.deepEqual(errors,[])
  console.log('PASS lock hides the pad and revocation cancels delayed writes')
}finally{await browser.close();srv.close()}

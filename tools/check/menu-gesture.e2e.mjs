// Press/release on an actual mobile page. A long touch can release over the
// edge of the dialog or directly over an action in the repositioned menu.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'

const {page,base,browser,context,srv}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  serve(_,res,name){
    if(name!=='os/check-gesture.html')return false
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(
      '<meta name="viewport" content="width=device-width, initial-scale=1">'+
      '<button id="message" style="position:absolute;left:90px;top:176px;width:240px;height:56px">測試訊息</button>')
    return true
  }
})
try{
  await page.goto(base+'/os/check-gesture.html')
  await page.evaluate(async()=>{
    const {registerMenu}=await import('./context-menu.js')
    window.picks=[]
    window.opens=0
    document.querySelector('#message').onclick=()=>window.opens++
    registerMenu('#message',()=>Array.from({length:7},(_,i)=>({
      label:'選項 '+i,run:()=>window.picks.push(i)
    })))
  })
  const row=page.locator('#message'), menu=page.getByRole('menu')
  const first=page.getByRole('menuitem').first()
  const check=async(expected,open)=>{
    assert.deepEqual(await page.evaluate(()=>[window.picks,window.opens,!!document.querySelector('dialog[open]')]),
      [expected,1,open])
  }
  const escape=async()=>{
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'hidden'})
  }
  await row.tap()
  await check([],false)
  await row.focus()
  await page.keyboard.press('Shift+F10')
  await first.waitFor()
  await escape()
  await check([],false)

  // WebKit and Chromium both support real mouse input and screen taps.
  await page.mouse.move(134,200)
  await page.mouse.down()
  await first.waitFor()
  await page.mouse.up()
  await check([],true)
  await first.tap()
  await check([0],false)

  const expected=[0]
  if(process.env.CHECK_WEBKIT!=='1'){
    const session=await context.newCDPSession(page)
    const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]})
    await touch('touchStart',212,200)
    await touch('touchMove',212,132)
    await page.waitForTimeout(620)
    await touch('touchEnd')
    await check([0],false)

    for(const y of [200,742]){
      await row.evaluate((node,y)=>node.style.top=y-24+'px',y)
      await touch('touchStart',212,y)
      await first.waitFor()
      const hit=await page.evaluate(y=>{
        const item=document.elementFromPoint(212,y)
        return item.getAttribute('role')||item.nodeName
      },y)
      assert.equal(hit,y===200?'DIALOG':'menuitem')
      // Hold past the end of the old 850 ms suppression period.
      if(y>200)await page.waitForTimeout(910)
      await touch('touchEnd')
      await page.waitForTimeout(120)
      await check([0],true)
      if(y===200){
        assert.equal(await first.evaluate(node=>node===document.activeElement),true)
        await page.touchscreen.tap(21,68)
        await check([0],false)
      }else{
        // The row under the finger depends on the menu's row height.
        const under=await page.evaluate(y=>+document.elementFromPoint(212,y).textContent.match(/\d+/)[0],y)
        await page.touchscreen.tap(212,y)
        await check([0,under],false)
        expected.push(under)
      }
    }
    await session.detach()
    console.log('✓ 放手落在選單邊緣或按鈕都不會執行，下一次觸碰可以選取或關閉，拖動取消長按')
  }
  // Emulate WebKit's compatibility MouseEvent without a pointer id.
  await row.evaluate(node=>{
    node.dispatchEvent(new PointerEvent('pointerdown',{isPrimary:true,pointerId:42,pointerType:'touch',
      bubbles:true,button:0,clientX:212,clientY:200}))
    node.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:212,clientY:200}))
  })
  await first.waitFor()
  const swallowed=await first.evaluate(el=>{
    document.querySelector('#message').dispatchEvent(new PointerEvent('pointerup',{isPrimary:true,
      pointerId:42,pointerType:'touch',bubbles:true,clientX:212,clientY:200}))
    return !el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:212,clientY:200}))
  })
  assert.equal(swallowed,true)
  await check(expected,true)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await check([...expected,1],false)

  console.log('✓ 一般輕觸、滑鼠長按、原生選單事件、相容點擊、鍵盤選取與退出')
}finally{await browser.close();srv.close()}

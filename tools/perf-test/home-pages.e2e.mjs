// Home persistence, using the real mounted launcher in a disposable account.
// No production network, account, model or external storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const mode=process.env.PAGES_VARIANT||'phone', kit=process.env.CHECK_WEBKIT==='1';
const {page,browser,base,srv}=await localBrowser(mode==='wide'?{width:1024,height:768}:mode==='reduce'?{width:320,height:568}:{width:390,height:844},[],{mobileTouch:true});
const modules=[];
page.on('request',r=>{ if (/\/desk\/pages\.mjs/.test(r.url())) modules.push(r.url()) });
if (mode==='reduce') await page.emulateMedia({reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.name));

try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    if(sessionStorage.getItem('fixture-launcher'))return;
    sessionStorage.setItem('fixture-launcher','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      'warmth.home.duo':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'desk_fixture',login:'fixture',nick:'測試'}),
      'warmth.home.widgets':JSON.stringify({v:1,seq:7,list:[
        {id:'w5',k:'clock',sz:'s',p:0},{id:'w6',k:'note',sz:'s',p:0,c:{text:'初稿'}}]})
    }))localStorage.setItem(key,value);
  });
  page.setDefaultTimeout(20000);
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
    const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
    assert.ok(frame);
    await frame.waitForFunction(()=>window.WOS?.instance()?.canHoldMenu && document.querySelector('#hmroot'));
    return frame;
  }
  let home=await open();
  const harness=async()=>home.evaluate(()=>{
    const i=WOS.instance(), L='warmth.home.layout', W='warmth.home.widgets';
    const read=k=>JSON.parse(localStorage.getItem(k)),write=(k,obj)=>localStorage.setItem(k,JSON.stringify(obj));
    const note=()=>read(W)?.list?.find(x=>x.id==='w6')?.c?.text;
    const stateNote=()=>i.state.wl.find(x=>x.id==='w6')?.c?.text;
    const press=name=>window.dispatchEvent(new PageTransitionEvent(name,{persisted:true}));
    const turn=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const settle=async()=>{await turn();await new Promise(resolve=>setTimeout(resolve,310))};
    window.testDesk={i,L,W,read,write,note,stateNote,press,turn,settle};
  });
  await harness();
  const stored=()=>home.evaluate(()=>[localStorage.getItem(testDesk.L),localStorage.getItem(testDesk.W)])
  const original=await stored()
  const shape=()=>home.evaluate(()=>{
    const {L,wl,page,F}=testDesk.i.state
    return {L,wl:wl.map(w=>[w.id,w.p]),F,page}
  })
  const before=await shape()
  assert.equal(before.L.pages.length,2)
  const settle=()=>home.locator('.dk-pages').waitFor({state:'detached'})
  const visible=async()=>{
    await home.locator('.dk-pages .dk-pg').first().waitFor({timeout:8000})
    await home.waitForFunction(()=>document.querySelector('.dk-pages .dk-sheet')
      ?.getAnimations().every(a=>a.playState!=='running'))
  }
  const panel=async()=>{
    await home.evaluate(async()=>{
      const {i,turn}=testDesk
      if(!i.state.edit) i.setState({edit:true})
      await turn()
    })
    await home.locator('#hm-pages').click()
    await visible()
  }
  assert.deepEqual(modules,[])

  const firstPage=await home.evaluate(()=>testDesk.i.state.L.pages[0])
  assert.ok(firstPage.length>=4)
  const clean=()=>home.evaluate(()=>!testDesk.i.g && !document.getElementById('hmroot').style.scale && !document.querySelector('.dk-pages'))
  const xy=async id=>{
    const b=await home.locator('#hmgrid [data-app="'+id+'"] .tile').boundingBox()
    assert.ok(b,id)
    return {x:b.x+b.width/2,y:b.y+b.height/2}
  }
  const next=()=>home.evaluate(()=>testDesk.turn())
  await next()
  const a=await xy(firstPage[0]), b=await xy(firstPage[3])
  if (!kit && mode==='phone') {
    const cdp=await page.context().newCDPSession(page)
    const touch=(type,delta=0)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
      touchPoints:['End','Cancel'].includes(type)?[]:[
        {...a,id:1,x:a.x+delta},{...b,id:2,x:b.x-delta}
      ]})
    await touch('Start')
    await touch('Move',65)
    assert.equal(await home.evaluate(()=>testDesk.i.g?.mode),'pinch')
    await touch('Cancel')
    await next()
    assert.ok(await clean())
    await touch('Start')
    await touch('Move',13)
    await touch('End')
    await next()
    assert.ok(await clean())
    assert.deepEqual(modules,[])
    await touch('Start')
    await touch('Move',64)
    await touch('End')
    await cdp.detach()
  } else {
    await home.evaluate(async()=>{
      const root=document.getElementById('hmroot')
      const fire=(state,i,delta=0)=>root.dispatchEvent(new PointerEvent('pointer'+state,{
        pointerId:i,pointerType:'touch',isPrimary:i===1,clientX:i===1?50+delta:317-delta,
        clientY:465,bubbles:true,cancelable:true
      }))
      window.testDesk.fire=fire
      fire('down',1);fire('down',2)
      fire('move',1,72);fire('move',2,72)
      await testDesk.turn()
    })
    assert.equal(await home.evaluate(()=>testDesk.i.g?.mode),'pinch')
    if(mode==='reduce')assert.equal(await home.evaluate(()=>document.getElementById('hmroot').style.scale),'')
    await home.evaluate(()=>{testDesk.fire('up',1,72);testDesk.fire('up',2,72)})
  }
  await visible()
  assert.equal(modules.length,1)
  const cards=()=>home.locator('.dk-pages .dk-pg')
  const apply=()=>home.locator('.dk-pages .dk-foot .wk-btn')
  const reset=()=>home.locator('.dk-pages .dk-foot .wk-btn-ghost')
  const status=()=>home.locator('.dk-pages .dk-page-hint')
  await home.waitForFunction(()=>document.querySelector('.dk-page-hint')?.textContent)
  assert.match(await status().innerText(),/右緣/)
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.local.desktopHint.v1.pages')),'1')
  const moveFirst=()=>cards().first().locator('.dk-pg-bar button').last().click()
  const close=async()=>{await page.keyboard.press('Escape');await settle()}
  assert.ok(await reset().isHidden())
  assert.equal(await cards().count(),2)
  assert.equal(await home.locator('.dk-pg-mini :is(img,video,canvas,iframe,svg)').count(),0)
  assert.ok(!(await home.locator('.dk-pages').textContent()).includes('初稿'))
  assert.equal(await home.locator('.dk-pages').getByRole('dialog',{name:'桌面分頁'}).count(),1)
  assert.equal(await home.locator('.dk-pages .dk-sheet').evaluate(el=>
    el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().bottom<=innerHeight+1
    && el.querySelector('.dk-page-list').clientHeight>=120),true)
  assert.ok(await home.evaluate(()=>!testDesk.i.g && !document.getElementById('hmroot').style.scale))
  const grip=await cards().first().locator('.dk-pg-grip').boundingBox()
  const target=await cards().last().locator('[data-choose]').boundingBox()
  assert.ok(grip && target)
  const drag=async cancel=>{
    await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2)
    await page.mouse.down()
    await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:7})
    await home.locator('.dk-pg[data-moving]').waitFor({state:'attached'})
    if (cancel) await home.evaluate(()=>dispatchEvent(new Event('blur')))
    await page.mouse.up()
    assert.equal(await home.locator('.dk-pg:is([data-moving],[data-target])').count(),0)
  }
  await drag(true)
  assert.ok(await reset().isHidden())
  await drag(false)
  assert.ok(await reset().isVisible())
  assert.equal(await cards().last().locator('[data-choose]').getAttribute('aria-pressed'),'true')
  assert.deepEqual(await stored(),original)
  assert.deepEqual(await shape(),before)
  await reset().click()
  assert.ok(await reset().isHidden())
  assert.equal(await cards().first().locator('[data-choose]').evaluate(b=>b===document.activeElement),true)
  await page.keyboard.press('Shift+ArrowRight')
  assert.match(await status().innerText(),/第 2 頁/)
  await close()
  assert.deepEqual(await stored(),original)
  assert.deepEqual(await shape(),before)
  console.log('✓ Pinch and gesture cancellation, lazy load, private geometry, pointer reorder, keyboard reset and dismissal',mode)
  await panel()
  assert.equal(await status().textContent(),'')
  assert.ok(await status().isHidden())
  await moveFirst()
  assert.match(await status().innerText(),/第 2 頁/)
  await apply().click()
  await settle()
  const swapped=await shape()
  assert.deepEqual(swapped.L.pages,before.L.pages.slice().reverse())
  assert.deepEqual(swapped.L.dock,before.L.dock)
  assert.deepEqual(swapped.F,before.F)
  assert.equal(swapped.page,1)
  assert.deepEqual(swapped.wl,before.wl.map(([id])=>[id,1]))
  assert.equal(await home.evaluate(()=>testDesk.note()),'初稿')
  const [layout,widgets]=await stored()
  assert.deepEqual(JSON.parse(layout).L,swapped.L)
  assert.deepEqual(JSON.parse(widgets).list.map(w=>[w.id,w.p]),swapped.wl)
  await home.locator('.dk-snack button').click()
  await next()
  assert.deepEqual(await shape(),before)
  const undone=await stored()
  assert.deepEqual(JSON.parse(undone[0]).L,before.L)
  assert.equal(await home.evaluate(()=>testDesk.note()),'初稿')
  await panel()
  await cards().last().locator('[data-choose]').click()
  await apply().click()
  await settle()
  assert.deepEqual(await stored(),undone)
  assert.equal((await shape()).page,1)
  assert.equal(modules.length,1)
  console.log('✓ Both layout keys saved and undone. Jump without a write or second request')

  if (mode==='phone') {
    await panel()
    await moveFirst()
    // A tab can finish loading before the storage event arrives.
    const other=await home.evaluate(()=>{
      const {L,read,write}=testDesk
      write(L,{...read(L),fseq:read(L).fseq+16})
      return localStorage.getItem(L)
    })
    await apply().click()
    await settle()
    const after=await stored()
    assert.equal(after[0],other)
    assert.equal(after[1],undone[1])
    assert.equal(await home.evaluate(()=>testDesk.i._deskProblem),'conflict')
    await home.locator('#hm-pages').click()
    await home.locator('.dk-recovery').waitFor()
    await home.locator('.dk-recovery').getByRole('button',{name:'重新讀取'}).click()
    await home.locator('.dk-recovery .wk-btn').click()
    await home.locator('.dk').waitFor({state:'detached'})
    assert.deepEqual((await shape()).L,before.L)
    assert.deepEqual(await stored(),after)
    console.log('✓ A late update is preserved and can be reloaded without mixing versions')
    await panel()
    await moveFirst()
    await home.evaluate(()=>{
      const original=WOS.draftOwner
      try {
        WOS.draftOwner=()=>original()+'-switched'
        document.querySelector('.dk-pages .dk-foot .wk-btn').click()
      }finally{WOS.draftOwner=original}
    })
    await settle()
    assert.deepEqual(await stored(),after)
    assert.deepEqual((await shape()).L,before.L)
    await panel()
    await moveFirst()
    await home.evaluate(()=>document.dispatchEvent(new Event('wos:covered')))
    await settle()
    await home.evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')))
    assert.deepEqual(await stored(),after)
    assert.deepEqual((await shape()).L,before.L)
    assert.equal(await home.evaluate(()=>testDesk.i.state.libOn),false)
    console.log('✓ A background transition or account change discards a staged reorder')
    await panel()
    await moveFirst()
    await apply().click()
    await settle()
    home=await open()
    await harness()
    assert.deepEqual((await shape()).L,swapped.L)
    assert.deepEqual((await shape()).wl,swapped.wl)
    assert.equal(await home.evaluate(()=>testDesk.note()),'初稿')
    assert.equal(modules.length,1)
    console.log('✓ Page order, widget pages and note survive a real reload')
  }

  const fileTab=()=>home.locator('.dk-pages .dk-head button[aria-expanded]')
  const picker=()=>home.locator('.dk-layout input[type=file]')
  const readFile=data=>picker().setInputFiles({name:'home.json',mimeType:'application/json',
    buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data))})
  const asString=async download=>{
    const bytes=[]
    for await(const b of await download.createReadStream()) bytes.push(b)
    return Buffer.concat(bytes).toString('utf8')
  }
  await panel()
  await fileTab().click()
  await home.locator('.dk-layout:visible').waitFor()
  assert.ok(await home.locator('.dk-page-list').isHidden())
  assert.ok(await apply().isHidden())
  if (process.env.PAGE_SHOTS) {
    console.log("Edit bar",await home.locator('.hm-edit').evaluate(el=>[getComputedStyle(document.documentElement).getPropertyValue('--wos-s'),...Array.from(el.querySelectorAll('button'),b=>{const {x,y,width,height}=b.getBoundingClientRect();return [x,y,width,height].map(Math.floor)})]))
    await page.screenshot({path:process.env.PAGE_SHOTS+'-'+mode+(kit?'wk':'cr')+'.png',scale:'css'})
  }
  const pending=page.waitForEvent('download',{timeout:8500})
  await home.locator('.dk-layout .wk-btn-ghost').click()
  const download=await pending
  const json=await asString(download)
  assert.ok(!json.includes('初稿') && !json.includes('clockface'))
  const file=JSON.parse(json)
  assert.equal(file.format,'warmth-home-order')
  for(const w of file.widgets.list) assert.deepEqual(Object.keys(w).sort(),['id','k','p'])
  assert.deepEqual(Object.keys(file.layout).sort(),['F','L','sc','v'])
  console.log('✓ Exported only shelf geometry, folders and slot IDs')
  const state=await stored()
  const expect=async phrase=>{
    await home.waitForFunction(text=>document.querySelector('.dk-layout [role=status]')?.textContent.includes(text),phrase,{timeout:3500})
    assert.deepEqual(await stored(),state)
  }
  await readFile('{')
  await expect('無法讀取')
  // Some mobile file pickers temporarily background the WebView. A
  // selection delivered then must wait until this Home is visible again.
  const dim=on=>home.evaluate(on=>{
    if(on)Object.defineProperty(document,'hidden',{value:true,configurable:true})
    else delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  },on)
  await dim(true)
  await readFile(file)
  assert.doesNotMatch(await home.locator('.dk-layout [role=status]').innerText(),/相同/)
  await dim(false)
  await expect('相同')
  assert.equal(await picker().evaluate(p=>p.files.length),0)
  console.log('✓ File selection waits for the original visible window')
  const future=structuredClone(file)
  future.v++
  await readFile(future)
  await expect('無法讀取')
  const wrong=structuredClone(file)
  wrong.layout.L.pages[0][0]='no-such-installed-app'
  await readFile(wrong)
  await expect('不同')
  const dangers=structuredClone(file)
  dangers.layout.L.pages[0][0]='__proto__'
  await readFile(dangers)
  await expect('無法讀取')
  const missing=structuredClone(file)
  missing.widgets.list.pop()
  await readFile(missing)
  await expect('不同')
  assert.deepEqual(await stored(),state)
  console.log('✓ Rejected broken, future, inherited, unavailable and incomplete files without writes')
  // The 1.10.52 recovery file can contain fields with private widget data.
  // Restoring placement never restores its snapshot of these fields.
  const recovery=structuredClone(file)
  recovery.format='warmth-home'
  recovery.layout.L.pages.reverse()
  for (const slot of recovery.widgets.list) {
    slot.p=1-slot.p
    slot.c={text:'不可匯入的舊資料',img:'https://invalid.example/not-loaded.png'}
  }
  recovery.layout.L.dock.reverse()
  const old=await shape()
  await readFile(recovery)
  await home.locator('.dk-layout').waitFor({state:'hidden'})
  assert.deepEqual(await stored(),state)
  assert.deepEqual(await shape(),old)
  assert.match(await status().textContent(),/預覽中/)
  assert.ok(!(await home.locator('.dk-pages').textContent()).includes('不可匯入'))
  await reset().click()
  assert.ok(await reset().isHidden())
  await fileTab().click()
  await readFile(recovery)
  await apply().click()
  await settle()
  const confirm=await shape()
  assert.deepEqual(confirm.L,recovery.layout.L)
  assert.deepEqual(confirm.wl,recovery.widgets.list.map(w=>[w.id,w.p]))
  assert.equal(await home.evaluate(()=>testDesk.note()),'初稿')
  assert.ok(!(await stored()).join('').includes('不可匯入'))
  await home.locator('.dk-snack button').click()
  await next()
  assert.deepEqual(await shape(),old)
  assert.deepEqual(await stored(),state)
  console.log('✓ Recovery layout requires Apply, keeps the latest widget contents and supports Undo')

  const policy=await home.evaluate(async input=>{
    const {previewFile}=await import('./desk/pages.mjs')
    const {i}=testDesk, v=structuredClone(input)
    const first=v.layout.L.pages[0], top=first.splice(0,2,'fd431')
    if (top.some(k=>k.startsWith('fd'))) throw Error('fixture expects direct app icons')
    v.layout.F.fd431={n:'旅行',apps:top,look:{tone:'not-a-theme',opacity:-500}}
    const preview=previewFile(i,i.state,v)
    if (preview.error) throw Error(preview.error)
    const group=preview.F.fd431
    v.layout.L.dock.push('fd431')
    const duplicate=previewFile(i,i.state,v)
    v.layout.L.dock.pop()
    v.layout.F.fd431.apps[1]=top[0]
    const repeat=previewFile(i,i.state,v)
    return {group,duplicate:duplicate.error,repeat:repeat.error}
  },file)
  assert.equal(policy.duplicate,'invalid')
  assert.equal(policy.repeat,'invalid')
  assert.deepEqual(policy.group.look,{tone:'auto',opacity:30})
  console.log('✓ Folder membership unique, appearance bounded to the existing palette')

  // Check the same arrangement planner used in the view against the
  // mounted Home rules. No changes to its real state are needed.
  const batch=await home.evaluate(async()=>{
    const {movePage}=await import('./desk/pages.mjs')
    const {i}=testDesk
    const pages=[[1,2],[3],[4,5],[6],[7],[8,9]]
    const L={pages,dock:['stationary']}
    const wl=[1,2,3].map(n=>({id:'widget'+n,sz:'m',p:1}))
    const denied=[movePage(i,{L,wl},1,0)?.error,movePage(i,{L,wl},1,5)?.error]
    const full={L:{pages:[[1,2],Array.from({length:23},(_,n)=>n+3)],dock:[]},wl:[]}
    const overflow=movePage(i,full,1,0)
    let pairs=0
    for(let a=0;a<6;a++) for(let b=0;b<6;b++) {
      const src={L,wl:wl.slice(0,1)}, raw=JSON.stringify(src)
      const next=movePage(i,src,a,b)
      if (a===b || next.error) continue
      if (raw!==JSON.stringify(src) || next.L.dock.join()!=='stationary' ||
          next.L.pages[next.wl[0].p][0]!==3 || next.L.pages[next.selected][0]!==pages[a][0]
          || next.L.pages.flat().sort().join()!==pages.flat().sort().join()) throw Error('lost a slot')
      pairs++
    }
    return {denied,pairs,spill:overflow.spill,ids:overflow.L.pages.flat()}
  })
  assert.deepEqual(batch.denied,['fit','beyond'])
  assert.equal(batch.pairs,29)
  assert.equal(batch.spill,true)
  assert.deepEqual(batch.ids,[...Array.from({length:23},(_,n)=>n+3),1,2])
  const boundary=await home.evaluate(async()=>{
    const {layoutFile,previewFile}=await import('./desk/pages.mjs')
    const h=Object.create(testDesk.i)
    h.A={...h.A}
    const max=WarmthDesk.MAX_PAGES, last=max-1
    const pages=Array.from({length:max},(_,p)=>Array.from({length:p===last?h.cap(p,[]):2},(_,j)=>{
      const id='my_test_'+p+'_'+j
      h.A[id]={...h.A.forum,n:id}
      return id
    }))
    const moved=pages[0].pop(), displaced=pages[last].at(-1)
    pages[last].splice(3,0,moved)
    const original={L:h.norm({pages,dock:[]},[]),F:{},wl:[]}
    const file=layoutFile(h,original)
    const recovered=previewFile(h,original,JSON.parse(JSON.stringify(file)))
    const match=JSON.stringify(recovered.L)===JSON.stringify(original.L)
    file.layout.L.pages=[...file.layout.L.pages,[]]
    return {match,pages:original.L.pages.length,excess:previewFile(h,original,file).error,
      backfilled:original.L.pages[last-1].at(-1)===displaced && original.L.pages[last][3]===moved}
  })
  assert.deepEqual(boundary,{match:true,pages:64,excess:'invalid',backfilled:true})
  console.log('✓ A full last page reuses a free slot and the 64-page file imports unchanged')
  assert.deepEqual(errors,[])
  console.log('✓ Home capacity, widget rules, all 29 allowed slot moves, no missing or duplicate icons')
}finally{await browser.close();srv.close()}

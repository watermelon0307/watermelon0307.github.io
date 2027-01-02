// A keyboard should only enter controls on the one or two visible pages.
// Use the real Home document and renderer. No writes to an existing layout.
import assert from 'node:assert/strict'
import {withAngel} from '../check/angel-fixture.mjs'
await withAngel(async page=>{
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'))
  await home.waitForFunction(()=>window.WOS?.instance()?.canHoldMenu && document.getElementById('hmgrid'))
  const fixture=await home.evaluate(()=>{
    const i=WOS.instance(), all=Object.keys(i.A)
    const per=Math.min(8,Math.floor((all.length-4)/4))
    const dock=all.splice(0,3)
    const pages=[0,1,2,3].map(()=>all.splice(0,per))
    const folder={apps:[pages[0].pop(),all.pop()],n:'分頁測試'}
    pages[0].push('fd123')
    const sample=i.state.wl.find(w=>w.k==='clock')||i.state.wl[0]
    const wl=sample?[{...sample,p:0},{...sample,id:'w940',p:2}]:[]
    window.homeTest={pages,dock,per,folder}
    i.setState({L:{pages,dock},page:0,F:{fd123:folder},wl,edit:false})
    return {per,count:per*4,widgets:wl.length}
  })
  assert.ok(fixture.per>=4)
  assert.equal(fixture.widgets,2)
  const wait=async (p,wide=false)=>{
    await home.waitForFunction(([page,wide])=>WOS.instance().state.page===page &&
      document.getElementById('hmroot').offsetWidth===(wide?780:390) &&
      document.querySelector('[data-app="'+homeTest.pages[page][0]+'"]'),[p,wide])
  }
  // Try focusing even nodes that have a negative tabindex. The platform's
  // inert behavior must protect an icon while its exit animation is running.
  const read=()=>home.evaluate(()=>{
    const i=WOS.instance(), {L,page}=i.state
    const wide=document.getElementById('hmroot').offsetWidth===780
    const pages=L.pages.slice(page,page+(wide?2:1))
    const expected=new Set([...pages.flat(),...L.dock])
    const visible=[],leaks=[],first=document.activeElement
    const apps=[...document.querySelectorAll('#hmroot [data-app]')]
    for(const box of apps){
      const id=box.dataset.app, el=box.querySelector('.app')
      if(!el)continue
      if(!el.closest('[inert]')&&el.tabIndex>=0)visible.push(id)
      if(!expected.has(id)){
        el.focus({preventScroll:true})
        if(document.activeElement===el)leaks.push(id)
      }
    }
    for(const w of i.state.wl){
      const el=document.querySelector('[data-wg="'+w.id+'"]')
      if(!el)continue
      const on=w.p===page||wide&&w.p===page+1
      if(on===!!el.closest('[inert]'))leaks.push(w.id)
    }
    const add=document.querySelector('#hmgrid .addt')
    if(add&&!add.closest('[inert]')&&page+(wide?1:0)<3)leaks.push('add')
    first?.focus?.({preventScroll:true})
    const root=document.getElementById('hmgrid')
    return {leaks,expected:[...expected].sort(),visible:visible.sort(),grid:root.querySelectorAll('[data-app]').length,
      descendants:root.querySelectorAll('*').length}
  })
  const check=async(p,wide=false)=>{
    await wait(p,wide)
    const status=await read()
    console.log(p,wide?'wide':'phone',status.grid,'mounted icons,',status.descendants,'grid descendants,',status.leaks.length,'unexpected controls')
    assert.deepEqual(status.leaks,[])
    assert.deepEqual(status.visible,status.expected)
    return status
  }
  await wait(0)
  // The old layout can still be animating out when the renderer is
  // busy. Check the mounted window after the removal commit, not a
  // sleep measured from the first frame of the new layout.
  await home.waitForFunction(n=>{
    const h=WOS.instance()
    return !h._iconTimer && !h._iconDirty && document.querySelectorAll('#hmgrid [data-app]').length===n
  },fixture.per*2,{timeout:5000})
  const a=await check(0)
  assert.equal(a.grid,fixture.per*2)
  const go=async p=>{
    await home.getByRole('button',{name:'第 '+(p+1)+' 頁',exact:true}).click({timeout:7000})
    await wait(p)
  }
  await go(3)
  await check(3)
  await home.waitForFunction(n=>document.querySelectorAll('#hmgrid [data-app]').length===n,fixture.per*2)
  await go(2)
  await check(2)
  await go(1)
  await check(1)
  await go(0)
  await check(0)
  // Sweep across the whole layout and cover it in the same commit.
  // Finishing an old animation must not redraw an inactive Home.
  const rev=await home.evaluate(()=>new Promise(resolve=>{
    const h=WOS.instance()
    h.setState({page:3},()=>{
      document.documentElement.classList.add('wos-covered')
      document.dispatchEvent(new Event('wos:covered'))
      resolve(h.state.iconRevision||0)
    })
  }))
  await home.waitForTimeout(850)
  assert.equal(await home.evaluate(()=>WOS.instance().state.iconRevision||0),rev)
  await home.evaluate(()=>{
    document.documentElement.classList.remove('wos-covered')
    document.dispatchEvent(new Event('wos:uncovered'))
  })
  await home.waitForFunction(n=>document.querySelectorAll('#hmgrid [data-app]').length===n,fixture.per*2)
  await check(3)
  await go(0)
  await home.waitForFunction(n=>document.querySelectorAll('#hmgrid [data-app]').length===n,fixture.per*2)
  const removed=await home.evaluate(()=>{
    const h=WOS.instance(), {L,F}=h.state
    const pages=L.pages.map(a=>a.slice()), id=pages[0].shift()
    const f=F.fd123
    homeTest.pages=pages
    h.setState({L:{...L,pages},F:{fd123:{...f,apps:f.apps.concat(id)}}})
    return id
  })
  await home.waitForFunction(id=>WOS.instance().state.F.fd123.apps.includes(id),removed)
  await check(0)
  await home.waitForFunction(id=>!document.querySelector('[data-app="'+id+'"]'),removed)
  await page.setViewportSize({width:1024,height:768})
  await wait(0,true)
  await home.waitForFunction(()=>!document.querySelector('[data-app="'+homeTest.pages[1][0]+'"]').closest('[inert]'))
  await check(0,true)
  await page.setViewportSize({width:390,height:844})
  await wait(0)
  await home.waitForFunction(()=>document.querySelector('[data-app="'+homeTest.pages[1][0]+'"]').closest('[inert]'))
  await check(0)
  await home.locator('[data-app=fd123] .app').first().focus()
  await page.keyboard.press('Enter')
  await home.waitForFunction(()=>WOS.instance().state.fo==='fd123')
  console.log('✓ Four pages, keyboard, dock, widgets, folder, removed icons and tablet rotation')
},{width:390,height:844})

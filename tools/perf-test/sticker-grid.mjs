import assert from 'node:assert/strict'

export async function verifyStickerGrid(page,chat,n) {
  assert.ok(Number.isInteger(n)&&n>=500&&n<=10000)
  await page.evaluate(n=>{
    const db=YWVecMemApp.db
    db.tx(()=>{
      db.run("INSERT INTO sticker_cats(id,name,sort,created_at) VALUES('book','星球',7,1)")
      const image='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
      for(let i=1;i<=n;i++)db.run("INSERT INTO stickers_ai(id,name,url,meaning,created_at,cat_id) VALUES(?,?,?,'',?,'book')",
        'star_'+i,'Star '+String(i).padStart(5,'0'),image,i)
    })
  },n)
  await chat.evaluate(()=>{
    const api=WOS.api
    window.libraryReads=[]
    WOS.api=async function(url) {
      const result=await api.apply(this,arguments)
      if(url==='/api/sticker-lib'||url.startsWith('/api/sticker-lib?known='))
        libraryReads.push({known:url.includes('known='),changed:!result.unchanged,count:result.stickers?.length||0})
      return result
    }
  })
  const menu=chat.locator('.sp-mgr'),grid=menu.locator('[data-grid]'),cells=grid.locator('.sp-cell')
  const nextFrame=()=>chat.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  await chat.locator('.stkbtn[aria-label*="表情包"]').click()
  await chat.locator('.stkt [aria-label*="全部 '+n+' "]').click()
  await chat.locator('.stkc[aria-label^="整理我的"]').click()
  await menu.locator('[data-x="mcat"][data-v="book"]').click()
  await cells.first().waitFor()
  await nextFrame()
  // Hiding an open manager must suspend its scroll and image callbacks.
  // On resume it checks freshness, catching edits in other windows.
  await chat.evaluate(()=>window.dispatchEvent(new Event('wos:cover')))
  await chat.waitForFunction(()=>![...document.querySelectorAll('.sp-grid [data-stk-src]')].some(i=>i.style.getPropertyValue('--stk-image')))
  await chat.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')))
  await chat.waitForFunction(()=>libraryReads.some(r=>r.known))
  const reads=await chat.evaluate(()=>libraryReads)
  assert.ok(reads.some(r=>!r.known&&r.count===n))
  assert.ok(reads.every(r=>r.changed?r.count===n:r.known&&!r.count))
  console.log('manager refresh',reads)
  const open=await grid.evaluate(g=>[g.querySelectorAll('[data-id]').length,g.querySelectorAll('*').length,g.scrollHeight,g.clientHeight])
  await menu.locator('[data-x="cset"]').click()
  const sheet=chat.locator('.sp-cset'),strip=sheet.locator('[data-covs]')
  await strip.locator('.sp-cv').first().waitFor()
  const covers=await strip.evaluate(g=>[g.querySelectorAll('[data-x=cov]').length,g.querySelectorAll('*').length,g.scrollWidth,g.clientWidth])
  console.log('grid, covers [buttons, nodes, extent, viewport]',open,covers)
  assert.ok(open[0]<=80&&open[2]>open[3]*30)
  assert.ok(covers[0]<=36&&covers[2]>covers[3]*30)
  // End, Home and native scrolling must reach real items at both ends.
  await strip.locator('[data-v=""]').press('End')
  await chat.waitForFunction(n=>document.activeElement.dataset.v==='star_'+n,n)
  await strip.locator('[data-v="star_'+n+'"]').click()
  await strip.locator('[data-v="star_'+n+'"]').press('Home')
  await chat.waitForFunction(()=>document.activeElement.matches('.sp-cv[data-v=""]'))
  await strip.evaluate(g=>{g.scrollLeft=g.scrollWidth})
  await strip.locator('[aria-pressed=true][data-v="star_'+n+'"]').waitFor()
  await sheet.locator('button[data-x=close]').click()
  await sheet.waitFor({state:'detached'})

  const pick=menu.locator('[data-x=pick]')
  const first=grid.locator('[data-id="star_1"]')
  const last=grid.locator('[data-id="star_'+n+'"]')
  await pick.click()
  await first.click()
  await first.press('End')
  await chat.waitForFunction(n=>document.activeElement.dataset.id==='star_'+n,n)
  await last.click()
  assert.equal(await last.getAttribute('aria-pressed'),'true')
  assert.ok(await cells.count()<=80)
  await last.press('ArrowUp')
  await chat.waitForFunction(n=>document.activeElement.dataset.id==='star_'+(n-4),n)
  await grid.evaluate(g=>{g.scrollTop=0})
  await first.waitFor()
  assert.equal(await first.getAttribute('aria-pressed'),'true')
  assert.match(await menu.locator('[data-seln]').textContent(),/ 2 /)
  // Rendering a filtered list must not change the selection or the editor.
  const input=menu.locator('[data-q]')
  await input.fill('star 00')
  await input.fill('Star 00002')
  await chat.waitForFunction(()=>document.querySelectorAll('.sp-mgr [data-id]').length===1)
  assert.equal(await cells.first().getAttribute('data-id'),'star_2')
  await cells.first().click()
  await input.fill('')
  await first.waitFor()
  await menu.locator('[data-x=selall]').click()
  assert.ok((await menu.locator('[data-seln]').textContent()).includes(' '+n+' '))
  await grid.evaluate(g=>{g.scrollTop=g.scrollHeight})
  await last.waitFor()
  assert.equal(await last.getAttribute('aria-pressed'),'true')
  const bottom=await grid.evaluate(g=>g.scrollTop)
  assert.ok(bottom>open[3]*20)
  await pick.click()
  await nextFrame()
  // Removing the selection toolbar can make more rows fit. Keep the last
  // sticker visible and preserve the offset unless clamped by the height.
  assert.ok(await grid.evaluate((g,top)=>Math.abs(Math.min(g.scrollHeight-g.clientHeight,top)-g.scrollTop)<3,bottom))
  assert.ok(await last.evaluate(button=>{
    const r=button.getBoundingClientRect(),panel=button.closest('.xp-panel').getBoundingClientRect()
    return r.top>=panel.top && r.bottom<=Math.min(innerHeight,panel.bottom)+1
  }))
  await last.click()
  const editor=chat.locator('.sp-ed')
  assert.equal(await editor.locator('[data-n]').inputValue(),'Star '+String(n).padStart(5,'0'))
  await editor.locator('button[data-x=close]').first().click()
  await editor.waitFor({state:'detached'})
  await menu.locator('button[data-x=close]').click()
  await menu.waitFor({state:'detached'})
  console.log('PASS all '+n+' selectable, distant cover, keyboard, selection, search and editor')
}

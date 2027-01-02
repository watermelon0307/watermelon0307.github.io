// Synthetic data in the real local DB. Follow the Home search handoff into
// a virtualised thread and observe the visible rows, not just a navigation.
import assert from 'node:assert/strict'
import {withAngel} from '../check/angel-fixture.mjs'

const width = Number(process.env.JUMP_WIDTH || 390)
const reduced = process.env.JUMP_REDUCED === '1'
const setup = async page => {
  await page.emulateMedia({reducedMotion: reduced ? 'reduce':'no-preference'})
}
await withAngel(async page=>{
  page.setDefaultTimeout(30000)
  await page.evaluate(()=>{
    const db=YWVecMemApp.db,at=sim.now
    angelAdd('coast',{proactiveOff:true})
    db.run('UPDATE characters SET name=? WHERE id=?','澄海','coast')
    db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at) VALUES('trip','direct','澄海',?,?,?)",
      JSON.stringify(['coast']),at,at+2000)
    db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<820)
      INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
      SELECT 'post'||n,'trip','user','text','旅行日記 '||n,?+n FROM seq`,at)
    for(const [n,id,text] of [[840,'hill','在山巔等日出。'],[850,'sea','我帶相機，去拍清晨的海浪！']])
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'trip','coast','text',?,?)",id,text,at+n)
  })
  const frame = name => page.frameLocator('.wos-win.top[data-page="'+name+'"] iframe').first()
  const home = frame('Home'), chat = frame('Main')
  await home.locator('.hl-btn[aria-label*="App"]').click()
  await home.locator('.hl-choice[data-find=messages]').click()
  await home.locator('.hl-pane.on input').fill('海浪')
  await home.locator('.hl-hit').filter({hasText:'我帶相機'}).click()
  const fromSearch=chat.locator('#msglist .xo-flash').filter({hasText:'我帶相機'}).first()
  await fromSearch.waitFor()
  const room=await (await chat.locator('#msglist').elementHandle({state:'attached'})).ownerFrame()
  assert.ok(room)
  await room.evaluate(()=>{
    const history = window.highlightLog = []
    const ids = new WeakMap()
    let serial = 0
    function note() {
      const view = document.getElementById('msglist')
      if (!view) return
      const log = []
      for (const el of view.querySelectorAll('.xo-flash')) {
        if (!ids.has(el)) ids.set(el, ++serial)
        const box = el.getBoundingClientRect(), bounds = view.getBoundingClientRect()
        log.push([ids.get(el),el.textContent.includes('海浪')?'sea':el.textContent.includes('山巔')?'hill':'other',
          box.bottom > bounds.top && box.top < bounds.bottom && box.height > 0])
      }
      if (JSON.stringify(log)!==JSON.stringify(history.at(-1)?.rows))
        history.push({time:Math.round(performance.now()),rows:log})
    }
    note()
    new MutationObserver(note).observe(document,{subtree:true,attributes:true,attributeFilter:['class'],childList:true})
  })
  const log=()=>room.evaluate(()=>highlightLog)
  try {
    await room.waitForFunction(()=>highlightLog.some(e=>e.rows.some(a=>a[1]==='sea'&&a[2])))
    // A second destination replaces the first highlight. It must not
    // leave an earlier animated shell in the same conversation.
    await room.evaluate(()=>WOS.instance().__xops.jump('hill'))
    await room.waitForFunction(()=>highlightLog.at(-1)?.rows.some(a=>a[1]==='hill'&&a[2]))
    const atHill=await room.evaluate(()=>[...document.querySelectorAll('#msglist .xo-flash')].length)
    assert.equal(atHill,1, 'old and current highlights visible together')
    await room.evaluate(()=>WOS.instance().__xops.jump('sea'))
    await room.waitForFunction(()=>highlightLog.at(-1)?.rows.some(a=>a[1]==='sea'&&a[2]))
    const duration=await room.evaluate(async()=>{
      const now=performance.now(), inst=WOS.instance()
      const delay=ms=>new Promise(ok=>setTimeout(ok,ms))
      await delay(1080)
      inst.__xops.jump('sea')
      await delay(1120)
      return {elapsed:Math.round(performance.now()-now),active:document.querySelectorAll('#msglist .xo-flash').length}
    })
    assert.equal(duration.active,1,'a previous expiry cannot clear a repeat jump')
    await chat.locator('#msglist .xo-flash').waitFor({state:'detached'})
    await room.evaluate(()=>WOS.instance().__xops.jump('hill'))
    await chat.locator('#msglist .xo-flash').filter({hasText:'山巔'}).waitFor()
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>WarmthOS.depth===0)
    if(!room.isDetached())await room.waitForFunction(()=>!document.querySelector('#msglist .xo-flash'))
    console.log('✓ Single visible search destination, repeated jump, timed dismissal and background cleanup',width,reduced)
  } catch (err) {
    if(!room.isDetached()) console.log('Highlight transitions',JSON.stringify((await log()).slice(-14)),await room.evaluate(()=>[
      document.hidden, WOS.instance().state.view, WOS.instance().state.who,document.getElementById('msglist')?.clientHeight,document.querySelectorAll('#msglist [data-xmid]').length,
      !!document.querySelector('.xm-peek'),!!WOS.instance().__xops,document.querySelector('div.wos-toast')?.textContent?.slice(0,90)
    ]))
    throw err
  }
},{width,height:width>650?770:812},setup)

// A late row layout can occur after an animation frame, just before paint.
// Sample the same resize delivery as the chat, then let a full frame pass.
import assert from 'node:assert/strict'

export async function verifySizing(page,frame,baseline){
  const list=frame.locator('#msglist')
  await list.click({trial:true})
  await frame.evaluate(async()=>{
    await document.fonts.ready
    WOS.chatScroll.force()
  })
  await frame.waitForFunction(()=>WOS.chatScroll.atLatest()&&Math.abs(WOS.chatScroll.state().gap)<=1)
  const edge=()=>list.evaluate(n=>n.hasAttribute('data-chat-edge'))
  if(!baseline)await frame.waitForFunction(()=>document.querySelector('#msglist[data-chat-edge]'))
  const measure=async growth=>frame.evaluate(async growth=>{
    const el=document.getElementById('msglist')
    const node=Array.from(el.children).filter(x=>x.classList.contains('cr-row')).at(-1)
    if(!node||node.hasAttribute('data-window-mid'))throw Error('Latest bubble not mounted')
    const tick=()=>new Promise(done=>requestAnimationFrame(done))
    for(let i=0;i<4;i++)await tick()
    const state=()=>({stick:WOS.chatScroll.atLatest(),height:el.scrollHeight,
      gap:Math.round(el.scrollHeight-el.clientHeight-el.scrollTop),top:Math.round(el.scrollTop)})
    const before=state()
    const first=await new Promise((resolve,reject)=>{
      const limit=setTimeout(()=>{ro.disconnect();reject(Error('resize not observed'))},8000)
      let armed=false
      const ro=new ResizeObserver(()=>{
        if(!armed){
          requestAnimationFrame(()=>{
            armed=true
            if(!growth)node.style.removeProperty('min-height')
            else node.style.setProperty('min-height',(node.offsetHeight+growth)+'px','important')
          })
          return
        }
        clearTimeout(limit)
        ro.disconnect()
        resolve(state())
      })
      ro.observe(node)
    })
    await tick()
    await tick()
    return {before,first,settled:state()}
  },growth)
  const reports=[]
  for(const growth of [350,0,77,0]){
    const r=await measure(growth)
    reports.push(r)
    assert(r.before.stick && Math.abs(r.before.gap)<=1)
    assert(growth?r.first.height-r.before.height>=growth-1:r.first.height<r.before.height)
    assert(r.first.stick)
    assert(r.settled.stick && Math.abs(r.settled.gap)<=1)
  }
  const gap=reports.map(r=>r.first.gap)
  console.log('Latest gap before paint',JSON.stringify(gap))

  // A press may turn into a pan or selection. Do not move the list
  // under the reader's finger even when the last row grows.
  const bounds=await list.boundingBox()
  await page.mouse.move(bounds.x+bounds.width*.49,bounds.y+bounds.height*.36)
  await page.mouse.down()
  if(!baseline)assert.equal(await edge(),false)
  const held=await measure(128)
  await page.mouse.up()
  console.log('Press offsets before and after resize',held.before.top,held.first.top,held.settled.top)
  if(!baseline){
    assert.ok(Math.abs(held.first.top-held.before.top)<2&&held.first.gap>=126)
    assert.ok(Math.abs(held.settled.top-held.before.top)<2)
  }
  await frame.waitForFunction(()=>WOS.chatScroll.atLatest()&&Math.abs(WOS.chatScroll.state().gap)<=1)
  await measure(0)

  // A reader who has moved up by one wheel notch stays put on a resize.
  if(process.env.CHECK_WEBKIT==='1'){
    // Mobile WebKit has no wheel input. Exercise the OS keyboard route.
    await list.evaluate(el=>{el.tabIndex=0;el.focus({preventScroll:true})})
    await page.keyboard.press('ArrowUp')
    await page.waitForTimeout(850)
  }else await page.mouse.wheel(0,-35)
  await frame.waitForFunction(()=>!WOS.chatScroll.atLatest()&&WOS.chatScroll.state().gap>5)
  assert.equal(await edge(),false)
  const reading=await measure(350)
  assert(!reading.first.stick&&!reading.settled.stick)
  assert.ok(Math.abs(reading.first.top-reading.before.top)<2&&Math.abs(reading.settled.top-reading.before.top)<2)
  await measure(0)
  await page.waitForTimeout(650)
  const still=await list.evaluate(n=>({top:n.scrollTop,stick:WOS.chatScroll.atLatest()}))
  assert.equal(still.stick,false)
  assert.ok(Math.abs(still.top-reading.before.top)<2)
  if(!baseline)assert(gap.every(v=>Math.abs(v)<=1),'Latest message should stay visible on the resize paint')
  console.log(baseline?'Measured original layout':'✓ Native press, release and short manual scroll retained through late row resize')
  return {gap,press:held.first.top-held.before.top,reading:reading.first.top-reading.before.top}
}

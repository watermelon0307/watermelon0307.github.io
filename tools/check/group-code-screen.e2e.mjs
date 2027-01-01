// Test loaded code, not a screenshot of the group list. No microphone,
// paid model or real account is required to open the lobby.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

const legacy=process.env.GROUP_OLD_DESKTOP==='1'
await withAngel(async page=>{
  if(legacy)await page.evaluate(()=>{delete window.WarmthGroupCode})
  page.setDefaultTimeout(30000)
  const loads={turns:[],call:[]}
  await page.route(/\/os\/group-(turns|call)\.mjs(?:[?#].*)?$/,async route=>{
    const request=route.request(),part=request.url().includes('group-turns')?'turns':'call'
    const target=loads[part]
    target.push(request.frame()===page.mainFrame()?'desktop':'app')
    if(target.length===1)return route.fulfill({status:503,contentType:'text/javascript',body:''})
    return route.continue()
  })
  await page.evaluate(()=>{
    for(const name of ['曉嵐','木禾'])angelAdd(name,{proactiveOff:true})
    YWVecMemApp.db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES('books','group','讀書會',?,?,?,?,?)",
      JSON.stringify(['曉嵐','木禾']),JSON.stringify({nicknames:{'曉嵐':'小文','木禾':'小文'}}),sim.now,sim.now,sim.now)
    sessionStorage.setItem('warmth.group.open','books')
  })
  async function open(name){
    await page.evaluate(key=>WarmthOS.nav(key+'.html',{}),name)
    const tag=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe')
    return (await tag.elementHandle()).contentFrame()
  }
  const group=await open('Group')
  const restore=group.locator('[data-room-reload]')
  await restore.waitFor({state:'visible'})
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.group.open')),'books')
  await restore.click()
  await group.waitForFunction(()=>GR.S.view==='room'&&GR.S.conv?.id==='books'&&!GR.S.loading)
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.group.open')),null)
  assert.ok(await group.evaluate(async()=>{
    const a=await GR.groupTurns()
    return top.WarmthGroupCode ? a.roster===(await top.WarmthGroupCode.turns()).roster :
      a.roster===(await GR.groupTurns()).roster
  }))
  const source=legacy?'app':'desktop'
  assert.deepEqual(loads,{turns:[source,source],call:[]})
  await page.evaluate(()=>sessionStorage.setItem('warmth.gcall.conv','books'))
  const lobby=await open('GroupCall')
  await lobby.locator('[data-c="reload"]').click()
  await lobby.locator('[data-c="start"]').waitFor({state:'visible'})
  if(legacy){
    assert.deepEqual(loads,{turns:['app','app','app'],call:['app','app']})
    assert.equal(await page.evaluate(()=>sim.calls),0)
    console.log('✓ New group windows recover failed imports even on a previous desktop')
    return
  }
  const check=await page.evaluate(async()=>{
    const {lines}=await api('conversations/books/group-call/gc_first_call')
    return {lines,calls:sim.calls,active:!!localStorage.getItem('warmth.gcall.open')}
  })
  assert.deepEqual(check,{lines:[],calls:0,active:false})
  assert.deepEqual(loads,{turns:['desktop','desktop'],call:['desktop','desktop']})
  console.log('✓ Group and call lobby recover in place and share verified module instances with the desktop')
})

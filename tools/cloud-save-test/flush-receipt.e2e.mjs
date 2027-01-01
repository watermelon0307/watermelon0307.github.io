// Disposable loopback account, PostgreSQL and browser storage. Trigger a
// real local write inside snapshot(), then wait through its debounce window.
import assert from 'node:assert/strict'
import { createAccount, withDevices } from './live-devices.mjs'
const who=await createAccount()
await withDevices(async open=>{
  // Make the startup race reproducible even on a fast loopback. Hold
  // only the first version-list request. GoTrue, RLS, the response body
  // and both later commits remain the actual local services.
  const phone=process.argv.includes('--webkit')
  let release,entered
  const gate=new Promise(resolve=>{release=resolve})
  const firstRead=new Promise(resolve=>{entered=resolve})
  let delayed=false
  const intercept=async(_route,path)=>{
    if(path==='/rest/v1/rpc/warmth_save_commit'&&!delayed){
      // The shell can receive an iframe's notification after this value
      // was captured. Only delay the notification, not the physical write.
      delayed=await a.page.evaluate(()=>{
        const key='warmth.receipt.delaytest',newValue=localStorage.getItem(key)
        window.dispatchEvent(new StorageEvent('storage',{key,newValue,storageArea:localStorage}))
        return newValue==='written'
      })
    }
    if(path==='/rest/v1/rpc/warmth_save_list'){
      entered()
      await gate
    }
    return false
  }
  const a=await open(who.first,{phone,width:phone?390:1180,intercept})
  let deadline
  try {
    await Promise.race([firstRead,new Promise((_,reject)=>{
      deadline=setTimeout(()=>reject(Error('No startup metadata read')),10000)
    })])
  } finally { clearTimeout(deadline) }
  await a.page.exposeFunction('releaseInitialCheck',release)
  const hits=method=>a.requests.filter(r=>r.path.includes('/rpc/warmth_save_'+method)).length
  const first=await a.page.evaluate(async()=>{
    localStorage.setItem('warmth.receipt.delaytest','written')
    const local=__yuwenLocal,normal=local.flush,mark=window.__yuwenDirty
    let called=0
    window.__yuwenDirty=function(file){++called;return mark(file)}
    local.flush=async function(...args){
      local.flush=normal
      const db=YWVecMemApp.db
      db.run("INSERT INTO todos(id,title,created_by,created_at) VALUES(?,?,?,?)",'td_save_1','歸檔','user',Date.now())
      return normal.apply(this,args)
    }
    try {
      const enabled=YWCloud.enable()
      await window.releaseInitialCheck()
      await enabled
    }
    finally { local.flush=normal;window.__yuwenDirty=mark }
    const {state,cloud}=YWCloud.status()
    // A later same-window notice receipt is not a database write.
    localStorage.setItem('warmth.notice.seen','["receipt-test"]')
    return {called,state,rev:cloud?.rev,at:Date.now()}
  })
  assert.ok(delayed)
  assert.ok(first.called>0)
  assert.equal(first.state,'idle')
  assert.equal(first.rev,1)
  const reads=hits('list')
  assert.equal(reads,1,'enabling should adopt the pending startup check')
  assert.equal(hits('commit'),1)
  await a.page.waitForFunction(at=>Date.now()-at>8500,first.at)
  assert.equal(hits('list'),reads,'the accepted write should no longer trigger a save check')
  assert.equal(hits('commit'),1)
  assert.equal((await a.status()).cloud.rev,1)
  console.log('✓ Snapshot covered its own flush. No automatic recheck or extra revision after 8 seconds.')

  // A write which comes after the next snapshot is different. It must
  // survive the first commit and be uploaded to a new revision.
  let inserted=false
  a.intercept=async (route,path)=>{
    if(inserted||!path.includes('/rpc/warmth_save_commit'))return false
    inserted=true
    await a.page.evaluate(async()=>{
      YWVecMemApp.db.run("INSERT INTO todos(id,title,created_by,created_at) VALUES(?,?,?,?)",'td_save_3','整理日曆','user',Date.now())
      await __yuwenLocal.flush()
    })
    return false
  }
  const after=await a.page.evaluate(async()=>{
    YWVecMemApp.db.run("INSERT INTO todos(id,title,created_by,created_at) VALUES(?,?,?,?)",'td_save_2','裁紙','user',Date.now())
    await YWCloud.syncNow()
    const {state,cloud}=YWCloud.status()
    return [state,cloud.rev]
  })
  assert(inserted)
  assert.deepEqual(after,['pending',2])
  await a.page.waitForFunction(()=>YWCloud.status().cloud?.rev===3&&YWCloud.status().state==='idle',null,{timeout:30000})
  assert.equal(hits('commit'),3)
  assert.equal(await a.page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM todos WHERE id IN ('td_save_1','td_save_2','td_save_3')").n),3)
  console.log('✓ A further edit while committing stayed pending and auto-synced to a third revision.')

  // A real change of settings during an upload must not get coalesced
  // with the previous snapshot either. Opening the notice stores a receipt.
  let read=false
  a.intercept=async (route,path)=>{
    if(read||!path.includes('/rpc/warmth_save_commit'))return false
    read=await a.page.evaluate(async()=>{
      const old=localStorage.getItem('warmth.notice.seen')
      await YWNotice.open()
      return old!==localStorage.getItem('warmth.notice.seen')
    })
    return false
  }
  const result=await a.page.evaluate(async()=>{
    YWVecMemApp.db.run("UPDATE todos SET title=? WHERE id=?",'整理行事曆','td_save_3')
    await YWCloud.syncNow()
    const {state,cloud}=YWCloud.status()
    return [state,cloud.rev]
  })
  assert(read)
  assert.deepEqual(result,['pending',4])
  await a.page.waitForFunction(()=>YWCloud.status().cloud?.rev===5&&YWCloud.status().state==='idle',null,{timeout:30000})
  assert.equal(hits('commit'),5)
  assert.equal(await a.page.evaluate(()=>YWVecMemApp.db.get("SELECT title FROM todos WHERE id='td_save_3'").title),'整理行事曆')
  console.log('✓ Opening a notice during the fourth upload scheduled a fifth revision and preserved the edit.')
})

import assert from 'node:assert/strict'

// Called only in the temporary, network-isolated browser used for classic views.
// The source of the posts and cursors is the app's own local SQLite database.
export async function seedClassicSocial(page) {
  await page.evaluate(async()=>{
    const native=window.fetch
    window.socialRequests=[]
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href)
      if(url.pathname.startsWith('/api/angel/'))window.socialRequests.push(url.pathname+url.search)
      return native.call(window,input,init)
    }
    for(let i=0;i<33;i++){
      const res=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({content:'簷下測試信箋 '+String(i).padStart(2,'0')})})
      if(!res.ok)throw Error('seed '+res.status)
    }
  })
}
export async function verifyClassicSocial(page,go,matches) {
  const content=page.locator('#root .page.angel')
  const locate=async word=>page.waitForFunction(word=>document.querySelector('#root .page.angel')?.textContent.includes(word),word)
  await matches('/feed/me','我的主頁')
  await locate('簷下測試信箋 32')
  assert.equal((await content.textContent()).match(/簷下測試信箋 /g)?.length,30)
  const older=content.getByRole('button',{name:'載入更多',exact:true})
  await older.click()
  await locate('簷下測試信箋 00')
  assert.equal((await content.textContent()).match(/簷下測試信箋 /g)?.length,33)
  assert.equal(await older.count(),0)
  const calls=await page.evaluate(()=>socialRequests.filter(path=>path.startsWith('/api/angel/posts?tab=mine')))
  assert.equal(calls.filter(url=>url.includes('&beforeId=')).length,1)
  console.log('Profile first-page reads',calls.filter(url=>!url.includes('&before=')).length)
  for(const [path,title] of [['/feed/saved','收藏庫'],['/feed/notes','通知中心'],
    ['/feed/clubs','興趣社團'],['/feed/messages','訊息中心'],['/feed/settings','設定與管理'],
    ['/feed/explore','探索話題'],['/feed','動態廣場']]){
    await go(path)
    await matches(path,title)
    await locate(title)
  }
  await locate('簷下測試信箋 32')
  console.log('PASS classic ANGEL.NET profile, 33 saved local posts, pagination, eight views')
}

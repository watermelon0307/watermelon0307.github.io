// 珍藏資料館
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage()
  const errors=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto(base+'/os/Favorites.html')
  const legacy={id:'old',text:'舊版收藏',at:1234567890,charName:'小雪',note:'以前的備註'}
  await page.evaluate(row=>localStorage.setItem(WarmthFavorites.KEY,JSON.stringify([row])),legacy)
  await page.reload()
  const add=await page.evaluate(()=>{
    const f=WarmthFavorites
    return ['m_1','m_2','m_1'].map(messageId=>!!f.add({messageId,charId:'c1',charName:'林',text:'同一句',kind:'voice',raw:'〔輕笑〕同一句',at:1234567890}))
  })
  assert.deepEqual(add,[true,true,false])
  await page.click('#ar-open')
  const rows=page.locator('#ar-list article')
  assert.equal(await rows.count(),3)
  await rows.last().getByText('整理').click()
  assert.equal(await page.inputValue('[name=note]'),'以前的備註')
  await page.fill('[name=folder]','夏日')
  await page.fill('[name=tags]','旅行、日記，旅行')
  await page.fill('[name=date]','2026-06-19')
  await page.fill('[name=note]','<em>海邊</em>')
  await page.click('#ar-list [type=submit]')
  await page.reload()
  await page.click('#ar-open')
  const view=mode=>page.click('#ar-views [data-view="'+mode+'"]')
  await rows.last().locator('input[type=checkbox]').check()
  await view('timeline')
  assert.deepEqual(await page.locator('#ar-list h3').allTextContents(),['2026-06-19',await page.evaluate(()=>new Date(1234567890).toLocaleDateString('sv-SE'))])
  assert.equal(await rows.first().getAttribute('data-id'),'old')
  assert.ok(await rows.first().locator('input[type=checkbox]').isChecked())
  await rows.first().getByText('整理').click()
  await page.fill('[name=note]','未儲存資料')
  await view('cards')
  assert.equal(await page.inputValue('[name=note]'),'未儲存資料')
  assert.ok(await rows.last().locator('input[type=checkbox]').isChecked())
  await rows.getByText('取消',{exact:true}).click()
  await page.selectOption('#ar-folder','夏日')
  await page.fill('#ar-search','旅行')
  await view('timeline')
  assert.equal(await page.locator('#ar-list h3').count(),1)
  assert.equal(await page.inputValue('#ar-folder'),'夏日')
  assert.equal(await page.inputValue('#ar-search'),'旅行')
  await view('cards')
  assert.ok(await page.locator('#archive').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await page.setViewportSize({width:900,height:900})
  await page.fill('#ar-search','')
  await page.selectOption('#ar-folder','')
  assert.equal(await rows.evaluateAll(els=>els[0].offsetTop===els[1].offsetTop),true)
  await page.setViewportSize({width:390,height:844})
  await view('list')
  await page.selectOption('#ar-folder','夏日')
  console.log('✓ timeline, date groups, card layout, selection, unsaved note, filters')
  assert.equal(await rows.count(),1)
  assert.equal(await rows.locator('em').count(),0)
  await page.selectOption('#ar-folder','')
  for(const term of ['旅行','海邊','小雪','2026-06-19','舊版']){
    await page.fill('#ar-search',term)
    assert.equal(await rows.count(),1)
  }
  await page.click('#ar-close')
  const stored=await page.evaluate(()=>WarmthFavorites.list())
  assert.deepEqual(stored.at(-1),{...legacy,folder:'夏日',tags:['旅行','日記'],note:'<em>海邊</em>',date:'2026-06-19'})
  assert.equal(stored[0].raw,'〔輕笑〕同一句')
  await page.click('#ar-open')
  await page.fill('#ar-search','')
  await page.click('#ar-all')
  assert.equal(await rows.locator(':checked').count(),3)
  await page.fill('#ar-search','同一句')
  assert.ok(await page.isDisabled('#ar-remove'))
  await page.click('#ar-all')
  page.once('dialog',d=>d.accept('語音盒'))
  await page.click('#ar-move')
  await page.selectOption('#ar-folder','語音盒')
  await page.fill('#ar-search','')
  assert.equal(await rows.count(),2)
  await page.click('#ar-all')
  await page.selectOption('#ar-folder','')
  assert.ok(await page.isDisabled('#ar-export'))
  await page.selectOption('#ar-folder','語音盒')
  await page.click('#ar-all')
  const download=page.waitForEvent('download')
  page.once('dialog',d=>d.accept())
  await page.click('#ar-export')
  const data=JSON.parse(await readFile(await (await download).path(),'utf8'))
  assert.equal(data.format,'warmth-archive-1')
  assert.deepEqual(data.items,stored.slice(0,2).map(x=>({...x,folder:'語音盒'})))
  page.once('dialog',d=>d.dismiss())
  await page.click('#ar-remove')
  assert.equal(await page.evaluate(()=>WarmthFavorites.count()),3)
  await page.evaluate(()=>WarmthFavorites.setNote(WarmthFavorites.list()[0].id,'別處已修改'))
  page.once('dialog',d=>d.accept())
  await page.click('#ar-remove')
  assert.match(await page.innerText('#ar-status'),/資料已變更/)
  assert.equal(await page.evaluate(()=>WarmthFavorites.count()),3)
  await page.click('#ar-close')
  await page.click('#ar-open')
  await page.click('#ar-all')
  page.once('dialog',d=>d.accept())
  await page.click('#ar-remove')
  assert.deepEqual(await page.evaluate(()=>WarmthFavorites.list()),[stored.at(-1)])
  console.log('✓ scoped selection, move, JSON download, cancel, stale rejection, remove')
  await page.click('#ar-close')
  const refs=await page.evaluate(()=>{
    const f=WarmthFavorites
    const make=bookId=>f.add({kind:'worldEntry',resourceId:'same',bookId,text:'港口',charName:'世界書',content:'私人正文',keys:'秘密條件'})
    const a=make('one'),b=make('two')
    return [!!a,!!b,!!make('one'),f.batch([a,b],'export')]
  })
  assert.deepEqual(refs.slice(0,3),[true,true,false])
  assert.deepEqual(refs[3].items.map(x=>[x.bookId,x.resourceId]),[['two','same'],['one','same']])
  assert.doesNotMatch(JSON.stringify(refs),/私人正文|秘密條件/)
  await page.click('#ar-open')
  await page.fill('#ar-search','世界書詞條')
  assert.equal(await rows.count(),2)
  console.log('✓ distinct book IDs, duplicate protection, type filter, reference-only export')
  await page.click('#ar-close')
  await page.evaluate(()=>{
    const f=WarmthFavorites
    f.add({kind:'moment',resourceId:'42',originAt:111,charName:'朋友圈'})
    f.add({kind:'forum',resourceId:'42',charName:'玩家論壇'})
    localStorage.setItem('warmth.moments',JSON.stringify({posts:[{by:'me',id:42,at:111,text:'動態原文',vis:0,hide:[]}]}))
    window.WarmthForum={get:async()=>({post:{id:42,body:'論壇原文',status:'visible'}})}
  })
  await page.click('#ar-open')
  await page.fill('#ar-search','社交貼文')
  assert.equal(await rows.count(),2)
  for(const [label,value] of [['朋友圈','動態原文'],['玩家論壇','論壇原文']]){
    const row=rows.filter({hasText:label})
    await row.locator('[data-source]').click()
    assert.equal(await row.locator('.ar-source').innerText(),value)
    await row.locator('[data-source]').click()
    await page.evaluate(()=>{
      localStorage.setItem('warmth.moments',JSON.stringify({posts:[{by:'me',id:42,at:111,text:'動態原文',vis:2,hide:[]}]}))
      window.WarmthForum.get=async()=>({post:{id:42,body:'論壇原文',status:'hidden'}})
    })
    await row.locator('[data-source]').click()
    assert.equal(await row.locator('.ar-source').innerText(),'目前無法查看原文')
    await page.evaluate(()=>{window.WarmthForum.get=async()=>({post:{id:42,body:'論壇原文',status:'visible'}})})
  }
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(WarmthFavorites.batch(WarmthFavorites.list(),'export'))),/動態原文|論壇原文/)
  console.log('✓ social references, visibility recheck and no post text in export')
  await page.click('#ar-close')
  const scene={kind:'scene',resourceId:'v_1',conversationId:'c_2',messageId:'m_3',part:2,at:1234567890,
    text:'第一場 <script> & 第二幕',charName:'夜色',note:'不要匯出備註'}
  await page.evaluate(scene=>{
    WarmthFavorites.add(scene)
    WarmthFavorites.add({...scene,resourceId:'v_2',messageId:''})
  },scene)
  await page.click('#ar-open')
  await page.fill('#ar-search','虛構劇情片段')
  assert.equal(await rows.count(),2)
  assert.equal(await page.locator('[data-scene]').count(),1)
  await page.click('[data-scene]')
  const preview=await page.locator('#ar-card img').evaluate(async img=>{
    await img.decode()
    return (await fetch(img.src)).text()
  })
  const pendingCard=page.waitForEvent('download')
  await page.click('#ar-card a')
  const svg=await readFile(await (await pendingCard).path(),'utf8')
  assert.equal(svg,preview)
  assert.doesNotMatch(svg,/不要匯出備註|<script>/)
  const parsed=await page.evaluate(svg=>{
    const doc=new DOMParser().parseFromString(svg,'image/svg+xml')
    return {source:JSON.parse(doc.querySelector('metadata').textContent),
      text:[...doc.querySelectorAll('text')].map(n=>n.textContent).join('')}
  },svg)
  assert.deepEqual(parsed.source,{format:'warmth-scene-card-1',fictional:true,conversationId:'c_2',messageId:'m_3',part:2,bookmarkId:'v_1',at:1234567890})
  for (const value of [scene.text,'虛構劇情紀念卡','v_1','c_2','m_3','分段 3']) assert.ok(parsed.text.includes(value))
  await page.keyboard.press('Escape')
  await page.locator('#ar-card').waitFor({state:'detached'})
  assert.ok(await page.locator('#archive').isVisible())
  console.log('✓ fictional card preview, download, source IDs, text escaping and missing source')
  await page.click('#ar-close')
  const other=await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(base+'/os/Favorites.html')
  await other.click('#ar-open')
  const gate=page.locator('#ar-gate')
  const submitPin=async (value,confirm)=>{
    await gate.locator('[name=pin]').fill(value)
    if(confirm) await gate.locator('[name=again]').fill(confirm)
    await gate.locator('[type=submit]').click()
  }
  const unlock=async()=>{
    await submitPin('test-only')
    await gate.waitFor({state:'hidden'})
  }
  await page.click('#ar-security')
  await submitPin('test-only','different')
  await gate.getByText('兩次密碼不同').waitFor()
  await submitPin('test-only','test-only')
  await gate.getByText('收藏夾已鎖定').waitFor()
  assert.ok(await page.isHidden('#fav'))
  await other.locator('#ar-gate').waitFor()
  assert.ok(await other.isHidden('#archive'))
  await other.fill('#ar-gate [name=pin]','test-only')
  await other.click('#ar-gate [type=submit]')
  await other.locator('#ar-open').waitFor()
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('warmth.archive.lock.v1')),/test-only/)
  await page.reload()
  await submitPin('wrong-pin')
  await gate.getByText('密碼不正確').waitFor()
  assert.equal(await page.locator('#fx-rig').innerHTML(),'')
  await unlock()
  await page.click('#ar-open')
  await page.click('[data-scene]')
  await page.evaluate(()=>document.documentElement.classList.add('wos-covered'))
  await gate.waitFor()
  assert.ok(await page.isHidden('#archive'))
  assert.equal(await rows.count(),0)
  assert.ok(await page.isHidden('#ar-card'))
  await page.evaluate(()=>document.documentElement.classList.remove('wos-covered'))
  await unlock()
  await page.evaluate(()=>{ window.cancelled=false; speechSynthesis.cancel=()=>{window.cancelled=true} })
  await page.click('#ar-lock')
  assert.ok(await page.evaluate(()=>window.cancelled))
  await other.locator('#ar-gate').waitFor()
  await other.close()
  await unlock()
  await page.click('#ar-security')
  await submitPin('wrong-pin')
  await gate.getByText('密碼不正確').waitFor()
  await unlock()
  await page.reload()
  assert.ok(await page.isVisible('#ar-open'))
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.archive.lock.v1')),null)
  console.log('✓ lock setup, mismatch, reload, incorrect password, cover, card cleanup, manual lock and removal')
  assert.ok(await page.evaluate(()=>{
    const f=WarmthFavorites, full=JSON.stringify(Array.from({length:500},(_,i)=>({id:String(i),text:'舊資料'})))
    localStorage.setItem(f.KEY,full)
    return !f.add({text:'新資料'}) && f.lastError.includes('500') && localStorage.getItem(f.KEY)===full
  }))
  assert.deepEqual(errors,[])
  console.log('✓ legacy, source IDs, voice, metadata, reload, folder and search')
}finally{await browser.close();srv.close()}

// Offline, self-contained handout. No real account, role, wallet or external service.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[], requests=[]
const url=base+'/docs/warmth-recore.html', key='warmth.recore.acceptance.v1'
const el=sel=>page.locator(sel)
const checked=async()=>el('.taskbox input:checked').evaluateAll(list=>list.map(x=>x.value))
const pick=async data=>{
  await page.evaluate(()=>document.getElementById('status').textContent='')
  await el('#pick').setInputFiles({name:'check.json',mimeType:'application/json',buffer:Buffer.from(data)})
  await page.waitForFunction(()=>/已合併進度|無法辨識進度檔/.test(document.getElementById('status').textContent))
}
const fit=async()=>{
  const overflow=await page.evaluate(()=>{
    const elems=[...document.querySelectorAll('body,header,nav,.sheet,.summary-block,.actions,.row,.copy,.hero,.line,.drag,.metrics,.lab-method,.lab-method table')]
    return elems.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.className||x.tagName)
  })
  assert.deepEqual(overflow,[])
}
try {
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{if(!req.url().startsWith('blob:')&&!req.url().startsWith('data:'))requests.push(req.url())})
  // Progress written by the earlier ten-page edition must survive upgrades.
  await page.addInitScript(storageKey=>{
    if (!localStorage.getItem(storageKey))
      localStorage.setItem(storageKey,JSON.stringify({schema:'warmth-recore-checks',version:1,checked:['folders','tasks']}));
  },key)
  await page.goto(url)
  assert.deepEqual(requests,[url])
  const fields=el('.taskbox input')
  const ids=await fields.evaluateAll(list=>list.map(x=>x.value))
  assert.equal(new Set(ids).size,24)
  assert.equal(ids.length,24)
  assert.deepEqual(ids,'rates swipe cancel folders pages dock tasks alerts search privacy link load lists leak freeze sync stream memory voice devices offline soak preserve ledger'.split(' '))
  assert.deepEqual(await checked(),['folders','tasks'])
  assert.equal(await el('.sheet').count(),14)
  assert.deepEqual(await el('.folio span:last-child').allTextContents(),
    Array.from({length:14},(_,i)=>String(i+1).padStart(2,'0')+' / 14'))
  const recovery=await el('#protect').innerText()
  assert.match(recovery,/資料與儲存[\s\S]+跨分頁保留聊天草稿[\s\S]+明文/)
  assert.match(recovery,/本機存檔失敗[\s\S]+匯出備份[\s\S]+重試儲存/)
  assert.match(recovery,/存檔讀取中斷[\s\S]+重新讀取/)
  assert.match(await el('#startup').innerText(),/Web Vitals[\s\S]+HTTP 快取命中率[\s\S]+Service Worker/)
  assert.match(await el('#recent').innerText(),/防誤關/)
  assert.match(await el('#switch').innerText(),/P95/)
  await page.emulateMedia({media:'print'})
  const sheets=await el('.sheet').evaluateAll(items=>items.map(s=>Math.round(s.getBoundingClientRect().height)))
  assert.ok(sheets.every(height=>height>690 && height<=696),String(sheets))
  await page.emulateMedia({media:'screen'})
  assert.equal(await el('link[rel=stylesheet],script[src],iframe,img[src],form').count(),0)
  assert.equal(await el('#pdf').evaluate(a=>a.href),base+'/docs/warmth-recore.pdf')
  assert.equal(await el('#download').evaluate(a=>a.href),url)
  const method=el('.lab-method')
  await method.locator('summary').tap()
  assert.equal(await method.locator('table:visible').count(),1)
  const numeric=cell=>Number(cell.replaceAll(',',''))
  const pairs=await method.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll('td')].map(el=>el.textContent)))
  assert.equal(pairs.length,4)
  for (const [index,row] of pairs.entries()) {
    assert.equal(row.length,2)
    for (const [i,value] of row.map(numeric).entries()) {
      assert.ok(value>0)
      if(index%2)assert.ok(value>=numeric(pairs[index-1][i]),'cannot see desktop before ready')
    }
  }
  for(const [width,height] of [[320,625],[390,844],[820,1024],[1024,768],[1366,768]]) {
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme:width===320?'dark':'light',reducedMotion:'reduce'})
    await fit()
  }
  await page.setViewportSize({width:320,height:690})
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  await page.evaluate(()=>localStorage.setItem('other.test','keep'))
  await context.setOffline(true)
  const [samples]=await Promise.all([page.waitForEvent('download'),el('#sample-csv').tap()])
  assert.equal(samples.suggestedFilename(),'WARMTH-RECORE-home-20261229.csv')
  const [header,...opened]=(await readFile(await samples.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
  assert.equal(opened.length,64)
  assert.equal(header.length,18)
  const timing=metric=>header.indexOf(metric)
  const versions=['1.7.46','1.9.98']
  const medians=await el('#numbers .metrics .bar b').allTextContents()
  assert.equal(medians.length,4)
  for (const [index,version] of versions.entries()) {
    for (const [phase,mode] of ['首開','快取重開'].entries()) {
      const group=opened.filter(row=>row[0]===version&&row[2]===mode)
      assert.equal(group.length,16)
      assert.equal(new Set(group.map(row=>row[1])).size,16)
      assert.ok(group.every(row=>Number(row[timing('啟動角色數')])===[510,26][index]))
      if(!phase){
        const median=key=>group.map(r=>Number(r[timing(key)])).sort((a,b)=>a-b)[7]
        assert.equal(numeric(medians[index]),median('桌面就緒ms'))
        assert.equal(medians[index+2],(median('瀏覽器回報傳輸量B')/1e6).toFixed(2))
      }
      for (const [column,label] of ['桌面就緒ms','遮罩消失ms'].entries()) {
        const slow=group.map(row=>Number(row[timing(label)])).sort((a,b)=>a-b)[11]
        assert.equal(slow,numeric(pairs[phase*2+column][index]))
      }
    }
  }
  await method.locator('summary').tap()
  assert.equal(await method.locator('table').isVisible(),false)
  await el('a[href="#list"]').tap()
  await fields.nth(ids.indexOf('folders')).uncheck()
  await fields.nth(ids.indexOf('tasks')).uncheck()
  await el('.taskbox label').first().tap()
  await el('.taskbox label').last().tap()
  assert.deepEqual(await checked(),[ids[0],ids.at(-1)])
  assert.match(await el('#total').innerText(),/^2 \/ 24 · 8%$/)
  const [download]=await Promise.all([page.waitForEvent('download'),el('#export').tap()])
  assert.equal(download.suggestedFilename(),'warmth-recore-checks.json')
  const raw=await readFile(await download.path(),'utf8')
  const doc=JSON.parse(raw)
  assert.deepEqual(doc,{schema:'warmth-recore-checks',version:1,checked:[ids[0],ids.at(-1)]})
  await el('#transfer summary').tap()
  await el('#showCode').tap()
  assert.equal(await el('#code').inputValue(),raw)
  await context.setOffline(false)
  await page.reload()
  await context.setOffline(true)
  assert.deepEqual(await checked(),doc.checked)
  await el('#clear').tap()
  await el('#cancel').tap()
  assert.deepEqual(await checked(),doc.checked)
  await el('#clear').tap()
  await el('#reset').tap()
  assert.deepEqual(await checked(),[])
  await fields.nth(1).check()
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),el('#import').tap()])
  await chooser.setFiles({name:'check.json',mimeType:'application/json',buffer:Buffer.from(raw)})
  await page.waitForFunction(()=>/已合併進度|無法辨識進度檔|無法讀取檔案/.test(document.getElementById('status').textContent))
  // Offline mode in WebKit can block reads of even local File objects.
  // The same validation and merge must be possible without File APIs.
  if ((await el('#status').innerText()).includes('無法讀取檔案')) {
    assert.equal(process.env.CHECK_WEBKIT,'1')
    assert.deepEqual(await checked(),[ids[1]])
    assert.ok(await el('#code').isVisible())
  } else {
    assert.match(await el('#status').innerText(),/已合併進度/)
    assert.deepEqual(await checked(),[ids[0],ids[1],ids.at(-1)])
    await fields.first().uncheck()
    await el('#transfer summary').tap()
  }
  await el('#code').fill('{"bad":0}')
  const before=await checked()
  await el('#mergeCode').tap()
  assert.match(await el('#status').innerText(),/無法辨識進度檔/)
  assert.deepEqual(await checked(),before)
  await el('#code').fill(raw)
  await el('#mergeCode').tap()
  assert.match(await el('#status').innerText(),/已合併進度/)
  const merged=[ids[0],ids[1],ids.at(-1)]
  assert.deepEqual(await checked(),merged)
  await context.setOffline(false)
  await fields.first().uncheck()
  await pick(raw)
  assert.deepEqual(await checked(),merged)
  for(const s of ['{','null',raw+' '.repeat(16384),JSON.stringify({...doc,version:2}),
                  JSON.stringify({...doc,checked:['bad-id']}),JSON.stringify({...doc,checked:[ids[0],ids[0]]})]){
    await pick(s)
    assert.match(await el('#status').innerText(),/保留/)
    assert.deepEqual(await checked(),merged)
  }
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
  await el('#copy').tap()
  const lines=await page.evaluate(()=>copied.split('\n'))
  assert.equal(lines.filter(x=>x.startsWith('[x]')).length,3)
  assert.equal(lines.filter(x=>x.startsWith('[ ]')).length,21)
  await page.evaluate(()=>{
    navigator.clipboard.writeText=async()=>{throw Error('denied')}
    document.execCommand=()=>false
  })
  await el('#copy').tap()
  assert.ok(await el('#manualCopy').isVisible())
  assert.equal(await el('#manualCopy').inputValue(),lines.join('\n'))
  assert.equal(await page.evaluate(()=>localStorage.getItem('other.test')),'keep')
  assert.deepEqual(requests,[url,url])
  await page.evaluate(key=>localStorage.setItem(key,'future format'),key)
  await context.setOffline(false)
  await page.reload()
  await fields.first().check()
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'future format')
  assert.match(await el('#status').innerText(),/匯出/)
  assert.deepEqual(errors,[])
  console.log('PASS offline controls, 24 unique rows, restore, export, merge, validation, copy fallback, data isolation, viewport fit')
} finally {await browser.close();srv.close()}

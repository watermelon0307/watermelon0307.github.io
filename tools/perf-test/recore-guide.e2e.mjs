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
  await page.goto(url)
  assert.deepEqual(requests,[url])
  const fields=el('.taskbox input')
  const ids=await fields.evaluateAll(list=>list.map(x=>x.value))
  assert.equal(new Set(ids).size,24)
  assert.equal(ids.length,24)
  assert.equal(await el('.sheet').count(),10)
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
  await method.locator('summary').tap()
  assert.equal(await method.locator('table').isVisible(),false)
  await el('a[href="#list"]').tap()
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

// 事件日曆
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
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  page.setDefaultTimeout(5000)
  await page.goto(base+'/os/Favorites.html')
  const open=async()=>{await page.click('#ar-open');await page.click('#event-open')}
  await open()
  const modal=page.locator('#events')
  const click=s=>modal.locator(s).click()
  const add=async(title,kind,date,yearly=false)=>{
    await click('[data-add]')
    await modal.locator('[name=title]').fill(title)
    await modal.locator('[name=kind]').selectOption(kind)
    if(date) await modal.locator('[name=date]').fill(date)
    if(yearly) await modal.locator('[name=yearly]').check()
    await click('[type=submit]')
  }
  assert.equal(await modal.locator('[name=kind] option').count(),6)
  await add('今日活動','生日')
  assert.equal(await page.innerText('#event-notice'),'')
  await click('#event-remind')
  assert.match(await page.innerText('#event-notice'),/今日活動/)
  await add('閏日','作品周年','2024-02-29',true)
  await add('一次','自訂活動','2024-02-29')
  assert.equal(await modal.locator('#event-list button').count(),2)
  const month=value=>page.locator('#event-month').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))},value)
  await month('2025-02')
  assert.equal(await modal.locator('#event-grid button').count(),28)
  assert.equal(await modal.locator('.has-event').count(),0)
  await month('2020-02')
  assert.equal(await modal.locator('.has-event').count(),0)
  await month('2028-02')
  await click('[data-day="2028-02-29"]')
  assert.equal(await modal.locator('#event-list button').count(),1)
  await click('#event-list button')
  await modal.locator('[name=title]').fill('閏年紀念')
  const writes=[]
  page.on('request',r=>{if(r.method()!=='GET') writes.push(r.url())})
  const gift=modal.locator('[name=gift]')
  assert.equal(await gift.inputValue(),'')
  for(const id of ['bouquet','fold','orbit','lantern']){
    await gift.selectOption(id)
    assert.ok(await modal.locator('#gift-preview svg').isVisible())
    assert.match(await modal.locator('#gift-preview').innerText(),/餘溫原創/)
    assert.match(await modal.locator('#gift-preview').innerText(),/免費選取/)
    await click('#gift-collect')
    assert.ok(await modal.locator('#gift-collect').isDisabled())
  }
  assert.deepEqual(writes,[])
  assert.equal(await page.evaluate(()=>WarmthFavorites.list().filter(x=>x.kind==='gift').length),4)
  await click('#greeting summary')
  const canvas=modal.locator('canvas')
  await modal.locator('[name=greeting]').fill('今天，祝你有個美好的一天！')
  await modal.locator('[name=signature]').fill('小晴')
  assert.match(await canvas.getAttribute('aria-label'),/2028-02-29/)
  const themes=[]
  for (const id of ['0','1','2']){
    await modal.locator('[name=theme]').selectOption(id)
    themes.push(await canvas.evaluate(el=>el.toDataURL()))
  }
  assert.equal(new Set(themes).size,3)
  const pending=page.waitForEvent('download')
  await click('[data-png]')
  const png=await pending
  assert.equal(png.suggestedFilename(),'warmth-2028-02-29.png')
  assert.deepEqual(await readFile(await png.path()),Buffer.from(themes[2].split(',')[1],'base64'))
  assert.equal(await modal.locator('[name=date]').inputValue(),'2024-02-29')
  await click('[type=submit]')
  await page.reload()
  await open()
  assert.match(await page.innerText('#event-notice'),/今日活動/)
  await click('#event-remind')
  assert.equal(await page.innerText('#event-notice'),'')
  await month('2028-02')
  await click('[data-day="2028-02-29"]')
  await modal.getByText(/閏年紀念/).click()
  assert.equal(await gift.inputValue(),'lantern')
  assert.ok(await modal.locator('#gift-collect').isDisabled())
  assert.equal(await modal.locator('[name=theme]').inputValue(),'2')
  assert.equal(await modal.locator('[name=signature]').inputValue(),'小晴')
  assert.equal(await modal.locator('[name=greeting]').inputValue(),'今天，祝你有個美好的一天！')
  assert.ok(await canvas.evaluate((el,src)=>el.toDataURL()===src,themes[2]))
  await modal.locator('[name=greeting]').fill('字\n'.repeat(20))
  assert.ok(await modal.locator('[data-png]').isDisabled())
  await modal.locator('[name=greeting]').fill('')
  page.once('dialog',d=>d.dismiss())
  await click('[type=submit]')
  await click('[data-cancel]')
  await modal.getByText(/閏年紀念/).click()
  assert.equal(await modal.locator('[name=greeting]').inputValue(),'今天，祝你有個美好的一天！')
  console.log('✓ themed greetings, anniversary date, PNG matches preview, reload and removal cancellation')
  page.once('dialog',d=>d.dismiss())
  await click('[data-delete]')
  assert.ok(await modal.locator('form').isVisible())
  page.once('dialog',d=>d.accept())
  await click('[data-delete]')
  assert.equal(await modal.locator('#event-list button').count(),0)
  assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth))
  await click('[data-close]')
  await page.fill('#ar-search','虛擬禮物')
  assert.equal(await page.locator('#ar-list .gift-display svg').count(),4)
  await page.fill('#ar-search','手作禮物')
  assert.equal(await page.locator('#ar-list .gift-display svg').count(),1)
  assert.match(await page.innerText('#ar-list'),/折紙小舟/)
  console.log('✓ four free gifts, no network writes, duplicate prevention, event reload and independent collection')
  await page.click('#ar-close')
  await page.click('#ar-security')
  const pin=async()=>{
    await page.fill('#ar-gate [name=pin]','test-events')
    await page.click('#ar-gate [type=submit]')
  }
  await page.fill('#ar-gate [name=again]','test-events')
  await pin()
  await page.getByText('收藏夾已鎖定',{exact:true}).waitFor()
  await pin()
  await open()
  await page.evaluate(()=>document.documentElement.classList.add('wos-covered'))
  await modal.waitFor({state:'hidden'})
  await page.locator('#ar-gate').waitFor()
  assert.deepEqual(errors,[])
  console.log('✓ event types, recurrence, leap year, one-off, edit, persistence, reminder, delete and lock')
}finally{await browser.close();srv.close()}

// World Book Studio · 主畫面、手機編輯、觸發、資料庫持久化
import { respondDialog } from '../check/respond-dialog.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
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
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/os/world-') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    if(location.search.includes('opening_test')){
      sessionStorage.removeItem('warmth.intro.session');
      localStorage.setItem('warmth.intro.pick','1');
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'christmas',intro:'short'}));
    }else sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(8000);
  const home=page.frameLocator('iframe[src*="Home.dc"]')
  await home.locator('.hl-btn:not(.hl-manor)').click()
  await home.locator('.hl-app').filter({hasText:'世界書'}).click()
  const studio=page.frameLocator('iframe[src*="WorldBook.html"]')
  const click=s=>studio.locator(s).first().click()
  const text=s=>studio.locator(s).first().innerText()
  await studio.locator('main').waitFor()
  await page.waitForTimeout(1200)
  if(process.env.WORLD_CAPTURE)await page.screenshot({path:'/tmp/world-home.png'})
  await click('.card')
  await click('[data-action=settings]')
  assert.equal(await studio.locator('[data-field=conversation]').inputValue(),'')
  await click('[data-field=enabled]')
  await click('.mobile [data-action=test]')
  await studio.locator('.hit').first().waitFor()
  assert.equal(await studio.locator('.hit').count(),4)
  assert.match(await text("#results"),/語義匹配 -?[01]\.\d{3}/)
  assert.match(await text("#results"),/優先級/)
  assert.match(await text("#results"),/冷卻/)
  assert.match(await text("#results"),/命中詞/)
  await click('[data-action=new]')
  await studio.locator('[data-field=title]').fill('測試世界')
  await studio.locator('[data-field=content]').fill('新城市')
  await studio.locator('[data-field=keys]').fill('新.*市')
  await click('[data-action=tab][data-i="1"]')
  const whole=studio.locator('[data-field=whole]')
  assert.equal(await whole.isChecked(),false)
  await click('[data-field=whole]')
  assert.equal(await whole.isChecked(),true)
  await click('[data-field=whole]')
  await studio.locator('[data-field=keys]').fill('小狗')
  assert.equal(await studio.locator('[data-field=semantic]').isChecked(),false)
  await click('[data-field=semantic]')
  assert.equal(await studio.locator('[data-field=threshold]').inputValue(),'65')
  await click('[data-action=tab][data-i="4"]')
  const example=await studio.locator('#sample').inputValue()
  await studio.locator('#sample').fill('狗狗')
  await studio.locator('#results').filter({hasText:'本機語義 · 小狗'}).waitFor()
  await studio.locator('#sample').fill(example)
  await click('[data-action=tab][data-i="1"]')
  await click('[data-field=semantic]')
  await studio.locator('[data-field=keys]').fill('新.*市')
  await click('[data-field=regex]')
  await click('[data-action=save]')
  await studio.locator('#status').filter({hasText:'已儲存'}).waitFor()
  assert.equal(await text('#status'),'已儲存')
  await click('[data-action=tab][data-i="4"]')
  await studio.locator('.hit').nth(4).waitFor()
  await respondDialog(page, () => click('[data-action=save-case]'), '星港規則')
  await studio.locator('#results').getByText(/命中結果相符/).waitFor()
  await studio.locator('#sample').fill('無關的情境')
  await click('[data-action=run-case]')
  await studio.locator('#results').getByText(/命中結果相符/).waitFor()
  assert.match(await studio.locator('#sample').inputValue(),/星港/)
  await studio.locator('#sample').fill('沒有關鍵詞')
  await studio.locator('#results').getByText(/1 \/ 5 命中/).waitFor()
  await respondDialog(page, () => click('[data-action=save-case]'), '無關訊息')
  await click('[data-action=batch-cases]')
  await studio.locator('#batch-results').getByText('星港規則 · 命中結果相符').waitFor()
  await studio.locator('#batch-results').getByText('無關訊息 · 命中結果相符').waitFor()
  assert.equal(await studio.locator('#sample').inputValue(),'沒有關鍵詞')
  await page.setViewportSize({width:1180,height:820})
  await studio.locator('aside').waitFor()
  if(process.env.WORLD_CAPTURE){await page.waitForTimeout(500);await page.screenshot({path:'/tmp/world-editor.png'})}
  await click('[data-action=home]')
  const data=await page.evaluate(()=>fetch('/api/world-studio').then(r=>r.json()))
  assert.equal(data.books[0].entries[0].title,'測試世界')
  await respondDialog(page, () => studio.locator('#file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
    name:'外部資料',entries:[{keys:['星港'],content:'<img src=x onerror=alert(1)>',constant:true,enabled:true}]
  }))}))
  await studio.locator('[data-field=title]').waitFor()
  assert.equal(await studio.locator('[data-field=enabled]').isChecked(),false)
  await click('aside [data-action=test]')
  await studio.locator('#results').getByText(/未啟用/).waitFor()
  assert.equal(await studio.locator('#results img').count(),0)
  await click('[data-action=advance]')
  await studio.locator('#results').getByText(/第 2 輪/).waitFor()
  const row=studio.locator('[data-action=edit]').first()
  const menu=studio.getByRole('menu')
  const touch={pointerType:'touch',isPrimary:true,button:0,clientX:30,clientY:35}
  await row.dispatchEvent('pointerdown',touch)
  await row.dispatchEvent('pointermove',{...touch,clientY:80})
  await page.waitForTimeout(580)
  assert.equal(await menu.count(),0)
  await row.dispatchEvent('pointerdown',touch)
  await menu.waitFor()
  await row.dispatchEvent('pointerup',touch)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(900)
  await row.click({button:'right'})
  await menu.waitFor()
  assert.ok(await menu.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1
  }))
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await menu.getByText('移到回收站').waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  await row.press('Shift+F10')
  await menu.waitFor()
  await page.keyboard.press('Enter')
  await click('[data-action=trash]')
  await click('aside [data-action=folder][data-i="1"]')
  await click('[data-action=edit]')
  await click('[data-action=restore]')
  await studio.locator('#status').filter({hasText:'已儲存'}).waitFor()
  await click('[data-action=home]')
  await click('[data-action=templates]')
  assert.equal(await studio.locator('[data-action=copy-template]').count(),4)
  await click('[data-action=copy-template][data-i="0"]')
  assert.equal(await studio.locator('[data-field=enabled]').isChecked(),false)
  await studio.locator('#status').filter({hasText:'已儲存'}).waitFor()
  await row.click({button:'right'})
  await menu.getByText('加入珍藏').click()
  await studio.locator('#status').filter({hasText:'已加入珍藏資料館'}).waitFor()
  const entryRef=await row.evaluate(el=>el.ownerDocument.defaultView.WarmthFavorites.list()[0])
  assert.equal(entryRef.kind,'worldEntry')
  assert.ok(entryRef.resourceId && entryRef.bookId && !entryRef.content && !entryRef.keys)
  await row.click({button:'right'})
  assert.equal(await menu.getByText('已加入珍藏').getAttribute('aria-disabled'),'true')
  await menu.getByText('查看觸發紀錄').click()
  await studio.getByText('尚無可見的聊天觸發紀錄').waitFor()
  await page.keyboard.press('Escape')
  await row.click({button:'right'})
  await menu.getByText('複製為停用草稿').click()
  await studio.locator('#status').filter({hasText:'已儲存'}).waitFor()
  await page.waitForTimeout(1200)
  await page.goto(base+'/index.html?from=intro&reload=1')
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS,null,{timeout:30000})
  const saved=await page.evaluate(()=>fetch('/api/world-studio').then(r=>r.json()))
  assert.equal(saved.testCases[0].name,'星港規則')
  assert.equal(saved.books[1].entries[0].deleted,false)
  assert.equal(saved.books[1].entries[0].enabled,false)
  assert.equal(saved.books[2].entries.length,8)
  const copy=saved.books[2].entries.at(-1)
  assert.equal(copy.enabled,false)
  assert.match(copy.title,/（副本）$/)
  assert.notEqual(copy.id,saved.books[2].entries[0].id)
  assert.equal(saved.books[2].title,'新霓市・六區誌')
  assert.deepEqual(errors,[])
  console.log('World Studio passed')
}finally{await browser.close();srv.close()}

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
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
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
  await page.selectOption('#ar-folder','夏日')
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
  assert.ok(await page.evaluate(()=>{
    const f=WarmthFavorites, full=JSON.stringify(Array.from({length:500},(_,i)=>({id:String(i),text:'舊資料'})))
    localStorage.setItem(f.KEY,full)
    return !f.add({text:'新資料'}) && f.lastError.includes('500') && localStorage.getItem(f.KEY)===full
  }))
  assert.deepEqual(errors,[])
  console.log('✓ legacy, source IDs, voice, metadata, reload, folder and search')
}finally{await browser.close();srv.close()}

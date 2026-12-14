// 實際 IPADIC 詞典與日文讀音面板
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
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  let downloads=0;
  page.on('request',req=>{if(req.url().includes('ja.bin')) downloads++});
  await page.route(base+'/test',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><body></body>'}));
  await page.goto(base+'/test');
  for (const file of ['ime/ime','ja-reading']) await page.addScriptTag({url:base+'/os/'+file+'.js'});
  const src='東京 学校 明日 しゃしん コーヒー <img> 🌸';
  await page.evaluate(text=>{
    const p=document.createElement('p');
    p.textContent=text;
    document.body.replaceChildren(p);
    WarmthReading(p,text);
  },src);
  assert.equal(downloads,0);
  await page.locator('summary').first().click();
  await page.locator('details details summary').click();
  assert.deepEqual(await page.locator('rt').allTextContents(),['とうきょう','がっこう']);
  assert.equal(await page.locator('p').textContent(),src);
  assert.equal(await page.locator('img').count(),0);
  assert.equal(downloads,1);
  assert.match(await page.locator('details details').textContent(),/toukyou gakkou 明日 shashin koohii <img> 🌸/);
  console.log('✓ lazy dictionary, ruby, ambiguous words, romaji, preserved source');
}finally{await browser.close();srv.close()}

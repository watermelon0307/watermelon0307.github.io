// 聊天語系、日光節約日期及換行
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
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'America/New_York'});
  const page=await context.newPage();
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.goto(base+'/os/Group.html');
  const checks=await page.evaluate(()=>{
    const results=[], i=window.WarmthI18n;
    const now=new Date(2026,2,9,0,10), previous=new Date(2026,2,8,0,10);
    for(const {code} of i.langs()){
      i.setLang(code);
      const clock=new Intl.DateTimeFormat(code,{hour:'numeric',minute:'2-digit'}).format(previous);
      const day=new Intl.RelativeTimeFormat(code,{numeric:'auto'}).format(-1,'day');
      const line=document.createElement('div');
      line.className='g-bub';
      line.style.width='150px';
      line.lang=code;
      line.textContent='餘溫한국어テスト🌸'+'WARMTH'.repeat(20);
      document.body.append(line);
      results.push([code,i.chatDate(previous,'detail',now)===day+' '+clock,
        i.chatDate(previous,'day',now)===day,
        i.searchCount(12345).includes(new Intl.NumberFormat(code).format(12345)),
        line.scrollWidth<=line.clientWidth+1,getComputedStyle(line).fontFamily.includes('Malgun Gothic'),
        i.chatDate('invalid','full')==='']);
      line.remove();
    }
    return results;
  });
  assert.equal(checks.length,5);
  for(const [code,...values] of checks) assert.ok(values.every(Boolean),JSON.stringify([code,values]));
  console.log('✓ five locales: clock, 23-hour day, counts, wrapping, fallback stack, invalid date');
}finally{await browser.close();srv.close()}

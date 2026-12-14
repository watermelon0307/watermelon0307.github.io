// 五項語言偏好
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
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  await page.goto(base+'/os/Settings.dc.html');
  await page.addScriptTag({url:base+'/yw-nl.js'});
  const test = await page.evaluate(()=>{
    const ch={data:{nativeLang:{code:'ko',subs:true}}};
    const before=JSON.stringify(ch), pref=WarmthLanguages;
    const values={input:'en',reply:'ja',voice:'ko',target:'zh-Hans'};
    pref.save(values);
    const field=document.createElement('textarea');
    field.id='draft'; document.body.append(field); field.focus();
    const result=[field.lang,ywNL.code(ch),pref.locale('voice'),pref.get('target'),ywNL.zl(ch,{nl:true}).includes('敬語')];
    pref.save({...values,reply:'zh-Hans'});
    result.push(ywNL.grp(ch).includes('簡體'),pref.save({...values,reply:'bogus'}));
    pref.save({...values,reply:''});
    return result.concat(ywNL.code(ch),before===JSON.stringify(ch));
  });
  assert.deepEqual(test,['en','ja','ko-KR','zh-Hans',true,true,false,'ko',true]);
  const open = async () => page.locator('[data-wos="lang"]').first().evaluate(b=>b.click());
  await open();
  const dialog=page.locator('[role=dialog]').filter({has:page.locator('[name=reply]')});
  await dialog.locator('[name=reply]').selectOption('ja');
  await dialog.locator('button').first().click();
  await open();
  assert.equal(await dialog.locator('[name=reply]').inputValue(),'');
  await dialog.locator('[name=reply]').selectOption('ja');
  await dialog.locator('button').last().click();
  await page.reload();
  await open();
  assert.deepEqual(await dialog.locator('select').evaluateAll(els=>els.slice(1).map(el=>el.value)),['en','ja','ko','zh-Hans']);
  console.log('✓ language preferences, cancel, save, reload, input, voice, role and target');
}finally{await browser.close();srv.close()}

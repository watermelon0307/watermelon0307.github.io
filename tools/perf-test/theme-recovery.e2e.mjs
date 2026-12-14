// 主題工坊救援副本
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.mjs':'text/javascript',".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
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
  page.on('pageerror', e=>console.error(e));
  await page.goto(base+'/design-system/theme-index.json');
  await page.evaluate(async ()=>{
    document.body.innerHTML='<main></main>';
    const {mountThemeStudio}=await import('/theme-studio/studio.mjs');
    const s=window.studio=await mountThemeStudio(document.querySelector('main'));
    window.dispatchEvent(new Event('pagehide'));
    await s.autosaver.flush();
    const r=s.repository;
    const doc=structuredClone(s.draft);
    doc.name='測試救援';
    await r.saveRecovery('rescue:'+doc.id,doc,'CONFLICT');
    window.snapshot=(await r.listRescues())[0];
    await s.renderLibrary();
  });
  await page.locator('[data-rescues] button').evaluate(b=>b.click());
  await page.waitForFunction(()=>studio.projects.length===2,null,{timeout:4000});
  const checks=await page.evaluate(async ()=>{
    const s=studio,r=s.repository;
    const original=await r.getDraft(s.draft.id);
    const copy=await r.getDraft(s.projects.find(p=>p.id!==original.id).id);
    let conflict=false,invalid=false;
    try { await r.recoverCopy(snapshot); } catch(e){ conflict=e.code==='CONFLICT'; }
    await r.saveRecovery('rescue:invalid',{},'ERROR');
    try { await r.recoverCopy((await r.listRescues())[0]); } catch { invalid=true; }
    return [original.name===s.draft.name,copy.name==='恢復 · 測試救援',conflict,invalid,
      (await r.listRescues()).length===1,(await r.listProjects()).length===2];
  });
  assert.deepEqual(checks,Array(6).fill(true));
  const conflicts=await page.evaluate(async ()=>{
    const {DraftAutosaver}=await import('/theme-studio/persistence.mjs');
    const r=studio.repository;
    const results=await Promise.allSettled(['A','B'].map(source=>{
      const saver=new DraftAutosaver(r,{source,savedRevision:0});
      saver.schedule({...studio.draft,name:source});
      return saver.flush();
    }));
    const rows=(await r.listRescues()).filter(x=>x.reason==='CONFLICT');
    return [results.every(x=>x.reason?.code==='CONFLICT'),rows.map(x=>x.document.name).sort()];
  });
  assert.deepEqual(conflicts,[true,['A','B']]);
  console.log('主題救援 8 項通過');
} finally { await browser.close(); srv.close(); }

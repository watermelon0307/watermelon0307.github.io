// 主題工坊連續調整材質、場景復用、暫停和復原。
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
    s.runtime.setQuality('Safe');
    await s.autosaver.flush();
    window.drawn = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await drawn();
  });
  const report = await page.evaluate(async ()=>{
    const s=studio, runtime=s.runtime, input=s.root.querySelector('#ts-thicknessPx');
    const saved=s.material().thicknessPx, sample=s.root.querySelector('[data-copy="main"] h2');
    let renders=0, copies=0, captures=0;
    for (const [host,key,count] of [[runtime,'render',()=>renders++],[s.sceneContext,'drawImage',()=>copies++],[s.provider,'capture',()=>captures++]]) {
      const fn=host[key];
      host[key]=function(...args){count(); return fn.apply(this,args);};
    }
    const start=performance.now();
    for(let i=1;i<=80;i++){
      input.value=String(i); input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    const dispatchMs=+(performance.now()-start).toFixed(2);
    await drawn();
    const result={inputs:80,dispatchMs,renders,copies,captures,reusedTitle:sample.isConnected,initial:saved,
      value:s.resolved.tokens['primitive.material.default'].thicknessPx,backend:s.lastStats.backend};
    input.dispatchEvent(new Event('change',{bubbles:true}));
    await s.autosaver.flush();
    result.persisted=(await s.repository.getDraft(s.draft.id)).tokens.primitive['material.default'].value.thicknessPx;
    s.root.querySelector('[data-action="undo"]').click();
    result.undo=s.material().thicknessPx;
    s.root.querySelector('[data-action="redo"]').click();
    result.redo=s.material().thicknessPx;
    await s.autosaver.flush();
    return result;
  });
  console.log(JSON.stringify(report));
  assert.equal(report.value,80); assert.equal(report.persisted,80);
  assert.equal(report.initial,report.undo); assert.equal(report.redo,80);
  if (!process.env.STUDIO_MEASURE) {
    assert.equal(report.renders,1); assert.equal(report.captures,0); assert.equal(report.copies,0); assert(report.reusedTitle);
    const state=await page.evaluate(async ()=>{
      const s=studio, scheduler=s.runtime.scheduler;
      await drawn();
      const before=scheduler.callbackCount;
      document.dispatchEvent(new Event('wos:covered'));
      document.dispatchEvent(new Event('wos:hidden'));
      s.runtime.invalidateScene('test');
      document.dispatchEvent(new Event('wos:shown'));
      await drawn();
      const covered=scheduler.callbackCount;
      document.dispatchEvent(new Event('wos:uncovered'));
      await drawn();
      const after=scheduler.callbackCount;
      const bg=() => Array.from(s.sceneContext.getImageData(0,0,1,1).data);
      const old=bg();
      const {updateToken}=await import('/theme-studio/core.mjs');
      const ok=s.commit(updateToken(s.draft,'primitive.color.bg',{type:'color',value:'#00FF00'}),'background');
      await drawn();
      const fresh=bg();
      const root=s.container;
      const leaving=s.dispose();
      const other=document.createElement('p');
      root.replaceChildren(other);
      await leaving;
      return {before,covered,after,old,fresh,ok,newOwner:other.isConnected,stopped:scheduler.disposed};
    });
    assert.equal(state.before,state.covered);
    assert.equal(state.after,state.before+1);
    assert(state.ok); assert.notDeepEqual(state.old,state.fresh);
    assert(state.newOwner && state.stopped);
  }
} finally { await browser.close(); srv.close(); }

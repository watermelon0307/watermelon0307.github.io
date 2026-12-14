// 以 bridge 真實遮蓋與收起事件測試視覺輪詢。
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
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><div id="list"></div>'}));
  await page.goto(base+'/probe');
  for(const file of ['bridge','statusbar','chat-scroll']) await page.addScriptTag({url:base+'/os/'+file+'.js'});
  const results=await page.evaluate(async()=>{
    const save=text=>localStorage.setItem(YWStatusBar.KEY,JSON.stringify({on:true,style:{seconds:true,text}}));
    save('開始');
    YWStatusBar.mount();
    const status=document.querySelector('#ysb-home'),list=document.querySelector('#list');
    let ticks=0,writes=0;
    const obs=new MutationObserver(()=>writes++);
    obs.observe(status,{childList:true});
    YWChatStick({find:()=>{ticks++;return list},active:()=>true,host:()=>document.body});
    const emit=name=>window.dispatchEvent(new CustomEvent('wos:'+name));
    const measure=async()=>{
      ticks=writes=0;
      await new Promise(r=>setTimeout(r,1250));
      return [ticks,writes];
    };
    const active=await measure();
    emit('cover');
    const covered=await measure();
    emit('park');emit('uncover');
    save('恢復');
    window.dispatchEvent(new StorageEvent('storage',{key:YWStatusBar.KEY}));
    const parked=await measure();
    emit('unpark');
    const updated=status.textContent.includes('恢復');
    const resumed=await measure();
    return {active,covered,parked,updated,resumed};
  });
  console.log(results);
  assert.ok(results.active.every(n=>n>0)&&results.resumed.every(n=>n>0));
  if(!process.env.BASELINE){
    assert.deepEqual(results.covered,[0,0]);
    assert.deepEqual(results.parked,[0,0]);
    assert.ok(results.updated);
  }
}finally{await browser.close();srv.close()}

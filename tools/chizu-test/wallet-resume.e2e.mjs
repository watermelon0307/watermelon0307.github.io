// 重現主站較早發版、離線下載又在最後幾個檔案中斷的情況。
// 所有請求都在這個測試的本機伺服器完成。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withBrowser} from './browser.mjs';

const source=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const files=JSON.parse(source('chizu/files.js').split('self.FILES = ')[1].trim().slice(0,-1));
const account=source('yw-idn.js');
let attempts=0, shared=0, leaked=false;

function respond(path,req,res) {
  if (path==='/yw-idn.js') {
    if (req.url.includes('example-view')) leaked=true;
    res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});
    res.end(account+'\n// Host published a new build.\n');
    return true;
  }
  if (path==='/deploy/chizu/shared-js.bin') shared++;
  if (path==='/chizu/modules/focus/room-still.webp' && ++attempts<=2) {
    res.writeHead(503,{'cache-control':'no-store'});
    res.end('暫時無法載入');
    return true;
  }
}

await withBrowser(async({browser,url,goOffline})=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'zh-TW',serviceWorkers:'allow'});
  const p=await ctx.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(155000);
  const entry=url+'/chizu/money.html?sw#/ledger';
  await p.goto(entry,{waitUntil:'domcontentloaded'});
  await p.evaluate(async()=>{
    const {offline,offlineNote}=await import(location.origin+'/chizu/shell/state.mjs');
    window.state=offline;
    window.notes=[];
    offline.subscribe(status=>{
      if(status?.state==='paused')window.notes.push([!!status.autoRetry,offlineNote.value]);
    });
  });
  const draft=p.getByLabel('記一筆，用一句話',{exact:true});
  await draft.fill('尚未送出 68');
  const origin=await p.evaluate(()=>performance.timeOrigin);
  await p.waitForFunction(()=>window.state?.value?.state==='ready'&&navigator.serviceWorker.controller?.state==='activated');
  assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);
  assert.equal(await draft.inputValue(),'尚未送出 68');
  assert.ok(attempts>=3 && shared>0);
  const pauses=await p.evaluate(()=>window.notes);
  assert.ok(pauses.length);
  assert.deepEqual(pauses[0],[true,'稍後自動續傳']);
  const ready=async()=>{
    const {urls,identity}=await p.evaluate(async v=>{
      const db=await caches.open('chizu-'+v);
      const urls=(await db.keys()).map(k=>new URL(k.url).pathname);
      const id=await db.match(location.origin+'/yw-idn.js');
      return {urls,identity:await id?.text()};
    },files.v);
    assert.deepEqual(urls.sort(),Object.keys(files.list).map(name=>new URL(name,entry).pathname).sort());
    assert.equal(identity,account);
  };
  await ready();
  // 回收單一資源後，站上已換版的原檔不能覆蓋原本這一版的腳本。
  const previous=shared;
  const recovered=await p.evaluate(async v=>{
    const db=await caches.open('chizu-'+v);
    const endpoint=location.origin+'/yw-idn.js';
    if(!await db.delete(endpoint))throw Error('沒有找到身分腳本');
    return (await fetch(endpoint+'?example-view=1')).text();
  },files.v);
  assert.equal(recovered,account);
  assert.equal(shared,previous+1);
  assert.equal(leaked,false);
  await ready();
  await draft.fill('');
  await goOffline(ctx);
  await p.goto('about:blank');
  await p.goto(entry);
  await p.locator('.le-wallet').waitFor();
  await ready();
  assert.deepEqual(errors,[]);
  console.log('✓ 共用腳本與主站版本不同，兩次中斷後草稿仍在，補齊檔案並離線重開');
  await ctx.close();
},{respond});

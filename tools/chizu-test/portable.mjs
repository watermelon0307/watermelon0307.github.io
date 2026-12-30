// 用 node tools/chizu-test/portable.mjs 驗證目前程式在獨立目錄執行。只解開本次測試自行建的壓縮檔。
import {mkdtempSync,readFileSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {get} from 'node:http';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';
const {unzipSync}=createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');

const dir=mkdtempSync(join(tmpdir(),'cheese-test-')),zip=join(dir,'wallet.zip');
let server;
async function stop(){
  if(server?.pid&&server.exitCode===null&&server.signalCode===null){
    const exited=once(server,'exit');server.kill();await exited;
  }
}
try{
  const flags=process.argv.slice(2),embedded=flags.includes('--with-text');
  const archive=flags.find(f=>f!=='--with-text');
  execFileSync(process.execPath,['tools/chizu-build/wallet.mjs',zip,...(embedded?['--with-text']:[])],{stdio:'inherit'});
  const built=readFileSync(zip);
  const release=archive?readFileSync(archive):built;
  assert.ok(release.equals(built),'指定的交付包與剛建好的版本不同，請核對讀字資源和離線清單');
  for(const [path,data] of Object.entries(unzipSync(release))){
    assert.ok(path.startsWith('CHEESE-MONEY/')&&path.split('/').every(part=>/^[\w-][\w.-]*$/.test(part)));
    const f=join(dir,path);
    mkdirSync(dirname(f),{recursive:true});
    writeFileSync(f,data,{flag:'wx'});
  }
  const cwd=join(dir,'CHEESE-MONEY');
  // 程式啟動後只會傳回清單裡的靜態檔案，不讀使用者放在同一資料夾的備份。
  writeFileSync(join(cwd,'chizu','local.json'),'{}');
  server=spawn(process.execPath,['start.mjs','0'],{cwd,stdio:['ignore','pipe','inherit']});
  let terminal='';
  server.stdout.setEncoding('utf8');
  server.stdout.on('data',line=>{terminal+=line;});
  const first=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('無法啟動');})]);
  const base=String(first[0]).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base);
  const manifest=await (await fetch(base+'/chizu/files.js')).text();
  assert.ok(manifest.includes('"../yw-hans.js"'));
  const sample={self:{}};
  runInNewContext(manifest,sample);
  const {packs,list,entryHeads}=sample.self.FILES;
  for(const file of ['index.html','money.html']){
    const html=readFileSync(join(cwd,'chizu',file),'utf8');
    assert.equal(entryHeads[file],html.slice(0,html.indexOf('<body>')));
  }
  const entries=Object.entries(list),packed=new Set(),endpoints=[];
  const sha=data=>createHash('sha256').update(data).digest('hex');
  for(const pack of packs){
    const path='/deploy/chizu/'+pack.name+'.bin';
    endpoints.push(path);
    const res=await fetch(base+path);
    assert.equal(res.status,200);
    const bytes=Buffer.from(await res.arrayBuffer());
    assert.equal(bytes.length,pack.bytes);
    assert.equal(sha(bytes),pack.hash);
    const plain=gunzipSync(bytes);
    let offset=0;
    for(const [i,size] of pack.files){
      const [key,hash]=entries[i];
      assert.ok(!packed.has(key),key);
      packed.add(key);
      assert.equal(sha(plain.subarray(offset,offset+size)).slice(0,10),hash,key);
      offset+=size;
    }
    assert.equal(offset,plain.length);
  }
  assert.ok(packed.size>entries.length*.95);
  assert.ok(!packed.has('local.json'));
  assert.equal((await fetch(base+'/yw-hans.js')).status,200);
  for(const path of ['/start.mjs','/chizu/local.json','/chizu/MONEY.md','/chizu/modules/','/app-files.json']){
    assert.equal((await fetch(base+path)).status,404,path);
  }
  assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
  const [blocked]=await once(get(base+'/',{headers:{host:'wrong.invalid'}}),'response');
  blocked.resume();assert.equal(blocked.statusCode,403);
  // 先核對檔案內容，再模擬重新整理。HEAD 另外連線，避免沿用用戶端準備關閉的連線。
  const url=base+'/chizu/shell/main.mjs',script=await fetch(url);
  assert.equal(script.status,200);
  const data=readFileSync(join(cwd,'chizu/shell/main.mjs'));
  assert.deepEqual(Buffer.from(await script.arrayBuffer()),data);
  const etag=script.headers.get('etag');
  assert.match(etag,/^"[a-f0-9]{64}"$/);
  const again=await fetch(url,{headers:{'If-None-Match':etag}});
  assert.equal(again.status,304);
  const [head]=await once(get(url,{method:'HEAD',agent:false}),'response');
  head.resume();await once(head,'end');
  assert.equal(head.statusCode,200);
  assert.match(head.headers['content-type'],/javascript/);
  assert.equal(head.headers.etag,etag);
  assert.equal(Number(head.headers['content-length']),data.length);
  await withBrowser(async({browser})=>{
    const ctx=await browser.newContext({...SIZES.phone,locale:'zh-TW',timezoneId:'Asia/Taipei'});
    const p=await ctx.newPage(),errors=[],foreign=[];
    p.on('pageerror',e=>errors.push(e.message));
    const reader=[],requests=[];
    ctx.on('request',r=>{if(r.serviceWorker())requests.push(new URL(r.url()).pathname);});
    // 安裝離線檔案時 service worker 會先把模型存入快取。只記錄由介面觸發的讀字程式。
    p.on('request',r=>{if(r.url().includes('/vendor/tesseract/'))reader.push(r.url().split('/').pop());});
    ctx.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base)foreign.push(new URL(r.url()).origin);});
    p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
    p.setDefaultTimeout(180000);
    await p.goto(base+'/');
    await p.locator('.le-wallet').waitFor();
    assert.match(p.url(),/\/chizu\/money.html\?sw#\/ledger/);
    assert.match(await p.locator('body').innerText(),/小金庫/);
    const before=await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      const count=L.pick({}).length;
      const {settings}=await import('/chizu/core/settings.mjs');
      settings.set('ledger.currency','CNY');
      const a=L.saveAcc(null,{type:'cash',title:'零錢包',now:320});
      L.save({title:'捷運',category:'trip',amount:50,account:a.id});
      await (await import('/chizu/core/store.mjs')).flush();
      return count;
    });
    assert.equal(before,0);
    console.log('✓ 新帳本、手動記帳');
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    if(browser.browserType().name()==='chromium'){
      assert.deepEqual(requests.filter(p=>p.startsWith('/deploy/chizu/')).sort(),endpoints.sort());
      assert.ok(requests.length<entries.length/20);
      console.log('✓ 本機離線準備',entries.length,'個檔案，含安裝腳本共',requests.length,'個請求');
    }
    console.log('✓ 已啟用離線檔案');
    if(browser.browserType().name()==='webkit')await stop();
    else await ctx.setOffline(true);
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    assert.equal(await p.evaluate(async()=>{
      const name=(await caches.keys()).find(k=>/^chizu-[0-9a-f]{12}$/.test(k));
      return (await caches.open(name)).delete('/chizu/money.html');
    }),true);
    await p.goto('about:blank');
    await p.goto(base+'/chizu/money.html#/ledger');
    await p.locator('.le-balance').getByText(/¥270/).first().waitFor();
    assert.equal(await p.locator('html').getAttribute('data-solo'),'ledger');
    assert.equal(await p.locator('link[rel=manifest]').getAttribute('href'),'money.webmanifest');
    assert.equal(await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      return L.pick({})[0].title;
    }),'捷運');
    assert.deepEqual(reader,[]);
    assert.equal(await p.evaluate(()=>typeof globalThis.Tesseract),'undefined');
    if(embedded||process.env.CHIZU_TESS_FILES){
      const result=await p.evaluate(async()=>{
        const {readHere}=await import('/chizu/connect/photo-text.mjs');
        const {receiptFromText}=await import('/chizu/modules/ledger/receipt-text.mjs');
        const c=document.createElement('canvas');c.width=970;c.height=700;
        const g=c.getContext('2d');
        g.fillStyle='#fff';g.fillRect(0,0,970,700);
        g.fillStyle='#000';g.font='bold 51px sans-serif';
        ['星河文具店','2026-12-26 14:20','筆記本             120','明信片              30','總計 NT$150']
          .forEach((s,i)=>g.fillText(s,95,110+i*109));
        const image=await new Promise(ok=>c.toBlob(ok,'image/png'));
        const text=await readHere(image,()=>true);
        return receiptFromText(text,{base:'TWD',today:'2026-12-27'}).row;
      });
      assert.deepEqual(result?.items,[{name:'筆記本',n:1,amount:120},{name:'明信片',n:1,amount:30}]);
      assert.deepEqual([result?.shop,result?.amount,result?.date,result?.time],['星河文具店',150,'2026-12-26','14:20']);
      assert.ok(reader.includes('tesseract.min.js'));
      console.log('✓ 離線版繁中收據的店名、總額、日期與時間');
    }
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.goto(base+'/chizu/#/ledger');
    await p.locator('.le-balance').getByText(/¥270/).first().waitFor();
    // 在關閉伺服器或離線後，從啟動器列出的兩個網址分別冷啟動。
    const scan=base+'/chizu/?sw#/scan',stitch=scan+'?tool=stitch';
    const lines=terminal.split(/\r?\n/);
    assert.ok(lines.some(s=>s.includes('影像工具')&&s.endsWith(scan)));
    assert.ok(lines.some(s=>s.includes('長圖拼接')&&s.endsWith(stitch)));
    for(const [address,selector] of [[scan,'.im-stitch'],[stitch,'.ls-start']]){
      await p.goto('about:blank');
      await p.goto(address);
      await p.locator(selector).waitFor();
    }
    console.log('✓ 影像工具與長圖拼接兩個本機網址均可離線直接開啟');
    assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
    await ctx.close();
  });
  console.log('✓ 本機版以獨立資料夾啟動、限定讀取檔案、首次空帳本、離線重開及芝芝共用記帳');
}finally{
  await stop();
  rmSync(dir,{recursive:true,force:true});
}

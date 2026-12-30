// 錢包在同源子頁面。測試必須跨頁轉交檔案，否則抓不到不同視窗的 Blob 判斷錯誤。
// 預設以替身檢查外掛介面。可指定 CHIZU_TESS_FILES 指向 Android 已打包的 vendor/tesseract，跑真實 WASM。
import {withBrowser} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const dir=process.env.CHIZU_TESS_FILES;
const receipt=['Merchant: Moon Market','2026-12-26 14:20','Stationery       120','Postcard          30','Total: TWD 150'];
const pack=/^(tesseract\.min\.js|worker\.min\.js|core\/tesseract-core(?:-simd)?-lstm\.wasm\.js|lang\/(?:chi_tra|eng)\.traineddata\.gz)$/;

// Firefox 的專用 worker 不一定經過 Playwright 的 route，直接在同源測試伺服器供應打包資源。
const got=[],errors=[];
function respond(path,req,res){
  const root='/vendor/tesseract/';
  if(!path.startsWith(root))return false;
  const name=path.slice(root.length);
  if(!dir||!pack.test(name)||req.method!=='GET'){
    errors.push(path);res.writeHead(404);res.end();return true;
  }
  const data=readFileSync(join(dir,name));
  got.push(name);
  res.writeHead(200,{'content-type':name.endsWith('.js')?'application/javascript':'application/octet-stream',
    'content-length':data.length});
  res.end(data);return true;
}

await withBrowser(async({browser,url})=>{
  const host=await browser.newPage({viewport:{width:440,height:880},locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block'});
  host.setDefaultTimeout(30000);
  const origin=new URL(url).origin;
  host.on('pageerror',e=>errors.push(e.message));
  await host.context().route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin){errors.push(u.origin);return r.abort();}
    if(u.pathname==='/test-host')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>測試</title><body></body>'});
    return r.continue();
  });
  await host.goto(origin+'/test-host');
  await host.evaluate(text=>{
    window.WarmthOS={current:'Chizu',nav(){},subscribe(){return ()=>{};}};
    window.visionReads=0;
    const service={
      addListener(){},async setOptions(){},async status(){return {active:false};},
      async recognize({image}){
        if(!/^iVBORw0KGgo/.test(image))throw Error('圖片內容不正確');
        window.visionReads++;
        return {text};
      }
    };
    window.YWNative={native:false,platform:'web',plugin:()=>service,hasPlugin:n=>n==='WarmthScreen',screen:async()=>YWScreen};
  },receipt.join('\n'));
  await host.addScriptTag({url:'/yw-screen.js'});
  const code=await host.evaluate(()=>YWScreen.recognizeLocal(new Blob(['x'],{type:'image/png'})).then(()=>'ok',e=>e.code));
  assert.equal(code,'ocr');
  assert.equal(got.length,0);
  await host.evaluate(()=>{
    Object.assign(YWNative,{native:true,platform:'ios'});
    const f=document.createElement('iframe');
    f.src='/chizu/money.html#/ledger';f.width='390';f.height='844';document.body.append(f);
  });
  const p=await (await host.waitForSelector('iframe')).contentFrame();
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async lines=>{
    const c=document.createElement('canvas');c.width=970;c.height=700;
    const g=c.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,970,700);
    g.fillStyle='#000';g.font='50px Arial';
    lines.forEach((s,i)=>g.fillText(s,95,110+i*109));
    window.photo=await new Promise(r=>c.toBlob(r));
    const {readHere}=await import('/chizu/modules/ledger/receipt-reader.mjs');
    window.read=()=>readHere(photo,()=>true);
  },receipt);
  assert.equal(await p.evaluate(()=>read()),receipt.join('\n'));
  assert.equal(await host.evaluate(()=>visionReads),1);
  assert.equal(got.length,0);
  await host.evaluate(({real,text})=>{
    YWNative.platform='android';
    if(!real)window.Tesseract={
      async createWorker(langs,_,options){
        if(options.cacheMethod!=='none'||!['workerPath','corePath','langPath'].every(k=>
          options[k].startsWith(location.origin+'/vendor/tesseract/')))throw Error('辨識路徑不正確');
        if(langs.join()!=='chi_tra,eng')throw Error('語系不正確');
        return {
          async recognize(file){
            if(!(file instanceof Blob)||file.size<100)throw Error('沒有接到圖片');
            return {data:{text,confidence:92}};
          },terminate(){}
        };
      }
    };
  },{real:!!dir,text:receipt.join('\n')});
  await p.evaluate(async()=>{
    const {openScan}=await import('/chizu/modules/ledger/capture.mjs');
    openScan('photo',[new File([photo],'example.png',{type:'image/png'})]);
  });
  await p.getByRole('button',{name:'裝置讀字',exact:true}).click();
  await p.locator('.le-bat, .le-scan .le-warn').first().waitFor({timeout:60000});
  const form=p.locator('.le-bat');
  assert.deepEqual(errors,[]);
  assert.equal(await form.count(),1);
  assert.equal(await form.locator('.le-bat-n input').inputValue(),'150');
  assert.match(await form.innerText(),/Moon Market/);
  assert.deepEqual(await form.locator('.le-parts-table b').allTextContents(),['Stationery','Postcard']);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/data.mjs')).pick().length),0);
  if(dir){
    assert.ok(got.includes('lang/eng.traineddata.gz'));
    assert.ok(got.includes('lang/chi_tra.traineddata.gz'));
    assert.ok(got.some(s=>s.startsWith('core/')));
    const chinese=await p.evaluate(async()=>{
      const [{receiptFromText},{readHere}]=await Promise.all(['receipt-text','receipt-reader'].map(x=>
        import('/chizu/modules/ledger/'+x+'.mjs')));
      const c=document.createElement('canvas');c.width=970;c.height=700;
      const g=c.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,970,700);
      g.fillStyle='#000';g.font='bold 51px sans-serif';
      ['星河文具店','2026-12-26 14:20','筆記本             120','明信片              30','總計 NT$150']
        .forEach((s,i)=>g.fillText(s,95,110+i*109));
      const photo=await new Promise(r=>c.toBlob(r));
      const text=await readHere(photo,()=>true);
      return receiptFromText(text,{base:'TWD',today:'2026-12-27'}).row;
    });
    assert.deepEqual(chinese?.items,[{name:'筆記本',n:1,amount:120},{name:'明信片',n:1,amount:30}]);
    assert.deepEqual([chinese?.shop,chinese?.amount,chinese?.date,chinese?.time],['星河文具店',150,'2026-12-26','14:20']);
    assert.deepEqual(errors,[]);
  }else assert.deepEqual(got,[]);
  await host.context().close();
  console.log('✓ 網站不下載外部引擎、iOS 介面、Android 子頁轉檔與預覽，'+(dir?'真實 WASM 與語言檔':'使用介面替身'));
},{respond});

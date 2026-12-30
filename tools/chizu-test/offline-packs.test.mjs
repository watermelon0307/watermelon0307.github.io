// 以記憶體快取執行正式 worker 的安裝事件。逐筆比對位元組，包含 PDF 字碼表。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {tcFaces} from '../chizu-build/offline-fonts.mjs';

const base=new URL('https://local.test/chizu/');
const file=name=>readFileSync(new URL('../../chizu/'+name,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const worker=file('sw.js').toString();
const metadata={self:{}};
runInNewContext(file('files.js').toString(),metadata);
const manifest=metadata.self.FILES;
const absolute=name=>new URL(name,base).href;

function boot(data,load,{stored=new Map(),old,compression=true,discard,registration={},invalid=false,deleted}={}) {
  const listeners=new Map(),requests=[],progress=[],unrelated=[];
  const globals={
    location:new URL('sw.js',base),FILES:data,registration,crypto:webcrypto,importScripts(){},
    clients:{async matchAll({type,includeUncontrolled}){
      if(type!=='window'||!includeUncontrolled)return [];
      return [
        {url:absolute('money.html#/ledger'),postMessage:msg=>progress.push(msg)},
        {url:absolute('../'),postMessage:msg=>unrelated.push(msg)}
      ];
    }},
    addEventListener(type,fn){listeners.set(type,fn);},
    URL,Request,Response,Headers,Blob,DecompressionStream:compression?DecompressionStream:undefined,
    async fetch(url){
      const path=new URL(url).pathname;
      assert.equal(new URL(url).origin,base.origin);
      requests.push(path);
      const bytes=load(path);
      if(bytes instanceof Response)return bytes;
      return bytes?new Response(bytes):new Response(null,{status:404});
    },
    caches:{
      async keys(){
        return [...(old?['chizu-abcdef01']:[]),...(stored.size||invalid?['chizu-'+data.v]:[]),'chizu-share','chizu-run'];
      },
      async delete(name){
        deleted?.(name);
        assert.equal(name,'chizu-'+data.v);
        invalid=false;stored.clear();
        return true;
      },
      async open(name){
        const map=name==='chizu-'+data.v?stored:old;
        return {
          async keys(){return [...map.keys()].map(url=>({url}));},
          async match(url){return map.get(url)?.clone();},
          async put(url,response){if(!invalid&&!discard?.(url))map.set(url,response);}
        };
      }
    }
  };
  globals.self=globals;
  runInNewContext(worker,globals);
  let finished;
  listeners.get('install')({waitUntil(p){finished=p;}});
  assert.ok(finished);
  return {stored,requests,finished,progress,unrelated};
}

test('芝芝首裝合併小檔，還原每個原始檔案與 MIME，仍可逐檔比對新版',async()=>{
  const {finished,stored,requests,progress,unrelated}=boot(manifest,path=>file('..'+path));
  await finished;
  assert.equal(stored.size,Object.keys(manifest.list).length);
  assert.equal(unrelated.length,0);
  assert.ok(progress.length>0 && progress.length<=20);
  let previous=0;
  for(const event of progress) {
    assert.deepEqual(Object.keys(event).sort(),['done','total','type']);
    assert.equal(event.type,'cz-offline-progress');
    assert.equal(event.total,stored.size);
    assert.ok(event.done>previous && event.done<event.total);
    previous=event.done;
  }
  assert.ok(requests.length < stored.size/20,'冷安裝請求至少減少九成五');
  assert.deepEqual(requests.slice(0,2),['/deploy/chizu/shell.bin','/deploy/chizu/wallet.bin']);
  assert.ok(requests.includes('/deploy/chizu/wallet-fonts.bin'));
  assert.ok(requests.includes('/deploy/chizu/app-icons.bin'));
  assert.ok(!requests.some(url=>url.endsWith('.png')||url.endsWith('/noto/67.woff2')||url.endsWith('/noto/48.woff2')||url.endsWith('/mono.woff2')),'整包成功後不要再重抓圖示、卡面和工具箱字型');
  const voice='語音工作室 聽寫 字幕匯出需要每句的文字和起訖時間 整份校時 撤銷校時 待辦建議 语音工作室 听写 整份校时 撤销校时';
  for(const {name} of tcFaces(voice))assert.ok(stored.has(absolute('fonts/'+name)),name);
  // 首頁的常用字型會直接沿用 HTTP 快取。語音頁額外需要的「訖」則從字型包取得。
  for(const {name} of tcFaces('訖')){
    assert.ok(!requests.some(url=>url.endsWith('/'+name)),'語音字型缺少分包 '+name);
  }
  for(const [name,hash] of Object.entries(manifest.list)){
    const item=stored.get(absolute(name));
    assert.equal(item.headers.get('x-chizu-hash'),hash,name);
    assert.deepEqual(Buffer.from(await item.arrayBuffer()),file(name),name);
  }
  for(const [name,type] of [['modules/ledger/view.mjs','text/javascript'],['modules/ledger/style.css','text/css'],
    ['fonts/noto/67.woff2','font/woff2'],['fonts/noto/48.woff2','font/woff2'],['fonts/ui/mono.woff2','font/woff2'],['icons/money-192.png','image/png'],
    ['../vendor/pdfjs/cmaps/Adobe-CNS1-UCS2.bcmap','application/octet-stream']]){
    assert.equal(stored.get(absolute(name)).headers.get('content-type').split(';')[0],type);
  }
  console.log('首次離線安裝',stored.size,'個檔案，',requests.length,'次檔案請求');
});

const shared = ['../yw-idn.js','../yw-hans.js'];
const bundle = '/deploy/chizu/shared-js.bin';
const bundleBytes = file('..'+bundle);
const sharedList = {
  v:'abcd', list:Object.fromEntries(shared.map(path=>[path,manifest.list[path]])),
  packs:[...manifest.packs].filter(pack=>pack.name==='shared-js').map(pack=>({
    ...pack, files:[...pack.files].map(([index,size])=>[shared.indexOf(Object.keys(manifest.list)[index]),size])
  }))
};

test('主站已另行發版，芝芝首裝和續傳仍使用清單核對過的共用腳本',async()=>{
  assert.equal(sharedList.packs.length,1);
  assert.ok(sharedList.packs[0].raw);
  assert.deepEqual(sharedList.packs[0].files.map(([i])=>i),[0,1]);
  const source=path=>path===bundle?bundleBytes:Buffer.from('主站新檔');
  for (const compression of [true,false]) {
    const first=boot(sharedList,source,{compression});
    await first.finished;
    assert.deepEqual(first.requests,[bundle]);
    for (const path of shared) {
      const item=first.stored.get(absolute(path));
      assert.match(item.headers.get('content-type'),/^text\/javascript/);
      assert.equal(item.headers.get('x-chizu-hash'),manifest.list[path]);
      assert.deepEqual(Buffer.from(await item.clone().arrayBuffer()),file(path));
    }
    first.stored.delete(absolute(shared[0]));
    const resumed=boot(sharedList,source,{compression,stored:first.stored});
    await resumed.finished;
    assert.deepEqual(resumed.requests,[bundle]);
    const again=boot(sharedList,source,{compression,stored:first.stored});
    await again.finished;
    assert.deepEqual(again.requests,[]);
  }
});

test('共用分包有誤時回到原檔，兩處都無法驗證時不完成安裝',async()=>{
  const damaged=Buffer.from(bundleBytes);
  damaged[0]^=1;
  const ok=boot(sharedList,path=>path===bundle?damaged:file('..'+path));
  await ok.finished;
  assert.deepEqual(ok.requests,[bundle,'/yw-idn.js','/yw-hans.js']);
  const failed=boot(sharedList,path=>path===bundle?damaged:Buffer.from('新版'));
  await assert.rejects(failed.finished,/版本不符/);
  assert.equal(failed.stored.size,0);
  // 分包本身通過驗證也不代表把它切成任意兩段後就是兩個正確的腳本。
  const wrong={...sharedList,list:{...sharedList.list,[shared[0]]:'0000000000'}};
  const mismatch=boot(wrong,()=>bundleBytes);
  await assert.rejects(mismatch.finished,/版本不符/);
  assert.equal(mismatch.stored.has(absolute(shared[0])),false);
});

const sources=Array.from({length:12},(_,i)=>Buffer.from('export const x = "測試'+i+'";'));
const bytes=gzipSync(Buffer.concat(sources));
const pack={name:'sample',hash:sha(bytes),bytes:bytes.length,files:sources.map((b,i)=>[i,b.length])};
const data={v:'1234',packs:[pack],list:Object.fromEntries(sources.map((b,i)=>[i+'.mjs',sha(b).slice(0,10)]))};
const packUrl='/deploy/chizu/sample.bin';
const get=path=>path===packUrl?bytes:sources[parseInt(path.split('/').pop())];

test('分包不存在、內容受損或沒有解壓功能時，改讀原始檔案',async()=>{
  const broken=Buffer.from(bytes);
  broken[6]^=1;
  for(const variant of [null,broken,'legacy']){
    const {finished,requests,stored}=boot(data,path=>path===packUrl?variant:get(path),{compression:variant!=='legacy'});
    await finished;
    assert.equal(requests.filter(x=>x.endsWith('.mjs')).length,sources.length);
    assert.equal(requests.includes(packUrl),variant!=='legacy');
    assert.equal(stored.size,sources.length);
  }
});

test('安裝尾端只有一個檔案暫時失敗，在同次安裝補抓一次，其他檔案不重傳',async()=>{
  for (const failure of [new TypeError('網路中斷'),new Response('',{status:503})]) {
    let first = true;
    const load=path=>{
      if(path==='/chizu/2.mjs'&&first) {
        first=false;
        if(failure instanceof Error)throw failure;
        return failure;
      }
      return get(path);
    };
    const {finished,requests,stored}=boot(data,load,{compression:false});
    await finished;
    assert.equal(stored.size,sources.length);
    assert.equal(requests.length,sources.length+1);
    assert.equal(requests.at(-1),'/chizu/2.mjs');
  }
});

test('暫時性錯誤不無限重抓，找不到的檔案或無權讀取時不重試',async()=>{
  for (const status of [503,404,403,429]) {
    const {finished,requests,stored}=boot(data,path=>path==='/chizu/2.mjs'?new Response('',{status}):get(path),{compression:false});
    await assert.rejects(finished,new RegExp(String(status)));
    assert.equal(requests.filter(path=>path==='/chizu/2.mjs').length,status===503?2:1);
    assert.ok(!stored.has(absolute('2.mjs')));
  }
});

test('瀏覽器回收已經寫入的檔案，只修補缺少的項目，仍不完整則不能啟用',async()=>{
  for(const permanent of [false,true]){
    let writes=0;
    const {finished,requests,stored}=boot(data,get,{discard:url=>url===absolute('1.mjs') && (++writes===1 || permanent)});
    if(permanent)await assert.rejects(finished,/快取不完整/);
    else await finished;
    assert.equal(writes,2);
    assert.deepEqual(requests,[packUrl,'/chizu/1.mjs']);
    assert.equal(stored.has(absolute('1.mjs')),!permanent);
  }
});

test('同名空快取在首裝失敗後無法再寫時只重建芝芝這一版，保留已啟用或等待中的版本',async()=>{
  for(const state of ['cold','active','waiting']) {
    const dropped=[],stored=new Map();
    const registration=state==='cold'?{}:{[state]:{}};
    const {finished}=boot(data,get,{
      registration,stored,
      invalid:true,
      deleted:name=>dropped.push(name)
    });
    if(state==='cold'){
      await finished;
      assert.deepEqual(dropped,['chizu-'+data.v]);
      assert.equal(stored.size,sources.length);
    } else {
      await assert.rejects(finished,/快取不完整/);
      assert.deepEqual(dropped,[]);
    }
  }
});

test('單筆更新只補差額，先前因中斷已下載的版本不再請求',async()=>{
  const old=boot(data,get);
  await old.finished;
  assert.deepEqual(old.requests,[packUrl]);
  const saved=new Map();
  saved.set(absolute('0.mjs'),old.stored.get(absolute('0.mjs')));
  old.stored.delete(absolute('0.mjs'));
  old.stored.set(absolute('1.mjs'),new Response('上一版'));
  const update=boot(data,get,{stored:saved,old:old.stored});
  await update.finished;
  assert.deepEqual(update.requests,['/chizu/1.mjs']);
  assert.equal(saved.size,12);
  const current=boot(data,get,{stored:saved});
  await current.finished;
  assert.deepEqual(current.requests,[]);
});

test('部署期間拿到不相符的原檔，不得當成新版啟用',async()=>{
  const {finished,stored}=boot(data,path=>path==='/chizu/2.mjs'?Buffer.from('stale'):get(path),{compression:false});
  await assert.rejects(finished,/版本不符/);
  assert.equal(stored.has(absolute('2.mjs')),false);
});

// 新版下載中或等待使用者套用時，舊版仍可能收到離線開啟的要求。
function client({online=false,download,quota=false}={}) {
  const active='chizu-'+manifest.v, waiting='chizu-ab12cd34';
  const here=new Map(),next=new Map(),other=new Map();
  const stores=new Map([['chizu-share',other],[waiting,next],[active,here]]);
  const reads=[],opens=[],requests=[];
  let fetchHandler;
  const host={
    location:new URL('sw.js',base),FILES:manifest,crypto:webcrypto,importScripts(){},
    URL,Request,Response,Headers,navigator:{onLine:online},
    addEventListener(type,fn){if(type==='fetch')fetchHandler=fn;},
    async fetch(input,options){
      const url=typeof input==='string'?input:input.url;
      requests.push([url,options?.credentials,options?.redirect]);
      if(!online)throw Error('offline');
      return new Response(typeof download==='function'?download(url):download,{headers:{'content-type':'text/javascript'}});
    },
    caches:{
      async keys(){return [...stores.keys()];},
      async match(url,options){
        const keys=options?.cacheName?[options.cacheName]:stores.keys();
        for(const name of keys){
          reads.push(name);
          const item=stores.get(name)?.get(url);
          if(item)return item.clone();
        }
      },
      async open(name){
        opens.push(name);
        const store=stores.get(name);
        return {
          async match(url){reads.push(name);return store.get(url)?.clone();},
          async put(url,value){
            if(quota)throw Error('full');
            store.set(url,value);
          }
        };
      }
    }
  };
  host.self=host;
  runInNewContext(worker,host);
  function read(path,mode='cors'){
    let response;
    const request={url:absolute(path),mode,method:'GET',headers:new Headers()};
    fetchHandler({request,respondWith(result){response=result;}});
    assert.ok(response);
    return response;
  }
  function fill(map,path,bytes=file(path),hash=manifest.list[path]){
    map.set(absolute(path),new Response(bytes,{headers:{'x-chizu-hash':hash}}));
  }
  return {here,next,other,fill,read,reads,opens,requests,active,replace:map=>stores.set(active,map)};
}

test('共用腳本遭回收且主站先行更新，修復只取本版分包，不附帶身分或查詢參數',async()=>{
  const path=shared[0];
  const {read,requests,here}=client({online:true,download:url=>url.startsWith(absolute('..'+bundle+'?'))?bundleBytes:Buffer.from('主站更新')});
  const result=await read(path+'?test=1');
  assert.ok(result.ok);
  assert.ok(here.has(absolute(path)));
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),file(path));
  assert.deepEqual(requests,[
    [absolute(path),'omit','error'],
    [absolute('..'+bundle+'?v='+sharedList.packs[0].hash.slice(0,12)),'omit','error']
  ]);
  const bad=client({online:true,download:Buffer.from('未通過驗證')});
  assert.equal((await bad.read(path)).type,'error');
  assert.equal(bad.here.size,0);
  const offline=client();
  assert.equal((await offline.read(path)).type,'error');
  assert.deepEqual(offline.requests,[]);
});

test('同批離線資源只開啟快取一次，快取物件被更換後會按名稱重查',async()=>{
  const {here,fill,read,reads,opens,requests,active,replace}=client();
  const paths=['index.html','shell/main.mjs','money.html'];
  for(const path of paths)fill(here,path);
  const files=await Promise.all(paths.map(path=>read(path)));
  assert.ok(files.every(res=>res.ok));
  assert.deepEqual(opens,[active]);
  replace(new Map(here));
  here.clear();
  for(const path of paths)assert.ok((await read(path)).ok);
  assert.deepEqual(opens,[active,active]);
  assert.ok(reads.every(name=>name===active));
  assert.deepEqual(requests,[]);
});

test('小金庫沒有入口副本時不混用等待更新的首頁、分享區與現行程式',async()=>{
  const {here,next,other,fill,read,requests,reads}=client();
  fill(other,'index.html','不屬於版本快取');
  fill(next,'index.html','尚未確認的首頁','changed');
  fill(here,'shell/main.mjs');
  const res=await read('money.html?intake=private','navigate');
  assert.equal(res.status,503);
  assert.equal(res.headers.get('cache-control'),'no-store');
  const message=await res.text();
  assert.match(message,/保留網站資料/);
  assert.doesNotMatch(message,/private|不屬於版本快取|尚未確認/);
  const nonce=message.match(/<script nonce="([a-f0-9]+)">/)?.[1];
  assert.ok(nonce&&message.includes('重新載入'));
  assert.ok(res.headers.get('content-security-policy').includes("script-src 'nonce-"+nonce+"'"));
  assert.equal(res.headers.get('referrer-policy'),'no-referrer');
  assert.deepEqual(Buffer.from(await (await read('shell/main.mjs')).arrayBuffer()),file('shell/main.mjs'));
  assert.ok(!reads.includes('chizu-share'));
  assert.deepEqual(requests,[]);
});

test('離線修復遺失的卡片程式，僅接受內容相符的版本，修復後直接命中現行快取',async()=>{
  const {here,next,fill,read,requests,reads,active}=client();
  const path='modules/ledger/card-face.mjs';
  fill(here,path,'舊版','outdated');
  fill(next,path,'內容和標記不同');
  assert.ok(!(await read(path)).ok);
  fill(next,path);
  assert.deepEqual(Buffer.from(await (await read(path)).arrayBuffer()),file(path));
  next.clear();
  reads.length=0;
  assert.deepEqual(Buffer.from(await (await read(path+'?from=card')).arrayBuffer()),file(path));
  assert.deepEqual(reads,[active]);
  assert.deepEqual(requests,[]);
});

test('兩個入口可用同版共用內容修復彼此，保留各自的啟動方式、分享目標和隱私設定',async()=>{
  for(const [missing,sibling] of [['money.html','index.html'],['index.html','money.html']]){
    for(const quota of [false,true]){
      const {here,next,other,fill,read,requests,reads}=client({online:true,quota});
      fill(next,missing,'不同版本','different');
      fill(other,missing,'分享區');
      fill(here,sibling);
      const res=await read(missing+'?intake=local-only','navigate');
      assert.equal(res.status,200);
      assert.match(res.headers.get('content-type'),/^text\/html/);
      assert.deepEqual(Buffer.from(await res.arrayBuffer()),file(missing));
      assert.equal(here.has(absolute(missing)),!quota);
      if(!quota){
        here.delete(absolute(sibling));
        const again=await read(missing==='index.html'?'':missing,'navigate');
        assert.deepEqual(Buffer.from(await again.arrayBuffer()),file(missing));
      }
      assert.deepEqual(requests,[]);
      assert.ok(!reads.includes('chizu-share'));
    }
  }
});

test('共用內容損壞或標記不符時不開啟另一個應用，連線後只取回原入口',async()=>{
  for(const [bytes,tag] of [[file('index.html'),'stale'],[manifest.entryHeads['index.html']+'<body>受損的內容</body>'],['缺少共用區段']]){
    for(const online of [false,true]){
      const {here,fill,read,requests}=client({online,download:file('money.html')});
      fill(here,'index.html',bytes,tag);
      const res=await read('money.html?intake=local-only','navigate');
      if(online){
        assert.deepEqual(Buffer.from(await res.arrayBuffer()),file('money.html'));
        assert.deepEqual(requests,[[absolute('money.html'),'omit','error']]);
      }else{
        assert.equal(res.status,503);
        assert.doesNotMatch(await res.text(),/local-only|受損的內容|缺少共用區段/);
        assert.equal(here.has(absolute('money.html')),false);
      }
    }
  }
});

test('重連只向公開路徑補取符合本版的內容，空間不足時仍可開啟',async()=>{
  const path='shell/main.mjs',url=absolute(path);
  for(const quota of [false,true]){
    const {read,requests,here}=client({online:true,download:file(path),quota});
    const res=await read(path+'?from=private');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),file(path));
    assert.deepEqual(requests,[[url,'omit','error']]);
    assert.equal(here.has(url),!quota);
  }
  const {read,here}=client({online:true,download:'different'});
  assert.ok(!(await read(path)).ok);
  assert.ok(!here.has(url));
});

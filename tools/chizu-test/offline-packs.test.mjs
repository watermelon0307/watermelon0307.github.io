// 以記憶體快取執行正式 worker 的安裝事件。逐筆比對位元組，包含 PDF 字碼表。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const base=new URL('https://local.test/chizu/');
const file=name=>readFileSync(new URL('../../chizu/'+name,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const worker=file('sw.js').toString();
const metadata={self:{}};
runInNewContext(file('files.js').toString(),metadata);
const manifest=metadata.self.FILES;
const absolute=name=>new URL(name,base).href;

function boot(data,load,{stored=new Map(),old,compression=true}={}) {
  const listeners=new Map(),requests=[],progress=[],unrelated=[];
  const globals={
    location:new URL('sw.js',base),FILES:data,crypto:webcrypto,importScripts(){},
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
      return bytes?new Response(bytes):new Response(null,{status:404});
    },
    caches:{
      async keys(){return old?['chizu-abcdef01']:[];},
      async open(name){
        const map=name==='chizu-'+data.v?stored:old;
        return {
          async keys(){return [...map.keys()].map(url=>({url}));},
          async match(url){return map.get(url)?.clone();},
          async put(url,response){map.set(url,response);}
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
  assert.ok(!requests.some(url=>url.endsWith('.png')||url.endsWith('/noto/67.woff2')||url.endsWith('/mono.woff2')),'整包成功後不要再重抓圖示和卡面字型');
  for(const [name,hash] of Object.entries(manifest.list)){
    const item=stored.get(absolute(name));
    assert.equal(item.headers.get('x-chizu-hash'),hash,name);
    assert.deepEqual(Buffer.from(await item.arrayBuffer()),file(name),name);
  }
  for(const [name,type] of [['modules/ledger/view.mjs','text/javascript'],['modules/ledger/style.css','text/css'],
    ['fonts/noto/67.woff2','font/woff2'],['fonts/ui/mono.woff2','font/woff2'],['icons/money-192.png','image/png'],
    ['../vendor/pdfjs/cmaps/Adobe-CNS1-UCS2.bcmap','application/octet-stream']]){
    assert.equal(stored.get(absolute(name)).headers.get('content-type').split(';')[0],type);
  }
  console.log('首次離線安裝',stored.size,'個檔案，',requests.length,'次檔案請求');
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

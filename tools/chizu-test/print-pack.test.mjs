import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {printPack} from '../chizu-build/print-pack.mjs';

const {descriptor,assets}=printPack();
const base='https://local.test/chizu/';
const file=path=>readFileSync(new URL('../../'+path,import.meta.url));
const bytes=file('deploy/chizu/print/reader.bin');
const source=file('chizu/sw.js').toString(),manifest={self:{}};
runInNewContext(file('chizu/files.js').toString(),manifest);
const cacheName='chizu-print-'+descriptor.hash;

// 使用真正的讀字包和 service worker，替換網路、Cache Storage 及分頁通訊。
function host(load=()=>bytes){
  const events=[],requests=[],updates=[],pending=[];
  const installed=new Map([['chizu-before',new Map()]]);
  const globals={
    location:new URL('sw.js',base),FILES:{list:{},reader:descriptor},
    async fetch(url,options){
      requests.push({url,options});
      return new Response(await load(options.signal));
    },
    importScripts(){},crypto:webcrypto,AbortController,URL,Headers,Request,Response,Blob,
    DecompressionStream,setTimeout,clearTimeout,
    clients:{matchAll:async()=>[
      {url:base+'money.html',postMessage:m=>updates.push(m.type)},
      {url:'https://local.test/',postMessage:()=>updates.push('unexpected')}
    ]},
    addEventListener(type,fn){if(type==='message')events.push(fn);},
    caches:{
      async has(k){return installed.has(k);},
      async delete(k){return installed.delete(k);},
      async open(k){
        if(!installed.has(k))installed.set(k,new Map());
        const m=installed.get(k);
        return {keys:async()=>[...m.keys()].map(url=>({url})),put:async(url,r)=>{m.set(url,r);}};
      }
    }
  };
  globals.self=globals;
  runInNewContext(source,globals);
  function send(action,url=base+'money.html'){
    let response;
    const port={postMessage:r=>{response=r;},close(){}};
    const e={data:{type:'cz-print',action},ports:[port],source:{url},waitUntil:p=>pending.push(p)};
    events.forEach(fn=>fn(e));
    const done=Promise.all(pending.splice(0)).then(()=>response?.state);
    return {done,stop:()=>port.onmessage?.({data:'cancel'})};
  }
  return {requests,updates,installed,send};
}

test('讀字包只在使用者選擇後下載，逐檔核對，移除不影響主程式',async()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(manifest.self.FILES.reader)),descriptor);
  assert.equal(descriptor.files.length,6);
  const {requests,updates,installed,send}=host();
  assert.equal(await send('install','https://local.test/').done,undefined);
  assert.equal(await send('install','https://other.test/chizu/').done,undefined);
  assert.equal(await send('unknown').done,undefined);
  assert.equal(await send('status').done,'idle');
  assert.equal(requests.length,0);
  assert.equal(await send('install').done,'ready');
  assert.equal(await send('install').done,'ready');
  assert.equal(requests.length,1);
  const [{url,options}]=requests;
  assert.equal(url,'https://local.test/deploy/chizu/print/reader.bin?v='+descriptor.hash.slice(0,12));
  assert.equal(options.credentials,'omit');
  assert.equal(options.referrerPolicy,'no-referrer');
  assert.equal(options.redirect,'error');
  assert.equal(options.body,undefined);
  const saved=installed.get(cacheName);
  assert.equal(saved.size,6);
  for(const [path] of descriptor.files){
    const r=saved.get(base+'vendor/tesseract/'+path);
    assert.ok(r,path);
    assert.equal(r.headers.get('content-type').split(';')[0],path.endsWith('.js')?'text/javascript':'application/octet-stream');
    assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');
    if(path==='worker.min.js')assert.match(r.headers.get('content-security-policy'),/default-src 'none'/);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),assets[path]);
  }
  saved.delete(saved.keys().next().value);
  assert.equal(await send('status').done,'idle');
  assert.equal(await send('install').done,'ready');
  assert.equal(requests.length,2);
  assert.equal(await send('remove').done,'idle');
  assert.deepEqual([...installed.keys()],['chizu-before']);
  assert.deepEqual(updates,Array(3).fill('cz-print-changed'));
});

test('離線、檔案不完整或雜湊不符都不留下半套讀字檔',async()=>{
  const broken=Buffer.from(bytes);
  broken[100]^=1;
  for(const load of [()=>broken,()=>bytes.subarray(1),()=>{throw Error('offline');}]){
    const {send,installed}=host(load);
    assert.equal(await send('install').done,'failed');
    assert.equal(await send('status').done,'idle');
    assert.deepEqual([...installed.keys()],['chizu-before']);
  }
});

test('兩個分頁不會重複下載，取消後可以重試',async()=>{
  let started,once=true;
  const ready=new Promise(r=>{started=r;});
  const {requests,installed,send}=host(signal=>{
    if(!once)return bytes;
    once=false;
    return new Promise((_,reject)=>{
      signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});
      started();
    });
  });
  const transfer=send('install');
  await ready;
  assert.equal(await send('install').done,'busy');
  assert.equal(await send('remove').done,'busy');
  assert.equal(requests.length,1);
  transfer.stop();
  assert.equal(await transfer.done,'failed');
  assert.deepEqual([...installed.keys()],['chizu-before']);
  assert.equal(await send('install').done,'ready');
  assert.equal(requests.length,2);
});

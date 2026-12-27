// 真實表單與正式分享入口。只模擬 WebKit 把中文檔名的檔案讀成文字的那一步。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {File} from 'node:buffer';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

const worker=readFileSync(new URL('../../chizu/sw.js',import.meta.url),'utf8');
const home='https://local.test/chizu/money.html';
const bytes=Uint8Array.from({length:256},(_,i)=>i);

async function send(form,{misread=false,headers}={}){
  const listeners={};
  const env={
    URL,Request,Response,File,TextEncoder,TextDecoder,Uint8Array,crypto:webcrypto,
    location:new URL('sw.js',home),FILES:{v:'test',list:{}},importScripts(){},setTimeout(){},
    addEventListener(type,fn){(listeners[type]??=[]).push(fn);}
  };
  env.self=env;
  runInNewContext(worker,env);
  const raw=new Request(home+'?receive=1',{method:'POST',body:form});
  for(const [k,v] of Object.entries(headers||{}))raw.headers.set(k,v);
  let copy,result;
  const request={
    mode:'navigate',method:raw.method,url:raw.url,headers:raw.headers,
    clone:()=>copy=raw.clone(),
    async formData(){
      const parsed=await raw.formData();
      if(!misread)return parsed;
      const bad=new FormData();
      for(const [k,v] of parsed)bad.append(k,v instanceof File&&/[^\x00-\x7f]/.test(v.name)?'�':v);
      return bad;
    }
  };
  for(const fn of listeners.fetch)fn({request,respondWith(response){result=response;}});
  const redirect=await result;
  assert.equal(redirect.status,303);
  const id=new URL(redirect.headers.get('location')).searchParams.get('intake');
  const collect=(url=home)=>{
    let data;
    for(const fn of listeners.message)fn({
      source:{url},data:{type:'cz-wallet-collect',id},ports:[{postMessage(m){data=m;}}]
    });
    return data;
  };
  return {id,collect,copy};
}

for(const misread of [false,true]){
  test((misread?'修正誤判':'原生解析')+'後混合檔名、順序、二進位內容及單次領取都保留',async()=>{
    const form=new FormData();
    form.append('text','只預覽');
    const files=[
      new File(['名稱,日期,金額\r\n午餐,2026-12-27,50'],'日常 帳單.csv',{type:'text/csv'}),
      new File(['\r\n--another\r\nContent-Disposition: form-data; name="files"; filename="測試"\r\n',bytes],'data.cproof',{type:'application/octet-stream'}),
      new File([bytes,bytes],'共同帳本-🧀.cbook',{type:'application/octet-stream'})
    ];
    for(const f of files)form.append('files',f);
    const {id,collect,copy}=await send(form,{misread});
    assert.match(id,/^[0-9a-f]{32}$/);
    assert.equal(copy.bodyUsed,true);
    assert.equal(collect(new URL('.',home).href),undefined);
    const got=collect();
    assert.equal(got.words,'只預覽');
    assert.equal(got.files.length,files.length);
    for(const [i,f] of files.entries()){
      assert.equal(got.files[i].name,f.name);
      assert.equal(got.files[i].type,f.type);
      assert.deepEqual(new Uint8Array(await got.files[i].arrayBuffer()),new Uint8Array(await f.arrayBuffer()));
    }
    assert.equal(collect(),null);
  });
}

test('不把一般文字欄位當作檔案，不交付缺少標頭或檔案數不符的分享',async()=>{
  const form=new FormData();
  form.append('files','receipt.csv');
  assert.equal((await send(form)).id,'empty');
  form.append('files',new File([bytes],'收據.cbook'));
  assert.equal((await send(form,{misread:true})).id,'empty');
  const headers={'content-type':'multipart/form-data'};
  assert.equal((await send(form,{headers})).id,'empty');
});

test('檔案數量及請求大小超限時不啟用修復',async()=>{
  const form=new FormData();
  for(let i=0;i<7;i++)form.append('files',new File([bytes],i+'月.csv'));
  assert.equal((await send(form,{misread:true})).id,'limit');
  const {id,copy}=await send(form,{headers:{'content-length':String(28*1024*1024+1)}});
  assert.equal(id,'limit');
  assert.equal(copy,undefined);
});

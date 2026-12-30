// Real WebCrypto, isolated origin, synthetic files and loopback-only version storage.
// Edit the settings and SQL together while the first batch is in flight. The
// published revision must never combine files from t0 and settings from t1.
import {strict as assert} from 'node:assert';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud,mockCloud} from './local-cloud.mjs';

const {browser,base,srv}=await localBrowser();
const errors=[],db=cloud();
const account='00000000-0000-4000-8000-000000000041';
const count=Number(process.env.SNAPSHOT_FILES||1024);
assert.ok(Number.isInteger(count)&&count>=8&&count<=16384);
try{
  const c=await browser.newContext({serviceWorkers:'block'});
  await mockCloud(c,base,db);
  const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/sync-test');
  await p.evaluate(({base,account,count})=>{
    const encode=s=>new TextEncoder().encode(s);
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base};
    window.YWIdn={scope:'origin',account,isCurrent:()=>true};
    window.YowenID={accessToken:async()=>'.'+btoa(JSON.stringify({sub:YWIdn.account}))+'.'};
    localStorage.setItem('warmth.cloud.on',account);
    localStorage.setItem('warmth.theme','glacier');
    const files=new Map([['sqlite:main',encode('first')]]);
    // Separate objects but few distinct contents, so we time hashing rather
    // than thousands of test uploads. The 2 MiB image must run by itself.
    for(let i=count;i>0;i--)files.set('/uploads/test/'+String(i).padStart(5,'0')+'.webp',
      new Uint8Array(i===7?2*1024*1024:4096).fill(33+i%3));
    files.set('/data/tts/local.ogg',encode('device-only-audio'));
    window.__yuwenLocal={files,ok:true,flush:async()=>{},put:async(k,v)=>files.set(k,v)};
    const subtle=crypto.subtle;
    const original=subtle.digest.bind(subtle);
    let active=0,bytes=0;
    const stat=window.seen={calls:0,peak:0,large:0,edited:false,small:0};
    subtle.digest=async function(name,b){
      if(b.byteLength===4096||b.byteLength===2*1024*1024){
        if(!stat.edited){
          stat.edited=true;
          stat.start=performance.now();
          localStorage.setItem('warmth.theme','orchid');
          files.set('sqlite:main',encode('second'));
          window.__yuwenDirty('sqlite:main');
        }
        if(b.byteLength===4096)stat.small++;
        stat.calls++;
      }
      active++;bytes+=b.byteLength;
      stat.peak=Math.max(active,stat.peak);
      if(bytes>1024*1024)stat.large=Math.max(active,stat.large);
      try{return await original(name,b);}
      finally{
        active--;bytes-=b.byteLength;
        if(stat.calls===count&&!active&&stat.ms===undefined)stat.ms=Math.round(performance.now()-stat.start);
      }
    };
  },{base,account,count});
  await p.addScriptTag({url:base+'/yw-cloud-save.js'});
  const sync=()=>p.evaluate(async()=>{await YWCloud.syncNow();return {state:YWCloud.status().state,...seen};});
  const raw=f=>{
    const body=db.blobs.get(f.h+(f.z?'.gz':''));
    const data=f.z?gunzipSync(body):body;
    assert.equal(data.length,f.n);
    assert.equal(createHash('sha256').update(data).digest('hex'),f.h);
    return data;
  };
  const revision=()=>{
    const {files,ls}=db.meta.manifest;
    assert.equal(files.length,count+1);
    assert.deepEqual(files.map(f=>f.p),files.map(f=>f.p).sort());
    return [raw(files.find(f=>f.p==='sqlite:main')).toString(),JSON.parse(raw(ls))['warmth.theme']];
  };
  const a=await sync();
  assert.equal(a.state,'pending');
  assert.equal(db.commits,1);
  console.log('initial',a.ms,'ms',a.calls,'hashes, concurrency',a.peak,'large',a.large,revision());
  assert.deepEqual(revision(),['first','glacier']);
  assert.equal(a.calls,count);
  assert.equal(a.small,count-1);
  assert.equal(a.large,1);
  assert.ok(a.peak>=2&&a.peak<=4);
  const b=await sync();
  assert.equal(b.state,'idle');
  assert.equal(b.calls,count,'unchanged objects must reuse their checksums');
  assert.deepEqual(revision(),['second','orchid']);
  assert.equal(db.commits,2);
  assert.equal((await sync()).state,'idle');
  assert.equal(db.commits,2);
  assert.deepEqual(errors,[]);
  console.log('✓ two consistent revisions, no duplicate upload');
  // Keep subsequent tests small and verify there are no side effects before
  // an entire local snapshot is available and the writer is still valid.
  const uploads=db.uploads;
  const fail=kind=>p.evaluate(async kind=>{
    const local=__yuwenLocal;
    for(let i=0;i<100;i++)local.files.set('/data/probe-'+i,new Uint8Array(2048).fill(53));
    __yuwenDirty('/data/probe-0');
    const subtle=crypto.subtle,previous=subtle.digest;
    let started=0;
    subtle.digest=async(name,b)=>{
      if(b.byteLength===2048&&++started===1){
        if(kind==='error')throw new Error('test interruption');
        document.dispatchEvent(new Event('yw:writer-paused'));
      }
      return previous.call(subtle,name,b);
    };
    try{
      await YWCloud.syncNow();
      return {started,state:YWCloud.status().state};
    }finally{subtle.digest=previous;}
  },kind);
  const early=await fail('error');
  assert.equal(early.state,'error');
  assert.ok(early.started>0&&early.started<=4);
  assert.equal(db.commits,2);
  assert.equal(db.uploads,uploads);
  const retry=await sync();
  assert.equal(retry.state,'idle');
  assert.equal(db.commits,3);
  assert.equal(db.uploads,uploads+1,'new identical contents uploaded once after retry');
  const late=await fail('pause');
  assert.equal(late.state,'signedout');
  assert.ok(late.started>0&&late.started<=4);
  assert.equal(db.commits,3);
  assert.equal(db.uploads,uploads+1);
  assert.deepEqual(errors,[]);
  console.log('✓ failed check retained the previous revision, retry and writer revocation respected');
}finally{await browser.close();srv.close();}

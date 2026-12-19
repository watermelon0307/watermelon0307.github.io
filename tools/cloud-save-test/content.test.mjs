// Run the production transfer, ownership and retention functions with synthetic
// files. All storage, identities and network responses stay in this process.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';

const src=readFileSync(new URL('../../yw-cloud-save.js',import.meta.url),'utf8');
function part(start,end){
  const i=src.indexOf('  '+start), j=src.indexOf('  '+end,i+1);
  assert.ok(i>=0 && j>i,start);
  return src.slice(i,j);
}
const body=[
  src.match(/^  function mkErr.*$/m)[0],src.match(/^  const NO_GZ.*$/m)[0],
  part('async function pool(','// ---------------------------------------------------------------- 雲端（'),
  part('let sessionEpoch','function retryDelay('),
  part('function oldBlob(','function stPut('),
  part('async function stListRaw(','function stGet('),
  part('const hcache','function isShared('),
  part('function manifestSignature(','async function snapshot('),
  part('function assertReceipt(','function acknowledge('),
  part('function checkVersion(','async function latest('),
  part('function sameVersion(','function autoPull('),
  part('async function inspectManifest(','async function undoRestore(')
].join('\n');
const encode=s=>new TextEncoder().encode(s);
const hash=b=>createHash('sha256').update(b).digest('hex');
const data=encode('reading club\n'.repeat(250));
const id='00000000-0000-4000-8000-000000000031';
const other='00000000-0000-4000-8000-000000000027';
const row=(p,bytes,z=0)=>({p,h:hash(bytes),n:bytes.length,z});
const file=(p,bytes)=>({...row(p,bytes),bytes});
const media=row('/uploads/a',data);
const alias={...media,p:'/uploads/b'};
const gz=Uint8Array.from(gzipSync(data));
const phase=()=>new Promise(r=>setImmediate(r));
function scenario(){
  const files=[{...media},{...alias}];
  const snap={lsObj:{},files:[],epoch:0,receipt:'one',identity:'origin',owner:id,sig:'local',generation:0};
  const manifest={v:1,files},meta={rev:2,scope:'origin',manifest};
  const guard={snap,meta},db={restoreFiles(){}};
  const seen={get:[],put:[],drop:[],commit:[],progress:[],before:0,applied:null,released:0};
  let receipt='one',identity='origin';
  const state={
    W:{CompressionStream,DecompressionStream},S:{uid:id},CAN_GZ:true,crypto,Blob,Response,Uint8Array,
    AbortController,clearTimeout(){},setTimeout(){},slowT:0,pullCtl:null,K_REC:'receipt',K_GC:'gc',
    enc:encode,dec:b=>new TextDecoder().decode(b),isOn:()=>true,scope:()=>identity,edits:0,rec:()=>null,
    token:async()=>id,uidOf:x=>x,lsGet:k=>k==='receipt'?receipt:'',lsSet(){},lsDel(k){assert.equal(k,'warmth.cloud.review');seen.released++;},lsExport:()=>({}),
    settingsSignature:JSON.stringify,summary:async()=>({}),device:()=>({}),acknowledge(){},
    set(){},overlay(_,progress){seen.progress.push(progress);},endPull(){},
    snapshot:async()=>snap,local:()=>db,latest:async()=>meta,rpc:async()=>meta,
    stGet:async p=>{seen.get.push(p);return p.endsWith('.gz')?gz:data;},
    stPut:async(p,b)=>seen.put.push({p,b}),isRls:()=>false,BUCKET:'test',http:async()=>[],
    stDel:async paths=>seen.drop.push(...paths),
    undoOp:async()=>{seen.before++;},restoreLocal:async(_,files)=>{seen.applied=files;throw Error('installed');}
  };
  const env=vm.createContext(state);
  vm.runInContext(body,env);
  const pull=()=>env.pull('auto',null,guard);
  const success=async()=>{
    await assert.rejects(pull(),{message:'installed'});
    assert.equal(seen.before,1);
    assert.ok(seen.applied);
  };
  const reject=async code=>{
    await assert.rejects(pull(),{code});assert.equal(seen.before,0);assert.equal(seen.applied,null);
  };
  return {env,seen,snap,manifest,meta,files,success,reject,
    advance(){receipt='two';},switchScope(){identity=other;}};
}

test('plan counts logical paths, validates all lengths and keeps old encodings distinct',()=>{
  const {env}=scenario();
  const empty=row('/data/empty',new Uint8Array());
  const items=[media,alias,{...alias,z:1},empty];
  assert.equal(env.transferPlan(items,false).batches.length,2);
  const d=env.transferPlan(items,true);
  assert.equal(d.batches.length,3);
  assert.equal(d.total,3*media.n);
  assert.equal(env.transferPlan([empty],true).total,0);
  for(const item of [{n:1,z:1},{h:[media.h]},{n:NaN},{n:-1},{n:0.5},{h:hash(gz),n:Number.MAX_SAFE_INTEGER},{z:2},{z:'0'},{z:{}}]){
    assert.throws(()=>env.transferPlan([media,{...alias,...item}],true),{code:'SAVE_CORRUPT'});
  }
});

test('bad fields, duplicate paths, invalid size or a future format do not start downloads',async()=>{
  for(const defect of ['n','z','path','hash','size','settings','version']){
    const x=scenario();
    if(defect==='n')x.files[1].n--;
    if(defect==='z')x.files[1].z='false';
    if(defect==='path')x.files[1].p=media.p;
    if(defect==='hash')x.files[1].h='z'.repeat(64);
    if(defect==='size')x.meta.size=media.n;
    if(defect==='settings')x.manifest.ls=false;
    if(defect==='version')x.manifest.v=2;
    await x.reject(defect==='version'?'SAVE_OLD':'SAVE_CORRUPT');
    assert.equal(x.seen.get.length,0);
  }
});

test('legacy raw and gzip aliases verify both stored objects and restore independent arrays',async()=>{
  const x=scenario();
  x.files.push({...media,p:'/uploads/c',z:true},{...media,p:'/uploads/d',z:1});
  x.meta.size=media.n*4;
  await x.success();
  assert.equal(x.seen.get.length,2);
  assert.equal(x.seen.get.filter(p=>p.endsWith('.gz')).length,1);
  assert.equal(new Set([...x.seen.applied.values()].map(b=>b.buffer)).size,4);
  for(const f of x.files)assert.deepEqual(x.seen.applied.get(f.p),data);
  assert.equal(x.seen.progress.filter(p=>p===0.98).length,1);
});

test('unavailable gzip, truncated data, too many or too few decoded bytes cannot be installed',async()=>{
  for(const problem of ['old','truncated','large','small','wrong']){
    const x=scenario();
    for(const f of x.files)f.z=1;
    if(problem==='old')x.env.CAN_GZ=false;
    if(problem==='truncated')x.env.stGet=async()=>gz.slice(0,-5);
    if(problem==='large')x.env.stGet=async()=>gzipSync(new Uint8Array(250000));
    if(problem==='small')x.env.stGet=async()=>gzipSync(data.slice(0,-1));
    if(problem==='wrong')x.env.stGet=async()=>gzipSync(new Uint8Array(media.n));
    await x.reject(problem==='old'?'SAVE_OLD':'SAVE_CORRUPT');
  }
});

test('local bytes are copied then hashed even if the source already has a cached hash',async()=>{
  const x=scenario(),bytes=data.slice();
  x.snap.files=[file('/uploads/renamed',bytes)];
  assert.equal(await x.env.sha(bytes),media.h);
  await x.success();
  assert.equal(x.seen.get.length,0);
  assert.notEqual(x.seen.applied.get(alias.p).buffer,bytes.buffer);
  const y=scenario();
  y.snap.files=x.snap.files;
  await y.env.sha(bytes);
  bytes[0]^=1;
  await y.reject('SAVE_STALE');
  assert.equal(y.seen.get.length,0);
  assert.equal(await y.env.sha(bytes),hash(bytes),'forget stale weak-map entry');
});

test('SQLite, device credentials, speech cache and settings cannot supply local content',async()=>{
  for(const name of ['sqlite:main','/data/secret.key','/data/tts/clip.aac','#ls']){
    const x=scenario();
    x.snap.files=[file(name,data)];
    await x.success();
    assert.equal(x.seen.get.length,1,name);
  }
  const x=scenario();
  x.files.push({...media,p:'sqlite:main'});
  x.snap.files=[file(media.p,data)];
  await x.success();
  assert.equal(x.seen.get.length,1);
});

test('withdrawn access, skip, identity change and later receipt abort before local writes',async()=>{
  for(const [key,code] of [['epoch','SAVE_AUTH'],['skip','SAVE_SKIP'],['scope','SAVE_AUTH'],['stale','SAVE_STALE']]){
    const x=scenario();
    x.env.stGet=async()=>{
      if(key==='epoch')vm.runInContext('sessionEpoch++',x.env);
      if(key==='skip')x.env.pullCtl.abort();
      if(key==='scope')x.switchScope();
      if(key==='stale')x.advance();
      return data;
    };
    await x.reject(code);
  }
});

test('a skipped stream cancels decoding and preserves the cancellation result',async()=>{
  const x=scenario();
  x.files.forEach(f=>f.z=1);
  x.env.W.DecompressionStream=class {
    constructor(){return new TransformStream({transform(_,c){x.env.pullCtl.abort();c.enqueue(data);}});}
  };
  await x.reject('SAVE_SKIP');
});

function upload(){
  const x=scenario(),{env,snap,seen}=x;
  snap.files=[file('/data/1.json',data),file('/data/2.json',data)];
  snap.ls=file('#ls',encode('{}'));
  env.gcOrphans=async()=>0;
  env.keptHashes=async()=>[media.h,snap.ls.h];
  env.rpc=async(name,params)=>{
    assert.equal(name,'warmth_save_commit');
    seen.commit.push(params.p_manifest);
    return {rev:1,scope:'origin'};
  };
  x.push=()=>env.push(0,snap,{});
  return x;
}

test('upload uses a single encoding across equal files while preserving all manifest paths',async()=>{
  for(const variant of ['mixed','compressed','present','rawOnly','noGzip']){
    const x=upload();
    if(variant==='mixed')x.snap.files[1].p='/audio/clip.mp3';
    if(variant==='present')x.env.stList=async()=>new Set([media.h+'.gz']);
    if(variant==='rawOnly')x.env.stList=async()=>new Set([media.h]);
    if(variant==='noGzip'){
      x.env.CAN_GZ=false;
      x.env.stList=async()=>new Set([media.h+'.gz']);
    }
    await x.push();
    await phase();
    const compressed=variant==='compressed'||variant==='present';
    assert.equal(x.seen.put.length,['present','rawOnly'].includes(variant)?1:2);
    assert.equal(x.seen.commit.length,1);
    assert.equal(x.seen.released,1);
    const files=x.seen.commit[0].files;
    assert.equal(files.length,2);
    assert.deepEqual(Array.from(files,f=>f.p),x.snap.files.map(f=>f.p));
    assert.ok(files.every(f=>f.h===media.h && f.n===data.length && f.z===Number(compressed)));
    assert.equal(x.seen.drop.length,0);
  }
});

test('failed, cancelled or stale uploads never commit and do not leave transfers running',async()=>{
  for(const mode of ['rejected','empty','signedOut','receipt']){
    const x=upload();
    let active=0;
    x.env.stPut=async p=>{
      active++;
      try {
        if(p.endsWith(x.snap.ls.h))return await phase();
        if(mode==='signedOut')x.switchScope();
        if(mode==='receipt')x.advance();
        if(mode==='rejected')throw Object.assign(Error(),{code:'SAVE_NET'});
        if(mode==='empty')throw null;
      } finally {active--;}
    };
    await assert.rejects(x.push(),{code:{rejected:'SAVE_NET',empty:'SAVE_HTTP',signedOut:'SAVE_AUTH',receipt:'SAVE_STALE'}[mode]});
    assert.equal(x.seen.commit.length,0);
    assert.equal(active,0);
  }
});

test('retry after quota cleanup is shared across aliases and stops when it cannot free space',async()=>{
  for(const recovered of [true,false]){
    const x=upload();
    let clean=0;
    const attempts=new Map();
    x.env.gcOrphans=async force=>{if(force)clean++;return Number(recovered);};
    x.env.isRls=e=>e.quota;
    x.env.quotaErr=async()=>Object.assign(Error(),{code:'SAVE_FULL'});
    x.env.stPut=async p=>{
      attempts.set(p,(attempts.get(p)||0)+1);
      if(attempts.get(p)===1)throw Object.assign(Error(),{quota:true});
    };
    if(recovered)await x.push();
    else await assert.rejects(x.push(),{code:'SAVE_FULL'});
    assert.equal(clean,1);
    assert.ok([...attempts.values()].every(n=>n===(recovered?2:1)));
    assert.equal(x.seen.commit.length,Number(recovered));
  }
});

test('invalid history, omitted active bytes and non-blob names never allow accidental deletion',async()=>{
  const old='c'.repeat(64);
  for(const mode of ['missing','empty','outdated','partial','invalid','valid']){
    const x=upload();
    const active=[media.h,x.snap.ls.h];
    x.env.http=async()=>[...active,media.h+'.gz',old+'.gz','../'+old,old+'.gz.gz','tmp','',old.toUpperCase(),null]
      .map(name=>({name,id:'real',updated_at:'2020-01-01T00:00:00.000Z'}));
    x.env.keptHashes=async()=>({missing:null,empty:[],outdated:[old],partial:[media.h],invalid:[...active,17],valid:active})[mode];
    await x.push();
    await phase();
    assert.deepEqual(x.seen.drop,mode==='valid'?[id+'/origin/b/'+old+'.gz']:[]);
  }
});

test('orphan cleanup only removes old canonical files from a verified unused scope',async()=>{
  const old='a'.repeat(64),retained='b'.repeat(64);
  const at=new Date(Date.now()-3*86400000).toISOString();
  for(const mode of ['ok','invalid','noScopes','wrongScope','badKeep','failedKeep','ownerChange','noCandidates']){
    const x=scenario();
    const lists=[],calls=[];
    x.env.rpc=async(name,args)=>{
      calls.push(name);
      if(name==='warmth_save_usage')return ({invalid:{scopes:'origin'},noScopes:{},wrongScope:{scopes:[null]}})[mode]||{scopes:[id]};
      assert.equal(name,'warmth_save_history_blobs');
      assert.equal(args.p_scope,other);
      if(mode==='failedKeep')throw Error();
      if(mode==='ownerChange')vm.runInContext('sessionEpoch++',x.env);
      return mode==='badKeep'?[null]:[retained];
    };
    x.env.stListRaw=async prefix=>{
      lists.push(prefix);
      if(prefix===id+'/')return ['origin',id,other,'../other','temp','not-a-uuid'].map(name=>({id:null,name}));
      assert.equal(prefix,id+'/'+other+'/b');
      const sample={id:'object',updated_at:at};
      if(mode==='noCandidates')return [{...sample,name:old,updated_at:new Date().toISOString()}];
      return [
        {...sample,name:old},{...sample,name:old+'.gz'},
        {...sample,name:retained},{...sample,name:retained+'.gz'},
        {...sample,name:'../'+old},{...sample,name:old+'.tmp'},
        {...sample,name:'f'.repeat(64),updated_at:'invalid'}, {name:'e'.repeat(64),created_at:at},
        {...sample,name:'1'.repeat(64),updated_at:new Date().toISOString()}
      ];
    };
    if(mode==='ownerChange')await assert.rejects(x.env.gcOrphans(true),{code:'SAVE_AUTH'});
    else assert.equal(await x.env.gcOrphans(true),mode==='ok'?2:0);
    assert.deepEqual(x.seen.drop,mode==='ok'?[old,old+'.gz'].map(n=>id+'/'+other+'/b/'+n):[]);
    if(['invalid','noScopes','wrongScope'].includes(mode))assert.equal(lists.length,0);
    if(mode==='noCandidates')assert.deepEqual(calls,['warmth_save_usage']);
  }
});

test('skip history requests for new or referenced content, preserve recent and undated files',async()=>{
  for(const eligible of [true,false]){
    const x=upload();
    const old='d'.repeat(64),fresh='e'.repeat(64);
    let calls=0;
    const then='2020-01-01T00:00:00Z';
    x.env.http=async(_,url,body)=>{
      const {offset}=JSON.parse(body);
      if(!offset)return Array.from({length:1000},(_,i)=>({name:i?media.h:x.snap.ls.h,id:i,created_at:then}));
      assert.equal(offset,1000);
      return [
        {name:fresh,id:'recent',created_at:then,updated_at:new Date().toISOString()},
        {name:'a'.repeat(64),id:'untimed'},
        {name:'b'.repeat(64),created_at:then},
        {name:old,id:'prior',created_at:eligible?then:'invalid'}
      ];
    };
    x.env.keptHashes=async()=>{calls++;return [media.h,x.snap.ls.h];};
    await x.push();
    await phase();
    assert.equal(calls,Number(eligible));
    assert.deepEqual(x.seen.drop,eligible?[id+'/origin/b/'+old]:[]);
    assert.equal(x.seen.put.length,0);
  }
});

test('a local change during the manifest request asks again before the first blob',async()=>{
  for(const settings of [true,false]){
    const x=scenario();
    x.env.rpc=async()=>{
      if(settings)x.env.lsExport=()=>({theme:'ice'});
      else x.env.edits++;
      return x.meta;
    };
    x.env.choose=async kind=>{throw Object.assign(Error(),{code:kind});};
    await x.reject('conflict');
    assert.deepEqual(x.seen.get,[]);
  }
});

// CALL_SYNC=1 [SYNC_OUT=file] node tools/call-test/call.e2e.mjs
// The real cloud controller sends the running app's SQLite copies to this
// loopback test server. No real identity, remote storage or microphone.
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sampleBytes=2*1024*1024;
const bodies=new Map(),captures=[];
const first=Promise.withResolvers(),release=Promise.withResolvers();
const result={sampleBytes,versions:[],unexpected:[],transferred:0,largeTransfers:0};
let meta=null,started=0,receiving=false;

async function serve(req,res){
  const url=new URL(req.url,'http://localhost'),name=url.pathname.split('/').at(-1);
  const send=(data,status=200)=>res.writeHead(status,{'content-type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data));
  const upload=url.pathname.startsWith('/sync-fixture/storage/v1/object/warmth-saves/');
  const big=upload && Number(req.headers['content-length'])>=sampleBytes;
  const parts=[];
  for await(const chunk of req){
    parts.push(chunk);
    if(big && parts.length===1){
      result.largeTransfers++;
      result.receivedWhenPaused=chunk.length;
      receiving=true;
      first.resolve();
      // Make the overlap deterministic. Do not consume the remaining
      // request until the transcript and the minimized call have both updated.
      await release.promise;
      receiving=false;
    }
  }
  const data=Buffer.concat(parts);
  if(upload){
    if(req.method==='POST'){
      const raw=name.endsWith('.gz')?gunzipSync(data):data;
      assert.equal(hash(raw),name.replace(/\.gz$/,''));
      result.transferred+=data.length;
      bodies.set(name,raw);
      return send({ok:true});
    }
    if(req.method==='DELETE')return send([]);
  }
  if(url.pathname.startsWith('/sync-fixture/storage/v1/object/list/'))
    return send([...bodies.keys()].map(name=>({name,id:name})));
  const params=data.length?JSON.parse(data.toString()):{};
  const scopes=()=>meta?[{...meta,manifest:undefined}]:[];
  if(name==='warmth_save_list')return send(scopes());
  if(name==='warmth_save_get')return send(meta);
  if(name==='warmth_save_history_list')return send(scopes());
  if(name==='warmth_save_usage')return send({scopes:meta?[meta.scope]:[]});
  if(name==='warmth_save_history_blobs')return send([...bodies.keys()].map(n=>n.replace(/\.gz$/,'')));
  if(name==='warmth_save_commit'||name==='warmth_save_commit_version'){
    assert.equal(params.p_expect,meta?.rev||0);
    if(meta){
      assert.equal(name,'warmth_save_commit_version');
      assert.equal(params.p_updated_at,meta.updated_at);
    }
    const manifest=params.p_manifest;
    const files=manifest.files.concat(manifest.ls);
    for(const file of files)assert.equal(bodies.get(file.h+(file.z?'.gz':''))?.length,file.n);
    const sqlite=manifest.files.find(f=>f.p.startsWith('sqlite:'));
    const db=bodies.get(sqlite.h+(sqlite.z?'.gz':''));
    assert.equal(db.subarray(0,15).toString(),'SQLite format 3');
    captures.push(db);
    meta={scope:params.p_scope,rev:params.p_expect+1,revision_guard:1,updated_at:new Date().toISOString(),
      device_name:params.p_device_name,summary:params.p_summary,manifest};
    result.versions.push({rev:meta.rev,checkedFiles:files.length,dbBytes:db.length,ms:Date.now()-started});
    return send(scopes()[0]);
  }
  result.unexpected.push(name);
  return send({},404);
}
export function respond(req,res){
  serve(req,res).catch(error=>{
    console.error('Local cloud service',error.message);
    result.unexpected.push('server error');
    res.writeHead(500).end();
  });
}
export async function begin(p,id){
  result.engine=p.context().browser().version();
  started=Date.now();
  const state=await p.evaluate(({id,sampleBytes})=>{
    if(YWCall.state.id!==id)throw Error('call changed before sync');
    const owner=window.YWIdn?.account||'u_test';
    const token='.'+btoa(JSON.stringify({sub:owner}))+'.';
    window.YowenID={...window.YowenID,accessToken:async()=>token};
    localStorage.setItem('warmth.cloud.on',owner);
    // A single incompressible local attachment. This never leaves the
    // isolated profile and its test server.
    const bytes=new Uint8Array(sampleBytes);
    for(let i=0;i<bytes.length;i+=65536)crypto.getRandomValues(bytes.subarray(i,i+65536));
    __yuwenLocal.files.set('/data/uploads/call-fixture.webp',bytes);
    __yuwenDirty('/data/uploads/call-fixture.webp');
    const trace=window.transferFrames={on:true,intervals:[],phase:'talk'};
    let previous=0;
    function sample(t){
      if(!trace.on)return;
      if(previous)trace.intervals.push(+(t-previous).toFixed(1));
      previous=t;requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
    window.firstSnapshot=YWCloud.syncNow();
    return YWCloud.status().state;
  },{id,sampleBytes});
  console.log('  同步開始',state);
  let timer;
  try{
    await Promise.race([first.promise,new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('no overlap')),18000);})]);
  }catch(error){
    console.error('sync status',await p.evaluate(()=>[YWCloud.status().state,YWCloud.signedIn(),YWCloud.status().on]),result.unexpected);
    release.resolve();
    throw error;
  }finally{clearTimeout(timer);}
  result.uploadStartedMs=Date.now()-started;
  assert.ok(result.receivedWhenPaused<sampleBytes);
}
export async function during(p,id,transcript){
  result.callReplyMs=Date.now()-started-result.uploadStartedMs;
  assert.ok(receiving && !meta);
  assert.equal(transcript.filter(x=>x.who==='user'&&x.text.includes('芒果今天')).length,1);
  assert.equal(transcript.filter(x=>x.who==='char'&&x.text.includes('很會')).length,1);
  result.during=await p.evaluate(async id=>({
    active:YWCall.state.id===id&&WarmthCallPill.current()?.id===id&&WarmthCallPill.current()?.status==='active',
    recorded:(await (await fetch('/api/calls/'+encodeURIComponent(id))).json()).status,
    syncing:YWCloud.status().state==='syncing'
  }),id);
  console.log('  通話中',result.during);
  assert.ok(result.during.active&&result.during.syncing);
  assert.equal(result.during.recorded,'active');
}
export async function minimized(p,id){
  try{
    assert.ok(receiving);
    result.minimized=await p.evaluate(id=>YWCall.state.id===id&&!!YWCall.viewHidden&&YWCloud.status().state==='syncing',id);
    assert.ok(result.minimized);
  }finally{release.resolve();}
  await p.evaluate(()=>firstSnapshot);
  assert.equal(meta?.rev,1);
  assert.equal(await p.evaluate(id=>YWCall.state.id===id&&WarmthCallPill.current()?.id===id&&WarmthCallPill.current()?.status==='active',id),true);
  const times=await p.evaluate(()=>{transferFrames.on=false;return transferFrames.intervals;});
  const timesSorted=times.toSorted((a,b)=>a-b);
  const at=q=>timesSorted[Math.ceil(q*times.length)-1];
  result.frames={n:times.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
  console.log('  最小化時同步完成',result.frames);
}
export async function finish(p,id){
  // Finish any dirty follow-up and capture the ended call. Every acknowledged
  // manifest is checked against the bytes, including the reused attachment.
  await p.evaluate(()=>YWCloud.syncNow());
  assert.ok(meta.rev>=2);
  result.restored=[];
  for(const data of [captures[0],captures.at(-1)]){
    const record=await p.evaluate(({id,encoded})=>{
      const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
      const db=new YWVecMemApp.db.raw.db.constructor(bytes);
      try{
        const row=db.exec("SELECT data FROM collection WHERE kind='call' AND id=?",[id])[0];
        const call=JSON.parse(row.values[0][0]);
        return {status:call.status,userLines:call.transcript.filter(x=>x.who==='user'&&x.text.includes('芒果今天')).length,
          replies:call.transcript.filter(x=>x.who==='char'&&x.text.includes('很會')).length};
      }finally{db.close();}
    },{id,encoded:data.toString('base64')});
    result.restored.push(record);
  }
  assert.equal(result.restored[0].status,'active');
  assert.deepEqual(result.restored[1],{status:'ended',userLines:1,replies:1});
  assert.equal(result.largeTransfers,1);
  assert.deepEqual(result.unexpected,[]);
  await p.evaluate(()=>YWCloud.disable());
  if(process.env.SYNC_OUT)writeFileSync(process.env.SYNC_OUT,JSON.stringify(result,null,2)+'\n');
  console.log('  ✓ 通話中上傳、縮小後完成、掛斷後再同步、同附件一次、兩版還原',result.versions);
}
export function cleanup(){release.resolve();}

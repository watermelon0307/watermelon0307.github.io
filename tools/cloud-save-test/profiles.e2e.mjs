// PG_BIN / PG_MODULE as in versions.postgres.mjs. Two separate browser
// contexts use the actual memory API, IndexedDB, cloud sync and recovery UI.
// Only test identities and object storage are supplied here. All save RPCs
// run as authenticated users against disposable socket-only PostgreSQL.
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {owner,other,withSaveDatabase} from './postgres-fixture.mjs';

const metrics={commits:[],uploads:0,downloads:0,conflicts:0,errors:[],checks:[]};
const blobs=new Map();
const workKey='warmth.workspace.v1';
const sharedPins=[{type:'todo',ref:'ws-demo',at:3}];
async function initWorkspace(profile,label){
  await profile.page.evaluate(({key,pins,label})=>{
    const memo='device-only-'+label;
    const value={v:1,pins:label==='A'?pins:[],scratch:memo,layout:{hidden:[label==='A'?'files':'journal']},updatedAt:2,extra:memo};
    localStorage.setItem(key,JSON.stringify(value));
    localStorage.setItem(key+'.bak',memo);
  },{key:workKey,pins:sharedPins,label});
}
async function checkWorkspace(profile,label){
  const actual=await profile.page.evaluate(key=>[JSON.parse(localStorage.getItem(key)),localStorage.getItem(key+'.bak')],workKey);
  const memo='device-only-'+label;
  assert.deepEqual(actual,[{v:1,pins:sharedPins,scratch:memo,layout:{hidden:[label==='A'?'files':'journal']},updatedAt:2,extra:memo},memo]);
}
const attachments=process.env.PROFILE_CONTENT==='1';
const paths=['/data/uploads/fixture-a.bin','/data/uploads/fixture-b.bin'];
const fixtureHashes=[41,42].map(n=>createHash('sha256').update(Buffer.alloc(65536,n)).digest('hex'));
if(attachments)metrics.media={uploads:[0,0],downloads:[0,0],manifests:[]};
async function putAttachment(device,index,value){
  assert.equal(await device.page.evaluate(async({path,value})=>{
    const bytes=new Uint8Array(65536).fill(value);
    if(!await __yuwenLocal.put(path,bytes))return false;
    __yuwenLocal.files.set(path,bytes);
    return true;
  },{path:paths[index],value}),true);
}
async function readAttachments(device,last){
  const values=await device.page.evaluate(paths=>{
    const files=paths.map(p=>__yuwenLocal.files.get(p));
    return {independent:files[0]?.buffer!==files[1]?.buffer,
      values:files.map(b=>b?.length===65536 && b.every(v=>v===b[0])?b[0]:null)};
  },paths);
  assert.deepEqual(values,{independent:true,values:[41,last]});
}
const names={
  warmth_save_list:[],warmth_save_usage:[],warmth_save_get:['scope'],
  warmth_save_history_list:['scope'],warmth_save_history_get:['id'],warmth_save_history_blobs:['scope'],
  warmth_save_commit:['scope','expect','manifest','summary','device_id','device_name'],
  warmth_save_commit_version:['scope','expect','updated_at','manifest','summary','device_id','device_name']
};
function pass(name){
  metrics.checks.push(name);
  console.log('✓',name);
}
function checkBlob(path,data){
  const bytes=path.endsWith('.gz')?gunzipSync(data):data;
  assert.equal(createHash('sha256').update(bytes).digest('hex'),path.split('/').at(-1).replace(/\.gz$/,''));
}

// Only release the two real SQL writes once both profiles have read the
// same version. Which one PostgreSQL accepts is deliberately unspecified.
let overlap;
function compete(revision){
  const arrived=new Set();
  let unlock;
  const gate=new Promise(resolve=>{unlock=resolve;});
  const timer=setTimeout(unlock,18000);
  timer.unref();
  overlap=async(actor,params)=>{
    assert.equal(params.p_expect,revision);
    assert.ok(!arrived.has(actor));
    arrived.add(actor);
    if(arrived.size===2){
      clearTimeout(timer);
      overlap=null;
      unlock();
    }
    await gate;
    assert.equal(arrived.size,2,'only one profile reached the commit');
  };
}

async function serve(route,client,admin,uid,actor){
  const req=route.request(),url=new URL(req.url());
  const path=decodeURIComponent(url.pathname.slice('/sync-fixture/'.length));
  const send=(json,status=200)=>route.fulfill({status,json,headers:{'cache-control':'no-store'}});
  const token=req.headers().authorization?.split('.')[1];
  assert.equal(JSON.parse(Buffer.from(token,'base64').toString()).sub,uid);
  if(path.startsWith('rest/v1/rpc/')){
    const rpc=path.split('/').at(-1);
    assert.ok(Object.hasOwn(names,rpc),'unexpected RPC '+rpc);
    const params=req.postDataJSON();
    if(attachments && rpc==='warmth_save_get'){
      // A concurrent edit can require a new confirmation. Each attempt gets
      // a fresh manifest. Never count a second attempt as an alias.
      metrics.media.manifests.push({actor,reads:[0,0]});
    }
    const args=names[rpc].map(key=>params['p_'+key]);
    if(rpc.startsWith('warmth_save_commit')){
      const m=params.p_manifest;
      for(const f of [...m.files,m.ls]){
        const key=uid+'/'+params.p_scope+'/b/'+f.h+(f.z?'.gz':'');
        const data=blobs.get(key);
        assert.ok(data,'uncommitted blob');
        const unpacked=f.z?gunzipSync(data):data;
        assert.equal(unpacked.length,f.n);
        assert.equal(unpacked.includes(Buffer.from('device-only-')),false,'local workspace data in upload');
        if(f===m.ls){
          const settings=JSON.parse(unpacked);
          assert.deepEqual(JSON.parse(settings[workKey]),{v:1,pins:sharedPins});
          assert.equal(Object.hasOwn(settings,workKey+'.bak'),false);
          for(const k of ['dc.tpl.same','warmth.bottle.wx','warmth.chargone.forum'])
            assert.equal(Object.hasOwn(settings,k),false,'local entry was uploaded: '+k);
        }
      }
    }
    if(overlap&&rpc==='warmth_save_commit_version')await overlap(actor,params);
    try{
      const query='select public.'+rpc+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data';
      const {rows:[{data}]}=await client.query(query,args);
      if(rpc.startsWith('warmth_save_commit')){
        metrics.commits.push({actor,version:data.rev,expect:params.p_expect,
          guarded:rpc==='warmth_save_commit_version',count:params.p_manifest.files.length});
        console.log('commit',actor,data.rev);
      }
      return send(data);
    }catch(e){
      if(!e.message.includes('SAVE_CONFLICT'))throw e;
      metrics.conflicts++;
      // PostgREST maps RAISE EXCEPTION (P0001) to 400. Preserve the SQL
      // message including the conflict reason consumed by the application.
      assert.equal(e.code,'P0001');
      return send({code:e.code,message:e.message},400);
    }
  }
  const bucket='storage/v1/object/',name='warmth-saves';
  assert.ok(path.startsWith(bucket));
  const rel=path.slice(bucket.length);
  if(rel==='list/'+name){
    const {prefix,limit,offset}=req.postDataJSON();
    assert.ok(prefix.startsWith(uid+'/'));
    const start=prefix.replace(/\/+$/,'')+'/';
    const found=new Map();
    for(const key of blobs.keys())if(key.startsWith(start)){
      const [first,next]=key.slice(start.length).split('/');
      found.set(first,{name:first,id:next?null:first});
    }
    return send([...found.values()].slice(offset,offset+limit));
  }
  if(req.method()==='DELETE'){
    assert.equal(rel,name);
    const {prefixes}=req.postDataJSON();
    for(const key of prefixes){
      assert.ok(key.startsWith(uid+'/'));
      await admin.query("delete from storage.objects where bucket_id=$1 and name=$2",[name,key]);
      blobs.delete(key);
    }
    return send([]);
  }
  const download=req.method()==='GET';
  const root=(download?'authenticated/':'')+name+'/';
  assert.ok(rel.startsWith(root+uid+'/'));
  const key=rel.slice(root.length);
  if(attachments){
    const i=fixtureHashes.indexOf(key.split('/').at(-1).replace(/\.gz$/,''));
    if(i>=0){
      metrics.media[download?'downloads':'uploads'][i]++;
      if(download){
        const attempt=metrics.media.manifests.findLast(m=>m.actor===actor);
        assert.equal(++attempt.reads[i],1,'one read per content hash per restore attempt');
      }
    }
  }
  if(download){
    const data=blobs.get(key);
    assert.ok(data,'missing blob');
    checkBlob(key,data);
    metrics.downloads++;
    return route.fulfill({status:200,body:data,contentType:'application/octet-stream'});
  }
  assert.equal(req.method(),'POST');
  const data=req.postDataBuffer();
  checkBlob(key,data);
  if(blobs.has(key))assert.ok(blobs.get(key).equals(data));
  blobs.set(key,data);
  await admin.query('insert into storage.objects values($1,$2,$3) on conflict do nothing',[name,key,{size:data.length}]);
  metrics.uploads++;
  return send({Key:name+'/'+key});
}

async function device({browser,base},admin,login,actor,uid){
  const client=await login(uid);
  const context=await browser.newContext({viewport:actor==='A'?{width:390,height:844}:{width:1040,height:770},
    locale:'zh-TW',serviceWorkers:'block'});
  await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await context.route(base+'/sync-fixture/**',async route=>{
    try{await serve(route,client,admin,uid,actor);}
    catch(err){
      metrics.errors.push(actor+' '+err.message.slice(0,150));
      console.error('local RPC',actor,err.message,err.stack.split('\n').slice(1,3));
      await route.fulfill({status:500,json:{message:'test fixture error'}}).catch(()=>{});
    }
  });
  const page=await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror',err=>metrics.errors.push(actor+' '+err.message.slice(0,150)));
  await page.addInitScript(uid=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){
      return document.currentScript?.src?.includes('/yw-cloud-save.js')
        ? {supabaseUrl:location.origin+'/sync-fixture'} : {};
    },set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    if(sessionStorage.getItem('fixture.ready'))return;
    sessionStorage.setItem('fixture.ready','1');
    for(const [key,val] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_supabase_auth_v1:JSON.stringify({user:{id:uid},refresh_token:'fixture-only'}),
      yowen_session:JSON.stringify({id:uid,login:'local-test',nick:'測試'})
    }))localStorage.setItem(key,val);
  },uid);
  const ready=async()=>{
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWCloud &&
      window.YWVecMemApp?.db && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    const [scope,account]=await page.evaluate(()=>[YWIdn?.scope,YWIdn?.account]);
    assert.equal(account,uid);
    assert.equal(scope||'origin','origin');
  };
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await ready();
  await page.evaluate(actor=>localStorage.setItem('warmth.chargone.forum',JSON.stringify([
    {name:'fixture-'+actor,at:Date.now()}
  ])),actor);
  const api=async(path,method='GET',body,status=200)=>{
    const r=await page.evaluate(async({path,method,body})=>{
      const response=await fetch('/api/'+path,{method,body:JSON.stringify(body),headers:{'content-type':'application/json'}});
      return {status:response.status,data:await response.json()};
    },{path,method,body});
    assert.equal(r.status,status,method+' '+path+' '+JSON.stringify(r.data).slice(0,160));
    return r.data;
  };
  // Use the normal off/on controls to keep unrelated startup and timer
  // events from advancing the version between deliberate operations.
  const pause=()=>page.evaluate(()=>YWCloud.disable());
  const identify=()=>page.evaluate(async uid=>{
    const token='.'+btoa(JSON.stringify({sub:uid}))+'.';
    window.YowenID={...window.YowenID,accessToken:async()=>token};
    YWCloud.disable();
    await YWCloud.syncNow();
    if(YWCloud.status().state!=='off')throw new Error('Profile not ready to sync');
  },uid);
  const sync=async()=>{
    let result;
    try{
      await identify();
      result=await page.evaluate(async()=>{
        await YWCloud.enable();
        const {state,cloud}=YWCloud.status();
        return {state,rev:cloud?.rev};
      });
    }catch(e){
      if(!/Execution context was destroyed/.test(e.message))throw e;
      await ready();
      result={state:'reloaded'};
    }
    console.log('sync',actor,result);
    return result;
  };
  const control=id=>page.locator('#ywcl [data-a="'+id+'"]').last();
  // The initial desktop load can still modify settings. Confirm again
  // only if the server revision displayed in the prompt is unchanged.
  const accept=async rev=>{
    for(let attempt=0;attempt<4;attempt++){
      assert.equal(await page.evaluate(()=>YWCloud.status().cloud.rev),rev);
      await control('use-cloud').click();
      const before=await page.evaluate(()=>performance.timeOrigin);
      await control('yes').click();
      await page.waitForFunction(before=>performance.timeOrigin!==before ? !!window.YWCloud :
        (YWCloud.status().state==='wait'&&!!document.querySelector('#ywcl.in [data-a="use-cloud"]'))||
        YWCloud.status().state==='error',before);
      if(await page.evaluate(()=>performance.timeOrigin)!==before){
        await ready();
        return;
      }
      const status=await page.evaluate(()=>YWCloud.status());
      console.log('confirm again',actor,status.state,status.label);
      assert.equal(status.state,'wait');
    }
    assert.fail('confirmation never settled');
  };
  const undo=async()=>{
    await identify();
    await page.evaluate(()=>YWCloud.open());
    await control('undo').click();
    const before=await page.evaluate(()=>performance.timeOrigin);
    await control('yes').click();
    await page.waitForFunction(before=>performance.timeOrigin!==before&&window.YWCloud,before);
    await ready();
  };
  const pull=async rev=>{
    const result=await sync();
    if(result.state==='wait'){
      assert.equal(result.rev,rev);
      await accept(rev);
    }else assert.equal(result.state,'reloaded');
    const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.cloud.sync')));
    assert.equal(record.rev,rev);
    assert.equal(record.uid,uid);
    await pause();
  };
  const read=(id,character,status=200)=>api('memories/'+id+'/detail?characterId='+character,'GET',undefined,status);
  const edit=(m,content)=>api('memories/'+m.id,'PUT',{content,characterId:m.characterId,original:{content:m.content}});
  return {page,api,client,read,edit,sync,accept,pause,pull,undo};
}

await withSaveDatabase(async({admin,login,migration})=>{
  await migration('20270108_warmth_save_versions');
  const app=await localBrowser();
  const {browser,srv}=app;
  metrics.engine=browser.version();
  try{
    const a=await device(app,admin,login,'A',owner);
    const c=await a.api('characters','POST',{name:'秋葉',data:{age:24,occupation:'校刊編輯'}});
    const cid=c.character.id;
    const second=await a.api('characters','POST',{name:'冬芽',data:{age:25,occupation:'編輯'}});
    const secondId=second.character.id;
    const kept=await a.api('characters/'+secondId+'/memories','POST',{kind:'event',content:'星期五整理圖書室',importance:2});
    const m=await a.api('characters/'+cid+'/memories','POST',{kind:'event',content:'星期五整理圖書室',importance:4});
    assert.equal(m.characterId,cid);
    assert.equal((await a.read(m.id,cid)).memory.content,m.content);
    if(attachments){
      await putAttachment(a,0,41);
      await putAttachment(a,1,41);
      await readAttachments(a,41);
    }
    await initWorkspace(a,'A');
    const first=await a.sync();
    await a.pause();
    assert.equal(first.rev,1);
    pass('phone viewport created and saved a character memory');
    const b=await device(app,admin,login,'B',owner);
    await initWorkspace(b,'B');
    const sync=await b.sync();
    assert.equal(sync.state,'wait');
    assert.equal(sync.rev,1);
    await b.accept(1);
    await b.pause();
    await checkWorkspace(a,'A');
    await checkWorkspace(b,'B');
    pass('both profiles share only workspace pins, each keeps its own memo, layout and backup');
    const coldReads=metrics.media?.downloads[0];
    if(attachments){
      await readAttachments(b,41);
      assert.deepEqual(metrics.media.uploads,[1,0]);
      assert.ok(coldReads>=1 && coldReads<=4);
      assert.deepEqual(metrics.media.downloads,[coldReads,0]);
    }
    const copy=(await b.read(m.id,cid)).memory;
    assert.equal(copy.content,m.content);
    pass('new browser profile restored the same memory ID from cloud');
    const revised=await a.edit(m,'星期六整理圖書室');
    assert.notEqual(revised.id,m.id);
    assert.equal(revised.content,'星期六整理圖書室');
    assert.equal((await a.sync()).rev,2);
    await a.pause();
    await b.pull(2);
    if(attachments){
      await readAttachments(b,41);
      assert.deepEqual(metrics.media.uploads,[1,0]);
      assert.deepEqual(metrics.media.downloads,[coldReads,0],'no attachment requests on a memory-only edit');
      await putAttachment(b,1,42);
      await readAttachments(b,42);
    }
    const latest=await b.read(revised.id,cid);
    assert.equal(latest.memory.content,revised.content);
    assert.deepEqual(latest.previous.map(r=>[r.id,r.content]),[[m.id,m.content]]);
    await b.read(revised.id,secondId,404);
    await b.api('memories/'+m.id,'PUT',{content:'過期編輯',characterId:cid},409);
    pass('edit, old version, character boundary and stale editor survived a transfer');

    const deletion=await b.api('memories/'+revised.id+'?hard=1&characterId='+cid,'DELETE');
    assert.equal(deletion.affected,2);
    assert.equal((await b.sync()).rev,3);
    await b.pause();
    await a.pull(3);
    const changedReads=metrics.media?.downloads[1];
    if(attachments){
      await readAttachments(a,42);
      assert.deepEqual(metrics.media.uploads,[1,1]);
      assert.ok(changedReads>=1 && changedReads<=5);
      assert.deepEqual(metrics.media.downloads,[coldReads,changedReads]);
      pass('two paths survive IndexedDB reload, unchanged bytes are reused and only the altered file travels');
    }
    for(const device of [a,b]){
      await device.read(revised.id,cid,404);
      await device.read(m.id,cid,404);
      assert.equal((await device.read(kept.id,secondId)).memory.content,kept.content);
    }
    pass('permanent deletion removed both versions in both profiles and preserved another character');
    assert.deepEqual(metrics.commits.map(c=>[c.actor,c.version,c.guarded]),[['A',1,false],['A',2,true],['B',3,true]]);

    const add=(profile,text)=>profile.api('characters/'+cid+'/memories','POST',
      {kind:'event',content:text,importance:3});
    const [left,right]=await Promise.all([add(a,'本週輪值在星期四'),add(b,'下週輪值在星期一')]);
    compete(3);
    const results=await Promise.all([a.sync(),b.sync()]);
    assert.equal(metrics.conflicts,1);
    assert.equal(metrics.commits.length,4);
    assert.equal(metrics.commits[3].version,4);
    assert.equal(metrics.commits[3].guarded,true);
    const i=metrics.commits[3].actor==='A'?0:1;
    const winner=[a,b][i],loser=[b,a][i],cloud=[left,right][i],local=[right,left][i];
    await winner.pause();
    assert.equal(results[i].rev,4);
    assert.equal(results[1-i].state,'wait');
    for(const [profile,own,missing] of [[winner,cloud,local],[loser,local,cloud]]){
      assert.equal((await profile.read(own.id,cid)).memory.content,own.content);
      await profile.read(missing.id,cid,404);
    }
    pass('concurrent writes based on revision 3 accepted one revision 4 and left the losing edit intact');

    await loser.page.evaluate(()=>YWCloud.open());
    await loser.accept(4);
    await loser.pause();
    assert.equal((await loser.read(cloud.id,cid)).memory.content,cloud.content);
    await loser.read(local.id,cid,404);
    pass('the losing profile adopted the winning edit after explicit confirmation');
    await loser.undo();
    assert.equal((await loser.read(local.id,cid)).memory.content,local.content);
    await loser.read(cloud.id,cid,404);
    const check=await loser.sync();
    assert.equal(check.state,'wait');
    assert.equal(check.rev,4);
    assert.equal(metrics.commits.length,4);
    const {rows:[{head}]}=await winner.client.query("select public.warmth_save_get('origin') as head");
    assert.equal(head.rev,4);
    const isolated=await login(other);
    const {rows:[{data}]}=await isolated.query('select public.warmth_save_list() as data');
    assert.deepEqual(data,[]);
    pass('undo restored the unsent edit without replacing the server version or exposing it to a second account');
    for(const [profile,label] of [[a,'A'],[b,'B']]){
      await checkWorkspace(profile,label);
      assert.deepEqual(await profile.page.evaluate(()=>YWCharGone.pending()),['fixture-'+label]);
    }
    pass('workspace settings stay private across a concurrent save, restore and undo');
    pass('local cleanup queues stayed on the original device across sync, restore and undo');
    if(attachments){
      await readAttachments(a,42);
      await readAttachments(b,42);
      assert.deepEqual(metrics.media.uploads,[1,1]);
      assert.deepEqual(metrics.media.downloads,[coldReads,changedReads]);
      pass('attachment copies stay separate across a concurrent edit, conflict resolution and undo');
    }
    assert.deepEqual(metrics.errors,[]);
    console.log(metrics.checks.length,'scenarios passed');
    if(process.env.PROFILES_OUT)writeFileSync(process.env.PROFILES_OUT,JSON.stringify(metrics,null,2)+'\n');
  }finally{
    await browser.close();
    srv.close();
  }
});

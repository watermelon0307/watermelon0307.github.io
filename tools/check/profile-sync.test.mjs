// Deterministic local clock and simulated auth responses. No external requests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto as crypto} from 'node:crypto';
const src=readFileSync(new URL('../../yw-profile-sync.js',import.meta.url),'utf8');
const account=(id,name)=>({id,user_metadata:{warmth_profile:{name,onboarded:true}}});
const local=(name)=>({name,onboarded:true,avatar:'not published',notes:'stay local'});
function gate(){
  let release;
  const promise=new Promise(r=>{release=r;});
  return {release,promise};
}
function desk({secure=true,store=new Map()}={}){
  const hashes=new Set(), ls=store, timers=new Map(), requests=[], events=new EventTarget();
  let seq=0, now=0;
  const env={id:'userA',pin:'userA',scope:'',live:true,paused:false,
    async reply(req){return account(env.id,req.profile?.name||'小青');},
    async token(opts){return opts?.profileOwner && opts.profileOwner!==env.id?'':env.id;}};
  const api=new EventTarget();
  Object.assign(api,{
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://profile.invalid',supabasePublishableKey:'test'},
    YWIdn:{get account(){return env.pin;},get scope(){return env.scope;},isCurrent:()=>env.live},
    ywLock:{writable:()=>!env.paused},
    YowenID:{session:()=>env.id?{id:env.id}:null,ready:()=>Promise.resolve(),accessToken:o=>env.token(o),mode:'supabase'},
    localStorage:{getItem:k=>ls.get(k)||null,setItem:(k,v)=>ls.set(k,String(v)),removeItem:k=>ls.delete(k)},
    async fetch(url,opt){
      assert.equal(url,'https://profile.invalid/auth/v1/user');
      const data=opt.body?JSON.parse(opt.body).data:null;
      const req={method:opt.method,subject:opt.headers.authorization.slice(7),profile:data?.warmth_profile,signal:opt.signal};
      requests.push(req);
      const reply=await env.reply(req);
      return {ok:!!reply,json:async()=>reply};
    },
    document:events,
    AbortController, TextEncoder, crypto:!secure?undefined:{subtle:{digest(...args){
      const work=crypto.subtle.digest(...args);
      hashes.add(work);
      work.then(()=>hashes.delete(work),()=>hashes.delete(work));
      return work;
    }}},
    setTimeout(fn,ms){timers.set(++seq,{at:now+ms,fn});return seq;},
    clearTimeout:n=>timers.delete(n)
  });
  runInNewContext(src,{...api,window:api,Date:class extends Date{static now(){return now;}}});
  async function drain(){
    for(let i=0;i<4;i++){
      await new Promise(r=>setImmediate(r));
      await Promise.all([...hashes]);
    }
  }
  async function tick(ms){
    await drain();
    const end=now+ms;
    for(;;){
      const timer=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!timer)break;
      now=timer[1].at;
      timers.delete(timer[0]);timer[1].fn();await drain();
    }
    now=end;await drain();
  }
  const names=()=>requests.filter(r=>r.method==='PUT').map(r=>[r.subject,r.profile.name]);
  return {api:api.YWProfile,env,events,requests,ls,timers,tick,names};
}
test('a quick edit reverted before the debounce never overwrites the saved profile',async()=>{
  const d=desk();
  assert.equal((await d.api.pull()).name,'小青');
  d.api.push(local('暫存'));
  await d.tick(300);
  d.api.push(local('小青'));
  await d.tick(3000);
  assert.deepEqual(d.names(),[]);
});
test('a queued change cannot follow sign-out, an identity switch, or a paused writer',async()=>{
  for(const mode of ['logout','owner','scope','pause','stale']){
    const d=desk();
    d.api.push(local('第一位'));
    await d.tick(550);
    if(mode==='logout')d.events.dispatchEvent(new Event('yowen:logout'));
    if(mode==='owner')d.env.id='userB';
    if(mode==='scope')d.env.scope='alternate';
    if(mode==='pause')d.env.paused=true;
    if(mode==='stale')d.env.live=false;
    await d.tick(4000);
    assert.deepEqual(d.names(),[],mode);
  }
});
test('a token arriving after an account change must not start a write',async()=>{
  const d=desk(),g=gate();
  d.env.token=()=>g.promise;
  d.api.push(local('第一位'));
  await d.tick(1500);
  d.env.id='userB';g.release('userB');
  await d.tick(20);
  assert.deepEqual(d.names(),[]);
});
test('same-account concurrent reads share a request, return independent values and cannot replace later edits',async()=>{
  const d=desk(),g=gate();
  const [a,b]=await Promise.all([d.api.pull(),d.api.pull()]);
  assert.equal(d.requests.length,1);assert.notEqual(a,b);
  a.name='測試';assert.equal(b.name,'小青');
  d.env.reply=()=>g.promise;
  const slow=d.api.pull();
  await d.tick(1);
  d.api.push(local('已改名字'));
  g.release(account('userA','舊名字'));
  assert.equal(await slow,null);
  await d.tick(2000);
  assert.deepEqual(d.names(),[['userA','已改名字']]);
});
test('late, mismatched and timed-out reads do not modify the cache',async()=>{
  for(const mode of ['owner','time','server','logout']){
    const d=desk(),g=gate();
    d.env.reply=()=>g.promise;
    const p=d.api.pull();await d.tick(20);
    if(mode==='owner')d.env.id='userB';
    if(mode==='logout')d.events.dispatchEvent(new Event('yowen:logout'));
    if(mode==='time')await d.tick(6050);
    g.release(account(mode==='server'?'userB':'userA','舊資料'));
    await d.tick(90);
    assert.equal(await p,null,mode);
    assert.equal(d.ls.size,0);
    assert.equal(d.timers.size,0);
    if(mode==='time'||mode==='logout')assert.equal(d.requests[0].signal.aborted,true);
  }
});
test('debounce, field filter, retry after refusal and per-account confirmations',async()=>{
  const d=desk();
  d.env.reply=async()=>null;
  d.api.push(local('第一筆'));d.api.push(local('第二筆'));
  await d.tick(1499);assert.equal(d.requests.length,0);
  await d.tick(1);
  assert.equal(d.requests.length,1);assert.equal(d.requests[0].profile.notes,undefined);
  assert.equal(d.requests[0].profile.avatar,undefined);
  d.env.reply=async r=>account(r.subject,r.profile.name);
  d.api.push(local('第二筆'));await d.tick(1500);
  d.api.push(local('第二筆'));await d.tick(1500);
  assert.deepEqual(d.names(),[['userA','第二筆'],['userA','第二筆']]);
  d.env.id=d.env.pin='userB';
  d.api.push(local('第二筆'));await d.tick(1500);
  assert.deepEqual(d.names().at(-1),['userB','第二筆']);
  assert.ok(!JSON.stringify([...d.ls]).includes('第二筆'));
});
test('only the last pending value follows a write already in flight',async()=>{
  const d=desk(),g=gate();
  d.env.reply=()=>g.promise;
  d.api.push(local('第一次'));await d.tick(1500);
  d.api.push(local('第二次'));await d.tick(2000);
  d.api.push(local('第三次'));await d.tick(2000);
  assert.deepEqual(d.names(),[['userA','第一次']]);
  d.env.reply=async r=>account(r.subject,r.profile.name);
  g.release(account('userA','第一次'));await d.tick(1600);
  assert.deepEqual(d.names(),[['userA','第一次'],['userA','第三次']]);
});

test('a confirmed digest only deduplicates the same account and fields across visits',async()=>{
  const first=desk(),store=first.ls;
  await first.api.pull();await first.tick(1);
  assert.match(store.get('warmth.acct.profileSig'),/^v2:[a-f0-9]{64}$/);
  const again=desk({store});
  again.api.push(local('小青'));await again.tick(1501);
  assert.deepEqual(again.names(),[]);
  const other=desk({store});
  other.env.id=other.env.pin='userB';
  other.api.push(local('小青'));await other.tick(1501);
  other.api.push({...local('小青'),nickname:'小綠'});await other.tick(1501);
  assert.deepEqual(other.names(),[['userB','小青'],['userB','小青']]);
  assert.ok(other.api.fields.includes('nickname'));
  assert.equal(other.requests.at(-1).profile.nickname,'小綠');
});
test('no crypto and old raw signature never persist profile text or mask pending edits',async()=>{
  const store=new Map([['warmth.acct.profileSig',JSON.stringify(local('小青'))]]);
  const d=desk({secure:false,store});
  d.api.push(local('小青'));await d.tick(1501);
  d.api.push(local('小青'));await d.tick(1501);
  assert.deepEqual(d.names(),[['userA','小青']]);
  assert.equal(store.size,0);
});
test('deadline releases the next edit, logout aborts the request and cancels pending writes',async()=>{
  for(const cancel of [true,false]){
    const d=desk(),g=gate();
    d.env.reply=()=>g.promise;
    d.api.push(local('第一筆'));await d.tick(1501);
    d.api.push(local('第二筆'));await d.tick(1600);
    d.env.reply=async req=>account(req.subject,req.profile.name);
    if(cancel)d.events.dispatchEvent(new Event('yowen:logout'));
    await d.tick(15100);
    assert.equal(d.requests[0].signal.aborted,true);
    g.release(account('userA','第一筆'));await d.tick(100);
    assert.deepEqual(d.names().map(r=>r[1]),cancel?['第一筆']:['第一筆','第二筆']);
    assert.equal(d.ls.size,cancel?0:1);
    assert.equal(d.timers.size,0);
  }
});
test('the auth provider checks the token and account from the same session',async()=>{
  const window={location:new URL('https://profile.invalid/'),supabase:{createClient:()=>({
    auth:{getSession:async()=>({data:{session:{access_token:'sample',user:{id:'userA'}}}})}
  })}};
  const code=readFileSync(new URL('../../yowen-supabase.js',import.meta.url),'utf8');
  runInNewContext(code,{document:{},window,URL,AbortController,setTimeout,clearTimeout});
  const auth=window.YowenSupabaseAuth.create({supabaseUrl:'https://profile.invalid',
    supabasePublishableKey:'test',redirectTo:window.location.href});
  assert.equal(await auth.accessToken(),'sample');
  assert.equal(await auth.accessToken({profileOwner:'userA'}),'sample');
  assert.equal(await auth.accessToken({profileOwner:'userB'}),'');
  assert.equal(await auth.accessToken({profileOwner:''}),'');
});

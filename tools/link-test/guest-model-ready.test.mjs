import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const code=readFileSync(new URL('../../yw-official.js',import.meta.url),'utf8');
function start(){
  const store=new Map(),events=[],providers=[];
  let current='owner',health=0,reads=0,writes=0,release,reply,ready=true;
  const gate=new Promise(resolve=>{release=resolve;});
  const response=new Promise(resolve=>{reply=resolve;});
  const ctx=vm.createContext({
    URL,Request,Response,TextDecoder,TransformStream,AbortController,Headers,
    setTimeout(){},clearTimeout(){},setInterval(){},addEventListener(){},
    CustomEvent:class{constructor(type){this.type=type;}},
    dispatchEvent:e=>events.push(e.type),
    document:{addEventListener(){}},navigator:{userAgent:'test'},location:new URL('https://room.test/'),
    localStorage:{getItem:k=>k==='yowen_supabase_auth_v1'?
      (current?JSON.stringify({access_token:'test-'+current,user:{id:current}}):null):store.get(k)??null,
      setItem:(k,v)=>store.set(k,v)},
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://room.test'},YWIdn:{isCurrent:()=>ready},
    async fetch(input){
      assert.equal(input,'https://room.test/functions/v1/llm');
      ++health;
      await gate;
      return Response.json({ok:true,ready:true});
    },
    WarmthOS:{async fetch(path,init){
      assert.equal(path,'/api/providers');
      if(!init){
        ++reads;
        await response;
        return Response.json({providers,defaultId:providers[0]?.id});
      }
      const body=JSON.parse(init.body);
      assert.equal(init.method,'POST');
      assert.ok(body.onlyIfEmpty && body.makeDefault && body.preset==='warmth');
      ++writes;
      providers.push({...body,id:'room-default'});
      return Response.json({id:'room-default',defaultId:'room-default'});
    }},
  });
  ctx.window=ctx;
  vm.runInContext(code,ctx,{timeout:1000});
  return {prepare:ctx.YWOfficial.prepareLink,store,providers,events,release,reply,
    counts:()=>[health,reads,writes],login:id=>{current=id;},disable:()=>{ready=false;}};
}
{
  const m=start();
  const tasks=Array.from({length:7},()=>m.prepare(()=>true));
  m.release();m.reply();
  await Promise.all(tasks);
  await m.prepare(()=>true);
  assert.deepEqual(m.counts(),[1,1,1]);
  assert.equal(m.events.filter(x=>x==='yw-official-added').length,1);
  assert.equal(m.store.get('warmth.official.auto2'),'done');
}
for (const when of ['before','health','read']){
  for(const change of ['account','logout','restore','revoked','configured']){
    let active=true;
    const m=start();
    const switchNow=()=>{
      if(change==='account')m.login('second');
      if(change==='logout')m.login('');
      if(change==='restore')m.disable();
      if(change==='revoked')active=false;
      if(change==='configured')m.providers.push({id:'preferred',baseUrl:'https://chosen.test/'});
    };
    if(when==='before'&&change==='account')continue;
    if(when==='before')switchNow();
    const wait=m.prepare(()=>active);
    if(when==='health')switchNow();
    m.release();
    if(when==='read'){
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(m.counts()[1],1);
      switchNow();
    }
    m.reply();
    await wait;
    assert.equal(m.counts()[2],0,when+' '+change);
    assert.ok(!m.store.has('warmth.official.auto2'));
    assert.ok(!m.events.includes('yw-official-added'));
  }
}
{
  const m=start();
  m.store.set('warmth.official.auto2','done');
  await m.prepare(()=>true);
  assert.deepEqual(m.counts(),[0,0,0]);
}
console.log('✓ Seven first turns share one setup. Logout, session, consent, save or provider changes cancel it');

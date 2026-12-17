// Exercise the production Edge handler locally. Delay each dependency equally
// for comparison, without contacting a provider or carrying real credentials.
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {makeHandler} from '../../supabase/functions/llm/index.ts';

const wait=Number(process.env.TEST_HOP_MS || 0);
const env={SUPABASE_URL:'https://local.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',
  WARMTH_LLM_KEY:'local',WARMTH_MODEL_BASIC:'primary',WARMTH_MODEL_FALLBACK:'second'};
const owner='11111111-0000-4000-8000-000000000001',other='22222222-0000-4000-8000-000000000002';

function session(options={}){
  const hits={},charges=[],settlements=[],models=[],time=[];
  const start=performance.now();
  const fx=async(url,init)=>{
    const u=new URL(url),path=u.pathname.split('/').at(-1);
    const name=path==='warmth_config'?u.searchParams.get('key'):path;
    hits[name]=(hits[name]||0)+1;
    const body=init.body?JSON.parse(init.body):{};
    if(name==='completions'){
      models.push(body.model);
      time.push(performance.now()-start);
      if (options.bodyStarted) {
        return new Response(new ReadableStream({
          pull(){ options.bodyStarted(); },
          cancel(){ options.cancelled=true; }
        },{highWaterMark:0}),{headers:{'content-type':'application/json'}});
      }
      if (options.hang && body.model==='primary') {
        return new Response(new ReadableStream({cancel(){options.cancelled=true;}}),{status:404});
      }
      if (options.fail && body.model==='primary') return new Response('',{status:503});
      return Response.json({choices:[{message:{content:'好'}}]});
    }
    await delay(wait);
    if(name==='user')return Response.json({id:init.headers.Authorization==='Bearer B'?other:owner});
    if(name==='warmth_members')return Response.json([{tier:u.searchParams.get('user_id')==='eq.'+owner?'plus':'free'}]);
    if(name==='eq.llm')return Response.json([{value:{basic:'primary'}}]);
    if(name==='warmth_consume2'){
      charges.push(body);
      return Response.json({ok:true,used:1,src:'day'});
    }
    if(name==='warmth_settle'){
      settlements.push(body);
      return Response.json({ok:true,cost:body.p_cost,back:0});
    }
    if(name==='warmth_entitlements'&&options.unavailable)return new Response('',{status:503});
    return Response.json([]);
  };
  const handler=makeHandler({get:k=>env[k]},fx);
  const request=(id,token='A',signal)=>handler(new Request('https://local.invalid/functions/v1/llm/'+(id?'v1/chat/completions':'quota'),{
    method:id?'POST':'GET',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal,
    body:id?JSON.stringify({messages:[{role:'user',content:'早安'}],warmth:{k:'chat',len:'daily',id}}):undefined}));
  return {request,hits,charges,settlements,models,time};
}

const samples=[],counts=[];
for(let run=0;run<Number(process.env.TEST_RUNS||1);run++){
  const s=session();
  const replies=await Promise.all(Array.from({length:5},(_,i)=>s.request('c'+i)));
  for(const reply of replies)assert.equal(reply.status,200);
  const reads=[s.hits.user,s.hits['eq.llm'],s.hits.warmth_members];
  counts.push(reads);
  samples.push(Math.round(Math.max(...s.time)*10)/10);
  assert.equal(s.charges.length,5);
  assert.equal(new Set(s.charges.map(c=>c.p_charge)).size,5);
  assert.equal(s.settlements.length,5);
}
console.log(JSON.stringify({hop:wait,reads:counts[0],fiveDispatchedMs:samples}));
if(!process.env.TEST_BASELINE){
  for(const row of counts)assert.deepEqual(row,[1,1,1]);
  const hang={hang:true},stalled=session(hang);
  assert.equal((await stalled.request('stalled')).status,200);
  assert.equal(hang.cancelled,true);
  assert.deepEqual(stalled.models,['primary','second']);
  assert.equal(stalled.charges.length,1);
  const s=session({fail:true});
  const reply=await s.request('one');
  assert.equal(reply.headers.get('x-warmth-fallback'),'backup');
  assert.deepEqual(s.models,['primary','second']);
  assert.equal(s.charges.length,1);
  assert.equal(s.settlements.length,1);
  const [a,b]=await Promise.all([s.request(null),s.request(null,'B')]);
  assert.deepEqual([(await a.json()).tier,(await b.json()).tier],['plus','free']);
  assert.equal(s.hits.warmth_members,3,'finish clears the pending read, account changes never share it');
  const fail=session({unavailable:true});
  assert.equal((await fail.request(null)).status,503,'missing rights must not be reported as no rights');
  const ctl=new AbortController(),cancel=session();
  const pending=cancel.request('cancel','A',ctl.signal);
  ctl.abort();
  assert.equal((await pending).status,499);
  assert.equal(cancel.charges.length,0);
  assert.equal(cancel.models.length,0);
  // A client can also leave after headers and before the first JSON byte.
  // The mock deliberately ignores the provider's fetch signal.
  const started=Promise.withResolvers();
  const options={bodyStarted:started.resolve},late=session(options),client=new AbortController();
  const waiting=late.request('after-headers','A',client.signal);
  await started.promise;
  client.abort();
  const stopped=await waiting;
  assert.equal(stopped.headers.get('x-should-retry'),'false');
  assert.equal(options.cancelled,true);
  assert.deepEqual(late.models,['primary']);
  assert.equal(late.charges.length,1);
  assert.deepEqual(late.settlements,[{p_charge:late.charges[0].p_charge,p_cost:0}]);
  console.log('Concurrent authorization, separate receipts, failover, account and cancellation checks passed');
}

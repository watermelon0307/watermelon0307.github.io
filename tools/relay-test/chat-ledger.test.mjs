// Real handler + PostgreSQL migrations. The model runs entirely in memory.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {voiceFixture} from './voice-fixture.mjs';
import {makeHandler,LENS} from '../../supabase/functions/llm/index.ts';

let mode='short',attempts=0,cancelled=0;
const {db,send,uid,balance,env}=await voiceFixture((secrets,provider)=>
  makeHandler(secrets,async(url,init)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/chat/completions')){
      attempts++;
      if(mode==='retry408' && JSON.parse(init.body).model==='primary')return new Response('timeout',{status:408});
      if(mode==='stalled' || mode==='done')return new Response(new ReadableStream({
        start(controller){
          if(mode==='done') controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"週日"}}]}\n\ndata: [DONE]\n\n'));
        },
        cancel(){cancelled++;}
      }),{headers:{'content-type':mode==='done'?'text/event-stream':'application/json'}});
      if(mode==='offline')return new Response('unavailable',{status:502});
      if(mode==='partial')return new Response(new ReadableStream({
        start(controller){controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"春風"}}]}\n\n'));}
      }),{headers:{'content-type':'text/event-stream'}});
      return Response.json({choices:[{message:{content:'早安'}}]});
    }
    if(path.endsWith('/rpc/warmth_charge_reuse')){
      const a=JSON.parse(init.body);
      const q=await db.query('select public.warmth_charge_reuse($1,$2,$3) result',[a.p_charge,a.p_max,a.p_window_s]);
      return Response.json(q.rows[0].result);
    }
    return provider(url,init);
  }));
try {
  await db.exec(await readFile(new URL('../../supabase/migrations/20261233_warmth_charge_reuse.sql',import.meta.url),'utf8'));
  env.WARMTH_CHAT_BILLING='coins';
  env.WARMTH_MODEL_BASIC='primary';
  env.WARMTH_MODEL_FALLBACK='backup';
  env.WARMTH_UP_TIMEOUT_MS='10000';
  const chat=(len,id)=>send('/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer user-test','content-type':'application/json'},
    body:JSON.stringify({messages:[{role:'user',content:'你好'}],warmth:{id,k:'chat',len},stream:mode==='partial'||mode==='done'})});
  const ledger=async id=>(await db.query('select amount from warmth_coin_tx where user_id=$1 and ref=$2 order by id',
    [uid,'chat:'+uid.slice(0,8)+':'+id])).rows.map(x=>Number(x.amount));
  const prices=[45,100,150,300,600,1200];
  assert.deepEqual(LENS.map(x=>x.rc),prices);
  let expected=Number(await balance());
  for(const {id,rc} of LENS){
    const r=await chat(id,id);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('x-warmth-cost'),'0');
    assert.equal(r.headers.get('x-warmth-pack'),null);
    assert.equal(r.headers.get('x-warmth-rc'),'45');
    assert.deepEqual(await ledger(id),rc===45?[-45]:[-rc,rc-45]);
    assert.equal(Number(await balance()),expected-=45);
  }
  mode='offline';
  const count=attempts,r=await chat('novel','offline');
  assert.equal(r.status,503);
  assert.equal(attempts-count,2);
  assert.deepEqual(await ledger('offline'),[-1200,1200]);
  assert.equal(Number(await balance()),expected);
  mode='partial';
  const stream=await chat('story','partial'),reader=stream.body.getReader();
  assert.equal((await reader.read()).done,false);
  await reader.cancel();
  assert.deepEqual(await ledger('partial'),[-600,555]);
  assert.equal(Number(await balance()),expected-=45);
  mode='short';
  const repeats=await Promise.all(Array.from({length:4},()=>chat('daily','repeat')));
  assert.deepEqual(repeats.map(r=>r.status),[200,200,200,200]);
  assert.deepEqual(await ledger('repeat'),[-100,55]);
  assert.equal(Number(await balance()),expected-=45);
  // After a successful status we must never replay generation. Only 408
  // before success may switch providers, under the original reservation.
  for(const scenario of ['retry408','done','stalled']){
    mode=scenario;
    const before=attempts;
    const result=await chat('novel',scenario);
    const stalled=scenario==='stalled';
    assert.equal(result.status,stalled?502:200);
    if(scenario==='retry408') assert.equal(result.headers.get('x-warmth-fallback'),'backup');
    if(scenario==='done') assert.match(await result.text(),/: warmth-rc 45 /);
    if(stalled) assert.equal(result.headers.get('x-should-retry'),'false');
    assert.equal(attempts-before,scenario==='retry408'?2:1);
    assert.deepEqual(await ledger(scenario),[-1200,stalled?1200:1155]);
    assert.equal(Number(await balance()),expected-=stalled?0:45);
  }
  assert.equal(cancelled,2);
  const sum=await db.query('select sum(amount)::integer total from warmth_coin_tx where user_id=$1',[uid]);
  assert.equal(5000+sum.rows[0].total,expected);
  console.log('Six modes, outage, cancellation, concurrent replays, 408, DONE and idle timeout balanced.',{expected});
} finally {await db.close();}

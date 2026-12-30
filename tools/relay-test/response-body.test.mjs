// Exercise the real handler with an isolated provider and a recording PostgREST
// boundary. All test identities, credits and error bodies are synthetic.
import assert from 'node:assert/strict';
import {makeHandler} from '../../supabase/functions/llm/index.ts';

const secret='private-fixture-never-forward';
const te=new TextEncoder();
const base='https://fixture.invalid/functions/v1/llm';
const admin='a'.repeat(30);
const modes=['day','pack','coins','summary','legacy','duplicate'];
const upstreamLog=[],failures=[];
let passed=0;
async function check(label,test){
  try{await test();passed++;}
  catch(e){failures.push([label,e.message.slice(0,160)]);}
}
function fixture(mode,provider,{pending=false,invoice,fault}={}){
  const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',
    WARMTH_ADMIN_TOKEN:admin,WARMTH_LLM_KEY:'fixture',WARMTH_MODEL_BASIC:'first',WARMTH_MODEL_FALLBACK:'backup',
    WARMTH_UP_TIMEOUT_MS:'10000',WARMTH_CHAT_BILLING:mode==='coins'?'coins':''};
  let attempts=0;
  const calls=[],stored=[];
  const handler=makeHandler({get:k=>env[k]},async(url,init={})=>{
    const path=new URL(url).pathname,fn=path.split('/').at(-1);
    if(fn==='user')return Response.json({id:'11111111-0000-4000-8000-000000000001'});
    if(fn==='completions'){attempts++;return provider();}
    if(fn==='warmth_config'&&init.method==='POST')stored.push(init.body);
    if(!path.includes('/rpc/'))return Response.json([]);
    const args=JSON.parse(init.body);
    calls.push({fn,args});
    if(invoice){
      if(fn==='warmth_consume2' && invoice==='conflict')return Response.json({ok:false,conflict:true});
      if(fn==='warmth_consume2' && invoice.startsWith('coin-'))return Response.json({ok:false,used:50,pack:0});
      if(fn==='warmth_consume2'||fn==='warmth_coins_spend')
        return invoice.endsWith('lost')?new Response(null,{status:503}):Response.json({ok:'false'});
    }
    if(fn==='warmth_consume2'){
      if(mode==='legacy')return new Response(null,{status:404});
      return Response.json({ok:true,used:5,pack:12,src:mode==='pack'?'pack':'day',dup:mode==='duplicate'});
    }
    if(fn==='warmth_consume')return Response.json({ok:true,used:5});
    if(fn==='warmth_charge_reuse')return Response.json({ok:true});
    if(fn==='warmth_coins_spend')return Response.json({ok:true,coins:400});
    if(fn==='warmth_settle'){
      const held=calls.find(c=>c.fn==='warmth_consume2').args.p_cost;
      const back=fault==='excess'?held+1:fault==='short'?0:held-args.p_cost;
      return Response.json({ok:!pending,cost:fault==='null-cost'?null:args.p_cost,back});
    }
    if(fn==='warmth_coins_refund'){
      const coins=fault==='missing'?undefined:fault==='malformed'?'invalid':fault==='negative'?-1:400+args.p_amount;
      return Response.json({ok:!pending,refunded:args.p_amount,coins});
    }
    if(fn==='warmth_refund')return new Response(null,{status:pending?503:204});
    return new Response(null,{status:404});
  });
  const post=(stream=false,signal)=>handler(new Request(base+'/v1/chat/completions',{method:'POST',signal,
    headers:{authorization:'Bearer local','content-type':'application/json'},body:JSON.stringify({
      messages:[{role:'user',content:'早安'}],stream,warmth:{k:mode==='summary'?'summary':'chat',len:'story',id:'logical',pay:invoice?'once':undefined}
    })}));
  const stats=async()=> (await (await handler(new Request(base+'/admin/llm',{headers:{'x-admin-token':admin}}))).json()).stats;
  async function verify({charged=false,successful=false,cancel=false}={}){
    assert.equal(attempts,1,'no replay after successful headers');
    const debits=calls.filter(c=>['warmth_consume2','warmth_coins_spend'].includes(c.fn));
    const refunds=calls.filter(c=>['warmth_refund','warmth_coins_refund','warmth_settle'].includes(c.fn));
    assert.equal(debits.length,1);
    if(mode==='duplicate'||(charged&&['summary','legacy'].includes(mode)))assert.deepEqual(refunds,[]);
    else {
      assert.equal(refunds.length,1,'one final settlement');
      const [{fn,args}]=refunds;
      if(mode==='coins'){
        assert.equal(fn,'warmth_coins_refund');
        assert.equal(args.p_ref,debits[0].args.p_ref);
        assert.equal(args.p_amount,600-(charged?45:0));
      }else{
        assert.equal(args.p_charge,debits[0].args.p_charge);
        if(mode==='legacy')assert.equal(fn,'warmth_refund');
        else {
          assert.equal(fn,'warmth_settle');
          assert.equal(args.p_cost,charged?1:0);
        }
      }
    }
    const health=await stats();
    assert.deepEqual([health.ok,health.fail],cancel?[0,0]:successful?[1,0]:[0,1]);
    assert.ok(!JSON.stringify({health,stored}).includes(secret),'raw content in health log');
  }
  return {post,stats,verify,calls,get attempts(){return attempts;}};
}
const originalError=console.error;
console.error=(...args)=>upstreamLog.push(args.join(' '));
try{
  for(const invoice of ['conflict','quota-lost','quota-invalid','coin-lost','coin-invalid']){
    await check('reservation/'+invoice,async()=>{
      const s=fixture('day',()=>Response.json({}),{invoice});
      const r=await s.post(),conflict=invoice==='conflict';
      assert.equal(s.attempts,0);
      assert.deepEqual(s.calls.map(c=>c.fn),invoice.startsWith('coin-')?['warmth_consume2','warmth_coins_spend']:['warmth_consume2']);
      assert.equal(r.status,conflict?409:503);
      const body=await r.json();
      assert.equal(body.error.code,conflict?'charge_conflict':'billing_unknown');
      assert.equal(body.warmth.err.ledger,invoice.startsWith('coin-')?'coins':'quota');
      assert.equal(body.warmth.err.retry,false);
      assert.equal(r.headers.get('x-should-retry'),'false');
    });
  }
  const invalid={
    'html':()=>new Response('<html>'+secret+'</html>'),
    'invalid-json':()=>new Response('{"choices":[{"reasoning":"'+secret+'"'),
    'provider-error':()=>Response.json({error:{message:secret,code:503}}),
    'no-content':()=>new Response(null,{status:204}),
    'missing-choice':()=>Response.json({choices:[],debug:secret}),
    'object':()=>Response.json({choices:[{message:{content:{bad:secret}}}]}),
    'spaces':()=>Response.json({choices:[{message:{content:'   \n',reasoning_content:secret}}]}),
    'disconnect':()=>new Response(new ReadableStream({start(c){c.error(new TypeError(secret));}})),
  };
  for(const mode of modes){
    for(const [label,provider] of Object.entries(invalid)){
      await check(mode+'/'+label,async()=>{
        const s=fixture(mode,provider);
        const r=await s.post();
        const body=await r.text();
        assert.equal(r.status,502);
        assert.ok(!body.includes(secret));
        assert.equal(JSON.parse(body).warmth.err.ledger,mode==='coins'?'coins':'quota');
        assert.equal(JSON.parse(body).error.code,label==='disconnect'?'upstream_network':'upstream_invalid');
        assert.equal(r.headers.get('x-should-retry'),'false');
        assert.match(body,mode==='duplicate'?/未新增扣款/:/退回/);
        await s.verify();
      });
    }
    await check(mode+'/valid-json',async()=>{
      const s=fixture(mode,()=>Response.json({model:secret,choices:[{message:{content:'早安',reasoning:secret}}]}));
      const r=await s.post(),body=await r.text();
      assert.equal(r.status,200);
      if(mode==='duplicate')assert.equal(r.headers.get('x-warmth-cost'),'0');
      assert.ok(!body.includes(secret));
      assert.equal(JSON.parse(body).choices[0].message.content,'早安');
      await s.verify({successful:true,charged:true});
    });
    if(mode!=='duplicate')await check(mode+'/unknown',async()=>{
      const s=fixture(mode,invalid.html,{pending:true});
      const r=await s.post();
      assert.equal(r.status,503);
      assert.equal(r.headers.get('x-should-retry'),'false');
      const body=await r.json();
      assert.equal(body.error.code,'billing_unknown');
      assert.equal(body.warmth.err.ledger,mode==='coins'?'coins':'quota');
      assert.equal(body.warmth.err.retry,false);
      assert.doesNotMatch(body.error.message,/已退回/);
      await s.verify();
    });
  }
  for(const [label,message,reason] of [
    ['refusal',{refusal:'無法回應'},'stop'],
    ['filter',{content:null},'content_filter'],
    ['tool',{tool_calls:[{id:'t',type:'function',function:{name:'notes',arguments:'{}'}}]},'tool_calls'],
  ])await check('compatible/'+label,async()=>{
    const s=fixture('day',()=>Response.json({choices:[{message,finish_reason:reason}]}));
    const r=await s.post();
    assert.equal(r.status,200);
    assert.deepEqual((await r.json()).choices[0].message,message);
    await s.verify({successful:true});
  });
  function stream(source){
    return new Response(source,{headers:{'Content-Type':'Text/Event-Stream; charset=utf-8'}});
  }
  const text='data: '+JSON.stringify({model:secret,choices:[{delta:{content:'潮聲🌊',reasoning_content:secret}}]})+'\n\n';
  const bad='data: '+JSON.stringify({error:{message:secret,code:503}})+'\n\n';
  const done='data: [DONE]\n\n';
  const play=bytes=>new ReadableStream({start(c){
    for(const byte of te.encode(bytes))c.enqueue(Uint8Array.of(byte));
    c.close();
  }});
  for(const mode of ['day','pack']){
    for(const fault of ['excess','short','null-cost']){
      await check(mode+'/mismatch-'+fault,async()=>{
        const s=fixture(mode,invalid.html,{fault});
        const r=await s.post();
        const b=await r.json();
        assert.equal(r.status,503);
        assert.equal(b.error.code,'billing_unknown');
        assert.equal(b.warmth.err.ledger,'quota');
        assert.doesNotMatch(b.error.message,/已退回/);
        await s.verify();
      });
    }
    for(const useSSE of [false,true]){
      await check(mode+'/incorrect-back-'+useSSE,async()=>{
        const s=fixture(mode,()=>useSSE?stream(play(text+done)):Response.json({choices:[{message:{content:'早安'}}]}),{fault:'excess'});
        const r=await s.post(useSSE),body=await r.text();
        assert.equal(r.status,200,'the user still gets the valid reply');
        if(useSSE)assert.match(body,/: warmth-pending/);
        else assert.equal(r.headers.get('x-warmth-settle'),'pending');
        await s.verify({successful:true,charged:true});
      });
    }
  }
  for(const fault of ['missing','negative','malformed'])for(const useSSE of [false,true]){
    await check('coins/balance-'+fault+'-'+useSSE,async()=>{
      const s=fixture('coins',()=>useSSE?stream(play(text+done)):Response.json({choices:[{message:{content:'早安'}}]}),{fault});
      const r=await s.post(useSSE),body=await r.text();
      assert.equal(r.status,200);
      if(useSSE)assert.equal(body.trim().split('\n').at(-1),': warmth-rc 45');
      else {
        assert.equal(r.headers.get('x-warmth-rc'),'45');
        assert.equal(r.headers.get('x-warmth-coins'),null,'do not present the earlier hold balance as final');
      }
      await s.verify({successful:true,charged:true});
    });
  }
  for(const mode of modes){
    for(const [label,bytes,charged=false,successful=false] of [
      ['multiline',(text.replace(':[',':\ndata: [').replace(']}',']\n: heartbeat\ndata: }')+done).replaceAll('\n','\r\n'),true,true],
      ['multiline-eof',text.replace(':[',':\ndata: [')+done.trimEnd(),true,true],
      ['invalid-continuation',text+'data: {"choices":\ndata: no}\n\n'+done,true],
      ['ignore-comments',': warmth-rc 999 999\r\n\r\nevent: update\r\nid: 1\r\n'+text+done,true,true],
      ['empty',''],
      ['no-text',': heartbeat\n\ndata: {"choices":[{"delta":{}}]}\n\n'+done],
      ['malformed','data: {"choices":[{"delta":{"reasoning":"'+secret+'"'],
      ['error',bad+text+done],
      ['partial-error',text+bad+text+done,true],
      ['no-end',text,true],
      ['carriage-return',(text+done+text.repeat(2)).replaceAll('\n','\r'),true,true],
      ['normal',': '+secret+'\r\n\r\n: warmth-rc 999 999\n\n'+text+done+text,true,true],
    ])await check(mode+'/sse-'+label,async()=>{
      const s=fixture(mode,()=>stream(play(bytes)));
      const r=await s.post(true),body=await r.text();
      assert.ok(!body.includes(secret));
      assert.ok(!body.includes('999 999'));
      assert.equal(body.split('潮聲🌊').length,charged?2:1);
      if(!successful)assert.match(body,/"error":/);
      else assert.match(body,/\[DONE\]/);
      const bills=body.match(/^: warmth-(pts|rc|pending)\b/gm)||[];
      assert.equal(bills.length,['day','pack','coins','summary'].includes(mode)?1:0);
      if(mode==='summary'){
        assert.equal(r.headers.get('x-warmth-settle'),'1');
        const held=Number(r.headers.get('x-warmth-cost'));
        assert.ok(held>0);
        assert.equal(body.trim().split('\n').at(-1),': warmth-pts '+(charged?held:0)+' '+(charged?0:held)+' day');
      }
      await s.verify({charged,successful});
    });
    await check(mode+'/cancel-before-data',async()=>{
      let released=false;
      const s=fixture(mode,()=>stream(new ReadableStream({cancel(){released=true;}})));
      const r=await s.post(true);
      const ok=(await s.stats()).ok;
      await r.body.cancel();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(ok,0);
      assert.ok(released);
      await s.verify({cancel:true});
    });
  }
  const idle=async (mode,pattern)=>{
    let released=false,interval,watchdog;
    const json=pattern==='json',partial=pattern==='partial';
    const s=fixture(mode,()=>{
      const source=new ReadableStream({
        start(c){
          if(partial)c.enqueue(te.encode(text));
          const heartbeat=te.encode(json?'  \t  ':': heartbeat\n\ndata: '+JSON.stringify({
            choices:[{delta:{content:pattern==='empty'?'':'   \n '}}]
          })+'\n\n');
          interval=setInterval(()=>c.enqueue(heartbeat),300);
          // Bound both ends even if the adapter ignores a cancelled Request.
          watchdog=setTimeout(()=>{clearInterval(interval);c.close();},14500);
        },
        cancel(){clearInterval(interval);clearTimeout(watchdog);released=true;}
      });
      return json?new Response(source):stream(source);
    });
    const start=Date.now();
    try{
      const r=await s.post(!json);
      if(json)assert.equal((await r.json()).error.code,'upstream_timeout');
      else await assert.rejects(r.text(),{name:'TimeoutError'});
      const elapsed=Date.now()-start;
      assert.ok(elapsed>=9900&&elapsed<14500,'bounded wait for useful output');
      assert.ok(released);
      assert.equal((await s.stats()).lastCode,'upstream_timeout');
      await s.verify({charged:partial});
    }finally{clearTimeout(watchdog);clearInterval(interval);}
  };
  const patterns=['empty','whitespace','partial','json'];
  await Promise.all(['day','pack','coins','summary'].flatMap(mode=>
    patterns.map(pattern=>check(mode+'/idle-'+pattern,()=>idle(mode,pattern)))));
}finally{console.error=originalError;}
assert.ok(!upstreamLog.join('\n').includes(secret),'raw error sent to logs');
console.log(JSON.stringify({passed,failed:failures.length,failures}));
if(failures.length)process.exitCode=1;

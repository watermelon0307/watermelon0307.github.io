// 讓聊天模型、錯誤分類和轉送層一起運作。網路、SDK 和計時都在本機隔離。
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const transport=readFileSync(new URL('../../yw-relay.js',import.meta.url),'utf8');
function block(a,b){
  const i=source.indexOf(a),j=source.indexOf(b,i);
  assert.ok(i>=0&&j>i,a);
  return source.slice(i,j);
}
const model=block('class GC extends Error','function ywSandboxFor(')+block('const ywErrK = {','function ywErrSay(')+block('function kdA(','function vdA(')+
  '\nthis.Provider=mdA;this.Other=QdA;this.errorOf=ywErrOf;this.testError=kdA;';
const origin='https://model.invalid/v1',relay='https://account.invalid/functions/v1/relay';
const response=(status,body={},h={})=>new Response(JSON.stringify(body),{status,headers:h});
const success=()=>response(200,{id:'reply'});
const unavailable=()=>{throw new TypeError('response lost secret-value');};
function build({route='direct',steps=[unavailable],signal,onCall}={}){
  const writes=[],waits=[];
  const env={
    URL,Headers,DOMException,AbortController,Response,TextDecoder,TypeError,Error,crypto:globalThis.crypto,
    location:new URL('https://warmth.invalid/'),
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://account.invalid',supabasePublishableKey:'public-fixture'},
    YowenID:{accessToken:async()=> 'test-session'},
    YWOfficial:{is:()=>route==='official'},
    localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,setItem(){}},
    setTimeout(fn,ms){if(ms===1500 || ms===3000 || ms===5000)waits.push(ms);return setTimeout(fn,ms>=10000?1000:1);},
    clearTimeout,
    fetch:async (url,init)=>{
      assert.equal(init.method,'POST');
      assert.equal(url,route==='relay'?relay:origin+'/chat/completions');
      writes.push(JSON.parse(init.body));
      onCall?.();
      const result=(steps[writes.length-1]||success)();
      if(route==='relay')result.headers.set('x-warmth-relay','2');
      return result;
    },
    ywLoadAnthropic:async()=>class {
      constructor(config){
        this.config=config;
        this.models={list:(request,options)=>{this.options=options;return [{id:'one'}];}};
      }
    }
  };
  env.window=env.top=env;
  vm.runInNewContext(transport+'\n'+model,env);
  if(route!=='direct')env.ywFx.need['model.invalid']=1;
  const provider=new env.Provider('fixture',origin,'local');
  const call=(image=false)=>provider.complete(200,{stream:true,messages:[{role:'user',content:'synthetic'}]},signal,null,image);
  return {writes,env,call,waits,provider};
}
let cases=0;
for(const route of ['direct','relay','official']){
  for(const image of [false,true]){
    const {call,env,writes}=build({route});
    await assert.rejects(call(image),e=>{
      if(route==='official')return e instanceof TypeError;
      const x=env.errorOf(e);
      const test=env.testError(e);
      assert.equal(test.hint,x.hint);
      assert.match(test.hint,/留空模型/);
      assert.equal(test.code,x.title);
      return e.ywRelay==='unconfirmed' && x.title.includes('尚未確認') && x.hint.includes('用量') && !JSON.stringify(x).includes('secret-value');
    });
    assert.equal(writes.length,1);cases++;
  }
  for(const status of [408,500,501,502,503,504,520,529,546]){
    const {call,writes}=build({route,steps:[()=>response(status,{error:{message:'busy'}})]});
    await assert.rejects(call(),e=>e.status===status);
    assert.equal(writes.length,1);cases++;
  }
  for(const status of [400,422,429,503]){
    const {call,writes}=build({route,steps:[()=>response(status,{error:{message:'stream_options unsupported'}},{'x-should-retry':'FALSE'})]});
    await assert.rejects(call(),e=>e.status===status);
    assert.equal(writes.length,1);cases++;
  }
  for(const status of [400,422,429,503]){
    const {call,writes}=build({route,steps:[()=>response(status,{warmth:{err:{billing:'pending',retry:true}}})]});
    await assert.rejects(call(),e=>e.status===status && e.ywBilling==='pending');
    assert.equal(writes.length,1);cases++;
  }
  for(const billing of ['refunded','reused']){
    const {call,writes}=build({route,steps:[()=>response(502,{warmth:{err:{billing,retry:true}}})]});
    if(route==='official')assert.equal((await call()).status,200);
    else await assert.rejects(call(),e=>e.status===502);
    assert.equal(writes.length,route==='official'?2:1);
    if(writes.length===2)assert.deepEqual(writes[0],writes[1]);
    cases++;
  }
  {
    const {call,writes}=build({route,steps:[()=>response(429,{error:{message:'今日額度用完'}})]});
    await assert.rejects(call(),e=>e.status===429);
    assert.equal(writes.length,1);cases++;
  }
  {
    const {call,writes,waits}=build({route,steps:[()=>response(429,{error:{message:'rate limited'}})]});
    assert.equal((await call()).status,200);
    assert.equal(writes.length,2);
    assert.deepEqual(waits,[1500]);cases++;
  }
  {
    const {call,writes}=build({route,steps:[()=>response(400,{error:{message:'stream_options unsupported'}})]});
    assert.equal((await call()).status,200);
    assert.equal(writes.length,2);
    assert.ok(writes[0].stream_options);
    assert.ok(!writes[1].stream_options);cases++;
  }
  {
    const ctl=new AbortController();
    const {call,writes}=build({route,signal:ctl.signal,onCall:()=>ctl.abort(),steps:[()=>response(422,{error:{message:'include_usage'}})]});
    await assert.rejects(call(),e=>e.status===422);
    assert.equal(writes.length,1);cases++;
  }
}
{
  const {env}=build();
  const provider=new env.Other('fixture','');
  assert.equal(provider.client,undefined);
  assert.equal((await provider.probe()).models[0],'one');
  assert.equal(provider.client.config.maxRetries,0);
  assert.equal(provider.client.options.maxRetries,2);cases++;
}
const query={system:'test',purpose:'chat',maxTokens:120,messages:[{role:'user',content:'test'}]};
for(const route of ['direct','relay']) {
  for(const reason of ['stop','length']){
    const {provider,writes}=build({route,steps:[()=>response(200,{choices:[{message:{content:''},finish_reason:reason}]})]});
    await assert.rejects(provider.stream(query,()=>{}),e=>['empty','length','think'].includes(e.ywWhy));
    assert.equal(writes.length,1);cases++;
  }
  {
    const {provider,writes}=build({route,steps:[()=>response(400,{error:{message:'image_url not supported'}},{'x-should-retry':'false'})]});
    const withImage={...query,messages:[{role:'user',content:[{type:'image',mime:'image/png',data:'AA=='}]}]};
    await assert.rejects(provider.stream(withImage,()=>{}),e=>e.ywNoRetry&&e.status===400);
    assert.equal(writes.length,1);cases++;
  }
}
{
  const {env}=build();
  const other=new env.Other('fixture','test');
  let calls=0;
  await other.getClient();
  other.client.beta={messages:{stream(){
    calls++;
    return {on(){},finalMessage:async()=>({stop_reason:'end_turn',content:[],usage:{output_tokens:0}})};
  }}};
  await assert.rejects(other.ywRun(query,()=>{}),e=>e.ywWhy==='empty');
  assert.equal(calls,1);
  cases++;
}
console.log('✓',cases,'組聊天請求與收據測試，含直連、轉送、官方、SDK、取消及參數修正');

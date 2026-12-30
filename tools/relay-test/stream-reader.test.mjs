// Exercise the client reader itself, keeping the provider, tools and clocks local.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {ywModelFrames} from '../../supabase/functions/llm/model-frames.mjs';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function block(from,to){
  const a=source.indexOf(from),b=source.indexOf(to,a);
  assert.ok(a>=0 && b>a,from);
  return source.slice(a,b);
}
const shared=readFileSync(new URL('../../supabase/functions/llm/model-frames.mjs',import.meta.url),'utf8');
assert.ok(source.includes(shared.slice(0,shared.indexOf('export { ywModelFrames };')).trim()),'client and gateway readers must stay identical');
const code=[
  block('class GC extends Error','class QdA {'),
  block('const u3 = [{ start:', 'function ywSx('),
  block('class mdA {', 'function ywSandboxFor('),
  'this.Provider=mdA'
].join('\n');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const enc=new TextEncoder();
const event=(delta={},finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta,finish_reason}]})+'\n\n';
const chunk=(args='{}',index=0)=>({index,id:'t'+index,type:'function',function:{name:'notes',arguments:args}});
function run({onRun,control=new AbortController(),idle=null,official=false,tools=true}={}){
  const text=[],actions=[],readers=[],timers=new Map();
  const ctx={
    TextDecoder,AbortController,localStorage:{getItem:()=>idle},ywPf:()=>false,YWOfficial:{is:()=>official},
    setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}
  };
  vm.runInNewContext(code,ctx);
  const provider=new ctx.Provider('fixture','https://test.invalid/v1','local',true,tools);
  provider.complete=async()=>{
    const entry={closed:false};
    readers.push(entry);
    const body=new ReadableStream({
      start(c){
        entry.write=s=>c.enqueue(enc.encode(s));
        entry.split=s=>{for(const b of enc.encode(s))c.enqueue(Uint8Array.of(b));};
        entry.end=()=>{entry.closed=true;c.close();};
      },
      // An adapter that does not propagate AbortSignal after receiving headers.
      cancel(){entry.cancelled=true;}
    });
    return new Response(body);
  };
  const status={tc:0,rf:''};
  const result=provider.run({ywP:{D:status},
    messages:[],maxTokens:256,signal:control.signal,
    tools:[{name:'notes',schema:{type:'object'},run:async arg=>{
      actions.push(JSON.stringify(arg));onRun?.(control);return {content:'ok'};
    }}]
  },true,part=>text.push(part)).then(value=>({value}),error=>({error}));
  const timer=ms=>{
    assert.equal(timers.size,1);
    const [[fn,delay]]=timers;
    assert.equal(delay,ms);
    return fn;
  };
  return {status,result,actions,text,readers,timers,timer,control,first:readers[0]};
}

{
  const s=run();
  await tick();
  const initial=s.timer(60000);
  s.first.split(': keep-alive\r\n\r\ndata: {"usage":{"completion_tokens":1}}\n\n'+event({role:'assistant'})+event({content:' '}));
  await tick();
  assert.equal(s.timer(60000),initial);
  s.first.write(event({reasoning_content:'推演'}));
  await tick();
  assert.notEqual(s.timer(60000),initial);
  s.first.split(event({content:'清晨🌿'}));
  await tick();
  const progress=s.timer(30000);
  s.first.write(': ping\n\n'+event({})+event({content:''}));
  await tick();
  assert.equal(s.timer(30000),progress);
  s.first.split(event({content:'，有風'}).replaceAll('\n','\r')+'data: [DONE]\r\r'+event({content:'多餘'}));
  s.first.end();
  assert.deepEqual(await s.result,{value:' 清晨🌿，有風'});
  assert.equal(s.timers.size,0);
  assert.deepEqual(s.text.join(''),' 清晨🌿，有風');
}
for(const partial of [false,true]){
  const s=run({idle:'10'});
  await tick();
  if(partial)s.first.write(event({content:'部分'}));
  s.first.write(': idle\n\n');
  await tick();
  s.timer(10000)();
  await tick();
  assert.equal(s.first.cancelled,true);
  assert.equal((await s.result).error.ywWhy,'timeout');
  assert.equal(s.readers.length,1);
  assert.equal(s.text.join(''),partial?'部分':'');
  assert.equal(s.timers.size,0);
}
{
  const s=run();
  await tick();
  s.first.write(event({content:'留下來'}));
  await tick();
  s.control.abort();
  await tick();
  assert.equal(s.first.cancelled,true);
  assert.deepEqual(await s.result,{value:'留下來'});
  assert.equal(s.timers.size,0);
}
console.log('✓ 首字與後續等待、UTF-8 分片、CR、忽略空訊號、終止和使用者取消');
for(const official of [true,false]){
  const s=run({official});
  s.first.write(event({content:'潮聲'})+'data: [DONE]\n\n');
  await tick();
  if(official){
    assert.equal(s.first.cancelled,undefined,'official receipts follow the DONE marker');
    s.first.write(': warmth-pts 1 4 day\n\n');
    s.first.end();
  }else assert.equal(s.first.cancelled,true,'direct models can leave sockets open after DONE');
  assert.deepEqual(await s.result,{value:'潮聲'});
  assert.equal(s.timers.size,0);
}
{
  const s=run();
  s.first.write(event({content:'海風'})+'data: {"error":{"message":"fixture"}}\n\ndata: [DONE]\n\n');
  s.first.end();
  assert.ok((await s.result).error,'partial output followed by an error is not a complete reply');
  assert.equal(s.text.join(''),'海風');
}
console.log('✓ 直連收到結束標記就釋放，官方回覆等候結算，局部錯誤保留已顯示的文字');


const multi=event({content:'清晨🌿'},'stop').replace(':[',':\ndata: [').replace(']}',']\n: heartbeat\ndata: }');
for (const sep of ['\n','\r\n','\r']) {
  const s=run();
  s.first.split(('event: message\nid: 5\n'+multi+'data: [DONE]\n\n').replaceAll('\n',sep));
  s.first.end();
  assert.deepEqual(await s.result,{value:'清晨🌿'});
  assert.equal(s.status.fr,'stop');
  assert.equal(s.text.join(''),'清晨🌿');
  assert.equal(s.readers.length,1);
  assert.equal(s.timers.size,0);
}
console.log('✓ 多行 SSE、逐位元組分片、混合換行符號與表情符號');

{
  const s=run();
  s.first.split('data: ping\r\n\r\n'+event({content:'先'}).trimEnd()+'\r\n');
  await tick();
  assert.deepEqual(s.text,['先'],'a single valid data line does not wait for the separator');
  s.first.split(event({content:'看'}).trimEnd()+'\r'+event({content:'海'},'stop').trimEnd());
  s.first.end();
  assert.deepEqual(await s.result,{value:'先看海'});
  assert.equal(s.status.fr,'stop');
}
{
  const s=run();
  s.first.split('data: {"choices":\r\n: tick\r\ndata: ['+
    '{"delta":{"tool_calls":['+JSON.stringify(chunk('{"text":"早安"}'))+']},\r\n'+
    'data: "finish_reason":"tool_calls"}]}\r\n\r\n');
  s.first.end();
  await tick();
  assert.deepEqual(s.actions,['{"text":"早安"}']);
  assert.equal(s.readers.length,2);
  s.readers[1].write(event({content:'已完成'},'stop'));
  s.readers[1].end();
  assert.deepEqual(await s.result,{value:'已完成'});
}
for (const prefix of ['','保留前段']){
  const s=run();
  s.first.split((prefix?event({content:prefix}):'')+'data: {"choices":\r\n\r\n'+
    'data: [{"delta":{"content":"不可拼接"}}]}\r\n\r\n'+event({tool_calls:[chunk()]},'tool_calls')+'data: [DONE]\n\n');
  s.first.end();
  const result=await s.result;
  if(prefix){
    assert.deepEqual(result,{value:prefix});
    assert.equal(s.status.fr,'dropped');
  }else{
    assert.equal(result.error.ywWhy,'provider');
    assert.equal(result.error.ywNoRetry,true);
  }
  assert.deepEqual(s.actions,[]);
  assert.equal(s.readers.length,1);
}
console.log('✓ 即時單行與多行工具、結尾無換行、破損資料保留前段並禁止重送');

// The gateway must stop reading at the bound across both lines and chunks.
// No whitespace-only packet, incomplete object or trailing data can authorize work.
for (const [first,second] of [
  ['data: {"a":"'+ 'a'.repeat(1024*1024-21),'b'.repeat(22)],
  ['data: {"a":[\r\n','data: '+ '2,'.repeat(524285)+'\r\n'],
  ['data: {"bad":0}\r','\ndata: null\r\n'],
]) {
  const records=[];
  const consume=ywModelFrames((object,marker)=>{records.push(object||marker);},true);
  assert.equal(consume(first),false);
  assert.equal(consume(second),true);
  assert.equal(records.at(-1),'');
  const count=records.length;
  assert.equal(consume(event({tool_calls:[chunk()]},'tool_calls')),true);
  assert.equal(records.length,count);
}
{
  const s=run({official:true});
  s.first.split('data: {"choices":\r\ndata: [\r\n');
  await tick();
  assert.equal(s.text.length,0);
  const initial=s.timer(60000);
  s.first.split(': still evaluating\r\ndata: {"delta":{"content":"步道"}}\r\ndata: ]}\r\n');
  await tick();
  assert.equal(s.timer(60000),initial);
  s.first.write('\r\n');
  await tick();
  assert.equal(s.text.join(''),'步道');
  s.first.split('data: {"choices":\r\n\r\n');
  await tick();
  assert.equal(s.first.cancelled,undefined,'official account still awaits the settlement trailer');
  s.first.write(': warmth-pending\n\n');
  s.first.end();
  assert.deepEqual(await s.result,{value:'步道'});
  assert.equal(s.status.fr,'dropped');
  assert.equal(s.readers.length,1);
}
console.log('✓ 限制未結束資料大小、只在完整資料重計等待時間、保留官方結算尾段');

const invalid=[
  ['斷線',event({tool_calls:[chunk()]})],
  ['長度截斷',event({tool_calls:[chunk()]},'length')],
  ['工具參數不完整',event({tool_calls:[chunk('{"text":')]},'tool_calls')],
  ['部分參數錯誤',event({tool_calls:[chunk(),chunk('{',1)]},'tool_calls')],
  ['參數為陣列',event({tool_calls:[chunk('[]')]},'tool_calls')],
  ['上游回報失敗',event({tool_calls:[chunk()]})+'data: {"error":{"code":503}}\n\ndata: [DONE]\n\n'],
  ['工具停用',event({tool_calls:[chunk()]},'tool_calls'),false],
  ['指令遺漏分段',event({tool_calls:[chunk()]})+'data: {"choices":\n\n'+event({},'tool_calls')],
  ['未授權的工具與已授權工具混合',event({tool_calls:[chunk(),{...chunk('{}',1),function:{name:'other'}}]},'tool_calls')],
];
for(const [label,bytes,tools] of invalid){
  const s=run({tools});
  s.first.write(bytes);
  s.first.end();
  await tick();
  assert.deepEqual(s.actions,[],label);
  assert.equal(s.readers.length,1,label);
  assert.ok((await s.result).error,label);
  assert.equal(s.timers.size,0);
}
{
  const s=run();
  s.first.write(event({tool_calls:[{index:-1,function:{name:'notes'}}]}));
  await tick();
  assert.equal(s.first.cancelled,true,'release a malformed stream even if its provider never closes');
  assert.ok((await s.result).error);
  assert.deepEqual(s.actions,[]);
}
{
  const s=run();
  s.first.write(JSON.stringify({choices:[{message:{tool_calls:[chunk('{"a":1}')]},finish_reason:'tool_calls'}]}));
  s.first.end();
  await tick();
  assert.deepEqual(s.actions,['{"a":1}']);
  s.readers[1].write(JSON.stringify({choices:[{message:{content:'筆記'}}]}));
  s.readers[1].end();
  assert.deepEqual(await s.result,{value:'筆記'});
}
for(const stop of [false,true]){
  const s=run({onRun:control=>{if(stop)control.abort();}});
  s.first.write(event({tool_calls:[chunk('{"text":"')]})+
    event({tool_calls:[{index:0,function:{arguments:'晨光"}'}},chunk('{}',1)]},'tool_calls'));
  s.first.end();
  await tick();
  if(!stop){
    assert.deepEqual(s.actions,['{"text":"晨光"}','{}']);
    assert.equal(s.readers.length,2);
    s.readers[1].write(event({content:'已完成'},'stop'));
    s.readers[1].end();
    assert.deepEqual(await s.result,{value:'已完成'});
  }else{
    assert.deepEqual(s.actions,['{"text":"晨光"}']);
    assert.equal(s.readers.length,1);
    await s.result;
  }
  assert.equal(s.timers.size,0);
}
console.log('✓ 工具呼叫分段、完整批次驗證、截斷與途中停止，不執行殘缺或已取消的工作');

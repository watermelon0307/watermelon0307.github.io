// Optional test adapter only. The browser can send requests only to the
// loopback fixture or this intercepted origin. Tokens come from a local
// GGUF model; neither the model nor any user credentials ship with WARMTH.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const origin='https://knowledge.inference.invalid',modelName='local-knowledge';
export async function withInference(run,{maxTokens=120}={}){
  assert.ok(Number.isInteger(maxTokens) && maxTokens>0 && maxTokens<=700);
  const modelPath=process.env.KNOWLEDGE_MODEL_FILE;
  assert.ok(modelPath,'Provide a local instruct GGUF via KNOWLEDGE_MODEL_FILE');
  const mod=pathToFileURL(createRequire(import.meta.url).resolve('node-llama-cpp'));
  const {getLlama,LlamaChatSession,LlamaLogLevel}=await import(mod);
  const llama=await getLlama({gpu:false,build:'never',progressLogs:false,logLevel:LlamaLogLevel.error});
  const requests=[],answers=[],errors=[];
  const model=await llama.loadModel({modelPath});
  const cors={'access-control-allow-origin':'*','access-control-allow-methods':'*','access-control-allow-headers':'*'};
  let gate=null,release=null,observe=null;
  async function infer(body,signal,onChunk){
    requests.push(body);
    const system=body.messages.filter(x=>x.role==='system').map(x=>x.content).join('\n');
    const user=body.messages.filter(x=>x.role==='user').map(x=>x.content).join('\n');
    assert.ok(user&&system);
    if(gate){
      await gate();
      return null;
    }
    const start=performance.now();
    const ctx=await model.createContext({contextSize:4096,threads:2,batchSize:128});
    let text,emitted=false;
    const chunk=(delta,finish_reason=null)=>'data: '+JSON.stringify({id:'local',object:'chat.completion.chunk',
      model:body.model,choices:[{index:0,delta,finish_reason}]})+'\n\n';
    let first;
    const output=body.stream&&onChunk;
    const onTextChunk=output||observe?content=>{
      if(!content||signal?.aborted)return;
      if(first===undefined&&content.trim())first=Math.round(performance.now()-start);
      if(!output)return;
      emitted=true;
      onChunk(chunk({content}));
    }:undefined;
    try{
      const chat=new LlamaChatSession({contextSequence:ctx.getSequence(),systemPrompt:system});
      text=await chat.prompt(user,{temperature:0,maxTokens,signal,onTextChunk});
    }catch(err){
      if(signal?.aborted)return null;
      throw err;
    }finally{await ctx.dispose();}
    if(signal?.aborted)return null;
    if(observe)observe({
      first,elapsed:Math.round(performance.now()-start),
      input:model.tokenize(system).length+model.tokenize(user).length,
      output:Array.from(text).length
    });
    answers.push(text);
    if(release)await release();
    if(body.stream)return {type:'text/event-stream',body:(emitted?'':chunk({content:text}))+chunk({},'stop')+'data: [DONE]\n\n'};
    return {type:'application/json',body:JSON.stringify({model:body.model,choices:[
      {message:{role:'assistant',content:text},finish_reason:'stop'}]})};
  }
  async function intercept(page){
    await page.route(origin+'/**',async route=>{
      try{
        const req=route.request();
        if(req.method()==='OPTIONS')return await route.fulfill({status:204,headers:cors});
        if(req.url().endsWith('/models'))return await route.fulfill({status:200,headers:cors,json:{object:'list',data:[{id:modelName}]}});
        if(!req.url().endsWith('/chat/completions'))return await route.fulfill({status:404,headers:cors});
        const body=req.postDataJSON();
        assert.equal(body.model,modelName);
        const response=await infer(body);
        if(!response)return await route.abort().catch(()=>{});
        await route.fulfill({status:200,headers:{...cors,'content-type':response.type},body:response.body});
      }catch(e){errors.push(e.message);await route.abort().catch(()=>{});}
    });
  }
  const connect=page=>page.evaluate(async({origin,modelName})=>{
    if(window.sim)delete YWVecMemApp.llm.get; // Only the offline fixture overrides selection.
    const api=async(path,body)=>{
      const req=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
      if(!req.ok)throw Error(path+' '+req.status);
      return req.json();
    };
    await api('providers',{kind:'openai',name:'Local Lab',baseUrl:origin+'/v1',model:modelName,apiKey:'local-only',makeDefault:true});
    const info=await api('ai/design');
    if(info?.route?.mode!=='own'||info.route.provider!=='Local Lab')throw Error('local route unavailable');
  },{origin,modelName});
  try{
    await run({requests,answers,infer,intercept,connect,observe:fn=>{observe=fn;},block:fn=>{gate=fn;},hold:fn=>{release=fn;}});
    assert.deepEqual(errors,[]);
  }finally{await llama.dispose();}
}

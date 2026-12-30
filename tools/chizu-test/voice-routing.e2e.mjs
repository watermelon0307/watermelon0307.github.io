import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

// 同一個帳號的兩個分頁。以只有幾個位元的檔案及攔截的回應測試，不使用真實金鑰與錄音。
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/#/agents/models',reduced:true});
  const ctx=p.context();
  ctx.setDefaultTimeout(36000);p.setDefaultTimeout(36000);
  const url=p.url();
  await p.locator('.ag.is-models .cz-sec button').first().waitFor();
  const other=await ctx.newPage();
  await other.goto(url);
  await other.locator('.ag.is-models .cz-sec button').first().waitFor();
  const external=[];
  await ctx.route('**://*.invalid/**',r=>{external.push(r.request().url());return r.abort();});
  await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    const {transcriber,transcribe}=await import('/chizu/ai/audio.mjs');
    const sample={id:'voice-a',type:'openai',name:'測試語音',base:'https://stt.invalid/v1',audioModel:'example'};
    const blob=new File(['fixture'],'demo.ogg',{type:'audio/ogg'});
    const log=window.probe={calls:[],service:transcriber,mode:'hold',aborted:false};
    settings.load({'ai.providers':[sample],'ai.localOnly':false,'ai.route':{audio:sample.id},'ai.read':{know:'ask'}});
    const old=window.fetch;
    window.fetch=(url,o)=>{
      if(!String(url).includes('stt.invalid'))return old(url,o);
      log.calls.push(o.body.get('response_format'));
      if(log.mode==='block')return new Promise((_,reject)=>o.signal.addEventListener('abort',()=>{
        log.aborted=true;reject(new DOMException('Cancelled','AbortError'));
      },{once:true}));
      if(log.mode==='reject')return new Response('不支援格式',{status:400});
      return new Response(log.mode==='digits'?'120':JSON.stringify({text:'總計 120 元'}));
    };
    log.start=mode=>{
      log.mode=mode;
      log.pending=transcribe(blob,{consent:()=>mode==='hold'?new Promise(ok=>log.allow=ok):true})
        .then(r=>r.text,e=>e.code);
    };
    log.start('hold');
  });
  await p.waitForFunction(()=>typeof probe.allow==='function');
  await other.waitForFunction(()=>document.querySelector('.ag-audio')?.textContent.includes('example'));
  const change=async fmt=>other.evaluate(async fmt=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    settings.set('ai.providers',prev=>prev.map(p=>({...p,audioFormat:fmt})));
  },fmt);
  await change('json');
  await p.waitForFunction(()=>probe.service()?.audioFormat==='json');
  const answer=()=>p.evaluate(()=>probe.pending);
  await p.evaluate(()=>probe.allow(true));
  assert.equal(await answer(),'changed');
  assert.deepEqual(await p.evaluate(()=>probe.calls),[]);
  await p.evaluate(()=>probe.start('run'));
  assert.equal(await answer(),'總計 120 元');
  await p.evaluate(()=>probe.start('reject'));
  assert.equal(await answer(),400);
  await change('text');
  await p.waitForFunction(()=>probe.service()?.audioFormat==='text');
  await p.evaluate(()=>probe.start('digits'));
  assert.equal(await answer(),'120');
  await p.evaluate(()=>probe.start('block'));
  await p.waitForFunction(()=>probe.calls.length===4);
  await other.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    settings.set('ai.route',{audio:'off'});
  });
  await p.waitForFunction(()=>probe.aborted&&!probe.service());
  assert.equal(await answer(),'changed');
  assert.deepEqual(await p.evaluate(()=>probe.calls),['json','json','text','text']);
  assert.deepEqual(await p.evaluate(()=>document.querySelectorAll('.ag-audio').length),0);
  assert.deepEqual(external,[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 跨分頁更換語音格式要重新確認。停用時中止辨識，拒絕的格式不自行重送');
  await ctx.close();
});

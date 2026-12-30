import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

// 不連網、不收音。確認等待中與傳送中各切一次設定。
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/chat',size:'phone',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.locator('.ch-in textarea').waitFor();
  const result=await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    const {transcribe,transcriptOf,speechURL,transcriber}=await import('/chizu/ai/audio.mjs');
    const {readFile}=await import('/chizu/modules/chat/files.mjs');
    const picked={id:'speech-test',type:'openai',base:'https://speaker.invalid/v1',name:'語音測試',audioModel:'sample'};
    const restore=()=>settings.load({'ai.localOnly':false,'ai.read':{know:'ask'},'ai.providers':[picked]});
    const blob=new File(['fixture'],'voice.webm',{type:'audio/webm'});
    const mock={text:'完整原文',segments:[{text:'第一行',start:0,end:1.2},{text:'第二行',start:1.25,end:2.5}]};
    const log={errors:[],calls:[],revoked:0,permissions:[]};
    const consent=async(...args)=>{log.permissions.push(args);return true;};
    let handler=()=>new Response(JSON.stringify(mock));
    const original=window.fetch;
    window.fetch=(url,opts)=>{
      if(!String(url).startsWith('https://speaker.invalid')&&!String(url).startsWith('https://new.invalid'))return original(url,opts);
      log.calls.push([url,opts.credentials,opts.redirect,opts.body.get('model'),opts.body.get('file').size]);
      return handler(opts.signal);
    };
    async function outcome(f){
      try{await f();log.errors.push('unexpected success');}
      catch(e){log.errors.push(e.code||e.name);}
    }
    try{
      restore();
      log.declined=await readFile(blob,async()=>false);
      await outcome(()=>readFile(blob,async()=>{
        settings.set('ai.providers',[{...picked,base:'https://new.invalid/v1'}]);return true;
      }));
      restore();
      await outcome(()=>transcribe(blob,{consent:async()=>{
        settings.set('ai.providers',[{...picked,audioModel:'new'}]);
        restore();
        return true;
      }}));
      let active=true;
      await outcome(()=>readFile(blob,async()=>{active=false;return true;},()=>active));
      settings.set('ai.read',{know:'off'});
      await outcome(()=>readFile(blob,consent));
      restore();
      log.addresses=['https://speaker.invalid/v1/','http://127.0.0.1:9187/v1','http://speaker.invalid',
        'https://user@speaker.invalid/v1','https://speaker.invalid/v1?x=1','https://speaker.invalid/#more',
        'file:///tmp/test','bad-url'].map(base=>speechURL({base})?.href||null);
      settings.set('ai.providers',[picked,{...picked,id:'machine',base:'http://localhost:7891/v1'}]);
      settings.set('ai.route',{audio:picked.id});
      settings.set('ai.localOnly',true);
      log.onlyLocal=transcriber();
      settings.set('ai.route',{});
      log.autoLocal=transcriber()?.id;
      restore();
      await outcome(()=>transcribe(blob,{consent:async()=>{
        settings.set('ai.route',{audio:'off'});settings.set('ai.route',{});
        return true;
      }}));
      log.before=log.calls.length;
      log.first=await readFile(blob,consent);
      handler=signal=>new Promise((ok,no)=>{
        signal.addEventListener('abort',()=>{log.revoked++;no(new DOMException('已撤回','AbortError'));},{once:true});
        settings.set('ai.localOnly',true);
        if(!signal.aborted)ok(new Response(JSON.stringify(mock)));
      });
      await outcome(()=>readFile(blob,consent));
      log.count=Object.values(settings.peek('ai.usage',{})).reduce((n,row)=>n+(row['speech-test']?.calls||0),0);
      log.fallback=transcriptOf({segments:[null,{start:2,end:1,text:' 有文字 '},{start:-1,end:3,text:'片段'}]});
      await outcome(async()=>transcriptOf(null,'<html>未登入</html>'));
      return log;
    }finally{window.fetch=original;}
  });
  assert.equal(result.declined,null);
  assert.equal(result.before,0);
  assert.deepEqual(result.errors,['changed','changed','changed','permission','changed','changed','empty']);
  assert.deepEqual(result.addresses,['https://speaker.invalid/v1/audio/transcriptions','http://127.0.0.1:9187/v1/audio/transcriptions',
    null,null,null,null,null,null]);
  assert.equal(result.onlyLocal,null);
  assert.equal(result.autoLocal,'machine');
  assert.deepEqual(result.first,{text:'[0:00] 第一行\n[0:01] 第二行',stats:'',name:'voice.webm'});
  assert.deepEqual(result.permissions,Array(2).fill(['語音測試 · speaker.invalid · sample','voice.webm']));
  assert.deepEqual(result.calls,Array(2).fill(['https://speaker.invalid/v1/audio/transcriptions','omit','error','sample',7]));
  assert.equal(result.revoked,1);
  assert.equal(result.count,1);
  assert.deepEqual(result.fallback,{text:'有文字\n片段',lines:[{t:2,end:0,text:'有文字'},{t:0,end:0,text:'片段'}],lang:''});
  assert.deepEqual(p.errors,[]);
  console.log('✓ 拒絕、離開、換模型或撤銷權限都會擋下錄音。只有成功回傳逐字稿才記用量。');
  await p.context().close();
});

// Exercise the real local route without synthesizing audio or using any key.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async (page,baseline)=>{
  const r=await page.evaluate(async()=>{
    const {id}=promptTest,{db}=YWVecMemApp;
    const saved=testSpeech.synthesize;
    const calls=[],reads=[],raw=db.get;
    const blob='probe'.repeat(52000);
    const set=(voice,extra={})=>db.run('UPDATE characters SET avatar=?,data=? WHERE id=?',
      blob,JSON.stringify({voice,persona:blob,voiceSamples:[blob],versions:[{profile:blob}],...extra}),id);
    const say=async (opt={})=>(await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text:'今天適合散步。',characterId:id,...opt})})).status;
    const status=[];
    try{
      set({provider:'browser',name:'曉嵐',rate:.9,pitch:1.12});
      testSpeech.synthesize=async (text,voice,options)=>{
        calls.push({text,voice:structuredClone(voice),stream:options.stream,signal:!!options.signal});
        voice.name='不可重用';
        return null;
      };
      db.get=function(sql,...args){
        const row=raw.call(this,sql,...args);
        if(args.includes(id)&&sql.includes('FROM characters'))reads.push(JSON.stringify(row).length);
        return row;
      };
      const ms=[];
      for(let i=0;i<12;i++){
        const start=performance.now();
        status.push(await say());
        ms.push(performance.now()-start);
      }
      db.get=raw;
      status.push(await say({voice:{rate:1.2},fast:true,prev:'剛剛下過雨。',stream:true}));
      set({name:'朝日',pitch:.97});
      status.push(await say());
      set(null);
      status.push(await say());
      db.run("UPDATE characters SET data='{' WHERE id=?",id);
      status.push(await say());
      status.push(await say({characterId:'missing',voice:{name:'試聽'}}));
      status.push(await say({characterId:'missing'}));
      return {status,calls,reads,median:+ms.sort((a,b)=>a-b)[6].toFixed(2)};
    }finally{db.get=raw;testSpeech.synthesize=saved;}
  });
  const {calls,status,reads,median}=r;
  const chars=reads.reduce((a,b)=>a+b,0);
  console.log(JSON.stringify({reads:reads.length,chars,median,first:calls[0],last:calls.at(-1)}));
  assert.deepEqual(status,[...Array(17).fill(204),404]);
  assert.equal(calls.length,17);
  const defaults={provider:'browser',rate:1,pitch:1};
  const voice={...defaults,name:'曉嵐',rate:.9,pitch:1.12};
  for(const call of calls.slice(0,12))assert.deepEqual(call,{text:'今天適合散步。',voice,stream:false,signal:true});
  assert.deepEqual(calls[12],{text:'今天適合散步。',voice:{...voice,rate:1.2,ywFast:true,ywPrev:'剛剛下過雨。'},stream:true,signal:true});
  assert.deepEqual(calls[13].voice,{...defaults,name:'朝日',pitch:.97});
  for(const call of calls.slice(14,16))assert.deepEqual(call.voice,defaults);
  assert.deepEqual(calls[16].voice,{name:'試聽'});
  assert.equal(reads.length,12);
  if(!baseline)assert.ok(chars<2400,chars);
  console.log('✓ 連續分句不載入角色大圖、歷史人設和音檔，保留音色切換、預覽、前句和取消訊號');
},{speech:true});

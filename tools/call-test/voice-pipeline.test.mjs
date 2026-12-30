// Deterministic owner, network and media clocks. No keys, outgoing requests
// or playback. Test the shipped text, request, cancellation and cleanup paths.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setImmediate as tick} from 'node:timers/promises';

const source=f=>readFileSync(new URL('../../'+f,import.meta.url),'utf8');
function fixture(say=true) {
  const events=new EventTarget(), doc=new EventTarget(), timers=new Map(), urls=new Set(), calls=[], played=[];
  let id=0, hold=false;
  const reply=()=>({status:200,blob:async()=>new Blob(['fixture'])});
  let request=async()=>reply();
  class Media {
    play(){
      played.push(this.src);
      if(!hold)setImmediate(()=>this.onended?.());
      return Promise.resolve();
    }
    removeAttribute() {}
    pause() {}
    load() {}
  }
  doc.readyState='loading';
  doc.createElement=()=>new Media();
  const box=vm.createContext({
    document:doc,navigator:{userAgent:'',platform:''},HTMLMediaElement:Media,frames:[],
    addEventListener:events.addEventListener.bind(events),location:{href:'http://localhost/',search:''},
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},
    clearTimeout:k=>timers.delete(k),btoa,console,AbortController,
    URL:{createObjectURL(){const url='blob:test/'+ ++id;urls.add(url);return url;},revokeObjectURL:url=>urls.delete(url)},
    fetch:(url,options)=>{
      assert.equal(url,'/api/tts');
      calls.push({body:JSON.parse(options.body),signal:options.signal});
      return Promise.resolve(request(options));
    }
  });
  box.window=box.top=box;
  if(say)vm.runInContext(source('yw-say.js'),box);
  vm.runInContext(source('yw-voice-out.js'),box);
  const voice=box.YWVoiceOut;
  const elapsed=ms=>{
    for(const [key,t] of [...timers])if(t.ms===ms && timers.delete(key))t.fn();
  };
  const idle=()=>{
    assert.equal(voice.stats().speaking,0);
    assert.equal(urls.size,0);
    elapsed(1000);
    assert.equal(timers.size,0);
  };
  return {voice,box,doc,events,timers,calls,played,reply,elapsed,idle,hold:()=>{hold=true;},answer:fn=>{request=fn;}};
}

{
  const f=fixture();
  vm.runInContext(`
    var largest=0;
    const from=Array.from;
    Array.from=function(x,...args) {
      if(typeof x==='string') largest=Math.max(largest,x.length);
      return from.call(this,x,...args);
    };
  `,f.box);
  const text='每次切段只看眼前的句子。'.repeat(9000);
  assert.equal(f.voice.parts(text).join(''),text);
  assert.ok(f.box.largest<=1200,'bounded scanning of UTF-16 segments');
}
const opts={characterId:'fixture',text:'今天要到河邊散步。'};
for(const full of [true,false]){
  const f=fixture(full);
  const text='甲'.repeat(599)+'𠮷'+'乙'.repeat(1099)+'。';
  const h=f.voice.speakLong({...opts,text,max:800});
  assert.equal(await h.done,'played');
  assert.equal(f.calls.map(c=>c.body.text).join(''),text,'do not truncate the end of a long part');
  assert.equal(h.at(),h.parts.length);
  assert.equal(f.calls.length,h.parts.length);
  assert.ok(f.calls.every(({body:b})=>b.text.isWellFormed() && Array.from(b.text).length<=600));
  assert.equal(f.calls[1].body.prev,'甲'.repeat(240));
  f.idle();
}
{
  const f=fixture();
  const pieces=Array.from(f.voice.parts('第一行。'.repeat(240),73));
  assert.ok(pieces.every(p=>p.endsWith('。') && p.length<=73));
  const text='小'.repeat(359)+'𠮷'+'明'.repeat(239)+'大'.repeat(140);
  const h=f.voice.speakLong({...opts,text,from:1});
  assert.equal(await h.done,'played');
  assert.equal(f.calls.length,1);
  assert.ok(f.calls[0].body.prev.isWellFormed());
  assert.ok(f.calls[0].body.prev.length<=240);
  f.idle();
}
{
  const f=fixture();
  // A stop from the part change callback must win before the next POST.
  const h=f.voice.speakLong({...opts,text:'試'.repeat(180),max:60,onpart:i=>{if(i===1)h.stop();}});
  assert.equal(await h.done,'stopped');
  assert.equal(f.calls.length,1);
  assert.equal(f.played.length,1);
  f.idle();
  const a=f.voice.speak({...opts,onaudio:()=>a.stop()});
  assert.equal(await a.done,'stopped');
  assert.equal(f.played.length,1);
  f.idle();
}
for(const body of [false,true]){
  const f=fixture();
  const delayed=Promise.withResolvers();
  f.answer(()=>body?{status:200,blob:()=>delayed.promise}:delayed.promise);
  const h=f.voice.speak(opts);
  await tick();
  f.elapsed(200000);
  assert.ok(f.calls[0].signal.aborted);
  assert.equal(await h.done,'none');
  delayed.resolve(body?new Blob(['late']):f.reply());
  await tick();
  assert.equal(f.played.length,0);
  assert.equal(f.calls.length,1);
  f.idle();
}
{
  const f=fixture();
  f.answer(()=>{throw new TypeError('offline');});
  assert.equal(await f.voice.speak(opts).done,'none');
  f.idle();
  f.answer(()=>({status:503}));
  const h=f.voice.speakLong({...opts,text:'試'.repeat(200),max:50});
  assert.equal(await h.done,'none');
  assert.equal(h.status(),503);
  assert.equal(h.at(),0);
  assert.equal(f.calls.length,2);
  f.idle();
}
{
  const f=fixture();
  const abort=new AbortController();
  f.answer(()=>new Promise(()=>{}));
  const h=f.voice.speakLong({...opts,signal:abort.signal});
  abort.abort();
  assert.equal(await h.done,'stopped');
  assert.ok(f.calls[0].signal.aborted);
  assert.equal(await f.voice.speak({...opts,signal:abort.signal}).done,'stopped');
  assert.equal(f.calls.length,1);
  f.idle();
}
{
  const f=fixture();
  f.hold();
  const a=f.voice.speak(opts);
  await tick();
  assert.equal(f.played.length,1);
  f.events.dispatchEvent(new Event('pagehide'));
  assert.equal(await a.done,'stopped');
  f.idle();
  f.events.dispatchEvent(new Event('pageshow'));
  const b=f.voice.speak(opts);
  await tick();
  f.answer(()=>new Promise(()=>{}));
  const c=f.voice.speakLong(opts);
  f.doc.dispatchEvent(new Event('yw:owner-leaving'));
  assert.deepEqual(await Promise.all([b.done,c.done]),['stopped','stopped']);
  assert.ok(f.calls.at(-1).signal.aborted);
  assert.equal(await f.voice.speak(opts).done,'stopped');
  assert.equal(f.calls.length,3);
  f.idle();
}
console.log('PASS long text and Unicode, cancellation at segment boundaries, stalled fetch/body, no retry, account and page cleanup');

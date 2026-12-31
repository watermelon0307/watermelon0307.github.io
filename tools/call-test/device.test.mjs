// Installed browser translation packs only. No provider, mic, or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const data=new Map(),timers=new Set();
const c={AbortController,localStorage:{getItem:k=>data.get(k)||null},
  setTimeout(fn){timers.add(fn);return fn;},clearTimeout:id=>timers.delete(id)};
c.window=c;
for(const f of ['os/call-language.js','os/call-webrtc.js','yw-nl.js']) {
  runInNewContext(readFileSync(new URL('../../'+f,import.meta.url),'utf8'),c);
}
const L=c.WarmthPolyglot, controller=new AbortController();
const input='このカフェのおすすめは？';
const translate=()=>L.deviceSubtitle(input,'ja-JP','zh-TW',controller.signal);
assert.equal(await translate(),'');
const calls=[],requests=[];
let available='downloadable',dialog,release,destroyed=0;
c.Translator={
  async availability(pair) {
    calls.push(pair.sourceLanguage+' → '+pair.targetLanguage);
    return available;
  },
  async create(options) {
    assert.equal(available,'available');
    requests.push(options);
    const model={translate(text,{signal}){
      assert.equal(options.signal,signal);
      assert.equal(text,input);
      return dialog==='wait'?new Promise(done=>{release=done;}):' 這家咖啡店有什麼推薦？ ';
    },destroy(){destroyed++;}};
    if(dialog==='opening')return new Promise(done=>{release=()=>done(model);});
    return model;
  }
};
const tick=()=>new Promise(done=>setImmediate(done));
assert.equal(await translate(),'');
assert.equal(requests.length,0);
available='available';
assert.equal(await translate(),'這家咖啡店有什麼推薦？');
assert.deepEqual(calls,Array(2).fill('ja → zh-Hant'));
assert.equal(destroyed,1);
dialog='wait';
const pending=translate();
await tick();
assert.equal(timers.size,1);
[...timers][0]();
assert.equal(await pending,'');
assert.equal(requests.at(-1).signal.aborted,true);
assert.equal(destroyed,2);
release('stale');await tick();
assert.equal(destroyed,2);
dialog='opening';
const opening=translate();
await tick();
controller.abort();assert.equal(await opening,'');
release();await tick();
assert.equal(destroyed,3);
assert.equal(timers.size,0);
const prefs={captions:'both',localCaptions:true,subtitle:'zh-TW'};
const policy=new L.Router({},{...prefs}).policy({});
assert.equal(policy.localCaptions,true);
const wire=[],view=[];
const rtc=Object.assign(Object.create(c.WarmthRTC.Call.prototype),{
  closed:false,sense:{prefs,policy:()=>policy},subSeq:0,
  send:event=>{wire.push(event);return true;},caption:(...lines)=>view.push(lines)
});
dialog='';
const row={text:input,phrase:{}};
rtc.subtitle(row);
await tick();
assert.deepEqual(view,[[input,'這家咖啡店有什麼推薦？']]);
assert.equal(row.phrase.sub,row.sub);
dialog='wait';
rtc.subtitle({text:input});
await tick();
rtc.clearCaption();
release('過期的字幕');await tick();
assert.equal(view.length,1);
available='unavailable';
rtc.subtitle({text:input});
await tick();
assert.deepEqual(view.at(-1),['',input]);
assert.equal(wire.length,0);
assert.equal(timers.size,0);
let touched=0;
const e={db:{get(){touched++;}}};
const record={kind:'call',meta:{transcript:[{who:'char',text:input}]}};
data.set('warmth.local.call.sense',JSON.stringify(prefs));
c.ywNL.callFill(e,record,()=>{});
await c.ywNL.callSub(e,'a',{text:input},()=>{touched++;});
data.clear();
record.meta.deviceCaptions=true;
c.ywNL.callFill(e,record,()=>{});
assert.equal(touched,0);
console.log('✓ Device captions use installed packs only. Timeout, hang-up, missing model and stale results never invoke remote translation.');

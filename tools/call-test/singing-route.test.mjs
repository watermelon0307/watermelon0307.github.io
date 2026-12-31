// Exercise the actual in-page Music + singing VC adapter in isolation.
// All endpoints, generated words, binary data and the decoder are local
// fixtures. This doesn't claim a provider recognizes a voice or a language.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const memory=new Map(),routes={},calls=[];
const ch={id:'ch01',name:'fixture',data:{voice:{provider:'elevenlabs',voiceId:'voice-test'}}};
const server={get:(k,v)=>routes[k]=v,post:(k,v)=>routes[k]=v};
let active=true,refuse=false,revoke=false,silent=false;
const state={URL,ArrayBuffer,DataView,Response,FormData,Blob,Uint8Array,AbortController,AbortSignal,CustomEvent,
  console,setTimeout,clearTimeout,btoa,atob,
  YWIdn:{isCurrent:()=>active},
  document:{currentScript:{src:'https://localhost/call.js'},dispatchEvent(){}},
  localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  OfflineAudioContext:class {decodeAudioData(arr,res) {res({duration:1.2,getChannelData:()=>new Float32Array(24000),sampleRate:24000});}},
  fetch:async (url,opt={})=>{
    if (typeof url!=="string") throw Error("request");
    calls.push({url,opt});
    if (url==='/api/providers') return Response.json({providers:[{id:0}]});
    const data=opt.body&&typeof opt.body==='string'?JSON.parse(opt.body):null;
    if(url==='/api/ai/design')return Response.json({text:JSON.stringify({title:'測試',verse:['段落一測試','段落一尾端'],chorus:['段落二測試','段落二尾端']})});
    if (Object.hasOwn(routes,url))return routes[url]({req:{json:async()=>data,raw:{signal:opt.signal}},json:(o,status=200)=>Response.json(o,{status})});
    const music='https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128';
    const vc='https://api.elevenlabs.io/v1/voice-changer/voice-test?output_format=mp3_44100_128';
    if(![music,vc].includes(url))throw Error("unexpected host");
    if(refuse)return Response.json({detail:{status:'copyright',message:'rejected'}},{status:400});
    if(revoke)state.YWSing.authorize(ch,false);
    if(silent) return new Promise((_,reject)=>opt.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))));
    const bytes=new Uint8Array(9000);bytes.set([73,68,51,url===music?62:81]);
    return new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}});
  }
};
state.window=state;state.self=state;
for(const src of ['os/call-singing','yw-sing','yw-music-api'])runInNewContext(readFileSync(new URL('../../'+src+'.js',import.meta.url),'utf8'),state);
state.YWMusicAPI.install(server,{db:{getSetting:()=>({})},box:{decrypt:()=>'test-key'}},{character:(_,id)=>id===ch.id?ch:null});
const Y=state.YWSing;
const job=(mode='voice')=>Y.perform({mode,character:ch,language:'ja-JP',theme:'測試',dna:{singMode:mode,bpm:76,shift:-4}});
assert.equal(Y.rights(ch),null);
await assert.rejects(job().promise,{code:'rights'});assert.equal(calls.length,0);
assert.equal(Y.authorize(ch,true),true);assert.ok(Y.rights(ch).at);
assert.equal(Y.rights({...ch,id:'another'}),null);
assert.equal(Y.rights({...ch,data:{voice:{provider:'elevenlabs',voiceId:'changed'}}}),null);
const audio=await job().promise;
assert.equal(audio.res.fmt,'singing-v2');assert.equal(audio.rights.share,'private');assert.equal(audio.res.locale,'ja-JP');
assert.equal(audio.rights.authorizedAt,Y.rights(ch).at);assert.equal(audio.song.bpm,76);
assert.equal(new Uint8Array(await audio.blob.arrayBuffer())[3],81);
URL.revokeObjectURL(audio.url);
assert.equal(calls.length,5);
assert.match(calls[1].opt.body,/日文/);
const music=JSON.parse(calls[3].opt.body);assert.equal(music.model_id,'music_v2_5');
assert.match(music.composition_plan.chunks[0].positive_styles.join(' '),/a cappella.*76 bpm.*Japanese/);
const vc=calls[4].opt;
assert.ok(vc.body instanceof FormData);
assert.equal(vc.redirect,'error');assert.equal(vc.credentials,'omit');
assert.equal(vc.body.get('voice_changer_mode'),'singing');assert.equal(vc.body.get('pitch_shift_semitones'),'-4');
assert.equal(new Uint8Array(await vc.body.get('audio').arrayBuffer())[3],62);
assert.equal(vc.body.get('model_id'),'eleven_voice_changer_v2');
assert.equal(vc.body.get('text'),null);
calls.length=0;revoke=true;
await assert.rejects(job().promise,{code:'rights'});assert.equal(calls.length,4);
assert.equal(Y.rights(ch),null);
calls.length=0;revoke=false;refuse=true;
await assert.rejects(job('song').promise,{code:'rejected'});assert.equal(calls.length,4,'content refusals cannot retry');
calls.length=0;refuse=false;
const track=await job('song').promise;
assert.equal(track.res.mode,'song');assert.equal(track.rights.authorizedAt,null);
URL.revokeObjectURL(track.url);assert.equal(calls.length,4);
calls.length=0;
const original=['第一句測試。','第二句測試。','第三句測試。','第四句測試。'];
const author=authorized=>Y.perform({mode:'song',character:ch,language:'zh-TW',dna:{singMode:'song'},theme:'原創測試',
  written:{authorized,text:original.join('\n')}});
assert.ok(Y.draft('過短').error);
assert.ok(Y.draft('中文測試\n[[標記]]').error);
assert.ok(Y.draft('中文測試\n'.repeat(5)).error);
assert.deepEqual([...Y.draft(original.join('\n'),'voice').song.sections[0].lines],original);
await assert.rejects(author(false).promise,{code:'lyricRights'});
assert.equal(calls.length,0);
const made=await author(true).promise;
assert.equal(made.rights.lyrics,'author');
assert.ok(made.rights.lyricsApprovedAt);
assert.deepEqual(made.song.lines.map(x=>x.text).join(' '),original.join(' '));
assert.equal(calls.length,2);
assert.equal(calls[0].url,'/api/sing/music');
for(const row of original)assert.ok(calls[1].opt.body.includes(row));
URL.revokeObjectURL(made.url);
calls.length=0;silent=true;
const pending=job('song');
await new Promise(r=>setImmediate(r));pending.cancel();
await assert.rejects(pending.promise,{code:'cancelled'});
assert.ok(calls.at(-1).opt.signal.aborted);
calls.length=0;active=false;
assert.equal(Y.authorize(ch,true),false);
await assert.rejects(job().promise,{code:'cancelled'});assert.equal(calls.length,0);
console.log('✓ Signed-off role only, original vocal source, language + BPM, pitch, singing mode, cancellation and no retry after refusal or revocation.');

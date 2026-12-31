// Local application gateway. No request leaves this process.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function ywRtcKey('),source.indexOf('function ywInstallCallContext('));
const calls=[];
const state={id:'a',charId:'c',micOn:true,engine:'webrtc'};
const current={status:'active',characterId:'c'};
let active=true, allowed=true, provider='webrtc';
const ctrl=new AbortController();
const c={
  req:{param:()=>state.id,raw:{signal:ctrl.signal},text:async()=>sdp},
  json:(v,status)=>Response.json(v,{status})
};
const ctx={
  FormData,Response,YWCall:{state}, WarmthRhythm:{engine:()=>provider},
  WarmthRTC:{config:()=>({model:'mock',audio:{}})},
  YWIdn:{isCurrent:()=>active},ou:()=>current,zA:()=>({id:'c'}),
  ywCrOn:()=>false,ywRelOf:()=>({voice:allowed}),ywLatestCall:()=>active,
  fetch:async(...args)=>{calls.push(args);return new Response('v=0\r\nm=audio 9');}
};
const create=vm.runInNewContext(code+'\nywRtcAnswer',ctx);
const offer='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
let sdp=offer;
const cfg={openaiBaseUrl:'https://api.openai.com/v1/',openaiKey:'fixture-key'};
const run=()=>create(c,{},{keys:()=>cfg});
for(const bad of ['','https://vendor.example/openai.com','https://api.openai.com.example/v1','http://api.openai.com/v1','https://api.openai.com/v1?u=bad']) {
  cfg.openaiBaseUrl=bad;
  assert.equal((await run()).status,403);
}
cfg.openaiBaseUrl='https://api.openai.com/v1/';
active=false;assert.equal((await run()).status,403);active=true;
allowed=false;assert.equal((await run()).status,403);allowed=true;
state.micOn=false;assert.equal((await run()).status,409);state.micOn=true;
provider='hybrid';assert.equal((await run()).status,409);provider='webrtc';
sdp=offer+'m=video 1';assert.equal((await run()).status,400);
sdp=offer+'x'.repeat(65536);assert.equal((await run()).status,400);
sdp=offer;assert.equal(calls.length,0);
const answer=await run();assert.equal(answer.status,200);
assert.equal(answer.headers.get('cache-control'),'no-store');
assert.equal(await answer.text(),'v=0\r\nm=audio 9');
const [host,opt]=calls[0];
assert.equal(host,'https://api.openai.com/v1/realtime/calls');
assert.equal(opt.signal,ctrl.signal);
assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');
assert.equal(opt.body.get('sdp'),sdp);
assert.equal(opt.body.get('session').includes(cfg.openaiKey),false);
assert.equal(opt.headers.Authorization,'Bearer fixture-key');
ctx.fetch=async()=>new Response('private provider message',{status:429});
const rejected=await run();
assert.equal(rejected.status,429);
assert.equal((await rejected.text()).includes('private'),false);
const socket=()=>create(c,{},{keys:()=>cfg},true);
sdp='';
assert.equal((await socket()).status,409);
state.engine=provider='socket';
sdp=offer;
assert.equal((await socket()).status,400);
assert.equal((await run()).status,409);
sdp='';
let ws;
ctx.fetch=async(...args)=>{ws=args;return Response.json({session:{private:'redacted'},value:'ek_fixture-temp'});};
const token=await socket();
assert.equal(token.headers.get('cache-control'),'no-store');
assert.equal(await token.text(),'ek_fixture-temp');
assert.equal(ws[0],'https://api.openai.com/v1/realtime/client_secrets');
assert.equal(ws[1].headers.Authorization,'Bearer fixture-key');
assert.equal(ws[1].redirect,'error');assert.equal(ws[1].credentials,'omit');
assert.deepEqual(JSON.parse(ws[1].body),{session:{model:'mock',audio:{}},expires_after:{anchor:'created_at',seconds:60}});
ctx.fetch=async()=>Response.json({value:cfg.openaiKey});
assert.equal((await socket()).status,502);
for (const toggle of ['mic','consent','settings']) {
  ctx.fetch=async()=>{
    if(toggle==='mic')state.micOn=false;
    if(toggle==='consent')allowed=false;
    if(toggle==='settings')provider='hybrid';
    return Response.json({value:'ek_fixture-temp'});
  };
  assert.equal((await socket()).status,409);
  state.micOn=allowed=true;provider='socket';
}
state.engine=provider='webrtc';sdp=offer;
const live=vm.runInNewContext(code+'\nywScribeTicket',ctx);
const start=()=>live(c,{},{keys:()=>cfg});
state.engine=provider="scribe";
cfg.elevenlabsKey="warmth-official";
assert.equal((await start()).status,403);
cfg.elevenlabsKey="test-11";
ctx.fetch=async(url,options)=>{
  assert.equal(url,"https://api.elevenlabs.io/v1/single-use-token/realtime_scribe");
  assert.equal(options.method,"POST");assert.equal(options.redirect,"error");
  assert.equal(options.headers["xi-api-key"],"test-11");
  return Response.json({token:"sutkn_test_one",other:"not for caller"});
};
assert.equal(await (await start()).text(),"sutkn_test_one");
ctx.fetch=async()=>{allowed=false;return Response.json({token:"sutkn_test_two"});};
assert.equal((await start()).status,409);
allowed=true;state.engine=provider="webrtc";
ctx.fetch=async()=>{ctrl.abort();return new Response('v=0\r\nm=audio 9');};
assert.equal((await run()).status,409);
console.log('✓ Reject inactive, unauthorized, non-audio and over-size offers. Allow one fixed personal provider origin and discard stale answers.');

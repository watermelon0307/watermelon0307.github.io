import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {sandbox,deferred,checkpoint} from '../link-test/guest-fixture.mjs';
import {reserve,peer,selectedPath,localDescription} from '../../os/shared/voice-route.mjs';
import {VoiceChannel} from '../../os/shared/voice.mjs';

function client() {
  const scope=sandbox();
  const {win}=scope,log=[];
  win.YowenID={session:()=>({id:'a'}),accessToken:async()=>'local.token.caller'};
  win.fetch=async(url,init)=>{
    log.push({url,init});
    return await scope.reply();
  };
  scope.load('link-api');
  return Object.assign(scope,{L:win.WarmthLink,log});
}
const room=randomUUID(),session=randomUUID();
const expires=Math.floor(Date.now()/1000)+300;
const grant={v:1,ok:true,expires,username:expires+':'+randomUUID(),credential:'A'.repeat(27)+'=',urls:['turn:media.invalid:3478?transport=tcp']};
const request={kind:'table',room,session};

test('readiness needs no bearer; grant uses only the session and no cache',async()=>{
  const c=client();
  c.reply=()=>Response.json({ok:true,v:1,ready:true});
  await c.L.voiceRoute(null);
  let init=c.log.at(-1).init;
  assert.equal(init.method,'GET');
  assert.ok(!init.headers.Authorization);
  c.reply=()=>Response.json(grant);
  await c.L.voiceRoute(request);
  init=c.log.at(-1).init;
  assert.equal(init.headers.Authorization,'Bearer local.token.caller');
  assert.equal(init.method,'POST');
  assert.equal(init.redirect,'error');
  assert.equal(init.cache,'no-store');
  assert.equal(init.credentials,'omit');
  assert.deepEqual(JSON.parse(init.body),request);
  assert.equal(c.win.localStorage.length,0);
  assert.equal(c.tasks.size,0);
});
test('auth error, unavailable, rate, logout, protection and deadline fail closed',async()=>{
  for (const [status,code] of [[401,'AUTH'],[403,'LINK_ROUTE_DENIED'],[429,'LINK_RATE'],[503,'LINK_ROUTE']]){
    const c=client();
    c.reply=()=>Response.json({error:'private'},{status});
    await assert.rejects(c.L.voiceRoute(request),{code});
  }
  for (const mode of ['logout','protect','stop','timeout']){
    const c=client(),wait=deferred(),ctrl=new AbortController();
    c.reply=()=>wait.promise;
    const task=c.L.voiceRoute(request,ctrl.signal);
    await checkpoint();
    if(mode==='logout')c.doc.dispatchEvent(new Event('yowen:logout'));
    if(mode==='protect')c.win.localStorage.setItem('warmth.acct.minor',JSON.stringify({at:1}));
    if(mode==='stop')ctrl.abort();
    if(mode==='timeout')await c.advance(6700);
    if(mode!=='protect')assert.equal(c.log[0].init.signal.aborted,true);
    wait.resolve(Response.json(grant));
    await assert.rejects(task,{code:mode==='protect'?'LINK_CALL_PROTECTED':mode==='timeout'?'LINK_ROUTE':'AUTH'});
    assert.equal(c.tasks.size,0);
  }
});

test('no silent direct fallback or local-address signalling in relay-only mode',async t=>{
  const bad={code:'LINK_ROUTE'};
  const make=(value,only=true)=>reserve({voiceRoute:async()=>value},'table',room,session,only,new AbortController().signal);
  const route=await make(grant);
  assert.equal(route.settings.iceTransportPolicy,'relay');
  for (const g of [null,{}, {...grant,username:'stale'}, {...grant,urls:['stun:any']},
       {...grant,expires:expires-400}, {...grant,credential:1}, {...grant,urls:[]}]) await assert.rejects(make(g),bad);
  assert.throws(()=>peer({...route,until:0},true),bad);
  const awaitedAuto=await make(grant,false);
  assert.throws(()=>peer(awaitedAuto,true),bad);
  let closed=0;
  const old=globalThis.RTCPeerConnection;
  t.after(()=>{if(old)globalThis.RTCPeerConnection=old;else delete globalThis.RTCPeerConnection;delete globalThis.window;});
  globalThis.RTCPeerConnection=class {close(){closed++;}};
  assert.throws(()=>peer(route,true),bad);
  assert.equal(closed,1);
  globalThis.window={top:{YOWEN_AUTH_CONFIG:{friendIceServers:[{urls:'stun:local.invalid'}]}}};
  assert.deepEqual((await make(null,false)).settings.iceServers,window.top.YOWEN_AUTH_CONFIG.friendIceServers);
  await assert.rejects(make(null,true),bad);
  const sdp=tail=>({localDescription:{type:'offer',sdp:'v=0\r\na=candidate:1 1 udp 1 192.0.2.1 7777 typ '+tail+'\r\n'}});
  const safe=sdp('relay raddr 0.0.0.0 rport 0');
  assert.deepEqual(localDescription(safe,true),safe.localDescription);
  for(const type of ['relay raddr 192.0.2.2 rport 123','srflx','host','relay\r\na=candidate:2 1 udp 1 192.0.2.2 7777 typ host'])
    assert.throws(()=>localDescription(sdp(type),true),bad);
  assert.throws(()=>localDescription({localDescription:{sdp:'v=0'}},true),{code:'NO_PATH'});
});
test('derive path from selected stats, never from intended settings',async()=>{
  const rows=new Map([
    ['transport',{type:'transport',selectedCandidatePairId:'active'}],
    ['active',{type:'candidate-pair',localCandidateId:'l',remoteCandidateId:'r'}],
    ['l',{candidateType:'relay'}],['r',{candidateType:'host'}]
  ]);
  const pc={getStats:async()=>rows};
  assert.equal(await selectedPath(pc),'relay');
  rows.get('l').candidateType='srflx';
  assert.equal(await selectedPath(pc),'direct');
  rows.delete('r');
  assert.equal(await selectedPath(pc),'');
  assert.equal(await selectedPath({}),'');
});

test('unavailable relay cannot open microphone or claim seat, even alone',async t=>{
  const old=['navigator','isSecureContext','RTCPeerConnection'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  t.after(()=>old.forEach(([k,d])=>d?Object.defineProperty(globalThis,k,d):delete globalThis[k]));
  let mics=0,joins=0;
  const mediaDevices={getUserMedia(){mics++;}};
  Object.defineProperty(globalThis,'navigator',{value:{mediaDevices},configurable:true});
  globalThis.isSecureContext=true;
  globalThis.RTCPeerConnection=class {};
  const L={protectedMode:()=>false,rpc:async()=>({protected:false}),voiceRoute:async()=>({ready:false})};
  const call=new VoiceChannel({enabled:true,alive:true,L,check(){},call(){joins++;}},null,()=>{},{room:()=>room});
  await assert.rejects(call.enter(true,true),{code:'LINK_ROUTE'});
  assert.equal(call.call,null);
  assert.equal(mics+joins,0);
});

// node --experimental-strip-types tools/voice-route-test/edge.test.mjs
import assert from 'node:assert/strict';
import {createHmac,randomUUID,randomBytes} from 'node:crypto';
import {handler} from '../../supabase/functions/voice-route/handler.ts';

const site='https://watermelon0307.github.io',url='https://sandbox.invalid';
const env={SUPABASE_URL:url+'/',SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'public'}),
  WARMTH_TURN_URLS:'turn:media.invalid:3478?transport=udp, turns:media.invalid:5349?transport=tcp',
  WARMTH_TURN_SECRET:randomBytes(36).toString('base64')};
const key=env.WARMTH_TURN_SECRET;
const user={id:randomUUID()},room=randomUUID(),session=randomUUID();
const direct={kind:'direct',room,session:null},table={kind:'table',room,session},air={...table,kind:'air'};
const claimed={v:1,issued:Math.floor(Date.now()/1000),ticket:randomUUID()};
const bearer='Bearer auth.eyJ4IjoxfQ.signature';
const issued=[];
async function check(status,code,opts={}) {
  const calls=[],conf={...env,...opts.env},get=k=>conf[k]||'';
  const body=opts.input??direct;
  const run=handler(get,async(u,init)=>{
    const h=new Headers(init.headers);
    calls.push([u,h.get('apikey'),h.get('authorization'),init.redirect,!!init.signal]);
    if (u===url+'/auth/v1/user') return Response.json(opts.user??user,{status:opts.a||200});
    issued.push(JSON.parse(init.body));
    if (opts.throw) throw Error(key);
    return Response.json(opts.result??claimed,{status:opts.r||200});
  });
  const method=opts.method||'POST';
  const req=new Request(url+'/functions/v1/voice-route',{method,headers:{origin:site,authorization:bearer,
    'content-type':'application/json',apikey:'do-not-forward',...opts.headers},
    body:method==='POST'?opts.raw??JSON.stringify(body):null});
  const res=await run(req);
  const data=await res.text();
  for (const s of [key,user.id,room,session,bearer]) assert.ok(!data.includes(s));
  assert.equal(res.status,status,data);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.get('access-control-allow-origin'),code==='origin'?null:(opts.headers?.origin??site));
  const j=data&&JSON.parse(data);
  if (status>=400) assert.deepEqual(j,{ok:false,error:code,v:1});
  const expected=[url+'/auth/v1/user',url+'/rest/v1/rpc/warmth_link_voice_route']
    .slice(0,opts.calls??0).map(path=>[path,'public',bearer,'error',true]);
  assert.deepEqual(calls,expected);
  if (calls.length===2) assert.deepEqual(issued.at(-1),{p_kind:body.kind,p_room:room,p_session:body.session});
  return j;
}
assert.deepEqual(await check(200,null,{method:'GET'}),{ok:true,ready:true,v:1});
await check(204,null,{method:'OPTIONS'});
await check(405,'method',{method:'PATCH'});
for (const origin of ['https://watermelon0307.github.io.evil.invalid','null','','http://local.invalid'])
  await check(403,'origin',{headers:{origin}});
for (const authorization of ['','Bearer anon','Bearer a.b.c d','Bearer a.b.'+'X'.repeat(8192)])
  await check(401,'auth',{headers:{authorization}});
for (const raw of ['','{','null','[]',' '.repeat(512)+JSON.stringify(direct),JSON.stringify(direct)+'夏'.repeat(200)])
  await check(400,'input',{raw});
for (const input of [{...direct,kind:'x'}, {...direct,urls:[]}, {...table,session:null}, {...air,room:[room]},
    {...air,session:{}}, {...direct,session}, {room,kind:'direct'}, {...air,session:'a/b'}])
  await check(400,'input',{input});
await check(400,'input',{headers:{'content-type':'text/plain'}});
for (const e of [{WARMTH_TURN_SECRET:''},{SUPABASE_PUBLISHABLE_KEYS:''},{SUPABASE_URL:'http://remote.invalid'},
   ...['','turn:127.0.0.1:1?transport=tcp','turn:test.invalid:0?transport=udp','turns:test.invalid:1?transport=udp',
       'turn:bad..invalid:1?transport=tcp','turn:h@test.invalid:1?transport=tcp',
       'turn:test.invalid:65536?transport=tcp','turn:host.invalid:1?transport=tcp&x=1',
       'stun:test.invalid','turn:test.invalid:81?transport=udp,'].map(WARMTH_TURN_URLS=>({WARMTH_TURN_URLS}))]) {
  await check(503,'unconfigured',{env:e});
  assert.deepEqual(await check(200,null,{method:'GET',env:e}),{v:1,ok:true,ready:false});
}
await check(401,'auth',{calls:1,user:{...user,is_anonymous:true}});
await check(401,'auth',{calls:1,a:401});
await check(503,'unavailable',{calls:1,a:500});
await check(401,'auth',{calls:2,r:401});
await check(403,'denied',{calls:2,r:400,result:{message:'LINK_ROUTE_DENIED: '+key}});
await check(429,'rate',{calls:2,r:400,result:{message:'LINK_RATE: '+key}});
await check(503,'unavailable',{calls:2,r:502});
await check(503,'unavailable',{calls:2,throw:true});
for (const result of [{}, {...claimed,issued:claimed.issued-100},{...claimed,ticket:1}])
  await check(503,'unavailable',{calls:2,result});
for (const input of [direct,air,table]) {
  const name=(claimed.issued+300)+':'+claimed.ticket;
  const expected=createHmac('sha1',key).update(name).digest('base64');
  assert.deepEqual(await check(200,null,{calls:2,input}),{v:1,ok:true,expires:claimed.issued+300,
    urls:env.WARMTH_TURN_URLS.split(', '),username:name,credential:expected});
}
console.log('voice-route edge OK · 3 room types, auth, origin, bounded body, config, RPC, expiry, HMAC');

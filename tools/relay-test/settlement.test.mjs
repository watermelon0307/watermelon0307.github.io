import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../../yw-official.js',import.meta.url),'utf8');
const paid=[],notices=[],streams=[];
let owner='a',requests=0,rights={},saved,now=Date.now();
const ctx=vm.createContext({
  Date:class extends Date {static now(){return now;}},
  URL,Request,Response,TextDecoder,TransformStream,AbortController,Headers,
  location:new URL('https://warmth.test/'),navigator:{userAgent:'test'},
  setTimeout(){},setInterval(){},addEventListener(){},document:{addEventListener(){}},
  YOWEN_AUTH_CONFIG:{supabaseUrl:'https://warmth.test'},
  YWLen:{paid:(...args)=>paid.push(args)},
  WarmthOS:{toast:t=>notices.push(t)},
  localStorage:{
    getItem:k=>k==='yowen_supabase_auth_v1'?JSON.stringify({access_token:'token-'+owner,user:{id:owner}}):k==='warmth.membership.v1'?saved:null,
    setItem(k,v){if(k==='warmth.membership.v1')saved=v;}
  },
  async fetch(input){
    const url=new URL(input.url||input);
    if(url.pathname.endsWith('/quota')){
      requests++;
      return Response.json({limits:{chat:100},used:{chat:3},tier:owner,...rights});
    }
    const headers={'content-type':'text/event-stream','x-warmth-cat':url.searchParams.get('cat'),
      'x-warmth-used':'10','x-warmth-limit':'50','x-warmth-cost':'5'};
    if(url.searchParams.has('coins'))headers['x-warmth-rc']='100';
    else headers['x-warmth-settle']='1';
    return new Response(new ReadableStream({start(c){streams.push(tail=>{
      const buf=new TextEncoder().encode(tail);
      for (const byte of buf) c.enqueue(Uint8Array.of(byte));
      c.close();
    });}}),{headers});
  }
});
ctx.window=ctx;
vm.runInContext(code,ctx);
const api=ctx.YWOfficial;
const chat=async q=>ctx.fetch(api.base+'/v1/chat/completions?cat='+q,{method:'POST',body:'{}'});
await Promise.all(Array.from({length:20},()=>api.quota()));
assert.equal(requests,1);
const earlier=await chat('chat'),later=await chat('adv');
streams.shift()(': warmth-pts 1 4 day\n\n');
await earlier.text();
assert.equal(api.usage.cat,'adv');
assert.equal(api.usage.used,10);
streams.shift()(': warmth-pts 2 3 day\n\n');
await later.text();
assert.equal(api.usage.used,7);
assert.equal(api.usage.cost,2);
const coin=await chat('chat&coins=1');
streams.shift()('data: {"text":"春風 : warmth-rc 999 888"}\n\n: warmth-rc 45 955\n\n');
await coin.text();
assert.deepEqual(paid,[[45,955]]);
const pending=await chat('chat&coins=1');
streams.shift()('data: {"text":"春風 : warmth-rc 999 888"}\n\n: warmth-pending\n\n');
await pending.text();
assert.equal(paid.length,1);
assert.equal(notices.length,1);
for(const [kind,tail] of [
  ['chat',': warmth-pts 1 400 day\n\n'],
  ['chat',': warmth-pts 1 1 day\n\n'],
  ['chat','data: [DONE]\n\n'],
  ['chat&coins=1',': warmth-rc 101 500\n\n'],
  ['chat&coins=1',': warmth-rc 45 999999999999999999999\n\n'],
  ['chat&coins=1',': warmth-pts 1 4 day\n\n'],
]){
  const before=notices.length;
  const corrupt=await chat(kind);
  streams.shift()(tail);
  await corrupt.text();
  assert.equal(notices.length,before+1,tail);
  assert.equal(api.usage.used,10);
  assert.equal(api.usage.cost,5);
  assert.equal(paid.length,1);
}
const stale=await chat('chat&coins=1');
owner='b';
assert.equal((await api.quota()).tier,'b');
streams.shift()(': warmth-rc 100 900\n\n');
await stale.text();
assert.equal(paid.length,1);
assert.equal(api.usage,null);
const withoutBalance=await chat('chat&coins=1');
streams.shift()(': warmth-rc 45\n\n');
await withoutBalance.text();
assert.deepEqual(paid.at(-1),[45,null]);
console.log('✓ 並行額度查詢合併、跨帳號與逆序結算、分片 SSE、結算未確認');

for(const via of ['member','pass']){
  rights={tier:'plus',via,limits:{chat:100,ownApi:true},reset:now+40000,tierUntil:now+(via==='member'?1000:60000),passUntil:now+1000};
  await api.quota(true);
  assert.ok(api.ownApi());
  assert.equal(JSON.parse(saved).validUntil,now+1000);
  const before=requests;
  now+=1000;
  assert.equal(api.ownApi(),false);
  owner='other';
  assert.equal(api.tierCached(),'');
  owner='b';
  assert.equal(api.ownApi(),false,'expired offline grant');
  rights={tier:'free',reset:now+1000};
  assert.equal((await api.quota()).tier,'free');
  assert.equal(requests,before+1);
  now+=1000;
  rights={tier:'free',reset:now+86400000};
  await api.quota();
  assert.equal(requests,before+2,'daily reset invalidates the thirty-second cache');
}
console.log('✓ 會員、日卡、午夜額度更新與跨帳號快取');

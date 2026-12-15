import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {makeChat} from './index.ts';

test('signed requests, no routing override, private credentials, retries and shared daily cap',async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const config:Record<string,string>={SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'database-only',
    WARMTH_LLM_KEY:'model-only',WARMTH_LLM_BASE:'https://up.test/v1',
    QQ_GATEWAY_PUBLIC_KEY:Buffer.from(publicKey.export({format:'jwk'}).x!,'base64url').toString('hex')};
  const ids=new Set<string>();
  let used=0;
  const handler=makeChat({get:k=>config[k]},async (url,init)=>{
    const opts=init!,h=new Headers(opts.headers);
    if(String(url).startsWith('https://db.test/')){
      assert.equal(h.get('authorization'),'Bearer database-only');
      if(String(url).includes('warmth_config'))return Response.json([{value:{basic:'operator-model'}}]);
      const {p_id}=JSON.parse(String(opts.body));
      if(ids.has(p_id))return Response.json('duplicate');
      if(ids.size>=200)return Response.json('limit');
      ids.add(p_id);
      return Response.json('reserved');
    }
    assert.equal(url,'https://up.test/v1/chat/completions');
    assert.equal(h.get('authorization'),'Bearer model-only');
    assert.equal(JSON.parse(String(opts.body)).model,'operator-model');
    assert.equal(opts.redirect,'error');
    used++;
    return Response.json({choices:[{message:{content:'測試成功'}}]});
  });
  function chat(i:number,{expired=false,altered=false}={}){
    const stamp=String(Date.now()-(expired?610000:0));
    const text=JSON.stringify({id:i.toString(16).padStart(64,'0'),model:'wrong',url:'https://bad.test/',
      messages:[{role:'system',content:'test'},{role:'user',content:i%2?'group':'dm'}]});
    const sig=sign(null,Buffer.from('qq-chat/v1\n'+stamp+'\n'+text),privateKey).toString('hex');
    return handler(new Request('https://test.invalid',{method:'POST',body:altered?text+' ':text,
      headers:{'x-qq-signature':sig,'x-qq-time':stamp}}));
  }
  assert.equal((await chat(1,{altered:true})).status,401);
  assert.equal((await chat(1,{expired:true})).status,401);
  assert.equal(used,0);
  assert.deepEqual(await (await chat(1)).json(),{text:'測試成功'});
  assert.equal((await chat(1)).status,409);
  for(let i=2;i<=200;i++)assert.equal((await chat(i)).status,200);
  assert.equal((await chat(201)).status,429);
  assert.equal(used,200);
});

test('explicit provider failures use one reservation and cannot override the configured endpoint',async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const config:Record<string,string>={SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'database-only',
    WARMTH_LLM_KEY:'model-only',WARMTH_LLM_BASE:'https://up.test/v1',
    QQ_GATEWAY_PUBLIC_KEY:Buffer.from(publicKey.export({format:'jwk'}).x!,'base64url').toString('hex')};
  for(const [status,reason,next] of [
    [400,'reasoning_effort is not supported','primary'],[422,'model_not_found','backup'],
    [404,'missing','backup'],[503,'temporarily unavailable','backup'],
    [400,'policy rejected',''],[429,'busy',''],[403,'forbidden',''],[0,'timeout','']
  ] as const){
    const sent:Array<{model:string;reasoning_effort?:string}>=[];
    let slots=0;
    const service=makeChat({get:k=>config[k]},async (url,init)=>{
      if(String(url).includes('warmth_config'))return Response.json([{value:{basic:'primary',fallback:['primary','backup']}}]);
      if(String(url).includes('warmth_qq_ai_slot')){slots++;return Response.json('reserved')}
      assert.equal(url,'https://up.test/v1/chat/completions');
      const opts=init!;
      sent.push(JSON.parse(String(opts.body)));
      if(status===0)throw Error('timeout');
      if(sent.length===1)return Response.json({error:reason+' internal-private-token'},{status});
      return Response.json({choices:[{message:{content:'ok'}}]});
    });
    const stamp=String(Date.now());
    const body=JSON.stringify({id:'c'.repeat(64),messages:[{role:'system',content:'test'},{role:'user',content:'dm'}]});
    const sig=sign(null,Buffer.from('qq-chat/v1\n'+stamp+'\n'+body),privateKey).toString('hex');
    const result=await service(new Request('https://test.invalid',{method:'POST',body,headers:{'x-qq-signature':sig,'x-qq-time':stamp}}));
    const json=await result.json();
    assert.equal(slots,1);
    assert.equal(sent.length,next?2:1);
    assert.doesNotMatch(JSON.stringify(json),/internal-private-token|model-only/);
    if(next){
      assert.equal(json.text,'ok');assert.equal(sent[1].model,next);
      assert.equal(sent[1].reasoning_effort,undefined);
    }else if(status)assert.equal(json.provider_status,status);
    else assert.equal(json.error,'network');
  }
});

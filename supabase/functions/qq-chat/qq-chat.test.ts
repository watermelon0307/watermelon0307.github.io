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
      if(ids.size>=100)return Response.json('limit');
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
  for(let i=2;i<=100;i++)assert.equal((await chat(i)).status,200);
  assert.equal((await chat(101)).status,429);
  assert.equal(used,100);
});

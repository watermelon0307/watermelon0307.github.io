// Offline tests for the pixel ID protocol and actual Supabase request classifier.
import assert from 'node:assert/strict';
import {parseNames} from '../../os/sticker-names.mjs';
import {makeHandler} from '../../supabase/functions/llm/index.ts';

const expected = new Set(['3126','9010','6556']);
assert.deepEqual([...parseNames([
  '| 編號 | 名稱 | 用途 |',
  '| ６５５６ | 好耶 | 慶祝完成的時候 |',
  '「3126｜真棒｜同意對方的時候」',
  '1111｜多出一張｜這個編號不在圖片上'
].join('\n'),expected)],[
  ['6556',{name:'好耶',meaning:'慶祝完成的時候'}],
  ['3126',{name:'真棒',meaning:'同意對方的時候'}]
]);
for(const bad of [
  'NO_IMAGE','可愛｜收到喜訊時','9010｜表情80｜不知道',
  '9010｜看不到圖｜請傳圖片','9010｜笑了｜','9010｜好棒｜讚美\n9010｜謝謝｜感謝',
  '9010｜名稱｜什麼時候用','9010｜9010｜名字','錯誤的文字',
]) assert.equal(parseNames(bad,expected).size,0,bad);
console.log('Shuffled rows, full-width numbers, incomplete, duplicate, unknown, refusal and placeholder results passed.');

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const env={SUPABASE_URL:'https://local.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',
  WARMTH_LLM_KEY:'local',WARMTH_MODEL_BASIC:'primary',WARMTH_MODEL_BINARY:'test-vision',WARMTH_VISION_BINARY:'1'};
const charges=[],calls=[];
const handler=makeHandler({get:k=>env[k]},async(url,init)=>{
  const action=new URL(url).pathname.split('/').at(-1);
  const body=init.body ? JSON.parse(init.body) : {};
  if(action==='user')return Response.json({id:'11111111-0000-4000-8000-000000000001'});
  if(action==='warmth_members')return Response.json([{tier:'free'}]);
  if(action==='warmth_consume2'){
    charges.push(body);
    return Response.json({ok:true,used:1,src:'day'});
  }
  if(action==='completions'){
    calls.push(body);
    return Response.json({choices:[{message:{content:'9010｜好耶｜成功的時候'}}]});
  }
  if(action==='warmth_settle')return Response.json({ok:true,cost:body.p_cost,back:0});
  return Response.json([]);
});
const reply=await handler(new Request('https://local.invalid/functions/v1/llm/v1/chat/completions',{
  method:'POST',headers:{authorization:'Bearer local-test','content-type':'application/json'},
  body:JSON.stringify({model:'warmth-binary',messages:[{role:'user',content:[
    {type:'image_url',image_url:{url:image}},{type:'text',text:'取名'}
  ]}],warmth:{p:'task',k:'sticker-name',id:'sticker-fixture'}})
}));
assert.equal(reply.status,200);
assert.equal(charges.length,1);
assert.equal(charges[0].p_cat,'other');
assert.equal(charges[0].p_cost,1);
assert.equal(calls.length,1);
assert.equal(calls[0].model,'test-vision');
assert.equal(calls[0].messages.at(-1).content[0].image_url.url,image);
console.log('Local gateway preserved the image and used one background task, no social or chat usage.');

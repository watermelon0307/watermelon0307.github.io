import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
import {withInference} from './inference.mjs';
await withInference(({requests,answers,intercept,connect})=>withAngel(async page=>{
  const call=cmd=>page.evaluate(cmd=>api('core/knowledge',cmd),cmd);
  const book=await page.evaluate(async()=>{
    // An excerpt containing the same string as a private family role
    // must not cause the general chat preprocessor to disclose that role.
    window.angelAdd('木屋',{familyLock:true,relation:'PRIVATE_FAMILY_ROLE'});
    const doc={v:1,links:[],cards:[0,1].map(i=>({id:crypto.randomUUID(),kind:'card',title:'SECRET_TITLE_'+i,slot:49+i,
      text:i?'KEEP_PRIVATE 週五開會不要公開這行。':'我們週五在湖邊的木屋開會，集合時間是 10:15。',phase:1,tags:[],color:1}))};
    return api('core/knowledge',{op:'save',id:crypto.randomUUID(),rev:0,title:'CONFIDENTIAL_BOARD',doc});
  });
  const args={id:book.id,rev:book.rev,text:'週五開會，集合時間是幾點？'};
  const rows=await call({op:'search',...args});
  const {id,key}=rows.items.find(h=>h.id===book.doc.cards[0].id);
  const review={op:'review',...args,items:[{id,key}],lang:'zh-Hant'};
  await assert.rejects(call(review),/model_off/);
  await connect(page);
  const {ticket,proof,provider}=await call(review);
  assert.equal(provider,'Local Lab');
  assert.equal(requests.length,0);
  const ask={op:'ask',ticket,proof,confirm:true};
  const result=await call(ask);
  await assert.rejects(call(ask),/approval_ended/);
  assert.equal(requests.length,1);
  assert.equal(result.answer,answers[0].trim());
  assert.match(result.answer,/10[:：]15|十[點点]十五/);
  assert.doesNotMatch(JSON.stringify(requests),/SECRET_TITLE|KEEP_PRIVATE|CONFIDENTIAL_BOARD|u_angel|local-only/);
  assert.match(JSON.stringify(requests),/10:15/);
  assert.match(JSON.stringify(requests),/strictly as family/);
  assert.doesNotMatch(JSON.stringify(requests),/PRIVATE_FAMILY_ROLE|是使用者的家人|親情|PRIVATE_ACTIVITY/);
  console.log('Live local GGUF via the app’s real model client. One selected excerpt, one inference, no replays. Valid references',result.used);
},{width:390,height:844},intercept));

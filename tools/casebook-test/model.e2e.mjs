// Optional, local GGUF model. This test inspects actual outbound inference
// requests without allowing internet access or access to a paid service.
import assert from 'node:assert/strict';
import {withLocalEdge} from './loopback.mjs';
import {pair,shot,until} from './web.mjs';

await withLocalEdge(({requests,answers,hold,block})=>pair({story:1},async(a,b,id)=>{
  await until(()=>a.p.evaluate(async()=>{
    const res=await fetch('/api/ai/design');
    return res.ok&&(await res.json()).route.mode==='official';
  }));
  const at=n=>Promise.all([a.rev(n),b.rev(n)]);
  const modelCalls=()=>a.calls.filter(([k])=>k==='context').length;
  await a.tap('inspect',0);await at(4);
  await b.tap('inspect',1);await at(5);
  await b.tap('publish',1);await b.tap('confirm');await at(6);
  await a.tap('tab','team');await b.tap('tab','team');
  await a.tap('review','agree');await a.tap('confirm');await at(7);
  assert.equal(await a.button('guide','hint').count(),0);
  assert.equal(requests.length,0);
  const scope={game:id,user:a.session.user.id,rev:7,style:'recap',lang:'zh-Hant',op:'review'};
  await assert.rejects(a.api('casebook',scope),/409/);
  await b.tap('review','agree');await b.tap('confirm');await at(8);
  const before=modelCalls();
  await a.tap('guide','recap');
  await a.el('dialog pre').waitFor({timeout:6500});
  assert.equal(modelCalls(),before+1);
  const text=await a.el('dialog pre').textContent();
  assert.match(text,/道具紙傘/);
  assert.doesNotMatch(text,/PRIVATE|銀鈴|岬光|霧面鏡頭|取景筆記|選票|正解|解答/);
  assert(!text.includes(id));
  assert.equal(requests.length,0);
  await shot(a,'model');
  await a.tap('dismiss');
  assert.equal(requests.length,0);
  await a.tap('guide','recap');await a.tap('generate');
  await a.el('.answer').waitFor({timeout:16000});
  assert.equal(requests.length,1);
  const r=requests[0];
  // The Edge service prefixes only its fixed, non-personal attribution.
  assert.deepEqual(r.messages.map(m=>m.role),['system','system','user']);
  assert.match(r.messages[0].content,/^（系統資訊，不要主動提起）/);
  assert.doesNotMatch(r.messages[0].content,/PRIVATE|銀鈴|岬光|霧面鏡頭|道具紙傘/);
  assert.equal(r.messages.slice(1).map(m=>m.content).join('\n\n'),text);
  assert.equal(r.max_completion_tokens??r.max_tokens,500);
  assert.match(text,/strictly as family/);
  assert.equal((await a.el('.answer').textContent()).trim(),answers[0].trim());
  assert.equal(modelCalls(),before+4);
  assert.equal(await b.el('.answer').count(),0);
  await a.tap('dismiss');
  const rev=(await a.state()).game.rev;
  assert.equal(rev,8);
  // Pause only notifications and HTTP delivery of a real answer. The user's
  // last consent is revoked at Postgres before the answer reaches Core.
  const delayed=Promise.withResolvers(),notified=Promise.withResolvers();
  const holdState=async r=>{await notified.promise;await r.continue().catch(()=>{});};
  const state='**/rest/v1/rpc/warmth_link_casebook_state';
  await a.p.route(state,holdState);
  hold(()=>delayed.promise);
  try{
    await a.tap('guide','scene');
    await a.button('generate').tap();
    await until(()=>answers.length===2,30000);
    await b.tap('withdraw');await b.rev(9);
    assert.equal((await a.state()).view.ai,false);
    delayed.resolve();
    await a.ready();await until(()=>modelCalls()>=before+7);
    assert.equal(await a.el('.answer').count(),0);
    assert(!(await a.el('#cases').textContent()).includes(answers[1].trim()));
  }finally{
    delayed.resolve();notified.resolve();hold(null);
    await a.p.unroute(state,holdState);
  }
  await a.tap('reload');await at(9);
  assert.equal(await a.button('guide','scene').count(),0);
  await b.tap('review','agree');await b.tap('confirm');await at(10);
  const cancel=Promise.withResolvers();
  block(()=>cancel.promise);
  try{
    await a.tap('guide','hint');await a.button('generate').tap();
    await until(()=>requests.length===3);
    await a.button('dismiss').tap();await a.ready();
    assert.equal(await a.el('dialog[open]').count(),0);
  }finally{cancel.resolve();block(null);}
  assert.equal(answers.length,2);
  assert.equal((await b.state()).game.rev,10);
  console.log('Friend chat, exact visible model payload, local GGUF, per-reader privacy, denial after revocation during inference and cancel passed.');
}));

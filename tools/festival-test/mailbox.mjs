// Extra Festival path with local-only accounts. Optional inference goes
// through our normal Deno route to an isolated local GGUF provider.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {receipt} from './meter.mjs';
import {withLocalEdge} from '../casebook-test/loopback.mjs';
const mode=process.env.RILL_TEST;
const until=async(fn,limit=16000)=>{
  const stop=Date.now()+limit;
  do{
    if(await fn())return;
    await new Promise(r=>setTimeout(r,85));
  }while(Date.now()<stop);
  throw Error('No change before deadline');
};
async function tap(u,name,id){
  const key='rill-'+name;
  if(name==='change'){
    const item=u.q('#sheet [data-act="rill-change"][data-id="'+id+'"]');
    await item.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await u.tap(item);
    await u.wait('#sheet [data-act="rill-change"][data-id="'+id+'"][aria-pressed=true]');
    return;
  }
  return u.act(key,id);
}
const audio=(u,on)=>u.wait('.tide-tv [data-act="rill-audio"][aria-pressed="'+on+'"]');
const playback=async(u,selector,flag)=>u.wait(selector+' .tide-tv[data-mode="'+flag+'"]');
const pixels=async(u,selector)=>u.q(selector+' canvas').evaluate(c=>{
  const ctx=c.getContext('2d');
  return [...ctx.getImageData(280,174,240,82).data].reduce((t,p)=>t+p,0);
});
export async function sample(u){
  await tap(u,'sample');
  await playback(u,'#sheet','playing');
  assert.equal(await u.q('#sheet [data-act=rill-ai],#sheet [data-act=rill-cast]').count(),0);
  await audio(u,false);await tap(u,'motion');
  await u.wait('#sheet [data-act=rill-motion][aria-pressed=false]');
  const a=await pixels(u,'#sheet');
  assert(a>0);
  await tap(u,'audio');await audio(u,true);
  assert.equal(await pixels(u,'#sheet'),a);
  await tap(u,'change','sky.2');
  // The observer paints on a later frame after the new sky is selected.
  await u.q('#sheet canvas').scrollIntoViewIfNeeded();
  await until(async()=>await pixels(u,'#sheet')!==a);
  await tap(u,'change','move.2');await tap(u,'change','score.2');
  await u.field('rill-line').selectOption('2');await u.ready();
  await u.q('#sheet [data-slogan]').filter({hasText:'兩幕之間'}).waitFor();
  await u.wait('#sheet [data-act=rill-motion][aria-pressed=false]');
  await audio(u,true);
  await u.shot('rehearse');
  await u.act('close');
  assert(!u.calls.length);
  console.log('✓ Private sound, reduced motion, changing music and scene, local-only rehearsal');
}
async function assist(a,b,broadcast){
  assert.equal(process.env.LOCAL_GENERATION,'1');
  await withLocalEdge(async lab=>{
    const {answers,requests,hold,block}=lab;
    await until(async()=> (await a.local('ai/design')).route.mode==='official');
    const start=async()=>{
      await tap(a,'ai');await a.wait('#sheet [data-act=rill-direct]');
      await tap(a,'direct');
    };
    await tap(a,'ai');
    await a.wait('#sheet [data-act=rill-direct]');
    assert.equal(requests.length,0);
    await tap(a,'return');assert.equal(requests.length,0);
    await receipt(a,b,0,'before the first model request');
    if(mode==='fault'){
      block(async()=>{});
      await start();
      await a.wait('#sheet [data-act=rill-check]');
      await a.wait('#warning:not([hidden])');
      assert.equal(answers.length,0);
      assert.equal(await b.q('[data-act=rill-play]').count(),1);
      assert.doesNotMatch(await a.q('#sheet [data-credit]').textContent(),/AI 協作/);
      console.log('Transport failure, provider attempts:',requests.length);
      assert.equal(requests.length,1);
      await receipt(a,b,0,'failed delivery');
      return;
    }
    if(mode==='withdraw'){
      await a.field('rill-line').selectOption('14');await a.ready();
      await a.q('#sheet [data-credit]').filter({hasText:'星灣'}).waitFor();
    }
    const delayed=Promise.withResolvers();
    hold(()=>delayed.promise);
    try{
      await start();await until(()=>requests.length===1);
      if(mode==='withdraw'){
        await tap(b,'request',3);
        await b.wait('[data-act=rill-request][data-id="3"][aria-pressed=false]');
        await a.q('#requests').filter({hasText:'這句台詞沒有點播'}).waitFor();
      }else if(mode==='stale'){
        const seat={p_show:broadcast.id,p_tab:randomUUID()};
        const info=await a.auth.rpc('festival_state',seat);
        assert(info.enrolled&&info.rev===broadcast.revision);
        const next=await a.auth.rpc('festival_act',{...seat,p_rev:info.rev,p_op:'music',p_value:'signal',p_nonce:randomUUID()});
        assert.equal(next.revision,info.rev+1);
        await a.auth.rpc('festival_state',{...seat,p_leave:true});
        await a.q('#sheet[open]').waitFor({state:'detached'});
        assert.equal(await b.q('[data-act=rill-play]').count(),1);
      }else{
        await tap(a,'return');await a.wait('#sheet [data-act=rill-check]');
      }
      await until(()=>answers.length===1,65000);
    }finally{delayed.resolve();hold(null);}
    if(mode==='withdraw'){
      await a.wait('#sheet [data-act=rill-check]');
      await a.wait('#warning:not([hidden])');
      assert.match(await a.q('#warning').innerText(),/點播/);
      assert.equal(await a.field('rill-line').inputValue(),'14');
      // Check the option itself. Actionability checks can retarget to its
      // owner select, which must stay usable for a different line.
      const prior=await a.field('rill-line').locator('option[value="14"]').evaluate(n=>[
        n.disabled,n.matches(':disabled'),n.selected,n.parentElement.disabled
      ]);
      assert.deepEqual(prior,[true,true,true,false]);
      await tap(a,'check');
      assert.equal(await a.q('#sheet [data-act=rill-cast]').count(),0);
      assert.equal(await b.q('[data-act=rill-play]').count(),1);
      assert.equal(requests.length,1);
      await receipt(a,b,1,'withdrawn request');
      await a.act('close');await tap(b,'request',3);
      await a.q('#requests').filter({hasText:'可以看看星星'}).waitFor();
      await tap(a,'open');
      console.log('✓ Withdrawing a request while the model works blocks both the late suggestion and the old selection.');
      return;
    }
    if(mode==='stale'){
      await receipt(a,b,1,'discarded obsolete suggestion');
      assert.equal(requests.length,1);
      assert.equal(await a.q('#sheet[open]').count(),0);
      assert.equal(await b.q('[data-act=rill-play]').count(),1);
      await tap(a,'open');
      await a.wait('#sheet [data-act=rill-check]');
      assert.doesNotMatch(await a.q('#sheet [data-credit]').textContent(),/AI 協作/);
      console.log('✓ A cue from another tab cancels in-flight AI. A late result cannot replace the current score.');
      return;
    }
    await a.wait('#sheet [data-act=rill-check]');
    assert.equal(answers.length,1);
    assert.equal(requests.length,1);
    assert.equal(await b.q('[data-act=rill-play]').count(),1);
    assert.doesNotMatch(await a.q('#sheet [data-credit]').textContent(),/AI 協作/);
    await receipt(a,b,1,'discarded generation');
    console.log('✓ No request before approval. Cancelling a delayed reply prevents changes to the draft or the show.');
    const now=Date.now();
    await start();
    await until(()=>answers.length===2,62000);
    console.log('local model',Date.now()-now,'ms',JSON.stringify(answers[1]).slice(0,135));
    await until(async()=>!!(await a.q('#sheet [data-act=rill-check]').count()));
    assert.equal(requests.length,2);
    const data=JSON.stringify(requests[1].messages);
    assert.doesNotMatch(data,/黃昏的海岸|站前的貓|燈塔|來賓|幕後人員|PRIVATE_/);
    for(const secret of [a.auth.me.id,b.auth.me.id])assert(!data.includes(secret));
    assert.match(data,/可以看看星星/);
    const notice=await a.q('#warning').textContent();
    assert.equal(notice,'');
    assert.match(await a.q('#sheet [data-credit]').textContent(),/AI 協作/);
    assert.equal(await b.q('[data-act=rill-play]').count(),1);
    const result=await receipt(a,b,2,'after one discarded and one accepted score');
    assert(result.bills>=1);
    await a.shot('ai');
    console.log('✓ Real provider chose a bounded score. No script text, user details or automatic delivery.');
  });
}
export async function live(a,b,interrupt){
  await tap(a,'open');await a.wait('#sheet [data-act=rill-check]');
  assert.equal(await b.q('[data-act=rill-open]').count(),0);
  await tap(a,'change','move.1');await tap(a,'change','sky.1');
  await tap(a,'check');await a.wait('#sheet [data-act=rill-cast]');
  await a.shot('approval');
  assert.equal(await b.q('.tide-tv').count(),0);
  const reply=await interrupt(a,'air',()=>tap(a,'cast'));
  assert.equal(reply.revision,3);
  await playback(b,'#main','playing');
  await audio(b,false);
  assert.match(await b.q('#main [data-credit]').textContent(),/晴潮.*翻身/);
  const pos=()=>b.q('#main progress').evaluate(p=>p.value);
  const start=await pos();
  await tap(b,'audio');await audio(b,true);
  await until(async()=>await pos()>start+.25);
  await b.shot('on-air');
  await interrupt(b,'air',()=>tap(b,'request',3));
  await b.wait('[data-act=rill-request][data-id="3"][aria-pressed=true]');
  await a.q('#requests').filter({hasText:'可以看看星星'}).waitFor();
  await tap(a,'open');
  if(['fault','stale','withdraw'].includes(mode)){
    await assist(a,b,reply);
    await tap(a,'check');await a.wait('#sheet [data-act=rill-cast]');await tap(a,'return');
  }
  if(mode==='model')await assist(a,b);
  else{
    await a.field('rill-line').selectOption('14');await a.ready();
    await a.wait('#sheet [data-act=rill-check]');
    await tap(a,'check');
    await tap(b,'request',3);
    await b.wait('[data-act=rill-request][data-id="3"][aria-pressed=false]');
    await tap(a,'cast');
    await a.wait('#warning:not([hidden])');
    assert.match(await a.q('#warning').innerText(),/點播/);
    await a.act('close');
    await tap(b,'request',3);
    await a.q('#requests').filter({hasText:'可以看看星星'}).waitFor();
    await tap(a,'open');
    await a.field('rill-line').selectOption('15');await a.ready();
  }
  await playback(b,'#main','done');
  await b.q('#main .tide-tv').scrollIntoViewIfNeeded();
  await tap(a,'check');await tap(a,'cast');
  await b.wait('#main [data-act=rill-play][data-id="1"]');
  if(mode==='model')assert.match(await b.q('#main [data-credit]').textContent(),/AI 協作/);
  await playback(b,'#main','playing');
  await tap(b,'play',0);assert.match(await b.q('#main [data-credit]').textContent(),/晴潮.*翻身/);
  await tap(b,'sync');
  await playback(b,'#main','playing');
  await tap(b,'audio');await audio(b,false);
  console.log('✓ Lost broadcast and request replies, actual second device, two clips and return to live');
}
export async function replay(b){
  await b.wait('#main [data-act=rill-play][data-id="1"]');
  await playback(b,'#main','done');
  assert.equal(await b.q('#main [data-act=rill-request]').count(),0);
  await tap(b,'play',0);await playback(b,'#main','playing');
  assert.match(await b.q('#main [data-slogan]').textContent(),/潮汐信箱/);
  await b.act('frame',1);
  assert.equal(await b.q('#main .tide-tv').count(),0);
  await b.act('frame',0);
  await playback(b,'#main','done');
  await b.shot('replayed');
  console.log('✓ Replay of sealed motion and aggregate requests, no old live controls');
}

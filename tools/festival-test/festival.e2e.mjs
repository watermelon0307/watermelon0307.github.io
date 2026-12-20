// Loopback only. Two real accounts, private storage, GoTrue, PostgREST,
// Realtime, publication and operator review. No mocks for app operations.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openPeer,running,account} from '../link-test/isolated.mjs';
import {api,ops,moderate} from '../link-test/market-review.mjs';
import {script} from './story.mjs';

const rill=process.env.RILL_TEST?await import('./mailbox.mjs'):null;
const directed=process.env.STAGE_TEST_DIRECTIONS==='1';
const all=[],shots=process.env.FESTIVAL_SHOTS;
async function open(name,width){
  const auth=await account(name);
  const p=await openPeer(auth,width);
  p.setDefaultTimeout(13500);
  const failures=[],calls=[];
  p.on('pageerror',e=>failures.push(e.name));
  p.on('request',r=>{
    const m=r.url().match(/\/rpc\/warmth_link_festival_(\w+)$/);
    if(m)calls.push(m[1]);
  });
  await p.evaluate(()=>WarmthOS.nav('Festival.html',{}));
  const f=p.frameLocator('iframe[src*="Festival.html"]').last();
  const q=sel=>f.locator(sel);
  const ready=()=>q('#festival[aria-busy="false"]').waitFor();
  const wait=selector=>q(selector).first().waitFor();
  const tap=async sel=>{
    await ready();
    await (typeof sel==='string'?q(sel).first():sel).tap();
    await ready();
  };
  const act=(a,id)=>tap('[data-act="'+a+'"]'+(id==null?'':'[data-id="'+id+'"]')+':visible');
  const submit=()=>tap('#sheet[open] button[type=submit]');
  const field=k=>q('#sheet [name="'+k+'"]');
  const local=(name,body)=>q('#main').evaluate((el,{name,body})=>{
    const w=el.ownerDocument.defaultView.WOS;
    return w.api('/api/'+name,body?{body}:undefined);
  },{name,body});
  const shot=async key=>{
    const sizes=await q('#festival').evaluate(el=>[el,...el.querySelectorAll('#scroll,#main,dialog[open],.book,.card,.stage,.poster,.slip,.votes')].map(n=>[n.id||n.className,n.scrollWidth,n.clientWidth]));
    if(key==='lobby')assert(await q('.poster').evaluate(el=>{
      const r=el.getBoundingClientRect(),button=el.querySelector('button').getBoundingClientRect();
      return r.bottom>=button.bottom&&r.left<=button.left&&r.right>=button.right;
    }),'clipped entry button');
    if(shots)await p.screenshot({path:join(shots,key+'-'+width+'.png'),scale:'css'});
    for(const [which,sw,cw] of sizes)assert(sw<=cw+2,which+' overflows at '+width+' '+key+' '+sw+'/'+cw);
  };
  const u={auth,p,q,ready,wait,act,tap,local,submit,field,shot,calls,failures};
  all.push(u);await wait('.poster');
  assert.equal(calls.length,0);
  await shot('lobby');return u;
}
async function interrupt(u,method,fn){
  const endpoint=api+'/rest/v1/rpc/warmth_link_festival_'+method;
  let first,key;
  async function lose(route){
    if(route.request().method()!=='POST')return route.continue();
    key=route.request().postDataJSON().p_nonce;
    assert(key);
    const response=await route.fetch({maxRedirects:0});
    first=await response.json();
    await route.abort('connectionreset');
  }
  await u.p.route(endpoint,lose);
  await fn();
  await u.p.unroute(endpoint,lose);
  assert.equal(first?.duplicate,false,first?.message);
  await u.wait('#uncertain [data-act=retry]');
  const confirmed=u.p.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST');
  await u.act('retry');
  const response=await confirmed;
  assert.equal(response.request().postDataJSON().p_nonce,key);
  assert.deepEqual(await response.json(),{...first,duplicate:true});return first;
}
async function upcoming(u){
  await u.act('program');await u.act('tab','planned');
  await u.wait('[data-act=show]');
}
const words=async(u,part)=>u.q('#words').filter({hasText:part}).waitFor();
const confirm=async(u,key,id)=>{await u.act(key,id);await u.submit();};
const title='島嶼來信';
const caption='一班只在日落停靠的電車，帶著一封沒有地址的信。';
try{
  const a=await open('幕後人員',432);
  if(rill)await rill.sample(a);
  const request={id:randomUUID(),title,rev:0,version:0,cast:[],script:script()};
  request.script.roles[0].part='PRIVATE_STAGE_195';
  request.script.scenes[0].id='PRIVATE_ID_347';
  if(directed)request.visual=[
    {id:'PRIVATE_ID_347',frame:'left',light:'warm',air:'rain',tone:'paper',sound:'breeze',
      art:{id:'PRIVATE_PHOTO',hash:'b'.repeat(64),mt:12},figures:[{role:'r1',figure:'cat'}]},
    {id:'s2',frame:'right',light:'cyan',air:'glow',tone:'ink',sound:'surf',art:null,figures:[{role:'r1',figure:'post'}]},
    {id:'s3',frame:'wide',light:'dusk',air:'leaves',tone:'glass',sound:'chimes',art:null,figures:[]}
  ];
  await a.local('core/stage',request);
  await a.act('local');await a.act('preview',request.id);
  await a.wait('dialog[open] .book');
  const draft=await a.q('.book').textContent();
  assert.match(draft,/站前的貓/);assert.doesNotMatch(draft,/PRIVATE_/);
  assert.equal(a.calls.length,0);
  const fill=async()=>{
    await a.field('credit').fill('星霜工房');
    await a.field('summary').fill(caption);
    await a.field('rights').selectOption('original');
    await a.field('confirm').check();
  };
  await fill();await a.shot('submit');
  const updated=await a.local('core/stage',{...request,rev:1,title:'新稿'});
  assert.equal(updated.rev,2);
  await a.submit();await a.wait('#warning');
  assert.match(await a.q('#warning').innerText(),/原稿/);
  assert.equal(a.calls.filter(n=>n==='publish').length,0);
  await a.act('close');await a.act('refresh');await a.act('preview',request.id);
  await fill();await a.field('title').fill(title);
  if(directed){
    assert.equal(await a.q('[data-act=proof]').count(),0);
    await a.act('directions');
    await a.wait('[data-act=proof]');
    assert.equal(await a.field('title').inputValue(),title);
    assert.equal(await a.field('summary').inputValue(),caption);
    assert.equal(await a.field('rights').inputValue(),'original');
    assert.equal(await a.field('confirm').isChecked(),false);
    await a.act('proof',0);
    await a.act('proofLine',1);
    await a.wait('.cue-stage .actor-art');
    await a.act('ambience','sample');
    await a.wait('.cue-sample [aria-pressed=true]');
    await a.shot('staging');
    await a.act('proof',0);
    assert.equal(await a.q('.cue-sample button').count(),0);
    await a.field('confirm').check();
  }
  const {id}=await interrupt(a,'publish',a.submit);
  await a.wait('[data-work="'+id+'"]');
  assert.equal(await a.q('[data-work]').count(),1);
  const pending=await ops('get',{p_id:id});
  assert.equal(pending.status,'pending');
  assert.equal(pending.kind,'stage');
  if(directed){
    const {cues,...base}=pending.content.script;
    assert.deepEqual(base,script());
    assert.deepEqual(cues.s1,{frame:'left',light:'warm',air:'rain',tone:'paper',sound:'breeze',figures:{r1:'cat'}});
    assert.equal(cues.s3.sound,'chimes');
  }else assert.deepEqual(pending.content.script,script());
  assert.doesNotMatch(JSON.stringify(pending),/PRIVATE_|castings/);
  await moderate(a.p,id,/站前的貓/);
  await a.act('refresh');await a.act('date',id);
  await a.field('confirm').check();
  const due=new Date(Date.now()+60*60*1000);
  await a.field('due').fill(new Date(+due-due.getTimezoneOffset()*60000).toISOString().slice(0,16));
  const show=await interrupt(a,'schedule',a.submit);
  await a.wait('[data-act=start]');
  const b=await open('來賓',390);
  await upcoming(b);await b.shot('schedule');
  await b.act('show',show.id);
  for(let i=0;i<2;i++){await b.act('calendar');await b.submit();await b.wait('#notice');}
  assert.match(await b.q('#notice').textContent(),/已經/);
  await confirm(a,'start');await words(a,'黃昏');
  await words(b,'黃昏');
  if(directed){
    await b.wait('.screen .shot-left.air-rain');
    assert.equal(await b.q('.actor-art').count(),0);
    await b.wait('#ambience [aria-pressed=false]');
    await b.act('ambience');await b.wait('#ambience [aria-pressed=true]');
    assert.doesNotMatch(await b.q('main').innerText(),/風鈴|落葉|站前的貓/);
  }
  if(rill)await rill.live(a,b,interrupt);
  await a.act('music','paper');
  await b.q('#sound').filter({hasText:'紙飛機'}).waitFor();
  await b.act('sound');
  assert.match(await b.q('#sound').textContent(),/關閉配樂/);
  await b.act('mark','flower');
  await a.q('.marks').filter({hasText:'1'}).waitFor();
  await b.act('history');await b.wait('dialog[open] .history');
  await a.act('cue');await words(b,'車站');
  await b.q('dialog[open] .history').filter({hasText:'車站'}).waitFor();
  await b.act('close');
  if(directed){
    await b.wait('.skin-paper .cue-stage .actor-art');
    await b.wait('#ambience [aria-pressed=true]');
  }
  await interrupt(b,'act',()=>b.act('vote',1));
  await b.wait('[data-act=vote][data-id="1"][aria-pressed=true]');
  await a.wait('[data-act=fork][data-id="0"][disabled]');
  await Promise.all([a.shot('host'),b.shot('vote')]);
  await b.act('vote',0);await b.wait('[data-act=vote][data-id="0"][aria-pressed=true]');
  await a.wait('[data-act=fork][data-id="1"][disabled]');
  await confirm(a,'fork',0);
  await words(b,'燈塔亮了');
  if(directed){
    await b.wait('.skin-ink .shot-right.air-glow');
    await b.wait('#ambience [aria-pressed=false]');
    await b.act('ambience');await b.wait('#ambience [aria-pressed=true]');
  }
  await confirm(a,'end');await b.wait('[data-act=save]');
  await words(b,'黃昏');
  if(rill)await rill.replay(b);
  if(directed){
    await b.wait('.screen .air-rain');await b.wait('#ambience [aria-pressed=false]');
    await b.act('frame',1);await b.wait('.skin-paper .actor-art');await b.act('frame',0);
    console.log('Opt-in, permissions, original visuals, silent start, ambience lifecycle and on-path replay verified.');
  }
  await b.act('history');assert.doesNotMatch(await b.q('.history').textContent(),/站前的貓/);
  await b.tap('dialog[open] [data-act=frame][data-id="1"]');await words(b,'車站');await b.shot('replay');
  await b.act('save');
  assert.match(await b.q('pre.book').textContent(),/燈塔亮了/);
  if(rill)assert.match(await b.q('pre.book').textContent(),/ANGEL Live · 漣漣/);
  assert.doesNotMatch(await b.q('pre.book').textContent(),/站前的貓|來賓|幕後人員|PRIVATE_/);
  await b.submit();await b.wait('#notice');
  const stored=(await b.local('core/files')).items.filter(f=>f.title.includes(title));
  assert.equal(stored.length,1);
  await b.act('report');await b.field('reason').selectOption('other');await b.submit();
  assert.equal((await ops('counts',{})).reported,1);
  await confirm(a,'withdraw',id);
  await b.act('refresh');await b.wait('.empty');
  assert.doesNotMatch(await b.q('#main').textContent(),/黃昏|站前的貓|燈塔|PRIVATE_/);
  assert.equal((await b.local('core/files')).items.filter(f=>f.title.includes(title)).length,1);
  for(const u of all){assert.deepEqual(u.failures,[]);assert.equal(u.auth.errors,0);}
  assert(b.auth.pulses>0);
  console.log('Two verified accounts, manual review, rejected stale source, dropped publish, schedule and ballot receipts, live cues, vote changes, private replay save and takedown via',b.auth.pulses,'Realtime pulses.');
}catch(e){
  for(const u of all){
    console.log('Festival',u.calls.slice(-15).join(','),await u.q('body').innerText({timeout:990}).then(t=>t.slice(-550)).catch(()=>false));
    await u.shot('error').catch(()=>{});
  }
  throw e;
}finally{await Promise.all(running.map(b=>b.close().catch(()=>{})));}

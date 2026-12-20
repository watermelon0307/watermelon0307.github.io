// Requires a disposable local Supabase (Auth, REST, Realtime and Postgres).
// No production messages, accounts, stubbed writes or synthetic collaboration RPCs.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {openPeer,running,account} from '../link-test/isolated.mjs';

import {randomUUID} from 'node:crypto';
import {script} from '../festival-test/story.mjs';

const directed=process.env.STAGE_TEST_DIRECTIONS==='1';
const ready=u=>u.el('#quill[aria-busy="false"]').waitFor({timeout:13500});
async function initLink(u,width,room){
  const p=await openPeer(u,width);
  u.requests=[];
  p.on('request',r=>{
    const op=r.url().match(/\/rpc\/warmth_link_(studio_\w+)$/)?.[1];
    if(op)u.requests.push(op);
  });
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  u.chat=p.frameLocator('iframe[src*="Link.html"]').first();
  // On touch WebKit the official announcement may open between touchstart and
  // touchend. Retry the navigation only if that dialog was actually dismissed.
  const row=u.chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
  await row.tap();
  try{await u.chat.locator('#lk-in').waitFor({timeout:5000})}
  catch(err){
    if(err.name!=='TimeoutError'||!await row.isVisible()||!await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw err;
    console.log('Reopening inbox row after the first-launch notice',width);
    await row.tap();
    await u.chat.locator('#lk-in').waitFor();
  }
  const f=p.frameLocator('iframe[src*="Quill.html"]').first();
  u.el=sel=>f.locator(sel);
  u.button=(a,k)=>u.el('[data-act="'+a+'"]'+(k==null?'':'[data-id="'+k+'"]')).first();
  u.tap=async(a,k)=>{
    await ready(u);
    await u.button(a,k).tap({timeout:8000});
    await ready(u);
  };
  u.submit=async(name)=>{
    await ready(u);
    await u.el('form[data-form='+name+'] button[type=submit]').tap();
    await ready(u);
  };
  u.tick=n=>u.el('.cover[data-tick="'+n+'"]').waitFor({timeout:20500});
  u.phase=ph=>u.el('.cover[data-phase="'+ph+'"]').waitFor({timeout:20500});
  u.select=async(n)=>{
    await ready(u);
    await u.el('#section').selectOption(String(n));
    await ready(u);
  };
  u.local=(route,body)=>p.evaluate(async([route,body])=>{
    const r=await fetch('/api/core/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
    if(!r.ok)throw Error('local '+route+' '+r.status);
    return r.json();
  },[route,body]);
}
async function shot(u,name){
  const layout=await u.el('#quill').evaluate(el=>[el,...el.querySelectorAll('#main,#scroll,dialog[open],.row,.card,.field,.chapter,.book,.spread,.words,.diff')]
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.id||n.className,n.scrollWidth,n.clientWidth]));
  assert.deepEqual(layout,[],name);
  if(process.env.QUILL_SHOTS)await u.p.screenshot({path:join(process.env.QUILL_SHOTS,(process.env.TABLE_WEBKIT?'wk-':'')+'live-'+name+'.png'),scale:'css'});
}
async function dropReply(u,name){
  let result;
  await u.p.route('**/rest/v1/rpc/warmth_link_studio_'+name,async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    result=await response.json();await route.abort('failed');
  },{times:1});
  return ()=>result;
}
const state=(u,id)=>u.rpc('studio_state',{p_id:id});
async function invite(a,b,doc,title,link=false){
  if(!link)await a.tap('local');
  await a.tap('preview',doc);
  const visible=await a.el('dialog').textContent();
  assert.doesNotMatch(visible,/PRIVATE|FORBIDDEN/);
  assert(visible.includes(title));
  if(link&&directed){
    assert.equal(await a.button('proof').count(),0);
    await a.tap('directions');
    await a.button('proof',0).waitFor({state:'attached'});
    await a.button('proof',0).evaluate(el=>{el.closest('details').open=true;});
    await a.tap('proof',0);
    await a.tap('proofLine',1);
    await a.el('.cue-sample .actor-art').waitFor();
    await a.tap('ambience','sample');
    await a.el('[data-act=ambience][aria-pressed=true]').waitFor();
    await shot(a,'proof');
    await a.tap('directions');
    assert.equal(await a.button('proof').count(),0);
    await a.tap('directions');
    await a.button('proof',0).waitFor({state:'attached'});
  }
  await a.tap('peers');
  if(!link)await a.tap('friend',b.me.id);
  const form=a.el('form[data-form=offer]');
  await form.waitFor({timeout:6000});
  const content=await a.el('dialog').textContent();
  assert.doesNotMatch(content,/PRIVATE|FORBIDDEN/);
  assert(content.includes(b.me.nickname));
  const old=a.requests.filter(x=>x==='studio_offer').length;
  await a.submit('offer');
  assert.equal(a.requests.filter(x=>x==='studio_offer').length,old);
  await form.locator('input[type=checkbox]').check();
  const reply=link&&await dropReply(a,'offer');
  if(link)await shot(a,'offer');
  await a.submit('offer');
  if(link){
    await a.el('#uncertain').waitFor();
    const saved=await a.p.evaluate(()=>sessionStorage.getItem('warmth.quill.receipt'));
    assert.deepEqual(Object.keys(JSON.parse(saved)).sort(),['at','me','nonce']);
    await a.tap('retry');
    assert(a.requests.includes('studio_lookup'));
  }
  await a.phase('offer');
  assert.equal(a.requests.filter(x=>x==='studio_offer').length,old+1);
  const inbox=(await b.rpc('studio_list',{p_filter:'inbox'})).items;
  assert.equal(inbox.length,1);assert.equal(inbox[0].title,'');
  const id=inbox[0].id;
  if(link)assert.equal(id,reply().id);
  const msg=(await state(b,id));
  assert(!msg.body&&!msg.digest&&!msg.title);
  if(link){
    const card=b.chat.locator('[data-a=studio-room][data-id="'+id+'"]');
    assert.doesNotMatch(await card.textContent(),new RegExp(title+'|PRIVATE|FORBIDDEN'));
    await card.tap();
  }else{
    await b.tap('desk');await b.tap('room',id);
  }
  await b.phase('offer');
  await b.tap('join');
  assert.equal((await state(a,id)).phase,'offer');
  await b.tap('confirm');await Promise.all([a.tick(2),b.tick(2)]);
  return id;
}
async function propose(u,key,text){
  await u.tap('edit',key);await u.el('dialog [name=after]').fill(text);
  await u.submit('proposal');await u.tap('propose');
}
async function save(u,title){
  await u.tap('save');
  await u.el('dialog [name=title]').fill(title);
  await u.submit('save');
  await u.el('dialog strong').waitFor();
  assert.equal((await u.el('dialog strong').textContent()).trim(),title);
  await u.tap('close');
  const existing=(await u.local('files')).items.find(d=>d.title===title);
  return u.local('files/'+existing.id);
}
async function stage(a,b,id,original){
  const draft=await state(b,id);
  assert.equal(draft.body.roles[0].part,'');
  assert.doesNotMatch(JSON.stringify(draft),/PRIVATE|FORBIDDEN/);
  await Promise.all([a.select(2),b.select(2)]);
  await shot(a,'draft');
  const reply=await dropReply(a,'propose');
  await propose(a,'line.0.0','赤色的海岸。');
  await b.tick(3);await a.el('#uncertain').waitFor();
  assert.equal(reply().tick,3);
  await a.tap('lookup');await a.tick(3);
  assert.equal(a.requests.filter(x=>x==='studio_propose').length,1);
  await propose(b,'line.0.0','星光照亮了海岸。');
  await Promise.all([a.tick(4),b.tick(4)]);
  await a.tap('tab','changes');
  await a.tap('accept');
  assert((await a.el('dialog').textContent()).includes('星光照亮了海岸。'));
  const lost=await dropReply(a,'act');
  await a.tap('confirm');await b.tick(5);await a.el('#uncertain').waitFor();
  assert.equal(lost().revision,2);await a.tap('retry');
  assert.equal(a.requests.filter(x=>x==='studio_act').length,1);
  await a.tick(5);await b.tap('tab','changes');
  const conflict=(await state(b,id)).changes;
  assert.equal(conflict.length,1);assert.equal(conflict[0].conflict,true);
  assert.equal(await b.button('accept').count(),0);
  await shot(b,'conflict');
  await a.tap('withdraw');await a.tap('confirm');await b.tick(6);
  await a.tap('tab','history');await a.el('[data-state=withdrawn]').waitFor();
  assert.equal(await a.el('[data-state=accepted]').count(),1);
  await a.tap('again');await a.tap('discard');
  await a.tap('tab','draft');await a.select(2);
  await b.tap('tab','draft');await b.select(2);
  await b.tap('edit','feeling.0.0');
  await b.el('dialog select').selectOption('relaxed');
  await b.submit('proposal');await b.tap('propose');await a.tick(7);
  await a.tap('edit','line.0.1');
  const line='微光沿著鐵軌走。';
  await a.el('dialog textarea').fill(line);
  const change=(await state(a,id)).changes[0];
  // The same writer approved a different change on another device while typing.
  await a.rpc('studio_act',{p_id:id,p_me:a.me.id,p_op:'accept',p_tick:7,p_edit:change.id,p_nonce:randomUUID(),p_confirm:true});
  await a.tick(8);await a.button('rebase').waitFor();
  assert.equal(await a.el('dialog textarea').inputValue(),line);
  await shot(a,'rebase');await a.tap('rebase');
  await a.submit('proposal');await a.tap('propose');await b.tick(9);
  await b.tap('tab','changes');await b.tap('accept');await b.tap('confirm');
  await Promise.all([a.tick(10),b.tick(10)]);
  if(directed){
    assert.equal(draft.body.cues.s1.figures.r1,'cat');
    assert.equal(draft.body.cues.s1.air,'rain');
    await a.tap('tab','draft');await a.select(2);
    let tick=10;
    for(const [path,value] of [['cue.0.air','snow'],['figure.0.0','post']]){
      await a.tap('edit',path);
      await a.el('dialog select').selectOption(value);
      await a.submit('proposal');await a.tap('propose');await b.tick(++tick);
      const pending=await state(b,id);
      assert.equal(pending.changes[0].path,path);
      assert.equal(pending.body.cues.s1.figures.r1,'cat');
      await b.tap('tab','changes');await b.tap('accept');await b.tap('confirm');
      tick++;await Promise.all([a.tick(tick),b.tick(tick)]);
    }
    assert.equal((await state(a,id)).body.cues.s1.air,'snow');
  }
  const copy=await save(b,'海岸重寫');
  assert.equal(copy.kind,'stage');
  const script=JSON.parse(copy.body);
  assert.equal(script.scenes[0].lines[0].text,'星光照亮了海岸。');
  assert.equal(script.scenes[0].lines[0].feeling,'relaxed');
  assert.equal(script.scenes[0].lines[1].text,line);
  assert.equal(script.roles[0].part,'');
  if(directed){
    const local=await b.local('stage/'+copy.id);
    assert.equal(local.visual[0].air,'snow');
    assert.equal(local.visual[0].sound,'surf');
    assert.deepEqual(local.visual[0].figures,[{role:'r1',figure:'post'}]);
    assert.equal(local.visual[0].art,null);
    assert.equal((await a.local('stage/'+original)).visual[0].air,'rain');
    console.log('Direction preview, opt-in, sound, two approvals and separate local staging verified.');
  }
  assert.equal((await a.local('stage/'+original)).script.roles[0].part,'PRIVATE_NOTE');
  await a.tap('end');await a.tap('confirm');
  await Promise.all([a.phase('closed'),b.phase('closed')]);
  assert.equal((await b.local('files/'+copy.id)).body,copy.body);
  assert.equal(await b.el('.words').count(),0);
  console.log('Invitation, access before joining, lost offer/proposal/decision replies, conflicting dialogue, rebase, save a playable copy and close verified.');
}
async function text(a,b,doc){
  const id=await invite(a,b,doc,'燈塔文稿');
  await a.select(1);await b.select(1);
  await propose(a,'text.1','來自遠方的訊號。');
  await b.tick(3);
  await b.tap('tab','changes');await b.tap('accept');await b.tap('confirm');
  await Promise.all([a.tick(4),b.tick(4)]);
  const copy=await save(a,'燈塔定稿');
  assert.equal(copy.body,'有人來敲門。\n來自遠方的訊號。\n海風在回信。');
  assert.equal((await a.local('files/'+doc)).body,'有人來敲門。\n\n海風在回信。');
  await a.p.evaluate(()=>window.disconnectFriends());
  await a.tap('desk');await a.tap('room',id);await a.tick(4);
  await a.select(1);await a.tap('edit','text.2');
  await a.el('dialog textarea').fill('UNSENT_PRIVATE');
  await b.rpc('block',{p_user:a.me.id});
  for(const u of [a,b]){
    await u.el('.cover').waitFor({state:'hidden',timeout:21000});
    assert.equal(await u.el('.words,dialog[open],textarea').count(),0);
    await u.rpc('studio_history',{p_id:id},/LINK_STUDIO_ACCESS/);
  }
  console.log('Text, server reconnect, exact blank lines, non-overwriting save, block clears both projections and unsent edits.');
}
let current=[];
try{
  const [a,b]=current=await Promise.all([account('橙花'),account('百里香')]);
  await a.rpc('request',{p_code:b.me.code});
  await b.rpc('respond',{p_id:(await b.rpc('requests')).incoming[0].id,p_accept:true});
  const {room}=await a.rpc('direct',{p_friend:b.me.id});
  await Promise.all([initLink(a,390,room),initLink(b,1024,room)]);
  const source=script(),id=randomUUID(),file=randomUUID();
  source.roles[0].part='PRIVATE_NOTE';
  source.roles[0].id='FORBIDDEN';
  for(const scene of source.scenes)for(const line of scene.lines)if(line.role)line.role='FORBIDDEN';
  const visual=[{id:'s1',light:'warm',air:'rain',frame:'left',tone:'ink',sound:'surf',art:null,figures:[{role:'FORBIDDEN',figure:'cat'}]}];
  await a.local('stage',{id,title:'海岸原稿',script:source,cast:[],rev:0,version:0,...(directed?{visual}:{})});
  await a.local('files',{op:'create',kind:'text',text:'有人來敲門。\n\n海風在回信。',id:file,title:'燈塔文稿'});
  await a.chat.locator('#lk-in').fill('PRIVATE_UNSENT');
  await a.chat.locator('[data-p=plus]').tap();
  await a.chat.locator('[data-a=studio-hub]').tap();
  await ready(a);
  assert(!a.requests.includes('studio_offer'));
  await stage(a,b,await invite(a,b,id,'海岸原稿',true),id);
  await text(a,b,file);
  assert.equal(a.errors+b.errors,0);
  assert.ok(a.pulses>0&&b.pulses>0&&a.joins>0&&b.joins>0);
  console.log('Realtime messages',a.pulses,b.pulses);
}catch(err){
  for(const u of current){
    if(!u.p||u.p.isClosed())continue;
    const report=await u.p.evaluate(()=>[...document.querySelectorAll('.wos-win.top iframe')].map(f=>{
      const d=f.contentDocument;
      return {page:f.closest('.wos-win').dataset.page,msg:d?.querySelector('#notice:not([hidden]),#warning:not([hidden])')?.textContent,
        form:d?.querySelector('form')?.dataset.form,
        tick:d?.querySelector('.cover')?.dataset.tick,phase:d?.querySelector('.cover')?.dataset.phase};
    })).catch(()=>[]);
    console.error('Current frame',report,'last calls',u.requests?.slice(-6));
  }
  throw err;
}finally{for(const browser of running)await browser.close();}

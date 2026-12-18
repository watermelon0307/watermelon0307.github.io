// For the isolated, real GoTrue + PostgREST + Realtime test stack only.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {layout} from './screens.mjs';
import {openPeer,account,running,sleep} from '../link-test/isolated.mjs';

const dir=process.env.CASE_SHOTS,prefix=process.env.TABLE_WEBKIT?'wk-':'c-';
export async function until(predicate,timeout=19000) {
  const stop=Date.now()+timeout;
  while(Date.now()<stop){
    if(await predicate())return;
    await sleep(80);
  }
  throw Error('state did not converge');
}
async function enter(u,width,room){
  const p=await openPeer(u,width);
  u.calls=[];
  p.on('request',r=>{
    const op=r.url().match(/\/rpc\/warmth_link_casebook_(\w+)$/)?.[1];
    if(op&&r.method()==='POST')u.calls.push([op,r.postDataJSON()]);
  });
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  const chat=u.chat=p.frameLocator('iframe[src*="Link.html"]').last();
  const row=chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
  await row.tap();
  const input=chat.locator('#lk-in');
  try{await input.waitFor({timeout:4900});}
  catch(e){
    if(e.name!=='TimeoutError'||!await row.isVisible()||!await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
    await row.tap();await input.waitFor();
  }
  await input.fill('PRIVATE_UNSENT');
  const frame=u.frame=p.frameLocator('iframe[src*="Casebook.html"]').last();
  u.el=selector=>frame.locator(selector);
  u.ready=()=>u.el('#cases[aria-busy=false]').waitFor({timeout:14800});
  u.button=(a,key)=>u.el('[data-act="'+a+'"]'+(key==null?'':'[data-value="'+key+'"]')).first();
  u.tap=async(a,key)=>{
    await u.ready();await u.button(a,key).tap({timeout:8500});await u.ready();
  };
  u.submit=async name=>{
    await u.ready();
    await u.el('form[data-form='+name+'] button[type=submit]').tap({timeout:8500});
    await u.ready();
  };
  u.rev=n=>u.el('[data-rev="'+n+'"]').waitFor({timeout:21300});
  u.api=(path,body)=>p.evaluate(async({path,body})=>{
    const r=await fetch('/api/core/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
    if(!r.ok)throw Error('local '+path+' '+r.status);
    return r.json();
  },{path,body});
}
export async function shot(u,key){
  const overflow=await u.el('#cases').evaluate(el=>[el,...el.querySelectorAll(
    '#pages,#scroll,#top,.row,.stack,.case-card,.clue,.record,.caption,button,.map,nav,.terminal,dialog[open]')]
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.className||n.id||n.tagName,n.scrollWidth,n.clientWidth]));
  assert.deepEqual(overflow,[],key);
  if(dir)await u.p.screenshot({path:join(dir,prefix+key+'.png'),scale:'css'});
}
export async function pair({group=false,story=0},run){
  let users=[];
  try{
    const [a,b]=users=await Promise.all([account('銀鈴'),account('岬光')]);
    await a.rpc('request',{p_code:b.me.code});
    await b.rpc('respond',{p_id:(await b.rpc('requests')).incoming[0].id,p_accept:true});
    const {room}=group?await a.rpc('group_create',{p_name:'藏青研究社',p_ids:[b.me.id]}):await a.rpc('direct',{p_friend:b.me.id});
    await Promise.all([enter(a,390,room),enter(b,1024,room)]);
    const more=a.chat.locator('#lkroot [data-p=plus]');
    await more.tap();
    try{await a.chat.locator('#lk-panel:not([hidden])').waitFor({timeout:4100});}
    catch(e){
      if(e.name!=='TimeoutError'||await more.getAttribute('aria-expanded')!=='false'||
         !await a.p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
      await more.tap();
    }
    assert.equal(await a.chat.locator('#lk-in').inputValue(),'PRIVATE_UNSENT');
    await a.chat.locator('[data-a=case-hub]').tap();await a.ready();
    await a.button('story',story).waitFor();await shot(a,'entry');await layout(a,'home');
    await a.tap('story',story);await a.tap('peers');
    assert.equal(a.calls.length,0);await a.tap('connect');
    const preview=await a.el('#sheet').textContent();
    assert(preview.includes(group?'藏青研究社':'岬光'),preview.slice(0,60));
    assert(!preview.includes('PRIVATE_UNSENT'));
    assert(a.calls.every(([k])=>k==='peers'));
    await shot(a,'offer');
    await a.tap('send');await a.rev(1);
    const games=await b.rpc('casebook_list');
    assert.equal(games.items.length,1);
    const id=games.items[0].id;
    for(const u of users)u.state=()=>u.rpc('casebook_state',{p_game:id});
    await b.chat.locator('[data-a=case-room][data-id="'+id+'"]').tap({timeout:22100});
    await b.button('connect').waitFor();
    assert.equal(b.calls.length,0);
    await b.tap('connect');await b.rev(1);assert.equal((await b.state()).view,undefined);
    assert(b.calls.every(([k])=>k==='state'));
    await shot(b,'invite');
    await b.tap('review','join');await b.tap('confirm');await a.rev(2);
    await a.tap('review','start');await a.tap('confirm');await b.rev(3);await a.rev(3);
    await shot(a,'dealt');await layout(a,'evidence');
    await run(a,b,id);
    assert.equal(a.errors+b.errors,0);
    assert(a.pulses>0&&b.pulses>0&&a.joins>0&&b.joins>0);
    console.log('Live updates',a.pulses,b.pulses);
  }catch(e){
    for(const [i,u] of users.entries()){
      if(!u.p||u.p.isClosed())continue;
      const last=await u.p.evaluate(()=>[...document.querySelectorAll('iframe[src*="Casebook.html"]')].map(f=>{
        const d=f.contentDocument,read=q=>d?.querySelector(q)?.innerText?.slice(0,63);
        return [d?.querySelector('[data-phase]')?.dataset.rev,read('#warning'),read('#heading'),read('#notice'),read('#pages')];
      })).catch(()=>[]);
      console.log('State',i,JSON.stringify(last).slice(-160),u.calls?.slice(-4).map(x=>x[0]).join('/'));
      if(dir)await u.p.screenshot({path:join(dir,prefix+'error'+i+'.png'),scale:'css'}).catch(()=>{});
    }
    throw e;
  }finally{await Promise.allSettled(running.map(b=>b.close()));}
}

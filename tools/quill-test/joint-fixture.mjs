// Two disposable accounts on isolated loopback services. Real local files,
// RPCs, simultaneous edits, human approval, lost acknowledgement and relink.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {join} from 'node:path';
import {openPeer,running,account} from '../link-test/isolated.mjs';
import {inputs} from './reel-fixture.mjs';

const fixtures=inputs(),peers=[];
const file=kind=>({name:'PRIVATE_SOURCE.'+(kind==='video'?'webm':'wav'),
  mimeType:kind==='video'?'video/webm':'audio/wav',buffer:Buffer.from(fixtures[kind],'base64')});
const hash=k=>createHash('sha256').update(file(k).buffer).digest('hex');
const view=(u,id,tick)=>u.rpc('studio_cut_view',{p_id:id,p_tick:tick,p_me:u.me.id});
async function screen(u,key){
  const issues=await u.get('#quill').evaluate(el=>[el,...el.querySelectorAll('#sheet,#joint,.row,.spread,.joint-compare,.diff,form')]
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.clientWidth,n.scrollWidth]));
  assert.deepEqual(issues,[]);
  if(process.env.QUILL_SHOTS)await u.p.screenshot({path:join(process.env.QUILL_SHOTS,key+'.png')});
}
async function open(u,id,width,media){
  const p=await openPeer(u,width);
  const f=p.frameLocator('iframe[src*="Quill.html"]').first(),q=selector=>f.locator(selector);
  const quiet=async()=>{
    await q('#quill[aria-busy=false]').waitFor({state:'attached'});
    if(await q('#warning:visible').count())throw Error(await q('#warning').innerText());
    if(await q('#reel-error:visible').count())throw Error(await q('#reel-error').innerText());
  };
  const key=(op,k)=>q('[data-reel="'+op+'"]'+(k==null?'':'[data-value="'+k+'"]')).first();
  const act=(op,k)=>q('[data-act="'+op+'"]'+(k==null?'':'[data-id="'+k+'"]')).first();
  const form=op=>q('form[data-cut="'+op+'"]');
  const ready=async()=>{
    if(await q('#reel-controls').count())await q('#reel-controls[aria-busy=false]').waitFor();
    await quiet();
  };
  const tap=async(op,k)=>{await ready();await key(op,k).tap({timeout:8500});await ready();};
  const submit=async(op,fields={})=>{
    for(const [name,value] of Object.entries(fields)){
      const el=form(op).locator('[name='+name+']');
      if(await el.evaluate(x=>x.tagName)==='SELECT')await el.selectOption({value});
      else await el.fill(value);
    }
    await form(op).locator('[type=submit]').tap();await ready();
  };
  const upload=async(op,k,kind)=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),key(op,k).tap()]);
    await chooser.setFiles(file(kind));await ready();
  };
  const confirm=async op=>{
    await tap(op);await form('confirm').locator('[name=yes]').check();
    await submit('confirm');
  };
  const enter=async()=>{
    await quiet();if(!await q('#joint').count())await act('joint').tap();
    await q('#joint [data-head] bdi').waitFor();await quiet();
  };
  Object.assign(u,{p,get:q,quiet,key,act,form,ready,tap,submit,upload,confirm,enter,
    wait:n=>q('[data-tick="'+n+'"]').waitFor(),calls:[],posts:[],leaks:[]});
  p.on('request',req=>{
    const name=req.url().match(/rpc\/warmth_link_studio_(\w+)$/)?.[1];
    if(name)u.calls.push(name);
    const raw=req.postDataBuffer();
    if(raw&&(/PRIVATE_SOURCE/.test(raw.toString('utf8'))||['audio','video'].some(k=>
      raw.includes(file(k).buffer.subarray(0,100))||raw.includes(fixtures[k].slice(0,140)))))u.leaks.push('file');
    if(name==='cut')u.posts.push(req.postDataJSON());
  });
  p.on('pageerror',e=>console.log('JS',e.message.slice(0,150)));
  await p.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  await q('.hero').waitFor();await quiet();
  await p.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  if(media){
    await act('reel').tap();await form('create').waitFor();
    await submit('create',{title:'月台錄影',palette:'sea'});
    await upload('pick','video','video');
    await submit('clip',{from:'0.3',to:'2.8',caption:'三色窗'});
    await tap('tab','music');await upload('pick','music','audio');
    await submit('music',{start:'0.5',offset:'0.3',volume:'70'});
    await tap('back');await tap('back');
    await q('.hero').waitFor();
  }
  await act('desk').tap();await act('room',id).tap();
  await u.wait(2);await quiet();
  assert.equal(u.calls.filter(x=>x.startsWith('cut')).length,0);
}
const watch=(u,op,k)=>u.get('[data-audition="'+op+'"]'+(k==null?'':'[data-value="'+k+'"]')).first();
async function preview(u,local,shoot){
  await u.tap('watch');
  const slot=u.get('[data-screening]');
  if(local){
    await watch(u,'list').tap();
    await watch(u,'use').tap();
  }else{
    const upload=async(kind,buffer=file(kind))=>{
      const [chooser]=await Promise.all([u.p.waitForEvent('filechooser'),watch(u,'pick',hash(kind)).tap()]);
      await chooser.setFiles(buffer);
    };
    await upload('video',file('audio'));
    await slot.locator('[data-trouble]:visible').waitFor();
    assert.match(await slot.locator('[data-trouble]').innerText(),/指紋/);
    assert.equal(await slot.locator('[data-audition=pick]').count(),2);
    for(const k of ['video','audio']){
      await upload(k);
      await watch(u,'pick',hash(k)).waitFor({state:'detached'});
    }
  }
  await watch(u,'play').waitFor();
  assert.equal(await slot.locator('[data-work]:visible').count(),0);
  await watch(u,'play').tap();
  await slot.locator('[data-work]:visible').waitFor();
  await slot.locator('[data-work]').filter({hasText:'播放中'}).waitFor();
  if(shoot)await screen(u,'audition');
  await slot.locator('[data-work]').waitFor({state:'hidden',timeout:16000});
  assert.equal(await slot.locator('[data-trouble]:visible').count(),0);
  const ratio=await slot.locator('canvas').evaluate(c=>[c.width,c.height]);
  assert.deepEqual(ratio,[1280,720]);
  await watch(u,'close').tap();
  assert.equal(await slot.locator('canvas').count(),0);
}
export {hash,view,screen,watch,preview};
export async function withJoint(check){
try{
  const [a,b]=await Promise.all(['山岳社','河畔'].map(account));peers.push(a,b);
  await a.rpc('request',{p_code:b.me.code});
  await b.rpc('respond',{p_id:(await b.rpc('requests')).incoming[0].id,p_accept:true});
  const body={format:'warmth.text/1',lines:['車站之間','','短篇草稿']};
  const {id}=await a.rpc('studio_offer',{p_me:a.me.id,p_friend:b.me.id,p_kind:'text',p_title:'車站短篇',
    p_body:body,p_confirm:true,p_nonce:randomUUID()});
  await b.rpc('studio_act',{p_id:id,p_me:b.me.id,p_nonce:randomUUID(),p_tick:1,p_op:'join',p_edit:null,p_confirm:true});
  await Promise.all([open(a,id,820,true),open(b,id,390,false)]);
  await a.enter();await a.confirm('grant');await b.wait(3);
  await b.enter();await screen(b,'request');
  assert.equal(await a.key('source').count(),0);
  await b.confirm('grant');await a.wait(4);
  for(const u of peers)await u.key('source').waitFor();
  console.log('PASS invitation + two private grants, no cut request before entry');
  await check({a,b,peers,id,body});
}catch(err){
  for(const u of peers)if(u.get)try{
    const state=await u.get('#quill').evaluate(el=>[el.querySelector('.cover')?.dataset.tick,
      el.querySelector('#notice')?.innerText,el.querySelector('dialog[open]')?.innerText.slice(-200),
      el.querySelector('#reel-error')?.innerText,el.querySelector('#main')?.innerText.slice(-132)]);
    console.log('Local test view',state,u.calls.slice(-6));
  }catch{}
  throw err;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
}

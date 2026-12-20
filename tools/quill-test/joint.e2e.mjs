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
  await a.tap('source');await a.tap('select',0);
  await a.tap('tab','title');await a.submit('title',{caption:'結束',to:'1.1'});
  await a.tap('choose','0');await a.tap('split');await a.submit('split',{at:'1'});
  await a.tap('undo');assert.equal(await a.get('[data-reel=choose]').count(),2);
  await a.tap('redo');assert.equal(await a.get('[data-reel=choose]').count(),3);
  await a.submit('clip',{caption:'月台第二幕',volume:'55',fade:'0.3'});
  await a.tap('tab','music');await a.submit('music',{volume:'20'});
  await screen(a,'music');await a.tap('proof');await screen(a,'proposal');
  await preview(a,true,false);
  assert.equal(a.posts.length,1);
  await a.confirm('submit');await b.wait(5);await b.tap('review');
  assert.equal(await b.get('[data-change=shot]').count(),3);
  assert.equal(await b.get('[data-change=music]').count(),1);
  const d=await view(b,id,5);
  assert.equal(d.mine,false);assert.equal(d.plan,null);
  assert.equal(d.proposal.clips[1].caption,'月台第二幕');
  assert.equal(d.proposal.clips[1].media.hash,hash('video'));
  assert.deepEqual(d.proposal.clips.map(c=>[c.from,c.to]),[[3,13],[13,28],[0,11]]);
  assert.equal(d.proposal.music.media.hash,hash('audio'));assert.equal(d.proposal.music.volume,20);
  await screen(b,'review');
  assert.equal(await b.key('save').count(),0);
  await preview(b,false,true);
  assert.equal(b.posts.length,1);
  console.log('PASS explicit local preview with matched personal assets or reselected files, rejected mismatch, no send');
  await b.confirm('approve');await a.wait(6);
  await b.confirm('save');await b.get('#joint [data-feedback]').filter({hasText:'個人專案'}).waitFor();
  assert.equal((await view(a,id,6)).version,1);
  console.log('PASS personal WebM + WAV, split, captions, volume, undo, compare and accept on second device');

  await a.tap('edit');await b.tap('edit');
  await b.submit('clip',{caption:'河畔的第一幕'});
  await a.submit('clip',{caption:'另一條路'});
  await b.get('[name=caption]').fill('還在打字');
  await a.tap('proof');await a.confirm('submit');
  await b.wait(7);await b.get('[data-next]').filter({hasText:'待審'}).waitFor();
  assert.equal(await b.get('[name=caption]').inputValue(),'還在打字');
  await b.submit('clip');await b.tap('return');
  await b.tap('review');await b.confirm('reject');
  await a.wait(8);await b.tap('resume');
  assert.equal(await b.get('[name=caption]').inputValue(),'還在打字');
  await b.tap('proof');await b.confirm('submit');await a.wait(9);
  await a.tap('review');await a.tap('approve');
  await b.tap('review');await b.confirm('withdraw');await a.wait(10);
  await a.key('edit').waitFor();
  assert.equal(await a.form('confirm').count(),0);
  assert.equal((await view(a,id,10)).version,1);
  console.log('PASS concurrent input and draft preserved, separate reject, stale approval dismissed after withdrawal');

  await a.tap('edit');await a.submit('clip',{caption:'末班車'});
  await a.tap('proof');await a.tap('submit');await a.get('[name=yes]').check();
  let ack;
  await a.p.route('**/rest/v1/rpc/warmth_link_studio_cut',async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    ack=await response.json();await route.abort('failed');
  },{times:1});
  await a.form('confirm').locator('[type=submit]').tap();await a.act('lookup').waitFor();
  assert.equal(ack.tick,11);
  assert.equal(await a.act('retry').count(),0);
  const cache=await a.get('#quill').evaluate(()=>JSON.parse(sessionStorage.getItem('warmth.quill.receipt')));
  assert.deepEqual(Object.keys(cache).sort(),['at','me','nonce']);
  await a.act('lookup').tap();await a.quiet();await a.wait(11);await a.enter();
  await b.wait(11);await b.tap('review');await b.confirm('approve');
  assert.equal(a.posts.filter(r=>r.p_op==='submit').length,3);
  assert.equal((await view(b,id,12)).version,2);
  await a.wait(12);
  await b.tap('plan');await b.tap('watch');
  await watch(b,'list').tap();
  assert.equal(await watch(b,'use').count(),0);
  await watch(b,'close').tap();
  await b.tap('return');
  await a.confirm('revoke');
  await b.wait(13);await b.get('#joint').waitFor({state:'detached'});
  assert.equal((await view(a,id,13)).token,null);
  const untouched=await b.rpc('studio_state',{p_id:id});
  assert.deepEqual(untouched.body,body);assert.equal(untouched.revision,1);
  assert.equal(untouched.samples.mode,'off');
  console.log('PASS missing reply, receipt-only recovery, no duplicate, revoke and original manuscript intact');

  for(const u of [b,a]){
    await u.act('home').tap();await u.act('reel').tap();
    await u.key('open').waitFor();await u.ready();
    assert.equal(await u.get('[data-reel=open]').count(),1);
    await u.tap('open');
    if(u===b){
      assert.equal(await u.get('[data-reel=match]').count(),2);
      await u.upload('match',hash('video'),'video');
      await u.upload('match',hash('audio'),'audio');
      assert.equal(await u.get('[data-reel=match]').count(),0);
      await u.tap('choose',1);assert.equal(await u.get('[name=caption]').inputValue(),'月台第二幕');
      await u.tap('tab','output');await u.tap('export','srt');
      await u.get('[download$=".srt"]').waitFor();
    }else{
      assert.equal(await u.get('[data-reel=choose]').count(),1);
      assert.equal(await u.get('[name=caption]').inputValue(),'三色窗');
    }
    assert.deepEqual(u.leaks,[]);assert.equal(u.errors,0);
  }
  console.log('PASS independent personal projects, verified media relink, subtitle export after revocation, no asset leakage');
  for(const u of peers){
    await u.tap('back');await u.tap('back');await u.act('desk').tap();await u.act('room',id).tap();
    await u.wait(13);await u.enter();
  }
  await b.confirm('grant');await a.wait(14);await a.confirm('grant');
  await b.wait(15);await b.tap('new');
  await b.submit('title',{caption:'風起來了',to:'60'});
  await b.tap('tab','settings');await b.submit('settings',{title:'風起來了',canvas:'tall',palette:'rose'});
  await b.tap('proof');await b.confirm('submit');
  await a.wait(16);await a.tap('review');await a.tap('watch');
  await watch(a,'play').tap();
  await a.get('[data-work]:visible').filter({hasText:'播放中'}).waitFor();
  const oldCanvas=await a.get('#joint canvas').elementHandle();
  await b.tap('review');await b.confirm('withdraw');
  await a.wait(17);await a.key('new').waitFor();
  assert.equal(await oldCanvas.evaluate(canvas=>canvas.isConnected),false);
  assert.equal(await a.get('#joint canvas').count(),0);
  assert.equal((await view(a,id,17)).proposal,null);
  await b.tap('new');await b.submit('title',{caption:'未送出的另一份',to:'2'});
  await b.tap('keep');await b.get('[name=yes]').check();await b.submit('confirm');
  await b.key('resume').waitFor();await b.tap('resume');
  await b.p.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await b.get('#joint').waitFor({state:'detached'});
  await b.p.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await b.p.evaluate(()=>WarmthOS.back());
  await b.wait(17);await b.enter();
  assert.equal(await b.key('resume').count(),0);
  assert.equal((await view(b,id,17)).proposal,null);
  await b.confirm('revoke');await a.wait(18);
  await a.get('#joint').waitFor({state:'detached'});
  for(const u of peers){assert.deepEqual(u.leaks,[]);assert.equal(u.errors,0);}
  console.log('PASS card-only project, playback stopped by remote withdrawal, private copy, suspend clears unsent draft');

  // A new grant starts from scratch. Converting a personal copy does not
  // authorize submitting additional track metadata on either device.
  await a.act('home').tap();await a.act('reel').tap();await a.key('open').waitFor();
  await a.tap('open');await a.tap('tab','layers');
  a.p.once('dialog',d=>d.accept());
  await a.get('.sound-bank summary').tap();await a.tap('layer-reuse');
  await a.submit('layer',{start:'0.2',from:'0.3',to:'1.5',volume:'32',fadeIn:'0.2',fadeOut:'0.1'});
  await a.tap('back');await a.tap('back');await a.act('desk').tap();await a.act('room',id).tap();
  await a.wait(18);await a.enter();await b.enter();
  await a.confirm('grant');await b.wait(19);
  assert.equal(await a.key('tracks').count(),0);
  await b.confirm('grant');await a.wait(20);
  await a.key('tracks').waitFor();
  await a.tap('source');
  assert.equal(await a.key('select').count(),0);
  assert.match(await a.get('#joint').innerText(),/需雙方先開啟多軌/);
  await a.tap('return');await a.tap('tracks');
  assert.equal(await a.form('confirm').locator('[name=yes]').isChecked(),false);
  await a.tap('return');
  assert.equal(a.posts.filter(x=>x.p_op==='tracks').length,0);
  await a.confirm('tracks');await b.wait(21);
  await a.tap('source');assert.equal(await a.key('select').count(),0);await a.tap('return');
  await b.confirm('tracks');await a.wait(22);
  await a.get('[data-track-consent]').filter({hasText:'多軌共剪已開啟'}).waitFor();
  await a.tap('source');await a.tap('select',0);await a.tap('tab','layers');
  assert.equal(await a.key('pick').count(),0);
  await a.get('.sound-bank summary').tap();await a.tap('layer-reuse');
  await a.submit('layer',{track:'2',start:'0.6',from:'0.7',to:'1.8',volume:'24',fadeOut:'0.4'});
  await a.tap('layer-split');await a.submit('layer-split',{at:'0.4'});
  await a.tap('undo');assert.equal(await a.get('[data-reel=layer-select]').count(),2);
  await a.tap('redo');assert.equal(await a.get('[data-reel=layer-select]').count(),3);
  await a.tap('layer-copy');await a.tap('layer-delete');
  await screen(a,'layers');await a.tap('proof');
  assert.equal(await a.get('[data-change=layer]').count(),3);
  await a.confirm('submit');await b.wait(23);
  await b.tap('review');await screen(b,'mix-diff');
  const change=b.get('[data-change=layer]').nth(2);
  assert.match(await change.innerText(),/音軌 3 · 24%/);
  assert.match(await change.innerText(),/淡出（秒） 0.4/);
  const pending=await view(a,id,23);
  assert.equal(pending.plan,null);
  assert.deepEqual(pending.proposal.layers.map(v=>[v.track,v.start,v.from,v.to,v.volume,v.fadeIn,v.fadeOut]),
    [[0,2,3,15,32,2,1],[2,6,7,11,24,0,0],[2,10,11,18,24,0,4]]);
  for(const part of pending.proposal.layers)assert.equal(part.media.hash,hash('audio'));
  await preview(b,true,false);await b.confirm('approve');await a.wait(24);
  await b.tap('edit');await b.tap('tab','layers');await b.tap('layer-select',1);
  await b.submit('layer',{volume:'39',fadeIn:'0.2'});
  await b.tap('proof');assert.equal(await b.get('[data-change=layer]').count(),1);
  await b.confirm('submit');await a.wait(25);
  await a.tap('review');assert.equal(await a.get('[data-change=layer]').count(),1);
  await a.confirm('approve');await b.wait(26);
  const accepted=await view(b,id,26);
  assert.equal(accepted.version,2);assert.equal(accepted.plan.layers[1].volume,39);
  assert.equal(accepted.until,pending.until);assert.equal(accepted.proposal,null);
  await b.confirm('save');await b.get('#joint [data-feedback]').filter({hasText:'個人專案'}).waitFor();
  await a.confirm('revoke');await b.wait(27);await b.get('#joint').waitFor({state:'detached'});
  assert.equal((await view(a,id,27)).token,null);
  for(const u of peers){
    await u.act('home').tap();await u.act('reel').tap();await u.key('open').waitFor();
    await u.tap('open');await u.tap('tab','layers');
    assert.equal(await u.get('[data-reel=layer-select]').count(),u===a?1:3);
    assert.equal(await u.get('[data-reel=match]').count(),u===a?0:2);
    assert.equal(u.posts.filter(o=>o.p_op==='tracks').length,1);
    assert.deepEqual(u.leaks,[]);assert.equal(u.errors,0);
  }
  console.log('PASS two track grants, scoped source picker, undo, split, exact review diff, linked local preview, revision and private copies');
}catch(err){
  for(const u of peers)if(u.get)try{
    const state=await u.get('#quill').evaluate(el=>[el.querySelector('.cover')?.dataset.tick,
      el.querySelector('#notice')?.innerText,el.querySelector('dialog[open]')?.innerText.slice(-200),
      el.querySelector('#reel-error')?.innerText,el.querySelector('#main')?.innerText.slice(-132)]);
    console.log('Local test view',state,u.calls.slice(-6));
  }catch{}
  throw err;
}finally{await Promise.allSettled(running.map(b=>b.close()));}

// Disposable loopback authentication, real two-party writes and real media
// APIs with Chromium's test audio/video sources. Never ask for physical devices.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {openPeer,running,account,sleep} from '../link-test/isolated.mjs';
import {script} from '../festival-test/story.mjs';

const peers=[],read=(u,id)=>u.rpc('studio_state',{p_id:id});
const screen=async(u,key)=>{
  assert.deepEqual(await u.get('#quill').evaluate(el=>[el,...el.querySelectorAll('#sheet,#booth,.row,.spread,.take-info')]
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.clientWidth,n.scrollWidth])),[]);
  if(process.env.FRIEND_SHOTS)await u.p.screenshot({path:join(process.env.FRIEND_SHOTS,key+'.png')});
};
async function open(u,id,width){
  const p=await openPeer(u,width);
  const f=p.frameLocator('iframe[src*="Quill.html"]').first();
  u.get=q=>f.locator(q);
  u.quiet=()=>u.get('#quill[aria-busy=false]').waitFor({state:'attached'});
  u.wait=n=>u.get('[data-tick="'+n+'"]').waitFor();
  u.act=(key,arg)=>u.get('[data-act="'+key+'"]'+(arg==null?'':'[data-id="'+arg+'"]')).first();
  u.key=(key,arg)=>u.get('[data-take="'+key+'"]'+(arg==null?'':'[data-id="'+arg+'"]')).first();
  u.tap=async(key,arg)=>{await u.quiet();await u.key(key,arg).tap({timeout:6000});await u.quiet();};
  u.enter=async()=>{
    await u.quiet();
    if(!await u.get('dialog[open]').count())await u.act('takes').tap();
    await u.get('#booth .take-info').first().waitFor();
    await u.quiet();
  };
  u.calls=[];
  u.posts=[];
  p.on('request',req=>{
    const name=req.url().match(/rpc\/warmth_link_studio_(\w+)$/)?.[1];
    if(!name)return;
    u.calls.push(name);
    if(name==='sample'){
      const data=req.postDataJSON();
      u.posts.push({action:data.p_op,size:data.p_bytes.length,body:data.p_body});
    }
  });
  await p.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  await u.get('.hero').waitFor();
  await p.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await u.quiet();
  const desk=u.act('desk'),entry=u.act('room',id);
  await desk.tap();
  // During first launch the notice handler can consume a navigation tap.
  // Only repeat the read-only navigation on a confirmed, untouched home.
  try{await entry.waitFor({timeout:5500});}
  catch(e){
    if(e.name!=='TimeoutError'||!await u.get('.hero').isVisible()||u.calls.length||
      !await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
    await desk.tap();
  }
  await entry.tap();
  await u.wait(2);
  await u.quiet();
}
function wave(){
  const frames=32000;
  const buf=Buffer.alloc(44+frames*2);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(16000,24);buf.writeUInt32LE(32000,28);
  buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(frames*2,40);
  for(let i=0;i<frames;i++)buf.writeInt16LE(Math.trunc(Math.cos(i*2*Math.PI*390/16000)*5200),44+i*2);
  return {name:'PRIVATE_SOURCE.wav',mimeType:'audio/wav',buffer:buf};
}
async function localPattern(u){
  // Generated calibration chart, never a recording. No input device.
  const folder=await mkdtemp(join(tmpdir(),'take-pattern-'));
  try{
    const path=join(folder,'PRIVATE_FRAME.webm');
    execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-f','lavfi',
      '-i','testsrc2=duration=1:size=96x160:rate=8','-threads','1','-pix_fmt','yuv420p',path]);
    const [chooser]=await Promise.all([
      u.p.waitForEvent('filechooser',{timeout:8500}),
      u.get('label.take-file:has([data-take-file=video])').tap()
    ]);
    await chooser.setFiles(path);
    const canvas=u.get('canvas[data-shape=tall]');
    await canvas.waitFor({timeout:12500});
    assert.deepEqual(await canvas.evaluate(el=>[el.width,el.height]),[90,160]);
    assert.match(await u.get('#booth').innerText(),/無聲短片/);
    await u.tap('play');await u.tap('discard');
    assert.equal(u.posts.filter(p=>p.action==='post').length,0);
    console.log('PASS portrait local video to 90 by 160 silent take, discarded without upload');
  }finally{await rm(folder,{recursive:true,force:true});}
}
async function cover(u){
  await u.tap('record','both');
  await u.get('progress[value]:not([value="0"])').waitFor({timeout:8800});
  await u.get('video').evaluate(el=>{window.coveredStream=el.srcObject;});
  await u.p.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await u.get('#booth').waitFor({state:'detached'});
  assert.equal(await u.get('#quill').evaluate(()=>window.coveredStream.getTracks().every(t=>t.readyState==='ended')),true);
  await u.p.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await u.p.evaluate(()=>WarmthOS.back());
  await u.wait(4);
  assert.equal(await u.get('video').count(),0);
  await u.enter();await u.tap('new');
  console.log('PASS switching apps stops both devices, private preview and local samples cleared on return');
}
try{
  const [a,b]=await Promise.all(['繪本社','晴川'].map(account));
  peers.push(a,b);
  await a.rpc('request',{p_code:b.me.code});
  await b.rpc('respond',{p_id:(await b.rpc('requests')).incoming[0].id,p_accept:true});
  const doc=script();
  const {id}=await a.rpc('studio_offer',{p_me:a.me.id,p_friend:b.me.id,p_kind:'stage',p_title:'北島散步',
    p_body:doc,p_confirm:true,p_nonce:randomUUID()});
  await b.rpc('studio_act',{p_id:id,p_me:b.me.id,p_nonce:randomUUID(),p_tick:1,p_op:'join',p_edit:null,p_confirm:true});
  await Promise.all([open(a,id,820),open(b,id,390)]);
  for(const u of peers)assert.equal(u.calls.filter(x=>x==='listen'||x==='sample').length,0);
  await a.enter();await a.tap('offer','video');
  await screen(a,'grant');
  await a.tap('grant','video');
  await b.wait(3);await a.wait(3);
  assert.equal(await a.key('new').count(),0);
  await b.enter();await b.tap('offer','video');await b.tap('grant','video');
  await a.wait(4);await b.wait(4);
  assert.equal((await read(a,id)).samples.mode,'video');
  console.log('PASS optional grant on both sides, no prefetch');
  await a.enter();await a.tap('new');
  await cover(a);
  // A change event dispatched by selectOption is synthetic. Exercise the real keyboard.
  await a.get('[data-take-field]').focus();
  await a.p.keyboard.press('ArrowDown');
  assert.equal(await a.get('[data-take-field]').inputValue(),'line.0.1');
  assert.equal(await a.get('#booth .quote').textContent(),doc.scenes[0].lines[1].text);
  await a.tap('record','both');
  await a.get('video').evaluate(el=>{window.onlyTestStream=el.srcObject;});
  await a.get('progress[value]:not([value="0"])').waitFor({timeout:10500});
  await a.get('video').evaluate(el=>{window.onlyTestStream=el.srcObject;});
  await sleep(1440);
  if(await a.key('finish').isVisible())await a.tap('finish');
  await a.key('play').waitFor({timeout:5000});
  assert.equal(await a.get('#booth').evaluate(()=>window.onlyTestStream.getTracks().every(t=>t.readyState==='ended')),true);
  assert.equal(a.posts.filter(p=>p.action==='post').length,0);
  assert.equal(await a.get('#booth .quote').textContent(),doc.scenes[0].lines[1].text);
  await a.tap('post');
  assert.match(await a.get('#warning').innerText(),/播放/);
  await a.tap('play');
  await sleep(267);
  await a.tap('post');
  assert.match(await a.get('#warning').innerText(),/分享/);
  await a.get('[data-rights]').check();
  await a.key('post').evaluate(el=>el.click());
  assert.equal(a.posts.filter(p=>p.action==='post').length,0);
  await screen(a,'recording');
  let reply;
  await a.p.route('**/rest/v1/rpc/warmth_link_studio_sample',async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    reply=await response.json();await route.abort('failed');
  },{times:1});
  await a.tap('post');
  await a.act('lookup').waitFor({timeout:8500});
  assert.equal(reply.tick,5);
  assert.equal(await a.act('retry').count(),0);
  const cache=await a.get('#quill').evaluate(()=>JSON.parse(sessionStorage.getItem('warmth.quill.receipt')));
  assert.deepEqual(Object.keys(cache).sort(),['at','me','nonce']);
  await a.act('lookup').tap();await a.quiet();
  assert(a.calls.includes('lookup'));assert.equal(a.posts.filter(p=>p.action==='post').length,1);
  console.log('PASS committed upload with response lost, only receipt went to session storage, no resubmission');
  await a.wait(5);await b.wait(5);
  const active=await read(b,id),take=active.samples.items[0];
  assert.equal(active.revision,1);
  assert.equal(take.sound,true);assert.equal(take.shape,'wide');
  assert.equal(take.path,'line.0.1');
  assert.equal(b.calls.includes('listen'),false);
  assert.deepEqual(active.body,doc);
  await b.enter();await b.tap('load',take.id);
  await b.key('play').waitFor();
  const pixels=async()=>b.get('canvas.take-media').evaluate(el=>el.toDataURL());
  const start=await pixels();
  await b.tap('play');await sleep(372);
  assert.notEqual(await pixels(),start);
  await b.get('input[type=range]').focus();
  await b.p.keyboard.press('Home');await b.p.keyboard.press('ArrowRight');
  await b.get('[data-mark] select').selectOption('framing');
  await screen(b,'listen');
  await b.tap('mark');await a.wait(6);
  assert.deepEqual((await read(a,id)).samples.items[0].marks,[{mine:false,frame:1,note:'framing'}]);
  console.log('PASS actual microphone and camera tracks stopped, two-stage preview, remote video, single-frame review');
  await a.enter();await a.tap('load');await a.tap('seek');
  assert.equal(await a.get('input[type=range]').inputValue(),'1');
  await a.tap('home');await a.tap('remove');await a.tap('erase');
  await b.wait(7);
  await b.enter();await b.tap('new');
  await localPattern(b);
  // Native file chooser events are trusted. Using a path keeps this true in Chromium.
  const folder=await mkdtemp(join(tmpdir(),'wave-'));
  try{
    const {buffer,name}=wave(),path=join(folder,name);
    await writeFile(path,buffer);
    await b.get('[data-take-file=audio]').setInputFiles(path);
    await b.key('play').waitFor({timeout:6500});
  }finally{await rm(folder,{recursive:true,force:true});}
  await b.key('play').waitFor();await b.tap('play');
  await b.get('[data-rights]').check();
  await screen(b,'wave');
  await b.tap('post');
  await a.wait(8);
  const out=await read(a,id);
  assert.doesNotMatch(JSON.stringify(out),/PRIVATE_SOURCE/);
  assert.equal(out.samples.items[0].frames,16);
  assert.equal(out.samples.items[0].shape,'audio');
  await a.enter();await a.tap('load');await a.tap('play');
  await b.enter();await b.tap('revoke');await b.tap('clear');
  await a.wait(9);
  await a.get('#booth').waitFor({state:'detached'});
  await a.rpc('studio_listen',{p_id:id,p_me:a.me.id,p_tick:9,p_clip:out.samples.items[0].id},/OPTIN/);
  const final=await read(a,id);
  assert.equal(final.samples.mode,'off');
  assert.deepEqual(final.samples.items,[]);
  assert.deepEqual(final.body,doc);
  for(const u of peers)assert.equal(u.errors,0);
  console.log('PASS file re-encoding, no original metadata, shared revoke stops player and preserves source');
} catch(err) {
  for(const u of peers)if(u.get){
    try{
      const report=await u.get('#quill').evaluate(el=>[el.querySelector('.cover')?.dataset.tick,el.querySelector('#notice')?.innerText,
        el.querySelector('dialog[open]')?.innerText.slice(-165)]);
      console.log('Local test view',JSON.stringify(report),u.calls?.slice(-5).join(','));
      await screen(u,'fail-'+peers.indexOf(u));
    }catch{}
  }
  throw err;
}finally{await Promise.allSettled(running.map(b=>b.close()));}

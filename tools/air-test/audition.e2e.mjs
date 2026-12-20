// Loopback Auth and Realtime. Trace the *real* scheduled Web Audio signal
// without substituting playback, the show clock, selection or HTTP receipts.
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';
import assert from 'node:assert/strict';

async function watch(u){
  await u.q('#air').evaluate(async()=>{
    const {ScorePlayer}=await import('./air/music.mjs');
    const events=window.audioTrace=[],players=new Set();
    const sync=ScorePlayer.prototype.sync;
    ScorePlayer.prototype.sync=function(cue,time){
      const before=this.out;
      sync.call(this,cue,time);
      players.add(this);
      if(!this.out||before===this.out)return;
      const output=this.out;
      const analyser=this.context.createAnalyser();
      output.connect(analyser);
      const signal=new Float32Array(analyser.fftSize);
      const row={track:cue.track,span:cue.lengthMs,offset:time-Date.parse(cue.cue),
        gain:output.gain.value,at:performance.now(),peak:0};
      events.push(row);
      const measure=()=>{
        if(this.out!==output){
          row.ended=performance.now();
          analyser.disconnect();return;
        }
        analyser.getFloatTimeDomainData(signal);
        row.peak=Math.max(row.peak,...signal);
        row.liveOutputs=[...players].filter(p=>p.out).length;
        setTimeout(measure,35);
      };
      measure();
    };
  });
}
const trace=u=>u.q('#air').evaluate(()=>window.audioTrace);
const seen=(u,query,text)=>u.q(query).filter({hasText:text}).first().waitFor({timeout:16000});
const playing=(u,id)=>u.q('[data-act="sample"][data-state="playing"][data-id="'+id+'"]').first().waitFor({timeout:5000});
const preview=async(u,id)=>{await u.tap('sample',id);await playing(u,id);};
const silent=u=>u.q('[data-act=sample][data-state]').first().waitFor({state:'detached',timeout:12000});
const level=(u,n)=>u.q('#level').evaluate((el,n)=>{
  el.value=String(n);
  el.dispatchEvent(new Event('input',{bubbles:true}));
},n);

async function run(){
  const h=await account('黎明'),g=await account('小雀');
  await friend(h,g);
  const {room}=await h.rpc('group_create',{p_name:'岸邊音樂',p_ids:[g.me.id]});
  const title='試聽室';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=()=>g.rpc('air_state',{p_show:id});
  await open(h,390);await open(g,process.env.TABLE_WEBKIT==='1'?390:320);
  for(const u of [h,g]){
    await u.q('.slot').filter({hasText:title}).tap();await watch(u);
  }
  await h.tap('open');await h.tap('yes');
  await g.b('queue').waitFor();
  await h.tap('pollNew');
  await h.q('input[name="song.pool"]').locator('..').tap();
  await preview(h,'rain');
  await inspect(h,'preview-picks');
  assert.equal(await h.q('.choices input:checked').count(),1);
  await preview(h,'garden');
  assert.equal(await h.q('.choices input:checked').count(),1);
  await h.q('input[name="song.rain"]').locator('..').tap();
  await h.submit();
  await seen(g,'#poll','投票中');
  assert.equal(await h.q('#level').count(),0);
  const posted=[];
  await g.ctx.route('**/rpc/warmth_link_air_*',async route=>{
    if(route.request().method()==='POST')posted.push(route.request().url().split('_air_').pop());
    await route.continue();
  });
  await g.tap('pollView');
  await g.q('input[value="rain"]').locator('..').tap();
  await preview(g,'pool');
  await inspect(g,'preview-ballot');
  assert.match(await g.b('sample','pool').getAttribute('aria-label'),/停止試聽 · 潮池倒影/);
  assert.equal(await g.q('input[value="rain"]').isChecked(),true);
  await silent(g);
  await g.p.waitForTimeout(130);
  const [first]=await trace(g);
  assert.equal(first.track,'pool');
  assert.equal(first.liveOutputs,1);
  assert(first.peak>0.001,JSON.stringify(first));
  assert(first.ended-first.at>=7600&&first.ended-first.at<9850,JSON.stringify(first));
  assert.equal(await g.q('#level').count(),0);
  assert.equal((await state()).poll.choice,undefined);
  assert(posted.every(k=>['state','pulse'].includes(k)),posted.join(','));
  console.log('One private 8s sample, draft intact, no voting or music mutations',first);
  await preview(g,'rain');
  await g.tap('sample','rain');await silent(g);
  await g.tap('close');

  await h.tap('tracks');
  await preview(h,'pool');
  await h.tap('append','rain');
  await silent(h);
  await h.q('#body [data-act=queue]').tap();await h.ready();
  await preview(h,'rain');await h.tap('advanceSong');
  await seen(g,'.mix strong','雨巷散步');
  await g.tap('tune');
  await level(g,21);
  await g.tap('tracks');
  const request=g.q('form[data-form=request]');
  await request.locator('select').selectOption('midnight');
  await request.locator('textarea').fill('先留在草稿');
  await preview(g,'');
  await inspect(g,'preview-request');
  await request.locator('select').selectOption('paper');await silent(g);
  assert.equal(await request.locator('textarea').inputValue(),'先留在草稿');
  assert.match(await g.b('sample').getAttribute('aria-label'),/紙飛機/);
  await preview(g,'');
  await h.tap('tracks');await h.tap('play','garden');
  await seen(g,'.mix strong','植物睡前');
  await g.p.waitForTimeout(2100);
  assert.equal((await trace(g)).at(-1).track,'paper');
  await g.tap('close');await g.p.waitForTimeout(450);
  const list=await trace(g);
  const last=list.at(-1),paper=list.at(-2);
  assert.equal(last.track,'garden');
  assert.equal(paper.track,'paper');
  assert.equal(last.liveOutputs,1);assert.equal(paper.liveOutputs,1);
  assert(Math.abs(last.gain-.21)<.001&&Math.abs(paper.gain-.21)<.001);
  assert.equal(await g.q('#level').inputValue(),'21');
  assert(last.offset>0&&last.offset<12000,JSON.stringify(last));
  assert(paper.peak>0.001&&last.peak>0.001,JSON.stringify({paper,last}));
  const current=await state();
  assert.deepEqual(current.mix.run.tracks,['garden']);
  assert.equal(current.feed.some(e=>e.kind==='song'),false);
  console.log('Local switch, two independent clocks, no overlap, rejoined current song',last);
  await level(g,0);
  await g.tap('pollView');await g.tap('sample','pool');
  await seen(g,'#feedback','音量為零');
  assert.equal((await trace(g)).length,list.length);
  await g.tap('close');await level(g,19);await g.tap('tune');
  await g.tap('pollView');await preview(g,'pool');
  await h.tap('pollView');await h.tap('pollClose');await h.tap('yes');
  await seen(g,'#poll','已收票');await silent(g);
  await g.p.waitForTimeout(200);
  assert((await trace(g)).at(-1).ended);
  assert.equal(await g.q('#level').count(),0);
  await g.tap('pollView');await preview(g,'rain');
  await h.tap('end');await h.tap('yes');
  await g.b('replay').waitFor();await silent(g);
  assert(peers.every(u=>!u.errors));
  console.log('Zero volume, remote ballot close and show end all honoured.');
}
try{await run();}
catch(e){
  for(const u of peers)console.log('View',await u.q?.('#air').innerText({timeout:1300}).then(x=>x.slice(-460)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}

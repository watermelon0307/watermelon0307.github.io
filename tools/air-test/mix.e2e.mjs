// Real local Auth + RPC + Realtime and the two browser clocks. No microphone,
// external catalogue, player service or paid audio provider.
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';
import assert from 'node:assert/strict';

async function inside(a,act){
  await a.ready();await a.q('#body [data-act="'+act+'"]').first().tap();await a.ready();
}
const has=(a,where,text,timeout=16000)=>a.q(where).filter({hasText:text}).first().waitFor({timeout});
const line=(a,name,timeout)=>has(a,'.mix strong',name,timeout);
const list=async(a,want)=>{
  await a.q('#body .score').nth(want.length-1).waitFor();
  assert.deepEqual((await a.q('#body .score strong').allTextContents()).map(x=>x.replace(/^\d+\s*/,'')),want);
};
async function run(){
  const h=await account('城南'),g=await account('松鼠'),c=await account('白坂');
  for(const u of [g,c])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'週末唱片行',p_ids:[g.me.id,c.me.id]});
  const title='晴雨之間';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=()=>g.rpc('air_state',{p_show:id});
  await open(h,390);await open(g,320);
  for(const u of peers)await u.q('.slot').filter({hasText:title}).tap();
  await h.tap('open');await h.tap('yes');
  for(const u of peers)await u.b('queue').waitFor();
  assert.equal((await state()).mix.v,1);
  const ids=[];
  await h.ctx.route('**/rpc/warmth_link_air_mix',async route=>{
    const body=route.request().postDataJSON();
    if(body.p_op==='append'&&body.p_body.track==='pool'){
      ids.push(body.p_nonce);
      if(ids.length===1){
        const response=await route.fetch();
        assert(response.ok());await route.abort();return;
      }
    }
    await route.continue();
  });
  await h.tap('tracks');
  assert.equal(await h.q('#body .score').count(),9);
  await inspect(h,'mix-library');
  await h.tap('append','pool');
  await h.b('retry').waitFor();
  await has(g,'.mix .next','潮池倒影');
  await h.tap('retry');
  assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
  assert.deepEqual((await state()).mix.queue,['pool']);
  await g.tap('tracks');
  assert.equal(await g.q('#body option').count(),9);
  await g.q('#body select').selectOption('rain');
  const message='留給雨天的歌。';
  await g.q('#body textarea').fill(message);
  await h.tap('tracks');
  for(const key of ['garden','kite'])await h.tap('append',key);
  await inside(h,'queue');
  await list(h,['潮池倒影','植物睡前','風箏越過山']);
  assert.equal(await g.q('#body textarea').inputValue(),message);
  await inspect(g,'mix-ask');
  await g.submit();
  await h.tap('songUp','1');await h.tap('songDrop','2');await h.tap('songDown','0');
  await list(h,['潮池倒影','植物睡前']);
  await h.tap('close');
  const ask=(await state()).feed.find(e=>e.kind==='song');
  assert.equal(ask.track,'rain');
  await h.tap('inspect',ask.seq);
  await h.tap('front');
  await h.tap('queue');
  await list(h,['雨巷散步','潮池倒影','植物睡前']);
  await inspect(h,'mix-order');
  await has(g,'.mix .next','雨巷散步');
  await g.tap('queue');
  await list(g,['雨巷散步','潮池倒影','植物睡前']);
  for(const key of ['advanceSong','play','stop','songDown','songUp','songDrop','append']){
    assert.equal(await g.b(key).count(),0);
  }
  await inspect(g,'mix-listener');
  await g.tap('close');
  await g.tap('inspect',ask.seq);await g.tap('erase');await g.tap('yes');
  assert.deepEqual((await state()).mix.queue,['rain','pool','garden']);
  await g.q('#feed .song').waitFor({state:'detached'});
  console.log('Order, prefilled listener input, removed request and lost acknowledgement passed.');
  await h.tap('advanceSong');
  for(const u of peers){
    await line(u,'雨巷散步');
    assert.equal(await u.q('#level').count(),0);
    await u.tap('tune');await u.q('#level').waitFor();
    await inspect(u,'mix-on-'+(u===h?'host':'guest'));
  }
  const cue=Date.parse((await state()).mix.run.cue);
  await h.tap('queue');
  await list(h,['潮池倒影','植物睡前']);
  await open(c,940);
  await c.q('.slot').filter({hasText:title}).tap();
  await line(c,'雨巷散步');
  assert.equal(await c.q('#level').count(),0);
  await inspect(c,'mix-desktop');
  const clock=u=>u.q('#elapsed').evaluate(el=>el.value);
  const times=await Promise.all(peers.map(clock));
  assert(Math.max(...times)-Math.min(...times)<=2,JSON.stringify(times));
  console.log('Late join stayed muted. Three progress clocks',times);
  await Promise.all(peers.map(u=>line(u,'潮池倒影',61000)));
  const elapsed=Date.now()-cue;
  assert(elapsed>=46700&&elapsed<56000,elapsed);
  await list(h,['植物睡前']);
  await has(h,'#body strong','潮池倒影');
  console.log('Real-time change of track',elapsed,await Promise.all(peers.map(clock)));
  await h.tap('close');
  await h.q('#position').filter({hasText:/0:0[2-9] /}).waitFor();
  await h.tap('stop');
  await line(g,'等待下一首');
  assert.deepEqual((await state()).mix.queue,['garden']);
  await h.tap('end');await h.tap('yes');
  await g.b('replay').waitFor();
  const plays=(await state()).feed.filter(e=>e.kind==='play');
  assert.equal(plays.length,1);
  assert.deepEqual(plays[0].played.tracks,['rain','pool']);
  await g.tap('replay');
  await g.tap('advance');
  await has(g,'#currentLine','雨巷散步');
  assert.doesNotMatch(await g.q('#currentLine').innerText(),/潮池倒影/);
  await g.tap('advance');await has(g,'#currentLine','潮池倒影');
  await g.tap('close');
  await g.tap('save');await g.submit();
  const archive=await g.p.evaluate(async title=>{
    const api=async path=>(await fetch('/api/core/files'+path)).json();
    const doc=(await api('')).items.find(f=>f.title.includes(title));
    return (await api('/'+doc.id)).body;
  },title);
  assert.match(archive,/雨巷散步[\s\S]*潮池倒影/);
  assert.doesNotMatch(archive,/留給雨天|風箏|植物|松鼠/);
  assert(peers.every(u=>!u.errors));
  console.log('Replay and private export include only aired music.');
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-480)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}

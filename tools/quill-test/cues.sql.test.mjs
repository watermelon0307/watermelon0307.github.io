// Disposable PostgreSQL with the real friendship, invite, moderation,
// voting and version policies. No publisher credential or model required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desk,uuid,script,offer,act,state,propose} from './db.mjs';
import {publish,catalog,approve,schedule,review} from '../festival-test/db.mjs';
import '../../yw-stage.js';
const D=globalThis.YWStage;
const migration=readFileSync(new URL('../../supabase/migrations/20270129_warmth_stage_cues.sql',import.meta.url),'utf8');
const plain=script();
const first={...D.visual('s1'),light:'warm',air:'rain',sound:'surf',figures:[{role:'r1',figure:'cat'}]};
const film=D.production(plain,[first,{...D.visual('s3'),sound:'breeze',air:'glow'}]);
await desk(async({a,b,c,pg,scalar})=>{
  const old=await offer(a,b);
  await act(b,old.id,1,'join');
  const before=await state(b,old.id);
  await pg.query(migration);
  await pg.query(migration);
  assert.deepEqual((await state(b,old.id)).body,before.body);
  await assert.rejects(propose(a,old.id,1,'cue.0.air','clear','snow'),/FIELD/);
  await propose(b,old.id,1,'set.0','coast','library');
  assert.equal((await state(a,old.id)).waiting,1);
  console.log('✓ migrating twice preserves old manuscripts, existing edits and the field allowlist');
  for(const change of [
    x=>delete x.cues.s3,x=>x.cues.s2=null,x=>x.cues.s3.art={id:'private_image'},
    x=>x.cues.s2.figures={},x=>x.cues.s9=x.cues.s2,x=>x.cues.s1.figures.r1='my_actor',
    x=>x.cues.s1.sound='clip.wav',x=>x.cues.s1.air=null,x=>x.cues.s1.figures.r2='none',
    x=>x.roles[0].part='private_note',x=>x.cues.s2.light={colour:'warm'}
  ]){
    const bad=structuredClone(film);
    change(bad);
    assert.throws(()=>D.splitProduction(bad));
    await assert.rejects(scalar('warmth_air_private.validate_script($1)',bad),/LINK_FESTIVAL_SCRIPT/);
  }
  const {id}=await offer(a,b,film);
  await act(b,id,1,'join');
  assert.deepEqual((await state(b,id)).body,film);
  await assert.rejects(propose(a,id,1,'cue.0.sound','surf','file.mp3'),/SCRIPT/);
  await assert.rejects(propose(b,id,1,'figure.1.2','none','post'),/FIELD/);
  await assert.rejects(propose(a,id,1,'cue.0.art','','post'),/FIELD/);
  await assert.rejects(propose(c,id,1,'cue.0.air','rain','snow'),/ACCESS/);
  await propose(a,id,1,'cue.0.sound','surf','chimes');
  await propose(b,id,1,'figure.0.0','cat','bell');
  const proposed=await state(a,id);
  const sound=proposed.changes.find(x=>x.path==='cue.0.sound').id;
  const cast=proposed.changes.find(x=>x.path==='figure.0.0').id;
  await assert.rejects(act(a,id,proposed.tick,'accept',sound),/ACCESS/);
  await act(b,id,proposed.tick,'accept',sound);
  await act(a,id,(await state(a,id)).tick,'accept',cast);
  const work=(await state(b,id)).body;
  assert.equal(work.cues.s1.sound,'chimes');
  assert.equal(work.cues.s1.figures.r1,'bell');
  assert.equal(D.splitProduction(work).visual[0].figures[0].figure,'bell');
  console.log('✓ validated sound and figure proposals, no self-approval or access by strangers');
  await publish(a,work);
  const [book]=(await catalog(a,true)).items;
  assert.equal((await catalog(b)).items.length,0);
  await approve(scalar,book);
  const show=await schedule(a,book);
  const [host,guest]=[uuid(),uuid()];
  const watch=(who,tab)=>who.call('festival_state',show.id,tab,0,false);
  const advance=(rev,op,pick=null)=>a.call('festival_act',show.id,host,rev,uuid(),op,pick,'',true);
  await watch(a,host);
  const initial=await watch(b,guest);
  assert.deepEqual(initial.frames,[]);
  assert.ok(!JSON.stringify(initial).includes('chimes'));
  await advance(1,'start');
  const intro=await watch(b,guest);
  const visible={frame:'center',light:'warm',air:'rain',tone:'glass',sound:'chimes'};
  assert.deepEqual(intro.frames[0].direction,{...visible,figure:'none'});
  await advance(2,'next');
  const live=await watch(b,guest);
  assert.deepEqual(live.frames[1].direction,{...visible,figure:'bell'});
  for(const blocked of ['breeze','glow','站前的貓','"figures"','"cues"','"r1"'])
    assert.ok(!JSON.stringify(live).includes(blocked),'unexpected future direction '+blocked);
  await b.call('festival_act',show.id,guest,live.rev,uuid(),'vote',0,'',true);
  await advance(live.rev,'next',0);
  const last=await watch(a,host);
  await advance(last.rev,'end');
  const replay=await watch(b,guest);
  assert.equal(replay.phase,'ended');
  assert.deepEqual(replay.frames[1].direction,live.frames[1].direction);
  assert.equal(replay.frames[2].direction.figure,'none');
  assert.doesNotMatch(JSON.stringify(replay),/breeze|glow|站前的貓|"figures"|"cues"/);
  await review(a,book);
  await assert.rejects(watch(b,guest),/ACCESS/);
  console.log('✓ only the performed scene and active speaker reach spectators after review, replay and withdrawal');

  const base=(await state(a,id)).revision;
  await propose(a,id,base,'cue.1.light','natural','warm');
  await propose(b,id,base,'cue.1.light','natural','mono');
  const conflict=await state(b,id);
  const x=conflict.changes.find(x=>!x.mine),y=conflict.changes.find(x=>x.mine);
  await act(b,id,conflict.tick,'accept',x.id);
  const check=await state(a,id);
  assert(check.changes.find(x=>x.id===y.id).conflict);
  await assert.rejects(act(a,id,check.tick,'accept',y.id),/CONFLICT/);
  assert.equal((await state(b,id)).body.cues.s2.light,'warm');
  console.log('✓ simultaneous changes to the same direction require renewed review');
});

// Only an isolated PostgreSQL socket and disposable accounts.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {desk,offer,act,state,script,uuid,lookup,history,list,propose,note} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const upgrade=sql('20270201_warmth_studio_takes');
const bytes=(n,k=1)=>Buffer.alloc(n,k).toString('base64');
const clip={path:'line.0.1',frames:4,shape:'audio',sound:true,rights:true};
const sound=bytes(16000);
const screen={...clip,shape:'tall',sound:false};
const frames=bytes(4*28800,167);
const obscured=x=>assert.doesNotMatch(JSON.stringify(x),/AQEBAQEBAQ|p6enp6enp|"(?:bytes|data|blob|samples_data)"/);
await desk(async({pg,query,a,a2,b,b2,c})=>{
  await pg.query(sql('20270129_warmth_stage_cues'));
  let {id}=await offer(a,b,script());
  const old=await state(b,id);
  await pg.query(upgrade);await pg.query(upgrade);
  assert.deepEqual(await state(b,id),old);
  let tick=1,until=null;
  const command=(who,op,body={},media='',p={})=>who.call('studio_sample',p.id??id,p.me??who.pid,p.nonce??uuid(),
    p.tick??tick,op,p.confirm??true,p.until===undefined?until:p.until,body,media);
  const listen=(who,take,opt={})=>who.call('studio_listen',id,opt.me??who.pid,opt.tick??tick,take);
  const inspect=async()=>{
    const d=await state(a,id);obscured(d);
    assert.equal(d.tick,tick);until=d.samples?.until??null;
    return d.samples;
  };
  const send=async(...args)=>{
    const result=await command(...args);obscured(result);
    assert(!result.duplicate);assert.equal(result.tick,++tick);
    return inspect();
  };
  const count=async table=>(await query('select count(*) n from warmth_studio_private.'+table))[0].n;
  for(const table of ['passes','takes','marks'])await assert.rejects(c.c.query('select * from warmth_studio_private.'+table),/permission denied/);
  await assert.rejects(command(b,'grant',{mode:'video'}),/ACCESS/);
  assert(!old.samples);
  await act(b,id,1,'join');tick++;
  const initial=await inspect();assert.equal(initial.mode,'off');assert.equal(until,null);
  await assert.rejects(command(c,'grant',{mode:'audio'}),/ACCESS/);
  await assert.rejects(command(a,'grant',{mode:'audio'},'',{me:b.pid}),/CONFIRM/);
  await assert.rejects(command(b,'grant',{mode:'audio'},'',{confirm:false}),/CONFIRM/);
  await assert.rejects(command(a,'grant',{mode:'public'}),/OPTIN/);
  await assert.rejects(command(a,'post',clip,sound),/OPTIN/);
  const pending=await send(a,'grant',{mode:'video'});
  assert.equal(pending.mode,'off');assert.equal(pending.peer,'off');assert.equal(pending.own,'video');
  assert.equal((await state(b,id)).samples.peer,'video');
  await assert.rejects(command(a,'grant',{mode:'audio'}),/OPTIN/);
  await assert.rejects(command(a,'post',clip,sound),/OPTIN/);
  await assert.rejects(command(b,'grant',{mode:'audio'},'',{until:null}),/CHANGED/);
  const grant=await send(b,'grant',{mode:'audio'});
  assert.equal(grant.mode,'audio');assert.equal(grant.until,pending.until);
  await assert.rejects(command(a,'post',screen,frames),/OPTIN/);
  for(const [m,v] of [[{rights:false},sound],[{path:'title'},sound],[{path:'line.1.8'},sound],
      [{path:'scene.0'},sound],[{path:'text.1'},sound],[{frames:-1},sound],[{frames:'4'},sound],
      [{frames:3},bytes(12000)],[{frames:49},bytes(196000)],[{frames:6.3},sound],
      [{shape:'svg'},frames],[{sound:false},sound],[{src:'https://example.invalid'},sound],
      [{},sound.slice(0,-1)+'!'],[{},sound.slice(4)],[{},bytes(2100000)]]){
    await assert.rejects(command(a,'post',{...clip,...m},v),/INPUT|FIELD/);
  }
  const nonce=uuid(),at=tick;
  const [first,again]=await Promise.all([a,a2].map(p=>command(p,'post',clip,sound,{nonce})));
  assert.equal(first.tick,++tick);assert.equal(again.tick,tick);assert.notEqual(first.duplicate,again.duplicate);
  const after=await inspect();
  const take=after.items[0].id;
  assert.equal(after.items.length,1);assert.equal(after.items[0].mine,true);
  assert.equal((await state(b,id,tick)).samples.items[0].mine,false);
  assert.equal((await lookup(a,nonce)).received,true);obscured(await lookup(a,nonce));
  await assert.rejects(command(a,'post',clip,bytes(16000,2),{nonce,tick:at}),/REQUEST/);
  await assert.rejects(command(a,'post',clip,sound),/TAKEN/);
  await assert.rejects(listen(b,take,{tick:at}),/CHANGED/);
  await assert.rejects(listen(a,take,{me:b.pid}),/ACCESS/);
  await assert.rejects(listen(c,take),/ACCESS/);
  await assert.rejects(listen(b,uuid()),/CHANGED/);
  assert.equal((await listen(b,take)).bytes,sound);
  assert.deepEqual((await state(a,id)).body,script());
  obscured(await history(b,id));obscured(await list(b));
  console.log('PASS old desk, migration twice, two grants, one-way limits, size/shape, concurrent receipt and explicit same-project access');

  const mark={id:take,frame:1,note:'slower'};
  await assert.rejects(command(b,'remove',{id:take}),/AUTHOR/);
  for(const m of [{frame:4},{frame:-1},{note:'unknown'},{note:'framing'},{text:'private'},{frame:'2'}])
    await assert.rejects(command(b,'mark',{...mark,...m}),/INPUT/);
  const tagged=await send(b,'mark',mark);
  assert.deepEqual(tagged.items[0].marks,[{mine:false,frame:1,note:'slower'}]);
  await assert.rejects(command(a,'unmark',{id:take,frame:1}),/CHANGED/);
  await assert.rejects(command(b,'mark',mark),/CHANGED/);
  await send(a,'mark',{...mark,note:'keep'});
  await send(b,'unmark',{id:take,frame:1});
  await send(a,'remove',{id:take});
  assert.equal(await count('marks'),'0');
  await assert.rejects(listen(b,take),/CHANGED/);
  await send(b,'post',clip,sound);
  const oldDeadline=until;
  await send(a,'revoke');
  assert.equal(await count('takes'),'0');
  await send(a,'grant',{mode:'video'});await send(b,'grant',{mode:'video'});
  await assert.rejects(command(b,'post',screen,frames,{until:oldDeadline}),/CHANGED/);
  const max=bytes(48*32800,100);
  const maximum=await send(a,'post',{...screen,sound:true,frames:48},max);
  assert.equal((await listen(b,maximum.items[0].id)).bytes,max);
  const pair=await send(b2,'post',screen,frames);
  assert.equal(pair.items.length,2);assert.equal((await listen(a,pair.items[1].id)).bytes,frames);
  const latest=pair.items[0].id;
  await send(b,'mark',{id:latest,frame:47,note:'framing'});
  const proposal=await propose(a,id,1,'line.0.1',script().scenes[0].lines[1].text,'往燈塔出發。');
  assert.equal(proposal.tick,++tick);
  await act(b,id,tick,'accept',(await state(b,id)).changes[0].id);tick++;
  assert.equal((await state(b,id)).revision,2);
  assert.equal((await inspect()).items[0].revision,1);
  await pg.query(upgrade);
  assert.equal((await inspect()).items.length,2);
  await pg.query("update warmth_studio_private.passes set until_at=now()-interval '1 second'");
  await assert.rejects(listen(a,latest),/OPTIN/);
  assert.equal((await inspect()).mode,'off');
  await send(a,'grant',{mode:'audio'});assert.equal(await count('marks'),'0');
  assert.equal(await count('takes'),'0');
  console.log('PASS precise markers, withdrawal, no media in revision, full six-second sample, replay and expiry');

  await send(b,'grant',{mode:'video'});await send(a,'post',clip,sound);
  await pg.query('update public.warmth_link_friends set invites_on=false where user_id=$1',[b.pid]);
  await assert.rejects(listen(a,latest),/ACCESS/);
  assert.equal(await count('passes'),'0');assert.equal(await count('takes'),'0');
  await pg.query('update public.warmth_link_friends set invites_on=true where user_id=$1',[b.pid]);
  assert.equal((await inspect()).mode,'off');
  await send(a,'grant',{mode:'video'});await send(b,'grant',{mode:'video'});
  await send(a,'post',clip,sound);
  await act(a,id,tick,'close');tick++;
  assert.equal((await state(b,id)).samples,undefined);assert.equal(await count('takes'),'0');
  id=(await offer(a,b,note())).id;await act(b,id,1,'join');tick=2;until=null;
  await send(a,'grant',{mode:'audio'});await send(b,'grant',{mode:'audio'});
  await assert.rejects(command(b,'post',{...clip,path:'text.1'},sound),/FIELD/);
  const text=await send(b,'post',{...clip,path:'text.2'},sound);
  await pg.query('insert into public.warmth_link_blocks (user_id,blocked_id) values($1,$2)',[a.pid,b.pid]);
  await assert.rejects(listen(b,text.items[0].id),/ACCESS/);
  assert.equal(await count('takes'),'0');assert.equal(await count('passes'),'0');
  console.log('PASS revoked invitations, project close, text clips and blocking');
});

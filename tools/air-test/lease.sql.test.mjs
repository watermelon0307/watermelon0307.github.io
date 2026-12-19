import assert from 'node:assert/strict';
import {onAir,uuid} from './db.mjs';
import {modules} from '../table-test/db.mjs';

await onAir(async({host,group:[a,b,c],id,state,act,control,login,query,room})=>{
  const out=await login('outside');
  const session=(user,speaks,sid=uuid())=>({
    sid,user,speaks,
    rpc:(op,to=null,body={},after=0)=>user.call('air_voice',id,op,sid,after,to,body,speaks)
  });
  const h=session(host,true),aud=session(a,false),aud2=session(b,false),talk=session(a,true);
  const bad=session(c,true);
  await assert.rejects(h.rpc('enter'),/LINK_AIR_PERMISSION/);
  await control('open');
  await assert.rejects(session(out,false).rpc('enter'),/LINK_AIR_PERMISSION/);
  await assert.rejects(bad.rpc('enter'),/LINK_AIR_PERMISSION/);
  assert.equal((await aud.rpc('enter')).peers.length,0);
  assert.equal((await aud2.rpc('enter')).peers.length,0);
  assert.equal((await h.rpc('enter')).peers.length,2);
  assert.deepEqual((await aud.rpc('sync')).peers,[{id:h.sid,name:host.me.nickname,speaks:true}]);
  const send=(from,to,dir,more='')=>from.rpc('signal',to.sid,{
    type:from.sid<to.sid?'offer':'answer',
    sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na='+dir+'\r\n'+more});
  await assert.rejects(send(aud,aud2,'recvonly'),/LINK_AIR_PEER/);
  await assert.rejects(send(aud,h,'sendonly'),/LINK_AIR_INPUT/);
  await assert.rejects(send(h,aud,'sendrecv'),/LINK_AIR_INPUT/);
  await assert.rejects(send(h,aud,'sendonly','m=video 9 RTP/AVP 96\r\n'),/LINK_AIR_INPUT/);
  await assert.rejects(send(h,aud,'sendonly','a=sendrecv\r\n'),/LINK_AIR_INPUT/);
  await send(h,aud,'sendonly');await send(aud,h,'recvonly');
  const [p]=(await aud.rpc('sync')).pending;
  assert.equal(p.from,h.sid);
  assert.equal((await aud2.rpc('sync')).pending.length,0);
  assert.equal((await aud.rpc('sync',null,{},p.id)).pending.length,0);
  await act(a,'hand');
  const {hand}=await state(a);
  await act(a,'lower');await act(a,'hand');
  await assert.rejects(control('grant',{pid:a.pid,hand}),/LINK_AIR_HAND/);
  await control('grant',{pid:a.pid,hand:(await state(a)).hand});
  assert.equal((await state(a)).guest,true);
  await assert.rejects(aud.rpc('sync'),/LINK_AIR_SESSION/);
  assert.equal((await h.rpc('sync')).peers.length,1); // permission is not a microphone
  const live=await talk.rpc('enter');
  assert.equal(live.peers.length,2);
  await send(talk,h,'sendrecv');
  await send(h,talk,'sendrecv');
  await send(talk,aud2,'sendonly');
  await b.call('block',a.pid);
  assert.deepEqual((await aud2.rpc('sync')).pending,[]);
  assert.equal((await talk.rpc('sync')).peers.length,1);
  await assert.rejects(send(talk,aud2,'sendonly'),/LINK_AIR_PEER/);
  await control('remove',{pid:a.pid});
  await assert.rejects(talk.rpc('sync'),/LINK_AIR_PERMISSION/);
  await aud.rpc('enter');
  await control('mute',{pid:a.pid});
  await assert.rejects(aud.rpc('sync'),/LINK_AIR_PERMISSION/);
  await control('allow',{pid:a.pid});
  const old=session(a,false),latest=session(a,false);
  await old.rpc('enter');await latest.rpc('enter');
  await assert.rejects(old.rpc('sync'),/LINK_AIR_SESSION/);
  await old.rpc('leave');
  assert.equal((await latest.rpc('sync')).id,latest.sid);
  await host.call('remove',room,b.pid);
  assert.equal((await h.rpc('sync')).peers.length,1);
  await assert.rejects(aud2.rpc('sync'),/LINK_AIR_PERMISSION/);
  await query('update warmth_air_private.line set until_at=now() where pid=$1',[a.pid]);
  assert.equal((await h.rpc('sync')).peers.length,0);
  await assert.rejects(latest.rpc('sync'),/LINK_AIR_SESSION/);

  // The existing server-side account setting also governs active sessions.
  const {game}=await host.rpc('create',uuid(),'畫室','warmth',modules.clean(modules.LIST[0]).mod);
  const s=uuid();
  const table=(op,key)=>host.rpc('voice',game,op,key);
  await table('enter',s);
  await query('create table public.warmth_caps(user_id uuid primary key,caps jsonb)');
  await query(`insert into public.warmth_caps values ($1,'{"minor":true}'),($2,'{"minor":true}')`,[host.uid,c.uid]);
  assert.equal((await state(c)).voice,false);
  await assert.rejects(act(c,'hand'),/LINK_AIR_PERMISSION/);
  await assert.rejects(session(c,false).rpc('enter'),/LINK_AIR_PERMISSION/);
  await assert.rejects(h.rpc('sync'),/LINK_AIR_PERMISSION/);
  await assert.rejects(table('enter',uuid()),/LINK_CALL_PROTECTED/);
  await assert.rejects(table('sync',s),/LINK_CALL_PROTECTED/);
  await assert.rejects(a.c.query("select * from warmth_table_private.voice"),/permission denied/);
  assert.equal((await table('leave',s)).left,true);
  assert.equal((await h.rpc('leave')).left,true);
  // Safe group text and the in-browser score still work for a protected profile.
  await act(c,'question',{text:'今天聽哪一首？'});
  await control('play',{track:'paper'});
  assert.equal((await state(c)).music.track,'paper');
  await control('end');
  assert.deepEqual(await query('select * from warmth_air_private.line'),[]);
  assert.deepEqual(await query('select * from warmth_air_private.envelopes'),[]);
  console.log('✓ Receive-only and speaker permissions, fresh hand approval, expiry, blocks, membership, protected accounts, closed streams');
});

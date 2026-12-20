// Scope: text presenters only. Uses the temporary socket database in db.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';

const read=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const base=read('20270205_warmth_air_duet');
const panel=read('20270211_warmth_air_panel');
const list=s=>s.duet.seats||[];
const find=(s,u)=>list(s).find(p=>p.id===u.pid);
const singleton=s=>s.duet.seat;
const check=(test,count=5)=>onAir(async t=>{
  const {pg,host,state,id,control}=t;
  await pg.query(base);
  await control('open');
  const upgrade=async()=>{await pg.query(panel);await pg.query(panel);};
  const send=(u,op,p,desk,edition,body={},nonce=uuid())=>
    u.call('air_duet',id,nonce,u.pid,op,p.pid,desk?.ticket??null,edition,body);
  const offer=async(p,op='panel')=>send(host,op,p,null,(await state()).edition);
  const close=(p,s,u=p)=>send(u,'close',p,find(s,p)||singleton(s),null);
  const accept=async(p,s)=>send(p,'accept',p,find(s,p)||singleton(s),s.edition);
  await test({...t,upgrade,send,offer,close,accept});
},count);

await check(async({host,group:[a,b,c,d],upgrade,offer,accept,send,state,close,control,query})=>{
  // Live legacy grants, receipts and replay survive the migration.
  await offer(a,'offer');
  const pending=await state(a);
  await upgrade();
  assert.deepEqual((await state(a)).duet,pending.duet);
  assert.equal((await state()).duet.panelMax,3);
  await assert.rejects(offer(b),/LINK_AIR_DESK/);
  await accept(a,pending);
  const s=await state(a),nonce=uuid();
  const publish=()=>send(a,'note',a,singleton(s),s.edition,{text:'舊場次'},nonce);
  await publish();await upgrade();
  assert((await publish()).duplicate);
  await assert.rejects(send(a,'note',a,singleton(s),s.edition,{text:'舊重複'}),/LINK_AIR_STALE/);
  await close(a,s);
  await assert.rejects(offer(a),/LINK_AIR_DESK/);
  await offer(b);
  await assert.rejects(offer(c,'offer'),/LINK_AIR_DESK/);
  await assert.rejects(send(b,'panel',d,null,(await state()).edition),/LINK_AIR_ACCESS/);
  await upgrade();
  await close(b,await state(),host);
  await offer(c,'offer');
  assert.equal((await state(c)).duet.seat.id,c.pid);
  await control('end');
  const [perms]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('authenticated',$1,'execute') signed,
    has_function_privilege('service_role',$1,'execute') service,
    (select relrowsecurity from pg_class where oid='warmth_air_private.duets'::regclass) rls`,
    ['public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb)']);
  assert.deepEqual(perms,{anon:false,signed:true,service:false,rls:true});
  await assert.rejects(a.c.query('select * from warmth_air_private.duets'),/permission denied/);
  console.log('Legacy offer, author, consent boundary, repeat upgrade, idempotent retry, RLS and grants passed.');
});

await check(async({host,group:[a,b,c,d,e],upgrade,state,offer,accept,send,control,close,act,query,id})=>{
  await upgrade();
  const edition=(await state()).edition;
  await assert.rejects(send(host,'panel',a,null,edition,{seat:1}),/LINK_AIR_INPUT/);
  await assert.rejects(send(host,'panel',a,{ticket:uuid()},edition),/LINK_AIR_INPUT/);
  await offer(a);await offer(b);await offer(c);
  await assert.rejects(offer(d),/LINK_AIR_DESK/);
  const original=await state();
  assert.equal(original.duet.v,2);assert(!singleton(original));
  assert.deepEqual(list(original).map(p=>p.id),[a.pid,b.pid,c.pid]);
  assert.deepEqual((await state(d)).duet,{v:1});
  const users=[a,b,c];
  const invited=await Promise.all(users.map(u=>state(u)));
  for(const [i,s] of invited.entries()){
    assert.equal(list(s).length,1);
    const ticket=find(s,users[i]);
    assert(ticket.mine&&!ticket.active&&ticket.ticket===list(original)[i].ticket);
    assert(!s.duet.tried&&!s.duet.panelMax);
    await assert.rejects(send(users[i],'note',users[i],ticket,s.edition,{text:'未同意'}),/LINK_AIR_DESK/);
  }
  await assert.rejects(send(a,'accept',a,find(original,b),original.edition),/LINK_AIR_DESK/);
  await assert.rejects(send(a,'close',b,find(original,b),original.edition),/LINK_AIR_ACCESS/);
  await Promise.all(users.map((u,i)=>accept(u,invited[i])));
  const active=await Promise.all(users.map(u=>state(u))),viewer=await state(d);
  assert.equal(list(viewer).length,3);
  assert(list(viewer).every(p=>p.active&&!p.ticket&&!p.mine));
  for(const [i,s] of active.entries()){
    assert.equal(list(s).length,3);
    assert.equal(list(s).filter(p=>p.ticket).length,1);
    assert(find(s,users[i]).ticket);
    for(const op of ['mute','pin','end'])await assert.rejects(act(users[i],op,{},s.edition),/LINK_AIR_/);
  }
  // The same edition can commit independent contributions once each.
  const nonce=uuid(),body={text:'山水相逢'};
  const note=()=>send(a,'note',a,find(active[0],a),active[0].edition,body,nonce);
  await Promise.all([note(),send(b,'cast',b,find(active[1],b),active[1].edition,{text:'城南',artist:'光'}),
    send(c,'note',c,find(active[2],c),active[2].edition,{text:'晚安'})]);
  assert((await note()).duplicate);
  const replay=await state(d);
  assert.deepEqual(replay.feed.filter(p=>p.cohost).map(p=>p.text).sort(),['山水相逢','城南','晚安'].sort());
  assert.equal(replay.feed.find(p=>p.artist==='光').author,b.pid);
  assert.equal(new Set(replay.feed.map(x=>x.seq)).size,replay.feed.length);
  await assert.rejects(send(b,'note',b,find(active[1],b),edition,{text:'太久'}),/LINK_AIR_STALE/);
  await d.call('block',b.pid);
  const redacted=await state(d,replay.cursor);
  assert(!redacted.same&&!find(redacted,b)&&!redacted.feed.some(p=>p.author===b.pid));
  assert.equal(list(redacted).length,2);
  assert.equal(list(await state(e)).length,3);
  await close(a,original,host);
  await assert.rejects(noteAs(a),/LINK_AIR_DESK/);
  async function noteAs(u){
    return send(u,'note',u,find(original,u),(await state()).edition,{text:'已關閉'});
  }
  await offer(d);
  assert.equal(list(await state()).length,3);
  assert.equal(list(await state(e)).length,2);
  await control('mute',{pid:b.pid});
  await assert.rejects(noteAs(b),/LINK_AIR_DESK/);
  assert(find(await state(c),c).active);
  await query('update public.warmth_link_friends set messages_on=false where user_id=$1 and friend_id=$2',[c.pid,host.pid]);
  await query('update public.warmth_link_friends set messages_on=true where user_id=$1 and friend_id=$2',[c.pid,host.pid]);
  await assert.rejects(noteAs(c),/LINK_AIR_DESK/);
  assert.equal(list(await state()).length,1);assert.deepEqual((await state(e)).duet,{v:1});
  await control('end');
  assert.equal((await query('select 1 from warmth_air_private.duets where show_id=$1 and closed is null',[id])).length,0);
  assert.equal((await state(e)).feed.filter(p=>p.cohost).length,3);
  console.log('Three independent invitations, redaction, concurrent writes, per-seat withdrawal, blocking and replay passed.');
});

await check(async({host,login,group:[a,b,c,d,e,f],id,state,send,offer,accept,query,upgrade,control,close})=>{
  await upgrade();
  await offer(a);
  const old=await state(a);
  await accept(a,old);
  await offer(b);
  const pending=await state(b);
  // No new rev when the clock alone expires an invitation.
  await query(`update warmth_air_private.duets set offered=now()-interval '12 minutes',
    expires=now()-interval '2 minutes' where show_id=$1 and partner=$2`,[id,b.pid]);
  const expired=await state(b,pending.cursor);
  assert(!expired.same&&!find(expired,b)&&find(expired,a).active);
  await assert.rejects(accept(b,pending),/LINK_AIR_DESK/);
  await assert.rejects(offer(b),/LINK_AIR_DESK/);
  await offer(c);
  const rev=(await state()).edition,other=await login('host');
  const race=await Promise.allSettled([send(host,'panel',d,null,rev),send(other,'panel',e,null,rev)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(race.find(r=>r.status==='rejected').reason.message,/LINK_AIR_STALE/);
  assert.equal(list(await state()).length,3);
  const live=await state(a);
  await query(`update warmth_air_private.duets set offered=now()-interval '51 minutes',
    accepted=now()-interval '50 minutes', expires=now()-interval '5 minutes'
    where show_id=$1 and partner=$2`,[id,a.pid]);
  const lost=await state(a,live.cursor);
  assert(!lost.same&&!find(lost,a));
  await assert.rejects(send(a,'cast',a,find(live,a),live.edition,{text:'舊稿',artist:'遠方'}),/LINK_AIR_DESK/);
  await offer(f);
  const invite=await state(f);
  await close(f,invite);
  await assert.rejects(accept(f,invite),/LINK_AIR_DESK/);
  assert.equal(list(await state()).length,2);
  await control('end');
  console.log('Two presenter sessions, one last slot, independent expiry, conditional reads and late drafts passed.');
},6);

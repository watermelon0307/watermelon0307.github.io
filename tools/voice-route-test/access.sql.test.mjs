// Only disposable local PostgreSQL. No TURN provider or live users.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desk,uuid} from '../quill-test/db.mjs';
import {modules} from '../table-test/db.mjs';

const file=readFileSync(new URL('../../supabase/migrations/20270125_warmth_voice_routes.sql',import.meta.url),'utf8');
const route=(u,kind,room,session=null)=>u.call('voice_route',kind,room,session);
const refused=p=>assert.rejects(p,/LINK_ROUTE_DENIED/);
const protectedCall=p=>assert.rejects(p,/LINK_CALL_PROTECTED/);
const tickets=new Set();
async function grant(p){
  const r=await p;
  assert.deepEqual(Object.keys(r).sort(),['issued','ticket','v']);
  assert.equal(r.v,1);assert(Math.abs(Date.now()/1000-r.issued)<30);
  assert.match(r.ticket,/^[a-f\d-]{36}$/);assert(!tickets.has(r.ticket));tickets.add(r.ticket);
}
const fixture=fn=>desk(async ctx=>{
  await ctx.pg.query(file);await ctx.pg.query(file);
  await ctx.query('create table public.warmth_caps(user_id uuid primary key,caps jsonb)');
  const protect=u=>ctx.query(`insert into public.warmth_caps values ($1,'{"minor":true}')`,[u.uid]);
  await fn({...ctx,protect});
});

await fixture(async({a,b,c,a2,query,protect,scalar})=>{
  for(const role of ['anon','service_role','authenticated']){
    const result=await scalar("has_function_privilege($1,'public.warmth_link_voice_route(text,uuid,uuid)','EXECUTE')",role);
    assert.equal(result,role==='authenticated');
  }
  const {room}=await a.call('direct',b.pid);
  const invite=async(type='voicecall')=>(await a.call('create_activity',room,type,uuid(),null)).meta.activity;
  const id=await invite('videocall');
  await assert.rejects(route(a,'other',id),/LINK_ROUTE_INPUT/);
  await assert.rejects(route(a,'direct',id,uuid()),/LINK_ROUTE_INPUT/);
  await assert.rejects(route(a,'table',id),/LINK_ROUTE_INPUT/);
  await refused(route(a,'direct',await invite('grid')));
  await refused(route(b,'direct',id));
  await refused(route(c,'direct',id));
  await grant(route(a,'direct',id));
  const sdp='v=0\r\na=test-only\r\n';
  await a.call('call',id,'offer',sdp);
  await refused(route(a,'direct',id));
  await grant(route(b,'direct',id));
  await b.call('call',id,'answer',sdp);
  await refused(route(b,'direct',id));
  await b.call('call',id,'end',null);
  await refused(route(a,'direct',id));
  const expired=await invite();
  await query("update public.warmth_link_messages set created_at=now()-interval '3 minutes' where meta->>'activity'=$1",[expired]);
  await refused(route(a,'direct',expired));
  const active=await invite();
  const count=await Promise.allSettled(Array.from({length:14},(_,i)=>grant(route(i%2?a:a2,'direct',active))));
  assert.equal(count.filter(x=>x.status==='fulfilled').length,11);
  assert(count.filter(x=>x.status==='rejected').every(x=>x.reason.message.startsWith('LINK_RATE')));
  await query("update public.warmth_link_rate set at=now()-interval '12 minutes' where what='voice_route'");
  await grant(route(a,'direct',active));
  await query('update public.warmth_link_friends set invites_on=false where user_id=$1',[b.pid]);
  await refused(route(a,'direct',active));
  await query('update public.warmth_link_friends set invites_on=true where user_id=$1',[b.pid]);
  await grant(route(a,'direct',active));
  await protect(b);
  await protectedCall(route(b,'direct',active));await refused(route(a,'direct',active));
  console.log('Direct invitation state, participant roles, protected profiles, session and concurrent issue cap verified.');
});

await fixture(async({a,b,c,query,protect})=>{
  const {game}=await a.rpc('create',uuid(),'書房','warmth',modules.clean(modules.LIST[0]).mod);
  await a.rpc('change',game,1,uuid(),'invite',{pid:b.pid});
  await b.rpc('change',game,2,uuid(),'join',{});
  const s=uuid(),t=uuid(),u=uuid();
  const v=(user,action,sid)=>user.rpc('voice',game,action,sid);
  await v(a,'enter',s);await refused(route(a,'table',game,s));
  await v(b,'enter',t);
  await refused(route(b,'table',game,s));await refused(route(c,'table',game,s));
  await grant(route(a,'table',game,s));await grant(route(b,'table',game,t));
  await v(b,'enter',u);await refused(route(b,'table',game,t));
  await grant(route(b,'table',game,u));
  await query("update warmth_table_private.voice set until_at=now()-interval '1 second' where pid=$1",[b.pid]);
  await refused(route(a,'table',game,s));await refused(route(b,'table',game,u));
  await v(b,'enter',t);await protect(a);
  await protectedCall(route(a,'table',game,s));await refused(route(b,'table',game,t));
  await b.call('block',a.pid);await refused(route(b,'table',game,t));
  console.log('TABLE requires two active permitted seats. Expiry and replacing a device revoke old tickets.');
});

await fixture(async({a,b,c,friend,protect,query})=>{
  await friend(a,c);
  const {room}=await a.call('group_create','風聲',[b.pid,c.pid]);
  const {id}=await a.call('air_create',room,uuid(),'海岸','radio',null);
  const control=async op=>{
    const info=await a.call('air_state',id,null,null);
    await a.call('air_action',id,uuid(),op,{},info.edition);
  };
  await control('open');
  const s=uuid(),t=uuid(),u=uuid();
  const enter=(person,sid,speaks=false)=>person.call('air_voice',id,'enter',sid,0,null,{},speaks);
  await enter(b,t);await enter(c,u);
  await refused(route(b,'air',id,t));await refused(route(c,'air',id,u));
  await enter(a,s,true);
  await grant(route(b,'air',id,t));await grant(route(a,'air',id,s));
  await refused(route(b,'air',id,s));await refused(route(a,'table',id,s));
  await query("update warmth_air_private.line set until_at=now()-interval '1 second' where pid=$1",[b.pid]);
  await refused(route(b,'air',id,t));
  await protect(c);await protectedCall(route(c,'air',id,u));await refused(route(a,'air',id,s));
  await enter(b,t);await grant(route(b,'air',id,t));
  await control('end');
  await refused(route(b,'air',id,t));
  console.log('FM listener-only pairs, actual speakers, lease expiry, protection and program end verified.');
});

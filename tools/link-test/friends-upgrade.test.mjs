// Requires a local disposable PostgreSQL cluster with CREATEDB. No production connection.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const db='warmth_friends_test_'+randomUUID().replaceAll('-','');
function sql(input,dbname=db){
  return execFileSync('psql',['-qXAt','-v','ON_ERROR_STOP=1','-d',dbname],
    {input:'set client_min_messages=warning;\n'+input,encoding:'utf8'}).trim();
}
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const setup=read('./stub-auth.sql')+read('../../supabase/migrations/20270104_warmth_link.sql');
const migration=read('../../supabase/migrations/20270109_warmth_friends.sql');
const uid=randomUUID(),other=randomUUID();
const asUser=(id,stmt)=>sql("set role authenticated; set request.jwt.claim.sub='"+id+"'; "+stmt);
const rpc=(id,name,args='')=>JSON.parse(asUser(id,'select public.warmth_link_'+name+'('+args+');'));
sql('create database '+db,'postgres');
try {
  sql(setup);
  sql("insert into auth.users(id) values ('"+uid+"'),('"+other+"');");
  const a=rpc(uid,'hello',"'朝日'"),b=rpc(other,'hello',"'夕陽'");
  rpc(uid,'request',"'"+b.code+"'");
  const room=rpc(other,'request',"'"+a.code+"'").room;
  const old=rpc(uid,'send',"'"+room+"','text','原有對話','{}','original'");
  rpc(other,'remark',"'"+a.id+"','備註'");
  const group=rpc(uid,'group_create',"'原有群',array['"+b.id+"']::uuid[]").room;
  rpc(uid,'guest_set',"'"+group+"','群內角色',null,'guest'");
  sql(migration);
  sql(migration);
  assert.deepEqual(rpc(uid,'hello'),a);
  assert.deepEqual(rpc(other,'hello'),b);
  const messages=rpc(other,'messages',"'"+room+"'");
  assert.equal(messages.messages.at(-1).id,old.id);
  assert.equal(messages.messages.at(-1).body,'原有對話');
  assert.equal(rpc(other,'friends').friends[0].remark,'備註');
  assert.equal(rpc(other,'room',"'"+group+"'").guests[0].name,'群內角色');
  assert.equal(rpc(uid,'ai',"'"+group+"'").enabled,false);
  assert.equal(asUser(uid,'select pid from public.warmth_friend_pulse;'),a.id);
  assert.equal(sql("select count(*) from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'warmth_link__') and has_function_privilege('authenticated',oid,'execute');"),'0');
  assert.equal(sql("select count(*) from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'warmth_link_') and has_function_privilege('anon',oid,'execute');"),'0');
  console.log('PASS reapply, IDs and codes, history, remarks, group, AI disabled by default, pulse RLS, function privileges');
  // Only the optional cap fields read by the migration.
  sql("create table public.warmth_caps(user_id uuid primary key,caps jsonb);insert into public.warmth_caps values('"+uid+"',jsonb_build_object('minor',true));");
  const opts=rpc(uid,'privacy',"jsonb_build_object('presence','online','searchable',true)");
  assert.equal(opts.searchable,false);
  assert.equal(opts.presence,'hidden');
  assert.equal(opts.protected,true);
  assert.deepEqual(rpc(other,'search',"'"+a.id+"'"),[]);
  assert.equal(asUser(other,"do $$ begin perform public.warmth_link_create_activity('"+room+"','voicecall','blocked-call');raise exception 'expected denial'; exception when others then if sqlerrm not like 'LINK_FORBIDDEN%' then raise; end if;end $$;"),'');
  console.log('PASS account protection, private presence, discovery restriction and call denial');
} finally {
  sql('drop database '+db,'postgres');
}

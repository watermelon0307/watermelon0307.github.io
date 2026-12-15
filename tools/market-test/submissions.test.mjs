// Real, disposable in-process PostgreSQL. No production data, network or service credentials.
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const sql = async (q, args = []) => (await db.query(q, args)).rows[0]?.result;
const migrate = async name => db.exec(await readFile(new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8'));
const owner = '00000000-0000-0000-0000-000000000001', guest = '00000000-0000-0000-0000-000000000002';
const first = 'a'.repeat(32), second = 'b'.repeat(32);
const bar = { schema:'warmth.statusbar',schemaVersion:1,name:'雨後',style:{layout:'split',time:'24',battery:'heart'} };
function send({id = first, user = owner, rights = 'original', prev = null, title = '雲彩', version = '1'} = {}) {
  return sql('select public.warmth_market_submit($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,null) as result',
    [user, id, rights, prev, '作者', 'statusbar', title, '說明', ['天空'], version, JSON.stringify(bar)]);
}
const get = (user, id) => sql('select public.warmth_market_get($1,$2) as result', [user, id]);
const review = (id, action) => sql("select public.warmth_admin_market_review($1,$2,'測試') as result", [id, action]);
try {
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create role anon; create role authenticated; create role service_role;
    insert into auth.users(id) values ('${owner}'), ('${guest}');`);
  await migrate('20261230_warmth_market');
  for (let i=0;i<2;i++) await migrate('20270106_warmth_market_submissions');
  for (const role of ['anon','authenticated','service_role']) {
    assert.equal(await sql(`select has_function_privilege($1,'public.warmth_market_submit(uuid,text,text,bigint,text,text,text,text,text[],text,jsonb,text)','execute') as result`, [role]), role==='service_role');
    if (role!=='service_role') assert.equal(await sql("select has_table_privilege($1,'public.warmth_market_submissions','select,insert,update,delete') as result", [role]),false);
  }
  await assert.rejects(send({id:'bad'}), /MARKET_FIELD/);
  await assert.rejects(send({rights:'unknown'}), /MARKET_FIELD/);
  await assert.rejects(send({user:null}), /MARKET_AUTH/);
  const [a,b] = await Promise.all([send(),send()]);
  assert.equal(a.id,b.id);
  assert.equal(a.status,'pending');
  assert.equal(b.duplicate,true);
  assert.equal(await get(guest,a.id),null);
  assert.equal(await get(null,a.id),null);
  const mine=await get(owner,a.id);
  assert.equal(mine.rights,'original');
  assert.equal(mine.mine,true);
  assert.equal(mine.operation_id,undefined);
  await assert.rejects(send({title:'不同作品'}),/MARKET_DUP/);
  await assert.rejects(send({id:second}),/MARKET_RATE/);
  await assert.rejects(send({id:second,prev:a.id}),/MARKET_FIELD/);
  await assert.rejects(send({prev:a.id,user:guest,version:'2'}),/MARKET_NONE/);
  const other = await send({user:guest});
  assert.notEqual(other.id,a.id);
  await review(a.id,'approve');
  assert.equal((await send()).status,'approved');
  assert.equal((await get(null,a.id)).review_note,'');
  assert.equal(await sql('select count(*)::int as result from warmth_market_submissions'),2);
  await sql('select public.warmth_market_delete($1,$2) as result',[guest,other.id]);
  await assert.rejects(send({user:guest}),/MARKET_GONE/);
  console.log('送審、權限、重送、審核、刪除通過。等待原有的每分鐘上限自然到期。');
  await wait(61_000);
  const v2 = await send({id:second,prev:a.id,version:'2',rights:'licensed'});
  assert.equal(v2.status,'pending');
  assert.equal((await get(null,a.id)).status,'approved');
  assert.equal((await get(owner,v2.id)).previous_id,a.id);
  assert.equal((await get(owner,v2.id)).rights,'licensed');
  const admin = await sql('select public.warmth_admin_market_get($1) as result',[v2.id]);
  assert.equal(admin.previous_version,'1');
  assert.equal(admin.rights,'licensed');
  assert.equal(admin.operation_id,undefined);
  await review(v2.id,'approve');
  assert.equal((await get(guest,v2.id)).previous_id,a.id);
  await review(a.id,'hide');
  assert.equal((await get(guest,v2.id)).previous_id,null);
  assert.equal((await get(owner,v2.id)).previous_id,a.id);
  assert.equal(await sql('select count(*)::int as result from warmth_market_submissions'),3);
  console.log('PostgreSQL 送審、授權與前版可見範圍通過');
} finally { await db.close(); }

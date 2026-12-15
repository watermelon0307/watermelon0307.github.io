// 使用記憶體內的 PostgreSQL，完全隔離於已部署的資料庫。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migration = name => readFile(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8');
const [original, upgrade] = await Promise.all([
  migration('20261202_warmth_billing.sql'),
  migration('20270105_warmth_feedback_request.sql')
]);
const table = original.match(/create table if not exists public\.warmth_feedback \([\s\S]*?\n\);/)[0];
const rollback = upgrade.match(/^-- (drop index if exists public\.warmth_feedback_request;)$/m)[1];
const db = new PGlite();
const user = '11111111-2222-3333-4444-555555555555';
const other = '11111111-2222-3333-4444-555555555556';
const request = 'a'.repeat(32);
const insert = owner => db.query(
  'insert into public.warmth_feedback(user_id, body, request_id) values ($1, $2, $3) on conflict(user_id, request_id) do nothing returning id',
  [owner, '測試回報', request]
);
const records = async () => (await db.query('select id, body, user_id, request_id from public.warmth_feedback order by id')).rows;
try {
  await db.exec('create schema auth; create table auth.users(id uuid primary key);');
  await db.query('insert into auth.users values ($1), ($2)', [user, other]);
  await db.exec(table);
  await db.query("insert into public.warmth_feedback(user_id, body) values ($1, '舊資料一'), ($1, '舊資料二')", [user]);
  await db.exec(upgrade);
  await db.exec(upgrade);
  assert.deepEqual((await records()).map(row => row.request_id), [null, null]);
  assert.equal((await insert(user)).rows.length, 1);
  assert.equal((await insert(user)).rows.length, 0);
  assert.equal((await insert(other)).rows.length, 1);
  await db.query("insert into public.warmth_feedback(user_id, body) values ($1, '舊版新增')", [user]);
  const before = await records();
  assert.equal(before.length, 5);
  await db.exec(rollback);
  assert.equal((await db.query("select to_regclass('public.warmth_feedback_request') as idx")).rows[0].idx, null);
  assert.deepEqual(await records(), before);
  await db.exec(upgrade);
  assert.equal((await insert(user)).rows.length, 0);
  assert.deepEqual(await records(), before);
  console.log('PostgreSQL 回報遷移重跑、舊資料、同帳號去重、跨帳號隔離、回滾與重新套用通過');
} finally {
  await db.close();
}

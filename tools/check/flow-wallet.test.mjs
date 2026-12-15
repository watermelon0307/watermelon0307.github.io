import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { makeHandler } from '../../supabase/functions/llm/index.ts'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const read = (name) => readFile(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8')
const base = await read('20261202_warmth_billing.sql')
const daily = await read('20261228_warmth_daily_coins.sql')
const user = randomUUID()
const env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'private',
  SUPABASE_ANON_KEY: 'anon',
  WARMTH_LLM_BASE: 'https://model.test/v1',
  WARMTH_LLM_KEY: 'test',
  WARMTH_MODEL_BASIC: 'test',
}
let reply = '好',
  calls = 0
const handler = makeHandler({ get: (k) => env[k] }, async (url, init) => {
  const u = new URL(url)
  if (u.pathname === '/auth/v1/user') return Response.json({ id: user })
  if (u.host === 'model.test') {
    calls++
    return Response.json({ choices: [{ message: { role: 'assistant', content: reply } }] })
  }
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const name = u.pathname.split('/').at(-1)
    assert.ok(['warmth_coins_spend', 'warmth_coins_refund'].includes(name))
    const a = JSON.parse(init.body)
    const keys = Object.keys(a)
    assert.ok(keys.every((k) => /^p_[a-z]+$/.test(k)))
    const r = await db.query(
      'select public.' + name + '(' + keys.map((k, i) => k + '=> $' + (i + 1)).join(',') + ') as value',
      Object.values(a),
    )
    return Response.json(r.rows[0].value)
  }
  return Response.json(u.pathname.endsWith('warmth_caps') ? [{ caps: { day_rc: 200 } }] : [])
})
const charge = (id) =>
  handler(
    new Request('https://db.test/functions/v1/llm/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: 'Bearer test',
        'content-type': 'application/json',
        origin: 'https://watermelon0307.github.io',
      },
      body: JSON.stringify({
        stream: false,
        max_tokens: 256,
        model: 'warmth-basic',
        messages: [{ role: 'user', content: 'abc' }],
        warmth: {
          k: 'flow-paid',
          p: 'chat',
          len: 'daily',
          ceiling: 100,
          owner: user,
          pay: 'once',
          id: 'wf' + id.repeat(32),
        },
      }),
    }),
  )
const balance = async () => Number((await db.query('select coins from warmth_wallets')).rows[0].coins)
try {
  await db.exec('create schema auth;create table auth.users(id uuid primary key)')
  for (const name of ['warmth_wallets', 'warmth_coin_tx']) {
    const src = base.slice(base.indexOf('create table if not exists public.' + name + ' ('))
    await db.exec(src.slice(0, src.indexOf(');') + 2))
    await db.exec(
      base
        .split('\n')
        .find((s) => s.startsWith('alter table public.' + name + ' add column if not exists bonus')),
    )
  }
  await db.exec(daily.slice(0, daily.indexOf('create or replace function public.warmth_task_claim')))
  await db.query('insert into auth.users values ($1)', [user])
  await db.query(
    "insert into warmth_wallets(user_id,coins,bonus,daily,daily_day) values ($1,500,80,60,(now() at time zone 'Asia/Taipei')::date)",
    [user],
  )
  const [a, b] = await Promise.all([charge('a'), charge('a')])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  assert.equal(calls, 1)
  assert.equal(await balance(), 455)
  assert.equal((a.ok ? a : b).headers.get('x-warmth-rc'), '45')
  reply = ''
  assert.equal((await charge('b')).status, 502)
  assert.equal(await balance(), 455)
  reply = 'a'.repeat(250)
  assert.equal((await charge('c')).status, 200)
  assert.equal((await charge('d')).status, 402)
  assert.equal(await balance(), 355)
  assert.equal(Number((await db.query('select sum(amount) as s from warmth_coin_tx')).rows[0].s), -145)
  console.log(
    'Isolated wallet SQL and handler passed: concurrent duplicate, daily credits, short/empty replies, balance and cap',
  )
} finally {
  await db.close()
}

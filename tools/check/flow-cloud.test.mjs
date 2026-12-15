import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { handler } from '../../supabase/functions/flow/index.ts'
import { chain } from '../../os/flow/graph.mjs'
import { validateCloud, executeCloud } from '../../os/flow/cloud.mjs'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const owners = [randomUUID(), randomUUID()]
const api = async (u, a, b = {}) =>
  (await db.query('select public.warmth_flow_api($1,$2,$3) as answer', [u, a, JSON.stringify(b)])).rows[0]
    .answer
const job = () => ({
  request: randomUUID(),
  due: new Date().toISOString(),
  period: 0,
  times: 1,
  version: 1,
  message: 'hello',
  graph: chain('daily', 'data', 'output'),
})
const tick = () => db.exec('select public.warmth_flow_tick()')
const ticket = async () =>
  (await db.query('select data from net.sent order by id desc limit 1')).rows[0].data.ticket
const run = handler(
  (k) =>
    ({
      SUPABASE_SERVICE_ROLE_KEY: 'server-only',
      SUPABASE_ANON_KEY: 'public',
      SUPABASE_URL: 'https://example.org',
    })[k],
  async (url, opts) => {
    if (url.endsWith('/user'))
      return Response.json({ id: owners[opts.headers.Authorization.includes('other') ? 1 : 0] })
    assert.ok(url.endsWith('rpc/warmth_flow_api'))
    assert.equal(opts.headers.apikey, 'server-only')
    const { p_user, p_action, p_body } = JSON.parse(opts.body)
    return Response.json(await api(p_user, p_action, p_body))
  },
)
const send = async (b, auth = '', origin = '') => {
  const r = await run(
    new Request('https://example.org', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { Authorization: 'Bearer ' + auth + '.a.b' } : {}),
        origin,
      },
      body: JSON.stringify(b),
    }),
  )
  return { status: r.status, ...(await r.json()) }
}
try {
  await db.exec(`create schema auth; create table auth.users(id uuid primary key); create role anon;create role authenticated;create role service_role;
 create schema net;create table net.sent(id serial primary key,data jsonb);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns void language sql as $$insert into net.sent(data) values(body);$$;
 create schema cron;create function cron.schedule(text,text,text) returns int language sql as $$select 1;$$;`)
  await db.query('insert into auth.users values ($1),($2)', owners)
  const sql = (await readFile(new URL('../../supabase/sql/flow.sql', import.meta.url), 'utf8')).replace(
    /^create extension .*$/gm,
    '',
  )
  await db.exec(sql)
  await db.exec(sql)
  await db.exec('set role authenticated')
  await assert.rejects(api(owners[0], 'list'), /permission denied/)
  await assert.rejects(tick(), /permission denied/)
  await assert.rejects(db.query('select * from warmth_flow_jobs'), /permission denied/)
  await db.exec('reset role;set role service_role')
  assert.deepEqual(await api(owners[0], 'list'), [])
  await db.exec('reset role')
  const j = job()
  for (const type of ['model', 'mcp', 'network', 'approval', 'memory', 'sendDevice', 'delay', 'character']) {
    assert.throws(() => validateCloud({ ...j, graph: chain('bad', type) }))
  }
  assert.throws(() => validateCloud({ ...j, message: 'Bearer badtoken123456' }))
  assert.equal((await executeCloud({}, true)).steps.length, 3)
  assert.equal((await send({ action: 'list' })).status, 401)
  assert.equal((await send({ action: 'submit', job: j }, 'test', 'https://evil.example')).status, 403)
  assert.equal((await send({ action: 'submit', job: { ...j, period: -1 } }, 'test')).status, 400)
  const { result } = await send({ action: 'submit', job: j, owner: owners[1] }, 'test')
  assert.equal(result.state, 'queued')
  assert.equal((await api(owners[0], 'submit', j)).id, result.id)
  assert.equal((await api(owners[0], 'submit', { ...j, message: 'new' })).error, 'conflict')
  assert.deepEqual((await send({ action: 'list' }, 'other')).result, [])
  assert.equal((await send({ action: 'cancel', id: result.id }, 'other')).status, 409)
  await tick()
  const t = await ticket()
  await tick()
  assert.equal((await db.query('select * from net.sent')).rows.length, 1)
  const dispatch = { action: 'dispatch', ticket: t }
  assert.equal((await send(dispatch, '', 'https://watermelon0307.github.io')).status, 403)
  assert.equal((await send(dispatch)).saved, true)
  assert.equal((await send(dispatch)).status, 403)
  assert.equal((await api(owners[0], 'list'))[0].state, 'done')
  assert.deepEqual((await api(owners[0], 'result', result)).outputs, ['hello'])
  assert.equal(await api(owners[1], 'result', result), null)
  assert.equal(await api(owners[0], 'erase', result), true)
  assert.deepEqual(await api(owners[0], 'list'), [])
  const recurring = await api(owners[0], 'submit', { ...job(), period: 1, times: 3 })
  await tick()
  const claim = await api(null, 'claim', { ticket: await ticket() })
  assert.equal(await api(owners[0], 'pause', recurring), true)
  assert.equal(await api(null, 'finish', { ...claim, status: 'done' }), false)
  assert.equal(await api(owners[0], 'resume', recurring), true)
  await tick()
  assert.equal((await send({ action: 'dispatch', ticket: await ticket() })).saved, true)
  const scheduled = (await api(owners[0], 'list'))[0]
  assert.equal(scheduled.remaining, 2)
  assert.equal(scheduled.state, 'queued')
  assert.ok(Date.parse(scheduled.due) > Date.now() + 82000000)
  await api(owners[0], 'stop')
  assert.equal((await api(owners[0], 'list'))[0].state, 'cancelled')
  if (process.env.FLOW_MOBILE_TEST)
    await (await import('./flow-browser.mjs')).cloudJourney({ run, owners, tick, ticket, send, db })
  for (let i = 0; i < 10; i++) assert.equal((await api(owners[1], 'submit', job())).state, 'queued')
  assert.equal((await api(owners[1], 'submit', job())).error, 'limit')
  await tick()
  const expiredTicket = await ticket()
  await db.exec(
    "update warmth_flow_jobs set updated_at=now()-interval '3 minutes',attempts=3 where state='running'",
  )
  await tick()
  assert.equal((await send({ action: 'dispatch', ticket: expiredTicket })).status, 403)
  assert.ok((await api(owners[1], 'list')).every((x) => x.state === 'failed'))
  await db.exec('delete from auth.users')
  assert.deepEqual(await api(owners[1], 'list'), [])
  await db.exec(
    'insert into warmth_flow_jobs(request_id,payload,due_at) values(gen_random_uuid(),\'{"probe":"clock"}\',now())',
  )
  await tick()
  assert.equal((await send({ action: 'dispatch', ticket: await ticket() })).saved, true)
  assert.equal(
    (await db.query('select state from warmth_flow_jobs where owner_id is null')).rows[0].state,
    'done',
  )
  console.log(
    'Flow cloud PostgreSQL and Edge handler passed: isolation, limits, single use, scheduling, cancellation, expiry, service probe',
  )
} finally {
  await db.close()
}

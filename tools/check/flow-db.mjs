// Throwaway socket-only cluster. Capture pg_net POSTs locally. No network
// or scheduler extension is permitted in this test harness.
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { handler } from '../../supabase/functions/flow/index.ts'
import { chain } from '../../os/flow/graph.mjs'

export const job = (patch = {}) => ({
  request: randomUUID(),
  due: new Date().toISOString(),
  period: 0,
  times: 1,
  version: 1,
  message: 'A test workflow',
  graph: chain('Task', 'time', 'output'),
  ...patch,
})
export async function disposable(run) {
  const host = process.env.PGHOST
  assert.ok(host?.startsWith('/') && !process.env.PGHOSTADDR && !process.env.PGSERVICE)
  const { Client } = await import(process.env.PG_MODULE || 'pg')
  const database = 'flow_' + randomUUID().replaceAll('-', '')
  const clients = []
  const connect = async (name = database) => {
    const c = new Client({ host, database: name, statement_timeout: 20000 })
    await c.connect()
    if (name === database) clients.push(c)
    return c
  }
  const admin = await connect('postgres')
  const owners = [randomUUID(), randomUUID()]
  try {
    const config = (await admin.query("select current_setting('listen_addresses') a,current_setting('data_directory') d")).rows[0]
    assert.equal(config.a, '')
    assert.equal(config.d, host + '/data')
    await admin.query('create database ' + database)
    const db = await connect()
    const sql = (await readFile(new URL('../../supabase/sql/flow.sql', import.meta.url), 'utf8'))
      .replace(/^create extension .*$/gm, '')
    const upgrade = () => db.query(sql)
    await db.query(`create schema auth; create table auth.users(id uuid primary key);
      create role anon; create role authenticated; create role service_role;
      create schema net; create table net.sent(id serial primary key, data jsonb);
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns void
      language sql as $$insert into net.sent(data) values(body);$$;
      create schema cron; create function cron.schedule(text,text,text) returns int language sql as $$select 1;$$;`)
    await db.query('insert into auth.users values ($1),($2)', owners)
    await upgrade()
    const api = async (owner, action, body = {}, con = db) =>
      (await con.query('select public.warmth_flow_api($1,$2,$3) answer', [owner,action,JSON.stringify(body)])).rows[0].answer
    const tick = async () => {
      await db.query('select public.warmth_flow_tick()')
      return (await db.query('delete from net.sent returning data')).rows.map(r => r.data)
    }
    const worker = handler(k => ({
      SUPABASE_SERVICE_ROLE_KEY: 'internal', SUPABASE_ANON_KEY: 'app', SUPABASE_URL:'https://flow.invalid',
    })[k] || '', async (url, opts) => {
      if (url.endsWith('/auth/v1/user')) {
        const u = ['Bearer first.test.a','Bearer second.test.b'].indexOf(opts.headers.Authorization)
        return u < 0 ? Response.json({}, {status:401}) : Response.json({id:owners[u]})
      }
      assert.equal(url, 'https://flow.invalid/rest/v1/rpc/warmth_flow_api')
      assert.equal(opts.headers.apikey, 'internal')
      const {p_user,p_action,p_body} = JSON.parse(opts.body)
      return Response.json(await api(p_user,p_action,p_body))
    })
    const send = async (owner, action, body = {}) => {
      const token = ['first.test.a','second.test.b'][owners.indexOf(owner)]
      const result = await worker(new Request('https://flow.invalid', { method:'POST',
        headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
        body:JSON.stringify({ action, ...body }),
      }))
      return {status:result.status, ...await result.json()}
    }
    await run({ db, owners, api, tick, send, connect, upgrade })
  } finally {
    await Promise.allSettled(clients.map(c => c.end()))
    try { await admin.query('drop database if exists '+database) }
    finally { await admin.end() }
  }
}

// PostgreSQL on an ephemeral private socket. No model, payment or network.
import assert from 'node:assert/strict'
import { randomUUID as id } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { withPostgres } from '../relay-test/postgres-fixture.mjs'

export async function withRoomDatabase(file, run) {
  await withPostgres([], async (db, connect) => {
    const dir = new URL('../../supabase/migrations/', import.meta.url)
    const load = async (url) => db.query(await readFile(url, 'utf8'))
    await load(new URL('stub-auth.sql', import.meta.url))
    for (const item of (await readdir(dir)).sort())
      if (item < file && /^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(item))
        await load(new URL(item, dir))
    const one = async (c, sql, ...args) => (await c.query(sql, args)).rows[0].v
    async function person(name) {
      const uid = id(),
        c = await connect()
      await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@test.invalid'])
      await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid])
      await c.query('set role authenticated')
      const call = (method, ...args) => {
        assert.match(method, /^[a-z_]+$/)
        return one(
          c,
          'select public.warmth_link_' +
            method +
            '(' +
            args.map((_, i) => '$' + (i + 1)).join(',') +
            ') as v',
          ...args,
        )
      }
      return { ...(await call('hello', name)), call, uid }
    }
    await run({ db, connect, person, one, load: () => load(new URL(file, dir)) })
  })
}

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
      if ((file === null || item < file) && /^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(item))
        try { await load(new URL(item, dir)) } catch (error) {
          // LINK_DRAFTS=1: several people edit the undeployed files at once; a half-written one is skipped, loudly.
          if (!process.env.LINK_DRAFTS || !/^202703[123]\d_/.test(item)) throw error
          await db.query('rollback'); console.log('⚠ skipped draft ' + item + ': ' + error.message)
        }
    const one = async (c, sql, ...args) => (await c.query(sql, args)).rows[0].v
    // A second device uses its own connection and the same test identity.
    async function session({uid}) {
      const c = await connect()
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
      return { c, call, uid }
    }
    async function person(name) {
      const uid = id()
      await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@test.invalid'])
      const {call} = await session({uid})
      return { ...(await call('hello', name)), call, uid }
    }
    // A null target exercises the latest Link schema without a separate
    // migration step. Upgrade tests can still inspect the previous version.
    await run({ db, connect, person, session, one, load: file === null ? undefined : () => load(new URL(file, dir)) })
  })
}

// Disposable local database only. Never use live Supabase credentials.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const quote = (s) =>
  s == null
    ? 'null'
    : "'" + (typeof s === 'object' ? JSON.stringify(s) : String(s)).replaceAll("'", "''") + "'";
export function fixture({ references = false } = {}) {
  assert.ok(
    !process.env.PGHOST ||
      ['localhost', '127.0.0.1', '::1'].includes(process.env.PGHOST) ||
      process.env.PGHOST.startsWith('/'),
  );
  const db = 'social_test_' + randomUUID().replaceAll('-', '');
  function run(input, name = db) {
    return execFileSync('psql', ['-qXAt', '-v', 'ON_ERROR_STOP=1', '-d', name], {
      encoding: 'utf8',
      stdio: 'pipe',
      input: 'set client_min_messages=warning;\n' + input,
    }).trim();
  }
  function drop() {
    run('drop database ' + db, 'postgres');
  }
  function as(uid, sql) {
    return run('set role authenticated; set request.jwt.claim.sub=' + quote(uid) + '; ' + sql);
  }
  function rpc(uid, fn, args = {}) {
    assert.match(fn, /^[a-z_]+$/);
    const params = Object.entries(args).map(([k, v]) => {
      assert.match(k, /^p_[a-z_]+$/);
      return (
        k +
        '=> ' +
        (['p_stars', 'p_viewers'].includes(k) && Array.isArray(v)
          ? 'array[' + v.map(quote).join(',') + ']::uuid[]'
          : quote(v))
      );
    });
    const raw = as(uid, 'select public.warmth_link_' + fn + '(' + params.join(',') + ');');
    return raw ? JSON.parse(raw) : null;
  }
  run('create database ' + db, 'postgres');
  try {
    const migration =
      read('../../supabase/migrations/20270314_warmth_social.sql') +
      read('../../supabase/migrations/20270315_warmth_social_feed.sql') +
      read('../../supabase/migrations/20270316_warmth_echo.sql') +
      read('../../supabase/migrations/20270317_warmth_interests.sql') +
      read('../../supabase/migrations/20270318_warmth_planets.sql') +
      read('../../supabase/migrations/20270319_warmth_orbit.sql') +
      read('../../supabase/migrations/20270320_warmth_stages.sql') +
      (references ? read('../../supabase/migrations/20270321_warmth_works.sql') : '') +
      read('../../supabase/migrations/20270322_warmth_meeting_signals.sql') +
      read('../../supabase/migrations/20270323_warmth_star_portraits.sql') +
      read('../../supabase/migrations/20270324_warmth_social_access.sql') +
      read('../../supabase/migrations/20270325_warmth_interest_catalog.sql') +
      (references ? read('../../supabase/migrations/20270326_warmth_reference_additions.sql') : '');
    run(
      read('../link-test/stub-auth.sql') +
        'create schema if not exists extensions;create extension if not exists pgcrypto with schema extensions;\n' +
        read('../../supabase/migrations/20270104_warmth_link.sql') +
        read('../../supabase/migrations/20270109_warmth_friends.sql') +
        migration +
        migration,
    );
    const [a, b, c] = ['朝日', '夕陽', '星辰'].map((nick) => {
      const uid = randomUUID();
      run('insert into auth.users(id) values (' + quote(uid) + ');');
      return { ...rpc(uid, 'hello', { p_nick: nick }), uid };
    });
    return { a, b, c, run, as, rpc, drop };
  } catch (e) {
    drop();
    throw e;
  }
}

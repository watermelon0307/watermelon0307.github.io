// 開一個用完就丟的 PostgreSQL、套用全部 migrations、開本機伺服器，然後一支一支跑 *.e2e.mjs。
//   node tools/social-test/run.mjs                    全部
//   node tools/social-test/run.mjs contacts chat      只跑檔名符合的
//   PART=2/4 node tools/social-test/run.mjs           分成四份、只跑第二份（上線前檢查同時開四台）
//   TEST_ARGS=--messages-only node tools/social-test/run.mjs tools/link-test/friends.e2e.mjs   寫路徑：別的資料夾裡要「本機 Supabase」的測試也能在這裡跑
//   UNTIL=20270304 node tools/social-test/run.mjs …   資料庫只裝到這一版：新的畫面遇到還沒更新的伺服器。檔案開頭寫「// until 20270304」的測試自己會這樣跑
// 需要 PG_BIN（pg_config --bindir）或已經有 PGHOST／PGPORT／PGUSER 可以建資料庫；PostgreSQL 不能用 root 開。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
const HERE = new URL('./', import.meta.url).pathname, REPO = join(HERE, '../..'), bin = process.env.PG_BIN || '', want = process.argv.slice(2);
const free = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number);
const paths = want.filter((w) => w.includes('/')).map((w) => resolve(w)), names = want.filter((w) => !w.includes('/')), args = (process.env.TEST_ARGS || '').split(' ').filter(Boolean);
const files = (want.length && !names.length ? [] : readdirSync(HERE).filter((f) => f.endsWith('.e2e.mjs') && (!names.length || names.some((w) => f.startsWith(w)))).sort().filter((_, i) => i % parts === part - 1).map((f) => join(HERE, f))).concat(paths);
if (!files.length) { console.error('沒有符合的測試'); process.exit(parts > 1 && !want.length ? 0 : 1); }   // 份數比檔案多：這一份沒事做，不算沒過
let dir = '', db = null, web = null; const env = { ...process.env };
const stop = () => { web?.kill(); if (db) { db.kill('SIGINT'); } if (dir) setTimeout(() => rmSync(dir, { recursive: true, force: true }), 500).unref(); };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
if (!env.PGHOST) {
  dir = mkdtempSync('/tmp/warmth-social-'); const data = join(dir, 'data');
  const made = spawnSync(join(bin, 'initdb'), ['-D', data, '--no-sync', '-U', 'warmth', '--auth-local=trust', '--auth-host=reject', '--locale=C', '--encoding=UTF8'], { encoding: 'utf8' }); if (made.status) throw new Error(made.stderr || String(made.error));
  Object.assign(env, { PGHOST: dir, PGPORT: '54418', PGUSER: 'warmth' });
  db = spawn(join(bin, 'postgres'), ['-D', data, '-k', dir, '-h', '', '-p', '54418', '-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off', '-c', 'max_connections=120'], { stdio: ['ignore', 'ignore', 'pipe'] });
  await new Promise((ok, no) => { let out = ''; const t = setTimeout(() => no(new Error('PostgreSQL 沒有開起來：' + out)), 20000); db.stderr.setEncoding('utf8'); db.stderr.on('data', (d) => { out = (out + d).slice(-3000); if (/ready to accept connections/.test(out)) { clearTimeout(t); ok(); } }); db.once('exit', () => { clearTimeout(t); no(new Error(out)); }); });
}
const psql = (name, file, sql) => { const r = spawnSync(join(bin, 'psql'), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', name, ...(file ? ['-f', file] : ['-c', sql])], { env, encoding: 'utf8' }); if (r.status) throw new Error((file || sql).slice(-80) + '\n' + r.stderr.slice(0, 600)); };
const NAME = 'warmth_social_' + process.pid; psql('postgres', '', `create database ${NAME} encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`); psql(NAME, join(HERE, 'supabase-stub.sql'));
const MIG = join(REPO, 'supabase/migrations'); // LINK_DRAFTS=1：好幾個人同時在寫的時候用。還沒上線的 202703xx 檔案寫到一半會套用失敗，跳過它、印出原因，其他人的測試照跑
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && (!env.UNTIL || x.slice(0, 8) <= env.UNTIL)).sort()) try { psql(NAME, join(MIG, f)); } catch (e) { if (!process.env.LINK_DRAFTS || !/^202703[123]\d_warmth_link_/.test(f)) throw e; console.log('⚠ 跳過寫到一半的 ' + f + '：' + String(e.message).split('\n').slice(1, 4).join(' ').slice(0, 400)); }
const W = await free(), A = await free(); Object.assign(env, { DEV_DB: NAME, WEB_PORT: String(W), API_PORT: String(A), LOCAL_WEB_URL: 'http://127.0.0.1:' + W, LOCAL_SUPABASE_URL: 'http://127.0.0.1:' + A, LOCAL_ANON_KEY: env.LOCAL_ANON_KEY || 'local-public' });
web = spawn(process.execPath, [join(HERE, 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { web.stdout.once('data', ok); web.once('exit', () => no(new Error('本機伺服器沒有開起來'))); });
let bad = 0;
for (const f of files) {
  const until = /^\/\/ until (\d{8})/m.exec(readFileSync(f, 'utf8'))?.[1], old = until && env.UNTIL !== until;   // 要舊資料庫的：另外開一套給它
  console.log('\n=== ' + f.split('/').pop()); const t = Date.now(), r = spawnSync(process.execPath, [...(old ? [join(HERE, 'run.mjs')] : []), f, ...args], { env: old ? { ...env, UNTIL: until, PART: '' } : env, stdio: 'inherit', timeout: 600000 }); console.log((r.status === 0 ? '✓ ' : r.signal ? '✗（被中斷 ' + r.signal + '）' : '✗ ') + f.split('/').pop() + '（' + Math.round((Date.now() - t) / 1000) + ' 秒）'); if (r.status !== 0) bad++;
}
if (process.env.PGHOST) { web.kill(); await new Promise((r) => setTimeout(r, 300)); psql('postgres', '', `drop database if exists ${NAME} with (force)`); }
console.log(bad ? `\n${bad} 支沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);

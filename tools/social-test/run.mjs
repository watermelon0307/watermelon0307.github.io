// 開一個用完就丟的 PostgreSQL、套用全部 migrations、開本機伺服器，然後一支一支跑 *.e2e.mjs。
//   node tools/social-test/run.mjs                    全部
//   node tools/social-test/run.mjs contacts chat      只跑檔名符合的
//   node tools/social-test/run.mjs 1/3                分成三份跑第一份（CI 三台同時，每台有自己的資料庫）
// 需要 PG_BIN（pg_config --bindir）或已經有 PGHOST／PGPORT／PGUSER 可以建資料庫；PostgreSQL 不能用 root 開。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { initLocaleSync } from '../relay-test/pg-locale.mjs';
const HERE = new URL('./', import.meta.url).pathname, REPO = join(HERE, '../..'), bin = process.env.PG_BIN || '', want = process.argv.slice(2).filter((x) => !/^\d+\/\d+$/.test(x)), [part, parts] = (process.argv.slice(2).find((x) => /^\d+\/\d+$/.test(x)) || '1/1').split('/').map(Number);
const free = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const files = readdirSync(HERE).filter((f) => f.endsWith('.e2e.mjs') && (!want.length || want.some((w) => f.startsWith(w)))).sort().filter((_, i) => i % parts === part - 1);
if (!files.length) { console.error('沒有符合的測試'); process.exit(1); }
let dir = '', db = null, web = null; const env = { ...process.env };
const stop = () => { web?.kill(); if (db) { db.kill('SIGINT'); } if (dir) setTimeout(() => rmSync(dir, { recursive: true, force: true }), 500).unref(); };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
if (!env.PGHOST) {
  dir = mkdtempSync('/tmp/warmth-social-'); const data = join(dir, 'data');
  const made = initLocaleSync((flags) => { rmSync(data, { recursive: true, force: true }); return spawnSync(join(bin, 'initdb'), ['-D', data, '--no-sync', '-U', 'warmth', '--auth-local=trust', '--auth-host=reject', ...flags], { encoding: 'utf8' }); }); if (made.status) throw new Error(made.stderr || String(made.error));
  Object.assign(env, { PGHOST: dir, PGPORT: '54418', PGUSER: 'warmth' });
  db = spawn(join(bin, 'postgres'), ['-D', data, '-k', dir, '-h', '', '-p', '54418', '-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off', '-c', 'max_connections=120'], { stdio: ['ignore', 'ignore', 'pipe'] });
  await new Promise((ok, no) => { let out = ''; const t = setTimeout(() => no(new Error('PostgreSQL 沒有開起來：' + out)), 20000); db.stderr.setEncoding('utf8'); db.stderr.on('data', (d) => { out = (out + d).slice(-3000); if (/ready to accept connections/.test(out)) { clearTimeout(t); ok(); } }); db.once('exit', () => { clearTimeout(t); no(new Error(out)); }); });
}
const psql = (name, file, sql) => { const r = spawnSync(join(bin, 'psql'), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', name, ...(file ? ['-f', file] : ['-c', sql])], { env, encoding: 'utf8' }); if (r.status) throw new Error((file || sql).slice(-80) + '\n' + r.stderr.slice(0, 600)); };
const NAME = 'warmth_social_' + process.pid; psql('postgres', '', `create database ${NAME} encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`); psql(NAME, join(HERE, 'supabase-stub.sql'));
const MIG = join(REPO, 'supabase/migrations'); for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort()) psql(NAME, join(MIG, f));
const W = await free(), A = await free(); Object.assign(env, { DEV_DB: NAME, WEB_PORT: String(W), API_PORT: String(A), LOCAL_WEB_URL: 'http://127.0.0.1:' + W, LOCAL_SUPABASE_URL: 'http://127.0.0.1:' + A });
env.LOCAL_FUNCTIONS ||= join(HERE, 'functions.mjs');   // Edge Function 用真的程式，只有模型是假的
env.MINI_PETS_GROW ||= join(HERE, 'grow.mjs');        // 農場收成那一步：把臨時資料庫往前撥一天
web = spawn(process.execPath, [join(HERE, 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { web.stdout.once('data', ok); web.once('exit', () => no(new Error('本機伺服器沒有開起來'))); });
let bad = 0;
for (const f of files) { console.log('\n=== ' + f); const t = Date.now(), r = spawnSync(process.execPath, [join(HERE, f)], { env, stdio: 'inherit', timeout: 600000 }); console.log((r.status ? '✗ ' : '✓ ') + f + '（' + Math.round((Date.now() - t) / 1000) + ' 秒）'); if (r.status !== 0) bad++; }
if (process.env.PGHOST) { web.kill(); await new Promise((r) => setTimeout(r, 300)); psql('postgres', '', `drop database if exists ${NAME} with (force)`); }
console.log(bad ? `\n${bad} 支沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);

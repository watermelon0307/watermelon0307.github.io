// 真人好友的資料庫測試一次跑完：開一個用完就丟的 PostgreSQL（私有 socket），同時跑幾支 *.sql.test.mjs，最後只印沒過的內容。
//   PG_BIN="$(pg_config --bindir)" node tools/link-test/run-sql.mjs                全部
//   PG_BIN="$(pg_config --bindir)" node tools/link-test/run-sql.mjs contacts chat  只跑這幾支
// PostgreSQL 不能用 root 開；套件 pg、@electric-sql/pglite 要先裝好（PG_MODULE 可以指到別處的 pg）。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, delimiter } from 'node:path';
const HERE = new URL('./', import.meta.url).pathname, bin = process.env.PG_BIN || '', want = process.argv.slice(2);
const files = readdirSync(HERE).filter((f) => f.endsWith('.sql.test.mjs') && (!want.length || want.includes(f.replace('.sql.test.mjs', '')))).sort();
if (!files.length) { console.error('沒有符合的測試'); process.exit(1); }
const dir = mkdtempSync('/tmp/warmth-sql-'), data = join(dir, 'data'), env = { ...process.env, PATH: (bin ? bin + delimiter : '') + process.env.PATH, PGHOST: dir, PGPORT: '54419', PGUSER: 'warmth', LC_ALL: 'C' };
delete env.PGHOSTADDR; delete env.PGSERVICE; delete env.PGPASSWORD; delete env.PGDATABASE;
const made = spawnSync(join(bin, 'initdb'), ['-D', data, '--no-sync', '-U', 'warmth', '--auth-local=trust', '--auth-host=reject', '--locale=C', '--encoding=UTF8'], { env, encoding: 'utf8' });
if (made.status) { console.error(made.stderr || String(made.error)); rmSync(dir, { recursive: true, force: true }); process.exit(1); }
const db = spawn(join(bin, 'postgres'), ['-D', data, '-k', dir, '-h', '', '-p', '54419', '-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off', '-c', 'max_connections=200'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
const stop = () => { db.kill('SIGINT'); rmSync(dir, { recursive: true, force: true }); }; process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
await new Promise((ok, no) => { let out = ''; const t = setTimeout(() => no(new Error('PostgreSQL 沒有開起來：' + out)), 20000); db.stderr.setEncoding('utf8'); db.stderr.on('data', (d) => { out = (out + d).slice(-3000); if (/ready to accept connections/.test(out)) { clearTimeout(t); ok(); } }); });
const run = (f) => new Promise((ok) => { const t = Date.now(), p = spawn(process.execPath, [join(HERE, f)], { env }); let out = ''; for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', (d) => { out += d; }); } const late = setTimeout(() => { out += '\n（超過 5 分鐘，停掉）'; p.kill('SIGKILL'); }, 300000); p.on('close', (code) => { clearTimeout(late); ok({ f, code, out, s: ((Date.now() - t) / 1000).toFixed(1) }); }); });
const queue = [...files], bad = [];
await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), files.length) }, async () => { while (queue.length) { const r = await run(queue.shift()); console.log((r.code ? '✗ ' : '✓ ') + r.f + '（' + r.s + ' 秒）'); if (r.code) bad.push(r); } }));
for (const r of bad) console.log('\n===== ' + r.f + '\n' + r.out.slice(-6000));
console.log(bad.length ? `\n${bad.length} 支沒過，共 ${files.length} 支` : `\n${files.length} 支全部通過`); process.exit(bad.length ? 1 : 0);

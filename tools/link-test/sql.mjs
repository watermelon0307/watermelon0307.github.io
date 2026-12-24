// 好友、聊天、小程式、朋友圈的資料庫測試一次跑完（四支同時，約一分鐘）。全部用臨時的本機 PostgreSQL，不連正式環境。
//   PG_BIN="$(pg_config --bindir)" node tools/link-test/sql.mjs            全部
//   PG_BIN="$(pg_config --bindir)" node tools/link-test/sql.mjs groups mini  只跑檔名符合的
// 不能用 root 執行（PostgreSQL 的限制）。舊的幾支要連既有的伺服器，這裡先開一個共用的給它們。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { initLocaleSync } from '../relay-test/pg-locale.mjs';

const HERE = new URL('./', import.meta.url).pathname, bin = process.env.PG_BIN || '', want = process.argv.slice(2);
const files = readdirSync(HERE).filter((f) => (/\.sql\.test\.mjs$/.test(f) || f === 'parity.test.mjs' || f === 'friends-upgrade.test.mjs') && (!want.length || want.some((w) => f.startsWith(w)))).sort();
if (!files.length) { console.error('沒有符合的測試'); process.exit(1); }

// 自己會開臨時資料庫的（withPostgres／withRoomDatabase）不用理；其他的給 PGHOST
const own = (f) => /withRoomDatabase|withPostgres/.test(readFileSync(join(HERE, f), 'utf8')), shared = files.filter((f) => !own(f));
let dir = '', server = null; const extra = {};
const stop = () => { server?.kill('SIGINT'); if (dir) rmSync(dir, { recursive: true, force: true }); server = null; dir = ''; };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
if (shared.length) {
  dir = mkdtempSync('/tmp/warmth-sql-'); const data = join(dir, 'data');
  const made = initLocaleSync((flags) => { rmSync(data, { recursive: true, force: true }); return spawnSync(join(bin, 'initdb'), ['-D', data, '--no-sync', '-U', 'warmth', '--auth-local=trust', '--auth-host=reject', ...flags], { encoding: 'utf8' }); });
  if (made.status !== 0) { console.error('PostgreSQL 開不起來：' + (made.stderr || made.error?.message || '')); process.exit(1); }
  server = spawn(join(bin, 'postgres'), ['-D', data, '-k', dir, '-h', '', '-p', '54419', '-c', 'fsync=off', '-c', 'max_connections=120'], { stdio: ['ignore', 'ignore', 'pipe'] });
  await new Promise((ok, no) => { let out = ''; const t = setTimeout(() => no(new Error('PostgreSQL 沒有開起來：' + out)), 20000); server.stderr.setEncoding('utf8'); server.stderr.on('data', (d) => { out = (out + d).slice(-4000); if (/ready to accept connections/.test(out)) { clearTimeout(t); ok(); } }); server.once('exit', () => { clearTimeout(t); no(new Error(out)); }); });
  Object.assign(extra, { PGHOST: dir, PGPORT: '54419', PGUSER: 'warmth', PATH: (bin ? bin + ':' : '') + process.env.PATH });
}

const bad = [], queue = [...files], most = Math.max(2, Math.min(4, cpus().length));
const one = (f) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, [join(HERE, f)], { env: { ...process.env, ...(own(f) ? {} : extra) }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', (d) => { out = (out + d).slice(-6000); }); }
  const timer = setTimeout(() => p.kill('SIGKILL'), 420000);   // 只防卡死：機器忙的時候，最長的那支要四分鐘
  p.once('close', (code) => { clearTimeout(timer); if (code) bad.push(f); console.log((code ? '✗ ' : '✓ ') + f + '（' + Math.round((Date.now() - t) / 1000) + ' 秒）' + (code ? '\n' + out : '')); done(); });
});
await Promise.all(Array.from({ length: most }, async () => { for (let f; (f = queue.shift());) await one(f); }));
console.log(bad.length ? `\n${bad.length} 支沒過：${bad.join('、')}` : `\n${files.length} 支資料庫測試全部通過`);
process.exit(bad.length ? 1 : 0);

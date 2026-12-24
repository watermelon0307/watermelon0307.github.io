// 一次跑完芝芝的測試：node tools/chizu-test/run.mjs [名稱的一部分…] [--jobs 3] [--shard 1/4] [--list]
// 每個檔案自己一個程序；量速度的（perf、speed）留到最後一個一個跑，免得互相拖慢。
// 沒過的會再跑一次：第二次過了仍會列出來（多半是等得不夠久），兩次都沒過才算失敗。
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const dir = import.meta.dirname, arg = process.argv.slice(2), opt = (n) => { const i = arg.indexOf('--' + n); return i < 0 ? null : arg.splice(i, 2)[1]; };
const jobs = +opt('jobs') || Math.max(1, Math.min(4, availableParallelism() - 1)), [no, of] = (opt('shard') || '1/1').split('/').map(Number), list = arg.includes('--list'), words = arg.filter((a) => !a.startsWith('--'));
const ALONE = /perf|speed/;
const LIMIT = +process.env.CHIZU_LIMIT || 240000;      // 一個檔案最多跑多久；機器上同時有很多人在跑時設長一點，排隊等瀏覽器也算在裡面
// 大的檔案通常跑得久：照大小輪流分，每一份的時間才差不多
const all = readdirSync(dir).filter((f) => f.endsWith('.test.mjs') && (!words.length || words.some((w) => f.includes(w)))).map((f) => ({ f, size: statSync(join(dir, f)).size })).sort((a, b) => b.size - a.size || (a.f < b.f ? -1 : 1)).filter((x, i) => i % of === no - 1).map((x) => x.f);
if (list) { console.log(all.join('\n')); process.exit(0); }

// node --test 底下還有一個真正在跑的行程，加上瀏覽器。只停外面那個，裡面的會一直占著瀏覽器的位子，所以整組一起停
const live = new Set(), group = (pid, sig) => { try { process.kill(-pid, sig); } catch { /* 已經結束了 */ } };
process.on('exit', () => { for (const pid of live) group(pid, 'SIGTERM'); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(1));
const run = (f) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, ['--test', '--test-reporter=tap', join(dir, f)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true }); live.add(p.pid); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const stop = setTimeout(() => { group(p.pid, 'SIGTERM'); setTimeout(() => group(p.pid, 'SIGKILL'), 3000).unref(); out += `\n(超過 ${LIMIT / 60000} 分鐘，停掉了)`; }, LIMIT);
  p.on('close', (code) => { clearTimeout(stop); live.delete(p.pid); done({ f, ok: code === 0, out, s: Math.round((Date.now() - t) / 1000), n: +(out.match(/^# pass (\d+)/m)?.[1] || 0) }); });
});
const why = (out) => { const l = out.split('\n'), keep = []; for (let i = 0; i < l.length; i++) if (/^\s*not ok/.test(l[i])) { keep.push(l[i].trim()); const e = l.slice(i, i + 40).findIndex((x) => /error:/.test(x)); if (e > 0) keep.push(...l.slice(i + e, i + e + 9).map((x) => '    ' + x.trim())); } return (keep.length ? keep.slice(0, 60) : l.slice(-25)).join('\n'); };

const bad = [], again = [], done = []; let count = 0;
async function one(f) {
  let r = await run(f); if (!r.ok) { const first = r; r = await run(f); if (r.ok) again.push({ f, why: why(first.out) }); else bad.push({ f, why: why(r.out) }); }
  count += r.n; done.push(f); console.log(`${r.ok ? '過' : '沒過'}　${String(done.length).padStart(3)}/${all.length}　${f.replace('.test.mjs', '')}　${r.n} 項　${r.s} 秒`);
}
const queue = all.filter((f) => !ALONE.test(f)); await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await one(queue.shift()); }));
for (const f of all.filter((x) => ALONE.test(x))) await one(f);
if (again.length) console.log('\n第二次才過：\n' + again.map((x) => `・${x.f}\n${x.why}`).join('\n'));
if (bad.length) { console.log('\n沒過：\n' + bad.map((x) => `・${x.f}\n${x.why}`).join('\n')); process.exitCode = 1; }
console.log(`\n${all.length} 個檔案、${count} 項；沒過 ${bad.length} 個檔案，第二次才過 ${again.length} 個`);

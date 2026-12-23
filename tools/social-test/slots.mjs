// 同時最多幾個瀏覽器（整台機器共用）：每個約 1 GB 記憶體，開太多會互相拖垮。
import { mkdirSync, openSync, closeSync, writeSync, readFileSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const DIR = join(tmpdir(), 'warmth-social-slots') + '/', MAX = +(process.env.BROWSER_SLOTS || 5); mkdirSync(DIR, { recursive: true });
let mine = null;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export async function take() {
  if (mine) return; const t0 = Date.now(); let told = false;
  for (;;) {
    for (let i = 0; i < MAX; i++) {
      const f = DIR + i;
      try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); mine = f; if (told) console.log('[slot] 等了 ' + Math.round((Date.now() - t0) / 1000) + ' 秒'); return; } catch (e) { if (e.code !== 'EEXIST') throw e; }
      try { const pid = +readFileSync(f, 'utf8'); if ((pid && !alive(pid)) || (!pid && Date.now() - statSync(f).mtimeMs > 5000)) unlinkSync(f); } catch { /* 別人剛清掉 */ }
    }
    if (!told) { told = true; console.log('[slot] 瀏覽器位子滿了，排隊中'); }
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
  }
}
export function give() { if (mine) { try { unlinkSync(mine); } catch { /* 已經沒了 */ } mine = null; } }
process.on('exit', give);

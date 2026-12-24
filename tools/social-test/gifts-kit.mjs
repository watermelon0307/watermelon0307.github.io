// gifts*.e2e.mjs 共用的幾件事：直接問資料庫、等一件事成立、擺好一櫃子的禮物、每一頁在四種樣子下檢查。
import { spawnSync } from 'node:child_process';
import { randomUUID as id } from 'node:crypto';
import { open, sleep } from './kit.mjs';
export * from './kit.mjs';
export { id };
export const sql = (q) => { const r = spawnSync((process.env.PG_BIN ? process.env.PG_BIN + '/' : '') + 'psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', process.env.DEV_DB, '-c', q], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
export const ok = (t) => console.log('✓ ' + t);
export const until = async (fn, what, ms = 20000) => { const t = Date.now(); for (;;) { if (await fn()) return; if (Date.now() - t > ms) throw new Error('等不到：' + what); await sleep(120); } };
/** 機器很忙的時候第一次開會超過時間：關掉再開一次。之後每一步也多等一點 */
export const enter = async (x, o) => { for (let i = 0; ; i++) try { await open(x, o); x.p.setDefaultTimeout(20000); return x; } catch (e) { await x.ctx?.close(); if (i > 2 || e.name !== 'TimeoutError') throw e; } };

const KINDS = ['record', 'orange', 'coffee', 'pen', 'postcard', 'scarf', 'candy', 'umbrella', 'cake', 'plant', 'ginkgo', 'camera', 'cocoa', 'novel', 'shell', 'lamp', 'ticket', 'globe', 'bookmark', 'teapot'], WRAPS = ['kraft-twine', 'grid-brick', 'bloom-cream', 'stripe-navy', 'night-cream', 'score-moss'];
let made = 0;
/** 送過、也拆過的 n 件，直接寫進資料庫（真的送有每天的上限）。送的人輪流，越後面越舊。回傳編號 */
export const put = (to, from, n, note = '') => { const ids = [], rows = []; for (let i = 0; i < n; i++, made++) { const g = id(), at = `now() - interval '${made * 2 + 1} days'`; ids.push(g); rows.push(`('${g}', '${id()}', '${from[made % from.length].me.id}', '${to.me.id}', '${KINDS[made % KINDS.length]}', '${note}', '${WRAPS[made % 6]}', 0, 'sent', ${at}, ${at}, ${at} + interval '40 minutes')`); } sql(`insert into public.warmth_link_gifts (id, client, sender, receiver, kind, note, wrap, price, state, made_at, sent_at, opened_at) values ${rows.join(',')}`); return ids; };

export const P = 'Profile.html';
const frame = async (x) => { for (let i = 0; i < 100; i++) { const f = x.frame(P); if (f) return f; await sleep(150); } throw new Error('沒有開 ' + P); };
/** 重新打開一頁（不留上一頁的狀態） */
export const go = async (x, hash, sel) => { await x.nav('Settings.html'); await x.nav(P + '#' + hash); let f = await frame(x); await f.evaluate(() => { location.reload(); }).catch(() => {}); await sleep(300); f = await frame(x); await f.waitForSelector(sel, { timeout: 20000 }); await sleep(400); return f; };
export const last = (f, sel) => f.locator('.so-view').last().locator(sel);
export const back = async (f) => { await last(f, '[aria-label="返回"]').click(); await sleep(420); };
/** 霧和夜、手機和平板各檢查一次（超出、切字、按不到、對比），記在 bad。換色調、換大小要一點時間，機器忙的時候更久：看定下來以後的樣子 */
export const bad = [];
export const look = async (x, name) => {
  for (const [w, h] of [[390, 844], [820, 1180]]) { await x.size(w, h); for (const t of ['mist', 'night']) { await x.tone(t); let r = []; for (let i = 0; i < 5; i++) { r = await x.audit(P); if (!r.length) break; await sleep(500); } if (r.length) bad.push([name, w, t, ...r]); } }
  await x.tone('mist'); await x.size(390, 844);
};

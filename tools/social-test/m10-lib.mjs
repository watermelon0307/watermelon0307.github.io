// m10（共享空間、默契問答、AI 主持人）的測試共用：開頁、等對方那邊自己更新、確定藏起來的字沒有送到裝置上。
import { randomUUID } from 'node:crypto';
import { sleep, open } from './kit.mjs';
export const F = (x) => x.frame('Mini.html');
/** 最上面那一頁、最上面那張面板 */
export const top = (x) => F(x).locator('.so-view:not([inert])').last(), panel = (x) => F(x).locator('.so-sheet').last();
export const tap = async (x, name, o = {}) => { await (o.in || top(x)).getByRole(o.role || 'button', { name, exact: typeof name === 'string' && o.exact !== false }).first().click(); await sleep(o.ms ?? 160); };
export const check = (ok, what, more = '') => { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)) + '）' : '')); console.log('  ✓ ' + what); };
/** 一直問到成立為止 */
export async function until(what, fn, ms = 14000) { const t = Date.now(); let last = ''; for (;;) { try { const v = await fn(); if (v) { console.log('  ✓ ' + what); return v; } } catch (e) { last = String(e.message || e).split('\n')[0]; } if (Date.now() - t > ms) throw new Error('沒有等到：' + what + (last ? '（' + last + '）' : '')); await sleep(120); } }
export const text = (x) => top(x).innerText();
export const sees = (x, words, what, ms) => until(what || x.nick + '看得到「' + words + '」', async () => (await text(x)).includes(words), ms);
/** 開外殼。整台機器很忙的時候第一次常常來不及，再試一次。伺服器說過的每一句都留著，最後查有沒有不該送來的字 */
export async function start(a, o) { for (let i = 0; ; i++) { try { await open(a, o); break; } catch (e) { if (i > 1 || e.name !== 'TimeoutError') throw e; await a.ctx?.close().catch(() => {}); } } a.heard = []; a.ctx.on('response', (r) => { if (/\/rpc\//.test(r.url())) a.heard.push(r.text().catch(() => '')); }); return a; }
export async function go(x, room, app, item) { await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '') + '&n=' + randomUUID().slice(0, 6)); await until(x.nick + '打開了 ' + app, async () => (await F(x)?.locator('.so-view:not([inert]) .so-in > *').count()) > 0 && !(await top(x).locator('.so-wait').count()), 25000); await sleep(420); }
export const back = async (x, n = 1) => { for (let i = 0; i < n; i++) { await F(x).evaluate(() => window.WOS.handleBack()); await sleep(420); } };
export const more = async (x, name) => { await tap(x, '更多'); await F(x).getByRole('menuitem', { name }).click(); await sleep(260); };
export const put = async (p, room, app, kind, item, id = randomUUID(), ver = null) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: ver })).item;
export const items = async (p, room, app, kind) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !x.gone && (!kind || x.kind === kind));
export const mark = (p, id, kind, value = true) => p.rpc('mini_mark', { p_id: id, p_kind: kind, p_value: value });
export async function refused(p, what) { try { await p; } catch (e) { console.log('  ✓ ' + what); return e; } throw new Error('應該要被擋下來：' + what); }
/** 這幾個字沒有出現在：畫面、這台裝置存的東西、伺服器送來的任何一個回應 */
export async function never(x, words, what) {
  const kept = await x.p.evaluate(async () => { const out = [JSON.stringify(localStorage)]; for (const d of (await indexedDB.databases?.()) || []) { const db = await new Promise((ok, no) => { const r = indexedDB.open(d.name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); for (const s of db.objectStoreNames) out.push(JSON.stringify(await new Promise((ok, no) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }))); db.close(); } return out.join('\n'); });
  const heard = (await Promise.all(x.heard)).join('\n'), shown = await F(x).evaluate(() => document.documentElement.outerHTML);
  for (const w of words) for (const [k, s] of [['畫面', shown], ['裝置裡存的', kept], ['伺服器送來的', heard]]) if (s.includes(w)) throw new Error('不該出現在' + k + '：「' + w + '」（' + what + '）');
  check(heard.length > 0, what);
}
export const PAD = [[390, 844], [820, 1180]];
/** 這個畫面在這幾種色調、大小下的檢查都要是空的。提示條會蓋住底下，等它自己消失 */
export async function clean(x, what, { tones = ['mist', 'night'], sizes = [null], shot = '' } = {}) {
  await F(x).waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 12000 }).catch(() => {}); await sleep(200);
  for (const size of sizes) { if (size) await x.size(...size); for (const t of tones) { await x.tone(t); let bad = await x.audit('Mini.html'); for (let i = 0; bad.length && i < 3; i++) { await sleep(500); bad = await x.audit('Mini.html'); } if (shot) await x.shot(shot + '-' + (size ? size[0] : 390) + '-' + t); if (bad.length) throw new Error(what + '（' + t + (size ? ' ' + size[0] : '') + '）檢查出：' + JSON.stringify(bad)); } }
  await x.tone('mist'); if (sizes.some(Boolean)) await x.size(390, 844); console.log('  ✓ ' + what + '，檢查沒有問題');
}
/** 出錯的時候留下每個人的畫面 */
export const guard = (name, ...people) => { const stop = async (e) => { console.log('✗', e.message, (e.stack || '').split('\n').find((l) => /m10.*e2e/.test(l)) || ''); for (const [i, x] of people.entries()) await x.shot?.(name + '-fail-' + i).catch(() => {}); process.exit(1); }; process.on('uncaughtException', stop); process.on('unhandledRejection', stop); };
export const fine = (...people) => { for (const x of people) check(!x.errors.length, x.nick + '那邊沒有程式錯誤', x.errors.join('；')); };

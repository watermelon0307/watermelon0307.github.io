// 拿檔案：把一段一段接回來。小的留在這台裝置，下次不用再下載；一次好幾個就打包成 ZIP。
import { rpc, cache } from '../../social/net.mjs';
import { vault, blobURL, save } from '../../social/media.mjs';
import { hand, zipper } from '../notes/hand.mjs';
import { mimeOf, look, apart, split } from './model.mjs';

const memo = new Map(), wait = (ms) => new Promise((r) => setTimeout(r, ms));   // 版本編號 → { p:Promise<Blob>, n:大小 }，最多留 80 MB
const bytes = (data) => { const bin = atob(data.slice(data.indexOf(',') + 1)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const kept = () => cache('files.kept');
function remember(id, p, n) { memo.delete(id); memo.set(id, { p, n }); let all = 0; for (const x of memo.values()) all += x.n; for (const [k, x] of memo) { if (all < 8e7 || k === id) break; memo.delete(k); all -= x.n; } return p; }
async function keep(id, b) { await vault.set('blob', 'f:' + id, { b, at: Date.now() }); const list = [id, ...(kept().get() || []).filter((x) => x !== id)]; for (const old of list.slice(24)) vault.del('blob', 'f:' + old); kept().set(list.slice(0, 24)); }
async function part(id, signal) { for (let i = 0; ; i++) { if (signal?.aborted) throw Object.assign(new Error('停了'), { code: 'CANCEL' }); try { return bytes((await rpc('mini_blob', { p_id: id }, AbortSignal.timeout?.(120000))).data); } catch (e) { if (e.code !== 'NET' || i >= 2) throw e; await wait(800 * (i + 1)); } } }
/** 一整版的內容（Blob）。onpart(幾段, 共幾段) */
export function whole(v, onpart, signal) {
  const hit = memo.get(v.id); if (hit) return remember(v.id, hit.p, hit.n);
  const p = (async () => {
    const old = await vault.get('blob', 'f:' + v.id); if (old?.b) return old.b; const ids = v.data.p || [], bits = Array(ids.length); let n = 0, at = 0; onpart?.(0, ids.length);
    await Promise.all(Array.from({ length: Math.min(3, ids.length) }, async () => { for (let i; (i = at++) < ids.length;) { bits[i] = await part(ids[i], signal); onpart?.(++n, ids.length); } }));
    const b = new Blob(bits, { type: mimeOf(v.title) }); if (v.data.s && b.size !== v.data.s) throw new Error('這個檔案少了一部分，請放的人再放一次。'); if (b.size < 6e6) keep(v.id, b); return b;
  })();
  p.catch(() => memo.delete(v.id)); return remember(v.id, p, v.data.s || 0);
}
export const near = (v) => memo.has(v.id);   // 已經在手上，不用再等
/** 給 <img>、<audio>、<video> 的網址。只有認得的圖片、聲音、影片才給，網頁類的一律不給 */
const urls = new Map();
export async function urlOf(v, onpart, signal) { const old = urls.get(v.id); if (old) return old; const k = look(v.title, v.data.m); if (!['image', 'sound', 'film'].includes(k.view)) throw new Error('這種檔案要下載之後才能打開。'); const u = URL.createObjectURL(await whole(v, onpart, signal)); urls.set(v.id, u); if (urls.size > 24) { const [id, x] = urls.entries().next().value; urls.delete(id); setTimeout(() => URL.revokeObjectURL(x), 60000); } return u; }
export const thumbOf = (f) => (f.v.data.t ? () => blobURL(f.v.data.t) : null);

/** 存到這台裝置。已經在手上的直接存，不然先準備好再按一次 */
export async function takeOne(app, f, v = f.v) {
  const name = v === f.v ? f.name : f.base + '（第 ' + (f.vs.length - f.vs.indexOf(v)) + ' 版）' + (split(v.title)[1] ? '.' + split(v.title)[1] : '');
  if (near(v)) { await save(await whole(v), name, 'application/octet-stream'); return; }
  hand(app, name, async (step, signal) => [[await whole(v, step, signal), name]], { cls: 'files-hand', doing: '正在拿檔案', quick: true });
}
export async function takeMany(app, list, name) {
  if (list.length === 1) { await takeOne(app, list[0]); return; }
  hand(app, '打包 ' + list.length + ' 個檔案', async (step, signal) => {
    const F = await zipper(), names = apart(list.map((f) => f.name)), out = {}, all = list.reduce((n, f) => n + (f.v.data.p?.length || 0), 0); let n = 0; step(0, all);
    for (const [i, f] of list.entries()) { let had = 0; const b = await whole(f.v, (k) => { n += k - had; had = k; step(n, all); }, signal); out[names[i]] = [new Uint8Array(await b.arrayBuffer()), { level: 0, mtime: new Date(f.at) }]; }
    return [[new Blob([F.zipSync(out)], { type: 'application/zip' }), name + '.zip']];
  }, { cls: 'files-hand', doing: '正在拿檔案', quick: true });
}

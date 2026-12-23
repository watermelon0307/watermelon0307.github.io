// 帶出去：小說存成文字檔、Markdown、排版好的長圖；設定稿存成一張圖或文字；漫畫一頁一張或接成長圖。
import { h, time } from '../social/kit.mjs';
import { save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { Pack, safe } from '../social/pack.mjs';
import { text, sheetText, paras, cn } from './cowrite-model.mjs';
import { authors, picURL, okColor } from './cowrite-kit.mjs';
import { FIELDS } from './cowrite-oc.mjs';
import { render, blobOf } from './draw-render.mjs';

const TALL = 4400, who = (app, ids) => ids.map((p) => (p === app.me ? app.room.me?.nickname || '我' : app.room.nameOf(p))), day = () => time.fullDate(Date.now());
const kept = async (app, blob, file, type) => { if (await save(blob, file, type)) app.toast('已匯出'); };
/** 幾張圖：一張就直接存，很多張包成一個 zip */
async function give(app, blobs, title, ext = 'png') {
  if (blobs.length === 1) return kept(app, blobs[0], safe(title) + '.' + ext, blobs[0].type); const z = new Pack(); for (const [i, b] of blobs.entries()) z.add(String(i + 1).padStart(3, '0') + '.' + ext, new Uint8Array(await b.arrayBuffer())); return kept(app, z.blob(), safe(title) + '.zip', 'application/zip');
}
const stageOff = async (app, el, fn) => { app.stage.root.append(el); try { await document.fonts?.ready; await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))); return await fn(); } finally { el.remove(); } };

export async function exportStory(app, w, line) {
  const k = await app.stage.choose({ title: '匯出', items: [{ id: 'pic', icon: 'image', title: '長圖' }, { id: 'txt', icon: 'file-text', title: '文字檔' }, { id: 'md', icon: 'hash', title: 'Markdown' }] }); if (!k) return; const by = who(app, authors(app, w)), title = w.title || '未命名';
  await app.run(async () => {
    if (k !== 'pic') return kept(app, new Blob([text(w, line, by, k === 'md')], { type: k === 'md' ? 'text/markdown' : 'text/plain' }), safe(title) + '.' + k, k === 'md' ? 'text/markdown' : 'text/plain');
    app.toast('正在排版…'); const bits = [], out = []; let no = 0; if (w.body.trim()) bits.push(h('div.intro', paras(w.body).map((t) => h('p', t)))); for (const { p } of line) { if (p.title) bits.push(h('h2', h('small', '第' + cn(++no) + '章'), p.title)); for (const t of paras(p.body)) bits.push(h('p', t)); }
    const page = (first) => h('div.cw-print', { 'aria-hidden': 'true', 'data-no-hans': '' }, first && h('header', h('h1', title), h('span', by.join('　')))); let at = page(true), n = 0; app.stage.root.append(at);
    const shut = async (last) => { if (last && w.state === 'done') at.append(h('p.end', '完')); at.append(h('footer', h('span', title), h('span', day()))); out.push(await snap(at, { scale: 2.5 })); at.remove(); };
    try { await document.fonts?.ready; for (const b of bits) { at.append(b); if (++n > 1 && at.offsetHeight > TALL) { b.remove(); await shut(false); at = page(false); n = 1; app.stage.root.append(at); at.append(b); } } await shut(true); } finally { at.remove(); }
    await give(app, out, title);
  })();
}

export async function exportOc(app, art, w, rel, tale) {
  const k = await app.stage.choose({ title: '匯出', items: [{ id: 'pic', icon: 'image', title: '設定圖' }, { id: 'md', icon: 'file-text', title: '文字' }] }); if (!k) return; const D = w.data, title = w.title || '未命名';
  await app.run(async () => {
    if (k === 'md') return kept(app, new Blob([sheetText(w, FIELDS, rel, tale)], { type: 'text/markdown' }), safe(title) + '.md', 'text/markdown');
    app.toast('正在排版…'); const urls = []; for (const p of (D.pics || []).slice(0, 5)) urls.push(await picURL(art, p).catch(() => null)); const pics = urls.filter(Boolean), short = FIELDS.filter((f) => f[2] && D[f[0]]);
    const el = h('div.cw-print.oc', { 'aria-hidden': 'true', 'data-no-hans': '' }, h('div.top', pics[0] && h('img', { src: pics[0] }), h('div', h('h1', title), short.length > 0 && h('dl', short.map(([k, t]) => h('div', h('dt', t), h('dd', D[k])))), D.pal?.length > 0 && h('div.pal', D.pal.map((c) => h('span', h('i', { style: { background: okColor(c.c) } }), c.n || okColor(c.c).toUpperCase()))))),
      pics.length > 1 && h('div.more', pics.slice(1).map((src) => h('img', { src }))), FIELDS.filter((f) => !f[2] && D[f[0]]).map((f) => h('section', h('h3', f[1]), paras(D[f[0]]).map((t) => h('p', t)))), rel.length > 0 && h('section', h('h3', '關係'), rel.map((p) => h('p', h('b', p.title), p.body && '　' + p.body.replace(/\n+/g, ' ')))),
      tale.length > 0 && h('section', h('h3', '小故事'), tale.map((p) => [p.title && h('h4', p.title), paras(p.body).map((t) => h('p', t))])), h('footer', h('span', who(app, authors(app, w)).join('　')), h('span', day())));
    const b = await stageOff(app, el, () => snap(el, { scale: el.offsetHeight > 6000 ? 1.5 : el.offsetHeight > 3600 ? 2 : 2.5 })); await give(app, [b], title);
  })();
}

export async function exportComic(app, art, w, pages) {
  const k = await app.stage.choose({ title: '匯出', items: [{ id: 'each', icon: 'files', title: '一頁一張' }, { id: 'long', icon: 'image', title: '接成長圖', sub: '從上往下讀' }] }); if (!k) return;
  await app.run(async () => {
    app.toast('正在整理 ' + pages.length + ' 頁…', { ms: 60000 }); const list = pages.map((p) => art.item(p.data.canvas)).filter(Boolean); if (!list.length) throw Object.assign(new Error('這幾頁的畫讀不到'), { code: 'LOCAL' }); const out = [];
    if (k === 'each') { for (const x of list) out.push(await blobOf(await render(x))); return give(app, out, w.title || '漫畫'); }
    // 手機的畫布有大小上限：長圖用 1080 寬，每十頁一張
    for (let i = 0; i < list.length; i += 10) { const l = list.slice(i, i + 10), W = 1080, hs = l.map((x) => Math.round(W * x.data.h / x.data.w)), c = document.createElement('canvas'); c.width = W; c.height = hs.reduce((a, b) => a + b, 0); const g = c.getContext('2d'); let y = 0; for (const [n, x] of l.entries()) { const p = await render(x); g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, y, W, hs[n]); p.width = 1; y += hs[n]; } out.push(await blobOf(c, 'image/jpeg', .9)); }
    return give(app, out, w.title || '漫畫', 'jpg');
  })();
}

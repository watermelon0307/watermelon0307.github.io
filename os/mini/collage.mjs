// 回憶拼貼：把照片拼成一張紙，兩個人可以同時拼。
//   collage { title, data: { f 版面, bg 底紙, tpl 用了哪個版型, day 日期, 'e:編號': 紙上的東西…, cover: { b 縮圖, h 內容指紋 } } }，標記 here＝正在動哪一樣
//   元素長什麼樣見 collage/paint.mjs；給別的小程式用：renderCollage(app, item, px) → 畫布
import { h, icon, iconBtn, btn, segmented, css, time, pic } from '../social/kit.mjs';
import { blobURL } from '../social/media.mjs';
import { openEditor, ctxOf, nameOf, frozen, render } from './collage/editor.mjs';
import { FORMATS, PAPERS, paintSheet, paintBack, printOf, ratio } from './collage/paint.mjs';
import { fits, compose } from './collage/layouts.mjs';
import { layoutSwatch, swatch } from './collage/tray.mjs';
import { drawArt, artOf } from './collage/art.mjs';
import { choosePhotos, photoImg } from './collage/photos.mjs';
import { newId } from './collage/desk.mjs';

css(import.meta.url, './collage.css');
export const renderCollage = render;
const prints = new Map(), print = (x) => { const c = prints.get(x.id); if (c && c.ver === x.ver && c.data === x.data) return c.h; const n = { ver: x.ver, data: x.data, h: printOf(x.data) }; prints.set(x.id, n); return n.h; };
const blank = (x) => !Object.keys(x.data).some((k) => k.startsWith('e:'));

/** 一張紙的樣子：有存過縮圖就用，內容變過就在這台裝置上重畫一張 */
function face(x, w) {
  const h1 = print(x), H = Math.round(w * ratio(x.data)), c = x.data.cover;
  if (c?.b && c.h === h1) return pic(() => blobURL(c.b), { key: 'c' + c.b, ratio: 1 / ratio(x.data) });
  return h('span.cl-face', { key: 'f' + h1, style: { aspectRatio: String(w / H) } }, swatch('F' + x.id + h1, w, H, async (cv, g) => { const o = await paintSheet(x.data, cv.width, (b) => photoImg(b).catch(() => null)); g.drawImage(o, 0, 0, cv.width, cv.height); o.width = 1; }, 'fill'));
}

function shelf(app) {
  const s = app.store, ro = frozen(app); let shown = 24;
  return app.page((v) => {
    v.title('回憶拼貼', { sub: app.room.title }); v.el.classList.add('cl-shelf');
    v.right(ro ? null : iconBtn('plus', '拼一張新的', () => start(app)), app.more(() => [!ro && { icon: 'file', label: '開一張空白的紙', run: () => bare(app) }].filter(Boolean)));
    v.draw(() => {
      const all = s.list('collage').sort((a, b) => b.changed - a.changed), W = v.body.clientWidth || app.stage.root.offsetWidth, n = W >= 1000 ? 4 : W >= 640 ? 3 : 2, pad = W >= 640 ? 28 : 20, gap = W >= 640 ? 28 : 20, w = Math.floor((W - pad * 2 - gap * (n - 1)) / n);
      if (!all.length) return none(app, ro);
      const cols = Array.from({ length: n }, () => ({ h: 0, list: [] })), into = (H, node) => { const c = cols.reduce((a, b) => (b.h < a.h - 1 ? b : a)); c.list.push(node); c.h += H; };
      if (!ro) into(w * 1.2, h('button.cl-new', { key: 'new', onclick: () => start(app) }, h('span', { style: { aspectRatio: '1 / 1.12' } }, h('i'), h('i'), h('i'), h('i'), icon('image-plus')), h('b', '拼一張新的')));
      for (const x of all.slice(0, shown)) into(w * ratio(x.data) + 62, h('button.cl-leaf', { key: x.id, onclick: () => openEditor(app, x.id) }, face(x, w), h('b.so-clip2', { 'data-no-hans': '' }, nameOf(app, x)), h('small', { 'data-no-hans': '' }, who(app, x))));
      return h('div.cl-wall', { style: { '--gap': gap + 'px', '--side': pad + 'px' } }, cols.map((c, i) => h('div.col', { key: i }, c.list)), all.length > shown && h('div.more', btn('再看一些', () => { shown += 24; v.redraw(); }, { kind: 'text' })));
    });
  });
}
/** 「小棠昨天改過」 */
const who = (app, x) => { const p = x.editor || x.author, t = time.ago(x.changed); return (p === app.me ? '我' : app.room.nameOf(p)) + (/^\d/.test(t) ? ' ' : '') + t + (x.ver > 1 ? '改過' : '做的'); };

/** 還沒有半張的時候：一張留好位置的紙 */
function none(app, ro) {
  const paper = swatch('none', 262, 330, async (c, g) => { const k = c.width / 1000; g.scale(k, k); paintBack(g, 1260, { c: PAPERS[1][0], p: 'press' }); const art = (id, x, y, w, r, tint, long) => { const a = artOf(id), f = long ? 1 : w / a.w, H = long ? a.h : a.h * f; g.save(); g.translate(x, y); g.rotate(r * Math.PI / 180); g.translate(-w / 2, -H / 2); g.scale(f, f); drawArt(g, a, { c: tint, w: long ? w : a.w, k: k * f, q: 4, turn: r * Math.PI / 180 }); g.restore(); };
    for (const [x, y, w, H] of [[100, 170, 480, 560], [420, 800, 470, 330]]) for (const [cx, cy, r] of [[x, y, 0], [x + w, y, 90], [x + w, y + H, 180], [x, y + H, 270]]) art('tl-corner', cx + (r === 0 || r === 270 ? 26 : -26), cy + (r < 180 ? 26 : -26), 74, r, '#C3A079');
    art('pl-cosmos', 775, 420, 270, 12, '#D693AE'); art('tp-check', 340, 160, 210, -4, '#CB9279', true); }, 'sheet');
  return h('div.cl-none', { key: 'none' }, paper, h('h2', '把照片拼成一張'), h('p', '先挑照片，再挑一個排好的版型。之後兩個人都能搬、能貼、能寫。'), !ro && btn('挑照片', () => start(app), { kind: 'main', icon: 'image-plus' }));
}

const isoOf = (t) => { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function start(app) { const list = await choosePhotos(app, { max: 16, title: '挑照片', ok: '接著挑版型' }); if (list.length) pickLayout(app, list); }
async function bare(app) { try { const p = app.store.add('collage', { data: { f: 'tall', bg: { c: PAPERS[1][0], p: '' }, day: isoOf() } }); openEditor(app, p.id, { hello: true }); await p; } catch (e) { app.stage.fail(e); } }

/** 用挑好的照片，把合用的版型都排給你看 */
function pickLayout(app, photos) {
  const day = isoOf([...photos].map((p) => p.at || Date.now()).sort((a, b) => a - b)[photos.length >> 1]), fake = { title: '', data: { day }, made: Date.now() }, ctx = ctxOf(app, fake); let f = photos.length > 9 && !fits('tall', photos.length).length ? 'square' : 'tall', busy = false;
  app.push((v) => {
    v.title('挑一個版型'); v.el.classList.add('cl-shelf'); const make = async (tpl) => {
      if (busy) return; busy = true;
      try { const see = new Map(); await Promise.all(photos.map(async (p) => see.set(p.b, await photoImg(p.b).catch(() => null)))); const data = Object.assign({ day }, compose(null, tpl, photos, ctx, { see: (b) => see.get(b), id: newId })), p = app.store.add('collage', { data }); v.close(); openEditor(app, p.id, { hello: true }); await p; } catch (e) { app.stage.fail(e); } finally { busy = false; }
    };
    v.draw(() => {
      const W = v.body.clientWidth || app.stage.root.offsetWidth, wide = W >= 640, n = f === 'post' ? (wide ? 2 : 1) : f === 'strip' ? (wide ? 5 : 3) : wide ? 4 : 2, pad = wide ? 28 : 20, gap = 20, w = Math.floor((W - pad * 2 - gap * (n - 1)) / n), list = fits(f, photos.length);
      return [h('div', { key: 'f', style: { padding: '0 ' + pad + 'px' } }, segmented(Object.entries(FORMATS).map(([k, x]) => [k, x.name]), f, (k) => { f = k; v.body.scrollTop = 0; v.redraw(); }, { label: '紙的形狀' })),
        list.length ? h('div.cl-plans', { key: 'g' + f, style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gap: '24px ' + gap + 'px', padding: '20px ' + pad + 'px 0' } }, list.map((t) => h('button.cl-plan', { key: t.id, onclick: () => make(t), 'aria-label': '用「' + t.name + '」' }, layoutSwatch(t, photos, ctx, { w }), h('span', t.name))))
          : h('p.cl-say', { style: { padding: '32px ' + pad + 'px' } }, '這個形狀放不下 ' + photos.length + ' 張照片，換一個形狀看看。')];
    });
  });
}

export default {
  async open(app, item) {
    shelf(app); if (!item) return; const x = app.store.get(item); if (x) openEditor(app, item, { instant: true }); else app.toast('那一張拼貼已經拿掉了');
  },
  brief(app) { const l = app.store.list('collage').filter((x) => !blank(x)).sort((a, b) => b.changed - a.changed); return l.length ? l.length + ' 張，最近是「' + nameOf(app, l[0]) + '」' : '還沒有拼貼'; }
};

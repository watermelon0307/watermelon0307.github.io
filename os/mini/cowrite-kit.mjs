// 共同創作幾個畫面共用的：連到畫板的資料、封面、設定圖、誰參與過。
import { h, icon, name, time, svg } from '../social/kit.mjs';
import { okImg } from '../social/kit.mjs';
import { blobURL } from '../social/media.mjs';
import { MiniStore } from './store.mjs';
import { APPS } from './apps.mjs';
import { path, next, count } from './cowrite-model.mjs';
import { paperView, frameArt } from './draw.mjs';
import { photoOf } from './draw-render.mjs';
import { locked } from './parts.mjs';

export const TYPES = { story: ['接力小說', 'feather', 't5', '一人一段，輪著寫'], oc: ['設定角色', 'user', 't6', '一起養一個 OC'], comic: ['共同漫畫', 'layout-template', 't4', '分頁、分鏡、一起畫'] };
export const picks = (p) => p.marks.filter((m) => m.k === 'pick');
/** 畫板的資料用另一個 MiniStore；拿到的東西長得跟 app 一樣，可以直接給 draw.mjs／draw-desk.mjs。別的小程式的資料也走這裡 */
export async function side(app, key) {
  const all = (app.sides ||= {}); if (all[key]) return all[key]; const s = new MiniStore(app.room.id, key);
  const p = (all[key] = (async () => { app.on(() => s.close()); await s.open(); return Object.assign(Object.create(app), { key, store: s, meta: APPS[key], push: (...a) => app.push(...a) }); })()); p.catch(() => { delete all[key]; }); return p;
}
/** 一頁要用到畫板：先畫出來，資料到了再補上圖。回傳 { app, item(id) } */
export function drawn(app, v) { const o = { app: null, item: (id) => o.app?.store.get(id) || null }; side(app, 'draw').then((a) => { if (!v.alive) return; o.app = a; v.on(a.store.on(() => v.redraw())); v.redraw(); }, () => {}); return o; }

/** 一張設定圖：{ b 照片, w, h } 或 { c 畫板的紙 }。big＝要看清楚的（畫板會重新畫一張大的） */
export function picView(o, pic, big = false, cls) {
  if (pic.c) {
    const x = o.item(pic.c); if (!x) return h('span.cw-pic.none', { key: 'n' + pic.c, class: cls }, icon('image')); if (!big) return paperView(x, { key: 'c' + pic.c, class: 'cw-pic ' + (cls || '') });
    const el = h('span.cw-pic', { key: 'C' + pic.c + (x.data.n || 0), class: cls, keep: true, style: { aspectRatio: x.data.w + '/' + x.data.h } }, okImg(x.data.thumb) && h('img', { src: x.data.thumb, alt: '' })); photoOf(x).then((u) => { el.replaceChildren(h('img', { src: u, alt: x.title || '設定圖' })); }, () => {}); return el;
  }
  const el = h('span.cw-pic', { key: 'b' + pic.b, class: cls, keep: true, style: { aspectRatio: (+pic.w || 3) + '/' + (+pic.h || 4) } }); blobURL(pic.b).then((u) => el.replaceChildren(h('img', { src: u, alt: '設定圖' })), () => el.replaceChildren(icon('image'))); return el;
}
/** 這張圖的網址（檢視大圖、匯出、發動態用） */
export const picURL = (o, pic, px) => { if (!pic.c) return blobURL(pic.b); const x = o.item(pic.c); return x ? photoOf(x, px) : Promise.reject(Object.assign(new Error('這張畫已經不在了'), { code: 'LOCAL' })); };

export const parts = (app, id) => app.store.list('part', { parent: id });
/** 誰參與過（先開的人，再照出現的順序） */
export const authors = (app, w) => [...new Set([w.author, ...parts(app, w.id).map((p) => p.author)])].filter(Boolean);
const PAPER = [['#e9e2d3', '#4a4034'], ['#d9e2e8', '#2f4354'], ['#e8dbd9', '#573b3b'], ['#dde4d8', '#37492f'], ['#e0dbe6', '#44395a'], ['#e6e3dd', '#3b3f45']];
const hue = (id) => { let n = 2166136261; for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return PAPER[(n >>> 8) % PAPER.length]; };
export const paperOf = (w) => PAPER[+w.data.tint] || hue(w.id);

/** 人的輪廓：還沒有設定圖的角色 */
export const figure = () => svg('svg.cw-draft', { viewBox: '0 0 150 200', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M75 92a22 22 0 1 0 0-44 22 22 0 0 0 0 44M34 158c0-28 16-46 41-46s41 18 41 46' }));
/** 書架上的一本 */
export function cover(app, art, w) {
  const t = w.data.t; if (t === 'story' || (t === 'oc' && !w.data.pics?.length)) { const [bg, ink] = paperOf(w); return h('span.cw-cover.' + t, { style: { background: bg, color: ink } }, t === 'oc' ? figure() : h('b', { 'data-no-hans': '' }, w.title || '還沒有書名'), t === 'oc' && w.data.pal?.length ? h('i.pal', w.data.pal.slice(0, 6).map((c) => h('i', { style: { background: okColor(c.c) } }))) : null, t === 'story' && h('small', { 'data-no-hans': '' }, authors(app, w).slice(0, 3).map((p) => app.room.nameOf(p)).join('　'))); }
  const pic = t === 'oc' ? w.data.pics[0] : parts(app, w.id)[0] && { c: parts(app, w.id)[0].data.canvas };
  return h('span.cw-cover.im', pic ? picView(art, pic) : h('span.cw-blank', frameArt('big')));
}
export const okColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#cccccc');
/** 現在的樣子，一句話 */
export function status(app, w) {
  const l = parts(app, w.id); if (w.data.t === 'comic') return l.length ? l.length + ' 頁' : '還沒有分頁'; if (w.data.t === 'oc') return [w.data.age, w.data.race].filter(Boolean).join('・') || '設定中';
  if (w.state === 'done') return '已完結'; const line = path(l), who = next(w, line.at(-1)?.p, app.room.people.map((p) => p.id)); return who ? (who === app.me ? '輪到你' : ['輪到', name(app.room.nameOf(who))]) : line.length ? words(line).toLocaleString('en-US') + ' 字' : '還沒動筆';
}
export const words = (line) => line.reduce((n, x) => n + count(x.p.body), 0);
/** 作品什麼時候動過：自己或任何一段 */
export const moved = (app, w) => Math.max(w.changed, ...parts(app, w.id).map((p) => p.changed));
export const book = (app, art, w, onclick) => h('button.cw-book', { key: w.id, onclick, 'aria-label': TYPES[w.data.t][0] + '：' + (w.title || '未命名') }, cover(app, art, w), h('span.cap', w.data.t !== 'story' && h('b.so-clip', name(w.title || '未命名')), h('small.so-clip', { class: w.data.t === 'story' && w.state !== 'done' && status(app, w) === '輪到你' && 'me' }, status(app, w), '・', time.ago(moved(app, w)))));
export const mayLead = (app, x) => !locked(app) && (x.author === app.me || app.lead);

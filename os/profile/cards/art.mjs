// 自我介紹卡怎麼畫：每一種版型一個檔案，這裡負責把它畫出來、挑字級、放照片、縮放到要的大小。
//
//   cardBox(card, { w: 342, h: 560, key })      // 放進任何 v.draw；卡片沒變就不動
//   await mount(el, card, { w, h })             // 直接畫進一個 div.pc-box
//   await template(card.template)               // 版型、字型、樣式都到了（之後 mount 就是同步的）
//
// 卡片一律用寬 360 的設計尺寸排版再整張縮放：聊天室的小張、整頁的大張、存成的圖片，斷行都一樣。
// 字級先在看不見的地方量好才放進畫面，所以不會先跳一下；放不下就照版型的 sizes 一級一級縮小、加長。
// 版型模組：{ id, name, sizes: [[高, 內文字級], …], inks: { 代號: [名字, { p 紙, i 墨, s 次要, a 強調, … }] }, tune?(內文字級) → 其他要跟著算的變數（px）, draw(k) → 節點 }
import { h, css } from '../../social/kit.mjs';
import { mediaURL } from '../../social/media.mjs';
import { purposeOf, filled } from './words.mjs';
import { print, place } from './print.mjs';

export const W = 360;
const LOAD = {
  slip: () => import('./slip.mjs'), ticket: () => import('./ticket.mjs'), wall: () => import('./wall.mjs'), mag: () => import('./mag.mjs'), credits: () => import('./credits.mjs'), letter: () => import('./letter.mjs'),
  guide: () => import('./guide.mjs'), press: () => import('./press.mjs'), news: () => import('./news.mjs'), obi: () => import('./obi.mjs'), poster: () => import('./poster.mjs')
};
export const ORDER = Object.keys(LOAD);
const FIRST = 'press', keyOf = (id) => (LOAD[id] ? id : FIRST), have = new Map(); let typed = null;
/** 三套內嵌字型都要到了再量，不然英文的寬度不對 */
const FACES = ['300 20px WarmthSans', '400 20px WarmthSans', '500 20px WarmthSans', '300 20px WarmthLatin', '400 20px WarmthLatin', '900 20px WarmthDidone'];
const fonts = () => (typed ||= Promise.race([Promise.all(FACES.map((f) => document.fonts?.load(f, 'Aa0').catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]));
export async function template(id) {
  const key = keyOf(id); if (have.has(key)) return have.get(key);
  const [m] = await Promise.all([LOAD[key](), css(import.meta.url, '../cards.css'), fonts()]); have.set(key, m.default); return m.default;
}
export const templates = () => Promise.all(ORDER.map(template));
/** 配色：[名字, 變數]；不認得的回第一個 */
export const inkOf = (T, key) => T.inks[key] || Object.values(T.inks)[0];
const vars = (T, key) => Object.fromEntries(Object.entries(inkOf(T, key)[1]).map(([k, v]) => ['--' + k, v]));

// ---------- 照片 ----------
const urls = new Map(), images = new Map();   // 媒體編號 → 網址；網址 → 讀好的圖
const photoOf = async (c) => { if (c.src) return c.src; if (!urls.has(c.photo)) urls.set(c.photo, await mediaURL(c.photo)); return urls.get(c.photo); };
function image(u) {
  if (!images.has(u)) { images.set(u, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { images.delete(u); no(new Error('照片讀不到')); }; i.src = u; })); if (images.size > 24) images.delete(images.keys().next().value); }
  return images.get(u);
}
/** 照片放進 w × h 的格子（el 是絕對定位的 img） */
export function setCrop(el, img, c, w, hh) { const p = place(img, c, w, hh), st = el.style; for (const [k, v] of [['left', p.x], ['top', p.y], ['width', p.w], ['height', p.h]]) st[k] = v.toFixed(2) + 'px'; }
export { photoOf, image };
async function develop(spots, card, ink, o) {
  const u = await photoOf(card), img = await image(u), wait = [];
  for (const [el, w, hh] of spots) if (el.tagName === 'IMG') { setCrop(el, img, card.crop, w, hh); if (el.src !== u) { el.src = u; wait.push(el.decode().catch(() => {})); } } else if (w && hh) { const p = JSON.parse(el.dataset.print), c = (v) => (v?.startsWith('--') ? ink[v] : v); print(el, img, card.crop || {}, w, hh, { ...p, dark: c(p.dark), light: c(p.light), to: c(p.to), q: o.mini ? 1.5 : 3 }); }
  await Promise.all(wait);
}

// ---------- 字級 ----------
/** 名字放到能放的最大：一行放不下就縮，縮到最小還放不下才換行。直書量的是高度 */
function fitBig(el) {
  const [max, min, lines = 1] = el.dataset.big.split(',').map(Number), st = el.style, tall = /^vertical/.test(getComputedStyle(el).writingMode), room = tall ? el.clientHeight : el.clientWidth, len = () => (tall ? el.scrollHeight : el.scrollWidth);
  st.whiteSpace = 'nowrap'; st.fontSize = max + 'px'; const n = len(); if (n <= room) return;
  let size = Math.floor(max * room / n * 10) / 10;
  if (size < min && lines > 1) { st.whiteSpace = 'normal'; size = Math.min(max, Math.max(min, max * room * lines * .86 / n)); }
  st.fontSize = size + 'px'; for (let i = 0; i < 24 && len() > room + .5 && size > 9; i++) { size *= .95; st.fontSize = size + 'px'; }
}
const over = (el) => el.scrollHeight - el.clientHeight > 1 || el.scrollWidth - el.clientWidth > 1;
function fit(art, T) {
  const bigs = [...art.querySelectorAll('[data-big]')], boxes = [art, ...art.querySelectorAll('[data-fit]')]; let H = 0;
  const set = (hh, f) => { H = hh; for (const [k, v] of Object.entries({ h: hh, f, ...T.tune?.(f) })) art.style.setProperty('--' + k, v + 'px'); bigs.forEach(fitBig); return !boxes.some(over); };
  let i = T.sizes.findIndex(([hh, f]) => set(hh, f)); const f = T.sizes.at(i)[1];
  if (i < 0) while (H < 1400 && !set(H + 20, f));   // 字真的很多：把卡片加長，不切掉
  const least = Math.max(T.sizes[0][0], i > 0 ? T.sizes[i - 1][0] : H - 20); while (H - 10 >= least) if (!set(H - 10, f)) { set(H + 10, f); break; }   // 底下不留一截空的
  return H;
}
let lab = null;
const bench = () => { if (!lab?.isConnected) { lab = h('div.pc-lab', { 'aria-hidden': 'true' }); lab.inert = true; document.body.append(lab); } return lab; };

function model(card) {
  const at = new Date(card.at || Date.now()), two = (n) => String(n).padStart(2, '0'), purpose = purposeOf(card.purpose), y = String(at.getFullYear()), m = two(at.getMonth() + 1), d = two(at.getDate());
  return { name: card.title || '未命名', alt: card.alt || '', line: card.line || '', purpose, kind: purpose.print || purpose.name, word: purpose.word, y, m, d, dot: y + '.' + m + '.' + d, code: card.code || '', photo: !!(card.photo || card.src), fields: (card.fields || []).map((f, i) => ({ ...f, i })).filter(filled) };
}
const spotsOf = (art) => [...art.querySelectorAll('img[data-ph],canvas[data-print]')].map((el) => [el, el.parentElement.clientWidth, el.parentElement.clientHeight]);
/** 畫一張（版型要先載好）→ { art, H 設計高度, photo 照片印好了的 promise } */
export function draw(card, o = {}) {
  const T = have.get(keyOf(card.template)), ink = vars(T, card.ink), art = h('div.pc-art', { class: 'pc-' + T.id, style: ink }, T.draw(model(card)));
  bench().append(art); const H = fit(art, T), spots = spotsOf(art); art.remove();
  return { art, H, photo: spots.length ? develop(spots, card, ink, o).then(() => true, () => false) : null };
}

const sign = (c) => JSON.stringify([c.template, c.ink, c.purpose, c.title, c.alt, c.line, c.fields, c.photo, c.src, c.crop, c.code, c.at]);
function size(el, o) {
  const H = el.__H || 480; let k = Math.min((o.w || W) / W, o.h ? o.h / H : 9); const cut = o.least > W * k; if (cut) k = o.least / W;   // 太長的小張不縮成一條：露出上半張
  el.style.width = W * k + 'px'; el.style.height = (cut ? o.h : H * k) + 'px'; el.style.setProperty('--k', k); el.__k = k; el.classList.toggle('cut', cut);
}
/** 把卡片畫進 el：{ w 最寬, h 最高（可以不給）, least 最窄（再長就只露出上半張）, mini 小張 }。內容一樣就只調大小 */
export async function mount(el, card, o = {}) {
  const key = sign(card); if (el.__key === key) { size(el, o); return el; }
  el.__key = key; if (!have.has(keyOf(card.template))) { size(el, o); await template(card.template); if (el.__key !== key) return el; }
  const { art, H, photo } = draw(card, o); el.__H = H; el.replaceChildren(art); size(el, o);
  if (photo && !(await photo) && el.__key === key) { el.__key = ''; return mount(el, { ...card, photo: null, src: null }, o); }   // 照片拿不到：照沒有照片的樣子排
  return el;
}
/** 只換照片的位置（手指正在拖照片）：不重新排版。mini 印得粗一點，跟得上手指 */
export function recrop(el, card, o = {}) { const T = have.get(keyOf(card.template)), art = el.firstChild; if (!T || !art) return; el.__key = sign(card); develop(spotsOf(art), card, vars(T, card.ink), o).catch(() => {}); }
export const cardBox = (card, o = {}) => h('div.pc-box', { key: o.key ?? card.id, keep: true, class: o.class, 'data-audit': o.mini ? 'off' : undefined, ref: (el) => { mount(el, card, o); } });

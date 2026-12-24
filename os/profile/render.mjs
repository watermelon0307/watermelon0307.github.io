// 把一張名片畫出來。看名片、編輯預覽、名片夾、聊天卡片、好友頁、存成圖片都用這一支，長得一定一樣。
//
//   const el = renderCard(card, { size:'full'｜'thumb', live:true, onfield:(k)=>…, width:270 })
//   el.update(card)      內容變了：只改有變的地方（編輯時的預覽）
//   await el.ready()     主題、字型、圖片都好了（存圖之前等一下）
//   hold(el, 'div.slot', { key })   放進會重畫的地方要包這一層，重畫時整張卡不會被搬來搬去
//
//   size 'thumb'：只有封面，360×480 的版面縮小顯示，給清單用。'full'：封面加裡面，寬度跟著容器（最寬 440）。
//   live false：不能點、不展開、不載聲音。onfield 有給的話，點哪一塊就回報那一欄（編輯頁用），不展開。
//   day true：一定用白天的紙色（存圖用）。face：沒有放頭像時用的照片（data URL）；另一個身分不要給。
//
// 主題放在 themes/<鍵>.mjs，在下面 THEMES 登記一行：
//   export default { accent:'#…', papers:['白天的紙色','晚上的紙色'], build(card, p, o) → { cover:[節點…], inside:[節點…] } }
//   cover 要在 360×480 裡成立（沒有照片、只有名字、名字很長都要像樣）；inside 高度不限。樣式的選擇器用 .pc-<鍵> 開頭。
//   p（零件）：p.name p.v(k) p.list(k) p.has(k)｜p.portrait()｜p.tags(k,{max})｜p.blocks() → [{ key, title, body }]（裡面每一塊，順序照名片）｜p.shot(圖)
//   fixed:true  封面一律照 360×480 畫好再整張放大（寬螢幕、存圖都一樣），文字的說明用 p.pop(k) 浮在封面底部，不會把版面撐開
//   base(card, p) → [節點…]  自由排版時墊在底下的紙、框、花紋（不含任何內容）；沒有就只有紙色
//   零件已經處理好展開（點標籤、作品、語錄、角色就在原地打開細節）、縮圖、讀屏；主題決定放哪裡、長什麼樣。
//   顏色：--pa 主色、--pt 主色的字（對紙色一定夠清楚）、--po 主色上面的字；紙色 --paper、墨色 --pi --pi2、線 --pl 由主題的 css 定。
// 自由排版（look.layout）、背景（look.back）、粒子（look.fx）、音樂（look.music）、自訂樣式（look.css）、二維碼（look.opt.qr）都在這裡接上：
//   封面換成 free.mjs 畫的；粒子與音樂只有整張看（live）才有，縮圖、存圖沒有。css 是伺服器檢查過的數值，由 safecss.mjs 一個屬性一個屬性放上去。
// 名片是別人寫的東西：內容一律用 h() 當純文字放，不要拼 HTML，也不要把值直接塞進 style。
import { h, svg, icon, name as nm, css, paint, okImg, time } from '../social/kit.mjs';
import { mediaURL, voice } from '../social/media.mjs';
import { me } from '../social/net.mjs';
import { applyCSS } from './safecss.mjs';
import { FIELDS, BLOCKS, NOW, RESUME, LANG_KIND, ZODIAC, val, field, listOf, blank, nameOn, birthText, dateText, blocksOf } from './fields.mjs';
await css(import.meta.url, './render.css');
// 自己挑過顏色的名片：一律用白天的紙色，誰看都是他做的那個樣子（不然看的人開夜色，深色的字會疊在深色的紙上）
const paints = (l) => Array.isArray(l) && l.some((r) => r && (r.fg || r.bg || r.gr || r.bo));

export const THEMES = {
  mist: { name: '霧頁', load: () => import('./themes/mist.mjs') },
  araku: { name: '檔案', load: () => import('./themes/araku.mjs') },
  jirai: { name: '地雷系', load: () => import('./themes/jirai.mjs') },
  seishun: { name: '日系青春', load: () => import('./themes/seishun.mjs') },
  gothic: { name: '暗黑哥德', load: () => import('./themes/gothic.mjs') },
  pixel: { name: '像素遊戲', load: () => import('./themes/pixel.mjs') },
  cyber: { name: '賽博霓虹', load: () => import('./themes/cyber.mjs') },
  chizu: { name: '芝芝奶油', load: () => import('./themes/chizu.mjs') },
  idcard: { name: '像素身分證', load: () => import('./themes/idcard.mjs') },
  rpg: { name: '冒險者卡', load: () => import('./themes/rpg.mjs') },
  radar: { name: '興趣星圖', load: () => import('./themes/radar.mjs') }
};
const mods = new Map(), waits = new Map();
/** 載入一套主題；沒有這一套（別人用了比較新的版本）就用霧頁 */
export function loadTheme(key) {
  const k = THEMES[key] ? key : 'mist';
  if (!waits.has(k)) { const p = THEMES[k].load().then((m) => { mods.set(k, m.default); return m.default; }); p.catch(() => waits.delete(k)); waits.set(k, p); }
  return waits.get(k);
}
let FREE = null, EXTRA = null; const load1 = (get, set, imp) => () => get() || imp().then(set);
const loadFree = load1(() => FREE, (m) => (FREE = m), () => import('./free.mjs')), loadExtra = load1(() => EXTRA, (m) => (EXTRA = m), () => import('./extras.mjs'));
const isFree = (card) => Array.isArray(card?.look?.layout);
const needExtra = (c) => !!(c?.look?.fx?.k || c?.look?.music?.snd || c?.look?.opt?.qr || (isFree(c) && c.look.layout.some((x) => ['qr', 'l2d'].includes(x?.t))));
const themeKey = (card) => (THEMES[card?.look?.theme] ? card.look.theme : 'mist');

// ---------- 顏色 ----------
const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const okHex = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
/** 主色拿來當字的時候，往深（或往淺）調到對紙色至少 4.6 : 1 */
export function inkFor(accent, paper) { const p = rgb(paper), to = lum(p) > .4 ? 0 : 255; let c = rgb(accent); for (let i = 0; i < 24 && ratio(c, p) < 4.6; i++) c = c.map((v) => v + (to - v) * .09); return hex(c); }
const over = (accent) => (ratio(rgb(accent), [255, 255, 255]) >= 3.6 ? '#ffffff' : '#1c1b20');

// ---------- 頭像框（用到才載入 FrameKit） ----------
const OS = new URL('../', import.meta.url), frames = new Map(); let kitReady = null;
const script = (f) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(f, OS).href; s.onload = ok; s.onerror = () => no(new Error('頭像框沒有載入')); document.head.append(s); });
export const frameKit = () => (kitReady ||= (async () => { if (!window.FrameKit?.library) for (const f of ['frame-core.js', 'frame-art.js', 'frame-lib.js', 'frame-pack.js']) await script(f); return window.FrameKit; })().catch((e) => { kitReady = null; throw e; }));
export const frameId = (c) => c?.src || c?.id || c?.k || '';
/** 頭像框加上照片，畫成一張靜態圖（網址）；沒有這一款就回 '' */
export function framed(id, face, px = 420) {
  const key = id + '|' + px + '|' + (face || ''); if (frames.has(key)) return frames.get(key);
  const p = (async () => { const FK = await frameKit(), c = FK.library().find((x) => frameId(x) === id); return c ? (await FK.thumb(FK.normalize(c), px, face ? { avatar: face, still: true } : { frameOnly: true, still: true })) || '' : ''; })().catch(() => { frames.delete(key); return ''; });
  frames.set(key, p); if (frames.size > 60) frames.delete(frames.keys().next().value); return p;
}

// ---------- 一張卡 ----------
/** 放在會重畫的地方：外層可以重畫，裡面那張卡的節點不動 */
export const hold = (node, sel = 'div', props = {}) => h(sel, { ...props, keep: true, ref: (el) => { if (!node.isConnected) el.append(node); else if (node.parentNode !== el) queueMicrotask(() => { if (el.isConnected && node.parentNode !== el) el.append(node); }); } });

export function renderCard(card, o = {}) {
  const thumb = o.size === 'thumb', st = { card, o, live: o.live ?? !thumb, open: new Set(), more: {}, wait: new Set(), talk: null, dead: false, css: [], cut: '' };
  const body = document.createElement('div'), root = thumb ? document.createElement('span') : body; body.className = 'pc';
  if (thumb) { root.className = 'pc-th'; root.append(body); if (o.width) { root.style.width = o.width + 'px'; body.style.setProperty('--k', o.width / 360); } else new ResizeObserver(() => { const w = root.clientWidth; if (w) body.style.setProperty('--k', w / 360); }).observe(root); }
  if (o.onfield && !thumb) body.addEventListener('click', (e) => { const k = e.target.closest('[data-k]')?.dataset.k; e.preventDefault(); e.stopPropagation(); if (k) o.onfield(k); }, true);
  // 照 360×480 畫的封面：寬度變了就整張放大
  if (!thumb) new ResizeObserver(() => { const w = body.clientWidth; if (w) { body.style.setProperty('--fk', w / 360); if (short() !== st.cut) st.draw(); } }).observe(body);
  // 封面放不下的一句話與標籤（字太長、標籤太多）：裡面第一塊完整列出來，不然誰都看不到。'l' 一句話、't' 標籤
  const short = () => {
    const c = body.clientWidth && !isFree(st.card) && body.querySelector('.pc-cover'); if (!c) return st.cut;
    const at = (k) => c.querySelector('[data-k="' + k + '"]'), cut = (x) => !!x.querySelector('[data-cut]'), ln = at('line'), t = at('tags'), row = t?.querySelector('.row') || t, n = listOf(st.card, 'tags').length, end = row?.getBoundingClientRect().bottom + 3;
    return (ln && (cut(ln) || ln.scrollHeight > ln.clientHeight + 3 || ln.scrollWidth > ln.clientWidth + 2) ? 'l' : '')
      + (n && (!row || row.children.length < n || cut(row) || [...row.children].some((x) => x.getBoundingClientRect().bottom > end || (getComputedStyle(x).textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth + 2))) ? 't' : '');
  };
  const work = (again) => {
    const c = st.card, key = themeKey(c), T = mods.get(key), free = isFree(c), extra = needExtra(c);
    if (!T || (free && !FREE) || (extra && !EXTRA)) { body.className = 'pc pc-blank'; paint(body, h('b', { 'data-no-hans': '' }, nameOn(c))); if (!st.asked) { st.asked = true; Promise.all([loadTheme(key), free && loadFree(), extra && loadExtra()]).then(() => { st.asked = false; st.draw(); }, () => { st.asked = false; }); } return; }
    const acc = okHex(c.look?.accent) ? c.look.accent : T.accent;
    body.className = 'pc pc-' + key + (thumb ? ' is-thumb' : '') + (st.live ? ' is-live' : '') + (o.day || free || paints(c.look?.css) ? ' day' : '') + (o.onfield ? ' is-edit' : '') + (free ? ' is-free' : '') + (free || T.fixed ? ' is-fix' : '') + (free && c.look.back?.k === 'none' ? ' is-clear' : '');
    for (const [n, v] of [['--pa', acc], ['--ptd', inkFor(acc, T.papers[0])], ['--ptn', inkFor(acc, T.papers[1])], ['--po', over(acc)]]) body.style.setProperty(n, v);
    if (!thumb && body.clientWidth) body.style.setProperty('--fk', body.clientWidth / 360);
    const p = partsOf(st), out = T.build(free ? { ...c, look: { ...c.look, bg: undefined } } : c, p, { thumb, live: st.live }), cover = free ? FREE.freeCover(c, p, T, st, EXTRA) : out.cover, kit = extra && !thumb ? EXTRA.extras(c, p, st) : null;
    paint(body, h('div.pc-cover', { key: free ? 'free' : 'cover' }, free || T.fixed ? h('div.pc-fix', { key: 'fix' }, cover) : cover, kit?.over), thumb ? null : h('div.pc-in', { key: 'in' }, kit?.music, out.inside, kit?.qr));
    st.css = applyCSS(body, c.look?.css, st.css);
    if (!thumb && !again) { const n = short(); if (n !== st.cut) { st.cut = n; work(true); } }
  };
  // 內容怪到封面畫不出來：只放名字，不連累一起列出來的其他名片
  st.draw = () => { try { work(); } catch (e) { console.warn('[card]', e); body.className = 'pc pc-blank'; paint(body, h('b', { 'data-no-hans': '' }, nameOn(st.card))); } };
  st.draw();
  Object.assign(root, {
    update(next) { if (next) st.card = next; st.draw(); return root; },
    async ready() { await Promise.all([loadTheme(themeKey(st.card)), isFree(st.card) && loadFree(), needExtra(st.card) && loadExtra()]); st.draw(); for (let i = 0; i < 3; i++) { await Promise.all([...st.wait]); await new Promise((r) => setTimeout(r, 0)); } if (EXTRA) await EXTRA.settle(root); await document.fonts?.ready; await Promise.all([...root.querySelectorAll('img')].map((im) => (im.src && im.decode ? im.decode().catch(() => {}) : 0))); return root; }
  });
  return root;
}

function partsOf(st) {
  const { card, o, open } = st, live = st.live && !o.onfield, thumb = o.size === 'thumb';
  const V = (k) => { const v = val(card, k); return typeof v === 'string' ? v : v == null ? '' : v; }, L = (k) => listOf(card, k).filter((x) => x && typeof x === 'object'), has = (k) => !blank(val(card, k));
  const X = (k) => field(card, k)?.x;
  const isOpen = (g, i) => open.has(g + ':' + i);
  const flip = (g, i, many) => { const id = g + ':' + i, was = open.has(id); if (!many) for (const x of [...open]) if (x.startsWith(g + ':')) open.delete(x); if (was) open.delete(id); else open.add(id); st.draw(); };
  /** 可以打開的東西：有細節才是按鈕，沒有就是普通的字 */
  const tap = (g, i, can, sel, props, ...kids) => (live && can ? h('button' + sel, { ...props, 'aria-expanded': isOpen(g, i), onclick: () => flip(g, i) }, ...kids) : h('span' + sel, props, ...kids));

  /** 一張圖。id 是檔案編號 */
  function shot(id, { r, alt = '', cls = '', key } = {}) {
    if (!id) return null; const img = h('img', { alt });
    const el = h('span.pc-pic', { key: key || 'm' + id, keep: true, class: cls, style: r ? { aspectRatio: String(r) } : null }, img);
    const put = () => { const p = mediaURL(id).then((u) => { img.src = u; img.classList.add('ok'); }, () => { el.classList.add('lost'); }).finally(() => st.wait.delete(p)); st.wait.add(p); };
    if (thumb && !o.now && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); put(); } }, { rootMargin: '240px' }); io.observe(el); } else put();
    return el;
  }
  // 沒有另外放頭像就用帳號的。我自己的名片清單不帶頭像，從這台裝置補上，才會跟別人看到的一樣；另一個身分不補
  const acct = card.alias ? '' : o.face || card.owner?.avatar || (card.owner?.id && card.owner.id === me()?.id && me().avatar) || '';
  const faceURL = () => { const a = val(card, 'avatar')?.img; if (a) return mediaURL(a); return Promise.resolve(okImg(acct) ? acct : ''); };
  const hasFace = !!(val(card, 'avatar')?.img || okImg(acct));
  /** 頭像：有框就畫成一整張（框會比照片大）；都沒有回 null，封面要自己有別的主角 */
  function portrait({ frame = true } = {}) {
    const f = frame && typeof card.look?.frame === 'string' ? card.look.frame : '', a = val(card, 'avatar')?.img || '';
    if (!hasFace && !f) return null;
    const im = h('img', { alt: '' }), el = h('span.pc-face', { key: 'f' + f + '|' + a + '|' + (a ? '' : acct.length), keep: true, class: f && 'framed', data: { k: 'avatar' } }, im);
    const p = faceURL().then((u) => (f ? framed(f, u).then((x) => x || u) : u)).then((u) => { if (u) { im.src = u; im.classList.add('ok'); } else el.classList.add('lost'); }, () => el.classList.add('lost')).finally(() => st.wait.delete(p)); st.wait.add(p);
    return el;
  }
  const noteLine = (g, l, key = 'n') => { const i = l.findIndex((x, n) => isOpen(g, n)), x = l[i]; return x && h('p.pc-note', { key: key + i }, x.n || x.s); };
  /** 一排標籤；有寫說明的可以點開。max：最多放幾個 */
  function tags(k, { max = 99, list, g = k, cls = '', pop = false } = {}) {
    const all = list || L(k), l = all.slice(0, max); if (!l.length) return null;
    return h('div.pc-tags', { key: 't' + g, class: cls, data: { k } }, h('div.row', l.map((x, i) => tap(g, i, !!x.n, '.pc-tag', { key: i, class: x.n && live && 'has' }, x.t))), !pop && noteLine(g, l));
  }
  /** 封面固定大小的主題：點開的說明浮在封面底部，再點一次收起來 */
  const pop = (k) => { const l = L(k), i = l.findIndex((x, n) => isOpen(k, n)), x = l[i]; return x ? h('button.pc-pop', { key: 'pop' + k + i, 'data-snap': 'off', onclick: () => flip(k, i) }, h('b', x.t), h('span', x.n || x.s)) : null; };
  /** 一筆一筆：點名稱打開說明與圖片 */
  const rows = (k, { num = false } = {}) => h('ol.pc-rows', { data: { k } }, L(k).map((x, i) => { const more = x.s || x.img; return h('li', { key: i, class: isOpen(k, i) && 'on' }, tap(k, i, more, '.pc-row', {}, num && h('i.no', i + 1), h('b', x.t), x.by && h('small', x.by), live && more && h('i.pm')), isOpen(k, i) && h('div.pc-more', { key: 'd' }, x.img && shot(x.img, { r: x.r || 1.6 }), x.s && h('p', x.s))); }));
  /** 圖與名字：推角、原創角色 */
  const figs = (k) => h('div.pc-figs', { data: { k }, class: L(k).length === 1 && 'one' }, L(k).map((x, i) => h('figure', { key: i, class: { on: isOpen(k, i), bare: !x.img } }, tap(k, i, !!x.s, '.pc-fig', { 'aria-label': x.t }, x.img ? shot(x.img, { r: .8 }) : h('span.pc-mono', { 'aria-hidden': 'true' }, [...String(x.t || '')][0]), h('span.cap', h('b', nm(x.t)), x.by && h('small', x.by))), isOpen(k, i) && h('p.pc-note', { key: 'n' }, x.s))));
  const dl = (list, sel = 'dl.pc-dl') => h(sel, list.map(([k, t, ...dd]) => h('div', { key: k, data: { k } }, h('dt', t), h('dd', ...dd))));

  const make = {
    about: () => h('p.pc-about', { data: { k: 'about' } }, V('about')),
    facts() {
      const l = [];
      for (const f of card.data) if (FIELDS[f.k]?.block === 'facts' && !blank(f.v)) l.push([f.k, FIELDS[f.k].t, f.k === 'birthday' ? birthText(f.v) : f.k === 'zodiac' ? ZODIAC[f.v] || f.v : f.k === 'langs' ? L('langs').map((x, i) => h('span.lg', { key: i }, h('b', { 'data-no-hans': '' }, x.t), h('small', [LANG_KIND[x.k], x.s].filter(Boolean).join('・')))) : h('span', { 'data-no-hans': f.k === 'mbti' ? '' : null }, f.v)]);
      return l.length ? dl(l, 'dl.pc-facts') : null;
    },
    traits: () => tags('traits'),
    now() {
      const x = X('now') || {}, it = x.items || []; if (!it.length && !x.mood) return null;
      return h('div.pc-now', { data: { k: 'now' } }, x.mood && h('p.mood', [x.mood.emoji, x.mood.text || MOOD[x.mood.key]].filter(Boolean).join(' ')), h('ul', it.map((i, n) => h('li', { key: n }, h('i', NOW[i.c] || '最近'), h('b', i.t), i.s && h('small', i.s)))), x.at && h('time', '更新於' + time.ago(x.at).replace(/^(?=\d)/, ' ')));
    },
    bars: (k = 'bars') => h('ul.pc-bars', { data: { k } }, L(k).map((x, i) => h('li', { key: i }, tap(k, i, !!x.n, '.pc-bar', {}, h('span.lb', x.t), h('span.tr', { 'aria-hidden': 'true' }, h('i', { style: { transform: 'scaleX(' + Math.max(0, Math.min(100, +x.v || 0)) / 100 + ')', '--v': Math.max(0, Math.min(100, +x.v || 0)) + '%' } })), h('b.nu', Math.round(+x.v || 0))), isOpen(k, i) && h('p.pc-note', { key: 'n' }, x.n)))),
    like: () => h('dl.pc-like', ['anime', 'music', 'game', 'book'].filter(has).map((k) => { const l = L(k), i = l.findIndex((x, n) => isOpen(k, n)); return h('div', { key: k, data: { k } }, h('dt', FIELDS[k].t), h('dd', l.map((x, n) => tap(k, n, !!x.s, '.it', { key: n }, x.t)), i >= 0 && h('p.pc-note', { key: 'n' + i }, l[i].s))); })),
    works: () => rows('works', { num: true }),
    oshi: () => figs('oshi'), oc: () => figs('oc'), chars: () => figs('chars'),
    make: () => [has('roles') && tags('roles', { cls: 'strong' }), has('makes') && tags('makes')],
    art: () => h('div.pc-art', { data: { k: 'art' }, class: L('art').length === 1 && 'one' }, L('art').map((x, i) => { const n = tap('art', i, !!x.img, '.im', { key: i, class: isOpen('art', i) && 'on', 'aria-label': x.t || '插畫' }, shot(x.img, { r: x.r || 1 }), isOpen('art', i) && x.t && h('small', { key: 'c' }, x.t)); return n; })),
    folio: () => h('ul.pc-links', { data: { k: 'folio' } }, L('folio').map((x, i) => h('li', { key: i }, link(x.url, h('b', x.t), x.s && h('small', x.s))))),
    links: () => h('ul.pc-links', { data: { k: 'links' } }, L('links').map((x, i) => h('li', { key: i }, link(x.url, h('b', x.t), x.by && h('small', { 'data-no-hans': '' }, x.by))))),
    song: () => h('ul.pc-links.song', { data: { k: 'song' } }, L('song').map((x, i) => h('li', { key: i }, link(x.url, h('b', x.t), x.by && h('small', x.by))))),
    seek: () => [has('seek') && tags('seek', { cls: 'strong' }), has('chat') && tags('chat'), ['pace', 'voice', 'hours'].some(has) && dl(['pace', 'voice', 'hours'].filter(has).map((k) => [k, FIELDS[k].t, V(k)]))],
    bounds: () => { const v = val(card, 'bounds') || {}; return h('div.pc-bounds', { data: { k: 'bounds' } }, v.tags?.length > 0 && h('p.no', v.tags.map((x, i) => h('span', { key: i }, x.t))), v.text && h('p.tx', v.text)); },
    quote: () => [has('sign') && h('blockquote.pc-quote.sign', { key: 's', data: { k: 'sign' } }, h('p', V('sign'))), L('motto').map((x, i) => h('blockquote.pc-quote', { key: 'q' + i, data: { k: 'motto' } }, tap('motto', i, !!x.by, '.q', {}, x.t), isOpen('motto', i) && h('cite', { key: 'c' }, x.by)))],
    qa() {
      const s = X('sheet'), x = X('hundred'), out = [];
      if (s?.items?.length) out.push(h('div.pc-qa', { key: 'sheet', data: { k: 'sheet' } }, s.title && h('h4', s.title), qas('sheet', s.items)));
      if (x?.items?.length) { if (!st.q100) { st.q100 = {}; import('./hundred-list.mjs').then((m) => { st.q100 = m.TEXT; st.draw(); }, () => {}); } out.push(h('div.pc-qa', { key: 'hundred', data: { k: 'hundred' } }, h('h4', '100 問', h('small', x.items.length + ' 題')), qas('hundred', x.items.map((i) => ({ q: st.q100[i.q] || '…', a: i.a }))))); }
      return out.length ? out : null;
    },
    resume: () => h('ol.pc-line', { data: { k: 'resume' } }, [...L('resume')].sort((a, b) => String(b.d || '').localeCompare(String(a.d || ''))).map((x, i) => h('li', { key: i, class: 'k-' + x.k }, h('time', dateText(x.d)), h('div', h('b', x.t), h('small', RESUME[x.k] || '')), x.s && h('p', x.s)))),
    games: () => h('div.pc-games', { data: { k: 'games' } }, L('games').map((x, i) => h('div.g', { key: i }, h('b', x.t), dl([['s', '暱稱', nm(x.s)], ['sv', '伺服器', x.sv], ['r', '段位', x.r], ['h', '時段', x.h]].filter((r, n) => [x.s, x.sv, x.r, x.h][n]))))),
    rpg: () => [(has('job') || has('rank')) && dl([['job', '職業', V('job')], ['rank', '稱號', V('rank')]].filter((x) => x[2]), 'dl.pc-dl'), has('stats') && make.bars('stats'), has('skills') && rows('skills')],
    talk() {
      const v = val(card, 'talk'); if (!v?.snd) return null;
      if (st.talk?.id !== v.snd) st.talk = { id: v.snd, el: live ? voice(() => mediaURL(v.snd), v.secs || 0, { wave: v.wave, key: 'v' + v.snd }) : null };
      return h('div.pc-talk', { data: { k: 'talk' } }, st.talk.el || h('span.pc-wave', icon('play', 15), h('span.w', { 'aria-hidden': 'true' }, (v.wave || []).slice(0, 28).map((x) => h('i', { style: { transform: 'scaleY(' + (.16 + Math.min(1, +x || 0) * .84) + ')' } }))), h('b', time.track(v.secs || 0))),
        v.text && (isOpen('talk', 0) || !live ? h('p.pc-note', { key: 't' }, v.text) : h('button.pc-lk', { key: 'b', onclick: () => flip('talk', 0) }, '看文字稿')));
    }
  };
  const qas = (g, l) => { const n = live ? st.more[g] || 3 : 3, show = l.slice(0, n); return [h('dl.pc-qas', show.map((x, i) => h('div', { key: i }, h('dt', x.q), h('dd', x.a)))), live && l.length > n && h('button.pc-lk', { key: 'm', onclick: () => { st.more[g] = n + 10; st.draw(); } }, '再看 ' + Math.min(10, l.length - n) + ' 題')]; };
  const link = (url, ...kids) => (live && /^https:\/\/[^\s"'<>]+$/.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ...kids, icon('external-link', 14)) : h('span', ...kids));
  const flat = (x) => [].concat(x).flat(9).filter(Boolean);
  return {
    name: nameOn(card), uid: card.alias ? '' : String(card.owner?.uid || (card.mine && me()?.uid) || ''),   // 證號：伺服器只在用身分證版型時給；自己挑版型時從手邊補，存檔前後才一樣
    v: V, list: L, has, thumb, live, portrait, shot, tags, pop, flip, hasFace, st, faceURL, hold: (x) => { const y = Promise.resolve(x).catch(() => {}).finally(() => st.wait.delete(y)); st.wait.add(y); }, bg: card.look?.bg?.img || '', dim: Math.max(0, Math.min(90, +card.look?.bg?.dim || 0)) / 100,
    text: (k, sel, t = V(k)) => (t ? h(sel, { key: k, data: { k } }, t) : null), raw: (k, sel, t = V(k)) => (t ? h(sel, { key: k, 'data-no-hans': '', data: { k } }, t) : null),
    block: (b) => { try { const n = make[b]?.(); return n && flat(n).length ? n : null; } catch (e) { console.warn('[card] ' + b, e); return null; } },
    blocks() {
      const l = blocksOf(card).map((key) => ({ key, title: BLOCKS[key], body: this.block(key) })).filter((x) => x.body), c = st.cut;
      if (c) l.unshift({ key: 'intro', title: c === 't' ? '標籤' : '簡介', body: [c.includes('l') && h('p.pc-say', { key: 'say', data: { k: 'line' } }, V('line')), c.includes('t') && tags('tags', { g: 'all' })].filter(Boolean) });
      return l;
    }
  };
}
const MOOD = { study: '學習中', game: '遊戲中', busy: '忙碌', rest: '休息', work: '工作中', music: '聽歌中', read: '看書中', travel: '旅行中' };
/** 名字越長字越小：中日韓一個字算 1，英數算 .56。fit(名字, 可用長度, 最大, 最小) */
export const widthOf = (t) => [...String(t)].reduce((n, c) => n + (/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{3FFFF}\u{1F300}-\u{1FAFF}]/u.test(c) ? 1 : /[A-Z@MWmw]/.test(c) ? .72 : .54), 0) || 1;
export const fit = (t, room, max, min) => Math.round(Math.max(min, Math.min(max, room / widthOf(t))));
export { svg };

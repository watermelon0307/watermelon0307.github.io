// 沙龍、閱覽室、唱片行、紙上展
import { html, useRef, useState } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Icon, cx, toast, useSize, loadCSS } from '../../core/ui.mjs';
import { toneFor } from '../collection/cover.mjs';
import { Hung, Intro, Label, Outro, Piece, hash, toneOf } from './piece.mjs';
import { useWalk } from './walk.mjs';

loadCSS(new URL('./halls.css', import.meta.url).href);
const GOLD = ['#c6a45f', '#3a2a20', '#a9803f', '#241d1a', '#d8bf8a'];
const WEIGHT = { s: 0.62, m: 0.8, l: 1, xl: 1.24 };
/** 一整面掛滿：小的兩張疊成一格，每一列高度不同但寬度都剛好填滿；最後一列不夠寬就置中 */
export function packWall(works, width, row, gap) {
  const cells = []; for (let i = 0; i < works.length; i++) { const w = works[i], n = works[i + 1]; if (n && w.size === 's' && n.size === 's') { cells.push({ list: [w, n], k: 1 / (1 / w.ratio + 1 / n.ratio), big: 0.95 }); i++; } else cells.push({ list: [w], k: w.ratio, big: WEIGHT[w.size] }); }
  // 每一種斷法都算一次，挑列高最接近想要的那一種；最後一列可以不滿
  const n = cells.length, want = (a, b) => row * Math.max(...cells.slice(a, b).map((c) => c.big)), full = (a, b) => (width - gap * (b - a - 1)) / cells.slice(a, b).reduce((s, c) => s + c.k, 0), best = [0], from = [0];
  for (let b = 1; b <= n; b++) { best[b] = Infinity; for (let a = Math.max(0, b - 8); a < b; a++) { const off = Math.log(full(a, b) / want(a, b)) ** 2, cost = best[a] + (b === n && full(a, b) > want(a, b) ? off * 0.6 : off); if (cost < best[b]) { best[b] = cost; from[b] = a; } } }
  const rows = []; for (let b = n; b > 0; b = from[b]) { const a = from[b]; rows.unshift({ h: Math.round(b === n ? Math.min(full(a, b), want(a, b) * 1.12) : full(a, b)), cells: cells.slice(a, b) }); } return rows;
}
export function Salon({ show, look, ends, ...nav }) {
  const box = useRef(), wall = useRef(), { w } = useSize(wall), { h } = useSize(box), gap = w < 560 ? 12 : 20, row = Math.min(w < 560 ? 230 : 380, Math.max(150, h * 0.46)); useWalk(box, { ...nav, x: false }); const one = (p, k, H) => html`<${Hung} key=${p.id} w=${p} look=${look} style=${{ '--fr': GOLD[hash(p.id) % GOLD.length], width: Math.floor(k * H) + 'px' }} />`;
  return html`<div class="gy-sa" ref=${box}><section class="gy-sa-in" data-stop data-sec=""><${Intro} show=${show} /></section><div ref=${wall}>${show.sections.map((s) => html`<section key=${s.id} data-stop data-sec=${s.id}>${s.title && html`<header><h2>${s.title}</h2>${s.text && html`<p>${s.text}</p>`}</header>`}${w > 0 && packWall(s.works, w, row, gap).map((r, i) => html`<div class="gy-sa-r" key=${i} style=${{ gap: gap + 'px', marginBottom: gap + 'px' }}>${r.cells.map((c) => (c.list.length > 1 ? html`<span key=${c.list[0].id} style=${{ gap: gap + 'px' }}>${c.list.map((p) => one(p, p.ratio, (r.h - gap) / (1 / c.list[0].ratio + 1 / c.list[1].ratio) / p.ratio))}</span>` : one(c.list[0], c.k, r.h)))}</div>`)}</section>`)}</div><section class="gy-sa-out" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div>`;
}

const Spine = ({ w, look }) => { const h = hash(w.title + w.id), [bg, ink] = toneFor(w.x), pages = +w.x.total || 200; return html`<button type="button" class="gy-sp" style=${{ '--c': bg, '--i': ink, '--t': 78 + (h % 20) + '%', '--wd': Math.round(24 + Math.min(20, pages / 26) + (h % 5)) + 'px' }} aria-label=${`抽出「${w.title}」`} onClick=${() => look(w)}><b>${w.title}</b></button>`; };
export function Library({ show, look, ends, ...nav }) {
  const box = useRef(); useWalk(box, { ...nav, x: false }); const face = (w) => w.kind !== 'cover' || w.size === 'xl' || w.size === 'l' || (w.size === 'm' && hash(w.id) % 3 === 0);
  return html`<div class="gy-li" ref=${box}><section class="gy-li-in" data-stop data-sec=""><${Intro} show=${show} /></section>${show.sections.map((s) => html`<section key=${s.id} class="gy-bay" data-stop data-sec=${s.id}>${s.title && html`<h2>${s.title}</h2>`}${s.text && html`<p>${s.text}</p>`}<div class="gy-case">${s.works.map((w) => (face(w) ? html`<span key=${w.id} class=${cx('gy-fo', 'is-' + w.kind)} style=${{ '--k': w.ratio }}><button type="button" aria-label=${`拿起「${w.title || '這一件'}」`} onClick=${() => look(w)}><${Piece} w=${w} small /></button></span>` : html`<span key=${w.id}><${Spine} w=${w} look=${look} /></span>`))}<span class="gy-case-end" /></div></section>`)}<section class="gy-li-out" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div>`;
}

const Sleeve = ({ w, on, onClick }) => html`<button type="button" class=${cx('gy-sl', on && 'is-on')} style=${{ '--tone': toneOf(w) }} aria-pressed=${on} aria-label=${`把「${w.title || '這一張'}」放上唱盤`} onClick=${onClick}><span class=${w.ratio === 1 || w.kind === 'photo' ? 'is-fill' : 'is-in'}><${Piece} w=${w} small /></span></button>`;
export function Records({ show, look, ends, ...nav }) {
  const box = useRef(), [id, setId] = useState(null); useWalk(box, nav); const w = show.works.find((x) => x.id === id) || null, tracks = w?.x?.tracks || [];
  const play = async () => { const [{ library }, { playIt }] = await Promise.all([import('../media/data.mjs'), import('../media/albums.mjs')]), names = [...tracks.map((t) => t.title), w.title], hit = library().find((o) => o.mediaType === 'audio' && names.some((n) => n && (o.title || '').includes(n))); if (!hit || !(await playIt(hit))) toast('影音室裡沒有這張的檔案', { action: { label: '去放一首', run: () => go('#/media') } }); };
  return html`<div class="gy-rc"><div class="gy-rc-w" ref=${box}><div class="gy-rc-t"><section class="gy-rc-in" data-stop data-sec=""><${Intro} show=${show} /></section>${show.sections.map((s) => html`<section key=${s.id} class="gy-rc-s" data-stop data-sec=${s.id}><h2>${s.title || '　'}</h2><div>${s.works.map((x) => html`<${Sleeve} key=${x.id} w=${x} on=${x.id === id} onClick=${() => setId(x.id === id ? null : x.id)} />`)}</div></section>`)}<section class="gy-rc-in" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div></div><div class=${cx('gy-dk', w && 'is-play')}><div class="gy-tt"><i class="gy-disc" style=${{ '--tone': w ? toneOf(w) : 'var(--deep)' }}>${w && html`<span key=${w.id}><${Piece} w=${w} small /></span>`}</i><i class="gy-arm" /></div><div class="gy-dk-t">${w ? html`<b>${w.title}</b><small>${w.meta}</small>${w.text && html`<p>${w.text}</p>`}${tracks.length > 0 && html`<ol>${tracks.slice(0, 5).map((t) => html`<li key=${t.id}>${t.title}</li>`)}</ol>`}<div>${w.kind === 'cover' && w.x.part === 'music' && html`<${Btn} icon="play" onClick=${play}>放來聽</${Btn}>`}<${Btn} icon="maximize-2" onClick=${() => look(w)}>看近一點</${Btn}></div>` : html`<p class="gy-dk-e"><${Icon} n="disc-3" size=${22} />挑一張放上來</p>`}</div></div></div>`;
}

export function Paper({ show, look, ends, ...nav }) {
  const box = useRef(); useWalk(box, { ...nav, x: false });
  return html`<div class="gy-pp" ref=${box}><section class="gy-pp-in" data-stop data-sec=""><${Intro} show=${show} /><small>${show.works.length} 件</small></section>${show.sections.map((s, i) => html`<section key=${s.id} data-stop data-sec=${s.id}>${s.title && html`<header><i>${i + 1}</i><h2>${s.title}</h2>${s.text && html`<p>${s.text}</p>`}</header>`}<div class="gy-pp-g">${s.works.map((w) => html`<figure key=${w.id} class=${cx('is-' + w.size, 'is-' + w.kind, w.ratio < 0.95 && 'is-tall')} style=${{ '--k': w.ratio }}><${Hung} w=${w} look=${look} /><${Label} w=${w} /></figure>`)}</div></section>`)}<section class="gy-pp-out" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div>`;
}

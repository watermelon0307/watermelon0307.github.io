// 一頁紙。所有地方（正在寫的、書架的縮圖、月曆的小格、匯出）用的都是這個元件，所以看到的永遠一樣。
//   mode  'view' 可以寫、可以點　'edit' 排版中　'mini' 縮圖　'out' 匯出　'sample' 模板預覽（顯示提示字）
import { html, Component, useMemo, useLayoutEffect, useEffect, useRef, useState, useId, signal } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { W, H, f, svg, seedOf, mix } from './draw.mjs';
import { paperOf, artURL, texture, washOf } from './papers.mjs';
import { faceOf, styleOf, wakeFonts } from './styles.mjs';
import { inkOn, layers } from './dusk.mjs';
import { tapeSVG, frameGeo } from './tapes.mjs';
import { stickerSVG } from './stickers.mjs';
import { drawStamp } from './stamps.mjs';
import { strokeSVG } from './brushes.mjs';
import { labelArt, labelOf } from './labels.mjs';
import { autoText, calModel, tableModel, trackModel, shapeSVG, markSVG, moonSVG, shiftDate, safe } from './model.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
loadCSS(new URL('./paper.css', import.meta.url).href);

export { W, H };
// 同一個元素、同一天、同一個大小只畫一次；元素改了就是新的物件，舊的自己會被收走
class Keep extends Component { shouldComponentUpdate(n) { const a = this.props; for (const k in n) if (a[k] !== n[k]) return true; for (const k in a) if (!(k in n)) return true; return false; } render({ of: C, ...p }) { return html`<${C} ...${p} />`; } }
const Raw = ({ s, c = 'jn-svg', at }) => html`<i class=${c} style=${at} dangerouslySetInnerHTML=${{ __html: s }}></i>`;

// ---------- 紙 ----------
const looks = new Map();
/** 紙的底：格線是向量，質地和暈染是先畫好的圖（畫好才出現，不擋畫面） */
function usePaper(id, plain) {
  const p = paperOf(id), [, up] = useState(0), key = p.id + (plain ? '-' : '+');
  useEffect(() => { if (looks.has(key)) return; let on = true; Promise.all([p.tex && !plain ? texture(p.tex) : null, washOf(p.id)]).then(([t, w]) => { looks.set(key, { t, w }); if (on) up((n) => n + 1); }).catch(() => looks.set(key, {})); return () => { on = false; }; }, [key]);
  const { t, w } = looks.get(key) || {}, art = artURL(p.id), L = [art && [`url("${art}")`, '100% 100%'], w && [`url(${w.url})`, '100% 100%'], t && [`url(${t.url})`, '200px 200px']].filter(Boolean);
  return { backgroundColor: p.base, backgroundImage: L.map((x) => x[0]).join(',') || 'none', backgroundSize: L.map((x) => x[1]).join(',') || 'auto' };
}

// ---------- 字 ----------
const fits = new Map(), fontTick = signal(0);
// 字型晚一點才到的時候，之前量過的大小都不算數
globalThis.document?.fonts?.addEventListener?.('loadingdone', (e) => { if (e.fontfaces?.length) { fits.clear(); fontTick.value++; } });
/** 小格子裡的字太多時縮小一點，最多縮到七成；還是放不下就讓它露出來，不切掉 */
function useFit(ref, on, key, vert) {
  const tick = fontTick.value;
  useLayoutEffect(() => {
    const n = ref.current; if (!n) return; const set = (k) => n.style.setProperty('--k', k); if (!on) { n.style.removeProperty('--k'); return; }
    let k = fits.get(key); if (k === undefined) { if (!n.clientHeight) return; for (const q of [1, 0.93, 0.86, 0.79, 0.72]) { set(q); k = q; if (vert ? n.scrollWidth <= n.clientWidth + 1 : n.scrollHeight <= n.clientHeight + 1) break; } fits.set(key, k); if (fits.size > 3000) fits.clear(); } set(k);
  }, [on, key, tick]);
}
const ruleY = (i, lh, size) => lh * i + (lh + size) / 2 + size * 0.22;
/** 字底下的線。畫在字的底線下面一點點，字再小也不會壓到 */
function rules(t, paper) {
  if (!t.lines) return ''; const n = Math.max(1, Math.floor(((t.vert ? t.w : t.h) + 2) / t.lh)), c = safe(paper.dark ? '#FFFFFF' : t.lc || '#D9D1C5'), dash = { dot: `stroke-dasharray="0.1 4" stroke-linecap="round" stroke-width="1.3"`, dash: 'stroke-dasharray="5 4" stroke-width=".8"' }[t.lines] || 'stroke-width=".8"'; let d = '';
  for (let i = 0; i < n; i++) d += t.vert ? `M${f(t.w - (i + 1) * t.lh)} 0V${t.h}` : `M0 ${f(Math.min(t.h - 0.5, ruleY(i, t.lh, t.size)))}H${t.w}`;
  return svg(t.w, t.h, `<path d="${d}" stroke="${c}"${paper.dark ? ' stroke-opacity=".3"' : ''} ${dash}/>`);
}
export function textStyle(t, paper) { const F = faceOf(t.font); return { fontFamily: F.stack, fontWeight: t.bold ? 700 : F.weight || 400, fontStyle: F.italic ? 'italic' : 'normal', letterSpacing: t.ls ? t.ls + 'px' : undefined, color: inkOn(t.color, paper), textAlign: t.align || 'left', '--s': t.size, '--l': t.lh, writingMode: t.vert ? 'vertical-rl' : undefined }; }
/** 一塊字。text 已經是要顯示的內容；empty＝沒寫字，照模式決定要不要顯示提示 */
function Words({ t, text, paper, empty, hidden, checks }) {
  const ref = useRef(), key = [text, t.w, t.h, t.font, t.size, t.lh, t.ls, t.px, t.vert, t.bold].join('|'); useFit(ref, !!t.fit && !!text, key, t.vert);
  const st = { ...textStyle(t, paper), ...((t.px || t.py) && { padding: `${t.py || 0}px ${t.px || 0}px` }) }, mark = t.mark && !t.vert;
  if (!mark) return html`<div ref=${ref} class=${cx('jn-tx', empty && 'is-hint', hidden && 'is-ghost', (t.mid || t.vmid) && 'is-mid', t.vert && 'is-vert')} style=${st}>${t.mid || t.vmid ? html`<span>${text}</span>` : text}</div>`;
  const list = text ? text.split('\n') : [], done = t.done || [], n = Math.floor(t.h / t.lh), M = (i, on) => (t.mark === 'num' ? html`<b class="jn-num">${i + 1}</b>` : html`<${Raw} c="jn-mk" s=${markSVG(t.mark, on, inkOn(t.color, paper), t.main || '#E7B645')} />`);
  return html`<div ref=${ref} class=${cx('jn-tx', 'is-list', empty && 'is-hint', hidden && 'is-ghost')} style=${st}>
    <div class="jn-lis">${list.map((s, i) => html`<div key=${i} class=${cx('jn-li', !empty && done.includes(i) && 'is-done')}>${M(i, !empty && done.includes(i))}${checks && !empty && t.mark !== 'num' && html`<button type="button" class="jn-chk" data-check=${i} aria-label=${`${done.includes(i) ? '取消打勾' : '打勾'}：${s}`} aria-pressed=${done.includes(i)}></button>`}<span>${s || '\u200b'}</span></div>`)}</div>
    <div class="jn-more" aria-hidden="true">${Array.from({ length: Math.max(0, n - list.length) }, (_, i) => html`<div key=${i} class="jn-li">${M(i + list.length, false)}</div>`)}</div></div>`;
}
export const listText = (el, page) => el.text || (el.auto ? autoText(el.auto, page) : '');
function TextEl({ el, page, paper, mode, writing }) {
  const text = listText(el, page), lb = labelOf(el.bg), live = mode === 'view' || mode === 'edit', hint = !text && el.hint && (live || mode === 'sample') ? el.hint : '';
  return html`${lb && html`<${Raw} c=${cx('jn-svg', lb.shadow && mode !== 'mini' && 'has-lift')} s=${svg(el.w, el.h, labelArt(lb.id, el.w, el.h, safe(el.fill), safe(el.edge || ''), el.id), { more: ' style="overflow:visible"' })} />`}${el.lines && html`<${Raw} s=${rules(el.px || el.py ? { ...el, w: el.w - 2 * (el.px || 0), h: el.h - 2 * (el.py || 0) } : el, paper)} at=${{ left: (el.px || 0) + 'px', top: (el.py || 0) + 'px' }} />`}
    <${Words} t=${el} text=${text || hint} empty=${!text} paper=${paper} hidden=${writing} checks=${mode === 'view'} />`;
}

// ---------- 照片 ----------
const M = { gray: [0.33, 0.5, 0.17, 0, 0.33, 0.5, 0.17, 0, 0.33, 0.5, 0.17, 0], warm: [1.06, 0.06, 0, 0.02, 0.02, 0.99, 0, 0.01, 0, 0.02, 0.86, 0], cool: [0.9, 0.03, 0.02, 0, 0, 0.98, 0.04, 0.01, 0, 0.05, 1.06, 0.03], fade: [0.8, 0.04, 0.04, 0.13, 0.03, 0.8, 0.04, 0.125, 0.04, 0.05, 0.76, 0.13], film: [1.08, 0.02, -0.06, 0.01, 0, 1.0, 0, 0.012, -0.04, 0.06, 0.88, 0.055] };
export const FILTERS = [['', '原本'], ['gray', '黑白'], ['warm', '暖一點'], ['cool', '冷一點'], ['fade', '褪色'], ['film', '底片']];
export const filterOf = (id) => M[id] || null;
/** 照片在框裡的位置：先填滿，再照 fit 的縮放和偏移 */
export function photoRect(el, [bx, by, bw, bh]) { const iw = el.iw || bw, ih = el.ih || bh, { x = 0, y = 0, z = 1 } = el.fit || {}, k = Math.max(bw / iw, bh / ih) * Math.max(1, z), w = iw * k, h = ih * k; return { x: f(bx + (bw - w) / 2 + (x * (w - bw)) / 2), y: f(by + (bh - h) / 2 + (y * (h - bh)) / 2), w: f(w), h: f(h) }; }
function PhotoEl({ el, page, paper, mode, writing }) {
  const id = 'p' + useId().replace(/\W/g, ''), g = useMemo(() => frameGeo(el.frame, el.w, el.h), [el.frame, el.w, el.h]), url = useBlobUrl((mode === 'mini' && el.poster) || el.blob || null), st = styleOf(page.style), live = mode === 'view' || mode === 'edit', p = photoRect(el, g.box), m = filterOf(el.look);
  if (!el.blob && mode === 'out') return null;
  const [bx, by, bw, bh] = g.box, empty = !el.blob, cap = g.cap && { ...el, x: 0, y: 0, w: g.cap[2], h: g.cap[3], font: el.capFont || st.pen, size: Math.min(14, g.cap[3] * 0.5), lh: g.cap[3], color: el.capColor || '#5B4A40', align: 'center', fit: 1, hint: '' };
  return html`<svg class=${cx('jn-photo', g.shadow && mode !== 'mini' && 'has-lift', empty && 'is-empty')} width=${el.w} height=${el.h} viewBox=${`0 0 ${el.w} ${el.h}`} role=${el.blob ? 'img' : undefined} aria-label=${el.blob ? el.cap || '照片' : undefined}><defs><clipPath id=${id}><path d=${g.clip} /></clipPath>${m && html`<filter id=${id + 'f'} color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix" values=${[...m.slice(0, 3), 0, m[3], ...m.slice(4, 7), 0, m[7], ...m.slice(8, 11), 0, m[11], 0, 0, 0, 1, 0].join(' ')} /></filter>`}</defs>
    ${g.out && html`<path d=${g.out} fill=${g.paper || '#fff'} />`}${empty ? html`<path d=${g.clip} fill=${mix(st.tint, st.main, 0.16)} fill-opacity=".72" /><path d=${g.clip} fill="none" stroke=${st.main} stroke-opacity=".34" stroke-width="1" stroke-dasharray=${live ? '4 4' : undefined} /><g transform=${`translate(${f(bx + bw / 2)} ${f(by + bh / 2)}) scale(${f(Math.min(1, Math.min(bw, bh) / 76))})`} stroke=${mix(st.main, st.ink, 0.25)} stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".6"><path d="M-14-10H14V11H-14ZM-14 6L-5-2L2 4L6.500 0L14 7" /><circle cx="6" cy="-4" r="2.2" /></g>`
    : html`<g clip-path=${`url(#${id})`}><path d=${g.clip} fill="#EDE7DD" />${url && html`<image href=${url} x=${p.x} y=${p.y} width=${p.w} height=${p.h} preserveAspectRatio="none" filter=${m ? `url(#${id}f)` : undefined} />`}</g>`}<g fill="none" dangerouslySetInnerHTML=${{ __html: g.over }}></g></svg>
    ${cap && html`<div class="jn-cap" data-cap="1" style=${{ left: g.cap[0] + 'px', top: g.cap[1] + 'px', width: g.cap[2] + 'px', height: g.cap[3] + 'px' }}><${Words} t=${cap} text=${el.cap || (mode === 'view' && el.blob ? '寫一句' : '')} empty=${!el.cap} paper=${{}} hidden=${writing} /></div>`}`;
}

// ---------- 其他 ----------
const StampEl = ({ el, page, mode }) => { const ref = useRef(); useEffect(() => { const k = mode === 'mini' ? 1.2 : Math.min(4, 2 * (globalThis.devicePixelRatio || 1)); drawStamp(ref.current, el, el.date || page.date, k); }, [el, page.date, mode]); return html`<canvas ref=${ref} class="jn-cv" aria-hidden="true"></canvas>`; };
const InkEl = ({ el }) => html`<${Raw} s=${svg(el.w, el.h, el.strokes.map(strokeSVG).join(''), { vb: `0 0 ${+el.vw || el.w} ${+el.vh || el.h}`, more: ' style="overflow:visible"' })} />`;
const PadEl = ({ el, paper }) => html`<${Raw} s=${svg(el.w, el.h, (el.parts || []).map((p) => (p.w ? `<path d="${safe(p.d)}" stroke="${safe(inkOn(p.c, paper))}" stroke-width="${+p.w}" stroke-linejoin="round" opacity="${+p.a || 1}"/>` : `<path d="${safe(p.d)}" fill="${safe(inkOn(p.c, paper))}" opacity="${+p.a || 1}"/>`)).join(''), { vb: (el.vb || [0, 0, el.w, el.h]).map(Number).join(' ') })} />`;
const MODEL = { cal: calModel, table: tableModel, track: trackModel };
export const modelOf = (el, page) => MODEL[el.t](el, page);
function GridEl({ el, page, paper, mode, writing }) {
  const m = useMemo(() => modelOf(el, page), [el, page]), tiny = el.t === 'track' && el.k !== 'grid' ? '' : 'is-tiny';
  return html`<${Raw} s=${m.svg} />${m.texts.map((t) => html`<div key=${t.k} class="jn-at" style=${{ left: f(t.x) + 'px', top: f(t.y) + 'px', width: f(t.w) + 'px', height: f(t.h) + 'px' }}><${Words} t=${t} text=${t.s} paper=${paper} hidden=${writing && writing === (t.k[0] === 'n' ? t.k.slice(1) : t.k)} /></div>`)}
    ${mode === 'view' && m.cells.map((c) => html`<button type="button" key=${'b' + c.k} class=${cx('jn-cell', tiny)} data-k=${c.k} aria-label=${c.label} aria-pressed=${c.on} style=${{ left: f(c.x) + 'px', top: f(c.y) + 'px', width: f(c.w) + 'px', height: f(c.h) + 'px' }}></button>`)}`;
}
const Simple = { sticker: (el) => stickerSVG(el.s, el.w, el.color), tape: (el) => tapeSVG(el.s, el.w, el.h), shape: shapeSVG, moon: (el, page) => moonSVG(shiftDate(page.date, el.at), el.w, el.lit, el.dark), sky: (el, page) => (page.weather?.sky ? stickerSVG('sky.' + page.weather.sky, el.w) : ''), mood: (el, page) => (page.mood ? stickerSVG('mood.m' + page.mood, el.w, safe(el.color)) : '') };
const FULL = { text: TextEl, photo: PhotoEl, stamp: StampEl, ink: InkEl, pad: PadEl, cal: GridEl, table: GridEl, track: GridEl };
const NAMES = { text: '文字', photo: '照片', sticker: '貼紙', tape: '膠帶', stamp: '印章', ink: '筆畫', pad: '手寫', shape: '圖形', cal: '月曆', table: '表格', track: '點點看', moon: '月亮', sky: '天氣', mood: '心情' };
export const typeName = (el) => (el.t === 'text' ? listText(el, {}).slice(0, 14) || el.hint || '文字' : NAMES[el.t] || '東西');
const taps = (el) => (el.t === 'text' ? !el.d && el.role : ['photo', 'cal', 'table', 'track'].includes(el.t));

export function boxStyle(el) { return { left: f(el.x) + 'px', top: f(el.y) + 'px', width: f(el.w) + 'px', height: f(el.h) + 'px', transform: el.r || el.flip ? `rotate(${f(el.r || 0)}deg)${el.flip ? ' scaleX(-1)' : ''}` : undefined, opacity: el.o ?? undefined }; }
function Box({ el, page, paper, mode, writing, children }) {
  const C = FULL[el.t], live = mode === 'view' && taps(el);
  return html`<div class=${cx('jn-el', 'is-' + el.t, live && 'is-live', writing && 'is-writing', el.hide && 'is-off')} data-el=${el.id} style=${boxStyle(el)} ...${live && (el.t === 'text' || (el.t === 'photo' && !el.blob)) ? { role: 'button', tabindex: 0, 'aria-label': el.t === 'photo' ? '放一張照片' : `${el.hint || '寫字'}${el.text ? '：' + el.text.slice(0, 40) : ''}` } : {}}>
    ${C ? html`<${C} el=${el} page=${page} paper=${paper} mode=${mode} writing=${writing} />` : Simple[el.t] ? html`<${Raw} c=${cx('jn-svg', mode !== 'mini' && el.t === 'sticker' && 'has-edge')} s=${Simple[el.t](el, page)} />` : null}${children}</div>`;
}

/** 單獨畫一個東西（抽屜裡的預覽、圖層清單） */
export function ElThumb({ el, page, w, h, pad = 0.84 }) { const k = Math.min((w * pad) / el.w, (h * pad) / el.h), e = { ...el, x: (w / k - el.w) / 2, y: (h / k - el.h) / 2 }; return html`<span class="jn-thumb" aria-hidden="true" style=${{ width: w + 'px', height: h + 'px' }}><span style=${{ transform: `scale(${f(k)})` }}><${Box} el=${e} page=${page} paper=${{}} mode="mini" /></span></span>`; }
/** page：{ date, style, paper, elements, mood, weather, place }；w：畫面上的寬。writing：正在打字的 { id, k }；children 會疊在紙上面（編輯用的框） */
export function PageView({ page, w = W, mode = 'mini', writing, class: cls, children, pageRef, ...rest }) {
  const meta = useMemo(() => ({ date: page.date, style: page.style, mood: page.mood, weather: page.weather, place: page.place }), [page.date, page.style, page.mood, page.weather, page.place]), paper = paperOf(page.paper), plain = mode === 'mini' && w < 180, bg = usePaper(page.paper, plain), list = page.elements || [], shown = useMemo(() => layers(list, paper, page.style), [page.elements, paper, page.style]);
  useEffect(() => { wakeFonts([...new Set(list.map((e) => e.font).filter(Boolean)), styleOf(page.style).pen, styleOf(page.style).small]); }, [page.elements, page.style]);
  return html`<div class=${cx('jn-sheet', 'is-' + mode, paper.dark && 'is-dark', cls)} style=${{ width: f(w) + 'px', height: f((w * H) / W) + 'px' }} ...${rest}><div class="jn-page" ref=${pageRef} style=${{ ...bg, transform: w === W ? undefined : `scale(${w / W})` }}>
    ${shown.map(([el, under]) => (el.hide && mode !== 'edit' ? null : html`<${Keep} of=${Box} key=${el.id} el=${el} page=${meta} paper=${under} mode=${mode} writing=${writing?.id === el.id ? writing.k ?? true : undefined} />`))}${children}</div></div>`;
}
/** 照外框的寬自動決定大小 */
export const paperEdge = (id) => mix(paperOf(id).base, '#5B4636', 0.16);
export const seedFor = seedOf;
export { Icon };

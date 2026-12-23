// 翻一本手帳。寬的畫面是左右兩頁，手機是一頁一頁；可以拖著翻、按鍵盤、拉底下的橫條。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Page, Empty, Btn, IconBtn, Slider, cx, useSize, sheet, menu, reduced, isPhone } from '../../core/ui.mjs';
import { inField } from '../../core/ui/hooks.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { toDate, WEEK } from '../../core/time.mjs';
import { PageView } from './page.mjs';
import { Lazy } from './pick.mjs';
import { Cover, designCover } from './cover.mjs';
import { pagesIn, isBlank } from './data.mjs';
import { isShut } from './shut.mjs';
import { askOpen } from './lock.mjs';
import { saveBook } from './share.mjs';

const still = () => reduced.peek() || document.documentElement.dataset.motion === 'off';
const dayOf = (d) => `${+d.slice(5, 7)}/${+d.slice(8)} 週${WEEK[toDate(d).getDay()]}`;

/** 翻頁。pages 從 1 開始，0 是封面。cover(w) 回傳封面 */
export function Flip({ cover, pages, cur, onCur }) {
  const box = useRef(), leaf = useRef(), { w: sw, h: sh } = useSize(box), two = sw > 720 && sw > sh, last = pages.length, w = Math.floor(Math.max(120, Math.min((two ? (sw - 72) / 2 : sw - 40), ((sh - 28) * 5) / 7, 620))), h = w * 1.4;
  const [turn, setTurn] = useState(null), g = useRef(null), raf = useRef(0), k = Math.ceil(cur / 2), max = Math.ceil(last / 2), can = (d) => (two ? (d > 0 ? k < max : k > 0) : d > 0 ? cur < last : cur > 0);
  const face = (i) => (i < 0 || i > last ? null : i === 0 ? cover(w) : html`<${PageView} key=${pages[i - 1].id || i} page=${pages[i - 1]} w=${w} mode="out" />`);
  const paint = (p, d) => { const el = leaf.current; if (!el) return; const a = d > 0 ? p : 1 - p; el.style.transform = `rotateY(${-180 * a}deg)`; el.style.setProperty('--dim', Math.sin(Math.PI * a).toFixed(3)); };
  const land = (d, done) => { setTurn(null); if (done) onCur(two ? Math.max(0, Math.min(last, d > 0 ? 2 * k + 1 : 2 * k - 2)) : cur + d); };
  /** 從現在翻到的角度，順順地翻完或放回去 */
  const run = (d, from, to) => { cancelAnimationFrame(raf.current); const t0 = performance.now(), ms = Math.max(120, 460 * Math.abs(to - from)); const step = (t) => { const u = Math.min(1, (t - t0) / ms), e = 1 - (1 - u) ** 3; paint(from + (to - from) * e, d); if (u < 1) raf.current = requestAnimationFrame(step); else land(d, to === 1); }; raf.current = requestAnimationFrame(step); };
  const go = (d) => { if (turn || !can(d)) return; if (still()) return land(d, true); setTurn({ d, auto: true }); };
  useEffect(() => { if (!turn) return; paint(g.current?.p || 0, turn.d); if (turn.auto) run(turn.d, 0, 1); }, [turn]); useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const api = useRef(); api.current = go; useEffect(() => { const f = (e) => { if (inField(e.target) || document.querySelector('.cz-sheet')) return; const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1, ' ': 1 }[e.key]; if (d) { e.preventDefault(); api.current(d); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const down = (e) => { if (e.button > 0 || turn) return; g.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, p: 0 }; }, move = (e) => {
    const s = g.current; if (!s) return; const dx = e.clientX - s.x; if (!s.d) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return; const d = dx < 0 ? 1 : -1; if (!can(d) || still()) { s.dead = true; return; } if (s.dead) return; s.d = d; e.currentTarget.setPointerCapture?.(e.pointerId); setTurn({ d }); } s.p = Math.max(0, Math.min(1, (-dx * s.d) / (w * (two ? 1.8 : 1.05)))); paint(s.p, s.d);
  }, up = (e) => { const s = g.current; g.current = null; if (!s) return; if (s.d) { const fast = Math.abs(e.clientX - s.x) / Math.max(1, e.timeStamp - s.t) > 0.45 && s.p > 0.06; return run(s.d, s.p, s.p > 0.32 || fast ? 1 : 0); } if (e.type === 'pointercancel') return; const dx = e.clientX - s.x; if (s.dead && Math.abs(dx) > 40) return go(dx < 0 ? 1 : -1); if (Math.abs(dx) > 10 || Math.abs(e.clientY - s.y) > 10) return; const r = box.current.getBoundingClientRect(); go(e.clientX - r.left > r.width / 2 ? 1 : -1); };
  // 翻的時候有四個位置：左邊底下、右邊底下、翻起來那一張的正面和背面
  const d = turn?.d, S = two ? { left: d < 0 ? 2 * k - 3 : 2 * k - 1, right: d > 0 ? 2 * k + 2 : 2 * k, front: d > 0 ? 2 * k : 2 * k - 2, back: d > 0 ? 2 * k + 1 : 2 * k - 1 } : { left: null, right: d > 0 ? cur + 1 : cur, front: d > 0 ? cur : cur - 1, back: null }, thick = Math.min(5, Math.ceil(last / 12));
  return html`<div class="jn-flip" ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>${sw > 0 && html`<div class=${cx('jn-spread', two && 'is-two')} style=${{ width: (two ? 2 * w : w) + 'px', height: h + 'px', '--w': w + 'px' }}>
    ${two && S.left > 0 && html`<div class="jn-pg is-l" style=${{ '--t': Math.min(thick, k) }}>${face(S.left)}</div>`}${S.right <= last && html`<div class="jn-pg is-r" style=${{ '--t': two ? Math.min(thick, max - k) : 2 }}>${face(S.right)}</div>`}
    ${turn && html`<div class="jn-leaf" ref=${leaf}><div class="is-f">${face(S.front)}</div><div class="is-b">${S.back != null ? face(S.back) : null}</div></div>`}</div>`}</div>`;
}

/** 整個畫面的閱讀：標題、翻頁、底下的橫條 */
export function Reader({ title, cover, pages, more, action, empty }) {
  useBare(); const pane = usePane(), [cur, setCur] = useState(0), at = Math.min(cur, pages.length), p = at > 0 ? pages[at - 1] : null, w = isPhone.value ? Math.floor((Math.min(innerWidth, 560) - 56) / 3) : 104;
  const all = () => sheet(({ close }) => html`<div class="jn-tiles" style=${{ '--w': w + 'px' }}>${pages.map((x, i) => html`<button type="button" key=${x.id || i} class=${cx('jn-tile-b', at === i + 1 && 'is-on')} onClick=${() => { setCur(i + 1); close(); }}><${Lazy} w=${w} h=${w * 1.4}>${() => html`<${PageView} page=${x} w=${w} />`}</${Lazy}><b>${x.name || dayOf(x.date)}</b></button>`)}</div>`, { title: `全部 ${pages.length} 頁`, size: 'l' });
  return html`<div class="jn-read"><header><${IconBtn} n="caret-left" label="返回" onClick=${pane.back} /><h1>${title}</h1>${p && action?.(p)}${pages.length > 1 && html`<${IconBtn} n="layout-grid" label="全部的頁" onClick=${all} />`}${more && html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, more())} />`}</header>
    <${Flip} cover=${cover} pages=${pages} cur=${at} onCur=${setCur} /><footer>${pages.length ? html`<${Slider} label="翻到哪一頁" value=${at} min=${0} max=${pages.length} onChange=${setCur} /><span aria-live="polite">${p ? p.name || dayOf(p.date) : '封面'}</span>` : empty}</footer></div>`;
}

export default function Book({ id }) {
  const pane = usePane(), b = store.get(id); if (!b || b.deletedAt) return html`<${Page} title="手帳" back><${Empty} icon="notebook" title="這一本不在了" text="可能刪掉了，垃圾桶裡還找得到。" /></${Page}>`;
  if (isShut(b)) return html`<${Page} title=${b.title} back><${Empty} icon="lock-keyhole" title="這一本鎖著" text="打開鎖才看得到裡面寫的。" action=${html`<${Btn} kind="primary" onClick=${() => askOpen(b.id)}>打開</${Btn}>`} /></${Page}>`;
  const pages = pagesIn(id).filter((p) => !isBlank(p)), write = () => { settings.set('journal.book', b.id); pane.go('#/journal'); };
  return html`<${Reader} title=${b.title} pages=${pages} cover=${(w) => html`<${Cover} book=${b} w=${w} />`} action=${(p) => html`<${Btn} size="s" kind="plain" icon="pencil-line" onClick=${() => pane.go((b.report ? '#/journal/edit/' : '#/journal/') + p.id)}>${b.report ? '裝飾' : '寫'}</${Btn}>`} empty=${html`<p class="jn-say">這一本還沒有寫。</p><${Btn} kind="soft" onClick=${write}>從今天開始寫</${Btn}>`}
    more=${() => [{ icon: 'palette', label: '設計封面', run: () => designCover(b) }, pages.length > 0 && { icon: 'file-down', label: '存成 PDF', run: () => saveBook(b, pages) }, !b.report && { icon: 'bookmark', label: '以後寫在這一本', run: write }]} />`;
}

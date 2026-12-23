// 選版型：照風格、用途、頁幅翻，或打字找；自己存的也在裡面。預覽直接放進現在的字和照片，點了就換。
import { html, useState, useMemo, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { sheet, IconBtn, Btn, Seg, Search, Empty, cx, menu, prompt, toast, isPhone, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { foldReady } from '../../core/find.mjs';
import { PageView } from './page.mjs';
import { styleOf } from './styles.mjs';
import { LAYOUTS, USES, SPANS, blankPage, layoutOf, findLayouts } from './layouts.mjs';
import { relayout, templates, draftOf, STYLES } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 畫面上看得到才畫，一次畫十頁手機會卡 */
export function Lazy({ w, h, children, ...rest }) {
  const r = useRef(), [on, set] = useState(false);
  useEffect(() => { if (on || !r.current) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { set(true); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(r.current); return () => io.disconnect(); }, [on]);
  return html`<div ref=${r} class="jn-lazy" style=${{ width: w + 'px', height: h + 'px' }} ...${rest}>${on && children()}</div>`;
}
/** 捲到附近才畫，捲遠了就收掉：一百多頁都留著，手機會越捲越卡 */
function Near({ w, children }) {
  const r = useRef(), [on, set] = useState(false);
  useEffect(() => { const io = new IntersectionObserver((e) => set(e.at(-1).isIntersecting), { root: r.current.closest('.cz-sheet-b'), rootMargin: '320px 0px' }); io.observe(r.current); return () => io.disconnect(); }, []);
  return html`<div ref=${r} class="jn-lazy" style=${{ width: w + 'px', height: w * 1.4 + 'px' }}>${on && children()}</div>`;
}
function Tile({ make, title, sub, on, onClick, onMenu, w }) {
  return html`<div class=${cx('jn-tile', on && 'is-on')}><button type="button" class="jn-tile-b" aria-pressed=${on} aria-label=${`${title}${sub ? '・' + sub : ''}`} onClick=${onClick}><${Near} w=${w}>${() => html`<${PageView} page=${make()} w=${w} mode="sample" />`}</${Near}><b>${title}</b>${sub && html`<small>${sub}</small>`}</button>${onMenu && html`<${IconBtn} n="dots-three" size="s" label=${`「${title}」的選項`} onClick=${onMenu} />`}</div>`;
}
const BY = [{ v: 'style', label: '風格' }, { v: 'use', label: '用途' }, { v: 'span', label: '頁幅' }], VALUES = { style: STYLES.map((s) => [s.id, s.name.slice(0, 2), s.main]), use: USES, span: SPANS };
// 最近用過的版型（自己存的也算）。刪掉的就不出現
const lately = (own) => settings.peek('journal.layouts', []).map((id) => layoutOf(id) || own.find((t) => t.id === id)).filter(Boolean);
const remember = (id) => settings.set('journal.layouts', [id, ...settings.peek('journal.layouts', []).filter((x) => x !== id)].slice(0, 12));
function Picker({ page, use, close, onPick, fresh }) {
  const own = templates(), recent = useMemo(() => lately(own), []), [by, setBy] = useState('style'), [at, setAt] = useState(() => (own.some((t) => t.id === page.layout) ? 'own' : page.style || 'cream')), [q, setQ] = useState(''), [now, setNow] = useState(fresh ? null : page.layout), w = isPhone.value ? Math.floor((Math.min(innerWidth, 560) - 48 - 24) / 3) : 104, box = useRef(), drawn = useRef(new Map()).current, finding = !!q.trim();
  const tabs = [...(recent.length ? [['recent', '最近']] : []), ...VALUES[by], ...(own.length ? [['own', '我的']] : [])], here = layoutOf(page.layout);
  const list = useMemo(() => (finding ? findLayouts(q, own) : at === 'own' ? own : at === 'recent' ? recent : LAYOUTS.filter((l) => l[by] === at).sort((a, b) => (by === 'style' ? (b.use === use) - (a.use === use) : (b.style === page.style) - (a.style === page.style)))), [q, by, at, own, foldReady()]);
  const make = (l) => { if (!drawn.has(l.id)) drawn.set(l.id, { ...page, ...(fresh ? (l.make ? blankPage(l.id) : relayout({ ...page, elements: [], keep: null }, l.id)) : relayout(page, l.id)) }); return drawn.get(l.id); };
  useEffect(() => { box.current?.closest('.cz-sheet-b')?.scrollTo?.(0, 0); }, [by, at, q]);
  useLayoutEffect(() => { const t = box.current?.querySelector('.jn-tabs'), b = t?.querySelector('.is-on'); if (b) t.scrollLeft = b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2; }, [by, at, finding]);
  const pick = (l) => { setNow(l.id); onPick(l.id); if (fresh) { remember(l.id); close(l.id); } }, turn = (v) => { setBy(v); setAt(v === 'style' ? page.style || 'cream' : v === 'use' ? use || here?.use || 'day' : here?.span || 'day'); };
  const more = (e, t) => menu(e.currentTarget, [{ icon: 'pencil-line', label: '改名', run: async () => { const v = await prompt({ title: '版型名稱', value: t.title }); if (v?.trim()) store.update(t.id, { title: v.trim() }, { label: '改版型名稱' }); } }, { icon: 'trash', label: '刪除', danger: true, run: () => { store.remove([t.id], { label: '刪除版型' }); toast('刪掉了，寫過的頁不受影響', { undo: true }); } }]);
  const say = finding ? (list.length ? `找到 ${list.length} 款` : '') : at === 'own' ? '把喜歡的一頁存成版型，之後點了就用。在那一頁的「更多」裡存。' : by === 'style' && at !== 'recent' ? `${styleOf(at).sub}：${styleOf(at).say}` : '', sub = (l) => (!l.make ? '我的' : by === 'style' && !finding && at !== 'recent' ? USES.find((u) => u[0] === l.use)?.[1] : styleOf(l.style).name);
  return html`<div class="jn-picker" ref=${box}><div class="jn-find"><${Search} value=${q} onInput=${setQ} placeholder="找版型" />${!finding && html`<${Seg} label="怎麼分" value=${by} onChange=${turn} options=${BY} />`}</div>
    ${!finding && html`<div class="jn-tabs" role="tablist" aria-label=${BY.find((b) => b.v === by).label}>${tabs.map(([id, name, c]) => html`<button type="button" role="tab" key=${id} aria-selected=${at === id} class=${cx(at === id && 'is-on')} onClick=${() => setAt(id)}>${c && html`<i style=${{ background: c }}></i>`}${name}</button>`)}</div>`}
    ${say && html`<p class="jn-say" aria-live="polite">${say}</p>`}
    ${list.length ? html`<div class="jn-tiles" style=${{ '--w': w + 'px' }}>${list.map((l) => html`<${Tile} key=${l.id} w=${w} make=${() => make(l)} title=${l.name || l.title} sub=${sub(l)} on=${now === l.id} onClick=${() => pick(l)} onMenu=${!l.make && ((e) => more(e, l))} />`)}</div>` : html`<${Empty} small icon="layout-template" title="沒有這種版型" text="換個短一點的詞試試" action=${html`<${Btn} size="s" onClick=${() => setQ('')}>看全部</${Btn}>`} />`}</div>`;
}
/** 換這一頁的版型。每次都從原本那一頁重新排，換來換去字也不會少 */
export function pickLayout({ save, peek }) {
  const from = peek(), step = 'jnlay' + Date.now(); let last = from.layout;
  const keep = () => { if (last !== from.layout) remember(last); };                    // 試來試去的不算，關掉時留著的那一款才算用過
  return sheet(({ close }) => html`<${Picker} page=${from} close=${close} onPick=${(id) => { last = id; save(() => ({ ...relayout(from, id) }), { label: '換版型', merge: step }); }} />`, { title: '版型', size: 'l', side: !isPhone.peek(), clear: true, cls: 'jn-pick' }).done.finally(keep);
}
/** 選一個版型來開新的一頁，回傳版型 id */
export const pickNew = (date, { title = '新的一頁', use } = {}) => sheet(({ close }) => html`<${Picker} page=${draftOf(date)} use=${use} fresh close=${close} onPick=${() => {}} />`, { title, size: 'l', cls: 'jn-pick' }).done;

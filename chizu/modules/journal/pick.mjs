// 選版型：六種風格各十頁，加上自己存的。預覽直接放進現在的字和照片，點了就換。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { sheet, Btn, IconBtn, cx, menu, prompt, toast, isPhone } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { PageView } from './page.mjs';
import { STYLES, styleOf } from './styles.mjs';
import { LAYOUTS, USES, blankPage } from './layouts.mjs';
import { relayout, templates, draftOf } from './data.mjs';

const useName = (id) => USES.find((u) => u[0] === id)?.[1] || '';
/** 畫面上看得到才畫，一次畫十頁手機會卡 */
export function Lazy({ w, h, children, ...rest }) {
  const r = useRef(), [on, set] = useState(false);
  useEffect(() => { if (on || !r.current) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { set(true); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(r.current); return () => io.disconnect(); }, [on]);
  return html`<div ref=${r} class="jn-lazy" style=${{ width: w + 'px', height: h + 'px' }} ...${rest}>${on && children()}</div>`;
}
function Tile({ page, title, sub, on, onClick, onMenu, w }) {
  return html`<div class=${cx('jn-tile', on && 'is-on')}><button type="button" class="jn-tile-b" aria-pressed=${on} aria-label=${`${title}${sub ? '・' + sub : ''}`} onClick=${onClick}><${Lazy} w=${w} h=${w * 1.4}>${() => html`<${PageView} page=${page} w=${w} mode="sample" />`}</${Lazy}><b>${title}</b>${sub && html`<small>${sub}</small>`}</button>${onMenu && html`<${IconBtn} n="dots-three" size="s" label=${`「${title}」的選項`} onClick=${onMenu} />`}</div>`;
}
function Picker({ page, use, close, onPick, fresh }) {
  const own = templates(), [st, setSt] = useState(() => (own.some((t) => t.id === page.layout) ? 'own' : page.style || 'cream')), [now, setNow] = useState(fresh ? null : page.layout), w = isPhone.value ? Math.floor((Math.min(innerWidth, 560) - 32 - 24) / 3) : 104, box = useRef();
  const list = st === 'own' ? own : LAYOUTS.filter((l) => l.style === st).sort((a, b) => (b.use === use) - (a.use === use));
  const previews = useMemo(() => new Map(list.map((l) => [l.id, { ...page, ...(fresh ? (l.make ? blankPage(l.id) : relayout({ ...page, elements: [], keep: null }, l.id)) : relayout(page, l.id)) }])), [st, own.length]);
  useEffect(() => { box.current?.closest('.cz-sheet-b')?.scrollTo?.(0, 0); }, [st]);
  const pick = (l) => { setNow(l.id); onPick(l.id); if (fresh) close(l.id); };
  const more = (e, t) => menu(e.currentTarget, [{ icon: 'pencil-line', label: '改名', run: async () => { const v = await prompt({ title: '模板名稱', value: t.title }); if (v?.trim()) store.update(t.id, { title: v.trim() }, { label: '改模板名稱' }); } }, { icon: 'trash', label: '刪除', danger: true, run: () => { store.remove([t.id], { label: '刪除模板' }); toast('刪掉了，寫過的頁不受影響', { undo: true }); } }]);
  const tabs = [...STYLES.map((s) => [s.id, s.name.slice(0, 2), s.main]), ...(own.length ? [['own', '我的', null]] : [])];
  return html`<div class="jn-picker" ref=${box}><div class="jn-tabs" role="tablist" aria-label="風格">${tabs.map(([id, name, c]) => html`<button type="button" role="tab" key=${id} aria-selected=${st === id} class=${cx(st === id && 'is-on')} onClick=${() => setSt(id)}>${c && html`<i style=${{ background: c }}></i>`}${name}</button>`)}</div>
    <p class="jn-say">${st === 'own' ? '自己存的版型。到「裝飾」裡排好一頁，就能存成模板。' : `${styleOf(st).sub}：${styleOf(st).say}`}</p>
    <div class="jn-tiles" style=${{ '--w': w + 'px' }}>${list.map((l) => html`<${Tile} key=${l.id} w=${w} page=${previews.get(l.id)} title=${l.name || l.title} sub=${useName(l.use)} on=${now === l.id} onClick=${() => pick(l)} onMenu=${st === 'own' && ((e) => more(e, l))} />`)}</div></div>`;
}
/** 換這一頁的版型。每次都從原本那一頁重新排，換來換去字也不會少 */
export function pickLayout({ save, peek }) {
  const from = peek(), step = 'jnlay' + Date.now();
  return sheet(({ close }) => html`<${Picker} page=${from} close=${close} onPick=${(id) => save(() => ({ ...relayout(from, id) }), { label: '換版型', merge: step })} />`, { title: '版型', size: 'l', side: !isPhone.peek(), clear: true, cls: 'jn-pick' }).done;
}
/** 選一個版型來開新的一頁，回傳版型 id */
export const pickNew = (date, { title = '新的一頁', use } = {}) => sheet(({ close }) => html`<${Picker} page=${draftOf(date)} use=${use} fresh close=${close} onPick=${() => {}} />`, { title, size: 'l', cls: 'jn-pick' }).done;

// 布展：左邊調，右邊就是現場。手機先調，再走進去看。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { usePane } from '../../core/router.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Area, Btn, EditText, Field, Icon, IconBtn, Input, Page, Seg, cx, loadCSS, menu, moveIn, pickObject, prompt, sheet, toast, useSort } from '../../core/ui.mjs';
import { pickFromAlbum } from '../album/pick.mjs';
import { itemsOf, shelves } from '../collection/data.mjs';
import { Cover } from '../collection/cover.mjs';
import { openForm } from '../home/life/form.mjs';
import { Gone, attempt } from '../home/life/kit.mjs';
import { addTo, change, regroup, showOf, workOf } from './data.mjs';
import { LIGHTS, WALLS } from './halls.mjs';
import { Piece } from './piece.mjs';
import { WAYS, foreword } from './plan.mjs';
import { measured } from './shape.mjs';
import { HallPick } from './start.mjs';
import { Room } from './visit.mjs';

loadCSS(new URL('./halls.css', import.meta.url).href);
const SIZE = [['xl', '特大'], ['l', '大'], ['m', '中'], ['s', '小']];
function PickItems({ have, close }) {
  const list = shelves().filter((s) => !s.home && itemsOf(s.id).length), [part, setPart] = useState(list[0]?.id), [on, set] = useState([]), s = list.find((x) => x.id === part); if (!list.length) return html`<p class="lf-note">收藏館還是空的。</p>`;
  return html`<div class="gy-pick"><${Seg} value=${part} label="哪一種" options=${list.slice(0, 6).map((x) => ({ v: x.id, label: x.name }))} onChange=${setPart} /><div>${itemsOf(part).map((x) => html`<button type="button" key=${x.id} class=${cx(on.includes(x.id) && 'is-on')} disabled=${have.has(x.id)} aria-pressed=${on.includes(x.id)} aria-label=${x.title} onClick=${() => set(on.includes(x.id) ? on.filter((y) => y !== x.id) : [...on, x.id])}><${Cover} x=${x} shelf=${s} /><i><${Icon} n="check" size=${16} /></i></button>`)}</div><footer><${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${() => close(on)}>${on.length ? `掛 ${on.length} 件` : '選幾件'}</${Btn}></footer></div>`;
}
async function askWords(ex) { const x = await openForm({ title: '牆上的一句話', icon: 'quote', ok: '掛上去', value: { quote: '' }, fields: [{ id: 'quote', label: '內容', type: 'area', rows: 4, auto: true, required: '寫一句話' }], save: (d) => d }); return x?.quote?.trim() ? [{ quote: x.quote.trim() }] : null; }
function addMenu(e, ex, sec) {
  const have = new Set(ex.sections.flatMap((s) => s.items.map((i) => i.ref))), put = (refs) => { const l = (refs || []).filter((r) => typeof r !== 'string' || !have.has(r)); if (l.length) { addTo(ex, l, sec); toast(`掛上 ${l.length} 件`, { undo: true }); } }, el = e.currentTarget;
  menu(el, [{ label: '從收藏館', icon: 'library-big', run: async () => put(await sheet(({ close }) => html`<${PickItems} have=${have} close=${close} />`, { title: '從收藏館挑', size: 'l' }).done) }, { label: '從相冊', icon: 'images', run: async () => put((await pickFromAlbum({ title: '挑照片' }))?.map((o) => o.id)) }, { label: '筆記、手帳、作品', icon: 'file-text', run: async () => { const o = await pickObject(el, { not: [...have, ex.id].filter(Boolean), title: '掛哪一件' }); if (o) { if (workOf({ id: 'x', ref: o.id })) put([o.id]); else toast('這一件沒有圖也沒有字，掛不上去'); } } }, { label: '一句話', icon: 'quote', run: async () => put(await askWords(ex)) }]);
}
function Sec({ ex, s, i }) {
  const grid = useRef(), set = (patch, label) => change(ex.id, { sections: store.peek(ex.id).sections.map((x) => (x.id === s.id ? { ...x, ...patch } : x)) }, label), item = (id, patch, label = '布展') => set({ items: store.peek(ex.id).sections.find((x) => x.id === s.id).items.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, label); useSort(grid, { onSort: ({ id, index }) => set({ items: moveIn(s.items, id, index) }, '排順序') });
  const others = ex.sections.filter((x) => x.id !== s.id), shift = (d) => { const l = [...ex.sections]; [l[i], l[i + d]] = [l[i + d], l[i]]; change(ex.id, { sections: l }, '排展區'); }, words = async (it, w) => { const x = await openForm({ title: '說明牌', icon: 'pencil', ok: '寫好了', value: { title: w.title, text: w.text }, fields: [{ id: 'title', label: '標題', type: 'text' }, { id: 'text', label: '說明', type: 'area', rows: 4 }], save: (d) => d }); if (x) item(it.id, { title: x.title.trim(), text: x.text.trim() }, '寫說明牌'); };
  const tile = (it, w) => (e) => menu(e.currentTarget, [...SIZE.map(([v, label]) => ({ label, checked: (it.size || 'm') === v, run: () => item(it.id, { size: v }, '改大小') })), '-', { label: '寫說明牌', icon: 'pencil', run: () => words(it, w) }, others.length > 0 && { label: '移到', icon: 'arrow-right', sub: others.map((o) => ({ label: o.title || '沒有名字的那一區', run: () => change(ex.id, { sections: ex.sections.map((x) => (x.id === s.id ? { ...x, items: x.items.filter((y) => y.id !== it.id) } : x.id === o.id ? { ...x, items: [...x.items, it] } : x)) }, '移到別區') })) }, { label: '拿下來', icon: 'x', danger: true, run: () => { set({ items: s.items.filter((x) => x.id !== it.id) }, '拿下一件'); toast('拿下來了', { undo: true }); } }], { title: w.title || '這一件' });
  return html`<section class="gy-sec"><header><${EditText} value=${s.title} placeholder="這一區叫什麼" onSave=${(v) => set({ title: v.trim() }, '改區名')} /><${IconBtn} n="dots-three" label=${`「${s.title || '這一區'}」更多`} onClick=${(e) => menu(e.currentTarget, [{ label: s.text ? '改這一區的說明' : '寫這一區的說明', icon: 'pencil', run: async () => { const t = await prompt({ title: '這一區的說明', value: s.text || '', multiline: true }); if (t !== null) set({ text: t.trim() }, '寫說明'); } }, i > 0 && { label: '往前一區', icon: 'arrow-up', run: () => shift(-1) }, i < ex.sections.length - 1 && { label: '往後一區', icon: 'arrow-down', run: () => shift(1) }, '-', { label: '拿掉這一區', icon: 'trash-2', danger: true, run: () => { change(ex.id, { sections: ex.sections.filter((x) => x.id !== s.id) }, '拿掉一區'); toast('拿掉了，作品還在原本的地方', { undo: true }); } }])} /></header><div class="gy-tiles" ref=${grid} data-list=${s.id} data-axis="grid">${s.items.map((it) => { const w = workOf(it); return w && html`<button type="button" key=${it.id} data-id=${it.id} aria-label=${`${w.title || '作品'}，${SIZE.find((x) => x[0] === (it.size || 'm'))[1]}`} style=${{ '--k': Math.min(1.6, w.ratio) }} onClick=${tile(it, w)}><${Piece} w=${w} small /><i>${SIZE.find((x) => x[0] === (it.size || 'm'))[1]}</i></button>`; })}<button type="button" class="gy-add" onClick=${(e) => addMenu(e, ex, s.id)}><${Icon} n="plus" size=${20} /><span>作品</span></button></div></section>`;
}
async function draft(ex, show) {
  const facts = show.works.map((w) => ({ title: w.title, score: w.x?.score ?? null, year: w.x?.year, place: w.place, date: w.date, photo: w.o?.kind === 'media' })), plain = foreword(facts); if (!aiReady('write')) return plain; const ok = show.works.filter((w) => !w.ref || canShareWithAI(store.peek(w.ref))).slice(0, 40);
  try { return (await complete({ use: 'write', system: '替一場個人的小展覽寫前言。台灣繁體中文，60 到 120 字，像朋友帶人看展那樣說話，只寫資料裡有的事，不誇飾、不用條列、不加標題。', prompt: `展名：${show.title}\n${wrapData('展出的東西', ok.map((w) => [w.title, w.meta, w.text].filter(Boolean).join('｜')).join('\n'))}` }))?.trim() || plain; } catch { return plain; }
}
export default function Hang({ id }) {
  const pane = usePane(), ex = store.get(id), recs = store.all('record'), media = store.all('media'), show = useMemo(() => (ex?.kind === 'exhibition' && !ex.deletedAt ? showOf(ex) : null), [ex, recs, media, measured.value]), [busy, set] = useState(false), [offer, setOffer] = useState(null); if (!show) return html`<${Gone} what="這場展" home="#/gallery" />`;
  const put = (k) => (v) => change(id, { [k]: v }, '布展', k), wide = pane.size === 'wide', write = async () => { set(true); await attempt(async () => { const t = await draft(ex, show); if (!ex.intro?.trim()) change(id, { intro: t }, '寫前言'); else setOffer(t); return true; }, null); set(false); };
  const form = html`<div class="gy-hang"><${Field} label="展名"><${Input} value=${ex.title} onInput=${put('title')} /></${Field}><${Field} label="副題"><${Input} value=${ex.sub || ''} placeholder="可以不寫" onInput=${put('sub')} /></${Field}><${Field} label="前言" end=${html`<${Btn} kind="plain" size="s" busy=${busy} onClick=${write}>幫我寫</${Btn}>`}><${Area} rows=${3} value=${ex.intro || ''} placeholder="為什麼辦這場展" onInput=${put('intro')} />${offer && html`<div class="gy-offer"><p>${offer}</p><${Btn} size="s" onClick=${() => { change(id, { intro: offer }, '換前言'); setOffer(null); }}>換成這段</${Btn}><${Btn} size="s" kind="plain" onClick=${() => setOffer(null)}>不用</${Btn}></div>`}</${Field}>
    <${Field} label="展場"><${HallPick} value=${show.hall.v} onChange=${(v) => change(id, { venue: v, wall: '', light: '' }, '換展場')} /></${Field}><${Field} label="牆色"><div class="gy-walls" role="radiogroup" aria-label="牆色">${WALLS.map((w) => html`<button type="button" role="radio" key=${w.v} aria-checked=${w.v === show.wall.v} aria-label=${w.label} title=${w.label} style=${{ background: w.c }} onClick=${() => put('wall')(w.v)} />`)}</div></${Field}><${Field} label="燈光"><${Seg} block label="燈光" value=${show.light} options=${LIGHTS} onChange=${put('light')} /></${Field}>
    ${ex.sections.map((s, i) => html`<${Sec} key=${s.id} ex=${ex} s=${s} i=${i} />`)}<${Btn} block icon="plus" onClick=${() => change(id, { sections: [...ex.sections, { id: shortId(6), title: '', text: '', items: [] }] }, '加一區')}>加一區</${Btn}></div>`;
  return html`<${Page} title="布展" back=${() => pane.go('#/gallery/' + id, { replace: true })} wide=${wide} flush=${wide} more=${() => [{ label: '重新分區', icon: 'layout-grid', sub: WAYS.map((w) => ({ label: w.label, run: () => { regroup(store.peek(id), w.v); toast('重新排好了', { undo: true }); } })) }]} foot=${wide ? null : html`<${Btn} kind="primary" size="l" block icon="footprints" onClick=${() => pane.go('#/gallery/' + id, { replace: true })}>走進去看</${Btn}>`}>${wide ? html`<div class="gy-studio">${form}<div class="gy-live"><${Room} show=${show} look=${async (w) => (await import('./look.mjs')).openLook(show, w)} keys=${false} ends=${{ again: () => {} }} /></div></div>` : form}</${Page}>`;
}

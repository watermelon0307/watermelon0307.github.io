// 課堂筆記（康乃爾）：上面是哪一堂課，左邊重點與提問，右邊筆記，最下面用自己的話總結。複習時可以把筆記遮起來。
import { html, useRef, useState } from '../../../core/lib.mjs';
import { Btn, Seg, DateField, toast, useSize, cx } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { newBlock, blocksToText } from '../../../fmt/blocks.mjs';
import { keywords } from '../../../text/index.mjs';
import { plain } from '../data.mjs';
import { useGroups, useWide, withZone, Text, Piece, RecChip, audioBlock, orEmpty, infoOf, addTime, blank } from './kit.mjs';
import { seekIn, playerIn, Words } from './voice.mjs';

const zoneOf = (b) => (b.type === 'audio' ? 'rec' : b.zone === 'cue' || b.zone === 'sum' ? b.zone : 'main'), stamp = (b, k) => withZone(b, k === 'cue' || k === 'sum' ? k : null);
/** 從筆記裡找出值得問自己的：小標題優先，再來是反覆出現的詞 */
export function cuesFrom(blocks, had = []) {
  const heads = blocks.filter((b) => b.type === 'heading' && plain(b.content || '').trim()).map((b) => plain(b.content).trim()), words = keywords(blocksToText(blocks), { top: 6 }).map((k) => k.word || k.text || k).filter((w) => typeof w === 'string' && w.length > 1);
  const list = heads.length ? heads.map((h) => (/[？?]$/.test(h) ? h : `${h}：重點是什麼？`)) : words.map((w) => `${w}是什麼？`), seen = new Set(had.map((b) => plain(b.content || '').trim())); return [...new Set(list)].filter((x) => !seen.has(x)).slice(0, 8);
}
export default function Lesson({ note, save, apiRef, readOnly }) {
  const box = useRef(), dim = useSize(box), two = (dim?.width || dim?.w || 0) >= 520, [of, put] = useGroups(note, save, ['rec', 'main', 'cue', 'sum'], zoneOf, stamp), [info, set] = infoOf(note, save), [tab, setTab] = useState('main'), [hide, setHide] = useState(false), cue = useRef(null); useWide(box, 1080);
  const recs = of('rec'), seek = (t, id) => seekIn(box.current, t, id), known = [...new Set(store.all('note').filter((n) => n.type === 'lesson' && n.info?.course && n.id !== note.id).map((n) => n.info.course))].slice(0, 5);
  const suggest = () => { const list = cuesFrom(of('main'), of('cue')); if (!list.length) return toast('筆記再多寫一點，才找得出重點'); put('cue', [...of('cue').filter((b) => !blank(b)), ...list.map((content) => newBlock('bullet', { content }))], { label: '列出重點' }); toast(`列了 ${list.length} 個問題，改成你想問自己的`, { undo: true }); };
  const zone = (k, title, placeholder, ref, end) => html`<section class=${'ntty-z is-' + k} aria-label=${title}><h3>${title}${end}</h3><div class=${cx(k === 'main' && hide && 'is-hidden')} onClick=${() => k === 'main' && hide && setHide(false)}><${Text} note=${note} seek=${seek} blocks=${orEmpty(of(k))} apiRef=${ref} readOnly=${readOnly || (k === 'main' && hide)} placeholder=${placeholder} onChange=${(l, i) => put(k, l, i)} /></div></section>`;
  const parts = { cue: zone('cue', '重點與提問', '這段在回答什麼問題', cue, !readOnly && html`<${Btn} size="s" kind="plain" icon="list-plus" onClick=${suggest}>幫我列</${Btn}>`), main: zone('main', '筆記', '老師說了什麼', apiRef, null), sum: zone('sum', '總結', '用自己的話寫兩三句') };
  return html`<div class="ntty-lesson" ref=${box}><header class="ntty-info">
      <label><small>課程</small>${readOnly ? html`<b>${info.course || '沒有寫'}</b>` : html`<input value=${info.course || ''} placeholder="哪一門課" list="ntty-courses" onInput=${(e) => set({ course: e.target.value })} />`}<datalist id="ntty-courses">${known.map((c) => html`<option key=${c} value=${c} />`)}</datalist></label>
      <label><small>老師</small>${readOnly ? html`<b>${info.teacher || '沒有寫'}</b>` : html`<input value=${info.teacher || ''} placeholder="誰教的" onInput=${(e) => set({ teacher: e.target.value })} />`}</label>
      <label><small>日期</small><${DateField} size="s" value=${info.date} onChange=${(date) => set({ date })} /></label>
      ${!readOnly && html`<span class="ntty-info-e"><${RecChip} onDone=${(r) => put('rec', [...of('rec'), audioBlock(r, info.course ? info.course + ' 錄音' : '上課錄音')], { label: '加上課錄音' })} />${recs.length > 0 && html`<${Btn} size="s" kind="plain" icon="clock" onClick=${() => { const el = playerIn(box.current); if (el) addTime(apiRef.current, el.currentTime, { id: recs.length > 1 ? el.closest('[data-med]')?.dataset.med : null }); }}>記時間</${Btn}>`}<${Btn} size="s" kind="plain" icon=${hide ? 'eye' : 'eye-off'} onClick=${() => { setHide(!hide); setTab('cue'); }}>${hide ? '打開筆記' : '遮住來複習'}</${Btn}></span>`}</header>
    ${recs.map((b) => html`<div key=${b.id} data-med=${b.id} class="ntty-track"><${Piece} block=${b} readOnly=${readOnly} onChange=${(p, i) => put('rec', of('rec').map((x) => (x.id === b.id ? { ...x, ...p } : x)), i || { label: '改錄音' })} />${b.transcript?.length > 0 && html`<${Words} lines=${b.transcript} seek=${(t) => seek(t, b.id)} />`}</div>`)}
    ${two ? html`<div class="ntty-cornell">${parts.cue}${parts.main}${parts.sum}</div>` : html`<${Seg} block value=${tab} onChange=${setTab} label="看哪一格" options=${[{ v: 'main', label: '筆記' }, { v: 'cue', label: '重點' }, { v: 'sum', label: '總結' }]} /><div class="ntty-cornell is-one">${parts[tab]}</div>`}</div>`;
}

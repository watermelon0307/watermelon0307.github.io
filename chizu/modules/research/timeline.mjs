// 時間軸：照事情發生的先後，或照來源的年份。事件可以自己加，也可以從存下來的原文裡挑。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Btn, Icon, Check, Seg, Field, Input, Area, Select, Empty, Note, Spinner, sheet, toast, cx } from '../../core/ui.mjs';
import { STANCE, addEvents, byline, datedOf, dropEvent, eventsOf, look, peek, placeOf, setEvent, shortOf, sourcesOf, textOfSource, openToAI } from './data.mjs';
import { yearOf, TYPES } from './cite/cite.mjs';
import { readWhen, whenText, yearText } from './events.mjs';
import { findQuote } from '../clipper/marks.mjs';
import { Mark } from './parts.mjs';
import { openAdd } from './add.mjs';

/** 照什麼排：自己選過就照選的；還沒選過，有事件就看事件 */
export const timeBy = (room) => settings.get('research.timeBy', '') || (room.events?.length ? 'event' : 'source');
export const ByPick = ({ value, onChange }) => html`<${Seg} size="s" label="時間軸照什麼排" value=${value} onChange=${(v) => { settings.set('research.timeBy', v); onChange?.(v); }} options=${[{ v: 'event', label: '照事件' }, { v: 'source', label: '照來源年份' }]} />`;
const grouped = (list, key) => { const out = []; for (const x of list) { const k = key(x); if (out.at(-1)?.k !== k) out.push({ k, l: [] }); out.at(-1).l.push(x); } return out; };

export function BySource({ room, list, ev }) {
  const side = (s) => Object.keys(STANCE).filter((k) => ev.some((e) => e.sourceId === s.id && e.claimId && e.stance === k)), sorted = list.slice().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  if (!list.length) return html`<${Empty} small icon="book-plus" title="還沒有來源" action=${html`<${Btn} onClick=${() => openAdd({ roomId: room.id })}>加來源</${Btn}>`} />`;
  return html`<ol class="rs-time">${grouped(sorted, (s) => yearOf(s) || '沒有日期').map(({ k, l }) => html`<li key=${k}><span class="rs-yr">${k}</span><div>${l.map((s) => html`<a key=${s.id} href=${`#/research/s/${s.id}?room=${room.id}`}><b>${s.title}</b><small>${side(s).map((x) => html`<${Mark} key=${x} stance=${x} />`)}${byline({ ...s, date: '' }) || TYPES[s.type][0]}</small></a>`)}</div></li>`)}</ol>`;
}

const fromOf = (e) => { const s = e.sourceId && peek(e.sourceId); return s && !s.deletedAt ? shortOf(s) : e.sourceId ? '來源不見了' : ''; };
export function ByEvent({ room, query }) {
  const pane = usePane(), list = eventsOf(room), opened = useRef('');
  useEffect(() => { const k = query.event || (query.pick ? 'pick' : ''); if (!k || opened.current === k) return; opened.current = k; const e = list.find((x) => x.id === query.event); if (e) openEvent(room.id, e); else if (query.pick) openPick(room.id); pane.go(`#/research/${room.id}/sources?view=time`, { replace: true }); }, [query.event, query.pick]);
  const acts = html`<${Btn} size="s" icon="plus" onClick=${() => openEvent(room.id)}>加一件事</${Btn}><${Btn} size="s" icon="text-search" onClick=${() => openPick(room.id)}>從來源裡找</${Btn}>`;
  if (!list.length) return html`<${Empty} icon="history" title="哪一年發生了什麼？" text="一件一件記下來，會照先後排好。來源裡有寫年代的句子，也可以直接挑。" action=${html`<div class="rs-evs">${acts}</div>`} />`;
  const small = (e) => [e.from.length > 4 + (e.from[0] === '-') || e.to || e.about ? whenText(e) : '', fromOf(e)].filter(Boolean).join('・');
  return html`<ol class="rs-time">${grouped(list, (e) => yearText(e.from)).map(({ k, l }) => html`<li key=${k}><span class="rs-yr">${k}</span><div>${l.map((e) => html`<button type="button" key=${e.id} onClick=${() => openEvent(room.id, e)}><b>${e.text}</b><small>${small(e)}${!e.sourceId && html`<em>沒寫出處</em>`}</small></button>`)}</div></li>`)}</ol><div class="rs-evs">${acts}</div>`;
}

// ---------- 一件事 ----------
export function openEvent(roomId, old) { return sheet(({ close }) => html`<${One} roomId=${roomId} old=${old?.id ? old : null} init=${old || {}} close=${close} />`, { title: old?.id ? '時間軸上的一件事' : '加一件事', size: 'm' }).done; }
function One({ roomId, old, init, close }) {
  const pane = usePane(), src = sourcesOf(roomId), [f, set] = useState({ when: init.when || whenText(init), text: init.text || '', sourceId: init.sourceId || '', quote: init.quote || '', at: init.at || '' }), put = (k) => (v) => set((x) => ({ ...x, [k]: v })), w = readWhen(f.when), s = f.sourceId && look(f.sourceId), full = s && textOfSource(s), long = f.quote.trim().length > 7, hit = full && long && findQuote(full.text, f.quote), place = s && placeOf(f, s);
  const save = () => { if (!w || !f.text.trim()) return; const d = { ...f, ...w }; if (old) setEvent(roomId, old.id, d); else { const [e] = addEvents(roomId, [d]); toast(e ? '加進時間軸了' : '時間軸上已經有這一件', { undo: !!e, icon: 'history' }); } close(true); };
  return html`<div class="cz-form"><${Field} label="什麼時候" hint=${!w ? '只知道哪一年也可以' : whenText(w) === f.when.trim() ? '' : `讀成：${whenText(w)}`} error=${f.when.trim() && !w ? '看不懂這個時間。可以寫 1979、1979 年 3 月、約 1200 年、西元前 221 年、1939 到 1945。' : ''}><${Input} auto=${!old} value=${f.when} onInput=${put('when')} placeholder="1979 年 3 月" /></${Field}>
    <${Field} label="發生了什麼"><${Area} rows=${2} value=${f.text} onInput=${put('text')} placeholder="一句話" /></${Field}>
    ${src.length > 0 && html`<div class="cz-form-2"><${Field} label="出自"><${Select} label="出自" value=${f.sourceId} onChange=${put('sourceId')} options=${[{ v: '', label: '還沒寫' }, ...src.map((x) => ({ v: x.id, label: shortOf(x) }))]} /></${Field}><${Field} label="在哪裡"><${Input} value=${f.at} onInput=${put('at')} placeholder="頁碼或幾分幾秒" /></${Field}></div>`}
    ${f.sourceId && html`<${Field} label="原文"><${Area} rows=${2} value=${f.quote} onInput=${put('quote')} placeholder="一字不差地抄下來，可以不寫" /></${Field}>${full && long && html`<p class=${cx('rs-check', !hit && 'is-no')}><${Icon} n=${hit ? 'check' : 'info'} size=${16} />${hit ? '在原文裡找得到這一句' : `在${full.part || '存下來的原文'}裡找不到這一句，看看有沒有抄錯`}</p>`}`}
    <${Btn} kind="primary" block disabled=${!w || !f.text.trim()} onClick=${save}>${old ? '儲存' : '加上'}</${Btn}>
    ${old && html`<div class="rs-one-f">${place && html`<${Btn} size="s" kind="plain" icon=${place.out ? 'arrow-up-right' : 'book-open'} onClick=${() => { if (place.out) window.open(place.href, '_blank', 'noopener'); else { close(); pane.go(place.href); } }}>看原文位置</${Btn}>`}<span class="sp" /><${Btn} size="s" kind="plain" icon="trash" onClick=${() => { dropEvent(roomId, old.id); close(); toast('從時間軸拿掉了', { undo: true, icon: 'trash' }); }}>拿掉</${Btn}></div>`}</div>`;
}

// ---------- 從來源裡挑 ----------
export function openPick(roomId) { return sheet(({ close }) => html`<${Pick} roomId=${roomId} close=${close} />`, { title: '從來源裡找事件', side: true }).done; }
const same = (a, b) => a.s.id === b.s.id && a.from === b.from && a.quote === b.quote;
function Pick({ roomId, close }) {
  const room = look(roomId), src = sourcesOf(roomId), read = src.filter((s) => textOfSource(s)), open = read.filter(openToAI), [list, setList] = useState(() => datedOf(room)), [on, setOn] = useState([]), [busy, setBusy] = useState(false), [tip, setTip] = useState(''), ac = useRef(); useEffect(() => () => ac.current?.abort(), []);
  if (!src.length) return html`<${Empty} small icon="book-plus" title="還沒有來源" action=${html`<${Btn} onClick=${() => { close(); openAdd({ roomId }); }}>加來源</${Btn}>`} />`;
  const flip = (x) => setOn((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])), all = list.length > 0 && on.length === list.length, save = () => { const n = addEvents(roomId, on.map(({ s, ...x }) => ({ ...x, sourceId: s.id }))).length; settings.set('research.timeBy', 'event'); close(n); toast(`加了 ${n} 件事`, { undo: true, icon: 'history' }); };
  const ask = async () => { ac.current = new AbortController(); setBusy(true); setTip(''); try { const { readDated } = await import('./ai.mjs'); let n = 0, miss = 0; for (const s of open) { const r = await readDated({ title: s.title, text: textOfSource(s).text, signal: ac.current.signal }); miss += r.missing; const fresh = r.items.map((x) => ({ ...x, s })); setList((l) => { const add = fresh.filter((x) => !l.some((y) => same(x, y))); n += add.length; return [...l, ...add]; }); } setTip(miss ? `另外 ${miss} 句在原文裡找不到，沒有放上來。` : ''); } catch (e) { if (e.name !== 'AbortError') setTip(e.message); } setBusy(false); };
  const none = src.length - read.length;
  return html`<div class="rs-finder">${aiReady() && open.length > 0 && html`<div class="rs-ai"><${Btn} size="s" class="is-ai" icon="sparkle" busy=${busy} onClick=${ask}>請模型再讀一遍</${Btn}></div>`}${tip && html`<${Note}>${tip}</${Note}>`}
    ${!list.length && !busy && html`<${Empty} small icon="text-search" title=${read.length ? '沒有找到新的、寫了年代的句子' : '這些來源都沒有存內文'} text=${read.length ? '也可以自己加一件。' : '把網頁剪下來、放進書架，或在來源貼上摘要，才找得到句子。'} />`}${busy && !list.length && html`<div class="rs-wait"><${Spinner} /></div>`}
    ${list.length > 1 && html`<div class="rs-bar"><small>${list.length} 句寫了年代</small><span class="sp" /><${Btn} size="s" kind="plain" onClick=${() => setOn(all ? [] : list)}>${all ? '都不選' : '全選'}</${Btn}></div>`}
    ${list.map((x) => html`<div class="rs-dated" key=${x.s.id + x.from + x.quote}><${Check} on=${on.includes(x)} onChange=${() => flip(x)} label=${`選「${x.text}」`} /><button type="button" tabindex="-1" onClick=${() => flip(x)}><b>${whenText(x)}</b><span>${x.text}</span><small>${shortOf(x.s)}${x.part ? `・${x.part}` : ''}</small></button></div>`)}
    ${none > 0 && read.length > 0 && html`<p class="rs-dim">${none} 個來源沒有存內文，沒有找。</p>`}
    ${list.length > 0 && html`<div class="rs-take"><${Btn} kind="primary" block disabled=${!on.length} onClick=${save}>${on.length ? `加上這 ${on.length} 件` : '挑幾句'}</${Btn}></div>`}</div>`;
}

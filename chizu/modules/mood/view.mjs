// 心情盒：先問現在，再看這個月
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addMonths, fmtDate, monthGrid, startOfMonth, today, WEEK, toDate } from '../../core/time.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Input, Chip, sheet, toast, useNow, useDebounced, cx } from '../../core/ui.mjs';
import { addMood, allMoods, byDay, levelOf, shouldAsk, stayQuiet, timeText, worried, WHY } from './data.mjs';
import { Face, Faces } from './faces.mjs';
import { CareCard, openContacts, openWrite } from './reach.mjs';


// 記下去以後才問原因和一句話，兩個都可以不理
function Detail({ o, onDone }) {
  const [note, setNote] = useState(o.note || ''), save = useDebounced((v) => store.update(o.id, { note: v }, { undo: false }), 400), last = useRef(note), why = store.get(o.id)?.why || [];
  useEffect(() => () => { if (last.current !== (store.peek(o.id)?.note || '') && store.peek(o.id) && !store.peek(o.id).deletedAt) store.update(o.id, { note: last.current }, { undo: false }); }, []);
  return html`<div class="mo-more"><${Input} value=${note} onInput=${(v) => { setNote(v); last.current = v; save(v); }} placeholder="想說一句話嗎" maxlength="500" onEnter=${onDone} /><div class="cz-chips">${WHY.map((w) => html`<${Chip} key=${w} on=${why.includes(w)} onClick=${() => store.update(o.id, { why: why.includes(w) ? why.filter((x) => x !== w) : [...why, w] }, { undo: false })}>${w}</${Chip}>`)}</div></div>`;
}
function Now() {
  const [id, setId] = useState(null), o = id && store.get(id), live = o && !o.deletedAt ? o : null;
  const pick = (v) => { if (live) store.update(id, { value: v }, { undo: false }); else { setId(addMood(v).id); toast('放進盒子了', { undo: true }); } };
  return html`<section class="mo-now"><h2>${live ? '記下來了' : '現在心情怎麼樣'}</h2><${Faces} value=${live?.value} onPick=${pick} />${live && html`<${Detail} key=${id} o=${live} onDone=${() => setId(null)} /><${Btn} onClick=${() => setId(null)}>好了</${Btn}>`}</section>`;
}
function openDay(date) {
  sheet(({ close }) => {
    const list = allMoods().filter((o) => o.date === date), [adding, setAdd] = useState(!list.length);
    return html`<div class="mo-day">${list.map((o) => html`<article key=${o.id}><${Face} v=${o.value} size="44" /><div><b>${levelOf(o.value).name}</b><small>${timeText(o)}</small>${o.why?.length > 0 && html`<p class="cz-dim">${o.why.join('、')}</p>`}${o.note && html`<p>${o.note}</p>`}</div><${IconBtn} n="pencil" label="修改" onClick=${() => openOne(o.id)} /></article>`)}
      ${adding ? html`<${Faces} small onPick=${(v) => { openOne(addMood(v, { date }).id); setAdd(false); }} />` : html`<${Btn} icon="plus" onClick=${() => setAdd(true)}>再記一次</${Btn}>`}</div>`;
  }, { title: fmtDate(date), size: 's' });
}
function openOne(id) {
  sheet(({ close }) => { const o = store.get(id); if (!o || o.deletedAt) return null; return html`<div class="cz-form"><${Faces} small value=${o.value} onPick=${(value) => store.update(id, { value }, { undo: false })} /><${Detail} o=${o} onDone=${close} /><div class="cz-line"><${Btn} kind="plain" icon="trash-2" onClick=${() => { store.remove(id, { label: '刪除心情' }); toast('刪掉了', { undo: true }); close(); }}>刪掉</${Btn}><span class="sp" /><${Btn} kind="primary" onClick=${close}>好了</${Btn}></div></div>`; }, { title: '修改', size: 's' });
}

// 一個月的盒子：每格是那天最後一次的顏色和表情
function Month({ list }) {
  const T = today(), [m, setM] = useState(startOfMonth(T)), days = byDay(list), cells = monthGrid(m).flat(), used = cells.filter((d) => d.slice(0, 7) === m.slice(0, 7) && days.has(d)).length, x = toDate(m);
  return html`<section class="mo-month"><header><h2>${x.getFullYear() === toDate(T).getFullYear() ? '' : x.getFullYear() + ' 年 '}${x.getMonth() + 1} 月</h2><small class="cz-dim">${used ? `記了 ${used} 天` : ''}</small><span class="sp" /><${IconBtn} n="chevron-left" label="上個月" onClick=${() => setM(addMonths(m, -1))} /><${IconBtn} n="chevron-right" label="下個月" disabled=${m >= startOfMonth(T)} onClick=${() => setM(addMonths(m, 1))} /></header>
    <div class="mo-tray" role="grid">${weekHead().map((w) => html`<i key=${w}>${w}</i>`)}${cells.map((d) => { if (d.slice(0, 7) !== m.slice(0, 7)) return html`<span key=${d} />`; const o = days.get(d)?.at(-1), off = d > T; return html`<button type="button" key=${d} disabled=${off} class=${cx(o && 'has t-' + levelOf(o.value).tone, d === T && 'is-today')} aria-label=${`${fmtDate(d)}，${o ? levelOf(o.value).name : '沒有記'}`} onClick=${() => openDay(d)}>${o ? html`<${Face} v=${o.value} />` : html`<span>${+d.slice(8)}</span>`}${o?.note && html`<em />`}</button>`; })}</div></section>`;
}
const weekHead = () => { const first = toDate(monthGrid(startOfMonth(today())).flat()[0]).getDay(); return Array.from({ length: 7 }, (_, i) => WEEK[(first + i) % 7]); };

// 只問，不判斷：連續幾天低落時，問要不要寫下來或找人說話
function Gentle({ list }) {
  settings.get('mood.quiet', ''); const w = worried(list); if (w) return html`<${CareCard} kind=${w} write=${false} />`; if (!shouldAsk(list)) return null;
  return html`<section class="mo-ask"><p>這幾天好像比較辛苦。想寫下來，或找個人說說話嗎？</p><div class="cz-line"><${Btn} size="s" icon="pen-line" onClick=${openWrite}>寫下來</${Btn}><${Btn} size="s" icon="phone" onClick=${openContacts}>找人說話</${Btn}><${Btn} size="s" kind="plain" onClick=${stayQuiet}>先不用</${Btn}></div></section>`;
}
export default function Mood() {
  useNow(60000); const list = allMoods(), hidden = !canShareWithAI({ kind: 'health' }); usePlace({ title: '心情盒', ids: [] });
  return html`<${Page} title="心情盒" class="mo" more=${[{ label: '可以找的人', icon: 'phone', run: openContacts }, { label: '芝芝能不能看', icon: 'eye-off', hint: hidden ? '看不到' : '看得到', run: () => go('#/settings/privacy') }]}>
    <${Gentle} list=${list} /><${Now} /><${Month} list=${list} /><p class="mo-foot"><${Icon} n="lock" />${hidden ? '芝芝和搜尋都看不到這裡' : '你在設定裡讓芝芝看得到健康紀錄，心情也包含在內'}</p></${Page}>`;
}

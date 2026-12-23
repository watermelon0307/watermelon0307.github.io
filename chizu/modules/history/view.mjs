// 時光機。上面一條可以拖的日期軸，下面是那一天動過的東西；另一頁是整個芝芝的還原點。
import { html, useState, useEffect, useLayoutEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf, kindInfo } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { today, addDays, diffDays, toDate, timeOf, ymd, fmtDate, fmtRelDay, hm } from '../../core/time.mjs';
import { Page, Seg, List, Row, Btn, IconBtn, Icon, Empty, Skeleton, Toggle, Select, Field, Note, sheet, prompt, confirm, toast, pickDate, useAsync, useMore, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { readIndex, indexSig, flushKeep, keepOn, maxMB, sizeIn, clearKeep, tidyKeep } from './keep.mjs';
import { activity, onDay, statesOn } from './past.mjs';
import { Past, openHistory } from './drawer.mjs';
import { Look } from './look.mjs';
import { listPoints, makePoint, dropPoint, comparePoint, restorePoint, pointsSig } from './points.mjs';
import { putBack } from '../trash/purge.mjs';

const WD = ['日', '一', '二', '三', '四', '五', '六'], sizeText = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB'), nameOf = (o) => titleOf(o) || `沒有標題的${kindInfo(o.kind).name || '項目'}`;

// ---------- 日期軸 ----------
// 可以左右拖，停在中間的就是選到的那一天；也可以點、用方向鍵
function Axis({ first, value, onPick, counts }) {
  const box = useRef(), drag = useRef(null), wait = useRef(0), mine = useRef(false), last = today(), days = useMemo(() => { const out = []; for (let d = first; d <= last; d = addDays(d, 1)) out.push(d); return out; }, [first, last]);
  const top = Math.max(1, ...days.map((d) => { const c = counts.get(d); return c ? c.add + c.edit + c.gone : 0; }));
  const center = (d, smooth) => { const b = box.current, el = b?.querySelector(`[data-day="${d}"]`); if (el) b.scrollTo({ left: el.offsetLeft - b.clientWidth / 2 + el.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto' }); };
  useLayoutEffect(() => { center(value, false); const ro = new ResizeObserver(() => center(box.current?.dataset.at, false)); ro.observe(box.current); return () => ro.disconnect(); }, [first]);
  useEffect(() => { if (!mine.current) center(value, true); mine.current = false; }, [value]);
  const settle = () => { clearTimeout(wait.current); wait.current = setTimeout(() => { const b = box.current; if (!b || drag.current?.on) return; const mid = b.scrollLeft + b.clientWidth / 2; let best = null, gap = Infinity; for (const el of b.querySelectorAll('[data-day]')) { const g = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (g < gap) { gap = g; best = el.dataset.day; } } if (best && best !== b.dataset.at) { mine.current = true; onPick(best); } }, 130); };
  const down = (e) => { if (e.pointerType !== 'mouse' || e.button) return; drag.current = { x: e.clientX, left: box.current.scrollLeft, on: false }; const mv = (v) => { const g = drag.current, d = v.clientX - g.x; if (!g.on && Math.abs(d) < 5) return; g.on = true; box.current.classList.add('is-drag'); box.current.scrollLeft = g.left - d; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); box.current?.classList.remove('is-drag'); const was = drag.current?.on; setTimeout(() => { drag.current = null; if (was) settle(); }); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  const step = (n) => { const d = addDays(value, n); onPick(d < first ? first : d > last ? last : d); };
  const key = (e) => { const n = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7, Home: -999, End: 999 }[e.key]; if (!n) return; e.preventDefault(); step(n); };
  return html`<div class="hs-axis"><${IconBtn} n="caret-left" label="前一天" disabled=${value <= first} onClick=${() => step(-1)} /><div class="hs-strip" ref=${box} data-at=${value} role="slider" tabindex="0" aria-label="日期" aria-valuemin=${0} aria-valuemax=${days.length - 1} aria-valuenow=${days.indexOf(value)} aria-valuetext=${fmtDate(value)} onScroll=${settle} onPointerDown=${down} onKeyDown=${key} onClickCapture=${(e) => { if (drag.current?.on) { e.preventDefault(); e.stopPropagation(); } }}>
    ${days.map((d, i) => { const c = counts.get(d), n = c ? c.add + c.edit + c.gone : 0, D = toDate(d), head = i === 0 || D.getDate() === 1; return html`<button type="button" tabindex="-1" key=${d} data-day=${d} class=${cx(d === value && 'is-on', !n && 'is-none')} aria-label=${`${fmtDate(d)}，動過 ${n} 筆`} onClick=${() => onPick(d)}><small>${head ? `${D.getMonth() + 1}月` : d === last ? '今天' : WD[D.getDay()]}</small><b>${D.getDate()}</b><i style=${{ height: n ? 4 + Math.round((Math.log(n + 1) / Math.log(top + 1)) * 18) + 'px' : '2px' }} /></button>`; })}</div><${IconBtn} n="caret-right" label="後一天" disabled=${value >= last} onClick=${() => step(1)} /></div>`;
}
// 一筆在那一天的樣子：改之前、改之後兩個時間點都看得到
function OneDay({ o, day, close }) {
  const [s] = useAsync(() => flushKeep().then(() => statesOn(o.id, day)), [o.id, day]), [end, setEnd] = useState('before'); if (!s) return html`<${Skeleton} lines=${5} />`;
  const pick = s[end], both = s.before.data && s.after.data, two = html`<${Seg} size="s" label="哪個時候" value=${end} options=${[{ v: 'before', label: '那天改之前' }, { v: 'after', label: '改完以後' }]} onChange=${setEnd} />`;
  const use = both ? pick : s.after.data ? s.after : s.before;
  return html`<${Past} key=${end} id=${o.id} data=${use.data} at=${use.data?.updatedAt} exact=${use.exact} onDone=${close} extra=${both ? two : null} /><button type="button" class="hs-all" onClick=${() => { close(); openHistory(o.id); }}>看它的全部版本<${Icon} n="caret-right" size=${15} /></button>`;
}
const openOne = (o, day) => sheet(({ close }) => html`<${OneDay} o=${o} day=${day} close=${close} />`, { title: nameOf(o), sub: fmtDate(day), icon: iconOf(o), side: true, size: 'm' });
const openGone = (o) => sheet(({ close }) => html`<div class="hs-past"><div class="hs-body"><${Look} o=${o} /></div><footer><${Btn} kind="primary" size="l" block icon="undo-2" onClick=${() => { putBack(o.id); close(); toast(`「${nameOf(o)}」放回來了`, { undo: true }); }}>放回來</${Btn}></footer></div>`, { title: nameOf(o), sub: `${fmtRelDay(ymd(new Date(o.deletedAt)))}刪掉的`, icon: iconOf(o), side: true, size: 'm' });
// 一天裡同一種太多（匯入、一次加很多張卡）就收成一行，其他的才看得到
function Many({ kind, list, row }) { const [open, set] = useState(false), [max, mark] = useMore(open ? list.length : 0, 40), k = kindInfo(kind); return html`<${Row} icon=${k.icon} title=${`${k.name} ${list.length} 筆`} onClick=${() => set(!open)} aria-expanded=${open} end=${html`<${Icon} n=${open ? 'caret-up' : 'caret-down'} size=${17} />`} />${open && list.slice(0, max).map(row)}${open && mark}`; }
function Part({ title, list, row }) {
  const [max, mark] = useMore(list.length, 40), by = new Map(); if (!list.length) return null; for (const o of list) by.set(o.kind, [...(by.get(o.kind) || []), o]);
  const many = by.size > 1 ? [...by].filter(([, l]) => l.length > 8) : [], few = list.filter((o) => !many.some(([k]) => k === o.kind));
  return html`<section class="hs-part"><h2>${title}<small>${list.length}</small></h2><${List}>${few.slice(0, max).map(row)}${many.map(([k, l]) => html`<${Many} key=${k} kind=${k} list=${l} row=${row} />`)}</${List}>${mark}</section>`;
}

function Day({ day, pick }) {
  const [ix] = useAsync(readIndex, [indexSig.value]), all = store.everything(), counts = useMemo(() => (ix ? activity(ix) : new Map()), [ix, all]), T = today(); useEffect(() => { flushKeep().catch(() => {}); }, []);
  if (!ix) return html`<${Skeleton} lines=${6} />`;
  const keep = Object.keys(ix.days).sort()[0] || T, base = addDays(T, -29), low = addDays(T, -179), first = keep < base ? (keep < low ? low : keep) : base, at = day > T ? T : day < first ? first : day, d = onDay(at, ix);
  const row = (kind) => (o) => html`<${Row} key=${o.id} icon=${iconOf(o)} title=${nameOf(o)} sub=${kindInfo(o.kind).name} meta=${kind === 'edit' && ymd(new Date(o.updatedAt)) !== at ? '' : timeOf(kind === 'add' ? o.createdAt : kind === 'gone' ? o.deletedAt : o.updatedAt)} onClick=${() => (kind === 'gone' ? openGone(o) : openOne(o, at))} />`;
  return html`<${Axis} first=${first} value=${at} onPick=${pick} counts=${counts} />
    <header class="hs-day"><h2>${fmtDate(at)}</h2><span>${at === T ? '今天' : `${diffDays(at, T)} 天前`}</span><${IconBtn} n="calendar" label="挑一天" onClick=${async (e) => { const v = await pickDate(e.currentTarget, at, { clear: false, min: first, max: T }); if (v) pick(v); }} />${at !== T && html`<${Btn} size="s" onClick=${() => pick(T)}>今天</${Btn}>`}</header>
    <${Part} key=${'e' + at} title="改過" list=${d.edit} row=${row('edit')} /><${Part} key=${'a' + at} title="新增" list=${d.add} row=${row('add')} /><${Part} key=${'g' + at} title="刪掉" list=${d.gone} row=${row('gone')} />
    ${!d.n && html`<${Empty} art=${html`<${Chizu} state="rest" size=${112} label="" />`} title=${at === T ? '今天還沒動過東西' : '這一天沒有動過東西'} text=${at === T ? '' : '往左右拖，找有長條的日子。'} />`}
    ${!keepOn() && html`<${Note} action=${html`<${Btn} size="s" onClick=${() => settings.set('history.daily', true)}>打開</${Btn}>`}>每天自動留一份關著，之後只看得到動過哪些，不一定回得去。</${Note}>`}`;
}

// ---------- 還原點 ----------
export async function newPoint() { const t = await prompt({ title: '留一個還原點', text: '記下整個芝芝現在的樣子，之後可以全部回來。', value: '', placeholder: '例如：大整理之前', ok: '留下' }); if (t === null) return; try { const p = await makePoint(t.trim() || `${fmtDate(today())} ${hm()}`); toast(`留好了，記下 ${p.count} 筆`, { tone: 'ok', action: { label: '看還原點', run: () => go('#/history/points') } }); } catch (e) { console.error(e); toast('沒有留成。可能是空間不夠，先清掉一些再試。', { tone: 'bad' }); } }
function Point({ p, close }) {
  const [d, bad] = useAsync(() => comparePoint(p.id), [p.id]), [also, setAlso] = useState(false), [busy, set] = useState(false);
  if (bad) return html`<${Empty} small icon="triangle-alert" title="這個還原點打不開" text="它可能太舊，已經清掉了。" />`; if (!d) return html`<${Skeleton} lines=${5} />`;
  const same = !d.changed.length && !d.missing.length && !d.added.length, box = (title, l, sub) => (l.length ? html`<details class="hs-more"><summary><b>${title}</b><em>${l.length} 筆</em><${Icon} n="caret-down" size=${16} /></summary>${sub && html`<p class="cz-dim">${sub}</p>`}<ul>${l.slice(0, 60).map((o) => html`<li key=${o.id}><${Icon} n=${iconOf(o)} size=${16} />${nameOf(o)}</li>`)}${l.length > 60 && html`<li>還有 ${l.length - 60} 筆</li>`}</ul></details>` : null);
  const run = async () => { set(true); try { const r = await restorePoint(p.id, { removeNew: also }); close(); toast(`回到「${r.label}」了`, { undo: true, ms: 9000 }); } catch (e) { console.error(e); toast(e.message || '沒有還原成功，內容沒有變。', { tone: 'bad' }); } set(false); };
  return html`<div class="hs-past"><p class="cz-dim">${fmtDate(ymd(new Date(p.at)))} ${timeOf(p.at)}，那時候有 ${p.count} 筆</p>${same ? html`<p class="hs-same"><${Icon} n="check" />和現在一模一樣，不用還原</p>` : html`<div>${box('改回當時的樣子', d.changed)}${box('不見的放回來', d.missing)}${box('那之後才新增的', d.added, also ? '會移到垃圾桶。' : '留著不動。')}</div>${d.added.length > 0 && html`<${Field} row label="那之後新增的也移到垃圾桶"><${Toggle} on=${also} label="那之後新增的也移到垃圾桶" onChange=${setAlso} /></${Field}>`}`}
    <footer><${Btn} kind="primary" size="l" block busy=${busy} disabled=${same || (!d.changed.length && !d.missing.length && !also)} onClick=${run}>回到這個時候</${Btn}><p class="cz-dim">會先留一個現在的還原點，反悔也回得來。附件不在還原點裡。</p></footer></div>`;
}
function Points() {
  const [list] = useAsync(listPoints, [pointsSig.value]); if (!list) return html`<${Skeleton} lines=${4} />`;
  const drop = async (p) => { if (await confirm({ title: `丟掉「${p.label}」？`, text: '丟掉後就不能回到那個時候。現在的內容不受影響。', ok: '丟掉', danger: true })) { await dropPoint(p.id); toast('丟掉了'); } };
  return html`<div class="hs-new"><p>記下整個芝芝現在的樣子，之後可以一次全部回來。匯入、或一次改很多筆之前，也會自動留一個。</p><${Btn} kind="primary" icon="plus" onClick=${newPoint}>留一個還原點</${Btn}></div>
    ${list.length ? html`<${List} class="hs-points">${list.map((p) => html`<${Row} key=${p.id} icon=${p.by ? 'workflow' : 'bookmark'} title=${p.label} sub=${`${fmtRelDay(ymd(new Date(p.at)))} ${timeOf(p.at)}，${p.count} 筆，${sizeText(p.bytes)}`} onClick=${() => sheet(({ close }) => html`<${Point} p=${p} close=${close} />`, { title: p.label, icon: 'bookmark', size: 's' })} end=${html`<${IconBtn} n="x" size="s" label=${`丟掉「${p.label}」`} onClick=${() => drop(p)} />`} />`)}</${List}>` : html`<${Empty} small icon="bookmark" title="還沒有還原點" text="要大改之前留一個，心裡比較踏實。" />`}`;
}

// ---------- 留多少 ----------
function Keep() {
  const [ix] = useAsync(readIndex, [indexSig.value]), s = ix ? sizeIn(ix) : { n: 0, bytes: 0 };
  const flip = (on) => settings.set('history.daily', on), limit = (v) => { settings.set('history.max', v); tidyKeep().catch(() => {}); };
  const wipe = async () => { if (await confirm({ title: '清掉每天自動留的？', text: `一共 ${s.n} 份。自己取過名字的版本和還原點不會動。`, ok: '清掉', danger: true })) { await clearKeep(); toast('清掉了'); } };
  return html`<div class="cz-form"><${Field} row label="每天自動留一份" hint="每個東西當天第一次修改前的樣子。鎖住的和密碼箱裡的不留。"><${Toggle} on=${keepOn()} label="每天自動留一份" onChange=${flip} /></${Field}><${Field} row label="最多用多少空間" hint=${`現在用了 ${sizeText(s.bytes)}，${s.n} 份`}><${Select} size="s" label="最多用多少空間" value=${maxMB()} options=${[20, 60, 150, 400].map((v) => ({ v, label: `${v} MB` }))} onChange=${limit} /></${Field}><${Field} row label="一次改很多筆之前先留還原點"><${Toggle} on=${settings.get('history.points', true)} label="一次改很多筆之前先留還原點" onChange=${(v) => settings.set('history.points', v)} /></${Field}><p class="cz-dim">最近 30 天每天一份，更早的每週一份。超過上限時，從最舊的開始丟。</p>${s.n > 0 && html`<${Btn} kind="plain" block onClick=${wipe}>清掉每天自動留的</${Btn}>`}</div>`;
}
export default function History({ path = [], query }) {
  const pane = usePane(), tab = path[0] === 'points' ? 'points' : 'day', day = /^\d{4}-\d\d-\d\d$/.test(query?.day || '') ? query.day : today(), pick = (d) => pane.go(`#/history${d === today() ? '' : '?day=' + d}`, { replace: true });
  return html`<${Page} title="時光機" actions=${html`<${IconBtn} n="sliders-horizontal" label="留多少" onClick=${() => sheet(() => html`<${Keep} />`, { title: '留多少', size: 's' })} />`} tabs=${html`<${Seg} label="時光機" value=${tab} options=${[{ v: 'day', label: '回到某一天' }, { v: 'points', label: '還原點' }]} onChange=${(v) => pane.go(v === 'points' ? '#/history/points' : '#/history', { replace: true })} />`}>${tab === 'points' ? html`<${Points} />` : html`<${Day} day=${day} pick=${pick} />`}</${Page}>`;
}

// 時光機。上面一條可以拖的日期軸，下面是那一天做了什麼、動過什麼，照時間排成一條；也能一次看一週，或留整個芝芝的還原點。
import { html, useState, useEffect, useLayoutEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { iconOf, routeOf } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { today, addDays, diffDays, startOfWeek, toDate, timeOf, ymd, fmtDate, fmtRelDay, fmtDuration, hm } from '../../core/time.mjs';
import { Page, Seg, List, Row, Btn, IconBtn, Icon, Empty, Skeleton, Toggle, Select, Field, Note, sheet, prompt, confirm, toast, pickDate, useAsync, useMore, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { readIndex, indexSig, flushKeep, keepOn, maxMB, sizeIn, clearKeep, tidyKeep } from './keep.mjs';
import { statesOn } from './past.mjs';
import { collect, sumOf, sayOf, most, touched } from './replay.mjs';
import { Past, openHistory } from './drawer.mjs';
import { Look } from './look.mjs';
import { listPoints, makePoint, dropPoint, comparePoint, restorePoint, pointsSig } from './points.mjs';
import { putBack, kindName, nameOf } from '../trash/purge.mjs';

const WD = ['日', '一', '二', '三', '四', '五', '六'], short = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`, sizeText = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB');

// ---------- 日期軸 ----------
// 可以左右拖，停在中間的就是選到的那一天；也可以點、用方向鍵
function Axis({ first, value, onPick, counts }) {
  const box = useRef(), drag = useRef(null), wait = useRef(0), mine = useRef(false), going = useRef(null), last = today(), days = useMemo(() => { const out = []; for (let d = first; d <= last; d = addDays(d, 1)) out.push(d); return out; }, [first, last]);
  const top = Math.max(1, ...days.map((d) => counts.get(d) || 0));
  // 程式自己把某一天捲到中間時（按鍵、點選、剛打開），捲動途中不能被當成「使用者拖到這裡」：
  // 不然還沒捲到的那一刻會把日期改回原本那天，再按一次就多跳一天。going 記著正在捲去哪一天，到了或使用者伸手去拖才放掉
  const center = (d, smooth) => { const b = box.current, el = b?.querySelector(`[data-day="${d}"]`); if (el) { clearTimeout(wait.current); going.current = d; b.scrollTo({ left: el.offsetLeft - b.clientWidth / 2 + el.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto' }); } };
  useLayoutEffect(() => { center(value, false); const ro = new ResizeObserver(() => center(box.current?.dataset.at, false)); ro.observe(box.current); return () => ro.disconnect(); }, [first]);
  // 換日後的置中要和畫面更新同一刻做（useLayoutEffect）：等到畫完才做的話，中間那一小段 data-at 已經是新的一天、位置還在舊的，
  // 上一次捲動留下的對位計時器剛好到期就會把剛按的那一下改回去
  useLayoutEffect(() => { if (!mine.current) center(value, true); mine.current = false; }, [value]);
  const settle = () => { clearTimeout(wait.current); wait.current = setTimeout(() => { const b = box.current; if (!b || drag.current?.on) return; const mid = b.scrollLeft + b.clientWidth / 2; let best = null, gap = Infinity; for (const el of b.querySelectorAll('[data-day]')) { const g = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (g < gap) { gap = g; best = el.dataset.day; } } if (going.current) { if (best !== going.current) return; going.current = null; } if (best && best !== b.dataset.at) { mine.current = true; onPick(best); } }, 130); };
  const down = (e) => { going.current = null; if (e.pointerType !== 'mouse' || e.button) return; drag.current = { x: e.clientX, left: box.current.scrollLeft, on: false }; const mv = (v) => { const g = drag.current, d = v.clientX - g.x; if (!g.on && Math.abs(d) < 5) return; g.on = true; box.current.classList.add('is-drag'); box.current.scrollLeft = g.left - d; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); box.current?.classList.remove('is-drag'); const was = drag.current?.on; setTimeout(() => { drag.current = null; if (was) settle(); }); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  // 按鍵、點日期：先把等著對位的計時器取消、記下要去哪一天，再換日（從按下到畫面更新之間也不留空檔）
  const pick = (d) => { clearTimeout(wait.current); going.current = d; onPick(d); };
  const step = (n) => { const d = addDays(value, n); pick(d < first ? first : d > last ? last : d); };
  const key = (e) => { const n = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7, Home: -999, End: 999 }[e.key]; if (!n) return; e.preventDefault(); step(n); };
  return html`<div class="hs-axis"><${IconBtn} n="caret-left" label="前一天" disabled=${value <= first} onClick=${() => step(-1)} /><div class="hs-strip" ref=${box} data-at=${value} role="slider" tabindex="0" aria-label="日期" aria-valuemin=${0} aria-valuemax=${days.length - 1} aria-valuenow=${days.indexOf(value)} aria-valuetext=${fmtDate(value)} onScroll=${settle} onPointerDown=${down} onWheel=${() => { going.current = null; }} onKeyDown=${key} onClickCapture=${(e) => { if (drag.current?.on) { e.preventDefault(); e.stopPropagation(); } }}>
    ${days.map((d, i) => { const n = counts.get(d) || 0, D = toDate(d), head = i === 0 || D.getDate() === 1; return html`<button type="button" tabindex="-1" key=${d} data-day=${d} class=${cx(d === value && 'is-on', !n && 'is-none')} aria-label=${`${fmtDate(d)}，${n ? `${n} 筆紀錄` : '沒有紀錄'}`} onClick=${() => pick(d)}><small>${head ? `${D.getMonth() + 1}月` : d === last ? '今天' : WD[D.getDay()]}</small><b>${D.getDate()}</b><i style=${{ height: n ? 4 + Math.round((Math.log(n + 1) / Math.log(top + 1)) * 18) + 'px' : '2px' }} /></button>`; })}</div><${IconBtn} n="caret-right" label="後一天" disabled=${value >= last} onClick=${() => step(1)} /></div>`;
}
// 一筆在那一天的樣子：改之前、改之後兩個時間點都看得到
function OneDay({ o, day, close }) {
  const [s] = useAsync(() => flushKeep().then(() => statesOn(o.id, day)), [o.id, day]), [end, setEnd] = useState('before'); if (!s) return html`<${Skeleton} lines=${5} />`;
  const pick = s[end], both = s.before.data && s.after.data, two = html`<${Seg} size="s" label="哪個時候" value=${end} options=${[{ v: 'before', label: '改之前' }, { v: 'after', label: '改之後' }]} onChange=${setEnd} />`;
  const use = both ? pick : s.after.data ? s.after : s.before;
  return html`<${Past} key=${end} id=${o.id} data=${use.data} at=${use.data?.updatedAt} exact=${use.exact} onDone=${close} extra=${both ? two : null} /><button type="button" class="hs-all" onClick=${() => { close(); openHistory(o.id); }}>看它的全部版本<${Icon} n="caret-right" size=${15} /></button>`;
}
const openOne = (o, day) => sheet(({ close }) => html`<${OneDay} o=${o} day=${day} close=${close} />`, { title: nameOf(o), sub: fmtDate(day), icon: iconOf(o), side: true, size: 'm' });
const openGone = (o) => sheet(({ close }) => html`<div class="hs-past"><div class="hs-body"><${Look} o=${o} /></div><footer><${Btn} kind="primary" size="l" block icon="undo-2" onClick=${() => { putBack(o.id); close(); toast(`「${nameOf(o)}」放回來了`, { undo: true }); }}>放回來</${Btn}></footer></div>`, { title: nameOf(o), sub: `${fmtRelDay(ymd(new Date(o.deletedAt)))}刪掉的`, icon: iconOf(o), side: true, size: 'm' });

// ---------- 那一天，照時間排成一條 ----------
const WHAT = { event: ['calendar', '日程'], done: ['check', '做完'], add: ['plus', '新增'], edit: ['pencil', '改過'], gone: ['trash-2', '刪掉'] };
const FAR = 1095;                                                                   // 最遠看到三年前
const lasts = (r) => (r.at && r.end ? Math.round((toDate(r.end) - toDate(r.at)) / 60000) : 0);
const about = (r) => (r.what === 'event' ? [r.allDay ? '整天的日程' : '日程', r.o.location, lasts(r) > 0 && fmtDuration(lasts(r))].filter(Boolean).join('・') : r.what === 'time' ? `${r.title === '專注' ? '' : r.focus ? '專注 ' : '記下 '}${fmtDuration(r.minutes)}` : r.what === 'done' ? '做完' : `${WHAT[r.what][1]}・${kindName(r.o.kind)}`);
// 連著好幾筆都是同一種（匯入、一次加很多張卡）就收成一行，做過的事才不會被淹沒
function fold(rows) { const out = []; for (const r of rows) { const g = out.at(-1); if (touched(r) && g?.list && g.what === r.what && g.kind === r.o.kind) g.list.push(r); else out.push(touched(r) ? { what: r.what, kind: r.o.kind, at: r.at, list: [r] } : r); } return out.flatMap((g) => (g.list && g.list.length < 4 ? g.list : [g])); }
// 同一件待辦同一秒做完兩次會是兩列一模一樣的：第二列起在鍵後面加編號，不然兩列共用一個鍵
function keyed(lines) { const seen = new Map(); return lines.map((r) => { const k = r.what + (r.list ? r.kind + r.list[0].o.id : r.o.id + r.at), n = seen.get(k) || 0; seen.set(k, n + 1); return [n ? `${k}#${n}` : k, r]; }); }
function Line({ r, day, pane }) {
  const [open, set] = useState(false), many = !!r.list, [icon] = WHAT[r.what] || [r.focus ? 'timer' : 'clock'], look = (x) => (x.what === 'gone' ? openGone(x.o) : openOne(x.o, day));
  const tap = () => (many ? set(!open) : touched(r) ? look(r) : pane.go(r.what === 'time' ? `#/time/${day}` : routeOf(r.o)));
  return html`<li class=${cx('hs-r', touched(r) && 'is-soft')} data-what=${r.what}><button type="button" onClick=${tap} aria-expanded=${many ? open : undefined}><time>${r.at ? timeOf(r.at) : r.allDay ? '整天' : ''}</time><${Icon} n=${icon} /><span><b>${many ? `${WHAT[r.what][1]} ${r.list.length} 筆${kindName(r.kind)}` : r.title || '未命名'}</b><small>${many ? r.list.slice(0, 3).map((x) => x.title).join('、') : about(r)}</small></span>${many && html`<${Icon} n=${open ? 'caret-up' : 'caret-down'} size=${16} />`}</button>
    ${open && html`<ul class="hs-in">${r.list.map((x) => html`<${Line} key=${x.what + x.o.id} r=${x} day=${day} pane=${pane} />`)}</ul>`}</li>`;
}
function Day({ day, pick, pane }) {
  const [ix] = useAsync(readIndex, [indexSig.value]), all = store.everything(), T = today(), far = addDays(T, -FAR); useEffect(() => { flushKeep().catch(() => {}); }, []);
  const keep = (ix && Object.keys(ix.days).sort()[0]) || T, base = addDays(T, -29), low = addDays(T, -179), near = keep < base ? (keep < low ? low : keep) : base, at = day > T ? T : day < far ? far : day, old = addDays(at, -14), first = at >= near ? near : old < far ? far : old;
  const days = useMemo(() => (ix ? collect(first, T, ix) : new Map()), [ix, all, first]), counts = useMemo(() => new Map([...days].map(([d, l]) => [d, l.length])), [days]), rows = days.get(at) || [], lines = useMemo(() => fold(rows), [rows]), [max, mark] = useMore(lines.length, 60);
  if (!ix) return html`<${Skeleton} lines=${6} />`;
  return html`<${Axis} first=${first} value=${at} onPick=${pick} counts=${counts} />
    <header class="hs-day"><h2>${fmtDate(at)}</h2><span>${at === T ? '今天' : `${diffDays(at, T)} 天前`}</span><${IconBtn} n="calendar" label="挑一天" onClick=${async (e) => { const v = await pickDate(e.currentTarget, at, { clear: false, min: far, max: T }); if (v) pick(v); }} />${at !== T && html`<${Btn} size="s" onClick=${() => pick(T)}>今天</${Btn}>`}</header>
    ${rows.length > 0 && html`<p class="hs-sum">${sayOf(sumOf(rows))}</p><ol class="hs-tl" key=${at}>${keyed(lines.slice(0, max)).map(([k, r]) => html`<${Line} key=${k} r=${r} day=${at} pane=${pane} />`)}</ol>${mark}`}
    ${!rows.length && html`<${Empty} art=${html`<${Chizu} state="rest" size=${112} label="" />`} title=${at === T ? '今天還沒有紀錄' : '這一天沒有留下紀錄'} text=${at === T ? '做完一件事、專注一會兒，或改過什麼，都會排在這裡。' : '往左右拖，找有長條的日子。'} />`}
    ${!keepOn() && html`<${Note} action=${html`<${Btn} size="s" onClick=${() => settings.set('history.daily', true)}>打開</${Btn}>`}>每天自動留一份關著，之後只看得到動過哪些，不一定回得去。</${Note}>`}`;
}

// ---------- 一週，每天一句 ----------
function Week({ day, pane }) {
  const [ix] = useAsync(readIndex, [indexSig.value]), all = store.everything(), T = today(), from = startOfWeek(day > T ? T : day), to = addDays(from, 6), last = to >= T; useEffect(() => { flushKeep().catch(() => {}); }, []);
  const days = useMemo(() => (ix ? collect(from, to, ix) : new Map()), [ix, all, from]), rows = [...days.values()].flat(), top = most(rows), move = (n) => pane.go(`#/history/week?day=${addDays(from, n * 7)}`, { replace: true }); if (!ix) return html`<${Skeleton} lines=${7} />`;
  return html`<header class="hs-day is-week"><${IconBtn} n="caret-left" label="前一週" onClick=${() => move(-1)} /><h2>${`${short(from)} – ${short(to)}`}</h2><${IconBtn} n="caret-right" label="後一週" disabled=${last} onClick=${() => move(1)} /><span>${last ? '這一週' : `${Math.ceil(diffDays(to, startOfWeek(T)) / 7)} 週前`}</span>${!last && html`<${Btn} size="s" onClick=${() => pane.go('#/history/week', { replace: true })}>這一週</${Btn}>`}</header>
    <p class="hs-sum">${sayOf(sumOf(rows)) || '這一週沒有留下紀錄'}${top.length > 0 && html`<small>時間花最多：${top.map((x) => `${x.title} ${fmtDuration(x.minutes)}`).join('、')}</small>`}</p>
    <ul class="hs-week">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => { const say = sayOf(sumOf(days.get(d))); return html`<li key=${d}><button type="button" disabled=${d > T} class=${cx(d === T && 'is-now')} onClick=${() => pane.go(`#/history${d === T ? '' : '?day=' + d}`)}><b>${`週${WD[toDate(d).getDay()]}`}</b><time>${short(d)}</time><span class=${cx(!say && 'is-none')}>${say || (d > T ? '還沒到' : '沒有紀錄')}</span><${Icon} n="caret-right" size=${16} /></button></li>`; })}</ul>`;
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
const TABS = [{ v: 'day', label: '回到某一天' }, { v: 'week', label: '看一週' }, { v: 'points', label: '還原點' }];
export default function History({ path = [], query }) {
  const pane = usePane(), tab = ['week', 'points'].includes(path[0]) ? path[0] : 'day', day = /^\d{4}-\d\d-\d\d$/.test(query?.day || '') ? query.day : today(), of = (d) => (d === today() ? '' : '?day=' + d), pick = (d) => pane.go('#/history' + of(d), { replace: true });
  const to = (v) => pane.go(v === 'points' ? '#/history/points' : v === 'week' ? '#/history/week' + of(day) : '#/history' + of(day), { replace: true });
  return html`<${Page} title="時光機" actions=${html`<${IconBtn} n="sliders-horizontal" label="留多少" onClick=${() => sheet(() => html`<${Keep} />`, { title: '留多少', size: 's' })} />`} tabs=${html`<${Seg} label="時光機" value=${tab} options=${TABS} onChange=${to} />`}>${tab === 'points' ? html`<${Points} />` : tab === 'week' ? html`<${Week} day=${day} pane=${pane} />` : html`<${Day} day=${day} pick=${pick} pane=${pane} />`}</${Page}>`;
}

// 行動模式：知道要做什麼、卻不知道怎麼開始的時候用。挑一件 → 拆成兩到五分鐘的小步驟 → 只看眼前這一步。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { today, fmtClock, fmtDuration, fmtAgo } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Btn, IconBtn, Icon, Input, Options, Empty, Skeleton, Spinner, Field, menu, sheet, toast, useHotkey, hasLayer, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import * as S from './steps.mjs';
import { currentGo, startGo, endGo, touch, patchGo, closeStretch, paused, startFive, pauseFive, resumeFive, fiveLeft, careOf } from './state.mjs';
import { upNext } from './plan.mjs';
import { parseLine } from './quick.mjs';
import { saveTasks } from './add.mjs';
import { Tick, short } from './list.mjs';
import { openTask } from './detail.mjs';
import { Stuck } from './stuck.mjs';

const MODES = [{ v: 'steps', label: '一步一步', sub: '拆成幾小步', icon: 'list-checks' }, { v: 'next', label: '只看下一步', sub: '其他先收起來', icon: 'eye' }, { v: 'five', label: '先做五分鐘', sub: '時間到再決定', icon: 'timer' }];
export default function Go({ id, query = {} }) {
  useBare(true); const pane = usePane(), t = id && store.get(id), leave = () => pane.go('#/tasks', { replace: true });
  if (!loaded.value) return html`<div class="tk-go"><div class="tk-go-m"><${Skeleton} rows=${3} /></div></div>`;
  if (!id) return html`<${Pick} query=${query} leave=${leave} />`;
  if (!t || t.deletedAt) return html`<div class="tk-go"><${Bar} onClose=${leave} /><div class="tk-go-m"><${Empty} icon="footprints" title="找不到這件事" text="可能已經刪掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/tasks/go', { replace: true })}>挑另一件</${Btn}>`} /></div></div>`;
  return html`<${Run} key=${id} id=${id} query=${query} leave=${leave} />`;
}
const Bar = ({ onClose, title, onTitle, more }) => html`<header class="tk-go-h"><${IconBtn} n="x" label="先停在這裡" onClick=${onClose} />${title ? html`<button type="button" class="tk-go-n" onClick=${onTitle} title="看詳細">${title}</button>` : html`<span class="tk-go-n" />`}${more ? html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, more())} />` : html`<span style=${{ width: '36px' }} />`}</header>`;

// ---------- 挑一件 ----------
function Pick({ query, leave }) {
  const pane = usePane(), g = currentGo(), was = g && store.get(g.taskId), [other, setOther] = useState(!!query.new), list = upNext().filter((t) => t.id !== was?.id).slice(0, 5), [text, setText] = useState(query.text || ''), [pick, setPick] = useState(null), [mode, setMode] = useState(MODES.some((m) => m.v === query.mode) ? query.mode : g?.mode || 'steps'), [err, setErr] = useState(''), box = useRef(), cur = text.trim() ? null : pick || list[0]?.id;
  if (was && !other) return html`<div class="tk-go"><${Bar} onClose=${leave} /><${Again} t=${was} at=${g.at} onGo=${() => { touch(); pane.go('#/tasks/go/' + was.id); }}><${Btn} kind="plain" onClick=${() => setOther(true)}>換一件做</${Btn}></${Again}></div>`;
  const start = () => { let id = cur; if (text.trim()) { const p = parseLine(text); [id] = saveTasks([{ title: p.title || text.trim(), data: { ...p.data, start: p.data.start || (p.data.due ? null : today()) } }]); } if (!id) { setErr('先寫一件想完成的事，再小都可以。'); box.current?.focus(); return; } startGo(id, { mode }); pane.go('#/tasks/go/' + id); };
  return html`<div class="tk-go"><${Bar} onClose=${leave} /><div class="tk-go-m"><div class="tk-go-c tk-go-p"><h1>今天想完成什麼？</h1>
    <div><${Input} value=${text} onInput=${(v) => { setText(v); setErr(''); }} onEnter=${start} inputRef=${box} placeholder="例如：完成一份遊戲策劃案" aria-label="今天想完成什麼" enterkeyhint="go" clear />${err && html`<p class="tk-err" role="alert">${err}</p>`}</div>
    ${list.length > 0 && html`<div class="tk-cand" role="radiogroup" aria-label="或從這些挑一件">${list.map((t) => { const d = L.dueText(t); return html`<button type="button" role="radio" key=${t.id} aria-checked=${cur === t.id} class=${cur === t.id ? 'is-on' : ''} onClick=${() => { setText(''); setPick(t.id); setErr(''); }}><i /><span>${t.title}</span>${d && !d.quiet && html`<small class=${d.tone ? 'is-' + d.tone : ''}>${d.text}</small>`}</button>`; })}</div>`}
    <${Field} label="怎麼做"><${Options} value=${mode} options=${MODES} onChange=${setMode} label="怎麼做" /></${Field}>
    <div class="tk-go-s"><${Btn} kind="primary" size="l" block icon="footprints" onClick=${start}>幫我開始第一步</${Btn}><${Btn} kind="plain" onClick=${() => import('./light.mjs').then((m) => m.openLight())}>今天很累，少做一點</${Btn}></div></div></div></div>`;
}
function Again({ t, at, onGo, children }) {
  const last = S.lastDone(t), next = S.stepOf(t);
  return html`<div class="tk-go-m"><div class="tk-go-c"><p class="tk-go-k">你上次做到這裡・${fmtAgo(at)}</p><h1>${t.title}</h1><ul class="tk-was">${last && html`<li class="is-done"><${Icon} n="check" /><span>${last.title}</span></li>`}${next && html`<li><${Icon} n="arrow-right" /><span>${next.title}</span></li>`}</ul></div></div><div class="tk-go-f"><${Btn} kind="primary" size="l" block onClick=${onGo}>接著做</${Btn}>${children}</div>`;
}

// ---------- 正在做 ----------
function Run({ id, leave, query = {} }) {
  const pane = usePane(), t = store.get(id), g = currentGo(), mode = g?.taskId === id ? g.mode : 'steps', [again, setAgain] = useState(() => { const x = currentGo({ peek: true }); return x?.taskId === id && x.started && paused(x) && !query.stuck ? x.at : null; });
  const [busy, setBusy] = useState(null), [stuck, setStuck] = useState(!!query.stuck), [fin, setFin] = useState(null), ctl = useRef(), s = S.stepOf(t), steps = t.steps || [], n = steps.findIndex((x) => x.id === s?.id) + 1, by = t.stepsBy;
  const make = async (o = {}) => { ctl.current?.abort(); const c = (ctl.current = new AbortController()); setBusy(c); try { const r = await S.makeSteps(store.peek(id), { signal: c.signal, ...o }); if (c.signal.aborted) return; S.saveSteps(id, o.more ? [...(store.peek(id).steps || []), ...r.steps] : r.steps, r.by); } catch {} finally { if (ctl.current === c) { ctl.current = null; setBusy(null); } } };
  useEffect(() => { if (again || fin) return; startGo(id, { mode }); if (!(store.peek(id).steps || []).length) make(); return () => { closeStretch(); }; }, [again, !!fin]);
  useEffect(() => () => ctl.current?.abort(), []); useEffect(() => { if (query.stuck) setStuck(true); }, [query.stuck]);
  // 選「先做五分鐘」進來，步驟一準備好就開始數
  useEffect(() => { const x = currentGo({ peek: true }); if (mode === 'five' && s && !again && !fin && x?.taskId === id && !x.five) startFive(); }, [mode, !!s, again]);
  usePlace({ title: `行動模式・${t.title}`, ids: [id], text: () => (s ? `正在做「${t.title}」，眼前這一步是「${s.title}」` : '') });
  const next = () => { if (!s) return; S.markStep(id, s.id, 'done'); play('check'); touch(); }, skip = () => { if (!s) return; S.markStep(id, s.id, 'skip'); touch(); }, finish = () => { const spent = L.spentOf(id) + closeStretch(); L.finish([id]); endGo(); play('done'); setFin({ spent: Math.max(spent, L.spentOf(id)) }); };
  const hot = (k, fn) => useHotkey(k, () => { if (!hasLayer() && !stuck && !fin && !again && s) fn(); }); hot('x', next); hot('s', skip); useHotkey('escape', () => { if (!hasLayer()) (stuck ? setStuck(false) : leave()); });
  const care = careOf(), more = () => [{ label: '看全部步驟', icon: 'list-checks', run: () => openSteps(id, make) }, { label: '怎麼做', icon: 'eye', sub: MODES.map((m) => ({ label: m.label, icon: m.icon, checked: m.v === mode, run: () => patchGo({ mode: m.v, ...(m.v !== 'five' && { five: null }) }) })) }, { label: '停下來時問我一聲', icon: 'bell', checked: care.on, run: () => { settings.set('tasks.care', { ...care, on: !care.on }); toast(care.on ? '好，不問了' : `好，停下來 ${care.minutes} 分鐘會問一次`); } }, '-', { label: '這件事做完了', icon: 'check-circle', run: finish }, { label: '換一件做', icon: 'arrows-left-right', run: () => { closeStretch(); pane.go('#/tasks/go?new=1'); } }];
  const bar = (p) => html`<${Bar} onClose=${leave} title=${t.title} onTitle=${() => openTask(id)} more=${more} ...${p} />`;

  if (fin) return html`<div class="tk-go"><${Bar} onClose=${leave} /><${Done} t=${t} spent=${fin.spent} leave=${leave} undo=${() => { L.finish([id], false); setFin(null); }} /></div>`;
  if (again) return html`<div class="tk-go">${bar()}<${Again} t=${t} at=${again} onGo=${() => setAgain(null)}><${Btn} kind="plain" onClick=${() => openSteps(id, make)}>看全部步驟</${Btn}></${Again}></div>`;
  if (stuck && s) return html`<div class="tk-go"><header class="tk-go-h"><${IconBtn} n="arrow-left" label="回去" onClick=${() => setStuck(false)} /><span class="tk-go-n" /><span style=${{ width: '36px' }} /></header><${Stuck} t=${t} s=${s} close=${() => setStuck(false)} leave=${leave} /></div>`;
  if (!s && (busy || !steps.length)) return html`<div class="tk-go">${bar()}<div class="tk-go-m"><div class="tk-go-c tk-go-wait"><${Spinner} /><h1>正在拆成小步驟</h1></div></div>${busy && html`<div class="tk-go-f"><${Btn} kind="plain" onClick=${() => make({ model: false })}>不等了，先用一般的做法</${Btn}></div>`}</div>`;
  if (!s) return html`<div class="tk-go">${bar()}<${AllDone} t=${t} busy=${busy} make=${make} finish=${finish} leave=${leave} /></div>`;
  return html`<div class="tk-go">${bar()}<div class="tk-go-m"><div class="tk-go-c">${mode === 'steps' && html`<${Segs} steps=${steps} cur=${s.id} />`}${mode === 'five' && html`<${Five} s=${s} onDone=${next} leave=${leave} />`}
      <div class="tk-now" key=${s.id} aria-live="polite"><p class="tk-go-k">${mode === 'steps' ? `第 ${n} 步，共 ${steps.length} 步` : '下一步'}<span>約 ${s.minutes} 分鐘</span></p><h1>${s.title}</h1></div>${mode === 'steps' && html`<${Then} steps=${steps} cur=${s.id} />`}</div></div>
    <div class="tk-go-f"><${Btn} kind="primary" size="l" block icon="check" onClick=${next}>做完了，下一步</${Btn}><div class="tk-go-2"><${Btn} size="l" onClick=${skip}>先跳過</${Btn}><${Btn} size="l" onClick=${() => setStuck(true)}>卡住了</${Btn}></div></div></div>`;
}
const Segs = ({ steps, cur }) => html`<div class="tk-segs" role="img" aria-label=${`做完 ${steps.filter((x) => x.state === 'done').length} 步，共 ${steps.length} 步`}>${steps.map((x) => html`<i key=${x.id} class=${x.id === cur ? 'is-now' : 'is-' + x.state} />`)}</div>`;
function Then({ steps, cur }) { const i = steps.findIndex((x) => x.id === cur), l = steps.slice(i + 1).filter((x) => x.state === 'todo'); return l.length ? html`<p class="tk-then"><span>接著</span>${l[0].title}</p>` : html`<p class="tk-then">這是最後一步。</p>`; }
function Five({ s, onDone, leave }) {
  const [, draw] = useState(0), g = currentGo(), left = fiveLeft(g), on = g?.five && g.five.left == null, rang = useRef(null); useEffect(() => { if (!on) return; const i = setInterval(() => draw((x) => x + 1), 250); return () => clearInterval(i); }, [on]);
  const over = on && left <= 0; useEffect(() => { if (over && rang.current !== g.five.endAt) { rang.current = g.five.endAt; play('done'); } }, [over]);
  if (!g?.five) return html`<button type="button" class="tk-timer" onClick=${() => startFive()}><b>5:00</b><span><${Icon} n="play" />開始五分鐘</span></button>`;
  if (over) return html`<div class="tk-over" role="alert"><div><b>五分鐘到了</b><span>要繼續嗎？停在這裡也可以。</span></div><div class="tk-go-2"><${Btn} onClick=${() => startFive()}>再五分鐘</${Btn}><${Btn} onClick=${() => { patchGo({ five: null, mode: 'steps' }); }}>不計時，繼續做</${Btn}><${Btn} onClick=${leave}>先到這裡</${Btn}></div></div>`;
  return html`<button type="button" class=${cx('tk-timer', !on && 'is-off')} onClick=${() => (on ? pauseFive() : resumeFive())} aria-label=${`剩 ${fmtClock(left)}，${on ? '暫停' : '繼續'}`}><b>${fmtClock(left)}</b><span><${Icon} n=${on ? 'pause' : 'play'} />${on ? '暫停' : '繼續'}</span></button>`;
}
function AllDone({ t, busy, make, finish, leave }) {
  const sk = S.skipped(t), n = (t.steps || []).filter((x) => x.state === 'done').length;
  return html`<div class="tk-go-m"><div class="tk-go-c"><${Segs} steps=${t.steps || []} /><p class="tk-go-k">${n ? `做完 ${n} 步` : '都跳過了'}${sk.length > 0 && n > 0 ? `，跳過 ${sk.length} 步` : ''}</p><h1>${n ? '這幾步都做完了' : '這幾步都先跳過了'}</h1><p class="tk-go-x">「${t.title}」整件都好了嗎？</p></div></div>
    <div class="tk-go-f"><${Btn} kind="primary" size="l" block icon="check" onClick=${finish}>這件事完成了</${Btn}><div class="tk-go-2">${sk.length > 0 ? html`<${Btn} size="l" onClick=${() => { S.retrySkipped(t.id); touch(); }}>做跳過的</${Btn}>` : html`<${Btn} size="l" onClick=${leave}>先到這裡</${Btn}>`}<${Btn} size="l" busy=${!!busy} onClick=${() => make({ more: true })}>再拆幾步</${Btn}></div></div>`;
}
function Done({ t, spent, leave, undo }) {
  const pane = usePane(), next = upNext().find((x) => x.id !== t.id);
  return html`<div class="tk-go-m"><div class="tk-go-c tk-go-end"><span class="tk-big-ck"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.6 3.6 7.4-8" /></svg></span><h1>完成了</h1><p class="tk-go-x">${t.title}${spent >= 1 ? html`<br />花了 ${fmtDuration(spent)}` : ''}</p><button type="button" class="tk-undo" onClick=${undo}>其實還沒做完</button></div></div>
    <div class="tk-go-f">${next ? html`<${Btn} kind="primary" size="l" block onClick=${() => { startGo(next.id); pane.go('#/tasks/go/' + next.id, { replace: true }); }}>接著做「${short(next.title, 12)}」</${Btn}><${Btn} kind="plain" onClick=${leave}>先休息</${Btn}>` : html`<${Btn} kind="primary" size="l" block onClick=${leave}>好</${Btn}>`}</div>`;
}

// ---------- 全部步驟：可以改字、加、刪、重拆 ----------
const openSteps = (id, make) => sheet(({ close }) => html`<${Steps} id=${id} make=${make} close=${close} />`, { title: '全部步驟', center: true, size: 'm' });
function Steps({ id, make }) {
  const t = store.get(id), [v, setV] = useState(''), list = t.steps || [], add = () => { if (!v.trim()) return; store.update(id, { steps: [...list, { id: 's' + Date.now().toString(36), title: v.trim().slice(0, 80), minutes: 5, state: 'todo' }] }, { label: '加一步' }); setV(''); };
  return html`<div class="tk-all"><div>${list.map((s) => html`<div class=${cx('tk-st', 'is-' + s.state)} key=${s.id}><${Tick} t=${{ title: s.title }} on=${s.state === 'done'} size="s" onChange=${(on) => S.markStep(id, s.id, on ? 'done' : 'todo')} /><input value=${s.title} aria-label="步驟" onChange=${(e) => { const x = e.target.value.trim(); if (x) S.editStep(id, s.id, { title: x }); else e.target.value = s.title; }} /><small>${s.state === 'skip' ? '跳過' : `${s.minutes} 分`}</small><${IconBtn} n="x" size="s" label=${`刪掉「${short(s.title)}」`} onClick=${() => S.dropStep(id, s.id)} /></div>`)}</div>
    <${Input} value=${v} onInput=${setV} onEnter=${add} icon="plus" placeholder="加一步" enterkeyhint="done" /><footer><small>${t.stepsBy === 'model' ? '芝芝拆的，都可以改。' : '照一般的做法拆的，都可以改。'}</small><${Btn} size="s" icon="arrows-clockwise" onClick=${() => { S.saveSteps(id, []); make(); }}>重新拆</${Btn}></footer></div>`;
}

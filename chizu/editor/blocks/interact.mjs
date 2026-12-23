// 互動：投票計票、表單、計時器。
import { html, signal, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, titleOf, routeOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { play } from '../../core/sound.mjs';
import { show, permission } from '../../core/notify.mjs';
import { fmtClock, nowISO } from '../../core/time.mjs';
import { Icon, Btn } from '../../core/ui/base.mjs';
import { menu, prompt, toast } from '../../core/ui/overlay.mjs';
import { pickObject } from '../../core/ui/pickers.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { defineBlock } from '../registry.mjs';
import { readClock } from './media.mjs';
import { Box, Tool, More, Trouble } from './kit.mjs';

// ── 投票 ──
function PollBlock({ block, update, api, readOnly, selected }) {
  const list = useRef(), options = block.options?.length ? block.options : [{ text: '', votes: 0 }, { text: '', votes: 0 }], total = options.reduce((n, o) => n + (o.votes || 0), 0), top = Math.max(1, ...options.map((o) => o.votes || 0));
  const now = () => { const l = api.block?.(block.id)?.options; return l?.length ? l : options; }, put = (next, opt) => update({ options: next }, opt), edit = (i, patch, opt) => put(now().map((o, j) => (j === i ? { ...o, ...patch } : o)), opt);
  const focus = (i) => requestAnimationFrame(() => list.current?.querySelectorAll('input')[i]?.focus()), add = () => { put([...now(), { text: '', votes: 0 }], { label: '加選項' }); focus(options.length); };
  const key = (e, i) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (i === options.length - 1) add(); else focus(i + 1); } if (e.key === 'Backspace' && !e.target.value && options.length > 1) { e.preventDefault(); put(now().filter((_, j) => j !== i), { label: '拿掉選項' }); focus(Math.max(0, i - 1)); } };
  return html`<${Box} kind="poll" ...${{ selected, readOnly }} tools=${html`<${Tool} n="plus" label="加選項" onClick=${add} /><${More} items=${() => [{ label: '票數歸零', icon: 'rotate-ccw', disabled: !total, run: () => put(now().map((o) => ({ ...o, votes: 0 })), { label: '票數歸零' }) }, { label: '票多的排前面', icon: 'arrow-down-wide-narrow', run: () => put([...now()].sort((a, b) => (b.votes || 0) - (a.votes || 0)), { label: '排序' }) }]} />`}>
    ${readOnly ? html`<b class="eb-poll-q">${block.question}</b>` : html`<input class="eb-poll-q" value=${block.question || ''} data-enter="" placeholder="想問什麼" aria-label="題目" onInput=${(e) => update({ question: e.currentTarget.value }, { label: '打字', merge: 'q' + block.id })} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); focus(0); } }} />`}
    <ul class="eb-po" ref=${list}>${options.map((o, i) => html`<li key=${i} style=${{ '--p': ((o.votes || 0) / top) * 100 + '%' }} class=${cx(total > 0 && o.votes === top && 'is-top')}>
      ${readOnly ? html`<span>${o.text}</span>` : html`<input value=${o.text} placeholder=${`選項 ${i + 1}`} aria-label=${`選項 ${i + 1}`} onInput=${(e) => edit(i, { text: e.currentTarget.value }, { label: '打字', merge: `o${i}${block.id}` })} onKeyDown=${(e) => key(e, i)} />`}
      ${!readOnly && o.votes > 0 && html`<button type="button" class="eb-poll-m" aria-label=${`${o.text || '選項'}少一票`} onClick=${() => edit(i, { votes: Math.max(0, (now()[i].votes || 0) - 1) }, { label: '少一票' })}><${Icon} n="minus" /></button>`}${o.votes > 0 && html`<b>${o.votes}<small> 票</small></b>`}
      ${!readOnly && html`<button type="button" class="eb-poll-b" aria-label=${`投給${o.text || `選項 ${i + 1}`}`} onClick=${() => edit(i, { votes: (now()[i].votes || 0) + 1 }, { label: '投票' })}><${Icon} n="plus" /></button>`}</li>`)}</ul></${Box}>`;
}
defineBlock({ type: 'poll', name: '投票', group: 'interact', icon: 'vote', keywords: 'poll vote 表決 計票 選一個 決定', View: PollBlock, make: () => ({ question: '', options: [{ text: '', votes: 0 }, { text: '', votes: 0 }] }), toText: (b) => [b.question, ...(b.options || []).map((o) => (o.text ? `${o.text}${o.votes ? `：${o.votes} 票` : ''}` : ''))].filter(Boolean).join('\n') });

// ── 表單 ──
const shut = (o) => o.status === 'closed' || (!!o.until && nowISO() > o.until);
async function fillIn(o) { try { (await import('./form-fill.mjs')).openFill(o); } catch { toast('填寫的畫面還沒下載到，連上網路後再試一次', { tone: 'warn' }); } }
function FormBlock({ block, update, readOnly, selected }) {
  const pane = usePane(), o = block.formId && store.get(block.formId), ready = kinds.has('form'), n = (o?.questions || []).filter((q) => q.type !== 'text' && q.type !== 'page').length;
  const pick = async (e) => { const got = await pickObject(e.currentTarget, { kinds: ['form'], title: '放哪一份表單' }); if (got) update({ formId: got.id }, { label: '放表單' }); };
  if (!o || o.deletedAt) return readOnly && !block.formId ? null : html`<${Box} kind="form" ...${{ selected, readOnly }}>${block.formId ? html`<${Trouble} icon="clipboard-list" text="這份表單刪掉了，或還沒同步到這台裝置">${!readOnly && ready && html`<${Btn} size="s" onClick=${pick}>換一份</${Btn}>`}</${Trouble}>`
    : html`<div class="eb-fill"><div class="eb-fill-h"><${Icon} n="clipboard-list" /><span><b>放一份表單</b>${!ready && html`<small>先到應用中心打開「表單」</small>`}</span>${ready && html`<div class="eb-fill-a"><${Btn} size="s" data-enter="" onClick=${pick}>選表單</${Btn}></div>`}</div></div>`}</${Box}>`;
  return html`<${Box} kind="form" ...${{ selected, readOnly }} tools=${html`<${Tool} n="replace" label="換一份表單" onClick=${pick} />`}><div class="eb-fm"><button type="button" class="eb-rc" onClick=${() => routeOf(o) && pane.go(routeOf(o))}><${Icon} n=${iconOf(o)} /><span><b>${titleOf(o)}</b><small>${kindInfo('form').name}・${n ? n + ' 題' : '還沒有題目'}${shut(o) ? '・停止收回覆' : ''}</small></span></button>${n > 0 && !shut(o) && html`<${Btn} size="s" onClick=${() => fillIn(o)}>填寫</${Btn}>`}</div></${Box}>`;
}
defineBlock({ type: 'form', name: '表單', group: 'interact', icon: 'clipboard-list', keywords: 'form survey 問卷 報名', when: () => kinds.has('form'), View: FormBlock, toText: (b) => { const o = store.peek(b.formId); return o ? titleOf(o) : ''; } });

// ── 計時器 ──
// 換頁、收合都不能停，所以放在模組裡；同一個分頁重新整理也接得回來
const KEY = 'chizu.timers', runs = signal(read()), alarms = new Map();
function read() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } }
function setRun(id, run) { const next = { ...runs.peek() }; if (run) next[id] = run; else delete next[id]; runs.value = next; try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 無痕模式存不了，照樣能倒數 */ } arm(id); }
function arm(id) { clearTimeout(alarms.get(id)); const r = runs.peek()[id]; if (r?.endAt) alarms.set(id, setTimeout(() => ring(id), Math.max(0, r.endAt - Date.now()))); }
function ring(id) {
  const r = runs.peek()[id]; if (!r?.endAt) return;
  setRun(id, { left: 0, done: true, label: r.label });
  play('done', { force: true });
  toast(r.label ? `「${r.label}」時間到` : '時間到', { icon: 'alarm-clock', ms: 8000 });
  if (permission.peek() === 'granted' && document.hidden) show({ title: r.label || '時間到', body: r.label ? '時間到' : '計時結束了', tag: 'timer-' + id, url: location.hash || '#/today' }).catch(() => {});
}
Object.keys(runs.peek()).forEach(arm);
const PRESETS = [60, 180, 300, 600, 900, 1500, 1800, 3600];
const spanText = (s) => (s % 3600 === 0 && s ? s / 3600 + ' 小時' : s % 60 === 0 ? s / 60 + ' 分鐘' : s < 60 ? s + ' 秒' : fmtClock(s));

function TimerBlock({ block, update, readOnly, selected }) {
  const id = block.id, total = block.seconds || 300, run = runs.value[id], on = !!run?.endAt, [, tick] = useState(0);
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, [on]);
  const left = on ? Math.max(0, (run.endAt - Date.now()) / 1000) : run?.left ?? total;
  const start = () => { const from = run?.left > 0 ? run.left : total; setRun(id, { endAt: Date.now() + from * 1000, label: block.label || '' }); }, pause = () => setRun(id, { left });
  const set = (s) => { setRun(id, null); update({ seconds: s }, { label: '改時間' }); };
  const pick = (e) => menu(e.currentTarget, [...PRESETS.map((s) => ({ label: spanText(s), checked: s === total, run: () => set(s) })), '-', { label: '自己訂', icon: 'pencil', run: async () => { const v = await prompt({ title: '要計時多久', value: fmtClock(total), placeholder: '例如 12:30、25 分', validate: (x) => { const n = /^\d+$/.test(x.trim()) ? +x * 60 : readClock(x); return n > 0 && n <= 86400 ? '' : '寫成 12:30 或 25 分'; } }); if (v) set(/^\d+$/.test(v.trim()) ? +v * 60 : readClock(v)); } }], { title: '計時多久' });
  return html`<${Box} kind="timer" class=${cx(on && 'is-on', run?.done && 'is-done')} ...${{ selected, readOnly: false }}><div class="eb-au"><button type="button" class="eb-play" data-enter="" aria-label=${on ? '暫停' : '開始'} onClick=${on ? pause : start}><${Icon} n=${on ? 'pause' : 'play'} fill /></button>
      <button type="button" class="eb-timer-t" disabled=${on || readOnly} aria-label=${`還有 ${fmtClock(Math.ceil(left))}，按一下改時間`} onClick=${pick}>${fmtClock(Math.ceil(left))}</button>
      ${readOnly ? html`<span class="eb-timer-l">${block.label}</span>` : html`<input class="eb-timer-l" value=${block.label || ''} placeholder="在做什麼" aria-label="計時的名稱" onInput=${(e) => update({ label: e.currentTarget.value }, { label: '打字', merge: 'l' + id })} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); }} />`}
      ${run && html`<${Tool} n="rotate-ccw" label="重新開始計" onClick=${() => setRun(id, null)} />`}</div>
    <div class="eb-timer-p" aria-hidden="true"><i style=${{ width: (total ? Math.min(1, left / total) : 0) * 100 + '%' }} /></div></${Box}>`;
}
defineBlock({ type: 'timer', name: '計時器', group: 'interact', icon: 'timer', keywords: 'timer countdown pomodoro 倒數 番茄鐘 鬧鐘', View: TimerBlock, toText: (b) => [b.label, spanText(b.seconds || 300)].filter(Boolean).join(' ') });

// 煮的時候看的畫面：一次一步、字很大、步驟裡的時間點一下就開始倒數、螢幕不會暗、可以唸出來。
import { html, signal, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { canSpeak, speak, stopSpeak } from '../../core/speech.mjs';
import { Btn, Check, Field, Icon, IconBtn, Input, Toggle, cx, sheet, toast, useHotkey, useNow } from '../../core/ui.mjs';
import { Foot, Gone, attempt, useAwake } from '../home/life/kit.mjs';
import { amount, compare, sameFood, timersIn } from './recipe-text.mjs';
import { cooked, putIn, qtyLabel, recipes, shelf, staples } from './data.mjs';
import { Food } from './art.mjs';

// 換步驟、離開再回來，倒數都還在
const timers = signal([]);
const startTimer = (label, seconds, step) => { timers.value = [...timers.peek(), { id: `${step}-${label}-${Date.now()}`, label, step, end: Date.now() + seconds * 1000 }]; };
const stopTimer = (id) => { timers.value = timers.peek().filter((t) => t.id !== id); };

export function Cook({ id, query }) {
  const r = recipes.get(id), pane = usePane(), steps = r?.steps || [], serves = Number(query?.s) || r?.serves || 2, [at, set] = useState(0), [talk, setTalk] = useState(false);
  useAwake(true);
  const last = at >= steps.length - 1, leave = () => { stopSpeak(); pane.go('#/kitchen/recipe/' + id); }, go = (d) => set((i) => Math.max(0, Math.min(steps.length - 1, i + d)));
  useHotkey('arrowright', () => go(1)); useHotkey('arrowleft', () => go(-1));
  useEffect(() => { if (talk && steps[at]) speak(steps[at], { id: 'cook' }); else stopSpeak(); }, [talk, at]); useEffect(() => stopSpeak, []);
  const used = useMemo(() => (r?.items || []).filter((i) => steps[at]?.includes(i.name) || [...(steps[at] || '').matchAll(/[\u4e00-\u9fff]{1,4}/g)].some((m) => m[0] === i.name)), [r, at]);
  if (!r || !steps.length) return html`<${Gone} what="這道食譜的步驟" home=${'#/kitchen/recipe/' + id} />`;
  return html`<div class="kt-cook"><header><${IconBtn} n="x" label="離開" onClick=${leave} /><p>${r.title}<small>${serves} 人份</small></p>${canSpeak() && html`<${IconBtn} n="volume-2" label=${talk ? '不要唸' : '唸出來'} on=${talk || undefined} onClick=${() => setTalk(!talk)} />`}</header>
    <div class="kt-cook-n" aria-hidden="true">${steps.map((_, i) => html`<i key=${i} class=${cx(i <= at && 'is-on')} />`)}</div>
    <main key=${at}><p class="kt-cook-k">第 ${at + 1} 步，共 ${steps.length} 步</p><p class="kt-cook-t" aria-live="polite"><${StepText} text=${steps[at]} step=${at + 1} /></p>
      ${used.length > 0 && html`<ul>${used.map((i) => html`<li key=${i.name}><${Food} name=${i.name} size=${34} />${i.name}<b>${amount(i, serves / (r.serves || 1))}</b></li>`)}</ul>`}</main>
    <${Timers} />
    <footer><button type="button" disabled=${!at} onClick=${() => go(-1)}><${Icon} n="caret-left" size=${26} />上一步</button><button type="button" class="is-main" onClick=${() => (last ? finish(r, serves, leave) : go(1))}>${last ? '煮好了' : '下一步'}<${Icon} n=${last ? 'check' : 'caret-right'} size=${26} /></button></footer></div>`;
}
/** 步驟裡寫到的時間變成一顆按鈕 */
function StepText({ text, step }) {
  const list = timersIn(text), out = []; let from = 0;
  for (const t of list) { out.push(text.slice(from, t.at), html`<button type="button" key=${t.at} class="kt-time" onClick=${() => startTimer(t.label, t.seconds, step)}><${Icon} n="timer" />${t.label}</button>`); from = t.end; }
  return [...out, text.slice(from)];
}
function Timers() {
  const list = timers.value; useNow(list.length ? 250 : 60000); const now = Date.now();
  useEffect(() => { for (const t of list) if (t.end <= now && !t.rang) { t.rang = true; play('done'); navigator.vibrate?.([200, 100, 200]); if (canSpeak()) speak(`${t.label}到了`, { id: 'timer' }); toast(`第 ${t.step} 步的 ${t.label} 到了`, { icon: 'timer', ms: 8000 }); } });
  if (!list.length) return null;
  return html`<div class="kt-timers">${list.map((t) => { const s = Math.ceil((t.end - now) / 1000); return html`<button type="button" key=${t.id} class=${cx(s <= 0 && 'is-up')} aria-label=${`停掉第 ${t.step} 步的計時`} onClick=${() => stopTimer(t.id)}><small>第 ${t.step} 步</small><b>${s > 0 ? fmtClock(s) : '時間到'}</b><${Icon} n="x" /></button>`; })}</div>`;
}

const finish = (r, serves, leave) => sheet(({ close }) => html`<${Done} r=${r} serves=${serves} close=${close} />`, { title: '煮好了', sub: '順手把用掉的從冰箱拿掉', size: 's' }).done.then((ok) => { if (ok) { timers.value = []; leave(); } });
function Done({ r, serves, close }) {
  const k = serves / (r.serves || 1), rows = compare(r, shelf(), { staples: staples() }).have.map(({ item, food }) => { const have = food.qty || 1, same = !item.unit || !food.unit || item.unit === food.unit || sameFood(item.unit, food.unit), n = item.qty && same && !/g|克|ml|匙|杯/i.test(item.unit || '') ? Math.min(have, Math.ceil(item.qty * k)) : have <= 1 ? 1 : 0; return { food, n, left: Math.round((have - n) * 100) / 100 }; });
  const [off, setOff] = useState({}), [rest, setRest] = useState(false), [note, setNote] = useState('');
  const save = async () => {
    const used = rows.filter((x) => x.n && !off[x.food.id]).map((x) => ({ id: x.food.id, n: x.n }));
    const ok = await attempt(() => { const x = cooked(r.id, used); if (rest) putIn([{ name: `${r.title}（剩菜）`, qty: 1, place: 'cold' }]); if (note.trim()) recipes.save(r.id, { note: [r.note, note.trim()].filter(Boolean).join('\n') }); return x; }, `煮了「${r.title}」${used.length ? `，冰箱少了 ${used.length} 樣` : ''}`); if (ok) close(true);
  };
  return html`<div class="lf-form">${rows.length > 0 && html`<ul class="lf-full kt-rows">${rows.map((x) => html`<li key=${x.food.id}><${Check} on=${!off[x.food.id] && x.n > 0} label=${x.food.title} onChange=${(v) => { if (!x.n) return; setOff({ ...off, [x.food.id]: !v }); }} /><${Food} item=${x.food} size=${32} /><span><b>${x.food.title}</b><small>${!x.n ? '看不出用了多少，自己到冰箱改' : x.left > 0 ? `${qtyLabel(x.food)} → 剩 ${qtyLabel({ ...x.food, qty: x.left })}` : '用完了'}</small></span></li>`)}</ul>`}
    <div class="lf-full"><${Field} label="剩菜放冰箱" row><${Toggle} on=${rest} label="剩菜放冰箱" onChange=${setRest} /></${Field}></div>
    <div class="lf-full"><${Field} label="下次記得"><${Input} value=${note} placeholder="糖少一點、多炒兩分鐘" aria-label="下次記得" onInput=${setNote} /></${Field}></div><${Foot} ok="記下來" onOk=${save} /></div>`;
}

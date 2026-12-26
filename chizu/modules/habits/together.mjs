// 一起養：同一個習慣，兩邊各記各的，用代碼交換進度。芝芝沒有伺服器替你們即時同步，所以要自己傳。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { today, addDays } from '../../core/time.mjs';
import { copyText } from '../../core/ui/hooks.mjs';
import { Btn, Input, Area, Field, sheet, toast } from '../../core/ui.mjs';
import { alive, createHabit, doneOn, goalOf, howOf, whenOf, amountOf } from './data.mjs';
import { toCode, fromCode, num, str, hex, date } from './code.mjs';

const KEEP = 60;
export const packHabit = (h, by) => ({ v: 1, gid: h.gid, by, title: h.title, color: h.color, target: goalOf(h), unit: h.unit, how: howOf(h), schedule: h.schedule, days: Object.keys(h.logs || {}).filter((d) => d > addDays(today(), -KEEP) && doneOn(h, d)).sort() });
export function readHabitCode(text) {
  const o = fromCode(text, 'PAIR'), s = o.schedule || {}, title = str(o.title, 60).trim(); if (!title || !/^[\w-]{4,40}$/.test(o.gid)) throw new Error('代碼不完整，請對方再複製一次');
  return { gid: o.gid, by: str(o.by, 12) || '朋友', title, color: hex(o.color, '#B5CC95'), target: Math.round(num(o.target, 1, 99999, 1)), unit: str(o.unit, 6) || '次', how: ['once', 'count', 'timer', 'value'].includes(o.how) ? o.how : 'once', schedule: s.type === 'weekdays' ? { type: s.type, days: (s.days || []).filter((d) => d >= 1 && d <= 7) } : s.type === 'weekly' ? { type: s.type, times: num(s.times, 1, 7, 3) } : s.type === 'every' ? { type: s.type, n: num(s.n, 2, 90, 3) } : { type: 'daily' }, days: (Array.isArray(o.days) ? o.days : []).filter(date).filter((d) => d <= addDays(today(), 1)).slice(-KEEP) };
}
/** 對方的進度放進同一個習慣；還沒有的就一起開始養 */
export function join(o) { let h = alive().find((x) => x.gid === o.gid); const mate = { name: o.by, days: o.days, at: today() }; if (!h) return createHabit({ ...o, mates: [mate] }); return store.update(h.id, { mates: [...(h.mates || []).filter((m) => m.name !== o.by), mate] }, { label: `${o.by}的進度` }); }
export const both = (h, m) => m.days.filter((d) => doneOn(h, d)).length;

export const openTogether = (id) => sheet(({ close }) => {
  const h = id && store.get(id), [by, setBy] = useState(settings.get('habits.me', '')), [t, setT] = useState(''), [err, setErr] = useState('');
  const send = async () => { const name = by.trim(); if (!name) { toast('先寫你的名字，對方才知道是誰'); return; } settings.set('habits.me', name); let x = store.peek(id); if (!x.gid) x = store.update(id, { gid: 'g' + shortId() + shortId() }, { label: '一起養' }); const c = toCode('PAIR', packHabit(x, name)); if (navigator.share) { try { await navigator.share({ text: c }); return; } catch (e) { if (e.name === 'AbortError') return; } } if (await copyText(c)) toast('代碼複製好了，傳給對方', { icon: 'copy' }); };
  const take = () => { try { const o = readHabitCode(t), had = alive().some((x) => x.gid === o.gid); join(o); toast(had ? `更新了${o.by}的進度` : `和${o.by}一起養「${o.title}」`, { undo: true, icon: 'users' }); setT(''); if (!id) close(); } catch (e) { setErr(e.message); } };
  return html`<div class="hi-form">${h && html`<${Field} label="你的名字"><${Input} value=${by} maxlength="12" placeholder="對方會看到的名字" onInput=${setBy} /></${Field}><${Btn} icon="send" onClick=${send}>傳給對方</${Btn}><p class="hi-quiet">會帶著「${titleOf(h)}」、${[whenOf(h), amountOf(h)].filter(Boolean).join('、')}，和最近 ${KEEP} 天做到的日期。</p>`}
    ${h?.mates?.length > 0 && html`<ul class="hi-mates">${h.mates.map((m) => html`<li key=${m.name}><b>${m.name}</b><span>做到 ${m.days.length} 天，一起做到 ${both(h, m)} 天</span></li>`)}</ul>`}
    <${Field} label="收到對方的代碼"><${Area} rows=${3} value=${t} placeholder="貼在這裡" aria-label="對方的代碼" onInput=${(v) => { setT(v); setErr(''); }} /></${Field}>${err && html`<p class="hi-err" role="alert">${err}</p>`}<p class="hi-quiet">不會自動同步，想看對方進度時再互傳一次。</p><footer class="hi-foot"><${Btn} kind="primary" disabled=${!t.trim()} onClick=${take}>收下</${Btn}></footer></div>`;
}, { title: '一起養', size: 's', center: true });

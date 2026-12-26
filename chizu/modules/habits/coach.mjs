// 島嶼管家芝芝：一起想計畫、把太重的習慣調輕一點、整理一週的紀錄。
// 沒接 AI 也能用（照寫好的方案和你的紀錄算）；要動到你的習慣之前一定先列出來，按了才改，改之前留一份快照。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { snapshot } from '../../core/versions.mjs';
import { titleOf, tools } from '../../core/registry.mjs';
import { fmtShort } from '../../core/time.mjs';
import { complete } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Btn, Icon, Input, Seg, Check, sheet, toast, AreaLock, cx } from '../../core/ui.mjs';
import { alive, createHabit, whenOf, amountOf, goalOf, howOf, typeOf, PALETTE } from './data.mjs';
import { ISLE } from './world.mjs';
import { report, heavy, steady, spanOf } from './stats.mjs';
import { planFor, full, D, W, N } from './plans.mjs';
import { said } from './trail.mjs';
import { FolkPic } from './scene.mjs';

const clean = (l) => (Array.isArray(l) ? l : []).slice(0, 4).map((x) => { const title = String(x?.title || '').trim().slice(0, 40), s = x?.schedule || {}, target = Math.round(Math.min(99999, Math.max(1, +x?.target || 1))), unit = String(x?.unit || '次').slice(0, 6); return title && full({ title, target, unit, ...(unit === '分鐘' && target > 1 && { how: 'timer' }), schedule: s.type === 'weekly' ? W(Math.min(7, Math.max(1, +s.times || 3))) : s.type === 'every' ? N(Math.min(90, Math.max(2, +s.n || 3))) : s.type === 'weekdays' && s.days?.length ? { type: s.type, days: s.days.filter((d) => d >= 1 && d <= 7) } : D, reminders: (x.reminders || []).filter((h) => /^\d\d:\d\d$/.test(h)).slice(0, 2), cue: String(x.cue || '').slice(0, 30), tiny: String(x.tiny || '').slice(0, 30), quit: !!x.quit }); }).filter(Boolean);
export async function askPlan(text) {
  const r = await complete({ area: 'plan', use: 'write', json: true, system: '你是習慣島的管家芝芝，幫人把目標拆成 1 到 3 個很小、做得到的習慣。用繁體中文（台灣用語），語氣溫和簡短，不說教、不承諾效果、不給醫療或節食建議。輸出 {"say":"一句話","list":[{"title":"8 字內","target":數字,"unit":"次/分鐘/杯…","schedule":{"type":"daily|weekdays|weekly|every","days":[1-7],"times":數字,"n":數字},"reminders":["HH:MM"],"cue":"接在哪件事後面","tiny":"最小的一步","quit":是否想少做的事}]}。', prompt: `<資料>\n目標：${text}\n現在養的：${alive().filter((h) => !h.paused).map((h) => `${titleOf(h)}（${whenOf(h)}）`).join('、') || '沒有'}\n</資料>` });
  const o = typeof r === 'string' ? JSON.parse(/\{[\s\S]*\}/.exec(r)?.[0] || '{}') : r, list = clean(o.list); if (!list.length) throw new Error('沒有想出來，換個說法試試'); return { say: String(o.say || '').slice(0, 80), list, ai: true };
}
/** 調整建議：最近比較吃力的調輕，很穩的問要不要加一點。只列出來，不會自己改 */
export function tuneList() {
  const out = []; for (const { h, r } of heavy()) {
    if (goalOf(h) >= 4) { const n = goalOf(h) >= 1000 ? Math.round((goalOf(h) * 0.7) / 500) * 500 : Math.ceil(goalOf(h) * 0.6); out.push({ h, why: `最近三週做到 ${r.pct}%`, name: '份量少一點', from: amountOf(h), to: `${n} ${h.unit}`, patch: { target: n } }); } else if (typeOf(h) === 'daily') { const times = Math.max(2, Math.min(5, Math.round((r.pct / 100) * 7) + 1)); out.push({ h, why: `最近三週做到 ${r.pct}%`, name: '改成一週幾次', from: whenOf(h), to: `一週 ${times} 次`, patch: { schedule: W(times) } }); }
    else if (typeOf(h) === 'weekly' && h.schedule.times > 1) out.push({ h, why: `最近三週做到 ${r.pct}%`, name: '次數少一點', from: whenOf(h), to: `一週 ${h.schedule.times - 1} 次`, patch: { schedule: W(h.schedule.times - 1) } }); else if (!h.tiny && !h.quit) out.push({ h, why: `最近三週做到 ${r.pct}%`, name: '加一個最小的一步', from: '沒有', to: '只做兩分鐘', patch: { tiny: '只做兩分鐘' } });
  }
  for (const { h, r } of steady()) if (!h.link && ['count', 'timer'].includes(howOf(h)) && goalOf(h) < 500) { const n = Math.ceil(goalOf(h) * 1.2); out.push({ h, why: `最近三週做到 ${r.pct}%，很穩`, name: '想的話多一點', from: amountOf(h) || '1 次', to: `${n} ${h.unit}`, patch: { target: n }, soft: true }); } return out.slice(0, 8);
}
export async function applyTune(l) { for (const x of l) await snapshot(x.h.id, '管家調整前', { force: true }); store.tx(`調整 ${l.length} 個習慣`, () => l.forEach((x) => store.update(x.h.id, x.patch))); }

export const openCoach = (tab = 'plan') => sheet(({ close }) => html`<${Coach} close=${close} first=${tab} />`, { title: '島嶼管家芝芝', size: 'm', center: true });
const TIPS = ['早點睡', '開始運動', '背日文', '少滑手機', '房間整齊一點', '每天畫畫'];
function Coach({ close, first }) {
  const [tab, setTab] = useState(first); return html`<div class="hi-form hi-coach"><${Seg} block label="管家" value=${tab} onChange=${setTab} options=${[{ v: 'plan', label: '建立計畫' }, { v: 'tune', label: '調整目標' }, { v: 'review', label: '整理紀錄' }]} />${tab === 'plan' ? html`<${Plan} close=${close} />` : tab === 'tune' ? html`<${Tune} close=${close} />` : html`<${Review} />`}</div>`;
}
const Say = ({ children }) => html`<div class="hi-coach-s"><${FolkPic} who="sprout" scale=${2} /><p>${children}</p></div>`;
function Plan({ close }) {
  const [t, setT] = useState(''), [p, setP] = useState(null), [off, setOff] = useState([]), [busy, setB] = useState(false), ai = aiReady('write', 'plan'), set = (x) => { setP(x); setOff([]); };
  const local = (x) => { const s = (x ?? t).trim(); if (s) set(planFor(s)); }, ask = async () => { setB(true); try { set(await askPlan(t.trim())); } catch (e) { toast(e.message || '這次沒有想出來', { tone: 'warn' }); if (!p) local(); } setB(false); };
  const keep = () => { const l = p.list.filter((_, i) => !off.includes(i)), n = alive().length; store.tx(`種下 ${l.length} 個習慣`, () => l.forEach((x, i) => createHabit({ ...x, color: PALETTE[(n + i) % PALETTE.length] }))); close(); toast(`種下 ${l.length} 個習慣`, { undo: true, icon: 'sprout' }); };
  return html`<${Say}>${p ? p.say : '最近想讓生活變成什麼樣子？'}</${Say}><${Input} value=${t} onInput=${setT} placeholder="例如：想早點睡" aria-label="想變成什麼樣子" onEnter=${() => (ai ? ask() : local())} />
    ${!p && html`<div class="cz-chips">${TIPS.map((x) => html`<button type="button" class="cz-chip" key=${x} onClick=${() => { setT(x); local(x); }}>${x}</button>`)}</div>`}
    <div class="hi-form-r"><${Btn} icon="sprout" disabled=${!t.trim()} onClick=${() => local()}>想一個計畫</${Btn}>${ai && html`<${Btn} icon="sparkle" busy=${busy} disabled=${!t.trim()} onClick=${ask}>用 AI 想</${Btn}>`}</div>
    ${p && (p.list.length ? html`<ul class="hi-plan">${p.list.map((x, i) => { const on = !off.includes(i); return html`<li key=${i} class=${cx(!on && 'is-off')}><${Check} on=${on} label=${`要「${x.title}」`} onChange=${() => setOff(on ? [...off, i] : off.filter((k) => k !== i))} /><div><b>${x.title}</b><small>${[ISLE[x.isle].name, whenOf(x), amountOf(x), x.cue && `接在「${x.cue}」後面`, x.reminders[0] && `${x.reminders[0]} 提醒`].filter(Boolean).join('・')}</small>${x.tiny && html`<small>沒力氣時：${x.tiny}</small>`}</div></li>`; })}</ul><footer class="hi-foot"><${Btn} kind="primary" disabled=${off.length === p.list.length} onClick=${keep}>種下這些</${Btn}></footer>` : html`<p class="hi-quiet">說說看想做什麼，或挑上面一個。</p>`)}<${AreaLock} area="plan" />`;
}
function Tune({ close }) {
  const [l] = useState(tuneList), [on, setOn] = useState(() => l.map((x, i) => (x.soft ? -1 : i)).filter((i) => i >= 0)); if (!l.length) return html`<${Say}>${alive().length ? '目前的份量剛剛好，先這樣就好。' : '還沒有習慣可以調整。'}</${Say}>`;
  return html`<${Say}>有幾個最近比較吃力，調輕一點也很好。</${Say}><ul class="hi-plan">${l.map((x, i) => { const y = on.includes(i); return html`<li key=${i} class=${cx(!y && 'is-off')}><${Check} on=${y} label=${`調整「${titleOf(x.h)}」`} onChange=${() => setOn(y ? on.filter((k) => k !== i) : [...on, i])} /><div><b>${titleOf(x.h)}</b><small>${x.why}・${x.name}</small><p class="hi-diff"><del>${x.from}</del><${Icon} n="arrow-right" /><ins>${x.to}</ins></p></div></li>`; })}</ul><footer class="hi-foot"><${Btn} kind="primary" disabled=${!on.length} onClick=${async () => { await applyTune(l.filter((_, i) => on.includes(i))); close(); toast('調整好了', { undo: true, icon: 'sprout' }); }}>套用 ${on.length} 項</${Btn}></footer>`;
}
function Review() {
  const [type, setType] = useState('week'), [a, b] = spanOf(type), r = report(a, b), key = type + a, kept = settings.get('habits.said', {})[key], [busy, setB] = useState(false), text = r?.ok ? kept || said(r, type) : '這段時間還沒有紀錄。';
  const rows = r?.per.slice(0, 8).map((x) => `- ${titleOf(x.h)}：${x.n} 天`).join('\n') || '';
  const ai = async () => { setB(true); try { const t = await complete({ area: 'plan', use: 'write', system: '你是習慣島的管家芝芝，寫一段兩三句的回顧。繁體中文（台灣用語），具體、溫和，不打分數、不說教；只能用給你的數字，沒有的不要提。', prompt: `<資料>\n${fmtShort(a)} 到 ${fmtShort(b)}\n做到 ${r.ok} 次，完成率 ${r.pct ?? '沒有'}%，有紀錄的日子 ${r.on} 天，休息 ${r.away} 天\n${rows}\n</資料>` }); settings.set('habits.said', { [key]: String(t).trim().slice(0, 400) }); } catch (e) { toast(e.message || '這次沒有寫好', { tone: 'warn' }); } setB(false); };
  const save = async () => { const x = await tools.get('create_note').run({ title: `習慣島${type === 'week' ? '週報' : '月報'} ${fmtShort(a)}–${fmtShort(b)}`, markdown: `${text}\n\n- 完成率 ${r.pct ?? 0}%\n- 做到 ${r.ok} 次\n- 葉幣 ${r.leaf} 片\n\n## 做到的\n\n${rows}`, tags: ['習慣島'] }); toast('存成筆記了', { icon: 'note', undo: true }); return x; };
  return html`<${Seg} size="s" label="範圍" value=${type} onChange=${setType} options=${[{ v: 'week', label: '這週' }, { v: 'month', label: '這個月' }]} /><${Say}>${text}</${Say}>${r?.ok > 0 && html`<div class="hi-form-r">${aiReady('write', 'plan') && html`<${Btn} icon="sparkle" busy=${busy} onClick=${ai}>用 AI 寫</${Btn}>`}<${Btn} icon="note" onClick=${save}>存成筆記</${Btn}></div>`}<${AreaLock} area="plan" />`;
}

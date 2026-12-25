// 健康（Mofu Care）：體重曲線、疫苗與驅蟲、用藥、症狀、體檢報告。只整理紀錄，不下診斷。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, addMonths, diffDays, daysOf } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import { Btn, IconBtn, Icon, Seg, DateField, Empty, menu, toast, cx } from '../../core/ui.mjs';
import { LineChart, BarChart } from '../../charts/index.mjs';
import * as D from './data.mjs';
import { Frame, TypeIc, wText, wNum, inGram, leftText, dayText } from './ui.mjs';
import { openRecord, openPlan, openFinish } from './forms.mjs';
import { Due } from './home.mjs';
import { Reports } from './reports.mjs';

const TABS = [{ v: 'care', label: '身體' }, { v: 'meds', label: '疫苗用藥' }, { v: 'reports', label: '體檢報告' }];
export function Care({ pet: p, tab, query }) {
  const pane = usePane();
  return html`<${Frame} top title="健康" en="MOFU CARE" tabs=${html`<${Seg} label="健康" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/pets/' + v, { replace: true })} />`} more=${() => [{ label: '就醫前摘要', icon: 'stethoscope', run: () => import('./paper.mjs').then((m) => m.printVisit(p)) }, { label: '完整健康報告', icon: 'printer', run: () => import('./paper.mjs').then((m) => m.printHealth(p)) }, '-', { label: '緊急資訊卡', icon: 'siren', run: () => pane.go('#/pets/family?card=') }]}
    actions=${tab === 'reports' ? null : html`<${Btn} kind="primary" icon="plus" onClick=${() => (tab === 'meds' ? openPlan({ petId: p.id, type: '' }) : openRecord({ petId: p.id }))}>${tab === 'meds' ? '安排' : '記錄'}</${Btn}>`}>
    ${tab === 'meds' ? html`<${Meds} pet=${p} />` : tab === 'reports' ? html`<${Reports} pet=${p} query=${query} />` : html`<${Body} pet=${p} />`}</${Frame}>`;
}

// ── 體重曲線 ──
const SPAN = [{ v: 'w', label: '週' }, { v: 'm', label: '月' }, { v: 'q', label: '季' }, { v: 'y', label: '年' }, { v: 'x', label: '自訂' }];
const range = (s) => { const T = today(); if (s.k === 'x') return [s.from || addMonths(T, -6), s.to || T]; return [{ w: addDays(T, -6), m: addDays(T, -29), q: addDays(T, -90), y: addMonths(T, -12) }[s.k] || addDays(T, -90), T]; };
const sd = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
function Weight({ pet: p }) {
  const s = settings.get('pets.span', { k: 'q' }), set = (x) => settings.set('pets.span', { ...s, ...x }), [from, to] = range(s), all = D.weights(p.id), l = all.filter((x) => x.date >= from && x.date <= to), now = all.at(-1), note = D.weightNote(p.id), u = inGram(p) ? 'g' : 'kg', d = l.length > 1 ? wNum(p, l.at(-1).value) - wNum(p, l[0].value) : null;
  return html`<section class="mf-box mf-weight"><header><h3>體重</h3>${now && html`<span class="cz-side">${dayText(now.date)}</span>`}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openRecord({ petId: p.id, type: 'weight' })}>記體重</${Btn}></header>
    ${now ? html`<p class="mf-big"><b>${wText(p, now.value).split(' ')[0]}</b>${u}${d != null && html`<i>${d ? `這段期間${d > 0 ? '增加' : '減少'} ${Math.abs(+d.toFixed(2))} ${u}` : '這段期間沒有變'}</i>`}</p>
      <div class="mf-span"><${Seg} size="s" label="看多久" value=${s.k} options=${SPAN} onChange=${(k) => set({ k })} />${s.k === 'x' && html`<span><${DateField} size="s" value=${from} clear=${false} max=${to} label="從哪天" onChange=${(x) => set({ from: x })} />到<${DateField} size="s" value=${to} clear=${false} max=${today()} label="到哪天" onChange=${(x) => set({ to: x })} /></span>`}</div>
      ${l.length > 1 ? html`<${LineChart} data=${l.map((x) => ({ date: x.date, value: wNum(p, x.value) }))} x="date" series=${[{ key: 'value', name: '體重', color: 'var(--mf-line)' }]} unit=${u} connect zero=${false} height=${190} bare />` : html`<p class="mf-quiet">${l.length ? '這段期間只有一筆，再記一次就有曲線。' : '這段期間沒有紀錄。'}</p>`}
      ${note?.big && html`<p class="mf-hint"><${Icon} n="info" />和 ${fmtDate(note.from.date)} 相比${note.diff > 0 ? '增加' : '減少'}了 ${note.pct}%。每隻毛孩情況不同，擔心的話帶著紀錄問獸醫。</p>`}` : html`<${Empty} small icon="scale" title="還沒有體重紀錄" action=${html`<${Btn} icon="plus" onClick=${() => openRecord({ petId: p.id, type: 'weight' })}>記體重</${Btn}>`} />`}</section>`;
}
function Body({ pet: p }) {
  const T = today(), from = addDays(T, -13), L = (t) => D.logs(p.id, { type: t, from, to: T }), days = daysOf(from, T), one = (t, f = (l) => l.length) => days.map((d) => ({ label: sd(d), value: f(L(t).filter((o) => o.date === d)) || null })), app = L('appetite'), toi = L('toilet'), slp = L('sleep'), act = L(['play', 'walk']), wat = L('water'), tmp = D.last(p.id, 'temp'), sym = D.logs(p.id, { type: 'symptom' }).slice(-5).reverse();
  const tile = (t, title, text, body) => html`<button type="button" key=${t} class="mf-tile" onClick=${() => openRecord({ petId: p.id, type: t })}><span><${TypeIc} type=${t} size=${28} />${title}</span><b class=${text ? '' : 'is-none'}>${text || '未記錄'}</b>${body}</button>`;
  const bars = (d) => { const m = Math.max(...d.map((x) => x.value || 0), 1); return html`<i class="mf-bars" aria-hidden="true">${d.map((x) => html`<u key=${x.label} class=${x.value ? '' : 'is-0'} style=${{ height: x.value ? Math.max(14, (x.value / m) * 100) + '%' : '3px' }} />`)}</i>`; };
  const ml = D.sumOf(wat), n = (l) => new Set(l.map((o) => o.date)).size;
  return html`<div class="mf-two is-wide"><div class="mf-col"><${Weight} pet=${p} /></div><div class="mf-col"><section class="mf-box"><header><h3>最近兩週</h3></header><div class="mf-tiles">
      ${tile('appetite', '食慾', app.length && D.say(app.at(-1)), bars(one('appetite', (l) => (l.length ? l.at(-1).value + 1 : 0))))}${tile('water', '飲水', wat.length && (ml ? `平均 ${Math.round(ml / n(wat.filter((o) => o.value)))} ml` : `${wat.length} 次`), bars(one('water', (l) => (ml ? D.sumOf(l) : l.length))))}${tile('toilet', '排泄', toi.length && `${toi.length} 次`, bars(one('toilet')))}${tile('sleep', '睡眠', slp.length && `平均 ${(D.sumOf(slp) / 60 / n(slp)).toFixed(1)} 小時`, bars(one('sleep', D.sumOf)))}${tile('play', '活動', act.length && `${D.sumOf(act)} 分鐘`, bars(one(['play', 'walk'], D.sumOf)))}${tile('temp', '體溫', tmp && `${tmp.value} °C`, tmp && html`<small>${dayText(tmp.date)}</small>`)}</div></section>
    <section class="mf-box"><header><h3>症狀日誌</h3><${Btn} size="s" kind="plain" icon="plus" onClick=${() => openRecord({ petId: p.id, type: 'symptom' })}>記症狀</${Btn}></header>${sym.length ? html`<ul class="mf-list">${sym.map((o) => html`<li key=${o.id}><button type="button" onClick=${() => openRecord({ petId: p.id, id: o.id })}><${TypeIc} type="symptom" /><span><b>${D.say(o)}</b><small>${dayText(o.date)} ${o.time || ''}${o.note ? '・' + o.note : ''}</small></span></button></li>`)}</ul>` : html`<p class="mf-quiet">覺得哪裡怪怪的，先記下來，看診時很有用。</p>`}</section></div></div>`;
}

// ── 疫苗、驅蟲、用藥、回診 ──
function Meds({ pet: p }) {
  const T = today(), all = D.plans(p.id, { all: true }).filter((x) => D.MEDICAL.includes(x.type)), soon = all.filter((x) => !x.paused && !x.times?.length && x.next).sort((a, b) => a.next.localeCompare(b.next)), drug = all.filter((x) => x.type === 'med' && x.times?.length), on = drug.filter((x) => !x.paused && (!x.end || x.end >= T)), done = drug.filter((x) => !on.includes(x)), miss = D.missed(p.id), due = D.dueOn(p.id).filter((x) => x.plan.type === 'med'), log = D.logs(p.id, { type: D.MEDICAL }).filter((o) => o.type !== 'med').reverse(), [more, setMore] = useState(false);
  const late = (x) => menu(null, [], {});
  return html`<div class="mf-two is-wide"><div class="mf-col"><section class="mf-box"><header><h3>健康行程</h3><${Btn} size="s" kind="plain" icon="plus" onClick=${() => openPlan({ petId: p.id, type: '' })}>安排</${Btn}></header>
      ${soon.length ? html`<ul class="mf-trip">${soon.map((x) => { const n = diffDays(T, x.next); return html`<li key=${x.id} class=${cx(n < 0 && 'is-late', n <= 7 && n >= 0 && 'is-near')}><button type="button" onClick=${() => openPlan({ id: x.id })}><${TypeIc} type=${x.type} size=${40} /><span><b>${x.title}</b><small>${fmtDate(x.next)}${x.every ? '・' + D.everyText(x) : ''}${x.clinic ? '・' + x.clinic : ''}</small></span></button><em>${n < 0 ? html`過了<b>${-n}</b>天` : n === 0 ? html`<b>今天</b>` : html`還有<b>${n}</b>天`}</em><${IconBtn} n="check" label=${`${x.title}完成`} onClick=${() => openFinish({ plan: x, date: x.next, time: x.time || null })} /></li>`; })}</ul>` : html`<div class="mf-none"><p>疫苗、驅蟲、健檢，排好就會提醒你。</p><div class="cz-chips">${['vaccine', 'wormin', 'wormout', 'checkup'].map((t) => html`<button type="button" class="cz-chip" key=${t} onClick=${() => openPlan({ petId: p.id, type: t })}><${Icon} n=${D.TYPE[t].icon} />${D.TYPE[t].name}</button>`)}</div></div>`}<p class="mf-foot">週期由獸醫建議、由你設定。</p></section>
    <section class="mf-box"><header><h3>做過的</h3></header>${log.length ? html`<ul class="mf-list">${(more ? log : log.slice(0, 6)).map((o) => html`<li key=${o.id}><button type="button" onClick=${() => openRecord({ petId: p.id, id: o.id })}><${TypeIc} type=${o.type} /><span><b>${o.what || D.TYPE[o.type].name}</b><small>${[fmtDate(o.date), o.clinic || o.shop, o.batch && '批號 ' + o.batch].filter(Boolean).join('・')}</small>${o.result && html`<p>${o.result}</p>`}</span></button></li>`)}</ul>${log.length > 6 && !more && html`<${Btn} kind="plain" size="s" onClick=${() => setMore(true)}>全部 ${log.length} 筆</${Btn}>`}` : html`<p class="mf-quiet">完成的疫苗、驅蟲和看診會留在這裡。</p>`}</section></div>
    <div class="mf-col"><section class="mf-box"><header><h3>用藥</h3><${Btn} size="s" kind="plain" icon="plus" onClick=${() => openPlan({ petId: p.id, type: 'med' })}>加用藥</${Btn}></header>
      ${on.length ? html`${due.length > 0 && html`<h4 class="mf-h4">今天</h4><ul class="mf-due">${due.map((x) => html`<${Due} key=${x.plan.id + x.time} x=${x} pet=${p} who=${D.people().length > 0} />`)}</ul>`}${miss.length > 0 && html`<h4 class="mf-h4">沒有確認的</h4><ul class="mf-due">${miss.slice(-6).reverse().map((x) => html`<li key=${x.plan.id + x.date + x.time} class="is-miss"><span class="mf-due-t"><b>${x.plan.title}</b><small>${dayText(x.date)} ${x.time}</small></span><em>漏服</em><${Btn} size="s" onClick=${() => { D.finish(x); toast('補記好了', { undo: true, icon: 'check' }); }}>有餵</${Btn}></li>`)}</ul><p class="mf-hint"><${Icon} n="info" />要不要補餵，請問開藥的獸醫。</p>`}<h4 class="mf-h4">正在用的</h4><ul class="mf-list">${on.map((x) => html`<${Drug} key=${x.id} x=${x} />`)}</ul>` : html`<p class="mf-quiet">目前沒有在用的藥。</p>`}
      ${done.length > 0 && html`<h4 class="mf-h4">結束的</h4><ul class="mf-list is-dim">${done.map((x) => html`<${Drug} key=${x.id} x=${x} />`)}</ul>`}<p class="mf-foot">劑量和療程照獸醫的處方，芝芝不會更改。</p></section></div></div>`;
}
const Drug = ({ x }) => html`<li><button type="button" onClick=${() => openPlan({ id: x.id })}><${TypeIc} type="med" /><span><b>${x.title}</b><small>${[x.dose, D.everyText(x) + ' ' + x.times.join('、'), x.end ? `到 ${fmtDate(x.end)}` : ''].filter(Boolean).join('・')}</small></span>${x.paused && html`<em>停用</em>`}</button></li>`;
export { store, leftText, BarChart };

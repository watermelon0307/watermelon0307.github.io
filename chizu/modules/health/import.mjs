// 匯入紀錄：餘溫的月汐、Apple 健康、CSV、自己的備份檔。先看會帶進來什麼，按了才存。
import { html, useRef, useState } from '../../core/lib.mjs';
import { addDays, atISO, fmtDate, fmtShort, today } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Card, Check, Field, Icon, Input, List, Note, Progress, Row, Seg, Select, pickFiles, toast } from '../../core/ui.mjs';

import { prefs } from './data.mjs';
import { asleep, place } from './night.mjs';
import { MEASURES } from './measures.mjs';
import { applyPlan, reach, sizeOf, within } from './plan.mjs';
import { Frame, say } from './parts.mjs';

const slash = (d) => d.replace(/-/g, '/'), fromTo = (a, b) => (a.slice(0, 4) === b.slice(0, 4) ? `${fmtShort(a)} – ${fmtShort(b)}` : `${slash(a)} – ${slash(b)}`);
const num = (n) => n.toLocaleString('en-US'), SPAN = [{ v: 90, label: '三個月' }, { v: 365, label: '一年' }, { v: 0, label: '全部' }];
export default function Import() {
  const pane = usePane(), [s, set] = useState({ step: 'pick' }), stop = useRef(null), done = (r) => { toast(r.added + (r.updated || 0) ? `帶進來 ${num(r.added)} 筆${r.updated ? `，更新 ${num(r.updated)} 筆` : ''}${r.kept ? `；已經有的 ${num(r.kept)} 筆沒有動` : ''}` : '這些紀錄都已經有了', { undo: !!(r.added || r.updated), icon: 'circle-check', ms: 9000 }); pane.go('#/health', { replace: true }); };
  const file = async () => {
    const [f] = await pickFiles({ accept: '.zip,.xml,.csv,.tsv,.txt,application/zip,text/csv,text/xml' }); if (!f) return; const ctl = new AbortController(); stop.current = ctl;
    try {
      if (/\.(csv|tsv|txt)$/i.test(f.name)) { const m = await import('./csv.mjs'), c = await m.openCSV(f); set({ step: 'csv', c, name: f.name }); return; }
      const m = await import('./apple.mjs'); if (/\.zip$/i.test(f.name)) { const l = await m.entries(f); if (l.some((e) => e.name === 'health.json')) { set({ step: 'read', name: f.name, p: 0 }); done(await (await import('./export.mjs')).restore(f)); return; } }
      set({ step: 'read', name: f.name, p: 0, big: true }); const plan = await m.readApple(f, { signal: ctl.signal, onRead: (a, b) => set((o) => (o.step === 'read' ? { ...o, p: a / b } : o)) }); set({ step: 'plan', plan });
    } catch (e) { set({ step: 'pick' }); if (e.name !== 'AbortError') say(e); }
  };
  const warmth = async () => { const { readWarmth } = await import('./warmth.mjs'), r = readWarmth(); if (r.state === 'none') return say(new Error('這台裝置上沒有餘溫的週期紀錄。要在同一個瀏覽器記過才讀得到。')); if (r.state === 'broken') return say(new Error('餘溫的週期紀錄讀不出來，先在餘溫打開「月汐」看看還在不在。')); r.state === 'locked' ? set({ step: 'pin', open: r.open }) : show(r.data); };
  const show = async (d) => { const { warmthPlan } = await import('./warmth.mjs'), plan = warmthPlan(d, { cup: prefs().cup, place, asleep, atISO, today: today() }); plan.groups.length ? set({ step: 'plan', plan }) : (set({ step: 'pick' }), say(new Error('餘溫的月汐裡還沒有紀錄'))); };
  return html`<${Frame} title="匯入紀錄" class="hl-n2">${s.step === 'pick' ? html`<${Card} class="hl-books"><${List}><${Row} icon="calendar-heart" title="餘溫的月汐" sub="經期、每天的狀況、睡眠、喝水、體重、體溫" meta=${html`<${Icon} n="chevron-right" />`} onClick=${warmth} /><${Row} icon="heart-pulse" title="Apple 健康" sub="export.zip：步數、睡眠、心率、體重、血壓…" meta=${html`<${Icon} n="chevron-right" />`} onClick=${file} /><${Row} icon="file-spreadsheet" title="試算表（CSV）" sub="一欄日期、一欄數字" meta=${html`<${Icon} n="chevron-right" />`} onClick=${file} /><${Row} icon="file-archive" title="起司健康的備份檔" sub="把以前的紀錄放回來" meta=${html`<${Icon} n="chevron-right" />`} onClick=${file} /></${List}></${Card}><p class="hl-tip hl-gap">檔案只在這台裝置上讀，不會上傳。Apple 健康的檔案在 iPhone 的「健康」：點右上角的頭像，捲到最下面「匯出所有健康資料」。</p>`
    : s.step === 'read' ? html`<${Card}><div class="hl-mid hl-read"><b>正在讀 ${s.name}</b>${s.big ? html`<${Progress} value=${s.p} label="讀取進度" /><small>${Math.round(s.p * 100)}%　檔案大的話要幾分鐘，先不要關掉這一頁</small>` : html`<small>一下子就好</small>`}${s.big && html`<${Btn} onClick=${() => stop.current?.abort()}>取消</${Btn}>`}</div></${Card}>`
    : s.step === 'pin' ? html`<${Pin} open=${s.open} onOk=${show} onBack=${() => set({ step: 'pick' })} />` : s.step === 'csv' ? html`<${CSV} c=${s.c} name=${s.name} onBack=${() => set({ step: 'pick' })} onPlan=${(plan) => set({ step: 'plan', plan })} />` : html`<${Plan} plan=${s.plan} onBack=${() => set({ step: 'pick' })} onDone=${done} />`}</${Frame}>`;
}
function Pin({ open, onOk, onBack }) { const [v, set] = useState(''), [bad, setBad] = useState(false), go = () => { const d = open(v); d ? onOk(d) : (setBad(true), set('')); }; return html`<${Card}><div class="cz-form"><${Field} label="月汐的 4 位數密碼" error=${bad ? '密碼不對，再試一次' : ''}><${Input} type="password" inputmode="numeric" maxlength="8" auto=${true} value=${v} onInput=${(x) => { set(x); setBad(false); }} onEnter=${go} /></${Field}><div class="hl-act"><${Btn} onClick=${onBack}>返回</${Btn}><${Btn} kind="primary" class="hl-drink" disabled=${!v} onClick=${go}>打開</${Btn}></div></div></${Card}>`; }
function CSV({ c, name, onPlan, onBack }) {
  const [m, set] = useState(c.map), [bad, setBad] = useState(null), put = (p) => { set((o) => ({ ...o, ...p })); setBad(null); }, cols = c.head.map((label, v) => ({ v, label })), types = [{ v: 'water', label: '喝水（ml）' }, ...Object.entries(MEASURES).map(([v, x]) => ({ v, label: x.name + (x.unit ? `（${x.unit}）` : '') }))];
  const go = async () => { const plan = (await import('./csv.mjs')).csvPlan(c, m, name); plan.groups.length ? onPlan(plan) : setBad(plan.bad); };
  return html`<${Card}><div class="cz-form"><p class="hl-say hl-top0">${name}，${num(c.body.length)} 列。看一下有沒有猜對。</p><${Field} label="這是哪一種紀錄"><${Select} label="種類" value=${m.type} options=${types} onChange=${(type) => put({ type })} /></${Field}><div class="cz-form-2"><${Field} label="日期在"><${Select} label="日期欄" value=${m.date} options=${cols} onChange=${(date) => put({ date })} /></${Field}><${Field} label=${m.type === 'bp' ? '收縮壓在' : '數字在'}><${Select} label="數字欄" value=${m.value} options=${cols} onChange=${(value) => put({ value })} /></${Field}></div>${m.type === 'bp' && html`<${Field} label="舒張壓在"><${Select} label="舒張壓欄" value=${m.value2} options=${cols} onChange=${(value2) => put({ value2 })} /></${Field}>`}
    <table class="hl-tb"><thead><tr><th>${c.head[m.date]}</th><th>${c.head[m.value]}</th>${m.type === 'bp' && m.value2 >= 0 && html`<th>${c.head[m.value2]}</th>`}</tr></thead><tbody>${c.body.slice(0, 4).map((r, i) => html`<tr key=${i}><td>${r[m.date]}</td><td>${r[m.value]}</td>${m.type === 'bp' && m.value2 >= 0 && html`<td>${r[m.value2]}</td>`}</tr>`)}</tbody></table>${bad && html`<${Note} tone="warn">沒有一列讀得懂。${bad[0] || ''}</${Note}>`}<div class="hl-act"><${Btn} onClick=${onBack}>返回</${Btn}><${Btn} kind="primary" class="hl-drink" onClick=${go}>看看會帶進來什麼</${Btn}></div></div></${Card}>`;
}
function Plan({ plan, onBack, onDone }) {
  const r = reach(plan), long = r[2] > 100, [days, setDays] = useState(long && plan.source === 'apple' ? 365 : 0), since = days ? addDays(today(), 1 - days) : null, [on, setOn] = useState(() => new Set(plan.groups.map((g) => g.id))), flip = (id) => setOn((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }), n = sizeOf(plan, { on, since }), [busy, set] = useState(false);
  const go = async () => { set(true); await new Promise((r) => setTimeout(r, 30)); try { onDone(applyPlan(plan, { on, since })); } catch (e) { say(e); set(false); } };
  return html`<p class="hl-say hl-top0">${plan.title}：${fmtDate(r[0], { year: true, week: false })} 到 ${fmtDate(r[1], { week: false })}</p>${long && html`<div class="hl-tabs"><${Seg} label="帶多久的" value=${days} options=${SPAN} onChange=${setDays} /></div>`}<${Card} class="hl-books"><${List}>${plan.groups.map((g) => { const l = within(g, since); return html`<label class="hl-pk" key=${g.id}><${Check} on=${on.has(g.id) && l.length > 0} disabled=${!l.length} label=${g.label} onChange=${() => flip(g.id)} /><${Icon} n=${g.icon} /><span><b>${g.label}</b><small>${l.length ? fromTo(l[0].date, l.at(-1).date) : '這段期間沒有'}${g.note ? '・' + g.note : ''}</small></span><em>${num(l.length)} ${g.unit}</em></label>`; })}</${List}></${Card}>
    ${plan.bad?.length > 0 && html`<${Note} tone="info">有 ${plan.bad.length} 列看不懂，會跳過。${plan.bad.slice(0, 2).join('；')}</${Note}>`}<p class="hl-tip hl-gap">自己記過的那幾天不會被蓋掉。帶進來之後，可以一次復原。</p><div class="hl-act hl-gap"><${Btn} onClick=${onBack}>返回</${Btn}><${Btn} kind="primary" class="hl-drink" busy=${busy} disabled=${!n} onClick=${go}>${n ? `帶進來 ${num(n)} 筆` : '選要帶的紀錄'}</${Btn}></div>`;
}

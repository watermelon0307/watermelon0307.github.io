// 健康的每一塊。今天頁、記一筆的面板、首頁小工具用的是同一批元件，寫的是同一筆資料。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, hm, mins, minsToTime, addDays, diffDays, fmtRelDay, toDate } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Check, Chip, Input, TimeField, menu, popover, toast, usePress, cx } from '../../core/ui.mjs';
import { Sparkline } from '../../charts/index.mjs';
import * as H from './data.mjs';

export const Card = ({ id, title, note, action, children, class: c }) => html`<section class=${cx('he-card', 'he-' + id, H.ITEM[id] && 't-' + H.ITEM[id].tint, c)} data-item=${id}><header><h2>${title || H.ITEM[id].name}</h2>${note && html`<span class="cz-side">${note}</span>`}<span class="sp" />${action}</header>${children}</section>`;

// ── 飲水：一排杯子，點第幾杯就是喝到第幾杯 ──
const GLASS = 'M3.6 3h20.800l-2.300 26.400a3.200 3.200 0 0 1-3.200 2.900H9.100a3.200 3.200 0 0 1-3.200-2.900Z';
export const Glass = ({ p }) => html`<svg viewBox="0 0 28 35" class="he-glass" aria-hidden="true"><g clip-path="url(#he-cup)"><rect class="w" x="0" y="3" width="28" height="30" style=${{ transform: `translateY(${(1 - Math.min(1, Math.max(0, p))) * 30}px)` }} /></g><path class="o" d=${GLASS} /></svg>`;
export const GlassDef = () => html`<svg width="0" height="0" class="he-def" aria-hidden="true"><defs><clipPath id="he-cup"><path d=${GLASS} /></clipPath></defs></svg>`;
const SIZES = [100, 150, 200, 250, 300, 350, 500, 600, 750];
export const waterMenu = (at, d) => menu(at, [{ head: '這次喝了' }, ...SIZES.map((ml) => ({ label: `${ml} ml`, checked: ml === H.cup() || undefined, run: () => H.drink(ml, d) })), '-', H.waterOn(d) > 0 && { label: '這天改成沒喝', icon: 'x', run: () => { H.setWater(0, d); toast('改好了', { undo: true }); } }].filter(Boolean), { title: '飲水' });
export function Water({ d }) {
  const ml = H.waterOn(d), one = H.cup(), goal = H.goalOf('water'), n = Math.min(12, Math.max(H.cupsWanted(), Math.ceil(ml / one))), full = ml >= goal;
  return html`<${Card} id="water" note=${full ? '喝夠了' : `目標 ${goal.toLocaleString('en-US')} ml`} action=${html`<${IconBtn} n="dots-three" size="s" label="喝了別的份量" onClick=${(e) => waterMenu(e.currentTarget, d)} />`}><${GlassDef} />
    <div class="he-cups" style=${{ '--n': n }} role="group" aria-label=${`喝了 ${ml} ml`}>${Array.from({ length: n }, (_, i) => { const p = ml / one - i, on = p >= 1; return html`<button type="button" key=${i} aria-label=${`喝到第 ${i + 1} 杯`} aria-pressed=${on} onClick=${() => H.setWater(on && ml / one - i < 2 ? i * one : (i + 1) * one, d)}><${Glass} p=${p} /></button>`; })}</div>
    <footer><p class="he-big"><b>${ml.toLocaleString('en-US')}</b>ml</p><span class="sp" /><${IconBtn} n="minus" label="少一杯" disabled=${!ml} onClick=${() => H.drink(-one, d)} /><${Btn} icon="plus" class="he-do" onClick=${() => H.drink(one, d)}>一杯</${Btn}></footer></${Card}>`;
}

// ── 睡眠：一條夜晚的時間，拖兩端就能改 ──
export function Night({ start, end, ghost, onDone }) {
  const r = useRef(), [v, setV] = useState({ start, end }), [hold, setHold] = useState(null), now = hold ? v : { start, end };
  useEffect(() => { setV({ start, end }); }, [start, end]);
  const a = mins(now.start), from = a >= 1200 || a <= 300 ? 1200 : Math.floor(((a + 1320) % 1440) / 120) * 120, span = 960, x = (t) => ((mins(t) - from + 1440) % 1440) / span, len = H.sleepSpan(now.start, now.end), L = Math.min(1, x(now.start)), R = Math.min(1, L + len / span);
  const at = (e) => { const b = r.current.getBoundingClientRect(); return minsToTime((from + Math.round((Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * span) / 5) * 5) % 1440); };
  const put = (k, t) => { const n = { ...v, [k]: t }, l = H.sleepSpan(n.start, n.end); if (l >= 10 && l <= span) setV(n); return n; };
  const grip = (k, name) => html`<button type="button" class="he-grip" role="slider" aria-label=${name} aria-valuetext=${now[k]} aria-valuenow=${mins(now[k])} aria-valuemin="0" aria-valuemax="1439" style=${{ left: (k === 'start' ? L : R) * 100 + '%' }}
    onPointerDown=${(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setV({ start, end }); setHold(k); }} onPointerMove=${(e) => { if (hold === k) put(k, at(e)); }} onPointerUp=${() => { if (hold) { setHold(null); onDone(v); } }} onPointerCancel=${() => { setHold(null); setV({ start, end }); }}
    onKeyDown=${(e) => { const s = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!s) return; e.preventDefault(); onDone({ ...now, [k]: minsToTime((mins(now[k]) + s * (e.shiftKey ? 30 : 5) + 1440) % 1440) }); }} />`;
  return html`<div class=${cx('he-night', ghost && 'is-ghost', hold && 'is-hold')}><div class="he-n-t"><b style=${{ left: L * 100 + '%' }}>${now.start}</b><b style=${{ left: R * 100 + '%' }}>${now.end}</b></div><div class="he-n-b" ref=${r}><i style=${{ left: L * 100 + '%', width: (R - L) * 100 + '%' }} />${grip('start', '幾點睡')}${grip('end', '幾點起')}</div><div class="he-n-x" aria-hidden="true">${[0, 4, 8, 12, 16].map((h) => html`<span key=${h} style=${{ left: (h / 16) * 100 + '%' }}>${(from / 60 + h) % 24}</span>`)}</div></div>`;
}
export function Sleep({ d }) {
  const o = H.one('sleep', d), u = H.usualSleep(), [draft, setDraft] = useState(null), g = o?.start ? o : draft || u, long = o ? o.value : H.sleepSpan(g.start, g.end); useEffect(() => { setDraft(null); }, [d]);
  const more = (at) => menu(at, [{ label: '只記睡了多久', icon: 'timer', run: async () => { const { prompt } = await import('../../core/ui.mjs'), t = await prompt({ title: '睡了多久', placeholder: '例如 7.5', value: o ? String(+(o.value / 60).toFixed(1)) : '', ok: '記下來', validate: (x) => (+x > 0 && +x <= 20 ? '' : '填幾個小時就好，例如 7.5') }); if (t) H.setSleep(d, { value: Math.round(+t * 60) }); } }, o && { label: '拿掉這天的睡眠', icon: 'trash', danger: true, run: () => { store.remove([o.id], { label: '拿掉睡眠紀錄' }); toast('拿掉了', { undo: true }); } }], { title: '睡眠' });
  return html`<${Card} id="sleep" note=${o ? '' : d === today() ? '昨晚還沒記' : '這天沒記'} action=${html`<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => more(e.currentTarget)} />`}>
    ${o && !o.start ? html`<p class="he-only">只記了時間長度</p>` : html`<${Night} start=${g.start} end=${g.end} ghost=${!o} onDone=${(v) => (o ? H.setSleep(d, v) : setDraft(v))} />`}
    <footer><p class=${cx('he-big', !o && 'is-off')}>${long >= 60 && html`<b>${Math.floor(long / 60)}</b>小時`}${(long % 60 > 0 || long < 60) && html`<b>${Math.round(long % 60)}</b>分`}</p><span class="sp" />${o ? html`<div class="he-q" role="radiogroup" aria-label="睡得怎麼樣">${H.QUALITY.map((q) => html`<button type="button" key=${q.v} role="radio" aria-checked=${o.q === q.v} class=${o.q === q.v ? 'is-on' : ''} onClick=${() => H.rateSleep(d, o.q === q.v ? null : q.v)}>${q.name}</button>`)}</div>` : html`<${Btn} class="he-do" onClick=${() => H.setSleep(d, g)}>記下來</${Btn}>`}</footer></${Card}>`;
}

// ── 心情：今天是什麼天氣 ──
const fresh = (o, d) => o && (d !== today() || mins(hm()) - mins(o.time || '00:00') < 60);
export function feel(d, v) { const o = H.lastMood(d); if (fresh(o, d)) { if (o.value === v) return o; return store.update(o.id, { value: v }, { label: '改心情' }); } return H.record('mood', { date: d, time: d === today() ? hm() : null, value: v }); }
export function MoodRow({ d = today(), size = 28 }) {
  const o = H.lastMood(d), cur = fresh(o, d) ? o : null;
  return html`<div class="he-moods" role="radiogroup" aria-label="心情">${H.MOODS.map((m) => html`<button type="button" key=${m.v} role="radio" aria-checked=${cur?.value === m.v} class=${cx('t-' + m.tint, cur?.value === m.v && 'is-on')} onClick=${() => feel(d, m.v)}><${Icon} n=${m.icon} size=${size} /><span>${m.say}</span></button>`)}</div>`;
}
export function MoodNote({ o }) {
  const [v, set] = useState(o.note || ''); useEffect(() => { set(o.note || ''); }, [o.id]);
  return html`<input class="he-note" value=${v} onInput=${(e) => { set(e.target.value); store.update(o.id, { note: e.target.value }, { label: '寫下感受', merge: 'moodnote' + o.id }); }} placeholder="記錄現在的感受" aria-label="記錄現在的感受" maxlength="300" enterkeyhint="done" onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) e.currentTarget.blur(); }} />`;
}
export function Mood({ d }) {
  const l = H.on('mood', d), o = l[l.length - 1], cur = fresh(o, d) ? o : null, past = cur ? l.slice(0, -1) : l;
  return html`<${Card} id="mood"><${MoodRow} d=${d} />${cur && html`<${MoodNote} o=${cur} />`}${past.length > 0 && html`<ul class="he-log">${past.map((x) => { const m = H.moodOf(x.value); return html`<li key=${x.id}><time>${x.time || ''}</time><${Icon} n=${m.icon} /><span>${x.note || m.say}</span><${IconBtn} n="x" size="s" label="拿掉這一筆" onClick=${() => { store.remove([x.id], { label: '拿掉一筆心情' }); toast('拿掉了', { undo: true }); }} /></li>`; })}</ul>`}</${Card}>`;
}

// ── 用藥 ──
export function Dose({ x, d, bare }) {
  const { med: m, time, done } = x, late = !done && d === today() && time < hm(), set = (v) => H.take(m.id, d, time, v), opt = (at) => menu(at, [done !== 'skip' && { label: '這次不吃', icon: 'x', run: () => { set('skip'); toast('記成這次不吃', { undo: true }); } }, done && { label: '改成還沒吃', icon: 'undo-2', run: () => set(null) }, { label: '改設定', icon: 'sliders-horizontal', run: async () => (await import('./forms.mjs')).openMed(m.id) }], { title: m.title }), press = usePress(opt);
  return html`<div class=${cx('he-dose', done && 'is-done')} ...${press}><time class=${late ? 'is-late' : ''}>${time}</time><span><b>${m.title || '沒寫名稱'}</b><small>${done === 'skip' ? '這次不吃' : done ? `${done} 吃了` : [m.dose, late && '還沒確認'].filter(Boolean).join('・')}</small></span>${!bare && html`<${IconBtn} n="dots-three" size="s" label=${`「${m.title}」的更多`} onClick=${(e) => opt(e.currentTarget)} />`}<${Check} on=${!!done && done !== 'skip'} label=${`${time} 吃了「${m.title}」`} onChange=${(v) => set(v ? undefined : null)} /></div>`;
}
export function Meds({ d }) {
  const l = H.dosesOn(d), all = H.meds(), wait = l.filter((x) => !x.done).length, open = async (id) => (await import('./forms.mjs')).openMed(id);
  return html`<${Card} id="med" note=${wait ? `${wait} 次待確認` : l.length ? '都確認了' : ''} action=${all.length > 0 && html`<${IconBtn} n="plus" size="s" label="加用藥" onClick=${() => open()} />`}>
    ${l.length > 0 && html`<div class="he-doses">${l.map((x) => html`<${Dose} key=${x.med.id + x.time} x=${x} d=${d} />`)}</div>`}
    ${!l.length && html`<p class="he-quiet">${all.length ? '這天不用吃藥。' : '固定要吃的藥、保健品，時間到會提醒你。'}</p>`}${!all.length && html`<div><${Btn} icon="plus" onClick=${() => open()}>加用藥</${Btn}></div>`}
    ${all.some((m) => !l.some((x) => x.med.id === m.id)) && html`<div class="he-rest">${all.filter((m) => !l.some((x) => x.med.id === m.id)).map((m) => html`<${Chip} key=${m.id} onClick=${() => open(m.id)}>${m.title}${m.paused ? '（停用）' : ''}</${Chip}>`)}</div>`}</${Card}>`;
}

// ── 身體的數字 ──
const NUM = { inputmode: 'decimal', autocomplete: 'off', maxlength: 7 };
export function Metric({ type, d, close, again }) {
  const x = H.ITEM[type], last = H.on(type, d).at(-1) || H.lastOf(type), day = x.how === 'day' && H.one(type, d), [v, set] = useState(String(type === 'move' ? (last?.value ?? x.first) : day ? day.value : last?.value ?? x.first)), [low, setLow] = useState(String(last?.low ?? 80)), [beat, setBeat] = useState(''), [what, setWhat] = useState(type === 'move' ? last?.what || '' : ''), [time, setTime] = useState(d === today() ? hm() : null), r = useRef();
  useEffect(() => { const t = setTimeout(() => { r.current?.focus({ preventScroll: true }); r.current?.select(); }, 90); return () => clearTimeout(t); }, [type]);
  const n = parseFloat(v), bad = !(n >= x.min && n <= x.max) || (type === 'bp' && !(+low >= 30 && +low < n)), bump = (s) => set(String(+Math.min(x.max, Math.max(x.min, (n || 0) + s * x.step)).toFixed(x.digits || 0)));
  const save = () => { if (bad) return; H.record(type, { date: d, value: x.digits ? +n.toFixed(x.digits) : Math.round(n), ...(x.how !== 'day' && { time }), ...(type === 'bp' && { low: Math.round(+low), ...(+beat && { beat: Math.round(+beat) }) }), ...(type === 'move' && what.trim() && { what: what.trim() }) }); toast(`記下${x.name}`, { undo: true, icon: 'check-circle' }); again ? again() : close?.(); };
  const F = (label, val, on, ref) => html`<label class="he-num"><span>${label}</span><input ref=${ref} ...${NUM} value=${val} onInput=${(e) => on(e.target.value.replace(/[^\d.]/g, ''))} /></label>`;
  return html`<form class="he-metric" onSubmit=${(e) => { e.preventDefault(); save(); }}>${type === 'bp' ? html`<div class="he-nums">${F('收縮', v, set, r)}${F('舒張', low, setLow)}${F('心跳', beat, setBeat)}</div>` : html`<div class="he-one"><${IconBtn} n="minus" label="少一點" onClick=${() => bump(-1)} /><label><input ref=${r} ...${NUM} value=${v} aria-label=${x.name} onInput=${(e) => set(e.target.value.replace(/[^\d.]/g, ''))} style=${{ width: Math.max(2, v.length) + 'ch' }} /><small>${x.unit}</small></label><${IconBtn} n="plus" label="多一點" onClick=${() => bump(1)} /></div>`}
    ${type === 'move' && html`<div class="cz-chips">${['走路', '跑步', '重訓', '瑜珈', '騎車', '游泳'].map((w) => html`<${Chip} key=${w} on=${what === w} onClick=${() => setWhat(what === w ? '' : w)}>${w}</${Chip}>`)}</div><${Input} value=${what} onInput=${setWhat} placeholder="做了什麼（可以不寫）" aria-label="做了什麼" />`}
    <footer>${x.how !== 'day' && html`<${TimeField} size="s" value=${time} onChange=${setTime} placeholder="不記時間" />`}<span class="sp" /><${Btn} type="submit" kind="primary" size="s" disabled=${bad}>記下來</${Btn}></footer></form>`;
}
const openMetric = (at, type, d) => popover(at, ({ close }) => html`<div class="cz-pick he-pop"><header><b>${H.ITEM[type].name}</b><span class="cz-side">${fmtRelDay(d)}</span></header><${Metric} type=${type} d=${d} close=${close} /></div>`, { width: 300 });
export function Body({ d, list }) {
  return html`<${Card} id="body" title="身體" class="is-wide"><div class="he-rows">${list.map((type) => {
    const x = H.ITEM[type], here = H.on(type, d), o = here.length ? (x.sum ? { ...here[here.length - 1], value: H.dayValue(type, d) } : here[here.length - 1]) : null, last = o || (x.sum || type === 'steps' ? null : H.history(type).filter((y) => y.date <= d).pop()), trend = H.range(type, addDays(d, x.sum || type === 'steps' ? -6 : -29), d).map((y) => y.value).filter((v) => v != null);
    return html`<div class=${cx('he-row', 't-' + x.tint, !o && 'is-off')} key=${type}><button type="button" class="he-r-m" onClick=${(e) => openMetric(e.currentTarget, type, d)} aria-label=${`記${x.name}`}><${Icon} n=${x.icon} /><span class="he-r-n">${x.name}<small>${o ? [o.time, o.what].filter(Boolean).join(' ') : last ? fmtRelDay(last.date) : '還沒記過'}</small></span>${trend.length > 1 && html`<${Sparkline} values=${trend} width=${64} height=${24} label=${`${x.name}最近的變化`} />`}<b>${last ? H.show(type, last) : '—'}${last && html`<small>${H.unitOf(type)}</small>`}</b></button><${IconBtn} n=${o ? 'dots-three' : 'plus'} size="s" label=${o ? `${x.name}的更多` : `記${x.name}`} onClick=${(e) => { const at = e.currentTarget; if (!o) return openMetric(at, type, d); menu(at, [{ label: '再記一次', icon: 'plus', run: () => openMetric(at, type, d) }, '-', ...here.map((y) => ({ label: `拿掉 ${[y.time, H.show(type, y)].filter(Boolean).join('　')}`, icon: 'x', run: () => { store.remove([y.id], { label: `拿掉一筆${x.name}` }); toast('拿掉了', { undo: true }); } }))], { title: x.name }); }} /></div>`;
  })}</div></${Card}>`;
}

// ── 不舒服 ──
export function Ache({ d }) {
  const l = H.on('ache', d), [own, setOwn] = useState(''), tap = (w) => { const o = l.find((x) => x.what === w); if (!o) H.record('ache', { date: d, time: d === today() ? hm() : null, what: w, value: 1 }); else if (o.value < 3) store.update(o.id, { value: o.value + 1 }, { label: '改不舒服的程度' }); else store.remove([o.id], { label: `拿掉「${w}」` }); };
  return html`<${Card} id="ache" note=${l.length ? '' : '沒有就不用記'}><div class="cz-chips">${[...new Set([...H.ACHES, ...l.map((x) => x.what)])].map((w) => { const o = l.find((x) => x.what === w); return html`<button type="button" key=${w} class=${cx('cz-chip he-ac', o && 'is-on lv-' + o.value)} aria-pressed=${!!o} onClick=${() => tap(w)}>${w}${o && html`<small>${H.LEVEL[o.value]}</small>`}</button>`; })}<form onSubmit=${(e) => { e.preventDefault(); if (own.trim()) { tap(own.trim()); setOwn(''); } }}><input class="he-own" value=${own} onInput=${(e) => setOwn(e.target.value)} placeholder="其他" aria-label="其他不舒服" maxlength="12" enterkeyhint="done" /></form></div></${Card}>`;
}

// ── 經期：這一輪走到第幾天 ──
export function Cycle({ d }) {
  const c = H.cycleNow(d), say = (x) => { const t = toDate(x); return `${t.getMonth() + 1}月${t.getDate()}日`; }, start = async (at) => { const { pickDate } = await import('../../core/ui.mjs'), v = await pickDate(at, d, { clear: false, max: today() }); if (v) { H.startCycle(v); toast('記下來了', { undo: true }); } }, more = (at) => menu(at, [{ label: '從哪天開始', icon: 'calendar', run: () => start(at) }, c && { label: '這一輪記錯了，拿掉', icon: 'trash', danger: true, run: () => { store.remove([c.cur.id], { label: '拿掉一次經期' }); toast('拿掉了', { undo: true }); } }], { title: '經期' });
  const n = c && Math.min(60, Math.max(c.len || 0, c.day, 28)), off = c?.next && diffDays(d, c.next);
  return html`<${Card} id="cycle" note=${c?.len ? `平均 ${c.len} 天一次` : ''} action=${html`<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => more(e.currentTarget)} />`}>
    ${c ? html`<div class="he-cyc" aria-hidden="true">${Array.from({ length: n }, (_, i) => { const day = addDays(c.cur.start, i), end = H.cycleEnd(c.cur); return html`<i key=${i} class=${cx((end ? day <= end : day <= d) && 'is-on', i + 1 === c.day && 'is-now', c.next && diffDays(day, c.next) <= c.spread && 'is-next')} />`; })}</div>
      <footer><p class="he-big">第<b>${c.day}</b>天</p><span class="cz-side">${off == null ? '記滿兩次就能推算下一次' : off > 0 ? `下一次大約 ${say(c.next)}` : off === 0 ? '預估就是這天' : `比預估晚 ${-off} 天`}</span><span class="sp" />${c.bleeding ? html`<${Btn} size="s" class="he-do" onClick=${() => { H.endCycle(d); toast('記下結束了', { undo: true }); }}>結束了</${Btn}>` : c.day > 14 && html`<${Btn} size="s" class="he-do" onClick=${() => { H.startCycle(d); toast('記下開始了', { undo: true }); }}>開始了</${Btn}>`}</footer>` : html`<p class="he-quiet">記下開始的那一天，之後會幫你數天數。</p><div class="he-acts"><${Btn} onClick=${() => { H.startCycle(d); toast('記下來了', { undo: true }); }}>${d === today() ? '今天開始' : '這天開始'}</${Btn}><${Btn} kind="plain" onClick=${(e) => start(e.currentTarget)}>選別天</${Btn}></div>`}
    ${c?.len && html`<p class="he-fine">依你的紀錄推算，不能用來避孕或判斷健康狀況。</p>`}</${Card}>`;
}
export const BLOCK = { water: Water, sleep: Sleep, mood: Mood, med: Meds, ache: Ache, cycle: Cycle };

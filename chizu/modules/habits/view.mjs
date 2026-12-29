// 習慣島的頁面。清單：每株植物下面就是今天要按的那一下。點進去看月曆，漏記的可以補。其他頁面用到才載。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addMonths, monthGrid, startOfMonth, toDate, fmtDate, fmtShort, WEEK } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Empty, EditText, Progress, Stepper, Seg, Skeleton, cx, menu, popover, toast, usePress, useAsync as load } from '../../core/ui.mjs';
import { alive, isDue, wants, doneOn, valOn, goalOf, howOf, restOn, typeOf, whenOf, amountOf, streakOf, rateOf, stageOf, plantOf, planOf, firstDay, addOn, setOn, setRest, move, nextOf } from './data.mjs';
import { ISLE, ISLES, isleOf } from './world.mjs';
import { LINKS } from './link-options.mjs';
import { Frame, Box, Hit, Dot, lineOf, extraActs, followers } from './ui.mjs';
import { PlantPic } from './scene.mjs';
import { Home } from './home.mjs';
import { create, openEdit } from './edit.mjs';

const PAGES = { trail: () => import('./trail.mjs').then((m) => m.Trail), album: () => import('./album.mjs').then((m) => m.Album), shop: () => import('./shop.mjs').then((m) => m.Shop), me: () => import('./me.mjs').then((m) => m.Me), folk: () => import('./me.mjs').then((m) => m.Folk), links: () => import('./me.mjs').then((m) => m.Links), visit: () => import('./visit.mjs').then((m) => m.Visit) };
function Lazy({ at, ...p }) { const [V, error] = load(PAGES[at], [at]); return V ? html`<${V} ...${p} />` : html`<${Frame} title="">${error ? html`<${Empty} small icon="wifi-off" title="這頁還沒載好" text="連上網路再打開一次。" />` : html`<${Skeleton} />`}</${Frame}>`; }
export default function Habits({ path, query }) {
  const [at, id] = path; if (!at) return html`<${Home} query=${query} />`; if (at === 'list') return html`<${Shore} query=${query} />`; if (PAGES[at]) return html`<${Lazy} key=${at} at=${at} id=${id} query=${query} />`;
  return html`<${One} key=${at} id=${at} />`;
}

const setPaused = (h, on) => { store.update(h.id, { paused: on }, { label: on ? '先停一下' : '繼續養成' }); toast(on ? `「${titleOf(h)}」先停著，紀錄都留著` : `「${titleOf(h)}」繼續`, { undo: true }); };
function habitMenu(h, { go, here } = {}) {
  const T = today(), rest = !!h.rest?.[T];
  return [...(h.paused ? [] : extraActs(h)), { label: '改設定', icon: 'sliders-horizontal', run: () => openEdit(h.id) }, !h.paused && !doneOn(h, T) && { label: rest ? '今天還是要做' : '今天休息', icon: 'moon', hint: rest ? undefined : '不會算中斷', run: () => { setRest(h.id, T, !rest); toast(rest ? '今天要做' : '今天休息，不算中斷', { undo: true }); } }, { label: h.paused ? '繼續養成' : '先停一下', icon: h.paused ? 'play' : 'pause', run: () => setPaused(h, !h.paused) }, { label: '一起養', icon: 'users', run: () => import('./together.mjs').then((m) => m.openTogether(h.id)) },
    !here && { label: '往前移', icon: 'arrow-up', run: () => move(h.id, -1) }, !here && { label: '往後移', icon: 'arrow-down', run: () => move(h.id, 1) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { if (here) go('#/habits/list', { replace: true }); store.remove([h.id], { label: `刪掉「${titleOf(h)}」` }); toast(`「${titleOf(h)}」移到垃圾桶`, { undo: true, icon: 'trash' }); } }].filter(Boolean);
}
const Plant = ({ h, size = 64, scale }) => { const s = stageOf(h); return html`<${PlantPic} kind=${plantOf(h)} stage=${s.i} color=${h.color} size=${size} scale=${scale} pot=${true} />`; };

function Tile({ h, go }) {
  const T = today(), at = (a) => menu(a, habitMenu(h, { go }), { title: titleOf(h) }), press = usePress(at, (e) => { if (!e.target.closest('.hi-hit,.cz-ib')) go('#/habits/' + h.id); }), off = !isDue(h) && !doneOn(h, T);
  return html`<article class=${cx('hi-tile', off && 'is-off', doneOn(h, T) && 'is-done')} tabindex="0" aria-label=${titleOf(h)} style=${{ '--c': h.color || 'var(--matcha)' }} ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') go('#/habits/' + h.id); }}>
    <div class="hi-bed"><${Plant} h=${h} /><span>${ISLE[isleOf(h)].name}</span></div>
    <header><${Icon} n=${iconOf(h)} /><h3>${titleOf(h)}</h3><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => at(e.currentTarget)} /></header><p>${off && !h.paused && typeOf(h) === 'every' ? `${fmtShort(nextOf(h))} 再做` : lineOf(h)}</p>
    ${h.paused ? html`<${Btn} size="s" onClick=${(e) => { e.stopPropagation(); setPaused(h, false); }}>繼續養成</${Btn}>` : html`<${Hit} h=${h} go=${go} />`}</article>`;
}

function Shore({ query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', every = alive(), T = today(), [isle, setIsle] = useState('all'), all = isle === 'all' ? every : every.filter((h) => isleOf(h) === isle), run = all.filter((h) => !h.paused), ended = run.filter((h) => planOf(h)?.over), live = run.filter((h) => !ended.includes(h)), on = live.filter((h) => isDue(h) || doneOn(h, T)), off = live.filter((h) => !on.includes(h)), stop = all.filter((h) => h.paused), ok = on.filter((h) => doneOn(h, T)).length;
  useEffect(() => { if (query.new != null) { pane.go('#/habits/list', { replace: true }); create(query.new ? { title: query.new } : {}); } }, [query.new]); const have = ISLES.filter((x) => every.some((h) => isleOf(h) === x.id));
  const group = (name, l) => l.length > 0 && html`<section class="hi-sec" key=${name || 'on'}>${name && html`<h3>${name}</h3>`}<div class="hi-grid">${l.map((h) => html`<${Tile} key=${h.id} h=${h} go=${pane.go} />`)}</div></section>`;
  return html`<${Frame} top wide title="習慣" ids=${run.map((h) => h.id)} sub=${on.length > 0 && (ok === on.length ? '今天的都做到了' : `今天做了 ${ok}/${on.length}`)} more=${() => [{ label: '十種養成方式', icon: 'layers', run: () => import('./modes.mjs').then((m) => m.openModes()) }, { label: '芝芝管家', icon: 'sparkle', run: () => import('./coach.mjs').then((c) => c.openCoach()) }]} actions=${every.length > 0 && (narrow ? html`<${IconBtn} n="plus" label="新的習慣" onClick=${() => create()} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => create()}>新的習慣</${Btn}>`)}>
    ${have.length > 1 && html`<div class="hi-filter"><${Seg} size="s" label="哪座島" value=${isle} onChange=${setIsle} options=${[{ v: 'all', label: '全部' }, ...have.map((x) => ({ v: x.id, label: x.name }))]} /></div>`}
    ${!every.length ? html`<div class="hi-first"><${PlantPic} kind="daisy" stage=${2} color="#F3B2B2" scale=${4} /><h3>先養一個就好</h3><p>每個習慣是一株植物，做到的日子越多長得越高。漏掉一天不會枯掉。</p><${Btn} kind="primary" onClick=${() => create()}>養第一個習慣</${Btn}><${Btn} kind="plain" onClick=${() => import('./modes.mjs').then((m) => m.openModes())}>看看十種養成方式</${Btn}></div>` : html`${group('', on)}${group('今天不用做', off)}${group('走完的計畫', ended)}${group('先停著的', stop)}`}
  </${Frame}>`;
}

// ── 一個習慣 ──
function Day({ h, d, m }) {
  const T = today(), g = goalOf(h), n = valOn(h, d), ok = n >= g, future = d > T, rest = restOn(h, d), out = d.slice(0, 7) !== m.slice(0, 7), need = d >= firstDay(h) && wants(h, d);
  const more = (a) => { if (!future) popover(a, ({ close }) => html`<${DayPick} id=${h.id} d=${d} close=${close} />`, { width: 260 }); }, press = usePress(more, (e) => { if (future) return; if (g > 1) more(e.currentTarget || e.target.closest('button')); else setOn(h.id, d, ok ? 0 : 1); });
  return html`<button type="button" class=${cx('hi-d', ok && 'is-on', ok && h.small?.[d] && 'is-small', h.slips?.[d] && !ok && 'is-slip', !ok && n > 0 && 'is-part', d === T && 'is-today', out && 'is-out', rest && 'is-rest', !ok && !need && 'is-free')} disabled=${future} aria-pressed=${ok} aria-label=${`${fmtDate(d)}，${rest ? '休息' : ok ? '做到了' : n ? `${n}／${g}` : '沒有紀錄'}`} style=${{ '--p': Math.min(100, (n / g) * 100) + '%' }} ...${press}><i /><span>${rest ? html`<${Icon} n="moon" />` : +d.slice(8)}</span></button>`;
}
function DayPick({ id, d, close }) {
  const h = store.get(id), g = goalOf(h), n = valOn(h, d), rest = restOn(h, d);
  return html`<div class="cz-pick hi-dp"><header><b>${fmtDate(d)}</b></header>${g > 1 ? html`<div class="hi-form-r"><span>做了多少</span><${Stepper} value=${n} min=${0} max=${9999} unit=${h.unit} label="做了多少" onChange=${(v) => setOn(id, d, v)} /></div>` : html`<${Btn} icon=${n ? 'x' : 'check'} onClick=${() => { setOn(id, d, n ? 0 : 1); close(); }}>${n ? '這天沒做' : '這天有做'}</${Btn}>`}${n < g && html`<${Btn} kind="plain" icon="moon" onClick=${() => { setRest(id, d, !rest); close(); }}>${rest ? '不算休息' : '這天休息，不算中斷'}</${Btn}>`}</div>`;
}
function One({ id }) {
  const pane = usePane(), h = store.get(id), T = today(), [m, setM] = useState(startOfMonth(T)), first = settings.get('week.first', 1);
  if (!h || h.deletedAt || h.kind !== 'habit') return html`<${Frame} title="" back=${() => pane.go('#/habits/list')}><${Empty} icon="island" title="這個習慣已經不在了" text="可能刪掉了，到垃圾桶找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/habits/list', { replace: true })}>回到習慣島</${Btn}>`} /></${Frame}>`;
  const s = stageOf(h), st = streakOf(h), r = rateOf(h), g = goalOf(h), n = valOn(h, T), dt = toDate(m), p = planOf(h), a = h.after && store.get(h.after), next = followers(id), link = LINKS[h.link], cue = a && !a.deletedAt ? titleOf(a) : h.cue, meta = [ISLE[isleOf(h)].name, whenOf(h), amountOf(h) && `一天 ${amountOf(h)}`, h.reminders?.length && `${h.reminders.join('、')} 提醒`, cue && `接在「${cue}」後面`].filter(Boolean);
  return html`<${Frame} class="hi-one" ids=${[id]} place=${`習慣「${titleOf(h)}」`} back=${() => pane.back()} title=${html`<div><${EditText} tag="h1" value=${h.title} onSave=${(title) => title && store.update(id, { title }, { label: '習慣改名' })} /><button type="button" class="hi-meta" onClick=${() => openEdit(id)}>${meta.map((x, i) => html`<span key=${i}>${x}</span>`)}</button></div>`} actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, habitMenu(h, { go: pane.go, here: true }), { title: titleOf(h) })} />`}>
    ${p?.over && !h.planDone && html`<div class="hi-band is-fest"><${Icon} n="flag-triangle-right" /><p><b>${p.days} 天的計畫走完了</b><span>其中 ${p.n} 天做到。要繼續養，還是先收著？</span></p><${Btn} size="s" onClick=${() => { store.update(id, { plan: null }, { label: '繼續養成' }); toast('變成平常的習慣，繼續養', { undo: true }); }}>繼續養</${Btn}><${Btn} size="s" kind="plain" onClick=${() => setPaused(h, true)}>先收著</${Btn}></div>`}
    <div class="hi-two" style=${{ '--c': h.color || 'var(--matcha)' }}><section class="hi-side"><div class=${cx('hi-bed is-big', doneOn(h, T) && 'is-done')}><${Plant} h=${h} scale=${5} /></div>
      <div class="hi-grow"><p><b>${s.name}</b>${s.next && html`<span>再 ${s.left} 天${s.next.name}</span>`}</p>${s.next && html`<${Progress} value=${s.n - s.at} max=${s.next.at - s.at} label="離下一個階段" />`}</div>
      ${h.paused ? html`<${Btn} block onClick=${() => setPaused(h, false)}>繼續養成</${Btn}>` : html`<div class="hi-now"><${Hit} h=${h} big go=${pane.go} />${howOf(h) === 'count' && n > 0 && html`<${IconBtn} n="minus" label=${`少一${h.unit}`} onClick=${() => addOn(id, T, -1)} />`}</div>`}
      ${!h.paused && (h.tiny || h.quit) && !doneOn(h, T) && html`<div class="hi-soft">${extraActs(h).filter((x) => x.icon === 'feather' || h.quit).map((x) => html`<${Btn} size="s" kind="plain" icon=${x.icon} key=${x.label} onClick=${x.run}>${x.label}</${Btn}>`)}</div>`}
      ${p && !p.over && html`<div class="hi-grow"><p><b>${p.days} 天計畫</b><span>第 ${p.at} 天，做到 ${p.n} 天</span></p><${Progress} value=${p.at} max=${p.days} label="計畫進度" /></div>`}
      ${link && html`<button type="button" class="hi-from" onClick=${() => pane.go(link.go)}><${Icon} n=${link.icon} /><span>從「${link.app}」自動記錄</span><${Icon} n="caret-right" /></button>`}
      ${next.length > 0 && html`<div class="hi-chain"><small>做完接著</small>${next.map((x) => html`<div key=${x.id}><button type="button" onClick=${() => pane.go('#/habits/' + x.id)}><${Icon} n=${iconOf(x)} />${titleOf(x)}</button><${Dot} h=${x} go=${pane.go} /></div>`)}</div>`}
      ${h.mates?.length > 0 && html`<${Mates} h=${h} />`}</section>
      <section class="hi-main"><dl class="hi-nums"><div><dt>${h.quit ? '守住' : '現在連續'}</dt><dd><b>${st.n}</b>${st.unit}</dd></div><div><dt>最近 30 天</dt><dd><b>${r.pct}</b>%</dd></div><div><dt>一共做到</dt><dd><b>${s.n}</b>天</dd></div></dl>
        <div class="hi-cal"><header><h3>${dt.getFullYear() !== toDate(T).getFullYear() ? dt.getFullYear() + ' 年 ' : ''}${dt.getMonth() + 1} 月</h3><${IconBtn} n="caret-left" size="s" label="上個月" onClick=${() => setM(addMonths(m, -1))} /><${IconBtn} n="caret-right" size="s" label="下個月" disabled=${m >= startOfMonth(T)} onClick=${() => setM(addMonths(m, 1))} /></header>
          <div class="hi-wk" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div><div class="hi-days">${monthGrid(m, first).map((d) => html`<${Day} key=${d} h=${h} d=${d} m=${m} />`)}</div><p>點日期可以補記，長按可以標成休息。</p></div></section></div>
  </${Frame}>`;
}
function Mates({ h }) { return html`<${Box} title="一起養" action=${html`<${Btn} size="s" kind="plain" onClick=${() => import('./together.mjs').then((m) => m.openTogether(h.id))}>交換進度</${Btn}>`}><ul class="hi-mates">${h.mates.map((x) => html`<li key=${x.name}><b>${x.name}</b><span>${(x.days || []).length} 天</span></li>`)}</ul></${Box}>`; }

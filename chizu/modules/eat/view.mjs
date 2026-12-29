// 吃什麼：上面幫忙選，下面是自己的清單和最近吃的。?new 直接加　?at=id 打開那一個
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtRelDay, diffDays } from '../../core/time.mjs';
import { Page, Seg, Btn, IconBtn, Icon, Chip, Select, Empty, Input, Field, TagField, Area, Art, sheet, menu, toast, usePress, reduced, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as D from './data.mjs';

const ago = (d) => { const l = D.lastOf(d), n = l && diffDays(l, today()); return !l ? '還沒吃過' : n <= 0 ? '今天吃過' : n === 1 ? '昨天吃過' : `${n} 天前吃過`; };
const facts = (d) => [D.wayName(d.way), d.price != null && `$${d.price}`, d.meals?.length && d.meals.length < 5 && d.meals.join('、')].filter(Boolean).join('・');
/** 吃了：記一次；有價格就順手問要不要記帳 */
export function done(d, meal) { D.eat(d.id, { meal }); toast(`${meal}吃${d.title}`, { undo: true, icon: 'utensils', ...(isOn('ledger') && { action: { label: '記一筆帳', run: async () => (await import('../ledger/form.mjs')).openEntry({ title: d.title, amount: d.price || undefined, category: 'food' }) } }) }); }

export default function Eat({ query }) {
  const pane = usePane(), l = D.all(), [f0, meal, setMeal] = [D.filterNow(), ...useState(D.mealNow)], f = { ...f0, meal }; usePlace({ title: '吃什麼', ids: [], text: share => l.filter(share).slice(0, 80).map((d) => `- ${d.title}（${[facts(d), ago(d)].filter(Boolean).join('，')}）`).join('\n') });
  useEffect(() => { if (query.at && store.has(query.at)) { edit(query.at); pane.go('#/eat', { replace: true }); } }, [query.at]);
  const more = () => [{ label: '從常見的挑', icon: 'list-checks', run: openIdeas }, l.length > 2 && { label: '兩個選一個', icon: 'swords', run: () => openDuel(f) }].filter(Boolean);
  if (!l.length) return html`<${Page} class="et" title="吃什麼"><${Empty} icon="utensils" title="先放幾個想吃的" text="放好之後，猶豫的時候幫你選一個。" action=${html`<${Btn} kind="primary" onClick=${openIdeas}>從常見的挑</${Btn}>`} /><${Add} /></${Page}>`;
  return html`<${Page} class="et" title="吃什麼" more=${more}><${Pick} f=${f} setMeal=${setMeal} />
    <section class="et-l"><header><h2>想吃的</h2><small>${l.length}</small></header><${Add} /><div role="list">${l.map((d) => html`<${Row} key=${d.id} d=${d} meal=${meal} />`)}</div></section><${Lately} /></${Page}>`;
}

// ── 幫忙選 ──
function Pick({ f, setMeal }) {
  const small = usePane().width < 640, [now, setNow] = useState(null), [spin, setSpin] = useState(''), seen = useRef([]), timer = useRef(0), still = reduced.value || settings.get('theme.motion') === 'off', { list, loose } = D.pool(f), key = [f.meal, f.way, f.max, f.days].join(); useEffect(() => { setNow(null); seen.current = []; }, [key]); useEffect(() => () => clearTimeout(timer.current), []);
  const go = () => {
    const { dish } = D.choose(f, { not: seen.current }); if (!dish) return; if (seen.current.length >= list.length - 1) seen.current = []; seen.current.push(dish.id); clearTimeout(timer.current); if (still || list.length < 2) { setNow(dish.id); return; }
    let i = 0; setNow(null); const step = () => { if (i++ > 9) { setSpin(''); setNow(dish.id); return; } setSpin(list[(i * 3 + seen.current.length) % list.length].title); timer.current = setTimeout(step, 45 + i * 9); }; step();
  };
  const d = now && store.get(now), ok = d && !d.deletedAt;
  return html`<section class="et-p"><div class="et-who"><${Art} scene=${ok ? 'done' : undefined} icon="utensils" size=${small ? 78 : 104} /></div><div class="et-say" aria-live="polite">${spin ? html`<strong class="is-spin" aria-hidden="true">${spin}</strong>` : ok ? html`<strong>${d.title}</strong><p>${[facts(d), ago(d)].filter(Boolean).join('・')}</p>` : html`<strong>${f.meal}吃什麼？</strong><p>${!list.length ? '沒有符合的，換個條件試試' : loose === 'days' ? `最近都吃過了，從全部 ${list.length} 個裡選` : loose === 'meal' ? `沒有標${f.meal}的，從 ${list.length} 個裡選` : `從 ${list.length} 個裡選一個`}</p>`}</div>
    <div class="et-go">${ok && !spin ? html`<${Btn} icon="shuffle" onClick=${go}>換一個</${Btn}><${Btn} kind="primary" icon="check" onClick=${() => { done(d, f.meal); setNow(null); seen.current = []; }}>就吃這個</${Btn}>` : html`<${Btn} kind="primary" icon="shuffle" disabled=${!list.length || !!spin} onClick=${go}>幫我選</${Btn}>`}</div>
    <div class="et-f"><div class="cz-chips" role="group" aria-label="哪一餐">${D.MEALS.map((m) => html`<${Chip} key=${m} on=${f.meal === m} onClick=${() => setMeal(m)}>${m}</${Chip}>`)}</div><div class="et-f2"><${Select} size="s" label="怎麼吃" value=${f.way} options=${[{ v: '', label: '怎麼吃都可以' }, ...D.WAYS.map(([v, label, icon]) => ({ v, label, icon }))]} onChange=${(way) => D.setFilter({ way })} /><${Select} size="s" label="預算" value=${f.max} options=${[{ v: 0, label: '不限預算' }, ...[100, 150, 200, 300, 500, 1000].map((v) => ({ v, label: `$${v} 以內` }))]} onChange=${(max) => D.setFilter({ max })} /><${Select} size="s" label="不要重複" value=${f.days} options=${[{ v: 0, label: '可以重複' }, ...[2, 3, 5, 7].map((v) => ({ v, label: `${v} 天內不重複` }))]} onChange=${(days) => D.setFilter({ days })} /></div></div></section>`;
}

// ── 清單 ──
function Add() { const [t, set] = useState(''), go = () => { if (!t.trim()) return; const n = D.add(t.split(/[、,，\n]/)).length; if (n) set(''); else toast('清單裡已經有了'); }; return html`<form class="et-add" onSubmit=${(e) => { e.preventDefault(); go(); }}><${Input} icon="plus" value=${t} onInput=${set} placeholder="牛肉麵 120 午餐" aria-label="加一個想吃的" end=${t.trim() && html`<${Btn} size="s" kind="primary" type="submit">加入</${Btn}>`} /></form>`; }
const rowMenu = (d, meal) => [{ label: `${meal}吃這個`, icon: 'check', run: () => done(d, meal) }, { label: '修改', icon: 'pencil', run: () => edit(d.id) }, { label: d.off ? '可以選了' : '先不要選它', icon: d.off ? 'eye' : 'eye-off', run: () => store.update(d.id, { off: !d.off }, { label: '改清單' }) }, '-', { label: '丟掉', icon: 'trash', danger: true, run: () => { store.remove([d.id], { label: `丟掉「${d.title}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } }];
function Row({ d, meal }) { const press = usePress((at) => menu(at, rowMenu(d, meal), { title: d.title }), () => edit(d.id)); return html`<div role="listitem" class=${cx('et-r', d.off && 'is-off')}><button type="button" ...${press}><b>${d.title}</b><small>${[facts(d), d.off ? '先不選' : ago(d)].filter(Boolean).join('・')}</small></button><${IconBtn} n="check" label=${`${meal}吃${d.title}`} onClick=${() => done(d, meal)} /><${IconBtn} n="ellipsis" label=${`「${d.title}」的更多`} onClick=${(e) => menu(e.currentTarget, rowMenu(d, meal), { title: d.title })} /></div>`; }
const edit = (id) => sheet(({ close }) => html`<${Edit} id=${id} close=${close} />`, { title: '想吃的', size: 's' });
function Edit({ id, close }) {
  const d = store.get(id); if (!d || d.deletedAt) return null; const up = (p, m) => store.update(id, p, { label: '改想吃的', merge: m && m + id }), flip = (m) => up({ meals: d.meals.includes(m) ? d.meals.filter((x) => x !== m) : [...d.meals, m] });
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${d.title} onInput=${(title) => up({ title }, 't')} /></${Field}><${Field} label="哪一餐" hint="都不選就是都可以"><div class="cz-chips">${D.MEALS.map((m) => html`<${Chip} key=${m} on=${d.meals.includes(m)} onClick=${() => flip(m)}>${m}</${Chip}>`)}</div></${Field}>
    <${Field} label="怎麼吃"><${Seg} block label="怎麼吃" value=${d.way || ''} options=${[{ v: '', label: '都可以' }, ...D.WAYS.map(([v, label]) => ({ v, label }))]} onChange=${(v) => up({ way: v || null })} /></${Field}><${Field} label="大概多少錢"><${Input} type="number" inputmode="numeric" min="0" value=${d.price ?? ''} onInput=${(v) => up({ price: v === '' || !(+v >= 0) ? null : +v }, 'p')} placeholder="可以不寫" /></${Field}>
    <${Field} label="喜歡的程度"><div class="et-st" role="radiogroup" aria-label="喜歡的程度">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" role="radio" key=${n} aria-checked=${d.rate === n} aria-label=${`${n} 顆星`} class=${cx(d.rate >= n && 'is-on')} onClick=${() => up({ rate: d.rate === n ? null : n })}><${Icon} n="star" /></button>`)}</div></${Field}><${Field} label="標籤"><${TagField} value=${d.tags || []} onChange=${(tags) => up({ tags })} /></${Field}><${Field} label="備註"><${Area} value=${d.note || ''} onInput=${(note) => up({ note }, 'n')} placeholder="店名、要加什麼、公休日" /></${Field}>
    ${d.eaten?.length > 0 && html`<${Field} label="吃過"><div class="cz-chips">${d.eaten.map((e, i) => [e, i]).slice(-6).reverse().map(([e, i]) => html`<${Chip} key=${i} onRemove=${() => D.uneat(id, i)}>${fmtRelDay(e.date)} ${e.meal}</${Chip}>`)}</div></${Field}>`}<footer class="et-ft"><span class="sp" /><${Btn} kind="primary" onClick=${() => close()}>好了</${Btn}></footer></div>`;
}
function Lately() { const l = D.lately(); return l.length ? html`<section class="et-l"><header><h2>最近吃的</h2></header><div class="et-days">${l.map((x) => html`<div key=${x.date}><small>${fmtRelDay(x.date)}</small><p>${x.items.map((i) => `${i.meal} ${i.d.title}`).join('、')}</p></div>`)}</div></section>` : null; }

// ── 從常見的挑 ──
export const openIdeas = () => sheet(({ close }) => html`<${Ideas} close=${close} />`, { title: '從常見的挑', size: 'm' });
function Ideas({ close }) {
  const [on, set] = useState([]), have = new Set(D.all().map((d) => d.title)), flip = (t) => set((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]));
  return html`<div class="et-i">${D.IDEAS.map(([g, l]) => html`<section key=${g}><h3>${g}</h3><div class="cz-chips">${l.map((t) => html`<${Chip} key=${t} on=${on.includes(t)} class=${have.has(t) && 'is-have'} onClick=${() => !have.has(t) && flip(t)}>${t}</${Chip}>`)}</div></section>`)}<footer class="et-ft"><span class="sp" /><${Btn} kind="primary" disabled=${!on.length} onClick=${() => { D.add(D.IDEAS.flatMap(([, l, meals = []]) => l.filter((t) => on.includes(t)).map((t) => ({ title: t, meals, way: null, price: null, tags: [] })))); toast(`加了 ${on.length} 個`, { undo: true }); close(); }}>${on.length ? `加入 ${on.length} 個` : '加入'}</${Btn}></footer></div>`;
}

// ── 兩個選一個：贏的留下來，最後剩一個 ──
export const openDuel = (f) => sheet(({ close }) => html`<${Duel} f=${f} close=${close} />`, { title: '兩個選一個', size: 's' });
function Duel({ f, close }) {
  const [q] = useState(() => { const l = D.pool(f).list.slice(), out = []; while (l.length && out.length < 8) out.push(l.splice(Math.floor(Math.random() * l.length), 1)[0]); return out; }), [win, setWin] = useState(0), [i, setI] = useState(1);
  if (q.length < 2) return html`<p class="cz-dim">符合條件的不到兩個，換個條件試試。</p>`; const a = q[win], b = q[i], pick = (k) => { setWin(k); setI(i + 1); };
  if (!b) return html`<div class="et-win"><${Art} scene="done" size=${104} /><strong>${a.title}</strong><p>${facts(a)}</p><footer class="et-ft"><${Btn} onClick=${() => close()}>再想想</${Btn}><${Btn} kind="primary" onClick=${() => { done(a, f.meal); close(); }}>就吃這個</${Btn}></footer></div>`;
  return html`<div class="et-duel"><small>${i} / ${q.length - 1}</small>${[[win, a], [i, b]].map(([k, d]) => html`<button type="button" key=${d.id} onClick=${() => pick(k)}><b>${d.title}</b><small>${facts(d) || ago(d)}</small></button>`)}</div>`;
}

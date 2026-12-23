// 分帳：和誰分、誰先付、怎麼分。plan 是畫面用的 { people:[{ name, personId }], by:null|名字, even, amounts:{ 名字:金額 } }
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Chip, Field, Input, Seg, Select, sheet } from '../../core/ui.mjs';
import { entries } from './data.mjs';
import { money, num, round } from './money.mjs';
import { evenly } from './say.mjs';

/** 從記過的一筆還原成畫面用的樣子 */
export function planOf(e) {
  const s = e?.split;
  if (!s) return null;
  const people = [...s.parts, ...(s.by && !s.parts.some((p) => p.name === s.by.name) ? [{ ...s.by, amount: 0 }] : [])],
    even = evenly(s.total, people.length + 1, e.currency);
  return {
    people: people.map(({ name, personId }) => ({ name, personId })),
    by: s.by?.name || null,
    even: people.every((p) => !p.amount || p.amount === even.each),
    amounts: Object.fromEntries(people.map((p) => [p.name, p.amount || 0]))
  };
}
/** 全額分完之後：自己那份是 amount，別人的在 split.parts */
export function shareOut(plan, total, currency) {
  if (!plan?.people?.length) return { amount: total, split: null };
  const { each } = evenly(total, plan.people.length + 1, currency),
    parts = plan.people.map((p) => ({ ...p, amount: plan.even ? each : round(plan.amounts[p.name] || 0) })),
    mine = round(total - parts.reduce((s, p) => s + p.amount, 0));
  if (mine < 0) throw new Error(`別人的份加起來超過 ${num(total)} 了，回到分帳看一下`);
  return {
    amount: mine,
    split: { total, by: plan.by ? parts.map(({ name, personId }) => ({ name, personId })).find((p) => p.name === plan.by) || { name: plan.by } : null, parts }
  };
}
export const splitText = (e) => {
  const s = e.split;
  if (!s) return '';
  const n = s.parts.length + 1 + (s.by && !s.parts.some((p) => p.name === s.by.name) ? 1 : 0);
  return `${money(s.total, e.currency)}，${n} 個人分，我的是 ${num(e.amount)}${s.by ? `・${s.by.name}先付` : ''}`;
};

function known() {
  const m = new Map();
  for (const e of entries().slice(0, 500))
    for (const p of [...(e.split?.parts || []), e.split?.by, e.type === 'settle' && { name: e.person, personId: e.personId }])
      if (p?.name && !m.has(p.name)) m.set(p.name, { name: p.name, personId: p.personId || null });
  for (const p of store.all('person', { archived: false })) if (p.title && !m.has(p.title)) m.set(p.title, { name: p.title, personId: p.id });
  return [...m.values()].slice(0, 24);
}
function SplitForm({ plan, total, currency, close }) {
  const [x, setX] = useState(plan || { people: [], by: null, even: true, amounts: {} }),
    [name, setName] = useState(''),
    put = (p) => setX((o) => ({ ...o, ...p })),
    has = (n) => x.people.some((p) => p.name === n),
    list = [...known(), ...x.people.filter((p) => !known().some((k) => k.name === p.name))];
  const flip = (p) => put(has(p.name) ? { people: x.people.filter((o) => o.name !== p.name), ...(x.by === p.name && { by: null }) } : { people: [...x.people, p] }),
    add = () => {
      const n = name.trim();
      if (n && !has(n)) put({ people: [...x.people, list.find((p) => p.name === n) || { name: n, personId: null }] });
      setName('');
    };
  const { each, mine } = evenly(total, x.people.length + 1, currency),
    rest = round(total - x.people.reduce((s, p) => s + (+x.amounts[p.name] || 0), 0));
  return html`<div class="cz-form">
    <${Field} label="和誰分">${list.length > 0 && html`<div class="lg-chips">${list.map((p) => html`<${Chip} key=${p.name} on=${has(p.name)} onClick=${() => flip(p)}>${p.name}</${Chip}>`)}</div>`}<div class="lg-rate"><${Input} value=${name} placeholder="加一個人" enterkeyhint="done" onInput=${setName} onEnter=${add} /><${Btn} icon="plus" disabled=${!name.trim()} onClick=${add}>加入</${Btn}></div></${Field}>
    ${x.people.length > 0 && html`<${Field} label="誰先付"><${Select} label="誰先付" value=${x.by || ''} options=${[{ v: '', label: '我' }, ...x.people.map((p) => ({ v: p.name, label: p.name }))]} onChange=${(v) => put({ by: v || null })} /></${Field}>
      <${Field} label="怎麼分"><${Seg} block label="怎麼分" value=${x.even ? 'even' : 'own'} options=${[{ v: 'even', label: '平均' }, { v: 'own', label: '自己填' }]} onChange=${(v) => put({ even: v === 'even', ...(v === 'own' && !Object.keys(x.amounts).length && { amounts: Object.fromEntries(x.people.map((p) => [p.name, each])) }) })} /></${Field}>
      ${x.even ? total > 0 && html`<p class="lg-hint">一個人 ${money(each, currency)}${mine !== each ? `，零頭算我的，我是 ${num(mine)}` : ''}</p>` : html`<div class="lg-parts">${x.people.map((p) => html`<label key=${p.name}><span>${p.name}</span><${Input} inputmode="decimal" value=${String(x.amounts[p.name] ?? '')} onInput=${(v) => put({ amounts: { ...x.amounts, [p.name]: Number(v) || 0 } })} /></label>`)}<p class=${rest < 0 ? 'lg-hint is-bad' : 'lg-hint'}>${rest < 0 ? `多了 ${num(-rest)}` : `剩下的 ${money(rest, currency)} 是我的`}</p></div>`}`}
    <${Btn} kind="primary" size="l" block disabled=${!x.even && rest < 0} onClick=${() => close(x.people.length ? x : null)}>好了</${Btn}></div>`;
}
/** → 新的 plan；null 是不分了；undefined 是直接關掉 */
export const openSplit = (plan, total, currency) => sheet(({ close }) => html`<${SplitForm} plan=${plan} total=${total} currency=${currency} close=${close} />`, { title: '分帳', size: 's' }).done;

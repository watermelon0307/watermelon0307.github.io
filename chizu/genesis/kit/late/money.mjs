// 錢：預算條、分帳表
import { html } from '../../../core/lib.mjs';
import { Icon, Btn, copyText, cx, loadCSS, toast } from '../../../core/ui.mjs';
import { dateOf, startOfWeek, today } from '../../../core/time.mjs';
import { list } from '../../spec.mjs';
import { calcOf, fieldOf, rowView } from '../../scope.mjs';
import { Nothing, num, splitList, tap, toneFor, words } from '../parts.mjs';
import { guess, initial } from './chance.mjs';

export const css = loadCSS(new URL('./money.css', import.meta.url).href);
const MONEY = ['currency', 'number'], pickField = (source, id, types) => (source && id && fieldOf(source, id)) || guess(source, types);

// ---------- 預算條 ----------
/** 「餐飲 6000」→ { name, max } */
export const readLimits = (text) => String(text || '').split('\n').map((s) => /^(.*?)[\s:：]+([\d,]+(?:\.\d+)?)\s*(?:元)?$/.exec(s.trim())).filter(Boolean).map((m) => ({ name: m[1].trim(), max: +m[2].replace(/,/g, '') }));
const SINCE = { month: () => today().slice(0, 8) + '01', week: () => startOfWeek(today()), year: () => today().slice(0, 5) + '01-01', all: () => '' }, SPAN = { month: '這個月', week: '這週', year: '今年', all: '全部' };
function Budget(v) {
  const { p, rows, on, fire, design } = v, { source } = rows, limits = readLimits(p.limits), group = (!p.group && source?.fields.find((f) => f.options?.some((o) => limits.some((x) => x.name === o.name)))) || pickField(source, p.group, ['select', 'status', 'multi', 'tags', 'relation', 'text']), amount = pickField(source, p.field, MONEY), date = pickField(source, p.date, ['date']), span = SPAN[p.span] ? p.span : 'month', from = SINCE[span](), unit = words(p.unit);
  if (!source || !amount) return html`<${Nothing} text=${rows.error || '選一張有金額的表'} icon="wallet" design=${design} hint="再寫下每一類的預算，一行一類" />`;
  const items = rows.entries.map((e) => e.item).filter((it) => !from || !date || (dateOf(source.get(it, date.id)) || '') >= from), sum = (l) => Number(calcOf(source, l, { calc: 'sum', field: amount.id })) || 0, names = (it) => list(group ? rowView(source, it)[group.id] : null).map((x) => words(x)), known = limits.map((x) => ({ ...x, used: sum(items.filter((it) => names(it).includes(x.name))) }));
  const rest = items.filter((it) => !names(it).some((n) => limits.some((x) => x.name === n))), all = [...known, ...(rest.length && limits.length ? [{ name: '其他', max: 0, used: sum(rest) }] : [])], total = sum(items), most = limits.reduce((a, x) => a + x.max, 0), say = (n) => `${unit}${num(n)}`, open = on('click') && !design;
  if (!limits.length) return html`<${Nothing} text="還沒寫預算" icon="wallet" design=${design} hint="一行一類，例如：餐飲 6000" />`;
  const Bar = ({ x, big }) => { const over = x.max && x.used > x.max, w = x.max ? Math.min(100, (x.used / x.max) * 100) : 0; return html`<div class=${cx(big && 'is-total', over && 'is-over', !over && w >= 80 && 'is-near')} ...${tap(open && !big ? () => fire('click', { value: x.name, used: x.used, max: x.max }) : null, x.name)}><header><b>${x.name}</b><span class="num">${say(x.used)}${x.max ? html`<small>／${say(x.max)}</small>` : ''}</span></header>${x.max > 0 && html`<div class="bar" role="progressbar" aria-label=${x.name} aria-valuenow=${Math.round((x.used / x.max) * 100)} aria-valuemin="0" aria-valuemax="100"><i style=${{ width: w + '%' }} /></div>`}<small>${!x.max ? '沒有設預算' : over ? html`<${Icon} n="triangle-alert" />超過 ${say(x.used - x.max)}` : `還有 ${say(x.max - x.used)}`}</small></div>`; };
  return html`<div class="gk-bud" role="group" aria-label=${v.label || '預算'}><${Bar} big x=${{ name: SPAN[span], used: total, max: most }} />${all.map((x) => html`<${Bar} key=${x.name} x=${x} />`)}</div>`;
}

// ---------- 分帳表 ----------
/** 每個人付了多少、該付多少 → 怎麼給最少次就結清。最小單位以下的零頭補在最後一個人身上 */
export function settle(people, bills, cents = 1) {
  const paid = Object.fromEntries(people.map((x) => [x, 0])), owes = { ...paid }; let total = 0;
  for (const b of bills) { const who = b.for.length ? b.for.filter((x) => x in owes) : people; if (!(b.by in paid) || !who.length) continue; const all = Math.round(b.amount * cents), each = Math.floor(all / who.length); paid[b.by] += all; total += all; who.forEach((x, i) => { owes[x] += each + (i < all - each * who.length ? 1 : 0); }); }
  const net = people.map((x) => ({ name: x, n: paid[x] - owes[x] })), minus = net.filter((x) => x.n < 0).map((x) => ({ ...x, n: -x.n })).sort((a, b) => b.n - a.n), plus = net.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => ({ ...x })), moves = [];
  while (minus.length && plus.length) { const a = minus[0], b = plus[0], n = Math.min(a.n, b.n); moves.push({ from: a.name, to: b.name, amount: n / cents }); a.n -= n; b.n -= n; if (!a.n) minus.shift(); if (!b.n) plus.shift(); minus.sort((x, y) => y.n - x.n); plus.sort((x, y) => y.n - x.n); }
  return { total: total / cents, people: people.map((x) => ({ name: x, paid: paid[x] / cents, owes: owes[x] / cents })), moves };
}
function SplitBill(v) {
  const { p, rows, on, fire, design } = v, { source } = rows, by = pickField(source, p.who, ['select', 'person', 'relation', 'text']), amount = pickField(source, p.field, MONEY), share = p.share && source ? fieldOf(source, p.share) : null, unit = words(p.unit);
  if (!source || !amount || !by) return html`<${Nothing} text=${rows.error || '選一張有「誰付的、多少錢」的表'} icon="receipt" design=${design} />`;
  const read = (it, f) => list(rowView(source, it)[f.main ? 'title' : f.id]).flatMap((x) => (f.type === 'text' ? splitList(x) : [words(x)])).filter(Boolean), bills = rows.entries.map(({ item }) => ({ by: read(item, by)[0] || '', amount: Number(source.get(item, amount.id)) || 0, for: share ? read(item, share) : [] })).filter((b) => b.by && b.amount), people = [...new Set([...splitList(p.names), ...(by.options || []).map((o) => o.name), ...(share?.options || []).map((o) => o.name), ...bills.flatMap((b) => [b.by, ...b.for])])];
  if (!bills.length) return html`<${Nothing} text="還沒有帳，記一筆就會算" icon="receipt" design=${design} />`; const r = settle(people, bills, bills.every((b) => Number.isInteger(b.amount)) ? 1 : 100), say = (n) => `${unit}${num(n)}`;
  const copy = async () => { if (design) return; await copyText([`一共 ${say(r.total)}`, ...r.moves.map((m) => `${m.from} 給 ${m.to} ${say(m.amount)}`)].join('\n')); toast('複製好了，貼給大家', { icon: 'copy' }); };
  return html`<div class="gk-spl"><header><span><small>一共</small><b class="num">${say(r.total)}</b></span><${Btn} size="s" icon="copy" onClick=${copy}>複製</${Btn}></header><ul>${r.people.map((x) => { const d = Math.round((x.paid - x.owes) * 100) / 100; return html`<li key=${x.name} ...${tap(on('click') && !design ? () => fire('click', { value: x.name, paid: x.paid, owes: x.owes }) : null, x.name)}><i class=${'t-' + toneFor(x.name)} aria-hidden="true">${initial(x.name)}</i><span><b>${x.name}</b><small>付了 ${say(x.paid)}，該付 ${say(x.owes)}</small></span><em class=${cx('num', d > 0 && 'is-plus')}>${d > 0 ? '收 ' : d < 0 ? '給 ' : ''}${d ? say(Math.abs(d)) : '剛好'}</em></li>`; })}</ul>${r.moves.length > 0 && html`<section aria-label="怎麼給"><h4>這樣給就結清了</h4>${r.moves.map((m) => html`<p key=${m.from + m.to}><b>${m.from}</b><${Icon} n="arrow-right" /><b>${m.to}</b><span class="num">${say(m.amount)}</span></p>`)}</section>`}</div>`;
}
export default { budget: Budget, splitbill: SplitBill };

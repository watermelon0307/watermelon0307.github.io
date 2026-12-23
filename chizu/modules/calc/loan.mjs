// 貸款、分期、存錢：先填三個數字，馬上看到「每個月多少」，細節收在下面一年一列。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Page, Seg, Field, Btn, Note, toast, download } from '../../core/ui.mjs';
import { Num } from './parts.mjs';
import { loanPlan, trueRate, savePlan, money, plainMoney } from './money.mjs';

const Big = ({ label, value, sub }) => html`<div class="calc-big"><small>${label}</small><strong>${value}</strong>${sub && html`<p>${sub}</p>`}</div>`;
/** 一條橫條：本金和利息各佔多少，一看就知道剛開始幾乎都在還利息。 */
const Bar = ({ a, b }) => html`<i class="calc-bar2" style=${{ '--a': (a + b ? (a / (a + b)) * 100 : 0) + '%' }} aria-hidden="true" />`;

function Loan() {
  const [v, set] = settings.use('calc.loan', { amount: 1000000, rate: 2.1, years: 20, way: 'equal', grace: 0 }), put = (p) => set({ ...v, ...p }), [open, setOpen] = useState(null), [more, setMore] = useState(!!v.grace || v.way !== 'equal');
  const plan = useMemo(() => loanPlan({ amount: v.amount, rate: v.rate, months: (Number(v.years) || 0) * 12, way: v.way, grace: (Number(v.grace) || 0) * 12 }), [v]);
  const years = useMemo(() => { const out = []; plan?.rows.forEach((r) => { const y = Math.ceil(r.n / 12), o = out[y - 1] ||= { y, interest: 0, principal: 0, rows: [] }; o.interest += r.interest; o.principal += r.principal; o.left = r.left; o.rows.push(r); }); return out; }, [plan]);
  const save = async () => { const { toDelimited } = await import('../../calc/csv.mjs'); download('\ufeff' + toDelimited([['第幾期', '這期要還', '利息', '本金', '還剩'], ...plan.rows.map((r) => [r.n, r.pay, r.interest, r.principal, r.left].map(String))], ','), '還款明細.csv', 'text/csv;charset=utf-8'); toast('明細存好了'); };
  return html`<div class="calc-two"><div class="cz-form"><${Field} label="借多少"><${Num} label="借多少" value=${v.amount} onChange=${(amount) => put({ amount })} end="元" /></${Field}><div class="cz-form-2"><${Field} label="年利率"><${Num} label="年利率" value=${v.rate} onChange=${(rate) => put({ rate })} end="%" /></${Field}><${Field} label="還幾年"><${Num} label="還幾年" value=${v.years} onChange=${(years) => put({ years })} end="年" /></${Field}></div>
      ${more ? html`<${Field} label="怎麼還"><${Seg} block label="怎麼還" value=${v.way} onChange=${(way) => put({ way })} options=${[{ v: 'equal', label: '每月一樣多' }, { v: 'principal', label: '越還越少' }]} /></${Field}><${Field} label="寬限期" hint="這段時間只還利息，之後每月會變多"><${Num} label="寬限期" value=${v.grace} onChange=${(grace) => put({ grace })} end="年" /></${Field}>` : html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => setMore(true)}>還法、寬限期</${Btn}>`}</div>
    <div>${plan ? html`<${Big} label=${v.way === 'principal' ? '第一個月' : v.grace > 0 ? `寬限期後每個月（之前 ${money(plan.rows[0].pay)}）` : '每個月'} value=${money(plan.first)} sub=${html`${v.way === 'principal' && html`最後一個月 ${money(plan.last)}・`}利息總共 ${money(plan.interest)}，全部還 ${money(plan.total)}`} />
      <div class="calc-years"><header><span>年</span><span>本金與利息</span><span>還剩</span></header>${years.map((y) => html`<section key=${y.y}><button type="button" aria-expanded=${open === y.y} onClick=${() => setOpen(open === y.y ? null : y.y)}><b>${y.y}</b><span><${Bar} a=${y.principal} b=${y.interest} /><small>本金 ${plainMoney(y.principal)}・利息 ${plainMoney(y.interest)}</small></span><em>${money(y.left)}</em></button>${open === y.y && html`<table><thead><tr><th>期</th><th>要還</th><th>利息</th><th>本金</th></tr></thead><tbody>${y.rows.map((r) => html`<tr key=${r.n}><td>${r.n}</td><td>${money(r.pay)}</td><td>${money(r.interest)}</td><td>${money(r.principal)}</td></tr>`)}</tbody></table>`}</section>`)}</div><${Btn} size="s" kind="plain" icon="download" onClick=${save}>整份明細存成 CSV</${Btn}>` : html`<p class="calc-hint">填好金額和年數，就會算出每個月要還多少。</p>`}</div></div>`;
}
function Split() {
  const [v, set] = settings.use('calc.split', { price: 30000, monthly: 2600, months: 12, fee: 0 }), put = (p) => set({ ...v, ...p }), rate = trueRate(v), extra = (Number(v.monthly) || 0) * (Number(v.months) || 0) + (Number(v.fee) || 0) - (Number(v.price) || 0);
  return html`<div class="calc-two"><div class="cz-form"><${Field} label="現在付清要多少"><${Num} label="現金價" value=${v.price} onChange=${(price) => put({ price })} end="元" /></${Field}><div class="cz-form-2"><${Field} label="每期付"><${Num} label="每期付" value=${v.monthly} onChange=${(monthly) => put({ monthly })} end="元" /></${Field}><${Field} label="分幾期"><${Num} label="分幾期" value=${v.months} onChange=${(months) => put({ months })} end="期" /></${Field}></div><${Field} label="先收的手續費"><${Num} label="手續費" value=${v.fee} onChange=${(fee) => put({ fee })} end="元" /></${Field}></div>
    <div>${rate === null ? html`<p class="calc-hint">把數字填完整，就看得出分期真正多花了多少。</p>` : html`<${Big} label="換算成年利率" value=${rate < 0.005 ? '0%' : rate.toFixed(2) + '%'} sub=${extra > 0 ? `比付清多花 ${money(extra)}` : extra < 0 ? `比付清少付 ${money(-extra)}` : '跟付清一樣，真的是零利率'} />${rate > 15 && html`<${Note} tone="warn">比信用卡循環利息的上限 15% 還高，先想一下再決定。</${Note}>`}`}</div></div>`;
}
function Save() {
  const [v, set] = settings.use('calc.saving', { start: 0, monthly: 5000, rate: 1.7, years: 5 }), put = (p) => set({ ...v, ...p }), plan = savePlan(v);
  return html`<div class="calc-two"><div class="cz-form"><${Field} label="現在有"><${Num} label="現在有" value=${v.start} onChange=${(start) => put({ start })} end="元" /></${Field}><${Field} label="每個月存"><${Num} label="每個月存" value=${v.monthly} onChange=${(monthly) => put({ monthly })} end="元" /></${Field}><div class="cz-form-2"><${Field} label="年利率"><${Num} label="年利率" value=${v.rate} onChange=${(rate) => put({ rate })} end="%" /></${Field}><${Field} label="存幾年"><${Num} label="存幾年" value=${v.years} onChange=${(years) => put({ years })} end="年" /></${Field}></div></div>
    <div>${plan ? html`<${Big} label=${`${plan.rows.length} 年後`} value=${money(plan.have)} sub=${`自己存了 ${money(plan.put)}，利息 ${money(plan.gain)}`} /><div class="calc-years is-save"><header><span>年</span><span>自己存的與利息</span><span>總共</span></header>${plan.rows.map((r) => html`<section key=${r.year}><div><b>${r.year}</b><span><${Bar} a=${r.put} b=${Math.max(0, r.have - r.put)} /></span><em>${money(r.have)}</em></div></section>`)}</div><p class="calc-by">每月複利，沒有算稅和手續費。</p>` : html`<p class="calc-hint">填幾年，就會算出最後有多少。</p>`}</div></div>`;
}
const MODES = { loan: Loan, split: Split, save: Save };
export default function LoanPage({ rest }) {
  const [mode, setMode] = settings.use('calc.loan.mode', 'loan'), now = MODES[rest[0]] ? rest[0] : mode, View = MODES[now];
  return html`<${Page} class="calc" back title="貸款與分期" tabs=${html`<${Seg} label="算哪一種" value=${now} onChange=${setMode} options=${[{ v: 'loan', label: '貸款' }, { v: 'split', label: '分期划算嗎' }, { v: 'save', label: '存錢' }]} />`}><${View} /></${Page}>`;
}

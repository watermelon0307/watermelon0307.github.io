// 帳戶：每一個有多少、信用卡這期多少、什麼時候繳。餘額是填了才算，不會憑空猜。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import { Btn, Card, Empty, Field, Input, List, Options, Row, Section, Select, confirm, menu, sheet, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { TYPES, accountIcon, accountOf, accounts, base, entries, rates, setBalance, typeOf } from './data.mjs';
import { askAmount } from './ask.mjs';
import { dueIn, statement } from './due.mjs';
import { CODES, money, nameOf, num } from './money.mjs';
import { cards, pay } from './plan.mjs';
import { balanceOf, inBase } from './sums.mjs';
import { Days } from './list.mjs';

export async function askBalance(a) {
  const now = balanceOf(a, entries(), rates()),
    card = a.type === 'card',
    v = await askAmount(card ? `「${a.title}」現在欠多少` : `「${a.title}」現在有多少`, a.currency, now == null ? null : card ? -now : now, {
      zero: true,
      head: '更新餘額',
      text: '之後記的帳會自動加減'
    });
  if (v !== undefined && v !== null) {
    setBalance(a.id, card ? -v : v);
    toast('餘額更新了', { undo: true, icon: 'check' });
  }
}

function Form({ a, close }) {
  const [x, setX] = useState(
      a
        ? { title: a.title, type: a.type, currency: a.currency || base(), closeDay: a.closeDay || '', dueDay: a.dueDay || '', payFrom: a.payFrom || '' }
        : { title: '', type: 'bank', currency: base(), closeDay: '', dueDay: '', payFrom: '' }
    ),
    [bad, setBad] = useState(''),
    put = (p) => setX((o) => ({ ...o, ...p })),
    days = [{ v: '', label: '不設定' }, ...Array.from({ length: 31 }, (_, i) => ({ v: i + 1, label: i === 30 ? '31 日（月底）' : `${i + 1} 日` }))];
  const save = () => {
    const title = x.title.trim() || typeOf(x.type).label;
    if (accounts(true).some((o) => o.id !== a?.id && o.title === title)) return setBad('已經有同名的帳戶了');
    const d = {
      title,
      type: x.type,
      currency: x.currency,
      closeDay: x.type === 'card' ? x.closeDay || null : null,
      dueDay: x.type === 'card' ? x.dueDay || null : null,
      payFrom: x.payFrom || null
    };
    const o = a ? store.update(a.id, d, { label: '改帳戶' }) : store.create('account', { ...d, order: accounts(true).length }, { label: `新增帳戶「${title}」` });
    close(o.id);
  };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label="種類"><${Options} label="種類" cols=${3} value=${x.type} options=${TYPES.map((t) => ({ v: t.v, label: t.label, icon: t.icon }))} onChange=${(type) => put({ type })} /></${Field}><${Field} label="名稱" error=${bad}><${Input} value=${x.title} placeholder=${x.type === 'card' ? '例如 國泰 CUBE 卡' : typeOf(x.type).label} onInput=${(title) => { put({ title }); setBad(''); }} /></${Field}>
    ${x.type === 'card' && html`<div class="lg-pair"><${Field} label="結帳日"><${Select} label="結帳日" value=${x.closeDay} options=${days} onChange=${(closeDay) => put({ closeDay })} /></${Field}><${Field} label="繳款日"><${Select} label="繳款日" value=${x.dueDay} options=${days} onChange=${(dueDay) => put({ dueDay })} /></${Field}></div><${Field} label="從哪裡繳"><${Select} label="從哪裡繳" value=${x.payFrom} options=${[{ v: '', label: '繳的時候再選' }, ...accounts().filter((o) => o.id !== a?.id && o.type !== 'card').map((o) => ({ v: o.id, label: o.title }))]} onChange=${(payFrom) => put({ payFrom })} /></${Field}>`}
    <${Field} label="幣別"><${Select} label="幣別" value=${x.currency} options=${CODES.map((c) => ({ v: c, label: `${nameOf(c)} ${c}` }))} onChange=${(currency) => put({ currency })} /></${Field}><${Btn} type="submit" kind="primary" size="l" block>${a ? '存好' : '新增帳戶'}</${Btn}></form>`;
}
export const openAccount = (a) => sheet(({ close }) => html`<${Form} a=${a} close=${close} />`, { title: a ? '改帳戶' : '新增帳戶', size: 's' }).done;
const paid = async (c) => {
  const amount = await askAmount(`${c.title} 繳了多少`, c.currency, c.st.left, { head: '繳卡費', ok: '記下' });
  if (!amount) return;
  try {
    pay({ what: 'card', id: c.id, title: `${c.title} 卡費`, currency: c.currency, date: today(), item: c }, { amount });
    toast('記下了', { undo: true, icon: 'check' });
  } catch (e) {
    toast(e.message, { tone: 'bad' });
  }
};
/** 信用卡這一期：結帳、繳款期限、還差多少 */
function Bill({ c }) {
  const s = c.st,
    t = today();
  return html`<div class="lg-bill"><div><small>${s.left > 0 ? `這期還要繳（${fmtShort(s.from)}–${fmtShort(s.close)}）` : `這期（${fmtShort(s.from)}–${fmtShort(s.close)}）`}</small><b>${s.left > 0 ? money(s.left, c.currency) : s.bill > 0 ? '繳清了' : '沒有要繳的'}</b><span>${[s.due && s.left > 0 && `${fmtShort(s.due)} 前・${dueIn(s.due, t)}`, s.fresh > 0 && `還沒出帳 ${num(s.fresh)}`, `${fmtShort(s.nextClose)} 結帳`].filter(Boolean).join('・')}</span></div>${s.left > 0 && html`<${Btn} size="s" onClick=${() => paid(c)}>繳了</${Btn}>`}</div>`;
}

export function AccountsPage() {
  const pane = usePane(),
    list = accounts(),
    all = entries(),
    r = rates(),
    rows = list.map((a) => ({ a, v: balanceOf(a, all, r) })),
    has = rows.filter((x) => x.v !== null && x.a.type !== 'card'),
    total = has.reduce((s, x) => s + (inBase(x.v, x.a.currency, r) || 0), 0),
    due = cards();
  if (!list.length) return html`<${Empty} icon="wallet-cards" title="還沒有帳戶" text="把現金、銀行、信用卡分開記，就看得到各自剩多少。不分也可以。" action=${html`<${Btn} icon="plus" onClick=${() => openAccount()}>新增帳戶</${Btn}>`} />`;
  return html`<div class="lg-acc">${has.length > 0 && html`<div class="lg-hero"><p class="lg-cap">可以用的錢</p><p class="lg-total"><b>${num(total)}</b><span>${base() === 'TWD' ? '元' : base()}</span></p></div>`}
    ${[['card', '信用卡'], ['', '帳戶']].map(([k, title]) => { const l = rows.filter((x) => (x.a.type === 'card') === (k === 'card')); return l.length > 0 && html`<${Section} title=${title} action=${k ? undefined : html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openAccount()}>新增</${Btn}>`}><${Card}><${List}>${l.map(({ a, v }) => { const c = due.find((x) => x.id === a.id); return html`<${Row} key=${a.id} class="lg-row" icon=${accountIcon(a)} title=${a.title} sub=${c ? (c.st.left > 0 ? `${c.st.due ? `${fmtShort(c.st.due)} 前繳` : '這期還沒繳'}` : c.st.bill > 0 ? '這期繳清了' : `${fmtShort(c.st.nextClose)} 結帳`) : a.type === 'card' ? '還沒設定結帳日' : undefined} meta=${html`<span class="lg-n">${c ? num(c.st.left || c.st.fresh) : v === null ? '' : a.currency === base() ? num(v) : money(v, a.currency)}</span>`} end=${v === null && !c ? html`<${Btn} size="s" kind="plain" onClick=${() => (a.type === 'card' ? openAccount(a) : askBalance(a))}>${a.type === 'card' ? '設定' : '填餘額'}</${Btn}>` : undefined} onClick=${() => pane.go('#/ledger/accounts/' + a.id)} />`; })}</${List}></${Card}></${Section}>`; }).reverse()}</div>`;
}
export function AccountPage({ id }) {
  const pane = usePane(),
    a = accountOf(id);
  if (!a || a.deletedAt) return html`<${Empty} small icon="wallet-cards" title="這個帳戶不在了" action=${html`<${Btn} onClick=${() => pane.go('#/ledger/accounts', { replace: true })}>看所有帳戶</${Btn}>`} />`;
  const list = entries().filter((e) => e.account === id || e.toAccount === id),
    v = balanceOf(a, entries(), rates()),
    st = a.type === 'card' ? statement(a, entries(), today()) : null,
    card = a.type === 'card',
    unit = a.currency === 'TWD' ? '元' : nameOf(a.currency);
  // 信用卡沒填過餘額也算得出來：這期沒繳的加上還沒出帳的
  const hero = st && v === null ? html`<p class="lg-cap">還沒繳的</p><p class="lg-total"><b>${num(st.left + st.fresh)}</b><span>${unit}</span></p>` : html`<p class="lg-cap">${card ? '現在欠' : '現在有'}</p>${v === null ? html`<p class="lg-total is-none">還沒填</p>` : html`<p class="lg-total"><b>${num(card ? -v : v)}</b><span>${unit}</span></p>`}<div class="lg-chips"><${Btn} size="s" icon="pencil" onClick=${() => askBalance(a)}>${v === null ? '填餘額' : '對一下餘額'}</${Btn}>${card && !st && html`<${Btn} size="s" icon="calendar-days" onClick=${() => openAccount(a)}>設定結帳日</${Btn}>`}</div>`;
  return html`<div class="lg-part">${hero}
    ${st && html`<${Card}><${Bill} c=${{ ...a, st }} /></${Card}>`}${list.length ? html`<${Section} title="進出" note=${`${list.length} 筆`}><${Days} list=${list} account=${false} /></${Section}>` : html`<p class="lg-hint">還沒有用這個帳戶記過帳。</p>`}</div>`;
}
export function accountMenu(anchor, id, pane) {
  const a = store.peek(id);
  if (!a) return;
  const n = entries().filter((e) => e.account === id || e.toAccount === id).length;
  menu(anchor, [
    { label: '改名稱與設定', icon: 'pencil', run: () => openAccount(a) },
    { label: '對一下餘額', icon: 'check', run: () => askBalance(a) },
    {
      label: a.archived ? '重新使用' : '不用了，收起來',
      icon: 'archive',
      run: () => {
        store.update(id, { archived: !a.archived }, { label: a.archived ? '重新使用帳戶' : '收起帳戶' });
        toast(a.archived ? '可以用了' : '收起來了，記過的帳還在', { undo: true });
      }
    },
    '-',
    {
      label: '刪掉帳戶',
      icon: 'trash-2',
      danger: true,
      run: async () => {
        if (n && !(await confirm({ title: `刪掉「${a.title}」？`, text: `有 ${n} 筆帳用過它。帳會留著，只是不再顯示帳戶。`, ok: '刪掉', danger: true }))) return;
        store.remove([id], { label: `刪掉帳戶「${a.title}」` });
        toast('刪掉了', { undo: true });
        pane.go('#/ledger/accounts', { replace: true });
      }
    }
  ]);
}

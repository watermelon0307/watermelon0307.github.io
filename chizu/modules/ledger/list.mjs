// 帳目清單：照日期分組，像帳本一樣右邊對齊金額。搜尋頁也在這裡。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { dateOf, fmtRelDay, fmtShort, today, weekday, WEEK } from '../../core/time.mjs';
import { Btn, Chip, Empty, Icon, List, Row, Search, cx, menu, toast, useMore, usePress, loadCSS } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { accountName, accounts, base, cats, entries, iconOf, nameOf, rates, record } from './data.mjs';
import { catName } from './cats.mjs';
import { money, num } from './money.mjs';
import { costOf, isIn, isOut, sumUp } from './sums.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const same = (a, b) => String(a || '').trim() === String(b || '').trim();
export function subOf(e, { account = true } = {}) {
  const name = nameOf(e),
    cat = isOut(e) || isIn(e) ? catName(e.category, e.type) : '',
    who = e.split
      ? `${e.split.by ? `${e.split.by.name}先付，` : ''}${e.split.parts.length + (e.split.by && !e.split.parts.some((p) => p.name === e.split.by.name) ? 2 : 1)} 人分`
      : '';
  return [
    !same(cat, name) && cat,
    e.shop && !same(e.shop, name) && e.shop,
    who,
    e.type === 'transfer' ? [accountName(e.account), accountName(e.toAccount)].filter(Boolean).join(' → ') : account && accountName(e.account),
    ...(e.tags || []).map((t) => '#' + t)
  ]
    .filter(Boolean)
    .join('・');
}
export const remove = (e) => {
  store.remove([e.id], { label: `刪掉「${nameOf(e)}」` });
  toast('刪掉了', { undo: true, icon: 'trash-2' });
};
const again = (e) => {
  const { title, type, amount, currency, category, account, toAccount, shop, tags, projectId } = e,
    o = record({ title, type, amount, currency, category, account, toAccount, shop, tags, projectId, date: today() });
  toast(`今天也記了一筆 ${nameOf(o)}`, { undo: true, icon: 'check' });
};
export function Amount({ e }) {
  const r = rates(),
    other = (e.currency || 'TWD') !== r.base,
    v = other ? costOf(e, r) : null,
    plus = isIn(e) || (e.type === 'settle' && e.dir === 'in');
  return html`<span class=${cx('lg-n', plus && 'is-in', !isOut(e) && !plus && 'is-flat')}>${plus ? '+' : ''}${other ? money(e.amount, e.currency) : num(e.amount)}${v ? html`<small>${num(v)}</small>` : ''}</span>`;
}
export function Entry({ e, on, account, when }) {
  const pane = usePane(),
    more = usePress((pt) =>
      menu(pt, [
        { label: '打開', icon: 'pencil', run: () => pane.go('#/ledger/' + e.id) },
        { label: '今天再記一筆', icon: 'copy', run: () => again(e) },
        ...(e.receipt ? [{ label: '看收據', icon: 'receipt', run: () => pane.go('#/receipts/' + e.receipt) }] : []),
        '-',
        { label: '刪掉', icon: 'trash-2', danger: true, run: () => remove(e) }
      ])
    );
  return html`<${Row} class="lg-row" on=${on} icon=${iconOf(e)} title=${html`${nameOf(e)}${e.receipt && html`<${Icon} n="paperclip" size=${14} class="lg-clip" title="有收據" />`}`} sub=${[when && fmtRelDay(dateOf(e.date)), subOf(e, { account })].filter(Boolean).join('・') || undefined} meta=${html`<${Amount} e=${e} />`} href=${'#/ledger/' + e.id} ...${more} />`;
}
export function Days({ list, account, active }) {
  const [n, marker] = useMore(list.length, 60),
    r = rates(),
    groups = useMemo(() => {
      const m = new Map();
      for (const e of list.slice(0, n)) {
        const d = dateOf(e.date);
        (m.get(d) || m.set(d, []).get(d)).push(e);
      }
      return [...m];
    }, [list, n]);
  return html`<div class="lg-days">${groups.map(([d, l]) => { const out = sumUp(l, r).out; return html`<section key=${d}><header><h3>${fmtShort(d)}<span>週${WEEK[weekday(d) % 7]}${/^(?:今天|昨天)$/.test(fmtRelDay(d)) ? `・${fmtRelDay(d)}` : ''}</span></h3>${out > 0 && html`<span class="lg-n">${num(out)}</span>`}</header><${List}>${l.map((e) => html`<${Entry} key=${e.id} e=${e} on=${e.id === active} account=${account} />`)}</${List}></section>`; })}${marker}</div>`;
}

const TYPE = [
    { v: 'out', label: '支出' },
    { v: 'in', label: '收入' },
    { v: 'transfer', label: '轉帳' },
    { v: 'settle', label: '結清' }
  ],
  SPAN = [
    { v: '', label: '全部時間' },
    { v: 30, label: '最近 30 天' },
    { v: 90, label: '最近三個月' },
    { v: 365, label: '最近一年' }
  ];
export function SearchPage({ query }) {
  const [q, setQ] = useState(query.q || ''),
    [f, setF] = useState({ type: '', category: query.cat || '', account: '', days: '' }),
    put = (p) => setF((o) => ({ ...o, ...p })),
    all = entries();
  const list = useMemo(() => {
      const from = f.days ? new Date(Date.parse(today()) - f.days * 864e5).toISOString().slice(0, 10) : '',
        money1 = /^\d[\d,.]*$/.test(q.trim()) ? +q.replace(/,/g, '') : null;
      return all.filter(
        (e) =>
          (!f.type || (e.type || 'out') === f.type) &&
          (!f.category || catName(e.category, e.type) === f.category) &&
          (!f.account || e.account === f.account || e.toAccount === f.account) &&
          (!from || dateOf(e.date) >= from) &&
          (!q.trim() ||
            (money1 !== null && (e.amount === money1 || e.split?.total === money1)) ||
            has([nameOf(e), e.shop, String(e.note || ''), catName(e.category, e.type), accountName(e.account), e.person, ...(e.tags || [])], q))
      );
    }, [all, q, f]),
    s = sumUp(list, rates()),
    on = q.trim() || Object.values(f).some(Boolean);
  const pick = (key, title, options) => {
    const cur = options.find((o) => o.v === f[key] && o.v !== '');
    return html`<${Chip} on=${!!cur} onClick=${(ev) => menu(ev.currentTarget, options.map((o) => ({ label: o.label, icon: o.icon, checked: o.v === f[key], run: () => put({ [key]: o.v }) })))} onRemove=${cur ? () => put({ [key]: '' }) : undefined}>${cur?.label || title}</${Chip}>`;
  };
  return html`<div class="lg-search"><${Search} value=${q} auto placeholder="名稱、店家、金額、標籤" onInput=${setQ} /><div class="lg-chips">${pick('type', '收支', [{ v: '', label: '全部' }, ...TYPE])}${pick('category', '分類', [{ v: '', label: '全部' }, ...cats('out').map((c) => ({ v: c.name, label: c.name, icon: c.icon })), ...cats('in').map((c) => ({ v: c.name, label: c.name, icon: c.icon }))])}${accounts().length > 0 && pick('account', '帳戶', [{ v: '', label: '全部' }, ...accounts().map((a) => ({ v: a.id, label: a.title }))])}${pick('days', '時間', SPAN)}</div>
    ${!on ? html`<p class="lg-hint">找名稱、店家、金額或備註都可以。</p>` : list.length ? html`<p class="lg-hint">${list.length} 筆${s.out ? `・支出 ${money(s.out, base())}` : ''}${s.in ? `・收入 ${money(s.in, base())}` : ''}</p><${Days} list=${list} />` : html`<${Empty} small icon="magnifying-glass" title="沒有找到" text="換個字，或拿掉幾個條件" action=${html`<${Btn} onClick=${() => { setQ(''); setF({ type: '', category: '', account: '', days: '' }); }}>全部清掉</${Btn}>`} />`}</div>`;
}

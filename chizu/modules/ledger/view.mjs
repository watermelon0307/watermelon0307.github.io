// 記帳的畫面。手機一次一頁；平板與桌面左邊固定是記一筆的面板，右邊看月份、帳戶、要付的。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { dateOf, today } from '../../core/time.mjs';
import { Btn, Empty, IconBtn, List, Page, Seg, menu } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { accountOf, latest, nameOf } from './data.mjs';
import { monthKey } from './sums.mjs';
import { Pad } from './pad.mjs';
import { MonthPage } from './month.mjs';
import { AccountPage, AccountsPage, accountMenu, openAccount } from './accounts.mjs';
import { BillsPage, openBill } from './bills.mjs';
import { BudgetPage } from './budget.mjs';
import { SplitPage } from './split.mjs';
import { Entry, SearchPage, remove } from './list.mjs';
import { ImportPage } from './import-page.mjs';

const PAGES = { month: MonthPage, accounts: AccountsPage, bills: BillsPage, budget: BudgetPage, split: SplitPage, search: SearchPage, import: ImportPage },
  NAMES = { budget: '預算', split: '分帳', search: '搜尋', import: '匯入與匯出' };
const openMenu = (e, pane) =>
  menu(e.currentTarget, [
    { label: '分帳', icon: 'users', run: () => pane.go('#/ledger/split') },
    { label: '預算', icon: 'target', run: () => pane.go('#/ledger/budget') },
    '-',
    { label: '收據箱', icon: 'receipt', run: () => pane.go('#/receipts') },
    { label: '訂閱簿', icon: 'repeat', run: () => pane.go('#/subs') },
    '-',
    { label: '匯入與匯出', icon: 'file-spreadsheet', run: () => pane.go('#/ledger/import') },
    { label: '分類與幣別', icon: 'sliders-horizontal', run: () => pane.go('#/settings/ledger') }
  ]);
/** 平板直放時鍵盤下面空著一大塊，放剛記的幾筆 */
function Latest() {
  const list = latest(5);
  return list.length ? html`<section class="lg-latest"><h3>最近記的</h3><${List}>${list.map((e) => html`<${Entry} key=${e.id} e=${e} when />`)}</${List}></section>` : null;
}
const TABS = [
  { v: 'month', label: '月份' },
  { v: 'accounts', label: '帳戶' },
  { v: 'bills', label: '要付的' }
];

export default function Ledger({ path = [], query = {} }) {
  const pane = usePane(),
    narrow = pane.size === 'narrow',
    [page, id] = path,
    known = !!PAGES[page],
    entry = page && !known ? store.get(page) : null,
    gone = page && !known && (entry?.kind !== 'expense' || entry.deletedAt);
  const sub =
      NAMES[page] || (page === 'accounts' && id && (accountOf(id)?.title || '帳戶')) || (page === 'month' && (query.cat || query.day) && (query.cat || '這一天')) || '',
    back = !!sub || !!entry || gone,
    tab = known ? page : narrow ? 'add' : 'month';
  const body = known ? (page === 'month' ? html`<${MonthPage} k=${/^\d{4}-\d{2}$/.test(id || '') ? id : undefined} query=${query} wide=${pane.width > 1040} />` : page === 'accounts' && id ? html`<${AccountPage} id=${id} />` : html`<${PAGES[page]} id=${id} query=${query} />`) : html`<${MonthPage} k=${entry && !gone ? monthKey(dateOf(entry.date)) : monthKey(today())} active=${entry?.id} wide=${pane.width > 1040} />`;
  const lost = html`<${Empty} small icon="wallet" title="這一筆不在了" text="可能已經刪掉，到垃圾桶找找看。" action=${html`<${Btn} onClick=${() => pane.go('#/ledger/month', { replace: true })}>看這個月</${Btn}>`} />`,
    close = () => pane.back();
  const extra = page === 'accounts' && id && accountOf(id) ? html`<${IconBtn} n="dots-three" label="帳戶選項" onClick=${(e) => accountMenu(e.currentTarget, id, pane)} />` : page === 'accounts' ? html`<${IconBtn} n="plus" label="新增帳戶" onClick=${() => openAccount()} />` : page === 'bills' ? html`<${IconBtn} n="plus" label="新增固定收支" onClick=${() => openBill()} />` : null;
  const tools = html`${extra}${!sub && html`<${IconBtn} n="magnifying-glass" label="搜尋" onClick=${() => pane.go('#/ledger/search')} /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => openMenu(e, pane)} />`}`,
    tabs = (list) => html`<${Seg} label="記帳" value=${tab} options=${list} onChange=${(v) => pane.go(v === 'add' ? '#/ledger' : '#/ledger/' + v, { replace: true })} />`;
  const edit = entry && !gone && html`<${Pad} key=${entry.id} entry=${entry} onDone=${close} />`,
    del = edit && html`<${IconBtn} n="trash-2" label="刪掉這一筆" onClick=${() => { remove(entry); close(); }} />`;

  const at = [page || 'add', page === 'month' ? query.cat || query.day || '' : id || ''].join('/'); // 換一頁就從最上面開始；換月份不重來
  if (narrow) {
    if (edit || gone) return html`<${Page} key=${at} title=${gone ? '記帳' : nameOf(entry)} back actions=${del} flush=${!gone} class="lg lg-padpage">${gone ? lost : edit}</${Page}>`;
    if (!page) return html`<${Page} key="add" title="記帳" actions=${tools} tabs=${tabs([{ v: 'add', label: '記一筆' }, ...TABS])} flush class="lg lg-padpage"><${Pad} /></${Page}>`;
    return html`<${Page} key=${at} title=${sub || '記帳'} back=${back} actions=${tools} tabs=${back ? undefined : tabs([{ v: 'add', label: '記一筆' }, ...TABS])} class="lg">${body}</${Page}>`;
  }
  return html`<${Page} title="記帳" actions=${tools} wide flush class="lg lg-widepage"><div class="lg-two"><aside class="lg-left" aria-label=${edit ? '改一筆' : '記一筆'}>${edit ? html`<div class="lg-edit"><${IconBtn} n="x" label="不改了" onClick=${close} /><b>改一筆</b>${del}</div>${edit}` : html`<${Pad} key="new" /><${Latest} />`}</aside><div class="lg-right" key=${at}>${back && !entry && !gone ? html`<div class="lg-back"><${IconBtn} n="caret-left" label="返回" onClick=${pane.back} /><b>${sub}</b></div>` : html`<div class="lg-tabs">${tabs(TABS)}</div>`}${gone ? lost : body}</div></div></${Page}>`;
}

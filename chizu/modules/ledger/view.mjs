// 收支管理。#/ledger 明細、/stats 分析（?v=year 一年、?v=flow 現金流）、/budget 預算與存錢目標、/fixed 固定（?t=sub 訂閱、?t=plan 分期）、/accounts 帳戶、/acc/<id> 一個帳戶、/books 共同帳本、/book/<id> 一本、#/ledger/<id> 直接打開那一筆
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, daysOf, startOfWeek, fmtDate, WEEK } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, Btn, Icon, IconBtn, Chip, Search, Empty, AreaLock, reduced } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as L from './data.mjs';
import { Entry, MonthNav, Bar, budgetSay, Due } from './parts.mjs';
import { openEntry } from './form.mjs';
import { openCats, openPrefs } from './manage.mjs';
import { openAccount, Accounts, AccountPage, shown, tintOf } from './accounts.mjs';
import { Books, BookPage, editBook } from './books.mjs';
import { Capture, importInvoices } from './capture.mjs';
import { openFund } from './funds.mjs';
import { openOne } from './subs.mjs';
import { CatLine } from './cards.mjs';
import { Gate, openSafe } from './safe.mjs';
import { lock, shut, close as closeLock, bookShut, openBookLock } from './lock.mjs';
import { Stats } from './stats.mjs';
import { Budget } from './budget.mjs';
import { Fixed, openSub } from './fixed.mjs';

const TABS = [{ v: 'list', label: '明細' }, { v: 'stats', label: '分析' }, { v: 'budget', label: '預算' }, { v: 'fixed', label: '固定' }, { v: 'accounts', label: '帳戶' }, { v: 'books', label: '共同' }], AT = ['stats', 'budget', 'fixed', 'accounts', 'books'], KEEP = ['cat', 'acc', 'project', 'tag', 'shop', 'need', 'fixed'];
export default function Ledger(p) { return shut() ? html`<${Page} class="le" title="收支管理"><${Gate} /></${Page}>` : html`<${Open} ...${p} />`; }
function Open({ path, query }) {
  const pane = usePane(), page = path[0] === 'acc' || path[0] === 'book' ? path[0] : null, tab = AT.includes(path[0]) ? path[0] : 'list', m = /^\d{4}-\d\d$/.test(query.m || '') && query.m <= L.monthKey() ? query.m : L.monthKey(), at = (t, q = {}) => { const s = new URLSearchParams(Object.entries({ ...(m !== L.monthKey() && { m }), ...q }).filter(([, x]) => x)).toString(); return '#/ledger' + (t === 'list' ? '' : '/' + t) + (s ? '?' + s : ''); };
  const keep = Object.fromEntries(KEEP.map((k) => [k, query[k]]).filter(([, v]) => v)), goM = (x) => pane.go('#/ledger' + (tab === 'list' ? '' : '/' + tab) + (() => { const s = new URLSearchParams({ ...(x !== L.monthKey() && { m: x }), ...keep }).toString(); return s ? '?' + s : ''; })(), { replace: true });
  useEffect(() => { const id = path[0]; if (!page && id && !AT.includes(id) && store.has(id)) { const o = store.peek(id); if (o.kind === 'account' || o.kind === 'lbook') { pane.go(`#/ledger/${o.kind === 'account' ? 'acc' : 'book'}/${id}`, { replace: true }); return; } pane.go(o.kind === 'fund' ? '#/ledger/budget' : '#/ledger' + (o.date && L.monthKey(o.date) !== L.monthKey() ? '?m=' + L.monthKey(o.date) : ''), { replace: true }); if (o.kind === 'expense') openEntry({ id }); else if (o.kind === 'fund') openFund(id); else if (o.kind === 'sub') (L.asOf(o) === 'fixed' ? openSub : openOne)(id); } if (query.new != null) { pane.go('#/ledger', { replace: true }); openEntry(query.new === 'in' || query.new === 'move' ? { type: query.new } : {}); } }, [path[0], query.new]);
  usePlace({ title: '收支管理', ids: [] }); const [find, setFind] = useState(false), [q, setQ] = useState(''), veil = settings.get('ledger.veil', false);
  const more = () => [{ label: veil ? '顯示金額' : '遮住金額', icon: veil ? 'eye' : 'eye-off', run: () => settings.set('ledger.veil', veil ? undefined : true) }, lock.peek().on && { label: '現在上鎖', icon: 'lock', run: closeLock }, { label: '隱私與備份', icon: 'shield-check', run: openSafe }, '-', { label: '分類', icon: 'shapes', run: () => openCats('out') }, { label: '幣別和每月從幾號算', icon: 'sliders-horizontal', run: openPrefs }, { label: '到期提醒', icon: 'bell', run: () => pane.go('#/settings/alerts') }, '-', { label: '匯入 CSV', icon: 'upload', run: () => import('./io.mjs').then((x) => x.importCSV()) }, { label: '匯入電子發票明細', icon: 'receipt', run: importInvoices }, { label: '匯出', icon: 'download', run: () => import('./export.mjs').then((x) => x.openExport()) }].filter(Boolean);
  if (page) { const o = store.get(path[1]), lockedBook = page === 'book' && bookShut(o); return html`<${Page} class="le" title=${o && !o.deletedAt ? titleOf(o) : page === 'acc' ? '帳戶' : '共同帳本'} back=${() => pane.go(page === 'acc' ? '#/ledger/accounts' : '#/ledger/books')}>${lockedBook ? html`<${Gate} say="這本帳上鎖了" onOpen=${() => openBookLock(o.id)} />` : page === 'acc' ? html`<${AccountPage} key=${path[1]} id=${path[1]} />` : html`<${BookPage} key=${path[1]} id=${path[1]} />`}</${Page}>`; }
  const add = { fixed: ['加固定', () => openSub(null, query.t === 'sub' ? { as: 'sub' } : query.t === 'plan' ? { as: 'plan' } : {})], accounts: ['加帳戶', () => openAccount()], books: ['開一本', () => editBook(null, (id) => pane.go('#/ledger/book/' + id))] }[tab] || ['記一筆', () => openEntry()], monthly = tab === 'list' || tab === 'budget' || (tab === 'stats' && !query.v);
  return html`<${Page} class="le" title="收支管理" sub=${html`<${AreaLock} area="money" />`} more=${more} actions=${html`${tab === 'list' && html`<${IconBtn} n="search" label="找收支" on=${find} onClick=${() => { setFind(!find); setQ(''); }} />`}<${Btn} kind="primary" icon="plus" onClick=${add[1]}>${tab === 'fixed' ? { sub: '加訂閱', plan: '加分期' }[query.t] || add[0] : add[0]}</${Btn}>`}
    tabs=${find && tab === 'list' ? html`<${Search} auto value=${q} onInput=${setQ} placeholder="名稱、店家、標籤、備註" /><${Btn} kind="plain" onClick=${() => { setFind(false); setQ(''); }}>取消</${Btn}>` : html`<${Seg} label="收支管理" value=${tab} options=${TABS} onChange=${(v) => pane.go(at(v), { replace: true })} />${monthly && html`<${MonthNav} m=${m} go=${goM} />`}`}>
    ${tab === 'stats' ? html`<${Stats} m=${m} v=${query.v} y=${query.y} />` : tab === 'budget' ? html`<${Budget} m=${m} />` : tab === 'fixed' ? html`<${Fixed} t=${query.t} />` : tab === 'accounts' ? html`<${Accounts} />` : tab === 'books' ? html`<${Books} />` : find && q.trim() ? html`<${Found} q=${q} />` : html`<${Records} m=${m} keep=${keep} at=${at} />`}</${Page}>`;
}

// 找的時候不分月份，全部一起找
function Found({ q }) {
  const l = L.pick({ q }), t = L.total(l); if (!l.length) return html`<${Empty} face="search" icon="search" title="找不到這樣的收支" text="換一個短一點的詞試試。" />`;
  return html`<div class="le-main"><div class="le-tags"><span class="cz-side">${l.length} 筆・支出 ${L.fmt(t.out)}${t.in ? `・收入 ${L.fmt(t.in)}` : ''}</span></div><section class="le-day"><div>${l.slice(0, 200).map((e) => html`<${Entry} key=${e.id} e=${e} day />`)}</div></section></div>`;
}
function Records({ m, keep, at }) {
  const pane = usePane(), [from, to] = L.monthSpan(m), all = L.pick({ from, to }), list = L.pick({ from, to, cat: keep.cat, account: keep.acc, project: keep.project, tag: keep.tag, shop: keep.shop, ...(keep.need && { need: keep.need === '1' }), ...(keep.fixed && { fixed: keep.fixed === '1' }), ...(keep.project && { from: undefined, to: undefined }) }), wide = pane.size === 'wide', cats = L.byCat(all).slice(0, 6), any = store.count('expense') > 0, tags = [keep.cat && L.catOf(keep.cat).name, keep.acc && titleOf(L.accOf(keep.acc) || {}), keep.project && titleOf(store.get(keep.project) || {}), keep.tag && '#' + keep.tag, keep.shop, keep.need && (keep.need === '1' ? '必要' : '想要'), keep.fixed && (keep.fixed === '1' ? '固定支出' : '浮動支出')].filter(Boolean);
  const main = html`<div class="le-main">${!tags.length && html`<${Capture} />`}${!tags.length && html`<${Sum} m=${m} list=${all} />`}${!tags.length && html`<${Accs} at=${at} />`}${!tags.length && m === L.monthKey() && html`<${Due} />`}
    ${tags.length > 0 && html`<div class="le-tags">${tags.map((t) => html`<${Chip} key=${t} on onRemove=${() => pane.go(at('list'), { replace: true })}>${t}</${Chip}>`)}${keep.acc && L.accOf(keep.acc) && html`<${Btn} size="s" kind="plain" icon="pencil-simple" onClick=${() => openAccount(keep.acc)}>改帳戶</${Btn}>`}<span class="cz-side">${L.fmt(L.total(list).out)}・${list.length} 筆</span></div>`}
    ${L.byDay(list).map(([d, l]) => { const t = L.total(l); return html`<section class="le-day" key=${d}><header><h2>${d === today() ? '今天' : fmtDate(d)}</h2><span class="sp" /><span>${[t.in && `+${L.fmt(t.in)}`, t.out && L.fmt(t.out)].filter(Boolean).join('　')}</span></header><div>${l.map((e) => html`<${Entry} key=${e.id} e=${e} />`)}</div></section>`; })}
    ${!list.length && html`<${Empty} face="empty" icon="receipt" title=${any ? (tags.length ? '這個月沒有符合的紀錄' : `${L.monthName(m)}還沒有紀錄`) : '還沒有收支紀錄'} text=${any ? '' : '在上面打「午餐 120」試試看。'} action=${!tags.length && html`<${Btn} kind="primary" icon="plus" onClick=${() => openEntry({ date: m === L.monthKey() ? today() : to })}>記一筆</${Btn}>`} />`}</div>`;
  if (!wide || !all.length) return main;
  return html`<div class="le-two">${main}<aside><${Calendar} from=${from} to=${to} list=${all} /><section class="le-card"><header><h2>花在哪裡</h2><${Btn} size="s" kind="plain" onClick=${() => pane.go(at('stats'))}>看分析</${Btn}></header>${cats.map((g) => html`<${CatLine} key=${g.cat.name} g=${g} top=${cats[0].amount} onClick=${() => pane.go(at('list', { cat: g.cat.id }), { replace: true })} />`)}</section></aside></div>`;
}

function Sum({ m, list }) {
  const pane = usePane(), t = L.total(list), b = L.budgetOf('all', m), now = m === L.monthKey();
  return html`<section class="le-sum"><div><p>${L.monthName(m)}支出</p><b>${L.fmt(t.out)}</b></div><dl><div><dt>收入</dt><dd>${L.fmt(t.in)}</dd></div><div><dt>結餘</dt><dd class=${t.net < 0 ? 'is-neg' : ''}>${L.fmt(t.net)}</dd></div></dl>
    ${b ? html`<button type="button" class="le-sum-b" onClick=${() => pane.go('#/ledger/budget' + (now ? '' : '?m=' + m))}><${Bar} b=${b} /><span>${budgetSay(b)}</span><small>預算 ${L.fmt(b.amount)}</small></button>` : now && list.length > 0 && html`<button type="button" class="le-link" onClick=${() => pane.go('#/ledger/budget')}>設這個月的預算</button>`}
    ${t.miss > 0 && html`<button type="button" class="le-link" onClick=${openPrefs}>有 ${t.miss} 筆外幣還沒設匯率，沒有算進來</button>`}</section>`;
}
function Accs({ at }) {
  const pane = usePane(), l = L.accounts(); if (!l.length) return html`<button type="button" class="le-acc0" onClick=${() => openAccount()}><${Icon} n="wallet" /><span>分開記現金、銀行、信用卡</span><b>加帳戶</b></button>`;
  return html`<div class="le-accs" role="group" aria-label="帳戶">${l.map((a) => { const b = L.balance(a); return html`<button type="button" key=${a.id} class=${'t-' + tintOf(a)} onClick=${() => pane.go(at('list', { acc: a.id }), { replace: true })}><${Icon} n=${L.accIcon(a)} /><span>${titleOf(a)}</span><b class=${b < 0 ? 'is-neg' : ''}>${shown(a, b)}</b></button>`; })}<button type="button" class="is-new" aria-label="加帳戶" onClick=${() => openAccount()}><${Icon} n="plus" /></button></div>`;
}
/** 一個月每天花多少：越多越深，點一天跳到那天 */
function Calendar({ from, to, list }) {
  const w = settings.get('week.first', 1), days = daysOf(startOfWeek(from, w), addDays(startOfWeek(to, w), 6)), by = new Map(L.byDay(list.filter((e) => e.type === 'out')).map(([d, l]) => [d, L.total(l).out])), top = Math.max(...by.values(), 1), T = today(), jump = (d) => { const i = L.byDay(list).findIndex(([x]) => x === d); document.querySelectorAll('.le-day')[i]?.scrollIntoView({ behavior: reduced.peek() ? 'auto' : 'smooth', block: 'start' }); };
  return html`<section class="le-card le-cal"><div>${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(w + i) % 7]}</span>`)}${days.map((d) => { const v = by.get(d) || 0; return d < from || d > to ? html`<i key=${d} />` : html`<button type="button" key=${d} disabled=${!v} class=${d === T ? 'is-today' : ''} style=${{ '--p': v ? 10 + Math.round(Math.sqrt(v / top) * 62) + '%' : '0%' }} aria-label=${`${fmtDate(d)}${v ? '，' + L.fmt(v) : ''}`} title=${v ? L.fmt(v) : ''} onClick=${() => jump(d)}>${+d.slice(8)}</button>`; })}</div></section>`;
}

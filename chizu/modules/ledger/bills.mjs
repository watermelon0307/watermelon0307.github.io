// 要付的：等你確認、接下來三十天（帳單、訂閱、卡費照日期排）、固定收支的清單。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtRelDay, fmtShort, today } from '../../core/time.mjs';
import { Btn, Card, DateField, Empty, Field, Icon, Input, List, Row, Section, Seg, Select, confirm, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { subs } from '../subs/data.mjs';
import { accountChoices, base, bills, cats, myCats, saveBill } from './data.mjs';
import { catIcon, guessCategory } from './cats.mjs';
import { CYCLES, ONCE, cycleOf } from './cycles.mjs';
import { dueIn } from './due.mjs';
import { money, num, work } from './money.mjs';
import { ahead, pending } from './plan.mjs';
import { Waiting } from './month.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KNOWN = [
  ['房租', 'house'],
  ['水費', 'droplet'],
  ['電費', 'plug-zap'],
  ['瓦斯', 'flame'],
  ['電話費', 'phone'],
  ['網路費', 'wifi'],
  ['管理費', 'house'],
  ['保險', 'umbrella'],
  ['薪水', 'banknote']
];
function Form({ b, close }) {
  const [x, setX] = useState({
      title: b?.title || '',
      type: b?.type || 'out',
      amount: b?.amount == null ? '' : String(b.amount),
      cycle: b?.cycle || 'month',
      next: b?.next || today(),
      category: b?.category || '',
      account: b?.account || '',
      toAccount: b?.toAccount || 'bank',
      remind: b?.remind ?? 1,
      note: b?.note || ''
    }),
    [bad, setBad] = useState(''),
    put = (p) => {
      setBad('');
      setX((o) => ({ ...o, ...p }));
    };
  const name = (title) =>
    put({
      title,
      ...(!b && { type: /薪水|薪資|津貼|租金收入/.test(title) ? 'in' : x.type }),
      ...(!b && !x.picked && { category: guessCategory(title, /薪水|薪資/.test(title) ? 'in' : x.type, myCats()) || x.category })
    });
  const save = () => {
    try {
      const amount = x.amount.trim() ? work(x.amount) : null;
      if (x.amount.trim() && !(amount > 0)) throw new Error('金額要是大於 0 的數字；每次不一樣就留空');
      const o = saveBill(
        {
          title: x.title,
          type: x.type,
          amount,
          cycle: x.cycle,
          next: x.next,
          category: x.type === 'transfer' ? null : x.category || null,
          account: x.account || null,
          toAccount: x.type === 'transfer' ? x.toAccount : null,
          remind: x.remind,
          note: x.note,
          currency: b?.currency || base(),
          off: false
        },
        b?.id
      );
      toast(b ? '改好了' : o.cycle === 'once' ? `記下了，到期前會提醒你` : `到了${fmtRelDay(o.next)}會問你`, { icon: 'check', undo: !!b });
      close(o.id);
    } catch (e) {
      setBad(e.message);
    }
  };
  const drop = async () => {
    if (await confirm({ title: `刪掉「${b.title}」？`, text: '記過的帳會留著，之後不再提醒。', ok: '刪掉', danger: true })) {
      store.remove([b.id], { label: `刪掉「${b.title}」` });
      toast('刪掉了', { undo: true });
      close();
    }
  };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Field} label="名稱" error=${bad}><${Input} value=${x.title} placeholder="房租、電話費、薪水" onInput=${name} />${!b && !x.title && html`<div class="lg-chips">${KNOWN.map(([n]) => html`<${Btn} key=${n} size="s" onClick=${() => name(n)}>${n}</${Btn}>`)}</div>`}</${Field}>
    <${Seg} block label="收支" value=${x.type} options=${[{ v: 'out', label: '要付的' }, { v: 'in', label: '會收到的' }, { v: 'transfer', label: '轉帳' }]} onChange=${(type) => put({ type, category: '' })} />
    <div class="lg-pair"><${Field} label="金額" hint="每次不一樣就留空"><${Input} inputmode="decimal" value=${x.amount} placeholder="每次問我" onInput=${(amount) => put({ amount })} /></${Field}><${Field} label="多久一次"><${Select} label="多久一次" value=${x.cycle} options=${[...CYCLES, ONCE].map((c) => ({ v: c.v, label: c.label }))} onChange=${(cycle) => put({ cycle })} /></${Field}></div>
    <div class="lg-pair"><${Field} label=${x.cycle === 'once' ? '最晚哪天' : '下一次'}><${DateField} value=${x.next} clear=${false} onChange=${(next) => put({ next })} /></${Field}><${Field} label="提醒"><${Select} label="提醒" value=${x.remind} options=${[{ v: 0, label: '當天' }, { v: 1, label: '前一天' }, { v: 3, label: '三天前' }, { v: 7, label: '一週前' }]} onChange=${(remind) => put({ remind })} /></${Field}></div>
    <div class="lg-pair"><${Field} label=${x.type === 'transfer' ? '從' : '帳戶'}><${Select} label="帳戶" value=${x.account} options=${[{ v: '', label: '不分帳戶' }, ...accountChoices().map((a) => ({ v: a.id, label: a.title }))]} onChange=${(account) => put({ account })} /></${Field}>${x.type === 'transfer' ? html`<${Field} label="到"><${Select} label="轉到" value=${x.toAccount} options=${accountChoices().map((a) => ({ v: a.id, label: a.title }))} onChange=${(toAccount) => put({ toAccount })} /></${Field}>` : html`<${Field} label="分類"><${Select} label="分類" value=${x.category} options=${[{ v: '', label: '記的時候再選' }, ...cats(x.type).map((c) => ({ v: c.name, label: c.name }))]} onChange=${(category) => put({ category, picked: true })} /></${Field}>`}</div>
    <${Btn} type="submit" kind="primary" size="l" block>${b ? '存好' : '新增'}</${Btn}>${b && html`<div class="lg-ends">${b.cycle !== 'once' && html`<${Btn} kind="plain" icon=${b.off ? 'play' : 'pause'} onClick=${() => { store.update(b.id, b.off ? { off: false, next: b.next < today() ? today() : b.next, wait: [] } : { off: true, wait: [] }, { label: b.off ? '重新開始' : '先停一陣子' }); toast(b.off ? '又開始了' : '先停了，不會再問你', { undo: true }); close(); }}>${b.off ? '重新開始' : '先停一陣子'}</${Btn}>`}<${Btn} kind="plain" icon="trash-2" onClick=${drop}>刪掉</${Btn}></div>`}</form>`;
}
export const openBill = (b) => sheet(({ close }) => html`<${Form} b=${b} close=${close} />`, { title: b ? (b.cycle === 'once' ? '改帳單' : '改固定收支') : '新增固定收支', size: 's' }).done;

/** 接下來要付的，照日子排成一條 */
export function Timeline({ list, onPick }) {
  const by = new Map();
  for (const d of list) (by.get(d.date) || by.set(d.date, []).get(d.date)).push(d);
  const t = today();
  return html`<ol class="lg-line2">${[...by].map(([date, l]) => html`<li key=${date}><time datetime=${date}><b>${+date.slice(8)}</b><small>${fmtShort(date).split('/')[0]} 月</small></time><div>${l.map((d) => html`<button type="button" key=${d.key} onClick=${() => onPick(d)}><${Icon} n=${d.icon || (d.what === 'bill' ? catIcon(d.category, d.type, myCats()) : 'repeat')} size=${20} /><span><b>${d.title}</b><small>${dueIn(date, t)}${d.item?.quit ? '・想取消' : ''}</small></span><em class="lg-n">${d.amount ? (d.type === 'in' ? '+' : '') + (d.currency === base() ? num(d.amount) : money(d.amount, d.currency)) : ''}</em></button>`)}</div></li>`)}</ol>`;
}
export function BillsPage() {
  const pane = usePane(),
    wait = pending(),
    next = ahead(30),
    list = bills(),
    n = subs().filter((s) => !s.off).length,
    sum = next.filter((d) => d.type !== 'in' && d.currency === base()).reduce((s, d) => s + (d.amount || 0), 0),
    open = (d) => pane.go(d.what === 'sub' ? '#/subs/' + d.id : d.what === 'card' ? '#/ledger/accounts/' + d.id : '#/ledger/bills'),
    early = async (d) => {
      if (d.what !== 'bill') return open(d);
      openBill(d.item.kind ? d.item : store.peek(d.id));
    };
  if (!wait.length && !next.length && !list.length) return html`<${Empty} icon="calendar-days" title="沒有固定要付的錢" text="房租、電話費、薪水這種每個月都有的，加進來之後到了日子會問你一聲。" action=${html`<${Btn} icon="plus" onClick=${() => openBill()}>新增固定收支</${Btn}>`} />`;
  return html`<div class="lg-bills">${wait.length > 0 && html`<${Section} title="等你確認"><${Card}><${Waiting} list=${wait} /></${Card}></${Section}>`}
    <${Section} title="接下來 30 天" note=${sum ? `共 ${money(sum, base())}` : undefined}>${next.length ? html`<${Card}><${Timeline} list=${next} onPick=${early} /></${Card}>` : html`<p class="lg-hint">這段時間沒有要付的。</p>`}</${Section}>
    <${Section} title="固定收支" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openBill()}>新增</${Btn}>`}><${Card}><${List}>${list.filter((b) => b.cycle !== 'once').map((b) => html`<${BillRow} key=${b.id} b=${b} />`)}<${Row} class="lg-row" icon="repeat" title="訂閱簿" sub=${n ? `${n} 個訂閱` : '影音、軟體、會員的自動扣款'} meta=${html`<${Icon} n="caret-right" size=${16} />`} href="#/subs" /></${List}></${Card}></${Section}>
    ${list.some((b) => b.cycle === 'once') && html`<${Section} title="只付一次的"><${Card}><${List}>${list.filter((b) => b.cycle === 'once').map((b) => html`<${BillRow} key=${b.id} b=${b} />`)}</${List}></${Card}></${Section}>`}</div>`;
}
const whenPay = (b) => (b.off ? '停著' : b.cycle === 'once' ? `最晚 ${fmtShort(b.next)}（${dueIn(b.next, today())}）` : `${cycleOf(b.cycle).label}・下一次 ${fmtShort(b.next)}`);
const BillRow = ({ b }) => html`<${Row} class="lg-row" icon=${b.type === 'transfer' ? 'arrow-left-right' : catIcon(b.category, b.type, myCats())} title=${b.title} sub=${whenPay(b)} meta=${html`<span class=${b.type === 'in' ? 'lg-n is-in' : 'lg-n'}>${b.amount ? (b.type === 'in' ? '+' : '') + num(b.amount) : ''}</span>`} onClick=${() => openBill(b)} />`;

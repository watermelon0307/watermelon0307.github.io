// 一張收據：左邊原圖、右邊讀到的內容。改了就存，核對好按一下變成支出。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import {
  Btn,
  Card,
  Chip,
  DateField,
  Empty,
  Field,
  IconBtn,
  Img,
  Input,
  List,
  Page,
  Row,
  Section,
  Select,
  Spinner,
  confirm,
  cx,
  lightbox,
  menu,
  pickDate,
  pickFiles,
  toast
} from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { accountChoices, accountName, cats, ensureAccount, nameOf } from '../ledger/data.mjs';
import { dueIn } from '../ledger/due.mjs';
import { money, nameOf as curName, num, work } from '../ledger/money.mjs';
import { TERMS, edit, imageOf, keep, receiptOf, sumOf, toExpense } from './data.mjs';

const FROM = { qr: '從電子發票的 QR 讀到', text: '從圖上的字讀到，核對一下', ai: '看圖讀到，核對一下' };
function Items({ r }) {
  const list = r.items || [],
    set = (i, p) => edit(r.id, { items: list.map((x, k) => (k === i ? { ...x, ...p } : x)) }),
    sum = sumOf(r),
    gap = r.total > 0 && list.length ? Math.round((r.total - sum) * 100) / 100 : 0;
  return html`<div class="rc-items">${list.map((x, i) => html`<div key=${i}><${Input} value=${x.name} placeholder="品名" aria-label="品名" onChange=${(name) => set(i, { name })} />${x.qty > 1 ? html`<small>×${num(x.qty)}</small>` : html`<small></small>`}<${Input} inputmode="decimal" value=${String(x.price ?? '')} aria-label=${`${x.name || '這一項'}的金額`} onChange=${(v) => set(i, { price: work(v) || 0 })} /><${IconBtn} n="x" size="s" label=${`拿掉${x.name || '這一項'}`} onClick=${() => edit(r.id, { items: list.filter((_, k) => k !== i) })} /></div>`)}<div class="rc-items-f"><${Btn} size="s" kind="plain" icon="plus" onClick=${() => edit(r.id, { items: [...list, { name: '', qty: 1, price: 0 }] })}>加一項</${Btn}>${list.length > 0 && html`<span class=${cx('lg-hint', Math.abs(gap) >= 1 && 'is-off')}>${Math.abs(gap) < 1 ? `加起來 ${num(sum)}，對得上` : `加起來 ${num(sum)}，和總額差 ${num(Math.abs(gap))}`}</span>`}</div></div>`;
}
/** 保固、退貨期限：常用的點一下，從收據日期算 */
function Term({ r, k, name, field }) {
  const from = r.date || today(),
    date = r[field],
    put = (d) => {
      edit(r.id, { [field]: d }, d ? `設定${name}` : `拿掉${name}`);
      if (d) toast(d < today() ? '這個日期已經過了' : '到期前會提醒你', { undo: true, icon: 'bell' });
    };
  return html`<${Field} label=${name}>${date ? html`<div class="rc-term"><span>${date.replaceAll('-', '/')}<small>${date >= today() ? dueIn(date, today()) : '已經過了'}</small></span><${IconBtn} n="x" size="s" label=${`拿掉${name}`} onClick=${() => put(null)} /></div>` : html`<div class="lg-chips">${TERMS[k].map(([label, f]) => html`<${Chip} key=${label} onClick=${() => put(f(from))}>${label}</${Chip}>`)}<${Chip} icon="calendar-days" onClick=${async (e) => { const d = await pickDate(e.currentTarget, null, { clear: false }); if (d) put(d); }}>選日期</${Chip}></div>`}</${Field}>`;
}
export function ReceiptPage({ id, busy, onRead }) {
  const pane = usePane(),
    r = receiptOf(id);
  if (!r) return html`<${Page} title="收據箱" back class="lg rc"><${Empty} small icon="receipt" title="這張收據不在了" text="可能已經刪掉，到垃圾桶找找看。" action=${html`<${Btn} onClick=${() => pane.go('#/receipts', { replace: true })}>看收據箱</${Btn}>`} /></${Page}>`;
  const img = imageOf(r),
    e = r.expenseId && store.get(r.expenseId),
    logged = e && !e.deletedAt,
    set = (p) => edit(id, p),
    go = () => {
      try {
        toExpense(id);
        toast('記成支出了', { undo: true, icon: 'check' });
      } catch (x) {
        toast(x.message, { tone: 'bad' });
      }
    },
    drop = async () => {
      if (await confirm({ title: '刪掉這張收據？', text: logged ? '記好的那筆帳會留著。' : '30 天內在垃圾桶找得回來。', ok: '刪掉', danger: true })) {
        store.remove([id], { label: '刪掉收據' });
        toast('刪掉了', { undo: true });
        pane.back();
      }
    };
  const swap = async () => {
      const [f] = await pickFiles({ accept: 'image/*' });
      if (f) {
        const file = { id: await blobs.put(f, { name: f.name || '收據.jpg' }), name: f.name || '收據.jpg', mime: f.type || 'image/jpeg', size: f.size };
        edit(id, { files: [file] }, '換收據的圖');
        toast(img ? '換好了' : '圖加上了', { undo: true, icon: 'check' });
      }
    },
    more = (ev) =>
      menu(ev.currentTarget, [
        ...(img ? [{ label: '再讀一次', icon: 'refresh-cw', run: onRead }] : []),
        { label: img ? '換一張圖' : '加上照片', icon: 'image', run: swap },
        ...(r.state === 'new'
          ? [
              {
                label: '不記帳，只收著',
                icon: 'archive',
                run: () => {
                  keep(id);
                  toast('收好了', { undo: true });
                }
              }
            ]
          : []),
        '-',
        { label: '刪掉', icon: 'trash-2', danger: true, run: drop }
      ]);
  const wide = pane.size !== 'narrow',
    main = html`<${Btn} kind="primary" size="l" block disabled=${!(r.total > 0) || !!busy} onClick=${go}>${r.total > 0 ? `記成支出 ${money(r.total, r.currency)}` : '填了總額就能記'}</${Btn}>`;
  return html`<${Page} key=${id} title=${r.shop || (r.state === 'new' ? '核對收據' : '收據')} back actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />`} foot=${!logged && !wide && main} class="lg rc"><div class=${cx('rc-one', img && 'has-pic', pane.width > 720 && 'is-wide')}>
    ${img && html`<button type="button" class="rc-big" aria-label="放大看" onClick=${() => lightbox(r.files.map((f) => ({ blobId: f.id, caption: r.shop })))}><${Img} id=${img} alt="收據原圖" /></button>`}
    <div class="rc-form">${busy ? html`<p class="rc-busy" role="status"><${Spinner} size=${16} />${busy}…</p>` : r.readBy && r.state === 'new' ? html`<p class="lg-hint">${FROM[r.readBy] || ''}${r.missing > 0 ? `，還有 ${r.missing} 項沒讀到` : ''}</p>` : null}
      <${Field} label="店家"><${Input} value=${r.shop || ''} placeholder="店名" onChange=${(shop) => set({ shop })} /></${Field}>
      <div class="lg-pair"><${Field} label="總額"><${Input} class="rc-total" inputmode="decimal" value=${r.total ? String(r.total) : ''} placeholder="0" end=${r.currency === 'TWD' ? '元' : curName(r.currency)} onChange=${(v) => { const n = work(v); set({ total: n > 0 ? n : null }); }} /></${Field}><${Field} label="日期"><${DateField} value=${r.date} clear=${false} placeholder="哪一天" onChange=${(date) => set({ date })} /></${Field}></div>
      <div class="lg-pair"><${Field} label="分類"><${Select} label="分類" value=${r.category || ''} options=${[{ v: '', label: '還沒選' }, ...cats('out').map((c) => ({ v: c.name, label: c.name }))]} onChange=${(category) => set({ category: category || null })} /></${Field}><${Field} label="付款"><${Select} label="付款帳戶" value=${r.account || ''} options=${[{ v: '', label: '不分帳戶' }, ...accountChoices().map((a) => ({ v: a.id, label: a.title }))]} onChange=${(v) => set({ account: v ? ensureAccount(v) : null })} /></${Field}></div>
      <${Field} label="品項"><${Items} r=${r} /></${Field}>
      ${logged ? html`<${Card}><${List}><${Row} class="lg-row" icon="wallet" title=${nameOf(e)} sub=${`記在 ${fmtShort(e.date)}${e.account ? `・${accountName(e.account)}` : ''}`} meta=${html`<span class="lg-n">${num(e.split?.total ?? e.amount)}</span>`} onClick=${() => pane.go('#/ledger/' + e.id)} /></${List}></${Card}>` : wide && main}
      <${Section} title="保固與退貨"><div class="rc-terms"><${Term} r=${r} k="warranty" name="保固到" field="warrantyUntil" /><${Term} r=${r} k="return" name="退貨期限" field="returnUntil" /></div></${Section}>
      ${r.invoice && html`<p class="lg-hint">發票 ${r.invoice}${r.seller ? `・統編 ${r.seller}` : ''}</p>`}</div></div></${Page}>`;
}

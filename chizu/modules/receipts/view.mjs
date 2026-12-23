// 收據箱：一面收據牆。還沒核對的在前面，點開看原圖、改內容、記成支出。
import { html, signal, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Img, Page, Search, Seg, cx, loadCSS, menu, pickFiles, prompt, toast, useFileDrop, useMore } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { has } from '../../core/find.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { base } from '../ledger/data.mjs';
import { money, num } from '../ledger/money.mjs';
import { dueIn } from '../ledger/due.mjs';
import { addInvoice, addReceipt, covered, fill, fresh, imageOf, receiptOf, receipts } from './data.mjs';
import { canScan, fromText, readReceipt } from './read.mjs';
import { readInvoice } from './einvoice.mjs';
import { ReceiptPage } from './detail.mjs';

loadCSS(new URL('../ledger/style.css', import.meta.url).href);
/** 正在讀的：收據 id → 現在在做什麼 */
export const reading = signal({});
const step = (id, text) => {
  const o = { ...reading.peek() };
  if (text) o[id] = text;
  else delete o[id];
  reading.value = o;
};
export async function read(id) {
  const r = receiptOf(id),
    img = r && imageOf(r);
  if (!img) return;
  step(id, '開始讀');
  try {
    const x = await readReceipt(img, { onStep: (t) => step(id, t) });
    if (x.by === 'none') toast(x.why ? `讀不出來：${x.why}` : '讀不出來，對著圖自己填一下就好', { icon: 'receipt' });
    else fill(id, x);
  } catch (e) {
    toast('讀到一半停了：' + e.message, { tone: 'bad' });
  } finally {
    step(id, null);
  }
}
export async function take(files, pane) {
  try {
    const made = [];
    for (const f of files) made.push(await addReceipt([f]));
    if (!made.length) return;
    if (made.length === 1) pane.go('#/receipts/' + made[0].id);
    else toast(`放進 ${made.length} 張，正在一張一張讀`, { icon: 'receipt' });
    for (const r of made) await read(r.id);
  } catch (e) {
    toast(e.message, { tone: 'bad' });
  }
}
const shoot = async (pane, capture) => {
  const l = await pickFiles({ accept: 'image/*', multiple: !capture, ...(capture && { capture: 'environment' }) });
  if (l.length) take([...l], pane);
};
async function scan(pane) {
  const { scanInvoice } = await import('./scan.mjs'),
    x = await scanInvoice();
  if (x) pane.go('#/receipts/' + addInvoice(x).id);
}
async function paste(pane) {
  const text = await prompt({ title: '貼上收據的文字', placeholder: '店名、品項、總計，或電子發票 QR 的內容', multiline: true, ok: '讀出來' });
  if (!text?.trim()) return;
  const x = readInvoice(text.split('\n')) || (await fromText(text));
  if (!x) return toast('這段文字裡看不出總額', { tone: 'bad' });
  pane.go('#/receipts/' + addInvoice({ invoice: '', ...x }).id);
}

function Paper({ r, open }) {
  const img = imageOf(r),
    busy = reading.value[r.id];
  return html`<button type="button" class=${cx('rc-card', r.state === 'new' && 'is-new')} onClick=${open}><span class="rc-pic">${img ? html`<${Img} id=${img} alt="" />` : html`<span class="rc-slip"><b>${r.shop || '電子發票'}</b>${(r.items || []).slice(0, 5).map((i, k) => html`<i key=${k}><span>${i.name}</span><span>${num(i.price)}</span></i>`)}</span>`}</span><span class="rc-meta"><b>${r.shop || (r.state === 'new' ? '還沒核對' : '收據')}</b><span>${r.total ? (r.currency === base() ? num(r.total) : money(r.total, r.currency)) : ''}</span></span><small>${busy || (r.state === 'new' ? '等你核對' : r.date ? fmtShort(r.date) : '')}</small></button>`;
}
const WHAT = { warranty: '保固', return: '可以退' };
export default function Receipts({ path = [], query = {} }) {
  const pane = usePane(),
    root = useRef(),
    [tab, setTab] = useState('all'),
    [q, setQ] = useState(''),
    [find, setFind] = useState(false),
    [qr, setQr] = useState(false),
    all = receipts(),
    wait = fresh(all),
    kept = covered(all),
    t = today();
  useEffect(() => {
    canScan().then(setQr);
  }, []);
  useEffect(() => {
    if (query.add) {
      pane.go('#/receipts', { replace: true });
      shoot(pane);
    }
  }, [query.add]);
  const over = useFileDrop(root, { onFiles: (l) => take([...l], pane) }),
    list = useMemo(
      () =>
        all.filter(
          (r) =>
            (tab === 'all' || r.state === 'new') &&
            (!q.trim() || has([r.shop, r.title, r.invoice, r.note, r.text, String(r.total || ''), ...(r.items || []).map((i) => i.name)], q))
        ),
      [all, tab, q]
    ),
    sorted = useMemo(() => [...list.filter((r) => r.state === 'new'), ...list.filter((r) => r.state !== 'new')], [list]),
    [n, marker] = useMore(sorted.length, 60);
  usePlace(path[0] ? { title: receiptOf(path[0])?.shop || '收據', ids: [path[0]] } : { title: '收據箱', ids: sorted.slice(0, 30).map((r) => r.id) });
  if (path[0]) return html`<${ReceiptPage} id=${path[0]} busy=${reading.value[path[0]]} onRead=${() => read(path[0])} />`;
  const more = (e) =>
      menu(e.currentTarget, [
        { label: '貼上文字', icon: 'clipboard-text', run: () => paste(pane) },
        { label: '記帳', icon: 'wallet', run: () => pane.go('#/ledger') }
      ]),
    actions = html`${all.length > 6 && html`<${IconBtn} n="magnifying-glass" label="搜尋" on=${find} onClick=${() => { setFind(!find); setQ(''); }} />`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />`;
  const add = html`<div class="rc-add"><${Btn} kind="primary" size="l" icon="camera" onClick=${() => shoot(pane, true)}>拍收據</${Btn}><${Btn} size="l" icon="image" onClick=${() => shoot(pane)}>選圖片</${Btn}>${qr && html`<${Btn} size="l" icon="qr-code" onClick=${() => scan(pane)}>掃發票</${Btn}>`}</div>`;
  if (!all.length) return html`<${Page} title="收據箱" actions=${actions} class="lg rc"><div ref=${root}><${Empty} art=${html`<${Chizu} state="work" size=${128} label="" />`} title="收據拍一張就能丟掉了" text="店名、日期、金額會幫你讀出來，核對後記成支出。保固和退貨期限也能提醒。" action=${add} /></div></${Page}>`;
  return html`<${Page} key="wall" title="收據箱" actions=${actions} class="lg rc"><div ref=${root} class=${cx('rc-root', over && 'is-over')}>${add}
    ${find && html`<${Search} value=${q} auto placeholder="店名、品項、發票號碼" onInput=${setQ} />`}
    ${kept.length > 0 && !q && html`<div class="rc-kept">${kept.slice(0, 6).map((k) => html`<button type="button" key=${k.r.id + k.what} onClick=${() => pane.go('#/receipts/' + k.r.id)}><${Icon} n=${k.what === 'warranty' ? 'shield-check' : 'undo-2'} size=${18} /><span>${k.r.shop || k.r.title}</span><small>${WHAT[k.what]}到 ${k.date.slice(0, 4) === t.slice(0, 4) ? fmtShort(k.date) : k.date.replaceAll('-', '/')}${dueSoon(k.date, t) ? `・${dueIn(k.date, t)}` : ''}</small></button>`)}</div>`}
    ${wait.length > 0 && wait.length < all.length && html`<${Seg} size="s" label="看哪些" value=${tab} options=${[{ v: 'all', label: '全部' }, { v: 'new', label: `還沒核對 ${wait.length}` }]} onChange=${setTab} />`}
    ${sorted.length ? html`<div class="rc-wall">${sorted.slice(0, n).map((r) => html`<${Paper} key=${r.id} r=${r} open=${() => pane.go('#/receipts/' + r.id)} />`)}</div>${marker}` : html`<${Empty} small icon="receipt" title=${q ? '沒有找到' : '都核對好了'} />`}</div></${Page}>`;
}
const dueSoon = (d, t) => d <= new Date(Date.parse(t) + 30 * 864e5).toISOString().slice(0, 10);

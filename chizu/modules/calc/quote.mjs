// 報價單：左邊填，右邊就是客戶會看到的那一頁。
import { html, useState, useMemo, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Input, Area, Select, Seg, Field, DateField, Stepper, ColorDots, Empty, List, Section, menu, sheet, toast, pickFiles, download, useSize, cx } from '../../core/ui.mjs';
import { CURRENCIES } from '../../calc/units.mjs';
import { printHTML } from '../../fmt/print.mjs';
import { Num } from './parts.mjs';
import { money } from './money.mjs';
import { STATUS, TAX_MODES, blankItem, newQuote, copyQuote, quoteTotals, quoteName } from './quote-data.mjs';
import { quoteHTML, quotePage, quoteExcel, fileName, PAGE } from './quote-doc.mjs';
import { QuoteRow } from './sums.mjs';

const TINT_DOTS = [['#d9a441', '起司黃'], ['#d98c4a', '焦糖'], ['#c46a78', '莓紅'], ['#8d74b8', '芋紫'], ['#5e93b8', '海藍'], ['#7fa05c', '抹茶'], ['#6b6259', '石灰']];
const PARTY = [['name', '名稱'], ['contact', '聯絡人'], ['taxId', '統一編號'], ['phone', '電話'], ['email', 'Email'], ['address', '地址']];

// ---------- 成品 ----------
/** 紙照 A4 的寬度排好，再整張縮放，畫面上看到的換行跟印出來一樣。放在 shadow 裡，樣式不會互相影響。 */
function Sheet({ q, logo }) {
  const box = useRef(), paper = useRef(), size = useSize(box), k = size.w / 794, [high, setHigh] = useState(1123), page = useMemo(() => quoteHTML(q, { logo }), [q, logo]);
  useLayoutEffect(() => {
    const root = paper.current.shadowRoot || paper.current.attachShadow({ mode: 'open' }); root.innerHTML = `<div style="padding:68px 64px 60px;background:#fff">${page}</div>`;
    setHigh(Math.max(1123, root.lastElementChild.offsetHeight));
  }, [page]);
  return html`<div class="calc-a4" ref=${box} role="img" aria-label="報價單成品" style=${{ height: (k ? high * k : 400) + 'px' }}><div ref=${paper} style=${{ transform: `scale(${k})` }} /></div>`;
}

// ---------- 填寫 ----------
function Party({ value = {}, onChange, first }) {
  const [open, setOpen] = useState(PARTY.slice(1).some(([k]) => value[k])), put = (k) => (v) => onChange({ ...value, [k]: v });
  return html`<div class="calc-party"><${Input} value=${value.name || ''} onInput=${put('name')} placeholder=${first} aria-label=${first} />${open ? html`<div>${PARTY.slice(1).map(([k, name]) => html`<label key=${k} class=${k === 'address' ? 'is-full' : ''}><span>${name}</span><${Input} value=${value[k] || ''} onInput=${put(k)} inputmode=${k === 'phone' ? 'tel' : k === 'email' ? 'email' : k === 'taxId' ? 'numeric' : undefined} /></label>`)}</div>` : html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => setOpen(true)}>聯絡人、統編、地址</${Btn}>`}</div>`;
}
function Item({ item, total, currency, put, onMenu }) {
  const [note, setNote] = useState(!!item.note);
  return html`<li class="calc-item"><div class="calc-item-n"><${Input} value=${item.name} onInput=${(name) => put({ name })} placeholder="品項" aria-label="品項" /><${IconBtn} n="ellipsis" label="這一項" size="s" onClick=${(e) => onMenu(e, { note, showNote: () => setNote(true) })} /></div>
    ${note && html`<${Area} rows=${1} max=${140} value=${item.note} onInput=${(t) => put({ note: t })} placeholder="補充說明" aria-label="補充說明" />`}
    <div class="calc-item-m"><${Num} label="數量" value=${item.qty} onChange=${(qty) => put({ qty })} /><${Input} class="calc-unit" value=${item.unit} onInput=${(unit) => put({ unit })} placeholder="單位" aria-label="單位" /><i>×</i><${Num} label="單價" value=${item.price} onChange=${(price) => put({ price })} placeholder="單價" /><b>${money(total, currency)}</b></div></li>`;
}
function Form({ q, put }) {
  const t = quoteTotals(q), items = q.items || [], setItems = (list, merge) => put({ items: list }, merge), company = (from) => { put({ from }, true); settings.set('calc.company', from); }, habit = (patch) => { put(patch, true); settings.set('calc.quote.habits', (h) => ({ ...h, ...patch })); };
  const itemMenu = (i) => (e, { note, showNote }) => { const move = (d) => { const list = [...items]; [list[i], list[i + d]] = [list[i + d], list[i]]; setItems(list); }; menu(e, [!note && { label: '加補充說明', icon: 'text', run: showNote }, { label: '再加一個一樣的', icon: 'copy', run: () => setItems([...items.slice(0, i + 1), blankItem({ ...items[i], id: undefined, ...{ id: blankItem().id } }), ...items.slice(i + 1)]) }, i > 0 && { label: '往上', icon: 'chevron-up', run: () => move(-1) }, i < items.length - 1 && { label: '往下', icon: 'chevron-down', run: () => move(1) }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => setItems(items.filter((_, k) => k !== i)) }]); };
  const addLogo = async () => { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (f) company({ ...q.from, logo: await blobs.put(f, { name: f.name }) }); };
  return html`<div class="calc-form"><${Section} title="給誰"><${Party} value=${q.client} first="客戶或公司名稱" onChange=${(client) => put({ client }, true)} /></${Section}>
    <${Section} title="品項"><ul class="calc-items">${items.map((it, i) => html`<${Item} key=${it.id} item=${it} total=${t.lines[i]} currency=${q.currency} put=${(patch) => setItems(items.map((x) => (x.id === it.id ? { ...x, ...patch } : x)), true)} onMenu=${itemMenu(i)} />`)}</ul><${Btn} icon="plus" onClick=${() => setItems([...items, blankItem()])}>加一項</${Btn}>
      <dl class="calc-total"><div><dt>折扣</dt><dd><${Num} label="折扣" value=${q.discount?.value ?? 0} onChange=${(v) => put({ discount: { ...q.discount, value: v || 0 } }, true)} /><${Seg} size="s" label="折扣怎麼算" value=${q.discount?.kind || 'percent'} options=${[{ v: 'percent', label: '%' }, { v: 'amount', label: '元' }]} onChange=${(kind) => put({ discount: { ...q.discount, kind } })} /></dd></div>
        <div><dt>稅</dt><dd>${q.tax?.mode !== 'none' && html`<${Num} label="稅率" value=${q.tax?.rate ?? 5} onChange=${(rate) => put({ tax: { ...q.tax, rate: rate || 0 } }, true)} end="%" />`}<${Select} size="s" label="稅怎麼算" value=${q.tax?.mode || 'add'} options=${TAX_MODES} onChange=${(mode) => put({ tax: { ...q.tax, mode } })} /></dd></div><div class="is-total"><dt>總計</dt><dd>${money(t.total, q.currency)}</dd></div></dl></${Section}>
    <${Section} title="這張單"><div class="cz-form"><${Field} label="名稱"><${Input} value=${q.title} onInput=${(title) => put({ title }, true)} placeholder="例如：官網改版" /></${Field}><div class="cz-form-2"><${Field} label="日期"><${DateField} value=${q.date} clear=${false} onChange=${(date) => date && put({ date })} /></${Field}><${Field} label="單號"><${Input} value=${q.no} onInput=${(no) => put({ no }, true)} /></${Field}><${Field} label="有效"><${Stepper} label="有效幾天" value=${q.validDays} min=${0} max=${365} unit="天" onChange=${(validDays) => put({ validDays }, true)} /></${Field}><${Field} label="幣別"><${Select} label="幣別" value=${q.currency} options=${CURRENCIES.map((c) => ({ v: c.code, label: c.name, sub: c.code }))} onChange=${(currency) => put({ currency })} /></${Field}></div>
      <${Field} label="說明"><${Area} rows=${2} max=${240} value=${q.terms} onInput=${(terms) => habit({ terms })} placeholder="包含幾次修改、多久交件" /></${Field}><${Field} label="付款方式"><${Area} rows=${2} max=${240} value=${q.pay} onInput=${(pay) => habit({ pay })} placeholder="訂金幾成、匯款帳號" /></${Field}></div></${Section}>
    <${Section} title="我的公司" note="填一次就記住"><${Party} value=${q.from} first="公司或自己的名字" onChange=${company} /><div class="calc-brand">${q.from?.logo ? html`<${Btn} size="s" kind="plain" icon="x" onClick=${() => company({ ...q.from, logo: null })}>拿掉標誌</${Btn}>` : html`<${Btn} size="s" icon="image" onClick=${addLogo}>放標誌</${Btn}>`}<${ColorDots} value=${q.tint} colors=${TINT_DOTS} onChange=${(tint) => habit({ tint })} /></div></${Section}></div>`;
}

async function logoData(id) { if (!id) return null; const b = await blobs.blob(id).catch(() => null); return b ? new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(b); }) : null; }
function Editor({ q }) {
  const pane = usePane(), wide = pane.width >= 900, [tab, setTab] = useState('form'), [busy, setBusy] = useState(false), [logo, setLogo] = useState(null), put = (patch, merge) => store.update(q.id, patch, { label: '改報價單', merge: merge && 'quote-' + q.id });
  useEffect(() => { let on = true; logoData(q.from?.logo).then((d) => on && setLogo(d)); return () => { on = false; }; }, [q.from?.logo]);
  const print = async () => { try { await printHTML(quotePage(q, { logo }), fileName(q), PAGE); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const excel = async () => { setBusy(true); try { download(await quoteExcel(q), fileName(q) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast('Excel 存好了', { icon: 'check-circle' }); } catch (e) { toast(e.message || '做不出 Excel，再試一次', { tone: 'bad' }); } setBusy(false); };
  const status = STATUS.find((s) => s.v === q.status) || STATUS[0];
  const more = [{ label: '存成 Excel', icon: 'sheet', run: excel }, { label: '照這張再開一張', icon: 'files', run: () => pane.go('#/calc/quote/' + copyQuote(q).id) }, { label: q.tpl ? '不當範本了' : '當成範本', icon: 'stamp', checked: !!q.tpl, run: () => { put({ tpl: !q.tpl }); if (!q.tpl) toast('開新的報價單時可以選它'); } }, '-', { label: '刪掉', icon: 'trash-2', danger: true, run: () => { store.remove(q.id, { label: '刪掉報價單' }); toast('刪掉了', { undo: true }); pane.go('#/calc/quote', { replace: true }); } }];
  const pickStatus = (e) => menu(e, STATUS.map((s) => ({ label: s.label, checked: s.v === status.v, run: () => put({ status: s.v }) })));
  const actions = html`<button type="button" class=${'calc-status t-' + status.tone} onClick=${pickStatus} aria-haspopup="menu">${status.label}<${Icon} n="chevron-down" /></button>${wide && html`<${Btn} icon="sheet" busy=${busy} onClick=${excel}>Excel</${Btn}><${Btn} kind="primary" icon="printer" onClick=${print}>列印或存 PDF</${Btn}>`}`;
  const foot = !wide && html`<div class="calc-foot"><${Btn} icon=${tab === 'form' ? 'eye' : 'pencil'} onClick=${() => setTab(tab === 'form' ? 'page' : 'form')}>${tab === 'form' ? '看成品' : '繼續填'}</${Btn}><${Btn} kind="primary" icon="printer" onClick=${print}>列印或存 PDF</${Btn}></div>`;
  return html`<${Page} class=${cx('calc calc-q', wide && 'is-wide')} wide=${wide} back title=${wide ? quoteName(q) : '報價單'} actions=${actions} more=${more} foot=${foot}><div class="calc-quote">${(wide || tab === 'form') && html`<${Form} q=${q} put=${put} />`}${(wide || tab === 'page') && html`<div class="calc-desk"><${Sheet} q=${q} logo=${logo} /></div>`}</div></${Page}>`;
}

export default function Quote({ rest }) {
  const pane = usePane(), q = rest[0] ? store.get(rest[0]) : null, all = store.all('quotation').slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), templates = all.filter((x) => x.tpl), [show, setShow] = useState('');
  if (q && !q.deletedAt) return html`<${Editor} key=${q.id} q=${q} />`;
  const open = (x) => pane.go('#/calc/quote/' + x.id), start = (e) => (templates.length ? menu(e, [{ label: '空白的', icon: 'plus', run: () => open(newQuote()) }, '-', ...templates.map((x) => ({ label: quoteName(x), icon: 'stamp', run: () => open(copyQuote(x)) }))], { title: '從哪裡開始' }) : open(newQuote())), list = all.filter((x) => !show || (show === 'tpl' ? x.tpl : x.status === show && !x.tpl));
  return html`<${Page} class="calc" back title="報價單" actions=${all.length > 0 && html`<${Btn} kind="primary" size="s" icon="plus" onClick=${start}>新的一張</${Btn}>`} tabs=${all.length > 4 && html`<${Seg} label="狀態" size="s" value=${show} onChange=${setShow} options=${[{ v: '', label: '全部' }, ...STATUS.map(({ v, label }) => ({ v, label })), ...(templates.length ? [{ v: 'tpl', label: '範本' }] : [])]} />`}>
    ${list.length ? html`<${List}>${list.map((x) => QuoteRow({ q: x, go: pane.go }))}</${List}>` : html`<${Empty} icon="receipt-text" title=${rest[0] ? '這張報價單不在了' : all.length ? '這裡沒有' : '開一張報價單'} text=${rest[0] ? '可能被刪掉了，可以到垃圾桶找找看。' : all.length ? '換一個狀態看看。' : '填客戶和品項，就會排成一頁，可以印出來或存成 PDF。'} action=${!all.length && html`<${Btn} kind="primary" onClick=${start}>開始填</${Btn}>`} />`}</${Page}>`;
}

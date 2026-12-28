import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import {bookShut,shut} from './lock.mjs';
// 帳本明細不夾帶私人帳戶或固定費用。加密的完整備份另有入口。
import { html, useState, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { active, tr } from '../../core/lang.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Toggle, Field, Seg, Select, DateField, sheet, toast, download } from '../../core/ui.mjs';
import { toDelimited } from '../../calc/delimited.mjs';
import { escapeText as E } from '../../fmt/chars.mjs';
import * as L from './data.mjs';
import * as I from './insight.mjs';
import * as P from './split.mjs';
import { csvRows, SAY } from './io.mjs';

const M = (n, c) => L.plain(n, c), pct = (n) => Math.round(n * 100) + '%';
const table = (head, rows) => (rows.length ? `<table><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''}>${E(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${E(String(c ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''), sec = (t, b) => (b ? `<h2>${E(t)}</h2>${b}` : '');
const CSS = '<style>.lr h1{font-size:23px;margin:0 0 2px}.lr .s{color:#8a7f70;margin:0 0 16px}.lr h2{font-size:15px;margin:20px 0 6px;padding-bottom:4px;border-bottom:2px solid #FFD46A;break-after:avoid}.lr table{width:100%;border-collapse:collapse;font-size:12px}.lr td,.lr th{text-align:left;padding:5px 8px;border-bottom:1px solid #ece5d8;vertical-align:top}.lr th{color:#8a7f70;font-weight:400}.lr .n{text-align:right;font-variant-numeric:tabular-nums}.lr .k{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0}.lr .k div{border:1px solid #ece5d8;border-radius:10px;padding:10px 12px}.lr .k dt{font-size:11px;color:#8a7f70}.lr .k dd{margin:2px 0 0;font-size:18px;font-weight:600}.lr .d td:nth-child(2){text-align:left}.lr tr{break-inside:avoid}</style>';
const say = (h) => { if (!active) return h; const d = new DOMParser().parseFromString(h, 'text/html'), w = d.createTreeWalker(d.body, 4); while (w.nextNode()) w.currentNode.data = tr(w.currentNode.data); return d.body.innerHTML; };
const print = async (body, title, verify) => { const { printHTML } = await import('../../fmt/print.mjs'); verify(); await printHTML(`${CSS}<div class="lr">${say(body)}</div>`, tr(title), {verify}); };
const kpi = (l) => `<dl class="k">${l.map(([a, b]) => `<div><dt>${E(a)}</dt><dd>${E(b)}</dd></div>`).join('')}</dl>`;

const months = (list) => { const m = new Map(); for (const e of list) { const k = L.monthKey(e.date); if(!m.has(k))m.set(k,[]); m.get(k).push(e); } return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, l]) => ({ k, ...L.total(l) })); };
export function report(list, title, { rows = true } = {}) {
  const t = L.total(list), h = I.halves(list), dl = [...list].reverse(); return `<h1>${E(title)}</h1><p class="s">${dl.length ? `${fmtDate(dl[0].date)} – ${fmtDate(dl.at(-1).date)}` : ''}</p>` + kpi([['支出', M(t.out)], ['收入', M(t.in)], [t.net < 0 ? '多花' : '結餘', M(Math.abs(t.net))]]) + sec('花在哪裡', table(['分類', '筆數', '比例', '金額'], L.byCat(list).map((g) => [g.cat.name, g.n, pct(g.part), M(g.amount)]))) + sec('從哪裡來', table(['分類', '筆數', '金額'], L.byCat(list, 'in').map((g) => [g.cat.name, g.n, M(g.amount)]))) + sec('每個月', months(list).length > 1 ? table(['月份', '收入', '支出', '結餘'], months(list).map((x) => [x.k, M(x.in), M(x.out), M(x.net)])) : '') + sec('支出的樣子', table(['', '筆數', '金額'], [['固定', h.nFixed, M(h.fixed)], ['浮動', h.nLoose, M(h.loose)], ['必要', h.nNeed, M(h.need)], ['想要', h.nWant, M(h.want)]])) + sec('商家', table(['店家', '筆數', '金額'], I.shops(list).slice(0, 12).map((g) => [g.name, g.n, M(g.amount)]))) + (rows ? sec('明細', `<div class="d">${table(['日期', '名稱', '分類', '金額'], dl.map((e) => [e.date, L.nameOf(e), e.type === 'move' ? '轉帳' : L.catOf(e.category, e.type).name, (e.type === 'in' ? '+' : '') + M(e.amount, e.currency)]))}</div>`) : '') + (t.miss ? `<p class="s">有 ${t.miss} 筆外幣還沒設匯率，沒有算進總額。</p>` : '');
}
export const printYear = (y) => { const r = I.year(y); return print(report(r.list, `${y} 年收支回顧`, { rows: false }) + sec('最大的幾筆', table(['名稱', '日期', '金額'], r.big.map((e) => [L.nameOf(e), fmtDate(e.date), M(L.inBase(e))]))), `${y} 年收支回顧`).catch((e) => toast(e.message || '現在不能列印', { tone: 'bad' })); };

export function ledgerJSON(list,options={}){
  const [head,...rows]=csvRows(list,options);
  return JSON.stringify({app:'chizu-ledger-records',version:1,currency:L.base(),
    transactions:rows.map(row=>Object.fromEntries(head.map((k,i)=>[k,row[i]])))},null,2);
}
export async function toBook(list,{omitAccounts=false,extra=false}={}) {
  const {ledgerBook}=await import('./export-sheet.mjs');
  const t=L.total(list), sheet=(name,cells,widths)=>({name,cells,widths});
  const acc = extra&&!omitAccounts?L.accounts(true).filter(x=>!x.hide&&!L.missingEntries(x.id)):[];
  const categories=L.byCat(list);
  const book=ledgerBook([
    sheet('明細', csvRows(list,{omitAccounts}), { A: 116, D: 125, E: 180, F: 110, H: 125, I: 125, J: 240, K: 155, L: 156, O: 136, R: 200, S: 200, U: 112, V: 116, W: 200, X: 154 }),
    sheet('每月', [['月份', '收入', '支出', '結餘'], ...months(list).map((x) => [x.k, x.in, x.out, x.net])], { A: 90 }),
    sheet('分類', [['分類','筆數','金額','比例'], ...categories.map(g=>[g.cat.name,g.n,g.amount,g.part]), [], ['合計','',t.out]], {A:110}),
    acc.length && sheet('帳戶', [['帳戶', '種類', '幣別', '目前餘額'], ...acc.map((a) => [titleOf(a), L.ACC.find((x) => x.id === a.type)?.name || '', L.curOf(a.currency || L.base()).name, L.balance(a)])], { A: 120 }),
    extra&&!omitAccounts&&L.subs().length && sheet('固定收支', [['名稱', '類型', '多久一次', '金額', '幣別', '下一次'], ...L.subs().map((s) => [L.nameOf(s), SAY[s.type], L.cycleText(s), s.amount, s.currency, s.next || ''])], { A: 140 })
  ].filter(Boolean));
  if(categories.length)book.sheet('分類').format('D2:D'+(categories.length+1),{num:'0.0%'});
  return book;
}
export const openExport = () => sheet(({ close }) => {
  const m = L.monthKey(), T = today(), R = { month: L.monthSpan(m), last: L.monthSpan(L.stepMonth(m, -1)), year: [`${T.slice(0, 4)}-01-01`, T], all: [null, null] }, [way, setW] = useState('csv'), [r, setR] = useState('year'), [from, setF] = useState(`${T.slice(0, 7)}-01`), [to, setT] = useState(T), [book, setB] = useState(''), [busy, setY] = useState(false), [a, b] = r === 'some' ? [from, to] : R[r], list = L.pick({ from: a || undefined, to: b || undefined, ...(book && { book }) }), bs = P.books().filter(b=>!bookShut(b)), name = `收支-${r === 'all' ? '全部' : `${a}_${b}`}`;
  const [extras,toggle]=useState(false),options={omitAccounts:!!book,extra:!book&&extras};
  const alive=useRef(true),owner=me.peek().id,unit=L.base();
  useLayoutEffect(()=>()=>{alive.current=false;},[]);
  if(L.veiled())return html`<div class="le-form"><p>匯出檔會包含實際金額。請先在錢包顯示金額。</p><footer><${Btn} onClick=${()=>close()}>關閉</${Btn}></footer></div>`;
  const verify=()=>{if(!alive.current||owner!==me.peek().id||unit!==L.base()||L.veiled()||shut()||(book&&(!P.bookOf(book)||bookShut(P.bookOf(book))))||list.some(e=>!L.readable(e)||store.peek(e.id)?.version!==e.version))throw Error('資料有變動或已上鎖，請重新選擇。');};
  const go = async () => { setY(true); try { verify();if (way === 'csv') download('\uFEFF' + toDelimited(csvRows(list,options), ',', { guard: true }), `${name}.csv`, 'text/csv;charset=utf-8'); else if(way==='json')download(ledgerJSON(list,options),`${name}.json`,'application/json;charset=utf-8'); else if (way === 'xlsx') { const { toXLSX } = await import('../../calc/xlsx.mjs'); const doc=await toBook(list,options);verify();download(new Blob([toXLSX(doc)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`); } else await print(report(list, book ? titleOf(P.bookOf(book)) : '收支報告'), '收支報告', verify); close(); if (way !== 'pdf') toast(`匯出 ${list.length} 筆`, { icon: 'check-circle' }); } catch (e) { toast(e.message || '沒有匯出成功', { tone: 'bad' }); setY(false); } };
  return html`<div class="le-form"><${Field} label="格式" hint=${{ csv: '每一筆一列，可以再匯回來', xlsx: '按明細、每月和分類分頁', json:'交易欄位，可在匯入中心預覽。不包含附件。', pdf: '在列印視窗選「儲存為 PDF」' }[way]}><${Seg} block label="格式" value=${way} options=${[{ v: 'csv', label: 'CSV' }, { v: 'xlsx', label: 'Excel' }, { v: 'pdf', label: 'PDF' },{v:'json',label:'JSON'}]} onChange=${setW} /></${Field}><${Field} row label="哪段時間"><${Select} size="s" label="哪段時間" value=${r} options=${[{ v: 'month', label: '這個月' }, { v: 'last', label: '上個月' }, { v: 'year', label: '今年' }, { v: 'all', label: '全部' }, { v: 'some', label: '自己選' }]} onChange=${setR} /></${Field}>${r === 'some' && html`<${Field} row label="從"><${DateField} size="s" clear=${false} value=${from} max=${to} onChange=${setF} /></${Field}><${Field} row label="到"><${DateField} size="s" clear=${false} value=${to} min=${from} onChange=${setT} /></${Field}>`}${bs.length > 0 && html`<${Field} row label="哪一本"><${Select} size="s" label="哪一本" value=${book} options=${[{ v: '', label: '我的收支' }, ...bs.map((x) => ({ v: x.id, label: titleOf(x) }))]} onChange=${setB} /></${Field}>`}
    ${!book&&way==='xlsx'&&html`<${Field} row label="附上個人資產和固定收支" hint="另附目前帳戶餘額和所有固定收支，與所選期間無關。">
      <${Toggle} label="附上個人資產和固定收支" on=${extras} onChange=${toggle}/></${Field}>`}
    <p class="cz-dim">${book?'只包含選取的帳本，不列個人帳戶。':''}匯出的檔案沒有加密。要保留照片、卡面和設定，請改用加密備份。</p>
    <footer><span class="cz-side">${list.length} 筆</span><span class="sp" /><${Btn} kind="primary" icon="download" busy=${busy} disabled=${!list.length} onClick=${go}>匯出</${Btn}></footer></div>`;
}, { title: '匯出收支', icon: 'download', size: 's', center: true });

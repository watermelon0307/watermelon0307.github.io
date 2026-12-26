// 匯出、匯入 CSV。匯入先給你看前幾筆，按了才放進來。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { checkpoint } from '../../core/checkpoint.mjs';
import { Btn, Select, Field, sheet, toast, download, pickFiles } from '../../core/ui.mjs';
import { parseDelimited, toDelimited } from '../../calc/csv.mjs';
import * as L from './data.mjs';

export const SAY = { out: '支出', in: '收入', move: '轉帳' };
const HEAD = ['日期', '時間', '類型', '分類', '名稱', '金額', '幣別', '帳戶', '轉到', '備註', '店家', '標籤', '必要', '我的份', '發票'];
export function csvRows(l) { const name = (id) => (id && store.peek(id) ? titleOf(store.peek(id)) : ''); return [HEAD, ...l.map((e) => [e.date, e.time || '', e.refundOf ? '退款' : SAY[e.type], e.type === 'move' ? '' : L.catOf(e.category, e.type).name, e.title || '', e.amount, e.currency || L.base(), name(e.account), name(e.to), e.note || '', e.shop || '', (e.tags || []).join('、'), e.type === 'out' ? (L.needOf(e) ? '必要' : '想要') : '', e.split ? L.round(L.mine(e), e.currency) : '', e.invoice || ''])]; }
export function exportCSV() {
  const l = L.pick({}); if (!l.length) return toast('還沒有紀錄可以匯出');
  download('﻿' + toDelimited(csvRows(l), ',', { guard: true }), `收支-${today()}.csv`, 'text/csv;charset=utf-8'); toast(`匯出 ${l.length} 筆`);
}
// 欄位名稱各家不同，認得的先配好，配錯了可以自己換
const LIKE = { date: /日期|date|時間|day/i, amount: /金額|amount|price|支出|花費|消費/i, type: /類型|收支|type|類別$/i, cat: /分類|類別|category/i, shop: /店家|商家|特店|merchant|shop|store/i, tags: /標籤|tag/i, title: /名稱|品項|項目|說明|摘要|店|title|description|merchant|name/i, account: /帳戶|account|付款/i, note: /備註|note|memo/i, currency: /幣別|currency/i }, WANT = [['date', '日期'], ['amount', '金額'], ['type', '收入或支出'], ['cat', '分類'], ['title', '名稱'], ['account', '帳戶'], ['note', '備註'], ['currency', '幣別'], ['shop', '店家'], ['tags', '標籤']];
const dateIn = (s) => { const m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(String(s)) || /^(\d{4})(\d\d)(\d\d)$/.exec(String(s).trim()); if (!m) return null; const d = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; return Number.isNaN(Date.parse(d)) ? null : d; }, numIn = (s) => { const n = Number(String(s ?? '').replace(/[,\s$＄元NT]/gi, '').replace(/−/g, '-')); return Number.isFinite(n) ? n : null; };
export function toEntries(rows, map) {
  const get = (r, k) => (map[k] >= 0 ? String(r[map[k]] ?? '').trim() : ''), all = rows.map((r) => numIn(get(r, 'amount'))), signed = map.type < 0 && all.some((n) => n < 0) && all.some((n) => n > 0), out = []; let bad = 0;   // 沒有類型欄、金額有正有負：負的是支出
  rows.forEach((r, i) => {
    const g = (k) => get(r, k), date = dateIn(g('date')), n = all[i], t = g('type'); if (!date || !n || /轉/.test(t)) { bad++; return; }
    const type = signed ? (n > 0 ? 'in' : 'out') : /收入|退款|income|入帳|存入|credit/i.test(t) ? 'in' : 'out', cat = g('cat'), title = g('title'), found = cat && L.cats(type).find((c) => c.name === cat), acc = L.accounts(true).find((a) => titleOf(a) === g('account'));
    out.push({ type, date, time: null, amount: Math.abs(n), currency: /^[A-Z]{3}$/.test(g('currency')) ? g('currency') : L.base(), category: found?.id || L.guessCat(title || cat, type) || cat || null, title: title === cat ? '' : title.slice(0, 60), note: g('note').slice(0, 200), account: acc?.id || null, ...(g('shop') && { shop: g('shop').slice(0, 40) }), ...(g('tags') && { tags: g('tags').split(/[、,，;；|]+/).map((x) => x.trim()).filter(Boolean).slice(0, 10) }) });
  }); return { out, bad };
}
export async function importCSV() {
  const [f] = await pickFiles({ accept: '.csv,.txt,text/csv' }); if (!f) return; const body = parseDelimited(new Uint8Array(await f.arrayBuffer())).rows.filter((r) => r.some((x) => String(x ?? '').trim()));
  if (body.length < 2) return toast('這個檔案裡沒有看得懂的表格', { tone: 'warn' }); sheet(({ close }) => html`<${Import} head=${body[0].map(String)} rows=${body.slice(1)} close=${close} />`, { title: '匯入 CSV', sub: f.name, icon: 'upload', size: 'm' });
}
function Import({ head, rows, close }) {
  const [map, setMap] = useState(() => { const m = {}, used = new Set(); for (const [k] of WANT) { const i = head.findIndex((h, j) => !used.has(j) && LIKE[k].test(h)); m[k] = i; if (i >= 0) used.add(i); } return m; }), { out, bad } = toEntries(rows, map), opts = [{ v: -1, label: '沒有' }, ...head.map((h, i) => ({ v: i, label: h || `第 ${i + 1} 欄` }))];
  const go = async () => { await checkpoint('匯入收支之前'); store.tx(`匯入 ${out.length} 筆收支`, () => out.forEach((o) => L.save(o))); toast(`放進 ${out.length} 筆`, { undo: true, icon: 'check-circle' }); close(); };
  return html`<div class="le-imp">${WANT.map(([k, n]) => html`<${Field} row key=${k} label=${n}><${Select} size="s" label=${n} value=${map[k]} options=${opts} onChange=${(v) => setMap({ ...map, [k]: v })} /></${Field}>`)}<div class="le-imp-p">${out.slice(0, 4).map((e, i) => html`<p key=${i}><span>${e.date}</span><b>${e.title || L.catOf(e.category, e.type).name}</b><em>${e.type === 'in' ? '+' : ''}${L.fmt(e.amount, e.currency)}</em></p>`)}${!out.length && html`<p class="cz-dim">選好日期和金額是哪一欄，就會看到預覽。</p>`}</div><footer><span class="cz-side">${bad ? `${bad} 列看不懂或是轉帳，會略過` : ''}</span><span class="sp" /><${Btn} kind="primary" disabled=${!out.length} onClick=${go}>放進 ${out.length} 筆</${Btn}></footer></div>`;
}

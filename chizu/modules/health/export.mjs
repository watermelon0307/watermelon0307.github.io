// 帶走全部：一張表（CSV），或含照片附件、可以放回來的備份檔（ZIP）。只存到使用者的裝置，不經過任何服務。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { nowISO, timeOf, today } from '../../core/time.mjs';
import { jsonToCsv } from '../../calc/data.mjs';
import { toText, unzip, zip } from '../../fmt/zip.mjs';
import { download, toast } from '../../core/ui.mjs';
import { get, listOf, PAPERS } from './data.mjs';
import { qualityName } from './night.mjs';
import { nameOf, spans } from './cycle.mjs';
import { MEASURES, TYPES, shown } from './measures.mjs';

const NAME = 'chizu-health', L = (label, v) => (v ? `${label} ${v}` : ''), J = (...a) => a.filter(Boolean).join('；');
export function rows() {
  const out = [], put = (類別, 日期, 時間, 數值, 單位, 內容, 備註) => out.push({ 類別, 日期, 時間, 數值, 單位, 內容, 備註 }), t = (v) => (v ? timeOf(v) : '');
  for (const o of listOf('water')) put('喝水', o.date, t(o.at), o.value, 'ml', '', ''); for (const o of listOf('sleep')) put('睡眠', o.date, `${t(o.start)}–${t(o.end)}`, o.value, '分鐘', J(L('上床', t(o.bed)), L('起床', t(o.up)), L('品質', qualityName(o.quality)), o.wakes ? `中途醒來 ${o.wakes} 次` : '', o.awake ? `醒著 ${o.awake} 分鐘` : '', o.marks?.join('、')), J(L('夢：', o.dream), o.note));
  for (const o of listOf('nap')) put('午睡', o.date, `${t(o.start)}–${t(o.end)}`, o.value, '分鐘', '', ''); for (const s of spans(listOf('period'), today())) put('經期', s.start, '', s.days, '天', s.open ? '還沒結束' : `到 ${s.end}${s.guess ? '（沒記結束）' : ''}`, '');
  for (const o of listOf('cycle')) put('當天狀況', o.date, '', o.pain ?? '', o.pain == null ? '' : '疼痛 0–10', J(L('流量', o.flow && nameOf(o.flow)), (o.symptoms || []).map(nameOf).join('、'), (o.mood || []).map(nameOf).join('、'), L('用藥', o.meds)), o.note); for (const k of TYPES) for (const o of listOf(k)) put(MEASURES[k].name, o.date, t(o.at), shown(k, o).replace(/,/g, ''), MEASURES[k].unit, '', o.note);
  for (const o of listOf('med')) put('用藥', o.from, (o.times || []).join('、'), o.stock ?? '', o.stock == null ? '' : `剩 ${o.unit}`, J(o.name, o.dose, L('到', o.until)), o.note); for (const o of listOf('dose')) put('吃過藥', o.date, t(o.at), o.value, '', get(o.ref)?.name || '', ''); for (const o of listOf('visit')) put('就診', o.date || '', o.time || '', '', '', J(o.name, o.doctor, o.place, L('症狀', o.signs.map((s) => s.text + (s.since ? `（${s.since} 開始）` : '')).join('、')), L('處方', o.rx.map((x) => [x.name, x.dose, x.days && x.days + ' 天'].filter(Boolean).join(' ')).join('、'))), J(o.said, ...o.asks.map((x) => x.text + (x.answer ? ' → ' + x.answer : ''))));
  for (const k in PAPERS) for (const o of listOf(k)) put(PAPERS[k].name, o.date || '', '', '', '', o.name, J(o.note, o.files?.map((f) => f.name).join('、'))); return out;
}
const empty = () => new Error('還沒有紀錄可以匯出');
export function csvText() { const l = rows(); if (!l.length) throw empty(); return jsonToCsv(l, { bom: true, guard: true }); }
export function saveCSV() { download(csvText(), `健康紀錄-${today()}.csv`, 'text/csv;charset=utf-8'); toast('存好了', { icon: 'download' }); }
export async function makeZip() {
  const items = store.all('health'); if (!items.some((o) => o.type !== 'prefs')) throw empty(); const files = { 'health.json': JSON.stringify({ app: NAME, v: 1, at: nowISO(), items }), '健康紀錄.csv': csvText() };
  for (const id of items.reduce((s, o) => blobIdsIn(o, s), new Set())) { const b = await blobs.get(id); if (b) files[`files/${id}/${(b.name || '附件').replace(/[\\/:*?"<>|]/g, '_')}`] = new Uint8Array(await b.blob.arrayBuffer()); } return zip(files);
}
export async function saveZip() { download(await makeZip(), `起司健康-${today()}.zip`, 'application/zip'); toast('備份檔存好了，放在安全的地方', { icon: 'file-archive' }); }
// 放回來：已經有的不動，少的補回去
export async function restore(file) {
  const all = unzip(new Uint8Array(await file.arrayBuffer())), raw = all['health.json']; let d; try { d = JSON.parse(toText(raw)); } catch { throw new Error('這不是起司健康的備份檔'); } if (d?.app !== NAME || !Array.isArray(d.items)) throw new Error('這不是起司健康的備份檔');
  const good = d.items.filter((o) => o && o.kind === 'health' && typeof o.id === 'string' && typeof o.type === 'string'), miss = good.filter((o) => { const x = store.peek(o.id); return (!x || x.deletedAt) && !(o.type === 'prefs' && listOf('prefs').length); }), need = miss.reduce((s, o) => blobIdsIn(o, s), new Set());
  for (const [path, bytes] of Object.entries(all)) { const m = /^files\/(blob_[0-9A-Z]{26})\/(.+)$/.exec(path); if (m && need.has(m[1])) { const f = good.flatMap((o) => o.files || []).find((x) => x.id === m[1]); await blobs.put(new Blob([bytes], { type: f?.mime || '' }), { id: m[1], name: f?.name || m[2] }); } }
  store.tx('放回健康備份', () => { for (const o of miss) store.create('health', { ...o, eventId: o.eventId && store.peek(o.eventId) ? o.eventId : null, deletedAt: null, title: o.type === 'visit' ? '看診單' : '' }); }); return { added: miss.length, kept: good.length - miss.length };
}

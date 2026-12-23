// 資料從哪裡來：檔案、貼上的表格、手上的試算表或資料庫。都先讀讀看，讀得懂才新增一份。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Area, toast, pickFiles, pickObject, sheet, Spinner } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { Caller, keepWarm } from './client.mjs';

export const ACCEPT = '.csv,.tsv,.txt,.xlsx,.json,text/csv,application/json';
const LIMIT = 80 * 1024 * 1024, bare = (name) => name.replace(/\.[^.]+$/, '');
const why = (e) => (/[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這個檔案沒有讀成功。確認它可以用別的程式打開，再試一次。');
function check(file) { if (/\.(xls|ods|numbers)$/i.test(file.name)) throw new Error('這種格式讀不了，先另存成 .xlsx 或 .csv 再試。'); if (file.size > LIMIT) throw new Error('檔案超過 80 MB，先拆成幾份再試。'); if (!file.size) throw new Error('這個檔案是空的。'); }

/** 檔案 → 新的一份資料，並且打開 */
export async function startWith(file, { title } = {}) {
  let box = null; const t = setTimeout(() => { box = sheet(() => html`<div class="dl-busy"><${Spinner} /><p>正在讀「${file.name}」</p></div>`, { center: true, size: 's', bare: true }); }, 350), calls = new Caller();
  try {
    check(file); const meta = await calls.run('load', { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }), blob = await blobs.put(file, { name: file.name });
    const o = store.create('dataset', { title: title || bare(file.name), file: { blob, name: file.name, size: file.size, sheet: meta.sheet, header: meta.header }, shape: { rows: meta.n, cols: meta.cols.length }, excerpt: meta.cols.map((c) => c.name).join('、').slice(0, 300) }, { label: '分析一份資料' });
    keepWarm(o.id, calls, meta); go('#/datalab/' + o.id); if (meta.warn) toast(meta.warn, { tone: 'warn', ms: 7000 }); return o;
  } catch (e) { calls.end(); toast(why(e), { tone: 'bad', ms: 6000 }); return null; } finally { clearTimeout(t); box?.close(); }
}
export async function openFile() { const [f] = await pickFiles({ accept: ACCEPT }); return f ? startWith(f) : null; }
/** 把第二份放進同一頁，用來合併 */
export async function addPart(lab) {
  const [file] = await pickFiles({ accept: ACCEPT }); if (!file) return null;
  try { check(file); const id = 'p' + shortId(5), bytes = new Uint8Array(await file.arrayBuffer()), probe = new Caller(); let meta; try { meta = await probe.run('load', { name: file.name, bytes }); } finally { probe.end(); } const blob = await blobs.put(file, { name: file.name }), part = { id, blob, name: file.name, sheet: meta.sheet, header: meta.header }; store.update(lab.id, { parts: [...(lab.o.parts || []), part] }, { label: '加入第二份資料' }); await lab.ready(); return part; } catch (e) { toast(why(e), { tone: 'bad', ms: 6000 }); return null; }
}
/** 換成新版的檔案，步驟照用：每個月收到同樣格式的檔案時很省事 */
export async function swapFile(lab, part = 'main') {
  const [file] = await pickFiles({ accept: ACCEPT }); if (!file) return; try { check(file); const blob = await blobs.put(file, { name: file.name }), next = { blob, name: file.name, size: file.size }; store.update(lab.id, part === 'main' ? { file: next } : { parts: lab.o.parts.map((p) => (p.id === part ? { ...next, id: p.id } : p)) }, { label: '換檔案' }); toast('換好了，整理步驟照用', { undo: true }); } catch (e) { toast(why(e), { tone: 'bad', ms: 6000 }); }
}

function Paste({ close }) {
  const [t, set] = useState('');
  return html`<div class="dl-paste"><${Area} value=${t} onInput=${set} rows=${9} auto placeholder="從 Excel、Google 試算表或網頁複製，貼在這裡" aria-label="貼上的表格" /><${Btn} kind="primary" block disabled=${!t.trim()} onClick=${() => close(t)}>看看這份資料</${Btn}></div>`;
}
export async function openPaste() { const t = await sheet(({ close }) => html`<${Paste} close=${close} />`, { title: '貼上表格', size: 'm', center: true }).done; if (t) return startWith(new File([t], '貼上的資料.csv', { type: 'text/csv' })); return null; }
const csvFile = async (name, rows) => { const { toDelimited } = await import('../../calc/csv.mjs'); return new File([toDelimited(rows)], `${name}.csv`, { type: 'text/csv' }); };
/** 手上的試算表或資料庫：拿現在的內容抄一份，不會動到原本的 */
export async function openOwn(anchor) {
  const o = await pickObject(anchor, { title: '用哪一份', kinds: ['sheet', 'collection'] }); if (!o) return null; const name = titleOf(o);
  try {
    if (o.kind === 'sheet') { const { openBook } = await import('../sheet/model.mjs'), book = openBook(o); book.recalc(); const s = book.sheets.filter((x) => !x.hidden && x.bounds()).sort((a, b) => (b.used.rows * b.used.cols) - (a.used.rows * a.used.cols))[0]; if (!s) throw new Error(`「${name}」裡面還沒有資料。`); return startWith(await csvFile(name, s.texts(s.bounds()))); }
    const [{ collectionSource }, { tableOf }] = await Promise.all([import('../../views/source.mjs'), import('../../views/io.mjs')]), { fields, rows } = tableOf(collectionSource(o.id), { type: 'table' }, { all: true }); if (!rows.length) throw new Error(`「${name}」裡面還沒有資料。`); return startWith(await csvFile(name, [fields.map((f) => f.name), ...rows]));
  } catch (e) { toast(why(e), { tone: 'bad' }); return null; }
}
/** 沒有檔案時拿來玩的範例：故意留了常見的毛病 */
export function sampleFile() {
  const shops = ['巷口早餐', '捷運', '全聯', '全聯 ', '星巴克', 'STARBUCKS', '電影院', '誠品'], kind = { 巷口早餐: '吃飯', 捷運: '交通', 全聯: '日用品', '全聯 ': '日用品', 星巴克: '飲料', STARBUCKS: '飲料', 電影院: '娛樂', 誠品: '學習' }, base = { 巷口早餐: 65, 捷運: 35, 全聯: 420, '全聯 ': 380, 星巴克: 145, STARBUCKS: 150, 電影院: 310, 誠品: 520 }, rows = [['日期', '店家', '分類', '金額', '怎麼付', '備註']];
  let seed = 7; const next = () => ((seed = (seed * 48271) % 2147483647) / 2147483647); for (let i = 0; i < 180; i++) { const d = new Date(Date.UTC(2026, 6, 1 + i)), shop = shops[Math.floor(next() * shops.length)], cost = Math.round(base[shop] * (0.7 + next() * 0.7)); rows.push([d.toISOString().slice(0, 10), shop, kind[shop], i === 77 ? 12800 : i % 41 === 9 ? '' : cost > 1000 ? cost.toLocaleString('en-US') : cost, next() > 0.55 ? '信用卡' : next() > 0.5 ? '悠遊卡' : '現金', i % 17 === 3 ? 'N/A' : i % 13 === 5 ? '和朋友' : '']); if (i === 60 || i === 121) rows.push([...rows.at(-1)]); } return csvFile('半年的花費（範例）', rows);
}

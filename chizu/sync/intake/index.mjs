// 搬進來：可以從哪裡搬、怎麼拿到匯出檔、怎麼讀。
//   readFrom(id, 檔案清單, { connId }) → Batch；plan(batch) → 預覽；commit(batch, plan) → 放進來；undoImport(id) 整批收回
import { gather } from './read.mjs';
import { hasWarmth } from './apps.mjs';
export { plan, commit, imports, undoImport, IntakeError } from './batch.mjs';

const notes = () => import('./notes.mjs'), apps = () => import('./apps.mjs');
// pick：file 選檔、folder 選整個資料夾（手機沒有這個選項，改選 zip）、conn 已經連好的服務、local 同一個網站
export const SOURCES = [
  { id: 'chizu', name: '芝芝備份檔', icon: 'archive', accept: '.zip,.chizu,.json', how: ['選「帶走」存下來的檔案', '會先列出和現在不一樣的地方，再決定要放回哪些'] },
  { id: 'warmth', name: '餘溫', icon: 'notebook', pick: 'local', show: hasWarmth, how: ['筆記與日記會複製一份過來，餘溫裡的不會動', '上鎖和私密的不會讀'], load: apps },
  { id: 'notion', name: 'Notion', icon: 'file-text', accept: '.zip', how: ['Notion 設定 → 匯出所有工作區內容', '格式選「Markdown 和 CSV」，勾選包含子頁面', '下載的 zip 直接選進來，不用解開'], load: notes },
  { id: 'obsidian', name: 'Obsidian', icon: 'folder', pick: 'folder', accept: '.zip,.md', how: ['選筆記庫最外面那一層資料夾', '用手機的話，先把資料夾壓縮成 zip 再選'], load: notes },
  { id: 'logseq', name: 'Logseq', icon: 'folder', pick: 'folder', accept: '.zip', how: ['選有 pages 和 journals 的那一層資料夾', '用手機的話，先壓縮成 zip 再選'], load: notes },
  { id: 'mubu', name: '幕布', icon: 'list-tree', accept: '.opml,.xml,.zip', multiple: true, how: ['打開文件 → 右上角「…」→ 匯出 → OPML', '好幾份可以一起選'], load: apps },
  { id: 'flomo', name: 'flomo', icon: 'sticky-note', accept: '.zip,.html,.htm', how: ['flomo 設定 → 帳號詳情 → 匯出所有內容', '下載的 zip 直接選進來'], load: apps },
  { id: 'memos', name: 'Memos', icon: 'message-square', accept: '.json,.zip', service: 'memos', how: ['先在「應用連接」連上你的 Memos', '或選匯出的 JSON 檔'], load: apps },
  { id: 'ics', name: '行事曆', icon: 'calendar-days', accept: '.ics,.ical,.zip,text/calendar', multiple: true, how: ['Google 日曆：設定 → 匯入與匯出 → 匯出', 'Apple 行事曆：檔案 → 輸出 → 輸出', '已經有的日程會略過'], load: apps },
  { id: 'keep', name: 'Google Keep', icon: 'lightbulb', accept: '.zip,.json', multiple: true, how: ['到 takeout.google.com，只勾選 Keep', '下載的 zip 直接選進來'], load: apps },
  { id: 'markdown', name: 'Markdown', icon: 'file-text', pick: 'folder', accept: '.md,.markdown,.txt,.zip', multiple: true, how: ['選資料夾、zip，或好幾個 .md 檔', '資料夾的層級、圖片和 [[連結]] 都會保留'], load: notes },
  { id: 'csv', name: 'CSV 表格', icon: 'table', accept: '.csv,.tsv,.txt', multiple: true, how: ['一個檔案變成一個資料庫', '第一列要是欄位名稱，型別會自動判斷'], load: apps }
];
export const sourceOf = (id) => SOURCES.find((s) => s.id === id) || null;
export async function readFrom(id, list = [], opts = {}) { const s = sourceOf(id), m = await s.load(); if (s.pick === 'local' || opts.connId) return m[id]({}, {}, [], opts); const files = [...list], got = id === 'flomo' ? { files: {}, times: {} } : await gather(files); return m[id](got.files, got.times, files, opts); }
/** 只丟一個檔案進來時，猜它是從哪裡來的 */
export async function guessSource(file) {
  const n = file.name || ''; if (/\.chizu$/i.test(n) || /^芝芝備份/.test(n)) return 'chizu'; if (/\.ics$|\.ical$/i.test(n)) return 'ics'; if (/\.opml$/i.test(n)) return 'mubu'; if (/\.csv$|\.tsv$/i.test(n)) return 'csv'; if (/\.md$|\.markdown$/i.test(n)) return 'markdown'; if (!/\.zip$/i.test(n)) return null;
  const { listZip } = await import('../../fmt/zip.mjs'), names = listZip(new Uint8Array(await file.arrayBuffer())).map((f) => f.name), some = (re) => names.some((x) => re.test(x));
  return some(/(?:^|\/)資料\/[^/]+\.json$/) ? 'chizu' : some(/(?:^|\/)Keep\/[^/]+\.json$/) ? 'keep' : some(/[ _][0-9a-f]{32}\.(?:md|csv)$/) || some(/ExportBlock-.*\.zip$/i) ? 'notion' : some(/(?:^|\/)(?:journals|logseq)\//) ? 'logseq' : some(/\.obsidian\//) ? 'obsidian' : some(/\.ics$/i) ? 'ics' : some(/\.opml$/i) ? 'mubu' : some(/\.md$/i) ? 'markdown' : some(/\.html?$/i) ? 'flomo' : null;
}

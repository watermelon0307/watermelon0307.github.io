// 外面進來的檔案交給對的地方：.md 變成筆記、.ics 給日曆、表格給試算表或資料庫、牌組給卡片、芝芝的備份去還原。
// 沒有對應的功能（或那個功能關掉了），就收進檔案櫃並打開預覽。
import { store } from '../../core/store.mjs';
import { modules, isOn, routeOf, titleOf } from '../../core/registry.mjs';
import { addFiles, rowOf } from './data.mjs';
import { extFor, viewFor } from './types.mjs';
import { openersOf, handTo } from './hand.mjs';

const ready = (id) => modules.has(id) && isOn(id);
async function asNote(file) { const { importFiles } = await import('../notes/files.mjs'), r = await importFiles([file]); if (!r.notes.length) throw new Error(r.failed[0] || '這份筆記讀不出來'); const n = r.notes[0]; return { ids: [n.id], open: routeOf(store.peek(n.id)), message: `「${titleOf(n)}」放進筆記了` }; }
async function asBackup(file) {
  if (!ready('sync') || !/\.(zip|chizu|json)$/i.test(file.name)) return null; const { guessSource } = await import('../../sync/index.mjs'); if ((await guessSource(file).catch(() => null)) !== 'chizu') return null;
  const { openFrom } = await import('../sync/restore.mjs'); let to = null; await openFrom({ go: (h) => { to = h; } }, file); return to ? { ids: [], open: to, message: '這是芝芝的備份，先看裡面有什麼再決定要不要放回來' } : null;
}

// ── 會跳出畫面讓人先看過的那幾種 ──
let asking = false;   // 前一個還沒挑完又來一個時，先收進檔案櫃，不要疊好幾層視窗
const ask = (done) => { asking = true; Promise.resolve(done).catch(() => {}).finally(() => { asking = false; }); };
/** 日曆：先列出有哪些日程，挑好才放進去 */
export async function toCalendar(file) { const m = await import('../calendar/sync/ics.mjs'), data = new Uint8Array(await file.arrayBuffer()), got = m.readICS(data); if (!got.rows.length && !got.tasks.length) throw new Error('這個檔案裡沒有日程'); ask(m.import({ text: data })); }
export async function toDatabase(file) { const [{ readTable }, { openImport }] = await Promise.all([import('../../views/io.mjs'), import('../database/create.mjs')]); ask(openImport({ table: await readTable(file) })); }
export async function toSheet(file) { const o = await (await import('../sheet/io.mjs')).openAsNew(file); if (!o) throw new Error('這個表格讀不出來'); return o; }
export const toCards = (file) => handTo('#/cards/import', file, '在這一頁選同一個檔案，就會匯入成卡片');
/** 有那個功能才交；交了回傳結果，沒有地方可以交回 null */
async function handOver(ext, file) {
  if (ext === 'ics' && ready('calendar')) { await toCalendar(file); return { ids: [], message: '挑好要的日程，再放進日曆' }; }
  if (/^(csv|tsv|xlsx)$/.test(ext) && ready('sheet')) { const o = await toSheet(file); return { ids: [o.id], open: routeOf(store.peek(o.id)), message: '用試算表打開了' }; }
  if (/^(csv|tsv|xlsx)$/.test(ext) && ready('database')) { await toDatabase(file); return { ids: [], message: '看一下欄位，再變成資料庫' }; }
  if (/^(apkg|colpkg)$/.test(ext) && ready('cards')) { toCards(file); return { ids: [], message: '看過裡面的卡片，再放進來' }; }
  return null;
}

/** 收進檔案櫃之後說的話：讓人知道為什麼停在這裡 */
function sayKept(r, reader, ext, view) {
  if (r.same.length) return '檔案櫃裡已經有這個檔案'; if (reader) return '收好了，打開來看'; if (ext === 'epub') return '先收在檔案櫃，可以在這裡看目錄和內文';
  return view === 'info' ? '收進檔案櫃了。這種檔案這裡看不了內容，可以存出去用別的程式開。' : '收進檔案櫃了';
}
/** import_file 的本體 → { ids, blobId, open, undo, message }
 *  keep：只收進檔案櫃。ask：使用者自己打開的，可以跳出匯入畫面讓他挑；聊天附檔、自動化沒有人在看，就先收好 */
export async function takeFile(file, { keep = false, ask: canAsk = false, boxId, tags } = {}) {
  if (Array.isArray(file)) return takeMany(file, { keep, ask: canAsk, boxId, tags }); if (!(file instanceof Blob)) throw new Error('沒有收到檔案，再選一次'); const ext = extFor(file.name, file.type); let sorry = '';
  if (!keep) {
    if (/^(md|markdown)$/.test(ext) && ready('notes')) return asNote(file); const b = await asBackup(file).catch(() => null); if (b) return b;
    // 內容壞掉也不要弄丟：收進檔案櫃，並說為什麼沒有交過去
    if (canAsk && !asking) try { const h = await handOver(ext, file); if (h) return h; } catch (e) { sorry = /[\u4e00-\u9fff]/.test(e.message) ? e.message : '這個檔案讀不出來'; }
  }
  const r = await addFiles([file], { boxId, tags }); if (r.failed.length) throw new Error(r.failed[0].why); const id = r.ids[0] || r.same[0], row = rowOf(id), reader = !keep && openersOf(ext).find((o) => !o.ask || (canAsk && !asking)), objId = row?.obj?.id;
  if (reader?.ask) asking = true; let to = null; try { to = reader && (await reader.run({ id, objId, name: row.name })); } finally { if (reader?.ask) asking = false; }
  const open = to || '#/files/all?f=' + id, said = sayKept(r, reader, ext, viewFor(row.name, row.mime));
  return { ids: [objId].filter(Boolean), blobId: id, open, undo: r.undo, message: sorry ? `${sorry.replace(/[。.]$/, '')}，先收進檔案櫃了` : said, trouble: !!sorry };
}

/** 一次好幾個：筆記照樣變成筆記，只有一個需要挑的就讓他挑，其他一起收進檔案櫃（有進度、可以停、一次復原） */
async function takeMany(files, { keep, ask: canAsk, boxId, tags }) {
  const ext = (f) => extFor(f.name, f.type), md = !keep && ready('notes') ? files.filter((f) => /^(md|markdown)$/.test(ext(f))) : [], pick = !keep && canAsk ? files.filter((f) => /^(ics|csv|tsv|xlsx|apkg|colpkg)$/.test(ext(f))) : [], one = pick.length === 1 ? pick[0] : null, rest = files.filter((f) => f !== one && !md.includes(f));
  const kept = rest.length ? await (await import('./acts.mjs')).addAndTell(rest, { boxId, tags }) : [], notes = md.length ? (await (await import('../notes/files.mjs')).importFiles(md)).notes : [], last = one && (await takeFile(one, { ask: canAsk, boxId, tags }));
  return { ids: [...kept.map((id) => rowOf(id)?.obj?.id).filter(Boolean), ...notes.map((n) => n.id), ...(last?.ids || [])], open: last ? last.open : rest.length ? '#/files/recent' : '#/notes', message: last?.message || `收進來 ${kept.length + notes.length} 個`, trouble: last?.trouble };
}

// 帶走：一個檔（全部，可以加密）、Markdown 資料夾、行事曆檔、表格。都在這台裝置上做，不經過任何伺服器。
import { store } from '../core/store.mjs';
import { db } from '../core/db.mjs';
import { today, hm } from '../core/time.mjs';
import { calTz } from '../core/agenda.mjs';
import { ALL, isPrivate } from './parts.mjs';
import { sealFile } from './restore.mjs';
import { RepoError } from './repo.mjs';
import { blobsIn } from './bytes.mjs';

const stamp = () => `${today()} ${hm().replace(':', '')}`, bytesOf = async (b) => new Uint8Array(await b.arrayBuffer()), zipOf = async (files) => new Blob([(await import('../fmt/zip.mjs')).zip(files)], { type: 'application/zip' });
const MAX = 700e6;
/** 全部放進一個檔。secret：連健康、上鎖的筆記、密碼箱一起，一定要給 password */
export async function packAll({ parts = ALL, secret = false, password = '', report = () => {} } = {}) {
  if (secret && !password) throw new RepoError('私密的內容要設通關密語才能放進檔案', 'setup'); const { planBackup } = await import('../flow/nodes/backup.mjs'), plan = await planBackup({ what: parts, includePrivate: secret }), size = plan.files.reduce((n, f) => n + f.size, 0), files = {};
  if (!plan.counts.some((c) => c.v !== 'files')) throw new RepoError('還沒有內容可以帶走', 'empty'); if (size > MAX) throw new RepoError('附件太多，一個檔裝不下', 'limit', ['先不要包含附件', '或把備份放到雲端硬碟、NAS、電腦的資料夾']);
  for (const [i, f] of plan.files.entries()) { files[f.path] = f.read ? await bytesOf(await f.read()) : f.data; report({ text: '打包', at: (0.8 * i) / plan.files.length }); }
  if (secret) { const safe = await import('../modules/vault/io.mjs').then((m) => m.vaultCopy?.()).catch(() => null); if (safe) files['密碼箱/密碼箱.txt'] = safe; }
  const zip = await zipOf(files); report({ text: password ? '加密' : '打包', at: 0.9 }); return { blob: password ? await sealFile(await bytesOf(zip), password) : zip, name: `芝芝備份 ${stamp()}.${password ? 'chizu' : 'zip'}`, count: plan.counts.filter((c) => c.v !== 'files').reduce((n, c) => n + c.n, 0), files: plan.files.filter((f) => f.read).length, hidden: plan.hidden };
}
/** 筆記和日程變成 Markdown 資料夾，Obsidian 直接打得開；指定了 notes 就只有那幾則 */
export async function packMarkdown({ notes } = {}) {
  const { objectsToVault } = await import('../fmt/obsidian.mjs'), list = (notes || store.all('note')).filter((o) => !isPrivate(o)), events = notes ? [] : store.all('event').filter((o) => !isPrivate(o) && !store.peek(o.calendarId)?.readonly); if (!list.length && !events.length) throw new RepoError('還沒有筆記或日程可以帶走', 'empty');
  const need = new Set(list.flatMap((o) => [...blobsIn(o)])), rows = (await db.getMany('blobs', [...need])).filter((b) => b?.blob), attachments = []; for (const b of rows) attachments.push({ id: b.id, name: b.name, bytes: await bytesOf(b.blob) });
  return { blob: await zipOf(objectsToVault({ notes: list, folders: store.all('folder'), attachments, events }, { tz: calTz() })), name: `芝芝筆記 ${stamp()}.zip`, count: list.length + events.length, files: attachments.length };
}
export async function packICS() { const { toICS } = await import('../cal/ics.mjs'), list = [...store.all('event'), ...store.all('task').filter((t) => t.due && t.status !== 'cancelled')]; if (!list.length) throw new RepoError('還沒有日程可以帶走', 'empty'); return { blob: new Blob([toICS(list, { name: '芝芝' })], { type: 'text/calendar;charset=utf-8' }), name: `芝芝行事曆 ${stamp()}.ics`, count: list.length }; }
const SHEETS = {
  task: ['待辦', [['標題', (o) => o.title], ['狀態', (o) => ({ todo: '還沒開始', doing: '進行中', waiting: '等別人', done: '完成', cancelled: '不做了' })[o.status] || o.status], ['期限', (o) => [o.due, o.dueTime].filter(Boolean).join(' ')], ['重要度', (o) => ({ critical: '重要', high: '高', normal: '普通', low: '低' })[o.priority] || ''], ['專案', (o) => store.peek(o.projectId)?.title || ''], ['標籤', (o) => o.tags.join('、')], ['備註', (o) => o.note || ''], ['完成時間', (o) => o.doneAt || '']]],
  event: ['日程', [['標題', (o) => o.title], ['開始', (o) => o.startAt], ['結束', (o) => o.endAt], ['整天', (o) => (o.allDay ? '是' : '')], ['地點', (o) => o.location || ''], ['說明', (o) => o.description || '']]],
  expense: ['記帳', [['日期', (o) => o.date], ['類型', (o) => (o.type === 'in' ? '收入' : '支出')], ['金額', (o) => o.amount], ['幣別', (o) => o.currency], ['分類', (o) => o.category || ''], ['店家', (o) => o.shop || ''], ['備註', (o) => [o.title, o.note].filter(Boolean).join(' ')]]]
};
/** 表格：待辦、日程、記帳，加上每個資料庫各一份 */
export async function packCSV() {
  const [{ toDelimited }, { collectionSource, toExport }] = await Promise.all([import('../calc/csv.mjs'), import('../views/index.mjs')]), files = {}; let count = 0; const add = (name, rows) => { let n = name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || '資料庫', k = 1; while (files[`${n}${k > 1 ? ` ${k}` : ''}.csv`]) k++; files[`${n}${k > 1 ? ` ${k}` : ''}.csv`] = '\uFEFF' + toDelimited(rows, ',', { guard: true }); count += rows.length - 1; };
  for (const [kind, [name, cols]] of Object.entries(SHEETS)) { const l = store.all(kind); if (l.length) add(name, [cols.map((c) => c[0]), ...l.map((o) => cols.map((c) => c[1](o) ?? ''))]); }
  for (const c of store.all('collection')) { const s = collectionSource(c.id); if (s?.items?.length) add(c.title || '資料庫', [s.fields.map((f) => f.name), ...s.items.map((it) => s.fields.map((f) => toExport(f, s.get(it, f.id), s)))]); }
  if (!count) throw new RepoError('還沒有可以變成表格的內容', 'empty'); return { blob: await zipOf(files), name: `芝芝表格 ${stamp()}.zip`, count, files: Object.keys(files).length };
}

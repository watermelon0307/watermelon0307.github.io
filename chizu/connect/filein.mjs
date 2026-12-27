// 流程裡的「檔案」可能是 Blob、blob 編號、檔案物件或 { blobId }：上傳前統一成 { blob, name }。
import { blobs, blobIdsIn } from '../core/blobs.mjs';
import {mayUseFile} from '../core/file-access.mjs';
import { store } from '../core/store.mjs';
import { fail } from './errors.mjs';

export async function fileIn(value, label = '檔案') {
  const v = Array.isArray(value) ? value[0] : value;
  if (v instanceof Blob) return { blob: v, name: v.name || label };
  if (v?.blob instanceof Blob&&mayUseFile(v)) return { blob: v.blob, name: v.name || label };
  const obj = typeof v === 'string' && !v.startsWith('blob_') ? store.get(v) : v, id = typeof v === 'string' && v.startsWith('blob_') ? v : [...blobIdsIn(obj)][0], got = id && await blobs.get(id);
  if (!mayUseFile(got)) throw fail('bad', `找不到要送出的${label}`, { steps: ['確認上一步真的有產生檔案', '檔案可能已經刪掉了'] });
  return { blob: got.blob, name: obj?.name || obj?.title || got.name };
}
// 下載回來的檔案收進芝芝，後面的步驟可以接著用
export async function fileOut(blob, name) { return { blobId: await blobs.put(blob, { name }), name, size: blob.size, mime: blob.type }; }
export const sizeText = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : n >= 1e3 ? Math.round(n / 1e3) + ' KB' : `${n} B`);
// 清單輸出共用：一行一個，拿去給 AI 或寫進筆記都看得懂
export const filesText = (list) => list.map((f) => `- ${f.dir ? '資料夾 ' : ''}${f.name}${f.dir ? '' : `（${sizeText(f.size)}）`}`).join('\n');
const FILE_OUT = [{ id: 'files', name: '檔案清單', type: 'list', sample: [{ name: '讀書筆記.md', path: '芝芝/讀書筆記.md', dir: false, size: 2048, at: '2026-05-01T08:00:00.000Z' }] }, { id: 'text', name: '清單文字', type: 'text', sample: '- 讀書筆記.md（2 KB）' }, { id: 'count', name: '數量', type: 'number', sample: 1 }];

/** 能存檔案的服務共用的四個動作：列出、讀、寫、刪。files 是那個服務的檔案存取 */
export function fileActions(files, { where = '資料夾' } = {}) {
  const path = (more) => ({ id: 'path', label: '檔案', type: 'text', required: true, vars: true, placeholder: '日記/2026-05-01.md', hint: `相對於連線設定的${where}`, ...more });
  return [
    { id: 'list_files', name: '列出檔案', desc: `看${where}裡有哪些檔案`, icon: 'folder-open', level: 'read', file: true, fields: [{ id: 'path', label: '子資料夾', type: 'text', vars: true, placeholder: '不填就是最上層' }], outputs: FILE_OUT,
      run: async (conn, p, o) => { const list = await files.list(conn, p.path || '', o); return { files: list, text: filesText(list), count: list.length }; } },
    { id: 'read_file', name: '讀取檔案', desc: '把檔案的文字讀進來', icon: 'file-text', level: 'read', file: true, fields: [path()], outputs: [{ id: 'text', name: '內容', type: 'text', sample: '# 讀書筆記' }, { id: 'name', name: '檔名', type: 'text', sample: '讀書筆記.md' }],
      run: async (conn, p, o) => ({ text: await files.get(conn, p.path, { as: 'text', ...o }), name: p.path.split('/').pop() }) },
    { id: 'write_file', name: '寫入檔案', desc: '存一個檔案，已經有的會換成新的', icon: 'file-up', level: 'update', file: true, fields: [path(), { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '要存文字就填這裡' }, { id: 'file', label: '或選一個檔案', type: 'file', vars: true, advanced: true }], outputs: [{ id: 'path', name: '存到哪裡', type: 'text', sample: '日記/2026-05-01.md' }, { id: 'size', name: '大小', type: 'number', sample: 2048 }],
      preview: (p) => `會寫入「${p.path}」${p.content ? `：\n${String(p.content).slice(0, 200)}` : ''}`,
      run: async (conn, p, o) => { const data = p.file ? (await fileIn(p.file)).blob : String(p.content ?? ''); const r = await files.put(conn, p.path, data, { ...o, type: p.file ? undefined : typeOf(p.path) }); return { path: r.path, size: r.size }; } },
    { id: 'delete_file', name: '刪除檔案', desc: '刪掉一個檔案', icon: 'trash-2', level: 'delete', file: true, once: true, fields: [path()], outputs: [{ id: 'path', name: '刪掉的檔案', type: 'text', sample: '日記/2026-05-01.md' }],
      preview: (p) => `會刪除「${p.path}」`, run: async (conn, p, o) => { await files.remove(conn, p.path, o); return { path: p.path }; } }
  ];
}
const TYPES = { md: 'text/markdown;charset=utf-8', txt: 'text/plain;charset=utf-8', json: 'application/json', csv: 'text/csv;charset=utf-8', html: 'text/html;charset=utf-8', ics: 'text/calendar;charset=utf-8', zip: 'application/zip', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
export const typeOf = (name) => TYPES[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';

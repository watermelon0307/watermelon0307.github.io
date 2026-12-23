// 自己的模板：存、改、分享成檔案、把別人給的檔案放進來。
import { store } from '../../../core/store.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { toBlocks } from '../../../fmt/blocks.mjs';
import { typeOf } from '../data.mjs';

export const KIND = 'notetpl';
export const kind = { kind: KIND, name: '筆記模板', icon: 'stamp', color: 'cheese', route: (o) => '#/notes/templates?id=' + o.id, text: (o) => o.desc || '', defaults: { desc: '', name: '', type: 'block_document', blocks: [], vars: '', from: null } };
export const myTemplates = () => store.all(KIND).slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
// 給填空用的樣子，和內建的一樣
export const asTemplate = (o) => ({ id: o.id, own: true, title: o.title, desc: o.desc, icon: o.icon || 'stamp', vars: o.vars, name: o.name, type: o.type, tags: o.tags, blocks: o.blocks });
export const addTemplate = (t, label = '新增模板') => store.create(KIND, { title: t.title || '沒有名稱的模板', desc: t.desc || '', icon: t.icon || 'stamp', name: t.name || '', type: typeOf(t.type).id, tags: t.tags || [], vars: t.vars || '', blocks: t.blocks || [], from: t.from || null }, { label });

// ---------- 檔案 ----------
const EXT = '.chizu-template.json', MAX = 60 * 1024 * 1024;
const toURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
const blobRefs = (x, out = new Set()) => { if (typeof x === 'string') { if (/^blob_\w+$/.test(x)) out.add(x); } else if (x && typeof x === 'object') for (const k in x) blobRefs(x[k], out); return out; };
/** 一份或好幾份模板 → { name, text }。模板裡的圖片一起放進去，對方打開才不會缺圖 */
export async function toFile(list) {
  const files = {}; for (const id of blobRefs(list.map((t) => t.blocks))) { const b = await blobs.blob(id); if (b) files[id] = await toURL(b); }
  const templates = list.map(({ title, desc, icon, name, type, tags, vars, blocks }) => ({ title, desc, icon, name, type, tags, vars, blocks }));
  return { name: (list.length > 1 ? `我的模板 ${list.length} 份` : list[0].title).replace(/[\\/:*?"<>|]/g, ' ').trim() + EXT, text: JSON.stringify({ app: 'chizu', kind: 'note-template', version: 1, templates, files }) };
}
/** 讀別人給的檔案。內容當成資料處理：區塊重新整理過、只收認得的欄位 */
export async function readFile(file) {
  if (file.size > MAX) throw new Error('這個檔案太大了，不像是模板。');
  let j; try { j = JSON.parse(await file.text()); } catch { throw new Error(`「${file.name}」打不開，請選 ${EXT} 結尾的檔案。`); }
  if (j?.kind !== 'note-template' || !Array.isArray(j.templates)) throw new Error(`「${file.name}」不是芝芝的模板檔。`);
  const swap = {};
  for (const [id, url] of Object.entries(j.files || {}).slice(0, 200)) { if (!/^data:(image|audio|video|application)\//.test(url)) continue; try { swap[id] = await blobs.put(await (await fetch(url)).blob(), { name: '模板的檔案' }); } catch { /* 這一張讀不出來就空著，其他照樣放進來 */ } }
  const renew = (x) => (typeof x === 'string' ? swap[x] || x : Array.isArray(x) ? x.map(renew) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, renew(v)])) : x), str = (v, n) => String(v || '').slice(0, n);
  const made = j.templates.slice(0, 200).map((t) => ({ title: str(t.title, 120), desc: str(t.desc, 200), icon: /^[\w-]{1,40}$/.test(t.icon || '') ? t.icon : 'stamp', name: str(t.name, 200), type: str(t.type, 40), tags: (Array.isArray(t.tags) ? t.tags : []).slice(0, 20).map((x) => str(x, 40)), vars: str(t.vars, 2000), blocks: toBlocks(renew(t.blocks || [])) })).filter((t) => t.blocks.length);
  if (!made.length) throw new Error(`「${file.name}」裡面沒有可以用的模板。`);
  return store.tx(made.length > 1 ? `放進 ${made.length} 份模板` : '放進模板', () => made.map((t) => addTemplate(t)));
}

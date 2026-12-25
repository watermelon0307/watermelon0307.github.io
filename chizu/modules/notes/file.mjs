// 歸類筆記：看內容補上標題、標籤、資料夾。不動內文，也不自己新建資料夾；看不出來的就不動。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { folders, folderPath, tagsOf, textOf, nameOf, isBlank, renameLinks } from './data.mjs';

const MAX = 30, looseNotes = () => store.all('note', { archived: false }).filter((o) => !o.secret && !o.locked && o.type !== 'journal' && !o.folderId && !o.tags?.length && !isBlank(o)).slice(0, MAX), where = (id) => folderPath(id).map(titleOf).join('/');
async function ideas(o) {
  const text = textOf(o), out = {}; if (o.secret || o.locked) return out;
  if (!o.title?.trim() && text.length > 20) { const { suggestTitle } = await import('../../text/title.mjs'), t = suggestTitle(text); if (t) out.title = t; }
  if ((o.tags || []).length < 2) { const { suggestTags } = await import('../../text/tags.mjs'), l = suggestTags(`${o.title || ''}\n${text}`, { existing: tagsOf.peek().map((t) => t[0]), top: 3 }).map((t) => (typeof t === 'string' ? t : t.tag || t.name)).filter((t) => t && !(o.tags || []).includes(t)); if (l.length) out.tags = [...(o.tags || []), ...l]; }
  if (!o.folderId && folders.peek().list.length) { const { classify } = await import('../../text/classify.mjs'), best = classify(`${o.title || ''}\n${text}`, folders.peek().list.map(({ f }) => ({ id: f.id, name: titleOf(f), samples: store.where('note', (x) => x.folderId === f.id && !x.secret).slice(0, 12).map((x) => ({ title: nameOf(x), text: textOf(x).slice(0, 600), tags: x.tags })) })))[0]; if (best?.score >= 0.5) out.folderId = best.id; }
  return out;
}
const plan = async (list) => { const out = []; for (const o of (list || looseNotes()).slice(0, MAX)) { const p = await ideas(o); if (Object.keys(p).length) out.push({ o, p }); } return out; };
export async function filePreview(list) {
  const l = await plan(list); if (!l.length) return '沒有要補的地方';
  return { text: l.length > 1 ? `會整理 ${l.length} 篇，內文不動` : '內文不動', changes: l.flatMap(({ o, p }) => [p.title && { title: nameOf(o), field: '標題', from: '', to: p.title }, p.tags && { title: nameOf(o), field: '標籤', from: (o.tags || []).map((t) => '#' + t).join(' '), to: p.tags.map((t) => '#' + t).join(' ') }, p.folderId && { title: nameOf(o), field: '資料夾', from: '', to: where(p.folderId) }].filter(Boolean)) };
}
export async function fileNotes(list) {
  const l = await plan(list); if (!l.length) return { message: list ? '這篇不用再整理了' : '沒有還沒歸類的筆記' };
  store.tx(l.length > 1 ? `歸類 ${l.length} 篇筆記` : `歸類「${nameOf(l[0].o)}」`, () => { for (const { o, p } of l) { store.update(o.id, p); if (p.title && o.title) renameLinks(o.id, o.title, p.title); } });
  return { message: l.length > 1 ? `${l.length} 篇歸類好了` : `「${nameOf(store.peek(l[0].o.id))}」歸類好了`, ids: l.map((x) => x.o.id), open: l.length === 1 ? '#/notes/' + l[0].o.id : '#/notes' };
}

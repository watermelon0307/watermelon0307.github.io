// 歸類時只使用可讀的樣本。實際套用的是同一份預覽，不重新計算，也不納入稍後新增的筆記。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { folders, folderPath, textOf, nameOf, isBlank, renameLinks } from './data.mjs';

const MAX = 30;
export const looseNotes = allow => store.all('note', { archived:false })
  .filter(o => allow(o) && o.type !== 'journal' && !o.folderId && !o.tags?.length && !isBlank(o)).slice(0, MAX);

function samples(allow) {
  const tags = new Map(), targets = new Map();
  for (const {f} of folders.peek().list) if (folderPath(f.id).every(allow))
    targets.set(f.id,{ id:f.id, name:titleOf(f), samples:[] });
  for (const o of store.all('note',{archived:false})) {
    if (!allow(o)) continue;
    for (const t of o.tags || []) tags.set(t, (tags.get(t) || 0) + 1);
    const group = targets.get(o.folderId);
    if (group && group.samples.length < 12) group.samples.push({
      title:nameOf(o), text:textOf(o).slice(0,600), tags:o.tags
    });
  }
  return { existing:[...tags].sort((a,b) => b[1]-a[1]).map(([t]) => t), targets:[...targets.values()] };
}

async function ideas(o, {existing,targets}) {
  const text = textOf(o), out = {};
  if (!o.title?.trim() && text.length > 20) {
    const { suggestTitle } = await import('../../text/title.mjs'), t = suggestTitle(text);
    if (t) out.title = t;
  }
  if ((o.tags || []).length < 2) {
    const { suggestTags } = await import('../../text/tags.mjs');
    const tags = suggestTags(`${o.title || ''}\n${text}`,{existing,top:3})
      .map(t => typeof t === 'string' ? t : t.tag || t.name)
      .filter(t => t && !(o.tags || []).includes(t));
    if (tags.length) out.tags = [...(o.tags || []), ...tags];
  }
  if (!o.folderId && targets.length) {
    const { classify } = await import('../../text/classify.mjs');
    const best = classify(`${o.title || ''}\n${text}`,targets)[0];
    if (best?.score >= 0.5) out.folderId = best.id;
  }
  return out;
}

function describe(l) {
  if (!l.length) return '沒有要補的地方';
  const where = id => folderPath(id).map(titleOf).join('/');
  return { text: l.length > 1 ? `會整理 ${l.length} 篇，內文不動` : '內文不動', changes: l.flatMap(({ o, p }) => [p.title && { title: nameOf(o), field: '標題', from: '', to: p.title }, p.tags && { title: nameOf(o), field: '標籤', from: (o.tags || []).map((t) => '#' + t).join(' '), to: p.tags.map((t) => '#' + t).join(' ') }, p.folderId && { title: nameOf(o), field: '資料夾', from: '', to: where(p.folderId) }].filter(Boolean)) };
}

export async function prepareFiling(list, allow) {
  if (list.length > MAX) throw Error('一次最多整理 30 篇筆記，請縮小選取範圍');
  const l = [], context = list.length && samples(allow);
  for (const o of list) {
    const p = await ideas(o, context);
    if (Object.keys(p).length) l.push({ o,p });
  }
  const paths = l.flatMap(({p}) => p.folderId ? folderPath(p.folderId) : []);
  const verify = () => {
    if (paths.some(f => store.peek(f.id) !== f || !allow(f)) || l.some(({o}) => store.peek(o.id) !== o || !allow(o)))
      throw Error('筆記或資料夾已變動，請重新確認');
  };
  verify();
  return { preview:describe(l), apply() {
    verify();
    if (!l.length) return { message:'沒有要補的地方' };
    store.tx(l.length > 1 ? `歸類 ${l.length} 篇筆記` : `歸類「${nameOf(l[0].o)}」`, () => {
      for (const {o,p} of l) {
        store.update(o.id, p);
        if (p.title && o.title) renameLinks(o.id, o.title, p.title, allow);
      }
    });
    return { message: l.length > 1 ? `${l.length} 篇歸類好了` : `「${nameOf(store.peek(l[0].o.id))}」歸類好了`, ids: l.map((x) => x.o.id), open: l.length === 1 ? '#/notes/' + l[0].o.id : '#/notes' };
  }};
}

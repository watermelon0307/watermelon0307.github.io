// 文章裡的名字變連結：一般段落用 <Linked>，區塊編輯器在離開那一刻把第一次提到的名字換成 [[名字]]。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { routeOf } from '../../core/registry.mjs';
import { Spinner } from '../../core/ui.mjs';
import { castOf, loreOf, namesOf } from './data.mjs';
import { findNames, linkBlocks, nameList } from './names.mjs';

export function useNames(workId, skip) {
  const cast = castOf(workId), world = loreOf(workId), sig = [...cast, ...world].map((x) => x.id + x.title + (x.aliases || []).join()).join('|');
  return useMemo(() => nameList(workId ? namesOf(workId).filter((n) => n.id !== skip) : []), [workId, skip, sig]);
}
/** 一段文字，提到的角色與設定可以點。同一個名字只有第一次是連結，整段才不會到處都是線 */
export function Linked({ text, names, tag = 'p', class: c }) {
  const parts = useMemo(() => {
    const plain = String(text || '').replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (m, a, b) => b || a), out = [], seen = new Set(); let at = 0;
    for (const h of findNames(plain, names)) { if (seen.has(h.id)) continue; seen.add(h.id); const o = store.peek(h.id); if (!o) continue; out.push(plain.slice(at, h.from), html`<a key=${h.from} class="cr-link" href=${routeOf(o)}>${h.text}</a>`); at = h.to; }
    out.push(plain.slice(at)); return out;
  }, [text, names]);
  return html`<${tag} class=${c}>${parts}</${tag}>`;
}
let Editor = null;
/** 內文。打字時不去動使用者的字，停下來離開之後才把名字連起來（可以復原） */
export function Body({ id, blocks, names, placeholder }) {
  const [E, set] = useState(() => Editor), box = useRef(), now = useRef({}); now.current = { id, names };
  useEffect(() => { if (!E) import('../../editor/index.mjs').then((m) => { Editor = m.BlockEditor; set(() => Editor); }); }, []);
  const tie = () => { const { id: at, names: list } = now.current, o = store.peek(at); if (!o?.blocks?.length || !list.length) return; const next = linkBlocks(o.blocks, list); if (next !== o.blocks) store.update(at, { blocks: next }, { label: '名字變連結' }); };
  useEffect(() => tie, [id]);
  const out = (e) => { if (!box.current?.contains(e.relatedTarget)) setTimeout(() => { if (!box.current?.contains(document.activeElement)) tie(); }, 200); };
  return html`<div class="cr-body" ref=${box} onFocusOut=${out}>${E ? html`<${E} key=${id} blocks=${blocks || []} noteId=${id} placeholder=${placeholder} onChange=${(next, { merge, label } = {}) => store.update(id, { blocks: next }, { label: label || '編輯內文', merge: merge ? 'body' + id + merge : undefined })} />` : html`<${Spinner} label="編輯器打開中" />`}</div>`;
}

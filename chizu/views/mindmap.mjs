// 心智圖：中心是這份資料，往外是分組、再往外是每一筆和它的小項。在圖上改名、加、搬、刪，改的就是真的資料。
import { html, useRef, useMemo, useState } from '../core/lib.mjs';
import { cx, Btn, toast } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { MindMap } from '../graph/mind.mjs';
import { groupsOf, regroupValue } from './filter.mjs';
import { viewState } from './parts.mjs';
import { addOption, canOptions } from './edit.mjs';
import { parentField, buildTree, treeDiff } from './more-tree.mjs';
import { NONE, nameOf, colorField, colorOf, paintOf, Pick, asOptions, setPanel } from './more-parts.mjs';

const branchable = (source) => source.fields.filter((f) => ['status', 'select', 'multi', 'tags', 'person', 'check'].includes(f.type) && !f.hidden);
/** 第一層分什麼：自己選的，不然有母子關係就照母子，沒有才照狀態 */
function branchOf(source, view, items, up) {
  const id = view.opts?.branch; if (id === 'none') return null; if (id) return source.field(id) || null; if (view.group) return source.field(view.group);
  return up && source.kind !== 'task' && items.some((o) => source.get(o, up.id)?.length) ? null : source.stateField || branchable(source)[0] || null;
}
setPanel('mindmap', ({ source, view, opt }) => { const now = branchOf(source, view, source.items, parentField(source, view)); return html`<${Pick} label="第一層" value=${now?.id} none="直接放每一筆" options=${asOptions(branchable(source))} onChange=${(v) => opt({ branch: v || 'none' })} />`; }, { noFields: true });

function build(source, items, groups, up, paint) {
  const node = (n) => ({ id: n.id, text: nameOf(source, n.item), done: source.done(n.item) || undefined, color: !groups && paint && colorOf(source, paint, n.item) ? paintOf(colorOf(source, paint, n.item)) : undefined, children: n.kids.map(node) }), trees = (list) => buildTree(source, list, up).roots;
  if (!groups) return trees(items).map(node);
  const nested = new Set(up ? trees(items).flatMap(function deep(n) { return n.kids.flatMap((k) => [k.id, ...deep(k)]); }) : NONE), all = buildTree(source, items, up).by;      // 小項跟著它的母項走，不會在自己的分組再出現一次
  return groups.map((g) => ({ id: 'g:' + g.id, text: g.name, color: paintOf(g.color), children: g.items.filter((o) => !nested.has(o.id)).map((o) => node(all.get(o.id))) }));
}

export default function MindmapView(p) {
  const { source, view, items, patch, open, readonly, auto, today } = p, up = useMemo(() => parentField(source, view), [source.fields]), field = branchOf(source, view, items, up), alias = useRef(new Map()), handle = useRef(), [turn, setTurn] = useState(0), [sel, setAt] = useState(null);
  const groups = useMemo(() => (field ? groupsOf(source, items, field.id, { all: false, today }).filter((g) => g.items.length || (field.options && !g.none)) : null), [items, field?.id, source, today]), paint = colorField(source, view);
  const value = useMemo(() => ({ id: 'root', text: source.name, children: build(source, items, groups, up, paint) }), [items, groups, up, source, turn]), now = useRef(); now.current = { p, value, groups, field, up };
  const real = (n) => ({ ...n, id: alias.current.get(n.id) || n.id, children: (n.children || NONE).map(real) }), again = () => setTurn((n) => n + 1);

  function change(tree) {
    const c = now.current, s = source.again?.() || source, ops = treeDiff(c.value, real(tree)); if (!ops.length) return; let back = false; const say = (t) => { toast(t, { tone: 'warn' }); back = true; };
    const group = (id) => c.groups?.find((g) => 'g:' + g.id === id), idOf = (id) => alias.current.get(id) || id, isItem = (id) => id !== 'root' && !String(id).startsWith('g:');
    /** 掛在某個節點底下，等於哪些欄位的值 */
    const under = (parent, item) => { const pid = idOf(parent), g = group(pid), out = {}; if (c.up) out[c.up.id] = isItem(pid) ? [pid] : NONE; if (g && c.field) out[c.field.id] = item ? regroupValue(s, item, c.field.id, c.groups.find((x) => x.items.some((o) => o.id === item.id)), g) : g.none ? null : g.value; return out; };
    const dead = ops.filter((o) => o.op === 'del' && isItem(o.id)).map((o) => o.id);
    try {
      store.tx('修改心智圖', () => {
        for (const o of ops) {
          if (o.op === 'text') { if (o.id === 'root') { say('中間這個名字，到這份資料的標題改。'); continue; } const g = group(o.id); if (!g) { s.set([o.id], 'title', o.text); continue; } if (g.none || !canOptions(s, c.field)) { say('這個分組的名字不能在這裡改。'); continue; } s.updateField(c.field.id, { options: c.field.options.map((x) => (x.id === g.id ? { ...x, name: o.text } : x)) }); }
          else if (o.op === 'add') {
            const old = store.peek(idOf(o.id)); if (old) { if (old.deletedAt) store.restore(old.id); continue; }                                            // 圖上按了復原，把刪掉的救回來
            if (o.parent === 'root' && c.field?.options && canOptions(s, c.field)) { const made = addOption(s, c.field, o.text); if (made) alias.current.set(o.id, 'g:' + made.id); continue; }
            if (isItem(idOf(o.parent)) && !c.up) { say('這份資料還沒有「上一層」的欄位，不能再往下分。'); continue; }
            const after = idOf(o.after), made = s.create({ title: o.text, ...under(o.parent) }, after && isItem(after) ? { after } : {}); alias.current.set(o.id, made.id);
          } else if (o.op === 'move') {
            if (!isItem(o.id)) { back = true; continue; } if (isItem(idOf(o.parent)) && !c.up) { say('這份資料還沒有「上一層」的欄位，不能放到別筆底下。'); continue; }
            const after = o.after && idOf(o.after); s.move([o.id], { ...(after && isItem(after) ? { after } : {}), values: under(o.parent, s.item(o.id)) });
          } else if (!isItem(o.id)) { say('分組不能在這裡刪，到看板的欄位選單改。'); }
        }
        if (dead.length) s.remove(dead.filter((id) => s.item(id)));
      });
      if (dead.length) toast(dead.length > 1 ? `已刪除 ${dead.length} 筆` : '已移到垃圾桶', { undo: true, icon: 'trash' });
    } catch (e) { say(e.message); }
    if (back) again();
  }
  if (!items.length && !groups?.length) return p.empty;
  // 圖上沒有「選到誰」的通知，點完或按完鍵再問一次
  const look = () => setTimeout(() => { const n = handle.current?.selected?.(), id = n && (alias.current.get(n.id) || n.id); setAt(id || null); }, 30), at = sel && source.item(sel);
  return html`<div class=${cx('mv-mm', auto && 'is-auto')} onPointerUp=${look} onKeyUp=${look}><${MindMap} key=${view.id + '|' + (field?.id || '') + '|' + turn} value=${value} onChange=${(_, { tree }) => change(tree)} readOnly=${readonly} handle=${handle} label=${`${source.name}的心智圖`} title=${source.name}
    options=${{ structure: 'both', look: 'soft', embed: auto, ...view.opts?.mind }} onOptions=${(m) => patch({ opts: { ...view.opts, mind: { ...view.opts?.mind, ...m } } }, viewState)}/>${at && html`<div class="mv-mm-o"><${Btn} size="s" icon="arrow-square-out" onClick=${() => open(at)}>打開「${nameOf(source, at)}」</${Btn}></div>`}</div>`;
}

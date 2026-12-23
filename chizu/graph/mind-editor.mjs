// 心智圖的編輯狀態：現在的樹、選到誰、復原與重做。不碰畫面，指令都是「對選到的節點做某件事」。
//   const ed = new MindEditor(tree, { onChange(tree), onSelect(id), onView() }, { readOnly })　　onView：唯讀時收合了，畫面要重排，但內容沒變
//   ed.child() ed.sibling('after'|'before') ed.remove() ed.duplicate() ed.set(欄位) ed.paste(大綱) ed.copy() ed.undo() …
//   會新增節點的指令回傳新節點的 id；沒做成（例如刪中心主題）回傳 null。
import { outlineToTree, treeToOutline } from './outline.mjs';
import * as ops from './mind-ops.mjs';

const KEEP = 300;                                                                // 最多可以退幾步

export class MindEditor {
  constructor(tree, on = {}, { readOnly = false } = {}) { Object.assign(this, { on, readOnly }); this.load(tree); }
  // 換成外面給的內容：以前的步驟對不上了，復原記錄重新開始
  load(tree) { this.tree = tree; this.past = []; this.future = []; this.merging = null; if (!ops.find(tree, this.select)) this.select = null; }

  get node() { return this.select ? ops.find(this.tree, this.select)?.node ?? null : null; }
  get isRoot() { return this.select === this.tree.id; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  // 所有改動都從這裡進去。merge 相同的連續改動（打字、拉顏色）合成一步
  apply(next, select = this.select, { merge = null } = {}) {
    if (next === this.tree) { this.pick(select); return false; }
    if (!(merge && merge === this.merging)) { this.past.push({ tree: this.tree, select: this.select }); if (this.past.length > KEEP) this.past.shift(); }
    this.merging = merge; this.future = [];
    this.commit(next, select);
    return true;
  }
  commit(tree, select) {
    this.tree = tree;
    // 選到的節點被收進去了：改選看得到的那一層
    this.select = this.visible(select); this.on.onChange?.(tree); this.on.onSelect?.(this.select);
  }
  visible(id) {
    const path = []; let hit = null;
    const go = (n) => { path.push(n); if (n.id === id) hit = path.find((p, i) => p.collapsed && i < path.length - 1) || n; else for (const k of n.children || []) if (!hit) go(k); path.pop(); };
    if (id) go(this.tree);
    return hit?.id ?? null;
  }
  pick(id) { const next = this.visible(id); if (next === this.select) return; this.select = next; this.merging = null; this.on.onSelect?.(next); }

  undo() { return this.travel(this.past, this.future); }
  redo() { return this.travel(this.future, this.past); }
  travel(from, to) {
    const step = from.pop(); if (!step) return false;
    to.push({ tree: this.tree, select: this.select }); this.merging = null; this.commit(step.tree, step.select ?? this.select);
    return true;
  }
  // 剛新增、一個字都沒打就放棄：當作沒發生過，不留一步空的復原
  forget() { const step = this.past.pop(); this.merging = null; if (step) this.commit(step.tree, step.select); }

  // ---------- 指令 ----------
  child(text = '', more) { return this.add(ops.newNode(text, more), (n) => ops.addChild(this.tree, this.select ?? this.tree.id, n)); }
  sibling(where = 'after', text = '') { return this.isRoot || !this.select ? this.child(text) : this.add(ops.newNode(text), (n) => ops.addSibling(this.tree, this.select, n, where)); }
  add(node, place) { if (this.readOnly) return null; this.apply(place(node), node.id, { merge: 'new:' + node.id }); return node.id; }
  remove() { if (this.readOnly || !this.select || this.isRoot) return false; return this.apply(ops.remove(this.tree, this.select), ops.nextAfterRemove(this.tree, this.select)); }
  duplicate() { const at = this.node && ops.find(this.tree, this.select); if (this.readOnly || !at?.parent) return null; const copy = fresh(at.node); this.apply(ops.addSibling(this.tree, this.select, copy), copy.id); return copy.id; }
  // 新增後打的第一段字和「新增」算同一步；之後每改一次各算一步
  setText(id, text) { const ok = this.apply(ops.update(this.tree, id, { text }), this.select, { merge: 'new:' + id }); this.merging = null; return ok; }
  set(patch, id = this.select, merge) { if (this.readOnly || !id) return false; return this.apply(ops.update(this.tree, id, patch), this.select, { merge }); }
  toggleDone(id = this.select) { const n = ops.find(this.tree, id)?.node; return n ? this.set({ done: n.done === undefined ? false : !n.done }, id) : false; }
  move(id, parent, index, more) { return this.readOnly ? false : this.apply(ops.move(this.tree, id, parent, index, more), id); }
  indent() { return this.step(ops.indent); }
  outdent() { return this.step(ops.outdent); }
  shift(by) { return this.step((tree, id) => ops.shiftBy(tree, id, by)); }
  step(fn) { return this.readOnly || !this.select ? false : this.apply(fn(this.tree, this.select)); }
  // 收合只是看的方式：唯讀時也可以收，只是不往外通知
  fold(id = this.select, on) { return this.view(ops.fold(this.tree, id, on)); }
  foldTo(level) { return this.view(ops.foldTo(this.tree, level)); }
  view(next) {
    if (next === this.tree) return false;
    if (!this.readOnly) return this.apply(next);
    this.tree = next; this.select = this.visible(this.select); this.on.onView?.(); this.on.onSelect?.(this.select); return true;
  }

  // ---------- 剪貼：就是大綱文字，可以貼到任何地方，也可以從任何地方貼進來 ----------
  copy(id = this.select) { const n = id && ops.find(this.tree, id)?.node; return n ? treeToOutline(n) : ''; }
  paste(text) {
    if (this.readOnly || !String(text || '').trim()) return null;
    const holder = outlineToTree(text, { title: '' }), list = (holder.text === '' && holder.children.length ? holder.children : [holder]).map(fresh);
    let tree = this.tree; for (const n of list) tree = ops.addChild(tree, this.select ?? tree.id, n);
    this.apply(tree, list[0].id);
    return list[0].id;
  }
}
// 複製出來的要有自己的 id，不然兩個節點會被當成同一個
const fresh = (n) => ({ ...n, ...ops.newNode(n.text), side: undefined, color: n.color, icon: n.icon, children: (n.children || []).map(fresh) });

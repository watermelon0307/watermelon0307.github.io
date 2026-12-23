// 復原與重做。每一步只記「動過哪幾塊」與「順序有沒有變」，所以同步、芝芝在別處改的內容不會被一起退掉。
import { shortId } from '../core/id.mjs';

const PAUSE = 1200, LIMIT = 300;
export class History {
  constructor() { this.undos = []; this.redos = []; this.id = shortId(5); this.count = 0; }

  // 記一步，回傳這一步的代號：同一步裡的連續打字代號不變，外面用它把自己的復原步驟也併在一起
  record(prev, next, { before, after, label, merge }) {
    const now = Date.now(), change = diff(prev, next);
    let top = this.undos[this.undos.length - 1];
    if (merge && top?.merge === merge && !top.closed && now - top.time < PAUSE) extend(top, change);
    else {
      top = { ...change, merge, label, before, key: `ed-${this.id}-${++this.count}` };
      this.undos.push(top);
      if (this.undos.length > LIMIT) this.undos.shift();
    }
    top.after = after; top.time = now;
    this.redos = [];
    return top.key;
  }
  // 到這裡為止算一步（移動游標、句子結束），接著打的另起一步
  close() { const top = this.undos[this.undos.length - 1]; if (top) top.closed = true; }

  get canUndo() { return this.undos.length > 0; }
  get canRedo() { return this.redos.length > 0; }

  // 回 { blocks, sel, label }；沒有可以動的就回 null
  step(blocks, dir) {
    const from = dir === 'undo' ? this.undos : this.redos, to = dir === 'undo' ? this.redos : this.undos;
    while (from.length) {
      const s = from.pop(), next = replay(blocks, s, dir);
      s.closed = true;
      to.push(s);
      if (next !== blocks) return { blocks: next, sel: dir === 'undo' ? s.before : s.after, label: s.label };
    }
    return null;
  }
}

export function diff(prev, next) {
  const old = new Map(prev.map((b) => [b.id, b])), blocks = new Map();
  for (const b of next) { const was = old.get(b.id) || null; if (was !== b) blocks.set(b.id, [was, b]); old.delete(b.id); }
  for (const b of old.values()) blocks.set(b.id, [b, null]);
  const moved = prev.length !== next.length || prev.some((b, i) => b.id !== next[i].id);
  return { blocks, order: moved ? [prev.map((b) => b.id), next.map((b) => b.id)] : null };
}
function extend(step, change) {
  for (const [id, [was, now]] of change.blocks) {
    const had = step.blocks.get(id);
    if (had) had[1] = now; else step.blocks.set(id, [was, now]);
  }
  if (change.order) step.order = [step.order ? step.order[0] : change.order[0], change.order[1]];
}
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function replay(blocks, step, dir) {
  const [now, to] = dir === 'undo' ? [1, 0] : [0, 1], cur = new Map(blocks.map((b) => [b.id, b])), ids = [...cur.keys()];
  let touched = false;
  for (const [id, pair] of step.blocks) {
    const have = cur.get(id);
    if (!pair[to]) touched = cur.delete(id) || touched;
    else if (have ? same(have, pair[now]) && !same(have, pair[to]) : !pair[now]) { cur.set(id, pair[to]); touched = true; }      // 別處又改過的那一塊不碰
  }
  if (!touched && !step.order) return blocks;
  const order = !step.order ? ids : sameList(ids, step.order[now]) ? step.order[to] : patchOrder(ids, step.order[to], cur);
  const next = order.map((id) => cur.get(id)).filter(Boolean);
  return next.length && !(next.length === blocks.length && next.every((b, i) => b === blocks[i])) ? next : blocks;
}
// 順序在別處也動過：留著現在的，只把這一步拿掉的放回原本的鄰居後面
function patchOrder(ids, want, cur) {
  const out = ids.filter((id) => cur.has(id));
  want.forEach((id, i) => {
    if (!cur.has(id) || out.includes(id)) return;
    let k = i - 1;
    while (k >= 0 && !out.includes(want[k])) k--;
    out.splice(k < 0 ? 0 : out.indexOf(want[k]) + 1, 0, id);
  });
  return out;
}

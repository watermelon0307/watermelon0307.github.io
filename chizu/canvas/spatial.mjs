// 空間索引：依大小分層的格子。幾千個節點時，找「這塊畫面裡有誰」「游標底下有誰」不必全部掃一遍。
// 每個項目最多落在 2×2 格，大框小框混在一起也不會退化。

const MIN_LEVEL = 7;             // 最小的格子邊長 128
const SPAN = 2 ** 21;

export class SpatialIndex {
  constructor() { this.items = new Map(); this.levels = new Map(); this.stamp = 0; }

  get size() { return this.items.size; }

  set(id, box) {
    const old = this.items.get(id);
    if (old && old.x === box.x && old.y === box.y && old.w === box.w && old.h === box.h) return;
    if (old) this.delete(id);
    const level = Math.max(MIN_LEVEL, Math.ceil(Math.log2(Math.max(box.w, box.h, 1)))), size = 2 ** level;
    const it = { id, x: box.x, y: box.y, w: box.w, h: box.h, level, stamp: 0, keys: [] };
    let L = this.levels.get(level);
    if (!L) this.levels.set(level, (L = { cells: new Map(), items: new Set() }));
    const x1 = Math.floor((box.x + box.w) / size), y1 = Math.floor((box.y + box.h) / size);
    for (let cx = Math.floor(box.x / size); cx <= x1; cx++) {
      for (let cy = Math.floor(box.y / size); cy <= y1; cy++) {
        const key = cx * SPAN + cy, cell = L.cells.get(key);
        if (cell) cell.add(it); else L.cells.set(key, new Set([it]));
        it.keys.push(key);
      }
    }
    L.items.add(it);
    this.items.set(id, it);
  }

  delete(id) {
    const it = this.items.get(id);
    if (!it) return;
    const L = this.levels.get(it.level);
    for (const key of it.keys) { const cell = L.cells.get(key); cell.delete(it); if (!cell.size) L.cells.delete(key); }
    L.items.delete(it);
    if (!L.items.size) this.levels.delete(it.level);
    this.items.delete(id);
  }

  clear() { this.items.clear(); this.levels.clear(); }

  // 和 box 有碰到的 id（正框比對；旋轉過的節點由呼叫端再精算）
  query(box) {
    const out = [], stamp = ++this.stamp, bx1 = box.x + box.w, by1 = box.y + box.h;
    const take = (it) => {
      if (it.stamp === stamp) return;
      it.stamp = stamp;
      if (it.x <= bx1 && box.x <= it.x + it.w && it.y <= by1 && box.y <= it.y + it.h) out.push(it.id);
    };
    for (const [level, L] of this.levels) {
      const size = 2 ** level, x0 = Math.floor(box.x / size), x1 = Math.floor(bx1 / size), y0 = Math.floor(box.y / size), y1 = Math.floor(by1 / size);
      // 範圍比項目還多格（縮得很小的時候）就直接掃項目
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > L.items.size) { for (const it of L.items) take(it); continue; }
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const cell = L.cells.get(cx * SPAN + cy); if (cell) for (const it of cell) take(it); }
    }
    return out;
  }

  // 全部項目的外框（內容邊界、小地圖用）
  bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of this.items.values()) {
      if (it.x < x0) x0 = it.x;
      if (it.y < y0) y0 = it.y;
      if (it.x + it.w > x1) x1 = it.x + it.w;
      if (it.y + it.h > y1) y1 = it.y + it.h;
    }
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
}

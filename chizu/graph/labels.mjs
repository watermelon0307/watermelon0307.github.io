// 標籤排位：節點名稱、關係名稱、群名都從這裡要位置，彼此不重疊；縮小時只留重要的，放大才慢慢全部出現。
// 上一格有出現的優先留在原來那一側，拖曳與縮放時標籤才不會閃來閃去。
import { textWidth, clip, wrap, clampLines } from './text.mjs';

const CELL = 64, GAP = 4, RING = 4;
export const TAG = { x: 9, y: 4 };                        // 正在看的節點：名稱寫在一張小籤上，左右、上下的留白

// 占位表：畫面切成小格，只和同一格的比
export class Boxes {
  constructor() { this.cells = new Map(); this.list = []; }
  reset() { this.cells.clear(); this.list.length = 0; return this; }
  each(x, y, w, h, fn) {
    for (let cx = Math.floor(x / CELL), ex = Math.floor((x + w) / CELL); cx <= ex; cx++) for (let cy = Math.floor(y / CELL), ey = Math.floor((y + h) / CELL); cy <= ey; cy++) {
      const cell = this.cells.get(cx * 65536 + cy);
      if (cell) for (const b of cell) if (fn(b, cx, cy) === false) return false;
    }
    return true;
  }
  add(x, y, w, h, soft = -1) {
    const box = { x, y, w, h, soft };
    for (let cx = Math.floor(x / CELL), ex = Math.floor((x + w) / CELL); cx <= ex; cx++) for (let cy = Math.floor(y / CELL), ey = Math.floor((y + h) / CELL); cy <= ey; cy++) {
      const k = cx * 65536 + cy, cell = this.cells.get(k);
      if (cell) cell.push(box); else this.cells.set(k, [box]);
    }
  }
  // 文字框完全不能疊；壓到節點（soft）就回報壓了多少面積，讓呼叫端挑壓最少的那一側
  cover(x, y, w, h, self) {
    let soft = 0;
    const ok = this.each(x, y, w, h, (b, cx, cy) => {
      const ox = Math.min(x + w, b.x + b.w) - Math.max(x, b.x), oy = Math.min(y + h, b.y + b.h) - Math.max(y, b.y);
      if (ox <= 0 || oy <= 0 || (b.soft >= 0 && b.soft === self)) return true;
      if (b.soft < 0) return false;
      if (cx === Math.floor(Math.max(x, b.x) / CELL) && cy === Math.floor(Math.max(y, b.y) / CELL)) soft += ox * oy;      // 跨好幾格的節點只算一次
      return true;
    });
    return ok ? soft / (w * h) : Infinity;
  }
}

// 候選位置，依順序挑：下、上、右、左，再來是四個斜角
const D = 0.62, SIDES = [
  (r, w) => [-w / 2, r + GAP], (r, w, h) => [-w / 2, -r - GAP - h], (r, w, h) => [r + GAP + 1, -h / 2], (r, w, h) => [-r - GAP - 1 - w, -h / 2],
  (r) => [r * D + 2, r * D + 3], (r, w) => [-r * D - 2 - w, r * D + 3], (r, w, h) => [r * D + 2, -r * D - 3 - h], (r, w, h) => [-r * D - 2 - w, -r * D - 3 - h]
];
const TRY = SIDES.map((_, k) => k);
const SLIDE = [0.5, 0.4, 0.6, 0.31, 0.69];                  // 關係名稱先放線的正中間，被擋住就沿著線往兩端挪
const SEAT = 1e7;                                           // 留位子用的號碼，不會和節點的混在一起

// 一個節點的名稱要用多大的字、多寬（畫面像素）
export function nameOf({ scene, theme, textScale }, i) {
  const hub = scene.r[i] > 15, size = Math.round((11.5 + Math.min(3.5, Math.max(0, scene.r[i] - 9) * 0.26)) * textScale * 2) / 2, weight = hub ? theme.weight.title : theme.weight.medium;
  const measure = (s) => textWidth(s, size, theme.font.ui, weight), line = clip(scene.titles[i], size * 11.5, measure);
  return { lines: [line], size, weight, w: measure(line), h: size * 1.25 };
}

export class Labeler {
  constructor() { this.boxes = new Boxes(); this.live = new Map(); this.words = new Map(); this.slid = new Map(); }
  // 換資料時照節點 id 帶過去；字型換了就全部重排
  carry(oldIds, at) { const live = new Map(); for (const [i, v] of this.live) { const j = at.get(oldIds[i]); if (j !== undefined) live.set(j, v); } this.live = live; this.words.clear(); this.slid.clear(); }
  forget() { this.words.clear(); }

  // 每格畫面開頭：清空占位表，工具列、圖例蓋住的地方不放字，看得清楚的節點也先佔好
  begin(f) {
    const boxes = this.boxes.reset(); for (const b of f.blocks || []) boxes.add(b.x, b.y, b.w, b.h);
    if (f.seen.length < 1200 || f.z > 0.6) for (const i of f.seen) if (f.pr[i] > 4.5) { const r = f.pr[i] + 1.5; boxes.add(f.px[i] - r, f.py[i] - r, r * 2, r * 2, i); }
  }
  // f：paint.mjs 的一格畫面。回傳要畫的節點標籤；f.fading 表示還有標籤在淡入淡出
  nodes(f) {
    const { scene, theme, dt } = f, { boxes } = this, out = [], done = new Set(), most = f.labelLimit;
    if (f.labels === false && !f.special.length) { this.live.clear(); return out; }
    const place = (i, strong) => { if (done.has(i)) return; done.add(i); const l = this.fit(f, i, strong, boxes); if (l) out.push(l); };
    for (const i of f.special) place(i, true);
    if (f.labels !== false) {
      for (const i of f.near) if (out.length < most) place(i, true);
      // 畫面裡最重要的幾個，縮得再小也看得到名字，才知道自己在哪裡
      this.top = new Set(); for (const i of scene.order) { if (this.top.size >= f.labelTop) break; if (f.shown[i]) this.top.add(i); }
      for (const i of this.top) if (out.length < most) place(i, false);
      for (const i of scene.order) if (out.length < most && this.live.has(i) && f.shown[i]) place(i, false);
      let tries = 0;
      for (const i of scene.order) { if (out.length >= most || tries > 900) break; if (f.shown[i] && !done.has(i)) { tries++; place(i, false); } }
    }
    return this.fade(f, out, dt, theme);
  }

  wish(f, i, strong) {
    if (strong) return 1;
    const mood = f.mood[i], size = f.pr[i] * f.labelScale;
    // 出現的門檻比消失的高一點：剛好卡在邊界時不會閃
    return mood < -0.35 || !(this.top.has(i) || size > (this.live.has(i) ? 4.2 : 4.7)) ? 0 : mood < 0 ? 1 + mood / 0.7 : 1;
  }
  fit(f, i, strong, boxes) {
    const want = this.wish(f, i, strong);
    if (want < 0.06) return null;
    const x = f.px[i], y = f.py[i], t = this.words.get(i)?.key === f.z2 ? this.words.get(i) : this.text(f, i), was = this.live.get(i), full = f.big.has(i), r = f.pr[i] + (full ? RING : 0);
    const s = full ? this.whole(f, i, t) : t;
    let side = -1, best = Infinity;
    for (const k of was ? [was.side, ...TRY] : TRY) {
      const [ox, oy] = SIDES[k](r, s.w, s.h), out = Math.max(0, 4 - x - ox, x + ox + s.w - f.w + 4) / s.w;          // 超出畫面左右的部分會被切掉
      const hit = boxes.cover(x + ox, y + oy, s.w, s.h, i) * 2.5 + out * 4, cost = hit + (k === was?.side ? 0 : 0.012 * k + 0.01);
      if (cost < best) { best = cost; side = k; }
      if (hit < 0.001) break;                                                       // 照喜好順序試的，第一個完全沒擋到的就是最好的
    }
    if (side < 0 && full) side = was?.side ?? 0;                                    // 正在看的那一個，再擠也要顯示
    if (side < 0 || (best > 0.25 && !strong)) return null;
    const [ox, oy] = SIDES[side](r, s.w, s.h);
    boxes.add(x + ox - 2, y + oy - 1, s.w + 4, s.h + 2);
    return { i, side, ...s, want, full };
  }
  // 大節點的字大一點、粗一點；拉近時整體再放大一些
  text(f, i) {
    const t = { key: f.z2, ...nameOf(f, i) };
    this.words.set(i, t);
    return t;
  }
  whole(f, i, t) {
    const size = Math.max(12.5 * f.textScale, t.size), measure = (s) => textWidth(s, size, f.theme.font.ui, f.theme.weight.title), room = Math.min(size * 17, f.w * 0.62);
    const lines = clampLines(wrap(f.scene.titles[i], room, measure), 3, room, measure);
    return { lines, size, weight: f.theme.weight.title, h: lines.length * size * 1.3 + TAG.y * 2, w: Math.max(...lines.map(measure)) + TAG.x * 2 };
  }

  fade(f, placed, dt, theme) {
    const quick = theme.calm || f.still, step = quick ? 1 : dt / 150, now = new Set(), out = [];
    for (const l of placed) { const was = this.live.get(l.i), a = Math.min(l.want, (was?.a ?? 0) + step); now.add(l.i); this.live.set(l.i, { ...l, a }); if (a < l.want) f.fading = true; }
    for (const [i, l] of this.live) {
      if (!now.has(i)) { l.a -= step; if (l.a <= 0.02 || !f.shown[i]) { this.live.delete(i); continue; } f.fading = true; }
      const [ox, oy] = SIDES[l.side](f.pr[i] + (l.full ? RING : 0), l.w, l.h);
      out.push({ ...l, x: f.px[i] + ox, y: f.py[i] + oy });
    }
    return out;
  }

  // 關係名稱寫在線上。先在線的中間留個位子，節點名稱有別的邊可以放就會讓開；真的排的時候整條線都放不下就不顯示
  book(f, edges) {
    const size = 11 * f.textScale, measure = (s) => textWidth(s, size, f.theme.font.ui, f.theme.weight.medium);
    this.booked = [];
    for (const e of edges) {
      const text = clip(e.rel, size * 9, measure), w = measure(text) + 10, h = size * 1.5, own = SEAT + e.k;
      if (e.span < w * (e.lit ? 0.7 : 1.15)) continue;
      const p = e.spot(0.5); this.boxes.add(p.x - w / 2, p.y - h / 2, w, h, own); this.booked.push({ e, text, w, h, size, own });
      if (this.booked.length > 140) break;
    }
  }
  relations() {
    const out = [];
    for (const { e, text, w, h, size, own } of this.booked) {
      if (out.length > 90) break;
      const spot = this.slide(e, w, h, own); if (!spot) continue;
      this.boxes.add(spot.x, spot.y, w, h); out.push({ text, ...spot, w, h, size, lit: e.lit, alpha: e.alpha });
    }
    return out;
  }
  slide(e, w, h, own) {
    const was = this.slid.get(e.k); let best = null, least = 0.25;
    for (const t of was ? [was, ...SLIDE] : SLIDE) {
      const p = e.spot(t), x = p.x - w / 2, y = p.y - h / 2, cost = this.boxes.cover(x, y, w, h, own);
      if (cost < least) { least = cost; best = { x, y }; this.slid.set(e.k, t); }
      if (cost < 0.02) break;
    }
    return best;
  }
  // 群名要比節點名稱先佔位
  groups(f, list) {
    const out = [];
    for (const g of list) {
      const measure = (s) => textWidth(s, g.size, f.theme.font.title, f.theme.weight.title), text = clip(g.name, g.size * 9, measure), w = measure(text), h = g.size * 1.25, x = g.x - w / 2, y = g.y - h / 2;
      if (this.boxes.cover(x - 4, y, w + 8, h, -2) === Infinity) continue;
      this.boxes.add(x - 4, y, w + 8, h); out.push({ ...g, text, w, h, x, y });
    }
    return out;
  }
}

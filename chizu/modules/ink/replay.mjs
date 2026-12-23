// 回放：把「什麼時候寫了哪一筆」變成時間軸，再一筆一筆畫回去。上半是純函式，下半是控制紙面的 Player。
import { Live } from './engine/paint.mjs';
import { boxOf, partOf, isText } from './engine/strokes.mjs';
import { pointsBox } from '../../canvas/geom.mjs';

const endOf = (s) => s.t + (s.d || 0);
/** 所有頁面裡有時間的筆畫，照寫的先後 */
export const written = (pages) => pages.flatMap((p) => (p.strokes || []).filter((s) => s.t).map((s) => ({ id: p.id, s, from: s.t, to: endOf(s) }))).sort((a, b) => a.from - b.from);
/** 停下來想的時間縮短，寫字的速度不變 → { total 毫秒, wall(毫秒) → 當時的時刻, at(時刻) → 毫秒 } */
export function timeline(items, gap = 700) {
  const parts = []; let play = 0, end = 0;
  for (const x of items) {
    if (!parts.length) { parts.push({ play: 0, wall: x.from, len: x.to - x.from }); end = x.to; continue; }
    const last = parts.at(-1), idle = x.from - end; if (idle > gap) { play = last.play + last.len + gap; parts.push({ play, wall: x.from, len: x.to - x.from }); } else last.len = Math.max(last.len, x.to - last.wall); end = Math.max(end, x.to);
  }
  const z = parts.at(-1), total = z ? z.play + z.len : 0;
  return { total, wall: (ms) => { let p = parts[0]; for (const x of parts) if (x.play <= ms) p = x; return p ? p.wall + Math.min(Math.max(0, ms - p.play), p.len) : 0; }, at: (t) => { let p = parts[0]; for (const x of parts) if (x.wall <= t) p = x; return p ? p.play + Math.min(Math.max(0, t - p.wall), p.len) : 0; } };
}
/** 錄音中間暫停過：segs 是 [錄音的第幾秒, 那時的時刻] */
export const wallOf = (rec, sec) => { let g = [0, rec.at]; for (const s of rec.segs || []) if (s[0] <= sec + 0.001) g = s; return g[1] + (sec - g[0]) * 1000; };
/** 這個時刻在錄音的第幾秒；不在這段錄音裡回 null */
export function secOf(rec, t) {
  const segs = rec.segs?.length ? rec.segs : [[0, rec.at]];
  for (let i = segs.length - 1; i >= 0; i--) if (t >= segs[i][1] - 1500) { const len = (i + 1 < segs.length ? segs[i + 1][0] : rec.dur) - segs[i][0], s = (t - segs[i][1]) / 1000; return s <= len + 1 ? Math.min(Math.max(0, segs[i][0] + s), rec.dur) : null; }
  return null;
}
/** 這一筆是哪段錄音的時候寫的 → { rec, sec } */
export function heardAt(recordings, s) { if (!s?.t) return null; for (const rec of recordings || []) { const sec = secOf(rec, s.t); if (sec !== null) return { rec, sec }; } return null; }

export class Player {
  constructor(sheet, items, dim) { this.sheet = sheet; this.items = items; this.dim = dim; this.i = 0; this.at = -1; sheet.selection?.close(); sheet.tapOnly = true; }
  /** 跳到某個時刻：整個重畫 */
  seek(at) { this.at = at; this.i = this.items.findIndex((x) => x.to > at); if (this.i < 0) this.i = this.items.length; this.sheet.wet.wipe(); this.sheet.setClock({ at, dim: this.dim }); this.tip(); }
  /** 往前走一點：只補新寫好的幾筆 */
  go(at) {
    if (at < this.at || at - this.at > 5000 || !this.sheet.clock) return this.seek(at); this.at = at; this.sheet.clock.at = at;
    while (this.i < this.items.length && this.items[this.i].to <= at) { const { id, s } = this.items[this.i++]; if (s.b === 'highlighter') this.sheet.repaint(id, boxOf(s)); else this.sheet.drawOnTop(id, s); }
    this.tip();
  }
  // 寫到一半的那一筆
  tip() {
    const x = this.items[this.i], { sheet } = this, { wet } = sheet; if (!x || x.from > this.at || isText(x.s)) return wet.wipe();
    const page = sheet.page(x.id), spot = sheet.spot.get(x.id); if (!spot) return; if (this.shown !== x) { this.shown = x; const b = boxOf(x.s); sheet.goY(x.id, b.y + b.h / 2); }
    if (wet.stale) wet.place(sheet.visible(), sheet.dpr); wet.under(x.s.b === 'highlighter', 0.42);
    const pts = partOf(x.s, (this.at - x.from) / Math.max(1, x.to - x.from)), b = pointsBox(pts), pad = boxOf(x.s).w ? 40 : 10, u = sheet.unit; wet.paint({ x: spot.left + (b.x - pad) * u, y: spot.top + (b.y - pad) * u, w: (b.w + pad * 2) * u, h: (b.h + pad * 2) * u }, (g) => { wet.at(g, spot, u); new Live(x.s, sheet.lookOf(page)).draw(g, pts); });
  }
  close() { this.sheet.wet.wipe(); this.sheet.tapOnly = false; this.sheet.setClock(null); this.sheet.setTool(this.sheet.tool); }
}

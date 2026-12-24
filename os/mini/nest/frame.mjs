// 一間房間的畫面：把照片、會動的東西、現在的光線接上 plate，資料變了就只重畫變了的部分。
import { h, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL } from '../../social/media.mjs';
import { Plate } from './plate.mjs';
import { Links } from './link.mjs';
import { GOODS, inkName } from './goods.mjs';
import { things, picture, portrait } from './scene.mjs';
import { partOf, sample, sampleView } from './shell.mjs';
import { toText } from './iso.mjs';
import { whole } from './acts.mjs';

/** 現在幾點，切成一刻鐘一格：光線慢慢走，不用一直重畫 */
export const clockHour = (t = Date.now()) => { const d = new Date(t); return Math.round((d.getHours() + d.getMinutes() / 60) * 4) / 4 % 24; };
export const lightNow = () => { const v = prefs.peek('nest:light', 'auto'); return v === 'auto' ? clockHour() : +v; };
const minutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
/** 「傍晚 17:20」「夜裡，燈亮著 3 盞」 */
export function mood(room) { const auto = prefs.peek('nest:light', 'auto') === 'auto', hour = lightNow(), n = things(room).filter((o) => o.l && GOODS.get(o.k).lamp).length; return partOf(hour) + (auto ? ' ' + time.clock(Date.now()) : '的光') + (n && (hour < 6.5 || hour > 17) ? '，' + n + ' 盞燈亮著' : ''); }

export class Frame {
  /** o：{ room() 目前的房間資料, more() 額外的畫面選項, label, tap, grab, onzoom, after } */
  constructor(app, v, o) {
    this.app = app; this.v = v; this.o = o; this.urls = new Map(); this.links = new Links(app, () => this.draw()); this.plate = new Plate(o);
    this.el = h('div.nest-plate', { keep: true, 'data-audit': 'off' }, this.plate.svg); this.min = minutes(); this.#beat(); v.on(() => { clearTimeout(this.t); clearTimeout(this.late); cancelAnimationFrame(this.raf); this.links.stop(); });
  }
  // 每分鐘看一次：鐘的指針、窗外的光。畫面沒變就不會動到任何節點
  #beat() { this.t = setTimeout(() => { if (!this.v.alive) return; const m = minutes(); if (m !== this.min && !document.hidden) { this.min = m; this.draw(); this.o.minute?.(); } this.#beat(); }, 15e3); }
  opt() { return { hour: lightNow(), urls: this.urls, live: this.links.all(), clock: this.min, ...this.o.more?.() }; }
  /** 很多地方同時叫它，下一個畫格只畫一次；拖東西的時候用 now() 馬上畫 */
  draw() { if (!this.raf && this.v.alive) { this.raf = requestAnimationFrame(() => this.now()); this.late = setTimeout(() => this.now(), 120); } }
  now() {
    cancelAnimationFrame(this.raf); clearTimeout(this.late); this.raf = 0; if (!this.v.alive) return; const room = this.o.room(); if (!room) return; const list = things(room);
    this.links.use(new Set(list.map((o) => GOODS.get(o.k).live).filter(Boolean))); for (const o of list) for (const id of o.p || []) this.#photo(id); for (const id of this.links.get('album')?.p || []) this.#photo(id);
    this.plate.show(room, this.opt()); this.o.after?.();
  }
  #photo(id) { if (this.urls.has(id)) return; this.urls.set(id, null); blobURL(id).then((u) => { this.urls.set(id, u); this.draw(); }, () => {}); }
}

// ---------- 縮圖：做成圖片網址，同樣的內容只做一次 ----------
const made = new Map(), urlOf = (svg) => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
const keepURL = (k, make, most = 420) => { let u = made.get(k); if (u) { made.delete(k); made.set(k, u); return u; } u = urlOf(make()); made.set(k, u); if (made.size > most) { const [k0, u0] = made.entries().next().value; made.delete(k0); URL.revokeObjectURL(u0); } return u; };
/** 整間房間的縮圖 */
export const thumb = (data, hour = lightNow()) => { const room = whole(data), kind = hour < 6 || hour > 19 ? 21 : hour > 16.5 ? 17.5 : hour < 8.5 ? 7.6 : 12.5; return keepURL('r' + kind + JSON.stringify(data), () => picture(room, { hour: kind, live: {} })); };
/** 目錄裡的一件。回傳 { url, k }：k 是大概該畫多大（小東西不要跟沙發一樣大） */
export function cut(key, c, on) { const it = GOODS.get(key), L = Math.max(it.w, it.d, it.h); return { url: keepURL('g' + key + (c || '') + (on ? 1 : ''), () => portrait(it, { c, on: on ?? !!it.lamp }).svg), k: Math.min(1, Math.max(.5, (L / 15) ** .42)) }; }
export const swatch = (set, key, color) => keepURL('s' + set + key + color, () => toText(set === 'view' ? sampleView(key) : sample(set, key, color)));

/** 「松綠，橡木」：這件現在是什麼顏色 */
export const colours = (o) => { const it = GOODS.get(o.k); return [...new Set(it.slots.map(([, p, i], n) => inkName(p, o.c?.[n] ?? i)))].filter(Boolean).slice(0, 3).join('、'); };

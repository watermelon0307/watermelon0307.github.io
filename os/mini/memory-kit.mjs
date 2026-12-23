// 共同記憶、交換日記、時間膠囊、願望牆、好友足跡共用的零件：日期數字、直書、照片、手寫簽名、離線。
// 樣式在 memory-kit.css（類別 mk-）。照片放在聊天室的共享空間（putBlob），內容裡只記編號：data.pics = [編號]。
import { h, svg, css, icon, iconBtn, btn, pic, time } from '../social/kit.mjs';
import { pickPhotos, putBlob, blobURL } from '../social/media.mjs';
import { prefs } from '../social/net.mjs';
await css(import.meta.url, './memory-kit.css');

/** 系統減少動態、或使用者開了簡化特效：直接到位 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** '2026-12-23' → '2026.12.23'；short → '12.23' */
export const dots = (key, short = false) => { const s = typeof key === 'number' ? time.dayKey(key) : String(key || ''); return (short ? s.slice(-5) : s).replace(/-/g, '.'); };
export const isDay = (key) => !Number.isNaN(time.fromKey(key));
/** 我自己寫「我」，其他人寫我叫他的名字 */
export const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
/** 現在拿不到新的內容，畫面上是這台裝置記得的 */
export const away = (app) => !!app.store.error && app.store.loaded === 'cache' || app.store.error?.code === 'NET';
/** 直書用：兩三位數字轉正，其他照排 */
export const tall = (text) => String(text || '').split(/(\d{1,4})/).map((t, i) => (i % 2 && t.length > 1 && t.length < 4 ? h('span.mk-tcy', t) : t));

// ---------- 照片 ----------
/** 一張共享空間的照片；看得到才去拿 */
export const photo = (id, o = {}) => pic(() => blobURL(id), { key: id, alt: '照片', ...o });
/** 看大圖 */
export const look = (stage, ids, i = 0) => stage.viewer(ids.map((id) => ({ src: () => blobURL(id) })), i);
/** 正在編輯的照片：先留在手上，送出的時候才放上去；斷線重試不會重複放 */
export class Shots {
  constructor(ids, max = 6) { this.list = (ids || []).map((id) => ({ id })); this.max = max; this.touched = false; }
  async pick() { const got = await pickPhotos({ multi: this.max - this.list.length > 1, max: this.max - this.list.length, side: 1440 }); if (got.length) { this.list.push(...got.map((x) => ({ data: x.data, name: x.name }))); this.touched = true; } return got.length; }
  drop(x) { this.list = this.list.filter((y) => y !== x); this.touched = true; }
  async up(room) { for (const x of this.list) if (!x.id) x.id = await putBlob(room, x.data, x.name); return this.list.map((x) => x.id); }
}
/** 編輯中的一排小方塊，最後一格是加照片 */
export const shotRow = (app, shots, redraw) => h('div.mk-shots', { key: 'shots', role: 'group', 'aria-label': '照片' },
  shots.list.map((x, i) => h('span.mk-shot', { key: x.id || x.data.slice(-40) }, x.data ? h('img', { src: x.data }) : photo(x.id), h('button', { 'aria-label': '拿掉第 ' + (i + 1) + ' 張', onclick: () => { shots.drop(x); redraw(); } }, icon('x')))),
  shots.list.length < shots.max && h('button.mk-shot.add', { key: 'add', 'aria-label': '加照片', onclick: app.run(async () => { if (await shots.pick()) redraw(); }) }, icon('image-plus')));

// ---------- 手寫簽名 ----------
// 存在標記的值裡：{ d: 'M12 40L…' }，框框 320×112。只收這幾種字元，別人的簽名不可能變成別的東西
const PATH = /^M[\d ML]{3,1500}$/;
export const inkOf = (v) => (v && typeof v.d === 'string' && PATH.test(v.d) ? v.d : '');
export const ink = (d) => svg('svg.mk-ink', { viewBox: '0 0 320 112', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d }));
const thin = (pts, far) => {   // 去掉幾乎在同一條線上的點（Ramer–Douglas–Peucker）
  if (pts.length < 3) return pts;
  const [a, z] = [pts[0], pts[pts.length - 1]], dx = z[0] - a[0], dy = z[1] - a[1], n = Math.hypot(dx, dy) || 1; let best = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = n === 1 && !dx && !dy ? Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) : Math.abs(dy * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / n; if (d > best) { best = d; at = i; } }
  return best <= far ? [a, z] : [...thin(pts.slice(0, at + 1), far).slice(0, -1), ...thin(pts.slice(at), far)];
};
function toPath(strokes) {
  const all = strokes.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, hh = Math.max(...ys) - y0;
  const k = Math.min(304 / Math.max(w, 1), 96 / Math.max(hh, 1), 3), ox = 8, oy = 8 + (96 - hh * k) / 2;   // 靠左、垂直置中，留 8 的邊
  for (let far = .8; far < 8; far *= 1.4) {
    const d = strokes.map((s) => thin(s, far).map((p, i) => (i ? 'L' : 'M') + Math.round((p[0] - x0) * k + ox) + ' ' + Math.round((p[1] - y0) * k + oy)).join('') + (s.length === 1 ? 'L' + Math.round((s[0][0] - x0) * k + ox + 1) + ' ' + Math.round((s[0][1] - y0) * k + oy) : '')).join('');
    if (d.length <= 1400) return d;
  }
  return '';
}
const INK = 'memory.sign';
/** 我存著的簽名：{ d } 或 null */
export const myInk = () => { const d = inkOf(prefs.peek(INK)); return d ? { d } : null; };
/** 手寫板。回傳 { d }（手寫）、true（用名字）、null（取消）。寫好會記著，下次不用重寫 */
export async function signPad(stage, { ok = '簽上' } = {}) {
  const strokes = []; let now = null;
  const line = svg('path'), pad = svg('svg.mk-pad', { viewBox: '0 0 342 180', 'aria-label': '手寫簽名', role: 'img', 'data-so': '' }, svg('line', { x1: 24, y1: 136, x2: 318, y2: 136 }), svg('path.x', { d: 'M24 118l10 10M34 118l-10 10' }), line);
  const at = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 342, (e.clientY - r.top) / r.height * 180]; };
  const show = () => line.setAttribute('d', strokes.map((s) => 'M' + s.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + (s.length === 1 ? 'l.1 0' : '')).join(''));
  const s = stage.sheet({ title: '簽名', body: h('div.mk-padbox', pad), right: iconBtn('undo', '重寫', () => { strokes.length = 0; show(); feet(); }) });
  const feet = () => s.foot([btn('用名字', () => s.close(true)), btn(ok, () => { const d = toPath(strokes); s.close(d ? { d } : true); }, { kind: 'main', disabled: !strokes.length })]);
  pad.addEventListener('pointerdown', (e) => { if (now || e.button) return; e.preventDefault(); now = e.pointerId; try { pad.setPointerCapture(now); } catch { /* 合成事件 */ } strokes.push([at(e)]); show(); feet(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== now) return; const cur = strokes[strokes.length - 1]; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(x), q = cur[cur.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.2) cur.push(p); } show(); });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, (e) => { if (e.pointerId === now) now = null; });
  feet();
  const r = await s.done; if (!r) return null;
  prefs.set(INK, r === true ? null : r); return r;
}

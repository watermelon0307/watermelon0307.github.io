// 直尺：放在紙上的一把尺，筆靠近邊緣就沿著它走。手指拖是搬，兩指或拉兩端的圓點是轉。
import { el } from './sheet.mjs';
import { capture } from './select.mjs';
const LONG = 1500, WIDE = 74, NEAR = 22, rad = (d) => (d * Math.PI) / 180;

export class Ruler {
  constructor(sheet) {
    this.sheet = sheet; const v = sheet.visible(); this.x = v.x + v.w / 2; this.y = v.y + v.h * 0.45; this.deg = 0; this.hold = new Map();
    const n = this.el = el('ik-ruler'); n.setAttribute('role', 'group'); n.setAttribute('aria-label', '直尺'); this.read = el('ik-ruler-deg num', 'output');
    for (const side of [-1, 1]) { const k = el('ik-ruler-k', 'button'); k.type = 'button'; k.dataset.side = side; k.setAttribute('aria-label', '轉動直尺'); k.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); this.turn(this.deg + d * (e.shiftKey ? 15 : 1)); } }; n.append(k); }
    n.append(this.read); sheet.over.append(n);
    n.addEventListener('pointerdown', (e) => this.down(e)); n.addEventListener('pointermove', (e) => this.move(e)); for (const t of ['pointerup', 'pointercancel']) n.addEventListener(t, (e) => { this.hold.delete(e.pointerId); this.start(); });
    this.place();
  }
  close() { this.el.remove(); }
  place() { Object.assign(this.el.style, { left: this.x + 'px', top: this.y + 'px', width: LONG + 'px', height: WIDE + 'px', transform: `translate(-50%, -50%) rotate(${this.deg}deg)` }); let d = Math.round(((this.deg % 180) + 180) % 180); if (d === 180) d = 0; this.read.textContent = `${d}°`; }
  turn(deg) { const near = Math.round(deg / 15) * 15; this.deg = Math.abs(deg - near) < 1.6 ? near : deg; this.place(); }
  // 捲走了就拉回看得到的地方
  keepIn() { const v = this.sheet.visible(); this.x = Math.min(Math.max(this.x, v.x + 20), v.x + v.w - 20); this.y = Math.min(Math.max(this.y, v.y + 20), v.y + v.h - 20); this.place(); }
  local(h) { const a = rad(-this.deg), dx = h.x - this.x, dy = h.y - this.y; return { u: dx * Math.cos(a) - dy * Math.sin(a), v: dx * Math.sin(a) + dy * Math.cos(a) }; }
  /** 從這裡下筆會不會貼著尺走 → (紙面上的點) → 貼好的點；不會就 null */
  grab(h, half) {
    const p = this.local(h); if (Math.abs(Math.abs(p.v) - WIDE / 2) > NEAR || Math.abs(p.u) > LONG / 2) return null;
    const v = Math.sign(p.v) * (WIDE / 2 + half), a = rad(this.deg); return (q) => { const { u } = this.local(q); return { x: this.x + u * Math.cos(a) - v * Math.sin(a), y: this.y + u * Math.sin(a) + v * Math.cos(a) }; };
  }
  down(e) {
    const h = this.sheet.onHost(e.clientX, e.clientY), side = e.target.dataset?.side;
    // 筆或滑鼠點在邊緣附近是要畫線，不是要搬尺
    if (!side && e.pointerType !== 'touch' && Math.abs(Math.abs(this.local(h).v) - WIDE / 2) < 14) return;
    e.ikTaken = true; e.preventDefault(); capture(this.el, e); this.hold.set(e.pointerId, { ...h, side: !!side }); this.start();
  }
  start() { const l = [...this.hold.values()]; this.from = { x: this.x, y: this.y, deg: this.deg, list: l.map((q) => ({ ...q })) }; }
  move(e) {
    const p = this.hold.get(e.pointerId); if (!p) return; Object.assign(p, this.sheet.onHost(e.clientX, e.clientY)); const now = [...this.hold.values()], was = this.from.list, ang = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (now.length > 1 && was.length > 1) { this.x = this.from.x + (now[0].x + now[1].x - was[0].x - was[1].x) / 2; this.y = this.from.y + (now[0].y + now[1].y - was[0].y - was[1].y) / 2; this.turn(this.from.deg + ang(now[0], now[1]) - ang(was[0], was[1])); return; }
    if (now[0].side) { const c = { x: this.x, y: this.y }; this.turn(this.from.deg + ang(c, now[0]) - ang(c, was[0])); return; }
    this.x = this.from.x + now[0].x - was[0].x; this.y = this.from.y + now[0].y - was[0].y; this.place();
  }
}

// 農場的畫面：把地、作物、人和動物疊成一張像素圖，照當地時間打光。
// 一個「點」固定是整數個螢幕像素，所以放多大都是利的；平常一秒畫 7 張，有人走動才畫滿，看不到就停。
//
//   const s = new Scene(框, { tap });            // 框：一個 position:relative 的元素
//   s.update({ field, now, open, days, plots, people, table });
//   s.perform(誰, [{ i, kind, crop, n }]);        // 走過去做這幾件事；格子的樣子等手到了才換
import { Px, col, mix, bayer, at2, dice, noise } from './px.mjs';
import { land, soil, hut, bigTree, PROPS, PLOT, POND, plotAt, LW, CX } from './land.mjs';
import { plant } from './plants.mjs';
import { person, hen, duck, goat, sparrow, flutter } from './folk.mjs';
import { good, small } from './goods.mjs';
import { seasonOf, dayOf, hourOf, skyAt, has, HOUR } from './sim.mjs';
import { Beat, calm } from './beat.mjs';

const SKY = 24;                                                   // 地的上面多留一點天空
const art = new Map();
/** 畫好的小圖只轉成 canvas 一次；flip 是左右相反的那一張 */
function sprite(key, make, flip = false) { const k = key + (flip ? '|f' : ''); let c = art.get(k); if (!c) { let p = make(); if (flip) { const o = new Px(p.w, p.h); o.put(p, 0, 0, { flip: true }); p = o; } c = p.canvas(); art.set(k, c); } return c; }
/** 縮成一半：拿在手上的收成 */
const tiny = (id) => sprite('tiny' + id, () => { const b = good(id), o = new Px(12, 12); for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const p = [b.get(x * 2, y * 2), b.get(x * 2 + 1, y * 2), b.get(x * 2, y * 2 + 1), b.get(x * 2 + 1, y * 2 + 1)].filter(Boolean); if (p.length > 1) o.set(x, y, mix(p[0], p[p.length - 1], .5)); } return o.rim('#2C2C44', .5); });
const FONT = { 0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'], 3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'], 6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '###'], '+': ['...', '.#.', '###', '.#.', '...'] };
const number = (t) => sprite('n' + t, () => { const b = new Px(t.length * 4 + 1, 7); [...t].forEach((ch, i) => b.stamp(1 + i * 4, 1, FONT[ch] || [], { '#': col('#FFFDF4') })); return b.edge(() => col('#3A3A56'), { diag: true }); });

// ---------- 光 ----------
// 一天的顏色：[幾點, 天空上, 天空下, 照在東西上的顏色, 夜的深淺 0–1]
// 用的是「日出算六點、日落算十八點」的時間，所以冬天五點多天就黑了、夏天七點還亮著
const DAYLIGHT = [[0, '#22305A', '#46588A', '#8393C8', 1], [4.6, '#2D3B6B', '#5F6A9E', '#8E99C8', .9], [5.8, '#8E8FC4', '#F3C0AE', '#DCC6D0', .35], [7.2, '#A9CBE6', '#F7E2CB', '#FFF0DC', 0], [10, '#9CC9E8', '#DCEEF4', '#FFFFFF', 0], [15.5, '#9CC9E8', '#E2EFF1', '#FFFCF2', 0], [17, '#9FB6DD', '#F8D9AE', '#FFE9C8', 0], [18.2, '#7E86C0', '#F2A98A', '#EDC4B6', .25], [19.2, '#3A477A', '#8A80AC', '#A3A0CC', .75], [20.4, '#22305A', '#46588A', '#8393C8', 1], [24, '#22305A', '#46588A', '#8393C8', 1]];
/** 時鐘上的幾點 → 太陽的時間。日出日落照一年裡的哪一天算（北緯二十五度左右） */
export function sunTime(hour, day) { const s = Math.cos(((day - 171) % 365.25) / 365.25 * 2 * Math.PI), up = 5.85 - .78 * s, down = 17.95 + .82 * s; return hour < up ? hour / up * 6 : hour < down ? 6 + (hour - up) / (down - up) * 12 : 18 + (hour - down) / (24 - down) * 6; }
const GLOOM = { cloud: ['#B9C4CF', '#E0E6EA', .42, '#EEF1F4'], rain: ['#8E9DAE', '#BCC8D1', .72, '#CBD5DF'], snow: ['#B7C1CE', '#E8EDF1', .6, '#E9EEF5'], fog: ['#CBD4DA', '#E9EDEE', .66, '#EEF1F2'], wind: ['#A8C2D6', '#DFE8EA', .3, '#F7F8F6'], sun: null };
export function daylight(hour, sky) {
  let i = 0; while (i + 1 < DAYLIGHT.length - 1 && DAYLIGHT[i + 1][0] <= hour) i++; const a = DAYLIGHT[i], b = DAYLIGHT[i + 1], t = Math.max(0, Math.min(1, (hour - a[0]) / (b[0] - a[0]))), m = (k) => mix(col(a[k]), col(b[k]), t);
  let top = m(1), low = m(2), tint = m(3); const night = a[4] + (b[4] - a[4]) * t, g = GLOOM[sky]; if (g) { const k = g[2] * (1 - night * .75); top = mix(top, col(g[0]), k); low = mix(low, col(g[1]), k); tint = mix(tint, mix(tint, col(g[3]), .8), 1 - night); }
  return { top, low, tint, night };
}
const css = (c, a = 1) => `rgba(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255},${a})`;

// ---------- 站的地方 ----------
const SPOTS = [[178, 101, 'd'], [213, 101, 'd'], [152, 100, 'd'], [236, 100, 'd'], [196, 101, 'd'], [104, 101, 'd']], MINE = [131, 101];
const HOE = () => new Px(13, 13).path([[1, 12], [9, 4]], col('#8C6549')).path([[2, 12], [10, 4]], col('#C49B6D')).path([[8, 2], [11, 5], [12, 7]], col('#7C8796')).path([[8, 1], [12, 5]], col('#B9C3CD')).rim();

export class Scene {
  constructor(box, { tap = null } = {}) {
    this.box = box; this.tap = tap; this.cv = document.createElement('canvas'); this.cv.className = 'farm-cv'; this.cv.setAttribute('aria-hidden', 'true'); this.x = this.cv.getContext('2d'); box.prepend(this.cv);
    this.folk = new Map(); this.beasts = []; this.fx = []; this.hold = new Map(); this.shown = new Map(); this.calm = calm(); this.seed = 1; this.gust = 0;
    this.beat = new Beat((t, dt) => this.#frame(t, dt)); this.ro = new ResizeObserver(() => { if (this.#fit()) this.update(this.st); }); this.ro.observe(box);
  }
  stop() { this.beat.stop(); this.ro.disconnect(); this.cv.remove(); }
  show(on) { this.beat.show(on); }

  // ---------- 大小 ----------
  /** 一個點＝整數個螢幕像素；格子至少 44 點高，手指點得到 */
  #fit() {
    const w = this.box.offsetWidth; if (!w || !this.st) return false; const k = this.box.getBoundingClientRect().width / w * (window.devicePixelRatio || 1), px = Math.max(1, Math.ceil(1.977 * k - .02)), u = px / k, vw = Math.min(LW, Math.ceil(w / u)), vh = SKY + this.h;
    if (this.vw === vw && this.vh === vh && this.u === u) return false;
    this.vw = vw; this.vh = vh; this.u = u; this.ox = Math.round(CX - vw / 2); this.left = (w - vw * u) / 2; this.cv.width = vw; this.cv.height = vh; Object.assign(this.cv.style, { width: vw * u + 'px', height: vh * u + 'px', left: this.left + 'px' }); this.box.style.height = Math.floor(vh * u) + 'px'; this.lit = null; this.onfit?.(); return true;
  }
  /** 第 i 格田在框裡的位置（css 點）：給按鈕用 */
  rect(i) { const p = plotAt(i), u = this.u || 2; return { left: (this.left || 0) + (p.x - (this.ox || 0)) * u, top: (p.y + SKY) * u, width: PLOT.w * u, height: PLOT.h * u }; }

  // ---------- 資料 ----------
  update(st) {
    this.st = st; const { field, now, open, days } = st, day = dayOf(now, field.tz), season = seasonOf(day), hour = hourOf(now, field.tz), sky = skyAt(field, now), got = { stone: has('stone', days), pond: has('pond', days) }, key = [season, open.length, got.stone, got.pond, field.seed].join();
    if (key !== this.key) { this.key = key; this.season = season; this.seed = field.seed; const l = land({ season, seed: field.seed, open, got }); this.h = l.h; this.floor = l.floor; this.low = l.low; this.base = new Px(LW, l.h); this.base.put(l.back, 0, 0).put(l.ground, 0, 0); this.bg = this.base.canvas(); const was = new Map(this.shown); this.shown.clear(); for (const i of this.hold.keys()) if (was.has(i)) this.#place(i, was.get(i)); this.lit = null; this.#props(days, season); this.vh = 0; }
    this.#fit(); if (!this.vw) return;   // 還沒放進畫面：放進去量得到大小的時候會再來一次
    for (const i of open) { const p = st.plots.get(i) || { stage: 0 }; if (this.hold.has(i)) this.hold.set(i, p); else this.#place(i, p); }
    const sun = sunTime(hour, day), nightly = Math.floor(sun * 6) + sky + (days >= 75); if (nightly !== this.lit) { this.lit = nightly; this.hour = sun; this.sky = sky; this.#light(sun, sky, day); }
    this.#gather(st.people, hour, day); this.beat.poke();
  }
  #place(i, p) {
    const old = this.shown.get(i), sig = (p.wet ? 1 : 0) + (p.fed ? 2 : 0) + (this.season === 3 ? 4 : 0); this.shown.set(i, { ...p, sig }); if (old?.sig === sig) return;
    const { x, y } = plotAt(i); soil(this.base, x, y, { wet: p.wet, fed: p.fed, seed: this.seed & 255, snow: this.season === 3 }); this.bg.getContext('2d').drawImage(this.base.crop(x, y, PLOT.w, PLOT.h).canvas(), x, y);
  }
  /** 不會動的東西，照腳底的位置排前後 */
  #props(days, season) {
    const s = String(season), put = (key, make, x, y) => { const c = make(); this.props.push({ key: key + s, make, x, y, z: y + c.h - 1 }); }; this.props = [];
    put('hut', () => hut(season, false), 66, 24); this.props[0].z = 95; put('tree', () => bigTree(season), 210, 6); this.props[1].z = 91; put('barrel', PROPS.barrel, 139, 82); put('table', PROPS.table, 157, 78); put('sign', PROPS.sign, 63, 90);
    if (has('bench', days)) put('bench', PROPS.bench, 99, 86); if (has('hen', days)) put('coop', () => PROPS.coop(season), 188, 57); if (has('hive', days)) put('hive', PROPS.hive, 226, 79); if (has('lamp', days)) put('lamp', () => PROPS.lamp(season, false), 63, 128);
    // 動物：各自在一塊地方晃
    const r = dice(this.seed + 5), low = this.low, free = [92, low + 10, 188, this.floor - 5], yard = [146, 100, 226, 100]; this.beasts = []; const add = (kind, n, area, o = {}) => { for (let i = 0; i < n; i++) this.beasts.push({ kind, i, area, x: r.int(area[0], area[2]), y: r.int(area[1], area[3]), dir: r() < .5 ? 'l' : 'r', pose: 'stand', wait: r() * 4000, ...o }); };
    if (has('hen', days)) { add('hen', 1, yard); add('hen', 1, free); } if (has('goat', days)) add('goat', 1, [110, low + 16, 176, this.floor - 4]); if (has('pond', days)) add('duck', 2, [POND.x - 14, this.floor - POND.up - 2, POND.x + 10, this.floor - POND.up + 4], { swim: true }); this.birds = [];
  }
  #light(hour, sky, day) {
    const { top, low, tint, night } = daylight(hour, sky), { vw, vh, ox } = this, S = new Px(vw, vh), M = new Px(vw, vh), r = dice(day), lamp = this.props.some((p) => p.key.startsWith('lamp')); this.night = night;
    // 天空：上緣用網點融進頁面，往下一格一格變色
    for (let y = 0; y < SKY + 60; y++) for (let x = 0; x < vw; x++) { const t = y / (SKY + 34), fade = y / 20; if (fade < 1 && bayer(x + ox, y) > fade * fade * (3 - 2 * fade)) continue; const q = Math.max(0, Math.min(5, Math.floor(t * 5 + bayer(x + ox, y + 3)))); S.d[y * vw + x] = mix(top, low, q / 5); }
    if (night > .55 && (sky === 'sun' || sky === 'wind')) for (let i = 0; i < 46; i++) { const x = r.int(0, vw - 1), y = r.int(8, 42), k = at2(x, y, day); S.set(x, y, mix(S.get(x, y) || top, col('#FFF7DC'), .35 + k * .6)); }
    // 月亮：照真的月相畫，只有晚上而且沒有雲
    if (night > .4 && sky !== 'rain' && sky !== 'snow') { const ph = ((day - 10962.6) % 29.53059 + 29.53059) % 29.53059 / 29.53059, mx = Math.round(vw * .56), my = 17; S.ell(mx, my, 5.4, 5.4, (x, y, u, v) => { const e = Math.cos(ph * 2 * Math.PI) * Math.sqrt(Math.max(0, 1 - v * v)), on = ph < .5 ? u > e : u < -e; return on ? (at2(x >> 1, y >> 1, 4) > .8 ? col('#D9D6C8') : col('#F6F0DC')) : mix(top, col('#F6F0DC'), .12); }); }
    // 白天的雲：扁扁的兩三片
    if (night < .5 && sky !== 'fog') { const n = { sun: 2, wind: 3, cloud: 4, rain: 4, snow: 4 }[sky] || 2, c = mix(low, col('#FFFFFF'), sky === 'rain' ? .25 : .7), d = mix(top, low, .7); for (let i = 0; i < n; i++) { const cx = r.int(8, vw - 8), cy = r.int(11, 24), w = r.int(12, 26); for (let q = -w; q <= w; q++) { const hh = Math.max(0, 3.4 * Math.sqrt(Math.max(0, 1 - (q / w) ** 2)) + (noise((cx + q) / 4, i, day) - .4) * 4); for (let j = 0; j < hh; j++) if (S.get(cx + q, cy - j)) S.set(cx + q, cy - j, j < 1 ? d : c); } } }
    // 東西上的光：一層乘上去的顏色；燈的旁邊亮回來，邊緣用網點
    const lights = night > .3 ? [[115, 72, 30, 25], [115, 98, 24, 12], ...(lamp ? [[67, 134, 26, 26], [70, 152, 26, 13]] : [])] : [];
    const tall = [[hut(this.season, false), 66, 24], [bigTree(this.season), 210, 6]], solid = (x, y) => (this.base.get(x, y) || tall.some(([b, bx, by]) => b.get(x - bx, y - by)));
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) { const wx = x + ox, wy = y - SKY; if (wy < 0 || !solid(wx, wy)) continue; let glow = 0; for (const [lx, ly, rx, ry] of lights) glow = Math.max(glow, 1 - Math.hypot((wx - lx) / rx, (wy - ly) / ry)); const g = glow > 0 ? Math.min(1, Math.floor(glow * 4 + bayer(wx, wy)) / 3) : 0; M.d[y * vw + x] = g ? mix(tint, col('#FFE3AE'), g * night * .92) : tint; }
    // 霧：田上面的白氣，也是網點
    this.skyArt = S.canvas(); this.shade = M.canvas(); this.glow = lights.length ? this.#glow(lamp) : null;
    this.mist = null; if (sky === 'fog') { const F = new Px(vw + 40, vh), w = col('#F4F7F7', 205); for (let y = SKY + 34; y < vh - 24; y++) for (let x = 0; x < vw + 40; x++) { const n = noise(x / 26, y / 9, day) * .8 + noise(x / 9, y / 5, day + 1) * .2 - Math.abs(y - SKY - 90) / 260; if (n > .42 + bayer(x, y) * .34) F.d[y * (vw + 40) + x] = w; } this.mist = F.canvas(); }
  }
  /** 晚上亮著的窗和燈（畫在最上面，不會被夜色蓋掉） */
  #glow(lamp) { const { vw, vh, ox } = this, b = new Px(vw, vh), on = hut(this.season, true), off = hut(this.season, false); on.d.forEach((c, i) => { if (c !== off.d[i]) b.set(66 - ox + i % on.w, 24 + SKY + Math.floor(i / on.w), c); }); if (lamp) { const l = PROPS.lamp(this.season, true), o = PROPS.lamp(this.season, false); l.d.forEach((c, i) => { if (c !== o.d[i]) b.set(63 - ox + i % l.w, 128 + SKY + Math.floor(i / l.w), c); }); } return b.canvas(); }

  // ---------- 人 ----------
  #gather(people, hour, day) {
    const ids = new Set(people.map((p) => p.id)); for (const id of this.folk.keys()) if (!ids.has(id)) this.folk.delete(id);
    people.forEach((p, n) => {
      let a = this.folk.get(p.id); if (!a) { const [x, y, dir] = p.me ? [...MINE, 'd'] : SPOTS[((at2(1, day, this.seed) * 3 | 0) + n) % SPOTS.length]; a = { id: p.id, me: p.me, x, y, dir, step: 0, jobs: [], wait: 6000 + n * 3700 }; this.folk.set(p.id, a); }
      a.look = p.look; a.sprite = p.sprite || null;
      // 別人：白天在院子裡，晚上回屋裡（剛剛還在動的人除外）
      a.home = !p.me && (hour >= 23 || hour < 5.5) && !a.jobs.length && !(p.seen > this.st.now - HOUR / 6);
    });
  }
  /** 去做這幾件事。kind：plant water feed harvest clear */
  perform(id, jobs) {
    const a = this.folk.get(id); if (!a || !jobs.length) return; a.home = false;
    if (this.calm) { const p = plotAt(jobs.at(-1).i); a.x = p.x - 3; a.y = p.y + 20; a.dir = 'r'; return; }
    for (const j of jobs) { if (!this.hold.has(j.i)) this.hold.set(j.i, this.shown.get(j.i) || { stage: 0 }); a.jobs.push({ ...j, t: 0 }); } a.fast = a.jobs.length > 2; this.beat.poke();
  }
  /** 做到一半的事全部結束（資料退回來、離開頁面） */
  settle() { for (const a of this.folk.values()) a.jobs = []; for (const [i, p] of this.hold) { this.hold.delete(i); this.#place(i, p); } this.beat.poke(); }
  #release(i) { const p = this.hold.get(i); if (p) { this.hold.delete(i); this.#place(i, p); } }
  #act(a, dt) {
    const j = a.jobs[0]; if (!j) return false; const p = plotAt(j.i), tx = p.x - 3, ty = p.y + 20, dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), v = (a.fast ? 190 : 88 + Math.min(120, d)) * dt / 1000;
    if (d > 1.2) { a.x += d <= v ? dx : dx / d * v; a.y += d <= v ? dy : dy / d * v; a.step += v; a.pose = 'walk'; a.dir = Math.abs(dx) > Math.abs(dy) * .8 ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'd' : 'u'; return true; }
    const long = a.fast ? 240 : { water: 720, harvest: 820 }[j.kind] || 560, half = long * (j.kind === 'harvest' ? .4 : .6); a.dir = 'r'; const before = j.t; j.t += dt; a.pose = j.kind === 'water' ? 'water' : j.kind === 'harvest' && j.t > half ? 'lift' : 'dig'; a.step = j.t / 12; a.tool = j.kind; a.item = j.kind === 'harvest' && j.t > half ? j.crop : null;
    if (before < half && j.t >= half) { this.#release(j.i); const c = { x: p.x + 12, y: p.y + 12 }; if (j.kind === 'harvest' && j.n) this.fx.push({ t: 0, life: 1100, kind: 'gain', id: j.crop, n: j.n, x: c.x, y: p.y - 4 }); if (j.kind === 'clear' || j.kind === 'plant' || j.kind === 'feed') for (let q = 0; q < 7; q++) this.fx.push({ t: 0, life: 380, kind: 'dot', c: j.kind === 'feed' ? '#EADFC0' : '#87654A', x: c.x + (q - 3) * 2, y: c.y + 4, vx: (q - 3) * 9, vy: -34 - (q % 3) * 12 }); }
    if (j.t >= long) { this.#release(j.i); a.jobs.shift(); a.item = a.tool = null; if (!a.jobs.length) { a.pose = 'idle'; a.fast = false; a.wait = 9000; } } return true;
  }
  #stroll(a, dt) {   // 沒事的時候偶爾走兩步；自己的人留在原地
    if (a.to) { const dx = a.to[0] - a.x, dy = a.to[1] - a.y, d = Math.hypot(dx, dy), v = 26 * dt / 1000; if (d < 1) { a.dir = a.to[2]; a.to = null; a.pose = 'idle'; a.wait = 9000 + Math.random() * 16000; return false; } a.x += dx / d * Math.min(v, d); a.y += dy / d * Math.min(v, d); a.step += v; a.pose = 'walk'; a.dir = dx > 0 ? 'r' : 'l'; return true; }
    a.pose = 'idle'; if (a.me) return false; a.wait -= dt; if (a.wait <= 0 && Math.abs(a.y - 100) < 3) { const busy = new Set([...this.folk.values()].filter((b) => b !== a).map((b) => Math.round((b.to?.[0] ?? b.x) / 20))), free = SPOTS.filter((s) => !busy.has(Math.round(s[0] / 20))); if (free.length) a.to = free[Math.floor(Math.random() * free.length)]; a.wait = 9000; } return false;
  }
  #roam(b, dt) {
    if (b.to) { const dx = b.to[0] - b.x, dy = b.to[1] - b.y, d = Math.hypot(dx, dy), v = (b.swim ? 5 : 11) * dt / 1000; if (d < .8) { b.to = null; b.pose = 'stand'; b.wait = 1800 + Math.random() * 6000; } else { b.x += dx / d * v; b.y += dy / d * v; b.step = (b.step || 0) + v; b.pose = 'walk'; b.dir = dx > 0 ? 'r' : 'l'; } return; }
    b.wait -= dt; if (b.wait > 0) return; const r = Math.random(); if (r < .45) { b.pose = 'peck'; b.wait = 900 + r * 3000; } else { const [x0, y0, x1, y1] = b.area; b.to = [Math.max(x0, Math.min(x1, b.x + (Math.random() - .5) * 50)), Math.max(y0, Math.min(y1, b.y + (Math.random() - .5) * 16))]; }
  }

  // ---------- 每一張 ----------
  #frame(t, dt) {
    if (!this.st || !this.vw || !this.skyArt) return Infinity; let quick = false;
    if (!this.calm) { for (const a of this.folk.values()) quick = (a.home ? false : this.#act(a, dt) || this.#stroll(a, dt)) || quick; for (const b of this.beasts) this.#roam(b, dt); for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < f.life); quick ||= this.fx.length > 0; }
    this.#draw(t); return this.calm ? Infinity : quick ? 0 : this.sky === 'rain' || this.sky === 'snow' ? 90 : 140;
  }
  #draw(t) {
    const { x: c, vw, vh, ox, season } = this, list = [], still = this.calm, wind = this.sky === 'wind' ? 1 : .35; c.imageSmoothingEnabled = false; c.clearRect(0, 0, vw, vh); c.drawImage(this.skyArt, 0, 0); c.save(); c.translate(-ox, SKY); c.drawImage(this.bg, 0, 0);
    const put = (z, fn) => list.push([z, fn]), img = (cv, x, y) => c.drawImage(cv, Math.round(x), Math.round(y)), shadow = (x, y, w) => { c.fillStyle = 'rgba(38,58,82,.28)'; c.fillRect(Math.round(x - w / 2) + 1, Math.round(y), w - 2, 1); c.fillRect(Math.round(x - w / 2), Math.round(y) + 1, w, 1); c.fillRect(Math.round(x - w / 2) + 2, Math.round(y) + 2, w - 3, 1); };
    for (const p of this.props) put(p.z, () => img(sprite(p.key, p.make), p.x, p.y));
    this.st.table.slice(0, 2).forEach((id, i) => put(98.5, () => img(sprite('s' + id, () => small(id)), 157 + i * 15, 71)));
    // 作物：風過來的時候上半截彎一點
    for (const [i, p] of this.shown) { if (!p.crop) continue; const { x, y } = plotAt(i), cv = sprite('p' + p.crop + p.stage, () => plant(p.crop, p.stage)), k = still || p.stage < 2 ? 0 : Math.sin(t / 900 - x / 26 - y / 60) > .97 - wind * .5 ? 1 : 0; put(y + 17, () => { if (k) { c.drawImage(cv, 0, 0, 24, 22, x + 1, y - 17, 24, 22); c.drawImage(cv, 0, 22, 24, 18, x, y + 5, 24, 18); } else c.drawImage(cv, x, y - 17); }); }
    for (const b of this.beasts) put(b.y, () => { const f = b.dir === 'l', w = Math.floor((b.step || 0) / 2) % 2; if (b.kind === 'hen') { shadow(b.x, b.y - 1, 9); img(sprite('hen' + (b.pose === 'walk' ? (w ? 'walk' : 'stand') : b.pose) + b.i, () => hen(b.pose === 'walk' ? (w ? 'walk' : 'stand') : b.pose, b.area[3] > 110), f), b.x - 8, b.y - 13); } else if (b.kind === 'duck') img(sprite('duck' + b.i + (b.pose === 'peck'), () => duck(b.i === 1, b.pose === 'peck'), f), b.x - 7, b.y - 8); else { shadow(b.x, b.y - 1, 17); img(sprite('goat' + (b.pose === 'peck'), () => goat(b.pose === 'peck' ? 'graze' : 'stand'), f), b.x - 12, b.y - 18); } });
    for (const a of this.folk.values()) if (!a.home) put(a.y, () => this.#person(a, img, shadow));
    list.sort((p, q) => p[0] - q[0]); for (const [, fn] of list) fn();
    if (!still && this.night < .6) this.#small(t, c, img);
    c.restore(); c.globalCompositeOperation = 'multiply'; c.drawImage(this.shade, 0, 0); c.globalCompositeOperation = 'source-over'; if (this.glow) c.drawImage(this.glow, 0, 0);
    this.#weather(t, c); c.save(); c.translate(-ox, SKY); this.#marks(c); for (const f of this.fx) this.#spark(f, c, img); c.restore();
  }
  #person(a, img, shadow) {
    const side = a.dir === 'l' || a.dir === 'r', dir = side ? 'r' : a.dir, k = a.pose === 'walk' ? Math.floor(a.step / 5) % 4 : a.pose === 'dig' ? Math.floor(a.step / 12) % 2 : 0, key = 'me' + a.id + JSON.stringify(a.look) + a.pose + dir + k; shadow(a.x, a.y - 1, 12);
    if (a.sprite) { img(a.sprite, a.x - a.sprite.width / 2, a.y - a.sprite.height + 2); return; }
    const x = a.x - 11, y = a.y - 28; if (a.tool === 'water') { img(sprite('can', PROPS.can, true), a.x + 1, y + 13); } img(sprite(key, () => person(a.look, a.pose, dir, k), a.dir === 'l'), x, y);
    if (a.tool === 'water') { const c = this.x; c.fillStyle = '#CFE6F2'; for (let i = 0; i < 6; i++) { const q = (a.step * 1.7 + i * 5) % 18; c.fillRect(Math.round(a.x + 16 + (i % 3) * 2 + q * .2), Math.round(y + 18 + q), 1, 2); } } else if (a.tool && a.tool !== 'harvest') img(sprite('hoe', HOE, k === 1), a.x + 4, y + 13 + k * 3); if (a.item) img(tiny(a.item), a.x - 6, y - 9);
  }
  /** 蝴蝶、蜻蜓和麻雀：天氣好的白天才有 */
  #small(t, c, img) {
    if (this.sky === 'rain' || this.sky === 'snow') return; const s = this.season;
    if (s !== 3) for (let i = 0; i < 2; i++) { const p = t / 5200 + i * 2.7, x = 160 + Math.sin(p) * 66 + Math.sin(p * 3.1) * 9, y = 142 + Math.cos(p * .8) * 34 + Math.sin(p * 4.3) * 5, hue = ['#F6E7A8', '#E9EEF6', '#D98D5F'][(s + i) % 3]; img(sprite('fly' + hue + (Math.floor(t / 160 + i) % 2), () => flutter(col(hue), Math.floor(t / 160 + i) % 2 === 0)), x, y); }
    const n = Math.floor(t / 23000), q = (t % 23000) / 23000, bx = 70 + at2(n, 4, this.seed) * 170, by = 62; if (q < .5) { const down = q < .06 ? q / .06 : q > .42 ? 1 - (q - .42) / .08 : 1, pose = down < 1 ? 'fly' : Math.floor(t / 420) % 4 === 0 ? 'peck' : 'stand'; img(sprite('bird' + pose, () => sparrow(pose), n % 2 === 0), bx + (1 - down) * 60, by - 8 - (1 - down) * 60); }
    // 煙囪的煙
    if (this.hour > 6 && (this.hour < 9 || this.hour > 16 && this.hour < 21) || s === 3) { c.fillStyle = 'rgba(240,243,246,.62)'; for (let i = 0; i < 5; i++) { const p = (t / 4200 + i / 5) % 1; c.fillRect(Math.round(117 + Math.sin(p * 5 + i) * 2 + p * 8), Math.round(26 - p * 24), 2 + Math.floor(p * 3), 2 + Math.floor(p * 2)); } }
  }
  #weather(t, c) {
    const { vw, vh } = this, end = SKY + this.floor; if (this.mist) { const o = this.calm ? 0 : Math.floor(t / 260) % 40; c.drawImage(this.mist, -o, 0); c.drawImage(this.mist, vw + 40 - o, 0); }
    if (this.sky === 'rain') { c.fillStyle = 'rgba(222,234,243,.62)'; for (let i = 0; i < 46; i++) { const p = ((this.calm ? 0 : t / 520) + at2(i, 1)) % 1, x = (at2(i, 2) * (vw + 40) - p * 26) | 0, y = p * end | 0; c.fillRect(x, y, 1, 4); if (p > .9) c.fillRect(x - 1, Math.min(end - 4, 90 + SKY + at2(i, 7) * (this.floor - 96)) | 0, 3, 1); } }
    else if (this.sky === 'snow') { c.fillStyle = '#FFFFFF'; for (let i = 0; i < 52; i++) { const p = ((this.calm ? 0 : t / (5200 + at2(i, 3) * 3200)) + at2(i, 1)) % 1, x = (at2(i, 2) * vw + Math.sin(p * 9 + i) * 6) | 0, y = p * end | 0, z = at2(i, 4) > .72 ? 2 : 1; c.fillRect(x, y, z, z); } }
    else if (this.sky === 'wind' && !this.calm) { const hue = ['#F0C5CD', '#A9C77F', '#D98A48', '#E8EEF3'][this.season]; for (let i = 0; i < 9; i++) { const p = (t / (3600 + at2(i, 3) * 1800) + at2(i, 1)) % 1, x = p * (vw + 30) - 15, y = SKY + 30 + at2(i, 2) * (this.floor - 40) + Math.sin(p * 12 + i) * 7; c.fillStyle = hue; c.fillRect(x | 0, y | 0, 2, 1); if (Math.floor(p * 40) % 2) c.fillRect((x | 0) + 1, (y | 0) - 1, 1, 1); } }
    // 夏夜的螢火蟲
    if (this.season === 1 && this.night > .7 && this.sky === 'sun') for (let i = 0; i < 9; i++) { const on = this.calm ? 1 : Math.sin(t / 700 + i * 2.1); if (on < .1) continue; c.fillStyle = on > .6 ? '#F6F3A2' : 'rgba(214,228,130,.6)'; c.fillRect((at2(i, 1) * vw + Math.sin(t / 2600 + i) * 9) | 0, (SKY + 110 + at2(i, 2) * (this.floor - 124) + Math.cos(t / 2100 + i * 2) * 6) | 0, 1, 1); }
  }
  /** 選到的格子：四個角 */
  #marks(c) {
    for (const [i, hue] of this.st.marks || []) { const { x, y } = plotAt(i), w = PLOT.w, hh = PLOT.h; for (const [a, b, sx, sy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + hh - 1, 1, -1], [x + w - 1, y + hh - 1, -1, -1]]) { c.fillStyle = 'rgba(44,44,68,.55)'; c.fillRect(sx > 0 ? a : a - 4, sy > 0 ? b + 1 : b, 5, 1); c.fillStyle = hue; c.fillRect(sx > 0 ? a : a - 4, sy > 0 ? b : b, 5, 1); c.fillRect(a, sy > 0 ? b : b - 4, 1, 5); } }
  }
  #spark(f, c, img) {
    const p = f.t / f.life; if (f.kind === 'gain') { const y = f.y - 14 * (1 - (1 - p) ** 3); c.globalAlpha = p > .75 ? (1 - p) * 4 : 1; img(tiny(f.id), f.x - 11, y - 12); img(number('+' + f.n), f.x + 2, y - 9); c.globalAlpha = 1; }
    else { const s = f.t / 1000; c.fillStyle = f.c; c.fillRect(Math.round(f.x + f.vx * s), Math.round(f.y + f.vy * s + 180 * s * s), 1, 1); }
  }
  /** 存成一張圖（放大成乾淨的整數倍） */
  picture(scale = 6) { const o = document.createElement('canvas'), y0 = 10; o.width = this.vw * scale; o.height = (this.vh - y0) * scale; const c = o.getContext('2d'); c.fillStyle = css(daylight(this.hour, this.sky).top); c.fillRect(0, 0, o.width, o.height); c.imageSmoothingEnabled = false; c.drawImage(this.cv, 0, y0, this.vw, this.vh - y0, 0, 0, o.width, o.height); return o; }
}

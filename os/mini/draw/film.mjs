// 縮時：把一張畫從第一筆放到最後一筆。舊的筆畫在紀錄檔裡，新的還在一列一列的 ink。
//   放：每一筆照長短分到一段時間，中間停太久的縮短；太多筆就整部快一點，最長四十秒
//   拖：先看準備好的小圖，放手才從最近的存檔點把那一刻重畫出來
import { h, icon, iconBtn, avatar, range, setRange, paint, time } from '../../social/kit.mjs';
import { blobURL, save } from '../../social/media.mjs';
import { Board } from './board.mjs';
import { unroll, byTime, unpack, twin } from './pack.mjs';
import { strokesOf } from './sync.mjs';
import { url, lay, paperOf, sizeOf } from './paper.mjs';
import { layersOf } from './table.mjs';

const frame = () => new Promise((r) => (document.hidden ? setTimeout(r, 60) : requestAnimationFrame(r)));
/** 這張畫的每一筆，從頭到尾 */
export async function every(app, id, kind = 'ink') {
  const s = app.store, snap = s.get(twin(id)), gone = new Set(snap?.data.rows || []), out = [];
  for (const b of snap?.data.log || []) { const text = await (await fetch(await blobURL(b))).text(); for (const x of unroll(text, b)) out.push(x); }
  for (const r of s.list(kind, { parent: id })) if (!gone.has(r.id) && !r.sealed) { const list = strokesOf(r); for (const x of list) if (!r.data[x.id.slice(r.id.length + 1)]?.z) out.push(x); }
  return out.sort(byTime);
}
/** 一部縮時：{ el, play, pause, seek, … }。q 越小越省力 */
export class Film {
  constructor(it, strokes, { q = .6, win, on = {} } = {}) {
    const z = sizeOf(it.data); this.it = it; this.win = win || { x: 0, y: 0, w: z.w, h: z.h }; this.q = q; this.on = on; this.all = strokes; this.at = 0; this.n = 0; this.speed = 1; this.k = 0; this.stops = [{ n: 0, tiles: {} }]; this.frames = [];
    this.board = new Board({ win: this.win, q }); const ls = layersOf(it), known = new Set(ls.map((l) => l.id)); this.order = [...new Set(strokes.map((s) => s.l))].filter((l) => !known.has(l)).concat(ls.map((l) => l.id)); this.o = Object.fromEntries(ls.map((l) => [l.id, l.o])); this.all = strokes.filter((s) => known.has(s.l)); this.board.order(ls.map((l) => l.id)); for (const l of ls) this.board.look(l.id, { o: l.o });
    this.still = h('canvas.draw-still', { hidden: true, 'aria-hidden': 'true' }); this.el = h('div.draw-film', { keep: true, style: { aspectRatio: this.win.w + ' / ' + this.win.h, backgroundImage: url(paperOf(it.data)), '--u': 1 } }, this.board.el, this.still);
    let t = 0; this.cues = this.all.map((s, i) => { const pts = s.t === 'fill' || s.t === 'wipe' ? 14 : (s.pts = unpack(s.p)).length, d = Math.max(90, Math.min(1500, pts * 9)), rest = i ? Math.min(420, 40 + Math.max(0, s.a - this.all[i - 1].a - d) / 90) : 200; t += rest; const c = { t, d }; t += d; return c; });
    const fit = t > 40000 ? 40000 / t : 1; for (const c of this.cues) { c.t *= fit; c.d *= fit; } this.end = t * fit + 500; this.#ahead();
  }
  // 趁空檔先畫一遍：每隔一段留一張小圖（拖的時候看）和一個存檔點（跳過去用）
  async #ahead() {
    const N = this.all.length, step = Math.max(1, N / 24), keep = Math.max(24, Math.ceil(N / 6)), b = (this.pre = new Board({ win: this.win, q: this.q })); b.order(this.board.z); for (const id of b.z) b.look(id, { o: this.o[id] ?? 100 }); let t0 = performance.now(), next = step;
    for (let i = 0; i < N; i++) {
      b.add(this.all[i]); if (i + 1 >= next) { this.frames.push({ n: i + 1, c: b.flat({ k: Math.min(1, 300 / Math.max(b.b.w, b.b.h)) }) }); next += step; }
      if ((i + 1) % keep === 0 && i + 1 < N) this.stops.push({ n: i + 1, tiles: Object.fromEntries([...b.layers].map(([id, l]) => { const c = document.createElement('canvas'); c.width = b.b.w; c.height = b.b.h; c.getContext('2d').drawImage(l.view.canvas, 0, 0); return [id, [{ ...this.win, im: c }]]; })) });
      if (performance.now() - t0 > 7) { await frame(); if (this.dead) { b.dispose(); return; } t0 = performance.now(); }
    }
    this.pre = null; b.dispose();
  }
  get part() { return this.at / this.end; }
  play() { if (this.playing || this.dead) return; if (this.at >= this.end) { this.seek(0).then(() => this.play()); return; } this.playing = true; this.last = 0; this.on.play?.(true); const tick = (now) => { if (!this.playing || this.dead) return; const dt = this.last ? Math.min(100, now - this.last) : 16; this.last = now; this.#to(this.at + dt * this.speed); this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick); }
  pause() { if (!this.playing) return; this.playing = false; cancelAnimationFrame(this.raf); this.on.play?.(false); }
  #to(t) {
    this.at = Math.min(this.end, t);
    while (this.k < this.all.length) {
      const c = this.cues[this.k], s = this.all[this.k]; if (c.t > this.at) break;
      if (this.at >= c.t + c.d || !s.pts) { if (this.live) { this.board.done(s.id, s); this.live = null; } else this.board.add(s); this.k++; this.on.who?.(s); continue; }
      this.live ||= this.board.begin({ ...s, id: s.id }, true); const n = Math.max(1, Math.floor(s.pts.length * (this.at - c.t) / c.d)); if (n > this.live.pts.length) this.board.feed(this.live, s.pts.slice(this.live.pts.length, n)); this.on.who?.(s); break;
    }
    this.on.at?.(this.part); if (this.at >= this.end) { this.pause(); this.on.end?.(); }
  }
  /** 拖著的時候：先給小圖 */
  peek(part) { this.pause(); const t = part * this.end; let n = 0; while (n < this.cues.length && this.cues[n].t + this.cues[n].d <= t) n++; let f = null; for (const x of this.frames) if (x.n <= n) f = x; if (!n) { this.still.width = this.still.height = 1; } else if (f) { this.still.width = f.c.width; this.still.height = f.c.height; this.still.getContext('2d').drawImage(f.c, 0, 0); } this.still.hidden = false; this.board.el.style.visibility = 'hidden'; const s = this.all[Math.max(0, n - 1)]; if (s) this.on.who?.(s); }
  async seek(part) {
    const turn = (this.turn = (this.turn || 0) + 1); this.pause(); if (this.live) { this.board.done(this.live.s.id, null); this.live = null; } const t = part * this.end; let n = 0; while (n < this.cues.length && this.cues[n].t + this.cues[n].d <= t) n++; const stop = this.stops.filter((x) => x.n <= n).at(-1);
    await this.board.load(stop.tiles, this.all.slice(stop.n, n)); if (turn !== this.turn || this.dead) return; this.k = n; this.at = t; this.still.hidden = true; this.board.el.style.visibility = ''; this.on.at?.(this.part);
  }
  dispose() { this.dead = true; this.pause(); this.board.dispose(); }
}

const CLOCK = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const canFilm = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
/** 看縮時的一頁 */
export function openFilm(app, id, { kind = 'ink' } = {}) {
  const { stage, store: s } = app;
  return app.push((v) => {
    let F = null, err = null, who = null; const it = s.get(id); v.title('縮時', { sub: it?.title || null }); v.el.classList.add('draw-cinema');
    const name = h('div.draw-credit', { keep: true }), bar = range(0, (x, end) => { if (!F) return; F.peek(x / 1000); if (end) F.seek(x / 1000); }, { max: 1000, label: '看到哪裡' }), clock = h('span.t'), go = h('button.draw-play', { 'aria-label': '播放', onclick: () => { if (F) F.playing ? F.pause() : F.play(); } }, icon('play')), fast = h('button.draw-speed', { 'aria-label': '速度', onclick: () => { if (!F) return; F.speed = { 1: 2, 2: 4, 4: .5, .5: 1 }[F.speed]; paint(fast, F.speed + '×'); } }, '1×');
    const say = (x) => { if (!x || (who?.by === x.by && Math.abs(who.a - x.a) < 60000)) return; who = x; const t = it.made + x.a; paint(name, app.room.map?.has(x.by) ? avatar(app.room.person(x.by), 28) : null, h('b', { 'data-no-hans': '' }, app.room.nameOf(x.by)), h('small', time.at(t))); };
    v.draw(() => [err ? h('p.so-note', { key: 'e' }, err) : null, h('div.draw-screen', { key: 's', ref: (n) => { screen = n; } }, F?.el || h('p.so-wait', '打開中…')), h('div.draw-reel', { key: 'c' }, name, h('div.b', go, bar, clock, fast))]); let screen = null;
    const fit = () => { if (!F || !screen) return; const W = screen.offsetWidth - 48, H = screen.offsetHeight - 24, r = F.win.w / F.win.h, w = Math.min(W, H * r); F.el.style.width = w + 'px'; F.el.style.setProperty('--u', String(w / F.win.w)); };
    if (canFilm()) v.right(iconBtn('download', '存成影片', () => record()));
    const record = async () => {
      if (!F) return; F.pause(); const W = Math.round(F.board.b.w / 2) * 2, H = Math.round(F.board.b.h / 2) * 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)); if (!type) { app.toast('這台裝置沒辦法存影片'); return; }
      let stop = false; const pct = h('b', '0%'), l = stage.sheet({ title: '存成影片', body: h('div.draw-rec', h('p.so-note', '照著縮時錄一遍，畫面先別關。'), pct), foot: [h('button.so-btn', { onclick: () => l.close() }, '取消')], onClose: () => { stop = true; } });
      const M = new Film(it, F.all, { q: F.q }), bits = [], rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 4e6 }), paper = document.createElement('canvas'); paper.width = W; paper.height = H; lay(paper.getContext('2d'), W, H, paperOf(it.data), F.q); rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); }; const off = new Promise((r) => { rec.onstop = r; });
      const shoot = () => { g.globalAlpha = 1; g.drawImage(paper, 0, 0); g.drawImage(M.board.flat({}), 0, 0, W, H); }; shoot(); rec.start(500); M.speed = Math.max(1, M.end / 25000); const over = new Promise((r) => { M.on.end = r; }); M.on.at = (p) => { if (stop) { M.pause(); M.on.end(); return; } shoot(); pct.textContent = Math.round(p * 100) + '%'; }; M.play(); await over; if (!stop) await new Promise((r) => setTimeout(r, 900)); rec.stop(); await off; M.dispose(); if (stop) return; const b = new Blob(bits, { type: type.split(';')[0] }), f = (it.title || '縮時') + (type.includes('mp4') ? '.mp4' : '.webm');
      l.body.replaceChildren(h('p.so-note', '好了。')); l.foot(h('button.so-btn.main', { onclick: async () => { if (await save(b, f)) l.close(); } }, '存影片'));
    };
    const ro = new ResizeObserver(fit); v.on(() => { ro.disconnect(); F?.dispose(); }); v.onHide(() => F?.pause()); const hide = () => { if (document.hidden) F?.pause(); }; document.addEventListener('visibilitychange', hide); v.on(() => document.removeEventListener('visibilitychange', hide));
    (async () => {
      try { const all = await every(app, id, kind); if (!v.alive) return; if (!all.length) { err = '這張紙還是空的。'; v.redraw(); return; } F = new Film(it, all, { q: Math.max(it.data.size === 'scroll' ? .55 : .5, .5), on: { at: (p) => { setRange(bar, Math.round(p * 1000)); clock.textContent = CLOCK(F.at); }, who: say, play: (on) => { go.setAttribute('aria-label', on ? '暫停' : '播放'); paint(go, icon(on ? 'pause' : 'play')); } } }); clock.textContent = CLOCK(0); v.redraw(); await frame(); ro.observe(screen); fit(); F.play(); } catch (e) { err = '沒有拿到這張畫的紀錄，等一下再試。'; console.warn('[mini]', e); v.redraw(); }
    })();
  });
}

// 紀念章：里程碑自己長出來（推了多久、收了幾件、看完幾部），蓋在一本摺頁的本子上；也可以自己刻。墨色不均是畫布一點一點磨出來的。
//   mark({ k:'post'｜'round'｜'block'｜'wax', t 上面的字, b 下面的字, g 中間的圖案, d 日期, c 墨色, s 種子 }, 大小) → canvas
import { h, icon, iconBtn, btn, field, input, segmented, waiting, empty, time, css } from '../social/kit.mjs';
import { den, pieces, piece, keep, toss, people, goods, cpName, colorOf, swatches, seed, mix, ship, shoot, nothing, ghost } from './made.mjs';
import { daysSince } from './oshi-days.mjs';
await css(import.meta.url, './vault-more.css');
const KINDS = [['post', '郵戳'], ['round', '圓章'], ['block', '方印'], ['wax', '火漆']], INK = { post: '#2B3442', round: '#33557F', block: '#B4432F', wax: '#8E2F33' };
const GLYPH = { heart: 'M12 20C3 13 4 6 8 6c3 0 4 3 4 3s1-3 4-3c4 0 5 7-4 14z', star: 'M12 3l2.600 5.800 6.200.7-4.600 4.200 1.300 6.200L12 16.700 6.500 19.900l1.300-6.200L3.200 9.500l6.200-.7z', moon: 'M19 14.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 9.500 9.500z', flower: 'M12 10c-3-5 0-7 0-7s3 2 0 7c5-3 7 0 7 0s-2 3-7 0c3 5 0 7 0 7s-3-2 0-7c-5 3-7 0-7 0s2-3 7 0M12 17v5M12 20q3-3 5-1', book: 'M4 5q5-1.500 8 1 3-2.500 8-1v13q-5-1.500-8 1-3-2.500-8-1zM12 6v13', gift: 'M5 11h14v9H5zM4 7h16v4H4zM12 7v13M12 7C9 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S15 7 12 7', leaf: 'M5 19C5 9 11 5 20 4c0 9-4 15-13 14M5 19c3-6 7-9 11-11', ticket: 'M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 8v10' };
const GLYPHS = Object.keys(GLYPH), CALLED = { heart: '愛心', star: '星星', moon: '月亮', flower: '花', book: '書', gift: '禮物', leaf: '葉子', ticket: '票' }, serif = 'serif';
const rand = (n) => { let x = (n * 2654435761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };
const fontOf = () => getComputedStyle(document.documentElement).getPropertyValue('--wk-serif').trim() || serif;
function arc(g, t, r, mid, size, gap = 1.080) { const n = [...t], font = g.font; g.font = `600 ${size}px ${fontOf()}`; const w = n.map((c) => g.measureText(c).width * gap), sum = w.reduce((a, b) => a + b, 0) / r; let a = mid - sum / 2 * (mid > 0 ? -1 : 1); const dir = mid > 0 ? -1 : 1; n.forEach((c, i) => { a += dir * w[i] / 2 / r; g.save(); g.rotate(a); g.translate(r, 0); g.rotate(dir * Math.PI / 2); g.fillText(c, 0, 0); g.restore(); a += dir * w[i] / 2 / r; }); g.font = font; }
export function mark(d, size = 160) {
  const c = document.createElement('canvas'), q = 3, S = 200; c.width = c.height = size * q; c.className = 'se-cv'; c.style.width = c.style.height = size + 'px'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', [d.t, d.b, d.d].filter(Boolean).join('，'));
  const go = () => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.scale(c.width / S, c.height / S); g.translate(S / 2, S / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round'; paint(g, d); };
  go(); document.fonts?.load?.(`600 20px ${fontOf()}`, (d.t || '') + (d.b || '')).then((l) => l.length && go()).catch(() => {}); return c;
}
function paint(g, d) {
  const ink = d.c || INK[d.k] || INK.post, r = rand(d.s || seed((d.t || '') + (d.b || '') + (d.d || ''))), day = String(d.d || '').split('-'), ring = (x, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, x, 0, 7); g.stroke(); }, glyph = (k, x, y, s, fill) => { const p = new Path2D(GLYPH[k] || GLYPH.star); g.save(); g.translate(x - 12 * s, y - 12 * s); g.scale(s, s); g.lineWidth = 1.500; fill ? g.fill(p) : g.stroke(p); g.restore(); };
  g.fillStyle = g.strokeStyle = ink;
  if (d.k === 'wax') { wax(g, d, ink, r, glyph); return; }
  if (d.k === 'block') {
    const t = [...(d.t || '紀念')].slice(0, 8), n = t.length <= 2 ? 1 : 2, per = Math.ceil(t.length / n), s = 136, w = n === 1 ? 82 : s, cell = Math.min((w - 20) / n, (s - 20) / per); g.beginPath(); g.moveTo(-w / 2 + 4, -s / 2); g.lineTo(w / 2 - 2, -s / 2 + 2); g.lineTo(w / 2, s / 2 - 3); g.lineTo(-w / 2 + 2, s / 2); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.font = `700 ${cell * .94}px ${fontOf()}`; t.forEach((ch, i) => { const col = Math.floor(i / per), row = i % per; g.fillText(ch, w / 2 - 10 - (w - 20) / n * (col + .5), -s / 2 + 10 + (s - 20) / per * (row + .5) + 2); }); g.lineWidth = 2; g.strokeRect(-w / 2 + 5.500, -s / 2 + 5.500, w - 11, s - 11); g.globalCompositeOperation = 'source-over';
    if (d.b) { g.font = `600 13px ${fontOf()}`; g.fillText(d.b, 0, s / 2 + 15); }
  } else if (d.k === 'round') {
    ring(88, 3.400); ring(81, 1); ring(56, 1); g.fillStyle = ink; arc(g, d.t || '紀念', 68.500, -Math.PI / 2, 16.500); if (d.b) arc(g, d.b, 68.500, Math.PI / 2, 14); glyph(d.g || 'star', 0, day[0] ? -12 : 0, day[0] ? 2.300 : 3); if (day[0]) { g.font = `600 14px ${fontOf()}`; g.fillText(day.join('.'), 0, 32); }
  } else {
    ring(74, 2.600); ring(49, 1.400); arc(g, d.t || '餘溫', 61.500, -Math.PI / 2, 15); arc(g, d.b || '紀念', 61.500, Math.PI / 2, 12); g.font = `700 20px ${fontOf()}`; if (day[1]) { g.fillText(day[0], 0, -21); g.lineWidth = 1.200; g.beginPath(); g.moveTo(-47, -9); g.lineTo(47, -9); g.moveTo(-47, 13); g.lineTo(47, 13); g.stroke(); g.fillText(+day[1] + '.' + +day[2], 0, 3); glyph(d.g || 'star', 0, 29, .85); } else glyph(d.g || 'star', 0, 0, 2);
    g.lineWidth = 2.600; for (let i = 0; i < 4; i++) { g.beginPath(); const y = -26 + i * 17; for (let x = 78; x <= 100; x += 2) g.lineTo(x, y + Math.sin(x / 5) * 3.500); g.stroke(); }
  }
  // 墨色不均：先大塊淡掉，再撒細小的白點，邊緣留一點溢墨
  g.globalCompositeOperation = 'destination-out'; const lx = r() * 80 - 40, ly = r() * 80 - 40, f = g.createRadialGradient(lx, ly, 10, lx, ly, 92); f.addColorStop(0, 'rgba(0,0,0,.42)'); f.addColorStop(.6, 'rgba(0,0,0,.1)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-100, -100, 200, 200);
  for (let i = 0; i < 1500; i++) { const x = r() * 200 - 100, y = r() * 200 - 100, near = Math.hypot(x - lx, y - ly) < 60; g.globalAlpha = near ? .85 : .5; g.beginPath(); g.arc(x, y, r() * (near ? 1.500 : .9), 0, 7); g.fillStyle = '#000'; g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function wax(g, d, ink, r, glyph) {
  const n = 26, pts = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, x = 78 + Math.sin(a * 3 + r() * 1.500) * 6 + r() * 6; return [Math.cos(a) * x, Math.sin(a) * x]; }), blob = () => { g.beginPath(); pts.forEach((p, i) => { const b = pts[(i + 1) % n], m = [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2]; i ? g.quadraticCurveTo(p[0], p[1], m[0], m[1]) : g.moveTo(m[0], m[1]); }); g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); g.closePath(); };
  const lo = mix(ink, '#1A0E12', .42), hi = mix(ink, '#FFFFFF', .36); g.save(); g.shadowColor = 'rgba(30,20,30,.45)'; g.shadowBlur = 26; g.shadowOffsetY = 18; blob(); const b = g.createRadialGradient(-30, -36, 8, 0, 0, 92); b.addColorStop(0, hi); b.addColorStop(.4, ink); b.addColorStop(1, lo); g.fillStyle = b; g.fill(); g.restore();
  g.save(); blob(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 5; g.translate(3, 4); blob(); g.stroke(); g.restore();
  g.fillStyle = mix(ink, '#1A0E12', .14); g.beginPath(); g.arc(0, 0, 57, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(20,8,12,.5)'; g.beginPath(); g.arc(0, 0, 57, Math.PI * .95, Math.PI * 1.800); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(0, 0, 57, -.1, Math.PI * .8); g.stroke();
  const t = d.t ? [...d.t].slice(0, 2).join('') : ''; for (const [o, c] of [[-1.500, 'rgba(20,8,12,.55)'], [1.500, 'rgba(255,255,255,.42)'], [0, mix(ink, '#FFFFFF', .12)]]) { g.fillStyle = g.strokeStyle = c; if (t && !d.g) { g.font = `700 ${t.length > 1 ? 44 : 62}px ${fontOf()}`; g.fillText(t, o, o + 3); } else glyph(d.g || 'star', o, o, 3.200, true); }
}

// ---------- 里程碑 ----------
const DAYS = [100, 365, 500, 1000, 1500, 2000, 3000, 5000], MANY = [1, 10, 30, 50, 100, 200, 300, 500, 1000], addDay = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv'); };
export function milestones() {
  const out = [], next = [];
  for (const p of people()) { if (!/^\d{4}-\d{2}-\d{2}$/.test(p.since)) continue; const n = daysSince(p.since); if (['done', 'out'].includes(p.state)) continue; for (const k of DAYS) { const m = { id: 'd' + p.id + k, k: p.state === 'in' ? 'round' : 'post', t: [...cpName(p)].slice(0, 9).join(''), b: k === 365 ? '一周年' : k + ' 天', d: addDay(p.since, k - (k === 365 ? 0 : 1)), g: 'heart', c: mix(colorOf(p), '#141C28', .34) }; if (n + (k === 365 ? 0 : 1) >= k) out.push(m); else { next.push([k - n - (k === 365 ? 0 : 1), m, '天']); break; } } }
  const many = (l, name, unit, g, k) => { const s = l.map((x) => x || '').sort(), n = s.length; for (const q of MANY) { const m = { id: name + q, k, t: name, b: '第 ' + q + ' ' + unit, d: s[q - 1] || '', g }; if (n >= q) out.push(m); else { next.push([q - n, m, unit]); break; } } };
  many(goods().filter((g) => !['want', 'drop'].includes(g.state) && !g.ret).flatMap((g) => Array(Math.min(99, g.num)).fill(g.since || time.dayKey(g.born))), '周邊收藏', '件', 'gift', 'block');
  many(den.items(null).filter((i) => ['done', 'again'].includes(i.state) && ['anime', 'manga', 'novel', 'movie', 'game', 'series'].includes(den.list(i.list)?.kind)).map((i) => String(i.last || i.since || time.dayKey(i.born)).slice(0, 10)), '看完作品', '部', 'book', 'round');
  many(pieces('ticket').map((p) => p.d.d || time.dayKey(p.born)), '電子票根', '張', 'ticket', 'post');
  return { out: out.sort((a, b) => ((a.d || '') < (b.d || '') ? 1 : -1)), next: next.sort((a, b) => a[0] - b[0]) };
}
const say = (m) => [m.t, m.b].filter(Boolean).join(' ');
export const look = (p, w = 160) => h('div.vs-one', { style: { width: w + 'px' } }, mark(p.d, w)); export const mini = (w) => mark({ k: 'round', t: '推了一千天', b: '紀念', g: 'heart', d: '', s: 9 }, w);
const page = (m, i, w) => h('div.se-pg', { style: { '--r': [-7, 5, -3, 8, -5][seed(m.id || m.t || 'x') % 5] + 'deg' } }, h('b', { 'data-no-hans': '' }, say(m)), h('span', mark(m, w)), h('time', (m.d || '').split('-').join('.')));
export function openSeals(stage) {
  return stage.push((v) => {
    let ok = false; v.title('紀念章').right(iconBtn('plus', '刻一個', () => edit(stage))); den.ready().then(() => { ok = true; v.redraw(); });
    v.draw(() => { if (!ok) return waiting(); const { out, next } = milestones(), own = pieces('seal').map((p) => ({ ...p.d, id: p.id, own: true })), all = [...own, ...out].sort((a, b) => ((a.d || '') < (b.d || '') ? 1 : -1)); if (!all.length) return nothing({ art: ghost(['M60 22a34 34 0 1 0 .1 0M60 30a26 26 0 1 0 .1 0', 'M48 50h24M48 60h24M60 40v30', 'M30 104h60M38 96h44']), title: '還沒有紀念章', text: next.length ? '還差 ' + next[0][0] + ' ' + next[0][2] + '，就有第一個' : '', action: { label: '刻一個', onclick: () => edit(stage) } });
      return [next.length ? h('div.se-next', { key: 'n' }, h('span', { 'data-no-hans': '' }, say(next[0][1])), h('b', '還差 ' + next[0][0] + ' ' + next[0][2])) : null, h('div.se-book', { key: 'b' }, all.slice(0, 120).map((m, i) => h('button', { key: m.id, onclick: () => see(stage, m), 'aria-label': say(m) }, page(m, i, 124))))]; });
    v.on(den.on(() => v.redraw()));
  });
}
function see(stage, m) { return stage.push((v) => { v.title(''); const get = () => (m.own ? piece(m.id)?.d : m); v.right(m.own && iconBtn('pencil', '編輯', () => edit(stage, { id: m.id })), iconBtn('share', '分享', async () => { const d = get(), id = m.own ? m.id : null; ship(stage, { id, name: say(d), make: () => shoot(h('div.se-shot', page(d, 0, 230)), { scale: 4 }) }); })); v.draw(() => { const d = get(); return d ? h('div.tk-see', h('div.se-big', page(d, 0, 230))) : empty({ title: '這個章已經刪掉了' }); }); v.on(den.on(() => v.redraw())); }); }
export function edit(stage, { id } = {}) {
  return stage.push((v) => {
    const src = id && piece(id), d = src ? { ...src.d } : { k: 'round', t: '', b: '', g: 'heart', d: time.dayKey(), c: '', s: seed(String(Date.now())) }; let dirty = false; v.title(src ? '編輯紀念章' : '刻一個章').right(id && iconBtn('trash', '刪除', async () => { dirty = false; await toss(stage, id); v.close(); })); const put = (k, x) => { d[k] = x; dirty = true; v.redraw(); }; v.guard(async () => (dirty ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    v.draw(() => [h('div.se-pv', { key: 'pv' }, h('span', { key: JSON.stringify(d) }, mark(d, 210)), btn('重蓋一次', () => put('s', seed(String(Math.random()))), { small: true, icon: 'refresh' })), segmented(KINDS, d.k, (k) => { d.k = k; put('c', ''); }, { label: '種類', key: 'k', name: 'se-k' }), h('div', { key: 'sp', style: { height: '18px' } }), field(d.k === 'wax' ? '字（一到兩個）' : d.k === 'block' ? '印文' : '上面的字', input({ value: d.t, max: d.k === 'wax' ? 2 : d.k === 'block' ? 8 : 12, raw: true, placeholder: '紀念', oninput: (t) => put('t', t) }), { key: 't' }), d.k !== 'wax' && field('下面的字', input({ value: d.b, max: 10, raw: true, placeholder: '選填', oninput: (t) => put('b', t) }), { key: 'b' }), d.k !== 'block' && h('div.so-fld', { key: 'g' }, h('label', '圖案'), h('div.se-gl', d.k === 'wax' && h('button', { 'aria-pressed': !d.g, onclick: () => put('g', ''), 'aria-label': '用字' }, '字'), GLYPHS.map((k) => h('button', { key: k, 'aria-pressed': d.g === k, 'aria-label': CALLED[k] || '圖案', onclick: () => put('g', k) }, glyphSvg(k))))), d.k !== 'wax' && d.k !== 'block' && field('日期', input({ type: 'date', value: d.d, onchange: (t) => put('d', t) }), { key: 'd' }), h('div.so-fld', { key: 'c' }, h('label', d.k === 'wax' ? '蠟色' : '墨色'), swatches(d.c || INK[d.k], (c) => put('c', mix(c, '#141C28', .1))))]);
    v.foot(btn('蓋下去', stage.run(async () => { if (!d.t.trim() && !(d.k === 'wax' && d.g)) { stage.toast('寫上要刻的字'); return; } await keep({ ...(id ? { id } : { t: 'seal' }), title: say(d) || '火漆', d }); dirty = false; v.close(); }), { kind: 'main', block: true, icon: 'stamp' }));
  });
}
const glyphSvg = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('data-so', ''); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', GLYPH[k]); s.append(p); return s; };
export { icon };

/* WARMTH EATS 外送地圖：新霓市五個行政區、海岸線、道路、餐廳與你的地址、外送員沿路線移動。
   白天／黃昏／夜晚跟著你的時間；天氣讀新霓市存檔（warmth.neon.save），沒有就用當天的種子。 */
import { DISTRICTS } from './eats-data.js';

const NODES = { a: [24, 24], b: [50, 22], c: [76, 26], d: [24, 48], e: [50, 46], f: [74, 48], g: [26, 72], h: [52, 72], i: [76, 76] };
const EDGES = [['a', 'b'], ['b', 'c'], ['a', 'd'], ['b', 'e'], ['c', 'f'], ['d', 'e'], ['e', 'f'], ['d', 'g'], ['e', 'h'], ['f', 'i'], ['g', 'h'], ['h', 'i'], ['b', 'f'], ['d', 'h']];
const nearest = (p) => Object.keys(NODES).reduce((best, k) => { const d = Math.hypot(NODES[k][0] - p[0], NODES[k][1] - p[1]); return d < best[1] ? [k, d] : best; }, ['', 1e9])[0];
function path(a, b) {   // Dijkstra on the small road graph
  const dist = {}, prev = {}, Q = new Set(Object.keys(NODES)); Object.keys(NODES).forEach((k) => { dist[k] = Infinity; }); dist[a] = 0;
  while (Q.size) { let u = null; Q.forEach((k) => { if (u === null || dist[k] < dist[u]) u = k; }); Q.delete(u); if (u === b) break;
    EDGES.forEach(([x, y]) => { const v = x === u ? y : y === u ? x : null; if (!v || !Q.has(v)) return; const w = Math.hypot(NODES[u][0] - NODES[v][0], NODES[u][1] - NODES[v][1]); if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; } }); }
  const out = [b]; let k = b; while (prev[k]) { k = prev[k]; out.unshift(k); } return out.map((k2) => NODES[k2]);
}
export function route(from, to) { const pts = [from].concat(path(nearest(from), nearest(to)), [to]); const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, L, len: L[L.length - 1] }; }
export function along(r, t) { const d = Math.max(0, Math.min(1, t)) * r.len; for (let i = 1; i < r.pts.length; i++) { if (d <= r.L[i] || i === r.pts.length - 1) { const k = (d - r.L[i - 1]) / Math.max(1e-6, r.L[i] - r.L[i - 1]), a = r.pts[i - 1], b = r.pts[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; } } return r.pts[0].concat([0]); }

export function weather(d = new Date()) {
  try { const s = JSON.parse(localStorage.getItem('warmth.neon.save') || 'null'); const w = s && String(s.wx || ''); if (w) { if (/雪|snow/i.test(w)) return 'snow'; if (/雨|rain|storm/i.test(w)) return 'rain'; if (/霧|fog|mist/i.test(w)) return 'fog'; if (/雲|陰|cloud/i.test(w)) return 'cloud'; return 'clear'; } } catch (e) { /* 略過 */ }
  const k = (d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate()) * 2654435761 >>> 0, m = k % 10; return m < 3 ? 'rain' : m < 5 ? 'cloud' : 'clear';
}
export const WX_LABEL = { clear: '晴朗', cloud: '多雲', rain: '下雨', snow: '下雪', fog: '起霧' };
export function dayPart(d = new Date()) { const h = d.getHours() + d.getMinutes() / 60; return h >= 6 && h < 16.5 ? 'day' : h >= 16.5 && h < 19 ? 'dusk' : 'night'; }
const PAL = {
  day: { land: '#EEE7D8', sea: '#BBD8E6', sea2: '#A8CBDD', road: '#FFFFFF', edge: '#D9CDB6', text: '#5A4A3E', dim: 'rgba(90,74,62,.55)', glow: 0 },
  dusk: { land: '#E9D6CC', sea: '#9FB6D8', sea2: '#8FA6CC', road: '#FFF4EA', edge: '#CDB2A6', text: '#5A3F48', dim: 'rgba(90,63,72,.6)', glow: 0.3 },
  night: { land: '#1D1B33', sea: '#101A33', sea2: '#0C1428', road: '#3A3866', edge: '#2B2950', text: '#D8D2FF', dim: 'rgba(216,210,255,.55)', glow: 1 }
};

// mount(canvas, get) → get() 回傳 { rest:[x,y], home:[x,y], restC, prog(0~1 沿路線)、phase:'to-rest'|'to-home'|'idle'|'done', label, vehicle }
export function mountMap(cv, get) {
  const g = cv.getContext('2d'); let raf = 0, alive = true, W = 0, H = 0, dpr = 1;
  const drops = Array.from({ length: 70 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 0.8]);
  const lights = Array.from({ length: 90 }, (_, i) => [Math.random() * 100, Math.random() * 100, Math.random()]);
  function size() { const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = Math.max(10, r.width); H = Math.max(10, r.height); cv.width = W * dpr; cv.height = H * dpr; }
  const X = (x) => (x / 100) * W, Y = (y) => (y / 100) * H;
  function frame(t) {
    if (!alive) return; raf = requestAnimationFrame(frame);
    if (!W || cv.width !== Math.round(W * dpr)) size();
    const s = get() || {}, part = dayPart(), P = PAL[part], wx = weather();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = P.land; g.fillRect(0, 0, W, H);
    // 海（東邊與東南）
    g.fillStyle = P.sea; g.beginPath(); g.moveTo(X(100), 0); g.lineTo(X(92), 0); g.bezierCurveTo(X(86), Y(18), X(94), Y(30), X(88), Y(44)); g.bezierCurveTo(X(84), Y(58), X(92), Y(66), X(86), Y(84)); g.bezierCurveTo(X(84), Y(92), X(76), Y(96), X(66), Y(100)); g.lineTo(X(100), Y(100)); g.closePath(); g.fill();
    g.strokeStyle = P.sea2; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); const y = Y(8 + i * 15) + Math.sin(t / 900 + i) * 2; g.moveTo(X(93), y); g.quadraticCurveTo(X(96), y - 3, X(99), y); g.stroke(); }
    // 行政區
    DISTRICTS.forEach((d) => { const gr = g.createRadialGradient(X(d.x), Y(d.y), 4, X(d.x), Y(d.y), Math.min(W, H) * 0.24); gr.addColorStop(0, d.c + (part === 'night' ? '55' : '33')); gr.addColorStop(1, d.c + '00'); g.fillStyle = gr; g.beginPath(); g.ellipse(X(d.x), Y(d.y), W * 0.2, H * 0.17, 0, 0, Math.PI * 2); g.fill(); });
    // 夜晚的窗燈
    if (P.glow) lights.forEach((l) => { const a = 0.25 + 0.35 * Math.abs(Math.sin(t / 1400 + l[2] * 9)); g.fillStyle = 'rgba(255,214,140,' + (a * P.glow).toFixed(3) + ')'; g.fillRect(X(l[0] * 0.86), Y(l[1]), 1.6, 1.6); });
    // 道路
    g.lineCap = 'round'; EDGES.forEach(([a, b]) => { const A = NODES[a], B = NODES[b]; g.strokeStyle = P.edge; g.lineWidth = 7; g.beginPath(); g.moveTo(X(A[0]), Y(A[1])); g.lineTo(X(B[0]), Y(B[1])); g.stroke(); g.strokeStyle = P.road; g.lineWidth = 4.5; g.stroke(); });
    // 區名
    g.textAlign = 'center'; DISTRICTS.forEach((d) => { g.fillStyle = P.dim; g.font = '600 10px "Zen Maru Gothic","Noto Sans TC",sans-serif'; g.fillText(d.n, X(d.x), Y(d.y) + 18); });
    // 路線與標記
    if (s.rest && s.home) {
      const r = route(s.rest, s.home);
      g.strokeStyle = s.restC || '#E04A3F'; g.lineWidth = 3; g.setLineDash([6, 6]); g.lineDashOffset = -t / 60; g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); g.setLineDash([]);
      pin(s.rest, s.restC || '#E04A3F', 'R'); pin(s.home, '#2F2420', 'H');
      let cp = null;
      if (s.phase === 'to-home') cp = along(r, s.prog || 0);
      else if (s.phase === 'to-rest') { const start = [s.rest[0] - 9, s.rest[1] + 7], k = s.prog || 0; cp = [start[0] + (s.rest[0] - start[0]) * k, start[1] + (s.rest[1] - start[1]) * k, 0]; }
      else if (s.phase === 'done') cp = s.home.concat([0]);
      else if (s.phase === 'wait') cp = [s.rest[0] + 2, s.rest[1] + 3, 0];
      if (cp) { const bob = Math.sin(t / 160) * 1.2; g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(X(cp[0]), Y(cp[1]) + 7, 9, 3, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = s.courC || '#F2994A'; g.beginPath(); g.arc(X(cp[0]), Y(cp[1]) - 4 + bob, 9, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#FFFFFF'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#FFFFFF'; g.font = '700 9px sans-serif'; g.fillText('送', X(cp[0]), Y(cp[1]) - 1 + bob); }
    }
    // 天氣
    if (wx === 'rain' || wx === 'snow') { g.strokeStyle = part === 'night' ? 'rgba(200,210,255,.45)' : 'rgba(90,120,160,.35)'; g.fillStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1;
      drops.forEach((dp) => { const sp = wx === 'rain' ? 0.0009 : 0.00018, y = ((dp[1] + t * sp * dp[2]) % 1) * H, x = ((dp[0] + (wx === 'snow' ? Math.sin(t / 900 + dp[2] * 7) * 0.01 : 0)) % 1) * W; if (wx === 'rain') { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 7 * dp[2]); g.stroke(); } else { g.beginPath(); g.arc(x, y, 1.4 * dp[2], 0, Math.PI * 2); g.fill(); } }); }
    if (wx === 'fog') { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, H); }
    if (part === 'dusk') { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,170,120,.16)'); gr.addColorStop(1, 'rgba(120,90,200,.08)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  }
  function pin(p, c, k) { const x = X(p[0]), y = Y(p[1]); g.fillStyle = c; g.beginPath(); g.arc(x, y - 10, 8, Math.PI, 0); g.quadraticCurveTo(x + 8, y - 4, x, y + 2); g.quadraticCurveTo(x - 8, y - 4, x - 8, y - 10); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y - 10, 3.2, 0, Math.PI * 2); g.fill(); }
  const ro = new ResizeObserver(() => size()); ro.observe(cv); size(); raf = requestAnimationFrame(frame);
  return { stop() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}

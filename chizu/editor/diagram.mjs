// 流程文字 → 流程圖。看得懂 Mermaid 流程圖常用的寫法，也看得懂最簡單的「開始 --> 準備」。純函式，匯出文件也用這一份。
//   parseDiagram(text) → { dir, nodes:[{ id, text, shape }], edges:[{ from, to, label, dash, bold, arrow }], bad:[看不懂的行] }
//   drawDiagram(text, { measure, colors }) → { svg, w, h, bad }
import { layered, roundPath } from '../graph/layered.mjs';
import { escapeXml } from '../fmt/chars.mjs';

const SHAPES = [[/^\(\[([\s\S]*)\]\)$/, 'pill'], [/^\[\(([\s\S]*)\)\]$/, 'data'], [/^\[\[([\s\S]*)\]\]$/, 'sub'], [/^\(\(([\s\S]*)\)\)$/, 'circle'], [/^\{\{([\s\S]*)\}\}$/, 'hex'], [/^\[\/([\s\S]*)[\\/]\]$/, 'slant'], [/^\[([\s\S]*)\]$/, 'box'], [/^\(([\s\S]*)\)$/, 'round'], [/^\{([\s\S]*)\}$/, 'diamond'], [/^>([\s\S]*)\]$/, 'box']];
const clean = (s) => s.trim().replace(/^"([\s\S]*)"$/, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"').trim();
const LINK = /^\s*(?:(<)?(-{2,}|={2,}|-\.+-?|-(?=>))(?:\s*([^\s>|=.-][^>|]*?)\s*(?:-{2,}|={2,}|\.+-))?(>|x|o)?|(→|➜|⇒))\s*(?:\|([^|]*)\|)?\s*/;

export function parseDiagram(src) {
  const nodes = new Map(), edges = [], bad = []; let dir = 'TB';
  const node = (raw) => {
    let s = raw.trim().replace(/:::\w+$/, ''); if (!s) return null;
    const m = /^([^\s[({>]+)\s*((?:\(|\[|\{|>)[\s\S]*)$/.exec(s); let id = s, text = null, shape = null;
    if (m) for (const [re, sh] of SHAPES) { const x = re.exec(m[2].trim()); if (x) { id = m[1]; text = clean(x[1]); shape = sh; break; } }
    if (text === null) { id = clean(s); }
    const old = nodes.get(id); if (!old) nodes.set(id, { id, text: text ?? id, shape: shape || 'round' }); else if (text !== null) Object.assign(old, { text, shape });
    return id;
  };
  // 括號裡面的箭頭不算連線
  const cut = (s) => { let d = 0, q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"') q = !q; if (q) continue; if ('[({'.includes(c)) d++; else if ('])}'.includes(c)) d = Math.max(0, d - 1); else if (!d) { const m = LINK.exec(s.slice(i)); if (m && m[0].trim() && (m[5] || m[4] || /^(-{3,}|={3,}|-\.+-)$/.test(m[2]) || m[3])) return { i, m }; } } return null; };
  for (const line0 of String(src || '').split(/\n|;/)) {
    const line = line0.replace(/%%.*$/, '').trim(); if (!line) continue;
    let m = /^(?:graph|flowchart)\s*(TB|TD|BT|LR|RL)?/i.exec(line) || /^(?:方向|direction)\s*[:：]?\s*(TB|TD|BT|LR|RL|由上而下|由左而右|上到下|左到右)/i.exec(line); if (m) { dir = { TD: 'TB', 由上而下: 'TB', 上到下: 'TB', 由左而右: 'LR', 左到右: 'LR' }[m[1]?.toUpperCase?.()] || m[1]?.toUpperCase() || 'TB'; continue; }
    if (/^(?:style|classDef|class|click|linkStyle|end|subgraph)\b/.test(line)) { if (/^subgraph/.test(line)) bad.push(line); continue; }
    let rest = line, from = null, link = null, ok = false;
    for (let guard = 0; guard < 60; guard++) {
      const c = cut(rest), part = c ? rest.slice(0, c.i) : rest, ids = splitAnd(part).map(node).filter(Boolean); if (!ids.length) break;
      if (from) { for (const a of from) for (const b of ids) edges.push({ from: a, to: b, label: link.label, dash: link.dash, bold: link.bold, arrow: link.arrow, back: link.back }); }
      ok = true; if (!c) break; const [, back, line2, mid, end, uni, label] = c.m; link = { label: clean(label || mid || '') || null, dash: /\./.test(line2 || ''), bold: /=/.test(line2 || ''), arrow: !!(uni || end), back: !!back }; from = ids; rest = rest.slice(c.i + c.m[0].length); if (!rest.trim()) { ok = false; break; }
    }
    if (!ok) bad.push(line);
  }
  return { dir, nodes: [...nodes.values()], edges, bad };
}
function splitAnd(s) { const out = []; let d = 0, at = 0; for (let i = 0; i < s.length; i++) { if ('[({'.includes(s[i])) d++; else if ('])}'.includes(s[i])) d--; else if (!d && s[i] === '&') { out.push(s.slice(at, i)); at = i + 1; } } out.push(s.slice(at)); return out; }

const wide = (c) => c > 0x2e7f;
export const roughWidth = (s, px = 14) => { let w = 0; for (const c of s) w += wide(c.codePointAt(0)) ? px : px * 0.56; return w; };
function wrapText(text, max, measure) {
  const out = []; for (const p of text.split('\n')) { let line = ''; for (const w of p.match(/[\u2e80-\uffff]|[^\s\u2e80-\uffff]+\s*|\s+/g) || ['']) { if (line && measure(line + w) > max) { out.push(line.trimEnd()); line = w.trimStart(); } else line += w; } out.push(line.trimEnd()); } return out;
}
const C = { line: 'var(--ink-3)', box: 'var(--surface)', edge: 'var(--line)', ink: 'var(--ink)', soft: 'var(--ink-2)', mark: 'var(--accent-soft)', paper: 'var(--surface)' };
export function drawDiagram(src, { measure = roughWidth, colors = C, font = 'inherit' } = {}) {
  const d = parseDiagram(src); if (!d.nodes.length) return { svg: '', w: 0, h: 0, bad: d.bad };
  const look = new Map(d.nodes.map((n) => { const lines = wrapText(n.text, 168, measure), tw = Math.max(...lines.map(measure), 20), th = lines.length * 20; let w = tw + 32, h = th + 20; if (n.shape === 'diamond') { w = tw * 1.35 + 44; h = th * 1.35 + 36; } else if (n.shape === 'circle') w = h = Math.max(tw + 28, th + 28); else if (n.shape === 'hex' || n.shape === 'slant') w += 18; else if (n.shape === 'data') h += 14; return [n.id, { ...n, lines, w: Math.round(w), h: Math.round(h) }]; }));
  const r = layered([...look.values()].map(({ id, w, h }) => ({ id, w, h })), d.edges.map((e) => ({ from: e.from, to: e.to, label: e.label })), { dir: d.dir, route: 'poly', gapLayer: d.edges.some((e) => e.label) ? 62 : 46, gapNode: Math.max(26, ...d.edges.map((e) => (e.label ? measure(e.label) * 0.9 - 6 : 0))) });
  const pad = 10, W = Math.ceil(r.bounds.w + pad * 2), H = Math.ceil(r.bounds.h + pad * 2), out = [];
  const head = (p, q) => { const a = Math.atan2(q.y - p.y, q.x - p.x), s = 8; return `M${f(q.x - s * Math.cos(a - 0.45))} ${f(q.y - s * Math.sin(a - 0.45))}L${f(q.x)} ${f(q.y)}L${f(q.x - s * Math.cos(a + 0.45))} ${f(q.y - s * Math.sin(a + 0.45))}`; }, tags = [];
  for (const e of r.edges) {
    const s = d.edges[e.index], p = e.points, st = `fill="none" stroke="${colors.line}" stroke-width="${s.bold ? 2.4 : 1.5}" stroke-linecap="round" stroke-linejoin="round"`; if (p.length < 2) continue;
    out.push(`<path d="${roundPath(p, 10)}" ${st}${s.dash ? ' stroke-dasharray="4 5"' : ''}/>`); if (s.arrow) out.push(`<path d="${head(p[p.length - 2], p[p.length - 1])}" ${st}/>`); if (s.back) out.push(`<path d="${head(p[1], p[0])}" ${st}/>`);
    if (s.label) { const w = measure(s.label) * 0.9 + 12, { x, y } = e.label || p[Math.floor(p.length / 2)]; tags.push(`<rect x="${f(x - w / 2)}" y="${f(y - 11)}" width="${f(w)}" height="22" rx="6" fill="${colors.paper}"/><text x="${f(x)}" y="${f(y + 4.5)}" text-anchor="middle" font-size="12.5" fill="${colors.soft}">${escapeXml(s.label)}</text>`); }
  }
  for (const p of r.nodes) {
    const n = look.get(p.id), { x, y, w, h } = p, st = `fill="${n.shape === 'diamond' ? colors.mark : colors.box}" stroke="${colors.edge}" stroke-width="1.5"`, cx = x + w / 2, cy = y + h / 2;
    const poly = (pts) => `<polygon points="${pts.map((q) => q.map(f).join(',')).join(' ')}" stroke-linejoin="round" ${st}/>`;
    out.push(n.shape === 'diamond' ? poly([[cx, y], [x + w, cy], [cx, y + h], [x, cy]]) : n.shape === 'circle' ? `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(w / 2)}" ry="${f(h / 2)}" ${st}/>` : n.shape === 'hex' ? poly([[x + 12, y], [x + w - 12, y], [x + w, cy], [x + w - 12, y + h], [x + 12, y + h], [x, cy]]) : n.shape === 'slant' ? poly([[x + 12, y], [x + w, y], [x + w - 12, y + h], [x, y + h]])
      : n.shape === 'data' ? `<path d="M${f(x)} ${f(y + 7)}a${f(w / 2)} 7 0 0 1 ${f(w)} 0v${f(h - 14)}a${f(w / 2)} 7 0 0 1 ${f(-w)} 0zM${f(x)} ${f(y + 7)}a${f(w / 2)} 7 0 0 0 ${f(w)} 0" ${st}/>` : `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${n.shape === 'pill' ? h / 2 : n.shape === 'box' || n.shape === 'sub' ? 4 : 12}" ${st}/>${n.shape === 'sub' ? `<path d="M${f(x + 7)} ${f(y)}v${f(h)}M${f(x + w - 7)} ${f(y)}v${f(h)}" ${st}/>` : ''}`);
    const y0 = cy - ((n.lines.length - 1) * 20) / 2 + 5 + (n.shape === 'data' ? 4 : 0); out.push(n.lines.map((t, i) => `<text x="${f(cx)}" y="${f(y0 + i * 20)}" text-anchor="middle" font-size="14" fill="${colors.ink}">${escapeXml(t)}</text>`).join(''));
  }
  const name = d.nodes.slice(0, 12).map((n) => n.text.replace(/\n/g, ' ')).join('、');
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeXml('流程圖：' + name)}" font-family="${escapeXml(font)}">${out.join('')}${tags.join('')}</svg>`, w: W, h: H, bad: d.bad };
}
const f = (n) => Math.round(n * 10) / 10;

// 流程圖、時序圖、類別圖的文字 → 資料（純函式）。認得直接寫的「開始 --> 結束」，也相容 Mermaid 常用的寫法。
//   { kind:'flow', dir, nodes:[{ id, text, shape, group }], edges:[{ from, to, label, line, start, end }], groups:[{ id, title }], bad:[{ line, text }] }
//   { kind:'sequence', people:[{ id, text }], steps:[{ type:'msg'|'note'|'mark'|'end', … }], bad }　　{ kind:'class', dir, nodes:[{ id, text, fields, methods }], edges:[{ from, to, label, head, dash }], bad }
const clean = (t) => t.trim().replace(/^"([\s\S]*)"$/, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/&quot;/g, '"').replace(/\\n/g, '\n').trim();
const lines = (text) => String(text || '').replace(/^\s*```(?:mermaid)?\s*$/gm, '').split('\n').map((t, i) => ({ n: i + 1, t: t.replace(/%%.*$/, '').trim() }));
const DIRS = { TD: 'TB', TB: 'TB', LR: 'LR', RL: 'RL', BT: 'BT', 直: 'TB', 上到下: 'TB', 由上往下: 'TB', 橫: 'LR', 左到右: 'LR', 由左往右: 'LR', 右到左: 'RL', 下到上: 'BT' };

export function readDiagram(text) {
  const all = lines(text), first = all.find((l) => l.t)?.t || '';
  if (/^sequenceDiagram\b/i.test(first) || (!/^(?:graph|flowchart|classDiagram)\b/i.test(first) && all.some((l) => /--?>>/.test(l.t)))) return readSequence(all);
  if (/^classDiagram\b/i.test(first) || all.some((l) => /<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*/.test(l.t))) return readClass(all);
  return readFlow(all);
}

// ── 流程圖 ──
const SHAPES = [['((', '))', 'circle'], ['([', '])', 'pill'], ['[[', ']]', 'box'], ['[(', ')]', 'data'], ['{{', '}}', 'hex'], ['[/', '/]', 'io'], ['{', '}', 'ask'], ['[', ']', 'box'], ['(', ')', 'round']];
function readNode(raw) {
  const t = raw.trim().replace(/;$/, '').replace(/:::[\w-]+$/, '').trim();
  if (!t) return null;
  for (const [a, b, shape] of SHAPES) {
    const i = t.indexOf(a), id = t.slice(0, i);
    if (i < 0 || !t.endsWith(b) || t.length < i + a.length + b.length + 1 || /[[({]/.test(id) || /\s$/.test(id)) continue;                    // 「開會 (早上)」是文字，不是形狀
    const text = clean(t.slice(i + a.length, t.length - b.length));
    return { id: id.trim() || text, text, shape };
  }
  return { id: t, text: clean(t), shape: null };
}
const ARROWS = [
  [/(<)?--\s+([^\s>-][^>]*?)\s+--(>)/y, 'solid'], [/(<)?-\.\s*([^.>]+?)\s*\.-(>)/y, 'dot'], [/(<)?==\s+([^=>]+?)\s+==(>)/y, 'thick'],
  [/(<)?(?:-{2,}|—{1,2}|–{1,2})()(>)?/y, 'solid'], [/(<)?-\.+-()(>)?/y, 'dot'], [/(<)?={2,}()(>)?/y, 'thick'], [/()()(?:->|=>|→|⇒|➜|⟶)/y, 'solid', true]
];
function arrowAt(line, i) {
  for (const [re, kind, always] of ARROWS) {
    re.lastIndex = i;
    const m = re.exec(line); if (!m) continue;
    let to = re.lastIndex, label = m[2] || '';
    const side = /\s*\|([^|]*)\|/y; side.lastIndex = to;
    const s = side.exec(line); if (s) { label = s[1]; to = side.lastIndex; }
    return { line: kind, label: clean(label), start: !!m[1], end: always || !!m[3], to };
  }
  return null;
}
function split(line) {
  const parts = [], arrows = []; let depth = 0, quote = false, from = 0;
  for (let i = 0; i < line.length;) {
    const c = line[i];
    if (c === '"') quote = !quote; else if (!quote && '[({'.includes(c)) depth++; else if (!quote && '])}'.includes(c)) depth = Math.max(0, depth - 1);
    const a = !quote && !depth && /[<=\-—–→⇒➜⟶]/.test(c) ? arrowAt(line, i) : null;
    if (a) { parts.push(line.slice(from, i)); arrows.push(a); i = from = a.to; } else i++;
  }
  parts.push(line.slice(from));
  return { parts, arrows };
}
const teams = (t) => { const out = []; let depth = 0, from = 0; for (let i = 0; i < t.length; i++) { if ('[({'.includes(t[i])) depth++; else if ('])}'.includes(t[i])) depth--; else if (t[i] === '&' && !depth) { out.push(t.slice(from, i)); from = i + 1; } } return [...out, t.slice(from)]; };
function readFlow(all) {
  const nodes = new Map(), edges = [], groups = [], bad = [], inside = [];
  let dir = null;
  const add = (raw) => { const n = readNode(raw); if (!n) return null; const old = nodes.get(n.id); if (!old) nodes.set(n.id, { id: n.id, text: n.text, shape: n.shape || 'box', group: inside.at(-1) || null }); else if (n.shape) Object.assign(old, { text: n.text, shape: n.shape }); return n.id; };
  for (const { n, t } of all) {
    if (!t) continue;
    const head = /^(?:graph|flowchart|方向)\s*[:：]?\s*(\S*)/i.exec(t), group = /^subgraph\s+(.*)$/i.exec(t);
    if (head) { dir = DIRS[head[1].replace(/;$/, '').toUpperCase()] || DIRS[head[1]] || dir; continue; }
    if (group) { const g = readNode(group[1]) || { id: 'g' + n, text: '' }; groups.push({ id: g.id, title: g.text }); inside.push(g.id); continue; }
    if (/^end;?$/i.test(t)) { inside.pop(); continue; }
    if (/^direction\s/i.test(t) || /^(?:style|classDef|class|linkStyle|click|accTitle|accDescr)\s/.test(t)) continue;
    const { parts, arrows } = split(t);
    if (arrows.length) {
      const last = parts[parts.length - 1], tail = /^(.*[^\s:：])\s+[:：]\s+(\S.*)$/.exec(last);                                    // A --> B : 說明
      if (tail && !arrows[arrows.length - 1].label) { parts[parts.length - 1] = tail[1]; arrows[arrows.length - 1].label = clean(tail[2]); }
    }
    const ids = parts.map((p) => teams(p).map(add).filter(Boolean));
    if (ids.some((x) => !x.length)) { bad.push({ line: n, text: arrows.length ? '箭頭兩邊都要有東西' : t }); if (ids.every((x) => !x.length)) continue; }
    arrows.forEach((a, i) => { for (const from of ids[i]) for (const to of ids[i + 1]) edges.push({ from, to, label: a.label, line: a.line, start: a.start, end: a.end }); });
  }
  return { kind: 'flow', dir, nodes: [...nodes.values()], edges, groups, bad };
}

// ── 時序圖 ──
function readSequence(all) {
  const people = new Map(), steps = [], bad = [], who = (raw) => { const id = raw.trim(); if (!people.has(id)) people.set(id, { id, text: clean(id) }); return id; };
  for (const { n, t } of all) {
    if (!t || /^(?:sequenceDiagram|autonumber|activate|deactivate|title|link|links)\b/i.test(t)) continue;
    const as = /^(?:create\s+)?(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(t), note = /^note\s+(?:over|left of|right of)\s+([^:：]+)[:：]\s*(.*)$/i.exec(t), block = /^(loop|alt|opt|par|and|else|critical|option|break|rect)\b\s*(.*)$/i.exec(t);
    if (as) { const id = who(as[1]); if (as[2]) people.get(id).text = clean(as[2]); continue; }
    if (note) { steps.push({ type: 'note', over: note[1].split(/[,，]/).map(who), text: clean(note[2]) }); continue; }
    if (/^end$/i.test(t)) { steps.push({ type: 'end' }); continue; }
    if (block) { steps.push({ type: 'mark', word: block[1].toLowerCase(), text: clean(block[2]) }); continue; }
    const m = /^(.+?)\s*(--?)(>>|>|x|\))\s*[+-]?\s*([^:：]+?)\s*(?:[:：]\s*(.*))?$/.exec(t);
    if (m) steps.push({ type: 'msg', from: who(m[1]), to: who(m[4]), dash: m[2] === '--', open: m[3] === ')' || m[3] === '>', text: clean(m[5] || '') }); else bad.push({ line: n, text: t });
  }
  return { kind: 'sequence', people: [...people.values()], steps, bad };
}

// ── 類別圖 ──
const HEADS = { '<|--': ['from', 'extends'], '--|>': ['to', 'extends'], '<|..': ['from', 'extends', 1], '..|>': ['to', 'extends', 1], '*--': ['from', 'compose'], '--*': ['to', 'compose'], 'o--': ['from', 'aggregate'], '--o': ['to', 'aggregate'], '-->': ['to', 'use'], '<--': ['from', 'use'], '..>': ['to', 'use', 1], '<..': ['from', 'use', 1], '--': ['', ''], '..': ['', '', 1] };
function readClass(all) {
  const nodes = new Map(), edges = [], bad = []; let open = null, dir = 'TB';
  const add = (raw) => { const id = raw.trim().replace(/~(.+)~/, '<$1>').replace(/^`|`$/g, ''); if (!nodes.has(id)) nodes.set(id, { id, text: id, fields: [], methods: [], note: '' }); return nodes.get(id); };
  const member = (node, raw) => { const t = raw.trim().replace(/[;$*]$/, ''); if (/^<<.*>>$/.test(t)) node.note = t.slice(2, -2); else if (t) (/\(/.test(t) ? node.methods : node.fields).push(t); };
  for (const { n, t } of all) {
    if (!t || /^classDiagram\b/i.test(t) || /^(?:note|style|click|link|cssClass)\b/.test(t)) continue;
    if (open) { if (t === '}') open = null; else member(open, t); continue; }
    const d = /^direction\s+(\w+)/i.exec(t), cls = /^class\s+(\S+?)(?:\["(.*)"\])?\s*(\{.*)?$/.exec(t), rel = /^(\S+)\s*(?:"([^"]*)"\s*)?(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|<\.\.|--|\.\.)\s*(?:"([^"]*)"\s*)?(\S+)(?:\s*[:：]\s*(.*))?$/.exec(t), one = /^(\S+)\s*[:：]\s*(.+)$/.exec(t);
    if (d) dir = DIRS[d[1].toUpperCase()] || dir;
    else if (cls) { const node = add(cls[1]); if (cls[2]) node.text = cls[2]; if (cls[3]) { if (cls[3].includes('}')) cls[3].slice(1, cls[3].indexOf('}')).split(';').forEach((x) => member(node, x)); else open = node; } }
    else if (rel) { const [end, head, dash] = HEADS[rel[3]], a = add(rel[1]).id, b = add(rel[5]).id, label = [rel[2], clean(rel[6] || ''), rel[4]].filter(Boolean).join(' '); edges.push(end === 'from' ? { from: a, to: b, at: 'start', head, dash: !!dash, label } : { from: a, to: b, at: 'end', head, dash: !!dash, label }); }
    else if (one) member(add(one[1]), one[2]); else bad.push({ line: n, text: t });
  }
  return { kind: 'class', dir, nodes: [...nodes.values()], edges, bad };
}
export const isBlank = (m) => (m.kind === 'sequence' ? !m.people.length : !m.nodes.length);
/** 給搜尋與 AI 看的純文字 */
export const sayDiagram = (m) => (m.kind === 'sequence' ? m.steps.filter((s) => s.text).map((s) => (s.type === 'msg' ? `${s.from} → ${s.to}：${s.text}` : s.text)).join('\n') : [...m.nodes.filter((n) => !m.edges.some((e) => e.from === n.id || e.to === n.id)).map((n) => n.text), ...m.edges.map((e) => { const name = (id) => m.nodes.find((x) => x.id === id)?.text || id; return `${name(e.from)} → ${name(e.to)}${e.label ? `（${e.label}）` : ''}`; })].join('\n'));

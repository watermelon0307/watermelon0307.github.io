// 讀 Mermaid（純函式）：flowchart／graph、sequenceDiagram、classDiagram、stateDiagram、mindmap。產出 arrows.mjs 開頭寫的那種圖。
// 看不懂的行放進 notes（帶行號），其他照畫；只有完全不是 Mermaid 才丟錯誤。
//   循序圖：{ type:'sequence', title, actors:[{ id, text, person }], steps:[{ kind:'msg', from, to, text, line, end, start }
//     ｜{ kind:'note', side:'over'|'left'|'right', of:[id], text }｜{ kind:'open', word:'loop'|'alt'|…, text }｜{ kind:'else', text }｜{ kind:'close' }] }
//   類別圖的節點多帶 { stereo, attrs:[], methods:[] }，線多帶 { fromCard, toCard }；心智圖回 { type:'mind', root:{ text, children } }
const HEAD = /^\s*(graph|flowchart|sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|mindmap)\b(.*)$/;
const lines = (text) => String(text || '').replace(/^\s*```(?:mermaid)?\s*\n/, '').replace(/\n```\s*$/, '').replace(/^---\n[\s\S]*?\n---\n/, '').split('\n').map((raw, i) => ({ no: i + 1, raw: raw.replace(/\r$/, ''), t: raw.trim() })).filter((l) => l.t && !l.t.startsWith('%%'));
export const isMermaid = (text) => { const first = lines(text)[0]; return !!first && HEAD.test(first.raw); };

export const unescape = (s) => String(s).trim().replace(/^"([\s\S]*)"$/, '$1').replace(/^`([\s\S]*)`$/, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"').replace(/#lt;/g, '<').replace(/#gt;/g, '>').replace(/#amp;/g, '&').replace(/#(\d{1,6});/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/<\/?(b|i|u|em|strong|small)>/gi, '').trim();
const note = (d, l, why = '看不懂，先略過') => { if (d.notes.length < 20) d.notes.push(`第 ${l.no} 行「${l.t.slice(0, 28)}」${why}`); };

export function parseMermaid(text) {
  const all = lines(text), m = all[0] && HEAD.exec(all[0].raw);
  if (!m) throw new Error('這段不是認得的 Mermaid：第一行要是 flowchart、sequenceDiagram、classDiagram、stateDiagram 或 mindmap');
  const rest = all.slice(1), kind = m[1], tail = m[2].trim();
  // 「graph TD; A-->B;」全部寫在同一行也可以
  const same = tail.replace(/^(TB|TD|BT|LR|RL)\b/, '').replace(/^\s*;/, '').trim();
  if (same && /^(graph|flowchart)$/.test(kind)) rest.unshift({ no: all[0].no, raw: same, t: same });
  if (/^(graph|flowchart)$/.test(kind)) return flow(rest, dirOf(tail));
  if (kind === 'sequenceDiagram') return sequence(rest);
  if (kind.startsWith('class')) return classes(rest);
  if (kind.startsWith('state')) return states(rest);
  return mind(rest);
}
const dirOf = (s, fallback = 'TB') => { const m = /\b(TB|TD|BT|LR|RL)\b/.exec(s || ''); return m ? (m[1] === 'TD' ? 'TB' : m[1]) : fallback; };
const blank = (type, dir = 'TB') => ({ type, dir, title: '', nodes: [], edges: [], groups: [], notes: [] });

// ── flowchart ──
const SHAPES = [['([', '])', 'pill'], ['[[', ']]', 'rect'], ['[(', ')]', 'cylinder'], ['(((', ')))', 'ellipse'], ['((', '))', 'ellipse'], ['{{', '}}', 'hexagon'], ['[/', '/]', 'parallelogram'], ['[\\', '\\]', 'parallelogram'], ['[/', '\\]', 'parallelogram'], ['[\\', '/]', 'parallelogram'], ['>', ']', 'document'], ['[', ']', 'rect'], ['(', ')', 'round'], ['{', '}', 'diamond']];
const NAMED = { rounded: 'round', stadium: 'pill', diam: 'diamond', diamond: 'diamond', decision: 'diamond', cyl: 'cylinder', database: 'cylinder', db: 'cylinder', circle: 'ellipse', circ: 'ellipse', hex: 'hexagon', doc: 'document', document: 'document', rect: 'rect', cloud: 'cloud', tri: 'triangle' };
const ID = /^[^\s\[\](){}<>|&;"~=:@%.,-]+(?:[-.][^\s\[\](){}<>|&;"~=:@%.,>-]+)*/;
const WITH_TEXT = /^\s*([<xo])?(--|==|-\.)\s*(?![->=.\s])((?:"[^"]*"|[^"\n])*?)\s*(-{2,}|={2,}|\.+-)([>xo])?(?=\s|$|[^\s->=.])/, LINK = /^\s*([<xo](?=[-=]))?(-\.+-|-{2,}|={2,}|~{3,})([>xo](?=[\s|]|$)|>)?/;
const TIP = { '>': 'arrow', '<': 'arrow', x: 'bar', o: 'circle' };

function flow(rest, dir) {
  const d = blank('flow', dir), known = new Map(), open = [];
  const put = (id, text, shape) => {
    let n = known.get(id);
    if (!n) { n = { id, text: id, shape: 'rect', group: open.at(-1)?.id || null }; known.set(id, n); d.nodes.push(n); }
    if (text !== undefined) n.text = unescape(text); if (shape) n.shape = shape;
    if (open.length && !n.group) n.group = open.at(-1).id;
    return id;
  };
  for (const l of rest) for (const part of split(l.t)) {
    let m;
    if ((m = /^subgraph\b\s*(.*)$/.exec(part))) {
      const g = /^([^\s\["]+)\s*\[(.*)\]$/.exec(m[1]) || [null, m[1].replace(/"/g, '') || 'g' + (d.groups.length + 1), m[1]];
      d.groups.push({ id: g[1].trim(), text: unescape(g[2]), parent: open.at(-1)?.id || null }); open.push(d.groups.at(-1)); continue;
    }
    if (/^end$/i.test(part)) { open.pop(); continue; }
    if ((m = /^direction\s+(\w+)/.exec(part))) { if (!open.length) d.dir = dirOf(m[1], d.dir); continue; }
    if ((m = /^style\s+(\S+)\s+(.+)$/.exec(part))) { const n = known.get(m[1]), c = /fill:\s*(#[0-9a-f]{3,8})/i.exec(m[2]); if (n && c) n.fill = c[1]; continue; }
    if (/^(classDef|class|linkStyle|click|accTitle|accDescr|title)\b/.test(part)) continue;
    if (!statement(part, d, put)) note(d, l);
  }
  // 連到子圖的線：子圖自己也算一個端點
  const groups = new Set(d.groups.map((g) => g.id));
  d.nodes = d.nodes.filter((n) => !groups.has(n.id));
  return d;
}
// 分號切開，但引號、括號裡的不算
function split(t) { const out = []; let buf = '', q = false, deep = 0; for (const ch of t) { if (ch === '"') q = !q; else if (!q && '[({'.includes(ch)) deep++; else if (!q && '])}'.includes(ch)) deep = Math.max(0, deep - 1); if (ch === ';' && !q && !deep) { out.push(buf); buf = ''; } else buf += ch; } return [...out, buf].map((s) => s.trim()).filter(Boolean); }

function statement(text, d, put) {
  let s = text, from = null, link = null, any = false;
  const nodes = () => {
    const ids = [];
    for (;;) {
      s = s.trimStart(); const m = ID.exec(s); if (!m) return ids;
      s = s.slice(m[0].length); const at = /^@\{([^}]*)\}/.exec(s); let label, shape;
      if (at) { s = s.slice(at[0].length); shape = NAMED[/shape:\s*"?([\w-]+)/.exec(at[1])?.[1]] || 'rect'; label = /label:\s*"([^"]*)"/.exec(at[1])?.[1]; }
      else for (const [a, b, name] of SHAPES) {
        if (!s.startsWith(a)) continue;
        const quoted = s[a.length] === '"' && s.indexOf('"' + b, a.length + 1), end = quoted && quoted > 0 ? quoted + 1 : s.indexOf(b, a.length);
        if (end < 0) continue;
        label = s.slice(a.length, end); shape = name; s = s.slice(end + b.length); break;
      }
      ids.push(put(m[0], label, shape)); s = s.replace(/^:::[\w-]+/, '');
      const amp = /^\s*&\s*/.exec(s); if (!amp) return ids; s = s.slice(amp[0].length);
    }
  };
  for (;;) {
    const ids = nodes(); if (!ids.length) return any && !s.trim();
    any = true;
    if (from) for (const a of from) for (const b of ids) d.edges.push({ from: a, to: b, ...link });
    if (!s.trim()) return true;
    const wt = WITH_TEXT.exec(s), m = wt || LINK.exec(s); if (!m) return false;
    s = s.slice(m[0].length); const body = m[2], tip = wt ? m[5] : m[3], bar = /^\s*\|("[^"]*"|[^|]*)\|/.exec(s); if (bar) s = s.slice(bar[0].length);
    link = { text: wt ? unescape(m[3]) : bar ? unescape(bar[1]) : '', line: body[0] === '=' ? 'thick' : body.startsWith('-.') ? 'dash' : 'solid', start: TIP[m[1]] || 'none', end: TIP[tip] || 'none', ...(body[0] === '~' ? { hidden: true } : {}) };
    from = ids;
  }
}

// ── sequenceDiagram ──
const MSG = /^([^\s:+<>-][^:+<>]*?)\s*(<<-->>|<<->>|-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-])?\s*([^:]+?)\s*(?::\s*(.*))?$/;
const BLOCK = /^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/, ELSE = /^(else|and|option)\b\s*(.*)$/;
function sequence(rest) {
  const d = { type: 'sequence', title: '', actors: [], steps: [], notes: [] }, known = new Map(); let deep = 0, box = 0;
  const actor = (id, text, person) => { const key = id.trim(); let a = known.get(key); if (!a) { a = { id: key, text: key, person: false }; known.set(key, a); d.actors.push(a); } if (text) a.text = unescape(text); if (person) a.person = true; return key; };
  for (const l of rest) {
    let m;
    if ((m = /^(?:create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/.exec(l.t))) actor(m[2], m[3], m[1] === 'actor');
    else if ((m = /^title\s*:?\s*(.+)$/.exec(l.t))) d.title = unescape(m[1]);
    else if (/^(autonumber|activate|deactivate|destroy|link|links|accTitle|accDescr)\b/.test(l.t)) continue;
    else if (/^box\b/.test(l.t)) box++;
    else if ((m = /^note\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/i.exec(l.t))) d.steps.push({ kind: 'note', side: m[1].toLowerCase().split(' ')[0], of: m[2].split(',').map((s) => actor(s)), text: unescape(m[3]) });
    else if (/^end$/.test(l.t)) { if (deep) { deep--; d.steps.push({ kind: 'close' }); } else if (box) box--; else note(d, l, '前面沒有對應的開頭'); }
    else if ((m = BLOCK.exec(l.t))) { deep++; d.steps.push({ kind: 'open', word: m[1], text: m[1] === 'rect' ? '' : unescape(m[2]) }); }
    else if ((m = ELSE.exec(l.t))) d.steps.push({ kind: 'else', word: m[1], text: unescape(m[2]) });
    else if ((m = MSG.exec(l.t))) { const arrow = m[2]; d.steps.push({ kind: 'msg', from: actor(m[1]), to: actor(m[4]), text: unescape(m[5] || ''), line: arrow.includes('--') ? 'dash' : 'solid', end: /x$/.test(arrow) ? 'bar' : /\)$/.test(arrow) ? 'open' : />>$/.test(arrow) ? 'arrow' : 'none', start: arrow.startsWith('<<') ? 'arrow' : 'none' }); }
    else note(d, l);
  }
  while (deep--) d.steps.push({ kind: 'close' });
  return d;
}

// ── classDiagram ──
const REL = /^(`[^`]+`|[^\s"<*.:o-]\S*?|o\S+?)\s*(?:"([^"]*)"\s*)?(<\|\|?|<|\*|\bo(?=--|\.\.)|\(\))?(--|\.\.)(\|>|>|\*|o(?=\s|")|\(\))?\s*(?:"([^"]*)"\s*)?(`[^`]+`|[^\s":]+)\s*(?::\s*(.+))?$/;
const REL_TIP = { '<|': 'triangle', '|>': 'triangle', '*': 'diamond-fill', o: 'diamond', '<': 'open', '>': 'open', '()': 'circle' };
const generic = (s) => s.replace(/~([^~]+)~/g, '<$1>');
function classes(rest) {
  const d = blank('class', 'TB'), known = new Map(), open = []; let inside = null;
  const put = (raw) => { const id = raw.replace(/`/g, '').replace(/~.*$/, '').trim(); let n = known.get(id); if (!n) { n = { id, text: generic(raw.replace(/`/g, '')), shape: 'class', stereo: '', attrs: [], methods: [], group: open.at(-1) || null }; known.set(id, n); d.nodes.push(n); } return n; };
  const member = (n, s) => { const v = generic(s.trim().replace(/;$/, '')).replace(/[*$]$/, ''), st = /^<<(.+)>>$/.exec(s.trim()); if (!v) return; if (st) n.stereo = st[1]; else (/\(.*\)/.test(v) ? n.methods : n.attrs).push(v); };
  for (const l of rest) {
    let m;
    if (inside) { if (l.t === '}') inside = null; else member(inside, l.t); continue; }
    if ((m = /^namespace\s+(\S+)\s*\{$/.exec(l.t))) { d.groups.push({ id: m[1], text: m[1], parent: null }); open.push(m[1]); continue; }
    if (l.t === '}') { open.pop(); continue; }
    if ((m = /^direction\s+(\w+)/.exec(l.t))) { d.dir = dirOf(m[1]); continue; }
    if (/^(note|style|cssClass|classDef|click|link|callback)\b/.test(l.t)) continue;
    if ((m = /^class\s+(`[^`]+`|[^\s{\[:]+)\s*(?:\["([^"]*)"\])?(?::::?\w+)?\s*(\{)?\s*(.*?)\s*(\})?$/.exec(l.t))) { const n = put(m[1]); if (m[2]) n.text = m[2]; if (m[3] && !m[5]) inside = n; for (const s of m[3] ? m[4].split(';') : []) member(n, s); continue; }
    if ((m = /^<<(.+)>>\s+(\S+)$/.exec(l.t))) { put(m[2]).stereo = m[1]; continue; }
    if ((m = REL.exec(l.t)) && (m[3] || m[5] || /\s(--|\.\.)\s/.test(l.t))) { d.edges.push({ from: put(m[1]).id, to: put(m[7]).id, text: unescape(m[8] || ''), line: m[4] === '..' ? 'dash' : 'solid', start: REL_TIP[(m[3] || '').replace('||', '|')] || 'none', end: REL_TIP[m[5]] || 'none', fromCard: m[2] || '', toCard: m[6] || '' }); continue; }
    if ((m = /^([^\s:]+)\s*:\s*(.+)$/.exec(l.t))) { member(put(m[1]), m[2]); continue; }
    note(d, l);
  }
  return d;
}

// ── stateDiagram ──
function states(rest) {
  const d = blank('state', 'TB'), known = new Map(), open = []; let memo = null;
  const here = () => open.at(-1)?.id || null;
  const put = (raw, side) => {
    const star = raw === '[*]', id = star ? `${side}${here() ? '@' + here() : ''}` : raw; let n = known.get(id);
    if (!n) { n = { id, text: star ? '' : raw, shape: star ? side : 'round', group: here() }; known.set(id, n); d.nodes.push(n); }
    return n;
  };
  for (const l of rest) {
    let m;
    if (memo) { if (/^end note$/i.test(l.t)) { d.nodes.push({ id: 'note' + d.nodes.length, text: memo.text.join('\n'), shape: 'note', group: here(), of: memo.of }); memo = null; } else memo.text.push(l.t); continue; }
    if ((m = /^direction\s+(\w+)/.exec(l.t))) { if (!open.length) d.dir = dirOf(m[1]); continue; }
    if (/^(classDef|class|style|hide empty|scale|--$)/.test(l.t)) continue;
    if ((m = /^state\s+(?:"([^"]+)"\s+as\s+)?(\S+?)\s*(?:<<(choice|fork|join)>>|\[\[(choice|fork|join)\]\])?\s*(\{)?$/.exec(l.t))) {
      const kind = m[3] || m[4];
      if (m[5]) { d.groups.push({ id: m[2], text: unescape(m[1] || known.get(m[2])?.text || m[2]), parent: here() }); open.push(d.groups.at(-1)); d.nodes = d.nodes.filter((n) => n.id !== m[2]); known.delete(m[2]); }
      else { const n = put(m[2]); if (m[1]) n.text = unescape(m[1]); if (kind) { n.shape = kind === 'choice' ? 'choice' : 'fork'; n.text = ''; } }
      continue;
    }
    if (l.t === '}') { open.pop(); continue; }
    if ((m = /^note\s+(left|right)\s+of\s+(\S+?)\s*(?::\s*(.+))?$/i.exec(l.t))) { put(m[2]); if (m[3]) d.nodes.push({ id: 'note' + d.nodes.length, text: unescape(m[3]), shape: 'note', group: here(), of: m[2] }); else memo = { of: m[2], text: [] }; continue; }
    if ((m = /^(\[\*\]|[^\s:]+)\s*-->\s*(\[\*\]|[^\s:]+)\s*(?::\s*(.*))?$/.exec(l.t))) { const isGroup = (id) => d.groups.some((g) => g.id === id), a = isGroup(m[1]) ? m[1] : put(m[1], 'start').id, b = isGroup(m[2]) ? m[2] : put(m[2], 'end').id; d.edges.push({ from: a, to: b, text: unescape(m[3] || ''), line: 'solid', start: 'none', end: 'arrow' }); continue; }
    if ((m = /^([^\s:]+)\s*:\s*(.+)$/.exec(l.t))) { const n = put(m[1]), v = unescape(m[2]); n.text = n.text === m[1] ? v : n.text + '\n' + v; continue; }
    if (/^[^\s:]+$/.test(l.t)) { put(l.t); continue; }
    note(d, l);
  }
  const groups = new Set(d.groups.map((g) => g.id));
  d.nodes = d.nodes.filter((n) => !groups.has(n.id));
  return d;
}

// ── mindmap ──
function mind(rest) {
  const root = { text: '中心主題', children: [] }, stack = []; let first = true;
  for (const l of rest) {
    if (/^(::icon|:::)/.test(l.t)) continue;
    const depth = /^\s*/.exec(l.raw)[0].replace(/\t/g, '  ').length, body = /^[\w-]*(?:\(\((.+)\)\)|\{\{(.+)\}\}|\)\)(.+)\(\(|\)(.+)\(|\((.+)\)|\[(.+)\])$/.exec(l.t), text = unescape(body ? body.slice(1).find((v) => v !== undefined) : l.t);
    if (first) { root.text = text; stack.push([depth, root]); first = false; continue; }
    while (stack.length > 1 && stack.at(-1)[0] >= depth) stack.pop();
    const node = { text, children: [] }; stack.at(-1)[1].children.push(node); stack.push([depth, node]);
  }
  return { type: 'mind', root, notes: [] };
}

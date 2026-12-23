// 圖 → Mermaid 文字（純函式）。mermaid.mjs 讀得回同一張圖。
const RESERVED = /^(end|graph|flowchart|subgraph|class|style|click|direction|default|state|note|as|o|x)$/i;
const esc = (s) => String(s ?? '').replace(/"/g, '#quot;').replace(/\n/g, '<br/>');
const line = (s) => String(s ?? '').replace(/\s*\n\s*/g, '<br/>').replace(/;/g, '；').trim();
const letters = (i) => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

// 原本就有好認的代號（英數）就沿用，其他給 A、B、C…
function names(list) {
  const used = new Set(), map = new Map(); let n = 0;
  for (const x of list) { const ok = /^[A-Za-z][\w]*$/.test(x.id) && !RESERVED.test(x.id) && !/^s\d+$/.test(x.id) && !used.has(x.id); if (ok) { map.set(x.id, x.id); used.add(x.id); } }
  for (const x of list) if (!map.has(x.id)) { let id; do id = letters(n++); while (used.has(id)); map.set(x.id, id); used.add(id); }
  return map;
}

export function writeMermaid(d) {
  if (d.type === 'sequence') return sequence(d);
  if (d.type === 'class') return classes(d);
  if (d.type === 'state') return states(d);
  if (d.type === 'mind') return 'mindmap\n' + mind(d.root, 1).join('\n');
  return flow(d);
}

const BOX = { rect: ['[', ']'], round: ['(', ')'], pill: ['([', '])'], ellipse: ['((', '))'], diamond: ['{', '}'], hexagon: ['{{', '}}'], parallelogram: ['[/', '/]'], cylinder: ['[(', ')]'], document: ['>', ']'] };
const BODY = { solid: ['--', '---'], dash: ['-.-', '-.-'], thick: ['==', '==='] }, TIP = { arrow: '>', open: '>', triangle: '>', bar: 'x', circle: 'o' };
function flow(d) {
  const id = names([...d.nodes, ...d.groups]), out = [`flowchart ${d.dir || 'TB'}`], done = new Set();
  const draw = (group, pad) => {
    for (const g of d.groups.filter((x) => (x.parent || null) === group)) { out.push(`${pad}subgraph ${id.get(g.id)}["${esc(g.text)}"]`); draw(g.id, pad + '  '); out.push(pad + 'end'); }
    for (const n of d.nodes.filter((x) => (x.group || null) === group)) { const [a, b] = BOX[n.shape] || BOX.rect; out.push(`${pad}${id.get(n.id)}${a}"${esc(n.text)}"${b}`); done.add(n.id); }
  };
  draw(null, '  ');
  for (const e of d.edges) {
    if (!id.has(e.from) || !id.has(e.to)) continue;
    const [body, plain] = BODY[e.line] || BODY.solid, end = TIP[e.end] || '', start = e.start && e.start !== 'none' ? (e.start === 'arrow' ? '<' : TIP[e.start] || '') : '';
    out.push(`  ${id.get(e.from)} ${start}${end || start ? body : plain}${end}${e.text ? `|"${esc(e.text)}"|` : ''} ${id.get(e.to)}`);
  }
  for (const n of d.nodes) if (/^#[0-9a-f]{6}$/i.test(n.fill || '')) out.push(`  style ${id.get(n.id)} fill:${n.fill}`);
  return out.join('\n');
}

function sequence(d) {
  const id = names(d.actors), out = ['sequenceDiagram']; let pad = '  ';
  if (d.title) out.push('  title: ' + line(d.title));
  for (const a of d.actors) out.push(`  ${a.person ? 'actor' : 'participant'} ${id.get(a.id)}${a.text && a.text !== id.get(a.id) ? ' as ' + line(a.text) : ''}`);
  for (const s of d.steps) {
    if (s.kind === 'close') { pad = pad.slice(2) || '  '; out.push(pad + 'end'); }
    else if (s.kind === 'open') { out.push(`${pad}${s.word} ${line(s.text)}`.trimEnd()); pad += '  '; }
    else if (s.kind === 'else') out.push(`${pad.slice(2)}${s.word || 'else'} ${line(s.text)}`.trimEnd());
    else if (s.kind === 'note') out.push(`${pad}Note ${s.side === 'over' ? 'over' : s.side + ' of'} ${s.of.map((x) => id.get(x)).join(',')}: ${line(s.text)}`);
    else { const dash = s.line === 'dash' ? '--' : '-', tip = { arrow: '>>', open: ')', bar: 'x', none: '>' }[s.end] || '>>'; out.push(`${pad}${id.get(s.from)}${s.start === 'arrow' ? '<<' : ''}${dash}${tip}${id.get(s.to)}: ${line(s.text)}`); }
  }
  return out.join('\n');
}

const MARK = { triangle: ['<|', '|>'], diamond: ['o', 'o'], 'diamond-fill': ['*', '*'], open: ['<', '>'], arrow: ['<', '>'], circle: ['()', '()'] };
function classes(d) {
  const id = names(d.nodes), out = ['classDiagram'], angle = (s) => line(s).replace(/<([^<>]+)>/g, '~$1~');
  if (d.dir && d.dir !== 'TB') out.push('  direction ' + d.dir);
  const one = (n, pad) => { const name = id.get(n.id), body = [n.stereo && `<<${n.stereo}>>`, ...n.attrs, ...n.methods].filter(Boolean); out.push(`${pad}class ${name}${n.text !== name ? `["${esc(n.text)}"]` : ''}${body.length ? ' {' : ''}`); for (const b of body) out.push(`${pad}  ${/^<<.*>>$/.test(b) ? b : angle(b)}`); if (body.length) out.push(pad + '}'); };
  for (const g of d.groups) { const inside = d.nodes.filter((n) => n.group === g.id); if (!inside.length) continue; out.push(`  namespace ${/^[\w\u2e80-\u9fff]+$/.test(g.text) ? g.text : g.id} {`); inside.forEach((n) => one(n, '    ')); out.push('  }'); }
  d.nodes.filter((n) => !n.group || !d.groups.some((g) => g.id === n.group)).forEach((n) => one(n, '  '));
  for (const e of d.edges) if (id.has(e.from) && id.has(e.to)) out.push(`  ${id.get(e.from)}${e.fromCard ? ` "${esc(e.fromCard)}"` : ''} ${MARK[e.start]?.[0] || ''}${e.line === 'dash' ? '..' : '--'}${MARK[e.end]?.[1] || ''} ${e.toCard ? `"${esc(e.toCard)}" ` : ''}${id.get(e.to)}${e.text ? ' : ' + line(e.text) : ''}`);
  return out.join('\n');
}

function states(d) {
  const real = d.nodes.filter((n) => !['start', 'end', 'note'].includes(n.shape)), id = names([...real, ...d.groups]), out = ['stateDiagram-v2'], home = new Map([...d.nodes, ...d.groups.map((g) => ({ id: g.id, group: g.parent }))].map((n) => [n.id, n.group || null])), kind = new Map(d.nodes.map((n) => [n.id, n.shape]));
  if (d.dir && d.dir !== 'TB') out.push('  direction ' + d.dir);
  const end = (x) => (['start', 'end'].includes(kind.get(x)) ? '[*]' : id.get(x));
  const draw = (group, pad) => {
    for (const n of real.filter((x) => (x.group || null) === group)) { const name = id.get(n.id); if (n.shape === 'choice' || n.shape === 'fork') out.push(`${pad}state ${name} <<${n.shape}>>`); else if (n.text && n.text !== name) out.push(`${pad}state "${esc(n.text)}" as ${name}`); else if (!d.edges.some((e) => e.from === n.id || e.to === n.id)) out.push(pad + name); }
    for (const g of d.groups.filter((x) => (x.parent || null) === group)) { out.push(`${pad}state ${g.text === id.get(g.id) ? '' : `"${esc(g.text)}" as `}${id.get(g.id)} {`); draw(g.id, pad + '  '); out.push(pad + '}'); }
    // 線寫在兩端都在的那一層；跨層的寫在最外面
    for (const e of d.edges) { const a = home.get(e.from) ?? null, b = home.get(e.to) ?? null; if ((a === b ? a : null) === group && end(e.from) && end(e.to)) out.push(`${pad}${end(e.from)} --> ${end(e.to)}${e.text ? ' : ' + line(e.text) : ''}`); }
    for (const n of d.nodes.filter((x) => x.shape === 'note' && (x.group || null) === group && id.has(x.of))) out.push(`${pad}note right of ${id.get(n.of)} : ${line(n.text)}`);
  };
  draw(null, '  ');
  return out.join('\n');
}

const mind = (n, deep) => ['  '.repeat(deep) + (deep === 1 ? `root((${line(n.text)}))` : line(n.text).replace(/[()[\]{}]/g, ' ')), ...(n.children || []).flatMap((k) => mind(k, deep + 1))];

// 打字長出流程圖（純函式）。一行一條路，箭頭接下一步，「?」分岔、「:」換另一條：
//   登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試
//   重試 → 登入                         名字一樣就是同一個節點，所以這行會連回去
// 箭頭可以打 →、->、=>、>；線上的字也可以寫成 →|成功|。同時走兩邊用 A → B & C。
// 整段都沒有箭頭時，一行就是一步；縮排的行是分岔，可以寫「標籤：步驟」。
//
// 圖（Diagram）的樣子，Mermaid、畫布都轉成這一種：
//   { type:'flow'|'state'|'class'|'sequence', dir:'TB'|'LR'|'BT'|'RL', title, nodes:[{ id, text, shape, group? }],
//     edges:[{ from, to, text, line:'solid'|'dash'|'thick', start, end }], groups:[{ id, text, parent? }], notes:[給人看的提醒] }
const ARROW = /^(?:→|⟶|⇒|➡️?|==+>|=>|-\.+->|-{1,3}>|>)(?:\s*\|([^|]{1,40})\|)?/;
const LABELED = /^(--|==|-\.)\s*([^\-=.>→|\s][^>→|]*?)\s*(-->|==>|\.->)/;       // Mermaid 的寫法：A -- 成功 --> B
const DIR = { 左右: 'LR', 橫: 'LR', 橫的: 'LR', 由左到右: 'LR', LR: 'LR', 上下: 'TB', 直: 'TB', 直的: 'TB', 由上到下: 'TB', TB: 'TB', TD: 'TB', 右左: 'RL', RL: 'RL', 下上: 'BT', BT: 'BT' };
const WRAPS = [[/^\(\[(.+)\]\)$/, 'pill'], [/^\[\((.+)\)\]$/, 'cylinder'], [/^\(\((.+)\)\)$/, 'ellipse'], [/^\{\{(.+)\}\}$/, 'hexagon'], [/^\[\/(.+)\/\]$/, 'parallelogram'], [/^\{(.+)\}$/, 'diamond'], [/^\[(.+)\]$/, 'rect'], [/^\((.+)\)$/, 'round']];
const ENDS = /^(開始|起點|結束|終點|完成|離開|start|begin|end|finish|done)$/i, STORE = /(資料庫|database|\bDB\b)$/i;
const BULLET = /^(\s*)(?:[-*•・]|\d+[.)、]|[（(]?[一二三四五六七八九十]+[)）、.])\s*/;

export const hasArrow = (text) => String(text).split('\n').some((l) => /→|⟶|⇒|➡|->|=>|\s>\s/.test(l));

/** 名字該用什麼形狀：有括號照括號，沒有就看意思 */
export function shapeFor(raw) {
  const text = raw.trim();
  for (const [re, shape] of WRAPS) { const m = re.exec(text); if (m) return { text: m[1].trim(), shape }; }
  if (/[?？]$/.test(text)) return { text, shape: 'diamond' };
  return { text, shape: ENDS.test(text) ? 'pill' : STORE.test(text) ? 'cylinder' : 'round' };
}

function scan(line) {
  const out = []; let buf = '', i = 0, depth = 0;
  const flush = () => { const v = buf.trim(); if (v) out.push({ t: 'text', v }); buf = ''; };
  while (i < line.length) {
    const rest = line.slice(i), ch = line[i];
    if ((ch === '"' || ch === '“') && !buf.trim()) { const end = line.indexOf(ch === '"' ? '"' : '”', i + 1); if (end > i) { out.push({ t: 'text', v: line.slice(i + 1, end), exact: true }); buf = ''; i = end + 1; continue; } }
    const named = LABELED.exec(rest), arrow = named || ARROW.exec(rest);
    if (arrow && (ch !== '>' || !buf || /\s$/.test(buf))) {
      flush(); out.push({ t: 'arrow', label: (named ? named[2] : arrow[1] || '').trim(), line: /^-\./.test(arrow[0]) ? 'dash' : /^==/.test(arrow[0]) ? 'thick' : 'solid' });
      i += arrow[0].length; continue;
    }
    if (ch === '?' || ch === '？') {
      const after = line.slice(i + 1);
      // 問號後面沒有字、或直接是箭頭：問號是名字的一部分（「登入了嗎？ → …」）
      if (!after.trim() || ARROW.test(after.trimStart())) { buf += ch; i++; continue; }
      if (buf.trim() && !/\s$/.test(buf)) buf += ch;
      flush(); out.push({ t: '?' }); depth++; i++; continue;
    }
    if (depth && (ch === '：' || (ch === ':' && (/\s$/.test(buf) || !buf || /^:\s/.test(rest))))) { flush(); out.push({ t: ':' }); i++; continue; }
    if ((ch === '&' || ch === '＆') && /\s$/.test(buf || ' ')) { flush(); out.push({ t: '&' }); i++; continue; }
    buf += ch; i++;
  }
  flush();
  return out;
}

class Builder {
  constructor() { this.nodes = []; this.edges = []; this.byText = new Map(); }
  node(raw, exact) {
    const { text, shape } = exact ? { text: raw, shape: 'round' } : shapeFor(raw), key = text.replace(/[?？]$/, ''), old = this.byText.get(key);
    if (old) { if (shape !== 'round' && old.shape === 'round') old.shape = shape; if (text.length > old.text.length) old.text = text; return old.id; }
    const n = { id: 's' + (this.nodes.length + 1), text, shape };
    this.nodes.push(n); this.byText.set(key, n);
    return n.id;
  }
  ask(ids) { for (const id of ids) { const n = this.nodes.find((x) => x.id === id); if (n.shape === 'round') n.shape = 'diamond'; } }
  link(from, to, { label = '', line = 'solid' } = {}) {
    for (const a of from) for (const b of to) if (!this.edges.some((e) => e.from === a && e.to === b && e.text === label)) this.edges.push({ from: a, to: b, text: label, line, start: 'none', end: 'arrow' });
  }
}

// 一行：步驟 → 步驟 … ? 分岔 : 分岔。裡層的分岔只收兩條，剩下的「:」屬於外層
class Line {
  constructor(tokens, b) { this.k = tokens; this.i = 0; this.b = b; }
  get now() { return this.k[this.i]; }
  step() {
    const ids = [];
    while (this.now?.t === 'text') { const tok = this.k[this.i++]; ids.push(this.b.node(tok.v, tok.exact)); if (this.now?.t !== '&') break; this.i++; }
    return ids;
  }
  chain(depth, from = [], how = {}) {
    let at = from, link = how;
    for (;;) {
      const next = this.step();
      if (!next.length) { if (this.now?.t === 'arrow') { link = this.k[this.i++]; continue; } return at; }
      this.b.link(at, next, link); at = next;
      if (this.now?.t === '?') { this.i++; this.b.ask(at); this.branches(depth, at); return at; }
      if (this.now?.t !== 'arrow') return at;
      link = this.k[this.i++];
    }
  }
  branches(depth, from) {
    for (let n = 0; ; n++) {
      const named = this.now?.t === 'text' && this.k[this.i + 1]?.t === 'arrow', label = named ? this.k[this.i].v : '';
      if (named) this.i += 1;
      const arrow = named ? this.k[this.i++] : {};
      this.chain(depth + 1, from, { label: label || arrow.label || '', line: arrow.line });
      if (this.now?.t !== ':' || (depth > 0 && n >= 1)) return;
      this.i++;
    }
  }
}

// 沒有箭頭：一行一步。縮排的是上一步的分岔，分岔走完再接回主線
function fromList(lines, b) {
  const items = lines.map((l) => { const bullet = BULLET.exec(l), depth = /^\s*/.exec(l)[0].replace(/\t/g, '  ').length; return { depth, text: l.slice(bullet ? bullet[0].length : 0).trim() }; }).filter((x) => x.text);
  let i = 0;
  const level = (depth, from, branch) => {
    let tails = [], at = from;
    while (i < items.length && items[i].depth >= depth) {
      const it = items[i++], m = branch && /^([^：:]{1,12})[：:]\s*(.+)$/.exec(it.text), id = b.node(m ? m[2] : it.text);
      b.link(at, [id], { label: m ? m[1].trim() : '' });
      const deeper = items[i]?.depth > it.depth, ends = deeper ? level(items[i].depth, [id], true) : [id];
      if (deeper) b.ask([id]);
      if (branch) tails.push(...ends); else { at = ends; tails = ends; }
    }
    return tails;
  };
  level(items[0]?.depth || 0, [], false);
}

/** 文字 → 圖。看不懂的行放進 notes，不會丟例外 */
export function parseArrows(text) {
  const b = new Builder(), notes = [], lines = []; let dir = 'TB', title = '';
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/\s+$/, ''), t = line.trim(), d = /^(?:方向|排法)?\s*[:：]?\s*(\S+)$/.exec(t);
    if (!t || /^(\/\/|%%)/.test(t)) continue;
    if (d && DIR[d[1]] && !hasArrow(t) && (/^(方向|排法)/.test(t) || /^(LR|TB|TD|RL|BT)$/.test(t))) { dir = DIR[d[1]]; continue; }
    if (/^#\s+/.test(t)) { title = t.replace(/^#+\s*/, ''); continue; }
    lines.push(line);
  }
  if (lines.length > 1 && !hasArrow(lines.join('\n')) && !lines.some((l) => /[?？]\s*\S/.test(l))) fromList(lines, b);
  else for (const l of lines) { const line = new Line(scan(l.replace(BULLET, '$1')), b); line.chain(0); if (line.now) notes.push(`「${l.trim().slice(0, 24)}」後半段看不懂，先畫到看得懂的地方`); }
  roundEnds(b);
  return { type: 'flow', dir, title, nodes: b.nodes, edges: b.edges, groups: [], notes };
}
// 頭尾用膠囊形：一眼看得出從哪裡開始。只有一個起點、而且真的有下一步時才這樣畫
function roundEnds(b) {
  const into = new Set(b.edges.map((e) => e.to)), starts = b.nodes.filter((n) => !into.has(n.id));
  if (starts.length === 1 && b.edges.length > 1 && starts[0].shape === 'round') starts[0].shape = 'pill';
}

// ── 圖 → 文字 ──
const UNSAFE = /[→⇒:：&|"\n]|->|=>|\s>\s|[?？]\s*\S/;
const WRAP = { rect: ['[', ']'], hexagon: ['{{', '}}'], ellipse: ['((', '))'], parallelogram: ['[/', '/]'], cylinder: ['[(', ')]'], pill: ['([', '])'] };
function nameOf(n, only) {
  const text = n.text.replace(/\s*\n\s*/g, ' ') || '未命名', plain = UNSAFE.test(text) ? `"${text.replace(/"/g, '＂')}"` : text;
  if (plain !== text || only) return plain;
  const natural = shapeFor(text).shape, w = WRAP[n.shape];
  return !w || natural === n.shape ? text : w[0] + text + w[1];
}
/** 圖 → 箭頭文字。parseArrows 讀得回同一張圖（顏色、位置不在文字裡） */
export function writeArrows(d) {
  const node = new Map(d.nodes.map((n) => [n.id, n])), left = new Set(d.edges.filter((e) => node.has(e.from) && node.has(e.to))), said = new Set(), lines = [];
  const outs = (id) => [...left].filter((e) => e.from === id), into = new Set(d.edges.map((e) => e.to));
  const name = (id) => { const n = node.get(id), again = said.has(id); said.add(id); return nameOf(n, again || (n.shape === 'pill' && !into.has(id))); };
  const arrow = (e) => (e.line === 'dash' ? ' -.->' : e.line === 'thick' ? ' ==>' : ' →') + (e.text ? `|${e.text.replace(/[|\n]/g, ' ')}|` : '') + ' ';
  const chain = (id) => {
    let line = name(id), at = id;
    for (;;) {
      const list = outs(at);
      if (!list.length) return line;
      // 分岔：一條線一段，後面的路另外起一行，讀回來才不會認錯是誰的
      if (list.length > 1 && list.every((e) => e.text && e.line === 'solid' && !UNSAFE.test(e.text))) { list.forEach((e) => left.delete(e)); const ask = node.get(at).text; return line.replace(/\s*[?？]$/, '') + (/[?？]$/.test(ask) ? ask.slice(-1) + ' ' : ' ? ') + list.map((e) => `${e.text} → ${name(e.to)}`).join(' : '); }
      const e = list[0];
      left.delete(e); line += arrow(e) + name(e.to);
      if (list.length > 1) return line;
      at = e.to;
    }
  };
  const roots = [...d.nodes].sort((a, b) => into.has(a.id) - into.has(b.id));
  while (left.size) { const from = roots.find((n) => outs(n.id).length && !into.has(n.id) && !said.has(n.id)) || roots.find((n) => outs(n.id).length && said.has(n.id)) || roots.find((n) => outs(n.id).length); lines.push(chain(from.id)); }
  for (const n of d.nodes) if (!said.has(n.id)) lines.push(name(n.id));
  return [d.title && '# ' + d.title, d.dir && d.dir !== 'TB' && '方向：' + ({ LR: '左右', RL: '右左', BT: '下上' })[d.dir], ...lines].filter(Boolean).join('\n');
}

// ── 一般的句子 ──
const THEN = /(?:[，,。；;\n]\s*)?(?:然後|接著|接下來|之後|再來|最後|下一步是?)\s*[，,]?|[。；;\n]+\s*|[，,]\s*(?:再|就|才)?/g;
const IF = /(?:如果|若是|若|假如|要是)\s*(.+?)(?:的話)?\s*[，,]?\s*(?:就|則|那就|便|[，,])\s*(.+?)\s*[，,；;。]?\s*(?:否則|不然|要不然|如果不(?:是|行|對)?|沒有的話)\s*[，,]?\s*(?:就|則)?\s*(.+?)(?=[。；;\n]|$)/;
/** 「先登入，然後驗證，如果成功就到首頁，否則重試」→ 箭頭文字；看不出步驟就回 null */
export function sentenceToArrows(text) {
  const body = String(text || '').trim().replace(/^.{0,12}(?:流程圖|流程)\s*[:：]\s*/, ''), cond = IF.exec(body), clean = (s) => s.replace(/^(?:首先|先|第[一二三四五六七八九十\d]+步?[，,:：]?|是|要)\s*/, '').replace(/[，,。；;\s]+$/, '').trim();
  const steps = (s) => s.split(THEN).map(clean).filter(Boolean);
  if (cond) {
    const before = steps(body.slice(0, cond.index)), after = steps(body.slice(cond.index + cond[0].length)), yes = steps(cond[2]), no = steps(cond[3]);
    const head = before.length ? [...before, clean(cond[1]) + '？'] : [clean(cond[1]) + '？'];
    return [`${head.join(' → ')} 是 → ${yes[0]} : 否 → ${no[0]}`, yes.length > 1 && yes.join(' → '), no.length > 1 && no.join(' → '), after.length && [yes.at(-1), ...after].join(' → ')].filter(Boolean).join('\n');
  }
  const list = steps(body);
  return list.length > 1 && list.every((s) => s.length <= 40) ? list.join(' → ') : null;
}

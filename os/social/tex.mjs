// 公式：把 $…$ 裡的 TeX 排成節點。自己寫的小型排版，不引外部套件，也不碰 innerHTML（別人傳來的公式不會變成程式）。
//
//   import { tex } from './tex.mjs';
//   tex('\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', { display: true })   // → 一個節點，樣式在 markdown.css（.mx-…）
//
// 看得懂：上下標、分數 \frac \dfrac \binom、根號 \sqrt[n]{}、希臘字母、\sum \int \lim 這類帶上下限的、\left( \right)、
//   \hat \bar \vec \overline、\text \mathbf \mathbb \mathcal、matrix／pmatrix／bmatrix／vmatrix／cases／aligned。
// 看不懂的指令原樣印出來（淡一點），讓寫的人知道是哪裡打錯；巢狀太深或太長就停在那裡，不會把手機卡住。
import { h, svg } from './dom.mjs';

const MAX = 2000, DEEP = 14;
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω' };
const UPPER = { Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
const ORD = { infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', nexists: '∄', emptyset: '∅', varnothing: '∅', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', angle: '∠', triangle: '△', square: '□', degree: '°', ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', prime: '′', neg: '¬', lnot: '¬', top: '⊤', bot: '⊥', checkmark: '✓', star: '⋆', bullet: '•', clubsuit: '♣', diamondsuit: '♢', heartsuit: '♡', spadesuit: '♠', '%': '%', '$': '$', '#': '#', '&': '&', _: '_', '{': '{', '}': '}', '|': '‖', backslash: '\\', lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']', vert: '|', Vert: '‖' };
const BIN = { pm: '±', mp: '∓', times: '×', div: '÷', cdot: '⋅', ast: '∗', circ: '∘', oplus: '⊕', ominus: '⊖', otimes: '⊗', odot: '⊙', cup: '∪', cap: '∩', setminus: '∖', wedge: '∧', land: '∧', vee: '∨', lor: '∨', amalg: '⨿' };
const REL = { le: '≤', leq: '≤', leqslant: '≤', ge: '≥', geq: '≥', geqslant: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫', in: '∈', notin: '∉', ni: '∋', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇', subsetneq: '⊊', perp: '⊥', parallel: '∥', mid: '∣', to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', implies: '⟹', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⟺', mapsto: '↦', longrightarrow: '⟶', longleftarrow: '⟵', uparrow: '↑', downarrow: '↓', hookrightarrow: '↪', therefore: '∴', because: '∵', models: '⊨', vdash: '⊢', prec: '≺', succ: '≻', coloneqq: '≔' };
const BIG = { sum: '∑', prod: '∏', coprod: '∐', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂', bigvee: '⋁', bigwedge: '⋀' };
const INTS = { int: '∫', iint: '∬', iiint: '∭', oint: '∮' };
const FN = new Set('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln lg exp det dim ker deg gcd arg hom Pr'.split(' '));
const LIM = new Set('lim max min sup inf limsup liminf argmax argmin'.split(' '));
const SPACE = { ',': .17, ':': .22, ';': .28, '!': -.17, ' ': .33, quad: 1, qquad: 2, enspace: .5, thinspace: .17 };
const ACCENT = { hat: 'ˆ', widehat: 'ˆ', bar: '¯', vec: '→', dot: '˙', ddot: '¨', tilde: '˜', widetilde: '˜', check: 'ˇ', breve: '˘' };
const FONT = { mathrm: 'rm', mathbf: 'bf', mathbb: 'bb', mathcal: 'cal', mathscr: 'cal', mathfrak: 'cal', mathit: 'it', mathsf: 'sf', mathtt: 'tt', boldsymbol: 'bi', bm: 'bi', operatorname: 'rm' };
const BB = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
const FENCE = { '(': '(', ')': ')', '[': '[', ']': ']', '|': '|', '.': '', '/': '/', lbrace: '{', rbrace: '}', '{': '{', '}': '}', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', vert: '|', Vert: '‖', lvert: '|', rvert: '|', lVert: '‖', rVert: '‖' };
const GRID = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], smallmatrix: ['', ''], cases: ['{', ''], aligned: ['', ''], align: ['', ''], 'align*': ['', ''], gathered: ['', ''], array: ['', ''] };

// ---------- 切成一個一個記號 ----------
function lex(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') { const m = /^[a-zA-Z]+/.exec(s.slice(i + 1, i + 24)); const name = m ? m[0] : s[i + 1] || ''; out.push({ k: name === '\\' ? 'nl' : 'cmd', v: name, sp: m ? /\s/.test(s[i + 1 + name.length] || '') : false }); i += 1 + (name.length || 1); continue; }
    if (/\s/.test(c)) { out.push({ k: 'sp' }); while (/\s/.test(s[i] || '')) i++; continue; }
    if (c === '%') { while (i < s.length && s[i] !== '\n') i++; continue; }   // TeX 的註解
    const ch = String.fromCodePoint(s.codePointAt(i)); out.push({ k: '{}^_&'.includes(ch) ? ch : 'ch', v: ch }); i += ch.length;
  }
  return out;
}

// ---------- 讀成樹 ----------
class Reader {
  constructor(s) { this.t = lex(s); this.i = 0; this.d = 0; }
  peek() { while (this.t[this.i]?.k === 'sp') this.i++; return this.t[this.i]; }
  next() { const x = this.peek(); this.i++; return x; }
  /** 一直讀到 stop(記號) 為真 */
  row(stop) {
    const out = []; if (++this.d > DEEP) { this.d--; this.i = this.t.length; return out; }
    for (let x; (x = this.peek()) && !stop(x);) {
      if (x.k === '^' || x.k === '_' || (x.k === 'ch' && x.v === "'")) { this.i++; const base = out[out.length - 1]?.k === 'ss' ? out.pop() : { k: 'ss', base: out.pop() || null }; if (x.v === "'") base.pr = (base.pr || '') + '′'; else { const a = this.arg(); if (x.k === '^') base.up = join(base.up, a); else base.lo = join(base.lo, a); } out.push(base); continue; }
      if (x.k === '}' || x.k === '&' || x.k === 'nl') { this.i++; continue; }   // 多出來的收尾：略過
      out.push(this.one());
    }
    this.d--; return out;
  }
  /** 一個東西：{…}、一個字、一個指令（連同它要的參數） */
  one() {
    const x = this.next(); if (!x) return { k: 'row', c: [] };
    if (x.k === '{') { const c = this.row((y) => y.k === '}'); this.next(); return { k: 'row', c }; }
    if (x.k !== 'cmd') return atom(x.v ?? '');
    if (++this.d > DEEP) { this.d--; return { k: 'row', c: [] }; }   // \hat\hat\hat…：一層包一層的到此為止
    const r = this.cmd(x); this.d--; return r;
  }
  arg() { const x = this.peek(); if (!x || x.k === '}' || x.k === '&') return { k: 'row', c: [] }; if (x.k === 'ch' && /\d/.test(x.v)) { this.i++; return { k: 'num', v: x.v }; } return this.one(); }
  /** \text{…} 裡的字：連空白都照原樣 */
  raw() { if (this.peek()?.k !== '{') return this.next()?.v || ''; this.i++; let s = '', deep = 1; for (let x; (x = this.t[this.i]); this.i++) { if (x.k === '{') deep++; if (x.k === '}' && !--deep) { this.i++; break; } s += x.k === 'sp' ? ' ' : x.k === 'cmd' ? (SPACE[x.v] != null ? ' ' : ORD[x.v] ?? '\\' + x.v) : x.v ?? ''; } return s; }
  fence() { const x = this.next(); return !x ? '' : FENCE[x.v] ?? x.v ?? ''; }
  cmd({ v }) {
    if (GREEK[v]) return { k: 'it', v: GREEK[v] };
    if (UPPER[v] || ORD[v] != null) return { k: 'ord', v: UPPER[v] || ORD[v] };
    if (BIN[v]) return { k: 'bin', v: BIN[v] };
    if (REL[v]) return { k: 'rel', v: REL[v] };
    if (BIG[v]) return { k: 'big', v: BIG[v], stack: true };
    if (INTS[v]) return { k: 'big', v: INTS[v], int: true };
    if (FN.has(v)) return { k: 'fn', v };
    if (LIM.has(v)) return { k: 'fn', v: v.replace(/^(lim)(sup|inf)$/, '$1 $2').replace(/^arg(max|min)$/, 'arg $1'), stack: true };
    if (v in SPACE) return { k: 'gap', w: SPACE[v] };
    if (ACCENT[v]) return { k: 'acc', v: ACCENT[v], wide: v.startsWith('wide'), c: this.arg() };
    if (FENCE[v] != null && !['(', ')', '[', ']', '|', '.', '/'].includes(v)) return { k: 'ord', v: FENCE[v] };
    switch (v) {
      case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': return { k: 'frac', small: v === 'tfrac', a: this.arg(), b: this.arg() };
      case 'binom': return { k: 'fence', l: '(', r: ')', c: [{ k: 'frac', bare: true, a: this.arg(), b: this.arg() }] };
      case 'sqrt': { let n = null; if (this.peek()?.v === '[') { this.i++; n = { k: 'row', c: this.row((y) => y.v === ']') }; this.next(); } return { k: 'sqrt', n, c: this.arg() }; }
      case 'overline': case 'underline': return { k: v === 'overline' ? 'over' : 'under', c: this.arg() };
      case 'text': case 'textrm': case 'mbox': case 'textbf': case 'textit': return { k: 'text', v: this.raw(), b: v === 'textbf' };
      case 'left': { const l = this.fence(), c = this.row((y) => y.k === 'cmd' && y.v === 'right'); let r = ''; if (this.peek()) { this.i++; r = this.fence(); } return { k: 'fence', l, r, c }; }
      case 'right': this.fence(); return { k: 'row', c: [] };
      case 'big': case 'Big': case 'bigg': case 'Bigg': case 'bigl': case 'bigr': case 'Bigl': case 'Bigr': return { k: 'ord', v: this.fence() };
      case 'middle': return { k: 'rel', v: this.fence() };
      case 'begin': return this.grid();
      case 'end': this.raw(); return { k: 'row', c: [] };
      case 'pmod': return { k: 'row', c: [{ k: 'gap', w: .6 }, { k: 'ord', v: '(' }, { k: 'fn', v: 'mod' }, { k: 'gap', w: .3 }, this.arg(), { k: 'ord', v: ')' }] };
      case 'bmod': case 'mod': return { k: 'row', c: [{ k: 'gap', w: .3 }, { k: 'fn', v: 'mod' }, { k: 'gap', w: .3 }] };
      case 'not': { const n = this.one(); return { ...n, v: (n.v || '') + '\u0338' }; }
      case 'displaystyle': case 'textstyle': case 'limits': case 'nolimits': case 'nonumber': case '': return { k: 'row', c: [] };
      default: if (FONT[v]) { const raw = v === 'operatorname'; return raw ? { k: 'fn', v: this.raw() } : { k: 'font', f: FONT[v], c: this.arg() }; }
        return { k: 'bad', v: '\\' + v };
    }
  }
  grid() {
    const name = this.raw(), G = GRID[name]; if (!G) return { k: 'bad', v: '\\begin{' + name + '}' };
    if (name === 'array' && this.peek()?.k === '{') this.raw();   // 欄位對齊：不處理
    const rows = [[]]; let cells = 0;
    for (;;) {
      rows[rows.length - 1].push({ k: 'row', c: this.row((y) => y.k === '&' || y.k === 'nl' || (y.k === 'cmd' && y.v === 'end')) });
      const x = this.next(); if (!x || ++cells > 400) break;
      if (x.k === 'nl') rows.push([]); else if (x.k === 'cmd') { this.raw(); break; }
    }
    if (rows.length > 1 && rows[rows.length - 1].every((c) => !c.c.length)) rows.pop();
    const g = { k: 'grid', rows, left: /^(cases|align|array)/.test(name), pair: /^align/.test(name) };
    return G[0] || G[1] ? { k: 'fence', l: G[0], r: G[1], c: [g] } : g;
  }
}
const join = (a, b) => (a ? { k: 'row', c: [a, b] } : b);
function atom(v) {
  if (/[0-9.]/.test(v)) return { k: 'num', v };
  if (/[a-zA-Z]/.test(v)) return { k: 'it', v };
  if (v === '-') return { k: 'bin', v: '−' };
  if (v === '*') return { k: 'bin', v: '∗' };
  if (v === '+') return { k: 'bin', v };
  if ('=<>:'.includes(v)) return { k: 'rel', v };
  if (v === ',' || v === ';') return { k: 'punct', v };
  return { k: 'ord', v };
}

// ---------- 畫 ----------
// 括號、根號用會跟著內容長高的 SVG：手機沒有數學字型也一樣好看
const PAREN = { '(': 'M9 0Q1.5 50 9 100', ')': 'M1 0Q8.5 50 1 100', '[': 'M9 1H2.5V99H9', ']': 'M1 1H7.5V99H1', '|': 'M5 0V100', '‖': 'M3 0V100M7 0V100', '{': 'M9 0Q5 0 5 9V40Q5 50 1 50Q5 50 5 60V91Q5 100 9 100', '}': 'M1 0Q5 0 5 9V40Q5 50 9 50Q5 50 5 60V91Q5 100 1 100', '⟨': 'M8.5 0L2 50L8.5 100', '⟩': 'M1.5 0L8 50L1.5 100', '⌊': 'M2.5 0V99H9', '⌋': 'M7.5 0V99H1', '⌈': 'M9 1H2.5V100', '⌉': 'M1 1H7.5V100', '/': 'M9 0L1 100' };
const grow = (cls, box, d) => h('span', { class: cls, 'aria-hidden': 'true' }, svg('svg', { viewBox: box, preserveAspectRatio: 'none' }, svg('path', { d, 'vector-effect': 'non-scaling-stroke' })));
const tall = (ch) => (PAREN[ch] ? grow('mx-p', '0 0 10 100', PAREN[ch]) : ch ? h('span.mx-o', ch) : null);
const high = (x) => !!x && (['frac', 'grid', 'fence', 'sqrt'].includes(x.k) || (x.k === 'big') || (x.c && [].concat(x.c).some(high)) || (x.k === 'ss' && (high(x.base) || high(x.up) || high(x.lo))));
const NIL = { k: 'row', c: [] }, LOW = /^[acegmnopqrsuvwxyzαγεηικμνπρστυφχψω]$/;
const paint = (list, o) => [].concat(list).map((x, i, all) => draw(x, o, all[i - 1] || (o.pair ? NIL : undefined), all[i + 1]));   // pair：aligned 裡 & 後面的等號，左邊要留空
const flat = (x) => (x?.k === 'row' ? x.c : x ? [x] : []);
const styled = (v, f) => (f === 'bb' ? [...v].map((c) => BB[c] || c).join('') : v);

function draw(x, o0, prev, next) {
  if (!x) return null;
  const o = o0.pair ? { ...o0, pair: false } : o0;
  switch (x.k) {
    case 'row': return paint(x.c, o);
    case 'num': case 'ord': return o.f ? h('span', { class: 'mx-' + o.f }, styled(x.v, o.f)) : x.v;
    case 'it': return h('span', { class: o.f ? 'mx-' + o.f : /[a-zA-Zα-ωϵϑϕϱϖ]/.test(x.v) ? 'mx-it' : null }, styled(x.v, o.f));
    case 'punct': return h('span.mx-pu', x.v);
    case 'bin': { const p = flat(prev).at(-1); return h('span', { class: !prev || !next || (p && ['bin', 'rel', 'punct', 'big', 'fn'].includes(p.k)) || (p?.k === 'ord' && '([{'.includes(p.v)) ? 'mx-sign' : 'mx-bin' }, x.v); }   // 前面沒有東西＝正負號，不留空
    case 'rel': return h('span', { class: prev && next ? 'mx-rel' : null }, x.v);
    case 'fn': return h('span.mx-fn', x.v);
    case 'gap': return h('span.mx-gap', { style: x.w < 0 ? { marginLeft: x.w + 'em' } : { width: x.w + 'em' } });
    case 'text': return h('span.mx-text', { class: x.b && 'mx-bf' }, x.v);
    case 'bad': return h('span.mx-bad', { title: '看不懂這個指令' }, x.v);
    case 'font': return h('span', paint(flat(x.c), { ...o, f: x.f }));
    case 'frac': return h('span.mx-fr', { class: [x.bare && 'bare', (x.small || !o.display) && 'sm'] }, h('span', paint(flat(x.a), { ...o, display: false })), h('span', paint(flat(x.b), { ...o, display: false })));
    case 'sqrt': return h('span.mx-rt', x.n && h('sup', paint(flat(x.n), { ...o, display: false })), grow('mx-rs', '0 0 14 100', 'M0 60L3.6 53L8 98L14 0'), h('span.mx-in', paint(flat(x.c), o)));
    case 'over': case 'under': return h('span', { class: 'mx-' + x.k }, paint(flat(x.c), o));
    case 'acc': return h('span.mx-ac', { class: [x.wide && 'wide', x.v === '→' && 'arr', flat(x.c).every((c) => c.k === 'it' && LOW.test(c.v)) && 'lo'] }, h('i', { 'aria-hidden': 'true' }, x.v), h('span', paint(flat(x.c), o)));
    case 'big': return h('span.mx-big', { class: [x.int && 'int', o.display && 'dp'] }, x.v);
    case 'grid': return h('span.mx-g', { class: [x.left && 'l', x.pair && 'pair'], style: { '--n': Math.max(...x.rows.map((r) => r.length)) } }, x.rows.flatMap((r) => Array.from({ length: Math.max(...x.rows.map((q) => q.length)) }, (_, i) => h('span', paint(flat(r[i]), { ...o, display: false, pair: x.pair && i % 2 === 1 })))));
    case 'fence': { const inner = paint(x.c, o); return x.c.some(high) ? h('span.mx-fe', tall(x.l), h('span.mx-in', inner), tall(x.r)) : [x.l, inner, x.r]; }
    case 'ss': {
      const b = x.base, sub = { ...o, display: false, pair: false };
      if (!x.up && !x.lo) return [draw(b, o), x.pr];
      if (b?.stack && o.display) return h('span.mx-lim', h('span.mx-s', paint(flat(x.up), sub)), draw(b, o), h('span.mx-s', paint(flat(x.lo), sub)));
      return h('span.mx-ss', { class: [high(b) && b?.k !== 'big' && 'tall', b?.k === 'big' && (b.int ? 'int' : 'big'), b?.k === 'fn' && 'fn', !x.up && 'lo', !x.lo && 'up'] }, h('span.mx-b', draw(b, o), x.pr), h('span.mx-sc', h('span.mx-s', paint(flat(x.up), sub)), h('span.mx-s', paint(flat(x.lo), sub))));
    }
    default: return x.v || null;
  }
}
/** TeX → 節點。display＝自己一行、置中、上下限放在正上正下 */
export function tex(src, { display = false } = {}) {
  const s = String(src ?? '').slice(0, MAX).trim(); let kids;
  try { kids = paint(new Reader(s).row(() => false), { display }); } catch { kids = [h('span.mx-bad', s)]; }
  // 句子裡的長公式可以在等號、加減號後面換行；真的太長（矩陣之類）就在自己的範圍裡橫著捲
  if (!display) kids = kids.flat(9).flatMap((x) => (x?.nodeType === 1 && /(^| )mx-(rel|bin)( |$)/.test(x.className) ? [x, h('wbr')] : [x]));
  return h(display ? 'div.mx.dp' : 'span.mx', { class: !display && s.length > 90 && 'wide', role: 'math', 'aria-label': s, 'data-no-hans': '' }, display ? h('span.mx-in', kids) : kids);
}

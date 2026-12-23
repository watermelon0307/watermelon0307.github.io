// LaTeX 算式 → 樹。給 MathML（畫面、網頁、列印）與 Word 算式共用。
//
//   parseTex(tex) → { node, errors:[{ at, message }] }　　看不懂的指令會原樣顯示並列進 errors，不會整條消失
//   texToMathML(tex, { display }) → '<math …>'　　瀏覽器內建就會排版，不用外掛（在 tex-out.mjs）
//   texToOmml(tex) → Word 的算式 XML
//
// 節點：row{list} sym{ch,kind,cls} op{name,limits} text{text} space{w} frac{a,b,bar,size} sqrt{e,deg} script{base,sub,sup,limits}
//       fence{open,close,e} accent{ch,e,under,wide} stack{base,over,under} table{rows,align,env} style{…,e} box{e} phantom{e} big{ch,size}
const set = (s) => new Set(s.split(' '));
const pairs = (s) => s.trim().split(/\s+/).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; });
const SYM = new Map();
const add = (cls, s) => { for (const [k, ch] of pairs(s)) SYM.set(k, { ch, cls }); };
add('ord', `alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ omicron:ο pi:π varpi:ϖ rho:ρ varrho:ϱ sigma:σ varsigma:ς tau:τ upsilon:υ phi:ϕ varphi:φ chi:χ psi:ψ omega:ω digamma:ϝ varkappa:ϰ
  Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω infty:∞ partial:∂ nabla:∇ hbar:ℏ hslash:ℏ ell:ℓ Re:ℜ Im:ℑ wp:℘ aleph:ℵ beth:ℶ gimel:ℷ imath:ı jmath:ȷ emptyset:∅ varnothing:∅ forall:∀ exists:∃ nexists:∄ neg:¬ lnot:¬ top:⊤ bot:⊥ angle:∠ measuredangle:∡ sphericalangle:∢ triangle:△ square:□ Box:□ blacksquare:■ Diamond:◊ lozenge:◊ clubsuit:♣ diamondsuit:♢ heartsuit:♡ spadesuit:♠ flat:♭ natural:♮ sharp:♯ checkmark:✓ prime:′ backprime:‵ degree:° complement:∁ eth:ð mho:℧ S:§ P:¶ pounds:£ yen:¥ copyright:© bigstar:★ dag:† ddag:‡`);
add('bin', 'pm:± mp:∓ times:× div:÷ cdot:⋅ ast:∗ star:⋆ circ:∘ bullet:∙ cap:∩ cup:∪ uplus:⊎ sqcap:⊓ sqcup:⊔ vee:∨ lor:∨ wedge:∧ land:∧ setminus:∖ smallsetminus:∖ wr:≀ diamond:⋄ oplus:⊕ ominus:⊖ otimes:⊗ oslash:⊘ odot:⊙ bigcirc:◯ dagger:† ddagger:‡ amalg:⨿ ltimes:⋉ rtimes:⋊ bigtriangleup:△ bigtriangledown:▽ triangleleft:◃ triangleright:▹ dotplus:∔ barwedge:⊼ veebar:⊻ boxplus:⊞ boxminus:⊟ boxtimes:⊠ boxdot:⊡ intercal:⊺ centerdot:⋅');
add('rel', `le:≤ leq:≤ ge:≥ geq:≥ ne:≠ neq:≠ lt:< gt:> equiv:≡ sim:∼ simeq:≃ approx:≈ cong:≅ propto:∝ varpropto:∝ asymp:≍ doteq:≐ models:⊨ vDash:⊨ vdash:⊢ dashv:⊣ Vdash:⊩ perp:⊥ mid:∣ nmid:∤ parallel:∥ nparallel:∦ ll:≪ gg:≫ lll:⋘ ggg:⋙ prec:≺ succ:≻ preceq:⪯ succeq:⪰ in:∈ notin:∉ ni:∋ owns:∋ subset:⊂ supset:⊃ subseteq:⊆ supseteq:⊇ subsetneq:⊊ supsetneq:⊋ nsubseteq:⊈ nsupseteq:⊉ sqsubset:⊏ sqsupset:⊐ sqsubseteq:⊑ sqsupseteq:⊒ bowtie:⋈ frown:⌢ smile:⌣ leqslant:⩽ geqslant:⩾ lesssim:≲ gtrsim:≳ lessgtr:≶ gtrless:≷ approxeq:≊ triangleq:≜ circeq:≗ coloneqq:≔ coloneq:≔ eqqcolon:≕ because:∵ therefore:∴ nless:≮ ngtr:≯ nleq:≰ ngeq:≱ ncong:≇ nsim:≁ trianglelefteq:⊴ trianglerighteq:⊵ between:≬ pitchfork:⋔ colon::
  to:→ rightarrow:→ gets:← leftarrow:← leftrightarrow:↔ Rightarrow:⇒ implies:⟹ Leftarrow:⇐ impliedby:⟸ Leftrightarrow:⇔ iff:⟺ longrightarrow:⟶ longleftarrow:⟵ longleftrightarrow:⟷ Longrightarrow:⟹ Longleftarrow:⟸ Longleftrightarrow:⟺ mapsto:↦ longmapsto:⟼ uparrow:↑ downarrow:↓ updownarrow:↕ Uparrow:⇑ Downarrow:⇓ Updownarrow:⇕ nearrow:↗ searrow:↘ swarrow:↙ nwarrow:↖ hookrightarrow:↪ hookleftarrow:↩ rightharpoonup:⇀ rightharpoondown:⇁ leftharpoonup:↼ leftharpoondown:↽ rightleftharpoons:⇌ leftrightharpoons:⇋ rightleftarrows:⇄ leadsto:⇝ rightsquigarrow:⇝ twoheadrightarrow:↠ rightrightarrows:⇉ circlearrowright:↻ circlearrowleft:↺ nrightarrow:↛ nleftarrow:↚ nRightarrow:⇏`);
add('big', 'sum:∑ prod:∏ coprod:∐ bigcup:⋃ bigcap:⋂ bigvee:⋁ bigwedge:⋀ bigoplus:⨁ bigotimes:⨂ bigodot:⨀ biguplus:⨄ bigsqcup:⨆');
add('int', 'int:∫ iint:∬ iiint:∭ oint:∮ oiint:∯ oiiint:∰ smallint:∫');
add('punct', 'ldotp:. cdotp:⋅');
add('dots', 'dots:… ldots:… cdots:⋯ vdots:⋮ ddots:⋱ dotsc:… dotsb:⋯ dotsm:⋯ dotsi:⋯ dotso:… hdots:…');
add('open', 'lparen:( lbrack:[ lbrace:{ langle:⟨ lfloor:⌊ lceil:⌈ lvert:| lVert:‖ lgroup:⟮ ulcorner:⌜ llcorner:⌞');
add('close', 'rparen:) rbrack:] rbrace:} rangle:⟩ rfloor:⌋ rceil:⌉ rvert:| rVert:‖ rgroup:⟯ urcorner:⌝ lrcorner:⌟');
add('ord', 'vert:| Vert:‖ backslash:\\ surd:√');
export const TEX_SYMBOLS = SYM;
const FUNCS = set('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth log ln lg exp ker deg arg hom dim sgn'), LIMITS = set('lim max min sup inf det gcd Pr limsup liminf argmax argmin injlim projlim');
const LONG = { limsup: 'lim sup', liminf: 'lim inf', argmax: 'arg max', argmin: 'arg min', injlim: 'inj lim', projlim: 'proj lim' };
const ACCENTS = { hat: '^', widehat: '^', tilde: '~', widetilde: '~', bar: '¯', overline: '‾', vec: '→', overrightarrow: '→', overleftarrow: '←', overleftrightarrow: '↔', dot: '˙', ddot: '¨', dddot: '⃛', check: 'ˇ', widecheck: 'ˇ', breve: '˘', acute: '´', grave: '`', mathring: '˚', underline: '_', underbar: '_', overbrace: '⏞', underbrace: '⏟', overbracket: '⎴', underbracket: '⎵', underrightarrow: '→', underleftarrow: '←' };
const WIDE = /^(?:wide|over|under)/;
const FONTS = { mathrm: 'rm', mathbf: 'bf', mathit: 'it', mathbb: 'bb', mathcal: 'cal', mathscr: 'cal', mathfrak: 'frak', mathsf: 'sf', mathtt: 'tt', boldsymbol: 'bi', bm: 'bi', pmb: 'bi', mathnormal: '', Bbb: 'bb', bold: 'bf', rm: 'rm', bf: 'bf', it: 'it', cal: 'cal', sf: 'sf', tt: 'tt' };
const TEXTS = { text: '', textrm: '', mbox: '', hbox: '', textnormal: '', textup: '', textbf: 'bf', textit: 'it', emph: 'it', textsf: 'sf', texttt: 'tt' };
const SPACES = { ',': 3, thinspace: 3, ':': 4, '>': 4, medspace: 4, ';': 5, thickspace: 5, '!': -3, negthinspace: -3, ' ': 5, quad: 18, qquad: 36, enspace: 9, nobreakspace: 5, enskip: 9 };
const ENVS = { matrix: ['', ''], smallmatrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''], dcases: ['{', ''], rcases: ['', '}'], array: ['', ''], aligned: ['', ''], align: ['', ''], alignat: ['', ''], split: ['', ''], eqnarray: ['', ''], gathered: ['', ''], gather: ['', ''], multline: ['', ''], equation: ['', ''], displaymath: ['', ''], math: ['', ''], subarray: ['', ''], CD: ['', ''] };
const IGNORE = set('displaystyle textstyle scriptstyle scriptscriptstyle limits nolimits notag nonumber hline hfill allowbreak nobreak strut mathstrut relax centering noindent mathord mathinner');
const CLASSES = { mathbin: 'bin', mathrel: 'rel', mathop: 'op', mathopen: 'open', mathclose: 'close', mathpunct: 'punct' };
const SIZES = { big: 1.2, Big: 1.8, bigg: 2.4, Bigg: 3 };
const NEGATED = { '=': '≠', '∈': '∉', '∋': '∌', '≡': '≢', '∼': '≁', '≈': '≉', '≅': '≇', '<': '≮', '>': '≯', '≤': '≰', '≥': '≱', '⊂': '⊄', '⊃': '⊅', '⊆': '⊈', '⊇': '⊉', '∣': '∤', '∥': '∦', '∃': '∄', '⊢': '⊬', '⊨': '⊭', '→': '↛', '←': '↚', '⇒': '⇏', '≺': '⊀', '≻': '⊁' };
const DEEP = 60;                                      // 括號層數上限：貼進來的怪內容不能把畫面卡死

export function parseTex(src) {
  const p = new Parser(String(src ?? '').replace(/\r\n?/g, '\n'));
  return { node: p.top(), errors: p.errors };
}
const row = (list) => (list.length === 1 ? list[0] : { t: 'row', list });

class Parser {
  constructor(s) { this.s = s; this.i = 0; this.errors = []; this.depth = 0; this.macros = new Map(); }
  fail(message, at = this.i) { if (this.errors.length < 20) this.errors.push({ at, message }); }
  top() {
    // 整段多半包在 \begin{align}…、\[ \]、$$ 裡，或用 \\ 分好幾行
    this.s = this.s.trim().replace(/^\\\[([\s\S]*)\\\]$/, '$1').replace(/^\$\$([\s\S]*)\$\$$/, '$1');
    const rows = this.rows(() => this.i >= this.s.length, '');
    return rows.length === 1 && rows[0].length === 1 ? rows[0][0] : { t: 'table', env: 'aligned', rows, align: [] };
  }
  space() { for (;;) { const m = /^(?:\s+|%[^\n]*(?:\n|$))/.exec(this.s.slice(this.i, this.i + 4000)); if (!m) return; this.i += m[0].length; } }
  peek() { this.space(); return this.s[this.i] ?? ''; }
  command() { const m = /^\\([A-Za-z]+\*?|[\s\S])/.exec(this.s.slice(this.i, this.i + 60)); return m ? m[1] : null; }
  // 一格一格讀到 stop() 為止；& 分格、\\ 分行
  rows(stop, env) {
    const rows = [[]];
    for (;;) {
      const list = this.list(stop);
      rows[rows.length - 1].push(list);
      if (stop() || this.i >= this.s.length) break;
      if (this.s[this.i] === '&') { this.i++; continue; }
      this.i += 2;                                     // 兩個反斜線：換行，後面可以跟 [2pt]
      this.space(); const gap = /^\*?\[[^\]\n]{0,20}\]/.exec(this.s.slice(this.i, this.i + 24)); if (gap) this.i += gap[0].length;
      this.space(); if (stop() || this.i >= this.s.length) break;
      rows.push([]);
    }
    if (rows.length > 1 && rows[rows.length - 1].length === 1 && empty(rows[rows.length - 1][0])) rows.pop();
    return env === 'gathered' ? rows.map((r) => [row(r)]) : rows;
  }
  list(stop) {
    const out = [];
    for (;;) {
      this.space();
      const c = this.s[this.i];
      if (c === undefined || stop() || c === '&' || (c === '\\' && this.s[this.i + 1] === '\\') || c === '}') { if (c === '}' && !stop()) { this.fail('多了一個 }'); this.i++; continue; } break; }
      const cmd = c === '\\' ? this.command() : null;
      if (cmd === 'right' || cmd === 'middle' || cmd === 'end') { if (stop()) break; if (cmd === 'right') { this.fail('有 \\right 沒有 \\left'); this.i += 6; this.delim(); continue; } if (cmd === 'end') { this.fail('有 \\end 沒有 \\begin'); this.i += 4; this.raw(); continue; } break; }
      // 舊寫法：{a \over b}
      if (cmd === 'over' || cmd === 'choose' || cmd === 'atop') { this.i += cmd.length + 1; const a = row(out.splice(0)), b = this.list(stop), f = { t: 'frac', a, b, bar: cmd === 'over' }; out.push(cmd === 'choose' ? { t: 'fence', open: '(', close: ')', e: f } : f); break; }
      if (cmd && (cmd in FONTS) && cmd.length < 4) { this.i += cmd.length + 1; out.push({ t: 'style', font: FONTS[cmd], e: this.list(stop) }); break; }
      if (cmd === 'color') { this.i += 6; const color = this.raw(); out.push({ t: 'style', color, e: this.list(stop) }); break; }
      const n = this.scripts(this.atom());
      if (n) out.push(n);
    }
    return row(out);
  }
  // 上標、下標、撇號、\limits
  scripts(base) {
    let sub = null, sup = null, limits, primes = 0;
    for (;;) {
      const c = this.peek(), cmd = c === '\\' ? this.command() : '';
      if (cmd === 'limits' || cmd === 'nolimits') { limits = cmd === 'limits'; this.i += cmd.length + 1; continue; }
      if (c === "'" || c === '’') { primes++; this.i++; continue; }
      if (c !== '^' && c !== '_') break;
      this.i++;
      const arg = this.arg();
      if (c === '^') { if (sup) this.fail('連續兩個上標，要用大括號包起來'); sup = sup ? row([sup, arg]) : arg; } else { if (sub) this.fail('連續兩個下標，要用大括號包起來'); sub = sub ? row([sub, arg]) : arg; }
    }
    if (primes) { const p = { t: 'sym', ch: '′″‴⁗'[Math.min(primes, 4) - 1], kind: 'mo', cls: 'ord', prime: true }; sup = sup ? row([p, sup]) : p; }
    if (!sub && !sup) return base;
    base ||= { t: 'row', list: [] };
    if (base.t === 'accent' && /[⏞⏟⎴⎵]/.test(base.ch)) return { t: 'stack', base, over: base.under ? null : sup, under: base.under ? sub : null };
    return { t: 'script', base, sub, sup, limits: limits ?? (base.t === 'op' ? base.limits : base.t === 'sym' && base.cls === 'big') };
  }
  // 一個參數：{…}、一個指令、或一個字
  arg() {
    const c = this.peek();
    if (c === '{') return this.group();
    if (c === '' || c === '}' || c === '&') { this.fail('這裡少了內容'); return { t: 'row', list: [] }; }
    if (/\d/.test(c)) { this.i++; return { t: 'sym', ch: c, kind: 'mn', cls: 'ord' }; }
    return this.atom() || { t: 'row', list: [] };
  }
  group() {
    if (++this.depth > DEEP) { this.depth--; this.fail('括號包太多層了'); this.i = this.s.length; return { t: 'row', list: [] }; }
    const from = this.i++, stop = () => this.s[this.i] === '}', out = this.rows(stop, '');
    if (this.s[this.i] === '}') this.i++; else this.fail('少了一個 }', from);
    this.depth--;
    return out.length === 1 && out[0].length === 1 ? { t: 'row', list: [out[0][0]], group: true } : { t: 'table', env: 'gathered', rows: out, align: [] };
  }
  // {…} 裡的原文（文字、環境名稱、顏色）
  raw() {
    if (this.peek() !== '{') { const c = this.s[this.i] ?? ''; this.i++; return c; }
    let depth = 0, k = this.i;
    for (; k < this.s.length; k++) { const c = this.s[k]; if (c === '\\') k++; else if (c === '{') depth++; else if (c === '}' && !--depth) break; }
    const out = this.s.slice(this.i + 1, k);
    if (k >= this.s.length) this.fail('少了一個 }');
    this.i = k + 1;
    return out;
  }
  option() { if (this.peek() !== '[') return null; const e = this.s.indexOf(']', this.i); if (e < 0) return null; const from = this.i + 1; this.i = from; const out = this.list(() => this.i >= e || this.s[this.i] === ']'); this.i = e + 1; return out; }
  delim() {
    const c = this.peek();
    if (c === '\\') { const cmd = this.command() || ''; this.i += cmd.length + 1; return { '{': '{', '}': '}', '|': '‖', '.': '' }[cmd] ?? SYM.get(cmd)?.ch ?? cmd; }
    this.i++;
    return c === '.' ? '' : c === '<' ? '⟨' : c === '>' ? '⟩' : c;
  }

  atom() {
    const c = this.peek();
    if (c === '\\') return this.commandAtom();
    if (c === '{') return this.group();
    if (c === '^' || c === '_') return null;
    const num = /^(?:\d+(?:[.,]\d+)*|\.\d+)/.exec(this.s.slice(this.i, this.i + 80));
    if (num) { const n = /,\d{3}(?!\d)/.test(num[0]) || !num[0].includes(',') ? num[0] : num[0].split(',')[0]; this.i += n.length; return { t: 'sym', ch: n, kind: 'mn', cls: 'ord' }; }
    const ch = String.fromCodePoint(this.s.codePointAt(this.i));
    this.i += ch.length;
    if (ch === '~') return { t: 'space', w: 5 };
    if (/\p{L}/u.test(ch)) {
      if (/[A-Za-z\u0370-\u03FF]/.test(ch)) return { t: 'sym', ch, kind: 'mi', cls: 'ord' };
      const m = /^[^\s\\{}^_&$%A-Za-z0-9+\-=<>()[\]|/*]+/u.exec(this.s.slice(this.i)); if (m) this.i += m[0].length;      // 中文直接寫在算式裡：當文字排
      return { t: 'text', text: ch + (m ? m[0] : '') };
    }
    const cls = /[+\-*×÷±·]/.test(ch) ? 'bin' : /[=<>≤≥≠≈∼:→⇒∈]/.test(ch) ? 'rel' : /[([]/.test(ch) ? 'open' : /[)\]]/.test(ch) ? 'close' : /[,;]/.test(ch) ? 'punct' : 'ord';
    return { t: 'sym', ch: ch === '-' ? '−' : ch === '*' ? '∗' : ch, kind: 'mo', cls };
  }

  commandAtom() {
    const at = this.i, cmd = this.command();
    if (cmd === null) { this.i++; return null; }
    this.i += cmd.length + 1;
    const star = cmd.replace(/\*$/, ''), sym = SYM.get(cmd);
    if (sym) return { t: 'sym', ch: sym.ch, kind: sym.cls === 'ord' && /\p{L}/u.test(sym.ch) ? 'mi' : 'mo', cls: sym.cls };
    if (/^[{}%$#&_]$/.test(cmd)) return { t: 'sym', ch: cmd, kind: 'mo', cls: cmd === '{' ? 'open' : cmd === '}' ? 'close' : 'ord' };
    if (cmd === '|') return { t: 'sym', ch: '‖', kind: 'mo', cls: 'ord' };
    if (cmd in SPACES || /^\s$/.test(cmd)) return { t: 'space', w: SPACES[cmd] ?? 5 };
    if (FUNCS.has(cmd) || LIMITS.has(cmd)) return { t: 'op', name: LONG[cmd] || cmd, limits: LIMITS.has(cmd) };
    if (IGNORE.has(cmd)) return null;
    if (cmd in TEXTS) return this.textArg(TEXTS[cmd]);
    if (cmd in FONTS) return { t: 'style', font: FONTS[cmd], e: this.arg() };
    if (cmd in ACCENTS) return { t: 'accent', ch: ACCENTS[cmd], wide: WIDE.test(cmd), under: cmd.startsWith('under'), e: this.arg() };
    if (star in CLASSES) { const e = this.arg(); return star === 'mathop' ? { t: 'op', e, limits: true } : { t: 'style', cls: CLASSES[star], e }; }
    const size = /^(big|Big|bigg|Bigg)([lrm]?)$/.exec(cmd);
    if (size) { const ch = this.delim(); return ch ? { t: 'big', ch, size: SIZES[size[1]], cls: size[2] === 'l' ? 'open' : size[2] === 'r' ? 'close' : 'ord' } : null; }
    switch (star) {
      case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': { if (cmd === 'cfrac') this.option(); const a = this.arg(); return { t: 'frac', a, b: this.arg(), bar: true, size: cmd === 'dfrac' || cmd === 'cfrac' ? 'd' : cmd === 'tfrac' ? 't' : '' }; }
      case 'binom': case 'dbinom': case 'tbinom': { const a = this.arg(); return { t: 'fence', open: '(', close: ')', e: { t: 'frac', a, b: this.arg(), bar: false } }; }
      case 'sqrt': { const deg = this.option(); return { t: 'sqrt', deg, e: this.arg() }; }
      case 'left': return this.fence(at);
      case 'begin': return this.env(at);
      case 'operatorname': return { t: 'op', name: this.raw().replace(/\\[,;: ]|~/g, ' ').replace(/[\\{}]/g, ''), limits: cmd.endsWith('*') };
      case 'overset': case 'stackrel': { const over = this.arg(); return { t: 'stack', base: this.arg(), over, under: null }; }
      case 'underset': { const under = this.arg(); return { t: 'stack', base: this.arg(), over: null, under }; }
      case 'xrightarrow': case 'xleftarrow': case 'xRightarrow': case 'xleftrightarrow': case 'xrightleftharpoons': { const under = this.option(), over = this.arg(); return { t: 'stack', base: { t: 'sym', ch: { xrightarrow: '→', xleftarrow: '←', xRightarrow: '⇒', xleftrightarrow: '↔', xrightleftharpoons: '⇌' }[star], kind: 'mo', cls: 'rel', stretch: true }, over, under }; }
      case 'not': { const n = this.atom(); return n?.t === 'sym' ? { ...n, ch: NEGATED[n.ch] || n.ch + '\u0338' } : n; }
      case 'boxed': case 'fbox': return { t: 'box', e: star === 'fbox' ? { t: 'text', text: this.raw() } : this.arg() };
      case 'cancel': case 'bcancel': case 'xcancel': return { t: 'strike', e: this.arg() };
      case 'phantom': case 'hphantom': case 'vphantom': return { t: 'phantom', e: this.arg() };
      case 'textcolor': { const color = this.raw(); return { t: 'style', color, e: this.arg() }; }
      case 'substack': { const e = this.group(); return e.t === 'table' ? { ...e, env: 'substack' } : e; }
      case 'pmod': return { t: 'row', list: [{ t: 'space', w: 12 }, { t: 'sym', ch: '(', kind: 'mo', cls: 'open' }, { t: 'op', name: 'mod' }, { t: 'space', w: 4 }, this.arg(), { t: 'sym', ch: ')', kind: 'mo', cls: 'close' }] };
      case 'bmod': case 'mod': return { t: 'row', list: [{ t: 'space', w: 5 }, { t: 'op', name: 'mod' }, { t: 'space', w: 5 }] };
      case 'tag': { const text = this.raw(); return { t: 'row', list: [{ t: 'space', w: 36 }, { t: 'text', text: cmd.endsWith('*') ? text : `(${text})` }] }; }
      case 'hspace': case 'mspace': case 'hskip': case 'kern': { const m = /^\s*(-?[\d.]+)\s*(em|ex|mu|pt|cm|px)?/.exec(this.raw()); return { t: 'space', w: m ? +m[1] * ({ em: 18, ex: 8, mu: 1, pt: 1.8, cm: 51, px: 1.4 }[m[2]] || 1) : 0 }; }
      case 'label': case 'ref': case 'eqref': this.raw(); return null;
      case 'ce': return new Parser(chem(this.raw())).list(() => false);
      case 'middle': return { t: 'sym', ch: this.delim(), kind: 'mo', cls: 'rel', stretch: true };
      case 'right': return null;
      default: this.fail(`看不懂 \\${cmd}`, at); return { t: 'text', text: '\\' + cmd, bad: true };
    }
  }
  textArg(font) {
    // \text{ 若 $x>0$ }：文字裡的 $…$ 還是算式
    const parts = this.raw().split(/\$([^$]*)\$/).map((s, i) => (i % 2 ? new Parser(s).list(() => false) : { t: 'text', text: s.replace(/\\([{}%$#&_ ])/g, '$1').replace(/\\(?:quad|,|;|:)/g, ' ').replace(/~/g, '\u00A0'), font })).filter((x) => x.t !== 'text' || x.text);
    return row(parts);
  }
  fence(at) {
    const open = this.delim(), list = [];
    if (++this.depth > DEEP) { this.depth--; this.fail('括號包太多層了'); this.i = this.s.length; return { t: 'row', list: [] }; }
    const stop = () => this.s[this.i] === '\\' && /^(?:right|middle)$/.test(this.command() || '');
    for (;;) {
      list.push(this.list(stop));
      if (stop() && this.command() === 'middle') { this.i += 7; list.push({ t: 'sym', ch: this.delim(), kind: 'mo', cls: 'rel', stretch: true, mid: true }); continue; }
      if (this.s[this.i] === '&') { this.fail('\\left 和 \\right 要在同一格裡'); this.i++; continue; }
      if (this.s[this.i] === '\\' && this.s[this.i + 1] === '\\') { this.fail('\\left 和 \\right 要在同一行裡'); this.i += 2; continue; }
      break;
    }
    this.depth--;
    if (stop()) { this.i += 6; return { t: 'fence', open, close: this.delim(), e: row(list) }; }
    this.fail('有 \\left 沒有 \\right', at);
    return { t: 'fence', open, close: '', e: row(list) };
  }
  env(at) {
    const full = this.raw().trim(), name = full.replace(/\*$/, ''), pair = ENVS[name];
    if (!pair) this.fail(`看不懂 ${full} 這種排法`, at);
    let align = [];
    if (name === 'array' || name === 'subarray' || name === 'alignat') { if (this.peek() === '[') this.option(); align = [...this.raw().replace(/@\{[^}]*\}|\|/g, '')].filter((c) => /[lcr]/.test(c)); }
    if (++this.depth > DEEP) { this.depth--; this.fail('括號包太多層了'); this.i = this.s.length; return { t: 'row', list: [] }; }
    const stop = () => this.s[this.i] === '\\' && this.command() === 'end', rows = this.rows(stop, /^gather|^multline/.test(name) ? 'gathered' : '');
    this.depth--;
    if (stop()) { this.i += 4; const end = this.raw().trim(); if (end !== full) this.fail(`\\begin{${full}} 和 \\end{${end}} 不一樣`, at); } else this.fail(`\\begin{${full}} 沒有對應的 \\end`, at);
    const body = /^(?:equation|displaymath|math)$/.test(name) && rows.length === 1 && rows[0].length === 1 ? rows[0][0] : { t: 'table', env: name, rows, align };
    return pair && (pair[0] || pair[1]) ? { t: 'fence', open: pair[0], close: pair[1], e: body } : body;
  }
}
const empty = (n) => n.t === 'row' && n.list.every(empty);
// \ce{2H2 + O2 -> 2H2O}：化學式的數字變下標、電荷變上標、箭頭
const chem = (s) => s.replace(/[A-Z][a-z]?(?:[A-Z][a-z]?)*/g, '\\mathrm{$&}').replace(/([A-Za-z)\]}])(\d+)/g, '$1_{$2}').replace(/\^\{?([\d+-]+)\}?/g, '^{$1}').replace(/([A-Za-z)}\]])([+-])(?=\s|$|\))/g, '$1^{$2}')
  .replace(/<=>/g, ' \\rightleftharpoons ').replace(/<->/g, ' \\leftrightarrow ').replace(/->\[([^\]]*)\]/g, ' \\xrightarrow{$1} ').replace(/->/g, ' \\rightarrow ').replace(/<-/g, ' \\leftarrow ');

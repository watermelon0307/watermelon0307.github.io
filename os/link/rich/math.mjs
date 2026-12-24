// LaTeX 的常用部分 → MathML。瀏覽器本來就會排 MathML，不用載字型和套件。
//
//   tex('\\frac{1}{2}') → 樹（[標籤, 屬性, 孩子或字]）；有一個指令看不懂、括號沒關好 → null，呼叫的地方把原文照樣放上去
//   check(字) → { tree, error }：公式編輯器用，error 是一句中文      math(樹, { display, src }) → <math> 節點
//   xml(樹) → 字串，只給測試看。字永遠是文字節點，屬性只來自這個檔案裡的表。
const pairs = (t) => new Map(t.trim().split(/\s+/).reduce((o, x, i, a) => (i % 2 ? o : [...o, [x, a[i + 1]]]), []));
const GREEK = pairs('alpha α beta β gamma γ delta δ epsilon ϵ varepsilon ε zeta ζ eta η theta θ vartheta ϑ iota ι kappa κ varkappa ϰ lambda λ mu μ nu ν xi ξ omicron ο pi π varpi ϖ rho ρ varrho ϱ sigma σ varsigma ς tau τ upsilon υ phi ϕ varphi φ chi χ psi ψ omega ω');
const UPPER = pairs('Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Upsilon Υ Phi Φ Psi Ψ Omega Ω');
const SIGN = pairs('infty ∞ partial ∂ nabla ∇ emptyset ∅ varnothing ∅ hbar ℏ ell ℓ Re ℜ Im ℑ aleph ℵ wp ℘ angle ∠ measuredangle ∡ triangle △ square □ blacksquare ■ diamond ⋄ forall ∀ exists ∃ nexists ∄ top ⊤ bot ⊥ degree ° checkmark ✓ prime ′ imath ı jmath ȷ flat ♭ natural ♮ sharp ♯ ldots … dots … dotsc … dotsb ⋯ cdots ⋯ vdots ⋮ ddots ⋱ % % $ $ # # & & _ _');
const BIN = pairs('times × div ÷ cdot ⋅ pm ± mp ∓ ast ∗ star ⋆ circ ∘ bullet ∙ oplus ⊕ ominus ⊖ otimes ⊗ oslash ⊘ odot ⊙ wedge ∧ land ∧ vee ∨ lor ∨ cap ∩ cup ∪ uplus ⊎ sqcap ⊓ sqcup ⊔ setminus ∖ smallsetminus ∖ backslash ∖ amalg ⨿ dagger † ddagger ‡ triangleleft ◁ triangleright ▷ neg ¬ lnot ¬');
const REL = pairs('le ≤ leq ≤ ge ≥ geq ≥ leqslant ⩽ geqslant ⩾ ne ≠ neq ≠ approx ≈ equiv ≡ sim ∼ simeq ≃ cong ≅ propto ∝ ll ≪ gg ≫ lt < gt > prec ≺ succ ≻ preceq ⪯ succeq ⪰ subset ⊂ supset ⊃ subseteq ⊆ supseteq ⊇ subsetneq ⊊ supsetneq ⊋ nsubseteq ⊈ nsupseteq ⊉ in ∈ notin ∉ ni ∋ perp ⊥ parallel ∥ nparallel ∦ mid ∣ nmid ∤ vdash ⊢ dashv ⊣ models ⊨ vDash ⊨ asymp ≍ doteq ≐ triangleq ≜ coloneqq ≔ lesssim ≲ gtrsim ≳ because ∵ therefore ∴ colon : to → rightarrow → leftarrow ← gets ← leftrightarrow ↔ Rightarrow ⇒ Leftarrow ⇐ Leftrightarrow ⇔ iff ⟺ implies ⟹ impliedby ⟸ mapsto ↦ longmapsto ⟼ longrightarrow ⟶ longleftarrow ⟵ longleftrightarrow ⟷ Longrightarrow ⟹ Longleftarrow ⟸ Longleftrightarrow ⟺ uparrow ↑ downarrow ↓ updownarrow ↕ Uparrow ⇑ Downarrow ⇓ Updownarrow ⇕ nearrow ↗ searrow ↘ swarrow ↙ nwarrow ↖ hookrightarrow ↪ hookleftarrow ↩ rightharpoonup ⇀ rightharpoondown ⇁ leftharpoonup ↼ rightleftharpoons ⇌ leadsto ⇝ nrightarrow ↛ nleftarrow ↚');
const BIG = pairs('sum ∑ prod ∏ coprod ∐ bigcup ⋃ bigcap ⋂ bigoplus ⨁ bigotimes ⨂ bigodot ⨀ bigvee ⋁ bigwedge ⋀ biguplus ⨄ bigsqcup ⨆');
const INT = pairs('int ∫ iint ∬ iiint ∭ oint ∮ oiint ∯');
const FN = new Set('sin cos tan cot sec csc sinh cosh tanh coth arcsin arccos arctan ln log lg exp arg dim ker hom deg sgn'.split(' '));
const LIM = new Map([...'lim max min sup inf det gcd Pr'.split(' ').map((x) => [x, x]), ['limsup', 'lim sup'], ['liminf', 'lim inf'], ['argmax', 'arg max'], ['argmin', 'arg min']]);
const HAT = pairs('hat ^ widehat ^ bar ¯ overline ‾ vec → dot ˙ ddot ¨ dddot ⃛ tilde ~ widetilde ~ acute ´ grave ` check ˇ breve ˘ mathring ˚ overrightarrow → overleftarrow ← overleftrightarrow ↔');
const LONG = new Set(['widehat', 'widetilde', 'overline', 'overrightarrow', 'overleftarrow', 'overleftrightarrow']);
const GAP = new Map([[',', .1667], ['thinspace', .1667], [':', .2222], ['>', .2222], [';', .2778], [' ', .25], ['enspace', .5], ['quad', 1], ['qquad', 2], ['!', 0], ['negthinspace', 0]]);
const FENCE = pairs('( ( ) ) [ [ ] ] | | / / . . < ⟨ > ⟩ { { } } langle ⟨ rangle ⟩ lvert | rvert | vert | lVert ‖ rVert ‖ Vert ‖ lfloor ⌊ rfloor ⌋ lceil ⌈ rceil ⌉ lbrace { rbrace } lbrack [ rbrack ] backslash \\ uparrow ↑ downarrow ↓ updownarrow ↕ Uparrow ⇑ Downarrow ⇓');
const NOT = pairs('= ≠ < ≮ > ≯ ∈ ∉ ∋ ∌ ⊂ ⊄ ⊃ ⊅ ⊆ ⊈ ⊇ ⊉ ≡ ≢ ≤ ≰ ≥ ≱ ∼ ≁ ≈ ≉ ≅ ≇ ∣ ∤ ∥ ∦ ∃ ∄ → ↛ ← ↚ ⇒ ⇏ ⇐ ⇍ ⇔ ⇎ ⊢ ⊬ ⊨ ⊭');
const FONT = { mathrm: 'rm', mathnormal: '', mathit: 'it', mathbf: 'bf', boldsymbol: 'bi', bm: 'bi', mathsf: 'sf', mathtt: 'tt', mathbb: 'bb', mathcal: 'cal', mathscr: 'cal', mathfrak: 'frak' };
const TEXT = { text: '', textrm: '', mbox: '', textnormal: '', textbf: 'ri-mb', textit: 'ri-mi', texttt: 'ri-mt' };
const MATRIX = { matrix: ['', ''], smallmatrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''], rcases: ['', '}'], array: ['', ''] };
const LINES = new Set(['aligned', 'align', 'align*', 'split', 'gathered', 'gather', 'gather*', 'equation', 'equation*']);
const UPRIGHT = { mathvariant: 'normal' }, FLAT = { stretchy: 'false' }, TIGHT = { lspace: '0', rspace: '0' };
/** 直接打 ≤、π、→ 也認得 */
const TYPED = new Map([...[...GREEK.values()].map((c) => [c, ['mi', 'ord']]), ...[...UPPER.values()].map((c) => [c, ['mi', 'ord', UPRIGHT]]), ...[...SIGN.values()].map((c) => [c, ['mi', 'ord', UPRIGHT]]), ...[...BIN.values()].map((c) => [c, ['mo', 'op']]), ...[...REL.values()].map((c) => [c, ['mo', 'rel']]), ['·', ['mo', 'op']], ['√', ['mo', 'ord']]]);
// 空心、花體、哥德體：大部分連號，幾個字早就在別的地方，要另外查
const ODD = { bb: { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }, cal: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }, frak: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' } }, FROM = { bb: [0x1d538, 0x1d552, 0x1d7d8], cal: [0x1d49c, 0x1d4b6], frak: [0x1d504, 0x1d51e] };
const styled = (c, f) => { if (!FROM[f]) return c; if (ODD[f][c]) return ODD[f][c]; const n = c.charCodeAt(0), [A, a, d] = FROM[f]; return n > 64 && n < 91 ? String.fromCodePoint(A + n - 65) : n > 96 && n < 123 ? String.fromCodePoint(a + n - 97) : n > 47 && n < 58 && d ? String.fromCodePoint(d + n - 48) : c; };
const CLASS = { bf: 'ri-mb', bi: 'ri-mb ri-mi', sf: 'ri-ms', tt: 'ri-mt' };
const HAN = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\u3000-\u30ff\uff00-\uffef]/, ABC = /[A-Za-z]/;

class Bad extends Error {}
const bad = (m) => { throw new Bad(m); };
/** 節點記一個種類（ord op rel open close punct fn big space），排間隔用 */
const as = (c, n, o) => Object.assign(n, { c }, o);
const box = (k) => (k.length === 1 ? k[0] : as('ord', ['mrow', null, k]));
const gap = (n) => as('space', ['mspace', { width: n + 'em' }, []]);
const fence = (c, form, more) => (c === '.' ? null : as(form === 'prefix' ? 'open' : form === 'postfix' ? 'close' : 'rel', ['mo', { stretchy: 'true', fence: 'true', form, ...(form === 'infix' ? { lspace: '0.2em', rspace: '0.2em' } : TIGHT), ...more }, c]));

function read(s) {
  let i = 0, seen = 0, deep = 0, font = '', stop = () => false;
  const space = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const word = (w) => s.startsWith('\\' + w, i) && !ABC.test(s[i + 1 + w.length] || '');
  const letter = (c) => { const cls = CLASS[font]; if (font === 'rm') return ['mi', UPRIGHT, c]; if (cls) return ['mi', font === 'bi' ? { class: cls } : { ...UPRIGHT, class: cls }, c]; const x = styled(c, font); return ['mi', x === c ? null : UPRIGHT, x]; };
  /** 到 end() 為止的一串 */
  const row = (end) => {
    if (++deep > 40) bad('括號太多層'); const was = stop, out = []; stop = end; let prev = null;
    for (;;) {
      space(); if (i >= s.length || end()) break; const n = scripts(atom()); if (!n) continue;
      if (n.c !== 'space') {
        // sin x、2 sin x 中間要有一點縫；x = −1 的負號要貼著 1
        if (prev && ((prev.c === 'fn' && /^(ord|fn|big)$/.test(n.c)) || (n.c === 'fn' && /^(ord|close)$/.test(prev.c)))) out.push(gap(.1667));
        if (n.sign && (!prev || !/^(ord|close)$/.test(prev.c))) n[1] = { ...n[1], form: 'prefix' };
        prev = n;
      } else prev = prev && prev.c === 'fn' ? { c: 'space' } : prev;
      out.push(n);
    }
    stop = was; deep--; return out;
  };
  const group = () => { i++; const k = row(() => s[i] === '}'); if (s[i] !== '}') bad('有一個 { 沒有關'); i++; return box(k); };
  const raw = () => { space(); if (s[i] !== '{') bad('這裡要用 { } 包起來'); let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) break; } if (j >= s.length) bad('有一個 { 沒有關'); const t = s.slice(i + 1, j); i = j + 1; return t; };
  /** 指令後面的一份：{…} 或一個字。many：x^10 當成 10 次方，打的人都是這個意思 */
  const arg = (many) => {
    space(); if (i >= s.length || s[i] === '}' || s[i] === '&') bad('後面少了東西'); if (s[i] === '{') return group(); const c = s[i];
    if (/\d/.test(c)) { const t = many ? /^\d+/.exec(s.slice(i, i + 20))[0] : c; i += t.length; return as('ord', ['mn', null, t]); }
    if (c === '^' || c === '_') bad('後面少了東西'); return atom();
  };
  const scripts = (n) => {
    if (!n || n.c === 'space') return n; let sup = null, sub = null, marks = 0;
    for (;;) {
      const at = i; space();
      if (s[i] === "'") { marks++; i++; } else if (s[i] === '^') { i++; if (sup) bad('同一個字有兩個上標，用 { } 分開'); sup = arg(true); } else if (s[i] === '_') { i++; if (sub) bad('同一個字有兩個下標，用 { } 分開'); sub = arg(true); }
      else if (word('limits')) { i += 7; n.lim = true; if (n[0] === 'mo') n[1] = { ...n[1], movablelimits: 'false' }; } else if (word('nolimits')) { i += 9; n.lim = false; } else { i = at; break; }
    }
    if (marks) { const p = ['mo', TIGHT, '′'.repeat(marks)]; sup = sup ? box([p, sup]) : p; }
    if (!sub && !sup) return n; const t = n.lim ? ['munder', 'mover', 'munderover'] : ['msub', 'msup', 'msubsup'];
    return as(n.c, [sub && sup ? t[2] : sub ? t[0] : t[1], null, [n, sub, sup].filter(Boolean)]);
  };
  const delim = () => { space(); const m = /^(?:\\([A-Za-z]+|[{}|])|([()[\]|/.<>]))/.exec(s.slice(i, i + 16)); if (!m) bad('\\left、\\right 後面要接括號'); i += m[0].length; if (m[1] === '|') return '‖'; return FENCE.get(m[1] ?? m[2]) ?? bad('看不懂 \\' + m[1]); };
  /** 矩陣、對齊：& 分欄、\\ 換列 */
  const lines = (end) => {
    const rows = [[]];
    for (;;) {
      while (word('hline')) i += 6; rows[rows.length - 1].push(box(row(() => s[i] === '&' || s.startsWith('\\\\', i) || word('hline') || end())));
      if (s[i] === '&') i++; else if (s.startsWith('\\\\', i)) { i += 2; const m = /^\s*\[[^\]]{0,12}\]/.exec(s.slice(i, i + 20)); if (m) i += m[0].length; rows.push([]); space(); } else if (word('hline')) i += 6; else break;
    }
    const z = rows[rows.length - 1]; if (rows.length > 1 && z.length === 1 && z[0][0] === 'mrow' && !z[0][2].length) rows.pop(); return rows;
  };
  const grid = (rows, side, at) => as('ord', ['mtable', at, rows.map((r) => ['mtr', null, r.map((c, n) => ['mtd', side(n) ? { class: side(n) } : null, [c]])])]);
  const pair = (n) => (n % 2 ? 'ri-ml' : 'ri-mr');
  const env = () => {
    const name = raw(), m = MATRIX[name]; if (!m && !LINES.has(name)) bad('看不懂 \\begin{' + name + '}');
    const spec = name === 'array' ? [...raw().replace(/[^lcr]/g, '')] : null, rows = lines(() => word('end')); if (!word('end')) bad('\\begin{' + name + '} 沒有收尾'); i += 4; if (raw() !== name) bad('\\begin{' + name + '} 沒有收尾');
    if (!m) return grid(rows, /^gather|^equation/.test(name) ? () => '' : pair, { displaystyle: 'true' });
    const t = grid(rows, spec ? (n) => (spec[n] === 'l' ? 'ri-ml' : spec[n] === 'r' ? 'ri-mr' : '') : /cases/.test(name) ? () => 'ri-ml' : () => '', name === 'smallmatrix' ? { class: 'ri-mx' } : null);
    return m[0] || m[1] ? as('ord', ['mrow', null, [m[0] && fence(m[0], 'prefix'), t, m[1] && fence(m[1], 'postfix')].filter(Boolean)]) : t;
  };
  const accent = (x, c, wide, tag = 'mover') => as('ord', [tag, tag === 'mover' ? { accent: 'true' } : { accentunder: 'true' }, [x, ['mo', { stretchy: wide ? 'true' : 'false' }, c]]]);
  const command = () => {
    const m = /^\\([A-Za-z]+|[\s\S])/.exec(s.slice(i, i + 40)); if (!m) bad('最後多了一個 \\'); const n = m[1]; i += m[0].length; let c;
    if ((c = GREEK.get(n))) return as('ord', ['mi', CLASS[font] ? { class: CLASS[font] } : null, c]);
    if ((c = UPPER.get(n))) return as('ord', ['mi', font === 'it' ? null : CLASS[font] ? { ...UPRIGHT, class: CLASS[font] } : UPRIGHT, c]);
    if (GAP.has(n)) return GAP.get(n) ? gap(GAP.get(n)) : null;
    if ((c = SIGN.get(n))) return as('ord', ['mi', UPRIGHT, c]);
    if ((c = BIN.get(n))) return as('op', ['mo', null, c], { sign: /[±∓¬]/.test(c) });
    if ((c = REL.get(n))) return as('rel', ['mo', /[∣∥↑↓↕⇑⇓⇕]/.test(c) ? { ...FLAT, lspace: '0.28em', rspace: '0.28em' } : null, c]);
    if ((c = BIG.get(n))) return as('big', ['mo', { movablelimits: 'true' }, c], { lim: true });
    if ((c = INT.get(n))) return as('big', ['mo', null, c]);
    if (FN.has(n)) return as('fn', ['mi', null, n]);
    if ((c = LIM.get(n))) return as('fn', ['mo', { movablelimits: 'true', form: 'prefix', ...TIGHT }, c], { lim: true });
    if ((c = HAT.get(n))) return accent(arg(), c, LONG.has(n));
    if (n in FONT) { const was = font; font = FONT[n]; const x = arg(); font = was; return as('ord', x); }
    if (n in TEXT) { const t = raw(); return as('ord', ['mtext', TEXT[n] ? { class: TEXT[n] } : null, t.replace(/^\s+|\s+$/g, '\u00a0')]); }
    if ((c = { frac: null, dfrac: 'true', tfrac: 'false', cfrac: 'true' }[n]) !== undefined) { const f = ['mfrac', null, [arg(), arg()]]; return as('ord', c ? ['mstyle', { displaystyle: c, scriptlevel: '0' }, [f]] : f); }
    if (n === 'binom' || n === 'dbinom' || n === 'tbinom') return as('ord', ['mrow', null, [fence('(', 'prefix'), ['mfrac', { linethickness: '0' }, [arg(), arg()]], fence(')', 'postfix')]]);
    if (n === 'sqrt') { space(); if (s[i] !== '[') return as('ord', ['msqrt', null, [arg()]]); i++; const k = box(row(() => s[i] === ']')); if (s[i] !== ']') bad('根號的 [ 沒有關'); i++; return as('ord', ['mroot', null, [arg(), k]]); }
    if (n === 'left') { const out = [fence(delim(), 'prefix')]; for (;;) { out.push(...row(() => word('right') || word('middle'))); if (word('middle')) { i += 7; out.push(fence(delim(), 'infix')); } else if (word('right')) { i += 6; out.push(fence(delim(), 'postfix')); break; } else bad('\\left 沒有對應的 \\right'); } return as('ord', ['mrow', null, out.filter(Boolean)]); }
    if (n === 'right') bad('\\right 前面沒有 \\left');
    if ((c = /^(big|Big|bigg|Bigg)([lrm]?)$/.exec(n))) { const z = { big: 1.2, Big: 1.8, bigg: 2.4, Bigg: 3 }[c[1]] + 'em'; return fence(delim(), c[2] === 'r' ? 'postfix' : c[2] === 'm' ? 'infix' : 'prefix', { minsize: z, maxsize: z }); }
    if (n === 'begin') return env(); if (n === 'end') bad('\\end 前面沒有 \\begin');
    if (n === 'operatorname') { const lim = s[i] === '*'; if (lim) i++; const t = raw().replace(/\\[,; ]|\s+/g, ' ').trim(); if (!/^[A-Za-z0-9 -]{1,24}$/.test(t)) bad('\\operatorname 裡只能放英文'); return as('fn', lim ? ['mo', { movablelimits: 'true', form: 'prefix', ...TIGHT }, t] : ['mi', t.length > 1 ? null : UPRIGHT, t], { lim }); }
    if (n === 'underline') return accent(arg(), '‾', true, 'munder');
    if (n === 'underbrace') return as('ord', ['munder', null, [arg(), ['mo', { stretchy: 'true' }, '⏟']]], { lim: true });
    if (n === 'overbrace') return as('ord', ['mover', null, [arg(), ['mo', { stretchy: 'true' }, '⏞']]], { lim: true });
    if (n === 'overset' || n === 'stackrel' || n === 'underset') { const a = arg(), x = arg(); return as(x.c || 'ord', [n === 'underset' ? 'munder' : 'mover', null, [x, a]]); }
    if (n === 'xrightarrow' || n === 'xleftarrow') { space(); let low = null; if (s[i] === '[') { i++; low = box(row(() => s[i] === ']')); if (s[i] !== ']') bad('[ 沒有關'); i++; } const pad = (x) => ['mrow', null, [gap(.4), x, gap(.4)]], up = pad(arg()), a = ['mo', { stretchy: 'true' }, n === 'xrightarrow' ? '→' : '←']; return as('rel', low ? ['munderover', null, [a, pad(low), up]] : ['mover', null, [a, up]]); }
    if (n === 'not') { space(); const x = atom(), t = typeof x?.[2] === 'string' ? x[2] : bad('\\not 後面要接符號'); return as('rel', ['mo', null, NOT.get(t) || t + '\u0338']); }
    if (n === 'substack') { space(); if (s[i] !== '{') bad('\\substack 後面要用 { }'); i++; const g = grid(lines(() => s[i] === '}'), () => '', { class: 'ri-mx' }); if (s[i] !== '}') bad('有一個 { 沒有關'); i++; return g; }
    if (n === 'bmod' || n === 'mod') return as('op', ['mo', { lspace: '0.25em', rspace: '0.25em' }, 'mod']);
    if (n === 'pmod') return as('ord', ['mrow', null, [gap(.5), ['mo', FLAT, '('], ['mi', null, 'mod'], gap(.33), arg(), ['mo', FLAT, ')']]]);
    if (n === 'boxed') return as('ord', ['mrow', { class: 'ri-mbx' }, [arg()]]);
    if (/^(display|text|script)style$/.test(n)) return as('ord', ['mstyle', n === 'scriptstyle' ? { displaystyle: 'false', scriptlevel: '1' } : { displaystyle: String(n[0] === 'd'), scriptlevel: '0' }, row(stop)]);
    if (n === '{' || n === '}') return as(n === '{' ? 'open' : 'close', ['mo', { ...FLAT, form: n === '{' ? 'prefix' : 'postfix' }, n]);
    if (n === '|') return as('ord', ['mo', { ...FLAT, ...TIGHT }, '‖']);
    if (FENCE.has(n)) { const x = FENCE.get(n), l = /[⟨⌊⌈{[]/.test(x) || n[0] === 'l'; return as(l ? 'open' : 'close', ['mo', { ...FLAT, form: l ? 'prefix' : 'postfix', ...TIGHT }, x]); }
    return bad('看不懂 \\' + n);
  };
  const atom = () => {
    if (++seen > 1500) bad('公式太長了'); const c = s[i];
    if (c === '{') return as('ord', group()); if (c === '\\') return command(); if (c === '}') bad('多了一個 }'); if (c === '&') bad('& 只能用在矩陣和對齊裡'); if (c === '^' || c === '_') return as('ord', ['mrow', null, []]);
    let m = /^(?:\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(i, i + 40)); if (m) { i += m[0].length; return as('ord', ['mn', CLASS[font] ? { class: CLASS[font] } : null, font === 'bb' ? [...m[0]].map((x) => styled(x, 'bb')).join('') : m[0]]); }
    if (ABC.test(c)) { if (font === 'rm' || font === 'sf' || font === 'tt') { m = /^[A-Za-z]+/.exec(s.slice(i)); i += m[0].length; return as('ord', letter(m[0])); } i++; return as('ord', letter(c)); }
    if (HAN.test(c)) { let j = i; while (j < s.length && HAN.test(s[j])) j++; const t = s.slice(i, j); i = j; return as('ord', ['mtext', null, t]); }
    const full = String.fromCodePoint(s.codePointAt(i)); i += full.length;
    if (c === '+') return as('op', ['mo', null, '+'], { sign: true }); if (c === '-' || c === '−') return as('op', ['mo', null, '−'], { sign: true }); if (c === '*') return as('op', ['mo', null, '∗']);
    if (c === '=' || c === '<' || c === '>' || c === ':') return as('rel', ['mo', null, c]); if (c === ',' || c === ';') return as('punct', ['mo', { separator: 'true', lspace: '0', rspace: '0.1667em' }, c]);
    if (c === '(' || c === '[') return as('open', ['mo', { ...FLAT, form: 'prefix' }, c]); if (c === ')' || c === ']') return as('close', ['mo', { ...FLAT, form: 'postfix' }, c]);
    if (c === '|' || c === '/') return as('ord', ['mo', { ...FLAT, ...TIGHT }, c]); if (c === '!') return as('close', ['mo', { form: 'postfix', ...TIGHT }, '!']); if (c === '~') return gap(.33); if (c === "'") { i--; return as('ord', ['mrow', null, []]); }
    const t = TYPED.get(full); if (t) return as(t[1], [t[0], t[2] || null, full]); if (BIGS.has(full)) return as('big', ['mo', { movablelimits: 'true' }, full], { lim: true });
    return as('ord', ['mi', UPRIGHT, full]);
  };
  const rows = lines(() => false); if (i < s.length) bad(s[i] === '}' ? '多了一個 }' : '看不懂「' + s[i] + '」');
  if (rows.length === 1 && rows[0].length === 1) return rows[0][0]; if (rows.length === 1) bad('& 只能用在矩陣和對齊裡');
  return grid(rows, rows.some((r) => r.length > 1) ? pair : () => '', { displaystyle: 'true' });   // 直接打 \\ 換行也可以
}
const BIGS = new Set(BIG.values());
const kept = new Map();
/** { tree, error }；error 是給人看的一句話 */
export function check(src) {
  const s = String(src ?? '').trim(); if (!s) return { tree: null, error: '' }; if (s.length > 2000) return { tree: null, error: '公式太長了' };
  const hit = kept.get(s); if (hit) return hit; let r;
  try { r = { tree: read(s), error: '' }; } catch (e) { if (!(e instanceof Bad) && !(e instanceof RangeError)) throw e; r = { tree: null, error: e instanceof Bad ? e.message : '公式太長了' }; }
  kept.set(s, r); if (kept.size > 200) kept.delete(kept.keys().next().value); return r;
}
export const tex = (src) => check(src).tree;

const NS = 'http://www.w3.org/1998/Math/MathML';
function make([tag, at, kids]) {
  const el = document.createElementNS(NS, tag); for (const k in at) el.setAttribute(k, at[k]);
  if (typeof kids === 'string') el.textContent = kids; else for (const k of kids) el.append(make(k)); return el;
}
/** 畫成節點。display＝自成一行（大一點、上下限放在上下面）；src 是原文，讀屏和複製用 */
/** 上標的上標本來就小，字級的檢查跳過它；整條公式唸得出來的是 alttext */
export function math(tree, { display = false, src = '' } = {}) { return make(['math', { display: display ? 'block' : 'inline', 'data-audit': 'off', ...(src && { alttext: src }) }, [tree]]); }
export const xml = ([tag, at, kids]) => '<' + tag + Object.entries(at || {}).map(([k, v]) => ` ${k}="${v}"`).join('') + '>' + (typeof kids === 'string' ? kids : kids.map(xml).join('')) + '</' + tag + '>';

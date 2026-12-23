// MathML → LaTeX。網頁、EPUB、Word 裡的算式常常只有 MathML，筆記的數學區塊存的是 LaTeX。
// 收常見的高中到大學算式；遇到不認得的標籤就寫出裡面的內容，不讓整條算式消失。
import { find, textOf } from './html-parse.mjs';

const OPS = {
  '×': '\\times ', '÷': '\\div ', '±': '\\pm ', '∓': '\\mp ', '·': '\\cdot ', '⋅': '\\cdot ', '∗': '*', '−': '-', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '≡': '\\equiv ', '∼': '\\sim ', '≅': '\\cong ', '∝': '\\propto ',
  '∞': '\\infty ', '∂': '\\partial ', '∇': '\\nabla ', '∑': '\\sum ', '∏': '\\prod ', '∫': '\\int ', '∬': '\\iint ', '∭': '\\iiint ', '∮': '\\oint ', '√': '\\surd ', '→': '\\to ', '←': '\\leftarrow ', '↔': '\\leftrightarrow ', '⇒': '\\Rightarrow ', '⇐': '\\Leftarrow ', '⇔': '\\Leftrightarrow ', '↦': '\\mapsto ',
  '∈': '\\in ', '∉': '\\notin ', '∋': '\\ni ', '⊂': '\\subset ', '⊆': '\\subseteq ', '⊃': '\\supset ', '⊇': '\\supseteq ', '∪': '\\cup ', '∩': '\\cap ', '∅': '\\emptyset ', '∀': '\\forall ', '∃': '\\exists ', '¬': '\\neg ', '∧': '\\land ', '∨': '\\lor ', '⊕': '\\oplus ', '⊗': '\\otimes ', '⊥': '\\perp ', '∥': '\\parallel ', '∠': '\\angle ', '△': '\\triangle ',
  '…': '\\ldots ', '⋯': '\\cdots ', '⋮': '\\vdots ', '⋱': '\\ddots ', '′': "'", '″': "''", '∘': '\\circ ', '°': '^\\circ ', '⟨': '\\langle ', '⟩': '\\rangle ', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ', '‖': '\\| ', '{': '\\{', '}': '\\}', '%': '\\%', '&': '\\&', '#': '\\#', '$': '\\$', '_': '\\_',
  ℝ: '\\mathbb{R}', ℕ: '\\mathbb{N}', ℤ: '\\mathbb{Z}', ℚ: '\\mathbb{Q}', ℂ: '\\mathbb{C}', ℏ: '\\hbar ', ℓ: '\\ell ', ℵ: '\\aleph ',
  '\u2061': '', '\u2062': '', '\u2063': '', '\u2064': '', '\u200B': '', '\u200A': '', '\u2009': '\\,', '\u2006': '\\,', '\u2005': '\\;', '\u2004': '\\;', '\u2002': '\\enspace ', '\u2003': '\\quad ', '\u00A0': '\\ '
};
'alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π varpi:ϖ rho:ρ varrho:ϱ sigma:σ varsigma:ς tau:τ upsilon:υ phi:ϕ varphi:φ chi:χ psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω'
  .split(' ').forEach((x) => { const [name, ch] = x.split(':'); OPS[ch] = '\\' + name + ' '; });
export const TEX_ACCENT = { '¯': 'bar', '‾': 'overline', '―': 'overline', '→': 'vec', '⃗': 'vec', '^': 'hat', 'ˆ': 'hat', '~': 'tilde', '˜': 'tilde', '˙': 'dot', '¨': 'ddot', '\u0302': 'hat', '\u0303': 'tilde', '\u0304': 'bar', '\u0305': 'bar', '\u0301': 'acute', '\u0300': 'grave', '\u030A': 'mathring', '\u20DB': 'dddot', '\u20D6': 'overleftarrow', '\u20E1': 'overleftrightarrow', '´': 'acute', '`': 'grave', '˘': 'breve', 'ˇ': 'check', '˚': 'mathring', '←': 'overleftarrow', '↔': 'overleftrightarrow', '\u0307': 'dot', '\u0308': 'ddot', '\u20D7': 'vec', '\u030C': 'check', '\u0306': 'breve', '⏞': 'overbrace', '⏟': 'underbrace', '_': 'underline' };
export const TEX_FUNCS = new Set('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln lg exp lim max min sup inf det dim ker gcd deg arg Pr'.split(' '));
const BIG = /\\(?:sum|prod|int|iint|iiint|oint|lim|max|min|sup|inf)\s*$/;

export const texChar = (s) => [...String(s)].map((c) => OPS[c] ?? c).join('');
const kids = (n) => (n.children || []).filter((c) => c.tag || c.text.trim());
const row = (n) => kids(n).map(tex).join('');
const group = (s) => { const t = s.trim(); return t.length === 1 || /^\\[A-Za-z]+$/.test(t) ? t : '{' + t + '}'; };
export const texBase = (s) => (/^(?:[A-Za-z0-9)\]|]|\\[A-Za-z]+|\\right.)$/.test(s.trim()) || BIG.test(s) ? s.trim() : '{' + s.trim() + '}');
export const texScript = (mark, s) => (s.trim() ? mark + group(s) : '');
const nameOf = (n) => n.tag?.replace(/^\w+:/, '');

function tex(n) {
  if (!n.tag) return texChar(n.text.trim());
  const k = kids(n), a = n.attrs || {};
  switch (nameOf(n)) {
    case 'mi': { const t = textOf(n).trim(); return TEX_FUNCS.has(t) ? '\\' + t + ' ' : t.length > 1 && /^[A-Za-z]+$/.test(t) ? `\\mathrm{${t}}` : /bold/.test(a.mathvariant || '') ? `\\mathbf{${texChar(t)}}` : /double-struck/.test(a.mathvariant || '') ? `\\mathbb{${t}}` : texChar(t); }
    case 'mn': return texChar(textOf(n).trim());
    case 'mo': { const t = textOf(n).trim(); return TEX_FUNCS.has(t) ? '\\' + t + ' ' : texChar(t); }
    case 'mtext': { const t = textOf(n); return t.trim() ? `\\text{${t.replace(/[\\{}$%#&_^~]/g, ' ')}}` : '\\ '; }
    case 'ms': return `\\text{"${textOf(n)}"}`;
    case 'mspace': return '\\ ';
    case 'mfrac': return k.length < 2 ? row(n) : a.linethickness === '0' ? `\\binom{${tex(k[0])}}{${tex(k[1])}}` : `\\frac{${tex(k[0]).trim()}}{${tex(k[1]).trim()}}`;
    case 'msqrt': return `\\sqrt{${row(n).trim()}}`;
    case 'mroot': return k.length < 2 ? row(n) : `\\sqrt[${tex(k[1]).trim()}]{${tex(k[0]).trim()}}`;
    case 'msup': return k.length < 2 ? row(n) : /^'+$/.test(tex(k[1])) ? tex(k[0]) + tex(k[1]) : texBase(tex(k[0])) + texScript('^', tex(k[1]));
    case 'msub': return k.length < 2 ? row(n) : texBase(tex(k[0])) + texScript('_', tex(k[1]));
    case 'msubsup': case 'munderover': return k.length < 3 ? row(n) : texBase(tex(k[0])) + texScript('_', tex(k[1])) + texScript('^', tex(k[2]));
    case 'munder': case 'mover': return accent(n, k);
    case 'mmultiscripts': return k.length ? tex(k[0]) + (k[1] ? texScript('_', tex(k[1])) : '') + (k[2] ? texScript('^', tex(k[2])) : '') : '';
    case 'mfenced': return `\\left${texChar(a.open ?? '(') || '.'}${k.map(tex).join((a.separators ?? ',').trim()[0] || '')}\\right${texChar(a.close ?? ')') || '.'}`;
    case 'mtable': return `\\begin{matrix}${k.map(tex).join(' \\\\ ')}\\end{matrix}`;
    case 'mtr': case 'mlabeledtr': return k.map(tex).join(' & ');
    case 'semantics': return k[0] ? tex(k[0]) : '';
    case 'annotation': case 'annotation-xml': case 'mprescripts': case 'none': return '';
    case 'mphantom': return `\\phantom{${row(n)}}`;
    default: return row(n);
  }
}
function accent(n, k) {
  if (k.length < 2) return row(n);
  const under = nameOf(n) === 'munder', b = tex(k[0]), mark = textOf(k[1]).trim(), name = TEX_ACCENT[mark];
  if (name) return `\\${under && /line|bar/.test(name) ? 'underline' : name}{${b.trim()}}`;
  if (BIG.test(b)) return b.trim() + texScript(under ? '_' : '^', tex(k[1]));
  return `\\${under ? 'underset' : 'overset'}{${tex(k[1]).trim()}}{${b.trim()}}`;
}

// <math>（或外面包著 KaTeX、MathJax 的元素）→ LaTeX；原作者附的 LaTeX 最準，先用
export function mathToTex(node) {
  const note = find(node, (x) => /(?:^|:)annotation$/.test(x.tag) && /tex/i.test(x.attrs.encoding || ''));
  if (note) return textOf(note).trim().replace(/^\{\\displaystyle\s+([\s\S]*)\}$/, '$1').trim();
  const math = node.tag === 'math' ? node : find(node, (x) => nameOf(x) === 'math'), alt = math?.attrs.alttext;
  if (alt && /[\\^_]/.test(alt)) return alt.trim().replace(/^\{\\displaystyle\s+([\s\S]*)\}$/, '$1').trim();
  return math ? row(math).replace(/ {2,}/g, ' ').replace(/ +(?=[}^_])/g, '').trim() : '';
}

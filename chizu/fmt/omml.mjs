// Word 的算式（OMML）→ LaTeX
import { child, children, xmlText } from './xml.mjs';
import { texChar, texBase, texScript, TEX_FUNCS, TEX_ACCENT } from './mathml.mjs';

const prop = (n, name) => child(child(n, n.tag + 'Pr'), 'm:' + name)?.attrs['m:val'];
const on = (n, name) => { const el = child(child(n, n.tag + 'Pr'), 'm:' + name); return !!el && !/^(?:0|false|off)$/i.test(el.attrs['m:val'] ?? '1'); };
const part = (n, name) => row(child(n, 'm:' + name));
const row = (n) => children(n).map(tex).join('');
const DELIM = { '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '|', '‖': '\\|', '⟨': '\\langle ', '⟩': '\\rangle ', '〈': '\\langle ', '〉': '\\rangle ', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ', '': '.' };
const MATRIX = { '()': 'pmatrix', '[]': 'bmatrix', '{}': 'Bmatrix', '||': 'vmatrix', '‖‖': 'Vmatrix' };

export const ommlToTex = (n) => row(n).replace(/\s+/g, ' ').replace(/\s+([}\])^_,])/g, '$1').trim();

function tex(n) {
  switch (n.tag) {
    case 'm:r': case 'w:r': return runTex(n);
    case 'm:f': {
      const a = part(n, 'num').trim(), b = part(n, 'den').trim(), kind = prop(n, 'type');
      return kind === 'noBar' ? `{${a} \\atop ${b}}` : kind === 'lin' || kind === 'skw' ? `${texBase(a)}/${texBase(b)}` : `\\frac{${a}}{${b}}`;
    }
    case 'm:sSup': { const s = part(n, 'sup').trim(); return /^'+$/.test(s) ? part(n, 'e') + s : texBase(part(n, 'e')) + texScript('^', s); }
    case 'm:sSub': return texBase(part(n, 'e')) + texScript('_', part(n, 'sub'));
    case 'm:sSubSup': return texBase(part(n, 'e')) + texScript('_', part(n, 'sub')) + texScript('^', part(n, 'sup'));
    case 'm:sPre': return '{}' + texScript('_', part(n, 'sub')) + texScript('^', part(n, 'sup')) + part(n, 'e');
    case 'm:rad': { const d = on(n, 'degHide') ? '' : part(n, 'deg').trim(); return `\\sqrt${d ? `[${d}]` : ''}{${part(n, 'e').trim()}}`; }
    case 'm:nary': {
      const op = texChar(prop(n, 'chr') ?? '∫').trim(), low = on(n, 'subHide') ? '' : part(n, 'sub'), up = on(n, 'supHide') ? '' : part(n, 'sup');
      return op + texScript('_', low) + texScript('^', up) + ' ' + part(n, 'e');
    }
    case 'm:d': return fence(n);
    case 'm:func': { const f = part(n, 'fName').trim(); return (/^\\/.test(f) ? f : TEX_FUNCS.has(f) ? '\\' + f : f.length > 1 ? `\\operatorname{${f}}` : f) + ' ' + part(n, 'e'); }
    case 'm:limLow': return limit(n, '_', 'underset');
    case 'm:limUpp': return limit(n, '^', 'overset');
    case 'm:acc': { const c = prop(n, 'chr') ?? '\u0302', name = TEX_ACCENT[c]; return name ? `\\${name}{${part(n, 'e').trim()}}` : `\\overset{${texChar(c).trim()}}{${part(n, 'e').trim()}}`; }
    case 'm:bar': return `\\${prop(n, 'pos') === 'bot' ? 'underline' : 'overline'}{${part(n, 'e').trim()}}`;
    case 'm:groupChr': { const c = prop(n, 'chr') ?? '⏟', top = prop(n, 'pos') === 'top'; return '⏟⏞︸︷'.includes(c) ? `\\${top ? 'overbrace' : 'underbrace'}{${part(n, 'e').trim()}}` : `\\${top ? 'overset' : 'underset'}{${texChar(c).trim()}}{${part(n, 'e').trim()}}`; }
    case 'm:m': return `\\begin{matrix}${grid(n)}\\end{matrix}`;
    case 'm:eqArr': return `\\begin{aligned}${lines(n)}\\end{aligned}`;
    case 'm:borderBox': return `\\boxed{${part(n, 'e').trim()}}`;
    case 'm:box': case 'm:phant': return part(n, 'e');
    case 'm:t': return texChar(plainMath(xmlText(n)));
    case 'w:del': case 'w:moveFrom': case 'm:ctrlPr': case 'w:rPr': case 'm:rPr': return '';
    default: return /Pr$/.test(n.tag) ? '' : row(n);
  }
}
const grid = (n) => children(n, 'm:mr').map((r) => children(r, 'm:e').map((c) => row(c).trim()).join(' & ')).join(' \\\\ ');
const lines = (n) => children(n, 'm:e').map((e) => row(e).trim()).join(' \\\\ ');
function fence(n) {
  const a = prop(n, 'begChr') ?? '(', b = prop(n, 'endChr') ?? ')', parts = children(n, 'm:e'), only = parts.length === 1 ? children(parts[0]).filter((c) => !/Pr$/.test(c.tag)) : [];
  if (only.length === 1 && only[0].tag === 'm:m' && MATRIX[a + b]) return `\\begin{${MATRIX[a + b]}}${grid(only[0])}\\end{${MATRIX[a + b]}}`;
  if (only.length === 1 && only[0].tag === 'm:f' && prop(only[0], 'type') === 'noBar' && a + b === '()') return `\\binom{${part(only[0], 'num').trim()}}{${part(only[0], 'den').trim()}}`;
  if (only.length === 1 && only[0].tag === 'm:eqArr' && a === '{' && !b) return `\\begin{cases}${lines(only[0])}\\end{cases}`;
  const inner = parts.map((e) => row(e).trim()).join(` ${DELIM[prop(n, 'sepChr') ?? '|'] ?? '|'} `), d = (c) => DELIM[c] ?? texChar(c);
  return /\\(?:frac|sum|int|prod|begin|sqrt|over|under)|\^\{.{4}/.test(inner) || !a || !b ? `\\left${d(a)}${inner}\\right${d(b)}` : d(a) + inner + d(b);
}
function limit(n, mark, other) {
  const e = part(n, 'e').trim(), l = part(n, 'lim').trim(), name = TEX_FUNCS.has(e) ? '\\' + e : e;
  return /^\\(?:lim|max|min|sup|inf|sum|prod|underbrace|overbrace)/.test(name) ? name + texScript(mark, l) : `\\${other}{${l}}{${e}}`;
}
// 數學字母區的字（𝑥、𝐱）換回一般字母，粗體、空心字另外標
const plainMath = (s) => s.replace(/[\u{1D400}-\u{1D7FF}\u2102-\u2124]/gu, (c) => (/[ℂℕℚℝℤ]/.test(c) ? c : c.normalize('NFKC')));
function runTex(n) {
  const pr = child(n, 'm:rPr'), raw = children(n).filter((c) => c.tag === 'm:t' || c.tag === 'w:t').map(xmlText).join(''), text = plainMath(raw), get = (k) => child(pr, 'm:' + k)?.attrs['m:val'];
  if (!text) return '';
  if (text === '&') return ' & ';                      // 多行算式的對齊記號
  if (child(pr, 'm:nor')) return text.trim() ? `\\text{${text.replace(/[\\{}$%#&_^~]/g, ' ')}}` : '\\ ';
  if (get('scr') === 'double-struck') return `\\mathbb{${text}}`;
  if (get('scr') === 'script') return `\\mathcal{${text}}`;
  if (/^bi?$/.test(get('sty') || '')) return `\\mathbf{${texChar(text)}}`;
  if (get('sty') === 'p' && /^[A-Za-z]{2,}$/.test(text)) return TEX_FUNCS.has(text) ? '\\' + text + ' ' : `\\mathrm{${text}}`;
  // 一串字裡夾著中文：中文放進 \text，不然排版時會不見
  return text.split(/([\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]+)/).map((s, i) => (i % 2 ? `\\text{${s}}` : texChar(s))).join('');
}

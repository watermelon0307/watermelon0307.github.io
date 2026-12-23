// 算式的樹 → MathML（瀏覽器內建排版）、Word 算式（OMML）
import { parseTex } from './tex.mjs';
import { escapeText, escapeHtml, escapeXml } from './chars.mjs';

// ── 字型：粗體、空心字、花體在 Unicode 有專屬的字，瀏覽器與 Word 都認得 ──
const MATH_AZ = { bf: [0x1D400, 0x1D41A, 0x1D7CE], it: [0x1D434, 0x1D44E], bi: [0x1D468, 0x1D482, 0x1D7CE], cal: [0x1D49C, 0x1D4B6], frak: [0x1D504, 0x1D51E], bb: [0x1D538, 0x1D552, 0x1D7D8], sf: [0x1D5A0, 0x1D5BA, 0x1D7E2], tt: [0x1D670, 0x1D68A, 0x1D7F6] };
const HOLES = { it: { h: 'ℎ' }, cal: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }, frak: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }, bb: { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' } };
const GREEK = { bf: [0x1D6A8, 0x1D6C2], bi: [0x1D71C, 0x1D736] };
const styled = (s, font) => (MATH_AZ[font] ? [...s].map((c) => {
  const code = c.codePointAt(0), [up, low, num] = MATH_AZ[font];
  if (HOLES[font]?.[c]) return HOLES[font][c];
  if (code >= 65 && code <= 90) return String.fromCodePoint(up + code - 65);
  if (code >= 97 && code <= 122) return String.fromCodePoint(low + code - 97);
  if (num && code >= 48 && code <= 57) return String.fromCodePoint(num + code - 48);
  if (GREEK[font] && code >= 0x391 && code <= 0x3A9) return String.fromCodePoint(GREEK[font][0] + code - 0x391);
  if (GREEK[font] && code >= 0x3B1 && code <= 0x3C9) return String.fromCodePoint(GREEK[font][1] + code - 0x3B1);
  return c;
}).join('') : s);

// ── MathML ──
// 公式區塊裡直接換行就是另一行，和編輯時看到的一樣；括號要跨行才成對的，是一條式子寫成好幾行，不能拆
function byLine(tex) {
  const t = String(tex ?? '').trim().replace(/^\$\$|\$\$$/g, '').trim(), count = (s, re) => (s.match(re) || []).length;
  if (!t.includes('\n') || /\\begin\b/.test(t)) return tex;
  const lines = t.split(/(?:\\\\)?[ \t]*\n\s*/).filter((l) => l.trim());
  return lines.every((l, i) => { const s = l.replace(/\\[{}\\]/g, ''); return count(s, /\{/g) === count(s, /\}/g) && count(s, /\\left\b/g) === count(s, /\\right\b/g) && !(i && /^[{^_]/.test(l)); }) ? lines.join(' \\\\ ') : tex;
}
export function texToMathML(tex, { display = false } = {}) {
  const { node } = parseTex(display ? byLine(tex) : tex), src = String(tex ?? '').trim();
  return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}><semantics><mrow>${ml(node, { display, font: '' })}</mrow><annotation encoding="application/x-tex">${escapeText(src)}</annotation></semantics></math>`;
}
const items = (n) => (n.t === 'row' ? n.list : [n]);
const wrap = (n, o) => { const list = items(n); return list.length === 1 && list[0].t !== 'row' && list[0].t !== 'style' ? ml(list[0], o) : `<mrow>${ml(n, o)}</mrow>`; };
const mo = (ch, attrs = '') => `<mo${attrs}>${escapeText(ch)}</mo>`;
const em = (w) => (w / 18).toFixed(3).replace(/\.?0+$/, '') + 'em';
function ml(n, o) {
  if (!n) return '<mrow></mrow>';
  const small = { ...o, display: false };
  switch (n.t) {
    case 'row': return rowMl(n.list, o);
    case 'sym': return symbol(n, o);
    case 'op': return n.e ? `<mrow>${ml(n.e, { ...o, font: 'rm' })}</mrow>` : `<mi${[...n.name].length === 1 ? ' mathvariant="normal"' : ''}>${escapeText(n.name)}</mi>`;
    case 'text': return `<mtext${n.bad ? ' style="color:#b0413a"' : n.font === 'bf' ? ' style="font-weight:bold"' : n.font === 'it' ? ' style="font-style:italic"' : n.font === 'tt' ? ' style="font-family:monospace"' : ''}>${escapeText(n.text).replace(/^ | $/g, '\u00A0')}</mtext>`;
    case 'space': return `<mspace width="${em(n.w)}"></mspace>`;
    case 'frac': { const f = `<mfrac${n.bar ? '' : ' linethickness="0"'}>${wrap(n.a, small)}${wrap(n.b, small)}</mfrac>`; return n.size === 'd' ? `<mstyle displaystyle="true" scriptlevel="0">${f}</mstyle>` : n.size === 't' ? `<mstyle displaystyle="false" scriptlevel="1">${f}</mstyle>` : f; }
    case 'sqrt': return n.deg ? `<mroot>${wrap(n.e, o)}${wrap(n.deg, small)}</mroot>` : `<msqrt>${ml(n.e, o)}</msqrt>`;
    case 'script': return script(n, o, small);
    case 'accent': { const tag = n.under ? 'munder' : 'mover', wide = n.wide || items(n.e).length > 1; return `<${tag} ${n.under ? 'accentunder' : 'accent'}="true">${wrap(n.e, o)}${mo(n.ch, wide ? ' stretchy="true"' : ' stretchy="false"')}</${tag}>`; }
    case 'stack': return n.over && n.under ? `<munderover>${wrap(n.base, o)}${wrap(n.under, small)}${wrap(n.over, small)}</munderover>` : n.under ? `<munder>${wrap(n.base, o)}${wrap(n.under, small)}</munder>` : `<mover>${wrap(n.base, o)}${wrap(n.over || { t: 'row', list: [] }, small)}</mover>`;
    case 'fence': return `<mrow>${n.open ? mo(n.open, ' fence="true" form="prefix" stretchy="true"') : ''}<mrow>${ml(n.e, o)}</mrow>${n.close ? mo(n.close, ' fence="true" form="postfix" stretchy="true"') : ''}</mrow>`;
    case 'big': return mo(n.ch, ` stretchy="true" minsize="${n.size}em" maxsize="${n.size}em"${n.cls === 'open' ? ' form="prefix"' : n.cls === 'close' ? ' form="postfix"' : ''}`);
    case 'table': return table(n, o);
    case 'style': return n.color ? `<mstyle style="color:${escapeHtml(safeColor(n.color))}">${ml(n.e, o)}</mstyle>` : n.cls ? (items(n.e).length === 1 && items(n.e)[0].t === 'sym' ? symbol({ ...items(n.e)[0], kind: 'mo', cls: n.cls }, o) : `<mrow>${ml(n.e, o)}</mrow>`) : `<mrow>${ml(n.font === 'rm' ? words(n.e) : n.e, { ...o, font: n.font })}</mrow>`;
    case 'box': return `<mrow style="border:1px solid;padding:.25em .4em">${ml(n.e, o)}</mrow>`;
    case 'strike': return `<mrow style="text-decoration:line-through">${ml(n.e, o)}</mrow>`;
    case 'phantom': return `<mphantom>${ml(n.e, o)}</mphantom>`;
    default: return '';
  }
}
// sin、log、lim 和前後的字之間要空一點點：瀏覽器不會自己加，黏成 sinx 會看成別的東西
const GAP = '<mspace width="0.167em"></mspace>';
const core = (n) => (n?.t === 'script' ? core(n.base) : n?.t === 'row' && n.list.length === 1 ? core(n.list[0]) : n);
const isOp = (n) => core(n)?.t === 'op';
const kindOf = (n) => { const c = core(n); return !c || c.t === 'space' || c.t === 'fence' ? '' : c.t === 'sym' || c.t === 'big' ? c.cls : 'ord'; };
function rowMl(list, o) {
  let out = '';
  list.forEach((x, i) => {
    const next = list[i + 1];
    out += ml(x, o);
    if (!next) return;
    if (isOp(x)) out += mo('\u2061') + (/^(?:ord|big|int|dots)$/.test(kindOf(next)) ? GAP : ''); else if (isOp(next) && /^(?:ord|close)$/.test(kindOf(x))) out += GAP;
  });
  return out;
}
const safeColor = (c) => (/^(?:#[\da-f]{3,8}|[a-z]+)$/i.test(c.trim()) ? c.trim() : 'inherit');
// \mathrm{abc} 是一個詞，不是三個變數
const words = (n) => { const list = items(n); return list.length > 1 && list.every((x) => x.t === 'sym' && /^[A-Za-z]$/.test(x.ch)) ? { t: 'sym', ch: list.map((x) => x.ch).join(''), kind: 'mi', cls: 'ord' } : n; };
function symbol(n, o) {
  if (n.kind === 'mn') return `<mn>${styled(n.ch, o.font)}</mn>`;
  if (n.kind === 'mi') { const ch = styled(n.ch, o.font), upright = o.font === 'rm' || /[\u0391-\u03A9∞∅∀∃ℏℵ∂∇]/.test(n.ch); return `<mi${[...ch].length === 1 && upright && !MATH_AZ[o.font] ? ' mathvariant="normal"' : ''}>${escapeText(ch)}</mi>`; }
  if (/^[∞∅∀∃∄∂∇∠△□■◊♣♢♡♠★✓⊤⊥°†‡§¶]$/.test(n.ch) && n.cls === 'ord') return `<mi mathvariant="normal">${n.ch}</mi>`;
  const at = n.prime ? ' lspace="0" rspace="0"' : n.cls === 'big' || n.cls === 'int' ? (o.display ? ' largeop="true"' : '') + (n.cls === 'big' ? ' movablelimits="false"' : '') : n.cls === 'open' ? ' form="prefix" stretchy="false"' : n.cls === 'close' ? ' form="postfix" stretchy="false"' : n.stretch ? ' stretchy="true"' : /[|‖/]/.test(n.ch) ? ' stretchy="false" lspace="0" rspace="0"' : n.cls === 'rel' && /[:∣]/.test(n.ch) ? ' lspace="0.278em" rspace="0.278em"' : /[→←↔⇒⇐⇔⟶⟵⟹⟸⟺↦]/.test(n.ch) ? ' stretchy="false"' : '';
  return mo(n.ch, at);
}
function script(n, o, small) {
  const under = n.limits && o.display, b = wrap(n.base, o), sub = n.sub && wrap(n.sub, small), sup = n.sup && wrap(n.sup, small);
  const tag = sub && sup ? (under ? 'munderover' : 'msubsup') : sub ? (under ? 'munder' : 'msub') : under ? 'mover' : 'msup';
  return `<${tag}>${b}${sub || ''}${sup || ''}</${tag}>`;
}
function table(n, o) {
  const sides = /^(?:align|aligned|split|alignat|eqnarray)/.test(n.env) ? (i) => (i % 2 ? 'left' : 'right') : /cases/.test(n.env) ? () => 'left' : n.align.length ? (i) => ({ l: 'left', r: 'right', c: 'center' }[n.align[i]] || 'center') : () => 'center';
  const show = { ...o, display: /^(?:align|aligned|split|alignat|gather|multline|equation|dcases|eqnarray)/.test(n.env) ? true : /matrix|cases|array/.test(n.env) ? false : o.display }, tight = /^(?:align|aligned|split|alignat|eqnarray)/.test(n.env);
  const pad = (i) => (tight ? (i % 2 ? 'padding:.25em 0 .25em .2em' : `padding:.25em 0 .25em ${i ? '2em' : '0'}`) : /small|sub/.test(n.env) ? 'padding:.05em .15em' : 'padding:.2em .4em');
  return `<mtable${show.display ? ' displaystyle="true"' : ''}>${n.rows.map((r) => `<mtr>${r.map((c, i) => `<mtd columnalign="${sides(i)}" style="text-align:${sides(i)};${pad(i)}">${ml(c, show)}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;
}

// ── Word 算式 ──
export function texToOmml(tex, { display = false } = {}) {
  const inner = om(parseTex(display ? byLine(tex) : tex).node, { font: '' });
  return display ? `<m:oMathPara><m:oMath>${inner}</m:oMath></m:oMathPara>` : `<m:oMath>${inner}</m:oMath>`;
}
const CM = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>', CTRL = `<m:ctrlPr>${CM}</m:ctrlPr>`;
const mr = (text, pr = '') => (text ? `<m:r>${pr ? `<m:rPr>${pr}</m:rPr>` : ''}${CM}<m:t xml:space="preserve">${escapeXml(text)}</m:t></m:r>` : '');
const E = (n, o, tag = 'e') => `<m:${tag}>${om(n || { t: 'row', list: [] }, o)}</m:${tag}>`;
const V = (tag, v) => `<m:${tag} m:val="${escapeXml(v)}"/>`;
const COMBINE = { '^': '\u0302', '~': '\u0303', '¯': '\u0305', '→': '\u20D7', '←': '\u20D6', '↔': '\u20E1', '˙': '\u0307', '¨': '\u0308', '⃛': '\u20DB', 'ˇ': '\u030C', '˘': '\u0306', '´': '\u0301', '`': '\u0300', '˚': '\u030A' };
function om(n, o) {
  switch (n?.t) {
    case 'row': return naryRow(n.list, o);
    case 'sym': return mr(styled(n.ch, o.font), n.kind === 'mi' && o.font === 'rm' ? V('sty', 'p') : '');
    case 'op': return n.e ? om(n.e, { ...o, font: 'rm' }) : `<m:func><m:funcPr>${CTRL}</m:funcPr><m:fName>${mr(n.name, V('sty', 'p'))}</m:fName><m:e></m:e></m:func>`;
    case 'text': return mr(n.text, '<m:nor/>');
    case 'space': return n.w > 0 ? mr(n.w >= 30 ? '\u2003\u2003' : n.w >= 15 ? '\u2003' : n.w >= 5 ? '\u2005' : '\u2009') : '';
    case 'frac': return `<m:f><m:fPr>${n.bar ? '' : V('type', 'noBar')}${CTRL}</m:fPr>${E(n.a, o, 'num')}${E(n.b, o, 'den')}</m:f>`;
    case 'sqrt': return `<m:rad><m:radPr>${n.deg ? '' : V('degHide', '1')}${CTRL}</m:radPr>${n.deg ? E(n.deg, o, 'deg') : '<m:deg/>'}${E(n.e, o)}</m:rad>`;
    case 'script': return omScript(n, o);
    case 'accent': return n.ch === '⏞' || n.ch === '⏟' || n.ch === '⎴' || n.ch === '⎵' ? `<m:groupChr><m:groupChrPr>${V('chr', n.ch) + V('pos', n.under ? 'bot' : 'top') + V('vertJc', n.under ? 'top' : 'bot')}${CTRL}</m:groupChrPr>${E(n.e, o)}</m:groupChr>` : n.ch === '_' || n.ch === '‾' ? `<m:bar><m:barPr>${V('pos', n.under ? 'bot' : 'top')}${CTRL}</m:barPr>${E(n.e, o)}</m:bar>` : `<m:acc><m:accPr>${V('chr', COMBINE[n.ch] || n.ch)}${CTRL}</m:accPr>${E(n.e, o)}</m:acc>`;
    case 'stack': { const low = n.under ? `<m:limLow><m:limLowPr>${CTRL}</m:limLowPr>${E(n.base, o)}${E(n.under, o, 'lim')}</m:limLow>` : om(n.base, o); return n.over ? `<m:limUpp><m:limUppPr>${CTRL}</m:limUppPr><m:e>${low}</m:e>${E(n.over, o, 'lim')}</m:limUpp>` : low; }
    case 'fence': return `<m:d><m:dPr>${V('begChr', n.open)}${V('endChr', n.close)}${CTRL}</m:dPr>${E(n.e, o)}</m:d>`;
    case 'big': return mr(n.ch);
    case 'table': return omTable(n, o);
    case 'style': return om(n.font === 'rm' ? words(n.e) : n.e, n.font === undefined ? o : { ...o, font: n.font });
    case 'box': return `<m:borderBox><m:borderBoxPr>${CTRL}</m:borderBoxPr>${E(n.e, o)}</m:borderBox>`;
    case 'strike': return `<m:borderBox><m:borderBoxPr>${['hideTop', 'hideBot', 'hideLeft', 'hideRight', 'strikeBLTR'].map((x) => V(x, '1')).join('')}${CTRL}</m:borderBoxPr>${E(n.e, o)}</m:borderBox>`;
    case 'phantom': return `<m:phant><m:phantPr>${V('show', '0')}${CTRL}</m:phantPr>${E(n.e, o)}</m:phant>`;
    default: return '';
  }
}
const isNary = (n) => n?.t === 'sym' && (n.cls === 'big' || n.cls === 'int');
// Word 的 ∑、∫、sin 要把後面的式子包進去，排版才會對
function naryRow(list, o) {
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const n = list[i], core = n.t === 'script' ? n.base : n, nary = isNary(core), func = core?.t === 'op' && !core.e;
    if (!nary && !func) { out += om(n, o); continue; }
    const end = bodyEnd(list, i + 1, func);
    const body = naryRow(list.slice(i + 1, end), o);
    out += nary ? omNary(core, n, body, o) : omFunc(core, n, body, o);
    i = end - 1;
  }
  return out;
}
// 後面的式子到哪裡為止：等號、逗號、加減之前；括號要成對，sin(x) 只包到右括號
function bodyEnd(list, from, func) {
  let deep = 0, k = from;
  for (; k < list.length; k++) {
    const x = list[k], cls = x.t === 'sym' || x.t === 'big' ? x.cls : core(x)?.t === 'sym' ? core(x).cls : '';
    if (cls === 'open') deep++;
    else if (cls === 'close') { if (!deep) break; if (!--deep && func) return k + 1; } else if (deep) continue;
    else if (cls === 'rel' || cls === 'punct' || (k > from && ((cls === 'bin' && /[+−±∓]/.test(x.ch)) || (func && (isOp(x) || x.t === 'space'))))) break;
  }
  return k;
}
const omNary = (core, n, body, o) => `<m:nary><m:naryPr>${V('chr', core.ch)}${V('limLoc', core.cls === 'int' && !n.limits ? 'subSup' : 'undOvr')}${n.sub ? '' : V('subHide', '1')}${n.sup ? '' : V('supHide', '1')}${CTRL}</m:naryPr>${E(n.sub, o, 'sub')}${E(n.sup, o, 'sup')}<m:e>${body}</m:e></m:nary>`;
function omFunc(core, n, body, o) {
  const name = mr(core.name, V('sty', 'p'));
  let f = name;
  if (n.t === 'script') {
    if (n.limits && !n.sup) f = `<m:limLow><m:limLowPr>${CTRL}</m:limLowPr><m:e>${name}</m:e>${E(n.sub, o, 'lim')}</m:limLow>`;
    else { const tag = n.sub && n.sup ? 'sSubSup' : n.sub ? 'sSub' : 'sSup'; f = `<m:${tag}><m:${tag}Pr>${CTRL}</m:${tag}Pr><m:e>${name}</m:e>${n.sub ? E(n.sub, o, 'sub') : ''}${n.sup ? E(n.sup, o, 'sup') : ''}</m:${tag}>`; }
  }
  return `<m:func><m:funcPr>${CTRL}</m:funcPr><m:fName>${f}</m:fName><m:e>${body}</m:e></m:func>`;
}
function omScript(n, o) {
  if (isNary(n.base)) return omNary(n.base, n, '', o);
  if (n.base?.t === 'op' && !n.base.e) return omFunc(n.base, n, '', o);
  const tag = n.sub && n.sup ? 'sSubSup' : n.sub ? 'sSub' : 'sSup';
  return `<m:${tag}><m:${tag}Pr>${CTRL}</m:${tag}Pr>${E(n.base, o)}${n.sub ? E(n.sub, o, 'sub') : ''}${n.sup ? E(n.sup, o, 'sup') : ''}</m:${tag}>`;
}
function omTable(n, o) {
  const grid = /matrix|array|sub/.test(n.env), width = Math.max(...n.rows.map((r) => r.length));
  // 對齊的多行算式：Word 用 & 記號對齊
  if (!grid) return `<m:eqArr><m:eqArrPr>${CTRL}</m:eqArrPr>${n.rows.map((r) => `<m:e>${r.map((c, i) => (i ? mr('&') : '') + om(c, o)).join('')}</m:e>`).join('')}</m:eqArr>`;
  const jc = { l: 'left', r: 'right' }[n.align[0]] || 'center';
  return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr>${V('count', width)}${V('mcJc', jc)}</m:mcPr></m:mc></m:mcs>${CTRL}</m:mPr>${n.rows.map((r) => `<m:mr>${Array.from({ length: width }, (_, i) => E(r[i], o)).join('')}</m:mr>`).join('')}</m:m>`;
}

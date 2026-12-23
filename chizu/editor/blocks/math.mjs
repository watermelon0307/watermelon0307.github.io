// 公式：打 LaTeX，上面立刻是排好的樣子。KaTeX（vendor/katex，MIT）看到公式才載入；載不到就用自己的 MathML 頂著。
import { html, useMemo, useRef, useState, useEffect } from '../../core/lib.mjs';
import { loadCSS, loadScript, cx } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { texToMathML } from '../../fmt/tex-out.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { Box, Tool, useHeavy, useNear, leaveKeys, copy } from './kit.mjs';

const at = (p) => new URL('../../vendor/katex/' + p, import.meta.url).href;
export const loadKatex = async () => { await Promise.all([loadCSS(at('katex.min.css')), loadScript(at('katex.min.js'))]); if (!self.katex) throw new Error('KaTeX 沒有載入'); return self.katex; };

// 好幾行（用 \\ 或直接換行）又沒有寫環境時，自動對齊
const tidy = (tex) => { const t = tex.trim().replace(/^\$\$?|\$\$?$/g, '').replace(/^\\\[|\\\]$/g, '').trim(); if (/\\begin\b/.test(t) || !/\\\\|\n/.test(t)) return t; const body = t.replace(/(?:\\\\)?[ \t]*\n+[ \t]*/g, ' \\\\ '); return /&/.test(body) ? `\\begin{aligned}${body}\\end{aligned}` : `\\begin{gathered}${body}\\end{gathered}`; };
// KaTeX 的錯誤是英文，換成看得懂的話
function sayError(e, tex) {
  const m = String(e?.rawMessage || e?.message || ''), cmd = /Undefined control sequence: (\\\S+)/.exec(m)?.[1];
  if (cmd) return `不認得 ${cmd}，看看是不是拼錯`;
  if (/Expected '}'|Expected '\\right'|got 'EOF'|end of input/i.test(m)) return /\\right/.test(m) ? '\\left 要配一個 \\right' : '還沒寫完，可能少了 } 或參數';
  if (/\\begin|\\end|environment/i.test(m)) return '\\begin 和 \\end 要成對，名稱也要一樣';
  const p = e?.position; return Number.isFinite(p) ? `「${tex.slice(Math.max(0, p - 4), p + 8)}」這附近看不懂` : '這樣寫還讀不懂';
}
export function renderTex(katex, source, display = true) {
  const tex = tidy(String(source || ''));
  if (!tex) return { html: '' };
  if (!katex) { try { return { html: texToMathML(tex, { display }) }; } catch { return { html: '' }; } }
  try { return { html: katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: 'ignore', trust: false, output: 'htmlAndMathml', maxExpand: 400, maxSize: 40 }) }; } catch (e) { return { html: '', error: sayError(e, tex) }; }
}

// 按一下放進去；| 是放好之後游標的位置
const PALETTE = [
  ['常用', '\\frac{|}{} \\sqrt{|} x^{|} x_{|} \\sum_{|}^{} \\int_{|}^{} \\lim_{|\\to\\infty} \\sqrt[n]{|} \\left(|\\right) \\pm \\times \\div \\cdot \\neq \\approx \\infty'],
  ['希臘字母', '\\alpha \\beta \\gamma \\delta \\epsilon \\theta \\lambda \\mu \\pi \\rho \\sigma \\tau \\phi \\omega \\Gamma \\Delta \\Theta \\Lambda \\Sigma \\Phi \\Psi \\Omega'],
  ['關係與箭頭', '= \\neq \\leq \\geq \\ll \\gg \\equiv \\sim \\approx \\propto \\to \\gets \\Rightarrow \\Leftrightarrow \\mapsto \\uparrow \\downarrow \\perp \\parallel \\angle'],
  ['集合與邏輯', '\\in \\notin \\subset \\subseteq \\cup \\cap \\emptyset \\forall \\exists \\neg \\land \\lor \\therefore \\because \\mathbb{R} \\mathbb{N} \\mathbb{Z}'],
  ['結構', '\\begin{cases}~|_&_\\\\~_&_~\\end{cases} \\begin{pmatrix}~|_&_\\\\~_&_~\\end{pmatrix} \\begin{bmatrix}~|_&_\\\\~_&_~\\end{bmatrix} \\overline{|} \\vec{|} \\hat{|} \\dot{|} \\partial \\nabla \\prod_{|}^{} \\iint \\oint \\text{|} \\binom{|}{}']
].map(([name, list]) => [name, list.split(' ').map((t) => t.replace(/_&_/g, ' & ').replace(/~/g, ' '))]);
const sample = (t) => { const s = t.replace(/\|/g, ''); return /^\\begin/.test(s) ? s.replace(/ {2}&/g, ' a &').replace('& ', '& b ').replace(/\\\\ +&/, '\\\\ c &').replace(/& +\\end/, '& d \\end') : s.replace(/\{\}/g, '{\\square}').replace(/\\left\(\\right\)/, '(\\square)').replace(/_\{\\square\}\^\{\\square\}/, '_{a}^{b}').replace(/lim_\{/, 'lim_{x'); };

function Palette({ katex, onPick }) {
  const [tab, setTab] = useState(0), keys = PALETTE[tab][1];
  const shown = useMemo(() => keys.map((t) => (katex ? katex.renderToString(sample(t), { throwOnError: false, strict: 'ignore', output: 'html' }) : texToMathML(sample(t)))), [katex, tab]);
  const hold = (e) => e.preventDefault();                                       // 按符號時游標留在輸入框
  return html`<div class="eb-sym" onMouseDown=${hold}><div class="eb-sym-t" role="tablist">${PALETTE.map(([name], i) => html`<button type="button" role="tab" key=${name} aria-selected=${i === tab} class=${i === tab ? 'is-on' : ''} onClick=${() => setTab(i)}>${name}</button>`)}</div>
    <div class="eb-sym-k">${keys.map((t, i) => html`<button type="button" key=${t} title=${t.replace('|', '')} aria-label=${t.replace('|', '')} onClick=${() => onPick(t)} dangerouslySetInnerHTML=${{ __html: shown[i] }} />`)}</div></div>`;
}

function MathBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '', box = useRef(), area = useRef(), good = useRef(''), [edit, setEdit] = useState(false), near = useNear(box), typing = !readOnly && (edit || !text);
  const [katex] = useHeavy('katex', loadKatex, near && (!!text || edit)), out = useMemo(() => renderTex(katex, text), [katex, text]);
  if (out.html) good.current = out.html;
  useEffect(() => { if (edit) { const el = area.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } }, [edit]);
  const was = useRef(false), put = (content) => update({ content }, { merge: 'math' + block.id, label: '改公式' });
  const pick = (t) => {
    const el = area.current, a = el.selectionStart, sel = el.value.slice(a, el.selectionEnd), i = t.indexOf('|'), space = i < 0 && /[a-zA-Z]$/.test(t) ? ' ' : '', body = i < 0 ? t + space : t.slice(0, i) + sel + t.slice(i + 1);
    el.focus();
    if (!document.execCommand('insertText', false, body)) { el.setRangeText(body, a, el.selectionEnd, 'end'); put(el.value); }
    if (i >= 0) { const p = a + i + sel.length; el.setSelectionRange(p, p); }
  };
  const key = (e) => {
    if (e.isComposing || leaveKeys(e, api, block.id)) return;
    if (e.key === 'Enter' && !e.shiftKey && !/\\begin(?![\s\S]*\\end)/.test(text)) { e.preventDefault(); setEdit(false); api.leave(block.id, 'down'); }
    if (e.key === 'Backspace' && !text) { e.preventDefault(); api.replace([block.id], [createBlock('paragraph')]); }
  };
  return html`<${Box} kind="math" class=${cx(typing && 'is-typing')} ...${{ selected, readOnly }} tools=${!typing && html`<${Tool} n="pencil" label="改公式" onClick=${() => setEdit(true)} /><${Tool} n="copy" label="複製 LaTeX" onClick=${() => copy(text, 'LaTeX 複製好了')} />`}>
    <div ref=${box} onFocusOut=${(e) => { if (edit && !e.currentTarget.contains(e.relatedTarget)) setTimeout(() => box.current && !box.current.contains(document.activeElement) && setEdit(false), 0); }}>
      ${(text || typing) && html`<div class=${cx('eb-tex', out.error && 'is-old')} role="math" aria-label=${text} onPointerDown=${() => { was.current = selected; }} onClick=${() => !readOnly && was.current && setEdit(true)} onDblClick=${() => !readOnly && setEdit(true)}
        dangerouslySetInnerHTML=${{ __html: out.html || good.current || (text && !out.error ? '' : '<span class="eb-ghost">公式會排在這裡</span>') }} />`}
      ${out.error && (typing || readOnly || text) && html`<p class="eb-err" role="note">${out.error}</p>`}
      ${typing && html`<textarea ref=${area} class="eb-mt" rows=${Math.min(8, Math.max(1, text.split('\n').length))} value=${text} data-enter="" aria-label="LaTeX" placeholder="E = mc^2" spellcheck=${false} autocapitalize="off" autocomplete="off" autocorrect="off" onFocus=${() => setEdit(true)} onInput=${(e) => put(e.currentTarget.value)} onKeyDown=${key} />
        ${edit && html`<${Palette} katex=${katex} onPick=${pick} />`}`}</div></${Box}>`;
}
defineBlock({ type: 'math', name: '公式', group: 'math', icon: 'sigma', keywords: 'latex katex math equation 數學 方程式', View: MathBlock, toText: (b) => b.content || '', turnInto: ['code', 'calc'], from: (b) => ({ content: b.content || '' }) });

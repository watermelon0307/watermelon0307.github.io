// 一般計算器：上面一條紙帶記著算過的，下面是鍵盤。點按鍵、實體鍵盤、貼上，都走同一條路（press）。
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { IconBtn, Icon, toast, copyText, inField, cx, loadCSS } from '../../core/ui.mjs';
import { calculate, pretty, showNumber } from './expr.mjs';
import { Shell } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MAX = 200, OPERATOR = /^[+−×÷^%!]/;
const TYPED = { '*': '×', '/': '÷', '-': '−', x: '×', X: '×', '**': '^' };
/** 記進紙帶；跟上一條一樣就不重複記。 */
export const keepSum = (e, r) => settings.set('calc.history', (list = []) => (list.at(-1)?.e === e ? list : [...list, { e, v: r.text, raw: r.raw }].slice(-MAX)));

// 後面還沒打完（12 +、sin( ）時，先算前面那一段，數字才不會一直閃
function preview(expr, opts) {
  let text = expr;
  for (let i = 0; i < 4 && text; i++) {
    const r = calculate(text, opts);
    if (r.ok) return r.plain && text === expr ? { ...r, same: true } : r;
    if (!r.pending) return null;
    text = text.replace(/(?:[+−×÷^(√∛]|mod|a?(?:sin|cos|tan)|ln|log)\s*$/, '');
  }
  return null;
}
// 括號鍵只有一顆：前面有開著的括號而且剛打完一個數，就是要關起來
const bracket = (before) => ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length && /[\d)πe%!s]$/.test(before) ? ')' : '(');

function useCalculator() {
  const [expr, setExpr] = useState(() => settings.peek('calc.expr', '')), [done, setDone] = useState(null), [error, setError] = useState('');
  const input = useRef(null), caret = useRef([expr.length, expr.length]), ans = useRef(settings.peek('calc.ans', null)), degrees = !settings.get('calc.radians', false);
  const opts = { ans: ans.current, degrees }, live = done || preview(expr, opts);
  useLayoutEffect(() => { const el = input.current; if (!el) return; if (document.activeElement === el) el.setSelectionRange(...caret.current); if (caret.current[1] >= expr.length) el.scrollLeft = el.scrollWidth; }, [expr]);
  useEffect(() => { settings.set('calc.expr', done ? undefined : expr || undefined); }, [expr, done]);
  const write = (text, at) => { caret.current = [at, at]; setExpr(text); setDone(null); setError(''); };
  const insert = (text) => {
    if (done) { const from = OPERATOR.test(text) ? done.raw.replace('-', '−') : ''; return write(from + text, (from + text).length); }
    const [a, b] = caret.current; write(expr.slice(0, a) + text + expr.slice(b), a + text.length);
  };
  const actions = {
    clear: () => write('', 0),
    back: () => {
      if (done) return write('', 0);
      const [a, b] = caret.current; if (a !== b) return write(expr.slice(0, a) + expr.slice(b), a);
      const word = /(?:a?(?:sin|cos|tan)|ln|log|√|∛)\($|ans$|mod$/.exec(expr.slice(0, a)), n = word ? word[0].length : 1;      // sin( 是一顆鍵打的，一次刪掉
      if (a) write(expr.slice(0, a - n) + expr.slice(a), a - n);
    },
    paren: () => insert(done ? '(' : bracket(expr.slice(0, caret.current[0]))),
    equal: () => {
      const r = calculate(expr, opts); if (done || !expr.trim()) return;
      if (!r.ok) return setError(r.pending ? '後面還少一個數字' : r.error);
      ans.current = r.value; settings.set('calc.ans', r.value); if (!r.plain) keepSum(expr, r); setError(''); setDone(r);
    }
  };
  const press = (key) => (actions[key] ? actions[key]() : insert(key));
  return { expr, live, done, error, input, caret, press, insert, write, degrees };
}

const KEYS = [['C', 'clear', '全部清掉'], ['( )', 'paren', '括號'], ['%', '%', '百分比'], ['÷', '÷', '除以'], ['7'], ['8'], ['9'], ['×', '×', '乘以'], ['4'], ['5'], ['6'], ['−', '−', '減'], ['1'], ['2'], ['3'], ['+', '+', '加'], ['0'], ['.', '.', '小數點'], ['back', 'back', '刪掉一個'], ['=', 'equal', '等於']];
const SCIENCE = [
  [['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['ln', 'ln('], ['log', 'log('], ['√', '√(']], [['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['eˣ', 'e^('], ['10ˣ', '10^('], ['∛', '∛(']]
];
const MORE = [['x²', '^2'], ['xʸ', '^'], ['x!', '!'], ['1/x', '^(−1)'], ['π', 'π'], ['e', 'e'], ['EXP', '×10^'], ['mod', ' mod ', '餘數'], ['Ans', 'ans', '上一個答案']];
const isSign = (k) => ['÷', '×', '−', '+'].includes(k);

function Key({ face, value = face, name, press, small }) {
  const hold = useRef(0), stop = () => clearTimeout(hold.current);
  return html`<button type="button" class=${cx('calc-key', small && 'is-small', isSign(face) && 'is-sign', ['C', '( )', '%'].includes(face) && 'is-soft', face === '=' && 'is-eq')} aria-label=${name || face} onMouseDown=${(e) => e.preventDefault()}
    onPointerDown=${value === 'back' ? () => { hold.current = setTimeout(() => press('clear'), 550); } : undefined} onPointerUp=${stop} onPointerLeave=${stop} onClick=${() => press(value)}>${face === 'back' ? html`<${Icon} n="delete" />` : face}</button>`;
}
function Science({ press, degrees }) {
  const [second, setSecond] = useState(0);
  return html`<div class="calc-sci">${SCIENCE[second].map(([f, v]) => html`<${Key} key=${f} small face=${f} value=${v} press=${press} />`)}${MORE.map(([f, v, n]) => html`<${Key} key=${f} small face=${f} value=${v} name=${n} press=${press} />`)}
    <button type="button" class="calc-key is-small" onClick=${() => settings.toggle('calc.radians')} aria-label=${degrees ? '現在用度，按一下改用弧度' : '現在用弧度，按一下改用度'}>${degrees ? '度' : '弧度'}</button>
    <button type="button" class=${cx('calc-key is-small', second && 'is-on')} aria-pressed=${!!second} onClick=${() => setSecond(second ? 0 : 1)}>反函數</button><${Key} small face="⌫" value="back" name="刪掉一個" press=${press} /></div>`;
}
function Memory({ calc }) {
  const [memory, setMemory] = settings.use('calc.memory', null), now = calc.live?.value;
  const change = (sign) => { if (now === undefined) return; const r = calculate(`${memory || 0}${sign < 0 ? '-' : '+'}(${now})`); if (r.ok) { setMemory(r.value); toast(`記住 ${r.text}`, { ms: 1400 }); } };
  return html`<div class="calc-mem" role="group" aria-label="記憶"><button type="button" disabled=${memory === null} onClick=${() => setMemory(undefined)} aria-label="清掉記住的數字">MC</button><button type="button" disabled=${memory === null} onClick=${() => calc.insert(calculate(String(memory)).raw.replace('-', '−'))} aria-label="拿出記住的數字">MR${memory !== null && html`<b>${showNumber(memory)}</b>`}</button><button type="button" onClick=${() => change(-1)} aria-label="從記憶減掉">M−</button><button type="button" onClick=${() => change(1)} aria-label="加進記憶">M+</button></div>`;
}
function Tape({ list, calc, wide }) {
  const box = useRef(), rows = wide ? list.slice().reverse() : list;
  useLayoutEffect(() => { if (!wide && box.current) box.current.scrollTop = box.current.scrollHeight; }, [list.length, wide]);
  return html`<div class=${cx('calc-tape', wide && 'is-wide')} ref=${box}>${wide && html`<h2>算過的</h2>`}${!list.length && wide && html`<p>算完按等號，會記在這裡。點一下就能拿回來用。</p>`}
    <ol>${rows.map((x, i) => html`<li key=${wide ? list.length - i : i}><button type="button" title="改這條算式" onClick=${() => calc.write(x.e, x.e.length)}>${pretty(x.e)}</button><button type="button" title="用這個數字" onClick=${() => calc.insert(x.raw.replace('-', '−'))}>${x.v}</button></li>`)}</ol></div>`;
}

export default function Pad() {
  const pane = usePane(), calc = useCalculator(), { expr, live, done, error, input, caret, press } = calc, history = settings.get('calc.history', []), [science, setScience] = settings.use('calc.science', false), wide = pane.size !== 'narrow';
  const typed = (e) => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); return press('equal'); }
    if (e.key === 'Escape') { if (expr) { e.preventDefault(); press('clear'); } return; }
    if (e.key === 'Backspace') { e.preventDefault(); return press('back'); }
    if (e.key.length === 1 && e.key !== ' ') { e.preventDefault(); if (/[\d.()+\-*/x×÷−^%!πa-z√,]/i.test(e.key)) press(TYPED[e.key] || e.key); }
  };
  // 沒有點輸入框也能直接用鍵盤打
  const latest = useRef(typed); latest.current = typed;
  useEffect(() => {
    const down = (e) => { if (inField(e.target) || e.target.closest?.('button,a,[role=dialog]') && !/^[\d.+\-*/%()^]$/.test(e.key) || document.querySelector('.cz-over > *')) return; if (/^[\d.+\-*/%()^]$|^(Enter|Backspace|=)$/.test(e.key)) latest.current(e); };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, []);
  const spot = (e) => { caret.current = [e.target.selectionStart, e.target.selectionEnd]; };
  const change = (e) => { const text = e.target.value.replace(/[*/\-]/g, (c) => TYPED[c]); caret.current = [e.target.selectionStart, e.target.selectionStart]; calc.write(text, caret.current[0]); };
  const out = error || (live ? live.text : ''), copy = async () => { if (live && await copyText(live.raw)) toast('複製好了', { ms: 1400 }); };
  const more = [{ label: '科學模式', icon: 'square-function', checked: science, run: () => setScience(!science) }, { label: '清掉算過的', icon: 'eraser', disabled: !history.length, run: () => { settings.set('calc.history', undefined); toast('清掉了', { action: { label: '復原', run: () => settings.set('calc.history', history) } }); } }];
  return html`<${Shell} tab="" more=${more} class="calc"><div class=${cx('calc-pad', wide && 'is-wide')}>
    ${!wide && html`<${Tape} list=${history} calc=${calc} />`}
    <section class="calc-machine"><div class="calc-screen"><input ref=${input} class="calc-expr" aria-label="算式" inputmode="none" autocomplete="off" autocapitalize="off" spellcheck="false" value=${expr} placeholder="0" onInput=${change} onSelect=${spot} onKeyUp=${spot} onClick=${spot} onKeyDown=${typed} />
      <button type="button" class=${cx('calc-out', !done && 'is-soon', error && 'is-bad')} style=${{ '--n': Math.max(8, out.length) }} onClick=${copy} disabled=${!live || !!error} aria-live="polite" title="複製結果">${error ? error : live?.same ? '' : out}</button></div>
      <div class="calc-bar"><${Memory} calc=${calc} /><${IconBtn} n="square-function" label="科學模式" on=${science} onClick=${() => setScience(!science)} /></div>
      ${science && html`<${Science} press=${press} degrees=${calc.degrees} />`}
      <div class="calc-keys">${KEYS.map(([f, v, n]) => html`<${Key} key=${f} face=${f} value=${v} name=${n} press=${press} />`)}</div></section>
    ${wide && html`<${Tape} list=${history} calc=${calc} wide />`}</div></${Shell}>`;
}

// 寫程式的地方：行號、顏色、出錯的那一行會標出來。Tab 縮排；按過 Esc 之後 Tab 才會離開，用鍵盤的人不會被困住。
//   <CodeArea value onInput(文字) error=${行號} label="程式" />　focusLine(元素, 行號) 跳到那一行
// 底下那層 pre 負責撐開大小和上色，上面疊一個透明的輸入框，所以不用同步捲動。
import { html, useRef, useMemo } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|\b(const|let|var|return|if|else|for|of|in|while|do|break|continue|function|async|await|new|try|catch|finally|throw|typeof|instanceof|switch|case|default|true|false|null|undefined)\b|\b(input|api|console)\b|\b(\d[\d_.]*)\b/g;
const TONE = ['', 'c', 's', 'k', 'g', 'n'];
export function paint(code) {
  const out = []; let at = 0;
  for (const m of code.matchAll(TOKEN)) { if (m.index > at) out.push(code.slice(at, m.index)); const k = TONE[m.findIndex((x, i) => i && x !== undefined)]; out.push(html`<i class=${k}>${m[0]}</i>`); at = m.index + m[0].length; }
  out.push(code.slice(at)); return out;
}
export function focusLine(ta, line) { if (!ta || !line) return; const L = ta.value.split('\n'), from = L.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0); ta.focus(); ta.setSelectionRange(from, from + (L[line - 1] || '').length); }
// 用瀏覽器自己的插入，復原（Ctrl+Z）才記得住
export const insertAt = (ta, text) => { ta.focus(); if (!document.execCommand?.('insertText', false, text)) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); } };

export function CodeArea({ value = '', onInput, error, label = '程式', areaRef, min = 10 }) {
  const own = useRef(), ref = areaRef || own, free = useRef(false), lines = Math.max(min, value.split('\n').length), art = useMemo(() => paint(value), [value]);
  const key = (e) => {
    const ta = e.currentTarget; if (e.isComposing) return; if (e.key === 'Escape') { free.current = true; return; }
    if (e.key === 'Tab' && !free.current && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault(); const from = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1, pick = ta.value.slice(from, ta.selectionEnd);
      if (!e.shiftKey && !pick.includes('\n')) return insertAt(ta, '  ');
      const next = pick.split('\n').map((l) => (e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l)).join('\n'); ta.setSelectionRange(from, ta.selectionEnd); insertAt(ta, next); ta.setSelectionRange(from, from + next.length); return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) { const from = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1, line = ta.value.slice(from, ta.selectionStart), pad = /^\s*/.exec(line)[0] + (/[{([]\s*$/.test(line) ? '  ' : ''); if (pad) { e.preventDefault(); insertAt(ta, '\n' + pad); } }
    if (e.key !== 'Tab' && e.key !== 'Shift') free.current = false;
  };
  return html`<div class="ca"><div class="ca-in"><ol class="ca-n" aria-hidden="true">${Array.from({ length: lines }, (_, i) => html`<li key=${i} class=${error === i + 1 ? 'is-bad' : ''}>${i + 1}</li>`)}</ol><div class="ca-t"><pre aria-hidden="true">${art}${'\n'.repeat(Math.max(1, lines - value.split('\n').length + 1))}</pre><textarea ref=${ref} value=${value} aria-label=${label} aria-invalid=${!!error} spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" onInput=${(e) => onInput(e.target.value)} onKeyDown=${key} onBlur=${() => { free.current = false; }} /></div></div></div>`;
}

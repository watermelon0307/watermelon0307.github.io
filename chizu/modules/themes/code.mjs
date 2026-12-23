// 進階：自己的 CSS、單獨改某個顏色、匯入匯出。改了馬上看得到；弄壞了網址加 ?safe 就能不套用 CSS 打開。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { look, setLook, themeNow, isDark } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
import { toHex } from '../../core/color.mjs';
import { Btn, IconBtn, Icon, Card, Field, Toggle, Note, Row, List, useDebounced, copyText, toast } from '../../core/ui.mjs';
import { nowHex } from './check.mjs';
import { goesOutside } from './tools.mjs';

const VARS = [['--accent', '主色'], ['--accent-ink', '主色上的字'], ['--accent-soft', '選到的底'], ['--accent-line', '選到的框'], ['--bg', '頁面'], ['--side', '側欄'], ['--surface', '卡片'], ['--surface-2', '次層'], ['--raised', '選單與面板'], ['--ink', '內文'], ['--ink-2', '次要文字'], ['--ink-3', '說明小字'], ['--ai', '芝芝的紫'], ['--focus', '鍵盤焦點']];
const SNIPS = [['卡片加一點陰影', '.cz-card { box-shadow: 0 6px 24px rgba(0, 0, 0, .06); }'], ['標題用主色底線', '.cz-ph h1 { text-decoration: underline 6px var(--accent); text-underline-offset: 2px; text-decoration-skip-ink: none; }'], ['側欄更窄的行距', '.sh-nav a { min-height: 34px; }'], ['筆記的字大一點', '.cz-md { font-size: 1.08em; }']];
// 大括號與引號有沒有成對：少一個括號時，瀏覽器會把後面整段都丟掉，又不會說原因
export function checkCSS(css) {
  const at = []; let line = 1, q = null, cm = false; for (let i = 0; i < css.length; i++) { const c = css[i], n = css[i + 1]; if (c === '\n') { line++; if (q) return { line: line - 1, text: '引號沒有關起來' }; continue; } if (cm) { if (c === '*' && n === '/') { cm = false; i++; } continue; } if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (c === '/' && n === '*') { cm = true; i++; } else if (c === '"' || c === "'") q = c; else if (c === '{') at.push(line); else if (c === '}' && !at.length) return { line, text: '多了一個 }' }; else if (c === '}') at.pop(); }
  return cm ? { line, text: '註解沒有關起來，少了 */' } : at.length ? { line: at[at.length - 1], text: '這裡開始的 { 沒有關起來' } : null;
}
function Code() {
  const [v, set] = useState(look('css')), on = look('css.on'), save = useDebounced((x) => settings.set('theme.css', x || undefined), 260), err = checkCSS(v), ref = useRef(), out = goesOutside(v), safe = new URLSearchParams(location.search).has('safe');
  const change = (x) => { set(x); save(x); };
  const keys = (e) => { if (e.key !== 'Tab' || e.shiftKey || e.isComposing) return; e.preventDefault(); const el = e.currentTarget, s = el.selectionStart; el.setRangeText('  ', s, el.selectionEnd, 'end'); change(el.value); };
  return html`<${Card} class="thm-code"><header><h3>自己的 CSS</h3><${Toggle} label="套用自己的 CSS" on=${on} onChange=${(x) => setLook({ 'css.on': x })} /></header>
    ${safe && html`<${Note} tone="warn">現在是安全模式，這段 CSS 沒有套用。改好之後把網址的 ?safe 拿掉再打開。</${Note}>`}
    <textarea ref=${ref} value=${v} onInput=${(e) => change(e.target.value)} onKeyDown=${keys} spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="CSS" placeholder=${'.cz-card {\n  border-radius: 20px;\n}'} />
    <div class="thm-code-f">${err ? html`<span class="is-bad"><${Icon} n="warning" />第 ${err.line} 行：${err.text}</span>` : v ? html`<span><${Icon} n="check" />${on ? '已套用' : '沒有錯誤，打開右上角就會套用'}</span>` : html`<span>改了馬上看得到。畫面壞掉時，在網址後面加上 ?safe 就能打開。</span>`}</div>
    ${out && html`<${Note} tone="warn">這段 CSS 會連到外部網站，對方看得到你什麼時候打開芝芝。</${Note}>`}
    <div class="thm-ideas">${SNIPS.map(([name, css]) => html`<button type="button" key=${name} onClick=${() => { change((v.trim() ? v.trimEnd() + '\n\n' : '') + css + '\n'); setLook({ 'css.on': true }); }}><${Icon} n="plus" />${name}</button>`)}</div></${Card}>`;
}
function Vars() {
  const own = look('vars') || {}, [seen, see] = useState({}); useEffect(() => { const id = requestAnimationFrame(() => see(Object.fromEntries(VARS.map(([k]) => [k, nowHex(k)])))); return () => cancelAnimationFrame(id); }, [themeNow.value, isDark.value, JSON.stringify(own)]);
  const put = (k, v) => { const o = { ...own }; if (v) o[k] = v; else delete o[k]; settings.set('theme.vars', Object.keys(o).length ? o : undefined); };
  return html`<${Card} class="thm-vars"><header><h3>單獨改一個顏色</h3>${!!Object.keys(own).length && html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('theme.vars', undefined)}>全部還原</${Btn}>`}</header><p class="cz-side">蓋在任何主題上面，白天和夜晚都一樣。想分開調整，請做一套自己的主題。</p>
    <div class="thm-var-g">${VARS.map(([k, name]) => html`<label key=${k} class=${own[k] ? 'is-own' : ''}><span class="thm-sw" style=${{ background: `var(${k})` }}><input type="color" value=${own[k] || seen[k] || '#000000'} aria-label=${name} onInput=${(e) => put(k, toHex(e.target.value))} /></span><span><b>${name}</b><code>${own[k] || seen[k] || ''}</code></span>${own[k] && html`<${IconBtn} n="arrow-counter-clockwise" size="s" label=${`還原「${name}」`} onClick=${(e) => { e.preventDefault(); put(k, null); }} />`}</label>`)}</div></${Card}>`;
}
export function Advanced({ onImport, onExport, onReset }) {
  return html`<div class="thm-adv"><${Code} /><${Vars} /><${Card}><h3>帶著走</h3><${List}><${Row} icon="export" title="匯出現在的外觀" sub="主題、介面設定、自訂 CSS 存成一個檔案" onClick=${onExport} /><${Row} icon="download-simple" title="匯入外觀" sub="套用別人分享的，或另一台裝置匯出的" onClick=${onImport} /><${Row} icon="copy" title="複製給芝芝的說法" sub="例如：換成抹茶主題、字大一點、背景換成星星" onClick=${async () => { await copyText('換成抹茶主題，字大一點'); toast('已複製，貼給芝芝試試'); }} /><${Row} icon="arrow-counter-clockwise" title="全部恢復預設" sub="你做的主題會留著" onClick=${onReset} /></${List}></${Card}></div>`;
}

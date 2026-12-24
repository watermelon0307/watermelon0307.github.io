// 程式碼、終端機、JSON、數學式、算一算、看不懂的原文。都是「一個輸入框疊在上色的字上面」。
import { HtmlFrame } from '../../core/ui/frame.mjs';
import { html, useRef, useState, useMemo, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { cx, copyText, isMac } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn, Btn } from '../../core/ui/base.mjs';
import { menu, toast } from '../../core/ui/overlay.mjs';
import { highlight, LANGS, langOf, langName } from '../highlight.mjs';
import { evaluateNote, NOTE_HELP } from '../../calc/calcnote.mjs';
import { parseTex } from '../../fmt/tex.mjs';
import { MathView } from '../inline-view.mjs';
import { justAdded } from '../ctx.mjs';
import { today } from '../../core/time.mjs';

const Hl = ({ code, lang }) => useMemo(() => highlight(code, lang).map((x, i) => (x.c ? html`<i key=${i} class=${'h-' + x.c}>${x.t}</i>` : x.t)), [code, lang]);
const PAIR = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };

// 輸入框：Tab 縮排、Enter 保持縮排、括號成對、上下鍵走得出去、Esc 選起整塊
export function CodeArea({ b, ed, up, lang, label, wrap, placeholder, onDone, pair = true }) {
  const t = useRef(), born = useRef(performance.now());
  useEffect(() => { if (justAdded(b.id)) t.current?.focus(); }, []);
  // 用瀏覽器的插入文字：游標、輸入法狀態都不會亂；復原由外層編輯器記
  const put = (s, from, to, back = 0) => { const e = t.current; e.setRangeText(s, from, to, 'end'); if (back) e.selectionStart = e.selectionEnd = e.selectionEnd - back; up({ content: e.value }, { merge: 'code' }); };
  const key = (e) => {
    if (e.isComposing) return; const x = e.currentTarget, v = x.value, a = x.selectionStart, z = x.selectionEnd, mod = isMac ? e.metaKey : e.ctrlKey, k = e.key, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && k.toLowerCase() === 'z') { stop(); if (e.shiftKey) ed.redo(); else ed.undo(); return; }
    if (k === 'Escape') { stop(); ed.pick([b.id]); return; }
    if (mod && k === 'Enter') { stop(); if (onDone) onDone(); ed.leave(b.id, 1); return; }
    if (!v && (k === ' ' || (k === 'Enter' && !mod)) && performance.now() - born.current < 900) { stop(); return; }   // 打 ``` 馬上就變成程式碼，習慣再按的那個空白或 Enter 不要留下來
    if (k === 'Backspace' && !v) { stop(); ed.turn('paragraph', undefined, [b.id]); ed.focus(b.id); return; }
    if ((k === 'ArrowUp' && a === z && !v.slice(0, a).includes('\n')) || (k === 'ArrowLeft' && !a && !z)) { stop(); ed.leave(b.id, -1); return; }
    if ((k === 'ArrowDown' && a === z && !v.slice(z).includes('\n')) || (k === 'ArrowRight' && a === z && z === v.length)) { stop(); ed.leave(b.id, 1); return; }
    if (k === 'Tab') {
      stop(); const s = v.lastIndexOf('\n', a - 1) + 1; if (a === z && !e.shiftKey) { put('  ', a, z); return; }
      const e0 = v.indexOf('\n', z); const end = e0 < 0 ? v.length : e0, lines = v.slice(s, end).split('\n'), out = lines.map((l) => (e.shiftKey ? l.replace(/^( {1,2}|\t)/, '') : '  ' + l)).join('\n'); x.setRangeText(out, s, end, 'select'); up({ content: x.value }, { merge: 'code' }); return;
    }
    if (k === 'Enter' && !mod) { const s = v.lastIndexOf('\n', a - 1) + 1, ind = /^[ \t]*/.exec(v.slice(s, a))[0], open = pair && /[{[(:]\s*$/.test(v.slice(s, a)), close = pair && open && /^[}\])]/.test(v.slice(z)); stop(); put('\n' + ind + (open ? '  ' : '') + (close ? '\n' + ind : ''), a, z, close ? ind.length + 1 : 0); return; }
    if (pair && !mod && PAIR[k] && a === z && (k === '(' || k === '[' || k === '{') && /^([\s)\]},;]|$)/.test(v.slice(z))) { stop(); put(k + PAIR[k], a, z, 1); return; }
    if (pair && a === z && /[)\]}]/.test(k) && v[a] === k) { stop(); x.selectionStart = x.selectionEnd = a + 1; }
  };
  return html`<div class=${cx('ed-ca', wrap !== false && 'is-wrap')}><pre aria-hidden="true"><${Hl} code=${b.content} lang=${lang} />${'\n'}</pre><textarea ref=${t} data-ed value=${b.content} placeholder=${placeholder} aria-label=${label} spellcheck=${false} autocapitalize="off" autocorrect="off" autocomplete="off" wrap=${wrap === false ? 'off' : 'soft'} onInput=${(e) => up({ content: e.target.value }, { merge: 'code' })} onKeyDown=${key} /></div>`;
}
const Still = ({ b, lang, wrap }) => html`<div class=${cx('ed-ca', wrap !== false && 'is-wrap')}><pre><${Hl} code=${b.content} lang=${lang} /></pre></div>`;
const Copy = ({ text }) => html`<${IconBtn} n="copy" label="複製" size="s" onClick=${async () => { if (await copyText(text)) toast('已複製', { icon: 'check' }); }} />`;

function Code({ b, ed, up }) {
  const l = langOf(b.lang), web = l === 'html' && b.content.trim(), [run, setRun] = useState(false);
  const pick = (e) => menu(e, [{ label: '太長的行自動換行', icon: 'wrap-text', checked: !b.nowrap, run: () => up({ nowrap: b.nowrap ? undefined : true }) }, '-', ...LANGS.map(([v, label]) => ({ label, checked: l === v, run: () => up({ lang: v === 'text' ? '' : v }) }))], { title: '語言' });
  return html`<div class="ed-code"><header>${ed ? html`<button type="button" onClick=${pick}>${langName(b.lang)}<${Icon} n="chevron-down" /></button>` : html`<span>${langName(b.lang)}</span>`}${b.title && html`<b>${b.title}</b>`}<s />${web && html`<${IconBtn} n=${run ? 'code' : 'play'} label=${run ? '回到程式碼' : '看結果'} size="s" on=${run} onClick=${() => setRun(!run)} />`}<${Copy} text=${b.content} /></header>
    ${run && web ? html`<${HtmlFrame} class="ed-code-f" code=${b.content} />` : ed ? html`<${CodeArea} b=${b} ed=${ed} up=${up} lang=${l} label="程式碼" wrap=${!b.nowrap} placeholder="貼上或輸入程式碼" />` : html`<${Still} b=${b} lang=${l} wrap=${!b.nowrap} />`}</div>`;
}
const Terminal = ({ b, ed, up }) => html`<div class="ed-code is-term"><header><span>終端機</span><s /><${Copy} text=${b.content.split('\n').map((x) => x.replace(/^\s*[$>%]\s?/, '')).join('\n')} /></header>${ed ? html`<${CodeArea} b=${b} ed=${ed} up=${up} lang="bash" label="終端機指令" pair=${false} placeholder="$ 指令" />` : html`<${Still} b=${b} lang="bash" />`}</div>`;

function Json({ b, ed, up }) {
  const st = useMemo(() => { if (!b.content.trim()) return {}; try { return { v: JSON.parse(b.content) }; } catch (e) { const m = /position (\d+)/.exec(e.message), line = m ? b.content.slice(0, +m[1]).split('\n').length : 0; return { bad: line ? `第 ${line} 行附近的格式不對` : '格式不對' }; } }, [b.content]);
  const n = Array.isArray(st.v) ? st.v.length + ' 筆' : st.v && typeof st.v === 'object' ? Object.keys(st.v).length + ' 個欄位' : '';
  return html`<div class="ed-code"><header><span>JSON</span><small class=${st.bad ? 'is-bad' : ''}>${st.bad || n}</small><s />${ed && html`<${IconBtn} n="align-left" label="排整齊" size="s" disabled=${!!st.bad || !b.content.trim()} onClick=${() => up({ content: JSON.stringify(st.v, null, 2) }, { label: '排整齊' })} />`}<${Copy} text=${b.content} /></header>${ed ? html`<${CodeArea} b=${b} ed=${ed} up=${up} lang="json" label="JSON" placeholder=${'{ "名稱": "內容" }'} />` : html`<${Still} b=${b} lang="json" />`}</div>`;
}

function Mathx({ b, ed, up }) {
  const [on, set] = useState(false), box = useRef(), bad = useMemo(() => { try { return b.content.trim() ? parseTex(b.content).errors?.[0] : null; } catch (e) { return e; } }, [b.content]), empty = !b.content.trim();
  useEffect(() => { if (!ed) return; const h = (e) => { if (!box.current?.contains(e.target)) set(false); }; if (on) document.addEventListener('pointerdown', h, true); return () => document.removeEventListener('pointerdown', h, true); }, [on]);
  const open = ed && (on || empty);
  return html`<div class=${cx('ed-math', open && 'is-open')} ref=${box} onFocusIn=${() => ed && set(true)}>
    ${empty ? !ed && null : html`<div class="ed-math-v" onClick=${() => { if (ed) { set(true); requestAnimationFrame(() => box.current?.querySelector('textarea')?.focus()); } }}><${MathView} tex=${b.content} display /></div>`}
    ${ed && html`<div class="ed-math-e"><${CodeArea} b=${b} ed=${ed} up=${up} lang="text" label="LaTeX 數學式" placeholder=${'例如：\\frac{a}{b}、x^2、\\sqrt{2}'} pair=${false} onDone=${() => set(false)} />${bad && html`<small class="is-bad">${bad.message || String(bad)}</small>`}</div>`}</div>`;
}

function Calc({ b, ed, up }) {
  const now = today(), out = useMemo(() => { try { return evaluateNote(b.content, { now }); } catch { return []; } }, [b.content, now]), lines = b.content.split('\n'), pre = useRef(), [hs, setHs] = useState([]);
  // 每一行可能折成好幾行，答案要對齊那一行的高度
  useLayoutEffect(() => { const p = pre.current; if (!p) return; const m = () => { const h = [...p.children].map((x) => x.offsetHeight); setHs((o) => (o.length === h.length && o.every((v, i) => v === h[i]) ? o : h)); }; m(); const r = new ResizeObserver(m); r.observe(p); return () => r.disconnect(); }, [b.content]);
  const help = (e) => menu(e, NOTE_HELP.map((x) => ({ label: x.title, hint: x.result, icon: 'plus', run: () => up({ content: (b.content.trim() ? b.content.replace(/\n*$/, '\n') : '') + x.example }) })), { title: '可以這樣算', width: 320 });
  const cls = (r) => (!r ? '' : r.kind === 'heading' ? 'is-h' : r.kind === 'comment' || r.kind === 'note' ? 'is-c' : r.error ? 'is-e' : '');
  return html`<div class="ed-calc"><header><${Icon} n="calculator" /><span>算一算</span><s />${ed && html`<${Btn} size="s" kind="plain" onClick=${help}>可以怎麼算</${Btn}>`}<${Copy} text=${lines.map((l, i) => l + (out[i]?.display && !out[i].error ? ' = ' + out[i].display : '')).join('\n')} /></header>
    <div class="ed-calc-g"><div class="ed-calc-l"><div class="ed-calc-m" aria-hidden="true" ref=${pre}>${lines.map((l, i) => html`<div key=${i} class=${cls(out[i])}>${l || '\u200b'}</div>`)}</div>${ed && html`<${CodeArea} b=${b} ed=${ed} up=${up} lang="text" label="算式，一行一個" pair=${false} placeholder=${'單價 = 120\n數量 = 3\n單價 * 數量'} />`}</div>
      <div class="ed-calc-r" aria-live="polite">${lines.map((_, i) => { const r = out[i]; return html`<div key=${i} style=${{ height: hs[i] ? hs[i] + 'px' : undefined }}>${r?.error ? html`<small title=${r.error.message || r.error}>${(r.error.message || String(r.error)).slice(0, 26)}</small>` : r?.display ? html`<button type="button" class="num" title="複製答案" onClick=${async () => { if (await copyText(r.display)) toast('已複製 ' + r.display, { icon: 'check' }); }}>${r.display}</button>` : null}</div>`; })}</div></div></div>`;
}
function Raw({ b, ed, up }) { return html`<div class="ed-code is-raw"><header><span>${b.format ? '原文：' + b.format : '原文'}</span><small>這一段用不上現有的區塊，原樣留著</small><s /><${Copy} text=${b.content} /></header>${ed ? html`<${CodeArea} b=${b} ed=${ed} up=${up} lang=${/^\s*</.test(b.content) ? 'html' : /^\s*[[{]/.test(b.content) ? 'json' : 'text'} label="原文" pair=${false} />` : html`<${Still} b=${b} lang="text" />`}</div>`; }

export default { code: Code, terminal: Terminal, json: Json, math: Mathx, calc: Calc, raw: Raw };

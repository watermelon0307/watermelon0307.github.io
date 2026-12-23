// 程式碼、終端機、JSON。打字的是一個透明的輸入框，底下那一層是上了色的同一段文字，兩層字距行距完全一樣。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { cx, download } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { Seg } from '../../core/ui/form.mjs';
import { menu, prompt } from '../../core/ui/overlay.mjs';
import { readJson } from '../../calc/json.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { LANGS, NOTE_MARK, highlight, linesHtml, langOf, langName, langExt, guessLang } from './tokens.mjs';
import { Box, Tool, More, leaveKeys, copy } from './kit.mjs';

// ── 輸入區 ──
const type = (el, text) => { if (!document.execCommand('insertText', false, text)) { el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); } };   // execCommand 會留在瀏覽器自己的復原紀錄裡
const unitOf = (text, lang) => (/^\t/m.test(text) ? '\t' : /^ {2}\S/m.test(text) ? '  ' : /^(?:py|java|c|cpp|cs|go|rust|php|swift|kt)$/.test(lang) ? '    ' : '  ');
// 整行一起改：縮排、退縮、變成註解
function eachLine(el, fn) {
  const v = el.value, a = v.lastIndexOf('\n', el.selectionStart - 1) + 1, end = el.selectionEnd > a && v[el.selectionEnd - 1] === '\n' ? el.selectionEnd - 1 : el.selectionEnd, b = v.indexOf('\n', end) < 0 ? v.length : v.indexOf('\n', end), many = v.slice(a, b).includes('\n');
  const from = el.selectionStart, old = v.slice(a, b), next = fn(old.split('\n')).join('\n');
  if (next === old) return;
  el.setSelectionRange(a, b); type(el, next);
  const d = next.length - old.length;
  if (many) el.setSelectionRange(a, a + next.length); else el.setSelectionRange(Math.max(a, from + d), Math.max(a, from + d));
}
function typing(e, lang) {
  const el = e.target, v = el.value, a = el.selectionStart, b = el.selectionEnd, unit = unitOf(v, lang), mod = e.metaKey || e.ctrlKey;
  if (e.key === 'Tab' && !mod) {
    e.preventDefault();
    if (e.shiftKey) eachLine(el, (l) => l.map((x) => x.replace(/^(?:\t| {1,4})/, (s) => (unit === '\t' ? '' : s.slice(unit.length)))));
    else if (v.slice(a, b).includes('\n')) eachLine(el, (l) => l.map((x) => (x ? unit + x : x))); else type(el, unit);
    return true;
  }
  if (e.key === 'Enter' && !mod && !e.shiftKey) {
    e.preventDefault();
    const line = v.slice(v.lastIndexOf('\n', a - 1) + 1, a), pad = /^[ \t]*/.exec(line)[0], opens = /[{([:]\s*$/.test(line) && lang, shuts = opens && /^[})\]]/.test(v.slice(b));
    type(el, '\n' + pad + (opens ? unit : '') + (shuts ? '\n' + pad : ''));
    if (shuts) { const p = el.selectionStart - pad.length - 1; el.setSelectionRange(p, p); }
    return true;
  }
  if (e.key === '/' && mod && lang && !['html', 'css', 'json', 'md'].includes(lang)) {
    e.preventDefault(); e.stopPropagation();
    const m = NOTE_MARK[lang] || '//';
    eachLine(el, (l) => { const on = l.filter((x) => x.trim()).every((x) => x.trimStart().startsWith(m)); return l.map((x) => (!x.trim() ? x : on ? x.replace(new RegExp('^(\\s*)' + m.replace(/[/#-]/g, '\\$&') + ' ?'), '$1') : x.replace(/^(\s*)/, '$1' + m + ' '))); });
    return true;
  }
  return false;
}
/** 上了色、可以打字的一段程式。api、id 給了才會在最上最下時離開到前後一塊 */
export function CodeArea({ value = '', lang = '', onInput, onPaste, readOnly, numbers, wrap, label = '程式碼', placeholder, api, id, areaRef, enter = true }) {
  const ghost = !value && !readOnly && placeholder, inner = useMemo(() => linesHtml(ghost ? ghost.split('\n').map((l) => [['', l]]) : highlight(value, lang)), [value, lang, ghost]), digits = String(value.split('\n').length).length;
  const key = (e) => {
    if (e.isComposing || leaveKeys(e, api || { leave() {}, selectBlocks: () => e.target.blur() }, id) || typing(e, langOf(lang))) return;
    if (e.key === 'Backspace' && !value && api) { e.preventDefault(); const p = createBlock('paragraph'); api.replace([id], [p]); }
  };
  return html`<div class=${cx('eb-cs', wrap && 'is-wrap', numbers && 'is-num')} style=${{ '--g': digits + 'ch' }}><div class="eb-cm">
    <pre class=${cx('eb-cl', ghost && 'is-ghost')} aria-hidden=${readOnly ? undefined : 'true'} dangerouslySetInnerHTML=${{ __html: inner }} />
    ${!readOnly && html`<textarea ref=${areaRef} class="eb-ct" value=${value} aria-label=${label} placeholder=${placeholder} spellcheck=${false} autocapitalize="off" autocomplete="off" autocorrect="off" wrap=${wrap ? 'soft' : 'off'} data-enter=${enter ? '' : undefined} onInput=${(e) => onInput(e.currentTarget.value)} onPaste=${onPaste} onKeyDown=${key} />`}</div></div>`;
}

// ── 程式碼 ──
const LONG = 40;
function CodeBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '', lang = block.lang || '', lines = text.split('\n').length, [open, setOpen] = useState(false), cut = readOnly && lines > LONG + 6 && !open;
  const pick = (e) => menu(e.currentTarget, LANGS.map(([v, label]) => ({ label, checked: v === langOf(lang) && (!!v || !lang), run: () => update({ lang: v }, { label: '換語言' }) })), { title: '語言' });
  // 空的時候貼上一整段，順便認出是什麼語言
  const paste = (e) => { if (text || lang) return; const t = e.clipboardData.getData('text/plain'), v = t.includes('\n') && guessLang(t); if (v) setTimeout(() => api.update(block.id, { lang: v }, { merge: 'code' + block.id })); };
  const more = () => [
    { label: '行號', icon: 'list-ordered', checked: block.numbers !== false, run: () => update({ numbers: block.numbers === false ? undefined : false }, { label: '行號' }) },
    { label: '太長就換行', icon: 'wrap-text', checked: !!block.wrap, run: () => update({ wrap: !block.wrap }, { label: '換行' }) },
    { label: block.title ? '改檔名' : '加上檔名', icon: 'file-code', run: async () => { const v = await prompt({ title: '檔名', value: block.title || '', placeholder: 'main.' + langExt(lang) }); if (v !== null) update({ title: v.trim() || undefined }, { label: '檔名' }); } },
    { label: '下載成檔案', icon: 'download', disabled: !text, run: () => download(text, block.title || 'code.' + langExt(lang), 'text/plain;charset=utf-8') }
  ];
  return html`<${Box} kind="code" ...${{ selected, readOnly }}>
    <header class="eb-ch">${readOnly ? html`<span>${lang ? langName(lang) : ''}</span>` : html`<button type="button" onClick=${pick} aria-haspopup="menu">${langName(lang)}<${Icon} n="chevron-down" /></button>`}
      ${block.title && html`<b>${block.title}</b>`}<i />${!readOnly && html`<${More} items=${more} />`}<${Tool} n="copy" label="複製" onClick=${() => copy(text)} /></header>
    <${CodeArea} value=${cut ? text.split('\n').slice(0, LONG).join('\n') : text} lang=${lang} readOnly=${readOnly} numbers=${block.numbers !== false && lines > 1} wrap=${block.wrap} api=${api} id=${block.id} placeholder="貼上或寫下程式碼" onPaste=${paste} onInput=${(content) => update({ content }, { merge: 'code' + block.id, label: '打字' })} />
    ${cut && html`<button type="button" class="eb-more" onClick=${() => setOpen(true)}>展開全部 ${lines} 行</button>`}</${Box}>`;
}

// ── 終端機 ──
const PROMPT = /^(?:[\w.-]+@[\w.-]+[^\n$#%]*)?(?:\$|%|❯|➜|PS [^\n>]*>)[ \t]+/;
export const commandsOf = (text) => { const l = text.split('\n').filter((x) => PROMPT.test(x)); return l.length ? l.map((x) => x.replace(PROMPT, '')).join('\n') : text; };
function TerminalBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '';
  return html`<${Box} kind="term" ...${{ selected, readOnly }}><header class="eb-ch"><span><${Icon} n="terminal" />終端機</span><i /><${Tool} n="copy" label="複製指令" onClick=${() => copy(commandsOf(text), '指令複製好了')} /></header>
    <${CodeArea} value=${text} lang="term" readOnly=${readOnly} wrap api=${api} id=${block.id} label="終端機" placeholder="$ npm install" onInput=${(content) => update({ content }, { merge: 'code' + block.id, label: '打字' })} /></${Box}>`;
}

// ── JSON ──
const kindOf = (v) => (v === null ? 'v' : typeof v === 'string' ? 's' : typeof v === 'boolean' ? 'v' : 'n');
function JsonNode({ name, value, depth }) {
  const box = value !== null && typeof value === 'object', arr = Array.isArray(value), keys = box ? Object.keys(value) : [], [open, set] = useState(depth < 2 && keys.length <= 60), [n, more] = useState(100), [all, full] = useState(false);
  const label = name !== undefined && html`<span class="tk-a">${name}</span>：`;
  if (!box) { const t = typeof value === 'string' ? JSON.stringify(value) : String(value); return html`<li><span class="eb-jn">${label}<button type="button" class=${'tk-' + kindOf(value)} title="點一下複製" onClick=${() => (t.length > 200 && !all ? full(true) : copy(typeof value === 'string' ? value : t))}>${t.length > 200 && !all ? t.slice(0, 200) + '…' : t}</button></span></li>`; }
  const size = arr ? `${keys.length} 項` : `${keys.length} 個欄位`;
  return html`<li><span class="eb-jn">${keys.length ? html`<button type="button" class=${cx('eb-jt', open && 'is-open')} aria-expanded=${open} onClick=${() => set(!open)}><${Icon} n="chevron-right" />${label}<small>${arr ? '[' : '{'} ${size} ${arr ? ']' : '}'}</small></button>` : html`${label}<small>${arr ? '[ ]' : '{ }'}</small>`}</span>
    ${open && keys.length > 0 && html`<ul>${keys.slice(0, n).map((k) => html`<${JsonNode} key=${k} name=${k} value=${value[k]} depth=${depth + 1} />`)}${keys.length > n && html`<li><button type="button" class="eb-more" onClick=${() => more(n + 200)}>再顯示一些，還有 ${keys.length - n} 個</button></li>`}</ul>`}</li>`;
}
function JsonBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '', read = useMemo(() => (text.trim() ? readJson(text) : null), [text]), [mode, setMode] = useState(text.trim() ? 'tree' : 'text'), tree = mode === 'tree' && read?.ok;
  const put = (space) => { if (read?.ok) update({ content: JSON.stringify(read.value, null, space) }, { label: '整理 JSON' }); };
  return html`<${Box} kind="code" class="is-json" ...${{ selected, readOnly }}><header class="eb-ch">${read?.ok ? html`<${Seg} size="s" label="檢視方式" value=${mode} onChange=${setMode} options=${[{ v: 'tree', label: '樹狀' }, { v: 'text', label: '文字' }]} />` : html`<span>JSON</span>`}<i />
      ${!readOnly && read?.ok && html`<${Tool} n="wand-sparkles" label="整理排版" onClick=${() => put(2)} /><${Tool} n="fold-vertical" label="壓成一行" onClick=${() => put()} />`}<${Tool} n="copy" label="複製" onClick=${() => copy(text)} /></header>
    ${tree ? html`<ul class="eb-json"><${JsonNode} value=${read.value} depth=${0} /></ul>` : html`<${CodeArea} value=${text} lang="json" readOnly=${readOnly} numbers=${text.includes('\n')} api=${api} id=${block.id} label="JSON" placeholder='{ "名稱": "芝芝" }' onInput=${(content) => { setMode('text'); update({ content }, { merge: 'code' + block.id, label: '打字' }); }} />`}
    ${read && !read.ok && html`<p class="eb-err" role="note">${read.line ? `第 ${read.line} 行：` : ''}${read.error}</p>`}</${Box}>`;
}

const raw = (b) => b.content || '', keep = (b) => ({ content: b.content || '' });
defineBlock({ type: 'code', name: '程式碼', group: 'code', icon: 'code', keywords: 'code program 語法 javascript python', View: CodeBlock, toText: raw, turnInto: ['terminal', 'json', 'diagram', 'math'], from: keep });
defineBlock({ type: 'terminal', name: '終端機', group: 'code', icon: 'terminal', keywords: 'terminal shell console 指令 命令列', View: TerminalBlock, toText: raw, turnInto: ['code'], from: keep });
defineBlock({ type: 'json', name: 'JSON', group: 'code', icon: 'braces', keywords: 'json 資料 樹狀', View: JsonBlock, toText: raw, turnInto: ['code'], from: keep });

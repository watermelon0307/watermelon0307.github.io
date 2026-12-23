// 新增、匯入、存成檔案。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { sheet, toast, pickFiles, download, Btn, Field, Input, Select, TagField, Options, Note } from '../../core/ui.mjs';
import { CodeArea } from '../../editor/blocks/code.mjs';
import { LANGS, langExt, langOf } from '../../editor/blocks/tokens.mjs';
import { createSnippet, langFor, guessTitle, parseCmds, bodyOf, isSet, cmdsOf } from './data.mjs';
import { keysIn, hideKeys } from './danger.mjs';
import { loadStyle } from './style.mjs';

export const langOptions = LANGS.map(([v, label]) => ({ v, label }));
export const fileName = (s, ext = isSet(s) ? 'sh' : langExt(s.lang)) => (/\.\w{1,5}$/.test(s.title || '') ? s.title : `${s.title || 'code'}.${ext}`).replace(/[\\/:*?"<>|]/g, ' ').trim();
export const saveFile = (s) => download(bodyOf(s) + '\n', fileName(s), 'text/plain;charset=utf-8');
export const KeyNote = ({ code, onHide }) => keysIn(code).length > 0 && html`<${Note} tone="warn" icon="key-round" action=${html`<${Btn} size="s" onClick=${onHide}>換成空格</${Btn}>`}>裡面好像有真的金鑰</${Note}>`;

function New({ close, first, done }) {
  const [d, set] = useState({ type: 'code', title: '', lang: '', code: '', tags: [], ...first }), put = (p) => set((x) => ({ ...x, ...p })), kit = d.type === 'set', rows = kit ? parseCmds(d.code) : [], ok = kit ? rows.length || d.title.trim() : d.code.trim() || d.title.trim();
  const type = (code) => put({ code, ...(!d.picked && !kit && { lang: code.trim() ? langFor(code) : '' }) });
  const save = () => { const o = createSnippet({ title: d.title, type: d.type, tags: d.tags, ...(kit ? { cmds: rows, lang: 'bash' } : { code: d.code.replace(/\s+$/, ''), lang: d.lang }) }); close(); if (done) done(o); else go('#/snippets/' + o.id); };
  return html`<div class="cz-form sn-new"><${Options} label="存什麼" cols=${2} value=${d.type} onChange=${(t) => put({ type: t })} options=${[{ v: 'code', label: '一段程式', icon: 'code' }, { v: 'set', label: '一組指令', icon: 'square-terminal' }]} />
    <${Field} label=${kit ? '指令' : '程式碼'} hint=${kit ? '一行一個，# 開頭是下一行的說明' : '用 ${名稱} 留空格，複製的時候再填'}><div class="sn-box eb"><${CodeArea} value=${d.code} lang=${kit ? 'bash' : d.lang} label=${kit ? '指令' : '程式碼'} enter=${false} wrap=${kit} placeholder=${kit ? '# 看最近的提交\ngit log --oneline -20' : '貼上或寫下程式碼'} onInput=${type} /></div></${Field}>
    <${KeyNote} code=${d.code} onHide=${() => put({ code: hideKeys(d.code) })} />
    <${Field} label="名稱"><${Input} value=${d.title} placeholder=${guessTitle({ ...d, cmds: rows }) || '這段在做什麼'} onInput=${(title) => put({ title })} onEnter=${() => ok && save()} /></${Field}>
    ${!kit && html`<${Field} label="語言"><${Select} label="語言" value=${langOf(d.lang)} options=${langOptions} onChange=${(lang) => put({ lang, picked: true })} /></${Field}>`}
    <${Field} label="標籤"><${TagField} value=${d.tags} onChange=${(tags) => put({ tags })} /></${Field}>
    <${Btn} kind="primary" size="l" block disabled=${!ok} onClick=${save}>${kit && rows.length > 1 ? `存起來，${rows.length} 個指令` : '存起來'}</${Btn}></div>`;
}
export async function openNew(first, done) { await loadStyle(); return sheet(({ close }) => html`<${New} close=${close} first=${first} done=${done} />`, { title: '新片段', size: 'm', sticky: true }); }

// Markdown 裡的每一段程式都是一份，名字用上面最近的標題或那一行字
export function fromMarkdown(text) {
  const out = []; let name = '', open = null, para = [];
  for (const l of String(text).replace(/\r/g, '').split('\n')) {
    if (open) { if (l.trim().startsWith(open.end)) { out.push({ title: name, lang: open.lang, code: open.code.join('\n'), note: open.note }); open = null; para = []; } else open.code.push(l); continue; }
    const f = /^\s*(`{3,}|~{3,})\s*([\w+#-]*)/.exec(l), h = /^#{1,6}\s+(.+?)\s*#*$/.exec(l); if (f) open = { end: f[1], lang: langOf(f[2]) || f[2], code: [], note: para.join('\n').trim() }; else if (h) { name = h[1]; para = []; } else para.push(l);
  }
  if (open?.code.length) out.push({ title: name, lang: open.lang, code: open.code.join('\n'), note: open.note }); return out;
}
/** 檔案 → 要新增的片段（還沒存） */
export function readFile(name, text) {
  if (/\.(?:md|markdown)$/i.test(name)) { const l = fromMarkdown(text); if (l.length) return l; } if (/\0/.test(text.slice(0, 2000))) return []; const base = name.replace(/\.[^.]+$/, ''), lang = langFor(text, name);
  return lang === 'bash' && !/^#!/.test(text) && parseCmds(text).filter((c) => c.say).length > 1 ? [{ type: 'set', title: base, lang, cmds: parseCmds(text) }] : [{ title: name, lang, code: text.replace(/\r\n/g, '\n').replace(/\s+$/, '') }];
}
export async function importFiles(files) {
  const list = files || await pickFiles({ multiple: true }); if (!list?.length) return; const got = [], bad = [];
  for (const f of list) { if (f.size > 2e6) { bad.push(`「${f.name}」超過 2 MB`); continue; } const l = readFile(f.name, await f.text()); if (l.length) got.push(...l); else bad.push(`「${f.name}」不是文字檔`); }
  if (got.length) { const made = store.tx('匯入片段', () => got.map(createSnippet)); toast(`放進 ${made.length} 份片段`, { undo: true }); go('#/snippets/' + made[0].id); } if (bad.length) toast(bad[0] + (bad.length > 1 ? `，還有 ${bad.length - 1} 個檔案沒放進來` : '，沒有放進來'), { tone: 'warn' });
}
const fence = (code) => { const n = Math.max(3, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)); return '`'.repeat(n); };
export const toMarkdown = (list) => list.map((s) => { const body = isSet(s) ? cmdsOf(s).map((c) => (c.say ? `# ${c.say}\n` : '') + c.cmd).join('\n') : s.code || '', f = fence(body); return `## ${s.title}\n\n${s.note ? s.note.trim() + '\n\n' : ''}${f}${isSet(s) ? 'bash' : langOf(s.lang)}\n${body}\n${f}\n`; }).join('\n');
export const exportAll = (list) => { download(toMarkdown(list), '程式碼筆記.md', 'text/markdown;charset=utf-8'); toast(`存成一個檔案，${list.length} 份`); };

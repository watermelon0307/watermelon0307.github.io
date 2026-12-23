// 一段程式：上面填空格，中間是程式，下面是結果和說明。改了就存。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { snapshot } from '../../core/versions.mjs';
import { Page, Btn, IconBtn, Seg, Select, TagField, EditText, Area, objectMenu, prompt, toast, useHotkey } from '../../core/ui.mjs';
import { CodeArea } from '../../editor/blocks/code.mjs';
import { langOf, guessLang } from '../../editor/blocks/tokens.mjs';
import { blanksOf, ownOf, fill } from './vars.mjs';
import { dangersOf, hideKeys } from './danger.mjs';
import { HOW, isPage, runCode, pageOf, hasScript } from './run.mjs';
import { Blanks, Risks, Result, copyFilled } from './parts.mjs';
import { langOptions, saveFile, KeyNote } from './make.mjs';
import { zhiItems } from './zhi.mjs';

// 打字停一下再重畫，不然畫面一直閃
function useSettled(v, ms) { const [now, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v]); return now; }
const later = (name) => () => import(`./${name}.mjs`);
const sheets = { picture: later('picture-sheet'), gist: later('gist-sheet') };
/** 兩種頁面的「更多」都有的 */
export const common = (s) => [
  { label: '版本紀錄', icon: 'history', run: () => import('../history/index.mjs').then((m) => m.openHistory(s.id)) }, { label: '存成檔案', icon: 'download', run: () => saveFile(s) },
  { label: s.gist ? '更新 Gist' : '放上 Gist', icon: 'cloud-upload', run: () => sheets.gist().then((m) => m.openSend(s.id)) }, ...(s.gist?.url ? [{ label: '打開 Gist 網頁', icon: 'arrow-square-out', run: () => open(s.gist.url, '_blank', 'noopener') }] : [])
];
export function One({ s, back }) {
  const pane = usePane(), narrow = pane.size === 'narrow', lang = langOf(s.lang), code = s.code || '', [vals, setVals] = useState(() => ({ ...s.vals })), [look, setLook] = useState('src'), [out, setOut] = useState(null), [busy, setBusy] = useState(false), stop = useRef(null), ta = useRef();
  const holes = blanksOf(code, lang, s.blanks), done = fill(code, lang, vals, s.blanks), page = isPage(lang), src = useSettled(page ? done.text : '', 300), how = HOW[lang], filled = look === 'done' && holes.length > 0;
  const put = (p, label, merge) => { snapshot(s.id, '改之前'); store.update(s.id, p, { label, merge: merge && merge + s.id }); }, copy = () => copyFilled(s, code, lang, vals);
  const run = async () => { if (busy) return stop.current?.abort(); if (!code.trim()) return; stop.current = new AbortController(); setBusy(true); try { setOut(await runCode(done.text, lang, { signal: stop.current.signal })); } catch (e) { setOut({ kind: 'say', ok: false, text: e.message }); } setBusy(false); };
  useEffect(() => () => stop.current?.abort(), []); useHotkey('mod+enter', () => (how && !page ? run() : copy()), { allowInput: true });
  const type = (v) => { const g = !code && !s.lang && v.includes('\n') && guessLang(v); put({ code: v, ...(g && { lang: g }) }, '改程式', 'code'); };
  // 選起來的字變成空格，原本的字留著當預設值
  const hole = async () => { const el = ta.current, a = el?.selectionStart, b = el?.selectionEnd, t = code.slice(a, b); if (!t || /[\n{}$]/.test(t)) return toast('先在程式裡選起要換掉的字（同一行、不含大括號）'); const n = (await prompt({ title: '這個空格叫什麼', placeholder: '例如：資料表', text: `原本的「${t}」會留著當預設值。` }))?.trim(); if (!n) return; if (/[${}=\n]/.test(n)) return toast('名稱不要有 $、{}、= 這些符號', { tone: 'warn' }); put({ code: `${code.slice(0, a)}\${${n}=${t}}${code.slice(b)}`, blanks: [...new Set([...(s.blanks || []), n])] }, '留空格'); };
  const own = ownOf(code, lang, s.blanks), flip = (n) => put({ blanks: (s.blanks || []).includes(n) ? s.blanks.filter((x) => x !== n) : [...(s.blanks || []), n] }, '換成空格');
  const more = () => [{ label: '請芝芝', icon: 'sparkles', disabled: !code.trim(), sub: zhiItems(s) }, { label: '截成圖', icon: 'image', disabled: !code.trim(), run: () => sheets.picture().then((m) => m.openPicture(s, done.text)) }, ...common(s), '-', { label: '選起來的字變成空格', icon: 'text-cursor-input', run: hole }, ...(own.length || (s.blanks || []).length ? [{ label: '哪些 ${…} 要填', icon: 'list-checks', sub: [...new Set([...own, ...(s.blanks || [])])].map((n) => ({ label: `\${${n}}`, checked: (s.blanks || []).includes(n), run: () => flip(n) })) }] : []), { label: '太長就換行', icon: 'wrap-text', checked: !!s.wrap, run: () => put({ wrap: !s.wrap }, '換行') }, '-', ...objectMenu(s, { hide: ['open', 'rename', 'tags', 'copy'] })];
  const acts = html`${how && !page && html`<${Btn} icon=${busy ? 'square' : 'play'} size=${narrow ? 'l' : 's'} disabled=${!code.trim()} onClick=${run}>${busy ? '停下來' : how}</${Btn}>`}<${Btn} kind="primary" icon="copy" size=${narrow ? 'l' : 's'} block=${narrow} disabled=${!code} onClick=${copy}>複製</${Btn}>`;
  return html`<${Page} class="sn-one" back=${narrow ? back : undefined} title=${html`<${EditText} value=${s.title} placeholder="沒有名稱的片段" onSave=${(title) => put({ title }, '改名')} />`} more=${more} foot=${narrow ? html`<div class="sn-foot">${acts}</div>` : undefined}>
    <div class="sn-meta"><${Select} size="s" label="語言" value=${lang} options=${langOptions} onChange=${(v) => put({ lang: v }, '換語言')} /><${TagField} value=${s.tags || []} onChange=${(tags) => put({ tags }, '標籤')} /></div>
    ${holes.length > 0 && html`<${Blanks} holes=${holes} vals=${vals} onChange=${(v) => { setVals(v); setLook('done'); }} onEnter=${copy} />`}
    <div class=${page && !narrow ? 'sn-two' : 'sn-col'}><section class="sn-code eb" aria-label="程式碼">${(holes.length > 0 || !narrow) && html`<header>${holes.length > 0 && html`<${Seg} size="s" label="看哪一種" value=${filled ? 'done' : 'src'} onChange=${setLook} options=${[{ v: 'src', label: '原稿' }, { v: 'done', label: '填好的' }]} />`}<i />${!narrow && acts}</header>`}
      <${CodeArea} key=${filled ? 'd' : 's'} value=${filled ? done.text : code} readOnly=${filled} lang=${lang} numbers=${code.includes('\n')} wrap=${s.wrap} areaRef=${ta} enter=${false} placeholder="貼上或寫下程式碼" onInput=${type} /></section>
      ${page && code.trim() && html`<${Result} out=${{ kind: 'page', src: pageOf(lang, src), script: lang === 'html' && hasScript(src) }} />`}</div>
    <${Risks} list=${dangersOf(done.text, lang)} /><${KeyNote} code=${code} onHide=${() => put({ code: hideKeys(code) }, '拿掉金鑰')} />
    ${out && !page && html`<${Result} out=${out} onClose=${() => setOut(null)} />`}
    <div class="sn-note"><${Area} value=${s.note || ''} rows=${2} max=${600} aria-label="說明" placeholder="這段在做什麼、什麼時候會用到" onInput=${(note) => put({ note }, '寫說明', 'note')} /></div></${Page}>`;
}

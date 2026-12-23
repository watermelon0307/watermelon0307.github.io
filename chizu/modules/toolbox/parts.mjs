// 工具箱共用的小件：左右兩格、程式碼輸入框、複製、讀檔、錯誤一行字。
import { decodeText } from '../../calc/csv.mjs';
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Check, toast, copyText, pickFiles, useFileDrop, cx, loadCSS } from '../../core/ui.mjs';
import { go, usePane } from '../../core/router.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 只在開著的時候記得：貼進來的東西可能有私密內容，不寫進瀏覽器
const memory = new Map();
export function useKept(key, first) { const [v, set] = useState(() => (memory.has(key) ? memory.get(key) : first)); return [v, (x) => set((old) => { const next = typeof x === 'function' ? x(old) : x; memory.set(key, next); return next; })]; }
/** 帶著內容打開某個工具：openTool('json', { text }) */
export function keep(id, values) { for (const [k, v] of Object.entries(values)) memory.set(`${id}.${k}`, v); }
export function openTool(id, values = {}) { keep(id, values); go('#/toolbox/' + id); }

/** 勾選加一行字：字也點得到 */
export const Tick = ({ on, onChange, label }) => html`<label class="tb-tick"><${Check} on=${on} label=${label} onChange=${onChange} /><span>${label}</span></label>`;
export const Two = ({ children, class: c }) => html`<div class=${cx('tb-two', c)}>${children}</div>`;
export const Pane = ({ title, actions, children, class: c }) => html`<section class=${cx('tb-pane', c)}>${(title || actions) && html`<header><h2>${title}</h2><span class="sp" />${actions}</header>`}${children}</section>`;
export const Bad = ({ children, action }) => html`<p class="tb-bad" role="alert"><${Icon} n="circle-alert" /><span>${children}</span>${action}</p>`;
export async function copy(text, note = '複製好了') { if (await copyText(text)) toast(note, { ms: 1400 }); else toast('這個瀏覽器不讓網頁複製，請自己選起來', { tone: 'warn' }); }
export const CopyBtn = ({ text, label = '複製', disabled }) => html`<${IconBtn} n="copy" label=${label} disabled=${disabled ?? !text} onClick=${() => copy(typeof text === 'function' ? text() : text)} />`;
export function Code({ value, onInput, label, placeholder, rows = 12, readonly, areaRef, plain, onDrop, class: c }) {
  const own = useRef(), box = useRef(), ref = areaRef || own, narrow = usePane().size === 'narrow';
  useFileDrop(box, async ({ files, text }) => { if (files.length) onDrop ? onDrop(files) : onInput?.((await readText(files[0])).text); else if (text) onInput?.(text); });
  const tab = (e) => { if (e.key !== 'Tab' || plain || readonly || e.shiftKey) return; e.preventDefault(); const el = e.target, a = el.selectionStart, next = value.slice(0, a) + '  ' + value.slice(el.selectionEnd); onInput(next); setTimeout(() => el.setSelectionRange(a + 2, a + 2)); };
  return html`<div class=${cx('tb-code', plain && 'is-plain', readonly && 'is-out', c)} ref=${box} style=${{ '--rows': narrow ? Math.min(rows, readonly ? 14 : 9) : rows }}><textarea ref=${ref} value=${value} readonly=${readonly} aria-label=${label} placeholder=${placeholder} spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" onInput=${(e) => onInput?.(e.target.value)} onKeyDown=${tab} /></div>`;
}
/** 名稱與值一列一列，點一下就複製 */
export const Values = ({ rows }) => html`<dl class="tb-vals">${rows.filter((r) => r.value !== null && r.value !== undefined && r.value !== '').map((r) => html`<div key=${r.name}><dt>${r.name}</dt><dd><button type="button" title="複製" onClick=${() => copy(String(r.value))}><span>${r.show ?? r.value}</span><${Icon} n="copy" /></button></dd></div>`)}</dl>`;
export const sizeText = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(n < 104857600 ? 1 : 0)} MB`);
export async function readText(file) { if (file.size > 40e6) throw new Error('檔案太大了（超過 40 MB），瀏覽器會卡住。'); return { ...decodeText(new Uint8Array(await file.arrayBuffer())), name: file.name }; }
export async function openText(accept, onText) { const [f] = await pickFiles({ accept }) || []; if (!f) return; try { onText(await readText(f)); } catch (e) { toast(e.message, { tone: 'bad' }); } }
export function DropZone({ icon = 'upload', title, sub, accept, multiple, folder, onFiles }) {
  const box = useRef(); useFileDrop(box, ({ files }) => { if (files.length) onFiles(files); });
  const pick = async () => { const list = await pickFiles({ accept, multiple }); if (list?.length) onFiles(list); };
  const pickFolder = () => { const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true; i.onchange = () => { if (i.files.length) onFiles([...i.files]); }; i.click(); };
  return html`<div class="tb-drop" ref=${box}><button type="button" onClick=${pick}><${Icon} n=${icon} size=${28} /><b>${title}</b>${sub && html`<small>${sub}</small>`}</button>${folder && 'webkitdirectory' in document.createElement('input') && html`<${Btn} size="s" icon="folder" onClick=${pickFolder}>選整個資料夾</${Btn}>`}</div>`;
}
/** 畫面離開時一定要關掉的東西（鏡頭、麥克風、計時） */
export const useStop = (fn) => useEffect(() => fn, []);

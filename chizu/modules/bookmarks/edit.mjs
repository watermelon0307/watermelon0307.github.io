// 收藏、編輯、搬到哪個資料夾。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, Input, Area, Field, Toggle, TagField, Note, sheet, toast, cx, loadCSS } from '../../core/ui.mjs';
import { cleanUrl, hostOf } from '../clipper/url.mjs';
import { addBookmark, findBookmark, folders, makeFolder, cleanFolder } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 開表單。傳書籤進來是編輯，傳 { url, title… } 是先填好的新書籤 → 存好的書籤或 undefined */
export function openBookmark(init = {}) { const old = init.id && store.peek(init.id); return sheet(({ close }) => html`<${Form} init=${old || init} old=${old} close=${close} />`, { title: old ? '編輯書籤' : '收藏網址', size: 's' }).done; }

function Form({ init, old, close }) {
  const [f, set] = useState({ url: init.url || '', title: init.title || '', folder: init.folder || '', tags: init.tags || [], desc: init.desc || '', pinned: !!init.pinned, later: !!init.later }), put = (k) => (v) => set((x) => ({ ...x, [k]: v })), [err, setErr] = useState(''), [busy, setBusy] = useState(false), typed = useRef(!!init.title);
  const url = cleanUrl(f.url), same = !old && url ? findBookmark(url) : null;
  // 有自己的轉接時，順便把標題拿回來；拿不到就算了，不擋著
  useEffect(() => { if (old || !url || f.title || typed.current) return undefined; const c = new AbortController(), t = setTimeout(async () => { try { const { relayReady, fetchPage } = await import('../clipper/take.mjs'); if (!(await relayReady())) return; setBusy(true); const p = await fetchPage(url, { signal: c.signal }); if (!typed.current && p.title) set((x) => ({ ...x, title: p.title })); } catch { /* 標題自己填就好 */ } setBusy(false); }, 500); return () => { clearTimeout(t); c.abort(); }; }, [url]);
  const save = () => { if (!url) { setErr(f.url.trim() ? '這個網址看起來不完整' : '先貼上網址'); return; } const data = { ...f, url }; let b; if (old) { b = store.update(old.id, { ...data, title: f.title.trim() || hostOf(url), folder: cleanFolder(f.folder), desc: f.desc.trim(), ...(url !== old.url ? { check: null } : null) }, { label: '編輯書籤' }); } else { b = addBookmark(data); toast(same ? '收藏過了，已經補上新的' : '收藏好了', { undo: true, icon: 'bookmark-simple' }); } close(b); };
  return html`<div class="cz-form bm-form">
    <${Field} label="網址" error=${err}><${Input} auto=${!f.url} value=${f.url} inputmode="url" autocapitalize="off" placeholder="https://" onInput=${(v) => { put('url')(v); setErr(''); }} onEnter=${save} /></${Field}>
    ${same && html`<${Note}>收藏過了：${same.title}${same.folder && `（在「${same.folder.replace(/\//g, ' › ')}」）`}</${Note}>`}
    <${Field} label="名稱"><${Input} value=${f.title} placeholder=${busy ? '正在看這一頁叫什麼…' : url ? hostOf(url) : ''} onInput=${(v) => { typed.current = true; put('title')(v); }} onEnter=${save} /></${Field}>
    <${Field} label="資料夾"><button type="button" class="cz-sel bm-where-f" onClick=${async () => { const v = await pickFolder(f.folder); if (v !== undefined) put('folder')(v); }}><${Icon} n="folder" /><span>${f.folder ? f.folder.replace(/\//g, ' › ') : '不分類'}</span><${Icon} n="caret-down" /></button></${Field}>
    <${Field} label="標籤"><${TagField} value=${f.tags} onChange=${put('tags')} /></${Field}>
    <${Field} label="備註"><${Area} rows=${2} value=${f.desc} onInput=${put('desc')} /></${Field}>
    <${Field} row label="釘在最上面"><${Toggle} label="釘在最上面" on=${f.pinned} onChange=${put('pinned')} /></${Field}><${Field} row label="放進稍後讀"><${Toggle} label="放進稍後讀" on=${f.later} onChange=${put('later')} /></${Field}>
    <${Btn} kind="primary" block onClick=${save}>${old ? '儲存' : '收藏'}</${Btn}></div>`;
}

/** 選資料夾 → 路徑，'' 是不分類，undefined 是取消 */
export const pickFolder = (now = '', { title = '放到哪裡', not = '' } = {}) => sheet(({ close }) => html`<${Picker} now=${now} not=${not} close=${close} />`, { title, size: 's' }).done;
function Picker({ now, not, close }) {
  const list = folders().filter((f) => !not || (f.path !== not && !f.path.startsWith(not + '/'))), [name, set] = useState(''), [under, setUnder] = useState(now && now !== not ? now : ''), make = () => { const p = cleanFolder((under ? under + '/' : '') + name.replace(/\//g, '／')); if (!name.trim()) return; close(makeFolder(p)); };
  const row = (path, label, icon, depth = 0) => html`<button type="button" key=${path} class=${cx('bm-f', path === now && 'is-on')} style=${{ '--d': depth }} onClick=${() => close(path)}><${Icon} n=${icon} /><span>${label}</span>${path === now && html`<${Icon} n="check" />`}</button>`;
  return html`<div class="bm-pick"><div class="bm-pick-l">${row('', '不分類', 'inbox')}${list.map((f) => row(f.path, f.name, 'folder', f.depth))}</div>
    <div class="bm-new"><${Input} value=${name} placeholder=${under ? `在「${under.split('/').at(-1)}」裡加一個資料夾` : '新資料夾的名稱'} onInput=${set} onEnter=${make} /><${Btn} disabled=${!name.trim()} onClick=${make}>建立</${Btn}></div>${now && now !== not && html`<button type="button" class="cz-link" onClick=${() => setUnder(under ? '' : now)}>${under ? '改放在最外層' : `改放在「${now.split('/').at(-1)}」裡面`}</button>`}</div>`;
}

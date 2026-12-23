// 變數：依來源分組的挑選單，和把 {{calendar.events}} 顯示成「行程 › 行程清單」的輸入框。
import { html, render, useState, useMemo, useRef, useLayoutEffect } from '../../../core/lib.mjs';
import { Icon, IconBtn, Search, popover, menu, prompt, cx, isPhone, useAsync } from '../../../core/ui.mjs';
import { secrets, secretsSig } from '../../../core/secrets.mjs';
import { TRIGGER, variablesFor, split, toText } from '../../../flow/index.mjs';
import { varInfo, varText, cutPipes, fieldName } from './words.mjs';
import { has } from '../../../core/find.mjs';

// ---------- 有哪些變數、現在是什麼值 ----------
const TYPE = { text: '文字', longtext: '文字', number: '數字', toggle: '是或否', list: '清單', json: '資料', date: '日期', datetime: '時間', time: '時間', file: '檔案', tags: '標籤' };
export const typeName = (t) => TYPE[t] || '';
/** 值的一行預覽 */
export function peekText(v, max = 60) {
  if (v === undefined || v === null || v === '') return ''; if (typeof v === 'boolean') return v ? '是' : '否';
  const clip = (t) => { const c = [...String(t).replace(/\s+/g, ' ').trim()]; return c.length > max ? c.slice(0, max - 1).join('') + '…' : c.join(''); };
  if (Array.isArray(v)) return clip(`${v.length} 筆${v.length ? '：' + v.slice(0, 4).map((x) => (x && typeof x === 'object' ? x.title || x.name || x.text || JSON.stringify(x) : x)).join('、') : ''}`);
  if (typeof v === 'object') return clip(v.title || v.name || JSON.stringify(v)); return clip(v);
}
/** 這一步能用的變數。跑過就用真的結果當範例，還沒跑過用示範資料（demo） */
export function varsFor(s, id) {
  const flow = s.flow.value; if (!flow) return [];
  return variablesFor(flow, id).map((v) => { const key = v.path.slice(v.node.length + 1), out = v.node === TRIGGER ? s.run.value?.trigger?.data : s.resultOf(v.node)?.output, has = out && typeof out === 'object' && out[key] !== undefined; return { ...v, value: has ? out[key] : v.sample, demo: !has }; });
}
// 清單和物件裡面還能再挑：數量、第一筆、每個欄位
const SUB = { title: '標題', name: '名稱', text: '內容', id: '編號', startAt: '開始', endAt: '結束', start: '開始', end: '結束', due: '期限', date: '日期', status: '狀態', url: '網址', location: '地點', count: '數量', tags: '標籤', amount: '金額', priority: '重要度' };
function inside(v) {
  const val = v.value, first = Array.isArray(val) ? val[0] : null, out = [];
  if (Array.isArray(val) || v.type === 'list') { out.push({ path: `${v.path} | count`, name: '有幾筆', value: Array.isArray(val) ? val.length : undefined, type: 'number' }, { path: `${v.path} | list`, name: '列成一條一條', value: undefined }, { path: `${v.path}[0]`, name: '第一筆', value: first ?? undefined, type: 'json' }); if (first && typeof first === 'object') for (const k of Object.keys(first).slice(0, 14)) out.push({ path: `${v.path}[0].${k}`, name: `第一筆的${SUB[k] || k}`, value: first[k] }); } else if (val && typeof val === 'object') for (const k of Object.keys(val).slice(0, 24)) out.push({ path: `${v.path}.${k}`, name: SUB[k] || k, value: val[k] });
  return out;
}

const VarRow = ({ v, sub, open, onOpen, onPick }) => html`<div class=${cx('fe-vr', sub && 'is-sub')}><button type="button" class="fe-vr-b" onClick=${() => onPick(v.path)}><span><b>${v.name}</b>${!sub && typeName(v.type) && html`<em>${typeName(v.type)}</em>`}</span><small class=${v.demo ? 'is-demo' : ''}>${peekText(v.value) || (sub ? '' : '還沒有值')}</small></button>${onOpen && html`<${IconBtn} n=${open ? 'chevron-down' : 'chevron-right'} size="s" label=${open ? '收起' : `看「${v.name}」裡面有什麼`} onClick=${onOpen} />`}</div>`;
// 送網路要求時可以帶上機密：這裡只列名稱，值要到送出那一刻才由機密保管處放進去
const WITH_KEYS = ['http.request'];
function Keys({ q, onPick }) {
  const [list] = useAsync(() => secrets.list(), [secretsSig.value]), hit = (list || []).filter((k) => !q || has(k.name, q)); if (!hit.length) return null;
  return html`<section class="t-cocoa"><h4><${Icon} n="key-round" />機密</h4>${hit.map((k) => html`<div key=${k.name}><div class="fe-vr"><button type="button" class="fe-vr-b" onClick=${() => onPick('secret:' + k.name)}><span><b>${k.name}</b></span><small>送出時才帶上，流程裡只留名稱</small></button></div></div>`)}</section>`;
}
/** 變數清單。onPick(路徑) */
export function VarList({ s, id, onPick, auto, want }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(null), box = useRef(), all = varsFor(s, id), keys = WITH_KEYS.includes(s.node(id)?.type);
  // 浮窗擺好位置之前是隱藏的，輸入框自己先設成看得見才拿得到焦點
  useLayoutEffect(() => { const el = auto && !isPhone.peek() && box.current?.querySelector('input'); if (el) { el.style.visibility = 'visible'; el.focus({ preventScroll: true }); } }, []);
  const list = useMemo(() => { const w = q.trim().toLowerCase(), l = w ? all.filter((v) => has([v.name, v.label, v.path], w)) : all, by = new Map(); for (const v of l) (by.get(v.node) || by.set(v.node, []).get(v.node)).push(v); return [...by.values()]; }, [q, s.flow.value, s.states.value, s.tests.value, id]);
  // 最近的一步排最上面，最常用；共用的放最後
  const order = [...list].sort((a, b) => rank(a[0].node) - rank(b[0].node)); function rank(n) { return n === 'global' ? 900 : n === 'vars' ? 800 : n === TRIGGER ? 700 : -all.findIndex((v) => v.node === n); }
  const sec = (g) => html`<section key=${g[0].node} class=${`t-${g[0].tone}`}><h4><${Icon} n=${g[0].icon || 'circle'} />${g[0].label}</h4>${g.map((v) => { const kids = inside(v), on = open === v.path; return html`<div key=${v.path}><${VarRow} v=${v} open=${on} onOpen=${kids.length ? () => setOpen(on ? null : v.path) : null} onPick=${onPick} />${on && kids.map((k) => html`<${VarRow} key=${k.path} v=${{ ...k, demo: v.demo }} sub onPick=${onPick} />`)}</div>`; })}</section>`;
  return html`<div class="fe-vl" ref=${box}><${Search} placeholder="找變數" value=${q} onInput=${setQ} onEnter=${() => { const v = order[0]?.[0]; if (v && q.trim()) onPick(v.path); }} /><div class="fe-vl-l">
    ${order.filter((g) => g[0].node !== 'global').map(sec)}${keys && html`<${Keys} q=${q.trim().toLowerCase()} onPick=${onPick} />`}${order.filter((g) => g[0].node === 'global').map(sec)}
    ${!order.length && !keys && html`<p class="fe-none">${q.trim() ? `找不到「${q}」` : '前面還沒有步驟，這裡還沒有東西可以挑'}</p>`}</div><p class="fe-vl-f">${want ? `這一格要${want}。` : ''}斜體是示範資料，跑過一次就會換成真的。</p></div>`;
}
export const pickVar = (anchor, s, id, { want } = {}) => popover(anchor, ({ close }) => html`<div class="fe-pick is-var"><header><b>插入變數</b></header><${VarList} s=${s} id=${id} auto want=${want} onPick=${(p) => close(p)} /></div>`, { width: 340, cls: 'fe-pick-pop' }).done.then((v) => (typeof v === 'string' ? v : null));

// ---------- 標籤輸入框 ----------
const ZW = '\u200B', RAW = /\{\{[^{}]*\}\}/;
export const VarChip = ({ flow, expr }) => { const v = varInfo(flow, expr); return html`<span class=${cx('fe-var t-' + v.from.tone, v.missing && 'is-bad')} title=${varText(v)}><${Icon} n=${v.from.icon} />${varText(v)}</span>`; };
function chip(flow, expr) { const el = document.createElement('span'); el.contentEditable = 'false'; el.dataset.var = expr.trim(); dress(el, flow); return el; }
function dress(el, flow) { const v = varInfo(flow, el.dataset.var), text = varText(v); if (el.dataset.said === text) return; el.dataset.said = text; el.className = `fe-var t-${v.from.tone}${v.missing ? ' is-bad' : ''}`; el.title = v.missing ? `找不到「${v.path}」，可能那一步被刪掉了。點一下換一個。` : text; render(html`<${Icon} n=${v.from.icon} />${text}`, el); }
const endMark = () => { const b = document.createElement('br'); b.dataset.end = 1; return b; };
function draw(root, flow, value) {
  root.textContent = ''; for (const p of split(String(value ?? ''))) { if (p.expr !== undefined) root.append(ZW, chip(flow, p.expr), ZW); else if (p.text) root.append(p.text); } root.append(endMark());
}
function read(node) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) out += n.data.replace(/\u200B/g, ''); else if (n.nodeType !== 1) continue; else if (n.dataset.var !== undefined) out += `{{${n.dataset.var}}}`; else if (n.nodeName === 'BR') out += n.dataset.end ? '' : '\n';
    else out += (out && !out.endsWith('\n') && /^(DIV|P)$/.test(n.nodeName) ? '\n' : '') + read(n);
  }
  return out;
}
const caret = (node, at) => { const r = document.createRange(), sel = getSelection(); r.setStart(node, at); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); };

/** 可以放變數的文字框。multi：多行；mono：等寬字。打「{{」也會跳出變數選單 */
export function VarInput({ s, id, value = '', onChange, multi, mono, placeholder, label, inputRef, want }) {
  const own = useRef(), box = inputRef || own, last = useRef(null), spot = useRef(null), flow = s.flow.value, text = value === null || value === undefined ? '' : typeof value === 'string' ? value : toText(value);
  useLayoutEffect(() => { if (last.current !== text) { draw(box.current, flow, text); last.current = text; } else for (const c of box.current.querySelectorAll('[data-var]')) dress(c, flow); }, [text, flow]);
  const tell = () => { const v = read(box.current); if (v === last.current) return; last.current = v; onChange(v); };
  const remember = () => { const sel = getSelection(); if (sel.rangeCount && box.current?.contains(sel.anchorNode)) spot.current = sel.getRangeAt(0).cloneRange(); };
  // 放在上次的游標位置；沒有就放最後面
  const put = (expr) => {
    const el = box.current, c = chip(s.flow.peek(), expr), after = document.createTextNode(ZW); let r = spot.current; if (!r || !el.contains(r.startContainer)) { r = document.createRange(); const end = el.querySelector('br[data-end]'); if (end) r.setStartBefore(end); else r.selectNodeContents(el); r.collapse(!!end); }
    r.deleteContents(); r.insertNode(after); r.insertNode(c); r.insertNode(document.createTextNode(ZW)); el.focus(); caret(after, 1); remember(); tell();
  };
  const insert = async (anchor) => { const p = await pickVar(anchor, s, id, { want }); if (p) put(p); };
  function onInput() {
    const sel = getSelection(), n = sel.anchorNode, at = sel.anchorOffset;
    if (n?.nodeType === 3 && n.data.slice(0, at).endsWith('{{')) { n.deleteData(at - 2, 2); caret(n, at - 2); remember(); const r = sel.getRangeAt(0).getBoundingClientRect(); insert(r.width || r.x ? { x: r.left, y: r.bottom + 4 } : box.current); }
    if (RAW.test([...box.current.childNodes].filter((x) => x.nodeType === 3).map((x) => x.data).join('\n'))) { const v = read(box.current); draw(box.current, s.flow.peek(), v); const end = box.current.querySelector('br[data-end]'); caret(box.current, [...box.current.childNodes].indexOf(end)); }
    tell(); remember();
  }
  const copy = (e) => { const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return; e.preventDefault(); e.clipboardData.setData('text/plain', read(sel.getRangeAt(0).cloneContents())); if (e.type === 'cut') { sel.getRangeAt(0).deleteContents(); tell(); } };
  const paste = (e) => { e.preventDefault(); let t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n'); if (!multi) t = t.replace(/\n+/g, ' '); if (!RAW.test(t) && !t.includes('\n')) { document.execCommand('insertText', false, t); return; } remember(); const r = spot.current; r.deleteContents(); const f = document.createDocumentFragment(), hold = document.createElement('div'); draw(hold, s.flow.peek(), t); hold.querySelector('br[data-end]').remove(); const end = document.createTextNode(ZW); f.append(...hold.childNodes, end); r.insertNode(f); caret(end, 1); remember(); tell(); };
  const key = (e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (multi && !document.execCommand('insertLineBreak')) document.execCommand('insertHTML', false, '<br>'); } };
  async function chipMenu(el) {
    const expr = el.dataset.var, { body, pipes } = cutPipes(expr), v = varInfo(s.flow.peek(), expr), set = (x) => { el.dataset.var = x; delete el.dataset.said; dress(el, s.flow.peek()); tell(); }, was = pipes[0]?.split(':')[0].trim(), how = (label, pipe, icon) => ({ label, icon, checked: pipe ? was === pipe.split(':')[0].trim() : !pipes.length, run: () => set(pipe ? `${body} | ${pipe}` : body) });
    menu(el, [{ label: '換成別的變數', icon: 'repeat', run: async () => { const p = await pickVar(el, s, id, { want }); if (p) set(p); } }, !v.secret && !v.formula && '-', ...(v.secret || v.formula ? [] : [how('照原樣', '', 'type'), how('列成一條一條', 'list', 'list'), how('串成一行', 'join:"、"', 'align-left'), how('只要數量', 'count', 'hash'), how('只要前 5 個', 'limit:5', 'list-ordered'), how('寫成日期', 'date', 'calendar'), how('寫成時間', 'time', 'clock'),
      { label: '沒有值的時候用…', icon: 'circle-dashed', checked: was === 'default', run: async () => { const t = await prompt({ title: '沒有值的時候用', value: was === 'default' ? pipes[0].slice(pipes[0].indexOf(':') + 1).trim().replace(/^"|"$/g, '') : '', placeholder: '例如 沒有行程' }); if (t !== null && t !== undefined) set(t ? `${body} | default:"${t.replace(/"/g, '”')}"` : body); } }]), '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => { el.remove(); tell(); } }], { title: varText({ ...v, pipes: [] }) });
  }
  return html`<span class=${cx('fe-vi', multi && 'is-multi', mono && 'is-mono', !text && 'is-empty')}><span class="fe-vi-e" ref=${box} contenteditable="true" role="textbox" aria-multiline=${!!multi} aria-label=${label} data-ph=${placeholder || ''} spellcheck="false" onInput=${onInput} onKeyDown=${key} onKeyUp=${remember} onPointerUp=${remember} onBlur=${remember} onCopy=${copy} onCut=${copy} onPaste=${paste} onDrop=${(e) => e.preventDefault()} onClick=${(e) => { const c = e.target.closest('[data-var]'); if (c) chipMenu(c); }} /><${IconBtn} n="braces" size="s" class="fe-vi-b" label="插入變數" onClick=${(e) => insert(e.currentTarget)} /></span>`;
}
/** 只放一個變數的格子（條件左邊、清單來源） */
export function VarButton({ s, id, value, onChange, label = '選變數', want }) {
  const m = /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(value || ''), one = m && !m[1].includes('{{') ? m[1] : null;
  return html`<button type="button" class=${cx('cz-sel fe-vb', !value && 'is-empty')} aria-label=${label} onClick=${async (e) => { const p = await pickVar(e.currentTarget, s, id, { want }); if (p) onChange(`{{${p}}}`); }}>${one ? html`<${VarChip} flow=${s.flow.value} expr=${one} />` : html`<span>${value ? fieldName(value) : label}</span>`}<${Icon} n="caret-down" class="cz-sel-c" /></button>`;
}

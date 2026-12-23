// 區塊編輯器的總出口。共用約定見 EDITOR.md。
// 內容與選取在 surface.mjs；打字 input、鍵盤 keys、滑鼠 pointer、剪貼簿 clipboard、把手 handle、
// 小選單 popups、面板 panels、工具列 toolbar、尋找 find、請芝芝 ask，各自一檔。
import { html, useRef, useLayoutEffect, useEffect, useState, useMemo } from '../core/lib.mjs';
import { loadCSS, isTouch, isPhone, cx } from '../core/ui/hooks.mjs';
import { settings } from '../core/settings.mjs';
import { store } from '../core/store.mjs';
import { usePane, go } from '../core/router.mjs';
import { openObject } from '../core/ui/object.mjs';
import './blocks-text.mjs';
import { defineBlock, blockType, blockGroups, blockName, blockText, createBlock } from './registry.mjs';
import { Surface } from './surface.mjs';
import { History } from './history.mjs';
import { bindInput, eraseSelection } from './input.mjs';
import { bindKeys } from './keys.mjs';
import { bindPointer, below } from './pointer.mjs';
import { bindClipboard, pastePlain } from './clipboard.mjs';
import { bindHandle } from './handle.mjs';
import { makeApi } from './api.mjs';
import { Popup, popupKey, watchTyping, syncPopup, closePopup } from './popups.mjs';
import { openAtom, openHref, openTag } from './open.mjs';
import { linkPanel, linkMenu, mathPanel, openBlockMenu, toneMenu } from './panels.mjs';
import { FloatBar, TopBar, KeyBar, Busy, BAR, barShown, viewItems } from './toolbar.mjs';
import { FindBar, Shades, openFind } from './find.mjs';
import { runAsk, askItems } from './ask.mjs';
import { settleSoon, view } from './float.mjs';
import { followTitles } from './tasks.mjs';
import { outlineOf, statsOf } from './model.mjs';

export const ready = loadCSS(new URL('./editor.css', import.meta.url).href);
export { defineBlock, blockType, blockGroups, blockName, blockText, createBlock, outlineOf, statsOf };
export { Inline } from './inline-view.mjs';
export const reviewEdit = (o) => import('./review.mjs').then((m) => m.reviewEdit(o));
export const reviewText = (o) => import('./review.mjs').then((m) => m.reviewText(o));
const HINT = '想到什麼就寫什麼，按 / 插入', HINT_TOUCH = '想到什麼就寫什麼';

// 特殊區塊在另外的檔案裡，載入好之後畫面會自己補上
import('./blocks/index.mjs').catch((e) => console.warn('特殊區塊沒有載入', e?.message));

// 把各個部分接到編輯面上
function wire(s) {
  s._api = Object.assign(makeApi(s), { viewItems: () => viewItems(s) });
  Object.assign(s.opts, {
    api: s._api, go: (hash) => (s.opts.pane?.go || go)(hash), openObject,
    onTyped: (before) => watchTyping(s, before), popupKey: (e) => popupKey(s, e), onBlur: () => closePopup(s),
    openAtom: (el, e) => openAtom(s, el, e), openLink: (el, e) => linkMenu(s, el, e), openTag: (tag, e) => openTag(s, tag, e), openHref: (href, e) => openHref(s, href, e),
    search: (q) => import('../shell/palette.mjs').then((m) => m.openPalette(q)),
    link: () => linkPanel(s), math: (el, atom) => mathPanel(s, el, atom), blockMenu: (el) => openBlockMenu(s, el), tone: (el, b) => toneMenu(s, el, b),
    find: (q) => openFind(s, q), pastePlain: () => pastePlain(s), ask: (id) => runAsk(s, id), askItems: () => slashAsk(s), enterView: (id) => enterView(s, id),
    bottomInset: () => (barShown(s) ? BAR : 0)
  });
}
// 「/」選單裡的請芝芝：只放接在後面寫的那幾項
const slashAsk = (s) => askItems(s).filter((x) => /續寫|摘要/.test(x.label)).map((x) => ({ id: 'ask:' + x.label, section: 'AI', icon: x.icon, name: x.label + (x.label === '摘要' ? '這一篇' : ''), keywords: 'ai 芝芝 summary continue write', pick: (_, r) => {
  s.select({ anchor: { id: r.id, off: r.from }, focus: { id: r.id, off: r.to } });
  eraseSelection(s);
  if (x.label === '摘要') s.pick(s.doc.map((b) => b.id));
  x.run();
} }));
// 放在面板裡時，告訴面板哪些鍵先給編輯器用（core/ui/overlay.mjs）
function ownKeys(s) {
  const { single, readOnly, onEscape } = s.opts;
  s.root.dataset.ownKeys = readOnly ? '' : !single ? 'Escape Tab' : onEscape || s.popup.peek() ? 'Escape' : '';
}
function enterView(s, id) {
  const el = s.rows.get(id)?._isl?.querySelector('[data-enter],textarea,input:not([type=hidden]):not([type=file]),[contenteditable="true"]');
  if (!el) return false;
  s.showPicks(null);
  el.focus();
  return document.activeElement === el;
}

function Editor({ blocks, single = false, readOnly = false, checkable = true, toolbar = 'float', autoFocus, apiRef, cls, label, tail, ...rest }) {
  const wrap = useRef(), root = useRef(), live = useRef(null), opts = useRef({}).current, seen = useRef(blocks), ref = useRef(null), pane = usePane(), [s, setS] = useState(null);
  const typewriter = !single && settings.get('editor.typewriter', false), dim = !single && settings.get('editor.focus', false);
  Object.assign(opts, rest, { single, readOnly, checkable, toolbar, pane, typewriter, touch: isTouch.value, say: (t) => { if (live.current) live.current.textContent = t; } });
  useLayoutEffect(() => {
    const s = new Surface(root.current, seen.current, opts, wire), stops = [bindInput(s), bindKeys(s), bindPointer(s), bindClipboard(s), s.tick.subscribe(() => syncPopup(s)), () => s.destroy()];
    if (!single) stops.push(bindHandle(s, wrap.current), followTitles(s));
    stops.push(s.popup.subscribe(() => ownKeys(s)));
    stops.push(s.focused.subscribe((on) => { if (on && opts.touch) settleSoon(isPhone.peek() ? 260 : 60); }));
    stops.push(view.subscribe((v) => { if (v.gap && s.focused.peek()) requestAnimationFrame(() => s.reveal()); }));      // 鍵盤升起來之後，正在寫的那一行要看得到
    if (apiRef) apiRef.current = Object.assign(s._api, { surface: s });
    if (autoFocus) s._api.focus(null, autoFocus === true ? 'end' : autoFocus);
    setS((ref.current = s));
    return () => { stops.reverse().forEach((f) => f()); if (apiRef) apiRef.current = null; };
  }, []);
  useLayoutEffect(() => { if (s && blocks !== seen.current) s.load(blocks); seen.current = blocks; }, [blocks, s]);
  useLayoutEffect(() => { if (s) { s.refreshViews(); s.arrange(); ownKeys(s); } }, [readOnly, opts.placeholder, s]);
  useEffect(() => () => { if (ref.current) ref.current.history = new History(); }, [opts.noteId]);          // 換到別篇，前一篇的步驟不能接著復原
  return html`<div class=${cx('ed', single && 'is-single', opts.singleLine && 'is-line', dim && 'is-dim', readOnly && 'is-read', cls)} ref=${wrap}>
    ${s && !single && toolbar === 'top' && !readOnly && !isTouch.value && html`<${TopBar} s=${s} />`}
    ${s && !single && html`<${FindBar} s=${s} />`}
    ${s && html`<${Shades} s=${s} />`}
    <div class="ed-body" ref=${root} contenteditable=${readOnly ? 'false' : 'true'} data-own-undo="" autocapitalize="sentences" enterkeyhint=${opts.singleLine ? 'done' : undefined}
      role=${readOnly ? undefined : 'textbox'} aria-multiline=${readOnly ? undefined : String(!opts.singleLine)} aria-label=${label || (readOnly ? undefined : '內文')} />
    ${!single && !readOnly && tail !== 0 && html`<div class="ed-tail" style=${{ height: typewriter ? '50vh' : (tail ?? (toolbar === 'none' ? 0 : 72)) + 'px' }} onMouseDown=${(e) => { e.preventDefault(); if (s) below(s); }} />`}
    ${s && !readOnly && html`<${Chrome} s=${s} />`}
    <span class="sr" ref=${live} role="status" aria-live="polite" /></div>`;
}
// 用到時才畫：表格裡幾百格各是一個編輯器，沒在編輯的不要多做事
function Chrome({ s }) {
  if (!s.focused.value && !s.picked.value && !s.busy.value && !s.shade.value) return null;
  const bar = barShown(s);
  return html`${s.opts.toolbar === 'float' && !s.opts.touch && html`<${FloatBar} s=${s} />`}<${Popup} s=${s} bar=${bar ? BAR : 0} /><${KeyBar} s=${s} /><${Busy} s=${s} />`;
}

export const BlockEditor = ({ placeholder, ...props }) => html`<${Editor} ...${props} placeholder=${placeholder ?? (isTouch.value ? HINT_TOUCH : HINT)} />`;

// 只有一段行內文字：標題說明、表格的一格、圖片說明。value 是行內 Markdown 字串
export function RichText({ value = '', onChange, placeholder = '', ...props }) {
  const now = useRef(null);
  if (!now.current || now.current.value !== value) now.current = { value, blocks: [createBlock('paragraph', { id: now.current?.blocks[0].id, content: value })] };
  const change = useMemo(() => (blocks, info) => { now.current = { value: blocks[0].content, blocks }; fn.current?.(blocks[0].content, info); }, []), fn = useRef(onChange);
  fn.current = onChange;
  return html`<${Editor} ...${props} single blocks=${now.current.blocks} onChange=${change} placeholder=${placeholder} />`;
}

// 唯讀顯示。正式的在 view.mjs；它載入之前先用唯讀的編輯器頂著，內容不會空白
let View = null;
export function BlockView(props) {
  const [, again] = useState(0);
  useEffect(() => { if (!View) import('./view.mjs').then((m) => { View = m.BlockView; again(1); }).catch(() => {}); }, []);
  if (View) return html`<${View} ...${props} />`;
  return html`<${Editor} blocks=${props.max ? (props.blocks || []).slice(0, props.max) : props.blocks} readOnly toolbar="none" onLink=${props.onLink} noteId=${props.noteId} />`;
}
export const taskOf = (block) => (block?.taskId ? store.get(block.taskId) : null);

// 工具列三種：選字時浮出來的、固定在上面的、手機貼著鍵盤的。按鈕都不拿走焦點。
import { html, useState, useEffect, useRef } from '../core/lib.mjs';
import { cx, isPhone, showKey, pickFiles } from '../core/ui/hooks.mjs';
import { Icon, Spinner } from '../core/ui/base.mjs';
import { menu } from '../core/ui/overlay.mjs';
import { settings } from '../core/settings.mjs';
import * as M from './model.mjs';
import { blockName, blockType, isTextType } from './registry.mjs';
import { Float, Pop, view, steady, hold } from './float.mjs';
import { toggleMark, markNow, clearFormat } from './format.mjs';
import { turn, indent, move, duplicate } from './keys.mjs';
import { removePicked, typeText } from './input.mjs';
import { openPopup, watchTyping } from './popups.mjs';
import { colorPanel, linkPanel, mathPanel, turnItems, openBlockMenu, toTasks, aside } from './panels.mjs';
import { askItems } from './ask.mjs';
import { pasteFiles } from './clipboard.mjs';

const B = ({ n, label, on, keys, run, text, disabled, cls }) => html`<button type="button" class=${cx('ed-bt', on && 'is-on', cls)} aria-label=${label} title=${keys ? `${label}（${showKey(keys)}）` : label} aria-pressed=${on === undefined ? undefined : !!on} disabled=${disabled} tabindex="-1" onClick=${run}>${n && html`<${Icon} n=${n} />`}${text && html`<span>${text}</span>`}</button>`;
const mark = (s, key, n, label, keys) => html`<${B} key=${key} n=${n} label=${label} keys=${keys} on=${!!markNow(s, key)} run=${() => toggleMark(s, key)} />`;
const BASIC = [['bold', 'bold', '粗體', 'mod+b'], ['italic', 'italic', '斜體', 'mod+i'], ['underline', 'underline', '底線', 'mod+u'], ['strike', 'strikethrough', '刪除線', 'mod+shift+x'], ['mark', 'highlighter', '螢光', 'mod+shift+h']];
const kindNow = (s) => { const ids = s.targets(), b = s.block(ids[0]); return b && ids.every((id) => blockName(s.block(id)) === blockName(b)) ? blockName(b) : '多種'; };
const more = (s, e, items) => aside(s, menu(e.currentTarget, items.filter(Boolean).map((x) => (s.opts.touch && x.keys ? { ...x, keys: undefined } : x))));
const extras = (s) => [
  { label: '程式碼', icon: 'code', keys: 'mod+e', run: () => toggleMark(s, 'code') }, { label: '公式', icon: 'sigma', run: () => mathPanel(s) },
  { label: '上標', icon: 'superscript', run: () => toggleMark(s, 'sup') }, { label: '下標', icon: 'subscript', run: () => toggleMark(s, 'sub') },
  { label: '清除格式', icon: 'remove-formatting', keys: 'mod+\\', run: () => clearFormat(s) }
];

// ── 選字時浮出來 ──
export function FloatBar({ s }) {
  const [ok, setOk] = useState(false), down = useRef(false);
  s.tick.value;
  const kept = useRef(null), open = s.shade.value, picked = s.picked.value, sel = s.sel, want = (s.focused.value || open) && !picked && sel && !M.isCaret(sel) && !s.readOnly && !s.popup.value, text = want && s.text().trim(), key = text ? sel.anchor.id + sel.anchor.off + sel.focus.id + sel.focus.off : '';
  useEffect(() => {
    const press = (e) => { if (s.root.contains(e.target)) { down.current = true; setOk(false); } }, up = () => { if (down.current) { down.current = false; setTimeout(() => setOk(true), 30); } };
    document.addEventListener('mousedown', press); document.addEventListener('mouseup', up);
    return () => { document.removeEventListener('mousedown', press); document.removeEventListener('mouseup', up); };
  }, []);
  useEffect(() => { if (!key) return setOk(false); const t = setTimeout(() => { if (!down.current) setOk(true); }, 160); return () => clearTimeout(t); }, [key]);
  if (!text || !ok) return null;
  const rect = kept.current = (open && kept.current) || selectionRect(s);           // 從這裡打開的面板還在時，工具列留在原地
  if (!rect) return null;
  return html`<${Pop} rect=${rect} side="above" align="center" cls="ed-bar" role="toolbar" aria-label="文字格式">
    ${!s.opts.single && html`<${B} text=${kindNow(s)} n="chevron-down" cls="is-kind" label="轉換成別種" run=${(e) => aside(s, menu(e.currentTarget, turnItems(s, s.targets()), { width: 210 }))} /><i />`}
    ${BASIC.map((x) => mark(s, ...x))}<${B} n="palette" label="顏色" on=${!!(markNow(s, 'color') || markNow(s, 'bg'))} run=${(e) => colorPanel(s, e.currentTarget)} /><${B} n="link" label="連結" keys="mod+k" on=${!!markNow(s, 'link')} run=${(e) => linkPanel(s, e.currentTarget)} /><i />
    ${!s.opts.single && html`<${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} />`}<${B} n="ellipsis" label="更多" run=${(e) => more(s, e, [...extras(s), !s.opts.single && '-', !s.opts.single && { label: '轉成待辦', icon: 'circle-check-big', run: () => toTasks(s, s.targets()) }])} /></${Pop}>`;
}
function selectionRect(s) {
  const g = getSelection();
  if (!g.rangeCount || !s.root.contains(g.focusNode)) return null;
  const rs = [...g.getRangeAt(0).getClientRects()].filter((r) => r.width > 1 && r.height > 6), v = view.peek();
  if (!rs.length) return null;
  const seen = rs.filter((r) => r.bottom > v.top + 50 && r.top < v.top + v.height), a = seen[0] || rs[0], line = rs.filter((r) => Math.abs(r.top - a.top) < 6), z = rs[rs.length - 1];
  return { left: Math.min(...line.map((r) => r.left)), right: Math.max(...line.map((r) => r.right)), top: a.top, bottom: z.bottom };
}

// ── 固定在上面 ──
export function TopBar({ s }) {
  s.tick.value; s.picked.value;
  const none = !s.sel, is = (type) => { const b = s.sel && s.block(s.sel.focus.id); return b?.type === type; };
  const need = (fn) => (e) => { if (none) s.api.focus(); fn(e); };
  return html`<div class="ed-top" role="toolbar" aria-label="編輯工具" onMouseDown=${hold}>
    <${B} n="undo-2" label="復原" keys="mod+z" disabled=${!s.history.canUndo} run=${() => s.undo()} /><${B} n="redo-2" label="重做" keys="mod+shift+z" disabled=${!s.history.canRedo} run=${() => s.redo()} /><i />
    <${B} text=${none ? '段落' : kindNow(s)} n="chevron-down" cls="is-kind" label="轉換成別種" run=${need((e) => aside(s, menu(e.currentTarget, turnItems(s, s.targets()), { width: 210 })))} /><i />
    ${BASIC.map(([k, n, label, keys]) => html`<${B} key=${k} n=${n} label=${label} keys=${keys} on=${!none && !!markNow(s, k)} run=${need(() => toggleMark(s, k))} />`)}
    <${B} n="palette" label="顏色" run=${need((e) => colorPanel(s, e.currentTarget))} /><${B} n="link" label="連結" keys="mod+k" run=${need((e) => linkPanel(s, e.currentTarget))} /><i />
    <${B} n="list" label="項目清單" on=${is('bullet')} run=${need(() => turn(s, 'bullet'))} /><${B} n="list-ordered" label="編號清單" on=${is('numbered')} run=${need(() => turn(s, 'numbered'))} /><${B} n="square-check" label="核取清單" on=${is('checkbox')} run=${need(() => turn(s, 'checkbox'))} /><i />
    <${B} n="plus" text="插入" cls="is-kind" label="插入" run=${need(() => insertHere(s))} />
    <${B} n="ellipsis" label="更多" run=${(e) => more(s, e, viewItems(s))} /></div>`;
}
// 尋找、打字機、專注：放在「更多」裡，也給外面用
export const viewItems = (s) => [
  { label: '尋找與取代', icon: 'search', keys: 'mod+f', run: () => s.opts.find() },
  { label: '打字機模式', icon: 'align-vertical-justify-center', hint: '游標停在畫面中間', checked: settings.peek('editor.typewriter', false), run: () => settings.toggle('editor.typewriter') },
  { label: '專注模式', icon: 'scan-text', hint: '只亮正在寫的這一段', checked: settings.peek('editor.focus', false), run: () => settings.toggle('editor.focus') },
  '-', ...extras(s)
];
// 在游標的地方叫出插入選單；這一段已經有字就開一段新的
export function insertHere(s) {
  const id = s.picked.peek() ? s.targets().pop() : s.sel?.focus.id, b = id && s.block(id);
  if (!b) return;
  if (isTextType(b.type) && M.isBlank(b)) s.select(M.at(id)); else { const p = M.paragraph({ indent: b.indent || 0 }), i = M.indexOf(s.doc, id) + 1; s.apply([...s.doc.slice(0, i), p, ...s.doc.slice(i)], { sel: M.at(p.id), label: '新增一段' }); }
  openPopup(s, 'slash', { from: 0 });
}

// ── 手機：貼著鍵盤 ──
export const BAR = 48;
export const barShown = (s) => !!s.opts.touch && !s.readOnly && !s.away.value && s.opts.toolbar !== 'none' && (s.focused.value || !!s.picked.value);
export function KeyBar({ s }) {
  const [tab, setTab] = useState(''), v = view.value;
  s.tick.value;
  const picked = s.picked.value, shown = barShown(s), some = shown && !picked && s.sel && !M.isCaret(s.sel);
  useEffect(() => { if (!shown) setTab(''); }, [shown]);
  if (!shown) return null;
  const say = (text) => () => { typeText(s, text); watchTyping(s, text); }, single = s.opts.single;
  const pics = async () => { const sel = s.sel, files = await pickFiles({ accept: 'image/*,video/*,audio/*,application/pdf,*/*', multiple: true }); if (files?.length) { s.sel = s.valid(sel) || s.sel; pasteFiles(s, files); } };
  const format = html`${!some && html`<${B} n="chevron-left" label="回到上一層" run=${() => setTab('')} />`}${BASIC.map((x) => mark(s, ...x))}${mark(s, 'code', 'code', '程式碼')}<${B} n="palette" label="顏色" run=${() => colorPanel(s)} /><${B} n="link" label="連結" run=${() => linkPanel(s)} />
    ${!single && html`<i />${[1, 2, 3].map((n) => html`<${B} key=${n} n=${'heading-' + n} label=${'標題 ' + n} on=${blockName(s.block(s.targets()[0])) === '標題 ' + n} run=${() => turn(s, 'heading', { level: n })} />`)}<${B} n="text-quote" label="引用" run=${() => turn(s, 'quote')} />${some && html`<i /><${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} />`}`}`;
  const blocks = html`<${B} n="ellipsis" label="這一塊的選單" run=${() => openBlockMenu(s)} /><${B} n="copy-plus" label="複製一份" run=${() => duplicate(s)} /><${B} n="arrow-up" label="往上搬" run=${() => move(s, -1)} /><${B} n="arrow-down" label="往下搬" run=${() => move(s, 1)} /><${B} n="indent-decrease" label="往外退" run=${() => indent(s, -1)} /><${B} n="indent-increase" label="往內縮" run=${() => indent(s, 1)} /><${B} n="trash-2" label="刪除" run=${() => removePicked(s)} />`;
  const main = html`<${B} n="plus" label="插入" run=${() => insertHere(s)} /><${B} n="type" label="文字格式" run=${() => setTab('format')} /><${B} n="square-check" label="核取清單" run=${() => turn(s, 'checkbox')} /><${B} n="list" label="項目清單" run=${() => turn(s, 'bullet')} />
    <${B} n="indent-decrease" label="往外退" run=${() => indent(s, -1)} /><${B} n="indent-increase" label="往內縮" run=${() => indent(s, 1)} /><${B} n="undo-2" label="復原" disabled=${!s.history.canUndo} run=${() => s.undo()} /><${B} n="redo-2" label="重做" disabled=${!s.history.canRedo} run=${() => s.redo()} />
    <i /><${B} n="image" label="圖片與檔案" run=${pics} /><${B} n="file-symlink" label="連到筆記" run=${say('[[')} /><${B} n="at-sign" label="人物或日期" run=${say('@')} /><${B} n="hash" label="標籤" run=${say('#')} /><${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} /><${B} n="square-dashed-mouse-pointer" label="選這一塊" run=${() => { const ids = s.targets(); s.pick(ids, { focus: false }); }} />`;
  const done = () => { if (picked) s.showPicks(null); s.root.blur(); getSelection().removeAllRanges(); };
  return html`<${Float}><div class=${cx('ed-key', !steady.value && 'is-wait')} style=${{ bottom: v.gap + 'px', paddingBottom: v.gap ? 0 : undefined }} role="toolbar" aria-label="編輯工具" onMouseDown=${hold}>
    <div class="ed-key-s" key=${picked ? 'p' : some || tab ? 'f' : 'm'}>${picked ? blocks : some || tab || single ? format : main}</div><${B} n=${picked ? 'check' : isPhone.value ? 'keyboard-off' : 'check'} label=${picked ? '完成' : '收起鍵盤'} cls="is-end" run=${done} /></div></${Float}>`;
}

// 芝芝正在處理的那一小條
export function Busy({ s }) {
  const b = s.busy.value, row = b && s.rows.get(b.ids[b.ids.length - 1]);
  if (!row) return null;
  return html`<${Pop} rect=${row.getBoundingClientRect()} cls="ed-busy" role="status"><${Spinner} /><span>${b.text}</span><button type="button" onClick=${b.stop}>停止</button></${Pop}>`;
}
export { blockType };

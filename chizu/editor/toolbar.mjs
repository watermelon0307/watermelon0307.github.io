// 工具列三種：選字時浮出來的、固定在上面的、手機貼著鍵盤的。按鈕都不拿走焦點。
import { html, useState, useEffect, useRef } from '../core/lib.mjs';
import { cx, isPhone, showKey, pickFiles } from '../core/ui/hooks.mjs';
import { Icon, Spinner } from '../core/ui/base.mjs';
import { menu, hasLayer } from '../core/ui/overlay.mjs';
import { settings } from '../core/settings.mjs';
import * as M from './model.mjs';
import { blockName, isTextType } from './registry.mjs';
import { Float, Pop, view, steady, hold } from './float.mjs';
import { toggleMark, markNow, clearFormat } from './format.mjs';
import { turn, indent, move, duplicate } from './keys.mjs';
import { removePicked, typeText } from './input.mjs';
import { openPopup, watchTyping } from './popups.mjs';
import { stylePanel, alignNow, linkPanel, mathPanel, turnItems, openBlockMenu, aside, remark } from './panels.mjs';
import { toTasks } from './tasks.mjs';
import { askItems } from './ask.mjs';
import { pasteFiles } from './clipboard.mjs';

// 一顆按鈕。n 圖示　run 按下去做什麼　on 目前是不是這個樣式（不給就是普通按鈕）
function B({ n, label, on, keys, run, text, disabled, cls }) {
  return html`<button type="button" class=${cx('ed-bt', on && 'is-on', cls)} aria-label=${label} title=${keys ? `${label}（${showKey(keys)}）` : label}
    aria-pressed=${on === undefined ? undefined : !!on} disabled=${disabled} tabindex="-1" onClick=${run}>${n && html`<${Icon} n=${n} />`}${text && html`<span>${text}</span>`}</button>`;
}
const BASIC = [['bold', 'bold', '粗體', 'mod+b'], ['italic', 'italic', '斜體', 'mod+i'], ['underline', 'underline', '底線', 'mod+u'], ['strike', 'strikethrough', '刪除線', 'mod+shift+x'], ['mark', 'highlighter', '螢光', 'mod+shift+h']];
const mark = (s, key, n, label, keys) => html`<${B} key=${key} n=${n} label=${label} keys=${keys} on=${!!s.sel && !!markNow(s, key)} run=${() => toggleMark(s, key)} />`;
// 大小、字體、顏色、對齊：桌面一種一顆，按了只出現那一種的選項
const ALIGN_ICON = { center: 'align-center', right: 'align-right' };
const styleKeys = (s, need = (fn) => fn) => {
  const on = (...keys) => !!s.sel && keys.some((k) => markNow(s, k)), open = (...rows) => need((e) => stylePanel(s, e.currentTarget, { rows })), side = s.sel ? alignNow(s) : '';
  return html`<${B} n="a-large-small" label="字的大小" on=${on('size')} run=${open('size')} /><${B} n="type" label="字體" on=${on('font')} run=${open('font')} /><${B} n="palette" label="顏色" on=${on('color', 'bg')} run=${open('color', 'bg')} />
    ${!s.opts.single && html`<${B} n=${ALIGN_ICON[side] || 'align-left'} label="對齊" on=${side === 'center' || side === 'right'} disabled=${side === null} run=${open('align')} />`}`;
};
const kindNow = (s) => { const ids = s.targets(), b = s.block(ids[0]); return b && ids.every((id) => blockName(s.block(id)) === blockName(b)) ? blockName(b) : '多種'; };
const isNow = (s, type, level) => { const b = s.sel && s.block(s.sel.focus.id); return b?.type === type && (!level || b.level === level); };
// 從按鈕打開選單；手機上不用列快捷鍵
const more = (s, e, items) => aside(s, menu(e.currentTarget, items.filter(Boolean).map((x) => (s.opts.touch && x.keys ? { ...x, keys: undefined } : x))));
const turnMenu = (s, e) => aside(s, menu(e.currentTarget, turnItems(s, s.targets()), { width: 210 }));
const extras = (s) => [
  { label: '程式碼', icon: 'code', keys: 'mod+e', run: () => toggleMark(s, 'code') },
  { label: '公式', icon: 'sigma', run: () => mathPanel(s) },
  { label: '上標', icon: 'superscript', run: () => toggleMark(s, 'sup') },
  { label: '下標', icon: 'subscript', run: () => toggleMark(s, 'sub') },
  { label: '清除格式', icon: 'remove-formatting', run: () => clearFormat(s) }
];

// ── 選字時浮出來 ──
export function FloatBar({ s }) {
  const [ok, setOk] = useState(false), down = useRef(false), kept = useRef(null);
  s.tick.value;
  const open = s.shade.value, picked = s.picked.value, sel = s.sel, single = s.opts.single;
  const want = (s.focused.value || open) && !picked && sel && !M.isCaret(sel) && !s.readOnly && !s.popup.value && s.text().trim();
  const key = want ? sel.anchor.id + sel.anchor.off + sel.focus.id + sel.focus.off : '';
  useEffect(() => {          // 滑鼠還按著（正在選字）就先不要出現
    const press = (e) => { if (s.root.contains(e.target)) { down.current = true; setOk(false); } };
    const up = () => { if (down.current) { down.current = false; setTimeout(() => setOk(true), 30); } };
    document.addEventListener('mousedown', press); document.addEventListener('mouseup', up);
    return () => { document.removeEventListener('mousedown', press); document.removeEventListener('mouseup', up); };
  }, []);
  useEffect(() => { if (!key) return setOk(false); const t = setTimeout(() => { if (!down.current) setOk(true); }, 160); return () => clearTimeout(t); }, [key]);
  if (!want || !ok) return null;
  const rect = kept.current = (open && kept.current) || selectionRect(s);           // 從這裡打開的面板還在時，工具列留在原地
  if (!rect) return null;
  const tasks = { label: '轉成待辦', icon: 'circle-check-big', run: () => toTasks(s, s.targets()) };
  return html`<${Pop} rect=${rect} within=${s.root} side="above" align="center" cls="ed-bar" role="toolbar" aria-label="文字格式">
    ${!single && html`<${B} text=${kindNow(s)} n="chevron-down" cls="is-kind" label="轉換成別種" run=${(e) => turnMenu(s, e)} /><i />`}
    ${BASIC.map((x) => mark(s, ...x))}<i />
    ${styleKeys(s)}<i />
    <${B} n="link" label="連結" keys="mod+k" on=${!!markNow(s, 'link')} run=${(e) => linkPanel(s, e.currentTarget)} />
    ${!single && s.hook('onNote') && html`<${B} n="message-square-plus" label="批註" run=${() => remark(s)} />`}
    ${!single && html`<${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} />`}
    <${B} n="ellipsis" label="更多" run=${(e) => more(s, e, single ? extras(s) : [...extras(s), '-', tasks])} /></${Pop}>`;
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
  const none = !s.sel, need = (fn) => (e) => { if (none) s.api.focus(); fn(e); };          // 還沒點進來就按，先把游標放好
  const list = (type, n, label) => html`<${B} n=${n} label=${label} on=${isNow(s, type)} run=${need(() => turn(s, type))} />`;
  return html`<div class="ed-top" role="toolbar" aria-label="編輯工具" onMouseDown=${hold}>
    <${B} n="undo-2" label="復原" keys="mod+z" disabled=${!s.history.canUndo} run=${() => s.undo()} />
    <${B} n="redo-2" label="重做" keys="mod+shift+z" disabled=${!s.history.canRedo} run=${() => s.redo()} /><i />
    <${B} text=${none ? '文字' : kindNow(s)} n="chevron-down" cls="is-kind" label="轉換成別種" run=${need((e) => turnMenu(s, e))} /><i />
    ${BASIC.map(([key, n, label, keys]) => html`<${B} key=${key} n=${n} label=${label} keys=${keys} on=${!none && !!markNow(s, key)} run=${need(() => toggleMark(s, key))} />`)}<i />
    ${styleKeys(s, need)}<i />
    <${B} n="link" label="連結" keys="mod+k" run=${need((e) => linkPanel(s, e.currentTarget))} /><i />
    ${list('bullet', 'list', '項目清單')}${list('numbered', 'list-ordered', '編號清單')}${list('checkbox', 'square-check', '核取清單')}<i />
    <${B} n="plus" text="插入" cls="is-kind" label="插入" run=${need(() => insertHere(s))} />
    <${B} n="sparkles" label="請芝芝" run=${need((e) => more(s, e, askItems(s)))} />
    <${B} n="ellipsis" label="更多" run=${(e) => more(s, e, [...viewItems(s), '-', ...extras(s)])} /></div>`;
}
// 尋找、打字機、專注：放在「更多」裡，也給外面用
export const viewItems = (s) => [
  { label: '尋找與取代', icon: 'search', keys: 'mod+f', run: () => s.opts.find() },
  { label: '打字機模式', icon: 'align-vertical-justify-center', hint: '游標停在畫面中間', checked: settings.peek('editor.typewriter', false), run: () => settings.toggle('editor.typewriter') },
  { label: '專注模式', icon: 'scan-text', hint: '只亮正在寫的這一段', checked: settings.peek('editor.focus', false), run: () => settings.toggle('editor.focus') }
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
// 上面蓋著別的面板（差異預覽、區塊的設定）時收起來，不然會擋住面板最下面的按鈕；編輯器自己就在面板裡時照常
const covered = (s) => hasLayer() && !s.root.closest('.cz-sheet-w');
export const barShown = (s) => !!s.opts.touch && !s.readOnly && !s.away.value && !covered(s) && s.opts.toolbar !== 'none' && (s.focused.value || !!s.picked.value);
export function KeyBar({ s }) {
  const [format, setFormat] = useState(false), v = view.value, picked = !!s.picked.value, shown = barShown(s);
  s.tick.value;
  useEffect(() => { if (!shown) setFormat(false); }, [shown]);
  if (!shown) return null;
  const some = !picked && !!s.sel && !M.isCaret(s.sel), mode = picked ? 'blocks' : some || format || s.opts.single ? 'format' : 'main';
  const keys = mode === 'blocks' ? blockKeys(s) : mode === 'main' ? mainKeys(s, () => setFormat(true)) : formatKeys(s, some, format && !some && !s.opts.single && (() => setFormat(false)));
  const done = () => { if (picked) s.showPicks(null); s.root.blur(); getSelection().removeAllRanges(); };
  return html`<${Float}><div class=${cx('ed-key', !steady.value && 'is-wait')} style=${{ bottom: v.gap + 'px', paddingBottom: v.gap ? 0 : undefined }} role="toolbar" aria-label="編輯工具" onMouseDown=${hold}>
    <div class="ed-key-s" key=${mode}>${keys}</div>
    <${B} n=${isPhone.value && !picked ? 'keyboard-off' : 'check'} label=${picked ? '完成' : '收起鍵盤'} cls="is-end" run=${done} /></div></${Float}>`;
}
const indentKeys = (s) => html`<${B} n="indent-decrease" label="往外退" run=${() => indent(s, -1)} /><${B} n="indent-increase" label="往內縮" run=${() => indent(s, 1)} />`;
// 平常
function mainKeys(s, openFormat) {
  const say = (text) => () => { typeText(s, text); watchTyping(s, text); };
  return html`<${B} n="plus" label="插入" run=${() => insertHere(s)} />
    <${B} n="type" label="文字格式" run=${openFormat} />
    <${B} n="square-check" label="核取清單" on=${isNow(s, 'checkbox')} run=${() => turn(s, 'checkbox')} />
    <${B} n="list" label="項目清單" on=${isNow(s, 'bullet')} run=${() => turn(s, 'bullet')} />
    ${indentKeys(s)}
    <${B} n="undo-2" label="復原" disabled=${!s.history.canUndo} run=${() => s.undo()} />
    <${B} n="redo-2" label="重做" disabled=${!s.history.canRedo} run=${() => s.redo()} /><i />
    <${B} n="image" label="圖片與檔案" run=${() => pickMedia(s)} />
    <${B} n="file-symlink" label="連到筆記" run=${say('[[')} />
    <${B} n="at-sign" label="人物或日期" run=${say('@')} />
    <${B} n="hash" label="標籤" run=${say('#')} />
    <${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} />
    <${B} n="square-dashed-mouse-pointer" label="選這一塊" run=${() => s.pick(s.targets(), { focus: false })} />`;
}
// 選了字，或打開「文字格式」
function formatKeys(s, some, back) {
  const single = s.opts.single;
  return html`${back && html`<${B} n="chevron-left" label="回到上一層" run=${back} />`}
    ${BASIC.map((x) => mark(s, ...x))}${mark(s, 'code', 'code', '程式碼')}
    <${B} n="a-large-small" label="文字樣式" on=${!!s.sel && ['size', 'font', 'color', 'bg'].some((k) => markNow(s, k))} run=${() => stylePanel(s)} />
    <${B} n="link" label="連結" run=${() => linkPanel(s)} />
    ${!single && html`<i />${[1, 2, 3].map((level) => html`<${B} key=${level} n=${'heading-' + level} label=${blockName({ type: 'heading', level })} on=${isNow(s, 'heading', level)} run=${() => turn(s, 'heading', { level })} />`)}
      <${B} n="text-quote" label="引用" on=${isNow(s, 'quote')} run=${() => turn(s, 'quote')} />`}
    ${!single && some && html`<i />${s.hook('onNote') && html`<${B} n="message-square-plus" label="批註" run=${() => remark(s)} />`}<${B} n="sparkles" label="請芝芝" run=${(e) => more(s, e, askItems(s))} />`}`;
}
// 選了整塊
const blockKeys = (s) => html`<span class="ed-key-t">選了 ${s.targets().length} 塊</span><${B} n="ellipsis" label="這一塊的選單" run=${() => openBlockMenu(s)} />
  <${B} n="copy-plus" label="複製一份" run=${() => duplicate(s)} />
  <${B} n="arrow-up" label="往上搬" run=${() => move(s, -1)} />
  <${B} n="arrow-down" label="往下搬" run=${() => move(s, 1)} />
  ${indentKeys(s)}
  <${B} n="trash-2" label="刪除" run=${() => removePicked(s)} />`;
async function pickMedia(s) {
  const at = s.sel, files = await pickFiles({ accept: 'image/*,video/*,audio/*,application/pdf,*/*', multiple: true });
  if (!files?.length) return;
  s.sel = s.valid(at) || s.sel;
  pasteFiles(s, files);
}

// 芝芝正在處理的那一小條
export function Busy({ s }) {
  const b = s.busy.value, row = b && s.rows.get(b.ids[b.ids.length - 1]);
  if (!row) return null;
  return html`<${Pop} rect=${row.getBoundingClientRect()} cls="ed-busy" role="status"><${Spinner} /><span>${b.text}</span><button type="button" onClick=${b.stop}>停止</button></${Pop}>`;
}

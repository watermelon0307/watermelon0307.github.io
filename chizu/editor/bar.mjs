// 格式列：滑鼠選字時浮在上面；觸控時貼在鍵盤上方；toolbar="top" 時固定在編輯器最上面。
import { html, useState, useEffect, useLayoutEffect, useRef, signal } from '../core/lib.mjs';
import { cx, isTouch, isMac } from '../core/ui/hooks.mjs';
import { Icon } from '../core/ui/base.mjs';
import { menu, popover } from '../core/ui/overlay.mjs';
import { active, isFlat, trigger } from './surface.mjs';
import { caretRect } from './dom.mjs';
import { TYPES, COLORS, typeOf } from './types.mjs';

const K = isMac ? '⌘' : 'Ctrl+';
const MARKS = [['bold', 'bold', '粗體', K + 'B'], ['italic', 'italic', '斜體', K + 'I'], ['underline', 'underline', '底線', K + 'U'], ['strike', 'strikethrough', '刪除線', K + (isMac ? '⇧X' : 'Shift+X')], ['mark', 'highlighter', '螢光筆', K + (isMac ? '⇧H' : 'Shift+H')], ['code', 'code', '程式碼', K + 'E']];
const hold = (e) => e.preventDefault();                           // 按按鈕時焦點留在文字裡，鍵盤才不會收起來
const down = signal(false);
if (typeof addEventListener === 'function') { addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.target.closest?.('.ed-layer')) down.value = true; }, true); addEventListener('pointerup', () => { setTimeout(() => { down.value = false; }, 10); }, true); }

const B = ({ n, label, k, on, run, tone, children }) => html`<button type="button" class=${cx('ed-bb', on && 'is-on', tone && 'is-' + tone)} aria-label=${label} title=${label + (k ? '　' + k : '')} aria-pressed=${on === undefined ? undefined : !!on} onClick=${run}>${n && html`<${Icon} n=${n} />`}${children}</button>`;
export function pickColors(anchor, s) {
  const cur = (k) => COLORS.find(([v]) => s.has(k, v))?.[0], tc = cur('color'), bg = cur('bg');
  popover(anchor, ({ close }) => html`<div class="ed-cp" data-edkeep onMouseDown=${hold}><h6>文字</h6><div>${[[null, '原本的顏色'], ...COLORS].map(([v, l]) => html`<button type="button" key=${l} class=${cx('is-t', v && 'c-' + v, (tc || null) === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => { close(); s.place(s.last); s.toggle('color', v); }}>字</button>`)}</div><h6>底色</h6><div>${[[null, '沒有底色'], ...COLORS].map(([v, l]) => html`<button type="button" key=${l} class=${cx('is-b', v && 'c-' + v, (bg || null) === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => { close(); s.place(s.last); s.toggle('bg', v); }}>字</button>`)}</div></div>`, { width: 268 });
}
const turnMenu = (e, ed) => { const t = TYPES.filter((x) => x.turn), cur = ed.targets().map((id) => ed.get(id)).filter(Boolean)[0]; menu(e, t.map((x) => ({ label: x.name, icon: x.icon, hint: x.hint, checked: cur && typeOf(cur) === x, run: () => { ed.turn(x.type, x.fields); } })), { title: '換成' }); };
const more = (e, s) => menu(e, [{ label: '上標', icon: 'superscript', run: () => s.toggle('sup') }, { label: '下標', icon: 'subscript', run: () => s.toggle('sub') }, { label: '數學式', icon: 'sigma', run: () => toMath(s) }, '-', { label: '清掉樣式', icon: 'eraser', hint: K + '\\', run: () => s.clear() }]);
function toMath(s) { const sel = s.last; if (!sel || isFlat(sel) || sel.a.id !== sel.f.id) return; const [[id, a, b]] = s.parts(sel); import('./inline.mjs').then((m) => { const t = m.plainOf(m.slice(s.content(id), a, b)).trim(); if (t) s.swap(id, a, b, [{ t: 'math', text: t, marks: new Map() }], { out: true }); }); }
const ask = (e, ed) => import('./blockmenu.mjs').then((m) => m.askMenu(e, ed));

function Marks({ s, compact }) {
  const ed = s.host.turn ? s.host : null, t = ed && ed.get(s.last?.f.id);
  return html`${ed && html`<button type="button" class="ed-bb is-type" onClick=${(e) => turnMenu(e, ed)}><span>${t ? typeOf(t).name : '文字'}</span><${Icon} n="chevron-down" /></button><i />`}
    ${MARKS.map(([m, icon, label, k]) => html`<${B} key=${m} n=${icon} label=${label} k=${k} on=${s.has(m)} run=${() => s.toggle(m)} />`)}
    <${B} n="link-2" label="連結" k=${K + 'K'} on=${s.has('link')} run=${() => import('./layer.mjs').then((m) => m.editLink(s, s.sel() || s.last))} />
    <${B} n="palette" label="顏色" run=${(e) => pickColors(e, s)} />
    ${!compact && html`<${B} n="ellipsis" label="更多樣式" run=${(e) => more(e, s)} />`}
    ${ed && html`<i /><${B} n="sparkles" label="請芝芝改寫這一段" tone="ai" run=${(e) => ask(e, ed)}><span>芝芝</span></${B}>`}`;
}
export function FloatBar() {
  const a = active.value, r = useRef(), [pos, set] = useState(null), s = a?.surface, on = !!a && !isTouch.value && !down.value && !isFlat(a.sel) && s.host.features?.marks !== false && s.root.dataset.bar !== 'none' && s.root.dataset.bar !== 'top' && !trigger.value;
  useLayoutEffect(() => {
    if (!on) { set(null); return; } const c = caretRect(), w = r.current.offsetWidth, h = r.current.offsetHeight; if (!c) return;
    const top = c.top - h - 8 < 56 ? c.bottom + 10 : c.top - h - 8; set({ left: Math.max(10, Math.min(c.left + c.width / 2 - w / 2, innerWidth - w - 10)) + 'px', top: Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px' });
  }, [on, a]);
  useEffect(() => { if (!on) return; const h = () => { active.value = active.peek() && { ...active.peek() }; }; addEventListener('scroll', h, true); return () => removeEventListener('scroll', h, true); }, [on]);
  return on ? html`<div class="ed-fb" ref=${r} role="toolbar" aria-label="文字樣式" style=${pos || { visibility: 'hidden' }} onMouseDown=${hold}><${Marks} s=${s} /></div>` : null;
}

// 觸控：游標在字裡時是「加東西」，選了字就換成「樣式」
export function TouchBar() {
  const a = active.value, s = a?.surface, [fmt, setFmt] = useState(false), on = !!a && isTouch.value && s.root.dataset.bar !== 'none', flat = !a || isFlat(a.sel);
  useEffect(() => { if (flat) return; setFmt(false); }, [flat]);
  useEffect(() => { document.documentElement.toggleAttribute('data-edbar', on); return () => document.documentElement.removeAttribute('data-edbar'); }, [on]);
  if (!on) return null; const ed = s.host.turn ? s.host : null, ids = ed?.targets() || [], b = ed && ed.get(s.last?.f.id), type = (t, f) => ed.turn(b?.type === t && (!f || b.level === f.level) ? 'paragraph' : t, f, ids);
  const plain = !flat || fmt;
  return html`<div class="ed-tb" role="toolbar" aria-label="編輯工具" onMouseDown=${hold}><div>
    ${plain ? html`${fmt && flat && html`<${B} n="arrow-left" label="回到上一層" run=${() => setFmt(false)} /><i />`}<${Marks} s=${s} compact />` : html`
    ${ed?.features.slash && html`<${B} n="plus" label="加東西" run=${() => { s.place(s.last); s.type(s.last, '/'); const { id, o } = s.last.f; s.watch(id, s.content(id), o); }} />`}
    <${B} n="a-large-small" label="文字樣式" run=${() => setFmt(true)} />
    ${ed && html`<${B} n="list-checks" label="待辦" on=${b?.type === 'checkbox'} run=${() => type('checkbox')} /><${B} n="list" label="項目清單" on=${b?.type === 'bullet'} run=${() => type('bullet')} /><${B} n="heading-2" label="標題" on=${b?.type === 'heading'} run=${() => type('heading', { level: 2 })} />
      <${B} n="indent-increase" label="往右縮" run=${() => ed.key({ key: 'Tab', shiftKey: false }, s.sel() || s.last)} /><${B} n="indent-decrease" label="往左縮" run=${() => ed.key({ key: 'Tab', shiftKey: true }, s.sel() || s.last)} />`}
    <${B} n="link-2" label="連到筆記" run=${() => { s.place(s.last); s.type(s.last, '[['); const { id, o } = s.last.f; s.watch(id, s.content(id), o); }} />
    ${ed && html`<${B} n="arrow-up" label="往上搬" run=${() => ed.nudge(-1, s.last)} /><${B} n="arrow-down" label="往下搬" run=${() => ed.nudge(1, s.last)} /><${B} n="ellipsis" label="這一塊的選單" run=${(e) => ed.openMenu(s.last.f.id, e.currentTarget)} />`}<${B} n="redo-2" label="重做" run=${() => s.host.redo?.()} />`}
    </div><${B} n="undo-2" label="復原" run=${() => s.host.undo?.()} /><${B} n="keyboard-off" label="收起鍵盤" run=${() => { s.root.blur(); active.value = null; }} /></div>`;
}

// 固定在最上面的那一條（寫作、信件這種一直要排版的地方）
export function DockBar({ ed }) {
  active.value; ed.rev.value; const s = ed.surface; if (!s) return html`<div class="ed-dock" />`;
  return html`<div class="ed-dock" role="toolbar" aria-label="編輯工具" data-edkeep onMouseDown=${hold}><${B} n="undo-2" label="復原" k=${K + 'Z'} run=${() => ed.undo()} /><${B} n="redo-2" label="重做" run=${() => ed.redo()} /><i /><${Marks} s=${s} /></div>`;
}

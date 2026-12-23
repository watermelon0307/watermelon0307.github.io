// 打字的地方：格子裡的輸入框、公式列、函式提示、手機上的快捷鍵。兩個輸入框看的是同一份 edit，打哪一個都一樣。
import { html, useRef, useLayoutEffect, useEffect, useState, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, cx, isTouch, loadCSS } from '../../core/ui.mjs';
import { pieces, helpAt, isFormula, argList, boxText } from './fx.mjs';
import { inputText } from '../../calc/input.mjs';
import { typingKey, readyKey, insertAt } from './grid/keys.mjs';
import { fontOf, widthOf, uiFont, lineHeight } from './text.mjs';
import { nameOf, one } from './session.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const Ink = ({ text }) => html`${pieces(text).map((p, i) => (p.kind ? html`<span key=${i} class=${'is-' + p.kind} style=${p.tone ? { color: `var(--${p.tone}-ink)` } : undefined}>${p.text}</span>` : p.text))}${text.endsWith('\n') ? ' ' : ''}`;
const typingIn = (el) => el?.classList?.contains('ss-type') || el?.classList?.contains('ss-fxi');
/** 讓輸入框跟著 edit 走。正在組字（注音、拼音）時不要去動它的內容，組到一半會斷掉。 */
function useField(s, ref, { where, hint, actions }) {
  const busy = useRef(false), e = s.edit.value, mine = !!e;
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const t = e ? e.text : where === 'bar' ? shownText(s) : ''; if (!busy.current && el.value !== t) el.value = t; if (e && !busy.current && document.activeElement === el && el.selectionStart !== e.caret) el.setSelectionRange(e.caret, e.caret); });
  const begin = (text) => { if (s.edit.peek()) return true; const ok = s.startEdit({ text, typing: true, where }); if (!ok && ref.current) ref.current.value = where === 'bar' ? shownText(s) : ''; return ok; };
  return {
    onInput: (ev) => { const el = ev.currentTarget; if (!s.edit.peek() && !begin(el.value)) return; s.type(el.value, el.selectionStart); }, onCompositionStart: () => { busy.current = true; begin(where === 'bar' ? undefined : ''); }, onCompositionEnd: (ev) => { busy.current = false; const el = ev.currentTarget; if (s.edit.peek()) s.type(el.value, el.selectionStart); },
    onSelect: (ev) => { const el = ev.currentTarget, x = s.edit.peek(); if (x && !busy.current && x.caret !== el.selectionStart) s.edit.value = { ...x, caret: el.selectionStart, pick: null }; },
    onKeyDown: (ev) => { if (busy.current || ev.isComposing || ev.keyCode === 229) return; if (s.edit.peek()) typingKey(s, ev, ev.currentTarget, hint?.current); else if (where === 'cell') readyKey(s, ev, actions?.current); },
    onBlur: () => { if (mine) setTimeout(() => { if (s.edit.peek() && !typingIn(document.activeElement) && document.hasFocus() && !document.querySelector('.cz-pop, .cz-sheet-w')) s.commit(); }, 60); }
  };
}
export const shownText = (s) => { const { row, col } = s.sel.value, x = s.cur.value, c = x.peek(row, col); s.doc.rev.value; return inputText(c?.from ? c.from.raw : c?.raw ?? null, x.styleAt(row, col).num); };

/** 格子裡的輸入框。沒有在打字時看不見，但一直拿著焦點，所以一打字（包含注音）就直接從這一格開始。 */
export function CellEditor({ s, g, actions, hint }) {
  const box = useRef(), ref = useRef(), e = s.edit.value, here = e && e.sheet === s.cur.value, on = here && !!e, props = useField(s, ref, { where: 'cell', hint, actions }), v = s.sel.value; s.zoom.value;
  useLayoutEffect(() => g.pin(box.current, () => {
    const x = s.edit.peek(), at = x || s.sel.peek(); if (x && x.sheet !== s.sheet) return null; const q = g.cellRect(at.row, at.col); if (!x) return { x: q.x, y: q.y, w: Math.max(20, q.w), h: q.h };
    const st = x.sheet.styleAt(x.row, x.col), font = fontOf(st, uiFont(), g.z), lines = x.text.split('\n'), pad = 16, need = Math.max(...lines.map((t) => widthOf(t, font))) + pad, max = Math.max(120, g.w - Math.max(q.x, g.hw) - 10), w = Math.min(max, Math.max(q.w + 1, need)), rows = lines.reduce((n, t) => n + Math.max(1, Math.ceil(widthOf(t, font) / (w - pad + 0.5))), 0), h = Math.max(q.h + 1, rows * lineHeight(st) * g.z + 8); box.current.style.font = font; box.current.style.setProperty('--z', g.z); box.current.style.lineHeight = lineHeight(st) * g.z + 'px'; Object.assign(box.current.dataset, { end: q.x + 270 > g.w ? 1 : 0, low: q.y + h + 56 > g.h ? 1 : 0 }); return { x: q.x - 1, y: q.y - 1, w: w + 1, h: Math.min(h, Math.max(40, g.h - q.y - 6)) };
  }), [g]);
  useLayoutEffect(() => { g.dirty(); if (on && e.where === 'cell' && document.activeElement !== ref.current) ref.current.focus({ preventScroll: true }); }, [on, e?.where, e?.text]); useEffect(() => { if (!isTouch.peek()) g.focus(); }, [g, s.cur.value]);
  return html`<div class=${cx('ss-ed', on && 'is-on', e?.where === 'bar' && 'is-copy')} ref=${box}><div class="ss-ed-ink" aria-hidden="true">${on && html`<${Ink} text=${e.text} />`}</div><textarea class="ss-type" ref=${ref} rows="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label=${`儲存格 ${nameOf(one(v.row, v.col))}`} readOnly=${s.locked} ...${props}></textarea>${on && e.bad && html`<p class="ss-bad" role="alert"><${Icon} n="circle-alert" size=${15} />${e.bad}</p>`}</div>`;
}

/** 函式提示：打到一半時列出名稱，打到括號裡時說明每一個要填什麼。 */
export function useHint(s) {
  const [i, set] = useState(0), [off, setOff] = useState(''), touched = useRef(false), e = s.edit.value, names = useMemo(() => [...s.book.names.values()], [s.doc.rev.value]), help = e && isFormula(e.text) && off !== e.text ? helpAt(e.text, e.caret, names) : null, list = help?.kind === 'names' ? help.list : null, ref = useRef(null);
  useEffect(() => { set(0); touched.current = false; }, [help?.word]);
  const accept = (k = i) => { const x = list[k], t = s.edit.peek().text, open = x.fn ? (argList(x.fn).length ? '(' : '()') : ''; s.type(t.slice(0, help.from) + x.name + open + t.slice(help.to), help.from + x.name.length + open.length, { force: Date.now() }); };
  ref.current = list ? { list, get touched() { return touched.current; }, go: (d) => { touched.current = true; set((n) => (n + d + list.length) % list.length); }, accept, close: () => setOff(e.text) } : null; return { ref, help, i, accept };
}
export function Hint({ s, hint, g, up }) {
  const { help, i, accept } = hint, box = useRef(), e = s.edit.value, inCell = g && e?.where === 'cell' && e.sheet === s.cur.value;
  useLayoutEffect(() => { if (!inCell || !box.current) return; return g.pin(box.current, () => { const x = s.edit.peek(); if (!x) return null; const q = g.cellRect(x.row, x.col), h = box.current.offsetHeight, ed = g.el.host.querySelector('.ss-ed'), low = q.y + (ed?.offsetHeight || q.h) + 6; return { x: Math.max(4, Math.min(q.x, g.w - 316)), y: low + h > g.h - 4 && q.y - h - 6 > 0 ? q.y - h - 6 : low }; }); }, [g, inCell, !!help]);
  useLayoutEffect(() => { box.current?.querySelector('.is-on')?.scrollIntoView?.({ block: 'nearest' }); g?.dirty(); }, [i, help]); if (!help) return null; const names = help.kind === 'names';
  return html`<div class=${cx('ss-hint', inCell ? 'is-cell' : up ? 'is-up' : 'is-bar')} ref=${box} onMouseDown=${(ev) => ev.preventDefault()}>${names ? html`<ul role="listbox" aria-label="函式">${help.list.slice(0, 12).map((x, k) => html`<li key=${x.name}><button type="button" role="option" aria-selected=${k === i} class=${k === i ? 'is-on' : ''} onClick=${() => accept(k)}><b>${x.name}</b><small>${x.desc}</small></button></li>`)}</ul>` : html`<${Args} fn=${help.fn} at=${help.index} />`}</div>`;
}
function Args({ fn, at }) { const list = argList(fn), k = Math.min(at, list.length - 1); return html`<div class="ss-args"><p><b>${fn.name}</b>(${list.map((a, i) => html`<span key=${i} class=${i === k ? 'is-on' : ''}>${a}${i < list.length - 1 ? ', ' : ''}</span>`)})</p><small>${fn.desc}</small><small class="ex">例：=${fn.example}${fn.result ? ` → ${fn.result}` : ''}</small></div>`; }

/** 公式列（桌面在上面、手機在下面，同一個元件）。 */
export function FxBar({ s, hint, small, onName, actions }) {
  const ref = useRef(), e = s.edit.value, props = useField(s, ref, { where: 'bar', hint: hint.ref, actions }), v = s.sel.value, x = s.cur.value, text = e ? e.text : shownText(s), [num, setNum] = useState(false), lines = Math.min(small ? 4 : 5, Math.max(1, text.split('\n').length, small && e ? Math.ceil(widthOf(text, `15px ${uiFont()}`) / 250) : 1)); s.barInput = ref; const cell = x.peek(v.row, v.col), from = !e && cell?.from;
  const start = () => { if (!s.edit.peek() && !s.locked) { if (!s.startEdit({ where: 'bar' })) ref.current?.blur(); } else if (s.edit.peek() && s.edit.peek().where !== 'bar') s.edit.value = { ...s.edit.peek(), where: 'bar', typing: false }; };
  useEffect(() => { if (e?.where === 'bar' && document.activeElement !== ref.current) ref.current?.focus({ preventScroll: true }); if (!e && document.activeElement === ref.current) { if (small) ref.current.blur(); else s.grid?.focus(); } }, [!!e, e?.where]);
  return html`<div class=${cx('ss-fx', small && 'is-small', e?.where === 'bar' && 'is-on')}>${small && e && html`<${Quick} s=${s} el=${ref} num=${num} onNum=${() => { setNum(!num); ref.current?.focus(); }} />`}
    <div class="ss-fx-r"><${NameBox} s=${s} onMenu=${onName} />${!small && html`<span class="ss-fx-i" aria-hidden="true">fx</span>`}<div class="ss-fx-t" style=${{ '--n': lines }}><div class="ss-fx-ink" aria-hidden="true"><${Ink} text=${text} /></div><textarea class="ss-fxi" ref=${ref} rows=${lines} inputMode=${num ? 'decimal' : 'text'} enterKeyHint="next" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="這一格的內容" placeholder=${small && !e ? (s.locked ? '只能看' : '輸入文字、數字或 =算式') : ''} readOnly=${s.locked} onFocus=${start} ...${props}></textarea>${from && html`<small class="ss-fx-f">從 ${from.name} 展開的</small>`}</div>${e && html`<${IconBtn} n="x" label="不改了" onClick=${() => s.cancel()} onMouseDown=${(ev) => ev.preventDefault()} /><${IconBtn} n="check" label="完成" kind="on" onMouseDown=${(ev) => ev.preventDefault()} onClick=${() => { if (s.commit() && small) s.walk(1, 0); }} />`}</div></div>`;
}
// 手機鍵盤上不好找的符號排成一列；左邊切換數字鍵盤
function Quick({ s, el, num, onNum }) {
  const e = s.edit.value, fx = isFormula(e.text), put = (t, back = 0) => { const n = el.current, a = n.selectionStart, b = n.selectionEnd, x = s.edit.peek().text; if (t === '=' && !isFormula(x)) { s.type('=' + x, x.length + 1, { force: Date.now() }); return; } s.type(x.slice(0, a) + t + x.slice(b), a + t.length - back, { force: Date.now() }); };
  return html`<div class="ss-keys" onMouseDown=${(ev) => ev.preventDefault()}><button type="button" class="is-w" onClick=${onNum}>${num ? '文字' : '123'}</button>${(fx ? ['SUM(', 'IF(', 'AVERAGE('] : ['=']).map((k) => html`<button type="button" key=${k} class=${k.length > 1 ? 'is-w' : ''} onClick=${() => put(k)}>${k.replace('(', '')}</button>`)}${(fx ? ['(', ')', ',', ':', '+', '-', '*', '/', '"', '>', '<', '='] : ['+', '-', '/', '%', ':', '.', ',']).map((k) => html`<button type="button" key=${'s' + k} onClick=${() => put(k)}>${{ '*': '×', '/': fx ? '÷' : '/', '-': '−' }[k] || k}</button>`)}${html`<button type="button" class="is-w" onClick=${() => insertAt(s, el.current, '\n')}>換行</button>`}</div>`;
}
function NameBox({ s, onMenu }) {
  const v = s.sel.value, x = s.cur.value, [edit, setEdit] = useState(null), b = v.boxes.at(-1), named = [...s.book.names.values()].find((n) => { const m = /^=(?:'?(.+?)'?!)?(.+)$/.exec(n.raw); return m && m[2].replace(/\$/g, '') === boxText(b) && (m[1] || x.name).replace(/''/g, "'") === x.name; }), text = named?.name || (s.single ? nameOf(one(v.row, v.col)) : boxText({ ...b, r2: b.r2, c2: b.c2 }));
  const go = (t) => { setEdit(null); if (!t.trim() || t === text) return s.grid?.focus(); if (!s.goTo(t)) { if (!s.locked && /^[\p{L}_][\p{L}\p{N}_.]*$/u.test(t.trim())) s.do('取名字', (_, book) => book.setName(t.trim(), '=' + boxText(b, { abs: true }), x), { whole: true }); else import('../../core/ui.mjs').then((m) => m.toast(`找不到「${t}」。可以打 B12、A1:C9 或名稱。`, { tone: 'warn' })); } s.grid?.focus(); };
  return html`<div class="ss-name"><input type="text" aria-label="位置或名稱" value=${edit ?? text} spellcheck="false" autocomplete="off" autocapitalize="characters" enterKeyHint="go" onFocus=${(e) => { setEdit(text); const el = e.currentTarget; requestAnimationFrame(() => el.select()); }} onInput=${(e) => setEdit(e.currentTarget.value)} onBlur=${() => setEdit(null)} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); go(e.currentTarget.value); } else if (e.key === 'Escape') { setEdit(null); s.grid?.focus(); } e.stopPropagation(); }} /><button type="button" aria-label="名稱清單" onClick=${onMenu}><${Icon} n="chevron-down" size=${14} /></button></div>`;
}

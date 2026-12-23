// 劇本的紙：每一行有自己的種類。Enter 接下一種、Tab 換種類、空的一行再按 Enter 換成更大的單位；手機用鍵盤上方那一排。
import { html, useRef, useEffect, useState } from '../../../core/lib.mjs';
import { cx, isTouch, isPhone } from '../../../core/ui/hooks.mjs';
import { Icon } from '../../../core/ui/base.mjs';
import { BlockEditor, defineBlock } from '../../../editor/index.mjs';
import { Float, view, hold } from '../../../editor/float.mjs';
import * as M from '../../../editor/model.mjs';
import { LINE, isLine, afterEnter, cycle, styleOf, lineName, lineHint, castOf, placesOf, whoOf } from './format.mjs';
import { peopleOf, placesOf as bookPlaces } from '../data.mjs';

for (const [type, l] of Object.entries(LINE)) defineBlock({ type, name: l.name, text: true, hidden: true, icon: 'minus', group: 'more' });
const typeAt = (b) => (isLine(b?.type) ? b.type : 's-action');

export function setLine(s, type) {
  s.refresh(); const b = s.sel && s.block(s.sel.focus.id); if (!b) return; const off = s.sel.focus.off;
  s.apply(s.doc.map((x) => (x.id === b.id ? { ...x, type, indent: 0 } : x)), { sel: M.at(b.id, Math.min(off, M.sizeOf({ ...b, type }))), label: `改成${LINE[type]?.name || '文字'}` });
}
// 內文整行換掉（選了一個角色名或地點）
function fill(s, text, next) {
  const b = s.block(s.sel?.focus.id); if (!b) return; const doc = s.doc.map((x) => (x.id === b.id ? { ...x, content: text } : x)); if (!next) return s.apply(doc, { sel: M.at(b.id, M.sizeOf({ ...b, content: text })), label: '填入' });
  const i = M.indexOf(doc, b.id), line = M.paragraph({}); s.apply([...doc.slice(0, i + 1), { ...line, type: next }, ...doc.slice(i + 1)], { sel: M.at(line.id), label: '填入' });
}
// 一行打完「阿哲（小聲）：我在等雨停。」再按 Enter：拆成角色、括號、對白。像「時間：」「他說：」這種不是名字的不動
const NOT_NAME = /^(?:時間|地點|場景|音效|音樂|字幕|畫面|鏡頭|人物|備註|附註|注意|特效|燈光|動作|螢幕|招牌|簡訊|標題|片名)$|[說道問寫著是了上聲響樂曲]$/;
function spoken(s, b, style, names) {
  const m = /^([^：:，。！？\s（(]{1,8})(?:[（(]([^）)]*)[）)])?[：:]\s*(\S.*)$/.exec(b.content || ''), who = m && whoOf(m[1]); if (!m || !(names.includes(who) || b.type === 's-char' || ([...who].length >= 2 && [...who].length <= 4 && !NOT_NAME.test(who)))) return false;
  const i = M.indexOf(s.doc, b.id), line = (type, content) => ({ ...M.paragraph({ content }), type }), next = line(afterEnter(style, 's-line', false), '');
  s.apply([...s.doc.slice(0, i), { ...b, type: 's-char', content: who, indent: 0 }, ...(m[2] ? [line('s-paren', m[2])] : []), line('s-line', m[3]), next, ...s.doc.slice(i + 1)], { sel: M.at(next.id), label: '拆成角色和對白' }); return true;
}
function enter(s, style, names, people) {
  const b = s.block(s.sel.focus.id), type = typeAt(b), blank = M.isBlank(b);
  if (blank) return setLine(s, afterEnter(style, type, true));
  const caret = M.isCaret(s.sel), end = caret && s.sel.focus.off === M.sizeOf(b);
  if (end && ['s-action', 's-char', 's-cue', 'paragraph'].includes(b.type) && spoken(s, b, style, names)) return;
  if (end && type === 's-char') { const t = whoOf(b.content), known = new Set([...people, ...castOf(s.doc.filter((x) => x.id !== b.id), style).map((c) => c.name)]), hit = t && [...known].filter((n) => n !== t && n.startsWith(t)); if (hit?.length === 1 && !known.has(t)) return fill(s, hit[0], afterEnter(style, type, false)); }     // 打「林」就知道是林雨晴
  const was = new Set(s.doc.map((x) => x.id)), r = M.splitBlock(s.doc, s.sel), to = end ? afterEnter(style, type, false) : type;
  s.apply(r.blocks.map((x) => (was.has(x.id) ? x : { ...x, type: to, indent: 0 })), { sel: r.sel, label: '換行' });
}
// 行首按 Backspace：空的就拿掉，有字就接到上一行後面
function back(s) {
  const b = s.block(s.sel.focus.id), i = M.indexOf(s.doc, b.id), prev = s.doc[i - 1]; if (!prev) return false; const n = M.sizeOf(prev);
  s.apply([...s.doc.slice(0, i - 1), M.isBlank(b) ? prev : { ...prev, content: (prev.content || '') + (b.content || '') }, ...s.doc.slice(i + 1)], { sel: M.at(prev.id, n), label: '接到上一行' }); return true;
}
// 「林雨晴：」→ 角色＋對白；「內景 」→ 場景。照平常打字的習慣，不用先選格式
const SCENE = /^(?:內景|外景|內外景|INT\.|EXT\.)[\s\u3000]/i;
function shape(s, style, names) {
  const b = s.sel && M.isCaret(s.sel) && s.block(s.sel.focus.id); if (!b || !['s-action', 's-char', 'paragraph', 's-panel'].includes(b.type)) return;
  const t = b.content || '', m = /^([^：:，。\s]{1,8}(?:[（(][^）)]*[）)])?)[：:]$/.exec(t);
  if (m && s.sel.focus.off === M.sizeOf(b) && (names.includes(whoOf(m[1])) || b.type === 's-char')) return fill(s, m[1], 's-line');
  if (style === 'film' && b.type !== 's-char' && SCENE.test(t)) setLine(s, 's-scene');
}

export function ScriptText({ book, part, blocks, onChange, apiRef, tail }) {
  const box = useRef(), style = book.style, [now, setNow] = useState(null), people = peopleOf(book).map((p) => p.name), names = [...new Set([...castOf(blocks, style).map((c) => c.name), ...people])], live = useRef({}); Object.assign(live.current, { style, names, people });
  useEffect(() => {
    const el = box.current, get = () => apiRef.current?.surface, stop = (e) => { e.preventDefault(); e.stopPropagation(); }, ours = (e) => el.contains(e.target) && get() && !get().composing && !e.isComposing && !get().picked.peek() && !get().popup.peek();
    const before = (e) => { if (!ours(e)) return; const s = get(); s.refresh(); if (!s.sel) return; if (e.inputType === 'insertParagraph') { stop(e); enter(s, live.current.style, live.current.names, live.current.people); } else if (e.inputType === 'deleteContentBackward' && M.isCaret(s.sel) && s.sel.focus.off === 0 && back(s)) stop(e); };
    const key = (e) => { if (!ours(e) || e.ctrlKey || e.metaKey) return; const s = get(), l = styleOf(live.current.style).lines, cur = () => { s.refresh(); return typeAt(s.block(s.sel?.focus.id)); }; if (e.key === 'Tab' && !e.altKey) { stop(e); setLine(s, cycle(live.current.style, cur(), e.shiftKey ? -1 : 1)); } else if (e.altKey && /^Digit[1-9]$/.test(e.code) && l[+e.code[5] - 1]) { stop(e); setLine(s, l[+e.code[5] - 1]); } };
    el.addEventListener('beforeinput', before, true); el.addEventListener('keydown', key, true);
    const s = get(), off = s?.tick.subscribe(() => { const b = s.sel && s.block(s.sel.focus.id); setNow((x) => { const n = b && s.focused.peek() ? { id: b.id, type: typeAt(b), text: b.content || '' } : null; return x?.id === n?.id && x?.type === n?.type && x?.text === n?.text ? x : n; }); }), off2 = s?.focused.subscribe((on) => { if (!on) setTimeout(() => { if (!s.focused.peek()) setNow(null); }, 150); });
    return () => { el.removeEventListener('beforeinput', before, true); el.removeEventListener('keydown', key, true); off?.(); off2?.(); };
  }, []);
  const change = (next, info) => { onChange(next, info); const s = apiRef.current?.surface; if (info?.label === '打字' && s && !s.composing) queueMicrotask(() => shape(s, style, live.current.names)); };   // 編輯器先報內容、再換游標，所以等它做完
  return html`<div class=${cx('wr-script', 'is-' + style)} ref=${box} style=${hints(style)}><${BlockEditor} noteId=${part.id} blocks=${blocks} onChange=${change} apiRef=${apiRef} toolbar="none" placeholder="" label="劇本" tail=${tail ?? 120} />
    ${now && html`<${Bar} now=${now} style=${style} names=${names} places=${[...new Set([...placesOf(blocks), ...bookPlaces(book).map((p) => p.name)])]} get=${() => apiRef.current?.surface} box=${box} />`}</div>`;
}
// 空的一行要寫什麼：提示文字用 CSS 變數給，因為每種劇本說法不一樣
const hints = (style) => Object.fromEntries(styleOf(style).lines.map((t) => ['--h-' + t.slice(2), JSON.stringify(lineHint(style, t))]));
function Bar({ now, style, names, places, get, box }) {
  const v = view.value, touch = isTouch.value, r = touch ? null : box.current?.getBoundingClientRect(), t = whoOf(now.text), pick = now.type === 's-char' ? names.filter((n) => n !== t && n.startsWith(t)).slice(0, 12) : now.type === 's-scene' && style !== 'stage' ? sceneWords(now.text, places) : [];
  const run = (fn) => (e) => { e.preventDefault(); const s = get(); if (!s) return; s.refresh(); fn(s); };
  return html`<${Float}><div class=${cx('wr-lines', touch ? 'is-touch' : 'is-mouse')} style=${touch ? { bottom: v.gap + 'px', paddingBottom: v.gap ? 0 : undefined } : r ? { left: r.left + r.width / 2 + 'px' } : undefined} role="toolbar" aria-label="這一行是什麼" onMouseDown=${hold}>
    ${pick.length > 0 && html`<div class="wr-lines-p">${pick.map((x) => html`<button type="button" key=${x.v || x} onClick=${run((s) => (now.type === 's-char' ? fill(s, x, 's-line') : fill(s, x.v)))}>${x.label || x}</button>`)}</div>`}
    <div class="wr-lines-t">${styleOf(style).lines.map((type, i) => html`<button type="button" key=${type} aria-pressed=${now.type === type} class=${now.type === type ? 'is-on' : ''} title=${touch ? undefined : `Alt+${i + 1}`} onClick=${run((s) => setLine(s, type))}>${lineName(style, type)}</button>`)}
      ${touch && html`<button type="button" class="is-end" aria-label="收起鍵盤" onClick=${run((s) => { s.root.blur(); getSelection().removeAllRanges(); })}><${Icon} n=${isPhone.value ? 'keyboard-off' : 'check'} /></button>`}</div></div></${Float}>`;
}
function sceneWords(text, places) {
  const t = text.trim(); if (!t) return ['內景 ', '外景 '].map((v) => ({ v, label: v.trim() }));
  if (/^(?:內景|外景|內外景)$/.test(t)) return places.slice(0, 10).map((p) => ({ v: `${t} ${p} `, label: p }));
  return /(?:日|夜|晨|昏)$/.test(t) ? [] : ['日', '夜', '晨', '昏'].map((w) => ({ v: `${t} ${w}`, label: w }));
}

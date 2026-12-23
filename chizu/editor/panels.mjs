// 會把焦點拿走的小面板：區塊選單、顏色、連結、公式。關掉之後游標回到原來的地方。
import { html, useState, useRef, useEffect, useMemo } from '../core/lib.mjs';
import { cx, copyText } from '../core/ui/hooks.mjs';
import { Icon, Btn, IconBtn } from '../core/ui/base.mjs';
import { menu, popover, toast } from '../core/ui/overlay.mjs';
import { quickFind } from '../core/search.mjs';
import { titleOf } from '../core/registry.mjs';
import { store } from '../core/store.mjs';
import { parseWhen } from '../nl/index.mjs';
import { nowISO, localTz } from '../core/time.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import * as M from './model.mjs';
import { blockType, blockName, blockGroups, isTextType } from './registry.mjs';
import { readableOf, parseInline, spliceRuns, lenOf } from './inline.mjs';
import { toggleMark, setMark, linkHere, setLink, normalHref, markNow, spansOf } from './format.mjs';
import { turn, move, duplicate } from './keys.mjs';
import { removePicked } from './input.mjs';
import { linkRuns, swapAtom, openHref } from './open.mjs';
import { askItems } from './ask.mjs';
import { rectOf } from './popups.mjs';
import { TONE_LIST } from './blocks-text.mjs';

export const COLORS = [['cheese', '起司'], ['caramel', '焦糖'], ['taro', '芋頭'], ['matcha', '抹茶'], ['strawberry', '草莓'], ['sea', '海鹽'], ['cocoa', '可可']];

// 開面板的時候編輯器會失去焦點：手機先收鍵盤，關掉後再把選取放回去
export function aside(s, layer) {
  const sel = s.sel, picked = s.picked.peek();
  s.root.blur();                                                             // 面板還沒準備好之前打的字，不能把選起來的內容蓋掉
  s.shade.value = picked ? null : sel;
  s.away.value = true;
  const done = layer.done || layer;
  return Promise.resolve(done).then((v) => {
    s.shade.value = null;
    s.away.value = false;
    if (picked) s.pick(picked.filter((id) => s.rows.has(id)), { focus: !s.opts.touch, quiet: true }); else if (sel && s.valid(sel) && document.activeElement?.closest?.('.ed-isl') == null) s.select(s.valid(sel), { reveal: false });
    return v;
  });
}
// 選取範圍在畫面上的位置，給面板對齊用
export function anchorOf(s) {
  const sel = s.sel, r = sel && M.ordered(s.doc, sel);
  if (!r || s.picked.peek()) return (s.rows.get(s.targets()[0]) || s.root).getBoundingClientRect();
  return rectOf(s, r.from.id, r.from.off);
}
const anchored = (rect) => ({ getBoundingClientRect: () => rect });

// ── 區塊選單 ──
export function turnItems(s, ids) {
  const first = s.block(ids[0]), others = blockGroups().flatMap((g) => g.items).filter((x) => (isTextType(x.type) || x.type === 'code') && x.type !== 'divider');
  const extra = (blockType(first?.type)?.turnInto || []).filter((t) => !others.some((x) => x.type === t)).map((t) => ({ type: t, name: blockName({ type: t }), icon: blockType(t)?.icon }));
  const on = (x) => ids.every((id) => { const b = s.block(id); return b.type === x.type && Object.entries(x.fields || {}).every(([k, v]) => b[k] === v); });
  return [...others.slice(0, 40), ...extra].filter((x) => !(x.type === 'heading' && x.fields?.level > 4)).map((x) => ({ label: x.name, icon: x.icon, checked: on(x), run: () => { if (!on(x)) turn(s, x.type, x.fields || {}); } }));
}
export function openBlockMenu(s, anchor) {
  const ids = s.targets();
  if (!ids.length) return undefined;
  const one = ids.length === 1 ? s.block(ids[0]) : null, locked = s.lockedIn(ids), keys = (k) => (s.opts.touch ? undefined : k), text = ids.every((id) => isTextType(s.block(id).type)), own = (one && !locked && blockType(one.type)?.menu?.(one, s.api)) || [];
  const canTurn = !locked && (text || (one && blockType(one.type)?.turnInto?.length)), at = anchor || s.rows.get(ids[0]), open = text && ids.some((id) => !s.block(id).taskId && !M.isBlank(s.block(id)));
  if (!s.picked.peek()) s.pick(ids, { quiet: true, focus: !s.opts.touch });
  return aside(s, menu(at, [
    ...own, own.length && '-',
    canTurn && { label: '轉換成', icon: 'repeat-2', sub: turnItems(s, ids) },
    !locked && { label: '顏色', icon: 'palette', run: () => colorPanel(s, at, { block: true }) },
    !locked && open && { label: '轉成待辦', icon: 'circle-check-big', run: () => toTasks(s, ids) },
    !locked && text && { label: '請芝芝', icon: 'sparkles', sub: askItems(s) },
    '-',
    { label: '複製一份', icon: 'copy-plus', keys: keys('mod+d'), run: () => duplicate(s) },
    !locked && { label: '往上搬', icon: 'arrow-up', keys: keys('mod+shift+↑'), run: () => move(s, -1) },
    !locked && { label: '往下搬', icon: 'arrow-down', keys: keys('mod+shift+↓'), run: () => move(s, 1) },
    one && s.opts.noteId && { label: '複製連結', icon: 'link', run: () => copyLink(s, one) },
    { label: locked ? '解除鎖定' : '鎖定', icon: locked ? 'lock-open' : 'lock', run: () => setAll(s, ids, { locked: locked ? undefined : true }, locked ? '解除鎖定' : '鎖定') },
    '-',
    !locked && { label: '刪除', icon: 'trash-2', danger: true, run: () => removePicked(s) }
  ], { title: one ? blockName(one) : `選了 ${ids.length} 塊`, width: 232 }));
}
function setAll(s, ids, patch, label) {
  const set = new Set(ids);
  s.apply(s.doc.map((b) => (set.has(b.id) ? M.patchBlock(b, patch) : b)), { pick: ids, label });
}
async function copyLink(s, b) {
  const url = new URL(location.href);
  url.hash = `#/notes/${s.opts.noteId}?b=${b.id}`;
  toast((await copyText(url.href)) === false ? '複製不了，請手動複製網址' : '已複製這一塊的連結', { icon: 'link' });
}
// 變成真的待辦：兩邊同步勾選
export function toTasks(s, ids) {
  const set = new Set(ids), note = s.opts.noteId && store.peek(s.opts.noteId);
  let n = 0, last;
  store.tx('轉成待辦', () => {
    const next = s.doc.map((b) => {
      if (!set.has(b.id) || b.taskId || !isTextType(b.type) || M.isBlank(b)) return b;
      const title = readableOf(M.runsOf(b)).replace(/\s+/g, ' ').trim().slice(0, 200), when = whenIn(title);
      last = store.create('task', { title, status: b.checked ? 'done' : 'todo', ...(b.due || when ? { due: b.due || when } : {}), links: note ? [{ to: note.id, rel: '來自' }] : [], source: note ? { kind: 'note', id: note.id, blockId: b.id } : undefined }, { label: '轉成待辦' });
      n++;
      return M.patchBlock(M.turnBlock(b, 'checkbox', {}), { taskId: last.id, checked: !!b.checked });
    });
    if (n) s.apply(next, { ...(s.picked.peek() ? { pick: ids } : { sel: s.sel }), label: '轉成待辦' });
  });
  if (n) toast(n > 1 ? `已放進待辦，共 ${n} 件` : '已放進待辦', { icon: 'circle-check-big', action: n === 1 && s.opts.openObject ? { label: '看看', run: () => s.opts.openObject(last) } : undefined });
}
const whenIn = (text) => { try { return parseWhen(text, { now: nowISO(), tz: localTz() })?.date || null; } catch { return null; } };

// ── 顏色 ──
export function colorPanel(s, anchor, { block } = {}) {
  const whole = block || !!s.picked.peek(), ids = s.targets(), one = s.block(ids[0]), rect = anchor?.getBoundingClientRect?.() || anchorOf(s);
  const now = whole ? { color: one?.color, bg: one?.bg } : { color: markNow(s, 'color'), bg: markNow(s, 'bg') };
  const Dots = ({ name, k, close }) => html`<section class="ed-cl"><b>${name}</b><div role="group" aria-label=${name}>${[['', '不上色'], ...COLORS].map(([id, label]) => html`<button type="button" key=${id} title=${label} aria-label=${label} aria-pressed=${(now[k] || '') === id} class=${cx(id ? 't-' + id : 'is-none', k === 'bg' && 'is-bg', (now[k] || '') === id && 'is-on')} onClick=${() => close({ k, id })}>${k === 'color' ? 'A' : ''}</button>`)}</div></section>`;
  return aside(s, popover(anchored(rect), ({ close }) => html`<div class="ed-panel"><${Dots} name="文字" k="color" close=${close} /><${Dots} name="底色" k="bg" close=${close} /></div>`, { width: 292 })).then((v) => {
    if (!v) return;
    if (whole) setAll(s, ids, { [v.k]: v.id || undefined }, '換顏色'); else setMark(s, v.k, v.id || false);
  });
}

// ── 連結：貼網址，或找一篇筆記 ──
export function linkPanel(s, anchor) {
  if (s.readOnly || s.refuseLocked()) return undefined;
  if (s.picked.peek()) return toast('先選一段字，再加連結');
  s.refresh();
  const r = M.ordered(s.doc, s.sel);
  if (!r || r.i !== r.j || !isTextType(s.doc[r.i].type)) return toast('一次只能在同一段裡加連結');
  const here = linkHere(s), id = r.from.id, range = here || { id, from: r.from.off, to: r.to.off }, text = here ? '' : s.text();
  return aside(s, popover(anchored(anchor?.getBoundingClientRect?.() || anchorOf(s)), ({ close }) => html`<${LinkForm} href=${here?.href} text=${text} close=${close} />`, { width: 340 })).then((v) => {
    if (!v) return;
    if (v.object) { const runs = linkRuns(v.object, text), next = spliceRuns(s.runs(id), range.from, range.to, runs); s.setRuns(id, next, { sel: M.at(id, range.from + lenOf(runs)), label: '連到筆記', merge: null }); } else setLink(s, v.href, { ...range, text: range.to > range.from ? undefined : v.href.replace(/^(?:https?:\/\/|mailto:)/, '') });
  });
}
function LinkForm({ href = '', text, close }) {
  const [v, set] = useState(href), [i, setI] = useState(0), el = useRef(), to = normalHref(v), notes = useMemo(() => (to || !v.trim() ? [] : quickFind(v, { kinds: ['note'], limit: 5 })), [v]);
  useEffect(() => { const t = setTimeout(() => { el.current?.focus(); el.current?.select(); }, 60); return () => clearTimeout(t); }, []);
  const go = () => { if (to) close({ href: to }); else if (notes[i]) close({ object: notes[i] }); else if (!v.trim() && href) close({ href: '' }); };
  const key = (e) => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setI((n) => Math.max(0, Math.min(notes.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1)))); } if (e.key === 'Enter') { e.preventDefault(); go(); } };
  return html`<div class="ed-panel ed-lk"><label class="cz-in"><span class="sr">網址或筆記名稱</span><input ref=${el} value=${v} placeholder=${text ? '網址，或筆記名稱' : '貼上網址，或找一篇筆記'} inputmode="url" autocapitalize="off" autocomplete="off" spellcheck=${false} onInput=${(e) => { set(e.currentTarget.value); setI(0); }} onKeyDown=${key} /></label>
    ${notes.length > 0 && html`<div class="ed-list" role="listbox" aria-label="筆記">${notes.map((o, k) => html`<button type="button" key=${o.id} role="option" aria-selected=${k === i} class=${cx('ed-it', k === i && 'is-on')} onClick=${() => close({ object: o })}><${Icon} n="file-text" /><span>${titleOf(o)}</span></button>`)}</div>`}
    ${v.trim() && !to && !notes.length && html`<p class="ed-hint">找不到這篇筆記，也不像網址</p>`}
    <footer>${href && html`<${Btn} size="s" kind="plain" icon="unlink" onClick=${() => close({ href: '' })}>拿掉連結</${Btn}>`}<i></i><${Btn} size="s" kind="primary" disabled=${!to && !notes.length} onClick=${go}>${href ? '改好了' : '加上'}</${Btn}></footer></div>`;
}
// 編輯時點到連結：打開、修改、拿掉
export function linkMenu(s, el, e) {
  const href = el.dataset.href || el.getAttribute('href');
  if (s.readOnly || e?.metaKey || e?.ctrlKey) return openHref(s, href, e);
  s.refresh();
  return aside(s, menu(el, [
    { label: '打開', icon: 'external-link', hint: href.replace(/^https?:\/\//, '').slice(0, 42), run: () => openHref(s, href, e) },
    { label: '修改', icon: 'pencil', run: () => linkPanel(s, el) },
    { label: '複製網址', icon: 'copy', run: async () => { await copyText(href); toast('已複製網址', { icon: 'copy' }); } },
    { label: '拿掉連結', icon: 'unlink', run: () => { const here = linkHere(s); if (here) setLink(s, '', here); } }
  ].filter((x) => el.dataset.href || !/修改|拿掉/.test(x.label)), { width: 240 }));
}

// ── 行內公式 ──
export function mathPanel(s, el, atom) {
  if (!el && (s.refuseLocked() || !s.sel || s.picked.peek())) return undefined;
  const text = atom ? atom.text : M.isCaret(s.sel) ? '' : s.text(), rect = (el || anchored(anchorOf(s))).getBoundingClientRect();
  return aside(s, popover(anchored(rect), ({ close }) => html`<${MathForm} value=${text} fresh=${!atom} close=${close} />`, { width: 340 })).then((v) => {
    if (v === undefined) return;
    const runs = v ? parseInline('$' + v.replace(/\$/g, '\\$').replace(/\s*\n\s*/g, ' ').trim() + '$') : [];
    if (el) return void swapAtom(s, el.isConnected ? el : s.root.querySelector('.ed-mth'), runs);
    const r = M.insertText(s.doc, s.sel, runs);
    s.apply(r.blocks, { sel: r.sel, label: '插入公式' });
  });
}
function MathForm({ value, fresh, close }) {
  const [v, set] = useState(value), el = useRef(), out = useMemo(() => { try { return v.trim() ? texToMathML(v, { display: true }) : ''; } catch { return null; } }, [v]);
  useEffect(() => { const t = setTimeout(() => { el.current?.focus(); el.current?.select(); }, 60); return () => clearTimeout(t); }, []);
  return html`<div class="ed-panel ed-mf"><div class="ed-mf-v" aria-live="polite">${out === null ? html`<span class="ed-hint">這樣寫還讀不懂</span>` : out ? html`<span dangerouslySetInnerHTML=${{ __html: out }} />` : html`<span class="ed-hint">公式會顯示在這裡</span>`}</div>
    <label><span class="sr">LaTeX</span><textarea ref=${el} class="cz-area" rows="2" placeholder="例如 \\frac{a}{b}" value=${v} spellcheck=${false} autocapitalize="off" onInput=${(e) => set(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); close(v.trim()); } }} /></label>
    <footer>${!fresh && html`<${IconBtn} n="trash-2" label="刪掉公式" onClick=${() => close('')} />`}<i></i><${Btn} size="s" kind="primary" disabled=${!v.trim()} onClick=${() => close(v.trim())}>完成</${Btn}></footer></div>`;
}
// 提示框左邊的圖示：換一種
export const toneMenu = (s, el, b) => aside(s, menu(el, TONE_LIST.map((t) => ({ label: t.name, icon: t.icon, checked: b.tone === t.id && !b.icon, run: () => s.update(b.id, { tone: t.id, icon: undefined }, { label: '換提示樣式' }) })), { width: 200 }));
export { toggleMark, spansOf };

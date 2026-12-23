// 打字時跳出來的小選單：/ 區塊、[[ 筆記、(( 區塊、@ 人物與日期、# 標籤，以及貼上網址後的選擇。
// 焦點一直留在編輯器，打的字就是搜尋的字；方向鍵、Enter、Esc 由這裡接走。
import { html, useRef, useLayoutEffect } from '../core/lib.mjs';
import { cx, isPhone } from '../core/ui/hooks.mjs';
import { Icon } from '../core/ui/base.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { titleOf, iconOf } from '../core/registry.mjs';
import { quickFind } from '../core/search.mjs';
import { allTags } from '../core/ui/pickers.mjs';
import { today, addDays, fmtDate, fmtRelDay, nowISO, localTz } from '../core/time.mjs';
import { parseWhen } from '../nl/index.mjs';
import { inlineText, walk } from '../fmt/blocks.mjs';
import { blockGroups, blockType, isTextType, createBlock } from './registry.mjs';
import { plainOf, sliceRuns, spliceRuns, parseInline, lenOf, textRun, NONE } from './inline.mjs';
import * as M from './model.mjs';
import { pointAt } from './dom.mjs';
import { land } from './api.mjs';
import { linkRuns, create } from './open.mjs';
import { Float, Pop, view, hold } from './float.mjs';
import { has, foldText } from '../core/find.mjs';

const RECENT = 'editor.recent';
const recent = () => settings.peek(RECENT, []);
const remember = (id) => settings.set(RECENT, [id, ...recent().filter((x) => x !== id)].slice(0, 6));

// ── 開與關 ──
export function openPopup(s, kind, { id = s.sel.focus.id, from, trig = 0, ...rest }) {
  const head = plainOf(sliceRuns(s.runs(id), from, from + trig)), rect = rectOf(s, id, from);
  s.popup.value = { kind, id, from, trig, head, rect, q: null, items: [], i: 0, side: roomBelow(rect) ? 'below' : 'above', ...rest };
  syncPopup(s);
}
export const closePopup = (s) => { if (s.popup.peek()) s.popup.value = null; };
const roomBelow = (r) => { const v = view.peek(), under = v.top + v.height - r.bottom; return under > 280 || under > r.top - v.top; };
export function rectOf(s, id, off) {
  const row = s.rows.get(id);
  if (!row?._txt) return row?.getBoundingClientRect() || new DOMRect();
  const r = document.createRange(), [node, at] = pointAt(row._txt, off);
  r.setStart(node, at);
  const box = r.getClientRects()[0];
  if (box?.height) return box;
  const own = row._txt.getBoundingClientRect(), line = parseFloat(getComputedStyle(row._txt).lineHeight) || 24;
  return new DOMRect(own.left, own.top, 0, Math.min(own.height, line) || line);
}
// 剛打的字是不是要叫出選單
export function watchTyping(s, before) {
  if (s.popup.peek()?.i >= 0) return;
  const off = s.sel.focus.off, tag = /(^|[^\w&#/])[#＃]([^\s#＃]?)$/.exec(before);
  // 注音鍵盤打不出 / 和 [[，所以行首的「、」與「「「」也算
  if (!s.opts.single && (/(?:^|[^\w/:.\\])[/／]$/.test(before) || before === '、')) openPopup(s, 'slash', { from: off - 1, trig: 1 });
  else if (/(?:\[\[|【【|［［|「「)$/.test(before)) openPopup(s, 'wiki', { from: off - 2, trig: 2 });
  else if (/(?:\(\(|（（)$/.test(before)) openPopup(s, 'block', { from: off - 2, trig: 2 });
  else if (/(?:^|[^\w.])[@＠]$/.test(before)) openPopup(s, 'at', { from: off - 1, trig: 1 });
  else if (tag && (tag[2] || tag.index + tag[1].length > 0)) openPopup(s, 'tag', { from: off - 1 - tag[2].length, trig: 1 });
}
// 內容或游標變了：重新算要列什麼，或收起來
export function syncPopup(s) {
  const p = s.popup.peek();
  if (!p || s.composing) return;
  const b = s.block(p.id), at = s.sel?.focus;
  if (!b || !at || at.id !== p.id || !M.isCaret(s.sel) || s.picked.peek()) return closePopup(s);
  if (p.kind === 'url') { if (b !== p.block) closePopup(s); else if (!p.items.length) s.popup.value = { ...p, items: urlItems(p), i: -1 }; return; }
  const text = plainOf(M.runsOf(b)).slice(p.from, at.off), q = text.slice(p.trig);
  if (at.off < p.from + p.trig || text.slice(0, p.trig) !== p.head || /^\s|\n|\uFFFC/.test(q) || q.length > 60) return closePopup(s);
  if (q === p.q) return;
  const items = LISTS[p.kind](s, q.trim(), p);
  if (!items.length && q) return closePopup(s);
  s.popup.value = { ...p, q, items, i: items[0]?.quiet ? -1 : 0 };
}
export function popupKey(s, e) {
  const p = s.popup.peek(), n = p.items.length;
  if (e.key === 'Escape') { closePopup(s); return true; }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { const d = e.key === 'ArrowDown' ? 1 : -1; s.popup.value = { ...p, i: p.i < 0 ? (d > 0 ? 0 : n - 1) : (p.i + d + n) % n }; return true; }
  if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && p.items[p.i]) { choose(s, p.items[p.i]); return true; }
  return false;
}
export function choose(s, item) {
  const p = s.popup.peek(), to = s.sel.focus.off;
  closePopup(s);
  s.history.close();
  item.pick(s, { id: p.id, from: p.from, to: Math.max(p.from, to) });
  s.history.close();
}

// ── 選了之後 ──
// 把打出來的那一段換成別的
function swap(s, { id, from, to }, runs, { space = true, label = '插入' } = {}) {
  const now = s.runs(id), tail = space && plainOf(now)[to] !== ' ' ? textRun(' ', NONE) : [], add = [...runs, ...tail];
  s.setRuns(id, spliceRuns(now, from, to, add), { sel: M.at(id, from + lenOf(add) + (space && !tail.length ? 1 : 0)), label, merge: null });
}
// 放一塊新的：這一行除了 / 沒有別的字就直接變成它，否則加在下面
export function putBlock(s, { id, from, to }, type, fields, name) {
  const i = M.indexOf(s.doc, id), b = M.withRuns(s.doc[i], spliceRuns(s.runs(id), from, to)), blank = M.isBlank(b), list = s.doc.slice();
  if (!isTextType(s.doc[i].type)) return;
  const made = blank && isTextType(type) ? M.turnBlock(b, type, fields || {}) : createBlock(type, { ...fields, indent: b.indent });
  list.splice(i, 1, ...(blank ? [made] : [b, made]));
  s.apply(list, { label: '插入' + name });
  land(s, made.id);
}

// ── 每種選單列什麼 ──
const hit = (q, ...texts) => { let best = 0; for (const t of texts) { const i = foldText(t || '').indexOf(foldText(q)); if (i >= 0) best = Math.max(best, i === 0 ? 3 : 1); } return best; };
const LISTS = { slash: slashItems, wiki: wikiItems, block: refItems, at: atItems, tag: tagItems };
const urlItems = () => [{ id: 'link', icon: 'link', name: '保持連結', pick: () => {} }, { id: 'embed', icon: 'square-play', name: '變成嵌入卡片', pick: (s, r) => asEmbed(s, r) }];
function asEmbed(s, { id }) {
  const b = s.block(id), href = M.runsOf(b).find((r) => r.marks?.link)?.marks.link.href || plainOf(M.runsOf(b)).trim(), made = createBlock('embed', { url: href, indent: b.indent });
  s.apply(s.doc.map((x) => (x === b ? made : x)), { label: '變成嵌入卡片' });
  s.pick([made.id]);
}
function slashItems(s, q) {
  const all = [...blockGroups().flatMap((g) => g.items.map((x) => ({ ...x, section: g.name, pick: (s, r) => { remember(x.id); putBlock(s, r, x.type, x.fields, x.name); } }))), ...inlineItems(s)];
  if (!q) {
    const byId = new Map(all.map((x) => [x.id, x])), late = recent().map((id) => byId.get(id)).filter(Boolean).slice(0, 4).map((x) => ({ ...x, id: 'r:' + x.id, section: '最近用過' }));
    const order = new Map(); for (const x of all) order.set(x.section, [...(order.get(x.section) || []), x]);
    return [...late, ...[...order.values()].flat().filter((x) => !(x.fields?.level > 3))];          // 小標題搜得到，但不佔版面
  }
  const w = q.toLowerCase();
  return all.map((x) => [hit(w, x.name) * 2 + hit(w, ...String(x.keywords || '').split(/\s+/), x.id), x]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, x]) => ({ ...x, section: '' }));
}
// 不是一整塊、而是插在字裡的
function inlineItems(s) {
  const again = (kind, text) => (s, r) => { swap(s, r, textRun(text, NONE), { space: false }); openPopup(s, kind, { from: r.from, trig: text.length }); };
  return [
    { id: 'i:wiki', section: '關聯', icon: 'file-symlink', name: '連到筆記', keywords: 'link wiki 連結 雙向 [[ ', pick: again('wiki', '[[') },
    { id: 'i:block', section: '關聯', icon: 'text-quote', name: '引用一塊內容', keywords: 'block reference 區塊 ((', pick: again('block', '((') },
    { id: 'i:at', section: '關聯', icon: 'at-sign', name: '人物或日期', keywords: 'person date mention 提到 @ 今天', pick: again('at', '@') },
    { id: 'i:math', section: '數學', icon: 'sigma', name: '行內公式', keywords: 'latex tex equation formula 數學', pick: (s, r) => { swap(s, r, [], { space: false }); s.opts.math?.(); } },
    ...(s.opts.askItems?.() || [])
  ];
}
function wikiItems(s, q) {
  const list = quickFind(q, { kinds: ['note'], limit: 8, except: s.opts.noteId }), same = list.some((o) => titleOf(o).toLowerCase() === q.toLowerCase());
  const rows = list.map((o) => ({ id: o.id, icon: iconFor(o), name: titleOf(o) || '沒有標題', note: folderOf(o), pick: (s, r) => swap(s, r, linkRuns(o), { space: false, label: '連到筆記' }) }));
  if (q && !same) rows.push({ id: 'new', icon: 'file-plus-2', name: `建立「${q}」`, pick: (s, r) => { const o = create(s, q); swap(s, r, linkRuns(o), { space: false, label: '連到筆記' }); } });
  return rows;
}
const iconFor = (o) => { const i = iconOf(o); return !i || /[^\x00-\x7F]/.test(i) ? 'file-text' : i; };
const folderOf = (o) => (o.folderId && store.peek(o.folderId)?.title) || '';
function refItems(s, q) {
  const out = [], w = q.toLowerCase(), look = (blocks, note) => { walk(blocks, (b) => { if (out.length > 40) return; const t = isTextType(b.type) ? inlineText(b.content || '').trim() : ''; if (t && (!w || has(t, w))) out.push({ b, note, t }); }); };
  look(s.doc, null);
  if (w) for (const n of store.all('note')) { if (n.id !== s.opts.noteId) look(n.blocks || [], n); if (out.length > 40) break; }
  const here = s.sel.focus.id;
  return out.filter((x) => x.b.id !== here).slice(0, 8).map(({ b, note, t }) => ({ id: b.id, icon: blockType(b.type)?.icon || 'text', name: t, note: note ? titleOf(note) : '這一篇', pick: (s, r) => swap(s, r, parseInline(`((${b.id}))`), { space: false, label: '引用一塊' }) }));
}
const when = (text) => { try { return parseWhen(text, { now: nowISO(), tz: localTz() }); } catch { return null; } };
export const dateRuns = (date, time) => parseInline(`[@${fmtDate(date)}${time ? ' ' + time : ''}](#/calendar/${date})`);
function atItems(s, q) {
  const day = (date, time) => ({ id: 'd' + date + (time || ''), section: '日期', icon: 'calendar', name: fmtDate(date) + (time ? ' ' + time : ''), note: fmtRelDay(date), pick: (s, r) => swap(s, r, dateRuns(date, time), { label: '放進日期' }) });
  const t = today(), found = q && when(q), near = q && hit(q.toLowerCase(), 'today', '今天') ? [t] : [];
  const days = found?.date ? [day(found.date, found.time)] : (q ? near : [t, addDays(t, 1), addDays(t, 7)]).map((d) => day(d));
  const w = q.toLowerCase(), people = store.all('person').filter((p) => !w || hit(w, p.title, p.nick)).slice(0, 6);
  const rows = people.map((p) => ({ id: p.id, section: '人物', icon: 'user', name: titleOf(p), note: p.company || '', pick: (s, r) => swap(s, r, personRuns(p), { label: '提到人物' }) }));
  const free = q && !found?.date && !people.some((p) => titleOf(p) === q) && q.length <= 20 && !/\s/.test(q);
  if (free) rows.push({ id: 'new', quiet: true, section: '人物', icon: 'user-plus', name: `新增人物「${q}」`, pick: (s, r) => swap(s, r, personRuns(store.create('person', { title: q }, { label: `新增人物「${q}」` })), { label: '提到人物' }) });
  return [...days, ...rows];
}
const personRuns = (p) => parseInline(`[@${titleOf(p).replace(/[[\]\\]/g, '')}](#/contacts/${p.id})`);
function tagItems(s, q) {
  const w = q.toLowerCase(), own = new Set(), inHere = s.doc.flatMap((b) => (isTextType(b.type) ? [...plainOf(M.runsOf(b)).matchAll(/#([^\s#，。、；：！？,.;:!?()[\]{}"'<>|]+)/g)].map((m) => m[1]) : []));
  const names = [...allTags().map((x) => x[0]), ...inHere].filter((t) => t !== q && !own.has(t) && own.add(t));
  const put = (t) => (s, r) => swap(s, r, textRun('#' + t, NONE), { label: '加標籤' });
  const rows = names.filter((t) => !/\s/.test(t) && (!w || has(t, w))).sort((a, b) => hit(w, b) - hit(w, a)).slice(0, 7).map((t) => ({ id: t, icon: 'hash', name: t, pick: put(t) }));
  const exact = own.has(q) || allTags().some((x) => x[0] === q);
  // quiet：先不選它，按 Enter 照樣換行；要用方向鍵或點一下才算
  return q && !exact ? [...rows, { id: 'new', quiet: true, icon: 'plus', name: `新的標籤「${q}」`, pick: put(q) }] : q ? [{ id: q, quiet: true, icon: 'hash', name: q, pick: put(q) }, ...rows] : rows;
}

// ── 畫面 ──
const NAMES = { slash: '插入', wiki: '連到筆記', block: '引用一塊', at: '人物與日期', tag: '標籤', url: '貼上網址' };
export function Popup({ s, bar = 0 }) {
  const p = s.popup.value, list = useRef(), v = view.value;
  useLayoutEffect(() => { list.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [p?.i, p?.items]);
  useLayoutEffect(() => { if (list.current && p && !p.i) list.current.scrollTop = 0; }, [p?.q]);
  const name = p && NAMES[p.kind], id = 'ed-pop-list';
  useLayoutEffect(() => {
    const el = s.root, on = p?.items[p.i];
    if (p?.items.length) { el.setAttribute('aria-controls', id); el.setAttribute('aria-expanded', 'true'); } else { el.removeAttribute('aria-controls'); el.removeAttribute('aria-expanded'); }
    if (on) el.setAttribute('aria-activedescendant', id + p.i); else el.removeAttribute('aria-activedescendant');
  }, [p]);
  if (!p?.items.length) return null;
  const rows = html`<div class="ed-list" ref=${list} role="listbox" id=${id} aria-label=${name}>${p.items.map((x, i) => html`
    ${x.section && x.section !== p.items[i - 1]?.section && html`<div class="ed-sec" key=${'s' + i} role="presentation">${x.section}</div>`}
    <button type="button" key=${x.id} id=${id + i} role="option" tabindex="-1" aria-selected=${i === p.i} class=${cx('ed-it', i === p.i && 'is-on')} onPointerMove=${() => { if (s.popup.peek()?.i !== i) s.popup.value = { ...s.popup.peek(), i }; }} onClick=${() => choose(s, x)}>
      <${Icon} n=${x.icon || 'square'} /><span>${x.name}</span>${x.note && html`<small>${x.note}</small>`}</button>`)}</div>`;
  if (isPhone.value && p.kind !== 'url') return html`<${Float}><div class="ed-pop is-dock" style=${{ bottom: v.gap + bar + 'px', maxHeight: Math.max(132, Math.min(300, (v.height - bar) * 0.46)) + 'px' }} onMouseDown=${hold}>${rows}</div></${Float}>`;
  return html`<${Pop} rect=${p.rect} side=${p.side} cls=${'is-' + p.kind}>${rows}</${Pop}>`;
}

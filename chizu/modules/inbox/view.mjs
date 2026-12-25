// 收件箱：上面隨手丟，下面一張一張的小紙條。每張右下角就是猜好的去處，按一下就過去。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf, routeOf } from '../../core/registry.mjs';
import { usePane, link } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtAgo, fmtRelDay, dateOf, timeOf, addDays, today } from '../../core/time.mjs';
import { listen, canListen } from '../../core/speech.mjs';
import { Page, Cols, Seg, Icon, IconBtn, Btn, Check, Img, Swipe, Empty, cx, menu, toast, confirm, prompt, pickFiles, copyText, useFileDrop, useMore, useLatest, usePress, isTouch, inField, hasLayer, matchKey } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { usePlace } from '../../ai/context.mjs';
import { fresh, later, kept, done, FROM, drop, linesOf, guess, faceOf, whenOf, wordsOf, linkOf, hostOf, pathOf, headOf, isPic, isSound, send, keep, toss, back, snooze, laterItems, merge, split } from './data.mjs';
import { Content, Decide } from './sorter.mjs';
import { Focus } from './focus.mjs';
import { openBatch } from './batch.mjs';

const TABS = { new: ['還沒整理', fresh], later: ['稍後', later], kept: ['留著', kept], done: ['整理過的', done] };
const say = (text, r) => toast(text, { undo: r?.undoId || true, icon: 'check-circle' });
export const toFiles = async (list) => { const out = []; for (const f of list) out.push({ id: await blobs.put(f, { name: f.name }), name: f.name, mime: f.type, size: f.size }); return out; };

// ── 隨手丟的地方 ──
function Drop({ field }) {
  const [v, set] = useState(() => settings.peek('inbox.draft', '')), [files, setFiles] = useState([]), [many, setMany] = useState(false), [mic, setMic] = useState(null), base = useRef(''), lines = linesOf(v), pane = usePane();
  useLayoutEffect(() => { const el = field.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 260) + 'px'; } }, [v]); useEffect(() => { settings.set('inbox.draft', v || undefined); }, [v]); useEffect(() => () => mic?.stop(), [mic]);
  const add = async (l) => { const f = await toFiles(l); setFiles((x) => [...x, ...f]); field.current?.focus(); };
  const put = () => { if (!v.trim() && !files.length) return; mic?.stop(); if (many && lines.length > 1 && !files.length) { store.tx(`放進 ${lines.length} 則`, () => lines.slice().reverse().forEach((t) => drop({ text: t }))); toast(`放進 ${lines.length} 則`, { undo: true }); } else drop({ text: v, files, from: base.current ? 'voice' : null }); set(''); setFiles([]); setMany(false); base.current = ''; field.current?.focus(); };
  const talk = async () => { if (mic) return mic.stop(); const was = v ? v + '\n' : ''; try { const m = await listen({ who: 'inbox', onText: (t) => { base.current = '1'; set(was + t); } }); setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); } setMic(null); };
  return html`<div class=${cx('ib-in', (v || files.length > 0) && 'has')}><textarea ref=${field} rows="1" value=${v} placeholder="想到什麼，先丟進來" aria-label="放進收件箱的內容" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !(isTouch.peek() && pane.size === 'narrow')) { e.preventDefault(); put(); } else if (matchKey(e, 'mod+enter')) { e.preventDefault(); put(); } else if (e.key === 'Escape') e.target.blur(); }} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />
    ${files.length > 0 && html`<div class="ib-fs">${files.map((f) => html`<span key=${f.id} class=${isPic(f) ? 'is-pic' : ''}>${isPic(f) ? html`<${Img} id=${f.id} alt=${f.name} />` : html`<${Icon} n=${isSound(f) ? 'audio-lines' : 'file'} /><small>${f.name}</small>`}<${IconBtn} n="x" size="s" label=${`拿掉「${f.name}」`} onClick=${() => setFiles((l) => l.filter((x) => x.id !== f.id))} /></span>`)}</div>`}
    <div class="ib-in-b"><${IconBtn} n="image" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} /><${IconBtn} n="paperclip" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} />${canListen() && html`<${IconBtn} n="mic" label=${mic ? '停止聽寫' : '用說的'} on=${!!mic} onClick=${talk} />`}<span class="sp" />${lines.length > 1 && !files.length && html`<span class="ib-many"><${Check} size="s" on=${many} onChange=${setMany} label="每一行放成一則" /><span onClick=${() => setMany(!many)}>分成 ${lines.length} 則</span></span>`}${(v.trim() || files.length > 0) && html`<${Btn} size="s" kind="primary" onClick=${put}>放進來</${Btn}>`}</div></div>`;
}

// ── 一張小紙條 ──
function menuOf(o, tab, open) {
  const text = wordsOf(o) || o.url || '', n = linesOf(wordsOf(o)).length, move = (label, run, undo = true) => () => { run(); toast(label, { undo }); };
  return [open && tab !== 'done' && { label: '打開來整理', icon: 'square-pen', run: open }, tab !== 'new' && { label: '放回還沒整理', icon: 'inbox', run: move('放回還沒整理了', () => back(o.id)) }, tab === 'new' && { label: '晚點再看', icon: 'clock', sub: laterItems().map((x) => ({ label: x.label, icon: x.icon, hint: x.hint, run: move(`${x.label}再拿出來`, () => snooze([o.id], x.at)) })) }, tab !== 'kept' && tab !== 'done' && { label: '留著', icon: 'bookmark', run: move('留著了', () => keep(o.id)) }, n > 1 && tab !== 'done' && { label: `拆成 ${n} 則`, icon: 'split', run: () => { const k = split(o.id); toast(`拆成 ${k} 則`, { undo: true }); } }, text && { label: '複製文字', icon: 'copy', run: () => copyText(text) }, '-', { label: '丟掉', icon: 'trash', danger: true, run: move('丟掉了', () => toss(o.id)) }];
}
const Pics = ({ files }) => { const p = files.filter(isPic); return p.length ? html`<div class="ib-pics" data-n=${Math.min(p.length, 4)}>${p.slice(0, 4).map((f, i) => html`<span key=${f.id}><${Img} id=${f.id} alt=${f.name || '圖片'} />${i === 3 && p.length > 4 && html`<b>+${p.length - 3}</b>`}</span>`)}</div>` : null; };
function Slip({ o, tab, on, open, sel, choose }) {
  const r = useRef(), g = tab === 'new' ? guess(o) : null, link0 = linkOf(o), text = wordsOf(o), bare = link0 && text === link0, picked = sel?.has(o.id), pane = usePane(), other = (o.files || []).filter((f) => !isPic(f));
  const go = async () => { if (g.to === 'event' && !g.args.date) return open(); try { say((await run()).message); } catch (e) { toast(e.message, { tone: 'bad' }); } }, run = () => send(o, g.to === 'event' && !g.args.start ? { ...g, args: { ...g.args, allDay: true } } : g);
  const press = usePress((p) => menu(p, menuOf(o, tab, open)), (e) => (sel || e.metaKey || e.ctrlKey || e.shiftKey ? choose(o.id, e.shiftKey) : tab === 'done' ? null : open()));
  const [name, icon, tone] = g ? faceOf(g) : [], when = g && whenOf(g), out = tab === 'done' ? (o.doneTo || []).map((i) => store.get(i)).filter((x) => x && !x.deletedAt) : [];
  const body = html`<article ref=${r} class=${cx('ib-s', on && 'is-on', picked && 'is-sel', tab === 'done' && 'is-done')} tabindex="0" data-iid=${o.id} aria-label=${headOf(o)} ...${press} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget && tab !== 'done') { e.preventDefault(); open(); } }}>${sel && html`<${Check} on=${picked} onChange=${() => choose(o.id)} label=${`選「${headOf(o)}」`} />`}<div class="ib-s-b">
    <${Pics} files=${o.files || []} />${!bare && text && html`<p>${text}</p>`}${bare && html`<p class="ib-host"><${Icon} n="link-2" /><b>${hostOf(link0)}</b><small>${pathOf(link0)}</small></p>`}${other.map((f) => html`<p class="ib-host" key=${f.id}><${Icon} n=${isSound(f) ? 'audio-lines' : 'file'} /><b>${f.name || '檔案'}</b></p>`)}
    </div><time>${tab === 'later' && o.remindAt ? `${fmtRelDay(dateOf(o.remindAt))} ${timeOf(o.remindAt)}` : tab === 'done' ? fmtAgo(o.sortedAt || o.updatedAt) : fmtAgo(o.createdAt)}${o.from && FROM[o.from] ? '・' + FROM[o.from] : ''}</time><div class="ib-s-a">${g && !sel && html`<button type="button" class=${cx('ib-go', 't-' + tone, g.sure && 'is-sure')} onClick=${(e) => { e.stopPropagation(); go(); }} aria-label=${`放進${name}${when ? `，${when}` : ''}`}><${Icon} n=${icon} />${name}${when && html`<small>${when}</small>`}</button>`}${out.map((x) => html`<button type="button" class="ib-out" key=${x.id} onClick=${(e) => { e.stopPropagation(); routeOf(x) && pane.go(routeOf(x)); }}><${Icon} n=${iconOf(x)} /><span>${titleOf(x)}</span></button>`)}${tab === 'done' && !out.length && html`<span class="ib-gone">已經不在了</span>`}${tab === 'later' || tab === 'kept' || tab === 'done' ? html`<${Btn} size="s" kind="plain" onClick=${(e) => { e.stopPropagation(); back(o.id); toast('放回還沒整理了', { undo: true }); }}>放回去</${Btn}>` : ''}</div></article>`;
  return tab === 'new' && !sel ? html`<${Swipe} right=${g && { icon, label: name, tone, run: go }} left=${[{ icon: 'clock', label: '明早', tone: 'sea', run: () => { const x = laterItems().find((i) => i.label === '明天早上'); snooze([o.id], x.at); toast('明天早上再拿出來', { undo: true }); } }, { icon: 'trash', label: '丟掉', tone: 'strawberry', run: () => { toss(o.id); toast('丟掉了', { undo: true, icon: 'trash' }); } }]}>${body}</${Swipe}>` : body;
}

function Bulk({ sel, end }) {
  const ids = [...sel], n = ids.length, small = usePane().size === 'narrow', act = (fn, text) => { fn(); end(); toast(text, { undo: true }); };
  const join = async () => { const t = await prompt({ title: `把 ${n} 則合成一篇筆記`, placeholder: '筆記的標題', ok: '合成一篇', value: '' }); if (t == null) return; const r = await merge(ids, t.trim() || `收件箱的 ${n} 則`); end(); say(r.message, r); };
  return html`<div class="ib-bulk"><b>${n ? `選了 ${n} 則` : '點要選的紙條'}</b><span class="sp" /><${Btn} size="s" icon="combine" disabled=${n < 2} onClick=${join}>合成一篇</${Btn}><${IconBtn} n="list-checks" label="照建議整理" disabled=${!n} onClick=${() => openBatch(ids).then((ok) => ok && end())} /><${IconBtn} n="bookmark" label="留著" disabled=${!n} onClick=${() => act(() => keep(ids), `留著 ${n} 則`)} /><${IconBtn} n="trash" label="丟掉" disabled=${!n} onClick=${() => act(() => toss(ids), `丟掉 ${n} 則`)} />${small ? html`<${IconBtn} n="x" label="結束選取" onClick=${end} />` : html`<${Btn} size="s" kind="plain" onClick=${end}>結束選取</${Btn}>`}</div>`;
}

function Detail({ id, close, next, back: goBack }) {
  const o = store.get(id), pane = usePane(); useEffect(() => { if (!o || o.deletedAt) close(); }, [!o || !!o.deletedAt]); if (!o || o.deletedAt) return null;
  const gone = (text, r) => { say(text, r); next(id); };
  return html`<${Page} class="ib-page" title=${html`<span class="ib-h">${o.state === 'done' ? '整理過的' : '整理這一則'}</span>`} back=${pane.size === 'narrow' && goBack} actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, menuOf(o, o.state))} />${pane.size !== 'narrow' && html`<${IconBtn} n="x" label="關閉" onClick=${close} />`}`} end=${pane.size === 'narrow'}><div class="ib-one"><${Content} o=${o} />${o.state === 'done' ? html`<div class="ib-outs">${(o.doneTo || []).map((i) => store.get(i)).filter((x) => x && !x.deletedAt).map((x) => html`<button type="button" class="ib-out" key=${x.id} onClick=${() => pane.go(routeOf(x))}><${Icon} n=${iconOf(x)} /><span>${titleOf(x)}</span></button>`)}<${Btn} icon="inbox" onClick=${() => back(o.id)}>放回還沒整理</${Btn}></div>` : html`<${Decide} key=${id} o=${o} gone=${gone} />`}</div></${Page}>`;
}

function useKeys(root, rest) {
  const l = useLatest(rest);
  useEffect(() => { const h = (e) => { if (e.isComposing || e.defaultPrevented || inField(e.target) || hasLayer() || e.metaKey || e.ctrlKey || e.altKey || !root.current?.offsetParent) return; const x = l.current, els = [...root.current.querySelectorAll('[data-iid]')], cur = document.activeElement?.closest?.('[data-iid]'), i = els.indexOf(cur), id = cur?.dataset.iid, ok = () => e.preventDefault(), step = (n) => { ok(); const el = els[i < 0 ? 0 : Math.max(0, Math.min(els.length - 1, i + n))]; el?.focus(); el?.scrollIntoView({ block: 'nearest' }); }; const k = e.key;
    if (k === 'ArrowDown' || k === 'j') step(1); else if (k === 'ArrowUp' || k === 'k') step(-1); else if (k === 'n' || k === '/') { ok(); x.field.current?.focus(); } else if (k === 's' && x.list.length) { ok(); x.start(); } else if (k === 'Escape' && x.sel) { ok(); x.setSel(null); } else if (!id) return; else if (k === 'x') { ok(); x.choose(id, e.shiftKey); } else if (k === 'Delete' || k === 'Backspace') { ok(); const ids = x.sel?.size ? [...x.sel] : [id]; els[i + 1]?.focus(); toss(ids); x.setSel(null); toast(ids.length > 1 ? `丟掉 ${ids.length} 則` : '丟掉了', { undo: true, icon: 'trash' }); } };
  document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
}

const EMPTY = { new: ['都整理好了', '想到什麼就丟進來，晚一點再決定放哪裡。'], later: ['沒有要晚點看的', '現在不想處理的，選一個時間再拿出來。'], kept: ['沒有留著的', '不用做什麼、但想留著的，放在這裡。'], done: ['還沒整理過', '整理過的會留在這裡，看得到去了哪裡。'] };
function List({ tab, id, side, open, tabs, start }) {
  const list = TABS[tab][1].value, pane = usePane(), root = useRef(), field = useRef(), box = useRef(), last = useRef(), [sel, setSel] = useState(null), [n, mark] = useMore(list.length, 60), shown = list.slice(0, n), ids = shown.map((o) => o.id);
  useEffect(() => { setSel(null); }, [tab]);
  const choose = (x, range) => setSel((s) => { const m = new Set(s || []), a = ids.indexOf(last.current), b = ids.indexOf(x); if (range && a >= 0 && b >= 0) for (const k of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) m.add(k); else if (m.has(x)) m.delete(x); else m.add(x); last.current = x; return m.size ? m : null; });
  useKeys(root, { list, field, sel, setSel, choose, start });
  useFileDrop(box, async (d) => { if (d.files.length) { const f = await toFiles(d.files); drop({ files: f, text: d.text || '' }); } else if (d.url || d.text) drop({ text: d.url || d.text }); toast('放進來了', { undo: true, icon: 'inbox' }); });
  const old = tab === 'done' ? list.filter((o) => (o.sortedAt || '') < addDays(today(), -30)).map((o) => o.id) : [], more = () => [list.length > 0 && tab !== 'done' && { label: '選取好幾則', icon: 'square-check', run: () => setSel(new Set()) }, old.length > 0 && { label: `清掉三十天前的 ${old.length} 則`, icon: 'broom', run: async () => { if (await confirm({ title: `清掉 ${old.length} 則？`, text: '只清掉收件箱裡的紀錄，整理出去的待辦、日程和筆記都不會動。', ok: '清掉' })) { toss(old); toast(`清掉 ${old.length} 則`, { undo: true }); } } }].filter(Boolean);
  const m = more(), [et, ep] = EMPTY[tab];
  return html`<${Page} class="ib" title="收件箱" end=${!side || pane.size === 'narrow'} more=${m.length ? m : undefined} foot=${sel && html`<${Bulk} sel=${sel} end=${() => setSel(null)} />`}><div class="ib-l" ref=${box}><${Drop} field=${field} /><div class="ib-bar">${tabs}${tab === 'new' && list.length > 1 && !sel && html`<div><${Btn} size="s" icon="list-checks" onClick=${() => openBatch()}>照建議整理</${Btn}><${Btn} size="s" icon="layers" onClick=${start}>一則一則整理</${Btn}></div>`}</div>
    <div class="ib-ss" ref=${root}>${list.length ? shown.map((o) => html`<${Slip} key=${o.id} o=${o} tab=${tab} on=${o.id === id} open=${() => open(o.id)} sel=${sel} choose=${choose} />`) : html`<${Empty} art=${tab === 'new' && html`<${Face} mood="happy" size=${64} />`} icon=${{ later: 'clock', kept: 'bookmark', done: 'check-check' }[tab]} small title=${et} text=${ep} />`}${mark}</div></div></${Page}>`;
}

export default function Inbox({ path, query }) {
  const pane = usePane(), head = path[0], tab0 = TABS[query.view] ? query.view : 'new', id = head && head !== 'sort' && store.get(head)?.kind === 'inbox' ? head : null, o = id && store.peek(id), hold = useRef({});
  // 整理完那一刻它就換到別疊了；還開著的時候留在原本這一疊，才接得到下一則
  if (hold.current.id !== id) hold.current = { id, tab: TABS[o?.state] ? o.state : 'new' }; const tab = id && !query.view ? hold.current.tab : tab0;
  const to = (t, i) => link('inbox', i ? [i] : [], t === 'new' ? {} : { view: t }), open = (i) => pane.go(to(tab, i), { replace: !!id && pane.size !== 'narrow' }), shut = () => pane.go(to(tab), { replace: true });
  // 處理完一則就接著下一則；手機上回到清單
  const order = useRef([]); const list = TABS[tab][1].value.map((x) => x.id); if (!id || list.includes(id)) order.current = list; const next = (from) => { if (pane.size === 'narrow') return pane.back(); const l = order.current, i = l.indexOf(from), n = l.slice(i + 1).concat(l.slice(0, Math.max(0, i)).reverse()).find((x) => x !== from && TABS[tab][1].peek().some((k) => k.id === x)); n ? pane.go(to(tab, n), { replace: true }) : shut(); };
  usePlace({ title: o ? `收件箱「${titleOf(o)}」` : '收件箱', ids: o ? [id] : [] });
  if (head === 'sort') return html`<${Focus} close=${() => (history.length > 1 ? pane.back() : pane.go('#/inbox', { replace: true }))} />`;
  const tabs = html`<${Seg} class="ib-tabs" block value=${tab} label="哪一疊" options=${Object.entries(TABS).map(([v, [label, s]]) => ({ v, label: v !== 'done' && s.value.length ? `${label} ${s.value.length}` : label }))} onChange=${(v) => pane.go(to(v), { replace: true })} />`;
  return html`<${Cols} id="inbox" detail=${id && html`<${Detail} key=${id} id=${id} close=${shut} next=${next} back=${() => (history.length > 1 ? pane.back() : shut())} />`}>${(side) => html`<${List} tab=${tab} id=${id} side=${side || (!!id && pane.size !== 'narrow')} open=${open} tabs=${tabs} start=${() => pane.go('#/inbox/sort')} />`}</${Cols}>`;
}

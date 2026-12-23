// 會動的區塊：連到物件、同步區塊、資料視圖、按鈕、投票、表單、計時器、請芝芝。
import { html, useState, useEffect, useMemo, signal, createContext, useContext } from '../../core/lib.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn, Btn, Skeleton } from '../../core/ui/base.mjs';
import { Check } from '../../core/ui/form.mjs';
import { menu, popover, toast, prompt } from '../../core/ui/overlay.mjs';
import { pickObject } from '../../core/ui/pickers.mjs';
import { ObjRow, openObject, whenText } from '../../core/ui/object.mjs';
import { SchemaForm, pickTool } from '../../core/ui/toolform.mjs';
import { store } from '../../core/store.mjs';
import { tools, runTool, titleOf, iconOf, kindInfo } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { walk, childEnd, inlineText, blocksToText } from '../../fmt/blocks.mjs';
import { mdToBlocks } from '../../fmt/md.mjs';
import { justAdded } from '../ctx.mjs';
import { clock } from './play.mjs';
import { BlockView } from '../view.mjs';
import { typeOf } from '../types.mjs';

const Miss = ({ icon, text, ed, id }) => html`<div class="ed-pick is-lost"><${Icon} n=${icon} /><p>${text}</p>${ed && html`<span><${Btn} size="s" kind="plain" onClick=${() => ed.remove([id])}>拿掉</${Btn}></span>`}</div>`;
const useAsk = (id, ask) => useEffect(() => { if (justAdded(id)) ask(); }, []);
const el = (ed, id) => ed.wrap?.querySelector(`[data-id="${id}"]`);

// ── 連到物件 ──
function Ref({ b, ed, up }) {
  const o = b.to ? store.get(b.to) : null, pane = usePane(), ask = async () => { const x = await pickObject(el(ed, b.id), { title: '連到哪一個' }); if (x) up({ to: x.id }); };
  useAsk(b.id, () => ed && !b.to && requestAnimationFrame(ask));
  if (!b.to) return ed ? html`<div class="ed-pick"><${Icon} n="link-2" /><p>放一個日程、待辦、筆記，或任何東西</p><span><${Btn} size="s" onClick=${ask}>選一個</${Btn}></span></div>` : null;
  if (!o || o.deletedAt) return html`<${Miss} icon="unlink" text=${o ? `「${titleOf(o)}」在垃圾桶裡` : '連到的東西已經不在了'} ed=${ed} id=${b.id} />`;
  if (b.view === 'row') return html`<div class="ed-ref is-row"><${ObjRow} id=${o.id} /></div>`;
  const text = o.kind === 'note' ? o.excerpt : o.note || o.desc || o.summary || '', w = whenText(o), task = o.kind === 'task';
  return html`<div class="ed-ref"><div class="ed-ref-h">${task ? html`<${Check} on=${o.status === 'done'} onChange=${(v) => setTaskDone(o.id, v)} label="完成" />` : html`<${Icon} n=${iconOf(o)} />`}<button type="button" onClick=${() => openObject(o)}><b class=${task && o.status === 'done' ? 'is-done' : ''}>${titleOf(o)}</b><small>${[kindInfo(o.kind).name, w].filter(Boolean).join('・')}</small></button><${IconBtn} n="square-split-horizontal" label="在旁邊打開" size="s" onClick=${() => openObject(o, 'split')} />${ed && html`<${IconBtn} n="ellipsis" label="更多" size="s" onClick=${(e) => menu(e, [{ label: b.view === 'full' ? '只顯示摘要' : '顯示全部內容', icon: 'maximize-2', run: () => up({ view: b.view === 'full' ? 'card' : 'full' }) }, { label: '縮成一列', icon: 'minus', run: () => up({ view: 'row' }) }, { label: '換一個', icon: 'repeat', run: ask }])} />`}</div>
    ${b.view === 'full' && o.blocks ? html`<div class="ed-ref-b"><${BlockView} blocks=${o.blocks} compact max=${30} /></div>` : text && html`<p onClick=${() => pane.go(kindInfo(o.kind).route(o))}>${String(text).slice(0, 180)}</p>`}</div>`;
}

// ── 同步區塊：顯示另一篇筆記的某一段，改了兩邊都變 ──
const Depth = createContext(0);
export function findSpan(blocks, id) { let hit = null; walk(blocks, (x, { index, list }) => { if (x.id === id) { hit = { list, i: index, end: childEnd(list, index) }; return 'stop'; } }); return hit; }
function Synced({ b, ed, up }) {
  const deep = useContext(Depth), o = b.to ? store.get(b.to) : null, here = ed?.top.props.noteId === b.to, [Editor, set] = useState(null);
  const ask = async () => { const x = await pickObject(el(ed, b.id), { kinds: ['note'], title: '同步哪一篇' }); if (!x) return; const list = (x.blocks || []).filter((y) => !y.indent && (y.content || y.type !== 'paragraph')).slice(0, 60); const whole = { label: '整篇', icon: 'file-text', run: () => up({ to: x.id, blockId: null }) }; menu(el(ed, b.id), [whole, '-', ...list.map((y) => ({ label: (y.content && inlineText(y.content).slice(0, 34)) || typeOf(y).name, icon: 'corner-down-right', run: () => up({ to: x.id, blockId: y.id }) }))], { title: '同步哪一段' }); };
  useAsk(b.id, () => ed && !b.to && requestAnimationFrame(ask));
  useEffect(() => { if (ed && !here) set(() => ed.Nested); }, [here]);
  if (!b.to) return ed ? html`<div class="ed-pick"><${Icon} n="refresh-cw" /><p>顯示另一篇筆記裡的一段，改了兩邊都會變</p><span><${Btn} size="s" onClick=${ask}>選一段</${Btn}></span></div>` : null;
  const all = o?.blocks || [], span = b.blockId ? findSpan(all, b.blockId) : { list: all, i: 0, end: all.length };
  if (!o || o.deletedAt || !span) return html`<${Miss} icon="unlink" text=${!o || o.deletedAt ? '原本的筆記不在了' : '原本的那一段被刪掉了'} ed=${ed} id=${b.id} />`;
  if (deep > 1 || o.secret) return html`<${Miss} icon=${o.secret ? 'lock' : 'refresh-cw'} text=${o.secret ? '這一篇設了密碼' : '這一段又同步到自己，就不再往下顯示了'} ed=${ed} id=${b.id} />`;
  const part = span.list.slice(span.i, span.end), top = span.list === all, base = Math.min(...part.map((x) => x.indent || 0), 6), show = base ? part.map((x) => ({ ...x, indent: x.indent - base })) : part;
  const save = (next, m) => store.update(o.id, (d) => { const s = b.blockId ? findSpan(d.blocks, b.blockId) : { i: 0, end: d.blocks.length }; if (!s) return; const back = next.map((x) => (base ? { ...x, indent: x.indent + base } : x)); if (b.blockId && back[0]) back[0] = { ...back[0], id: b.blockId }; d.blocks = [...d.blocks.slice(0, s.i), ...back, ...d.blocks.slice(s.end)]; }, { label: '編輯同步區塊', merge: m.merge && 'sync' + b.id });
  return html`<div class="ed-sync"><${Depth.Provider} value=${deep + 1}>${Editor && top && !o.locked ? html`<${Editor} blocks=${show} onChange=${save} handle=${false} compact label=${'同步自 ' + titleOf(o)} />` : html`<${BlockView} blocks=${show} />`}</${Depth.Provider}><button type="button" class="ed-sync-n" onClick=${() => go(kindInfo(o.kind).route(o) + (b.blockId ? '?b=' + b.blockId : ''))}><${Icon} n="refresh-cw" />${here ? '同一篇裡的另一段' : titleOf(o)}</button></div>`;
}

// ── 資料視圖 ──
const views = signal(null);
const KINDS = [['task', '待辦', 'list-checks'], ['event', '日程', 'calendar'], ['note', '筆記', 'file-text'], ['project', '專案', 'folder-kanban'], ['habit', '習慣', 'sprout'], ['person', '人物', 'user'], ['media', '書影音', 'clapperboard'], ['expense', '收支', 'wallet']];
function DataViewBlock({ b, ed, up }) {
  useEffect(() => { if (!views.peek()) import('../../views/index.mjs').then((m) => { views.value = m; }, (e) => { console.error(e); views.value = { bad: true }; }); }, []);
  const m = views.value, src = b.source || {}, view = typeof b.view === 'object' ? b.view : null, coll = src.collectionId ? store.get(src.collectionId) : null;
  const ask = (e) => menu(e, [...KINDS.map(([kind, label, icon]) => ({ label, icon, run: () => up({ source: { kind }, view: undefined }) })), ...(store.all('collection').length ? ['-', ...store.all('collection').slice(0, 20).map((c) => ({ label: titleOf(c), icon: iconOf(c), run: () => up({ source: { collectionId: c.id }, view: undefined }) }))] : [])], { title: '要看哪些資料' });
  const S = useMemo(() => (m && !m.bad && (src.kind || coll) ? (coll ? m.collectionSource(coll.id) : m.kindSource(src.kind, src)) : null), [m, src.kind, src.collectionId, coll?.id]);
  if (!src.kind && !src.collectionId) return ed ? html`<div class="ed-pick"><${Icon} n="database" /><p>把待辦、日程、資料庫放進這一篇</p><span><${Btn} size="s" onClick=${ask}>選資料</${Btn}></span></div>` : null;
  if (src.collectionId && (!coll || coll.deletedAt)) return html`<${Miss} icon="database" text="這個資料庫不在了" ed=${ed} id=${b.id} />`;
  if (!m) return html`<${Skeleton} h=${160} />`; if (m.bad || !S) return html`<${Miss} icon="database" text="資料視圖沒有載入成功，重新整理再試一次" ed=${ed} id=${b.id} />`;
  const v = view || m.defaultView(S, typeof b.view === 'string' ? b.view : undefined), hold = (f) => (e) => { e.stopPropagation(); f?.(e); };
  return html`<div class="ed-dv" onKeyDown=${hold()} onPaste=${hold()} onCopy=${hold()}><${m.DataView} source=${S} view=${v} onView=${ed && ((p) => up({ view: { ...v, ...p } }, { merge: 'dv' }))} toolbar=${ed ? 'compact' : false} title=${coll ? titleOf(coll) : KINDS.find((k) => k[0] === src.kind)?.[1]} /></div>`;
}

// ── 按鈕：按一下就做一件事 ──
function Button({ b, ed, up }) {
  const t = b.action && tools.get(b.action.tool), [busy, set] = useState(false), pane = usePane();
  const run = async () => { if (!t) { setup(); return; } set(true); try { const r = await runTool(b.action.tool, b.action.args || {}, { source: 'user' }); toast(r.message || '完成了', { icon: 'check', undo: !!r.undoId, action: r.open ? { label: '打開', run: () => pane.go(r.open) } : undefined }); } catch (e) { toast(e.message, { tone: 'warn' }); } set(false); };
  const setup = () => popover(el(ed, b.id), ({ close }) => html`<${Setup} b=${b} onSave=${(p) => { up(p, { label: '設定按鈕' }); close(); }} />`, { width: 340 });
  useAsk(b.id, () => ed && requestAnimationFrame(setup));
  if (!ed && !t) return null;
  return html`<div class="ed-btn"><${Btn} icon=${b.icon || t?.icon || 'mouse-pointer-click'} busy=${busy} onClick=${run}>${b.label || t?.title || '設定這個按鈕'}</${Btn}>${ed && html`<${IconBtn} n="settings-2" label="設定按鈕" size="s" onClick=${setup} />`}</div>`;
}
function Setup({ b, onSave }) {
  const [label, setLabel] = useState(b.label), [name, setName] = useState(b.action?.tool), [args, setArgs] = useState(b.action?.args || {}), t = name && tools.get(name);
  return html`<div class="ed-set"><h6>按下去要做什麼</h6><button type="button" class="cz-sel" onClick=${async (e) => { const x = await pickTool(e.currentTarget, { value: name }); if (x) { setName(x.name); setArgs({}); if (!label) setLabel(x.title); } }}><${Icon} n=${t?.icon || 'zap'} /><span>${t ? t.title : '選一個動作'}</span><${Icon} n="chevron-down" /></button>
    <span class="cz-in"><input value=${label} onInput=${(e) => setLabel(e.target.value)} placeholder="按鈕上的字" aria-label="按鈕上的字" /></span>${t && html`<${SchemaForm} schema=${t.params} value=${args} onChange=${setArgs} />`}
    <${Btn} kind="primary" block disabled=${!t} onClick=${() => onSave({ label: label.trim(), action: { tool: name, args } })}>完成</${Btn}></div>`;
}

// ── 投票 ──
function Poll({ b, ed, up }) {
  const empty = !b.options.length, [edit, set] = useState(empty), total = b.options.reduce((n, o) => n + o.votes, 0), top = Math.max(...b.options.map((o) => o.votes), 0), opts = empty ? [{ text: '', votes: 0 }, { text: '', votes: 0 }] : b.options;
  const text = (i, v) => up({ options: opts.map((o, k) => (k === i ? { ...o, text: v } : o)) }, { merge: 'poll' });
  if (ed && edit) return html`<div class="ed-poll is-edit"><span class="cz-in"><input value=${b.question} placeholder="想問什麼" aria-label="問題" onInput=${(e) => up({ question: e.target.value }, { merge: 'poll' })} /></span>${opts.map((o, i) => html`<div key=${i}><span class="cz-in"><input value=${o.text} placeholder=${`選項 ${i + 1}`} aria-label=${`選項 ${i + 1}`} onInput=${(e) => text(i, e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); up({ options: [...opts.slice(0, i + 1), { text: '', votes: 0 }, ...opts.slice(i + 1)] }); requestAnimationFrame(() => el(ed, b.id)?.querySelectorAll('input')[i + 2]?.focus()); } }} /></span>${opts.length > 2 && html`<${IconBtn} n="x" label="拿掉這個選項" size="s" onClick=${() => up({ options: opts.filter((_, k) => k !== i) })} />`}</div>`)}<footer><${Btn} size="s" kind="plain" icon="plus" onClick=${() => up({ options: [...opts, { text: '', votes: 0 }] })}>加選項</${Btn}><${Btn} size="s" onClick=${() => { up({ options: opts.filter((o) => o.text.trim()) }); set(false); }}>好了</${Btn}></footer></div>`;
  return html`<div class="ed-poll"><header><b>${b.question || '投票'}</b><small>${total ? total + ' 票' : '還沒有人投'}</small>${ed && html`<${IconBtn} n="ellipsis" label="投票的更多動作" size="s" onClick=${(e) => menu(e, [{ label: '改題目和選項', icon: 'pencil', run: () => set(true) }, { label: '重新開始', icon: 'rotate-ccw', disabled: !total, run: () => up({ options: b.options.map((o) => ({ ...o, votes: 0 })) }, { label: '投票歸零' }) }])} />`}</header>
    ${b.options.map((o, i) => { const p = total ? Math.round((o.votes / total) * 100) : 0; return html`<button type="button" key=${i} class=${cx(o.votes && o.votes === top && 'is-top')} disabled=${!ed} style=${{ '--p': p + '%' }} onClick=${() => { up({ options: b.options.map((x, k) => (k === i ? { ...x, votes: x.votes + 1 } : x)) }, { label: `投給「${o.text}」` }); toast(`投給「${o.text}」`, { undo: true, icon: 'check' }); }}><span>${o.text}</span><small>${o.votes ? `${o.votes} 票・${p}%` : ''}</small></button>`; })}</div>`;
}

function Form({ b, ed, up }) {
  const o = b.formId ? store.get(b.formId) : null, list = store.all('form'), pane = usePane();
  if (!o || o.deletedAt) return ed ? html`<div class="ed-pick"><${Icon} n="clipboard-list" /><p>${b.formId ? '原本的表單不在了' : '放一張表單，讓人直接在這裡填'}</p><span>${list.length ? html`<${Btn} size="s" onClick=${(e) => menu(e, list.map((x) => ({ label: titleOf(x), icon: iconOf(x), run: () => up({ formId: x.id }) })), { title: '選一張表單' })}>選表單</${Btn}>` : html`<${Btn} size="s" onClick=${() => pane.go('#/forms')}>去做一張</${Btn}>`}</span></div>` : null;
  return html`<div class="ed-ref"><div class="ed-ref-h"><${Icon} n=${iconOf(o)} /><button type="button" onClick=${() => pane.go('#/forms/' + o.id + '/fill')}><b>${titleOf(o)}</b><small>${(o.fields || []).length} 題</small></button><${Btn} size="s" onClick=${() => pane.go('#/forms/' + o.id + '/fill')}>填寫</${Btn}></div></div>`;
}

// ── 計時器 ── 正在跑的記在這裡：切到別頁再回來還在
const running = signal(new Map()), setRun = (id, v) => { const m = new Map(running.peek()); if (v) m.set(id, v); else m.delete(id); running.value = m; };
function bell() { try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, 0.28, 0.56].forEach((t, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = [660, 880, 990][i]; g.gain.setValueAtTime(0, a.currentTime + t); g.gain.linearRampToValueAtTime(0.16, a.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + 0.5); o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.55); }); setTimeout(() => a.close(), 1600); } catch { /* 沒有聲音就算了 */ } }
const ring = new Map();
function useTick(on, ms) { const [, set] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [on, ms]); }
function Timer({ b, ed, up }) {
  const r = running.value.get(b.id), on = !!r && !r.left; useTick(on, 250); const left = !r ? b.seconds : r.left ?? Math.max(0, (r.end - Date.now()) / 1000), done = on && left <= 0;
  const arm = (sec) => { clearTimeout(ring.get(b.id)); ring.set(b.id, setTimeout(() => { bell(); toast(`${b.label || '計時器'}時間到了`, { icon: 'timer', ms: 8000 }); setRun(b.id, null); }, sec * 1000)); };
  const start = () => { const s = r?.left ?? b.seconds; if (!s) return; setRun(b.id, { end: Date.now() + s * 1000 }); arm(s); }, pause = () => { clearTimeout(ring.get(b.id)); setRun(b.id, { left }); }, reset = () => { clearTimeout(ring.get(b.id)); setRun(b.id, null); };
  const more = (e) => menu(e, [{ label: '自己設時間', icon: 'timer', run: async () => { const v = await prompt({ title: '倒數多久', value: String(b.seconds / 60), placeholder: '分鐘，或 1:30' }); if (!v) return; const m = /^(\d+):(\d{1,2})$/.exec(v.trim()), s = m ? +m[1] * 60 + +m[2] : Math.round(parseFloat(v) * 60); if (s > 0) { reset(); up({ seconds: s }); } } }, { label: '改名字', icon: 'type', run: async () => { const v = await prompt({ title: '計時器名稱', value: b.label || '' }); if (v != null) up({ label: v.trim() || undefined }); } }]);
  return html`<div class=${cx('ed-tm', on && 'is-on', done && 'is-done')} style=${{ '--p': b.seconds ? 1 - left / b.seconds : 0 }}><button type="button" class="ed-tm-b" aria-label=${on ? '暫停' : '開始'} onClick=${on ? pause : start}><${Icon} n=${on ? 'pause' : 'play'} /></button><span><b class="num" role="timer">${clock(Math.ceil(left))}</b><small>${b.label || '計時器'}</small></span><s />${r && html`<${IconBtn} n="rotate-ccw" label="重來" onClick=${reset} />`}${ed && !on && html`<span class="ed-tm-q">${[60, 300, 900, 1500].map((s) => html`<button type="button" key=${s} class=${b.seconds === s ? 'is-on' : ''} onClick=${() => { reset(); up({ seconds: s }); }}>${s / 60} 分</button>`)}<${IconBtn} n="ellipsis" label="更多" size="s" onClick=${more} /></span>`}</div>`;
}

// ── 請芝芝 ──
const MODE = { summary: ['整理這一篇的重點', 'sparkles'], qa: ['問這一篇', 'sparkles'], translate: ['翻譯這一篇', 'languages'] };
function Ai({ b, ed, up }) {
  const [busy, set] = useState(false), [q, setQ] = useState(b.prompt), m = MODE[b.mode] || MODE.summary, res = useMemo(() => (b.result ? mdToBlocks(b.result).blocks : []), [b.result]);
  const run = async () => { set(true); try { const { askNote } = await import('../ai.mjs'), text = blocksToText(ed.top.blocks.filter((x) => x.id !== b.id), { markers: true }), r = await askNote({ mode: b.mode, prompt: q, text }); up({ prompt: q, result: r.text, by: r.by }, { label: '芝芝的回答' }); } catch (e) { toast(e.message, { tone: 'warn', action: e.code === 'none' ? { label: '去連接', run: () => go('#/ai/keys') } : undefined }); } set(false); };
  if (!ed && !b.result) return null; const need = b.mode !== 'summary';
  return html`<div class="ed-ai"><header><${Icon} n=${m[1]} /><b>${m[0]}</b>${b.result && html`<small>${b.by === 'local' ? '在這台裝置上整理' : ''}</small>`}<s />${ed && b.result && html`<${Btn} size="s" kind="plain" icon="corner-down-left" onClick=${() => { const i = ed.at(b.id), list = ed.blocks.slice(); list.splice(i, 1, ...res); ed.commit(list, null, { label: '放進內容' }); }}>放進內容</${Btn}>`}</header>
    ${ed && need && html`<form class="cz-in" onSubmit=${(e) => { e.preventDefault(); if (!busy) run(); }}><input value=${q} onInput=${(e) => setQ(e.target.value)} placeholder=${b.mode === 'qa' ? '想問什麼' : '翻成哪一種語言，例如日文'} aria-label=${m[0]} /></form>`}
    ${b.result && html`<div class="ed-ai-r"><${BlockView} blocks=${res} compact /></div>`}
    ${ed && html`<footer><${Btn} size="s" class="is-ai" icon=${b.result ? 'refresh-cw' : 'sparkles'} busy=${busy} disabled=${need && !q.trim()} onClick=${run}>${b.result ? '再做一次' : '開始'}</${Btn}></footer>`}</div>`;
}
export default { ref: Ref, synced: Synced, dataview: DataViewBlock, button: Button, poll: Poll, form: Form, timer: Timer, ai: Ai };

// UI-004～010、027 節點編輯器：左邊步驟庫、中間畫布、右邊設定、下面控制台。手機預設看步驟清單，設定從下面拉上來。
import { html, useState, useEffect, useMemo, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane, useBare } from '../../../core/router.mjs';
import { Btn, IconBtn, Empty, Page, Seg, Toggle, EditText, Note, Skeleton, menu, sheet, toast, confirm, prompt, matchKey, showKey, useLatest, loadCSS, cx } from '../../../core/ui.mjs';
import { Stamp } from '../../../mascot/index.mjs';
import { runFlow, estimate, order, boxOf, isContainer, TRIGGER, NODE_W, NODE_H } from '../../../flow/index.mjs';
import { dayAt, turn, askPerms, flowMenu, coinText } from '../parts.mjs';
import { ended, start } from '../live.mjs';
import { useRun } from '../run.mjs';
import { statesOf } from '../node-card.mjs';
import { Up } from '../studio.mjs';
import { Doc, draftOf, dropDraft } from './doc.mjs';
import { Canvas } from './canvas.mjs';
import { Steps } from './steps.mjs';
import { Library, pickNode, useLibDrag, noteUsed } from './library.mjs';
import { NodePanel, FlowPanel, nodeMenu } from './panel.mjs';
import { Console } from './console.mjs';
import { askEdit } from './ask.mjs';

loadCSS(new URL('./editor.css', import.meta.url).href);
export default function EditPage({ route }) {
  const id = route.path[1], pane = usePane(), flow = store.get(id), [ready, set] = useState(null);
  useEffect(() => { let on = true; set(null); if (!store.peek(id)) return; Promise.all([start().catch((e) => console.warn(e)), draftOf(id)]).then(([, d]) => { if (!on) return; const f = store.peek(id), doc = new Doc(f); if (d?.body) { const was = doc.f; try { const x = new Doc({ ...f, ...d.body }); doc.flow.value = x.f; doc.past.value = [{ flow: was, sel: [] }]; } catch (e) { console.warn('留底讀不回來', e); } } set({ doc, draft: d?.body && doc.dirty.peek() ? d : null }); }); return () => { on = false; }; }, [id]);
  if (!flow) return html`<${Page} title=${html`<${Up} to="#/flow/list" /><h1>節點編輯器</h1>`}><${Empty} icon="workflow" title="這條流程不在了" text="可能已經刪掉，垃圾桶裡也許還找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/list')}>看我的工作流</${Btn}>`} /></${Page}>`;
  if (!ready || ready.doc.id !== id) return html`<div class="cz-page"><${Skeleton} lines=${6} /></div>`;
  return html`<${Editor} key=${id} doc=${ready.doc} draft=${ready.draft} route=${route} real=${flow} />`;
}

function Editor({ doc, draft, route, real }) {
  const pane = usePane(), narrow = pane.size === 'narrow', roomy = pane.width >= 1080, flow = doc.flow.value, sel = doc.sel.value, one = sel.length === 1 ? sel[0] : null, api = useRef({}), root = useRef();
  const [view, setView] = useState(() => settings.peek('flow.edit.view', 'steps')), [lib, setLib] = useState(() => settings.peek('flow.edit.lib', true)), [side, setSide] = useState(false), [runId, setRunId] = useState(null), [results, setResults] = useState({}), [stamp, setStamp] = useState(false), [old, setOld] = useState(draft), [field, setField] = useState(null), run = useRun(runId || '-'), states = useMemo(() => (runId && run ? statesOf(run) : null), [run, runId]);
  const canvas = !narrow || view === 'canvas', running = run && runId && !ended(run), showLib = roomy && lib;
  useBare(narrow);
  useEffect(() => () => { doc.flush(); }, []); useEffect(() => { const f = () => doc.flush(); addEventListener('pagehide', f); return () => removeEventListener('pagehide', f); }, []);
  // 網址帶 ?node= 進來：直接打開那一步
  useEffect(() => { const n = route.query.node; if (n && (n === TRIGGER || doc.f.nodes.some((x) => x.id === n))) { doc.sel.value = [n]; setTimeout(() => { api.current.reveal?.(n); if (narrow) openPanel(n); }, 60); } }, [route.query.node]);
  // 執行到哪一步、停在哪一步，畫布跟著移過去
  const at = states && Object.entries(states).find(([, s]) => ['failed', 'approval'].includes(s.status))?.[0]; useEffect(() => { if (at) api.current.reveal?.(at); }, [at]);

  const save = async (note) => { if (!doc.dirty.peek() && !note) { toast('沒有要存的修改'); return true; } try { await doc.save(note || ''); setOld(null); setStamp(true); setTimeout(() => setStamp(false), 1300); return true; } catch (e) { toast(e.message, { tone: 'bad' }); return false; } };
  const go = (n, f) => { if (!n) return; doc.sel.value = [n]; setField(f || null); api.current.reveal?.(n); if (narrow) openPanel(n); };
  const check = () => { const bad = doc.issues.peek().find((x) => x.level === 'error'); if (!bad) return true; toast(`${doc.f.nodes.find((n) => n.id === bad.node)?.name ? `「${doc.f.nodes.find((n) => n.id === bad.node).name}」` : ''}${bad.text}`, { tone: 'warn' }); go(bad.node, bad.field); return false; };
  const play = async (mode) => { if (running || !check()) return; try { if (mode === 'live') { if (!(await askPerms({ ...doc.f, id: doc.id, granted: store.peek(doc.id).granted }, '允許並執行')) || (doc.dirty.peek() && !(await save()))) return; } const r = await runFlow(mode === 'live' ? doc.id : { ...store.peek(doc.id), ...doc.f }, { mode, source: 'manual' }); setRunId(r.id); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const add = async (anchor, { inside, ...o } = {}) => { const t = await pickNode(anchor); if (!t) return; if (!inside) return put(t, o); const last = order(doc.f, inside).at(-1); put(t, last ? { after: last } : { parent: inside }); };
  const put = (t, o) => { let { near, ...x } = o; if (near) { const l = doc.f.nodes.filter((n) => !n.parent).map((n) => [n.id, boxOf(doc.f, n)]).concat([[TRIGGER, boxOf(doc.f, TRIGGER)]]).filter(([, b]) => b.x + b.w <= x.x + 40).map(([k, b]) => [Math.hypot(x.x - b.x - b.w, x.y + NODE_H / 2 - b.y - b.h / 2), k]).sort((a, b) => a[0] - b[0])[0]; x = { ...x, after: l?.[1] || TRIGGER, insert: false }; const inside = doc.f.nodes.find((n) => { const b = boxOf(doc.f, n); return isContainer(n) && x.x + NODE_W / 2 > b.x && x.x + NODE_W / 2 < b.x + b.w && x.y > b.y && x.y < b.y + b.h; }); if (inside) { x.parent = inside.id; x.after = doc.f.nodes.filter((n) => n.parent === inside.id).at(-1)?.id; } } noteUsed(t); const k = doc.add(t, x); setRunId(null); setTimeout(() => api.current.reveal?.(k), 0); if (narrow) setTimeout(() => openPanel(k), 260); };
  // 從步驟庫點一下：接在選到的那一步後面，沒選就接在最後
  const addNext = (t) => { const s = sel.at(-1), ends = doc.f.nodes.filter((n) => !n.parent && !doc.f.nodes.some((x) => x.dependsOn.some((d) => d.split(':')[0] === n.id))); put(t, { after: s || ends.at(-1)?.id || TRIGGER }); };
  const [dragLib, ghost] = useLibDrag((d, x, y) => { const c = root.current.querySelector('.fe-c')?.getBoundingClientRect(); if (!c || x < c.left || x > c.right || y < c.top || y > c.bottom) return; const w = api.current.world(x, y); put(d.type, { x: w.x - NODE_W / 2, y: w.y - NODE_H / 2, near: true }); });
  const results1 = (k, v) => setResults((r) => ({ ...r, [k]: v })), res = useRef(results); res.current = results;
  const openPanel = (k) => { doc.sel.value = [k]; sheet(({ close }) => html`<${SheetPanel} doc=${doc} id=${k} close=${close} res=${res} setResult=${results1} pick=${(a, b) => { close(); setView('canvas'); setTimeout(() => api.current.pick(a, b), 300); }} />`, { bare: true, size: 'l', cls: 'fe-sheet' }); };
  api.current.open = (k) => { if (narrow) openPanel(k); };
  const onMenu = (e, k) => { if (k && k !== TRIGGER) return menu(e, nodeMenu(doc, k, { pick: (a, b) => { setView('canvas'); setTimeout(() => api.current.pick?.(a, b), 50); } }), { title: doc.f.nodes.find((n) => n.id === k)?.name }); if (k) return openTrigger(); menu(e, [{ label: '加步驟', icon: 'plus', run: () => add(e, { ...(api.current.world ? { x: api.current.world(e.x, e.y).x, y: api.current.world(e.x, e.y).y, near: true } : { after: TRIGGER }) }) }, { label: '全選', icon: 'square-dashed', run: () => { doc.sel.value = doc.f.nodes.map((n) => n.id); } }, { label: '排整齊', icon: 'layout-grid', run: () => doc.set((f) => doc.tidy(f)) }, '-', { label: '流程設定', icon: 'sliders-horizontal', run: () => flowSettings() }]); };
  const openTrigger = () => (narrow ? openPanel(TRIGGER) : (doc.sel.value = [TRIGGER]));
  const flowSettings = () => (narrow ? sheet(({ close }) => html`<${FlowPanel} doc=${doc} onClose=${() => close()} />`, { bare: true, size: 'l', cls: 'fe-sheet' }) : (doc.sel.value = [], setSide(true)));
  useEffect(() => { if (sel.length) setSide(false); }, [sel]);

  // 搶在全站的快捷鍵前面，不然 ⌘Z 會連「建立這條流程」一起復原
  const keys = useLatest((e) => { if (e.isComposing || e.defaultPrevented || !root.current || document.querySelector('.cz-over > *')) return; const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]'); if (matchKey(e, 'mod+s')) { e.preventDefault(); e.stopPropagation(); return save(); } if (typing || (!root.current.contains(e.target) && e.target !== document.body)) return; const hit = (k, fn) => { if (!matchKey(e, k)) return false; e.preventDefault(); e.stopPropagation(); fn(); return true; };
    void (hit('mod+z', () => doc.undo()) || hit('mod+shift+z', () => doc.redo()) || hit('mod+y', () => doc.redo()) || hit('mod+d', () => doc.copy()) || hit('mod+a', () => { doc.sel.value = doc.f.nodes.map((n) => n.id); }) || hit('mod+enter', () => play('draft')) || ((e.key === 'Delete' || e.key === 'Backspace') && (e.preventDefault(), e.stopPropagation(), doc.edge.peek() ? dropEdge() : doc.remove(), true)) || (e.key === 'Escape' && !api.current.picking && (doc.sel.value = [], doc.edge.value = null, setSide(false), true)) || (e.key === '0' && !e.metaKey && !e.ctrlKey && (api.current.fit?.(), true)) || (e.key === '/' && (e.preventDefault(), e.stopPropagation(), setLib(true), setTimeout(() => root.current.querySelector('.fe-left input')?.focus(), 60)))); });
  const dropEdge = () => { const k = doc.edge.peek(), x = k && root.current && [...doc.f.nodes].flatMap((n) => n.dependsOn.map((d) => ({ id: `${d}>${n.id}`, from: d.split(':')[0], port: d.split(':')[1] || 'out', to: n.id }))).find((y) => y.id === k), why = x ? doc.unlink(x) : doc.unlink({ from: TRIGGER }); if (why) toast(why, { tone: 'warn' }); };
  useEffect(() => { const h = (e) => keys.current(e); addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true); }, []);

  const more = (e) => menu(e.currentTarget, [narrow && { label: '復原', icon: 'undo-2', disabled: !doc.past.peek().length, run: () => doc.undo() }, narrow && { label: '重做', icon: 'redo-2', disabled: !doc.next.peek().length, run: () => doc.redo() }, narrow && { label: '跟芝芝說要怎麼改', icon: 'sparkles', run: () => askEdit(doc) }, narrow && '-', { label: '真的執行一次', icon: 'play', run: () => play('live') }, { label: '流程設定', icon: 'sliders-horizontal', run: () => flowSettings() }, { label: '留下一個版本', icon: 'git-branch', run: async () => { const t = await prompt({ title: '留下現在的版本', placeholder: '這版改了什麼（可以不填）', ok: '留下版本' }); if (typeof t === 'string') save(t.trim() || '手動留下的版本'); } }, doc.dirty.peek() && { label: '丟掉沒存的修改', icon: 'rotate-ccw', run: discard }, '-', ...flowMenu(store.peek(doc.id), pane).filter((x) => x === '-' || !/編輯|執行|試跑|改名/.test(x.label || ''))].filter((x, i, l) => x && !(x === '-' && l[i - 1] === '-')));
  const discard = async () => { if (!(await confirm({ title: '丟掉沒存的修改？', text: '回到上次儲存的樣子。', ok: '丟掉修改', danger: true }))) return; const f = new Doc(store.peek(doc.id)); doc.set(f.f, { sel: [] }); setOld(null); await dropDraft(doc.id); };
  const flip = async (on) => { if (on && (!check() || (doc.dirty.peek() && !(await save())))) return; turn(store.peek(doc.id), on, pane); };
  const dirty = doc.dirty.value, pct = running ? `${Object.values(states || {}).filter((s) => ['done', 'skipped'].includes(s.status)).length}／${flow.nodes.filter((n) => !n.off).length} 步` : '', panel = !narrow && (one ? html`<${NodePanel} doc=${doc} id=${one} focusField=${field} results=${results} setResult=${results1} onPick=${(a, b) => api.current.pick?.(a, b)} onClose=${() => { doc.sel.value = []; }} />` : side ? html`<${FlowPanel} doc=${doc} onClose=${() => setSide(false)} />` : sel.length > 1 ? html`<${Many} doc=${doc} />` : null);
  return html`<div ref=${root} data-own-undo class=${cx('fe', narrow && 'is-narrow', showLib && 'has-lib', panel && 'has-panel')}>
    <header class="fe-top"><${IconBtn} n="arrow-left" label="回我的工作流" onClick=${() => pane.go('#/flow/list')} /><div class="fe-tt"><${EditText} tag="h1" value=${flow.title} onSave=${(v) => doc.set((f) => ({ ...f, title: v || '未命名的自動化' }))} /><small>${dirty ? '有還沒儲存的修改' : real.enabled ? '啟用中' : '沒有啟用'}</small></div>
      ${!narrow && html`<${IconBtn} n="undo-2" label=${`復原（${showKey('mod+z')}）`} disabled=${!doc.past.value.length} onClick=${() => doc.undo()} /><${IconBtn} n="redo-2" label="重做" disabled=${!doc.next.value.length} onClick=${() => doc.redo()} />${roomy && html`<${IconBtn} n="panel-left" label=${lib ? '收起步驟庫' : '打開步驟庫'} on=${lib} onClick=${() => { setLib(!lib); settings.set('flow.edit.lib', !lib); }} />`}<i class="fe-sep" /><${Btn} size="s" kind="plain" class="fe-ai" icon="sparkles" onClick=${() => askEdit(doc)}>用說的改</${Btn}><${Btn} size="s" icon="play" disabled=${running || !flow.nodes.length} onClick=${() => play('draft')}>試跑</${Btn}><${Btn} size="s" kind=${dirty ? 'primary' : undefined} disabled=${!dirty} onClick=${() => save()}>儲存</${Btn}><label class="fe-on"><${Toggle} on=${real.enabled} label="啟用這條自動化" onChange=${flip} /></label>`}<${IconBtn} n="ellipsis" label="更多" onClick=${more} /></header>
    ${old && html`<${Note} class="fe-old" icon="history" action=${html`<${Btn} size="s" onClick=${discard}>丟掉</${Btn}><${Btn} size="s" onClick=${() => setOld(null)}>接著改</${Btn}>`}>${dayAt(new Date(old.at).toISOString())} 有沒存完的修改，已經放回來了。</${Note}>`}
    ${narrow && html`<div class="fe-switch"><${Seg} size="s" label="怎麼看" value=${view} onChange=${(v) => { setView(v); settings.set('flow.edit.view', v); }} options=${[{ v: 'steps', label: '步驟' }, { v: 'canvas', label: '畫布' }]} /><span class="sp" /><${Toggle} on=${real.enabled} label="啟用這條自動化" onChange=${flip} /></div>`}
    <div class="fe-g">${showLib && html`<aside class="fe-left" aria-label="步驟庫"><${Library} onPick=${addNext} onDrag=${dragLib} /></aside>`}
      <main class="fe-main">${canvas ? html`<${Canvas} doc=${doc} api=${api} states=${states} onAdd=${add} onMenu=${onMenu} />` : html`<${Steps} doc=${doc} states=${states} onOpen=${openPanel} onMenu=${onMenu} onAdd=${add} />`}
        ${canvas && !flow.nodes.length && html`<div class="fe-first"><${Btn} kind="primary" icon="plus" onClick=${(e) => add(e.currentTarget, { after: TRIGGER })}>加第一個步驟</${Btn}><${Btn} icon="sparkles" class="fe-ai" onClick=${() => askEdit(doc)}>用說的加</${Btn}></div>`}
        ${canvas && narrow && flow.nodes.length > 0 && html`<${IconBtn} n="plus" class="fe-fab" label="加步驟" onClick=${(e) => add(e.currentTarget, { after: sel.at(-1) || doc.f.nodes.filter((n) => !n.parent).at(-1)?.id })} />`}
        ${stamp && html`<div class="fe-stamp"><${Stamp} text="存好了" /></div>`}<${Console} doc=${doc} run=${runId ? run : null} pct=${pct} onClear=${() => setRunId(null)} onGo=${go} /></main>
      ${panel && html`<aside class="fe-side" aria-label="設定">${panel}</aside>`}</div>
    ${narrow && html`<footer class="fe-bot"><${Btn} icon="play" disabled=${running || !flow.nodes.length} onClick=${() => play('draft')}>試跑</${Btn}><${Btn} kind=${dirty ? 'primary' : undefined} disabled=${!dirty} onClick=${() => save()}>儲存</${Btn}></footer>`}${ghost}</div>`;
}
function SheetPanel({ doc, id, close, res, setResult, pick }) { const [, tick] = useState(0); return html`<${NodePanel} doc=${doc} id=${id} results=${res.current} setResult=${(k, v) => { setResult(k, v); setTimeout(() => tick((n) => n + 1), 30); }} onPick=${pick} onClose=${() => close()} />`; }
function Many({ doc }) { const ids = doc.sel.value.filter((x) => x !== TRIGGER), cost = estimate({ ...doc.f, nodes: doc.f.nodes.filter((n) => ids.includes(n.id)) }).perRun[1]; return html`<div class="fe-p"><header><div><b>選了 ${ids.length} 步</b>${cost > 0 && html`<small>每次最多 ${coinText(cost)}</small>`}</div></header><div class="fe-p-b fe-many"><${Btn} icon="copy" onClick=${() => doc.copy()}>再放一組</${Btn}><${Btn} icon="eye-off" onClick=${() => doc.set((f) => { const on = f.nodes.filter((n) => ids.includes(n.id)).some((n) => !n.off); return { ...f, nodes: f.nodes.map((n) => (ids.includes(n.id) ? { ...n, off: on } : n)) }; })}>停用或恢復</${Btn}><${Btn} icon="trash-2" kind="danger" onClick=${() => doc.remove()}>刪掉這 ${ids.length} 步</${Btn}></div></div>`; }

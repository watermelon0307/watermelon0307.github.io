// 分支劇情的編輯器：畫布上拉線，右邊寫字，隨時可以從任何一段開始試玩。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { createSurface } from '../../canvas/surface.mjs';
import { Btn, EditText, Icon, IconBtn, Page, cx, download, isTouch, loadCSS, menu, pickFiles, removeObject, sheet, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { attempt } from '../home/life/kit.mjs';
import { workOf, workUrl } from '../creator/data.mjs';
import { safeName } from '../creator/paper.mjs';
import { castFor, castMap, save, saveDoc, urlOf } from './data.mjs';
import { StatePill, stateItems } from './state.mjs';
import { TYPES, check, link, makeNode, outsOf, sizeOf, stats, tidy, wires } from './model.mjs';
import { nodeTypes } from './nodes.mjs';
import { Panel, varForm } from './panel.mjs';
import { toRows } from './formats.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
loadCSS(new URL('../../canvas/canvas.css', import.meta.url).href);
const ADD = ['talk', 'pick', 'if', 'do', 'go', 'end', 'note'];
const pickType = async (anchor, title = '接什麼？') => { let made = null; await menu(anchor, ADD.map((id) => ({ label: TYPES[id].name, icon: TYPES[id].icon, run: () => { made = id; } })), { title }); return made; };

/** 畫布與動作。編輯器、工具列、右邊面板都用這一包 */
function useStory(story, host) {
  const pane = usePane(), surface = useRef(), mine = useRef(story.doc), [sel, setSel] = useState(null), cast = useMemo(() => castMap(story), [story, castFor(story)]), issues = useMemo(() => check(story, (id) => cast.get(id)?.title || ''), [story.doc, story.vars, cast]), latest = useRef({}), way = useMemo(() => wires(story.doc), [story.doc]), nodes = useMemo(() => new Map(story.doc.nodes.map((n) => [n.id, n])), [story.doc]);
  latest.current = { story, cast, nodes, vars: story.vars || [], issue: new Map(issues.map((i) => [i.id, i]).reverse()), seen: story.seen || [], now: null };
  const s = { story, cast, issues, sel, nextOf: (id, port) => nodes.get(way.get(id)?.get(port)) || null };
  const commit = (patches, label) => surface.current.commit(patches, label), nodeNow = (id) => surface.current.node(id);
  s.edit = (id, data, label) => { const n = nodeNow(id); if (!n) return; const size = sizeOf({ ...n, data }), gone = n.type === 'pick' ? new Set((n.data.options || []).map((o) => o.id).filter((x) => !(data.options || []).some((o) => o.id === x))) : null, drop = gone?.size ? surface.current.getDoc().edges.filter((e) => e.from.node === id && gone.has(e.from.port)).map((e) => ({ op: 'del', kind: 'edge', id: e.id, prev: e })) : []; commit([...drop, { op: 'set', kind: 'node', id, value: { data, ...size }, prev: { data: n.data, w: n.w, h: n.h } }], label); };
  s.focus = (id) => { surface.current.select([id]); surface.current.center(id, { ms: 220 }); };
  s.unlink = (id, port) => { const list = surface.current.getDoc().edges.filter((e) => e.from.node === id && e.from.port === port); if (list.length) commit(list.map((e) => ({ op: 'del', kind: 'edge', id: e.id, prev: e })), '斷開'); };
  s.join = (from, port, node, more = []) => { const old = surface.current.getDoc().edges.filter((e) => e.from.node === from && e.from.port === port); commit([...old.map((e) => ({ op: 'del', kind: 'edge', id: e.id, prev: e })), ...more, { op: 'add', kind: 'edge', id: null, value: link(from, port, node) }].map((p) => (p.id === null ? { ...p, id: p.value.id } : p)), '接上'); };
  /** 從某個出口長出一段新的，放在右邊空的地方 */
  s.grow = async (from, port, anchor, at) => { const type = await pickType(anchor); if (!type || !nodeNow(from)) return null; const a = nodeNow(from), n = makeNode(type), taken = surface.current.getDoc().nodes, spot = at || { x: a.x + a.w + 84, y: a.y }; if (!at) while (taken.some((o) => o.x < spot.x + n.w + 20 && o.x + o.w > spot.x - 20 && o.y < spot.y + n.h + 16 && o.y + o.h > spot.y - 16)) spot.y += 40; const node = { ...n, x: Math.round(spot.x), y: Math.round(spot.y) }; if (type === 'note') commit([{ op: 'add', kind: 'node', id: node.id, value: node }], '加便條'); else s.join(from, port, node.id, [{ op: 'add', kind: 'node', id: node.id, value: node }]); s.focus(node.id); return null; };
  s.add = (type) => { const cur = sel ? nodeNow(sel) : tailOf(surface.current.getDoc()), out = cur && outsOf(cur).find((o) => !s.nextOf(cur.id, o.id)), r = host.current.getBoundingClientRect(), c = surface.current.clientToWorld(r.left + r.width / 2, r.top + r.height / 2), n = makeNode(type), at = out ? { x: cur.x + cur.w + 84, y: cur.y } : { x: Math.round(c.x - n.w / 2), y: Math.round(c.y - n.h / 2) }, taken = surface.current.getDoc().nodes; while (taken.some((o) => o.x < at.x + n.w + 20 && o.x + o.w > at.x - 20 && o.y < at.y + n.h + 16 && o.y + o.h > at.y - 16)) at.y += 40; const node = { ...n, ...at }, more = [{ op: 'add', kind: 'node', id: node.id, value: node }]; if (out && type !== 'note') s.join(cur.id, out.id, node.id, more); else commit(more, `加${TYPES[type].name}`); s.focus(node.id); };
  s.remove = (id) => surface.current.remove([id]); s.copy = (id) => surface.current.duplicate([id]);
  s.arrange = () => { const doc = surface.current.getDoc(), next = new Map(tidy(doc).nodes.map((n) => [n.id, n])); commit(doc.nodes.filter((n) => next.get(n.id).x !== n.x || next.get(n.id).y !== n.y).map((n) => ({ op: 'set', kind: 'node', id: n.id, value: { x: next.get(n.id).x, y: next.get(n.id).y }, prev: { x: n.x, y: n.y } })), '排整齊'); surface.current.fit(null, { ms: 260 }); };
  s.play = (id) => pane.go(urlOf(story, '/play') + (id ? '?at=' + id : '')); s.fit = () => surface.current.fit(null, { ms: 220 });
  s.newVar = () => new Promise((ok) => varForm(story, null, (v) => { save(story.id, { vars: [...(store.peek(story.id).vars || []), v] }, '加變數'); ok(v); return v; }).then((v) => v || ok(null)));
  s.editVar = (v) => varForm(story, v, (next) => save(story.id, { vars: store.peek(story.id).vars.map((x) => (x.id === v.id ? next : x)) }, '改變數'), () => { save(story.id, { vars: store.peek(story.id).vars.filter((x) => x.id !== v.id) }, '刪除變數'); toast('變數刪掉了，用到它的地方會標出來', { undo: true }); });
  s.newWho = async () => (await import('../creator/who-edit.mjs')).addWho({ workId: story.workId });
  s.show = (n) => { const x = surface.current, box = host.current; if (x && box) x.setView({ x: n.x + n.w / 2, y: n.y + (n.h || 90) / 2 + (box.clientHeight * 0.3) / x.view.zoom }, 220); };
  s.clear = () => surface.current.clear(); s.undo = () => surface.current.undo(); s.redo = () => surface.current.redo();
  useEffect(() => { const el = host.current, back = (e) => { if (e.target.scrollLeft || e.target.scrollTop) e.target.scrollTo(0, 0); }; el.addEventListener('scroll', back, true); return () => el.removeEventListener('scroll', back, true); }, []);          // 焦點跑到畫面外的卡片時，瀏覽器會偷偷捲動畫布，整張圖就歪了
  useEffect(() => {
    mine.current = story.doc; const x = surface.current = createSurface(host.current, {
      doc: story.doc, label: '劇情畫布。方向鍵移動節點，Tab 走到下一個，Enter 開始寫。', hotkeys: false, history: true, grid: { type: 'dots', size: 26 }, snap: { objects: true, gaps: true, grid: false, px: 6 }, minZoom: 0.1, maxZoom: 2, blankDrag: isTouch.peek() ? 'pan' : 'select', insets: { top: 20, right: 20, bottom: 78, left: 20 }, edgeDefaults: { kind: 'curve', arrow: 'end', width: 2 },
      nodeTypes: nodeTypes(() => latest.current), canConnect: ({ from, to }) => { const d = x.getDoc(), a = d.nodes.find((n) => n.id === from.node), b = d.nodes.find((n) => n.id === to.node); if (!a || !b || a.id === b.id) return false; if (b.type === 'start') return '開頭前面不能再接東西'; if (b.type === 'note' || a.type === 'note') return '便條不用接線'; return true; },
      onChange: (patches, { label }) => { saveDoc(story.id, patches, label || '改劇情'); mine.current = store.peek(story.id)?.doc; const extra = patches.filter((p) => p.op === 'add' && p.kind === 'edge').flatMap((p) => x.getDoc().edges.filter((e) => e.id !== p.id && e.from.node === p.value.from?.node && (e.from.port || 'out') === (p.value.from?.port || 'out'))); if (extra.length) queueMicrotask(() => x.commit(extra.map((e) => ({ op: 'del', kind: 'edge', id: e.id, prev: e })), '換接的地方')); },
      onSelect: (ids) => setSel(ids.length === 1 ? ids[0] : null), onOpen: () => host.current?.closest('.ju-edit')?.querySelector('.ju-panel textarea, .ju-panel input')?.focus(), onBlank: async ({ x: px, y: py, clientX, clientY }) => { const type = await pickType({ x: clientX, y: clientY }, '加什麼？'); if (!type) return; const n = makeNode(type, {}, { x: Math.round(px - 60), y: Math.round(py - 24) }); x.commit([{ op: 'add', kind: 'node', id: n.id, value: n }], `加${TYPES[type].name}`); x.select([n.id]); },
      onLinkDrop: async ({ from, x: px, y: py, clientX, clientY }) => { if (from.port === 'in') return null; const type = await pickType({ x: clientX, y: clientY }); if (!type || type === 'note') return null; const n = makeNode(type); return { add: { ...n, x: Math.round(px), y: Math.round(py - Math.min(40, n.h / 2)) } }; }
    });
    if (story.doc.view) x.setView(story.doc.view); else openAt(x, host.current); const blank = story.doc.nodes.length <= 2 && story.doc.nodes.find((n) => n.type === 'talk' && !n.data.lines?.some((l) => l.text?.trim())); if (blank) x.select([blank.id]);          // 全新的劇情：打開就能寫第一句
    return () => { saveView(story.id, x.view); x.destroy(); };
  }, [story.id]);
  // 回到之前的版本、芝芝加了一段：內容不是在畫布上改的，畫布要換成新的。
  // 要拿「現在存著的」來比，不能拿這一次畫面的 story.doc：連續改兩次時，前一次畫面的這一段會晚到，拿舊的蓋回去，剛加的那一段就不見、選取也掉了
  useEffect(() => { const now = store.peek(story.id)?.doc; if (!now || now === mine.current) return; mine.current = now; surface.current?.setDoc(now); }, [story.doc]);
  // 右邊改了名字、變數、檢查結果，卡片跟著重畫
  useEffect(() => { surface.current?.refresh(); }, [cast, story.vars, story.seen, issues]);
  return s;
}
/** 第一次打開：短的整份看得到；長的從開頭看起，字才讀得到 */
function openAt(x, box) { x.fit(); if (x.view.zoom > 0.6) return; const all = x.getDoc().nodes, from = all.find((n) => n.type === 'start') || all[0]; if (from) x.fit(all.filter((n) => n.x >= from.x && n.x + n.w < from.x + Math.max(560, box.clientWidth * 1.1)).map((n) => n.id)); }
/** 沒有選節點就按「加」：從開頭一路走到底，路上沒有分岔才知道要接在哪 */
function tailOf(doc) { const by = new Map(doc.nodes.map((n) => [n.id, n])), seen = new Set(); let n = doc.nodes.find((x) => x.type === 'start'); while (n && !seen.has(n.id)) { seen.add(n.id); if (outsOf(n).length !== 1) return null; const e = doc.edges.find((x) => x.from.node === n.id); if (!e) return n; n = by.get(e.to.node); } return null; }
const saveView = (id, view) => { const o = store.peek(id); if (o && !o.deletedAt && view) store.update(id, { doc: { ...o.doc, view: { x: view.x, y: view.y, zoom: view.zoom ?? view.z } } }, { undo: false, keepTime: true, label: '看到哪裡' }); };

const FORMATS = [['twee', 'Twine（Twee）', 'waypoints', '可以在 Twine 打開'], ['renpy', 'Ren’Py 腳本', 'file-code', 'script.rpy'], ['yarn', 'Yarn Spinner', 'file-code', '給 Unity、Godot'], ['xlsx', '試算表', 'table', '配音、翻譯、校稿'], ['json', 'JSON', 'braces', '自己寫程式讀']];
export async function exportStory(story, format) {
  const m = await import('./formats.mjs'), cast = castMap(story), name = safeName(story.title); if (format === 'xlsx') { const { toXLSX } = await import('../../calc/sheet.mjs'); return download(asBook(toXLSX, toRows(story, cast)), name + '.xlsx'); }
  const [text, ext, type] = { twee: () => [m.toTwee(story, cast, { ifid: crypto.randomUUID().toUpperCase() }), 'twee', 'text/plain'], renpy: () => [m.toRenpy(story, cast), 'rpy', 'text/plain'], yarn: () => [m.toYarn(story, cast), 'yarn', 'text/plain'], json: () => [m.toJSON(story, cast), 'json', 'application/json'] }[format](); return download(text, `${name}.${ext}`, type);
}
/** 等號開頭的字會被當成公式，前面補一個空格 */
const asBook = (toXLSX, rows) => new Blob([toXLSX(rows.map((r) => r.map((v) => (/^=/.test(v) ? ' ' + v : v))))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
export async function importTwee(workId, then) {
  const [f] = await pickFiles({ accept: '.twee,.tw,.txt,text/plain' }) || []; if (!f) return;
  await attempt(async () => { const [{ fromTwee }, { create, castFor: castOf }] = await Promise.all([import('./twee-read.mjs'), import('./data.mjs')]), r = fromTwee(await f.text(), castOf({ workId })), o = create('story', { title: r.title || f.name.replace(/\.\w+$/, ''), workId, vars: r.vars, doc: r.doc }); then(o); if (r.notes.length) toast(`讀進來了，有 ${r.notes.length} 個地方要自己看一下`, { action: { label: '看是哪些', run: () => sheet(() => html`<ul class="ju-notes">${r.notes.map((t, i) => html`<li key=${i}>${t}</li>`)}</ul>`, { title: '沒有完整帶進來的', size: 's' }) } }); else toast('讀進來了', { undo: true }); });
}

export function Editor({ story }) {
  const pane = usePane(), host = useRef(), s = useStory(story, host), w = workOf(story.workId), narrow = pane.size === 'narrow', n = s.sel && story.doc.nodes.find((x) => x.id === s.sel), [all, setAll] = useState(!narrow), bad = s.issues.length, shown = n || all, sum = stats(story);
  useEffect(() => { if (narrow && n) s.show(n); }, [narrow, n?.id]);          // 手機的寫字面板蓋住下半邊，正在寫的那張卡片要露在上面
  usePlace({ title: `劇情「${story.title}」`, ids: [story.id], text: () => `${sum.parts} 段、${sum.ends} 個結局。要修的：${s.issues.map((i) => i.text).join('；') || '沒有'}\n` + toRows(story, s.cast).slice(1).map((r) => r.filter(Boolean).join('｜')).join('\n').slice(0, 9000) });
  const more = () => [narrow && { label: bad ? `${bad} 個地方要修` : '整份劇情', icon: bad ? 'triangle-alert' : 'list-tree', run: () => { s.clear(); setAll(true); } }, { label: '看整張圖', icon: 'maximize', run: s.fit }, { label: '排整齊', icon: 'layout-grid', run: s.arrange }, { label: '復原', icon: 'undo-2', run: s.undo }, { label: '重做', icon: 'redo-2', run: s.redo }, '-', ...FORMATS.map(([id, label, icon, hint]) => ({ label, icon, hint, run: () => attempt(() => exportStory(store.peek(story.id), id), `${label}存好了`, { undo: false, icon: 'download' }) })), '-', { label: '拆成分鏡', icon: 'clapperboard', run: async () => { const { fromStory } = await import('./script-in.mjs'); const o = fromStory(store.peek(story.id)); if (o) pane.go(urlOf(o)); } }, '-', ...stateItems(store.peek(story.id)), '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { pane.go(w ? workUrl(w.id, 'story') : '#/story', { replace: true }); removeObject(store.peek(story.id)); } }];
  return html`<${Page} flush wide class="ju ju-page" back=${() => pane.go(w ? workUrl(w.id, 'story') : '#/story', { replace: true })} title=${html`<h1 class="ju-title"><${EditText} value=${story.title} onSave=${(title) => title && save(story.id, { title }, '改名')} />${!narrow && html`<${StatePill} o=${story} />`}${w && !narrow && html`<a href=${workUrl(w.id)}>${w.title}</a>`}</h1>`} actions=${html`${!narrow && html`<button type="button" class=${cx('ju-issue-b', bad && 'is-on')} aria-label=${bad ? `${bad} 個地方要修` : '沒有要修的'} onClick=${() => { s.clear(); setAll(true); }}><${Icon} n=${bad ? 'triangle-alert' : 'check'} />${bad || ''}</button>`}<${Btn} kind="primary" icon="play" onClick=${() => s.play()}>試玩</${Btn}>`} more=${more}>
    <div class=${cx('ju-edit', shown && 'has-panel')}><div class="ju-canvas" ref=${host} />
      <div class="ju-bar" role="toolbar" aria-label="加節點">${ADD.map((id) => html`<button type="button" key=${id} onClick=${() => s.add(id)}><${Icon} n=${TYPES[id].icon} /><span>${TYPES[id].name}</span></button>`)}<i /><${IconBtn} n="maximize" label="看全部" onClick=${s.fit} /></div>
      ${shown && html`<${Panel} s=${s} n=${n} onClose=${() => { s.clear(); setAll(false); }} />`}</div></${Page}>`;
}

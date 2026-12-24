// 地圖：我知道些什麼、最近在想什麼。左邊挑一群，中間看圖或清單，右邊看內容，不離開這一頁。
import { html, useCallback, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { routeOf, titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, IconBtn, Progress, cx, menu, useMore } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { excerptOf } from '../notes/data.mjs';
import { mapOf, para, pool, stampOf, startNew, topicName, useTopics } from './data.mjs';
import { PARA } from './think.mjs';
import { likeEdges, overview, toneOf, within } from './scene.mjs';
import { MapBox } from './map-box.mjs';
import { GapsInfo, GhostInfo, HubsInfo, Lately, NoteInfo, TopicInfo } from './info.mjs';

const LAYS = [{ v: 'force', label: '自由' }, { v: 'tree', label: '樹狀' }, { v: 'radial', label: '放射' }, { v: 'concentric', label: '同心圓' }, { v: 'circle', label: '圓形' }];
const BY = [{ v: 'topic', label: '主題' }, { v: 'para', label: 'PARA' }, { v: 'tag', label: '標籤' }], LOOK = { list: false, whole: false, orphans: true, ghosts: true, kind: false, rel: false, lay: 'force', space: false };

export function Home({ route, topic, onIds }) {
  const pane = usePane(), t = useTopics(), list = pool(), key = stampOf(list), g = useMemo(() => mapOf(list), [key]), look = { ...LOOK, ...settings.get('brain.look', {}) }, setLook = (p) => settings.set('brain.look', (v = {}) => ({ ...v, ...p })), by = settings.get('brain.by', 'topic');
  const [want, setPickOnly] = useState(topic ? { type: 'topic', id: topic } : null), pick = want?.type === 'topic' && t.ready && !t.topics.some((x) => x.id === want.id) ? null : want, [sel, setSel] = useState(null), [opened, setOpened] = useState([]), [panel, setPanel] = useState(''), handle = useRef(null), [play, setPlay] = useState(route.query.play === '1'), [finding, setFinding] = useState(false), narrow = pane.size === 'narrow';
  const setPick = (p) => { setPickOnly(p); setSel(null); setPanel(''); setOpened([]); setPlay(false); };
  useEffect(() => { if (topic) setPick({ type: 'topic', id: topic }); }, [topic]);
  useEffect(() => { if (route.query.play === '1') { setPickOnly(null); setPlay(true); } }, [route.query.play]);
  useEffect(() => { if (route.query.near && store.peek(route.query.near)) setPickOnly({ type: 'near', id: route.query.near }); }, [route.query.near]);
  const groups = useMemo(() => groupsOf(by, t, list), [by, t, key]), ids = useMemo(() => idsOf(pick, t, list), [pick, t, key]), few = t.ready && t.topics.length < 2;
  const scene = useMemo(() => sceneOf({ t, g, pick, ids, opened, look: { ...look, whole: look.whole || few || play || look.space }, play }), [t, g, pick, ids, opened, look.whole, look.space, look.orphans, look.ghosts, look.kind, few, play]);
  useEffect(() => { onIds?.(sel && store.peek(sel) ? [sel] : ids.slice(0, 20)); }, [sel, pick]);
  if (!list.length) return html`<div class="br-none"><${Empty} art=${html`<${Chizu} state="idle" size=${120} />`} title="還沒有東西可以想" text="寫幾則筆記，這裡會自己分出主題。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => startNew()}>寫第一則</${Btn}>`} /></div>`;
  const chosen = sel && (t.topics.find((x) => x.id === sel) || store.peek(sel) || scene.nodes.find((n) => n.id === sel)), side = html`<${Side} by=${by} groups=${groups} pick=${pick} onPick=${setPick} count=${list.length} chips=${pane.size !== 'wide'} />`;
  const info = panel === 'gaps' ? html`<${GapsInfo} t=${t} g=${g} onShow=${(l) => handle.current?.highlight(l)} onClose=${() => { setPanel(''); handle.current?.clear?.(); }} />` : panel === 'hubs' ? html`<${HubsInfo} t=${t} g=${g} onPick=${(id) => { setSel(id); handle.current?.focus?.(id, { select: true }); }} onClose=${() => setPanel('')} />`
    : !chosen ? html`<${Lately} t=${t} list=${list} onWord=${(x) => setPick({ type: 'word', id: x.word, ids: [...x.now, ...x.old] })} />` : chosen.ids ? html`<${TopicInfo} topic=${chosen} t=${t} g=${g} onIn=${() => setPick({ type: 'topic', id: chosen.id })} onNote=${setSel} onClose=${() => setSel(null)} />` : chosen.ghost ? html`<${GhostInfo} node=${chosen} g=${g} onClose=${() => setSel(null)} onNote=${setSel} />` : html`<${NoteInfo} key=${sel} o=${chosen} t=${t} g=${g} onNote=${(id) => { setSel(id); if (!scene.nodes.some((n) => n.id === id)) setPickOnly({ type: 'near', id }); else handle.current?.focus?.(id, { select: true }); }} onNear=${() => { setPickOnly({ type: 'near', id: sel }); }} onClose=${() => { setSel(null); handle.current?.select?.(null); }} />`;
  return html`<div class=${cx('br-home', chosen && 'has-sel')}>
    ${side}
    <div class="br-mid">${(!narrow || finding) && html`<${AskBar} pick=${pick} t=${t} handle=${handle} auto=${finding} onDone=${() => setFinding(false)} />`}
      <section class="br-stage" aria-label=${look.list ? '清單' : '圖'}>
        <header><${Crumb} pick=${pick} t=${t} n=${pick ? ids.length : list.length} onBack=${() => setPick(null)} opened=${look.whole || look.space ? [] : opened} />
          ${narrow && html`<${IconBtn} n="magnifying-glass" label="找一則或問問題" on=${finding} onClick=${() => { setFinding(!finding); if (finding) handle.current?.clear?.(); }} />`}<${IconBtn} n=${look.list ? 'network' : 'list'} label=${look.list ? '看圖' : '看清單'} onClick=${() => setLook({ list: !look.list })} />
          ${!look.list && html`<${IconBtn} n="sliders" label="圖上要畫什麼" on=${look.kind || !look.orphans || !look.ghosts || (!look.space && (look.whole || look.rel || look.lay !== 'force'))} onClick=${(e) => lookMenu(e, { look, setLook, panel, setPanel, onPlay: () => { setPickOnly(null); setPlay(true); } })} />`}</header>
        ${look.list ? html`<${Rows} ids=${pick ? ids : list.map((o) => o.id)} t=${t} sel=${sel} onPick=${(id) => (pane.size === 'narrow' ? pane.go(routeOf(store.peek(id))) : setSel(id))} />` : html`<${Picture} t=${t} scene=${scene} pick=${pick} opened=${opened} setOpened=${setOpened} play=${play} onStop=${() => setPlay(false)} look=${look} setLook=${setLook} few=${few} handle=${handle} onSel=${(n) => { setPanel(''); setSel(n?.id || null); }} onIn=${(n) => (n.kind === 'topic' ? setPick({ type: 'topic', id: n.id }) : n.ghost ? setSel(n.id) : pane.go(routeOf(store.peek(n.id)) || '#/notes'))} />`}
        ${t.busy && !t.ready && html`<div class="br-wait" role="status"><p>正在讀你寫過的 ${list.length} 則</p><${Progress} /></div>`}
      </section></div>
    <aside class="br-info">${info}</aside></div>`;
}

const idsOf = (pick, t, list) => { if (!pick) return list.map((o) => o.id); if (pick.ids) return [...new Set(pick.ids)]; if (pick.type === 'topic') return t.topics.find((x) => x.id === pick.id)?.ids || []; if (pick.type === 'none') return list.filter((o) => !t.of[o.id]).map((o) => o.id); if (pick.type === 'para') return list.filter((o) => para(o) === pick.id).map((o) => o.id); if (pick.type === 'tag') return list.filter((o) => (o.tags || []).includes(pick.id)).map((o) => o.id); return [pick.id]; };
function groupsOf(by, t, list) {
  if (by === 'para') return PARA.map((p) => ({ type: 'para', id: p.id, name: p.name, icon: p.icon, tone: p.tone, n: list.filter((o) => para(o) === p.id).length, note: p.note }));
  if (by === 'tag') { const n = new Map(); for (const o of list) for (const x of o.tags || []) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([id, k]) => ({ type: 'tag', id, name: id, icon: 'hash', n: k })); }
  const none = t.ready ? list.filter((o) => !t.of[o.id]).length : 0; return [...t.topics.map((x) => ({ type: 'topic', id: x.id, name: topicName(x), dot: toneOf(t, x.id), n: x.ids.length })), ...(none ? [{ type: 'none', id: 'none', name: '還沒歸類', dot: 'none', n: none }] : [])];
}
function sceneOf({ t, g, pick, ids, opened, look, play }) {
  if (pick?.type === 'near') return { nodes: g.nodes.map((n) => ({ ...n, color: look.kind ? undefined : toneOf(t, t.of[n.id]) || undefined, group: t.of[n.id] || 'none' })), edges: g.edges };
  if (!pick && !look.whole) return overview(t, g, { opened, name: topicName, byKind: look.kind });
  const s = within(t, g, ids, { orphans: look.orphans, ghosts: look.ghosts, byKind: look.kind }), edges = [...s.edges, ...likeEdges(t, ids, s.edges, pick ? 60 : 160)]; if (!play) return { ...s, edges };
  // 只放最近一年：更早的當作一開始就在
  const from = new Date(Date.now() - 365 * 864e5).toISOString(); return { nodes: s.nodes.map((n) => ({ ...n, time: n.time < from ? from : n.time })), edges };
}
function lookMenu(e, { look, setLook, panel, setPanel, onPlay }) {
  const flat = !look.space;                                                     // 立體的本來就每一則都在、位置自己排，這幾項用不到
  menu(e.currentTarget, [flat && { label: '每一則都畫出來', icon: 'network', checked: look.whole, run: () => setLook({ whole: !look.whole }) }, { label: '依種類上色', icon: 'palette', checked: look.kind, run: () => setLook({ kind: !look.kind }) }, flat && { label: '寫出關係名稱', icon: 'link', checked: look.rel, run: () => setLook({ rel: !look.rel }) }, flat && { label: '排法', icon: 'waypoints', sub: LAYS.map((l) => ({ label: l.label, checked: look.lay === l.v, run: () => setLook({ lay: l.v }) })) }, { label: '沒連到任何東西的', icon: 'circle-dashed', checked: look.orphans, run: () => setLook({ orphans: !look.orphans, whole: true }) }, { label: '還沒寫的', icon: 'circle-dashed', checked: look.ghosts, run: () => setLook({ ghosts: !look.ghosts, whole: true }) }, '-',
    { label: '最中心的幾則', icon: 'star', checked: panel === 'hubs', run: () => setPanel(panel === 'hubs' ? '' : 'hubs') }, { label: '中間缺了什麼', icon: 'unplug', checked: panel === 'gaps', run: () => setPanel(panel === 'gaps' ? '' : 'gaps') }, { label: '回放這一年', icon: 'play', run: onPlay }].filter(Boolean));
}

function Side({ by, groups, pick, onPick, count, chips }) {
  const row = useRef(null); useEffect(() => { row.current?.querySelector('.is-on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [pick?.id]);
  const on = (x) => pick?.type === x.type && pick.id === x.id, dot = (x) => (x.icon ? html`<${Icon} n=${x.icon} size=${17} />` : html`<i class=${cx('br-dot', x.dot && x.dot !== 'none' && 't-' + x.dot)} />`);
  const kinds = html`<div class="br-by" role="tablist" aria-label="怎麼分">${BY.map((b) => html`<button type="button" role="tab" key=${b.v} aria-selected=${by === b.v} onClick=${() => { settings.set('brain.by', b.v); onPick(null); }}>${b.label}</button>`)}</div>`;
  const which = html`<button type="button" class="br-which" aria-label=${`分法：${BY.find((b) => b.v === by).label}`} onClick=${(e) => menu(e.currentTarget, BY.map((b) => ({ label: b.label, checked: by === b.v, run: () => { settings.set('brain.by', b.v); onPick(null); } })))}>${BY.find((b) => b.v === by).label}<${Icon} n="caret-down" size=${14} /></button>`;
  if (chips) return html`<nav class="br-side is-chips" aria-label="分類">${which}<div class="br-chips" ref=${row}><button type="button" class=${cx(!pick && 'is-on')} onClick=${() => onPick(null)}>全部</button>${groups.map((x) => html`<button type="button" key=${x.id} class=${cx(on(x) && 'is-on')} onClick=${() => onPick(on(x) ? null : { type: x.type, id: x.id })}>${dot(x)}<span>${x.name}</span><small>${x.n}</small></button>`)}</div></nav>`;
  return html`<nav class="br-side cz-scroll" aria-label="分類">${kinds}<ul><li><button type="button" class=${cx(!pick && 'is-on')} onClick=${() => onPick(null)}><${Icon} n="layers" size=${17} /><span>全部</span><small>${count}</small></button></li>${groups.map((x) => html`<li key=${x.id}><button type="button" title=${x.note || x.name} class=${cx(on(x) && 'is-on')} onClick=${() => onPick({ type: x.type, id: x.id })}>${dot(x)}<span>${x.name}</span><small>${x.n}</small></button></li>`)}</ul>${by === 'tag' && !groups.length && html`<p>筆記還沒有標籤。</p>`}</nav>`;
}
// 一個框兩件事：打字時圖上符合的會亮起來，按 Enter 就拿這句話去問
function AskBar({ pick, t, handle, auto, onDone }) {
  const pane = usePane(), [q, setQ] = useState(''), [n, setN] = useState(0), box = useRef(null), topic = pick?.type === 'topic' && t.topics.find((x) => x.id === pick.id), scope = topic ? `&in=topic:${topic.id}` : pick?.type === 'tag' ? `&in=tag:${encodeURIComponent(pick.id)}` : pick?.type === 'para' ? `&in=para:${pick.id}` : '';
  const type = (v) => { setQ(v); const g = handle.current; if (!g) return setN(0); if (v.trim()) setN(g.search?.(v.trim())?.length || 0); else { g.clear?.(); setN(0); } }, stop = () => { type(''); onDone(); }; useEffect(() => { if (auto) box.current?.focus({ preventScroll: true }); }, [auto]);
  return html`<form class="br-ask" onSubmit=${(e) => { e.preventDefault(); if (q.trim()) pane.go(`#/brain/ask?q=${encodeURIComponent(q.trim())}${scope}`); }}><${Icon} n="magnifying-glass" /><input ref=${box} value=${q} onInput=${(e) => type(e.target.value)} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Escape') stop(); else if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); handle.current?.[e.key === 'ArrowDown' ? 'next' : 'prev']?.(); } }} placeholder=${topic ? `問問「${topicName(topic)}」裡寫過什麼` : '問問自己寫過什麼'} aria-label="問我的筆記" enterkeyhint="search" autocomplete="off" />${n > 0 && html`<small>圖上 ${n} 個</small>`}${q.trim() && html`<${IconBtn} n="arrow-right" label="問" type="submit" />`}</form>`;
}
function Crumb({ pick, t, n, onBack, opened }) {
  if (!pick) return html`<h2>${opened.length ? `放大了「${topicName(t.topics.find((x) => x.id === opened[0]) || { name: '' })}」` : t.topics.length > 1 ? `${n} 則，分成 ${t.topics.length} 個主題` : `${n} 則`}</h2>`;
  const topic = pick.type === 'topic' && t.topics.find((x) => x.id === pick.id), name = topic ? topicName(topic) : pick.type === 'para' ? PARA.find((p) => p.id === pick.id)?.name : pick.type === 'near' ? `「${titleOf(store.peek(pick.id) || {})}」附近` : pick.type === 'none' ? '還沒歸類' : pick.id;
  return html`<h2><button type="button" onClick=${onBack}><${Icon} n="caret-left" size=${18} />全部</button><span>${name}</span>${pick.type !== 'near' && html`<small>${n} 則</small>`}</h2>`;
}
function Picture({ t, scene, pick, opened, setOpened, play, onStop, look, setLook, few, handle, onSel, onIn }) {
  const pane = usePane(), box = useRef(null), zoom = useRef({ base: 0, hand: false, timer: 0 }), top = !pick && !look.whole && !few && !play && !look.space;
  useEffect(() => { zoom.current.hand = false; }, [pick, look.whole, play]);
  useEffect(() => { if (!play) return; const id = setTimeout(() => handle.current?.play?.(), 900); return () => clearTimeout(id); }, [play]);
  // 放大到夠近，就把中間那個主題打開；縮回去就收起來。只算人自己縮放的，圖自動對齊畫面時不算
  const onZoom = useCallback((z) => {
    const s = zoom.current; clearTimeout(s.timer); if (!s.hand) s.base = z; if (!top || !s.hand || !s.base) return;
    s.timer = setTimeout(() => {
      if (z > s.base * 1.7 && !opened.length) { const r = box.current?.getBoundingClientRect(); if (!r) return; let best = null; for (const n of scene.nodes) { const p = n.kind === 'topic' && handle.current?.screenPos?.(n.id); if (!p) continue; const d = Math.hypot(p.x - r.left - r.width / 2, p.y - r.top - r.height / 2); if (!best || d < best.d) best = { id: n.id, d }; } if (best) setOpened([best.id]); }
      else if (z < s.base * 1.2 && opened.length) setOpened([]);
    }, 160);
  }, [top, opened, scene]);
  if (!t.ready && top) return html`<div class="br-pic" ref=${box} />`;
  const tools = pane.size === 'narrow' ? ['time', 'depth'] : ['zoom', 'time', 'depth'];
  const hand = () => { zoom.current.hand = true; };
  return html`<div class="br-pic" ref=${box} onWheelCapture=${hand} onPointerDownCapture=${hand}><${MapBox} key=${pick?.type === 'near' ? 'near' : play ? 'play' : 'map'} space=${look.space} onSpace=${(space) => setLook({ space })} locked=${play} nodes=${scene.nodes} edges=${scene.edges} handle=${handle} label="知識地圖" onZoom=${onZoom} onOptions=${(p) => { if (play && p.timeline === false) onStop(); }} onSelect=${onSel} onOpen=${onIn}
    options=${{ colorBy: 'auto', sizeBy: top ? 'weight' : 'links', layout: play ? 'force' : look.lay, labelScale: top ? 3 : 1.2, spacing: top ? 1.3 : 1, cluster: top ? 0 : 0.35, hulls: !top && !pick && !look.kind, showRel: look.rel, arrows: !top, tools, timeline: play, groupNames: Object.fromEntries([...t.topics.map((x) => [x.id, topicName(x)]), ['none', '還沒歸類'], ['ghost', '還沒寫的']]), kindNames: { topic: '主題' }, ...(pick?.type === 'near' && { focus: pick.id, depth: 1 }) }} /></div>`;
}
function Rows({ ids, sel, onPick, t }) {
  const list = ids.map((id) => store.peek(id)).filter(Boolean).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), [n, mark] = useMore(list.length, 60);
  return html`<ul class="br-rows cz-scroll">${list.slice(0, n).map((o) => html`<li key=${o.id}><button type="button" class=${cx(sel === o.id && 'is-on')} onClick=${() => onPick(o.id)}><i class=${cx('br-dot', toneOf(t, t.of[o.id]) && 't-' + toneOf(t, t.of[o.id]))} /><span><b>${titleOf(o)}</b><small>${o.excerpt || excerptOf(o.blocks || []) || '　'}</small></span><time>${fmtAgo(o.updatedAt)}</time></button></li>`)}${mark}</ul>`;
}

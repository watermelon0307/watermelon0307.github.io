// 圖譜上面的控制：搜尋、圖例、顯示方式、時間軸、節點卡片、深度。只負責畫面，動作都交給 stage。
import { html, useState, useRef, useEffect, useLayoutEffect, useMemo } from '../core/lib.mjs';
import { Icon, cls } from './base.mjs';
import { download, fileName } from './pen.mjs';

const stopKeys = (e) => e.stopPropagation();                                   // 在輸入框打字時，不要觸發圖上的快捷鍵
const kindOf = (scene, i) => scene.cat.legend.find((c) => c.key === scene.cat.key[i])?.name || '';
export const toneAt = (paints, i) => paints.list[paints.index[i]];

export function Seg({ value, options, onChange, label, wide }) {
  return html`<div class=${cls('gx-seg', wide && 'is-wide')} role="radiogroup" aria-label=${label}>${options.map(([key, name, icon]) => html`<button type="button" key=${key} role="radio" aria-checked=${String(value === key)} class=${value === key ? 'is-on' : ''} title=${name} onClick=${() => onChange(key)}>${icon && html`<${Icon} name=${icon} />`}<span>${name}</span></button>`)}</div>`;
}
const Toggle = ({ on, name, onChange }) => html`<button type="button" class="gx-tog" role="switch" aria-checked=${String(!!on)} onClick=${() => onChange(!on)}><span>${name}</span><i></i></button>`;
function Slide({ value, min, max, step, name, ends, onChange }) {
  return html`<label class="gx-slide"><span>${name}</span><input type="range" min=${min} max=${max} step=${step} value=${value} style=${`--p:${((value - min) / (max - min)) * 100}%`} onInput=${(e) => onChange(+e.currentTarget.value)} onKeyDown=${stopKeys} /><small>${ends[0]}</small><small>${ends[1]}</small></label>`;
}

// ---------- 搜尋 ----------
export function Search({ stage, scene }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [at, setAt] = useState(-1), [fold, setFold] = useState(false), box = useRef(null), hits = useMemo(() => (q.trim() ? stage.search(q) : []), [q, scene]);
  useEffect(() => { if (!q.trim()) stage.search(''); stage.aim(); }, [hits]);
  const type = (v) => { setQ(v); setAt(-1); setFold(false); }, close = () => { type(''); setOpen(false); stage.root.focus({ preventScroll: true }); };
  // 手機上收成一顆放大鏡。打開和對焦要在同一拍做完：iPhone 只有當下對焦才會跳出鍵盤，桌面上接著打的第一個字也才不會漏掉
  const start = () => { box.current.closest('.gx-find').classList.add('is-open'); box.current.focus(); setOpen(true); };
  const go = (k) => { if (!hits.length) return; const i = (k + hits.length) % hits.length; setAt(i); stage.setSelect(hits[i]); stage.goTo(hits[i]); };
  const key = (e) => {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return;                            // 注音還在選字
    if (e.key === 'Enter') { go(at < 0 ? 0 : at + (e.shiftKey ? -1 : 1)); e.preventDefault(); } else if (e.key === 'ArrowDown') { go(at + 1); e.preventDefault(); } else if (e.key === 'ArrowUp') { go(at < 0 ? -1 : at - 1); e.preventDefault(); } else if (e.key === 'Escape') { close(); e.preventDefault(); }
  };
  const first = Math.max(0, Math.min(at - 3, hits.length - 8)), shown = hits.slice(first, first + 8);
  return html`<div class=${cls('gx-find', (open || q) && 'is-open')} role="search">
    <button type="button" class="gx-btn gx-find-b" title="搜尋" aria-label="搜尋節點" onClick=${start}><${Icon} name="search" /></button>
    <div class="gx-in"><${Icon} name="search" /><input ref=${box} type="search" placeholder="搜尋節點" aria-label="搜尋節點" autocomplete="off" enterkeyhint="search" value=${q} onInput=${(e) => type(e.currentTarget.value)} onKeyDown=${key} onFocus=${() => setFold(false)} onBlur=${() => { if (!q) setOpen(false); }} />
      ${q && html`<small class="gx-n" aria-live="polite">${hits.length ? (at < 0 ? `${hits.length} 個` : `${at + 1}／${hits.length}`) : '沒有'}</small>`}
      ${(q || open) && html`<button type="button" class="gx-x" title="清除" aria-label="清除搜尋" onMouseDown=${(e) => e.preventDefault()} onClick=${close}><${Icon} name="x" /></button>`}</div>
    ${q.trim() && !fold && html`<ul class="gx-hits" role="listbox" aria-label="搜尋結果">${shown.map((i, k) => html`<li key=${stage.scene.nodes[i]?.id} role="option" aria-selected=${String(first + k === at)} class=${first + k === at ? 'is-on' : ''} onMouseDown=${(e) => e.preventDefault()} onClick=${() => { go(first + k); setFold(true); }}>
        <${Dot} scene=${stage.scene} paints=${stage.paints} i=${i} /><b>${stage.scene.titles[i]}</b><small>${kindOf(stage.scene, i)}</small></li>`)}
      ${!hits.length && html`<li class="is-none">找不到「${q.trim()}」</li>`}</ul>`}
  </div>`;
}
function Dot({ scene, paints, i }) {
  const n = scene.nodes[i]; if (!n) return null;
  const t = toneAt(paints, i);
  return n.ghost ? html`<i class="gx-dot is-ghost"></i>` : html`<i class="gx-dot" style=${`--c:${t.fill[7]};--e:${t.rim[7]}`}></i>`;
}

// ---------- 圖例：點一下只亮那一種 ----------
export function Legend({ scene, theme: paints, marked, onMark, raised, onSize }) {
  const [open, setOpen] = useState(false), list = scene.cat.legend.filter((c) => c.slot >= 0 || c.color), rest = scene.cat.legend.filter((c) => c.slot < 0 && !c.color), ghosts = scene.ghost.reduce((a, v) => a + v, 0);
  useLayoutEffect(() => { onSize?.(); }, [open, scene]);
  if (list.length + rest.length < 2 && !ghosts) return null;
  const more = rest.reduce((a, c) => a + c.count, 0), swatch = ({ slot, color }) => { const t = (color && paints.tone(color)) || paints.list[slot >= 0 ? slot : 8]; return `--c:${t.fill[7]};--e:${t.rim[7]}`; };
  return html`<div class=${cls('gx-legend', open && 'is-open', raised && 'is-up')}>
    <button type="button" class="gx-legend-b" aria-expanded=${String(open)} onClick=${() => setOpen(!open)}><span class="gx-dots">${list.slice(0, 4).map((c) => html`<i class="gx-dot" key=${c.key} style=${swatch(c)}></i>`)}</span>圖例<${Icon} name=${open ? 'caret-down' : 'caret-up'} /></button>
    <ul>${list.map((c) => html`<li key=${c.key}><button type="button" aria-pressed=${String(marked === c.key)} class=${marked === c.key ? 'is-on' : ''} title=${marked === c.key ? '全部顯示' : `只看${c.name}`} onClick=${() => onMark(c.key)}><i class="gx-dot" style=${swatch(c)}></i><span>${c.name}</span><small>${c.count}</small></button></li>`)}
      ${more > 0 && html`<li><p><i class="gx-dot" style=${swatch({ slot: -1 })}></i><span>${rest.length === 1 ? rest[0].name : `其他 ${rest.length} 種`}</span><small>${more}</small></p></li>`}
      ${ghosts > 0 && html`<li><p><i class="gx-dot is-ghost"></i><span>還沒建立</span><small>${ghosts}</small></p></li>`}</ul>
  </div>`;
}

// ---------- 顯示方式 ----------
const LAYOUTS = [['force', '自由', 'waypoints'], ['tree', '樹狀', 'list-tree'], ['layered', '分層', 'network'], ['radial', '放射', 'sun-dim'], ['circle', '圓形', 'circle-dashed'], ['concentric', '同心圓', 'target'], ['grid', '格狀', 'grip']];
export function OptionsPanel({ options: o, scene, onChange, onClose, stage, title, depth }) {
  const box = useRef(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), has = useMemo(() => ({ tags: scene.nodes.some((n) => n.tags?.length || n.tag), weight: scene.nodes.some((n) => n.weight > 0), rel: scene.edges.some((e) => e.rel), way: scene.edges.some((e) => e.directed), ghost: stage.options.ghosts === false || scene.ghost.includes(1), lone: stage.options.orphans === false || scene.lone.includes(1) }), [scene]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const save = async (kind) => {
    setBusy(true); setNote('');
    try { if (kind === 'png') download(await stage.toPNG(), fileName(title, 'png', '關係圖'), 'image/png'); else download(await stage.toSVG({ title }), fileName(title, 'svg', '關係圖'), 'image/svg+xml'); } catch (e) { setNote(e.message || '存不起來，請再試一次。'); }
    setBusy(false);
  };
  return html`<section ref=${box} class="gx-panel" tabindex="-1" role="dialog" aria-label="顯示方式" onKeyDown=${(e) => { e.stopPropagation(); if (e.key === 'Escape') { onClose(); stage.root.focus({ preventScroll: true }); } }}>
    <header><b>顯示方式</b><button type="button" class="gx-x" title="關閉" aria-label="關閉" onClick=${onClose}><${Icon} name="x" /></button></header>
    <h4>排法</h4><${Seg} wide label="排法" value=${o.layout} options=${LAYOUTS} onChange=${(layout) => onChange({ layout })} />
    <h4>顏色</h4><${Seg} label="顏色依照" value=${o.colorBy} options=${[['auto', '種類'], ...(has.tags || o.colorBy === 'tag' ? [['tag', '標籤']] : []), ['group', '分群'], ['none', '不分']]} onChange=${(colorBy) => onChange({ colorBy })} />
    <h4>大小</h4><${Seg} label="大小依照" value=${o.sizeBy} options=${[['links', '連結數'], ...(has.weight || o.sizeBy === 'weight' ? [['weight', '份量']] : []), ['same', '一樣大']]} onChange=${(sizeBy) => onChange({ sizeBy })} />
    ${depth && html`<h4>範圍</h4><${DepthPicker} value=${o.depth} onChange=${(depth) => onChange({ depth })} />`}
    <div class="gx-togs"><${Toggle} name="名稱" on=${o.labels !== false} onChange=${(labels) => onChange({ labels })} />
      ${has.rel && html`<${Toggle} name="關係名稱" on=${o.showRel} onChange=${(showRel) => onChange({ showRel })} />`}
      ${has.way && html`<${Toggle} name="方向箭頭" on=${o.arrows !== false} onChange=${(arrows) => onChange({ arrows })} />`}
      <${Toggle} name="分群底色" on=${o.hulls} onChange=${(hulls) => onChange({ hulls })} />
      ${has.lone && html`<${Toggle} name="沒有連結的" on=${o.orphans !== false} onChange=${(orphans) => onChange({ orphans })} />`}
      ${has.ghost && html`<${Toggle} name="還沒建立的" on=${o.ghosts !== false} onChange=${(ghosts) => onChange({ ghosts })} />`}</div>
    <${Slide} name="鬆緊" value=${o.spacing} min="0.6" max="2" step="0.1" ends=${['緊', '鬆']} onChange=${(spacing) => onChange({ spacing })} />
    ${o.layout === 'force' && html`<${Slide} name="同群靠攏" value=${o.cluster} min="0" max="1" step="0.1" ends=${['隨意', '集中']} onChange=${(cluster) => onChange({ cluster })} />`}
    <footer><button type="button" class="gx-text" onClick=${() => stage.rearrange()}>重新排列</button><span class="gx-sp"></span><button type="button" class="gx-text" disabled=${busy} onClick=${() => save('png')}>存成 PNG</button><button type="button" class="gx-text" disabled=${busy} onClick=${() => save('svg')}>SVG</button></footer>
    ${note && html`<p class="gx-note" role="alert">${note}</p>`}
  </section>`;
}
export const DepthPicker = ({ value, onChange }) => html`<div class="gx-depth"><${Seg} label="看到幾層以內的連結" value=${value} options=${[[1, '1 層'], [2, '2 層'], [3, '3 層']]} onChange=${onChange} /></div>`;

// ---------- 時間軸 ----------
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
export function TimeBar({ stage, state, scene, onClose }) {
  const c = stage.clock, bars = useMemo(() => c.bars(60), [scene]), top = Math.max(1, ...bars), t = state?.t ?? c.last, span = c.last - c.first || 1, u = Math.max(0, Math.min(1, (t - c.first) / span)), playing = !!state?.playing;
  const toggle = () => { if (c.playing) c.pause(); else c.play(); stage.wake(); }, seek = (e) => { c.pause(); c.set(+e.currentTarget.value); stage.wake(); };
  return html`<div class="gx-time" role="group" aria-label="時間播放" onKeyDown=${stopKeys}>
    <button type="button" class="gx-play" aria-label=${playing ? '暫停' : '播放'} title=${playing ? '暫停' : '播放'} onClick=${toggle}><${Icon} name=${playing ? 'pause' : 'play'} /></button>
    <div class="gx-track"><svg viewBox="0 0 60 10" preserveAspectRatio="none" aria-hidden="true">${bars.map((n, i) => n > 0 && html`<rect key=${i} x=${i + 0.12} width=".76" y=${10 - 2 - (n / top) * 8} height=${2 + (n / top) * 8} class=${(i + 0.5) / 60 <= u ? 'is-past' : ''} />`)}</svg>
      <input type="range" min=${c.first} max=${c.last} step=${span / 1000} value=${t} aria-label="時間" aria-valuetext=${`${day(t)}，${state?.count ?? stage.scene.nodes.length} 個節點`} style=${`--p:${u * 100}%`} onInput=${seek} /></div>
    <p><b>${day(Math.max(c.first, t))}</b><small>${state?.count ?? stage.scene.nodes.length} 個</small></p>
    <button type="button" class="gx-x" title="結束播放" aria-label="結束播放" onClick=${onClose}><${Icon} name="x" /></button>
  </div>`;
}

// ---------- 點選後的卡片 ----------
export function NodeCard({ scene, paints, node, render, onOpen, onGo, onClose, raised, onSize }) {
  const i = scene.at.get(node.id), own = render?.(node), [all, setAll] = useState(false), t = toneAt(paints, i);
  useLayoutEffect(() => { onSize?.(); }, [all]);
  if (render && own == null) return null;
  const links = scene.links[i].map((l) => { const e = scene.edges[l.edge]; return { to: l.to, rel: e.rel, way: !e.directed ? '' : e.a === i ? '到' : '來自' }; }).sort((a, b) => (b.rel ? 1 : 0) - (a.rel ? 1 : 0) || scene.deg[b.to] - scene.deg[a.to]), few = matchMedia('(max-width: 620px)').matches ? 3 : 5, shown = all || links.length <= few + 1 ? links : links.slice(0, few);
  return html`<aside class=${cls('gx-card', raised && 'is-up')} aria-label=${scene.titles[i]} onKeyDown=${stopKeys}>
    <button type="button" class="gx-x" title="關閉" aria-label="關閉" onClick=${onClose}><${Icon} name="x" /></button>
    ${own ?? html`<header>${node.icon ? html`<span class="gx-face" style=${`--c:${t.fill[7]};--e:${t.glyph[7]}`}><${Icon} name=${node.icon} /></span>` : html`<${Dot} scene=${scene} paints=${paints} i=${i} />`}<div><b>${scene.titles[i]}</b><small>${[node.ghost ? '還沒建立' : kindOf(scene, i), scene.deg[i] ? `${scene.deg[i]} 個連結` : '還沒有連結'].filter(Boolean).join('・')}</small></div></header>
    ${links.length > 0 && html`<ul>${shown.map((l, k) => html`<li key=${k}><button type="button" onClick=${() => onGo(l.to)}><${Dot} scene=${scene} paints=${paints} i=${l.to} />${(l.rel || l.way) && html`<em>${l.way === '來自' ? html`<${Icon} name="arrow-left" />` : l.way ? html`<${Icon} name="arrow-right" />` : ''}${l.rel}</em>`}<span>${scene.titles[l.to]}</span></button></li>`)}</ul>`}
    ${(onOpen || links.length > shown.length) && html`<footer>${onOpen && html`<button type="button" class="gx-main" onClick=${() => onOpen(node)}>${node.ghost ? '建立' : '打開'}</button>`}
      ${links.length > shown.length && html`<button type="button" class="gx-text" onClick=${() => setAll(true)}>還有 ${links.length - shown.length} 個</button>`}</footer>`}`}
  </aside>`;
}

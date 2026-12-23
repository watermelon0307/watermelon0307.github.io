// 畫布時間軸：每個物件有出現的時間，拖一下就看它怎麼長出來，也可以錄成影片。
// 播放用另一張只能看的畫布，本來那張完全不動。
import { html, useRef, useState, useEffect, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, dialog, Progress, download, toast, cx } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { createSurface } from '../../canvas/surface.mjs';
import { nodeTypes } from './nodes.mjs';
import { readingOrder } from './doc.mjs';
import { inside } from './session.mjs';
import { nameOf, glyphOf } from './side.mjs';
import { boundsOf } from './make.mjs';

const MOST = 60;
/** 出現的順序：照記下的時間；同一時間的，外框先、再由上到下，線等兩端都在了才出現。together 的跟前一個一起 */
export function stepsOf(doc) {
  const real = doc.nodes.filter((n) => n.type !== 'group' && !n.hidden), rank = new Map(readingOrder(real).map((n, i) => [n.id, i])), deep = (n) => (n.type === 'frame' || n.data?.shape === 'lane' || n.type === 'device' ? 0 : 1), when = (x) => x.born || 0;
  const list = real.sort((a, b) => when(a) - when(b) || deep(a) - deep(b) || rank.get(a.id) - rank.get(b.id)), at = new Map(list.map((n, i) => [n.id, i])), slots = list.map((n) => ({ ids: [n.id], edges: [], n, together: !!n.together }));
  for (const e of doc.edges) { if (e.hidden) continue; const i = Math.max(at.get(e.from.node) ?? 0, at.get(e.to.node) ?? 0); if (slots[i]) slots[i].edges.push(e.id); }
  const out = []; for (const s of slots) { if (s.together && out.length) { out.at(-1).ids.push(...s.ids); out.at(-1).edges.push(...s.edges); } else out.push(s); }
  return out;
}
// 太多步就併在一起，不然影片會很長
export function squeeze(steps, most = MOST) { if (steps.length <= most) return steps; const per = steps.length / most, out = []; steps.forEach((s, i) => { const k = Math.floor(i / per); if (!out[k]) out[k] = { ids: [], edges: [], n: s.n }; out[k].ids.push(...s.ids); out[k].edges.push(...s.edges); }); return out; }

function useReplay(s, host) {
  const ref = useRef(null), doc = useMemo(() => s.surface.getDoc(), []);
  useLayoutEffect(() => { const c = ref.current = createSurface(host.current, { doc: { nodes: doc.nodes, edges: doc.edges }, nodeTypes: nodeTypes({ readOnly: true, shots: s.shots, blob: s.blob, surface: null }), readOnly: true, hotkeys: false, grid: s.grid(), loadImage: (n) => (n.data.blobId ? s.blob(n.data.blobId) : inside(n.data.src)), insets: { top: 70, bottom: 170, left: 16, right: 16 }, label: '重播' }); c.fit(undefined, { ms: 0 }); return () => { c.destroy(); ref.current = null; }; }, []);
  return [ref, doc];
}
function Timeline({ s, close }) {
  const host = useRef(), strip = useRef(), [replay, doc] = useReplay(s, host), [ver, bump] = useState(0), steps = useMemo(() => stepsOf(s.surface.getDoc()), [ver]), [at, set] = useState(steps.length), [on, play] = useState(false), [speed, setSpeed] = useState(1), shown = useRef(null);
  // 只改「這一步和上一步不一樣」的，拖得再快也跟得上
  useEffect(() => {
    const c = replay.current; if (!c) return; const now = new Set(steps.slice(0, at).flatMap((x) => [...x.ids, ...x.edges])), was = shown.current || new Set([...doc.nodes.map((n) => n.id), ...doc.edges.map((e) => e.id)]), patches = [];
    for (const [kind, list] of [['node', doc.nodes], ['edge', doc.edges]]) for (const x of list) { if (x.type === 'group' || x.hidden) continue; if (now.has(x.id) !== was.has(x.id)) patches.push({ op: 'set', kind, id: x.id, value: { hidden: now.has(x.id) ? null : true } }); }
    if (patches.length) c.apply(patches); shown.current = now;
  }, [at, steps]);
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => set((v) => { if (v >= steps.length) { play(false); return v; } return v + 1; }), 620 / speed); return () => clearInterval(t); }, [on, speed, steps.length]);
  useEffect(() => { strip.current?.children[at - 1]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: on ? 'smooth' : 'auto' }); }, [at]);
  const start = () => { if (at >= steps.length) set(0); play(!on); };
  // 調整順序：把時間重新排一次，存回原本那張（不進復原，換回來再按一次就好）
  const move = (d) => { const i = at - 1, j = i + d; if (j < 0 || j >= steps.length) return; const v = steps.slice(); [v[i], v[j]] = [v[j], v[i]]; s.quiet(v.flatMap((x, k) => x.ids.map((id) => ({ op: 'set', kind: 'node', id, value: { born: k + 1 } })))); bump(ver + 1); set(j + 1); };
  const join = () => { const x = steps[at - 1]; if (!x || at < 2) return; s.quiet(x.ids.map((id) => ({ op: 'set', kind: 'node', id, value: { together: true } }))); bump(ver + 1); set(at - 1); }, split = () => { const x = steps[at - 1]; s.quiet(x.ids.slice(1).map((id) => ({ op: 'set', kind: 'node', id, value: { together: null } }))); bump(ver + 1); }, cur = steps[at - 1];
  return html`<div class="cnv-tl cnv-ui" data-cv-keep><div class="cnv-tl-h" ref=${host} /><header><${IconBtn} n="x" label="離開時間軸" onClick=${close} /><b>${at}／${steps.length}</b><span class="sp" /><${Seg} size="s" label="速度" value=${speed} onChange=${setSpeed} options=${[[0.5, '慢'], [1, '一般'], [2, '快']].map(([v, label]) => ({ v, label }))} /><${Btn} size="s" icon="film" onClick=${() => openVideo(s, steps)}>錄成影片</${Btn}></header>
    <footer><div class="cnv-tl-p"><button type="button" class="cnv-round" aria-label=${on ? '暫停' : '播放'} onClick=${start}><${Icon} n=${on ? 'pause' : 'play'} fill size=${18} /></button><input type="range" min="0" max=${steps.length} value=${at} aria-label="時間" onInput=${(e) => { play(false); set(+e.target.value); }} /></div>
      ${!s.readOnly && cur && html`<div class="cnv-tl-e"><span><${Icon} n=${glyphOf(cur.n)} size=${16} />${nameOf(cur.n)}${cur.ids.length > 1 ? ` 等 ${cur.ids.length} 個` : ''}</span><${Btn} size="s" kind="plain" disabled=${at < 2} onClick=${() => move(-1)}>早一點</${Btn}><${Btn} size="s" kind="plain" disabled=${at >= steps.length} onClick=${() => move(1)}>晚一點</${Btn}>${cur.ids.length > 1 ? html`<${Btn} size="s" kind="plain" onClick=${split}>拆開</${Btn}>` : html`<${Btn} size="s" kind="plain" disabled=${at < 2} onClick=${join}>和前一個一起</${Btn}>`}</div>`}
      <div class="cnv-tl-s" ref=${strip}>${steps.slice(0, 400).map((x, i) => html`<button type="button" key=${x.ids[0]} class=${cx(i === at - 1 && 'is-on', i >= at && 'is-later')} title=${nameOf(x.n)} aria-label=${`第 ${i + 1} 步：${nameOf(x.n)}`} onClick=${() => { play(false); set(i + 1); }}><${Icon} n=${glyphOf(x.n)} size=${16} /></button>`)}</div></footer></div>`;
}
export function openTimeline(s) { if (!s.surface.getDoc().nodes.length) { toast('畫布還是空的，先畫一點東西'); return; } s.surface.endEdit(true); s.surface.clear(); s.panel.value = null; s.cover.value = () => html`<${Timeline} s=${s} close=${() => { s.cover.value = null; }} />`; }

// ── 錄影 ──
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export const videoType = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || null);
/** 每一步先畫成一張圖，再照時間淡入淡出錄下來。錄多久就是影片多長 */
export async function recordVideo(s, steps, { width = 1280, seconds = 0.8, onProgress, signal } = {}) {
  const type = videoType(); if (!type) throw new Error('這個瀏覽器不能錄影片，請用新版的 Chrome、Edge 或 Safari');
  const list = squeeze(steps), doc = s.surface.getDoc(), b = boundsOf(doc), pad = 48, host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-4000px;top:0;width:800px;height:600px'; document.body.append(host);
  // 對角兩個看不見的點撐住範圍，每一張圖的大小和位置才會一樣
  const corner = (id, x, y) => ({ id, type: 'shape', x, y, w: 1, h: 1, z: -1e6, data: { shape: 'rect', text: '' }, style: { fill: 'none', stroke: 'none', strokeWidth: 0 } }), edge = (e) => ({ ...e }), c = createSurface(host, { doc: { nodes: [corner('·a', b.x, b.y), corner('·b', b.x + b.w - 1, b.y + b.h - 1), ...doc.nodes], edges: doc.edges.map(edge) }, nodeTypes: nodeTypes({ readOnly: true, shots: s.shots, blob: s.blob, surface: null }), readOnly: true, grid: null, loadImage: (n) => (n.data.blobId ? s.blob(n.data.blobId) : inside(n.data.src)) });
  try {
    const shots = [], ids = ['·a', '·b'], have = new Set(), scale = Math.min(3, width / (b.w + pad * 2)), hide = (on, kind, id) => ({ op: 'set', kind, id, value: { hidden: on ? true : null } });
    c.apply(doc.edges.map((e) => hide(true, 'edge', e.id)));
    for (const [i, st] of list.entries()) { if (signal?.aborted) return null; st.ids.forEach((id) => { ids.push(id); have.add(id); }); c.apply(st.edges.map((id) => hide(false, 'edge', id))); shots.push((await c.exportPNG({ ids, scale, padding: pad })).blob); onProgress?.((i / list.length) * 0.5); }
    const first = await createImageBitmap(shots[0]), W = first.width - (first.width % 2), H = first.height - (first.height % 2), cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d'), rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 }), chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((ok) => { rec.onstop = ok; }); let last = null, next = first, i = 0, t0 = performance.now(); g.drawImage(first, 0, 0); rec.start(500);
    await new Promise((ok) => { const tick = () => { const now = (performance.now() - t0) / 1000, k = Math.min(1, now / Math.min(0.35, seconds / 2)); g.globalAlpha = 1; if (last) g.drawImage(last, 0, 0); g.globalAlpha = last ? k : 1; g.drawImage(next, 0, 0); if (signal?.aborted) return ok(); if (now < (i === shots.length - 1 ? 1.6 : seconds)) return requestAnimationFrame(tick); if (++i >= shots.length) return ok(); onProgress?.(0.5 + (i / shots.length) * 0.5); createImageBitmap(shots[i]).then((bmp) => { last?.close(); last = next; next = bmp; t0 = performance.now(); requestAnimationFrame(tick); }, ok); return undefined; }; requestAnimationFrame(tick); });
    rec.stop(); await done; return signal?.aborted ? null : { blob: new Blob(chunks, { type: type.split(';')[0] }), ext: type.startsWith('video/mp4') ? 'mp4' : 'webm', w: W, h: H, seconds: list.length * seconds + 0.8 };
  } finally { c.destroy(); host.remove(); }
}
function VideoForm({ s, steps, close }) {
  const [o, set] = useState({ width: 1280, seconds: 0.8 }), [p, setP] = useState(null), stop = useRef(null), type = videoType(), n = Math.min(MOST, steps.length); useEffect(() => () => stop.current?.abort(), []);
  const go = async () => { stop.current = new AbortController(); setP(0); try { const v = await recordVideo(s, steps, { ...o, onProgress: setP, signal: stop.current.signal }); if (v) { download(v.blob, `${titleOf(s.obj).replace(/[\\/:*?"<>|]/g, ' ')}.${v.ext}`); toast('影片錄好了', { icon: 'check' }); close(); } } catch (e) { console.error(e); toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '影片沒有錄成功，再試一次', { tone: 'bad' }); } setP(null); };
  if (!type) return html`<div class="cnv-ex"><p class="cnv-hint">這個瀏覽器不能錄影片。請用新版的 Chrome、Edge 或 Safari 打開這張畫布再試。</p></div>`;
  return html`<div class="cnv-ex"><div class="cnv-line"><span>每一步停多久</span><${Seg} size="s" label="每一步停多久" value=${o.seconds} onChange=${(seconds) => set({ ...o, seconds })} options=${[[0.4, '快'], [0.8, '一般'], [1.6, '慢']].map(([v, label]) => ({ v, label }))} /></div><div class="cnv-line"><span>寬度</span><${Seg} size="s" label="寬度" value=${o.width} onChange=${(width) => set({ ...o, width })} options=${[[960, '小'], [1280, '中'], [1920, '大']].map(([v, label]) => ({ v, label }))} /></div><p class="cnv-hint">大約 ${Math.round(n * o.seconds + 1)} 秒的 ${type.startsWith('video/mp4') ? 'MP4' : 'WebM'} 影片${steps.length > MOST ? `，${steps.length} 步會併成 ${MOST} 步` : ''}。錄的時候請停在這一頁。</p>${p !== null && html`<${Progress} value=${p} label="錄影進度" />`}<footer><${Btn} onClick=${() => { stop.current?.abort(); close(); }}>取消</${Btn}><${Btn} kind="primary" icon="film" busy=${p !== null} onClick=${go}>開始錄</${Btn}></footer></div>`;
}
export const openVideo = (s, steps) => dialog(({ close }) => html`<${VideoForm} s=${s} steps=${steps} close=${close} />`, { title: '錄成影片', size: 's' });

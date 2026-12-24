// 世界地圖：一張圖鎖在底下，地點是可以拖的圖釘。位置記在地點自己身上，地點改名、刪掉，圖釘跟著變。
import { html, render, useEffect, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { imageSize, createSurface } from '../../canvas/surface.mjs';
import { Btn, Empty, Icon, IconBtn, Select, confirm, loadCSS, menu, pickFiles, prompt } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { savePhoto } from '../home/life/photo.mjs';
import { lore, loreOf, loreType, saveWork, uid } from './data.mjs';
import { newLore } from './world.mjs';

loadCSS(new URL('../../canvas/canvas.css', import.meta.url).href);
const WIDE = 1600, H = 34, OFF = 17, widthOf = (t) => 40 + [...t].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 8 : 14.5), 0) + 12, isUrl = (s) => /^(https?|data):/.test(s || '');
// 圖釘不跟著地圖縮放：k 是「螢幕上一個像素等於地圖上多少」，框跟著放大，縮到很小也點得到
const pinNode = (l, p, k) => ({ id: l.id, type: 'pin', x: p.x - OFF * k, y: p.y - OFF * k, w: Math.min(260, Math.round(widthOf(l.title))) * k, h: H * k, data: { title: l.title, type: l.type, k } });
function docOf(map, list, k = 1) {
  const h = map.h || Math.round(WIDE * 0.66), base = map.pic ? { id: 'ground', type: 'image', x: 0, y: 0, w: WIDE, h, locked: true, data: isUrl(map.pic) ? { src: map.pic, alt: map.name } : { blobId: map.pic, alt: map.name } } : { id: 'ground', type: 'shape', x: 0, y: 0, w: WIDE, h, locked: true, data: { shape: 'rect' }, style: { fill: 'surface', stroke: 'line-2' } };
  return { nodes: [base, ...list.flatMap((l) => { const p = (l.pins || []).find((x) => x.map === map.id); return p ? [pinNode(l, p, k)] : []; })], edges: [] };
}
const move = (id, map, at, label) => { const l = lore.peek(id); if (!l) return; const rest = (l.pins || []).filter((p) => p.map !== map); lore.save(id, { pins: at ? [...rest, { map, x: Math.round(at.x), y: Math.round(at.y) }] : rest }, { label }); };

export function WorldMap({ w }) {
  const maps = w.work.maps || [], [id, setId] = useState(maps[0]?.id), map = maps.find((m) => m.id === id) || maps[0];
  const add = () => attempt(async () => { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (!f) return null; const pic = await savePhoto(f, { max: 3000 }), size = await imageSize(await blobs.blob(pic.blobId)), m = { id: uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 24) || '地圖', pic: pic.blobId, h: Math.round((WIDE * size.h) / size.w) || 1056 }; saveWork(w.id, { maps: [...maps, m] }, { label: '加地圖' }); setId(m.id); return m; }, (m) => (m?.id ? '地圖放好了' : ''));
  const blank = async () => { const name = await prompt({ title: '空白地圖', placeholder: '潮汐鎮', ok: '建立' }); if (!name?.trim()) return; const m = { id: uid(), name: name.trim(), pic: null, h: 1056 }; saveWork(w.id, { maps: [...maps, m] }, { label: '加地圖' }); setId(m.id); };
  if (!map) return html`<${Empty} icon="map" title="放一張地圖" text="手繪的、掃描的、用別的軟體畫的都可以，地點釘在上面。" action=${html`<${Btn} kind="primary" icon="image-up" onClick=${add}>選圖片</${Btn}><${Btn} kind="plain" onClick=${blank}>先用空白的</${Btn}>`} />`;
  return html`<${Board} key=${map.id} w=${w} map=${map} maps=${maps} pick=${setId} add=${add} blank=${blank} />`;
}
function Board({ w, map, maps, pick, add, blank }) {
  const pane = usePane(), host = useRef(), s = useRef(), scale = useRef(1), list = loreOf(w.id).filter((l) => ['place', 'nation', 'civ', 'group', 'event', 'item'].includes(l.type)), now = useRef(list), [sel, setSel] = useState(null), cur = sel && lore.get(sel); now.current = list;
  useEffect(() => {
    const x = s.current = createSurface(host.current, {
      doc: docOf(map, now.current), label: `${map.name}的地圖`, hotkeys: false, grid: null, snap: false, minZoom: 0.15, maxZoom: 4, blankDrag: 'pan', connect: false, insets: { top: 16, right: 16, bottom: 90, left: 16 }, loadImage: (n) => (n.data.blobId ? blobs.blob(n.data.blobId) : n.data.src),
      nodeTypes: { pin: { label: '地點', resize: 'none', rotate: false, minW: 1, minH: 1, title: (n) => n.data.title, render: (n, el, { selected }) => { render(html`<span class=${'cr-pin t-' + loreType(n.data.type).color + (selected ? ' is-on' : '')} style=${{ '--at': OFF * (n.data.k || 1) + 'px' }}><${Icon} n=${loreType(n.data.type).icon} /><b>${n.data.title}</b></span>`, el); return () => render(null, el); } } },
      onChange: (patches, { label }) => { for (const p of patches) { if (p.kind !== 'node' || p.id === 'ground') continue; if (p.op === 'del') move(p.id, map.id, null, '拿掉圖釘'); else if (p.op === 'set' && ('x' in p.value || 'y' in p.value)) { const n = x.node(p.id); move(p.id, map.id, { x: n.x + OFF * scale.current, y: n.y + OFF * scale.current }, label || '移動圖釘'); } } },
      onView: () => { const k = 1 / x.view.zoom; if (Math.abs(k / scale.current - 1) > 0.02) { scale.current = k; x.setDoc(docOf(map, now.current, k), { keepView: true }); } },
      onSelect: (ids) => setSel(ids.length === 1 && ids[0] !== 'ground' ? ids[0] : null), onOpen: (n) => n.id !== 'ground' && pane.go('#/creator/lore/' + n.id), onBlank: ({ x: px, y: py, clientX, clientY }) => place({ x: clientX, y: clientY }, { x: px, y: py })
    });
    const size = () => host.current?.style.setProperty('--pin', 1 / x.view.zoom), off = x.on('view', size); x.fit(['ground']); size(); return () => { off?.(); x.destroy(); };
  }, []);
  const sig = list.map((l) => { const p = (l.pins || []).find((q) => q.map === map.id); return p ? `${l.id}${l.title}${l.type}${p.x},${p.y}` : ''; }).join('|') + map.h; useEffect(() => { s.current?.setDoc(docOf(map, now.current, scale.current), { keepView: true }); }, [sig]);
  const mid = () => { const r = host.current.getBoundingClientRect(); return s.current.clientToWorld(r.left + r.width / 2, r.top + r.height * 0.42); };
  function place(anchor, at = mid()) { const free = now.current.filter((l) => !(l.pins || []).some((p) => p.map === map.id)); menu(anchor, [...free.slice(0, 30).map((l) => ({ label: l.title, icon: loreType(l.type).icon, run: () => { move(l.id, map.id, at, `把「${l.title}」放上地圖`); s.current.select([l.id]); } })), free.length ? '-' : null, { label: '新的地點', icon: 'plus', run: () => newLore(w.id, 'place', { pins: [{ map: map.id, x: Math.round(at.x), y: Math.round(at.y) }] }) }].filter(Boolean), { title: '放上地圖' }); }
  const drop = async () => { if (await confirm({ title: `拿掉「${map.name}」？`, text: '地點都會留著，只是不再釘在這張圖上。', ok: '拿掉', danger: true })) { saveWork(w.id, { maps: maps.filter((m) => m.id !== map.id) }, { label: '拿掉地圖' }); pick(null); } };
  const more = (e) => menu(e.currentTarget, [{ label: '改名', icon: 'pencil-line', run: async () => { const name = await prompt({ title: '地圖叫什麼', value: map.name }); if (name?.trim()) saveWork(w.id, { maps: maps.map((m) => (m.id === map.id ? { ...m, name: name.trim() } : m)) }); } }, { label: '再加一張圖', icon: 'image-up', run: add }, { label: '加空白地圖', icon: 'square', run: blank }, '-', { label: '拿掉這張', icon: 'trash-2', danger: true, run: drop }]);
  return html`<div class="cr-map"><div class="cr-map-c" ref=${host} /><div class="cr-map-t">${maps.length > 1 ? html`<${Select} size="s" label="地圖" value=${map.id} onChange=${pick} options=${maps.map((m) => ({ v: m.id, label: m.name }))} />` : html`<b>${map.name}</b>`}<${IconBtn} n="maximize" size="s" label="看全部" onClick=${() => s.current.fit(['ground'])} /><${IconBtn} n="ellipsis" size="s" label="地圖選項" onClick=${more} /></div>
    <div class="cr-map-b">${cur ? html`<div class="cr-map-k"><span><b>${cur.title}</b><small>${cur.brief || loreType(cur.type).name}</small></span><${IconBtn} n="map-pin-off" size="s" label="從地圖拿掉" onClick=${() => { move(cur.id, map.id, null, '拿掉圖釘'); setSel(null); }} /><${Btn} size="s" onClick=${() => pane.go('#/creator/lore/' + cur.id)}>打開</${Btn}></div>` : html`<${Btn} kind="primary" icon="map-pin-plus" onClick=${(e) => place(e.currentTarget)}>放一個地點</${Btn}>`}</div></div>`;
}

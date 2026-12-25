// 自由貼：便利貼放在無限畫布上，可以連線、框起來、手寫。
import { html, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { IconBtn, Empty, menu, toast, download, isPhone } from '../../core/ui.mjs';
import { CanvasPane, arrangeMenu, orderMenu } from '../../canvas/pane.mjs';
import * as D from './data.mjs';
import { menuFor } from './view.mjs';

export function Free({ wall, api, open, drop, turn, Dots }) {
  const list = D.onWall(wall), extra = D.wallOf(wall)?.extra, s = useRef(null), cam = useRef(0), doc = useMemo(() => D.docOf(wall, isPhone.peek() ? 2 : 5), [list.map((o) => o.id + o.version).join(), extra]);
  const fresh = (sf, at) => { const v = at || sf.view, l = D.PAPERS[list.length % 6][0]; sf.add({ type: 'sticky', x: v.x - D.SIZE / 2, y: v.y - D.SIZE / 2, w: D.SIZE, h: D.SIZE, data: { text: '' }, style: { fill: D.toneOf(l) + '-soft' } }, { select: true, edit: true }); };
  useEffect(() => { api.current = { add: () => s.current && fresh(s.current), save: async (name) => { if (!s.current) return; const { blob } = await s.current.exportPNG({ scale: 2 }); download(blob, name + '.png'); toast('已存成圖片'); } }; return () => { api.current = null; }; }, [list.length]);
  const is = (id) => store.peek(id)?.kind === 'sticky' ? store.peek(id) : null;
  const sel = (x, sf) => {
    const st = x.ids.map(is).filter(Boolean), one = x.ids.length === 1 && st[0]; if (!x.ids.length) return html`<${IconBtn} n="type" label="寫字在線上" onClick=${() => sf.editLabel(x.edges[0])} /><${IconBtn} n="arrow-left-right" label="換方向" onClick=${() => sf.reverseEdges()} /><${IconBtn} n="trash" label="刪除" onClick=${() => sf.remove()} />`;
    return html`${st.length > 0 && html`<${Dots} value=${one ? one.style : ''} onPick=${(v) => D.paint(st.map((o) => o.id), v)} /><hr />`}${one && html`<${IconBtn} n="square-pen" label="打開" onClick=${() => open(one.id)} />`}${x.ids.length > 1 && html`<${IconBtn} n="layout-grid" label="整理" onClick=${(e) => menu(e.currentTarget, arrangeMenu(sf))} />`}${!isPhone.value && html`<${IconBtn} n="copy-plus" label="再來一張" onClick=${() => sf.duplicate()} />`}<${IconBtn} n="trash" label="撕掉" onClick=${() => { const n = x.ids.length; sf.remove(); toast(n > 1 ? `撕掉 ${n} 張` : '撕掉了', { undo: true, icon: 'trash' }); }} /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, one ? [...menuFor(one, open).slice(0, -1), '-', { label: '再來一張', icon: 'copy-plus', run: () => sf.duplicate() }, ...orderMenu(sf)] : orderMenu(sf))} />`;
  };
  const ctx = (e, sf) => { const o = e.node && is(e.node.id), at = { x: e.clientX, y: e.clientY }; if (o && e.ids.length < 2) return menu(at, menuFor(o, open), { title: D.headOf(o) }); if (e.ids.length) return menu(at, [...arrangeMenu(sf), '-', ...orderMenu(sf), '-', { label: '撕掉', icon: 'trash', danger: true, run: () => sf.remove() }]); menu(at, [{ label: '貼一張', icon: 'plus', run: () => fresh(sf, e) }, { label: '貼上', icon: 'clipboard', run: () => sf.paste() }, { label: '全部排整齊', icon: 'layout-grid', run: () => sf.tidy('grid') }, { label: '看全部', icon: 'maximize', run: () => sf.fit() }]); };
  const text = async (d, at) => { const t = d.getData('text/plain')?.trim(); if (!t) return; store.tx('貼上便利貼', () => t.split(/\n{2,}/).slice(0, 40).forEach((p, i) => D.stick(p.trim(), { wallId: wall, x: at.x + (i % 5) * (D.SIZE + D.GAP), y: at.y + Math.floor(i / 5) * (D.SIZE + D.GAP) }))); };
  return html`<${CanvasPane} label=${`便利貼牆：${D.wallName(wall)}`} doc=${doc} tools=${['select', 'sticky', 'pen', 'link', 'frame', 'text']} api=${s} save=${(next, { patches, label }) => D.saveDoc(wall, next, patches, label)} addSticky=${fresh} onBlank=${(e, sf) => fresh(sf, e)} sel=${sel} onContext=${ctx} onDrop=${text}
    onView=${(v) => { clearTimeout(cam.current); cam.current = setTimeout(() => D.saveView(wall, v), 400); }} more=${(sf) => [{ label: '全部排整齊', icon: 'layout-grid', run: () => { sf.clear(); sf.tidy('grid'); } }, { label: '看全部', icon: 'maximize', run: () => sf.fit() }, { label: '匯出成圖片', icon: 'download', run: () => api.current.save(D.wallName(wall)) }]}>
    ${!list.length && !extra?.nodes?.length && html`<div class="cvp-none"><${Empty} small icon="sticky-note" title="點兩下空白處貼一張" /></div>`}</${CanvasPane}>`;
}

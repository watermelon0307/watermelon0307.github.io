// 作品裡的角色：一牆立繪，或一張關係圖。關係圖照章節看，好感怎麼變看得出來。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { GraphView } from '../../graph/view.mjs';
import { Btn, Empty, Icon, Seg, toast } from '../../core/ui.mjs';
import { bondAt, bondsOf, castOf, chaptersOf, roleName, workUrl } from './data.mjs';
import { CastGrid } from './who-list.mjs';
import { Portrait, artImage } from './portrait.mjs';
import { toneOf } from './kit.mjs';
import { WorkPage } from './work.mjs';
import { addWho, editBond } from './who-edit.mjs';

const lineColor = (v) => (v === null ? undefined : v >= 40 ? '#d9717c' : v > 0 ? '#d9a08a' : v === 0 ? undefined : v > -40 ? '#8fa6bd' : '#5d7da3');
export function CastTab({ w, path }) {
  const pane = usePane(), cast = castOf(w.id), graph = path[0] === 'bonds', add = async () => { const p = await addWho({ workId: w.id }); if (p) pane.go('#/creator/who/' + p.id); };
  return html`<${WorkPage} w=${w} tab="who" flush=${graph} wide=${graph} class=${graph ? 'cr-net' : ''} actions=${html`<${Btn} icon="plus" onClick=${graph ? () => editBond({ w }) : add}>${graph ? '加關係' : '加角色'}</${Btn}>`}>
    ${cast.length > 1 && html`<div class="cr-switch"><${Seg} size="s" label="看法" value=${graph ? 'bonds' : ''} onChange=${(v) => pane.go(workUrl(w.id, 'who') + (v ? '/' + v : ''), { replace: true })} options=${[{ v: '', label: '立繪', icon: 'layout-grid' }, { v: 'bonds', label: '關係圖', icon: 'waypoints' }]} /></div>`}
    ${graph ? html`<${Net} w=${w} cast=${cast} />` : cast.length ? html`<${CastGrid} list=${cast} onAdd=${add} />` : html`<${Empty} icon="user-round" title="還沒有角色" text="先取一個名字，其他想到再補。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>加角色</${Btn}>`} />`}</${WorkPage}>`;
}
/** 圖上每個人的臉。改了立繪會重新載；載不到就用圖示 */
function useFaces(cast) {
  const [faces, set] = useState(() => new Map()), sig = cast.map((p) => p.id + p.raw?.updatedAt).join('|');
  useEffect(() => { let on = true; Promise.all(cast.map(async (p) => [p.id, await Promise.resolve(artImage(p, { crop: 'face' })).catch(() => null)])).then((list) => on && set(new Map(list.filter(([, img]) => img)))); return () => { on = false; }; }, [sig]);
  return faces;
}
function Net({ w, cast }) {
  const pane = usePane(), chapters = chaptersOf(w), [ch, setCh] = useState(chapters.at(-1)?.id || ''), at = chapters.some((c) => c.id === ch) ? ch : chapters.at(-1)?.id, ref = useRef(), bonds = bondsOf(cast), key = 'creator.net.' + w.id, faces = useFaces(cast);
  const { nodes, edges } = useMemo(() => ({
    nodes: cast.map((p) => ({ id: p.id, title: p.title, kind: roleName(p.role) || '角色', color: toneOf(p, undefined), icon: 'user-round', picture: faces.get(p.id), aliases: p.aliases })),
    edges: bonds.map((b) => { const now = bondAt(b, at, chapters); return { from: b.from, to: b.to, rel: now.rel + (now.v === null ? '' : ` ${now.v > 0 ? '+' : ''}${now.v}`), directed: true, weight: now.v === null ? 1 : 1 + Math.abs(now.v) / 34, color: lineColor(now.v) }; })
  }), [cast, at, chapters, faces]);
  const options = useMemo(() => ({ colorBy: 'auto', layout: 'force', showRel: true, arrows: true, tools: pane.size === 'narrow' ? ['card', 'options'] : ['zoom', 'card', 'options'], positions: settings.peek(key) || undefined, spacing: 2, sizeBy: 'same', dragPins: true }), [key, pane.size === 'narrow']);
  const card = (n) => { const p = cast.find((x) => x.id === n.id); if (!p) return null; const own = bonds.filter((b) => b.from === p.id || b.to === p.id); return html`<div class="cr-netcard"><a href=${'#/creator/who/' + p.id}><${Portrait} p=${p} crop="face" /><b>${p.title}</b></a><ul>${own.map((b) => { const other = cast.find((x) => x.id === (b.from === p.id ? b.to : b.from)), now = bondAt(b, at, chapters); return html`<li key=${b.key}><button type="button" onClick=${() => editBond({ w, bond: b })}><span>${other?.title}</span><small>${b.from === p.id ? now.rel : b.back || now.rel}</small>${now.v !== null && html`<em class=${now.v < 0 ? 'is-cold' : ''}>${now.v > 0 ? '+' : ''}${now.v}</em>`}</button></li>`; })}</ul><${Btn} size="s" kind="plain" icon="plus" onClick=${() => editBond({ w, from: p.id })}>加關係</${Btn}></div>`; };
  return html`<div class="cr-netbox"><${GraphView} nodes=${nodes} edges=${edges} options=${options} handle=${ref} label=${`${w.title} 的角色關係圖`} renderCard=${card} onOpen=${(n) => pane.go('#/creator/who/' + n.id)} onLayout=${(pos) => settings.set(key, pos)} onEdge=${(e) => { const b = bonds.find((x) => x.from === e.from && x.to === e.to) || bonds.find((x) => x.from === e.to && x.to === e.from); if (b) editBond({ w, bond: b }); else toast('這條線的資料不見了，重新整理看看', { tone: 'warn' }); }} />
    ${chapters.length > 1 && html`<div class="cr-chapters" role="radiogroup" aria-label="看哪一章">${chapters.map((c) => html`<button type="button" key=${c.id} role="radio" aria-checked=${c.id === at} onClick=${() => setCh(c.id)}><i />${c.name}</button>`)}</div>`}${!bonds.length && html`<p class="cr-nethint"><${Icon} n="waypoints" />還沒有關係。點一個角色，再按「加關係」。</p>`}</div>`;
}

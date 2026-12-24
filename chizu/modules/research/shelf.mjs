// 來源：清單、時間軸、來源和主張怎麼連在一起的關係圖。
import { html, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Seg, Empty, Spinner, menu, toast, useAsync } from '../../core/ui.mjs';
import { sourcesOf, evidenceOf, outOfRoom, shortOf, STANCE } from './data.mjs';
import { TYPES } from './cite/cite.mjs';
import { SourceRow } from './parts.mjs';
import { ByEvent, ByPick, BySource, timeBy } from './timeline.mjs';
import { openAdd, openSource } from './add.mjs';

export function Shelf({ room, query }) {
  const pane = usePane(), list = sourcesOf(room.id), ev = evidenceOf(room.id), saved = settings.get('research.shelf', 'list'), view = query.view || saved, by = query.view === 'time' && query.by !== 'source' ? 'event' : timeBy(room), to = (v, more = '') => { settings.set('research.shelf', v); if (query.view) pane.go(`#/research/${room.id}/sources${more}`, { replace: true }); }, n = (s) => ev.filter((e) => e.sourceId === s.id).length; useEffect(() => { if (query.add) { pane.go(`#/research/${room.id}/sources`, { replace: true }); openAdd({ roomId: room.id }); } }, [query.add]);
  // 還沒有來源時先講這一件；時間軸可以自己記，所以記過事件、或就是來看時間軸的，照樣打開
  if (!list.length && !room.events?.length && query.view !== 'time') return html`<${Empty} icon="book-plus" title="還沒有來源" text="貼上 DOI、ISBN 或網址，或從剪藏、書架裡挑。" action=${html`<div class="rs-evs"><${Btn} kind="primary" onClick=${() => openAdd({ roomId: room.id })}>加來源</${Btn}><${Btn} kind="plain" onClick=${() => pane.go(`#/research/${room.id}/sources?view=time`, { replace: true })}>先排時間軸</${Btn}></div>`} />`;
  return html`<div class="rs-bar">${view === 'time' ? html`<${ByPick} value=${by} onChange=${() => query.view && to('time')} />` : html`<small>${list.length} 個來源</small>`}<span class="sp" /><${Seg} size="s" label="怎麼看" value=${view} onChange=${(v) => to(v)} options=${[{ v: 'list', icon: 'list', title: '清單' }, { v: 'time', icon: 'chart-gantt', title: '時間軸' }, { v: 'net', icon: 'share-2', title: '關係圖' }]} /></div>
    ${view === 'time' ? (by === 'event' ? html`<${ByEvent} room=${room} query=${query} />` : html`<${BySource} room=${room} list=${list} ev=${ev} />`) : !list.length ? html`<${Empty} small icon="book-plus" title="還沒有來源" action=${html`<${Btn} onClick=${() => openAdd({ roomId: room.id })}>加來源</${Btn}>`} />` : view === 'net' ? html`<${Net} room=${room} list=${list} ev=${ev} />` : html`<div class="rs-list">${list.map((s) => html`<${SourceRow} key=${s.id} s=${s} n=${n(s)} href=${`#/research/s/${s.id}?room=${room.id}`} end=${html`<${IconBtn} n="dots-three" label=${`《${s.title}》的更多`} onClick=${(e) => menu(e.currentTarget, [{ label: '編輯…', icon: 'pencil', run: () => openSource(s) }, { label: '從這個題目拿掉', icon: 'x', run: () => { outOfRoom(s.id, room.id); toast('拿掉了，文獻庫裡還有', { undo: true }); } }], { title: s.title })} />`} />`)}</div>`}`;
}
function Net({ room, list, ev }) {
  const pane = usePane(), [m, err, again] = useAsync(() => import('../../graph/view.mjs'), []), tone = { for: 'var(--ok)', against: 'var(--bad)', part: 'var(--warn)' }; if (err) return html`<${Empty} small icon="wifi-off" title="關係圖沒有載入" action=${html`<${Btn} size="s" onClick=${again}>再試一次</${Btn}>`} />`; if (!m) return html`<div class="rs-net"><${Spinner} /></div>`;
  const used = new Set(ev.filter((e) => e.claimId).map((e) => e.claimId)), nodes = [...list.map((s) => ({ id: s.id, title: shortOf(s), kind: '來源', icon: TYPES[s.type][1], color: 'var(--sea)' })), ...(room.claims || []).filter((c) => used.has(c.id)).map((c) => ({ id: c.id, title: c.text.slice(0, 22), kind: '主張', icon: 'message-square-quote', color: 'var(--cheese)', weight: 2 }))];
  const seen = new Set(), edges = [...ev.filter((e) => e.claimId && !seen.has(e.sourceId + e.claimId + e.stance) && seen.add(e.sourceId + e.claimId + e.stance)).map((e) => ({ from: e.sourceId, to: e.claimId, rel: STANCE[e.stance].name, color: tone[e.stance], directed: true })), ...list.flatMap((s) => (s.cites || []).filter((x) => list.some((o) => o.id === x)).map((x) => ({ from: s.id, to: x, rel: '引用', directed: true })))];
  return html`<div class="rs-net"><${m.GraphView} nodes=${nodes} edges=${edges} options=${{ colorBy: 'auto', layout: 'force', embed: true, tools: ['zoom', 'card'], labelScale: 3 }} label="文獻關係圖" onOpen=${(x) => pane.go(list.some((s) => s.id === x.id) ? `#/research/s/${x.id}?room=${room.id}` : `#/research/${room.id}/evidence`)} /></div>${edges.length ? html`<p class="rs-key"><span><i class="is-s" />來源</span><span><i class="is-c" />主張</span>${Object.entries(STANCE).map(([k, v]) => html`<span key=${k} class=${'t-' + v.tone}><i class="is-l" />${v.name}</span>`)}</p>` : html`<p class="rs-dim">把摘錄掛到主張，或在來源裡記下它引用了誰，線就會連起來。</p>`}`;
}

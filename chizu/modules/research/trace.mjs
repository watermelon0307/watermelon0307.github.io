// 溯源：一則內容的資料從哪裡來、又被誰用到。只照真的有的連結和引用畫，不猜。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf, routeOf, kindInfo, iconOf } from '../../core/registry.mjs';
import { Page, Btn, Icon, Empty, pickObject } from '../../core/ui.mjs';
import { hostOf } from '../clipper/url.mjs';
import { quotesOf, rooms } from './data.mjs';
import { noteFlow } from './follow.mjs';

const OUTLINK = /\]\((https?:\/\/[^)\s]+)/g, INSIDE = /#\/(?:research\/s|clipper|notes|reader|pdf|bookmarks\?at=)\/?([\w-]+_[\w-]+)/g;
/** → { up:[{ id?, url?, title, how }], down:[…] } */
export function traceOf(o) {
  const up = new Map(), down = new Map(), put = (m, key, v) => { if (key && key !== o.id && !m.has(key)) m.set(key, v); }, obj = (m, id, how) => { const x = store.peek(id); if (x && !x.deletedAt && !store.veiled(x) && routeOf(x)) put(m, id, { id, title: titleOf(x), kind: x.kind, how }); }, web = (url, how) => put(up, url, { url, title: hostOf(url), how }), body = JSON.stringify([o.blocks || '', o.content || '', o.note || '']);
  if (o.from) obj(up, o.from, '內容來自'); if (o.kind === 'source') { for (const id of o.cites || []) obj(up, id, '引用了'); if (o.url) web(o.url, '原文'); else if (o.doi) web('https://doi.org/' + o.doi, '原文'); } if (o.kind === 'webclip' && o.url) web(o.url, '剪自'); for (const m of body.matchAll(INSIDE)) obj(up, m[1], '文中引用'); for (const m of body.matchAll(OUTLINK)) web(m[1], '文中連結'); for (const l of o.links || []) if (/來源|引用|出處|參考|改寫/.test(l.rel || '')) obj(up, l.to, l.rel);
  for (const x of store.all('source')) if (x.from === o.id || x.cites?.includes(o.id)) obj(down, x.id, x.from === o.id ? '當成來源' : '引用它的文獻'); if (o.kind === 'source') { for (const r of rooms()) if (o.rooms?.includes(r.id)) obj(down, r.id, quotesOf(o.id).some((e) => e.roomId === r.id && e.claimId) ? '當證據' : '題目'); } for (const l of store.linksOf(o.id)) if (l.dir === 'in') obj(down, l.id, l.rel || '連到它'); for (const n of store.all('note')) if (n.id !== o.id && JSON.stringify(n.blocks || '').includes(o.id)) obj(down, n.id, '文中引用'); return { up: [...up.values()], down: [...down.values()] };
}
export function Trace({ id }) {
  const pane = usePane(), o = id && store.get(id), pick = async (e) => { const x = await pickObject(e.currentTarget, { title: '看哪一則內容' }); if (x) pane.go('#/research/trace/' + x.id, { replace: true }); }, t = o && !o.deletedAt ? traceOf(o) : null, row = (x) => (x.url ? html`<a class="rs-tr-i" key=${x.url} href=${x.url} target="_blank" rel="noopener noreferrer"><${Icon} n="globe" /><span><b>${x.title}</b><small>${x.how}</small></span><${Icon} n="arrow-up-right" /></a>` : html`<div class="rs-tr-i" key=${x.id}><a href=${'#/research/trace/' + x.id}><${Icon} n=${iconOf(store.peek(x.id))} /><span><b>${x.title}</b><small>${x.how}・${kindInfo(x.kind).name}</small></span></a><a class="rs-tr-go" href=${routeOf(store.peek(x.id))} aria-label=${`打開「${x.title}」`}><${Icon} n="arrow-right" /></a></div>`);
  return html`<${Page} title="從哪裡來" back=${true} class="rs-trace" actions=${o && html`<${Btn} kind="plain" onClick=${pick}>換一則</${Btn}>`}>${!t ? html`<${Empty} icon="waypoints" title="看一則內容的來龍去脈" text="它引用了哪些資料、那些資料又是從哪裡來的、還有誰用到它。" action=${html`<${Btn} kind="primary" onClick=${pick}>選一則內容</${Btn}>`} />` : html`
    <section><h2>它的資料來自</h2>${t.up.length ? t.up.map(row) : html`<p class="rs-dim">沒有記下來源。可能是自己寫的，也可能是忘了附上。</p>`}</section><div class="rs-tr-me"><${Icon} n=${iconOf(o)} /><b>${titleOf(o)}</b></div><section><h2>用到它的</h2>${t.down.length ? t.down.map(row) : html`<p class="rs-dim">還沒有別的內容用到它。</p>`}</section>${o.kind === 'note' && html`<${Btn} icon="bell" onClick=${() => noteFlow(o)}>這則筆記改了就通知我</${Btn}>`}`}</${Page}>`;
}

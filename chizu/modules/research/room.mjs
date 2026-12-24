// 一間研究室：問題 → 來源 → 筆記 → 證據 → 結論。這個檔是外框和「問題」那一頁。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Area, Empty, EditText, menu, toast } from '../../core/ui.mjs';
import { statOf, nextOf, look } from './data.mjs';
import { roomMenu, roomExport } from './home.mjs';
import { Shelf } from './shelf.mjs';
import { Notebook } from './notebook.mjs';
import { Evidence } from './evidence.mjs';
import { Result, lackOf, mindToNote } from './result.mjs';
import { openAdd } from './add.mjs';
import { addFeed, checkFeeds, dropFeed, keepItem, seeFeed, rssFlow } from './follow.mjs';

const TABS = [['', '問題'], ['sources', '來源'], ['notes', '筆記'], ['evidence', '證據'], ['result', '結論']];
export function Room({ id, tab, query }) {
  const pane = usePane(), r = look(id); if (!r || r.kind !== 'research' || r.deletedAt) return html`<${Page} title="找不到" back=${() => pane.go('#/research')}><${Empty} icon="flask" title="這個題目不在了" text="可能刪掉了，到垃圾桶看看。" action=${html`<${Btn} onClick=${() => pane.go('#/research')}>看全部的題目</${Btn}>`} /></${Page}>`;
  const to = (t) => pane.go(`#/research/${id}${t ? '/' + t : ''}`, { replace: true }), mind = async () => { try { pane.go('#/notes/' + (await mindToNote(r)).id); } catch (e) { toast(e.message, { tone: 'bad' }); } }, more = () => [!lackOf(r) && { label: '變成心智圖', icon: 'network', run: mind }, ...roomExport(r), '-', ...roomMenu(r, () => pane.go('#/research', { replace: true }))];
  return html`<${Page} class=${'rs-page is-' + (tab || 'ask')} title=${tab ? html`<h1 class="rs-t1">${r.title}</h1>` : ' '} back=${() => pane.go('#/research')} actions=${tab === 'sources' && html`<${IconBtn} n="plus" label="加來源" onClick=${() => openAdd({ roomId: id })} />`} more=${more} tabs=${html`<${Seg} block label="研究的步驟" value=${tab} onChange=${to} options=${TABS.map(([v, label]) => ({ v, label }))} />`}>
    ${tab === 'sources' ? html`<${Shelf} room=${r} query=${query} />` : tab === 'notes' ? html`<${Notebook} room=${r} query=${query} />` : tab === 'evidence' ? html`<${Evidence} room=${r} query=${query} />` : tab === 'result' ? html`<${Result} room=${r} />` : html`<${Ask} room=${r} />`}</${Page}>`;
}
function Ask({ room: r }) {
  const s = statOf(r), next = nextOf(r), base = '#/research/' + r.id, steps = [['來源', s.sources, '/sources'], ['摘錄', s.quotes, '/notes?loose=1'], ['主張', s.claims, '/evidence'], ['結論', r.conclusion ? '寫了' : '', '/result']];
  return html`<div class="rs-ask"><${EditText} tag="h2" class="rs-q" multiline value=${r.title} onSave=${(v) => v && store.update(r.id, { title: v }, { label: '改題目' })} />
    <${Area} class="rs-why" rows=${2} value=${r.why} aria-label="為什麼想知道" placeholder="為什麼想知道、範圍到哪裡、已經知道什麼" onInput=${(v) => store.update(r.id, { why: v }, { label: '改背景', merge: 'why-' + r.id })} />
    <nav class="rs-path" aria-label="做到哪裡">${steps.map(([l, n, to]) => html`<a key=${l} href=${base + to} class=${n ? 'is-on' : ''}><b>${n || '—'}</b><span>${l}</span></a>`)}</nav>
    ${next.length > 0 && html`<section class="rs-sec"><h3>接下來</h3>${next.map((x) => html`<a key=${x.text} class="rs-next" href=${x.to}><${Icon} n=${x.icon} /><span>${x.text}</span><${Icon} n="caret-right" /></a>`)}</section>`}
    <${Feeds} room=${r} /></div>`;
}
function Feeds({ room: r }) {
  const [busy, setBusy] = useState(false), list = r.feeds || [], look = async () => { setBusy(true); const x = await checkFeeds(r.id); setBusy(false); toast(x.failed.length ? `${x.failed[0].title}：${x.failed[0].why}` : x.fresh ? `有 ${x.fresh} 則新的` : '沒有新的', { icon: x.failed.length ? 'warning' : 'rss', tone: x.failed.length ? 'warn' : undefined, ms: x.failed.length ? 6000 : 2600 }); };
  return html`<section class="rs-sec"><h3>追蹤<span class="sp" />${list.length > 0 && html`<${Btn} size="s" kind="plain" busy=${busy} onClick=${look}>看看有沒有新的</${Btn}>`}<${IconBtn} n="plus" size="s" label="加一個要追蹤的" onClick=${() => addFeed(r.id)} /></h3>
    ${!list.length && html`<p class="rs-dim">期刊、部落格有新文章時，會出現在這裡。</p>`}
    ${list.map((f) => { const fresh = (f.items || []).filter((x) => !x.seen); return html`<div class="rs-feed" key=${f.id}><div class="rs-feed-h"><${Icon} n="rss" /><span><b>${f.title}</b><small>${f.at ? `${fmtAgo(f.at)}看過${fresh.length ? `・${fresh.length} 則新的` : ''}` : '還沒看過'}</small></span><${IconBtn} n="dots-three" size="s" label=${`「${f.title}」的更多`} onClick=${(e) => menu(e.currentTarget, [{ label: '有新的就通知我', icon: 'bell', run: () => rssFlow(f) }, fresh.length > 0 && { label: '都看過了', icon: 'check', run: () => seeFeed(r.id, f.id) }, { label: '不再追蹤', icon: 'x', danger: true, run: () => dropFeed(r.id, f.id) }])} /></div>
      ${fresh.slice(0, 8).map((x) => html`<div class="rs-item" key=${x.id}><a href=${x.link} target="_blank" rel="noopener noreferrer"><b>${x.title}</b><small>${[x.author, x.at && fmtAgo(x.at)].filter(Boolean).join('・')}</small></a><${Btn} size="s" onClick=${() => keepItem(r.id, f.id, x)}>加成來源</${Btn}></div>`)}</div>`; })}</section>`;
}


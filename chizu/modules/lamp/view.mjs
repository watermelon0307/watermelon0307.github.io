// 閱讀燈的入口：挑一樣東西來讀。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, Icon, Search, Empty, Area, Section, sheet, toast, useMore, useAsync, loadCSS } from '../../core/ui.mjs';
import { shelfBooks, percent, readable, bareName, FORMATS } from '../reader/data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const read = () => import('./read.mjs');
export default function Lamp({ path = [], query }) {
  const [m, err, again] = useAsync(() => (path[0] === 'read' ? read() : null), [path[0]]); if (path[0] !== 'read') return html`<${Home} />`; if (err) return html`<div class="lp-wait"><${Empty} icon="cloud-off" title="這一頁還沒下載到" text="連上網路後再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} /></div>`; return m ? html`<${m.default} query=${query || {}} />` : null;
}
/** 貼上的文字只留在這台裝置，重新整理還在 */
async function readText(text) { await db.kvSet('lamp.text', { text, title: text.trim().split('\n')[0].slice(0, 24) }); go('#/lamp/read?text=' + Date.now().toString(36)); }
export async function pasteIn(clipboard = false) {
  let had = ''; if (clipboard) { try { had = (await navigator.clipboard.readText()).trim(); } catch { /* 沒有權限就讓人自己貼 */ } if (had) return readText(had); }
  const t = await sheet(({ close }) => html`<${Paste} close=${close} />`, { title: '貼一段文字', size: 'm' }).done; if (t) await readText(t);
}
function Paste({ close }) { const [t, set] = useState(''); return html`<div class="lp-paste"><${Area} rows=${9} value=${t} onInput=${set} placeholder="把文章貼在這裡" aria-label="文字" auto /><${Btn} kind="primary" block disabled=${!t.trim()} onClick=${() => close(t.trim())}>開始讀</${Btn}></div>`; }

/** 最近的書、筆記、存下來的網頁，照最後動過的時間排 */
function things() {
  const taken = new Set(), out = []; for (const b of shelfBooks()) { if (b.refId) taken.add(b.refId); out.push({ id: b.id, o: b, at: b.readAt || b.createdAt, icon: b.format === 'pdf' ? 'file-pdf' : 'book-open', sub: [FORMATS[b.format], percent(b) > 0 && `讀到 ${percent(b)}%`] }); }
  for (const n of store.all('note', { archived: false })) if (!taken.has(n.id) && !n.secret && (n.words > 40 || String(n.excerpt || n.text || '').length > 60 || (Array.isArray(n.blocks) && n.blocks.length > 2))) out.push({ id: n.id, o: n, at: n.updatedAt, icon: 'file-text', sub: ['筆記', fmtAgo(n.updatedAt)] });
  for (const kind of ['webclip', 'page', 'clip', 'link', 'bookmark', 'article']) for (const p of store.all(kind)) if (!taken.has(p.id) && readable(p)) out.push({ id: p.id, o: p, at: p.updatedAt, icon: 'globe', sub: [kindInfo(kind)?.name || '網頁', fmtAgo(p.updatedAt)] }); return out.filter((x) => !store.veiled(x.o)).sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1));
}
function Home() {
  const [q, setQ] = useState(''), all = things(), list = all.filter((x) => has([titleOf(x.o), x.o.author, ...(x.o.tags || [])], q)), [n, more] = useMore(list.length, 30), last = settings.get('lamp.last', null), again = !q && last && all.find((x) => x.id === last), paste = html`<${Btn} kind=${all.length ? 'soft' : 'primary'} icon="clipboard-paste" onClick=${() => pasteIn()}>貼一段文字</${Btn}>`;
  if (!all.length) return html`<${Page} title="閱讀燈"><${Empty} icon="lamp" title="一次只看一小段" text="其他的字先暗下來。書架上的書、筆記都能這樣讀，也可以貼一段文字。" action=${html`${paste}<${Btn} kind="plain" onClick=${() => go('#/reader')}>去書架加書</${Btn}>`} /></${Page}>`;
  const row = (x) => html`<a key=${x.id} class="lp-row" href=${`#/lamp/read?id=${x.id}`}><${Icon} n=${x.icon} /><span><b>${bareName(titleOf(x.o))}</b><small>${x.sub.filter(Boolean).join('・')}</small></span></a>`;
  return html`<${Page} title="閱讀燈" actions=${paste}><div class="lp-home">${again && html`<a class="lp-now" href=${`#/lamp/read?id=${again.id}`}><${Icon} n="lamp" /><span><small>接著讀</small><b>${titleOf(again.o)}</b></span><${Icon} n="arrow-right" /></a>`}
    ${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找書、筆記、網頁" />`}<${Section} title="挑一樣來讀">${list.length ? html`<div class="lp-rows">${list.slice(0, n).map(row)}</div>${more}` : html`<${Empty} small icon="search" title=${`沒有「${q}」`} />`}</${Section}></div></${Page}>`;
}

// 閱讀：書架、摘句、紀錄三頁，加上閱讀畫面與實驗室。
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { Seg, Btn, Empty, useAsync } from '../../core/ui.mjs';
import { bookFor, sweepPacks } from './data.mjs';
import Shelf from './shelf.mjs';
const lazy = { read: () => import('./read.mjs'), log: () => import('./log.mjs'), quotes: () => import('./quotes.mjs'), lab: () => import('./lab.mjs') };
let swept = false;
/** 用到才載入的那幾頁 */
function Lazy({ load, ...p }) { const [m, err, again] = useAsync(load, [load]); if (err) return html`<${Empty} icon="cloud-off" title="這一頁還沒下載到" text="連上網路後再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />`; return m ? html`<${m.default} ...${p} />` : null; }

export default function ReaderHome({ path = [], query }) {
  const [at, sub] = path, q = query || {}; useEffect(() => { if (!swept) { swept = true; setTimeout(() => sweepPacks().catch(() => {}), 4000); } }, []);
  const tabs = html`<${Seg} label="閱讀" value=${at || 'shelf'} onChange=${(v) => go('#/reader' + (v === 'shelf' ? '' : '/' + v), { replace: true })} options=${[{ v: 'shelf', label: '書架' }, { v: 'quotes', label: '摘句' }, { v: 'log', label: '紀錄' }]} />`;
  if (!at) return html`<${Shelf} tabs=${tabs} />`; if (at === 'log' || at === 'quotes') return html`<${Lazy} key=${at} load=${lazy[at]} tabs=${tabs} />`; if (at === 'lab') return html`<${Lazy} key="lab" load=${lazy.lab} id=${sub} query=${q} />`;
  return html`<${Open} id=${at} query=${q} />`;
}
/** 編號可能是書，也可能是一篇筆記或網頁：後者先替它開一筆，才記得讀到哪 */
function Open({ id, query }) {
  const o = store.get(id), book = o?.kind === 'book' && !o.deletedAt ? o : null;
  useEffect(() => { if (book?.format === 'pdf') go('#/pdf/' + id, { replace: true }); else if (o && !book && !o.deletedAt) { const b = bookFor(id); if (b) go('#/reader/' + b.id, { replace: true }); } }, [id, book?.format]);
  if (!o || o.deletedAt) return html`<div class="rd-wait"><${Empty} icon="book-open" title="找不到這本書" text="可能已經刪掉了，看看垃圾桶。" action=${html`<${Btn} kind="soft" onClick=${() => go('#/reader')}>回書架</${Btn}><${Btn} kind="plain" onClick=${() => go('#/trash')}>垃圾桶</${Btn}>`} /></div>`;
  return book && book.format !== 'pdf' ? html`<${Lazy} key=${id} load=${lazy.read} id=${id} query=${query} />` : null;
}

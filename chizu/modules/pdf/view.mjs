// PDF 工作室的入口：首頁、看一份、整理頁面。
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Empty, useAsync } from '../../core/ui.mjs';
import Home from './home.mjs';
const lazy = { view: () => import('./viewer.mjs'), pages: () => import('./organize.mjs') };
function Lazy({ load, ...p }) { const [m, err, again] = useAsync(load, [load]); if (err) return html`<div class="pf-wait"><${Empty} icon="cloud-off" title="這一頁還沒下載到" text="連上網路後再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} /></div>`; return m ? html`<${m.default} ...${p} />` : null; }
export default function PdfHome({ path = [], query }) {
  const [id, sub] = path, b = id && store.get(id), ok = b?.kind === 'book' && !b.deletedAt; useEffect(() => { if (ok && b.format !== 'pdf') go('#/reader/' + id, { replace: true }); }, [id, ok]);
  if (!id) return html`<${Home} />`; if (!ok) return html`<div class="pf-wait"><${Empty} icon="file-pdf" title="找不到這份 PDF" text="可能已經刪掉了，看看垃圾桶。" action=${html`<${Btn} kind="soft" onClick=${() => go('#/pdf')}>回到 PDF</${Btn}><${Btn} kind="plain" onClick=${() => go('#/trash')}>垃圾桶</${Btn}>`} /></div>`;
  if (b.format !== 'pdf') return null; return sub === 'pages' ? html`<${Lazy} key=${'p' + id} load=${lazy.pages} id=${id} />` : html`<${Lazy} key=${'v' + id} load=${lazy.view} id=${id} query=${query || {}} />`;
}

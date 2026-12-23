// 筆記的入口：看網址決定是中心、一則筆記、每日筆記、建立表單，還是交給模板與分享。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Page, Skeleton } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { startDraft, ensureFolder, folderOr } from './data.mjs';
import { Center } from './list/center.mjs';
import CreateNote from './create.mjs';

// 模板、分享、芝芝助手各自的整頁；網址第一段就是哪一頁
const ai = () => import('./ai/view.mjs'), share = () => import('./share/view.mjs');
const PAGES = { templates: () => import('./templates/view.mjs'), share, site: share, ask: ai, unfinished: ai, spark: ai, memories: ai };
function Other({ name, path, query }) {
  const [m, set] = useState(null), [bad, setBad] = useState(false), pane = usePane(), load = () => { setBad(false); PAGES[name]().then((x) => set(x), (e) => { console.error(e); setBad(true); }); };
  useEffect(load, [name]);
  if (bad) return html`<${Page} title="筆記" back=${pane.back}><${Empty} icon="wifi-off" title="這一頁沒有載入成功" text="檢查一下網路再試一次。" action=${html`<${Btn} onClick=${load}>再試一次</${Btn}>`} /></${Page}>`;
  return m ? html`<${m.default} path=${path} query=${query} />` : html`<${Page} title=" "><${Skeleton} /></${Page}>`;
}
// 網址只是用來做一件事（開一張空白頁、抽一則）：做完就換成真正的那一頁
function Jump({ make }) { const pane = usePane(); useEffect(() => pane.go(make(), { replace: true }), []); return html`<${Page} title=" " />`; }
const pickRandom = () => { const l = store.all('note').filter((n) => !n.archived && !n.sealed && (n.excerpt || n.title)); return l.length ? '#/notes/' + l[Math.floor(Math.random() * l.length)].id : '#/notes'; };
const blankPage = (q) => () => '#/notes/' + startDraft({ ...(q.type && { type: q.type }), ...(q.folder && { folderId: folderOr(q.folder) }), ...(q.title && { title: q.title }), ...(q.tag && { tags: [q.tag] }) });

export default function NotesView({ path = [], query = {} }) {
  const [a, b] = path;
  if (query.new) return html`<${Jump} key="new" make=${blankPage(query)} />`;
  if (a === 'random') return html`<${Jump} key="random" make=${pickRandom} />`;
  if (a === 'new') return html`<${CreateNote} query=${query} />`;
  if (PAGES[a]) return html`<${Other} key=${a} name=${a} path=${path} query=${query} />`;
  if (a === 'daily') return html`<${Center} path=${path} query=${query} daily=${/^\d{4}-\d{2}-\d{2}$/.test(b || '') ? b : today()} />`;
  return html`<${Center} path=${path} query=${query} openId=${a?.startsWith('note_') ? a : null} />`;
}

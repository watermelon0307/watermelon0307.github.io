// 個人網站：網站清單、做新的、編輯與預覽
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Btn, Duo, Empty, Field, IconBtn, Input, Page, Seg, copyText, objectMenu } from '../../core/ui.mjs';
import { colorsFor } from './build.mjs';
import { entryOf, makeSite, sites } from './data.mjs';
import { thumbSVG } from './design/thumb.mjs';
import { ItemForm } from './item.mjs';
import { Designs, Info, Items, Look } from './panels.mjs';
import { Preview } from './preview.mjs';
import { openPublish } from './publish.mjs';

const stateOf = (s) => (s.published ? `${fmtDate(s.published.at.slice(0, 10))}放上網路` : `還沒公開・${s.items.length} 件`);
const siteMenu = (s) => objectMenu(s, { hide: ['copy', 'tags', 'link', 'tab'], extra: s.published?.url ? [{ label: '打開網站', icon: 'external-link', run: () => window.open(s.published.url, '_blank', 'noopener') }, { label: '複製網址', icon: 'copy', run: () => copyText(s.published.url, '網址複製好了') }] : [] });
function Home() {
  const pane = usePane(), list = sites(), make = () => pane.go('#/site/new'); usePlace({ title: '個人網站', ids: list.map((s) => s.id) });
  if (!list.length) return html`<${Page} title="個人網站"><${Empty} art=${html`<span class="si-hero" dangerouslySetInnerHTML=${{ __html: ['book', 'wall', 'cases'].map((d) => thumbSVG(d, colorsFor({ design: d }))).join('') }}></span>`} title="把筆記與作品變成一個網站" text="挑內容、選設計，檔案是你的，想放哪裡都可以" action=${html`<${Btn} kind="primary" size="l" onClick=${make}>做一個網站</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="個人網站" actions=${html`<${IconBtn} n="plus" label="做一個網站" onClick=${make} />`}><div class="si-home">${list.map((s) => html`<article key=${s.id}><a href=${'#/site/' + s.id}><span class="si-th" dangerouslySetInnerHTML=${{ __html: thumbSVG(s.design, colorsFor(s)) }}></span><b>${s.title}</b><small>${stateOf(s)}</small></a></article>`)}</div></${Page}>`;
}
function New() {
  const pane = usePane(), [title, setTitle] = useState(''), [design, setDesign] = useState('wall'), start = () => { const s = makeSite({ title, design }); pane.go('#/site/' + s.id, { replace: true }); };
  return html`<${Page} title="做一個網站" class="si-new" back=${() => pane.go('#/site')} foot=${html`<${Btn} kind="primary" size="l" block onClick=${start}>開始</${Btn}>`}><div class="cz-form"><${Field} label="網站名稱"><${Input} value=${title} onInput=${setTitle} onEnter=${start} placeholder="我的網站" maxlength="60" /></${Field}><${Field} label="想要的樣子" hint="之後隨時能換"><${Designs} value=${design} onChange=${setDesign} /></${Field}></div></${Page}>`;
}
const DEVICE = [{ v: 'phone', icon: 'smartphone', title: '手機' }, { v: 'desktop', icon: 'monitor', title: '電腦' }], TABS = [{ v: 'items', label: '內容' }, { v: 'look', label: '設計' }, { v: 'info', label: '資料' }];
function Edit({ id, itemId, query }) {
  const pane = usePane(), site = store.get(id), narrow = pane.size === 'narrow', [tab, setTab] = useState(query?.tab || (narrow && site?.items.length ? 'view' : 'items')), [device, setDevice] = useState(pane.size === 'wide' ? 'desktop' : 'phone'), [slug, setSlug] = useState(null), item = site?.items.find((x) => x.id === itemId);
  useEffect(() => { if (query?.tab) setTab(query.tab); }, [query?.tab]);
  useEffect(() => { if (item && item.type !== 'link') setSlug(item.slug); }, [itemId, item?.slug]);
  usePlace(site ? { title: `網站「${site.title}」`, ids: [id], text: () => `設計 ${site.design}，${site.items.length} 件，${site.published ? '已經公開' : '還沒公開'}` } : {});
  if (!site || site.deletedAt) return html`<${Page} title="個人網站" back=${() => pane.go('#/site')}><${Empty} icon="globe" title="這個網站不在了" text="可能已經移到垃圾桶" action=${html`<${Btn} onClick=${() => pane.go('#/site')}>看其他網站</${Btn}>`} /></${Page}>`;
  const up = () => pane.go('#/site/' + id), now = narrow ? tab : tab === 'view' ? 'items' : tab, panel = now === 'look' ? html`<${Look} site=${site} />` : now === 'info' ? html`<${Info} site=${site} />` : html`<${Items} site=${site} />`, form = itemId && html`<${ItemForm} key=${itemId} site=${site} id=${itemId} onGone=${up} />`;
  const view = html`<${Preview} site=${site} slug=${slug} onSlug=${setSlug} device=${device} />`, pub = html`<${Btn} kind="primary" size="s" onClick=${() => openPublish(id)}>放上網路</${Btn}>`, dev = html`<${Seg} size="s" label="用什麼看" value=${device} options=${DEVICE} onChange=${setDevice} />`;
  const name = item ? entryOf(item).title || '還沒有標題' : '這一件';
  if (narrow) return form ? html`<${Page} title=${name} back=${up}>${form}</${Page}>` : html`<${Page} class=${now === 'view' ? 'si-see' : ''} title=${site.title} back=${() => pane.go('#/site')} actions=${pub} more=${() => siteMenu(site)} tabs=${html`<${Seg} block label="編輯網站" value=${now} options=${[{ v: 'view', label: '預覽' }, ...TABS]} onChange=${setTab} />`}>${now === 'view' ? html`${view}<div class="si-dev">${dev}</div>` : panel}</${Page}>`;
  const left = form ? html`<${Page} key="f" title=${name} back=${up}>${form}</${Page}>` : html`<${Page} key="p" title=${site.title} back=${() => pane.go('#/site')} more=${() => siteMenu(site)} tabs=${html`<${Seg} block label="編輯網站" value=${now} options=${TABS} onChange=${setTab} />`}>${panel}</${Page}>`;
  const at = slug && site.items.find((x) => x.slug === slug);
  return html`<${Duo} id="site" width=${380} min=${320} max=${520} list=${left} detail=${html`<section class="si-view" aria-label="預覽"><header>${dev}<button type="button" class="si-at" disabled=${!slug} title="回到首頁" onClick=${() => setSlug(null)}>${at ? `首頁 / ${entryOf(at).title}` : '首頁'}</button>${pub}</header>${view}</section>`} />`;
}
export default function Site({ path, query }) { return path[0] === 'new' ? html`<${New} />` : path[0] ? html`<${Edit} key=${path[0]} id=${path[0]} itemId=${path[1]} query=${query} />` : html`<${Home} />`; }

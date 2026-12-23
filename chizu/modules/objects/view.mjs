// 萬物：找一個東西、看它和什麼有關。
//   #/objects 首頁　/type/<種類> 一種東西　/merge 整理重複的　/<物件編號> 物件頁（找不到專屬頁面的都到這裡）
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, routeOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, Icon, Img, Search, Section, Empty, Avatar, cx, useMore } from '../../core/ui.mjs';
import { ViewHost, kindSource, collectionSource, defaultView } from '../../views/index.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { typeList, typeInfo, typeKey, itemsOf, homeOf, picOf } from './types.mjs';
import { countLinks } from './data.mjs';
import { Pic } from './relations.mjs';
import { openNew, openType } from './sheets.mjs';
import { ObjectPage } from './page.mjs';
import { MergePage, useDupes } from './merge-page.mjs';

export default function Objects({ path }) {
  const [a, b] = path; if (a === 'type' && b) return html`<${TypePage} key=${b} id=${b} />`; if (a === 'merge') return html`<${MergePage} />`;
  return a ? html`<${ObjectPage} key=${a} id=${a} />` : html`<${Home} />`;
}
const subOf = (o) => { const t = typeInfo(typeKey(o)), n = countLinks(o); return [t?.name || kindInfo(o.kind).name, n ? `${n} 個關聯` : kindInfo(o.kind).sub?.(o)].filter(Boolean).join('・'); };

function Home() {
  const pane = usePane(), [q, setQ] = useState(''), types = typeList(), dupes = useDupes(), key = q.trim(), things = types.filter((t) => t.key !== 'event').flatMap(itemsOf);
  const recent = useMemo(() => things.slice().sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).slice(0, 12), [things]), hits = useMemo(() => (key ? things.filter((o) => has([titleOf(o), o.nick, o.address, ...(o.tags || []), o.note], key)).sort((x, y) => titleOf(x).indexOf(key) - titleOf(y).indexOf(key)) : []), [key, things]), [n, mark] = useMore(hits.length, 40), open = (o) => pane.go(routeOf(o) || '#/objects/' + o.id);
  return html`<${Page} title="萬物" class="ob" actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openNew()}>新增</${Btn}>`} more=${[{ label: '新的種類', icon: 'shapes', run: () => openType() }, { label: '整理重複的', icon: 'arrows-merge', run: () => pane.go('#/objects/merge') }]}>
    <${Search} class="ob-search" value=${q} onInput=${setQ} placeholder="找人、地方、書或任何東西" />
    ${key ? hits.length ? html`<div class="ob-list is-hits">${hits.slice(0, n).map((o) => html`<a class="ob-it" key=${o.id} href=${routeOf(o) || '#/objects/' + o.id} onClick=${(e) => { e.preventDefault(); open(o); }}><${Pic} o=${o} size=${44} /><span class="ob-it-t"><b>${titleOf(o)}</b><small>${subOf(o)}</small></span></a>`)}${mark}</div>` : html`<${Empty} small icon="magnifying-glass" title=${`沒有「${key}」`} action=${html`<${Btn} icon="plus" onClick=${() => openNew('place', { title: key })}>新增「${key}」</${Btn}>`} />`
    : html`<div class="ob-types">${types.map((t) => { const c = itemsOf(t).length; return html`<a key=${t.key} href=${homeOf(t)} class=${'t-' + t.tint} onClick=${(e) => { e.preventDefault(); pane.go(homeOf(t)); }}><i><${Icon} n=${t.icon} size=${21} /></i><b>${t.name}</b><span>${c || ''}</span></a>`; })}<button type="button" onClick=${() => openType()}><i><${Icon} n="plus" size=${19} /></i><b>自己的種類</b></button></div>
      ${dupes.length > 0 && html`<button type="button" class="ob-hint" onClick=${() => pane.go('#/objects/merge')}><${Icon} n="arrows-merge" /><span>有 ${dupes.length} 組看起來是同一個</span><${Icon} n="caret-right" /></button>`}
      ${recent.length ? html`<${Section} title="最近"><div class="ob-shelf">${recent.map((o) => html`<a key=${o.id} href=${routeOf(o) || '#/objects/' + o.id} class=${cx('ob-card', 'is-' + typeKey(o))} onClick=${(e) => { e.preventDefault(); open(o); }}><${Face} o=${o} /><b>${titleOf(o)}</b><small>${countLinks(o) ? `${countLinks(o)} 個關聯` : fmtAgo(o.updatedAt)}</small></a>`)}</div></${Section}>` : html`<${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="從一個人或一個地方開始" text="打開它，就看得到一起的行程、照片和筆記。" />`}`}
  </${Page}>`;
}
// 封面：書是直的、人是圓的、作品和地方是橫的
function Face({ o }) { const t = typeInfo(typeKey(o)), pic = picOf(o); if (o.kind === 'person') return html`<span class="ob-face is-person"><${Avatar} name=${titleOf(o)} src=${pic} size=${76} color=${o.color || undefined} /></span>`; return html`<span class=${cx('ob-face', 't-' + (t?.tint || 'taro'), !pic && 'is-blank')}>${pic ? html`<${Img} id=${pic} />` : t?.key === 'book' ? html`<em>${titleOf(o)}</em>` : html`<${Icon} n=${o.icon || t?.icon || 'cube'} size=${26} />`}</span>`; }

// ---------- 一種東西 ----------
const FIRST = { place: ['list', 'map'], event: ['table', 'calendar'] };
function TypePage({ id }) {
  const pane = usePane(), t = typeInfo(id), [act, setAct] = useState(null), key = 'objects.views.' + id; if (!t) return html`<${Page} title="萬物" back=${() => pane.go('#/objects')}><${Empty} icon="question" title="沒有這個種類" text="可能已經刪掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/objects')}>回萬物</${Btn}>`} /></${Page}>`;
  const source = t.kind ? kindSource(t.kinds.find((k) => store.count(k)) || t.kind) : t.set ? collectionSource(t.set.id) : null, saved = settings.get(key), views = !source ? [] : t.set ? (source.views?.length ? source.views : [defaultView(source, 'gallery', { id: 'all' })]) : saved || (FIRST[id] || ['list']).map((v) => defaultView(source, v, { id: v })), n = itemsOf(t).length, custom = t.custom;
  const more = [custom && { label: '改這個種類', icon: 'sliders-horizontal', run: () => openType(t.set.id) }, custom && { label: t.set.inNav ? '從側欄拿掉' : '放在側欄', icon: 'sidebar-simple', run: () => store.update(t.set.id, { inNav: !t.set.inNav }, { label: '側欄' }) }, { label: '整理重複的', icon: 'arrows-merge', run: () => pane.go('#/objects/merge') }].filter(Boolean);
  return html`<${Page} title=${t.name} note=${n || ''} class="ob" back=${() => pane.go('#/objects')} wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openNew(t.key)}>新增</${Btn}>`} more=${more}>${n && source ? html`<${ViewHost} source=${source} views=${views} activeId=${act || views[0].id} onActive=${setAct} onViews=${(l, o) => (t.set ? source.setViews(l, o) : settings.set(key, l))} onOpen=${(o) => pane.go(routeOf(o) || '#/objects/' + o.id)} />` : html`<${Empty} icon=${t.icon} title=${`還沒有${t.name}`} text=${t.set?.desc || ''} action=${html`<${Btn} icon="plus" onClick=${() => openNew(t.key)}>新增第一個</${Btn}>`} />`}</${Page}>`;
}

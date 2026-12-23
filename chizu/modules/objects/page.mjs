// 物件頁：上面照種類長得不一樣，下面都是同一套——資料、關係、時間線、圖譜。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, iconOf, routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, diffDays, fmtDate, fmtRelDay, dateOf, timeOf, toDate } from '../../core/time.mjs';
import { Page, Btn, Icon, Img, Avatar, Empty, EditText, TagField, Progress, objectMenu, cx, lightbox } from '../../core/ui.mjs';
import { kindSource, collectionSource, Cell, isEmpty, isReadonly, iconFor } from '../../views/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { typeInfo, typeKey, picOf } from './types.mjs';
import { useRelations } from './data.mjs';
import { factsOf } from './relate.mjs';
import { RelPanel, money, dayText } from './relations.mjs';
import { openLink, openType, takePicture, addPhotos } from './sheets.mjs';

const HERO_FIELDS = { book: ['author', 'state', 'stars'], place: ['place'], item: ['keep', 'warranty'] }, HIDE = new Set(['title', 'tags', 'color', 'pinned', 'cover', 'icon']);
const sourceOf = (o) => { try { return o.kind === 'record' ? collectionSource(o.collectionId) : kindSource(o.kind); } catch { return null; } };
export const mapUrl = (o) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.lat != null && !o.address ? `${o.lat},${o.lng}` : [o.title, o.address].filter(Boolean).join(' '))}`;

export function ObjectPage({ id }) {
  const o = store.get(id), pane = usePane(), groups = useRelations(id), t = typeInfo(typeKey(o)), title = o ? titleOf(o) : ''; usePlace({ title, ids: [id] });
  // 合併掉的舊連結，直接帶到留下來的那一個
  const moved = o?.mergedInto && store.peek(o.mergedInto) && !store.peek(o.mergedInto).deletedAt ? o.mergedInto : null, home = o && routeOf(o), elsewhere = home && !home.startsWith('#/objects/') ? home : null;
  useEffect(() => { if (moved) pane.go(routeOf(store.peek(moved)) || '#/objects/' + moved, { replace: true }); else if (o?.kind === 'person' && !o.deletedAt) pane.go(home, { replace: true }); }, [moved, o?.kind]);
  if (!o || o.deletedAt) return html`<${Page} title="萬物" back=${() => pane.go('#/objects')}><${Empty} icon=${o ? 'trash' : 'question'} title=${o ? `「${title}」在垃圾桶裡` : '找不到這個東西'} text=${o ? '放回來就能繼續看。' : '可能在別的裝置上，或已經刪掉了。'} action=${o ? html`<${Btn} onClick=${() => store.restore(id)}>放回來</${Btn}>` : html`<${Btn} onClick=${() => pane.go('#/objects')}>回萬物</${Btn}>`} /></${Page}>`;
  const link = () => openLink(id), setPic = async () => { const p = await takePicture(); if (p) store.update(id, { cover: p }, { label: '換圖片' }); }, more = objectMenu(o, { extra: [{ label: '加照片', icon: 'images', run: () => addPhotos(id) }, { label: picOf(o) ? '換封面圖片' : '放封面圖片', icon: 'image', run: setPic }, o.cover && { label: '拿掉封面圖片', icon: 'x', run: () => store.update(id, { cover: null }, { label: '拿掉圖片' }) }, elsewhere && { label: `到${kindInfo(o.kind).name}的頁面`, icon: 'arrow-square-out', run: () => pane.go(elsewhere) }, t?.custom && { label: '改這個種類的欄位', icon: 'sliders-horizontal', run: () => openType(t.set.id) }].filter(Boolean), hide: ['open', 'link', 'rename', 'tags'] });
  const Hero = HEROES[t?.key] || Plain, facts = factsOf(groups, today()), source = sourceOf(o);
  return html`<${Page} title=" " class=${cx('ob ob-page', 'is-' + (t?.key || 'other'))} wide back=${pane.size === 'narrow' || !elsewhere ? () => pane.go(t && t.key !== 'event' ? '#/objects/type/' + t.key : '#/objects') : undefined} more=${more}>
    <div class="ob-one"><div class="ob-l"><${Hero} o=${o} t=${t} source=${source} facts=${facts} groups=${groups} setPic=${setPic} /><${Info} o=${o} source=${source} skip=${HERO_FIELDS[t?.key]} /></div><div class="ob-r"><${RelPanel} id=${id} o=${o} groups=${groups} onLink=${link} /></div></div></${Page}>`;
}
const Name = ({ o }) => html`<${EditText} tag="h1" class="ob-name" value=${o.title} placeholder=${titleOf(o)} onSave=${(title) => title && store.update(o.id, { title }, { label: '改名' })} />`;
const KindTag = ({ o, t }) => html`<span class="ob-kind"><${Icon} n=${t?.icon || iconOf(o)} />${t?.name || kindInfo(o.kind).name}</span>`;
const Picture = ({ o, setPic, class: c, children }) => { const p = picOf(o); return p ? html`<button type="button" class=${cx('ob-hp', c)} aria-label="看大圖" onClick=${() => lightbox([{ id: p, title: titleOf(o) }])}><${Img} id=${p} alt=${titleOf(o)} /></button>` : html`<button type="button" class=${cx('ob-hp is-none', c)} onClick=${setPic} aria-label="放圖片">${children || html`<${Icon} n="image" size=${24} />`}</button>`; };
// 一排重點數字：有的才列
const Facts = ({ list }) => { const l = list.filter((x) => x && x[0]); return l.length ? html`<dl class="ob-facts">${l.map(([n, name]) => html`<div key=${name}><dt>${name}</dt><dd>${n}</dd></div>`)}</dl>` : null; };
const shortDay = (v) => (v ? dayText(dateOf(v)) : '');

function Place({ o, t, facts, setPic }) {
  const pic = picOf(o); return html`<header class="ob-hero is-place">${pic && html`<${Picture} o=${o} setPic=${setPic} />`}<${KindTag} o=${o} t=${t} /><${Name} o=${o} />${o.address && o.address !== o.title && html`<p class="ob-sub">${o.address}</p>`}
    <${Facts} list=${[facts.times && [`${facts.times} 次`, '去過'], facts.last && [shortDay(facts.last), '上次'], facts.next && [shortDay(facts.next), '下次'], facts.spent && [money(facts.spent), '花費']]} /><div class="ob-acts"><a class="cz-btn k-soft" href=${mapUrl(o)} target="_blank" rel="noopener"><${Icon} n="map-trifold" />開地圖</a><${Btn} icon="images" onClick=${() => addPhotos(o.id)}>加照片</${Btn}></div></header>`;
}
const cell = (o, source, id, onlyValue) => { const f = source?.field?.(id) || source?.fields?.find((x) => x.id === id); return f ? html`<${Cell} field=${f} value=${source.get(o, id)} item=${o} source=${source} placeholder=${onlyValue || f.name} onChange=${isReadonly(f) ? undefined : (v) => source.set(o.id, id, v)} />` : null; };
function Book({ o, t, source, setPic, facts }) { return html`<header class="ob-hero is-book"><${Picture} o=${o} setPic=${setPic}><em>${titleOf(o)}</em></${Picture}><div><${KindTag} o=${o} t=${t} /><${Name} o=${o} /><div class="ob-by">${cell(o, source, 'author', '作者')}</div><div class="ob-state">${cell(o, source, 'state', '讀到哪')}${cell(o, source, 'stars')}</div>${facts.notes > 0 && html`<p class="ob-sub">${facts.notes} 篇心得和摘錄</p>`}</div></header>`; }
function Work({ o, t, source, setPic }) { const state = source?.field?.('state')?.options?.find((x) => x.id === o.props?.state), made = [source?.field?.('medium')?.options?.find((x) => x.id === o.props?.medium)?.name, o.props?.version, o.props?.made && fmtDate(o.props.made, { year: true, week: false }), state?.name].filter(Boolean).join('・'); return html`<header class="ob-hero is-work"><${Picture} o=${o} setPic=${setPic}><${Icon} n="image" size=${26} /><span>放上作品</span></${Picture}><${KindTag} o=${o} t=${t} /><${Name} o=${o} />${made && html`<p class="ob-sub">${made}</p>`}</header>`; }
function Item({ o, t, setPic, groups }) {
  const p = o.props || {}, left = p.warranty ? diffDays(today(), p.warranty) : null, whole = p.bought && p.warranty ? diffDays(p.bought, p.warranty) : 0, spot = groups.find((g) => g.key === 'place')?.items.find((i) => i.rel === '收在');
  return html`<header class="ob-hero is-item"><${Picture} o=${o} setPic=${setPic}><${Icon} n="package" size=${26} /></${Picture}><div><${KindTag} o=${o} t=${t} /><${Name} o=${o} />${(p.keep || spot) && html`<p class="ob-keep"><${Icon} n="archive" />${p.keep || titleOf(spot.o)}</p>`}</div>${left != null && html`<div class="ob-war"><span>保固${left < 0 ? '過了' : `到 ${fmtDate(p.warranty, { year: true, week: false })}`}</span><b>${left < 0 ? `${-left} 天前` : `還有 ${left} 天`}</b>${whole > 0 && html`<${Progress} value=${Math.max(0, left)} max=${whole} tone=${left < 30 ? 'strawberry' : 'matcha'} label="保固剩下多少" />`}</div>`}</header>`;
}
function Event({ o, t }) {
  const at = o.startAt, d = at && toDate(at), who = o.participants || o.guests || [], pane = usePane(); return html`<header class="ob-hero is-event">${d && html`<div class="ob-date"><small>${d.getMonth() + 1} 月</small><b>${d.getDate()}</b></div>`}<div><${KindTag} o=${o} t=${t} /><${Name} o=${o} /><p class="ob-sub">${[at && fmtRelDay(dateOf(at)), at && !o.allDay && String(at).length > 10 && timeOf(at), o.location || o.place].filter(Boolean).join('・')}</p>${who.length > 0 && html`<div class="ob-who">${who.slice(0, 8).map((w) => html`<${Avatar} key=${w.id || w.name} name=${w.name} size=${28} />`)}</div>`}</div>${o.kind === 'event' && html`<div class="ob-acts"><${Btn} icon="calendar-blank" onClick=${() => pane.go(routeOf(o) || '#/calendar')}>在行事曆看</${Btn}></div>`}</header>`;
}
function Plain({ o, t, setPic, facts }) { const pic = picOf(o); return html`<header class="ob-hero is-plain">${pic ? html`<${Picture} o=${o} setPic=${setPic} />` : html`<span class=${'ob-tile t-' + (t?.tint || 'taro')}><${Icon} n=${o.icon || t?.icon || iconOf(o)} size=${26} /></span>`}<div><${KindTag} o=${o} t=${t} /><${Name} o=${o} />${facts.last && html`<p class="ob-sub">上次是 ${shortDay(facts.last)}</p>`}</div></header>`; }
const HEROES = { place: Place, book: Book, work: Work, item: Item, event: Event };

// ---------- 資料：填過的先列，沒填的收起來 ----------
function Info({ o, source, skip = [] }) {
  const [all, set] = useState(false); if (!source) return html`<div class="ob-info"><${Tags} o=${o} /></div>`; const list = source.fields.filter((f) => !HIDE.has(f.id) && !['created', 'updated', 'tags'].includes(f.type) && !(o.kind === 'place' && f.id === 'address') && !f.hidden), has = list.filter((f) => !isEmpty(source.get(o, f.id))), filled = has.filter((f) => !skip.includes(f.id)), rest = list.length - has.length, shown = all ? list : filled;
  return html`<div class="ob-info">${shown.length > 0 && html`<dl>${shown.map((f) => html`<div key=${f.id} class=${'k-' + f.type}><dt><${Icon} n=${iconFor(f)} />${f.name}</dt><dd>${cell(o, source, f.id, '寫一下')}</dd></div>`)}</dl>`}<${Tags} o=${o} />${(rest > 0 || filled.length < has.length) && html`<button type="button" class="ob-all" onClick=${() => set(!all)}>${all ? '收起來' : rest > 0 ? `還有 ${rest} 項可以填` : '改資料'}</button>`}</div>`;
}
const Tags = ({ o }) => html`<div class="ob-tags"><${TagField} value=${o.tags || []} onChange=${(tags) => store.update(o.id, { tags }, { label: '修改標籤', merge: 'tag' + o.id })} /></div>`;

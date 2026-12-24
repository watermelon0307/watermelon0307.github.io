// 世界：一本設定辭典、地圖、年表，和一鍵找出前後對不上的地方。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { has } from '../../core/find.mjs';
import { blocksToText as blocksText } from '../../fmt/blocks.mjs';
import { routeOf } from '../../core/registry.mjs';
import { Btn, Chip, EditText, Empty, Icon, Img, Page, Search, Seg, menu, removeObject, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { LORE_TYPES, STATES, castOf, lore, loreOf, loreType, mine, people, putIn, dropFrom, addLore, workOf, workUrl, yearIn } from './data.mjs';
import { Part } from './kit.mjs';
import { Body, useNames } from './linked.mjs';
import { mentioned, nameList } from './names.mjs';
import { birthOf, checkWorld } from './check.mjs';
import { WorkPage, editWork } from './work.mjs';

const TIMED = new Set(['event', 'group', 'item', 'nation', 'civ']), LASTS = new Set(['event', 'group', 'nation', 'civ']), INSIDE = new Set(['place', 'group', 'nation', 'civ']);              // 有開始的、有結束的、可以包住別人的
const OVER = { group: '解散', nation: '滅亡', civ: '消失' };
const fields = (type) => [
  { id: 'title', label: '名稱', auto: true, required: `${loreType(type).name}要有名字` }, { id: 'brief', label: '一句話', type: 'area', placeholder: loreType(type).ask }, { id: 'when', label: type === 'event' ? '什麼時候' : '從什麼時候開始', placeholder: '潮曆 398 年秋', half: type !== 'event', when: () => TIMED.has(type) },
  { id: 'until', label: '到哪一年結束', type: 'number', half: true, when: () => LASTS.has(type), more: type === 'event' }, { id: 'aliases', label: '別名', type: 'tags', more: true }, { id: 'photo', label: '圖片', type: 'photo', ratio: '4/3', more: true }
];
export const newLore = (workId, type = 'place', start = {}) => openForm({ title: `新${loreType(type).name}`, size: 's', value: start, ok: '建立', fields: fields(type), save: (d) => addLore({ ...start, ...d, type, work: [workId] }) });
const editLore = (l) => openForm({ title: '編輯', value: { ...l, parent: l.parent?.[0] || null, when: l.when || (Number.isFinite(l.year) ? `${l.year} 年` : '') }, fields: [{ id: 'type', label: '種類', type: 'opts', cols: 4, options: LORE_TYPES.map((t) => ({ v: t.id, label: t.name, icon: t.icon })) }, ...fields(l.type).map((f) => ({ ...f, auto: false, more: false })), { id: 'people', label: '有誰', type: 'multi', options: castOf(l.work?.[0]).map((p) => ({ v: p.id, label: p.title })) }, { id: 'parent', label: '屬於', type: 'pick', options: loreOf(l.work?.[0]).filter((x) => x.id !== l.id && INSIDE.has(x.type)).map((x) => ({ v: x.id, label: x.title })), value: null }, { id: 'state', label: '進度', type: 'seg', options: STATES.map((s) => ({ v: s.id, label: s.name })) }],
  save: ({ parent, ...d }) => { const keep = {}; for (const k of ['type', 'title', 'brief', 'when', 'until', 'aliases', 'photo', 'people', 'state']) if (k in d) keep[k] = d[k]; return lore.save(l.id, { ...keep, year: yearIn(d.when), parent: parent ? [].concat(parent) : [] }); } });

const loadMap = () => import('./worldmap.mjs').then((m) => m.WorldMap);
const VIEWS = [['', '設定', 'book-a'], ['map', '地圖', 'map'], ['years', '年表', 'hourglass'], ['check', '檢查', 'scan-search']];
export function WorldTab({ w, path }) {
  const pane = usePane(), at = VIEWS.some(([v]) => v === path[0]) ? path[0] : '', list = loreOf(w.id);
  const add = (e) => menu(e.currentTarget, LORE_TYPES.map((t) => ({ label: t.name, icon: t.icon, hint: '', run: async () => { const o = await newLore(w.id, t.id); if (o?.id) pane.go('#/creator/lore/' + o.id); } })), { title: '加一筆設定' });
  usePlace({ title: `「${w.title}」的世界設定`, ids: list.slice(0, 40).map((l) => l.id), text: () => list.map((l) => `${loreType(l.type).name}「${l.title}」${Number.isFinite(l.year) ? `（${l.year} 年）` : ''}：${l.brief || ''}`).join('\n') });
  return html`<${WorkPage} w=${w} tab="world" flush=${at === 'map'} wide=${at === 'map'} class=${at === 'map' ? 'cr-atlas' : ''} actions=${html`<${Btn} icon="plus" onClick=${add}>加設定</${Btn}>`}>
    <div class="cr-switch"><${Seg} size="s" label="看法" value=${at} onChange=${(v) => pane.go(workUrl(w.id, 'world') + (v ? '/' + v : ''), { replace: true })} options=${VIEWS.map(([v, label, icon]) => ({ v, label, icon }))} /></div>
    ${at === 'map' ? html`<${Lazy} load=${loadMap} w=${w} />` : at === 'years' ? html`<${Years} w=${w} list=${list} />` : at === 'check' ? html`<${Check} w=${w} list=${list} />` : list.length ? html`<${Dictionary} list=${list} />` : html`<${Empty} icon="globe" title="這個世界還是空的" text="從一個地點或一條規則開始最容易。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>加設定</${Btn}>`} />`}</${WorkPage}>`;
}
function Dictionary({ list }) {
  const [q, setQ] = useState(''), [type, setType] = useState(''), found = list.filter((l) => (!type || l.type === type) && has([l.title, l.brief, ...(l.aliases || [])], q)), used = LORE_TYPES.filter((t) => list.some((l) => l.type === t.id));
  return html`${list.length > 6 && html`<div class="cr-find"><${Search} value=${q} onInput=${setQ} placeholder="找設定" />${used.length > 1 && html`<div class="cr-chips">${used.map((t) => html`<${Chip} key=${t.id} on=${type === t.id} onClick=${() => setType(type === t.id ? '' : t.id)}>${t.name}</${Chip}>`)}</div>`}</div>`}
    ${found.length ? used.map((t) => { const items = found.filter((l) => loreType(l.type).id === t.id); return items.length > 0 && html`<${Part} key=${t.id} title=${t.name} note=${items.length} class=${'cr-dict t-' + t.color}><ul>${items.map((l) => html`<li key=${l.id}><a href=${'#/creator/lore/' + l.id}>${l.photo?.[0] && html`<${Img} id=${l.photo[0].blobId || l.photo[0].url} alt="" />`}<span><b>${l.title}</b>${Number.isFinite(l.year) && html`<small>${l.year}${Number.isFinite(l.until) ? `–${l.until}` : ''} 年</small>`}<p>${l.brief || html`<i>還沒寫</i>`}</p></span></a></li>`)}</ul></${Part}>`; }) : html`<${Empty} small icon="search" title="沒有符合的設定" />`}`;
}

// ---------- 年表 ----------
export function yearRows(w, list) {
  const now = w.work.now, out = []; for (const l of list) { if (Number.isFinite(l.year)) out.push({ y: l.year, id: l.id, icon: loreType(l.type).icon, text: l.title, sub: l.brief, big: l.type === 'event', href: '#/creator/lore/' + l.id }); if (Number.isFinite(l.until) && l.until !== l.year) out.push({ y: l.until, id: l.id + 'x', icon: loreType(l.type).icon, text: `${l.title}${OVER[l.type] || '結束'}`, href: '#/creator/lore/' + l.id }); }
  for (const p of castOf(w.id)) { const born = birthOf(p, now), href = '#/creator/who/' + p.id; if (born !== null) out.push({ y: born, id: p.id + 'b', icon: 'baby', text: `${p.title}出生`, who: true, href }); if (Number.isFinite(p.died?.year)) out.push({ y: p.died.year, id: p.id + 'd', icon: 'flower-2', text: `${p.title}過世`, who: true, href }); for (const s of p.story || []) { const y = Number.isFinite(s.year) ? s.year : Number.isFinite(s.age) && born !== null ? born + s.age : null; if (y !== null) out.push({ y, id: p.id + s.id, icon: 'user-round', text: s.text, sub: p.title, who: true, href }); } }
  return out.sort((a, b) => a.y - b.y || (b.big ? 1 : 0) - (a.big ? 1 : 0));
}
function Years({ w, list }) {
  const pane = usePane(), [who, setWho] = useState(true), all = yearRows(w, list), rows = all.filter((r) => who || !r.who), years = [...new Set([...rows.map((r) => r.y), ...(Number.isFinite(w.work.now) ? [w.work.now] : [])])].sort((a, b) => a - b), lost = list.filter((l) => l.type === 'event' && !Number.isFinite(l.year));
  if (!all.length) return html`<${Empty} icon="hourglass" title="還沒有年份" text="替歷史事件寫上哪一年，或替角色填出生那年，這裡就會排好。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => newLore(w.id, 'event')}>加一件歷史</${Btn}>`} />`;
  return html`<div class="cr-years-h"><${Chip} icon="user-round" on=${who} onClick=${() => setWho(!who)}>角色的經歷</${Chip}><${Btn} size="s" kind="plain" icon="plus" onClick=${() => newLore(w.id, 'event')}>加一件歷史</${Btn}>${!Number.isFinite(w.work.now) && html`<${Btn} size="s" kind="plain" icon="map-pin" onClick=${() => editWork(w)}>標出現在是哪一年</${Btn}>`}</div>
    <ol class="cr-years">${years.map((y, i) => html`<li key=${y} class=${y === w.work.now ? 'is-now' : ''}><b><span>${y < 0 ? `前 ${-y}` : y}</span>${y === w.work.now ? html`<em>現在</em>` : i > 0 && y - years[i - 1] > 1 ? html`<small>隔 ${y - years[i - 1]} 年</small>` : null}</b><ul>${rows.filter((r) => r.y === y).map((r) => html`<li key=${r.id} class=${r.big ? 'is-big' : ''}><button type="button" onClick=${() => pane.go(r.href)}><${Icon} n=${r.icon} /><span><strong>${r.text}</strong>${r.sub && html`<small>${r.sub}</small>`}</span></button></li>`)}</ul></li>`)}</ol>
    ${lost.length > 0 && html`<p class="cr-years-l"><${Icon} n="circle-help" />還沒寫年份的事件：${lost.map((l, i) => html`${i > 0 && '、'}<a key=${l.id} class="cr-link" href=${'#/creator/lore/' + l.id}>${l.title}</a>`)}</p>`}`;
}

// ---------- 檢查 ----------
/** 這個作品裡寫過的文章：劇情台詞、設定內文、連到作品的筆記 */
export function textsOf(w) {
  const tales = mine('story', w.id).map((s) => ({ id: s.id, title: s.title, text: (s.doc?.nodes || []).flatMap((n) => (n.data?.lines || []).map((l) => l.text)).join('\n') })), own = [...castOf(w.id), ...loreOf(w.id)].map((x) => ({ id: x.id, title: x.title, text: blocksText(x.raw.blocks) + '\n' + (x.persona || '') })), notes = store.linked(w.id, 'note').map((n) => ({ id: n.id, title: n.title, text: blocksText(n.blocks) }));
  return [...tales, ...own, ...notes].filter((t) => t.text.trim());
}
function Check({ w, list }) {
  const cast = castOf(w.id), texts = textsOf(w), found = useMemo(() => checkWorld({ now: w.work.now, people: cast, lore: list, texts }), [w, cast, list, texts.length]), count = `${cast.length} 位角色、${list.length} 筆設定、${texts.length} 篇文字`;
  if (!found.length) return html`<${Empty} art=${html`<${Chizu} state="done" size=${112} label="" />`} title="沒有找到對不上的地方" text=${`看過 ${count}。只檢查算得出來的：年齡、年份、過世之後又出現、同名、連不到的名字。`} action=${!Number.isFinite(w.work.now) && html`<${Btn} icon="calendar" onClick=${() => editWork(w)}>填「現在是哪一年」，能多檢查年齡</${Btn}>`} />`;
  return html`<p class="cr-check-n">看過 ${count}，有 ${found.length} 個地方要確認。</p><ul class="cr-check">${found.map((f) => html`<li key=${f.key} class=${f.level === 'bad' ? 'is-bad' : ''}><${Icon} n=${f.level === 'bad' ? 'circle-x' : 'triangle-alert'} /><span><b>${f.text}</b>${f.hint && html`<small>${f.hint}</small>`}<span class="cr-check-a">${[...new Set(f.ids || [])].map((id) => { const o = store.peek(id); return o && html`<a key=${id} class="cr-link" href=${routeOf(o)}>${o.title}</a>`; })}</span></span></li>`)}</ul>`;
}

// ---------- 一筆設定 ----------
export function LoreRoute({ path = [] }) { const l = lore.get(path[0]); return l ? html`<${Entry} key=${l.id} l=${l} />` : html`<${Gone} what="這筆設定" home="#/creator" />`; }
function Entry({ l }) {
  const pane = usePane(), w = workOf(l.work?.[0]), t = loreType(l.type), names = useNames(w?.id, l.id), who = (l.people || []).map((id) => people.get(id)).filter(Boolean), parent = lore.get(l.parent?.[0]), inside = w ? loreOf(w.id).filter((x) => x.parent?.[0] === l.id) : [], maps = (l.pins || []).filter((p) => w?.work.maps?.some((m) => m.id === p.map));
  const back = useMemo(() => { if (!w) return []; const me = nameList([{ id: l.id, title: l.title, aliases: l.aliases }]); return me.length ? [...castOf(w.id), ...loreOf(w.id)].filter((x) => x.id !== l.id && mentioned([x.brief, x.line, x.persona, x.look, blocksText(x.raw.blocks), ...(x.story || []).map((s) => s.text)].join('\n'), me).length).slice(0, 12) : []; }, [w, l]);
  usePlace({ title: `設定「${l.title}」`, ids: [l.id], text: () => `${t.name}「${l.title}」：${l.brief || ''}\n${blocksText(l.raw.blocks)}` });
  const facts = [Number.isFinite(l.year) && [l.type === 'event' ? '時間' : '開始', l.when || `${w?.work.era || ''} ${l.year} 年`], Number.isFinite(l.until) && ['結束', `${w?.work.era || ''} ${l.until} 年`], parent && ['屬於', html`<a class="cr-link" href=${'#/creator/lore/' + parent.id}>${parent.title}</a>`], who.length && ['有誰', who.map((p, i) => html`${i > 0 && '、'}<a class="cr-link" key=${p.id} href=${'#/creator/who/' + p.id}>${p.title}</a>`)], inside.length && ['裡面有', inside.map((x, i) => html`${i > 0 && '、'}<a class="cr-link" key=${x.id} href=${'#/creator/lore/' + x.id}>${x.title}</a>`)], l.aliases?.length && ['也叫', l.aliases.join('、')]].filter(Boolean);
  return html`<${Page} title=${w?.title || '世界設定'} back=${() => pane.go(w ? workUrl(w.id, 'world') : '#/creator', { replace: true })} class="cr cr-entry" more=${[{ label: '編輯', icon: 'pencil-line', run: () => editLore(l) }, maps.length && { label: '在地圖上看', icon: 'map', run: () => pane.go(workUrl(w.id, 'world') + '/map') }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { pane.go(w ? workUrl(w.id, 'world') : '#/creator', { replace: true }); removeObject(store.peek(l.id)); } }].filter(Boolean)}>
    <p class=${'cr-kick t-' + t.color}><${Icon} n=${t.icon} />${t.name}</p><h2 class="cr-name is-s"><${EditText} value=${l.title} onSave=${(title) => title && lore.save(l.id, { title }, { label: '改名' })} /></h2><p class="cr-brief"><${EditText} multiline value=${l.brief} placeholder=${t.ask} onSave=${(brief) => lore.save(l.id, { brief })} /></p>
    ${l.photo?.[0] && html`<div class="cr-entry-p"><${Img} id=${l.photo[0].blobId || l.photo[0].url} alt=${l.title} /></div>`}
    <section class="cr-facts is-line"><dl>${facts.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl><${Btn} size="s" kind="plain" icon="pencil-line" onClick=${() => editLore(l)}>${facts.length ? '編輯' : '補時間、所屬、圖片'}</${Btn}></section>
    ${l.type === 'tongue' && html`<${Words} l=${l} />`}<${Body} id=${l.id} blocks=${l.raw.blocks} names=${names} placeholder=${t.ask + '。提到的名字會自動連起來。'} />
    ${back.length > 0 && html`<${Part} title="提到這裡的"><ul class="cr-back">${back.map((x) => html`<li key=${x.id}><a class="cr-link" href=${routeOf(x.raw)}>${x.title}</a></li>`)}</ul></${Part}>`}</${Page}>`;
}
/** 語言的單字表 */
function Words({ l }) {
  const list = l.words || [], edit = (x) => openForm({ title: x ? '單字' : '加單字', size: 's', value: x || {}, fields: [{ id: 'word', label: '怎麼寫', required: '寫一下這個字', auto: !x, half: true }, { id: 'read', label: '怎麼念', half: true }, { id: 'mean', label: '意思', required: '寫一下意思' }], save: (d) => lore.save(l.id, { words: putIn(lore.peek(l.id).words, { ...x, ...d }) }, { label: '單字' }), remove: x && (() => { lore.save(l.id, { words: dropFrom(lore.peek(l.id).words, x.id) }, { label: '刪除單字' }); toast('刪掉了', { undo: true }); }) });
  return html`<${Part} title="單字" note=${list.length || ''} action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => edit()}>加單字</${Btn}>`}>${list.length > 0 && html`<table class="cr-words"><tbody>${list.map((x) => html`<tr key=${x.id} onClick=${() => edit(x)}><th scope="row">${x.word}</th><td>${x.read}</td><td>${x.mean}</td></tr>`)}</tbody></table>`}</${Part}>`;
}

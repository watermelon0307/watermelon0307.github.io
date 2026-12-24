// 收藏館首頁與每一種的架子。首頁先給正在看的（一碰加一），再一架一架擺出來，每一種照它本來的樣子放。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { link, usePane } from '../../core/router.mjs';
import { today, weekday } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { Btn, Chip, Empty, Icon, IconBtn, Img, Page, Search, confirm, cx, loadCSS, sheet, toast, useMore } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { openForm } from '../home/life/form.mjs';
import { Lazy } from '../home/life/kit.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { recipes } from '../kitchen/data.mjs';
import { allTrips } from '../travel/data.mjs';
import { wishes } from '../wishes/data.mjs';
import { albums, coverOf } from '../album/data.mjs';
import { Thumb } from '../album/thumb.mjs';
import { addSheet, askAllow } from './add.mjs';
import { airStart, seasonOf, weekOf } from './air.mjs';
import { Cover } from './cover.mjs';
import { SORTS, bookOf, doing, everything, itemsOf, lentOut, newShelf, progressText, setState, shelfOf, shelves, sorted } from './data.mjs';
import { LINKED, SHAPES } from './kinds.mjs';
import { allow, allowed } from './lookup.mjs';
import { STYLES, styleOf } from './score.mjs';
import { Plus, Shelf, href } from './shelf.mjs';

loadCSS(new URL('../album/style.css', import.meta.url).href);
const item = () => import('./item.mjs').then((m) => m.default), stats = () => import('./stats.mjs').then((m) => m.default), bring = (part) => import('./import.mjs').then((m) => m.importSheet(part)), NONE = [];
export default function Collection({ path = [], query = {} }) {
  const [a = '', b = ''] = path, pane = usePane(); useEffect(() => { if (query.add) addSheet({ part: query.kind, title: query.title }).then(() => pane.go(a ? '#/collection/' + a : '#/collection', { replace: true })); }, [query.add]);
  if (a === 'stats') return html`<${Lazy} load=${stats} />`; if (b) return html`<${Lazy} load=${item} id=${b} key=${b} />`; if (a && shelfOf(a)) return html`<${One} part=${a} key=${a} />`; if (/^record_/.test(a)) return html`<${Lazy} load=${item} id=${a} key=${a} />`; return html`<${Home} />`;
}
const lookItem = () => ({ label: '上網查資料', icon: 'globe', checked: allowed(), run: async () => { if (allowed()) { allow(false); toast('關掉了，不會再上網查'); } else if (await askAllow('book')) toast('開好了'); } });

function Home() {
  const pane = usePane(), all = everything(), now = doing(), [q, setQ] = useState(null), list = shelves(), full = list.filter((s) => itemsOf(s.id).length), none = list.filter((s) => !itemsOf(s.id).length), out = lentOut(); usePlace({ title: '收藏館', text: `收藏館有 ${all.length} 件，正在看 ${now.slice(0, 6).map((x) => x.title).join('、') || '沒有'}` });
  const more = () => [{ label: '收藏的一年', icon: 'chart-column', run: () => pane.go('#/collection/stats') }, { label: '從別的地方搬過來', icon: 'import', run: () => bring() }, { label: '辦成展覽', icon: 'frame', run: () => pane.go('#/gallery/new') }, '-', { label: '自己開一架', icon: 'plus', run: makeShelf }, { label: '要顯示哪幾架', icon: 'eye', run: pickShelves }, lookItem()], found = q?.trim() ? all.filter((x) => has([x.title, x.creator, x.review, ...(x.tags || NONE)], q)) : null;
  return html`<${Page} wide title="收藏館" more=${more} actions=${html`${all.length > 0 && html`<${IconBtn} n="search" label="找收藏" on=${q !== null} onClick=${() => setQ(q === null ? '' : null)} />`}<${Btn} kind="primary" icon="plus" onClick=${() => addSheet()}>收一件</${Btn}>`} tabs=${q !== null && html`<${Search} auto value=${q} onInput=${setQ} placeholder="名稱、作者、標籤、心得裡的字" />`}>
    ${!all.length ? html`<${Empty} art=${html`<${Chizu} state="read" size=${116} label="" />`} title="放上第一件" text="書、電影、動畫、專輯、遊戲都可以。沒有封面也沒關係，會幫你排一張。" action=${html`<${Btn} kind="primary" size="l" icon="plus" onClick=${() => addSheet()}>收一件</${Btn}><${Btn} size="l" onClick=${() => bring()}>從豆瓣、Goodreads 搬過來</${Btn}>`} />` : found ? html`<${Found} list=${found} q=${q} />` : html`
    ${now.length > 0 && html`<section class="cl-ledge" aria-label="正在看"><div>${now.slice(0, 14).map((x) => { const s = shelfOf(x.part); return html`<div key=${x.id}><a href=${href(x)}><${Cover} x=${x} shelf=${s} /><b>${x.title}</b><small>${progressText(x, s) || s.words.doing}</small></a>${s.unit && html`<${Plus} x=${x} s=${s} />`}</div>`; })}</div></section>`}
    <${Today} />${out.length > 0 && html`<p class="cl-outs"><${Icon} n="hand-helping" /><span>${out.slice(0, 3).map((x, i) => html`${i ? '、' : ''}<a key=${x.id} href=${href(x)}>${x.title}</a>（${x.lentTo}）`)}${out.length > 3 ? ` 等 ${out.length} 件` : ''}　借出去了</span></p>`}
    ${full.map((s) => { const l = sorted(itemsOf(s.id)).filter((x) => x.state !== 'drop'), first = s.shape === 'spine' ? [...l.filter((x) => x.state === 'doing'), ...l.filter((x) => x.state !== 'doing')] : l; return html`<section key=${s.id} class="cl-row"><header><h2><a href=${'#/collection/' + s.id}>${s.name}<${Icon} n="chevron-right" /></a></h2><small>${itemsOf(s.id).length}</small></header><${Shelf} list=${first.slice(0, { link: 3, key: 3, volume: 2, folder: 2, spine: 40 }[s.shape] || 12)} s=${s} /></section>`; })}
    <${Else} />${none.length > 0 && html`<section class="cl-empty"><h2>還空著</h2><div class="cz-chips">${none.map((s) => html`<${Chip} key=${s.id} icon=${s.icon} onClick=${() => addSheet({ part: s.id })}>${s.name}</${Chip}>`)}</div></section>`}`}</${Page}>`;
}
function Found({ list, q }) { return list.length ? html`<div class="cl-found">${shelves({ hidden: true }).map((s) => { const l = list.filter((x) => x.part === s.id); return l.length > 0 && html`<section key=${s.id}><h2>${s.name}</h2><${Shelf} list=${l.slice(0, 40)} s=${s} look="list" /></section>`; })}</div>` : html`<${Empty} small icon="search" title="沒有找到" action=${html`<${Btn} icon="plus" onClick=${() => addSheet({ title: q.trim() })}>收藏「${q.trim()}」</${Btn}>`} />`; }
/** 今天有更新的動畫，一行就好 */
function Today() { const T = today(), l = weekOf(itemsOf('anime').filter((x) => x.state === 'doing'), T).find((d) => d.date === T)?.list || NONE; return l.length ? html`<p class="cl-outs is-air"><${Icon} n="tv" /><span>今天更新　${l.map((e, i) => html`${i ? '、' : ''}<a key=${e.item.id} href=${href(e.item)}>${e.item.title}</a>${e.no ? ` 第 ${e.no} 集` : ''}${e.time ? ` ${e.time}` : ''}`)}</span></p>` : null; }
/** 食譜、旅行、願望、圖片有自己的家，這裡只擺出來 */
function Else() {
  const trips = allTrips().map((x) => x.t), rows = { recipe: recipes.all(), trip: trips, wish: wishes().filter((w) => !w.props?.done), image: albums() }, hide = settings.get('collection.hide', NONE), show = LINKED.filter((l) => rows[l.id].length && !hide.includes(l.id)); if (!show.length) return null;
  return show.map((l) => html`<section key=${l.id} class="cl-row"><header><h2><a href=${l.home}>${l.name}<${Icon} n="chevron-right" /></a></h2><small>${rows[l.id].length}</small></header>${l.id === 'recipe' ? html`<div class="cl-recipes">${rows.recipe.slice(0, 10).map((r) => html`<a key=${r.id} href=${`#/kitchen/recipe/${r.id}`}><b>${r.title}</b><i />${photoOf(r) ? html`<span><${Img} id=${photoOf(r)} /></span>` : html`<p>${(r.items || r.ingredients || NONE).slice(0, 4).map((k) => k.name || k.title || '').filter(Boolean).join('、')}</p>`}<small>${[r.minutes && `${r.minutes} 分鐘`, r.serves && `${r.serves} 人份`].filter(Boolean).join('・')}</small></a>`)}</div>` : l.id === 'trip' ? html`<div class="cl-cards">${rows.trip.slice(0, 8).map((t) => html`<a key=${t.id} class=${'t-' + (t.color || 'sea')} href=${`#/travel/${t.id}`}><span>${photoOf(t) || t.cover ? html`<${Img} id=${photoOf(t) || t.cover} />` : html`<b>${t.place || t.title}</b>`}</span><div><b>${t.title}</b><small>${[t.start, t.place].filter(Boolean).join('　')}</small></div></a>`)}</div>` : l.id === 'image' ? html`<div class="cl-imgs">${rows.image.slice(0, 8).map((a) => html`<a key=${a.id} href=${`#/album/a/${a.id}`}><span>${coverOf(a) && html`<${Thumb} o=${coverOf(a)} />`}</span><b>${a.title}</b></a>`)}</div>` : html`<div class="cl-wish">${rows.wish.slice(0, 12).map((w) => html`<a key=${w.id} href="#/wishes">${w.title}</a>`)}</div>`}</section>`);
}

function Week({ list }) {
  const T = today(), days = weekOf(list, T); if (!days.some((d) => d.list.length)) return null;
  return html`<section class="cl-week"><h2>這週更新</h2><div>${days.map((d) => html`<div key=${d.date} class=${cx(d.date === T && 'is-now', d.date < T && 'is-past', !d.list.length && 'is-none')}><b>${'一二三四五六日'[weekday(d.date) - 1]}</b><div>${d.list.map((e) => { const seen = e.no && (e.item.at || 0) >= e.no; return html`<a key=${e.item.id} href=${href(e.item)} class=${seen ? 'is-seen' : ''}><${Cover} x=${e.item} shelf=${shelfOf('anime')} /><span><b>${e.item.title}</b><small>${[e.time, e.no && `第 ${e.no} 集`].filter(Boolean).join('　')}</small></span>${seen && html`<${Icon} n="check" />`}</a>`; })}</div></div>`)}</div></section>`;
}
function One({ part }) {
  const pane = usePane(), s = shelfOf(part), all = itemsOf(part), key = 'collection.look.' + part, look = settings.get(key, 'real'), by = settings.get('collection.sort.' + part, 'recent'), [state, setSt] = useState('all'), [q, setQ] = useState(null), season = seasonOf(today()); usePlace({ title: s.name, text: `${s.name}有 ${all.length} 件` });
  const list = useMemo(() => sorted(all.filter((x) => (state === 'all' || (state === 'season' ? seasonOf(airStart(x)) === season : state === 'lent' ? x.lentTo : x.state === state)) && (!q?.trim() || has([x.title, x.creator, x.review, ...(x.tags || NONE)], q))), by), [all, state, by, q]), count = (k) => all.filter((x) => x.state === k).length;
  const chips = s.flat ? NONE : [['all', '全部', all.length], ...['doing', 'want', 'done', 'pause', 'drop'].map((k) => [k, s.words[k], count(k)]).filter((c) => c[2]), ...(part === 'anime' && all.some((x) => seasonOf(airStart(x)) === season) ? [['season', '本季', all.filter((x) => seasonOf(airStart(x)) === season).length]] : []), ...(all.some((x) => x.lentTo) ? [['lent', '借出去', all.filter((x) => x.lentTo).length]] : [])];
  // 全部放在一起時照狀態分段：正在看的在前，看完的照年份，想看的在後
  const groups = useMemo(() => { if (s.flat || state !== 'all' || q?.trim() || by !== 'recent') return [['', list]]; const m = new Map(), put = (k, x) => (m.has(k) ? m.get(k).push(x) : m.set(k, [x])); for (const k of ['doing', 'pause']) for (const x of list) if (x.state === k) put(s.words[k], x); for (const x of list) if (x.state === 'done') put(x.doneAt ? `${x.doneAt.slice(0, 4)} 年` : s.words.done, x); for (const k of ['want', 'drop']) for (const x of list) if (x.state === k) put(s.words[k], x); return [...m]; }, [list, state, by, q]);
  const more = () => [{ label: '找', icon: 'search', run: () => setQ('') }, { label: '排序', icon: 'arrow-down-up', sub: SORTS.map((o) => ({ label: o.label, checked: by === o.v, run: () => settings.set('collection.sort.' + part, o.v) })) }, { label: '怎麼擺', icon: 'layout-grid', sub: [['real', '照它本來的樣子'], ['covers', '一律看封面'], ['list', '一行一件']].map(([v, label]) => ({ label, checked: look === v, run: () => settings.set(key, v) })) }, ...(s.flat ? NONE : [{ label: '怎麼評分', icon: 'star', sub: STYLES.map((o) => ({ label: o.label, checked: styleOf(s) === o.v, run: () => settings.set('collection.score.' + part, o.v) })) }]), '-', ...(count('want') > 1 ? [{ label: '不知道看什麼，抽一件', icon: 'dices', run: () => draw(part) }] : []), { label: '辦成展覽', icon: 'frame', run: () => pane.go(link('gallery', ['new'], { shelf: part })) }, ...(s.flat ? NONE : [{ label: '從別的地方搬過來', icon: 'import', run: () => bring(part) }]), { label: '當表格看、加欄位', icon: 'table', run: () => pane.go(bookOf(part).table()) }, ...(s.custom ? [{ label: '改這一架', icon: 'pencil', run: () => makeShelf(s) }] : [{ label: '收起這一架', icon: 'eye-off', run: () => { settings.set('collection.hide', [...settings.peek('collection.hide', NONE), part]); toast('收起來了，資料都還在'); pane.go('#/collection'); } }]), lookItem()];
  return html`<${Page} wide back=${() => pane.go('#/collection')} title=${s.name} more=${more} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => addSheet({ part })}>${s.add || '收一件'}</${Btn}>`} tabs=${all.length > 0 && (chips.length > 0 || q !== null) && html`<div class="cl-tabs"><div class="cz-chips" role="group" aria-label="狀態">${chips.map(([k, name, n]) => html`<${Chip} key=${k} on=${state === k} onClick=${() => setSt(k)}>${name}<small>${n}</small></${Chip}>`)}</div>${q !== null && html`<${Search} auto value=${q} onInput=${setQ} placeholder=${`在${s.name}裡找`} />`}</div>`}>
    ${!all.length ? html`<${Empty} icon=${s.icon} title=${`還沒有${s.name}`} action=${html`<${Btn} kind="primary" size="l" icon="plus" onClick=${() => addSheet({ part })}>${s.add || '收一件'}</${Btn}>${!s.flat && html`<${Btn} size="l" onClick=${() => bring(part)}>搬過來</${Btn}>`}`} />` : html`${part === 'anime' && state === 'all' && !q && html`<${Week} list=${all.filter((x) => ['doing', 'want'].includes(x.state) && airStart(x))} />`}${list.length ? groups.map(([name, l]) => html`<${Group} key=${name} name=${name} list=${l} s=${s} look=${look} />`) : html`<${Empty} small icon="search" title="沒有符合的" action=${html`<${Btn} onClick=${() => { setQ(null); setSt('all'); }}>看全部</${Btn}>`} />`}`}</${Page}>`;
}
function Group({ name, list, s, look }) { const [n, mark] = useMore(list.length, 60); return html`<section class="cl-g">${name && html`<h2>${name}<small>${list.length}</small></h2>`}<${Shelf} list=${list.slice(0, n)} s=${s} look=${look} />${mark}</section>`; }

function draw(part) {
  const s = shelfOf(part), pool = itemsOf(part).filter((x) => x.state === 'want'); function Draw({ close }) { const [i, set] = useState(() => Math.floor(Math.random() * pool.length)), x = pool[i]; return html`<div class="cl-draw"><${Cover} key=${x.id} x=${x} shelf=${s} /><b>${x.title}</b><small>${[x.creator, x.year].filter(Boolean).join('・')}</small><div><${Btn} size="l" icon="dices" onClick=${() => set((i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length)}>再抽</${Btn}><${Btn} size="l" kind="primary" onClick=${() => { setState(x, 'doing'); close(); toast(`「${x.title}」${s.words.doing}`, { undo: true }); }}>就這件</${Btn}></div></div>`; }
  sheet(({ close }) => html`<${Draw} close=${close} />`, { title: `抽一件${s.words.want}的`, size: 's' });
}
async function makeShelf(old) {
  const s = old?.book ? old : null, r = s && store.peek(s.book); await openForm({ title: s ? '改這一架' : '自己開一架', icon: 'library-big', ok: s ? '儲存' : '開這一架', value: s ? { title: r.title, icon: r.icon, color: r.color, ...r.custom } : { title: '', color: 'cheese', icon: 'bookmark', shape: 'poster', by: '', unit: '' }, fields: [{ id: 'title', label: '放什麼', type: 'text', auto: true, required: '寫一下放什麼', placeholder: '公仔、展覽票根、咖啡豆' }, { id: 'shape', label: '長什麼樣子', type: 'opts', cols: 3, options: SHAPES }, { id: 'color', label: '顏色', type: 'dots' }, { id: 'by', label: '主要的人叫什麼', type: 'text', half: true, placeholder: '品牌、作者' }, { id: 'unit', label: '進度用什麼數', type: 'text', half: true, placeholder: '不用就空著' }],
    remove: s && (async () => { const n = itemsOf(s.id).length; if (n && !(await confirm({ title: `刪除「${s.name}」`, text: `裡面的 ${n} 件會一起放到垃圾桶。`, ok: '刪除', danger: true }))) return; store.tx(`刪除「${s.name}」`, () => { store.remove(itemsOf(s.id).map((x) => x.id)); store.remove(s.book); }); toast('刪掉了', { undo: true }); }),
    save: ({ title, color, shape, by, unit }) => { if (!s) { const c = newShelf({ title, color, shape, by: by || '作者', unit, icon: SHAPES.find((k) => k.v === shape)?.icon }); toast(`「${title}」開好了`, { undo: true }); return c; } return store.update(s.book, { title, color, custom: { ...r.custom, shape, by, unit } }, { label: `修改「${title}」` }); } });
}
function pickShelves() {
  function List() { const off = settings.get('collection.hide', NONE); return html`<div class="cl-pickers">${[...shelves({ hidden: true }), ...LINKED].map((s) => html`<label key=${s.id}><${Icon} n=${s.icon} /><span>${s.name}</span><input type="checkbox" checked=${!off.includes(s.id)} onChange=${() => settings.set('collection.hide', off.includes(s.id) ? off.filter((x) => x !== s.id) : [...off, s.id])} /></label>`)}</div>`; }
  sheet(() => html`<${List} />`, { title: '要顯示哪幾架', size: 's' });
}

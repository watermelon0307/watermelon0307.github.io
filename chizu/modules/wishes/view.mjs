// 願望樹：樹、清單、單一個願望、送禮
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { diffDays, fmtDate, today } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Chip, Check, Empty, Section, List, Row, Img, Progress, Field, Input, Toggle, Relations, Seg, sheet, menu, objectMenu, toast, usePress, useNow, useMore, lightbox, cx } from '../../core/ui.mjs';
import { book, drop, fulfil, keepWant, money, part, save, setProps, stateOf, TYPES, typeOf, wait, wishes } from './data.mjs';
import { LeafIcon, Tree } from './tree.mjs';
import { openEdit } from './edit.mjs';

const say = (w) => { const p = w.props, s = stateOf(w); return s === 'done' ? `${fmtDate(p.done)}實現` : s === 'wait' ? `再想 ${diffDays(today(), p.until)} 天` : s === 'ask' ? '三十天到了，還想要嗎' : p.price ? (p.saved ? `${money(p.saved)}／${money(p.price)}` : money(p.price)) : typeOf(w).label; };
const leafMenu = (w) => objectMenu(w, { extra: [{ label: '修改', icon: 'pencil', run: () => openEdit(w.id) }, ...(w.props.done ? [{ label: '還沒實現', icon: 'undo-2', run: () => setProps(w.id, { done: null, state: 'want' }, '改回還沒實現') }] : [{ label: '實現了', icon: 'star', run: () => openDone(w) }, stateOf(w) !== 'drop' && { label: '放下了', icon: 'leaf', run: () => { drop(w.id); toast('放下了', { undo: true }); } }].filter(Boolean))], hide: ['rename', 'tags'] });
// 有價錢的東西才問要不要記帳
export function openDone(w) {
  const paid = w.props.price > 0 && w.props.type !== 'be'; if (!paid) { fulfil(w.id); play('done'); toast('實現了，葉子變成金色', { undo: true, tone: 'ok' }); return; }
  sheet(({ close }) => { const [n, setN] = useState(String(w.props.price)), [note, setNote] = useState(true); return html`<div class="cz-form"><${Field} row label="記一筆支出" hint="放進記帳"><${Toggle} label="記一筆支出" on=${note} onChange=${setNote} /></${Field}>${note && html`<${Field} label="實際花了"><${Input} type="number" inputmode="decimal" min="0" value=${n} onInput=${setN} end=${html`<span class="cz-dim">元</span>`} /></${Field}>`}<${Btn} kind="primary" size="l" block onClick=${() => { fulfil(w.id, { spend: note ? +n || 0 : 0 }); play('done'); toast('實現了，葉子變成金色', { undo: true, tone: 'ok' }); close(); }}>實現了</${Btn}></div>`; }, { title: w.title, icon: 'star', size: 's' });
}
function openSave(w) {
  sheet(({ close }) => { const [n, setN] = useState(''), left = Math.max(0, (w.props.price || 0) - (w.props.saved || 0)), done = (v) => { if (!v) return; save(w.id, v); play('add'); toast(v > 0 ? `存了 ${money(v)}` : `拿出 ${money(-v)}`, { undo: true }); close(); };
    return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); done(+n); }}><${Field} label="這次存多少" hint=${left ? `還差 ${money(left)}` : ''}><${Input} type="number" inputmode="numeric" value=${n} onInput=${setN} auto placeholder="拿出來用就寫負的" end=${html`<span class="cz-dim">元</span>`} /></${Field}><div class="cz-chips">${[100, 500, 1000].map((v) => html`<${Chip} key=${v} onClick=${() => done(v)}>${v.toLocaleString('en-US')}</${Chip}>`)}${left > 0 && html`<${Chip} onClick=${() => done(left)}>剩下的 ${left.toLocaleString('en-US')}</${Chip}>`}</div><${Btn} kind="primary" size="l" block type="submit" disabled=${!+n}>${+n < 0 ? '拿出來' : '存進去'}</${Btn}></form>`; }, { title: '存一點', icon: 'piggy-bank', size: 's' });
}
function Item({ w, pane }) { const press = usePress((at) => menu(at, leafMenu(w), { title: w.title }), () => pane.go('#/wishes/' + w.id)); return html`<a class=${cx('wi-row', 'is-' + stateOf(w))} href=${'#/wishes/' + w.id} ...${press}><${LeafIcon} w=${w} /><span><b>${w.title}</b><small>${say(w)}</small></span>${w.props.photo?.[0] && html`<${Img} id=${w.props.photo[0].blobId || w.props.photo[0].url} alt="" />`}</a>`; }
const TABS = [{ v: 'tree', label: '願望' }, { v: 'gifts', label: '送禮' }];
const Tabs = ({ pane, v }) => html`<${Seg} label="願望或送禮" value=${v} options=${TABS} onChange=${(x) => pane.go(x === 'gifts' ? '#/wishes/gifts' : '#/wishes')} />`;
const more = (pane) => { const b = book(); return b ? [{ label: '用表格看、加欄位', icon: 'table-2', run: () => pane.go('#/database/' + b.id) }] : null; };

function Home() {
  const pane = usePane(), [kind, setKind] = useState('all'), [fresh, setFresh] = useState(null); useNow(3.6e6);
  const all = wishes().filter((w) => w.props?.type !== 'gift').sort((a, b) => a.createdAt.localeCompare(b.createdAt)), live = all.filter((w) => stateOf(w) !== 'drop'), rank = { ask: 0, want: 1, wait: 2, done: 3 }, list = live.filter((w) => kind === 'all' || (kind === 'done' ? w.props.done : typeOf(w).v === kind && !w.props.done)).sort((a, b) => rank[stateOf(a)] - rank[stateOf(b)] || (b.props.stars || 0) - (a.props.stars || 0) || b.createdAt.localeCompare(a.createdAt)), gone = all.length - live.length, [n, tail] = useMore(list.length, 40);
  const add = async () => { const o = await openEdit(); if (o?.id) setFresh(o.id); }, kinds = TYPES.filter((t) => t.v !== 'gift' && live.some((w) => typeOf(w).v === t.v && !w.props.done)), done = live.filter((w) => w.props.done).length;
  usePlace({ title: '願望樹', ids: live.slice(-40).map((w) => w.id) });
  return html`<${Page} title="願望樹" class="wi" tabs=${html`<${Tabs} pane=${pane} v="tree" />`} wide=${pane.size === 'wide'} actions=${live.length > 0 && html`<${IconBtn} n="plus" label="掛一個願望" onClick=${add} />`} more=${more(pane)}>
    <div class=${cx('wi-w', live.length && 'has')}><div class="wi-sky"><${Tree} list=${live} fresh=${fresh} onOpen=${(w) => pane.go('#/wishes/' + w.id)} />${!live.length && html`<div class="wi-none"><h2>還沒有葉子</h2><p>想買的、想去的、想學的，都可以掛上來。</p><${Btn} kind="primary" size="l" icon="plus" onClick=${add}>掛一個願望</${Btn}></div>`}</div>
    ${live.length > 0 && html`<div class="wi-side">${(kinds.length > 1 || done > 0) && html`<div class="cz-chips">${[{ v: 'all', label: '全部' }, ...kinds, ...(done ? [{ v: 'done', label: `實現了 ${done}` }] : [])].map((t) => html`<${Chip} key=${t.v} on=${kind === t.v} onClick=${() => setKind(t.v)}>${t.label}</${Chip}>`)}</div>`}<div class="wi-list">${list.slice(0, n).map((w) => html`<${Item} key=${w.id} w=${w} pane=${pane} />`)}</div>${tail}${gone > 0 && html`<button type="button" class="cz-link wi-gone" onClick=${() => pane.go('#/wishes/dropped')}>放下的 ${gone} 個</button>`}</div>`}</div></${Page}>`;
}
function Dropped() { const pane = usePane(), list = wishes().filter((w) => stateOf(w) === 'drop'); return html`<${Page} title="放下的" back class="wi">${list.length ? html`<${List}>${list.map((w) => html`<${Row} key=${w.id} icon="leaf" title=${w.title} sub=${w.props.why || say(w)} onClick=${() => pane.go('#/wishes/' + w.id)} end=${html`<${Btn} size="s" onClick=${() => { keepWant(w.id); toast('掛回樹上了', { undo: true }); }}>掛回去</${Btn}>`} />`)}</${List}>` : html`<${Empty} icon="leaf" title="沒有放下的願望" />`}</${Page}>`; }

function One({ id }) {
  const w = store.get(id), pane = usePane(); usePlace(w ? { title: w.title, ids: [id] } : null);
  if (!w || w.deletedAt || !w.props) return html`<${Page} title="願望樹" back><${Empty} icon="leaf" title="這片葉子不在了" text="可能已經移到垃圾桶。" action=${html`<a class="cz-btn is-soft" href="#/wishes"><span>回到樹下</span></a>`} /></${Page}>`;
  const p = w.props, s = stateOf(w), photo = p.photo?.[0], full = part(w), act = (fn, text) => () => { fn(id); toast(text, { undo: true }); };
  return html`<${Page} title="" back class="wi wi-one" actions=${html`<${IconBtn} n="pencil" label="修改" onClick=${() => openEdit(id)} />`} more=${() => leafMenu(w)}>
    ${photo && html`<button type="button" class="wi-pic" aria-label="放大照片" onClick=${() => lightbox([photo], 0)}><${Img} id=${photo.blobId || photo.url} alt=${w.title} /></button>`}
    <header class="wi-h"><${LeafIcon} w=${w} /><div><h1>${w.title}</h1><p>${s === 'done' ? `${fmtDate(p.done)}實現` : typeOf(w).label}${p.forName ? `・給${p.forName}` : ''}${p.by && !p.done ? `・${fmtDate(p.by)}之前` : ''}</p></div></header>
    ${p.why && html`<blockquote class="wi-why">${p.why}</blockquote>`}
    ${s === 'wait' && html`<section class="wi-box"><p><b>先放著</b>，${fmtDate(p.until)}再問你一次。</p><div class="cz-line"><${Btn} size="s" onClick=${act(keepWant, '決定要了')}>不用等，我確定要</${Btn}><${Btn} size="s" kind="plain" onClick=${act(drop, '放下了')}>不用了</${Btn}></div></section>`}
    ${s === 'ask' && html`<section class="wi-box is-ask"><p><b>三十天到了</b>，還想要嗎？</p><div class="cz-line"><${Btn} size="s" onClick=${act(keepWant, '還是想要')}>還是想要</${Btn}><${Btn} size="s" onClick=${act(wait, '再放三十天')}>再想三十天</${Btn}><${Btn} size="s" kind="plain" onClick=${act(drop, '放下了')}>不用了</${Btn}></div></section>`}
    ${p.price > 0 && s !== 'done' && html`<section class="wi-money"><div class="cz-line"><b>${money(p.saved)}</b><span class="cz-dim">／${money(p.price)}</span><span class="sp" /><${Btn} size="s" icon="piggy-bank" onClick=${() => openSave(w)}>存一點</${Btn}></div><${Progress} value=${full * 100} max=${100} tone="matcha" label="存到多少" />${full >= 1 && html`<p class="cz-dim">存夠了。</p>`}</section>`}
    ${p.price > 0 && s === 'done' && html`<p class="cz-dim">${money(p.price)}</p>`}
    ${p.url && html`<a class="cz-link wi-url" href=${p.url} target="_blank" rel="noopener noreferrer"><${Icon} n="external-link" />${p.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 46)}</a>`}
    ${s !== 'done' && s !== 'drop' && html`<${Btn} kind="primary" size="l" block icon="star" onClick=${() => openDone(w)}>${p.type === 'gift' ? '送出去了' : '實現了'}</${Btn}>`}${s === 'drop' && html`<${Btn} block onClick=${act(keepWant, '掛回樹上了')}>掛回樹上</${Btn}>`}
    ${store.linksOf(id).length > 0 && html`<${Relations} id=${id} />`}</${Page}>`;
}
function Gifts() {
  const pane = usePane(), all = wishes().filter((w) => w.props?.type === 'gift' && stateOf(w) !== 'drop'), who = new Map(); for (const w of all) { const k = w.props.forName || '還沒想好給誰'; if (!who.has(k)) who.set(k, []); who.get(k).push(w); }
  const add = (forName) => openEdit(null, { props: { type: 'gift', forName: forName === '還沒想好給誰' ? '' : forName } });
  return html`<${Page} title="願望樹" class="wi" tabs=${html`<${Tabs} pane=${pane} v="gifts" />`} actions=${all.length > 0 && html`<${IconBtn} n="plus" label="加一份禮物" onClick=${() => add('')} />`} more=${more(pane)}>
    ${!all.length && html`<${Empty} icon="gift" title="想送誰什麼呢" text="平常聽到對方說喜歡什麼，先記在這裡。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => add('')}>加一份禮物</${Btn}>`} />`}
    ${[...who].map(([name, list]) => html`<${Section} key=${name} title=${name} action=${html`<${IconBtn} n="plus" size="s" label=${'再加一份給' + name} onClick=${() => add(name)} />`}><${List}>${list.map((w) => html`<${Row} key=${w.id} class=${w.props.done ? 'is-done' : ''} lead=${html`<${Check} on=${!!w.props.done} label=${'送出去了：' + w.title} onChange=${(on) => { if (on) openDone(w); else setProps(w.id, { done: null, state: 'want' }, '還沒送'); }} />`} title=${w.title} sub=${[w.props.price && money(w.props.price), w.props.done ? `${fmtDate(w.props.done)}送出` : w.props.by && `${fmtDate(w.props.by)}之前`].filter(Boolean).join('・')} href=${'#/wishes/' + w.id} />`)}</${List}></${Section}>`)}</${Page}>`;
}
export default function Wishes({ path }) { return path[0] === 'gifts' ? html`<${Gifts} />` : path[0] === 'dropped' ? html`<${Dropped} />` : path[0] ? html`<${One} key=${path[0]} id=${path[0]} />` : html`<${Home} />`; }

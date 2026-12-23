// 擴充商店。逛逛：先看今天推薦的一個，再一架一架看；找東西用分類或搜尋。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { setOn as setApp } from '../../core/registry.mjs';
import { pickTheme } from '../../core/theme.mjs';
import { usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { Page, Btn, Icon, Tile, Seg, Search, Toggle, Empty, Note, Skeleton, cx, toast, useMore } from '../../core/ui.mjs';
import { Mini } from '../../core/ui/look.mjs';
import { CATS, catOf, packs, themes, apps, builtIns, updates } from './shelf.mjs';
import { Shot, useSeen, fetchPack } from './packs.mjs';
import { askInstall, trouble, pickFile, fromURL, addFeed, useDropInstall } from './install.mjs';
import { feeds } from '../../ext/feeds.mjs';
import Item from './item.mjs';
import { Mine } from './mine.mjs';

const FACES = ['daily-poem', 'almanac', 'year-progress', 'moon-phase', 'typing-practice'];
const get = async (id) => { try { const look = await fetchPack(id), r = await askInstall(look, look.from); if (r) toast(`「${r.title}」裝好了`, { tone: 'ok' }); return r; } catch (e) { trouble(e); return null; } };

// ---------- 格子 ----------
function State({ x }) { const r = x.rec; if (x.from === 'built' || !x.id) return null; return r ? html`<span class="xs-have"><${Icon} n=${r.on ? 'check' : 'power'} size=${15} />${r.on ? '裝好了' : '關著'}</span>` : html`<${Btn} size="s" kind="plain" onClick=${(e) => { e.preventDefault(); get(x.id); }}>安裝</${Btn}>`; }
/** 一列一個：圖示、名字、一句話 */
const Line = ({ x }) => html`<div class="xs-line"><a href=${x.href}><${Tile} n=${x.icon} tone=${x.tone} /><span><b>${x.name}</b><small>${x.desc}</small></span></a>${x.app ? html`<${Toggle} on=${x.on} label=${`顯示${x.name}`} onChange=${(v) => setApp(x.app.id, v)} />` : html`<${State} x=${x} />`}</div>`;
const Lines = ({ list }) => html`<div class="xs-lines">${list.map((x) => html`<${Line} key=${x.key} x=${x} />`)}</div>`;
/** 小工具：直接看它跑出來的樣子 */
function Face({ x }) { const ref = useRef(), seen = useSeen(ref); return html`<div class="xs-face" ref=${ref}><a href=${x.href} aria-label=${x.name}><${Shot} id=${x.id} seen=${seen} fallback=${html`<${Tile} n=${x.icon} tone=${x.tone} size=${56} />`} /></a><div><span><b>${x.name}</b><small>${x.desc}</small></span><${State} x=${x} /></div></div>`; }
const Looks = ({ list, row }) => { const now = settings.get('theme.id', 'origin'); return html`<div class=${cx('xs-themes', row && 'is-row')}>${list.map((x) => (x.theme ? html`<button type="button" key=${x.key} class=${cx(now === x.theme.id && 'is-on')} aria-pressed=${now === x.theme.id} onClick=${() => pickTheme(x.theme.id)}><${Mini} id=${x.theme.id} t=${x.theme.k ? x.theme : undefined} /><b>${now === x.theme.id && html`<${Icon} n="check" size=${15} />`}${x.name}</b></button>` : html`<a key=${x.key} href=${x.href}><${ThemePack} id=${x.id} /><b>${x.name}</b><small>${x.rec ? '裝好了' : '四套一起'}</small></a>`))}</div>`; };
function ThemePack({ id }) { const [l, set] = useState(null); useEffect(() => { let live = true; fetchPack(id).then((r) => live && set(r.pack.manifest.themes), () => {}); return () => { live = false; }; }, [id]); return html`<span class="xs-four">${(l || [0, 1, 2, 3]).slice(0, 4).map((p, i) => (p ? html`<${Mini} key=${p.id} id=${'pack-' + p.id} t=${{ id: p.id, k: p.data?.k || p.k, vars: p.data?.vars }} />` : html`<i key=${i} />`))}</span>`; }

const Shelf = ({ title, note, href, count, children }) => html`<section class="xs-shelf"><header><h2>${title}</h2>${note && html`<span>${note}</span>`}${href && html`<a href=${href}>${count ? `全部 ${count} 個` : '全部'}<${Icon} n="chevron-right" size=${16} /></a>`}</header>${children}</section>`;
const starOf = (all) => { const rest = FACES.map((id) => all.find((p) => p.id === id)).filter((p) => p && !p.rec), l = rest.length ? rest : FACES.map((id) => all.find((p) => p.id === id)).filter(Boolean); return l[Math.floor(Date.now() / 86400000) % l.length]; };
function Featured({ x }) {
  if (!x) return null;
  return html`<section class="xs-star"><div><small>今天看看這個</small><h2>${x.name}</h2><p>${x.desc}</p><div class="cz-btns">${x.rec ? null : html`<${Btn} kind="primary" onClick=${() => get(x.id)}>安裝</${Btn}>`}<a class="cz-btn is-soft" href=${x.href}>${x.rec ? '打開' : '先看看'}</a></div></div><a href=${x.href} aria-label=${x.name}><${Shot} id=${x.id} /></a></section>`;
}
function Home({ all, native }) {
  const by = (c) => all.filter((x) => x.cats.includes(c)), to = (c) => '#/store?c=' + c, small = apps(), own = themes().filter((x) => x.from === 'built' && x.theme.k === undefined).slice(0, 5), used = [...by('block'), ...by('files')], more = ['canvas', 'mascot', 'source', 'language', 'mcp'].flatMap(by).filter((x, i, l) => l.indexOf(x) === i), auto = [...by('flow'), ...by('skill'), ...(native || []).slice(0, 4)];
  const [star] = useState(() => starOf(all)), now = star && all.find((x) => x.id === star.id);   // 選好就不換，裝完還看得到
  return html`<${Featured} x=${now} /><${Shelf} title="小工具" note="放在今日頁" href=${to('widget')} count=${by('widget').length}><div class="xs-faces">${by('widget').filter((x) => x !== now).map((x) => html`<${Face} key=${x.key} x=${x} />`)}</div></${Shelf}>
    <${Shelf} title="換個樣子" note="點一下就換上" href=${to('theme')}><${Looks} row list=${[...by('theme'), ...own]} /></${Shelf}>
    <${Shelf} title="寫筆記用的" href=${to('block')}><${Lines} list=${used} /></${Shelf}>
    <${Shelf} title="拿來就能用" note="模板" href="#/templates"><${Lines} list=${by('template')} /></${Shelf}>
    <${Shelf} title="讓芝芝多會一點" note="自動化與技能" href=${to('flow')}><${Lines} list=${auto} /></${Shelf}>
    <${Shelf} title="其他好玩的"><${Lines} list=${more} /></${Shelf}>
    <${Shelf} title="小應用" note="關掉的不會出現在選單" href=${to('app')} count=${small.length}><${Lines} list=${small.slice(0, 6)} /></${Shelf}><${Bring} />`;
}
const Bring = () => html`<section class="xs-bring"><h2>別人做的，或自己做的</h2><div class="cz-btns"><${Btn} icon="file-up" onClick=${pickFile}>從檔案安裝</${Btn}><${Btn} icon="link" onClick=${fromURL}>從網址安裝</${Btn}><${Btn} icon="rss" onClick=${addFeed}>訂閱目錄</${Btn}><a class="cz-btn is-soft" href="#/dev/make"><${Icon} n="hammer" size=${18} />自己做一個</a></div><p>芝芝沒有自己的伺服器，所以這裡沒有下載次數、評分和評論，你裝了什麼也只有你知道。想分享外掛，把檔案放到任何網站，貼網址給別人就好。</p></section>`;

function Category({ cat, all, native }) {
  const list = cat.id === 'theme' ? [...all.filter((x) => x.cats.includes('theme')), ...themes()] : cat.id === 'app' ? apps() : [...all.filter((x) => x.cats.includes(cat.id)), ...(native || []).filter((x) => x.cats.includes(cat.id))], [n, tail] = useMore(list.length, 60);
  return html`<div class="xs-cat"><p class="xs-lead">${cat.line}</p>${cat.id === 'widget' ? html`<div class="xs-faces is-all">${list.map((x) => html`<${Face} key=${x.key} x=${x} />`)}</div>` : cat.id === 'theme' ? html`<${Looks} list=${list} />` : html`<${Lines} list=${list.slice(0, n)} />${tail}`}${cat.id === 'template' && html`<a class="cz-btn is-soft" href="#/templates">看全部模板</a>`}${cat.id === 'theme' && html`<a class="cz-btn is-soft" href="#/themes">自己配一套</a>`}${['flow', 'skill'].includes(cat.id) && !native && html`<${Skeleton} lines=${4} />`}</div>`;
}
function Found({ q, all, native }) {
  const list = useMemo(() => [...all, ...themes(), ...apps(), ...(native || [])].filter((x) => has([x.name, x.desc, ...x.cats.map((c) => catOf(c)?.name)].join(' '), q)).sort((a, b) => has(b.name, q) - has(a.name, q)).slice(0, 80), [q, all, native]);
  return list.length ? html`<${Lines} list=${list.map((x) => (x.theme ? { ...x, href: '#/themes' } : x))} />` : html`<${Empty} small icon="search" title=${`沒有找到「${q}」`} text="換個說法試試，或從檔案、網址安裝別人做的。" action=${html`<${Btn} size="s" onClick=${pickFile}>從檔案安裝</${Btn}><${Btn} size="s" onClick=${fromURL}>從網址安裝</${Btn}>`} />`;
}
function Browse({ query }) {
  const pane = usePane(), [q, setQ] = useState(''), [native, setNative] = useState(null), all = packs(), cat = catOf(query.c), feed = query.feed && feeds().find((f) => f.url === query.feed), box = useRef(); useEffect(() => { builtIns().then(setNative); }, []); useDropInstall(box); useEffect(() => { setQ(''); }, [query.c]);
  const go = (c) => pane.go(c ? '#/store?c=' + c : '#/store', { replace: true }), items = [{ id: '', name: '全部', icon: 'layout-grid' }, ...CATS];
  return html`<div class="xs-shop" ref=${box}><div class="xs-side"><${Search} value=${q} onInput=${setQ} placeholder="找外掛、主題、流程" /><nav class="xs-cats" aria-label="分類">${items.map((c) => html`<button type="button" key=${c.id} class=${(query.c || '') === c.id && !feed ? 'is-on' : ''} aria-current=${(query.c || '') === c.id ? 'page' : undefined} onClick=${() => go(c.id)}><${Icon} n=${c.icon} size=${18} />${c.name}</button>`)}</nav></div>
    <div class="xs-body">${q.trim() ? html`<${Found} q=${q.trim()} all=${all} native=${native} />` : feed ? html`<div class="xs-cat"><header class="xs-feed"><h2>${feed.name}</h2><p>${feed.desc || new URL(feed.url).hostname}</p></header>${feed.items.length ? html`<${Lines} list=${all.filter((x) => feed.items.some((i) => i.id === x.id))} />` : html`<${Note}>這個目錄現在是空的。</${Note}>`}</div>` : cat ? html`<${Category} key=${cat.id} cat=${cat} all=${all} native=${native} />` : html`<${Home} all=${all} native=${native} />`}</div></div>`;
}
export default function Store({ path = [], query = {} }) {
  const pane = usePane(); store.all('ext'); if (path[0] === 'ext' && path[1]) return html`<${Item} key=${path[1]} id=${path[1]} />`; const mine = path[0] === 'mine', n = updates().length;
  return html`<${Page} class="xs" title="擴充商店" wide more=${[{ label: '從檔案安裝', icon: 'file-up', run: pickFile }, { label: '從網址安裝', icon: 'link', run: fromURL }, { label: '訂閱外掛目錄', icon: 'rss', run: addFeed }, '-', { label: '自己做一個', icon: 'hammer', run: () => pane.go('#/dev/make') }]} tabs=${html`<${Seg} label="商店" value=${mine ? 'mine' : 'shop'} onChange=${(v) => pane.go(v === 'mine' ? '#/store/mine' : '#/store')} options=${[{ v: 'shop', label: '逛逛' }, { v: 'mine', label: n ? `我裝的・${n} 個有新版` : '我裝的' }]} />`}>${mine ? html`<${Mine} />` : html`<${Browse} query=${query} />`}</${Page}>`;
}

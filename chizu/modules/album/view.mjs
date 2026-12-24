// 相冊：照片牆、相簿、人與地方。打開就是照片，工具都收在「更多」和選取後的底列。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { link, usePane } from '../../core/router.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Btn, Chip, EditText, Empty, Icon, IconBtn, Page, Search, confirm, pickFiles, prompt, sheet, toast, useFileDrop, useSort, moveIn } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { loadAbout, loadTexts } from '../files/about.mjs';
import { Gone, Lazy, Tabs, attempt } from '../home/life/kit.mjs';
import { addWho, albums, coverOf, dayOf, dropPhotos, inAlbum, listOf, newAlbum, people, photos, putIn, setFav, setSpot, shots, spots, takeOut } from './data.mjs';
import { bringIn, job, resultText } from './bring.mjs';
import { hints, readQuery, search } from './find.mjs';
import { albumSheet, pickFromAlbum, pickSpot, pickWho } from './pick.mjs';
import { shareSheet } from './share.mjs';
import { Thumb } from './thumb.mjs';
import { SIZES, Wall, wallSize } from './wall.mjs';

const viewer = () => import('./viewer.mjs').then((m) => m.default), editor = () => import('./edit.mjs').then((m) => m.default), show = () => import('./show.mjs').then((m) => m.default), tidy = () => import('./tidy.mjs').then((m) => m.default), collage = () => import('./collage.mjs').then((m) => m.default), warmth = () => import('./warmth-view.mjs').then((m) => m.default);
export default function Album({ path = [], query: q = {} }) {
  const [a = '', b = '', ...c] = path;
  if (a === 'p') return html`<${Lazy} load=${viewer} id=${b} scope=${q.in || ''} />`; if (a === 'edit') return html`<${Lazy} load=${editor} id=${b} key=${b} />`; if (a === 'show') return html`<${Lazy} load=${show} scope=${q.in || ''} at=${q.at} />`;
  if (a === 'tidy') return html`<${Lazy} load=${tidy} like=${q.like} />`; if (a === 'collage') return html`<${Lazy} load=${collage} />`; if (a === 'warmth') return html`<${Lazy} load=${warmth} />`;
  if (a === 'a') return html`<${Book} id=${b} key=${b} />`; if (['fav', 'shots', 'who', 'where', 'day'].includes(a)) return html`<${Shelf} scope=${[a, ...[b, ...c].filter(Boolean)].join(':')} key=${a + b} />`;
  return html`<${Home} tab=${a} query=${q} />`;
}

/** 從裝置選照片；to 是相簿名稱或 id，放完順便放進去 */
async function addFrom(files, to) {
  if (!files?.length) return; await attempt(async () => { const r = await bringIn(files), ids = [...r.ids, ...r.had]; if (to && ids.length) { const a = store.peek(to)?.kind === 'photoalbum' ? store.peek(to) : albums().find((x) => x.title === to) || newAlbum(to); putIn(a.id, ids); } toast(resultText(r), { tone: r.bad.length ? 'warn' : 'ok', ms: r.bad.length ? 9000 : undefined }); return true; }, null);
}
const choose = async (to) => addFrom(await pickFiles({ accept: 'image/*', multiple: true }), to);
function useBringing(ref, to) {
  useFileDrop(ref, (d) => addFrom(d.files, to)); useEffect(() => { const h = (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length && !e.target.closest?.('input,textarea,[contenteditable]')) { e.preventDefault(); addFrom(f, to); } }; document.addEventListener('paste', h); return () => document.removeEventListener('paste', h); }, [to]);
}
const Bar = () => { const j = job.value; return j && html`<div class="al-job" role="status"><span>正在放照片 ${j.done + 1}／${j.total}</span><i><b style=${{ width: `${((j.done + 0.5) / j.total) * 100}%` }} /></i><button type="button" onClick=${j.stop}>停止</button></div>`; };

/** 選了幾張之後能做的事 */
function Picked({ sel, onDone, from }) {
  const ids = [...sel], pane = usePane(), some = ids.length > 0, all = ids.map((id) => store.peek(id)), fav = some && all.every((o) => o?.pinned), end = (fn) => async () => { if (await fn() !== false) onDone(); };
  const acts = [['album', '相簿', () => albumSheet(ids)], ['heart', fav ? '取消最愛' : '最愛', () => { setFav(ids, !fav); toast(fav ? '拿掉最愛了' : '加到最愛', { undo: true }); }], ['user', '標人物', async () => { const p = await pickWho(`${ids.length} 張裡都有誰`); if (!p) return false; addWho(ids, p); toast(`標上${p.name}`, { undo: true }); }], ['map-pin', '地點', async () => { const s = await pickSpot(); if (s === undefined) return false; setSpot(ids, s); toast(s ? `標上${s.name}` : '拿掉地點了', { undo: true }); }], ['layout-dashboard', '拼貼', async () => { (await import('./collage.mjs')).desk.ids = ids.slice(0, 9); pane.go('#/album/collage'); }], ['share', '分享', () => shareSheet(all)],
    from ? ['minus-circle', '拿出來', () => { takeOut(from, ids); toast('從相簿拿出來了，照片還在', { undo: true }); }] : ['trash-2', '刪除', async () => { if (ids.length > 20 && !(await confirm({ title: `刪除 ${ids.length} 張照片`, text: '會放在垃圾桶 30 天。', ok: '刪除', danger: true }))) return false; dropPhotos(ids); toast(`${ids.length} 張移到垃圾桶`, { undo: true }); }]];
  return html`<div class="al-acts"><b>${some ? `已選 ${ids.length} 張` : '點照片來選'}</b><div>${acts.map(([icon, label, run]) => html`<button type="button" key=${icon} disabled=${!some} onClick=${end(run)}><${Icon} n=${icon} /><span>${label}</span></button>`)}</div></div>`;
}

function Home({ tab, query }) {
  const pane = usePane(), box = useRef(), list = photos(), [sel, setSel] = useState(null), [q, setQ] = useState(query.q || ''), [open, setOpen] = useState(!!query.q), to = query.to; useBringing(box);
  useEffect(() => { loadAbout(); if (query.q !== undefined && query.q !== q) { setQ(query.q); setOpen(true); } }, [query.q]); useEffect(() => { if (query.add) sheet(({ close }) => html`<${AddBox} to=${to} close=${close} />`, { title: to ? `放照片進「${to}」` : '放照片進來', size: 's' }).done.then(() => pane.go('#/album', { replace: true })); }, [query.add]); useEffect(() => { if (q) loadTexts(); }, [!!q]);
  const found = useMemo(() => (q.trim() ? search(q, list) : list), [q, list]), seek = (v) => { setQ(v); if (tab) pane.go(link('album', [], { q: v })); }; usePlace({ title: '相冊', ids: sel?.size ? [...sel] : [], text: `相冊有 ${list.length} 張照片${q ? `，正在找「${q}」，有 ${found.length} 張` : ''}` });
  const more = () => [{ label: '選取', icon: 'circle-check', run: () => setSel(new Set()) }, ...(tab ? [] : SIZES.map((s) => ({ label: `照片${s.label}一點`.replace('中一點', '適中'), icon: { s: 'grid-3x3', m: 'layout-grid', l: 'square' }[s.v], checked: wallSize() === s.v, run: () => settings.set('album.wall', s.v) }))), '-', { label: '播放幻燈片', icon: 'play', run: () => pane.go(link('album', ['show'], { in: q.trim() ? 'q:' + q : '' })) }, { label: '拼貼', icon: 'layout-dashboard', run: () => pane.go('#/album/collage') }, { label: '找重複與相似', icon: 'copy-check', run: () => pane.go('#/album/tidy') }, { label: sel?.size ? `請芝芝看圖（${sel.size} 張）` : '請芝芝看圖', icon: 'scan-eye', run: () => lookAll(sel?.size ? [...sel] : found.map((o) => o.id)) }, { label: '讀照片裡的字', icon: 'scan-text', run: () => readAll(found) }, '-', { label: '一起看餘溫的相冊', icon: 'album', run: () => pane.go('#/album/warmth') }, { label: '放進來的大小', icon: 'scaling', sub: settings.peek('album.size', 'full') === 'mid' ? '縮小一點，省空間' : '原檔照收', run: sizeSheet }];
  return html`<div class="al-root" ref=${box}><${Page} wide title="相冊" actions=${sel ? html`<${Btn} onClick=${() => setSel(null)}>好了</${Btn}>` : html`${list.length > 0 && html`<${IconBtn} n="search" label="找照片" on=${open} onClick=${() => { setOpen(!open); if (open) { setQ(''); if (query.q) pane.go('#/album', { replace: true }); } }} />`}${list.length > 0 && html`<${Btn} kind="primary" icon="plus" onClick=${() => choose()}>加照片</${Btn}>`}`} more=${!sel && list.length > 0 && more} tabs=${!sel && list.length > 0 && html`<div class="al-tabs"><${Tabs} base="album" value=${tab} list=${[['', '照片'], ['albums', '相簿'], ['people', '人與地方']]} />${open && html`<${Search} auto value=${q} onInput=${seek} placeholder="去年夏天、台南、小安、藍色" />`}</div>`} foot=${sel && html`<${Picked} sel=${sel} onDone=${() => setSel(null)} />`}>
    <${Bar} />${!list.length ? html`<${First} />` : tab === 'albums' ? html`<${Albums} />` : tab === 'people' ? html`<${Around} />` : html`${q.trim() ? html`<${Found} q=${q} n=${found.length} list=${found} onPick=${setQ} />` : html`<${Past} list=${list} />`}<${Wall} list=${found} sel=${sel} onSel=${setSel} onOpen=${(o) => pane.go(link('album', ['p', o.id], { in: '' }))} />`}</${Page}></div>`;
}
const First = () => html`<${Empty} art=${html`<${Chizu} state="photo" size=${120} label="" />`} title="放第一張照片進來" text="一次選幾百張也可以，會照拍的時間排好。照片只存在你的裝置裡。" action=${html`<${Btn} kind="primary" size="l" icon="image-plus" onClick=${() => choose()}>選照片</${Btn}>`} />`;
function AddBox({ to, close }) { const go = async (cam) => { const f = await pickFiles({ accept: 'image/*', multiple: !cam, ...(cam && { capture: 'environment' }) }); if (f.length) { close(); addFrom(f, to); } }; return html`<div class="al-addbox"><button type="button" onClick=${() => go(false)}><${Icon} n="images" size=${26} /><b>選照片</b><small>一次可以選很多張</small></button><button type="button" onClick=${() => go(true)}><${Icon} n="camera" size=${26} /><b>拍一張</b><small>拍完直接放進來</small></button></div>`; }
/** 往年今天有照片時，最上面放一小條 */
function Past({ list }) {
  const T = today(), hit = useMemo(() => { for (const off of [0, -1, 1]) { const d = addDays(T, off), l = list.filter((o) => dayOf(o).slice(5) === d.slice(5) && dayOf(o).slice(0, 4) < T.slice(0, 4)); if (l.length) { const y = dayOf(l[0]).slice(0, 4); return { l: l.filter((o) => dayOf(o).startsWith(y)), off, y: +T.slice(0, 4) - +y }; } } return null; }, [list, T]); if (!hit) return null;
  return html`<a class="al-past" href="#/memories"><span>${hit.l.slice(0, 3).map((o, i) => html`<${Thumb} key=${o.id} o=${o} style=${{ transform: `rotate(${(i - 1) * 5}deg)` }} />`)}</span><div><b>${hit.y === 1 ? '去年' : `${hit.y} 年前`}${{ 0: '的今天', '-1': '的昨天', 1: '的明天' }[hit.off]}</b><small>${[hit.l.find((o) => o.spot?.name)?.spot.name, `${hit.l.length} 張`].filter(Boolean).join('・')}</small></div><${Icon} n="chevron-right" /></a>`;
}
function Found({ q, n, list, onPick }) {
  const { said } = readQuery(q), tips = hints(q, { people: people(), spots: spots() }, [...new Set(photos().flatMap((o) => o.tags || []))]); if (!n) return html`<${Empty} small icon="search" title="沒有找到" text="可以打年份、月份、季節、顏色、地方或名字。" action=${html`<${Btn} icon="scan-text" onClick=${() => readAll(photos())}>讀照片裡的字再找</${Btn}><${Btn} icon="scan-eye" onClick=${() => lookAll(photos().map((o) => o.id))}>請芝芝看圖再找</${Btn}>`} />`;
  return html`<div class="al-found"><span>${n} 張${said.length ? `・${said.join('、')}` : ''}</span>${tips.filter((t) => t.text !== q.trim()).slice(0, 4).map((t) => html`<${Chip} key=${t.icon + t.text} icon=${t.icon} onClick=${() => onPick(t.text)}>${t.text}</${Chip}>`)}<${Btn} size="s" kind="plain" icon="album" onClick=${async () => { const t = await prompt({ title: '存成相簿', value: q.trim(), ok: '存起來' }); if (t) { newAlbum(t, list.map((o) => o.id)); toast(`「${t}」存好了`, { undo: true }); } }}>存成相簿</${Btn}></div>`;
}
// 要不要送出去、送幾張，由那邊先問過
const lookAll = (ids) => import('../files/see-view.mjs').then((m) => m.seeImages(ids, { again: false })).catch((e) => toast(e.message || '沒有看成，再試一次', { tone: 'bad' }));
async function readAll(list) {
  const { readWords, unread } = await import('./words.mjs'); await loadAbout(); const n = unread(list).length; if (!n) { toast('都讀過了，直接搜尋就好'); return; } if (!(await confirm({ title: `讀 ${n} 張照片裡的字`, text: '在這台裝置上讀，照片不會送出去。第一次要下載讀字用的資料，張數多會花一點時間。', ok: '開始讀', icon: 'scan-text' }))) return;
  const ctl = new AbortController(); job.value = null; const s = sheet(() => html`<${Reading} ctl=${ctl} />`, { title: '正在讀字', size: 's', sticky: true }); try { const r = await readWords(list, { signal: ctl.signal, step: (i, all) => dispatchEvent(new CustomEvent('album:read', { detail: [i + 1, all] })) }); toast(`讀好了，${r.found} 張裡有字`); } catch (e) { if (e.name !== 'AbortError') toast(e.message || '讀不了，再試一次', { tone: 'bad' }); } s.close();
}
function Reading({ ctl }) { const [[i, n], set] = useState([1, 1]); useEffect(() => { const h = (e) => set(e.detail); addEventListener('album:read', h); return () => removeEventListener('album:read', h); }, []); return html`<div class="al-reading"><${Chizu} state="read" size=${96} label="" /><b>${i}／${n}</b><${Btn} onClick=${() => ctl.abort()}>停止</${Btn}></div>`; }
function sizeSheet() { sheet(({ close }) => html`<div class="cz-list">${[['full', '原檔照收', '畫質一點都不少，比較佔空間'], ['mid', '縮小一點', '短邊 1920，手機平板看起來一樣']].map(([v, t, s]) => html`<button type="button" key=${v} class="al-opt" onClick=${() => { settings.set('album.size', v); close(); }}><span><b>${t}</b><small>${s}</small></span>${settings.peek('album.size', 'full') === v && html`<${Icon} n="check" />`}</button>`)}</div>`, { title: '放進來的大小', size: 's' }); }

// ── 相簿 ──
function Albums() {
  const list = albums(), fav = photos().filter((o) => o.pinned), shot = shots(), make = async () => { const t = await prompt({ title: '相簿叫什麼', placeholder: '台南三天', ok: '建立' }); if (!t) return; const got = await pickFromAlbum({ title: `選照片放進「${t}」` }); newAlbum(t, (got || []).map((o) => o.id)); toast(`建好「${t}」`, { undo: true }); };
  const grid = useRef(); useSort(grid, { onSort: ({ id, index }) => store.tx('排相簿', () => moveIn(list, id, index).forEach((a, i) => store.update(a.id, { order: i + 1 }))) });
  return html`<div class="al-books">${fav.length > 0 && html`<${BookCard} href="#/album/fav" title="最愛" n=${fav.length} o=${fav[0]} icon="heart" />`}<div class="al-books-s" ref=${grid} data-list="albums" data-axis="grid">${list.map((a) => { const l = inAlbum(a); return html`<${BookCard} key=${a.id} id=${a.id} href=${'#/album/a/' + a.id} title=${a.title} n=${l.length} o=${coverOf(a)} />`; })}</div>${shot.length > 0 && html`<${BookCard} href="#/album/shots" title="螢幕截圖" n=${shot.length} o=${shot[0]} />`}<button type="button" class="al-new" onClick=${make}><span><${Icon} n="plus" size=${24} /></span><b>新的相簿</b></button></div>`;
}
const BookCard = ({ id, href, title, n, o, icon }) => html`<a class="al-book" href=${href} data-id=${id}><span><${Thumb} o=${o} />${icon && html`<i><${Icon} n=${icon} fill /></i>`}</span><b>${title}</b><small>${n} 張</small></a>`;
function Book({ id }) {
  const pane = usePane(), a = store.get(id), box = useRef(), [sel, setSel] = useState(null), list = a?.kind === 'photoalbum' && !a.deletedAt ? inAlbum(a) : []; useBringing(box, id); usePlace(a ? { title: a.title, ids: [a.id], text: `相簿「${a.title}」有 ${list.length} 張照片` } : null);
  if (a?.kind !== 'photoalbum' || a.deletedAt) return html`<${Gone} what="這本相簿" home="#/album/albums" />`; const days = list.map(dayOf).sort(), span = days.length ? [days[0], days.at(-1)].filter((d, i, l) => i === 0 || d !== l[0]).map((d) => `${d.slice(0, 4)}/${+d.slice(5, 7)}/${+d.slice(8)}`).join(' – ') : '', scope = 'a:' + id;
  const add = async () => { const got = await pickFromAlbum({ title: `放進「${a.title}」` }); if (got?.length) { const n = putIn(id, got.map((o) => o.id)); toast(n ? `放進 ${n} 張` : '本來就在裡面了', { undo: !!n }); } };
  const more = () => [{ label: '選取', icon: 'circle-check', run: () => setSel(new Set()) }, { label: '播放', icon: 'play', run: () => pane.go(link('album', ['show'], { in: scope })) }, { label: '排順序、換封面', icon: 'arrow-up-down', run: () => sheet(() => html`<${Order} id=${id} />`, { title: '排順序', size: 'l' }) }, { label: '照拍攝時間排', icon: 'calendar-arrow-up', run: () => { store.update(id, { items: [...list].sort((x, y) => (dayOf(x) + (x.takenAt || '') < dayOf(y) + (y.takenAt || '') ? -1 : 1)).map((o) => o.id) }, { label: '照時間排' }); toast('照時間排好了', { undo: true }); } }, { label: '策成一場展', icon: 'frame', run: () => pane.go(link('gallery', ['new'], { album: id })) }, { label: '分享照片', icon: 'share', run: () => shareSheet(list) }, '-', { label: '刪除相簿', icon: 'trash-2', sub: '照片還會在', danger: true, run: () => { store.remove(id); toast('相簿刪掉了，照片還在', { undo: true }); pane.go('#/album/albums', { replace: true }); } }];
  return html`<div class="al-root" ref=${box}><${Page} wide back=${() => pane.go('#/album/albums')} title=${html`<${EditText} tag="h1" value=${a.title} onSave=${(v) => v.trim() && store.update(id, { title: v.trim() }, { label: '改相簿名稱' })} />`} sub=${[`${list.length} 張`, span].filter(Boolean).join('・')} actions=${sel ? html`<${Btn} onClick=${() => setSel(null)}>好了</${Btn}>` : html`<${Btn} icon="plus" onClick=${add}>加照片</${Btn}>`} more=${!sel && more} foot=${sel && html`<${Picked} sel=${sel} from=${id} onDone=${() => setSel(null)} />`}><${Bar} />
    ${(a.note || list.length > 0) && html`<${EditText} multiline tag="p" class="al-intro" value=${a.note || ''} placeholder="寫幾句這本相簿的事" onSave=${(v) => store.update(id, { note: v.trim() }, { label: '改相簿說明' })} />`}${list.length ? html`<${Wall} heads=${false} size="l" list=${list} sel=${sel} onSel=${setSel} onOpen=${(o) => pane.go(link('album', ['p', o.id], { in: scope }))} />` : html`<${Empty} icon="album" title="這本還是空的" action=${html`<${Btn} icon="plus" onClick=${add}>從相冊挑</${Btn}>`} />`}</${Page}></div>`;
}
function Order({ id }) { const a = store.get(id), list = inAlbum(a), grid = useRef(); useSort(grid, { onSort: ({ id: x, index }) => store.update(id, { items: moveIn(list, x, index).map((o) => o.id) }, { label: '排照片' }) }); return html`<p class="lf-note">按住拖動來排，點一下選成封面。</p><div class="al-order" ref=${grid} data-list="order" data-axis="grid">${list.map((o) => html`<button type="button" key=${o.id} data-id=${o.id} onClick=${() => { store.update(id, { cover: o.id }, { label: '換封面' }); }}><${Thumb} o=${o} />${coverOf(a)?.id === o.id && html`<span>封面</span>`}</button>`)}</div>`; }

// ── 人與地方 ──
export function Face({ face, size = 84 }) { const o = face.photo; return html`<span class="al-face" style=${{ width: `${size}px`, height: `${size}px` }}><${Thumb} o=${o} style=${{ transform: 'scale(2.1)', transformOrigin: `${face.x * 100}% ${Math.min(0.95, face.y) * 100}%`, '--ox': `${face.x * 100}%`, '--oy': `${face.y * 100}%` }} /></span>`; }
function Around() {
  const who = people(), where = spots(); if (!who.length && !where.length) return html`<${Empty} icon="users" title="還沒有標人物和地點" text="打開一張照片，在「資訊」裡標上是誰、在哪裡，這裡就會幫你分好。" />`;
  return html`${who.length > 0 && html`<section class="al-who"><h2>人物</h2><div>${who.map((p) => html`<a key=${p.key} href=${link('album', ['who', p.key])}><${Face} face=${p.face} /><b>${p.name}</b><small>${p.list.length} 張</small></a>`)}</div></section>`}
    ${where.length > 0 && html`<section class="al-where"><h2>地方</h2><div>${where.map((s) => html`<a key=${s.name} href=${link('album', ['where', s.name])}><${Thumb} o=${s.list.find((o) => o.pinned) || s.list[0]} /><span><b>${s.name}</b><small>${s.list.length} 張・${[...new Set(s.list.map((o) => dayOf(o).slice(0, 4)))].slice(0, 2).join('、')}</small></span></a>`)}</div></section>`}`;
}
function Shelf({ scope }) {
  const pane = usePane(), [sel, setSel] = useState(null), list = listOf(scope), [k, ...r] = scope.split(':'), v = r.join(':'), who = k === 'who' && people().find((p) => p.key === v), title = { fav: '最愛', shots: '螢幕截圖', who: who?.name, where: v, day: v && `${+v.slice(5, 7)} 月 ${+v.slice(8)} 日` }[k] || '照片';
  const more = () => [{ label: '選取', icon: 'circle-check', run: () => setSel(new Set()) }, { label: '播放', icon: 'play', run: () => pane.go(link('album', ['show'], { in: scope })) }, k === 'who' && { label: '看我們的回憶', icon: 'images', run: () => pane.go(link('memories', ['with', v])) }, who?.id && { label: `打開${who.name}`, icon: 'user', run: () => pane.go('#/contacts/' + who.id) }, list.length > 0 && { label: '存成相簿', icon: 'album', run: () => { const a = newAlbum(title, list.map((o) => o.id)); toast(`存成「${a.title}」`, { undo: true }); pane.go('#/album/a/' + a.id); } }].filter(Boolean);
  return html`<${Page} wide back=${true} title=${title} sub=${`${list.length} 張`} more=${!sel && list.length > 0 && more} actions=${sel && html`<${Btn} onClick=${() => setSel(null)}>好了</${Btn}>`} foot=${sel && html`<${Picked} sel=${sel} onDone=${() => setSel(null)} />`}>${list.length ? html`<${Wall} list=${list} sel=${sel} onSel=${setSel} onOpen=${(o) => pane.go(link('album', ['p', o.id], { in: scope }))} />` : html`<${Empty} icon=${k === 'fav' ? 'heart' : 'image'} title=${k === 'fav' ? '還沒有最愛' : '這裡沒有照片'} text=${k === 'fav' ? '看照片時點一下愛心，就會收在這裡。' : ''} />`}</${Page}>`;
}

// 一份歌單：封面、幾首多久，底下一首一列。有檔案的點了就放，放完接下一首；順序直接拖。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { Btn, EditText, Icon, IconBtn, Page, Relations, Search, cx, menu, moveIn, pickFiles, toast, useFileDrop, useSort } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { nowId, voice } from '../media/deck.mjs';
import { clock } from '../media/logic.mjs';
import { openForm } from '../home/life/form.mjs';
import { shareText } from '../home/life/kit.mjs';
import { coverMenu } from './add.mjs';
import { Cover, toneFor } from './cover.mjs';
import { itemOf, remove, save, shelfOf } from './data.mjs';
import { addSongs, artistOf, audio, fromFile, lengthText, playFrom, readSongs, saveSongs, songsOf } from './playlist.mjs';

const NONE = [];
async function start(x, songId, how) { if (!(await playFrom(x, songId, how))) toast('這首的檔案不在這台裝置上'); }

// ---------- 加歌 ----------
/** 從影音庫挑，one 是只挑一首 → 影音們；按掉回空的 */
async function chooseSongs({ one, not = NONE, title }) {
  const ids = await openForm({ title, icon: 'library', ok: one ? '用這首' : '加進來', value: { ids: [] }, fields: [{ id: 'ids', label: '', type: 'node', render: ({ d, set }) => html`<${Shelf} ids=${d.ids} one=${one} not=${not} onChange=${(v) => set({ ids: v })} />` }], save: (d) => { if (!d.ids.length) throw new Error('先選一首'); return d.ids; } });
  return Array.isArray(ids) ? ids.map((i) => store.peek(i)).filter(Boolean) : NONE;
}
function Shelf({ ids, one, not, onChange }) {
  const [q, setQ] = useState(''), all = useMemo(() => audio().filter((o) => !not.includes(o.id)), NONE), list = q.trim() ? all.filter((o) => has([o.title, artistOf(o), o.album], q)) : all;
  const flip = (id) => onChange(one ? [id] : ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  return html`<div class="cl-pl-pick">${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="歌名、演出者、專輯" />`}<div>${list.slice(0, 200).map((o) => html`<label key=${o.id}><input type=${one ? 'radio' : 'checkbox'} name="cl-song" checked=${ids.includes(o.id)} onChange=${() => flip(o.id)} /><span><b>${o.title}</b><small>${[artistOf(o), o.album].filter(Boolean).join('・')}</small></span><time>${o.duration ? clock(o.duration) : ''}</time></label>`)}</div>${!list.length && html`<p class="lf-note">${q ? '沒有找到，換個字試試。' : '影音庫裡沒有別的歌了。'}</p>`}</div>`;
}
/** 選電腦或手機裡的檔案：先放進影音庫，再回傳那幾首 */
async function bringFiles(files) { const { takeFiles } = await import('../media/add.mjs'); return ((await takeFiles(files, { open: false })) || NONE).map((r) => store.peek(r.id)).filter((o) => o?.mediaType === 'audio'); }
const chooseFiles = async () => { const l = await pickFiles({ accept: 'audio/*', multiple: true }); return l.length ? bringFiles(l) : NONE; };
const put = (id, list) => { if (!list.length) return; const n = addSongs(itemOf(id), list).length; toast(n ? `加了 ${n} 首` : '這幾首本來就在裡面', { undo: n > 0 }); };
const typeSongs = (id) => openForm({ title: '加歌', icon: 'music', size: 's', ok: '加進來', value: { text: '' }, fields: [{ id: 'text', label: '一行一首', type: 'area', rows: 6, auto: true, required: '寫一下歌名', placeholder: '晴天 - 周杰倫\n稻香', hint: '影音庫裡有同名的歌會自己接上，就能直接放。' }], save: (d) => { put(id, readSongs(d.text)); return true; } });
const addMenu = (e, id) => menu(e.currentTarget, [
  { label: '打歌名', icon: 'type', run: () => typeSongs(id) },
  ...(audio().length ? [{ label: '從影音庫選', icon: 'library', run: async () => put(id, (await chooseSongs({ title: '從影音庫選', not: songsOf(itemOf(id)).map((s) => s.file?.id).filter(Boolean) })).map(fromFile)) }] : NONE),
  { label: '選音樂檔案', icon: 'file-audio', run: async () => put(id, (await chooseFiles()).map(fromFile)) }
]);

// ---------- 改一首 ----------
function FilePick({ d, set }) {
  const o = d.mediaId && store.get(d.mediaId), use = (l) => l[0] && set({ mediaId: l[0].id, title: d.title || l[0].title, artist: d.artist || artistOf(l[0]) });
  return o ? html`<div class="cl-pl-file"><${Icon} n="file-audio" /><span><b>${o.title}</b><small>${[artistOf(o), o.duration && clock(o.duration)].filter(Boolean).join('・')}</small></span><${IconBtn} n="x" label="拿掉檔案" onClick=${() => set({ mediaId: null })} /></div>`
    : html`<div class="cl-new-b">${audio().length > 0 && html`<${Btn} icon="library" onClick=${async () => use(await chooseSongs({ one: true, title: '連到哪一首' }))}>從影音庫選</${Btn}>`}<${Btn} icon="file-audio" onClick=${async () => use(await chooseFiles())}>選檔案</${Btn}></div>`;
}
const drop = (id, s) => { const x = itemOf(id); saveSongs(x, x.songs.filter((e) => e.id !== s.id), `從「${x.title}」拿掉「${s.title}」`); toast(`拿掉「${s.title}」了`, { undo: true }); };
const editSong = (id, s) => openForm({
  title: '改這首', icon: 'music', size: 's', value: { title: s.title, artist: s.artist, mediaId: s.mediaId === null ? null : s.file?.id }, remove: () => drop(id, s), removeLabel: '從歌單拿掉',
  fields: [{ id: 'title', label: '歌名', type: 'text', required: '寫一下歌名' }, { id: 'artist', label: '演出者', type: 'text' }, { id: 'mediaId', label: '檔案', type: 'node', render: FilePick }],
  save: ({ title, artist, mediaId }) => { const x = itemOf(id); saveSongs(x, x.songs.map((e) => (e.id === s.id ? { ...e, title, artist, mediaId } : e)), `修改「${title}」`); return true; }
});

function Song({ id, s, n, last }) {
  const pane = usePane(), here = !!s.file && nowId.value === s.file.id, on = here && voice().playing.value, x = () => itemOf(id), move = (to) => saveSongs(x(), moveIn(x().songs, s.id, to), '調整順序');
  const more = (e) => menu(e.currentTarget, [s.file ? { label: '從這首開始放', icon: 'play', run: () => start(x(), s.id) } : { label: '連到檔案', icon: 'link-2', run: () => editSong(id, s) }, { label: '改這首', icon: 'pencil', run: () => editSong(id, s) }, ...(s.file ? [{ label: '打開播放頁', icon: 'captions', run: () => pane.go('#/media/' + s.file.id) }] : NONE), '-', { label: '往上移', icon: 'arrow-up', disabled: n === 0, run: () => move(n - 1) }, { label: '往下移', icon: 'arrow-down', disabled: last, run: () => move(n + 1) }, '-', { label: '從歌單拿掉', icon: 'trash-2', danger: true, run: () => drop(id, s) }]);
  return html`<li data-id=${s.id} class=${cx('cl-song', here && 'is-on', !s.file && 'is-name')}><button type="button" aria-label=${[here ? (on ? '暫停' : '繼續放') : s.file ? '放' : '改', `「${s.title}」`, s.artist].join('')} onClick=${() => (here ? voice().toggle() : s.file ? start(x(), s.id) : editSong(id, s))}><i>${here ? html`<${Icon} n=${on ? 'pause' : 'play'} fill />` : n + 1}</i><span><b>${s.title}</b>${s.artist && html`<small>${s.artist}</small>`}</span><time>${s.file?.duration ? clock(s.file.duration) : ''}</time></button><${IconBtn} n="ellipsis" label=${`「${s.title}」的更多功能`} onClick=${more} /></li>`;
}

export default function Playlist({ id }) {
  const x = itemOf(id), pane = usePane(), s = shelfOf(x.part), box = useRef(), drops = useRef(), list = songsOf(x), can = list.filter((e) => e.file), now = list.find((e) => e.file && e.file.id === nowId.value), on = !!now && voice().playing.value;
  usePlace({ title: x.title, ids: [x.id], text: `正在看歌單「${x.title}」：${list.map((e) => [e.title, e.artist].filter(Boolean).join(' - ')).slice(0, 40).join('、') || '還沒有歌'}` });
  useSort(box, { skip: 'input,textarea,select', onSort: ({ id: song, index }) => saveSongs(itemOf(id), moveIn(itemOf(id).songs, song, index), '調整順序') });
  useFileDrop(drops, async (d) => put(id, (await bringFiles(d.files)).map(fromFile)));
  const text = () => shareText([x.title, ...list.map((e, i) => `${i + 1}. ${[e.title, e.artist].filter(Boolean).join(' - ')}`)].join('\n'), x.title);
  const more = () => [{ label: '隨機播放', icon: 'shuffle', disabled: can.length < 2, run: () => start(x, null, { shuffle: true }) }, { label: '換封面', icon: 'image', run: () => document.querySelector('.cl-hero-c')?.click() }, { label: '分享歌名', icon: 'share', disabled: !list.length, run: text }, '-', { label: '刪除歌單', icon: 'trash-2', danger: true, run: () => { remove(x); toast('移到垃圾桶', { undo: true }); pane.go('#/collection/' + x.part, { replace: true }); } }];
  return html`<${Page} back=${() => pane.go('#/collection/' + x.part)} title=${s.name} more=${more} class="cl-page"><article ref=${drops} class=${cx('cl-it is-sleeve cl-pl', on && 'is-doing')} style=${{ '--tone': toneFor(x)[0] }}>
    <header class="cl-hero"><button type="button" class="cl-hero-c" aria-label="換封面" onClick=${(e) => coverMenu(e.currentTarget, x, (photo) => save(x, { photo, pal: null }, '換封面'))}><span class="cl-disc" /><${Cover} x=${x} shelf=${s} /></button>
      <div><h1><${EditText} value=${x.title} onSave=${(title) => title && save(x, { title })} /></h1><p>${lengthText(list)}</p><div class="cl-hero-a">${can.length > 0 && html`<${Btn} kind="primary" icon=${on ? 'pause' : 'play'} onClick=${() => (now ? voice().toggle() : start(x))}>${on ? '暫停' : now ? '接著放' : '播放'}</${Btn}>`}<${Btn} kind=${can.length ? undefined : 'primary'} icon="plus" onClick=${(e) => addMenu(e, id)}>加歌</${Btn}></div></div></header>
    ${list.length > 0 && html`<ol ref=${box} data-list="songs">${list.map((e, i) => html`<${Song} key=${e.id} id=${id} s=${e} n=${i} last=${i === list.length - 1} />`)}</ol>`}
    ${list.length > 0 && !can.length && html`<p class="cl-pl-note">這些歌還沒有檔案。把音樂檔案放進影音庫，就能從這裡一首接一首放。</p>`}
    <${EditText} tag="p" class="cl-pl-note" multiline value=${x.review || ''} placeholder="寫一句：什麼時候聽、誰推薦的" onSave=${(review) => save(x, { review }, '寫說明')} /><${Relations} id=${x.id} title="連到" /></article></${Page}>`;
}

// 一件收藏：封面、看到哪、幾分、寫了什麼。資料欄位收在旁邊，要改再點。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { shortId } from '../../core/id.mjs';
import { link, usePane } from '../../core/router.mjs';
import { diffDays, fmtDate, today } from '../../core/time.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { askPermission, permission } from '../../core/notify.mjs';
import { colorsOf } from '../../core/color.mjs';
import { Btn, EditText, Icon, IconBtn, Page, Relations, Toggle, cx, lightbox, menu, prompt, toast, Img } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { openForm } from '../home/life/form.mjs';
import { Gone, Lazy, shareText } from '../home/life/kit.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { airOf, behind, nextText } from './air.mjs';
import { coverMenu, editSheet } from './add.mjs';
import { Cover, toneFor } from './cover.mjs';
import { giveBack, itemOf, lend, progressText, rate, remove, save, setAt, setState, shelfOf } from './data.mjs';
import { LOGS, STATES } from './kinds.mjs';
import { ScoreInput, scoreText, styleOf } from './score.mjs';
import { Cells, Plus } from './shelf.mjs';

const extra = () => import('./extra.mjs').then((m) => m.default), songs = () => import('./songs.mjs').then((m) => m.default);
/** 照最近的速度，哪天會看完；紀錄太少就不猜 */
export function pace(x, T = today()) { const log = (x.log || []).filter(([d]) => diffDays(d, T) <= 21); if (!x.total || log.length < 2) return null; const days = Math.max(1, diffDays(log[0][0], T)), per = (log.at(-1)[1] - log[0][1]) / days; return per > 0 && x.at < x.total ? { per, left: Math.ceil((x.total - x.at) / per) } : null; }

function At({ x, s }) {
  const [v, set] = useState(null), box = useRef(), n = x.at || 0, a = s.id === 'anime' ? airOf(x) : null, late = behind(x), p = a?.next ? null : pace(x), done = () => { if (v !== null && v !== '' && +v !== n) setAt(x, v); set(null); };
  return html`<section class="cl-at"><div class="cl-at-n"><${IconBtn} n="minus" label=${`減一${s.unit}`} disabled=${!n} onClick=${() => setAt(x, n - 1)} /><label><input ref=${box} inputmode="decimal" aria-label=${`到第幾${s.unit}`} value=${v ?? n} style=${{ width: `${Math.max(1, String(v ?? n).length) + 0.3}ch` }} onFocus=${(e) => { set(String(n)); setTimeout(() => e.target?.select?.()); }} onInput=${(e) => set(e.target.value.replace(/[^\d.]/g, ''))} onBlur=${done} onKeyDown=${(e) => { if (e.key === 'Enter') box.current.blur(); }} /><span>${x.total && s.unit !== '小時' ? `/ ${x.total} ${s.unit}` : s.unit}</span></label><${Plus} x=${x} s=${s} big /></div>
    ${x.total > 0 && s.unit !== '小時' && (s.unit === '集' && x.total <= 60 ? html`<div class="cl-eps" role="group" aria-label="每一集">${Array.from({ length: x.total }, (_, i) => html`<button type="button" key=${i} class=${cx(i < n ? 'is-on' : a?.latest && i < a.latest && 'is-out')} aria-label=${`看到第 ${i + 1} 集`} onClick=${() => setAt(x, i + 1 === n ? i : i + 1)}>${i + 1}</button>`)}</div>` : html`<${Cells} x=${x} unit=${s.unit} max=${0} />`)}
    ${(a?.next || late > 0) && html`<p class="cl-air"><${Icon} n="clock" /><span>${[late > 0 && `還有 ${late} 集沒看`, a?.next && nextText(a)].filter(Boolean).join('　')}</span>${a?.next && html`<label>提醒<${Toggle} on=${!!x.remind} label="更新時提醒我" onChange=${(on) => { save(x, { remind: on }, on ? '更新時提醒' : '不提醒更新'); if (on && permission.peek() === 'default') askPermission(); }} /></label>`}</p>`}
    ${p && html`<p class="cl-pace">照這幾天的速度，再 ${p.left} 天會${s.words.done}。</p>`}</section>`;
}
/** 一種小紀錄：角色、筆記、曲目、成就、跑團 */
function Log({ x, s, id }) {
  const L = LOGS[id], list = x[id] || [], put = (next, label) => save(x, { [id]: next }, label);
  const open = (old) => openForm({ title: old ? '修改' : L.add, icon: L.icon, size: 's', value: old ? { ...old } : { date: today(), ...L.start }, fields: L.fields(s).map((f) => (old && L.many === f.id ? { ...f, type: 'text' } : f)), remove: old && (() => { put(list.filter((e) => e.id !== old.id), '刪除' + L.title); toast('刪掉了', { undo: true }); }), save: (d) => {
    if (old) return put(list.map((e) => (e.id === old.id ? { ...old, ...d } : e)), '修改' + L.title); const now = L.many ? d[L.many].split('\n').map((t) => t.replace(/^\s*\d+[.、)]\s*/, '').trim()).filter(Boolean).map((t) => ({ ...d, id: shortId(), [L.many]: t })) : [{ ...d, id: shortId() }];
    const y = put([...list, ...now], L.add); if (id === 'plays' && (d.hours || s.unit === '場')) setAt({ ...y, part: x.part }, (x.at || 0) + (s.unit === '小時' ? d.hours || 0 : 1), '記一次'); return true;
  } });
  const flip = (e, key) => put(list.map((k) => (k.id === e.id ? { ...k, [key]: !k[key], ...(key === 'done' && !k.done && { at: today() }) } : k)), L.title); if (!list.length) return html`<button type="button" class="cl-more" onClick=${() => open()}><${Icon} n=${L.icon} />${L.add}</button>`;
  const show = ['times', 'plays'].includes(id) ? [...list].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1)) : list, ok = L.check ? list.filter((e) => e.done).length : 0;
  return html`<section class=${cx('cl-log is-' + id)}><header><h2>${L.title}</h2><small>${L.check ? `${ok} / ${list.length}` : list.length}</small><${IconBtn} n="plus" size="s" label=${L.add} onClick=${() => open()} /></header><div>${show.map((e, i) => {
    if (id === 'notes') return html`<button type="button" key=${e.id} class=${cx('cl-quote', e.own === 'mine' && 'is-mine')} onClick=${() => open(e)}><p>${e.text}</p>${e.page && html`<small>${L.side(e, s)}</small>`}</button>`;
    if (L.many) return html`<div key=${e.id} class=${cx('cl-ln', e.done && 'is-done')}>${L.check ? html`<button type="button" role="checkbox" aria-checked=${!!e.done} aria-label=${e.title} class="cl-tick" onClick=${() => flip(e, 'done')}>${e.done && html`<${Icon} n="check" />`}</button>` : html`<span>${i + 1}</span>`}<button type="button" onClick=${() => open(e)}>${e.title}</button>${e.done && e.at && html`<small>${fmtDate(e.at, { year: false, week: false })}</small>`}${L.star && html`<button type="button" class=${cx('cl-star1', e.star && 'is-on')} aria-label=${e.star ? '拿掉喜歡' : '最喜歡這首'} aria-pressed=${!!e.star} onClick=${() => flip(e, 'star')}><${Icon} n="heart" fill=${e.star} /></button>`}</div>`;
    return html`<button type="button" key=${e.id} class="cl-ev" onClick=${() => open(e)}>${L.face && html`<span class="cl-face1">${photoOf(e) ? html`<${Img} id=${photoOf(e)} />` : [...(e.name || '？')][0]}</span>`}<div><b>${L.face ? e.name : e.date ? fmtDate(e.date) : ''}</b>${L.side(e, s) && html`<small>${L.side(e, s)}</small>`}${L.text(e) && html`<p>${L.text(e)}</p>`}</div></button>`; })}</div></section>`;
}
const Facts = ({ rows, onEdit }) => html`<dl class="cl-facts">${rows.filter(([, v]) => v).map(([k, v, run]) => html`<div key=${k}><dt>${k}</dt><dd>${run ? html`<button type="button" onClick=${run}>${v}</button>` : v}</dd></div>`)}<button type="button" class="cl-more" onClick=${onEdit}><${Icon} n="pencil" />改資料</button></dl>`;

export default function Item({ id }) {
  const x = itemOf(id), pane = usePane(), s = x && shelfOf(x.part), url = useBlobUrl(x && photoOf(x)); usePlace({ title: x?.title || '收藏', ids: x ? [x.id] : [], text: x ? `正在看收藏「${x.title}」：${s.name}，${s.words[x.state]}，${progressText(x, s)}` : '' });
  // 封面的顏色算一次就記著，書背和背景都用它
  useEffect(() => { if (!url || !x || x.pal) return; let on = true; const im = new Image(); im.onload = async () => { const p = (await colorsOf(im, 3).catch(() => [])).map((c) => c.hex); if (on && p.length) save(x, { pal: p }, '封面顏色', { undo: false }); }; im.src = url; return () => { on = false; }; }, [url]);
  if (!x) return html`<${Gone} what="這一件" home="#/collection" />`; if (x.part === 'playlist') return html`<${Lazy} load=${songs} id=${x.id} />`;
  const style = styleOf(s), T = today(), edit = () => editSheet(x, (d) => save(x, { ...d, ...('photo' in d && { pal: null }) }), drop), drop = () => { remove(x); toast('移到垃圾桶', { undo: true }); pane.go('#/collection/' + x.part, { replace: true }); }, photo = (p) => save(x, { photo: p, pal: null }, '換封面');
  const lendNow = async () => { const who = (await prompt({ title: '借給誰？', placeholder: '名字', ok: '記下來' }))?.trim(); if (who) { lend(x, who); toast(`借給${who}`, { undo: true }); } }, state = (e) => menu(e.currentTarget, STATES.map((k) => ({ label: s.words[k], checked: x.state === k, run: () => { if (k !== x.state) { setState(x, k); toast(s.words[k], { undo: true }); } } })));
  const more = () => [{ label: '改資料', icon: 'pencil', run: edit }, { label: x.photo?.length ? '看封面' : '換封面', icon: 'image', run: () => (x.photo?.length ? lightbox([{ blobId: photoOf(x) }]) : document.querySelector('.cl-hero-c')?.click()) }, ...(x.state === 'done' ? [{ label: `再${({ book: '讀', comic: '看', music: '聽', game: '玩', trpg: '跑' })[x.part] || '看'}一次`, icon: 'rotate-ccw', run: () => { setState(x, 'doing'); toast('重新開始，上次的日期記在「看過幾次」', { undo: true }); } }] : []), { label: x.lentTo ? `${x.lentTo}還我了` : '借給別人', icon: 'hand-helping', run: () => (x.lentTo ? (giveBack(x), toast('還回來了', { undo: true })) : lendNow()) }, { label: '放進展覽', icon: 'frame', run: () => pane.go(link('gallery', ['new'], { item: x.id })) }, { label: '分享文字', icon: 'share', run: () => shareText([`${s.name}《${x.title}》${x.creator ? ' ' + x.creator : ''}`, scoreText(x.score, style), x.review].filter(Boolean).join('\n'), x.title) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }];
  const lent = x.lentTo && html`<p class="cl-out"><${Icon} n="hand-helping" /><span>借給 <b>${x.lentTo}</b>${x.lentAt ? `，${Math.max(0, diffDays(x.lentAt, T))} 天了` : ''}</span><button type="button" onClick=${() => { giveBack(x); toast('還回來了', { undo: true }); }}>還回來了</button></p>`, logs = [...new Set([...s.logs, ...(x.times?.length ? ['times'] : [])])];
  return html`<${Page} back=${() => pane.go('#/collection/' + x.part)} title=${s.name} more=${more} class="cl-page"><article class=${cx('cl-it is-' + s.shape, x.state === 'doing' && 'is-doing')} style=${{ '--tone': toneFor(x)[0] }}>
    <header class="cl-hero"><button type="button" class="cl-hero-c" aria-label="換封面" onClick=${(e) => coverMenu(e.currentTarget, x, photo)}>${s.shape === 'sleeve' && html`<span class="cl-disc" />`}<${Cover} x=${x} shelf=${s} /></button><div><h1><${EditText} value=${x.title} onSave=${(title) => title && save(x, { title })} /></h1><p>${[x.creator, x.year].filter(Boolean).join('・') || html`<button type="button" onClick=${edit}>加上${s.by}、年份</button>`}</p><div class="cl-hero-a"><button type="button" class=${cx('cl-state is-' + x.state)} aria-haspopup="menu" onClick=${state}>${s.words[x.state]}<${Icon} n="chevron-down" /></button>${x.url && html`<${Btn} href=${x.url} icon="external-link" target="_blank" rel="noopener noreferrer">打開網頁</${Btn}>`}</div>${style !== 'none' && html`<${ScoreInput} value=${x.score} style=${style} onChange=${(n) => rate(x, n)} />`}</div></header>
    ${lent}<div class="cl-cols"><div>${s.unit && x.state !== 'want' && html`<${At} x=${x} s=${s} key=${x.id} />`}<section class="cl-review"><h2>心得</h2><${EditText} tag="p" multiline value=${x.review || ''} placeholder="寫幾句" onSave=${(review) => save(x, { review }, '寫心得')} /></section>${logs.map((k) => html`<${Log} key=${k} x=${x} s=${s} id=${k} />`)}</div>
    <aside><${Facts} onEdit=${edit} rows=${[['開始', x.startedAt && fmtDate(x.startedAt)], [s.words.done, x.doneAt && fmtDate(x.doneAt)], ['平台', x.platform], ['首播', x.firstAir && fmtDate(x.firstAir)], ['放在', x.place], ['ISBN', x.isbn], ['標籤', x.tags?.length ? x.tags.map((t) => '#' + t).join('　') : '']]} /><${Lazy} load=${extra} id=${x.id} part=${x.part} /><${Relations} id=${x.id} title="連到" /></aside></div></article></${Page}>`;
}

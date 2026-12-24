// 看一張照片。點一下只剩照片；說明、人物、地點都在「資訊」裡，直接改。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { link, useBare, usePane } from '../../core/router.mjs';
import { atISO } from '../../core/time.mjs';
import { Btn, Chip, DateField, EditText, Icon, IconBtn, TagField, TimeField, allTags, cx, menu, sheet, toast, useHotkey } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { aboutOf, loadAbout, loadTexts, textOf } from '../files/about.mjs';
import { Scene } from '../files/see-view.mjs';
import { Gone, attempt } from '../home/life/kit.mjs';
import { addWho, albumsWith, clockOf, dayOf, dimOf, dropPhotos, keyOfWho, listOf, nameOfWho, photoOf, setFav, setSpot, whenLine } from './data.mjs';
import { cameraLine } from './exif.mjs';
import { albumSheet, pickSpot, pickWho } from './pick.mjs';
import { shareSheet } from './share.mjs';
import { Stage } from './stage.mjs';
import { Thumb } from './thumb.mjs';

const save = (id, patch, label = '修改照片') => store.update(id, patch, { label, merge: 'photo-' + id });
const mb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);

/** 照片的資料，都可以直接改 */
export function Info({ id, onMark, onGo }) {
  const o = photoOf(id), pane = usePane(), [busy, setBusy] = useState(false); useEffect(() => { loadAbout(); loadTexts(); }, []); if (!o) return null;
  const [w, h] = dimOf(o), cam = cameraLine(o.cam), books = albumsWith(o.id), words = o.blobId ? textOf(o.blobId) : '', go = (x) => { onGo?.(); pane.go(x); };
  const where = async () => { const s = await pickSpot(o.spot); if (s !== undefined) setSpot([o.id], s); }, day = dayOf(o), time = clockOf(o);
  const read = async () => { setBusy(true); await attempt(async () => { const { readWords } = await import('./words.mjs'); return readWords([o]); }, (r) => (r.found ? '讀好了，現在搜尋得到' : '這張照片裡沒有看到字')); setBusy(false); };
  return html`<div class="al-info">
    <${EditText} multiline tag="p" class="al-note" value=${o.note || ''} placeholder="寫一句說明" onSave=${(v) => save(o.id, { note: v.trim() })} />
    <dl><div><dt><${Icon} n="calendar" /></dt><dd class="al-when"><${DateField} value=${day} label="拍攝日期" quick=${false} onChange=${(d) => d && save(o.id, { takenAt: atISO(d, time || '12:00') })} /><${TimeField} value=${time || null} label="拍攝時間" onChange=${(t) => save(o.id, { takenAt: atISO(day, t || '12:00') })} /></dd></div>
      <div><dt><${Icon} n="map-pin" /></dt><dd><button type="button" class=${cx('al-line', !o.spot?.name && 'is-none')} onClick=${where}>${o.spot?.name || '加地點'}</button>${o.spot?.name && html`<a href=${link('album', ['where', o.spot.name])}>這裡的照片</a>`}${o.spot?.lat !== undefined && !o.spot.about && html`<small>照片裡記著座標，分享時會先拿掉</small>`}</dd></div>
      <div><dt><${Icon} n="user" /></dt><dd class="cz-chips">${(o.people || []).map((p) => html`<${Chip} key=${keyOfWho(p)} onClick=${() => go(link('album', ['who', keyOfWho(p)]))} onRemove=${() => save(o.id, { people: o.people.filter((x) => keyOfWho(x) !== keyOfWho(p)) }, '拿掉人物')}>${nameOfWho(p)}</${Chip}>`)}<${Chip} icon="plus" onClick=${async () => { if (onMark) onMark(); else { const p = await pickWho(); if (p) addWho([o.id], p); } }}>${o.people?.length ? '加人' : '標人物'}</${Chip}></dd></div>
      <div><dt><${Icon} n="hash" /></dt><dd><${TagField} value=${o.tags || []} suggest=${allTags()} onChange=${(tags) => save(o.id, { tags })} /></dd></div>
      <div><dt><${Icon} n="album" /></dt><dd class="cz-chips">${books.map((a) => html`<${Chip} key=${a.id} onClick=${() => go('#/album/a/' + a.id)}>${a.title}</${Chip}>`)}<${Chip} icon="plus" onClick=${() => albumSheet([o.id])}>放進相簿</${Chip}></dd></div></dl>
    ${o.blobId && html`<div class="al-words"><h3>圖片描述</h3><${Scene} key=${o.id} id=${o.blobId} /></div>`}
    ${words ? html`<div class="al-words"><h3>照片裡的字</h3><p>${words.slice(0, 600)}</p></div>` : o.blobId && !aboutOf(o.blobId).read && html`<${Btn} kind="plain" size="s" icon="scan-text" busy=${busy} onClick=${read}>讀出照片裡的字</${Btn}>`}
    <p class="al-tech">${[`${w} × ${h}`, mb(o.size), cam, o.from && `來自${o.from}`].filter(Boolean).join('・')}</p></div>`;
}
/** 手機滑動看隔壁；平板電腦右邊可以一直開著資訊 */
export default function Viewer({ id, scope = '' }) {
  const pane = usePane(), o = photoOf(id), list = useMemo(() => { const l = listOf(scope); return l.some((x) => x.id === id) ? l : o ? [o] : []; }, [scope, id, o]), i = list.findIndex((x) => x.id === id);
  const [clean, setClean] = useState(false), wide = pane.size !== 'narrow', [side, setSide] = useState(() => settings.peek('album.info', false)), [marking, setMarking] = useState(false), show = o && list[i]; useBare(true);
  const home = scope ? link('album', scope.split(':').length > 1 ? [scope.split(':')[0], scope.split(':').slice(1).join(':')] : [scope]) : '#/album', out = () => pane.back(), to = (n) => list[n] && pane.go(link('album', ['p', list[n].id], { in: scope }), { replace: true });
  usePlace(o ? { title: o.note || o.title, ids: [o.id], text: [whenLine(o), o.spot?.name, o.note, (o.people || []).map(nameOfWho).join('、')].filter(Boolean).join('\n') } : null);
  useHotkey('ArrowRight', () => to(i + 1)); useHotkey('ArrowLeft', () => to(i - 1)); useHotkey('Escape', () => (marking ? setMarking(false) : out())); useHotkey('i', () => info()); useHotkey('f', () => fav()); if (!show) return html`<${Gone} what="這張照片" home="#/album" />`;
  const fav = () => setFav([o.id], !o.pinned), drop = () => { const n = list[i + 1] || list[i - 1]; dropPhotos([o.id]); toast('移到垃圾桶', { undo: true }); if (n) pane.go(link('album', ['p', n.id], { in: scope }), { replace: true }); else pane.go(home, { replace: true }); };
  const info = () => { if (wide) { settings.set('album.info', !side); setSide(!side); return; } sheet(({ close }) => html`<${Info} id=${o.id} onGo=${close} onMark=${() => { close(); setMarking(true); }} />`, { title: whenLine(o) || '照片', size: 'm' }); };
  const mark = async (x, y) => { const p = await pickWho(); if (!p) return; addWho([o.id], { ...p, x: +x.toFixed(3), y: +y.toFixed(3) }); setMarking(false); toast(`標上${p.name}`, { undo: true }); };
  const more = () => [{ label: '放進相簿', icon: 'album', run: () => albumSheet([o.id]) }, { label: '找很像的', icon: 'images', run: () => pane.go(link('album', ['tidy'], { like: o.id })) }, { label: '從這張開始播放', icon: 'play', run: () => pane.go(link('album', ['show'], { in: scope, at: o.id })) }, { label: '寫成回憶', icon: 'feather', run: () => pane.go(link('memories', ['new'], { photo: o.id })) }, '-', o.edited && { label: '回到原圖', icon: 'undo-2', run: () => { store.update(o.id, { edited: null, edit: null }, { label: '回到原圖' }); toast('回到原圖了', { undo: true }); } }, { label: '不放在相冊裡', icon: 'eye-off', sub: '檔案櫃還找得到', run: () => { store.update(o.id, { offWall: true }, { label: '不放在相冊裡' }); toast('不放在相冊裡了', { undo: true }); pane.go(home, { replace: true }); } }, { label: '刪除', icon: 'trash-2', danger: true, run: drop }].filter(Boolean);
  const bar = [{ icon: 'heart', label: o.pinned ? '拿掉最愛' : '加到最愛', on: !!o.pinned, run: fav }, { icon: 'sliders-horizontal', label: '修圖', run: () => pane.go(link('album', ['edit', o.id])) }, { icon: 'share', label: '分享', run: () => shareSheet([o]) }, { icon: 'info', label: '資訊', on: wide && side, run: info }];
  const names = marking ? (o.people || []).filter((p) => p.x !== undefined) : [];
  return html`<div class=${cx('al-v', clean && 'is-clean', wide && side && !clean && 'has-side')}>
    <header><${IconBtn} n="arrow-left" label="返回" onClick=${out} /><div class="al-v-t"><b>${whenLine(o)}</b><small>${[o.spot?.name, (o.people || []).map(nameOfWho).join('、')].filter(Boolean).join('・')}</small></div>${wide && bar.map((b) => html`<${IconBtn} key=${b.icon} n=${b.icon} label=${b.label} on=${b.on} onClick=${b.run} class=${cx(b.icon === 'heart' && b.on && 'al-heart')} />`)}<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, more())} /></header>
    <${Stage} list=${list} i=${i} onIndex=${to} onTap=${() => setClean(!clean)} onClose=${out} marking=${marking} onMark=${mark} over=${names.map((p) => html`<span key=${keyOfWho(p)} class="al-name" style=${{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>${nameOfWho(p)}</span>`)} />
    ${marking && html`<p class="al-tip">點一下那個人的臉<button type="button" onClick=${() => setMarking(false)}>完成</button></p>`}
    ${!marking && o.note && html`<p class="al-cap">${o.note}</p>`}
    ${list.length > 1 && !marking && html`<${Strip} list=${list} i=${i} onPick=${to} />`}
    ${!wide && html`<footer>${bar.map((b) => html`<button type="button" key=${b.icon} class=${cx(b.on && b.icon === 'heart' && 'al-heart')} aria-label=${b.label} aria-pressed=${b.on} onClick=${b.run}><${Icon} n=${b.icon} fill=${b.on && b.icon === 'heart'} /><span>${b.label === '拿掉最愛' || b.label === '加到最愛' ? '最愛' : b.label}</span></button>`)}</footer>`}
    ${wide && side && !clean && html`<aside><${Info} id=${o.id} onMark=${() => setMarking(true)} /></aside>`}</div>`;
}
/** 底下一條小圖，知道前後是什麼 */
function Strip({ list, i, onPick }) { const a = Math.max(0, i - 14), near = list.slice(a, i + 15); return html`<div class="al-strip" aria-hidden="true"><div style=${{ transform: `translateX(${-(i - a) * 38 - 19}px)` }}>${near.map((o, k) => html`<button type="button" tabindex="-1" key=${o.id} class=${cx(a + k === i && 'is-on')} onClick=${() => onPick(a + k)}><${Thumb} o=${o} /></button>`)}</div></div>`; }

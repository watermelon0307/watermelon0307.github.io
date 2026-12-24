// 照片、錄音、來源怎麼放上去、怎麼看。丟新的點子和舊的紙條都用這一份。
import { html, signal, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { Btn, Icon, IconBtn, Img, cx, lightbox, menu, pickObject, prompt, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { pickPhotos } from '../countdown/photo.mjs';
import { cleanUrl, hostOf } from '../clipper/url.mjs';
import { takeMic } from '../voice/mic.mjs';
import { attach, detach, extrasOf, photoFiles, soundFile } from './extras.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const bad = (e) => toast(e?.message || '沒有放上去，再試一次', { tone: 'bad' });

// ── 放上去 ──
const addPhoto = async (at, put) => { try { const ids = await pickPhotos({ multiple: true, at }); if (ids.length) put({ photos: await photoFiles(ids) }); } catch (e) { bad(e); } };
const addSound = (at, put) => record((s) => put({ sounds: [s] }));
async function addLink(at, put) { const url = await prompt({ title: '從哪個網頁來的', placeholder: '貼上網址', ok: '好', validate: (v) => (cleanUrl(v) ? '' : '這不像網址，再看一下') }); if (url) put({ sources: [{ url: cleanUrl(url), title: hostOf(cleanUrl(url)) }] }); }
async function addObject(at, put) { const o = await pickObject(at, { title: '從哪個東西想到的' }); if (o) put({ sources: [{ id: o.id }] }); }
const WAYS = [{ v: 'photo', label: '照片', icon: 'image', run: addPhoto }, { v: 'sound', label: '錄一段', icon: 'mic', run: addSound }, { v: 'link', label: '來源網址', icon: 'link', run: addLink }, { v: 'object', label: '芝芝裡的東西', icon: 'at-sign', run: addObject }];
/** 迴紋針：選要附什麼。put 收到 { photos } 或 { sounds } 或 { sources } */
export const Clip = ({ put, size }) => html`<${IconBtn} n="paperclip" size=${size} label="附上照片、錄音或來源" onClick=${(e) => { const at = e.currentTarget; menu(at, WAYS.map((w) => ({ label: w.label, icon: w.icon, run: () => w.run(at, put) })), { title: '附上' }); }} />`;

async function record(onDone) { const { useRecorder } = await import('../notes/types/kit.mjs'); return sheet(({ close }) => html`<${Recorder} use=${useRecorder} done=${(s) => { close(); if (s) onDone(s); }} />`, { title: '錄一段', size: 's' }); }
function Recorder({ use, done }) {
  const rec = use(async (r) => done(r.blobId ? await soundFile(r) : null)), once = useRef(false);
  useEffect(() => { const free = takeMic('bottle'); if (!once.current) { once.current = true; rec.start(); } return free; }, []);
  return html`<div class="bt-rec">${rec.error ? html`<p>${rec.error}</p><${Btn} block onClick=${rec.start}>再試一次</${Btn}>` : html`<b>${fmtClock(rec.secs || 0)}</b><span class="bt-lv" style=${{ '--v': Math.max(0.05, rec.level || 0) }} /><p>${rec.text || (rec.live ? '正在聽…' : '等你允許使用麥克風')}</p><${Btn} kind="primary" size="l" block icon="check" disabled=${!rec.live} onClick=${rec.stop}>錄好了</${Btn}>`}</div>`;
}

// ── 看、聽 ──
let audio = null; const playing = signal({ id: null, t: 0 });
const hush = () => { audio?.pause(); audio = null; playing.value = { id: null, t: 0 }; };
async function toggle(s) {
  const was = playing.peek().id; hush(); if (was === s.blobId) return; const url = await blobs.url(s.blobId); if (!url) { toast('這段錄音不在這台裝置上，先同步一次', { tone: 'warn' }); return; }
  audio = new Audio(url); playing.value = { id: s.blobId, t: 0 }; audio.ontimeupdate = () => { if (audio) playing.value = { id: s.blobId, t: audio.currentTime }; }; audio.onended = hush; audio.play().catch(() => { hush(); toast('這個瀏覽器放不出這段錄音', { tone: 'bad' }); });
}
export function Sound({ s }) {
  const on = playing.value.id === s.blobId, all = s.duration ?? s.dur ?? 0; useEffect(() => () => { if (playing.peek().id === s.blobId) hush(); }, [s.blobId]);
  return html`<button type="button" class=${cx('bt-snd', on && 'is-on')} aria-label=${on ? '停下來' : `播放錄音，${fmtClock(all)}`} onClick=${() => toggle(s)} style=${{ '--v': on && all ? Math.min(1, playing.value.t / all) : 0 }}><${Icon} n=${on ? 'pause' : 'play'} fill /><i /><span class="num">${fmtClock(on ? playing.value.t : all)}</span></button>`;
}
export function Source({ s }) { const pane = usePane(); return html`<a class="bt-src" href=${s.href} target=${s.url ? '_blank' : undefined} rel="noopener noreferrer" onClick=${(e) => { if (s.url || !s.href) return; e.preventDefault(); pane.go(s.href); }}><${Icon} n=${s.icon} /><span>${s.title}</span></a>`; }
export const Photos = ({ list }) => html`<div class=${cx('bt-ph', list.length > 1 && 'is-many')} style=${{ '--n': Math.min(3, list.length) }}>${list.slice(0, 6).map((m, i) => html`<button type="button" key=${m.id} aria-label="看大圖" onClick=${() => lightbox(list.map((x) => ({ blobId: x.blobId, url: x.url, caption: x.note || '' })), i)}><${Img} id=${m.blobId || m.url} />${i === 5 && list.length > 6 && html`<em>+${list.length - 6}</em>`}</button>`)}</div>`;
export const Thumb = ({ m }) => html`<span class="bt-th"><${Img} id=${m.blobId || m.url} /></span>`;

const Off = ({ onClick }) => html`<button type="button" class="bt-off" aria-label="拿掉" onClick=${onClick}><${Icon} n="x" /></button>`, titleFor = (s) => s.title || store.peek(s.id)?.title || '來源';
/** 還沒丟進去之前，先排在輸入列下面 */
export function Waiting({ parts, onChange }) {
  const drop = (key, i) => onChange({ ...parts, [key]: parts[key].filter((_, k) => k !== i) }); if (!parts.photos.length && !parts.sounds.length && !parts.sources.length) return null;
  return html`<div class="bt-wait">${parts.photos.map((p, i) => html`<span key=${p.blobId}><${Thumb} m=${p} /><${Off} onClick=${() => drop('photos', i)} /></span>`)}${parts.sounds.map((s, i) => html`<span key=${s.blobId}><${Sound} s=${s} /><${Off} onClick=${() => drop('sounds', i)} /></span>`)}${parts.sources.map((s, i) => html`<span key=${s.url || s.id}><em class="bt-src"><${Icon} n="link" /><span>${titleFor(s)}</span></em><${Off} onClick=${() => drop('sources', i)} /></span>`)}</div>`;
}
/** 一張舊紙條附了什麼，可以再加、可以拿掉。first：芝芝帶你來加的那一種 */
export function openExtras(id, first) {
  return sheet(() => {
    const x = extrasOf(store.get(id)), put = (p) => { attach(id, p); toast('附上去了', { undo: true }); }, off = (p) => { detach(id, p); toast('從紙條上拿掉了', { undo: true }); };
    const row = (key, lead, title, part) => html`<div class="bt-row" key=${key}>${lead}<span>${title}</span><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => off(part)} /></div>`;
    return html`<div class="bt-ex">${x.photos.map((m) => row(m.id, html`<${Thumb} m=${m} />`, m.title || '照片', m))}${x.sounds.map((m) => row(m.id, html`<${Sound} s=${m} />`, m.title, m))}${x.sources.map((s) => row(s.id || s.url, html`<span class="bt-th"><${Icon} n=${s.icon} /></span>`, s.title, s))}
      <div class="bt-ways">${WAYS.map((w) => html`<${Btn} key=${w.v} icon=${w.icon} kind=${w.v === first ? 'primary' : undefined} onClick=${(e) => w.run(e.currentTarget, put)}>${w.label}</${Btn}>`)}</div></div>`;
  }, { title: '照片、錄音、來源', icon: 'paperclip', size: 's' });
}

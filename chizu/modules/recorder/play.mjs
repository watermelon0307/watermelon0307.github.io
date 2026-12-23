// 錄完的一段：聽、標記、看文字、變成筆記。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtRelDay, timeOf } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Chip, EditText, Icon, IconBtn, Note, Page, Progress, Section, confirm, cx, menu, objectMenu, removeObject, sheet, toast, useAsync, useHotkey } from '../../core/ui.mjs';
import { quietSpots } from '../media/engine/audio.mjs';
import { addMark, dropMark, editMark, wavesOf } from '../media/data.mjs';
import { makeDeck, nowId, tellSystem, voice } from '../media/deck.mjs';
import { clearJob, running, transcribe } from '../media/jobs.mjs';
import { clock, lineAt, paragraphs, spanText } from '../media/logic.mjs';
import { toNote, when } from './data.mjs';
import { savedBy, skipTo } from './sound.mjs';
import { PeakWave } from './wave.mjs';

let deck = null; const player = () => { if (!deck) { deck = makeDeck(); const a = new Audio(); a.preload = 'metadata'; deck.attach(a); } return deck; };
const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
/** 放這一段的聲音。離開這一頁就停 → { deck, peaks, gone } */
export function useSound(o, start = 0) {
  const d = player(), [blob] = useAsync(() => blobs.blob(o.blobId).then((b) => b || false), [o.blobId]), [peaks] = useAsync(() => (o.blobId ? wavesOf(o.id) : null), [o.id, o.blobId, o.peaks]);
  useEffect(() => { if (!blob) return; const url = URL.createObjectURL(blob); d.el.src = url; d.dur.value = o.duration || 0; d.t.value = 0; d.setRate(settings.peek('recorder.rate', 1)); if (start) d.seek(start); tellSystem(d, { title: o.title, artist: '錄音筆' }); const other = d.playing.subscribe((on) => { if (on && nowId.peek()) voice().pause(); }); return () => { other(); d.pause(); d.el.removeAttribute('src'); d.el.load(); URL.revokeObjectURL(url); }; }, [blob]);
  return { deck: d, peaks, gone: blob === false };
}
export function Transport({ deck: d, dur, extra }) {
  const on = d.playing.value; useHotkey('space', () => d.toggle()); useHotkey('arrowleft', () => d.nudge(-5)); useHotkey('arrowright', () => d.nudge(5));
  return html`<div class="rec-ctrl"><${IconBtn} n="rotate-ccw" label="倒退 10 秒" onClick=${() => d.nudge(-10)} /><button type="button" class="rec-play" aria-label=${on ? '暫停' : '播放'} onClick=${d.toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button><${IconBtn} n="rotate-cw" label="前進 10 秒" onClick=${() => d.nudge(10)} />${extra}</div>`;
}
export const Times = ({ deck: d, dur }) => html`<p class="rec-times num"><span>${clock(d.t.value)}</span><span>${clock(dur)}</span></p>`;

/** 分享、下載。有其他人的聲音，先問一句 */
export async function share(o) {
  if (o.others && !(await confirm({ title: '分享前先問過對方', text: '這段錄音裡有其他人的聲音。', ok: '問過了' }))) return; const { Export } = await import('./cut.mjs'); sheet(({ close }) => html`<${Export} o=${o} close=${close} />`, { title: '存成檔案', size: 's' });
}
/** 文字：有就照段落排，播到哪亮到哪；沒有就說怎麼來 */
function Words({ o, deck: d }) {
  const list = o.transcript || [], parts = useMemo(() => paragraphs(list), [list]), box = useRef(), job = running.value[o.id], pane = usePane(), [busy, setBusy] = useState(false);
  useEffect(() => { let was = -1; return d.t.subscribe((t) => { const i = d.playing.peek() || t ? lineAt(list, t) : -1; if (i === was) return; box.current?.querySelector(`[data-i="${was}"]`)?.classList.remove('is-now'); box.current?.querySelector(`[data-i="${i}"]`)?.classList.add('is-now'); was = i; }); }, [list, d]);
  // 有接會聽聲音的服務就直接做，先說清楚聲音會送去哪；沒有就到影音頁，那裡有其他辦法
  const write = async () => { setBusy(true); try { const { plan } = await import('../media/jobs.mjs'), p = await plan(o); if (p.local || (await confirm({ title: '變成文字', text: `${p.text}。`, ok: '開始' }))) transcribe(o.id, { ear: p.ear }).catch(() => {}); } catch { pane.go('#/media/' + o.id); } setBusy(false); };
  if (job?.state === 'run') return html`<${Section} title="逐字稿"><p class="rec-dim">${job.step || '正在變成文字'}。可以先去做別的事。</p><${Progress} value=${job.total ? job.done / job.total : 0} label="變成文字的進度" /></${Section}>`;
  if (!list.length) return html`<${Section} title="逐字稿">${job?.error && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => { clearJob(o.id); write(); }}>再試一次</${Btn}>`}>${job.error.message || String(job.error)}</${Note}>`}<div class="rec-none"><p>還沒有文字。</p><${Btn} icon="captions" busy=${busy} onClick=${write}>變成文字</${Btn}></div></${Section}>`;
  let n = 0; return html`<${Section} title="逐字稿" action=${html`<a class="rec-link" href=${'#/media/' + o.id}>修改</a>`}><div class="rec-words" ref=${box}>${parts.map((p) => html`<p key=${p.t}><button type="button" class="rec-t num" onClick=${() => d.seek(p.t, { play: true })}>${clock(p.t)}</button><span>${p.who && html`<b>${p.who}</b>`}${p.items.map((x) => { const i = n++; return html`<i key=${i} data-i=${i} onClick=${() => d.seek(x.t, { play: true })}>${x.text}</i>`; })}</span></p>`)}</div></${Section}>`;
}
function Marks({ o, deck: d }) {
  const list = o.marks || []; return html`<${Section} title="標記" action=${html`<${Btn} size="s" kind="plain" icon="flag" onClick=${() => addMark(o.id, { t: d.t.peek(), text: '' })}>標在 ${clock(d.t.value)}</${Btn}>`}>${list.length ? html`<ol class="rec-marks">${list.map((m) => html`<li key=${m.id || m.t}><button type="button" class="rec-t num" onClick=${() => d.seek(m.t, { play: true })}>${clock(m.t)}</button><${EditText} value=${m.text} placeholder="補一句話" onSave=${(v) => editMark(o.id, m.id, { text: v.trim() })} /><${IconBtn} n="x" size="s" label="拿掉標記" onClick=${() => { dropMark(o.id, m.id); toast('拿掉了', { undo: true }); }} /></li>`)}</ol>` : html`<p class="rec-dim">聽到重要的地方，標起來，之後直接跳過去。</p>`}</${Section}>`;
}
function Points({ o, deck: d }) {
  const [busy, setBusy] = useState(false), has = (o.transcript || []).reduce((n, l) => n + l.text.length, 0) > 20; if (!has) return null; const run = async () => { setBusy(true); try { const { digest } = await import('../voice/digest.mjs'), r = await digest({ lines: o.transcript }, { title: o.title }); store.update(o.id, { digest: r }, { label: '整理重點' }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  if (!o.digest) return html`<${Btn} class="rec-think" icon="sparkles" busy=${busy} onClick=${run}>整理重點、決定、待辦</${Btn}>`; return html`<${Later} o=${o} deck=${d} busy=${busy} again=${run} />`;
}
function Later({ o, deck: d, busy, again }) { const [m] = useAsync(() => import('../voice/digest-view.mjs'), []); return m ? html`<${m.Digest} value=${o.digest} from=${o.id} busy=${busy} again=${again} onTime=${(t) => d.seek(t, { play: true })} onChange=${(digest) => store.update(o.id, { digest }, { label: '修改重點' })} />` : null; }

export function Play({ o, at }) {
  const pane = usePane(), { deck: d, peaks, gone } = useSound(o, at), quiet = useMemo(() => (peaks?.length ? quietSpots(peaks, { min: 0.8 }) : []), [peaks]), [skip, setSkip] = settings.use('recorder.skip', false), save = savedBy(quiet), [busy, setBusy] = useState(false), dur = o.duration || d.dur.value;
  useEffect(() => (skip && quiet.length ? d.t.subscribe((t) => { if (!d.playing.peek()) return; const to = skipTo(quiet, t); if (to) d.seek(to); }) : undefined), [skip, quiet, d]);
  const note = async () => { if (o.noteId && store.get(o.noteId) && !store.get(o.noteId).deletedAt) return pane.go('#/notes/' + o.noteId); setBusy(true); try { const n = await toNote(o); toast('變成筆記了', { undo: true }); pane.go('#/notes/' + n.id); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); }, edit = (tab) => pane.go(`#/recorder/${o.id}/edit${tab ? '?do=' + tab : ''}`);
  const more = () => [{ label: '剪頭尾', icon: 'scissors', run: () => edit() }, { label: '切成兩段', icon: 'split', run: () => edit('split') }, { label: '變清楚', icon: 'wand-sparkles', run: () => edit('clean') }, o.original && { label: '還原成原本的錄音', icon: 'undo-2', run: async () => { const { restore } = await import('./edit.mjs'); restore(o); toast('還原了', { undo: true }); } }, '-', { label: '存成檔案、轉檔', icon: 'download', run: () => share(o) }, { label: '在影音裡打開', icon: 'audio-lines', run: () => pane.go('#/media/' + o.id) }, ...objectMenu(o, { hide: ['open', 'remove'] }), '-', { label: '移到垃圾桶', icon: 'trash', danger: true, run: () => { removeObject(o); pane.go('#/recorder', { replace: true }); } }];
  const made = o.noteId && store.get(o.noteId) && !store.get(o.noteId).deletedAt, rate = d.rate.value;
  return html`<${Page} class="rec-one" wide back=${pane.size === 'narrow'} title=${html`<h1><${EditText} value=${o.title} onSave=${(title) => title && store.update(o.id, { title }, { label: '改名字' })} /></h1>`} sub=${[`${fmtRelDay(when(o))} ${timeOf(when(o)) || ''}`, spanText(dur), o.others && '有其他人'].filter(Boolean).join('，')} more=${more}
    foot=${html`<div class="rec-foot"><${Btn} kind="primary" size="l" icon="notebook-pen" busy=${busy} onClick=${note}>${made ? '打開筆記' : '變成筆記'}</${Btn}><${IconBtn} n="scissors" label="剪輯" kind="glass" onClick=${() => edit()} /><${IconBtn} n="share-2" label="分享" kind="glass" onClick=${() => share(o)} /></div>`}>
    <div class="rec-cols"><div class="rec-left">${gone ? html`<${Note} tone="warn" icon="file-x">聲音不在這台裝置上。逐字稿和標記都還在。</${Note}>` : html`<${PeakWave} peaks=${peaks} deck=${d} dur=${dur} marks=${o.marks} /><${Times} deck=${d} dur=${dur} /><${Transport} deck=${d} dur=${dur} />
      <p class="rec-chips"><${Chip} onClick=${(e) => menu(e.currentTarget, RATES.map((r) => ({ label: `${r} 倍`, checked: Math.abs(r - rate) < 0.01, run: () => { d.setRate(r); settings.set('recorder.rate', r); } })))}>${rate} 倍</${Chip}><${Chip} on=${skip} icon=${skip ? 'check' : undefined} onClick=${() => setSkip(!skip)}>跳過安靜的地方${save > 5 ? `，省 ${spanText(save)}` : ''}</${Chip}></p>`}<${Marks} o=${o} deck=${d} /></div>
      <div class="rec-right"><${Points} o=${o} deck=${d} /><${Words} o=${o} deck=${d} /></div></div></${Page}>`;
}

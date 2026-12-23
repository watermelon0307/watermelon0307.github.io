// 語音：按一下就錄。錄的時候可以標記重點，聽的時候可以在任何一秒記一筆，點時間就跳回那裡。
import { html, useRef, useState } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, pickFiles, toast, confirm } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { fmtClock } from '../../../core/time.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { useGroups, useRecorder, Level, Text, Piece, orEmpty, addTime, audioBlock } from './kit.mjs';

/** 頁面上的播放器：正在播的那一個，沒有就第一個；給了編號就找那一段 */
export const playerIn = (box, id) => { if (id) return box?.querySelector(`[data-med="${id}"] audio, [data-med="${id}"] video`); const all = [...(box?.querySelectorAll('audio,video') || [])]; return all.find((x) => !x.paused) || all.find((x) => x.currentTime > 0) || all[0]; };
export const seekIn = (box, t, id) => { const el = playerIn(box, id); if (!el) { toast('那一段聲音不在這則筆記裡了', { tone: 'warn' }); return; } el.currentTime = t; el.play().catch(() => {}); el.closest('[data-med]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

export default function Voice({ note, save, apiRef, readOnly }) {
  const box = useRef(), [of, put] = useGroups(note, save, ['rec', 'text'], (b) => (b.type === 'audio' ? 'rec' : 'text')), recs = of('rec'), seek = (t, id) => seekIn(box.current, t, id);
  const add = (list) => put('rec', [...of('rec'), ...list], { label: '加一段錄音' }), rec = useRecorder((r) => add([audioBlock(r, `錄音 ${of('rec').length + 1}`)]));
  const bring = async () => { const f = await pickFiles({ accept: 'audio/*,video/*', multiple: true }); if (f.length) add(await Promise.all(f.map(async (x) => newBlock('audio', { blobId: await blobs.put(x, { name: x.name }), title: x.name.replace(/\.[^.]+$/, '') })))); };
  const mark = () => { const el = playerIn(box.current), id = el?.closest('[data-med]')?.dataset.med; if (el) addTime(apiRef.current, el.currentTime, { id: recs.length > 1 ? id : null }); };
  const patch = (id, p, i) => put('rec', of('rec').map((b) => (b.id === id ? { ...b, ...p } : b)), i || { label: '改錄音' });
  const drop = async (b) => { if (await confirm({ title: `拿掉「${b.title || '錄音'}」？`, text: '這段聲音會離開這則筆記，按復原可以拿回來。', ok: '拿掉', danger: true })) { put('rec', of('rec').filter((x) => x.id !== b.id), { label: '拿掉錄音' }); toast('拿掉了', { undo: true }); } };
  return html`<div class="ntty-voice" ref=${box}>${!readOnly && (rec.live ? html`<section class="ntty-recbox is-live" aria-label="錄音中"><time>${fmtClock(rec.secs)}</time><${Level} v=${rec.level} />${rec.text ? html`<p>${rec.text}</p>` : html`<p class="is-dim">${rec.state === 'held' ? '暫停了' : '在聽了'}</p>`}
      ${rec.marks.length > 0 && html`<p class="ntty-mk">${rec.marks.map((m, i) => html`<span key=${i}><${Icon} n="flag" />${fmtClock(m.t)}</span>`)}</p>`}
      <div class="ntty-acts"><${Btn} icon="flag" onClick=${() => rec.mark()}>標記這裡</${Btn}><${Btn} icon=${rec.state === 'held' ? 'play' : 'pause'} onClick=${rec.hold}>${rec.state === 'held' ? '繼續' : '暫停'}</${Btn}><${Btn} kind="primary" icon="square" onClick=${rec.stop}>停下來存好</${Btn}></div></section>`
      : html`<section class=${'ntty-recbox' + (recs.length ? ' is-small' : '')}><button type="button" class="ntty-big" aria-label="開始錄音" disabled=${rec.state === 'wait'} onClick=${rec.start}><${Icon} n="mic" /></button><p>${rec.error ? html`<span class="is-bad">${rec.error}</span>` : rec.state === 'wait' ? '等麥克風' : recs.length ? '再錄一段' : '按一下開始錄'}</p><${Btn} size="s" kind="plain" icon="file-up" onClick=${bring}>放錄音檔</${Btn}></section>`)}
    ${recs.map((b) => html`<section key=${b.id} data-med=${b.id} class="ntty-track"><div class="ntty-track-m"><${Piece} block=${b} readOnly=${readOnly} onChange=${(p, i) => patch(b.id, p, i)} />${!readOnly && html`<${IconBtn} n="trash-2" label="拿掉這段錄音" size="s" onClick=${() => drop(b)} />`}</div>
      ${b.transcript?.length > 0 && html`<${Words} lines=${b.transcript} seek=${(t) => seek(t, b.id)} onUse=${readOnly ? null : () => { apiRef.current?.insert(b.transcript.map((l) => newBlock('paragraph', { content: l.text })), null); toast('放到下面了', { undo: true }); }} />`}</section>`)}
    ${(recs.length > 0 || of('text').length > 0 || readOnly) && html`<div class="ntty-more">${recs.length > 0 && !readOnly && html`<button type="button" class="ntty-quiet" onClick=${mark}><${Icon} n="clock" />在聽到的地方記一筆</button>`}<${Text} note=${note} seek=${seek} blocks=${orEmpty(of('text'))} apiRef=${apiRef} readOnly=${readOnly} placeholder="聽到什麼，寫在這裡" onChange=${(l, i) => put('text', l, i)} /></div>`}</div>`;
}
/** 逐字稿：預設收起來，點一句就從那一句開始播 */
export function Words({ lines, seek, onUse, now = -1, open: first = false, label = '文字' }) {
  const [open, set] = useState(first);
  return html`<div class="ntty-words"><header><button type="button" class="ntty-fold" aria-expanded=${open} onClick=${() => set(!open)}><${Icon} n="chevron-right" />${label}<span>${lines.length} 句</span></button>${onUse && html`<${Btn} size="s" kind="plain" onClick=${onUse}>放進筆記</${Btn}>`}</header>
    ${open && html`<ol>${lines.map((l, i) => html`<li key=${i} class=${i === now ? 'is-now' : ''}><button type="button" onClick=${() => seek(l.t)}><time>${fmtClock(l.t)}</time><span>${l.text}${l.tr && html`<small>${l.tr}</small>`}</span></button></li>`)}</ol>`}</div>`;
}

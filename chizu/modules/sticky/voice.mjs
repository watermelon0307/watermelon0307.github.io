// 便利貼上的錄音：錄一段、放出來聽。錄的時候聽得懂的字會順便寫上去。
import { html, useEffect, useRef } from '../../core/lib.mjs';
import { sheet, Btn, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { fmtClock } from '../../core/time.mjs';

let audio = null, playing = null;
export async function play(o) {
  if (audio && playing === o.id && !audio.paused) { audio.pause(); return; } audio?.pause(); const url = await blobs.url(o.audio.blobId); if (!url) { toast('這段錄音不在這台裝置上', { tone: 'warn' }); return; }
  audio = new Audio(url); playing = o.id; audio.play().catch(() => toast('這個瀏覽器放不出這段錄音', { tone: 'bad' }));
}
/** id 沒給就貼一張新的（要給 session） */
export async function record(id, session) { const { useRecorder } = await import('../notes/types/kit.mjs'); return sheet(({ close }) => html`<${Recorder} use=${useRecorder} id=${id} session=${session} close=${close} />`, { title: '錄一段', size: 's' }); }
function Recorder({ use, id, session, close }) {
  const done = ({ blobId, dur, transcript }) => { close(); if (!blobId) { toast('沒有錄到聲音，再試一次', { tone: 'warn' }); return; } const words = (transcript || []).map((l) => l.text).join('').trim(), sound = { blobId, sec: Math.round(dur) }; if (id) store.update(id, { audio: sound }, { label: '錄音' }); else session?.put({ content: words || '錄音', audio: sound }, null, '錄一張便利貼'); }, rec = use(done), started = useRef(false); useEffect(() => { if (!started.current) { started.current = true; rec.start(); } }, []);
  return html`<div class="sw-rec">${rec.error ? html`<p>${rec.error}</p><${Btn} block onClick=${rec.start}>再試一次</${Btn}>` : html`<b>${fmtClock(rec.secs || 0)}</b><span class="sw-lv" style=${{ '--v': Math.max(0.06, rec.level || 0) }} /><p>${rec.text || (rec.live ? '正在聽…' : '等麥克風打開…')}</p><${Btn} kind="primary" block icon="check" disabled=${!rec.live} onClick=${rec.stop}>說完了</${Btn}>`}</div>`;
}

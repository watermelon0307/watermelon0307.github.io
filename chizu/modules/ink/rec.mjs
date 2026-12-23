// 寫字時的錄音。換頁也不會停；畫面上（狀態列）一直看得到正在錄，誰都可以按停。
// 錄別人之前一定要先說：consent() 沒有得到同意就拿不到錄音機。
import { signal, html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { sheet, toast, confirm, Btn, Check, Icon } from '../../core/ui.mjs';
import { fmtClock } from '../../core/time.mjs';
import { needRec } from './want.mjs';
import { takeMic } from '../voice/mic.mjs';

export const rec = signal(null);        // { owner, title, back, at, segs, paused, others, ctl }
let wake = null, free = null; const quiet = (p) => p?.catch?.(() => {});
const stay = (e) => { if (rec.peek()) { e.preventDefault(); e.returnValue = ''; } };

/** 錄自己不用多問；有別人在場要先確認大家都同意 → { others } 或 null（不錄） */
export const consent = () => sheet(({ close }) => html`<${Ask} close=${close} />`, { title: '錄音', size: 's', center: true }).done;
function Ask({ close }) {
  const [who, set] = useState(null), [ok, setOk] = useState(false);
  return html`<div class="ik-ask"><button type="button" class=${who === 'me' ? 'is-on' : ''} onClick=${() => set('me')}><${Icon} n="user" /><b>只有我自己</b></button><button type="button" class=${who === 'us' ? 'is-on' : ''} onClick=${() => set('us')}><${Icon} n="users" /><b>有別人在場</b></button>
    ${who === 'us' && html`<label class="ik-ask-ok"><${Check} on=${ok} onChange=${setOk} label="大家都同意" /><span>我已經說過要錄音，在場的人都同意</span></label>`}
    <${Btn} kind="primary" block icon="mic" disabled=${!who || (who === 'us' && !ok)} onClick=${() => close({ others: who === 'us' })}>開始錄</${Btn}></div>`;
}

/** 開始錄。owner 是要收下錄音的物件（筆記、會議），back 是按狀態列要回去的網址 */
export async function startRec({ owner, title, back, others = false }) {
  if (rec.peek()) { if (rec.peek().owner === owner) return false; if (!(await confirm({ title: '現在正在錄別的', text: `「${rec.peek().title}」還在錄。先把它停下來存好，再開始這一段？`, ok: '停下來，換這個' }))) return false; await stopRec(); }
  // 錄音筆和這裡用的是同一支麥克風，兩邊一起錄會互相搶
  if ((await import('../recorder/engine.mjs')).live.peek()) throw new Error('錄音筆正在錄。先把那一段停下來，再回來錄。');
  free = takeMic('ink'); let ctl; try { ctl = await (await import('../media/engine/record.mjs')).recordMic(); } catch (e) { free(); throw e; }
  const at = Date.now(); rec.value = { owner, title, back, at, others, ctl, paused: false, segs: [[0, at]] }; needRec();
  addEventListener('beforeunload', stay); quiet(navigator.wakeLock?.request('screen').then((w) => { wake = w; })); return true;
}
export function pauseRec() { const r = rec.peek(); if (!r || r.paused) return; r.ctl.pause(); rec.value = { ...r, paused: true }; }
export function resumeRec() { const r = rec.peek(); if (!r?.paused) return; const sec = r.ctl.seconds(); r.ctl.resume(); rec.value = { ...r, paused: false, segs: [...r.segs, [sec, Date.now()]] }; }
/** 停下來並存進 owner → 這一段錄音的紀錄 */
export async function stopRec({ say = true } = {}) {
  const r = rec.peek(); if (!r || r.stopping) return null; rec.value = { ...r, stopping: true }; removeEventListener('beforeunload', stay); quiet(wake?.release()); wake = null; free?.();
  try {
    const { blob, seconds, ext } = await r.ctl.stop(), { blobs } = await import('../../core/blobs.mjs'), item = { id: shortId(), blobId: await blobs.put(new File([blob], `${r.title || '錄音'}.${ext || 'webm'}`, { type: blob.type })), at: r.at, dur: Math.round(seconds * 10) / 10, segs: r.segs, others: r.others };
    store.update(r.owner, (o) => ({ recordings: [...(o.recordings || []), item] }), { label: '錄音', undo: false }); if (say) toast(`錄好了，${fmtClock(Math.round(seconds))}`, { icon: 'mic' }); return item;
  } catch (e) { toast(e.message || '錄音沒有存起來，再試一次。', { tone: 'bad' }); return null; } finally { rec.value = null; }
}
export const secondsNow = () => rec.peek()?.ctl.seconds() || 0;

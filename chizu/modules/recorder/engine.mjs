// 錄音這件事本身。整個芝芝只有一個，換到別頁也會繼續錄，頂端一直看得到。
//   live：null（沒在錄）或 { id, state, others, at, marks, ear }
//     state：on 錄音中｜held 自己按暫停｜cut 收音被系統打斷，恢復了會自動接著錄｜saving 正在存
//   secs() 錄了幾秒　wave() 每秒 25 格的波形　lines／draft 邊錄邊出的文字
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { shortId } from '../../core/id.mjs';
import { toast } from '../../core/ui.mjs';
import { stopSpeak } from '../../core/speech.mjs';
import { oops } from '../media/engine/bytes.mjs';
import { recordFormat } from '../media/engine/record.mjs';
import { takeMic } from '../voice/mic.mjs';
import { holdLock, saveHead, savePart } from './keep.mjs';
import { RATE, roomFor } from './sound.mjs';

export const PER = 25, SLICE = 2000;
export const live = signal(null), asking = signal(false), tick = signal(0), lines = signal([]), draft = signal(''), room = signal(null), awake = signal(false), locked = signal(false);
let S = null;                                                                      // 這一次錄音用到的機器
const set = (p) => { if (live.peek()) live.value = { ...live.peek(), ...p }; };
export const quality = () => (settings.peek('recorder.high', false) ? 'high' : 'normal');
export const canRecord = () => !!(globalThis.MediaRecorder && navigator.mediaDevices?.getUserMedia && recordFormat('audio'));

// 時間用聲音的時鐘算：手機把分頁凍住時它也會停，不會多算沒錄到的時間
const beat = () => S.ctx.currentTime;
export const secs = () => (!S ? 0 : S.ran + (S.since === null ? 0 : Math.max(0, beat() - S.since)));
export const wave = () => (S ? S.wave : { data: new Uint8Array(), n: 0 });
export async function checkRoom() { const e = await db.estimate(); room.value = roomFor(e, RATE[quality()]); return room.value; }

const WHY = { NotAllowedError: '麥克風沒有開放。到瀏覽器的網站設定把麥克風改成允許，再按一次。', NotFoundError: '找不到麥克風。接上之後再試一次。', NotReadableError: '麥克風打不開，可能別的程式正在用。關掉那個程式再試。', SecurityError: '這個網址不是安全連線，瀏覽器不給用麥克風。' };
async function openMic() { const clean = settings.peek('recorder.clean', true); try { return await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: clean, autoGainControl: clean } }); } catch (e) { throw oops(WHY[e.name] || '麥克風打不開，再試一次。', 'mic'); } }

/** 開始錄。一定要在使用者按下的當下呼叫，手機才給用麥克風 */
export async function begin({ others = false, ear = false } = {}) {
  if (live.peek() || asking.peek()) return null; if (!canRecord()) throw oops('這個瀏覽器不能錄音。換用新版的 Safari、Chrome 或 Firefox 打開。', 'unsupported');
  asking.value = true; dispatchEvent(new Event('chizu-rec')); stopSpeak(); const free = takeMic('recorder'), Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx(); let stream;
  try { ctx.resume?.().catch(() => {}); if ((await checkRoom()) < 60) throw oops('這台裝置的空間快滿了，錄不下去。先刪掉不用的檔案，或匯出備份後再錄。', 'full'); stream = await openMic(); } catch (e) { free(); ctx.close().catch(() => {}); throw e; } finally { asking.value = false; }
  const id = shortId(10), fmt = recordFormat('audio'), rec = new MediaRecorder(stream, { mimeType: fmt.mime, audioBitsPerSecond: RATE[quality()] }), an = ctx.createAnalyser(), src = ctx.createMediaStreamSource(stream); an.fftSize = 2048; src.connect(an);
  S = { id, ctx, stream, rec, an, src, free, mime: rec.mimeType || fmt.mime, buf: new Float32Array(2048), ran: 0, since: null, n: 0, queue: Promise.resolve(), loose: new Map(), wave: { data: new Uint8Array(1500), n: 0 }, unlock: holdLock(id), ending: null, ear: null, off: [] };
  lines.value = []; draft.value = ''; tick.value = 0; live.value = { id, state: 'on', others, at: Date.now(), marks: [], ear };
  rec.ondataavailable = (e) => { if (e.data?.size) { const n = S.n++; S.queue = S.queue.then(() => store(n, e.data)); } }; rec.onerror = () => finish('錄音中斷了，前面的已經存好。');
  if (others && settings.peek('recorder.beep', true)) await chime(ctx); if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  rec.start(SLICE); S.since = beat(); watch(stream.getAudioTracks()[0]); await note(); if (ear) openText(); return id;
}
async function store(n, blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer()); if (S.loose.size) { S.loose.set(n, bytes); return; }
  try { await savePart(S.id, n, bytes); } catch { S.loose.set(n, bytes); finish('空間滿了，先錄到這裡，前面的都在。'); }
}
/** 說明檔：當掉之後靠它知道標記、文字和格式 */
const note = () => (S ? saveHead(S.id, { mime: S.mime, at: live.peek().at, others: live.peek().others, marks: live.peek().marks, lines: lines.peek(), secs: secs(), beat: Date.now() }).catch(() => {}) : null);
/** 有其他人在場時，開始前響兩聲，大家都知道從這裡開始錄 */
function chime(ctx) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(ctx.destination); [[660, 0], [880, 0.16]].forEach(([f, at]) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t + at); o.stop(t + at + 0.14); }); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.setValueAtTime(0.16, t + 0.26); g.gain.linearRampToValueAtTime(0.0001, t + 0.32); return new Promise((ok) => setTimeout(ok, 340)); }

function watch(track) {
  track.onmute = () => { if (live.peek()?.state === 'on') { stopClock(); set({ state: 'cut' }); note(); } }; track.onunmute = () => { if (live.peek()?.state === 'cut') startClock(); }; track.onended = () => finish('麥克風斷了，前面的已經存好。');
  const timer = setInterval(sample, 1000 / PER), saver = setInterval(note, 6000), space = setInterval(checkRoom, 60000);
  const back = () => { if (document.hidden || !S) return; S.ctx.resume?.().catch(() => {}); keepAwake(); if (track.readyState === 'ended') finish('剛才離開的時候，手機停止了收音。前面的已經存好。'); };
  const leave = (e) => { e.preventDefault(); e.returnValue = ''; };                 // 錄到一半要關分頁，瀏覽器會先問一聲
  document.addEventListener('visibilitychange', back); addEventListener('beforeunload', leave); keepAwake();
  S.off.push(() => { clearInterval(timer); clearInterval(saver); clearInterval(space); document.removeEventListener('visibilitychange', back); removeEventListener('beforeunload', leave); track.onmute = track.onunmute = track.onended = null; S.wake?.release?.().catch(() => {}); awake.value = false; });
}
async function keepAwake() { if (!S || !navigator.wakeLock || (S.wake && !S.wake.released)) return; try { S.wake = await navigator.wakeLock.request('screen'); awake.value = true; S.wake.addEventListener('release', () => { awake.value = false; }); } catch { awake.value = false; } }
function sample() {
  if (!S || S.since === null) return; S.an.getFloatTimeDomainData(S.buf); let m = 0; for (const x of S.buf) { const a = Math.abs(x); if (a > m) m = a; }
  const t = secs(), v = Math.min(255, Math.round(Math.sqrt(m) * 255)), w = S.wave; while (w.n < Math.floor(t * PER)) { if (w.n >= w.data.length) { const more = new Uint8Array(w.data.length * 2); more.set(w.data); w.data = more; } w.data[w.n++] = v; }
  if (Math.floor(t) !== tick.peek()) tick.value = Math.floor(t);
}
const stopClock = () => { S.ran = secs(); S.since = null; try { S.rec.pause(); } catch { /* 已經停了 */ } S.ear?.stop(); S.ear = null; }, startClock = () => { try { S.rec.resume(); } catch { /* 沒有停 */ } S.since = beat(); set({ state: 'on' }); if (live.peek().ear) openText(); };

export function hold() { const s = live.peek()?.state; if (s === 'on') { stopClock(); set({ state: 'held' }); note(); } else if (s === 'held' || s === 'cut') { S.ctx.resume?.().catch(() => {}); startClock(); } }
export function mark(text = '') { if (!S || live.peek().state === 'saving') return null; const m = { id: shortId(), t: Math.round(secs() * 10) / 10, text }; set({ marks: [...live.peek().marks, m] }); note(); return m; }
export function editMark(id, text) { set({ marks: live.peek().marks.map((m) => (m.id === id ? { ...m, text } : m)) }); }
export const dropMark = (id) => set({ marks: live.peek().marks.filter((m) => m.id !== id) });

/** 邊錄邊出文字。瀏覽器自己的辨識，和錄音是兩件事：它停了，錄音照錄 */
async function openText() {
  const base = lines.peek(), me = S, mine = [], r2 = (n) => Math.round(n * 100) / 100;
  try {
    const [{ openEar }, { clean }] = await Promise.all([import('../voice/ear.mjs'), import('../voice/tidy.mjs')]), tidy = settings.peek('voice.tidy', true), line = (s) => ({ t: r2(s.t), end: r2(s.end), text: clean(s, { tidy }) || s.text.trim() });
    const hear = ({ segs, draft: d }) => { if (S !== me) return; for (let i = Math.max(0, mine.length - 1); i < segs.length; i++) mine[i] = line(segs[i]); lines.value = [...base, ...mine]; draft.value = d?.text || ''; };       // 最後一句可能還會被辨識改掉，所以多整理一次
    const ear = await openEar({ who: 'recorder', clock: secs, onChange: hear });
    if (S !== me || live.peek()?.state !== 'on') return ear.stop(); S.ear = ear; await ear.done; } catch (e) { if (S === me) { set({ ear: false }); toast(`文字停了：${e.message}錄音還在繼續。`, { tone: 'warn' }); } }
}

/** 錄完，存成一筆。reason 是被迫停下的原因，會講給使用者聽 */
export function finish(reason) {
  const me = S; if (!me) return Promise.resolve(null); if (me.ending) return me.ending;
  return (me.ending = (async () => {
    if (live.peek().state === 'on') { me.ran = secs(); me.since = null; me.ear?.stop(); } set({ state: 'saving' });
    await new Promise((ok) => { if (me.rec.state === 'inactive') return ok(); me.rec.onstop = ok; try { me.rec.stop(); } catch { ok(); } setTimeout(ok, 5000); }); if (me.ear) await Promise.race([me.ear.done.catch(() => {}), new Promise((ok) => setTimeout(ok, 1600))]); await me.queue;
    close(me); const head = { mime: me.mime, at: live.peek().at, others: live.peek().others, marks: live.peek().marks, lines: lines.peek(), secs: me.ran };
    await saveHead(me.id, head).catch(() => {});
    try { const { settle } = await import('./data.mjs'), o = await settle(me.id, head, { loose: me.loose, wave: me.wave.data.slice(0, me.wave.n) }); if (reason) toast(reason, { tone: 'warn' }); else if (!o) toast('太短了，沒有錄到聲音'); return o; } catch (e) { console.error('錄音沒存好', e); toast('這段還沒存好，聲音都在。重新打開芝芝就會接回來。', { tone: 'bad' }); return null; } finally { S = null; live.value = null; me.unlock(); }
  })());
}
/** 整段丟掉，不留 */
export async function cancel() { const me = S; if (!me || me.ending) return; me.ending = Promise.resolve(null); me.ear?.stop(); me.rec.ondataavailable = null; try { me.rec.stop(); } catch { /* 已經停了 */ } close(me); await me.queue; const { forget } = await import('./keep.mjs'); await forget(me.id).catch(() => {}); S = null; live.value = null; me.unlock(); }
function close(me) { me.off.forEach((f) => f()); me.stream.getTracks().forEach((t) => t.stop()); me.ctx.close().catch(() => {}); me.free(); locked.value = false; }

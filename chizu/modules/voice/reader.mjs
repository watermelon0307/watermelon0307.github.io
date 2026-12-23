// 朗讀：一句一句唸，知道唸到哪，可以跳、可以換聲音和速度，離開頁面也繼續，下次打開能接著唸。
//   read({ text, title, titled 第一行就是標題, noteId, at 從第幾個字, chapters 有章節的書, n 第幾章 })
//   reading：null 或 { title, titled, text, parts:[{ at, len }], i, state:'on'|'held', sleep:{ until }|{ end:true }|null, book:{ title, chapters, n }|null, over 唸完了 }
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { speak, stopSpeak, voices } from '../../core/speech.mjs';
import { isTouch, toast } from '../../core/ui.mjs';

export const reading = signal(null);
const set = (p) => { if (reading.peek()) reading.value = { ...reading.peek(), ...p }; }, SENT = /[^。！？!?\n；;]+[。！？!?\n；;]*/g;
/** 給朗讀用的字：長度和原文一樣，位置才對得上。英文句子在句點後斷開；太長的句子在逗號斷，有些瀏覽器一口氣唸超過十五秒會卡住 */
export function forSpeech(text) {
  const t = text.replace(/([.!?]["'”’)\]]?) (?=["'“‘(]?[A-Z0-9\u3400-\u9fff])/g, '$1\n').split(''); let since = 0; for (let i = 0; i < t.length; i++) { since = /[。！？!?\n；;]/.test(t[i]) ? 0 : since + 1; if (since > 70 && /[，,、：:]/.test(t[i])) { t[i] = '；'; since = 0; } } return t.join('');
}
export const cut = (spoken) => [...spoken.matchAll(SENT)].filter((m) => /[\p{L}\p{N}]/u.test(m[0])).map((m) => ({ at: m.index, len: m[0].length }));
export const partAt = (parts, at) => { let a = 0, b = parts.length - 1, hit = 0; while (a <= b) { const m = (a + b) >> 1; if (parts[m].at <= at) { hit = m; a = m + 1; } else b = m - 1; } return hit; };
/** 還要唸多久（秒）：中文一秒約四個半字，英文約十四個字母 */
export function leftSecs(r, rate = 1) { const s = r.text.slice(r.parts[r.i]?.at || 0), han = (s.match(/[\u3040-\u9fff\uac00-\ud7af]/g) || []).length; return Math.round((han / 4.5 + (s.length - han) / 14) / rate); }

let run = 0, hush = null;
// 一段沒有聲音的音檔陪著放：手機鎖定畫面才會出現播放鍵，分頁也比較不會被停掉
function quietTrack(on) { try { if (!hush) { if (!on) return; const n = 8000 * 10, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (at, s) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); }); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); hush = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); hush.loop = true; } if (on) hush.play().catch(() => {}); else hush.pause(); } catch { /* 沒有也能唸 */ } }
function tell() { const m = navigator.mediaSession, r = reading.peek(); if (!m || !r) return; try { m.metadata = new MediaMetadata({ title: r.title || '朗讀', artist: '芝芝' }); m.playbackState = r.state === 'on' ? 'playing' : 'paused'; const on = { play: resume, pause, stop, previoustrack: () => skip(-1), nexttrack: () => skip(1), seekbackward: () => skip(-1), seekforward: () => skip(1) }; for (const k in on) try { m.setActionHandler(k, on[k]); } catch { /* 舊瀏覽器沒有這個鍵 */ } } catch { /* 沒有就算了 */ } }
const tired = () => { const s = reading.peek()?.sleep; return !!s?.until && Date.now() >= s.until; };

// 唸到哪裡：內容存一次，位置每一句存一次，關掉分頁下次還能接著
const KEEP = 'voice.last', SPOT = 'voice.last.at';
const keepAll = (r) => db.kvSet(KEEP, { title: r.title, titled: r.titled, noteId: r.noteId, text: r.book || r.noteId ? '' : r.text, book: r.book && { title: r.book.title, chapters: r.book.chapters } }).catch(() => {});
const keepSpot = () => { const r = reading.peek(); if (r) db.kvSet(SPOT, { at: r.parts[r.i]?.at || 0, n: r.book?.n || 0, done: r.i / Math.max(1, r.parts.length) }).catch(() => {}); };
export const forgetLast = () => db.kvWrite([], [KEEP, SPOT]).catch(() => {});
/** 上次唸到一半的 → null 或 { title, part 唸了幾成, go() 接著唸 } */
export async function lastRead() {
  const [k, s] = await Promise.all([db.kvGet(KEEP), db.kvGet(SPOT)]).catch(() => []); if (!k) return null; if (k.noteId) { const { store } = await import('../../core/store.mjs'), n = store.peek(k.noteId); if (!n || n.deletedAt) return null; } const at = s?.at || 0, n = s?.n || 0;
  const go = async () => { const src = k.noteId ? await import('./source.mjs').then((m) => m.sourceOf({ noteId: k.noteId })) : k.book ? { title: k.book.title, chapters: k.book.chapters } : k; return read({ ...src, at, n }); };
  return { title: k.book ? `${k.book.title}　${k.book.chapters[n]?.title || ''}` : k.title, part: Math.min(0.99, s?.done || 0), go };
}

// 螢幕暗掉時，有些手機會停止朗讀；所以唸的時候讓螢幕亮著（可以關），回到畫面發現停了就從那一句接下去
let lock = null;
export const stayLit = () => settings.peek('voice.lit', isTouch);
async function light(on) { try { if (!on || !stayLit()) { await lock?.release?.(); lock = null; } else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
export function setLit(on) { settings.set('voice.lit', on); light(reading.peek()?.state === 'on'); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { const r = reading.peek(); if (document.hidden || r?.state !== 'on') return; light(true); setTimeout(() => { const now = reading.peek(); if (now?.state === 'on' && now.i === r.i && !speechSynthesis.speaking && !speechSynthesis.pending) from(now.i); }, 700); });
/** 在按下去的當下先出個聲：蘋果的瀏覽器只准這時候開口，等網頁或檔案讀完再唸就會被擋 */
export function warmUp() { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); quietTrack(true); } catch { /* 沒有也能唸 */ } }

async function from(i) {
  const r = reading.peek(); if (!r) return; const me = ++run, base = r.parts[i]?.at; if (base === undefined) return stop(); stopSpeak(); set({ i, state: 'on' }); quietTrack(true); light(true); tell(); keepSpot();
  const onPart = ({ at }) => { if (me !== run) return; if (tired()) { set({ sleep: null }); pause(); return; } const now = partAt(r.parts, base + at); if (now !== reading.peek().i) { set({ i: now }); keepSpot(); } };
  try { await speak(r.spoken.slice(base), { id: 'reader-' + me, rate: settings.peek('voice.rate', 1), voice: r.voice || undefined, onPart }); } catch (e) { if (me === run) { set({ state: 'held' }); quietTrack(false); light(false); toast(e.message, { tone: 'warn' }); } return; }
  if (me !== run) return; const { book, sleep } = reading.peek(); if (book && book.n < book.chapters.length - 1 && !sleep?.end) return chapter(book.n + 1);
  set({ state: 'held', i: 0, sleep: null, over: true }); quietTrack(false); light(false); tell(); if (!book || book.n >= book.chapters.length - 1) forgetLast();
}
/** 開始唸。空白的不唸 */
export async function read({ text = '', title = '', titled = false, noteId = '', at = 0, chapters = null, n = 0 }) {
  const c = chapters?.[n], t = String(c ? c.text : text).replace(/\r/g, '').replace(/\u00a0/g, ' '), spoken = forSpeech(t), parts = cut(spoken), old = reading.peek(); if (!parts.length) { quietTrack(false); throw new Error('沒有可以唸的文字。'); }
  dispatchEvent(new Event('chizu-voice')); reading.value = { title: (c ? c.title : title) || t.trim().split('\n')[0].slice(0, 30), titled, text: t, spoken, parts, noteId, i: 0, state: 'on', sleep: old?.sleep || null, voice: old?.voice || '', book: c ? { title, chapters, n } : null };
  if (!c || old?.book?.chapters !== chapters) keepAll(reading.peek()); from(partAt(parts, at)); return reading.peek();
}
/** 換到第幾章 */
export const chapter = (n) => { const b = reading.peek()?.book; if (b?.chapters[n]) read({ title: b.title, chapters: b.chapters, n }); };
export function pause() { if (!reading.peek()) return; run++; stopSpeak(); set({ state: 'held' }); quietTrack(false); light(false); tell(); }
export function resume() { if (reading.peek()?.state === 'held') { set({ over: false }); from(reading.peek().i); } }
export const toggle = () => (reading.peek()?.state === 'on' ? pause() : resume());
export function skip(n) { const r = reading.peek(); if (r) from(Math.max(0, Math.min(r.parts.length - 1, r.i + n))); }
export const jump = (i) => { set({ over: false }); from(i); };
export function stop() { run++; stopSpeak(); quietTrack(false); light(false); reading.value = null; try { if (navigator.mediaSession) navigator.mediaSession.playbackState = 'none'; } catch { /* 沒有就算了 */ } }
export function setRate(v) { settings.set('voice.rate', v); if (reading.peek()?.state === 'on') from(reading.peek().i); }
export function setVoice(v) { set({ voice: v.voiceURI }); settings.set('voice.pick', (p = {}) => ({ ...p, [v.lang.slice(0, 2).toLowerCase()]: v.voiceURI })); if (reading.peek()?.state === 'on') from(reading.peek().i); }
/** 睡前定時：到了時間，把那一句唸完再停；'end' 是唸完這一章。null 取消 */
export function sleepIn(when) { set({ sleep: when === 'end' ? { end: true } : when ? { until: Date.now() + when * 60000 } : null }); }
export async function voicesFor(text) { const l = /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\uac00-\ud7af]/.test(text) ? 'ko' : /[\u3400-\u9fff]/.test(text) ? 'zh' : 'en', only = settings.peek('ai.localOnly', false); return (await voices()).filter((v) => v.lang.slice(0, 2).toLowerCase() === l && (!only || v.localService)); }
export const voiceName = (v) => v.name.replace(/^(Microsoft|Google|Apple)\s*/, '').replace(/\s*\(.*\)$|\s+-\s+.*$/g, '').trim() || v.name;

// 白噪音播放器。整個 App 只有一個，換頁會繼續播。別的功能（專注、情境模式、閱讀、自動化）用這幾個就好：
//   await playNoise('雨天窗邊')                     組合或聲音的名字、id，或 { rain: 0.6, fire: 0.3 }；不給就放上次的
//   await playNoise('rainy', { minutes: 30 })       30 分鐘後慢慢變小聲、停掉
//   stopNoise()                                     慢慢收掉（{ now: true } 馬上停）
//   noise.value → { on, mix:{ id: 0–1 }, name, until:毫秒|null, blocked }    blocked＝瀏覽器要人先點一下畫面才肯出聲
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { setDoing } from '../../mascot/doing.mjs';
import { SOUNDS, PRESETS, cleanMix, nameOfMix, findMix } from './sounds.mjs';

const SYNTH = new URL('./synth.mjs', import.meta.url).href, ICON = new URL('../../icons/icon-512.png', import.meta.url).href;
export const mine = () => settings.get('noise.mine', []);
const minePeek = () => settings.peek('noise.mine', []);
const first = cleanMix(settings.peek('noise.mix', PRESETS[0].mix));
export const noise = signal({ on: false, mix: first, name: nameOfMix(first, minePeek()), until: null, blocked: false });
const set = (p) => { noise.value = { ...noise.peek(), ...p }; };

// ---------- 聲音的線路：每種聲音 → 各自的音量 → 淡出 → 總音量 → 壓住突然太大聲的 → 喇叭 ----------
let ctx = null, fade = null, vol = null, kind = null, keep = null, timer = 0, session = false; const nodes = new Map();
const loud = (v) => Math.pow(v, 1.5) * 1.5;                                        // 音量條中間聽起來就是一半大聲
function wake() {
  if (!ctx) {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) throw new Error('這個瀏覽器不能播放聲音，請更新，或換一個瀏覽器。');
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* 舊的 Safari 沒有 */ }   // iPhone 靜音鍵關著也出聲、鎖屏繼續
    ctx = new C({ latencyHint: 'playback' }); fade = ctx.createGain(); vol = ctx.createGain(); vol.gain.value = loud(settings.peek('noise.vol', 0.8));
    const guard = ctx.createDynamicsCompressor(); Object.entries({ threshold: -9, knee: 9, ratio: 14, attack: 0.004, release: 0.22 }).forEach(([k, v]) => { guard[k].value = v; }); fade.connect(vol).connect(guard).connect(ctx.destination);
    ctx.onstatechange = () => { if (ctx.state === 'running') { if (noise.peek().blocked) set({ blocked: false }); planEnd(); } };
  }
  // 拔掉耳機時系統會停掉 keep；合成的聲音要跟著停，不然會突然從喇叭放出來
  if (ctx.state !== 'running') ctx.resume().catch(() => {});                       // 一定要在按下去的當下叫，等一下再叫 iPhone 不認
  if (!keep) { keep = new Audio(silence()); keep.loop = true; keep.setAttribute('playsinline', ''); keep.onpause = () => { if (noise.peek().on) stopNoise({ now: true }); }; } keep.play().catch(() => {});
}
// 一段沒有聲音的音檔陪著播：有它，手機鎖屏才會出現播放控制，也才不會把合成的聲音停掉
function silence() { const n = 8000 * 12, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), s = (at, t) => { for (let i = 0; i < t.length; i++) b[at + i] = t.charCodeAt(i); }; s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); }
const engine = () => (kind ||= ctx.audioWorklet ? ctx.audioWorklet.addModule(SYNTH).then(() => 'live', () => 'loop') : Promise.resolve('loop'));
async function source(id, how) {
  if (how === 'live') return new AudioWorkletNode(ctx, 'chizu-noise', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { sound: id, seed: (Math.random() * 2 ** 31) | 0 } });
  const { loop } = await import('./synth.mjs'), [L, R] = loop(id, ctx.sampleRate), b = ctx.createBuffer(2, L.length, ctx.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(R, 1); const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s;
}
// 照現在的組合接線：多的收掉、少的補上、音量用滑的（直接跳會「啪」一聲）
async function wire() {
  const how = await engine(), { on, mix } = noise.peek(); if (!on) return;
  for (const [id, n] of nodes) if (!mix[id]) drop(id, n);
  await Promise.all(Object.entries(mix).map(async ([id, v]) => { let n = nodes.get(id); if (!n) { n = { gain: ctx.createGain(), node: null }; n.gain.gain.value = 0; n.gain.connect(fade); nodes.set(id, n); try { n.node = await source(id, how); n.node.connect(n.gain); } catch (e) { nodes.delete(id); console.warn('聲音做不出來', id, e); return; } } n.gain.gain.setTargetAtTime(loud(noise.peek().mix[id] || 0), ctx.currentTime, 0.12); }));
}
function drop(id, n, after = 700, soft = 0.12) { nodes.delete(id); n.gain.gain.cancelScheduledValues(ctx.currentTime); n.gain.gain.setTargetAtTime(0, ctx.currentTime, soft); setTimeout(() => { n.node?.port?.postMessage('stop'); n.node?.stop?.(); n.node?.disconnect(); n.gain.disconnect(); }, after); }

// ---------- 定時淡出：排在音訊的時間軸上，手機鎖著、分頁在背景也準 ----------
function planEnd() {
  clearTimeout(timer); if (!ctx || !noise.peek().on) return; const { until } = noise.peek(), g = fade.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, 0.25);
  if (!until) return; const left = (until - Date.now()) / 1000; if (left <= 0) return void stopNoise({ now: true });
  const down = Math.min(60, left * 0.5); g.setValueAtTime(1, t + Math.max(1.2, left - down)); g.linearRampToValueAtTime(0.0001, t + Math.max(1.5, left)); timer = setTimeout(() => stopNoise({ now: true }), left * 1000 + 200);
}
export function endIn(minutes) { set({ until: minutes ? Date.now() + minutes * 60000 : null }); planEnd(); }

// ---------- 對外 ----------
const chan = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('chizu-noise');
if (chan) chan.onmessage = () => { if (noise.peek().on) stopNoise(); };             // 別的視窗開始播，這邊就停，不要兩邊一起響
export async function playNoise(what, { minutes, volume } = {}) {
  let next = null; if (what != null && what !== '') { next = findMix(what, minePeek()); if (!next) throw new Error(`沒有「${typeof what === 'string' ? what : '這個'}」這個聲音。有的是：${SOUNDS.map((s) => s.name).join('、')}。`); }
  const mix = next?.mix || (Object.keys(noise.peek().mix).length ? noise.peek().mix : PRESETS[0].mix); wake(); if (volume != null) setVolume(volume);
  set({ on: true, mix, name: next?.name || nameOfMix(mix, minePeek()), until: minutes ? Date.now() + minutes * 60000 : minutes === 0 ? null : noise.peek().until }); settings.set('noise.mix', mix);
  dispatchEvent(new Event('chizu-noise')); chan?.postMessage('play'); setDoing('music', true); planEnd(); lockScreen(); await wire();
  if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 500))]);
  if (ctx.state !== 'running' && noise.peek().on) { set({ blocked: true }); const go = () => { for (const k of ['pointerdown', 'keydown']) removeEventListener(k, go, true); if (noise.peek().on) wake(); }; for (const k of ['pointerdown', 'keydown']) addEventListener(k, go, true); }
  return noise.peek();
}
export function stopNoise({ now = false } = {}) {
  if (!noise.peek().on) return; clearTimeout(timer); set({ on: false, until: null, blocked: false }); setDoing('music', false); const t = ctx.currentTime, wait = now ? 60 : 1300;
  fade.gain.cancelScheduledValues(t); fade.gain.setTargetAtTime(0, t, now ? 0.01 : 0.3); for (const [id, n] of [...nodes]) drop(id, n, wait, now ? 0.01 : 0.3);
  setTimeout(() => { if (noise.peek().on) return; keep?.pause(); ctx.suspend().catch(() => {}); }, wait + 100); if (navigator.mediaSession) navigator.mediaSession.playbackState = 'paused';
}
export const toggleNoise = () => (noise.peek().on ? stopNoise() : playNoise());
// 調其中一種聲音（0 就是關掉）。還沒在播的話，打開任何一種就開始播
export function setSound(id, v) {
  const s = noise.peek(), mix = cleanMix({ ...s.mix, [id]: v }); set({ mix, name: nameOfMix(mix, minePeek()) }); settings.set('noise.mix', mix);
  if (!Object.keys(mix).length) return stopNoise(); if (!s.on) { if (v > 0) playNoise(); return; } lockScreen(); wire();
}
export function setVolume(v) { settings.set('noise.vol', v); if (vol) vol.gain.setTargetAtTime(loud(v), ctx.currentTime, 0.05); }
export function saveMix(name) { const mix = cleanMix(noise.peek().mix), l = minePeek(); if (!Object.keys(mix).length) return null; const p = { id: 'n' + Date.now().toString(36), name, mix }; settings.set('noise.mine', [...l.filter((x) => x.name !== name), p]); set({ name }); return p; }
export function dropMix(id) { const l = minePeek(); settings.set('noise.mine', l.filter((x) => x.id !== id)); return () => settings.set('noise.mine', l); }

// ---------- 鎖屏與耳機按鍵 ----------
const step = (d) => { const l = [...minePeek(), ...PRESETS], i = l.findIndex((p) => p.name === noise.peek().name); playNoise(l[(i + d + l.length) % l.length]); };
function lockScreen() {
  const m = navigator.mediaSession; if (!m || typeof MediaMetadata === 'undefined') return; m.metadata = new MediaMetadata({ title: noise.peek().name || '白噪音', artist: '芝芝白噪音', artwork: [{ src: ICON, sizes: '512x512', type: 'image/png' }] }); m.playbackState = 'playing';
  if (session) return; session = true; for (const [k, fn] of [['play', () => playNoise()], ['pause', () => stopNoise()], ['stop', () => stopNoise()], ['nexttrack', () => step(1)], ['previoustrack', () => step(-1)]]) try { m.setActionHandler(k, fn); } catch { /* 這個瀏覽器沒有這顆按鍵 */ }
}
// 來電、拔耳機之後系統會把聲音暫停：回到畫面就接著播
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { const s = noise.peek(); if (document.hidden || !s.on) return; if (s.until && s.until <= Date.now()) return stopNoise({ now: true }); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
export { SOUNDS, PRESETS };

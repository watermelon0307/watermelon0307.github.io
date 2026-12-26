// 放著環境音的時候，鎖定畫面和系統的播放列會看到這一段在做什麼、到幾點，也能從那裡暫停。
// 系統只認得真的在播的音檔，所以跟著放一段十秒的無聲檔；瀏覽器不支援就什麼都不做。
import { effect } from '../../core/lib.mjs';
import { hm, fmtDuration } from '../../core/time.mjs';
import { now, passed, leftOf, isRunning, nameOf, pause, resume } from './clock.mjs';

let el = null, C = null, off = null, asleep = false;
function silence() { const n = 80000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), s = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); return new Blob([b], { type: 'audio/wav' }); }
function write() {
  const m = navigator.mediaSession, r = now(), on = isRunning(r); if (asleep && r?.from) wake();
  try {
    m.metadata = new MediaMetadata({ title: on ? (r.kind === 'break' ? '休息' : nameOf(r) || '專注') : '環境音', artist: on && r.from && r.minutes && leftOf(r) > 0 ? `${fmtDuration(r.minutes)}，到 ${hm(new Date(Date.now() + leftOf(r)))}` : '專注小島', artwork: [{ src: new URL('../../icons/icon-512.png', import.meta.url).href, sizes: '512x512', type: 'image/png' }] });
    if (on && r.minutes && leftOf(r) > 0) m.setPositionState?.({ duration: r.minutes * 60, position: Math.min(r.minutes * 60, passed(r) / 1000), playbackRate: 1 }); else m.setPositionState?.();
  } catch { /* 舊的瀏覽器少幾個欄位 */ }
}
const sleep = () => { asleep = true; if (now()?.from) pause(); C?.suspend?.(); el?.pause(); navigator.mediaSession.playbackState = 'paused'; };
const wake = () => { asleep = false; C?.resume?.(); el?.play().catch(() => 0); navigator.mediaSession.playbackState = 'playing'; const r = now(); if (r && !r.from) resume(); };
export function hold(ctx) {
  C = ctx; if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return; if (!el) { el = new Audio(URL.createObjectURL(silence())); el.loop = true; } asleep = false; el.play().then(() => { navigator.mediaSession.playbackState = 'playing'; }).catch(() => 0);
  for (const [k, f] of [['play', wake], ['pause', sleep]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* 不支援這個按鈕 */ } off ||= effect(write);
}
export function release() { off?.(); off = null; el?.pause(); if (!('mediaSession' in navigator)) return; navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }

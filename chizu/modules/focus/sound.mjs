// 環境音：好幾種一起放、各自調大小、收成自己的音景、放進自己的聲音檔。合成在 synth.mjs。
// 整個芝芝同一份：空間、專注小島、寵物小屋放的都是這裡，不會兩邊同時響。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { maker } from './synth.mjs';
import { hold, release } from './media.mjs';

export const SOUNDS = [
  { id: 'rain', name: '雨聲', icon: 'cloud-rain' }, { id: 'waves', name: '海浪', icon: 'waves' }, { id: 'fire', name: '壁爐', icon: 'flame' }, { id: 'birds', name: '鳥鳴', icon: 'bird' }, { id: 'cafe', name: '咖啡館', icon: 'coffee' }, { id: 'train', name: '列車', icon: 'train-front' }, { id: 'wind', name: '微風', icon: 'wind' },
  { id: 'stream', name: '溪流', icon: 'droplets' }, { id: 'page', name: '翻書', icon: 'book-open' }, { id: 'clock', name: '時鐘', icon: 'clock' }, { id: 'chime', name: '風鈴', icon: 'bell' }, { id: 'jazz', name: '輕爵士', icon: 'music' }, { id: 'pad', name: '太空', icon: 'orbit' }, { id: 'city', name: '城市', icon: 'building-2' }, { id: 'bubble', name: '氣泡', icon: 'circle-dot' }, { id: 'brown', name: '低頻', icon: 'volume-2' }
];
const FIRST = { rain: 0.5 }, unit = (v) => Math.min(1, Math.max(0, +v || 0));
export const playing = signal(false);
export const mix = () => settings.get('sound.mix', FIRST);
export const volume = () => settings.get('sound.vol', 0.7);
export const fadeSec = () => settings.get('sound.fade', 3);

// ── 自己的聲音檔：放在這台裝置，編號前面加 u: ──
export const customs = () => store.all('soundfile').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const soundOf = (id) => SOUNDS.find((s) => s.id === id) || (id.startsWith('u:') && store.peek(id.slice(2)) && { id, name: titleOf(store.peek(id.slice(2))), icon: 'file-audio' }) || null;
export const allSounds = () => [...SOUNDS, ...customs().map((o) => ({ id: 'u:' + o.id, name: titleOf(o), icon: 'file-audio', own: o.id }))];
export async function addCustom(file) {
  if (!file || !/^(audio|video)\//.test(file.type || '') && !/\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i.test(file.name || '')) throw new Error('要選聲音檔'); if (file.size > 60e6) throw new Error('檔案超過 60 MB，先剪短一點'); ctx(); if (!C) throw new Error('這個瀏覽器不能放聲音');
  let b; try { b = await decode(await file.arrayBuffer()); } catch { throw new Error('這個檔案讀不出聲音'); }
  return store.create('soundfile', { title: file.name.replace(/\.\w+$/, '').slice(0, 40), blob: await blobs.put(file), secs: Math.round(b.duration) }, { label: '加入自己的聲音' });
}
export function dropCustom(id) { const k = 'u:' + id; turn(k, 0); const { [k]: _, ...m } = mix(); store.tx('刪掉一個聲音', () => store.remove([id])); settings.set('sound.mix', m); }

// ── 收起來的音景 ──
export const sets = () => store.all('soundset').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const clean = (m) => Object.fromEntries(Object.entries(m || {}).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(unit(v) * 100) / 100]));
export const keepSet = (title, m = mix()) => store.create('soundset', { title, mix: clean(m) }, { label: `收起音景「${title}」` });
/** 給人看也能貼回來的一行：芝芝音景｜雨聲 70・壁爐 25 */
export const toText = (m = mix()) => '芝芝音景｜' + SOUNDS.filter((s) => m[s.id] > 0).map((s) => `${s.name} ${Math.round(m[s.id] * 100)}`).join('・');
export function fromText(t) { const out = {}; for (const s of SOUNDS) { const m = new RegExp(`${s.name}\\s*[:：]?\\s*(\\d{1,3})`).exec(String(t || '')); if (m && +m[1] > 0) out[s.id] = unit(+m[1] / 100); } if (!Object.keys(out).length) throw new Error('這段文字裡沒有音景'); return out; }

// ── 播放 ──
let C = null, make = null, master = null, off = 0; const live = new Map(), cache = new Map();
function ctx() { const A = window.AudioContext || window.webkitAudioContext; if (!C && A) { C = new A(); make = maker(C); master = C.createGain(); master.gain.value = 0; master.connect(C.destination); } return C; }
const decode = (buf) => new Promise((ok, no) => { const p = C.decodeAudioData(buf, ok, no); p?.then?.(ok, no); });
async function own(id, src, parts) {
  let b = cache.get(id); if (!b) { const f = await blobs.blob(store.peek(id)?.blob); if (!f) return; b = await decode(await f.arrayBuffer()).catch(() => null); if (!b) return; cache.clear(); cache.set(id, b); }
  if (parts.gone) return; const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.connect(src); s.start(); parts.push(s);
}
function turn(id, v) {
  let x = live.get(id); if (v > 0 && !x) { if (!make[id] && !id.startsWith('u:')) return; const g = C.createGain(), src = C.createGain(); g.gain.value = 0; src.connect(g).connect(master); let parts = []; if (make[id]) parts = make[id](src); else own(id.slice(2), src, parts); x = { g, parts }; live.set(id, x); }
  if (!x) return; x.g.gain.setTargetAtTime(v, C.currentTime, 0.25); if (!v) { live.delete(id); setTimeout(() => { x.parts.gone = true; x.parts.forEach((p) => { try { p.stop(); } catch { /* 已經停了 */ } }); x.g.disconnect(); }, 1200); }
}
const ramp = (to, sec) => { const p = master.gain, t = C.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + Math.max(0.05, sec)); };
const loud = () => volume() * 0.86;
export function setSound(id, v) { settings.set('sound.mix', { ...settings.peek('sound.mix', FIRST), [id]: unit(v) }); if (playing.peek()) turn(id, unit(v)); }
/** 換成另一組；正在放就直接換過去 */
export function setMix(m) { const next = clean(m); settings.set('sound.mix', next); if (playing.peek()) for (const id of new Set([...live.keys(), ...Object.keys(next)])) turn(id, next[id] || 0); }
export function setVolume(v) { settings.set('sound.vol', unit(v)); if (playing.peek()) ramp(loud(), 0.15); }
/** 要在使用者按下時呼叫，瀏覽器才准出聲 */
export function playSound({ fade = fadeSec() } = {}) {
  if (!ctx()) return false; clearTimeout(off); C.resume?.(); const has = Object.values(settings.peek('sound.mix', FIRST)).some((v) => v > 0); if (!has) settings.set('sound.mix', FIRST); const m = settings.peek('sound.mix', FIRST);
  playing.value = true; for (const id of new Set([...live.keys(), ...Object.keys(m)])) turn(id, m[id] || 0); ramp(loud(), fade); hold(C); return true;
}
export function stopSound({ fade = Math.min(fadeSec(), 8) } = {}) { if (!playing.peek()) return; playing.value = false; auto.on = false; release(); ramp(0, fade); clearTimeout(off); off = setTimeout(() => { for (const id of [...live.keys()]) turn(id, 0); }, fade * 1000 + 60); }
/** 專注開始時幫忙打開的，做完就幫忙關掉；自己開的不動 */
export const auto = { on: false };
export const toggleSound = () => (playing.peek() ? stopSound() : playSound());

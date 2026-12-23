// 專屬鈴聲：十段用 WebAudio 即時算出來的短音（沒有外部音檔），加上自己上傳的（最長 15 秒）。
//
//   import { ring } from '../social/rings.mjs';
//   ring(對方編號, 'msg');                       // 收到訊息
//   const stop = await ring(對方編號, 'call');    // 來電：一直響到叫 stop()
//
// 用哪一段：prefs 'ring:<好友編號>' → 沒設就 'ring:default' → 都沒設就水滴（訊息）、琴鍵（來電）。
//   值是 { msg, call }，各自是內建的名字、'none'（靜音）或 'm:<媒體編號>'。上傳的清單在 prefs 'rings'：[{ id, name, secs }]。
// 免打擾、靜音訊息、隱藏的聊天要不要響，由呼叫的人先判斷。瀏覽器還不准出聲（使用者沒碰過畫面）時安靜跳過，不會之後才突然響。
import { rpc, prefs } from './net.mjs';
import { mediaURL, faces } from './media.mjs';

const RATE = 44100, BASE = { msg: 'drop', call: 'keys' };
/** 內建的：[名字, 顯示的字] */
export const TONES = [['drop', '水滴'], ['chime', '風鈴'], ['wood', '木琴'], ['box', '音樂盒'], ['glass', '玻璃杯'], ['bird', '小鳥'], ['pluck', '撥弦'], ['keys', '琴鍵'], ['phone', '老電話'], ['star', '星光']];

// ---------- 一個音 ----------
/** 敲一下：幾個泛音各自消失。鐘、木琴、音樂盒、琴鍵只差在泛音的比例與長短。parts：[倍率, 大小, 長短] */
function strike(c, t, f, parts, decay, gain = .3, attack = .002) {
  for (const [r, g, d] of parts) {
    const o = c.createOscillator(), e = c.createGain(), end = t + attack + decay * d;
    o.frequency.value = f * r; e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(gain * g, t + attack); e.gain.exponentialRampToValueAtTime(.0001, end);
    o.connect(e).connect(c.destination); o.start(t); o.stop(end + .02);
  }
}
/** 音高滑動：水滴往上翹、鳥叫轉彎。path：[[秒, 頻率], …] */
function slide(c, t, path, long, gain = .4) {
  const o = c.createOscillator(), e = c.createGain();
  path.forEach(([at, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + at) : o.frequency.setValueAtTime(f, t)));
  e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(gain, t + .006); e.gain.exponentialRampToValueAtTime(.0001, t + long);
  o.connect(e).connect(c.destination); o.start(t); o.stop(t + long + .02);
}
/** 撥弦（Karplus–Strong）：一小段雜音在延遲線裡繞，每繞一圈鈍一點 */
function pluck(c, t, f, long = 1.1, gain = .5) {
  const n = Math.round(RATE / f), len = Math.floor(RATE * long), b = c.createBuffer(1, len, RATE), d = b.getChannelData(0), line = new Float32Array(n); let seed = Math.round(f * 97) | 1, last = 0;
  for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; line[i] = seed / 1073741823.5 - 1; }
  for (let i = 0; i < len; i++) { const k = i % n, x = line[k]; line[k] = (x + last) * .4985; last = x; d[i] = x * Math.min(1, (len - i) / 2000); }
  const s = c.createBufferSource(), e = c.createGain(); s.buffer = b; e.gain.value = gain; s.connect(e).connect(c.destination); s.start(t);
}
const BELL = [[1, 1, 1], [2.76, .32, .6], [5.4, .1, .3]], WOOD = [[1, 1, 1], [3.98, .22, .28], [10.1, .05, .1]], COMB = [[1, 1, 1], [3, .2, .5], [5.04, .07, .3]], RIM = [[1, 1, 1], [2.32, .5, .8], [4.25, .22, .5], [6.63, .08, .3]], KEY = [[1, 1, 1], [2, .4, .72], [3, .18, .5], [4.02, .08, .36]];
const each = (list, step, fn) => list.forEach((f, i) => f && fn(f, i * step));

// ---------- 十段聲音：每一段有訊息（短）與來電（會接著繞）兩種 ----------
const MAKE = {
  drop: { msg: [.55, (c) => [[0, 460, 1150], [.13, 620, 1560]].forEach(([t, a, b]) => slide(c, t, [[0, a], [.07, b]], .17, .5))], call: [2.6, (c) => [[0, 460, 1150], [.16, 620, 1560], [.4, 520, 1300], [.95, 460, 1150], [1.11, 620, 1560], [1.27, 780, 1960]].forEach(([t, a, b]) => slide(c, t, [[0, a], [.07, b]], .18, .5))] },
  chime: { msg: [1.7, (c) => each([2093, 2637, 3136], .09, (f, t) => strike(c, t, f, BELL, 1.3, .22))], call: [3.4, (c) => each([2093, 0, 3136, 2637, 0, 2349, 3520, 0, 2637, 2093], .19, (f, t) => strike(c, t, f, BELL, 1.4, .2))] },
  wood: { msg: [.8, (c) => each([784, 1047], .11, (f, t) => strike(c, t, f, WOOD, .42, .5))], call: [2.4, (c) => each([523, 784, 659, 1047, 784, 988, 659, 784], .15, (f, t) => strike(c, t, f, WOOD, .4, .5))] },
  box: { msg: [1.4, (c) => each([1319, 1568, 2093], .13, (f, t) => strike(c, t, f, COMB, .95, .34))], call: [3.6, (c) => each([1319, 0, 1568, 1976, 0, 1760, 1568, 0, 1319, 1175, 1319, 0, 988], .22, (f, t) => strike(c, t, f, COMB, 1, .32))] },
  glass: { msg: [1.1, (c) => strike(c, 0, 1244, RIM, .9, .34)], call: [2.8, (c) => [[0, 1244], [.24, 1480], [.95, 1244], [1.19, 1480]].forEach(([t, f]) => strike(c, t, f, RIM, .9, .3))] },
  bird: { msg: [.6, (c) => [0, .13].forEach((t) => slide(c, t, [[0, 2900], [.03, 4100], [.075, 3000]], .1, .34))], call: [2.6, (c) => [0, .13, .26, .62, .75, 1.2, 1.33, 1.46].forEach((t, i) => slide(c, t, [[0, 2700 + (i % 3) * 260], [.03, 4000], [.08, 2900]], .11, .32))] },
  pluck: { msg: [1.2, (c) => each([392, 587], .1, (f, t) => pluck(c, t, f, 1, .55))], call: [3, (c) => each([294, 440, 587, 740, 587, 440, 392, 587, 784, 587], .2, (f, t) => pluck(c, t, f, 1, .5))] },
  keys: { msg: [1.5, (c) => [[0, 494], [.1, 740]].forEach(([t, f]) => strike(c, t, f, KEY, 1.2, .34, .005))], call: [3.6, (c) => each([330, 494, 659, 740, 659, 494, 0, 0, 294, 440, 587, 659, 587, 440], .2, (f, t) => strike(c, t, f, KEY, 1.1, .32, .005))] },
  phone: { msg: [.5, (c) => bells(c, 0, .36)], call: [3.4, (c) => { bells(c, 0, .5); bells(c, .72, .5); }] },
  star: { msg: [1, (c) => each([1047, 1319, 1568, 2093, 2637], .055, (f, t) => strike(c, t, f, [[1, 1, 1], [2, .3, .6]], .5, .28))], call: [2.6, (c) => { for (const t0 of [0, .62]) each([1047, 1319, 1568, 2093, 2637, 3136], .06, (f, t) => strike(c, t0 + t, f, [[1, 1, 1], [2, .3, .6]], .55, .26)); }] }
};
/** 老電話：兩顆小鐘被敲得很快 */
function bells(c, t, long) { for (let i = 0; i * .04 < long; i++) strike(c, t + i * .04, i % 2 ? 1320 : 1560, [[1, 1, 1], [2.7, .4, .5]], .12, .24, .001); }

// ---------- 算成一段聲音、放出來 ----------
const done = new Map(); let ctx = null;
const live = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
const loud = (b) => { const d = b.getChannelData(0); let top = 0; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); if (top > .001) for (let i = 0; i < d.length; i++) d[i] *= .62 / top; return b; };
/** 算好的聲音（AudioBuffer），算過的留著 */
export function sound(tone, kind = 'msg') {
  const key = tone + ':' + (tone.startsWith('m:') ? '' : kind);
  if (!done.has(key)) {
    const p = (async () => {
      if (tone.startsWith('m:')) return live().decodeAudioData(await (await fetch(await mediaURL(tone.slice(2)))).arrayBuffer());
      const [secs, make] = (MAKE[tone] || MAKE.drop)[kind === 'call' ? 'call' : 'msg'], c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(secs * RATE), RATE);
      make(c); return loud(await c.startRendering());
    })();
    p.catch(() => done.delete(key)); done.set(key, p);
  }
  return done.get(key);
}
/** 音量的輪廓（0–1），畫小波形用 */
export async function peaks(tone, kind = 'msg', n = 28) {
  const d = (await sound(tone, kind)).getChannelData(0), out = []; let end = d.length;
  while (end > n * 4 && Math.abs(d[end - 1]) < .012) end--;   // 尾巴聽不見的那一段不畫
  const step = Math.max(1, Math.floor(end / n));
  for (let i = 0; i < n; i++) { let top = 0; for (let j = i * step; j < (i + 1) * step && j < end; j += 4) top = Math.max(top, Math.abs(d[j])); out.push(top); }
  const max = Math.max(...out, .001); return out.map((x) => Math.pow(x / max, .6));   // 耳朵聽到的大小不是線性的
}
const quiet = () => {};
/** 放一段。回傳 { stop, secs, ended }；瀏覽器不准出聲時回 null */
export async function play(tone, kind = 'msg', { loop = false, gain = 1 } = {}) {
  if (!tone || tone === 'none') return null;
  const c = live(); if (c.state !== 'running') await Promise.race([c.resume().catch(quiet), new Promise((r) => setTimeout(r, 250))]);
  if (c.state !== 'running') return null;
  const b = await sound(tone, kind), s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = loop; g.gain.value = gain; s.connect(g).connect(c.destination); s.start();
  const ended = new Promise((r) => { s.onended = r; });
  return { secs: b.duration, ended, stop() { try { g.gain.setTargetAtTime(0, c.currentTime, .03); s.stop(c.currentTime + .12); } catch { /* 已經停了 */ } } };
}
/** iPhone 要使用者先碰過畫面才准出聲：第一次按下時先把聲音打開（外殼收不到畫面裡的手指，由 os/bridge.js 轉告） */
export function unlock() { try { const c = live(); if (c.state !== 'running') c.resume().catch(quiet); } catch { /* 沒有 WebAudio */ } }
addEventListener('pointerdown', unlock, { capture: true, once: true });

// ---------- 誰用哪一段 ----------
/** 這位好友的這一種聲音：'drop'、'none'、'm:<編號>'；沒有另外設就是預設 */
export const ringOf = (friend, kind = 'msg') => prefs.peek('ring:' + friend)?.[kind] || prefs.peek('ring:default')?.[kind] || BASE[kind];
export const mineRings = () => prefs.peek('rings') || [];
export const toneName = (tone) => (tone === 'none' ? '靜音' : tone?.startsWith('m:') ? mineRings().find((x) => 'm:' + x.id === tone)?.name || '自訂' : TONES.find(([k]) => k === tone)?.[1] || '水滴');
/** 好友頁那一列右邊的字 */
export const ringName = (friend) => { const x = prefs.peek('ring:' + friend); return x?.msg || x?.call ? toneName(x.msg || x.call) : '預設'; };
/** 響一下（訊息）或一直響（來電）。回傳停止的函式 */
export async function ring(friend, kind = 'msg') {
  try { const s = await play(ringOf(friend, kind), kind, { loop: kind === 'call' }); return s ? s.stop : quiet; } catch { return quiet; }   // 檔案不見了也不能影響收訊息
}

// ---------- 聊天列表：有新訊息時響一下 ----------
const news = (after) => rpc('news', { p_after: after }).catch(() => null);
let seen = null, rang = 0, last = null;   // last：問過伺服器的最後一則（warmth_link_news）
/** 聊天列表每次更新時叫一次（os/friends.js）。第一次只記下來，不補響以前的。免打擾的不響，特別關注除外；隱藏的一律不響 */
export async function heard(rooms) {
  const old = seen; seen = new Map(rooms.map((r) => [r.id, r.unread || 0])); if (!old) { prefs.get('ring:default').catch(quiet); news(null).then((r) => { last = r?.last ?? null; }); return; }
  const hits = rooms.filter((r) => (r.unread || 0) > (old.get(r.id) || 0) && r.last && !r.last.mine && r.last.kind !== 'system'); if (!hits.length) return;
  // 該不該響由伺服器判斷（靜音傳送、免打擾、特別關注、隱藏、封鎖、訊息串）；伺服器還沒更新才用下面的
  const r = last == null ? null : await news(last); if (r) { last = r.last; const x = r.items[0]; if (!x || Date.now() - rang < 1500) return; rang = Date.now(); ring(x.group ? '' : x.from, 'msg'); return; }
  // rooms 裡沒有「隱藏」「特別關注」，問通訊錄；問不到就當隱藏，寧可不響
  const book = hits.some((r) => r.peer) ? await faces.known().then((k) => rpc('contacts', { p_known: k })).catch(() => null) : null;
  const hit = hits.find((r) => { if (!r.peer) return !r.muted; const f = book?.friends?.find((x) => x.id === r.peer.id); return !!f && !f.hidden && (!r.muted || f.special); });
  if (!hit || Date.now() - rang < 1500) return; rang = Date.now(); ring(hit.peer?.id || '', 'msg');
}

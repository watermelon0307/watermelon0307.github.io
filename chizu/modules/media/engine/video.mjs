// 影格：開影片、跳到某一刻、拍下來、找出換畫面的地方。
import { oops, round3, stopped } from './bytes.mjs';
import { keyTimes, openMp4 } from './mp4.mjs';

const short = (s, n = 24) => {
  const t = [...String(s || '')];
  return t.length > n ? t.slice(0, n).join('') + '…' : t.join('');
};
export const once = (el, ok, ms, signal) =>
  new Promise((yes, no) => {
    const off = () => {
        clearTimeout(t);
        el.removeEventListener(ok, good);
        el.removeEventListener('error', bad);
        signal?.removeEventListener('abort', quit);
      },
      good = () => {
        off();
        yes();
      },
      bad = () => {
        off();
        no(oops('這個瀏覽器播不了這種影片。先轉成 MP4（H.264）再試。', 'unsupported'));
      },
      quit = () => {
        off();
        no(Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' }));
      },
      t = setTimeout(() => {
        off();
        no(oops('這段影片讀太久沒有反應，檔案可能壞了。', 'timeout'));
      }, ms);
    el.addEventListener(ok, good);
    el.addEventListener('error', bad);
    signal?.addEventListener('abort', quit);
  });

/** 在背後開一支影片 → { v, close }。f = { blob, name } */
export async function openVideo(f, signal) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }),
    url = URL.createObjectURL(f.blob),
    close = () => {
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    };
  try {
    const loaded = once(v, 'loadeddata', 20000, signal);
    v.src = url;
    await loaded;
    await knowLength(v, signal);
    if (!v.videoWidth) throw oops(`「${short(f.name || f.blob.name)}」沒有畫面。`, 'unsupported');
    return { v, close };
  } catch (e) {
    close();
    throw e;
  }
}
/** 直接錄下來的影片沒有寫長度，要先跳到最後才知道 */
export async function knowLength(v, signal) {
  if (Number.isFinite(v.duration)) return v.duration;
  const s = once(v, 'durationchange', 10000, signal);
  v.currentTime = 1e7;
  await s;
  v.currentTime = 0;
  await once(v, 'seeked', 10000, signal).catch(() => {});
  return v.duration;
}
export async function seek(v, t, signal) {
  t = Math.min(Math.max(0, t), Math.max(0, (v.duration || 0) - 0.03));
  if (Math.abs(v.currentTime - t) < 0.005 && v.readyState > 1) return t;
  const s = once(v, 'seeked', 15000, signal);
  v.currentTime = t;
  await s;
  return t;
}

export function canvasOf(w, h) {
  return Object.assign(document.createElement('canvas'), { width: Math.max(2, Math.round(w)), height: Math.max(2, Math.round(h)) });
}
/** 現在這一格 → canvas。width 是最寬多少，不會放大 */
export function snap(v, width = 1280) {
  if (!v.videoWidth) throw oops('先播一下，讓畫面出來。', 'empty');
  const k = Math.min(1, width / v.videoWidth),
    c = canvasOf(v.videoWidth * k, v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return c;
}
export const toBlob = (c, type = 'image/jpeg', q = 0.88) =>
  new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(oops('這個畫面存不下來，這台裝置的記憶體可能不夠。', 'limit'))), type, q));
/** 一次拍很多個時刻：each(canvas, t, i) */
export async function snaps(f, times, each, { width = 1280, signal, onProgress } = {}) {
  const { v, close } = await openVideo(f, signal);
  try {
    for (const [i, t] of times.entries()) {
      stopped(signal);
      await seek(v, t, signal);
      await each(snap(v, width), t, i);
      onProgress?.((i + 1) / times.length);
    }
    return { seconds: v.duration, w: v.videoWidth, h: v.videoHeight };
  } finally {
    close();
  }
}

// ---------- 換畫面的地方 ----------
const TW = 32,
  TH = 18;
function thumb(v, c) {
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(v, 0, 0, TW, TH);
  return g.getImageData(0, 0, TW, TH).data;
}
const differ = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return s / ((a.length / 4) * 765);
};
const plain = (d) => {
  let s = 0,
    q = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const y = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    s += y;
    q += y * y;
  }
  const m = s / n;
  return Math.sqrt(Math.max(0, q / n - m * m)) + (m < 14 ? -40 : 0);
}; // 全黑、全白、空白頁的分數很低

/** 整支影片掃一遍，挑出換畫面的時刻 → [{ t, change }]（照時間排，最多 max 個） */
export async function scenes(f, { max = 24, signal, onProgress } = {}) {
  const { v, close } = await openVideo(f, signal),
    c = canvasOf(TW, TH);
  try {
    // 壓縮器會在換鏡頭時放一格完整的畫面，先看那些地方；沒有就平均看
    const D = v.duration,
      want = Math.min(260, Math.max(12, Math.ceil(D / 1.5))),
      keys = await openMp4(f.blob).then(
        (m) => (m ? keyTimes(m) : []),
        () => []
      ),
      even = Array.from({ length: want }, (_, i) => (i * D) / want);
    let times = keys.length >= max * 1.5 ? keys : even;
    if (times.length > 260) times = Array.from({ length: 260 }, (_, i) => times[Math.floor((i * times.length) / 260)]);
    const seen = [];
    let last = null;
    for (const [i, t] of times.entries()) {
      stopped(signal);
      await seek(v, t, signal);
      const d = thumb(v, c);
      seen.push({ t: round3(t), change: last ? differ(d, last) : 1, look: plain(d) });
      last = d.slice();
      onProgress?.((i + 1) / times.length);
    }
    const gap = Math.max(0.4, D / (max * 3)),
      avg = seen.slice(1).reduce((s, x) => s + x.change, 0) / Math.max(1, seen.length - 1),
      out = [];
    for (const x of [...seen].filter((s) => s.look > 6 || seen.length < 4).sort((a, b) => b.change - a.change)) {
      if (out.length >= max) break;
      if (x.change < Math.max(0.025, avg * 0.6) && out.length) continue;
      if (out.every((y) => Math.abs(y.t - x.t) >= gap)) out.push(x);
    }
    return out.sort((a, b) => a.t - b.t).map(({ t, change }) => ({ t, change: Math.round(change * 100) / 100 }));
  } finally {
    close();
  }
}
/** 封面：前半段裡最有內容的一格，避開黑畫面 */
export async function coverOf(f, { width = 640, signal } = {}) {
  const { v, close } = await openVideo(f, signal),
    c = canvasOf(TW, TH);
  try {
    let best = null;
    for (const k of [0.08, 0.2, 0.35, 0.5]) {
      const t = Math.min(v.duration * k, 90 * k * 10);
      await seek(v, t, signal);
      const s = plain(thumb(v, c));
      if (!best || s > best.s * 1.25) best = { s, t, c: snap(v, width) };
      if (v.duration < 2) break;
    }
    return { blob: await toBlob(best.c, 'image/jpeg', 0.82), t: best.t, w: v.videoWidth, h: v.videoHeight, seconds: v.duration };
  } finally {
    close();
  }
}
/** 一秒幾格。瀏覽器不會直接說，播幾格量一下；量不到用 30 */
export function frameRate(v) {
  return new Promise((ok) => {
    if (!v.requestVideoFrameCallback) return ok(30);
    let last = null;
    const gaps = [],
      step = (_, m) => {
        if (last !== null && m.mediaTime > last) gaps.push(m.mediaTime - last);
        last = m.mediaTime;
        if (gaps.length < 8) v.requestVideoFrameCallback(step);
        else {
          gaps.sort((a, b) => a - b);
          const f = 1 / gaps[3];
          ok([24, 25, 30, 48, 50, 60, 120].find((n) => Math.abs(n - f) < 1.2) || Math.round(f) || 30);
        }
      };
    v.requestVideoFrameCallback(step);
  });
}

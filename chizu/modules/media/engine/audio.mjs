// 聲音：解碼、切段、波形、音量、降噪、存 WAV。
// 長檔一律切成一小段一小段解碼：兩小時的錄音整段解開要好幾 GB，手機會直接關掉分頁。
import { Window, oops, readAt, round3, stopped } from './bytes.mjs';
import { cutMp4, openMp4 } from './mp4.mjs';
import { cutMkv, openMkv } from './mkv.mjs';

const MAX_DECODE = 480e6;
export const sizeOf = (n) => {
  if (!(n > 0)) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'],
    i = Math.min(3, Math.floor(Math.log(n) / Math.log(1024))),
    v = n / 1024 ** i;
  return `${i && v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${u[i]}`;
};
const short = (s, n = 24) => {
  const t = [...String(s || '')];
  return t.length > n ? t.slice(0, n).join('') + '…' : t.join('');
};

/** 整段解開。f = { blob, name, mime } */
export async function decode(f, rate = 44100) {
  const { blob } = f,
    name = short(f.name || blob.name || '這個檔案'),
    mime = f.mime || blob.type || '';
  if (blob.size > MAX_DECODE) throw oops(`「${name}」有 ${sizeOf(blob.size)}，太大了，瀏覽器放不下。先分成幾段再處理。`, 'limit');
  const Ctx = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Ctx) throw oops('這個瀏覽器不能處理聲音。', 'unsupported');
  try {
    return await new Ctx(1, 1, rate).decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw oops(
      /^video\//.test(mime)
        ? `「${name}」沒有聲音，或這個瀏覽器解不開它的聲音格式。`
        : `這個瀏覽器解不開「${name}」的聲音格式。先轉成 MP3、M4A 或 WAV 再試。`,
      'unsupported'
    );
  }
}
export const channelsOf = (buf) => Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
export const mono = (ch) => {
  if (ch.length < 2) return ch[0];
  const out = new Float32Array(ch[0].length);
  for (const c of ch) for (let i = 0; i < out.length; i++) out[i] += c[i] / ch.length;
  return out;
};

/** 聲音 → 16 位元 WAV */
export function wav(channels, rate) {
  const n = channels[0].length,
    k = channels.length,
    buf = new ArrayBuffer(44 + n * k * 2),
    v = new DataView(buf),
    word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  v.setUint32(4, 36 + n * k * 2, true);
  word(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, k, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * k * 2, true);
  v.setUint16(32, k * 2, true);
  v.setUint16(34, 16, true);
  word(36, 'data');
  v.setUint32(40, n * k * 2, true);
  const out = new Int16Array(buf, 44);
  for (let i = 0, at = 0; i < n; i++)
    for (let c = 0; c < k; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      out[at++] = s < 0 ? s * 32768 : s * 32767;
    }
  return new Blob([buf], { type: 'audio/wav' });
}

// ---------- 不解碼就切開 ----------
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] },
  KBPS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
function mp3Frame(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const ver = (b[i + 1] >> 3) & 3,
    layer = (b[i + 1] >> 1) & 3,
    kb = KBPS[ver === 3 ? 1 : 2][b[i + 2] >> 4],
    rate = RATES[ver]?.[(b[i + 2] >> 2) & 3];
  if (ver === 1 || layer !== 1 || !kb || !rate) return null;
  return { size: Math.floor(((ver === 3 ? 144 : 72) * kb * 1000) / rate) + ((b[i + 2] >> 1) & 1), seconds: (ver === 3 ? 1152 : 576) / rate };
}
/** MP3 每隔幾秒可以切在哪裡 → [{ at, t }]，最後一個是結尾。不是 MP3 回 null */
export async function mp3Marks(blob, every = 60, { signal } = {}) {
  const h = await readAt(blob, 0, 10),
    win = new Window(blob, 1 << 21);
  let at =
      h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33 ? 10 + (((h[6] & 127) << 21) | ((h[7] & 127) << 14) | ((h[8] & 127) << 7) | (h[9] & 127)) : 0,
    t = 0,
    miss = 0,
    n = 0;
  const out = [];
  while (at + 4 <= blob.size) {
    const b = await win.need(at, 4),
      f = b.length >= 4 && mp3Frame(b, 0);
    if (!f) {
      if (!out.length && ++miss > 65536) return null;
      if (out.length && ++miss > 4096) break;
      at++;
      continue;
    }
    if (!out.length) {
      const next = await win.need(at + f.size, 4);
      if (at + f.size + 4 < blob.size && !mp3Frame(next, 0)) {
        at++;
        miss++;
        continue;
      }
    } // 開頭剛好長得像的位元組不算
    miss = 0;
    if (!out.length || t - out.at(-1).t >= every) out.push({ at, t });
    at += f.size;
    t += f.seconds;
    if (++n % 20000 === 0) stopped(signal);
  }
  if (!out.length) return null;
  out.push({ at: Math.min(at, blob.size), t });
  return out;
}
async function wavHead(blob) {
  const b = await readAt(blob, 0, 4096),
    v = new DataView(b.buffer);
  const tag = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (b.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let fmt = null;
  for (let at = 12; at + 8 <= b.length;) {
    const size = v.getUint32(at + 4, true);
    if (tag(at) === 'fmt ') fmt = { raw: b.slice(at, at + 8 + size), block: v.getUint16(at + 20, true), rate: v.getUint32(at + 12, true) };
    if (tag(at) === 'data') return fmt && { ...fmt, at: at + 8, size: Math.min(size || Infinity, blob.size - at - 8) };
    at += 8 + size + (size & 1);
  }
  return null;
}
function wavPart(blob, w, from, to) {
  const a = Math.floor(from * w.rate) * w.block,
    b = Math.min(w.size, Math.ceil(to * w.rate) * w.block),
    h = new Uint8Array(12 + w.raw.length + 8),
    v = new DataView(h.buffer),
    put = (at, s) => {
      for (let i = 0; i < 4; i++) h[at + i] = s.charCodeAt(i);
    };
  put(0, 'RIFF');
  v.setUint32(4, 4 + w.raw.length + 8 + b - a, true);
  put(8, 'WAVE');
  h.set(w.raw, 12);
  put(12 + w.raw.length, 'data');
  v.setUint32(16 + w.raw.length, b - a, true);
  return new Blob([h, blob.slice(w.at + a, w.at + b)], { type: 'audio/wav' });
}

/**
 * 看得懂的格式不用解碼就能拿出任何一小段聲音。
 * → { seconds, part(from, to) → Promise<{ blob, name, start }>, small }；看不懂回 null（只能整段解開）
 */
export async function audioSource(f, { signal } = {}) {
  const { blob } = f,
    base = String(f.name || '聲音').replace(/\.[^.]+$/, ''),
    w = await wavHead(blob);
  if (w)
    return { seconds: w.size / w.block / w.rate, part: async (from, to) => ({ blob: wavPart(blob, w, from, to), name: base + '.wav', start: from }) };
  const mp4 = await openMp4(blob).catch((e) => {
    if (e.code === 'broken') throw e;
    return null;
  });
  if (mp4) {
    const a = mp4.tracks.find((t) => t.type === 'audio');
    if (!a) throw oops(`「${short(f.name)}」沒有聲音。`, 'empty');
    return {
      seconds: a.seconds + a.shift,
      codec: a.codecName,
      part: async (from, to) => {
        const c = cutMp4(mp4, { from, to, video: false });
        return { blob: c.blob, name: base + '.m4a', start: from };
      }
    };
  }
  const mkv = await openMkv(blob);
  if (mkv) {
    if (!mkv.tracks.some((t) => t.type === 'audio')) throw oops(`「${short(f.name)}」沒有聲音。`, 'empty');
    return {
      seconds: mkv.seconds,
      codec: mkv.tracks.find((t) => t.type === 'audio').codecName,
      part: async (from, to) => {
        const c = await cutMkv(mkv, { from, to, video: false, signal });
        return { blob: c.blob, name: base + '.webm', start: c.start };
      }
    };
  }
  const marks = /\.(mp3|mpga)$/i.test(f.name || '') || /mpeg|mp3/.test(f.mime || blob.type || '') ? await mp3Marks(blob, 1, { signal }) : null;
  if (marks)
    return {
      seconds: marks.at(-1).t,
      codec: 'MP3',
      part: async (from, to) => {
        let a = 0;
        while (a + 1 < marks.length - 1 && marks[a + 1].t <= from) a++;
        let b = a + 1;
        while (b < marks.length - 1 && marks[b].t < to) b++;
        return { blob: blob.slice(marks[a].at, marks[b].at, 'audio/mpeg'), name: base + '.mp3', start: marks[a].t };
      }
    };
  return null;
}

/** 一段一段解碼：for await (const { data, rate, from } of pieces(f, { rate, seconds })) */
export async function* pieces(f, { rate = 16000, seconds = 120, from = 0, to = Infinity, signal } = {}) {
  const src = await audioSource(f, { signal });
  if (!src) {
    const buf = await decode(f, rate),
      d = mono(channelsOf(buf)),
      end = Math.min(d.length, Math.ceil(to * rate));
    yield { data: d.subarray(Math.floor(from * rate), end), rate: buf.sampleRate, from, total: d.length / rate };
    return;
  }
  const end = Math.min(to, src.seconds);
  for (let at = from; at < end - 0.001; at += seconds) {
    stopped(signal);
    const p = await src.part(at, Math.min(end, at + seconds)),
      buf = await decode({ blob: p.blob, name: f.name, mime: f.mime }, rate),
      d = mono(channelsOf(buf)),
      skip = Math.max(0, Math.round((at - p.start) * rate));
    yield { data: d.subarray(skip, skip + Math.ceil((Math.min(end, at + seconds) - at) * rate)), rate: buf.sampleRate, from: at, total: src.seconds };
  }
}

// ---------- 看 ----------
export const PEAKS = 25; // 一秒幾格，字幕對時間看得到每個字的起伏
/** 波形：每秒 25 格，0～255。畫時間軸用 */
export async function peaksOf(f, { onProgress, signal, per = PEAKS } = {}) {
  const out = [];
  for await (const p of pieces(f, { rate: 8000, seconds: 180, signal })) {
    const step = p.rate / per,
      n = Math.ceil(p.data.length / step);
    for (let i = 0; i < n; i++) {
      let m = 0;
      const e = Math.min(p.data.length, Math.floor((i + 1) * step));
      for (let k = Math.floor(i * step); k < e; k++) {
        const x = Math.abs(p.data[k]);
        if (x > m) m = x;
      }
      out.push(Math.min(255, Math.round(Math.sqrt(m) * 255)));
    }
    onProgress?.(Math.min(1, (p.from + p.data.length / p.rate) / (p.total || 1)));
    await 0;
  }
  return Uint8Array.from(out);
}
/** 縮成固定幾條，封面用 → 0～1 */
export function bars(peaks, n = 56) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * peaks.length) / n),
      b = Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / n));
    let s = 0;
    for (let k = a; k < b; k++) s += peaks[k] || 0;
    out.push(s / (b - a) / 255);
  }
  const top = Math.max(0.05, ...out);
  return out.map((x) => Math.round((x / top) * 100) / 100);
}
/** 有聲音的範圍（秒）。門檻跟著整段的最大聲走；整段沒聲音回 null */
export function voiced(data, rate) {
  const w = Math.round(rate * 0.02),
    v = [];
  let peak = 0;
  for (let i = 0; i < data.length; i += w) {
    let s = 0;
    const e = Math.min(data.length, i + w);
    for (let k = i; k < e; k++) s += data[k] ** 2;
    const r = Math.sqrt(s / (e - i));
    v.push(r);
    if (r > peak) peak = r;
  }
  const min = Math.max(0.0015, peak * 0.03),
    a = v.findIndex((x) => x > min);
  let b = v.length - 1;
  while (b > 0 && !(v[b] > min)) b--;
  return a < 0 ? null : [Math.max(0, (a * w) / rate - 0.15), Math.min(data.length / rate, ((b + 1) * w) / rate + 0.25)];
}
/** 停頓的地方 → [[開始, 結束]]。分句、打點、分章用 */
export function quietSpots(peaks, { per = PEAKS, min = 0.35 } = {}) {
  const sorted = Uint8Array.from(peaks).sort(),
    low = sorted[Math.floor(sorted.length * 0.1)] || 0,
    high = sorted[Math.floor(sorted.length * 0.9)] || 1,
    gate = low + (high - low) * 0.25,
    out = [];
  for (let i = 0, from = -1; i <= peaks.length; i++) {
    const q = i < peaks.length && peaks[i] <= gate;
    if (q && from < 0) from = i;
    if (!q && from >= 0) {
      if ((i - from) / per >= min) out.push([from / per, i / per]);
      from = -1;
    }
  }
  return out;
}

// ---------- 改 ----------
/** 調到剛好的音量：平均到廣播常見的大小，最大聲不破音 */
export function normalize(ch) {
  let peak = 0,
    sum = 0;
  for (const c of ch)
    for (let i = 0; i < c.length; i++) {
      const x = Math.abs(c[i]);
      if (x > peak) peak = x;
      sum += x * x;
    }
  if (peak < 1e-4) throw oops('整段都沒有聲音，沒有東西可以調。', 'empty');
  const gain = Math.min(0.126 / Math.sqrt(sum / (ch[0].length * ch.length)), 0.89 / peak);
  return ch.map((c) => c.map((x) => x * gain));
}

function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((back ? 2 : -2) * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = i, h = len >> 1; k < i + h; k++) {
        const x = re[k + h] * cr - im[k + h] * ci,
          y = re[k + h] * ci + im[k + h] * cr;
        re[k + h] = re[k] - x;
        im[k + h] = im[k] - y;
        re[k] += x;
        im[k] += y;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (back)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
/**
 * 降噪：找出每個音高「一直都在」的那一層（冷氣、電流聲），從整段裡減掉。
 * 對固定的底噪有效；旁邊的人聲、關門聲這種忽大忽小的減不掉。amount 0～1
 */
export async function denoise(data, rate, { amount = 0.75, onProgress, signal } = {}) {
  const N = 1024,
    H = 256,
    half = N / 2 + 1,
    win = Float32Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))),
    frames = Math.max(1, Math.ceil((data.length + N) / H)),
    re = new Float32Array(N),
    im = new Float32Array(N),
    load = (f) => {
      for (let i = 0; i < N; i++) {
        re[i] = (data[f * H + i - N + H] || 0) * win[i];
        im[i] = 0;
      }
      fft(re, im);
    };
  // 底噪：挑最安靜的那些時刻，量每個音高平均多大
  const probe = Math.max(1, Math.floor(frames / 400)),
    quiet = [];
  for (let f = 0; f < frames; f += probe) {
    let s = 0;
    for (let i = 0; i < N; i += 4) s += (data[f * H + i - N + H] || 0) ** 2;
    if (s > 1e-9) quiet.push([s, f]);
  }
  quiet.sort((a, b) => a[0] - b[0]);
  const pick = quiet.slice(0, Math.max(4, Math.floor(quiet.length * 0.12))),
    noise = new Float32Array(half);
  for (const [, f] of pick) {
    load(f);
    for (let k = 0; k < half; k++) noise[k] += Math.hypot(re[k], im[k]) / pick.length;
  }
  const out = new Float32Array(data.length),
    gain = new Float32Array(half).fill(1),
    floor = 1 - amount * 0.94,
    over = 1 + amount * 1.6;
  for (let f = 0; f < frames; f++) {
    load(f);
    for (let k = 0; k < half; k++) {
      const m = Math.hypot(re[k], im[k]),
        g = Math.max(floor, 1 - (over * noise[k]) / (m + 1e-9));
      gain[k] = g > gain[k] ? g * 0.7 + gain[k] * 0.3 : g * 0.25 + gain[k] * 0.75;
    } // 開得快、關得慢，字尾才不會被切掉
    for (let k = 0; k < half; k++) {
      const g = (gain[Math.max(0, k - 1)] + gain[k] * 2 + gain[Math.min(half - 1, k + 1)]) / 4;
      re[k] *= g;
      im[k] *= g;
      if (k && k < N / 2) {
        re[N - k] *= g;
        im[N - k] *= g;
      }
    }
    fft(re, im, true);
    const base = f * H - N + H;
    for (let i = Math.max(0, -base); i < N && base + i < out.length; i++) out[base + i] += (re[i] * win[i]) / 2;
    if (f % 1500 === 0) {
      stopped(signal);
      onProgress?.(f / frames);
      await new Promise((ok) => setTimeout(ok));
    }
  }
  return out;
}
export const seconds = (data, rate) => round3(data.length / rate);

/** 送去聽之前切段：安靜的地方切，不會把字切成兩半 → [{ blob, name, from, seconds }]。max 是一段最多幾個位元組 */
export async function speechParts(f, { minutes = 10, max = 24e6, signal } = {}) {
  const base = String(f.name || '聲音').replace(/\.[^.]+$/, ''),
    buf = await decode(f, 16000),
    rate = buf.sampleRate,
    d = mono(channelsOf(buf)),
    size = Math.min(Math.floor(minutes * 60 * rate), Math.floor(max / 2)),
    look = Math.floor(rate * 8),
    step = Math.floor(rate * 0.1),
    out = [];
  stopped(signal);
  for (let from = 0; from < d.length;) {
    const to = cutAt(d, from, size, look, step);
    out.push({ blob: wav([d.subarray(from, to)], rate), name: `${base}-${out.length + 1}.wav`, from: from / rate, seconds: (to - from) / rate });
    from = to;
  }
  return out;
}
function cutAt(d, from, size, look, step) {
  let to = Math.min(d.length, from + size);
  if (to < d.length) {
    let low = Infinity,
      at = to;
    for (let i = to - look; i < to; i += step) {
      let s = 0;
      for (let k = i; k < i + step; k++) s += Math.abs(d[k]);
      if (s < low) {
        low = s;
        at = i + step / 2;
      }
    }
    to = Math.floor(at);
  }
  return to;
}

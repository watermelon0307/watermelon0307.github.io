// WebM／MKV。瀏覽器自己錄的多半是這種。用來看編碼、拿字幕、不重新壓縮就剪一段或只留聲音；
// 順便補上長度：邊錄邊存的檔案沒有寫，播放器會不知道多長。
//   const mkv = await openMkv(blob)　不是回 null　　mkv.tracks 形狀和 mp4.mjs 一樣
//   await cutMkv(mkv, { from, to, video, audio }) → { blob, start, seconds }
import { Window, oops, readMany, round3, stopped, text } from './bytes.mjs';

const ID = {
  ebml: 0x1a45dfa3,
  segment: 0x18538067,
  info: 0x1549a966,
  scale: 0x2ad7b1,
  duration: 0x4489,
  tracks: 0x1654ae6b,
  entry: 0xae,
  number: 0xd7,
  type: 0x83,
  codec: 0x86,
  lang: 0x22b59c,
  name: 0x536e,
  video: 0xe0,
  w: 0xb0,
  h: 0xba,
  audio: 0xe1,
  rate: 0xb5,
  channels: 0x9f,
  cluster: 0x1f43b675,
  time: 0xe7,
  simple: 0xa3,
  group: 0xa0,
  block: 0xa1,
  blockTime: 0x9b,
  refer: 0xfb,
  cues: 0x1c53bb6b
};
const NAMES = {
  V_VP8: 'VP8',
  V_VP9: 'VP9',
  V_AV1: 'AV1',
  'V_MPEG4/ISO/AVC': 'H.264',
  'V_MPEGH/ISO/HEVC': 'HEVC（H.265）',
  V_THEORA: 'Theora',
  A_OPUS: 'Opus',
  A_VORBIS: 'Vorbis',
  A_AAC: 'AAC',
  A_AC3: 'Dolby Digital',
  A_EAC3: 'Dolby Digital Plus',
  A_DTS: 'DTS',
  A_FLAC: 'FLAC',
  'A_MPEG/L3': 'MP3',
  'S_TEXT/UTF8': '文字字幕',
  'S_TEXT/WEBVTT': 'WebVTT 字幕',
  'S_TEXT/ASS': 'ASS 字幕',
  'S_TEXT/SSA': 'SSA 字幕',
  'D_WEBVTT/SUBTITLES': 'WebVTT 字幕',
  'D_WEBVTT/CAPTIONS': 'WebVTT 字幕',
  S_VOBSUB: '圖片字幕',
  'S_HDMV/PGS': '圖片字幕'
};
const FULL = {
  V_VP8: 'vp8',
  V_VP9: 'vp9',
  V_AV1: 'av01.0.08M.08',
  'V_MPEG4/ISO/AVC': 'avc1.640028',
  'V_MPEGH/ISO/HEVC': 'hvc1.1.6.L93.B0',
  A_OPUS: 'opus',
  A_VORBIS: 'vorbis'
};

function vint(b, at, keep) {
  const first = b[at];
  if (!first) return null;
  let len = 1;
  while (!(first & (0x80 >> (len - 1)))) len++;
  let v = keep ? first : first & (0xff >> len),
    open = !keep && v === 0xff >> len;
  for (let i = 1; i < len; i++) {
    v = v * 256 + b[at + i];
    if (b[at + i] !== 0xff) open = false;
  }
  return { v, len, open };
}
const uint = (b) => b.reduce((n, x) => n * 256 + x, 0),
  float = (b) => {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return b.length === 4 ? v.getFloat32(0) : b.length === 8 ? v.getFloat64(0) : 0;
  };
/** 這裡的下一個元素：編號、內容從哪開始、多長（沒寫長度是 Infinity） */
async function head(win, at) {
  const b = await win.need(at, 12);
  if (b.length < 2) return null;
  const id = vint(b, 0, true);
  if (!id) return null;
  const size = vint(b, id.len);
  if (!size) return null;
  return { id: id.v, at, body: at + id.len + size.len, size: size.open ? Infinity : size.v };
}
function kidsOf(b) {
  const out = [];
  for (let at = 0; at < b.length;) {
    const id = vint(b, at, true);
    if (!id) break;
    const size = vint(b, at + id.len);
    if (!size) break;
    const from = at + id.len + size.len;
    out.push({ id: id.v, body: b.subarray(from, from + size.v) });
    at = from + size.v;
  }
  return out;
}
const first = (list, id) => list.find((k) => k.id === id)?.body;

export async function openMkv(blob) {
  const win = new Window(blob),
    h = await head(win, 0);
  if (h?.id !== ID.ebml) return null;
  const seg = await head(win, h.body + h.size);
  if (seg?.id !== ID.segment) return null;
  const out = { kind: 'mkv', blob, tracks: [], scale: 1e6, seconds: 0, start: 0, ebml: [0, h.body + h.size] },
    end = Math.min(blob.size, seg.body + seg.size);
  for (let at = seg.body; at < end;) {
    const e = await head(win, at);
    if (!e || e.id === ID.cluster) {
      out.start = at;
      break;
    }
    const need = e.id === ID.info || e.id === ID.tracks,
      b = need ? (await win.need(e.body, e.size)).slice() : null;
    if (e.id === ID.info) {
      const k = kidsOf(b),
        s = first(k, ID.scale),
        d = first(k, ID.duration);
      if (s) out.scale = uint(s);
      if (d) out.seconds = (float(d) * out.scale) / 1e9;
    }
    if (e.id === ID.tracks) {
      out.trackRaw = (await win.need(at, e.body - at + e.size)).slice();
      out.tracks = kidsOf(b)
        .filter((k) => k.id === ID.entry)
        .map((k) => trackOf(k.body));
    }
    at = e.body + e.size;
  }
  if (!out.seconds) out.seconds = await lastTime(out);
  return out;
}
function trackOf(b) {
  const k = kidsOf(b),
    codec = text(first(k, ID.codec) || new Uint8Array()).replace(/\0+$/, ''),
    kind = uint(first(k, ID.type) || [0]),
    v = kidsOf(first(k, ID.video) || new Uint8Array()),
    a = kidsOf(first(k, ID.audio) || new Uint8Array());
  return {
    id: uint(first(k, ID.number) || [0]),
    type: { 1: 'video', 2: 'audio', 17: 'text' }[kind] || 'other',
    codec,
    codecName: NAMES[codec] || codec.replace(/^[VAS]_/, ''),
    full: FULL[codec] || '',
    lang: text(first(k, ID.lang) || new Uint8Array()).replace(/\0+$/, ''),
    name: text(first(k, ID.name) || new Uint8Array()),
    width: uint(first(v, ID.w) || []),
    height: uint(first(v, ID.h) || []),
    channels: uint(first(a, ID.channels) || [1]),
    rate: first(a, ID.rate) ? float(first(a, ID.rate)) : 0,
    raw: b
  };
}

/** 從頭走過每一個區塊：fn({ track, t(秒), at, size, key, seconds })。只讀每塊的開頭，畫面本身跳過 */
async function walk(mkv, fn, { signal, onProgress } = {}) {
  const win = new Window(mkv.blob),
    size = mkv.blob.size;
  let base = 0,
    at = mkv.start,
    inside = [],
    n = 0;
  const block = async (e, more) => {
    const b = await win.need(e.body, 12),
      tr = vint(b, 0),
      rel = (((b[tr.len] << 8) | b[tr.len + 1]) << 16) >> 16,
      flags = b[tr.len + 2];
    return fn({
      track: tr.v,
      t: ((base + rel) * mkv.scale) / 1e9,
      at: e.body + tr.len + 3,
      size: e.size - tr.len - 3,
      key: !!(flags & 0x80),
      ...more
    });
  };
  while (at < size) {
    if (++n % 2000 === 0) {
      stopped(signal);
      onProgress?.(at / size);
      await 0;
    }
    const e = await head(win, at);
    if (!e) break;
    if (e.id === ID.cluster) {
      at = e.body;
      continue;
    } // 長度可能沒寫，所以直接走進去，遇到下一個再說
    if (e.id === ID.time) {
      base = uint(await win.need(e.body, e.size));
      at = e.body + e.size;
      continue;
    }
    if (e.id === ID.simple) {
      if ((await block(e)) === false) return;
      at = e.body + e.size;
      continue;
    }
    if (e.id === ID.group) {
      inside = kidsOfRange(await win.need(e.body, Math.min(e.size, 1 << 20)), e.body);
      const b = inside.find((k) => k.id === ID.block),
        d = inside.find((k) => k.id === ID.blockTime);
      if (
        b &&
        (await block(
          { body: b.at, size: b.size },
          { key: !inside.some((k) => k.id === ID.refer), seconds: d ? (uint(await win.need(d.at, d.size)) * mkv.scale) / 1e9 : 0 }
        )) === false
      )
        return;
      at = e.body + e.size;
      continue;
    }
    if (!Number.isFinite(e.size)) break;
    at = e.body + e.size;
  }
}
const kidsOfRange = (b, base) => {
  const out = [];
  for (let at = 0; at < b.length;) {
    const id = vint(b, at, true);
    if (!id) break;
    const size = vint(b, at + id.len);
    if (!size) break;
    const from = at + id.len + size.len;
    out.push({ id: id.v, at: base + from, size: size.v });
    at = from + size.v;
  }
  return out;
};
async function lastTime(mkv) {
  let t = 0;
  await walk(mkv, (b) => {
    if (b.t > t) t = b.t;
  });
  return round3(t);
}

// ---------- 寫 ----------
const idBytes = (id) => {
  const out = [];
  for (let n = id; n > 0; n = Math.floor(n / 256)) out.unshift(n % 256);
  return out;
};
const sizeBytes = (n) => {
  const out = [0x01, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 7; i > 0; i--) {
    out[i] = n % 256;
    n = Math.floor(n / 256);
  }
  return out;
};
const numBytes = (n) => {
  const out = [];
  do {
    out.unshift(n % 256);
    n = Math.floor(n / 256);
  } while (n > 0);
  return out;
};
const el = (id, ...parts) => {
  const n = parts.reduce((s, p) => s + p.length, 0),
    out = new Uint8Array(idBytes(id).length + 8 + n);
  let at = 0;
  for (const p of [idBytes(id), sizeBytes(n), ...parts]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const f64 = (n) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, n);
  return b;
};

/** 剪一段，不重新壓縮。影片從 from 之前最近的關鍵畫面開始；重寫一份目錄，長度和跳轉都會正常 */
export async function cutMkv(mkv, { from = 0, to = Infinity, video = true, audio = true, signal, onProgress } = {}) {
  const v = video && mkv.tracks.find((t) => t.type === 'video'),
    a = audio && mkv.tracks.find((t) => t.type === 'audio'),
    keep = new Set([v?.id, a?.id].filter(Boolean));
  if (!keep.size) throw oops(video ? '這個檔案裡沒有可以剪的畫面或聲音。' : '這段影片沒有聲音。', 'empty');
  const list = [];
  let start = from,
    tail = 0;
  await walk(
    mkv,
    (b) => {
      if (b.t >= to && (!v || b.track === v.id)) return false;
      if (!keep.has(b.track)) return undefined;
      if (v && b.track === v.id && b.key && b.t <= from + 0.001) start = b.t;
      if (b.t < to) {
        list.push(b);
        tail = Math.max(tail, b.t + (b.seconds || 0));
      }
      return undefined;
    },
    { signal, onProgress }
  );
  const used = list.filter((b) => b.t >= (v ? start : from) - 0.0005);
  if (!used.length) throw oops('這一段是空的，換個範圍再試。', 'empty');
  used.sort((x, y) => x.t - y.t);
  const groups = [];
  for (const b of used) {
    const g = groups.at(-1),
      ms = Math.round((b.t - start) * 1000);
    if (!g || ms - g.ms > 5000 || (v && b.track === v.id && b.key && ms > g.ms)) groups.push({ ms, list: [b] });
    else g.list.push(b);
  }
  const parts = [],
    cues = [];
  let at = 0;
  for (const g of groups) {
    const body = [];
    let n = 0;
    const put = (x, size = x.length) => {
      body.push(x);
      n += size;
    };
    put(el(ID.time, numBytes(g.ms)));
    for (const b of g.list) {
      const rel = Math.round((b.t - start) * 1000) - g.ms,
        h = new Uint8Array([ID.simple, ...sizeBytes(b.size + 4), 0x80 | b.track, (rel >> 8) & 255, rel & 255, b.key || b.track !== v?.id ? 0x80 : 0]);
      put(h);
      put(mkv.blob.slice(b.at, b.at + b.size), b.size);
    }
    const h = new Uint8Array([...idBytes(ID.cluster), ...sizeBytes(n)]);
    cues.push([g.ms, at]);
    parts.push(h, ...body);
    at += h.length + n;
  }
  const seconds = Math.max(0.001, (Number.isFinite(to) ? Math.min(to, tail || to) : Math.max(tail, mkv.seconds)) - start),
    info = el(
      ID.info,
      el(ID.scale, numBytes(1e6)),
      el(ID.duration, f64(seconds * 1000)),
      el(0x4d80, new TextEncoder().encode('chizu')),
      el(0x5741, new TextEncoder().encode('chizu'))
    );
  const tracks = el(ID.tracks, ...mkv.tracks.filter((t) => keep.has(t.id)).map((t) => el(ID.entry, t.raw))),
    main = v ? v.id : a.id,
    index = (off) =>
      el(ID.cues, ...cues.map(([ms, p]) => el(0xbb, el(0xb3, numBytes(ms)), el(0xb7, el(0xf7, numBytes(main)), el(0xf1, sizeBytes(p + off))))));
  const lead = info.length + tracks.length + index(0).length,
    cue = index(lead),
    total = lead + at,
    ebml = el(
      ID.ebml,
      el(0x4286, [1]),
      el(0x42f7, [1]),
      el(0x42f2, [4]),
      el(0x42f3, [8]),
      el(0x4282, new TextEncoder().encode(mkv.tracks.every((t) => /VP8|VP9|AV1|OPUS|VORBIS|WEBVTT/.test(t.codec)) ? 'webm' : 'matroska')),
      el(0x4287, [4]),
      el(0x4285, [2])
    );
  return {
    blob: new Blob([ebml, new Uint8Array([...idBytes(ID.segment), ...sizeBytes(total)]), info, tracks, cue, ...parts], {
      type: v ? 'video/webm' : 'audio/webm'
    }),
    start: round3(start),
    seconds: round3(seconds)
  };
}

/** 裡面的文字字幕（圖片字幕沒有文字可以拿） */
export async function textOfTrack(mkv, track, opts = {}) {
  if (!/^(S_TEXT|D_WEBVTT)/.test(track.codec)) throw oops('這一軌是圖片字幕，沒有文字可以直接拿。', 'unsupported');
  const list = [];
  await walk(
    mkv,
    (b) => {
      if (b.track === track.id) list.push(b);
    },
    opts
  );
  const parts = await readMany(mkv.blob, list, opts),
    ass = /ASS|SSA/.test(track.codec),
    web = /^D_WEBVTT/.test(track.codec); // WebM 的字幕前兩行是編號和設定
  return list
    .map((b, i) => {
      let s = text(parts[i]);
      if (web) s = s.split('\n').slice(2).join('\n');
      if (ass)
        s = s
          .split(',')
          .slice(8)
          .join(',')
          .replace(/\{[^}]*\}/g, '')
          .replace(/\\N/gi, '\n');
      const next = list[i + 1]?.t;
      return { t: round3(b.t), end: round3(b.t + (b.seconds || Math.min(4, (next ?? b.t + 4) - b.t))), text: s.replace(/<[^>]+>/g, '').trim() };
    })
    .filter((x) => x.text);
}

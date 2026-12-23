// MP4／MOV／M4A。只讀目錄（moov），知道每一格在檔案的哪裡，就能：
//   看是哪種編碼（播不了時說得出原因）、拿出裡面的字幕、不重新壓縮就剪一段或抽出聲音。
//   const mp4 = await openMp4(blob)        不是 MP4 回 null
//   mp4.tracks → [{ type:'video'|'audio'|'text', codec, codecName, lang, width, height, seconds, rotate, count }]
//   cutMp4(mp4, { from, to, video, audio }) → { blob, start, seconds }　start 是真正的開頭（影片只能從關鍵畫面開始）
//   await textOfTrack(mp4, track) → [{ t, end, text }]
import { ascii, joinBytes, oops, readAt, readMany, round3, text } from './bytes.mjs';

const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const HOLD = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'moof', 'traf', 'mvex']);
const MAX_MOOV = 256e6;

/** 一段位元組裡的盒子 → [{ type, at, body, kids }] */
function boxes(b, from = 0, to = b.length) {
  const v = view(b),
    out = [];
  for (let at = from; at + 8 <= to;) {
    let size = v.getUint32(at),
      head = 8;
    const type = ascii(b, at + 4, 4);
    if (size === 1) {
      size = Number(v.getBigUint64(at + 8));
      head = 16;
    }
    if (size === 0) size = to - at;
    if (size < head || at + size > to) break;
    const body = b.subarray(at + head, at + size);
    out.push({ type, body, raw: b.subarray(at, at + size), kids: HOLD.has(type) ? boxes(b, at + head, at + size) : [] });
    at += size;
  }
  return out;
}
const kid = (box, ...path) => path.reduce((b, type) => b?.kids.find((k) => k.type === type), box);
const kids = (box, type) => box?.kids.filter((k) => k.type === type) || [];

/** 最外層有哪些盒子（只讀每個盒子的開頭） */
async function topBoxes(blob) {
  const out = [];
  for (let at = 0; at + 8 <= blob.size && out.length < 200000;) {
    const h = await readAt(blob, at, 16),
      v = view(h);
    let size = v.getUint32(0);
    const type = ascii(h, 4, 4);
    if (!/^[\x20-\x7e\xa9]{4}$/.test(type)) break;
    if (size === 1 && h.length >= 16) size = Number(v.getBigUint64(8));
    if (size === 0) size = blob.size - at;
    if (size < 8) break;
    out.push({ type, at, size });
    at += size;
  }
  return out;
}

// ---------- 編碼的名字 ----------
const CODECS = {
  avc1: 'H.264',
  avc3: 'H.264',
  hvc1: 'HEVC（H.265）',
  hev1: 'HEVC（H.265）',
  dvh1: 'Dolby Vision',
  dvhe: 'Dolby Vision',
  av01: 'AV1',
  vp09: 'VP9',
  vp08: 'VP8',
  mp4v: 'MPEG-4',
  s263: 'H.263',
  jpeg: 'Motion JPEG',
  apch: 'ProRes',
  apcn: 'ProRes',
  apcs: 'ProRes',
  apco: 'ProRes',
  ap4h: 'ProRes',
  ap4x: 'ProRes',
  mp4a: 'AAC',
  'ac-3': 'Dolby Digital',
  'ec-3': 'Dolby Digital Plus',
  alac: 'Apple Lossless',
  fLaC: 'FLAC',
  Opus: 'Opus',
  '.mp3': 'MP3',
  sowt: 'PCM',
  twos: 'PCM',
  lpcm: 'PCM',
  in24: 'PCM',
  fl32: 'PCM',
  samr: 'AMR',
  sawb: 'AMR',
  tx3g: '文字字幕',
  wvtt: 'WebVTT 字幕',
  stpp: 'TTML 字幕',
  text: '文字字幕'
};
const TYPES = { vide: 'video', soun: 'audio', text: 'text', sbtl: 'text', subt: 'text' };
const hex2 = (n) => n.toString(16).padStart(2, '0');
/** 給 canPlayType 用的完整名稱，例：avc1.64001f */
function fullCodec(entry, fourcc, type) {
  if (!entry) return fourcc;
  const inner = boxes(entry, type === 'video' ? 86 : 36),
    conf = inner.find((b) => ['avcC', 'hvcC', 'esds'].includes(b.type))?.body;
  if (conf && inner.some((b) => b.type === 'avcC')) return `${fourcc}.${hex2(conf[1])}${hex2(conf[2])}${hex2(conf[3])}`;
  if (fourcc === 'hvc1' || fourcc === 'hev1') return `${fourcc}.1.6.L93.B0`;
  return fourcc === 'mp4a' ? 'mp4a.40.2' : fourcc;
}

// ---------- 每一格在哪裡 ----------
function readTable(body, each, head = 8) {
  const v = view(body),
    n = v.getUint32(head - 4),
    out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = each(v, i);
  return out;
}
function samplesOf(stbl) {
  const stsz = kid(stbl, 'stsz')?.body,
    stsc = kid(stbl, 'stsc')?.body,
    stco = kid(stbl, 'stco')?.body,
    co64 = kid(stbl, 'co64')?.body,
    stts = kid(stbl, 'stts')?.body;
  if (!stsz || !stsc || !stts || !(stco || co64)) return empty();
  const z = view(stsz),
    same = z.getUint32(4),
    n = z.getUint32(8),
    s = empty(n);
  for (let i = 0; i < n; i++) s.size[i] = same || z.getUint32(12 + i * 4);
  const chunks = stco ? readTable(stco, (v, i) => v.getUint32(8 + i * 4)) : readTable(co64, (v, i) => Number(v.getBigUint64(8 + i * 8))),
    runs = readTable(stsc, (v, i) => [v.getUint32(8 + i * 12), v.getUint32(12 + i * 12)]);
  for (let c = 0, r = 0, i = 0; c < chunks.length && i < n; c++) {
    while (r + 1 < runs.length && runs[r + 1][0] <= c + 1) r++;
    let at = chunks[c];
    for (let k = 0; k < runs[r][1] && i < n; k++, i++) {
      s.at[i] = at;
      at += s.size[i];
    }
  }
  const tv = view(stts);
  let t = 0,
    i = 0;
  for (let k = 0; k < tv.getUint32(4) && i < n; k++) {
    const count = tv.getUint32(8 + k * 8),
      step = tv.getUint32(12 + k * 8);
    for (let j = 0; j < count && i < n; j++, i++) {
      s.dts[i] = t;
      s.dur[i] = step;
      t += step;
    }
  }
  const ctts = kid(stbl, 'ctts')?.body;
  if (ctts) {
    const v = view(ctts);
    let j = 0;
    for (let k = 0; k < v.getUint32(4) && j < n; k++) {
      const count = v.getUint32(8 + k * 8),
        off = v.getInt32(12 + k * 8);
      for (let q = 0; q < count && j < n; q++) s.cts[j++] = off;
    }
  }
  const stss = kid(stbl, 'stss')?.body;
  if (stss) for (const k of readTable(stss, (v, q) => v.getUint32(8 + q * 4))) s.key[k - 1] = 1;
  else s.key.fill(1);
  return s;
}
const empty = (n = 0) => ({
  n,
  at: new Float64Array(n),
  size: new Uint32Array(n),
  dts: new Float64Array(n),
  dur: new Uint32Array(n),
  cts: new Int32Array(n),
  key: new Uint8Array(n)
});

// 邊錄邊存的檔案（手機、瀏覽器錄的）沒有總目錄，每一小段各自帶一份
async function addFragments(blob, tops, tracks, moov) {
  const defs = new Map(
      kids(kid(moov, 'mvex'), 'trex')
        .concat(kid(moov, 'mvex')?.body ? boxes(kid(moov, 'mvex').body).filter((b) => b.type === 'trex') : [])
        .map((b) => {
          const v = view(b.body);
          return [v.getUint32(4), { dur: v.getUint32(12), size: v.getUint32(16), flags: v.getUint32(20) }];
        })
    ),
    rows = new Map(tracks.map((t) => [t.id, []])),
    next = new Map();
  for (const top of tops.filter((b) => b.type === 'moof')) {
    const moof = boxes(await readAt(blob, top.at, top.size))[0];
    for (const traf of kids(moof, 'traf')) {
      const h = kid(traf, 'tfhd').body,
        v = view(h),
        flags = v.getUint32(0) & 0xffffff,
        id = v.getUint32(4),
        d = { ...(defs.get(id) || { dur: 0, size: 0, flags: 0 }) };
      let p = 8,
        base = top.at;
      const list = rows.get(id);
      if (!list) continue;
      if (flags & 1) {
        base = Number(v.getBigUint64(p));
        p += 8;
      }
      if (flags & 2) p += 4;
      if (flags & 8) {
        d.dur = v.getUint32(p);
        p += 4;
      }
      if (flags & 16) {
        d.size = v.getUint32(p);
        p += 4;
      }
      if (flags & 32) d.flags = v.getUint32(p);
      const td = kid(traf, 'tfdt')?.body;
      let t = td ? (td[0] ? Number(view(td).getBigUint64(4)) : view(td).getUint32(4)) : next.get(id) || 0,
        at = base;
      for (const run of kids(traf, 'trun')) {
        const r = view(run.body),
          f = r.getUint32(0) & 0xffffff,
          count = r.getUint32(4);
        let q = 8,
          first = null;
        if (f & 1) {
          at = base + r.getInt32(q);
          q += 4;
        }
        if (f & 4) {
          first = r.getUint32(q);
          q += 4;
        }
        for (let i = 0; i < count; i++) {
          let dur = d.dur,
            size = d.size,
            fl = i === 0 && first !== null ? first : d.flags,
            cts = 0;
          if (f & 0x100) {
            dur = r.getUint32(q);
            q += 4;
          }
          if (f & 0x200) {
            size = r.getUint32(q);
            q += 4;
          }
          if (f & 0x400) {
            fl = r.getUint32(q);
            q += 4;
          }
          if (f & 0x800) {
            cts = r.getInt32(q);
            q += 4;
          }
          list.push([at, size, t, dur, cts, fl & 0x10000 ? 0 : 1]);
          at += size;
          t += dur;
        }
      }
      next.set(id, t);
    }
  }
  for (const t of tracks) {
    const l = rows.get(t.id);
    if (!l?.length) continue;
    const s = empty(l.length);
    l.forEach((r, i) => {
      s.at[i] = r[0];
      s.size[i] = r[1];
      s.dts[i] = r[2];
      s.dur[i] = r[3];
      s.cts[i] = r[4];
      s.key[i] = t.type === 'video' ? r[5] : 1;
    });
    t.samples = s;
  }
}

function readTrack(trak, movieScale) {
  const tk = kid(trak, 'tkhd').body,
    tv = view(tk),
    long = tk[0] === 1,
    md = kid(trak, 'mdia', 'mdhd').body,
    mv = view(md),
    mlong = md[0] === 1,
    h = kid(trak, 'mdia', 'hdlr').body,
    stbl = kid(trak, 'mdia', 'minf', 'stbl');
  const type = TYPES[ascii(h, 8, 4)] || 'other',
    scale = mv.getUint32(mlong ? 20 : 12),
    lang = mv.getUint16(mlong ? 32 : 20),
    stsd = kid(stbl, 'stsd').body,
    entry = view(stsd).getUint32(4) ? stsd.subarray(8, 8 + view(stsd).getUint32(8)) : null,
    fourcc = entry ? ascii(entry, 4, 4) : '',
    m = long ? 52 : 40,
    a = tv.getInt32(m),
    b = tv.getInt32(m + 4);
  const t = {
    id: tv.getUint32(long ? 20 : 12),
    type,
    scale,
    codec: fourcc,
    codecName: CODECS[fourcc] || fourcc,
    full: fullCodec(entry, fourcc, type),
    lang: lang && lang < 0x7fff ? String.fromCharCode(((lang >> 10) & 31) + 96, ((lang >> 5) & 31) + 96, (lang & 31) + 96) : '',
    name: text(h.subarray(24)).replace(/\0.*$/s, ''),
    stsd,
    shift: 0,
    rotate: a < 0 ? 180 : b > 0 ? 90 : b < 0 ? 270 : 0,
    matrix: tk.slice(m, m + 36),
    samples: stbl ? samplesOf(stbl) : empty()
  };
  if (type === 'video' && entry) {
    t.width = view(entry).getUint16(32);
    t.height = view(entry).getUint16(34);
  }
  if (type === 'audio' && entry) {
    t.channels = view(entry).getUint16(24);
    t.rate = view(entry).getUint32(32) >>> 16 || scale;
  }
  // 開頭要跳過幾格（壓縮器多塞的），不算進去聲音和畫面會差一點點
  const el = kid(trak, 'edts', 'elst')?.body;
  if (el) {
    const v = view(el),
      wide = el[0] === 1;
    let p = 8;
    for (let i = 0; i < v.getUint32(4); i++) {
      const len = wide ? Number(v.getBigUint64(p)) : v.getUint32(p),
        from = wide ? Number(v.getBigInt64(p + 8)) : v.getInt32(p + 4);
      p += wide ? 20 : 12;
      if (from === -1) t.shift += len / movieScale;
      else {
        t.shift -= from / scale;
        break;
      }
    }
  }
  return t;
}

/** 打開。不是 MP4／MOV 回 null；是但壞了丟白話錯誤 */
export async function openMp4(blob) {
  const head = await readAt(blob, 0, 12);
  if (head.length < 12 || !['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(head, 4, 4))) return null;
  const tops = await topBoxes(blob),
    at = tops.find((b) => b.type === 'moov');
  if (!at) throw oops('這個影片檔不完整，少了最後的目錄。多半是沒有錄完或沒有下載完，換一份完整的再試。', 'broken');
  if (at.size > MAX_MOOV) return null;
  const moov = boxes(await readAt(blob, at.at, at.size))[0],
    mh = kid(moov, 'mvhd').body,
    mv = view(mh),
    scale = mv.getUint32(mh[0] ? 20 : 12),
    tracks = kids(moov, 'trak')
      .map((t) => {
        try {
          return readTrack(t, scale);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  if (tops.some((b) => b.type === 'moof')) await addFragments(blob, tops, tracks, moov);
  for (const t of tracks) {
    const s = t.samples;
    t.count = s.n;
    t.seconds = s.n ? (s.dts[s.n - 1] + s.dur[s.n - 1]) / t.scale : 0;
  }
  return {
    kind: 'mp4',
    blob,
    brand: ascii(head, 8, 4),
    tracks,
    seconds: Math.max(0, ...tracks.filter((t) => t.type !== 'text').map((t) => t.seconds + t.shift))
  };
}

// ---------- 寫 ----------
const u32 = (...n) => {
  const b = new Uint8Array(n.length * 4),
    v = new DataView(b.buffer);
  n.forEach((x, i) => v.setUint32(i * 4, x >>> 0));
  return b;
};
const box = (type, ...parts) => {
  const body = joinBytes(...parts),
    out = new Uint8Array(8 + body.length);
  out.set(u32(out.length));
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  return out;
};
const runs = (list) => {
  const out = [];
  for (const x of list) {
    const last = out.at(-1);
    if (last && last[1] === x) last[0]++;
    else out.push([1, x]);
  }
  return out;
};
const ONE = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** 這一軌要留哪幾格，照原本的位置接成一段一段（連在一起的不用拆） */
function pickSamples(t, from, to) {
  const s = t.samples,
    timeOf = (i) => (s.dts[i] + s.cts[i]) / t.scale + t.shift;
  let a = 0,
    b = s.n;
  if (t.type === 'video') {
    for (let i = 0; i < s.n; i++) if (s.key[i] && timeOf(i) <= from + 0.001) a = i;
  } else while (a < s.n && s.dts[a] / t.scale + t.shift + s.dur[a] / t.scale <= from) a++;
  while (b > a && s.dts[b - 1] / t.scale + t.shift >= to) b--;
  const chunks = [];
  for (let i = a; i < b; i++) {
    const last = chunks.at(-1);
    if (last && last.end === s.at[i] && last.n < 400) {
      last.end += s.size[i];
      last.n++;
    } else chunks.push({ track: t, at: s.at[i], end: s.at[i] + s.size[i], n: 1, time: s.dts[i] / t.scale + t.shift });
  }
  return { t, a, b, start: b > a ? timeOf(a) : from, chunks };
}
function trackBox(p, id, offsets, movieScale) {
  const { t, a, b } = p,
    s = t.samples,
    n = b - a,
    dur = Array.from({ length: n }, (_, i) => s.dur[a + i]),
    total = dur.reduce((x, y) => x + y, 0),
    sizes = new Uint8Array(12 + n * 4),
    z = new DataView(sizes.buffer);
  z.setUint32(8, n);
  for (let i = 0; i < n; i++) z.setUint32(12 + i * 4, s.size[a + i]);
  const big = offsets.some((o) => o > 0xffffffff),
    co = new Uint8Array(8 + offsets.length * (big ? 8 : 4)),
    cv = new DataView(co.buffer);
  cv.setUint32(4, offsets.length);
  offsets.forEach((o, i) => (big ? cv.setBigUint64(8 + i * 8, BigInt(o)) : cv.setUint32(8 + i * 4, o)));
  const time = runs(dur),
    stsc = [];
  p.chunks.forEach((c, i) => {
    if (stsc.at(-1)?.[1] !== c.n) stsc.push([i + 1, c.n]);
  });
  const cts = Array.from({ length: n }, (_, i) => s.cts[a + i]),
    hasCts = cts.some(Boolean),
    off = runs(cts),
    keys = [];
  for (let i = 0; i < n; i++) if (s.key[a + i]) keys.push(i + 1);
  const stbl = box(
    'stbl',
    box('stsd', t.stsd),
    box('stts', u32(0, time.length, ...time.flat())),
    hasCts ? box('ctts', u32(cts.some((x) => x < 0) ? 0x1000000 : 0, off.length, ...off.flat())) : new Uint8Array(0),
    keys.length < n ? box('stss', u32(0, keys.length, ...keys)) : new Uint8Array(0),
    box('stsc', u32(0, stsc.length, ...stsc.flatMap(([c, k]) => [c, k, 1]))),
    box('stsz', sizes),
    box(big ? 'co64' : 'stco', co)
  );
  const secs = total / t.scale,
    vid = t.type === 'video',
    movieLen = Math.round(secs * movieScale),
    w = vid ? t.width : 0,
    h = vid ? t.height : 0,
    lead = hasCts ? Math.max(0, cts[0]) : 0,
    lang = /^[a-z]{3}$/.test(t.lang)
      ? ((t.lang.charCodeAt(0) - 96) << 10) | ((t.lang.charCodeAt(1) - 96) << 5) | (t.lang.charCodeAt(2) - 96)
      : 0x55c4;
  const tkhd = box(
      'tkhd',
      u32(3, 0, 0, id, 0, movieLen, 0, 0, 0),
      new Uint8Array(vid ? [0, 0, 0, 0] : [1, 0, 0, 0]),
      vid ? t.matrix : ONE,
      u32(w << 16, h << 16)
    ),
    name = vid ? 'VideoHandler\0' : 'SoundHandler\0';
  return box(
    'trak',
    tkhd,
    lead ? box('edts', box('elst', u32(0, 1, movieLen, lead, 0x10000))) : new Uint8Array(0),
    box(
      'mdia',
      box('mdhd', u32(0, 0, 0, t.scale, total), new Uint8Array([lang >> 8, lang & 255, 0, 0])),
      box('hdlr', u32(0, 0), new TextEncoder().encode(vid ? 'vide' : 'soun'), u32(0, 0, 0), new TextEncoder().encode(name)),
      box('minf', vid ? box('vmhd', u32(1, 0, 0)) : box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), stbl)
    )
  );
}
/** 剪一段，不重新壓縮：畫質不變、幾乎馬上好。影片會從 from 之前最近的關鍵畫面開始 */
export function cutMp4(mp4, { from = 0, to = Infinity, video = true, audio = true } = {}) {
  const v = video && mp4.tracks.find((t) => t.type === 'video' && t.samples.n),
    a = audio && mp4.tracks.find((t) => t.type === 'audio' && t.samples.n);
  if (!v && !a) throw oops(video ? '這個檔案裡沒有可以剪的畫面或聲音。' : '這段影片沒有聲音。', 'empty');
  const pv = v && pickSamples(v, from, to),
    start = pv ? pv.start : from,
    pa = a && pickSamples(a, start, to),
    list = [pv, pa].filter((p) => p && p.b > p.a);
  if (!list.length) throw oops('這一段是空的，換個範圍再試。', 'empty');
  const chunks = list.flatMap((p) => p.chunks).sort((x, y) => x.time - y.time),
    movieScale = 1000,
    bytes = chunks.reduce((n, c) => n + c.end - c.at, 0),
    ftyp = box('ftyp', new TextEncoder().encode(v ? 'isom\0\0\x02\0isomiso2avc1mp41' : 'M4A \0\0\x02\0M4A isomiso2')),
    long = bytes > 0xfffffff0;
  const seconds = Math.max(
    ...list.map((p) => {
      const s = p.t.samples;
      return (s.dts[p.b - 1] + s.dur[p.b - 1] - s.dts[p.a]) / p.t.scale;
    })
  );
  const build = (base) => {
    const where = new Map(list.map((p) => [p.t, []]));
    let at = base;
    for (const c of chunks) {
      where.get(c.track).push(at);
      at += c.end - c.at;
    }
    return box(
      'moov',
      box('mvhd', u32(0, 0, 0, movieScale, Math.round(seconds * movieScale), 0x10000, 0x1000000, 0, 0), ONE, u32(0, 0, 0, 0, 0, 0, list.length + 1)),
      ...list.map((p, i) => trackBox({ ...p, chunks: p.chunks }, i + 1, where.get(p.t), movieScale))
    );
  };
  // 目錄放前面要先知道自己多長；位置欄位的長度不變，所以先排一次量長度，再排一次填對的位置
  const head = long ? 16 : 8,
    size = build(bytes > 0xf0000000 ? 0x1ffffffff : 0).length,
    moov = build(ftyp.length + size + head),
    mdat = new Uint8Array(head),
    mv = new DataView(mdat.buffer);
  mv.setUint32(0, long ? 1 : bytes + 8);
  mdat.set(new TextEncoder().encode('mdat'), 4);
  if (long) mv.setBigUint64(8, BigInt(bytes + 16));
  return {
    blob: new Blob([ftyp, moov, mdat, ...chunks.map((c) => mp4.blob.slice(c.at, c.end))], { type: v ? 'video/mp4' : 'audio/mp4' }),
    start: round3(start),
    seconds: round3(seconds)
  };
}
/** 每個關鍵畫面的時間（秒） */
export const keyTimes = (mp4) => {
  const t = mp4.tracks.find((x) => x.type === 'video'),
    s = t?.samples,
    out = [];
  for (let i = 0; i < (s?.n || 0); i++) if (s.key[i]) out.push(round3((s.dts[i] + s.cts[i]) / t.scale + t.shift));
  return out;
};

// ---------- 裡面的字幕 ----------
const xmlTime = (v) => {
  const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(v || '');
  return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : /^[\d.]+s$/.test(v || '') ? parseFloat(v) : null;
};
const unXml = (s) =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
export async function textOfTrack(mp4, track, { signal } = {}) {
  const s = track.samples,
    parts = await readMany(
      mp4.blob,
      Array.from({ length: s.n }, (_, i) => ({ at: s.at[i], size: s.size[i] })),
      { signal }
    ),
    out = [];
  parts.forEach((b, i) => {
    const t = s.dts[i] / track.scale + track.shift,
      end = t + s.dur[i] / track.scale,
      put = (words, x = t, y = end) => {
        const w = words.replace(/\r/g, '\n').trim();
        if (w) out.push({ t: round3(Math.max(0, x)), end: round3(y), text: w });
      };
    if (track.codec === 'wvtt') {
      for (const c of boxes(b))
        if (c.type === 'vttc')
          put(
            boxes(c.body)
              .filter((x) => x.type === 'payl')
              .map((x) => text(x.body))
              .join('\n')
              .replace(/<[^>]+>/g, '')
          );
      return;
    }
    if (track.codec === 'stpp') {
      for (const m of text(b).matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)) {
        const at = (k) => xmlTime(new RegExp(`${k}="([^"]+)"`).exec(m[1])?.[1]),
          x = at('begin'),
          y = at('end');
        put(unXml(m[2]), x ?? t, y ?? end);
      }
      return;
    }
    if (b.length < 2) return;
    const n = (b[0] << 8) | b[1],
      body = b.subarray(2, 2 + n);
    put(body[0] === 0xfe && body[1] === 0xff ? new TextDecoder('utf-16be').decode(body.subarray(2)) : text(body));
  });
  return out;
}

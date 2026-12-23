// 音樂和播客檔案裡寫好的資料：曲名、演出者、專輯、第幾首、封面、歌詞、章節。
// 只讀開頭放標籤的那一段，不整個讀進來。讀不懂就回 null，不會丟錯。
//   await tagsOf(blob) → { title, artist, album, albumArtist, track, disc, cover:Blob, lyrics, chapters:[{ t, title }] }
import { ascii, oldText, readAt, round3 } from './bytes.mjs';

const MAX = 24e6; // 封面放原圖的檔案有好幾 MB，再大就不是正常的標籤
const be = (b, at, n) => {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + b[at + i];
  return v;
};
const le = (b, at) => b[at] + b[at + 1] * 256 + b[at + 2] * 65536 + b[at + 3] * 16777216;
const image = (bytes) => new Blob([bytes], { type: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' });
const numbers = (s) => /^\s*(\d+)/.exec(s || '')?.[1] | 0;
const trim = (s) => s.replace(/\0+$/, '').trim();

export async function tagsOf(blob) {
  try {
    const h = await readAt(blob, 0, 16),
      kind = ascii(h, 0, 4),
      out = kind.startsWith('ID3')
        ? await id3(blob, h)
        : kind === 'fLaC'
          ? await flac(blob)
          : ascii(h, 4, 4) === 'ftyp'
            ? await mp4(blob)
            : kind === 'OggS'
              ? await ogg(blob)
              : null;
    return out && Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

// ---------- MP3（ID3v2） ----------
const safe7 = (b, at) => (b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3];
/** 有些檔案在每個 FF 後面塞了 00，要先拿掉 */
function unstuff(b) {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    out[n++] = b[i];
    if (b[i] === 0xff && b[i + 1] === 0) i++;
  }
  return out.subarray(0, n);
}
const wide = (enc) => enc === 1 || enc === 2;
function words(enc, b) {
  if (enc === 3) return trim(new TextDecoder().decode(b));
  if (!wide(enc)) return trim(oldText(b));
  const big = enc === 2 || (b[0] === 0xfe && b[1] === 0xff);
  return trim(new TextDecoder(big ? 'utf-16be' : 'utf-16le').decode(b));
}
/** 從 at 開始的一段字在哪裡結束 → 下一段的開頭 */
function after(b, at, enc) {
  if (!wide(enc)) {
    const i = b.indexOf(0, at);
    return i < 0 ? b.length : i + 1;
  }
  for (let i = at; i + 1 < b.length; i += 2) if (!b[i] && !b[i + 1]) return i + 2;
  return b.length;
}
function* frames(b, ver) {
  const short = ver === 2,
    head = short ? 6 : 10;
  for (let at = 0; at + head <= b.length;) {
    const id = ascii(b, at, short ? 3 : 4);
    if (!/^[A-Z][A-Z0-9]{2,3}$/.test(id)) return;
    const raw = b.subarray(at + 4, at + 8),
      // 2.4 版的長度每個位元組只用七個位元，但有些軟體照舊寫
      n = short ? be(b, at + 3, 3) : ver === 4 && raw.every((x) => x < 128) ? safe7(b, at + 4) : be(b, at + 4, 4);
    if (!n || at + head + n > b.length) return;
    let body = b.subarray(at + head, at + head + n);
    if (ver === 4) {
      if (b[at + 9] & 1) body = body.subarray(4);
      if (b[at + 9] & 2) body = unstuff(body);
    }
    yield [id, body];
    at += head + n;
  }
}
const NAMES = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TPE2: 'albumArtist', TP2: 'albumArtist', TALB: 'album', TAL: 'album' };
async function id3(blob, h) {
  const ver = h[3],
    size = safe7(h, 6);
  if (size > MAX) return null;
  let b = await readAt(blob, 10, size);
  if (h[5] & 0x80 && ver < 4) b = unstuff(b);
  if (h[5] & 0x40 && ver > 2) b = b.subarray(ver === 4 ? safe7(b, 0) : be(b, 0, 4) + 4); // 延伸標頭
  const out = {},
    marks = [];
  for (const [id, f] of frames(b, ver)) {
    if (NAMES[id]) out[NAMES[id]] ||= words(f[0], f.subarray(1));
    else if (id === 'TRCK' || id === 'TRK') out.track = numbers(words(f[0], f.subarray(1)));
    else if (id === 'TPOS' || id === 'TPA') out.disc = numbers(words(f[0], f.subarray(1)));
    else if (id === 'APIC' || id === 'PIC') picture(out, f, id === 'PIC');
    else if (id === 'USLT' || id === 'ULT') out.lyrics ||= words(f[0], f.subarray(after(f, 4, f[0])));
    else if (id === 'CHAP') marks.push(chapter(f, ver));
  }
  if (marks.length > 1) out.chapters = marks.sort((a, c) => a.t - c.t);
  return clean(out);
}
function picture(out, f, short) {
  let at = short ? 4 : after(f, 1, 0);
  const front = f[at] === 3;
  at = after(f, at + 1, f[0]);
  if (at < f.length && (!out.cover || front)) out.cover = image(f.slice(at));
}
function chapter(f, ver) {
  const at = after(f, 0, 0);
  let title = '';
  for (const [id, x] of frames(f.subarray(at + 16), ver)) if (id === 'TIT2') title = words(x[0], x.subarray(1));
  return { t: round3(be(f, at, 4) / 1000), title };
}
const clean = (o) => {
  for (const k in o) if (!o[k]) delete o[k];
  if (o.chapters) o.chapters = o.chapters.map((c, i) => ({ ...c, title: c.title || `第 ${i + 1} 段` }));
  return o;
};

// ---------- M4A ----------
function* atoms(b) {
  for (let at = 0; at + 8 <= b.length;) {
    const n = be(b, at, 4);
    if (n < 8 || at + n > b.length) return;
    yield [ascii(b, at + 4, 4), b.subarray(at + 8, at + n)];
    at += n;
  }
}
const inside = (b, type) => {
  for (const [t, body] of atoms(b)) if (t === type) return body;
  return new Uint8Array(0);
};
const ILST = { '\xa9nam': 'title', '\xa9ART': 'artist', aART: 'albumArtist', '\xa9alb': 'album', '\xa9lyr': 'lyrics' };
async function mp4(blob) {
  for (let at = 0; at + 8 <= blob.size;) {
    const h = await readAt(blob, at, 16);
    let n = be(h, 0, 4);
    if (n === 1) n = be(h, 8, 8);
    if (n < 8) return null;
    if (ascii(h, 4, 4) === 'moov') {
      if (n > 256e6) return null;
      const meta = inside(inside(await readAt(blob, at + 8, n - 8), 'udta'), 'meta'),
        out = {};
      for (const [type, body] of atoms(inside(meta.subarray(4), 'ilst'))) {
        const v = inside(body, 'data').subarray(8);
        if (!v.length) continue;
        if (ILST[type]) out[ILST[type]] = trim(new TextDecoder().decode(v));
        else if (type === 'trkn') out.track = be(v, 2, 2);
        else if (type === 'disk') out.disc = be(v, 2, 2);
        else if (type === 'covr') out.cover ||= image(v.slice());
      }
      return clean(out);
    }
    at += n;
  }
  return null;
}

// ---------- FLAC、OGG：同一種「名稱=內容」的清單 ----------
const VORBIS = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album', ALBUMARTIST: 'albumArtist', LYRICS: 'lyrics' };
function comments(b, out) {
  let at = 4 + le(b, 0);
  for (let n = le(b, at), i = ((at += 4), 0); i < n && at + 4 <= b.length; i++) {
    const size = le(b, at),
      s = new TextDecoder().decode(b.subarray(at + 4, at + 4 + size)),
      cut = s.indexOf('='),
      key = s.slice(0, cut).toUpperCase(),
      value = s.slice(cut + 1).trim();
    at += 4 + size;
    if (at > b.length) return; // 這一段被切在下一頁，後面的不可靠
    if (VORBIS[key]) out[VORBIS[key]] ||= value;
    else if (key === 'TRACKNUMBER') out.track = numbers(value);
    else if (key === 'DISCNUMBER') out.disc = numbers(value);
  }
}
async function flac(blob) {
  const out = {};
  for (let at = 4, last = false; !last && at + 4 <= blob.size;) {
    const h = await readAt(blob, at, 4),
      n = be(h, 1, 3),
      type = h[0] & 127;
    last = h[0] > 127;
    if (type === 4 && n < MAX) comments(await readAt(blob, at + 4, n), out);
    if (type === 6 && n < MAX) {
      const b = await readAt(blob, at + 4, n),
        mime = be(b, 4, 4),
        desc = be(b, 8 + mime, 4),
        from = 8 + mime + 4 + desc + 20;
      if (!out.cover || be(b, 0, 4) === 3) out.cover = image(b.slice(from, from + be(b, from - 4, 4)));
    }
    at += 4 + n;
  }
  return clean(out);
}
async function ogg(blob) {
  const b = await readAt(blob, 0, 65536),
    s = new TextDecoder('latin1').decode(b),
    opus = s.indexOf('OpusTags'),
    at = opus >= 0 ? opus + 8 : s.indexOf('\x03vorbis') + 7,
    out = {};
  if (at < 8) return null;
  comments(b.subarray(at), out);
  return clean(out);
}

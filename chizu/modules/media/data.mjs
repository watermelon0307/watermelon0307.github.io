// 影音庫的資料：加進來、封面、看到哪裡、拿原始檔案。畫面、工具、收件箱都走這裡。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { nowISO } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { extOf, mimeOf } from '../../fmt/media.mjs';
import { oops } from './engine/bytes.mjs';
import { tagsOf } from './engine/tags.mjs';
import { tidy } from './logic.mjs';

// 圖片和其他檔案在檔案櫃看，圖片字幕、沒有影片的字幕檔在字幕組看
export const playable = (o) => ['audio', 'video'].includes(o.mediaType) || !!o.site;
export const library = () => store.all('media', { archived: false }).filter(playable);
export const bare = (name) =>
  String(name || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .trim();
export const typeOf = (o) => (o.site ? 'link' : o.mediaType === 'audio' ? 'audio' : 'video');
export const hasFile = (o) => !!(o?.blobId || (o?.url && !o.site)); // 拿得到原始檔案（自己的、或網址直接就是檔案）
export const ICON = { video: 'clapperboard', audio: 'audio-lines', link: 'link' };
/** 看到幾成。快看完（剩一點點片尾）就算看完了 */
export function seen(o) {
  const k = o.duration > 0 ? (o.position || 0) / o.duration : 0;
  return k > 0.97 || (o.duration > 120 && o.duration - (o.position || 0) < 8) ? 1 : k;
}
const isSong = (o) => !!o.album && o.duration < 600; // 歌聽到一半不用催人回去聽；有聲書一段很長，要接著聽
export const goingOn = () =>
  library()
    .filter((o) => o.watchedAt && (o.position || 0) > 4 && seen(o) < 1 && !isSong(o))
    .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt));

const quiet = { undo: false, keepTime: true };
/** 記住看到哪裡，不算一次修改 */
export function keepPlace(id, t) {
  const o = store.peek(id);
  if (!o || !Number.isFinite(t) || Math.abs((o.position || 0) - t) < 1) return;
  store.update(id, { position: Math.round(t * 10) / 10, watchedAt: nowISO() }, quiet);
}
export const patch = (id, p, label = '修改影音', more) => store.update(id, p, { label, ...more });
export const setQuiet = (id, p) => {
  if (store.peek(id)) store.update(id, p, quiet);
};

async function room(size) {
  const e = await navigator.storage?.estimate?.().catch(() => null),
    left = e?.quota ? e.quota - (e.usage || 0) : Infinity;
  if (left < size * 1.05) {
    const { sizeOf } = await import('./engine/audio.mjs');
    throw oops(`放不下：這個檔案有 ${sizeOf(size)}，這個瀏覽器只剩 ${sizeOf(left)}。先刪掉不用的影音，再加一次。`, 'full');
  }
  navigator.storage?.persist?.().catch(() => {});
}

let dressing = Promise.resolve(); // 一張專輯十幾首同時解碼，手機記憶體會爆，一個一個來
/** 加一個檔案 → { id, same?, why? }。why 是「收下了，但這個瀏覽器播不了」的原因；完全打不開會丟錯 */
export async function addFile(file, { title, tags = [], from = '' } = {}) {
  const same = file.name && library().find((o) => o.fileName === file.name && o.size === file.size);
  if (same) return { id: same.id, same: true };
  const { probe } = await import('./engine/probe.mjs'),
    p = await probe(file);
  if (!p.plays && !p.box) throw oops(p.why, 'unsupported');
  await room(file.size);
  const video = p.box?.tracks.find((t) => t.type === 'video'),
    fps = video?.count && video.seconds ? Math.round((video.count / video.seconds) * 100) / 100 : 0,
    typed = file.type ? file : new Blob([file], { type: mimeOf(file.name || '') }),
    said = p.kind === 'audio' ? await tagsOf(file) : null,
    blobId = await blobs.put(typed, { name: file.name || title || '影音' });
  const o = store.create(
    'media',
    {
      title: title || said?.title || bare(file.name) || '未命名',
      mediaType: p.kind,
      blobId,
      duration: p.seconds,
      w: p.w,
      h: p.h,
      ...(fps && { fps }),
      ...(said && (await songFields(said, p.seconds))),
      size: file.size,
      mime: typed.type,
      fileName: file.name || '',
      codecs: p.codecs,
      tags,
      ...(from && { from }),
      ...(!p.plays && { why: p.why })
    },
    { label: '加入影音' }
  );
  dressing = dressing.then(() => dress(o.id, file, p)).catch(() => {});
  return { id: o.id, why: p.plays ? '' : p.why };
}
/** 音樂檔裡寫好的資料 → 要存的欄位。歌詞有時間的就是逐字稿，沒有的放說明 */
async function songFields(said, seconds) {
  const { artist, album, albumArtist, track, disc, cover, lyrics, chapters } = said,
    out = {
      ...(artist && { author: artist }),
      ...(album && { album }),
      ...(albumArtist && { albumArtist }),
      ...(track && { track }),
      ...(disc && { disc }),
      ...(chapters && { chapters }),
      ...(cover && { cover: await blobs.put(cover, { name: '封面' }) })
    };
  if (lyrics) {
    const { parseSubs } = await import('../subtitles/formats.mjs'),
      p = parseSubs(lyrics, { name: '歌詞.lrc' });
    if (p.timed) Object.assign(out, { transcript: tidy(p.items, seconds), transcriptFrom: { by: 'track', at: nowISO() } });
    else out.note = lyrics;
  }
  return out;
}
/** 封面、波形、檔案裡附的字幕：加進來之後在背後做，不讓人等 */
async function dress(id, file, p) {
  if (p.texts.length) {
    const track = p.texts.find((t) => /^(zh|chi|zho)/.test(t.lang)) || p.texts[0],
      read = p.box.kind === 'mp4' ? import('./engine/mp4.mjs') : import('./engine/mkv.mjs'),
      items = await read.then((m) => m.textOfTrack(p.box, track)).catch(() => []);
    if (items.length && !store.peek(id)?.transcript?.length)
      setQuiet(id, { transcript: tidy(items, p.seconds), transcriptFrom: { by: 'track', at: nowISO() } });
  }
  const f = { blob: file, name: file.name, mime: file.type };
  if (p.kind === 'video' && p.plays) {
    const { coverOf } = await import('./engine/video.mjs'),
      c = await coverOf(f);
    setQuiet(id, { cover: await blobs.put(c.blob, { name: '封面.jpg' }), duration: p.seconds || c.seconds, w: c.w, h: c.h });
  }
  if (p.kind === 'audio') await wavesOf(id, file);
}
const waving = new Map();
/** 整段的波形（每秒 25 格）。算過就存起來，下次直接拿 → Uint8Array，沒有聲音回空的 */
export async function wavesOf(id, file, { onProgress, signal } = {}) {
  const o = store.peek(id);
  if (o?.peaks) {
    const b = await blobs.blob(o.peaks);
    if (b) return new Uint8Array(await b.arrayBuffer());
  }
  if (waving.has(id)) return waving.get(id);
  const job = (async () => {
    const A = await import('./engine/audio.mjs'),
      f = file ? { blob: file, name: file.name, mime: file.type } : await fileOf(o),
      p = await A.peaksOf(f, { onProgress, signal }).catch((e) => {
        if (e.name === 'AbortError') throw e;
        return new Uint8Array();
      });
    if (p.length) setQuiet(id, { peaks: await blobs.put(new Blob([p]), { name: '波形' }), wave: A.bars(p) });
    return p;
  })();
  waving.set(id, job);
  try {
    return await job;
  } finally {
    waving.delete(id);
  }
}

/** 拿原始檔案 → { blob, name, mime }。嵌入的影片拿不到，會說明原因 */
export async function fileOf(o) {
  if (o.blobId) {
    const b = await blobs.blob(o.blobId);
    if (!b) throw oops('檔案不在這台裝置上。把同一個檔案再加進來，就會接回去。', 'gone');
    return {
      blob: b,
      name: o.fileName || `${o.title}.${extOf(o.fileName) || (b.type.split('/')[1] || 'mp4').split(';')[0]}`,
      mime: b.type || o.mime || ''
    };
  }
  if (o.site) throw oops(`${o.site} 的影片只能在它的播放器裡看，拿不到檔案。可以自己貼上字幕，或把你有權使用的檔案加進來。`, 'embed');
  const { request } = await import('../../connect/index.mjs');
  try {
    const blob = await request(o.url, { as: 'blob', timeout: 900 });
    return { blob, name: decodeURIComponent(new URL(o.url).pathname.split('/').pop()) || o.title, mime: blob.type };
  } catch {
    throw oops('那個網站不讓網頁直接下載這個檔案。自己下載後，再把檔案加進來。', 'cors');
  }
}
/** 檔案不見了（換裝置、清過資料）：選同一個檔案接回去，筆記和逐字稿都還在 */
export async function relink(id, file) {
  await room(file.size);
  const { probe } = await import('./engine/probe.mjs'),
    p = await probe(file);
  if (!p.plays && !p.box) throw oops(p.why, 'unsupported');
  patch(
    id,
    {
      blobId: await blobs.put(file, { name: file.name }),
      fileName: file.name,
      size: file.size,
      mime: file.type,
      duration: p.seconds,
      why: p.plays ? '' : p.why,
      ...(store.peek(id)?.mediaType === 'subs' && { mediaType: p.kind, w: p.w, h: p.h })
    },
    '接回檔案'
  );
}

export function addLink(info) {
  const same = library().find((o) => o.url === info.url);
  if (same) return { id: same.id, same: true };
  const o = store.create(
    'media',
    {
      title: info.title || info.site || '連結',
      url: info.url,
      site: info.site || '',
      mediaType: info.type === 'audio' ? 'audio' : 'video',
      coverUrl: info.cover || '',
      author: info.author || '',
      duration: info.duration || 0,
      note: info.note || '',
      ...(info.publishedAt && { publishedAt: info.publishedAt }),
      ...(info.show && { show: info.show })
    },
    { label: '加入連結' }
  );
  return { id: o.id };
}

// ---------- 筆記（帶時間點） ----------
export const addMark = (id, mark) => {
  const m = { id: shortId(), t: Math.round((mark.t || 0) * 10) / 10, text: mark.text || '', ...(mark.image && { image: mark.image }) };
  store.update(
    id,
    (d) => {
      d.marks = [...(d.marks || []), m].sort((a, b) => a.t - b.t);
    },
    { label: '記下這一刻' }
  );
  return m;
};
export const editMark = (id, markId, p) =>
  store.update(
    id,
    (d) => {
      d.marks = (d.marks || []).map((m, i) => ((m.id || String(i)) === markId ? { ...m, ...p } : m)).sort((a, b) => a.t - b.t);
    },
    { label: '改筆記', merge: 'mark-' + markId }
  );
export const dropMark = (id, markId) =>
  store.update(
    id,
    (d) => {
      d.marks = (d.marks || []).filter((m, i) => (m.id || String(i)) !== markId);
    },
    { label: '刪除這條筆記' }
  );
export const setTranscript = (id, items, by, label = '放進逐字稿') => {
  const o = store.peek(id),
    l = tidy(items, o.duration);
  store.update(id, { transcript: l, transcriptFrom: { ...by, at: nowISO() }, job: null }, { label });
  return l;
};

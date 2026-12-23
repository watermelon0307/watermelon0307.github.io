// 一軌字幕的讀寫。每次改都走這裡，復原才會一步一步來。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { cuesFrom, sorted, withIds } from './check.mjs';

export const isPicture = (o) => o.mediaType === 'image';
/** 有字幕在做的：影片、只有字幕檔的、圖片。最近改的在前面 */
export const projects = () =>
  store
    .all('media', { archived: false })
    .filter((o) => (isPicture(o) && o.boxes) || o.mediaType === 'subs' || o.subtitles?.length) // 沒框過字的圖片是檔案櫃的照片
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const trackOf = (o, id) => (id && (o.subtitles || []).find((x) => x.id === id)) || o.subtitles?.[0] || null;
const each = (mediaId, trackId, fn, label, more) =>
  store.update(
    mediaId,
    (d) => {
      d.subtitles = (d.subtitles || []).map((t) => (t.id === trackId ? fn(t) : t));
    },
    { label, ...more }
  );
/** 加一軌 → 編號 */
export function addTrack(mediaId, items, { title = '字幕', lang = '', trLang = '', from = '', style, label = '建立字幕' } = {}) {
  const t = { id: shortId(), title, lang, trLang, from, items: withIds(sorted(items)), ...(style && { style }) };
  store.update(
    mediaId,
    (d) => {
      d.subtitles = [...(d.subtitles || []), t];
    },
    { label }
  );
  return t.id;
}
export const setItems = (mediaId, trackId, items, label = '改字幕', more) => each(mediaId, trackId, (t) => ({ ...t, items }), label, more);
export const setTrack = (mediaId, trackId, p, label = '改字幕', more) => each(mediaId, trackId, (t) => ({ ...t, ...p }), label, more);
export const dropTrack = (mediaId, trackId) =>
  store.update(
    mediaId,
    (d) => {
      d.subtitles = (d.subtitles || []).filter((t) => t.id !== trackId);
    },
    { label: '刪除一軌字幕' }
  );
/** 從逐字稿做一軌：長句切成一條一條 */
export const fromTranscript = (o) => addTrack(o.id, cuesFrom(o.transcript || []), { from: '逐字稿', trLang: o.trLang || '' });
export const hasTr = (t) => !!t?.trLang || !!t?.items.some((x) => x.tr);

/** 翻譯一軌。only＝只翻還沒翻的。翻到一半停下來，翻好的會留著 → { done, total } */
export async function translateTrack(o, track, { to, only, signal, onProgress } = {}) {
  const { translateLines } = await import('../media/think.mjs'),
    items = track.items.map((x) => ({ ...x })),
    idx = items.map((x, i) => i).filter((i) => items[i].text.trim() && !(only && items[i].tr));
  if (!idx.length) return { done: 0, total: 0 };
  let done = 0;
  const save = () =>
    done &&
    store.update(
      o.id,
      (d) => {
        d.subtitles = d.subtitles.map((t) =>
          t.id === track.id
            ? {
                ...t,
                trLang: to,
                items: t.items.map((x) => {
                  const y = items.find((z) => z.id === x.id);
                  return y?.fresh ? { ...x, tr: y.tr } : x;
                })
              }
            : t
        );
      },
      { label: '翻譯字幕' }
    );
  try {
    await translateLines(
      idx.map((i) => items[i]),
      {
        to,
        signal,
        title: o.title,
        onPart: (m) => {
          for (const [k, tr] of m) {
            items[idx[k]].tr = tr;
            items[idx[k]].fresh = true;
            done++;
          }
          onProgress?.(done, idx.length);
        }
      }
    );
    save();
    return { done, total: idx.length };
  } catch (e) {
    save();
    e.done = done;
    throw e;
  }
}

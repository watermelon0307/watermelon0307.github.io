// 錄完之後動手腳：剪頭尾、切成兩段、合併、變清楚、轉檔。
// 剪和切不重新壓縮，聲音完全不變；其他的一小段一小段處理，兩小時的錄音手機也做得完。原本的檔案都留著。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { audioSource, denoise, pieces } from '../media/engine/audio.mjs';
import { oops, stopped } from '../media/engine/bytes.mjs';
import { fileOf, wavesOf } from '../media/data.mjs';
import { extFor, fileName, when } from './data.mjs';
import { FORMATS, best, encoder } from './encode.mjs';
import { keepPart, leveler, mergeParts } from './sound.mjs';

const MIME = { webm: 'audio/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav' };
const lengthOf = async (blob, name) => (await audioSource({ blob, name, mime: blob.type }).catch(() => null))?.seconds || 0;
const keptAs = (o) => o.original || { blobId: o.blobId, duration: o.duration, size: o.size, mime: o.mime, fileName: o.fileName, marks: o.marks || [], transcript: o.transcript || [], peaks: o.peaks || null, wave: o.wave || null };

/** 一段一段處理 → 新的檔案。files 照順序接起來 */
export async function process(files, { noise = 0, level = false, as, bps, from = 0, to = Infinity, total = 0, onProgress, signal } = {}) {
  const f = FORMATS[as] || (await best()), rate = f.id === 'wav' && total > 1200 ? 24000 : f.rate, enc = await encoder(f.id, { rate, bps }), even = level ? leveler(rate) : null; let done = 0;
  for (const file of files) for await (const p of pieces(file, { rate, seconds: 45, from, to, signal })) {
    let d = p.data; if (noise) d = await denoise(d, p.rate, { amount: noise, signal }); if (even) d = even(d); await enc.push(d); done += d.length / p.rate; onProgress?.(Math.min(0.99, done / (total || p.total || done))); stopped(signal); await new Promise((ok) => setTimeout(ok));
  }
  return enc.finish();
}

/** 只拿出 from～to，不重新壓縮；認不得的格式才解開重存 */
async function part(o, from, to) {
  const f = await fileOf(o), src = await audioSource(f); if (!src) return { blob: await process([f], { from, to, total: to - from }), start: from };
  const p = await src.part(from, to); return { blob: new Blob([p.blob], { type: MIME[p.name.split('.').pop()] || p.blob.type }), start: p.start ?? from };
}
const fieldsFor = async (title, blob, seconds) => ({ blobId: await blobs.put(blob, { name: fileName(title, blob.type) }), duration: Math.round((await lengthOf(blob, 'x.' + extFor(blob.type)) || seconds) * 10) / 10, size: blob.size, mime: blob.type, fileName: fileName(title, blob.type), peaks: null, wave: null, position: 0 });

export async function trim(o, from, to, { copy = false } = {}) {
  if (to - from < 0.5) throw oops('留下的太短了，把兩邊拉開一點。', 'input'); const p = await part(o, from, to), rest = { ...keepPart(o, p.start, to), digest: null, chapters: [] };
  if (copy) { const title = o.title + '（一段）', n = store.create('media', { ...basics(o), title, ...(await fieldsFor(title, p.blob, to - from)), ...rest }, { label: '另存一段' }); wavesOf(n.id).catch(() => {}); return n; }
  const f = await fieldsFor(o.title, p.blob, to - from); store.update(o.id, { ...f, ...rest, original: keptAs(o) }, { label: '剪頭尾' }); wavesOf(o.id).catch(() => {}); return store.peek(o.id);
}
const basics = (o) => ({ mediaType: 'audio', from: 'recorder', others: !!o.others, recordedAt: when(o), tags: o.tags || [], ...(o.transcriptFrom && { transcriptFrom: o.transcriptFrom }) });
/** 切成兩段，原本那段放進垃圾桶（按復原就回來）；copy：原本那段留著 */
export async function split(o, at, { copy = false } = {}) {
  if (at < 0.5 || at > o.duration - 0.5) throw oops('切的地方太靠近頭尾了，往中間移一點。', 'input'); const made = [];
  for (const [i, [a, b]] of [[0, at], [at, o.duration + 1]].entries()) { const p = await part(o, a, b), title = `${o.title}（${i + 1}）`; made.push({ ...basics(o), title, ...(await fieldsFor(title, p.blob, Math.min(b, o.duration) - a)), ...keepPart(o, i ? p.start : 0, i ? o.duration + 1 : at) }); }
  const out = store.tx('切成兩段', () => { const l = made.map((m) => store.create('media', m)); if (!copy) store.remove([o.id]); return l; }); out.forEach((x) => wavesOf(x.id).catch(() => {})); return out;
}
export async function join(list, { title, onProgress, signal } = {}) {
  const files = await Promise.all(list.map((o) => fileOf(o))), m = mergeParts(list), blob = await process(files, { total: m.duration, onProgress, signal });
  const o = store.create('media', { ...basics(list[0]), others: list.some((x) => x.others), title, ...(await fieldsFor(title, blob, m.duration)), marks: m.marks, transcript: m.transcript, ...(m.transcript.length && { transcriptFrom: list.find((x) => x.transcriptFrom)?.transcriptFrom || { by: 'live' } }) }, { label: '合併錄音' }); wavesOf(o.id).catch(() => {}); return o;
}

/** 先試聽一小段：同一段的原本和處理後，切換著聽 → { from, before, after } */
export async function sample(o, { noise, level, at = 0, seconds = 12, signal } = {}) {
  const f = await fileOf(o), from = Math.max(0, Math.min(at, (o.duration || 0) - seconds)), to = from + seconds; const [before, after] = [await process([f], { as: 'wav', from, to, signal }), await process([f], { as: 'wav', from, to, noise, level, signal })]; return { from, before, after };
}
export async function clean(o, { noise, level, copy = false, onProgress, signal } = {}) {
  if (!noise && !level) throw oops('先選要怎麼變清楚。', 'input'); const blob = await process([await fileOf(o)], { noise, level, total: o.duration, onProgress, signal }), title = copy ? `${o.title}（變清楚）` : o.title, f = await fieldsFor(title, blob, o.duration);
  if (copy) { const n = store.create('media', { ...basics(o), title, ...f, marks: o.marks || [], transcript: o.transcript || [] }, { label: '另存一段' }); wavesOf(n.id).catch(() => {}); return n; }
  store.update(o.id, { ...f, original: keptAs(o) }, { label: '變清楚' }); wavesOf(o.id).catch(() => {}); return store.peek(o.id);
}
/** 回到最初錄下來的樣子 */
export function restore(o) { if (!o.original) return; const { peaks, wave, ...rest } = o.original; store.update(o.id, { ...rest, peaks: peaks || null, wave: wave || null, original: null, digest: null, position: 0 }, { label: '還原成原本的錄音' }); if (!peaks) wavesOf(o.id).catch(() => {}); }

/** 轉成別的格式 → File。as 是 same（不轉）、opus、aac、wav */
export async function exportAs(o, as = 'same', opts = {}) { const f = await fileOf(o), blob = as === 'same' ? f.blob : await process([f], { as, total: o.duration, ...opts }); return new File([blob], fileName(o.title, blob.type || o.mime), { type: blob.type || o.mime }); }

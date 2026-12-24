// 錄音的資料：收尾存成一筆影音、找回沒存完的、列出來、變成筆記。
import { store, flush } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { nowISO, dateOf } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { punctuate } from '../voice/tidy.mjs';
import { assemble, forget, headOf, leftovers } from './keep.mjs';

export const when = (o) => o.recordedAt || o.createdAt;
export const recordings = () => store.all('media', { archived: false }).filter((o) => o.from === 'recorder').sort((a, b) => when(b).localeCompare(when(a)));
const PARTS = [[5, '清晨'], [11, '早上'], [13, '中午'], [18, '下午'], [24, '晚上']];
/** 還沒取名字的時候叫什麼 */
export function nameFor(at = Date.now()) { const d = new Date(at), h = d.getHours(); return `${d.getMonth() + 1}/${d.getDate()} ${h < 2 ? '深夜' : PARTS.find(([to]) => h < to)[1]}的錄音`; }
export const autoNamed = (o) => /^\d+\/\d+ (清晨|早上|中午|下午|晚上|深夜)的錄音$/.test(o.title || '');

/** 直接錄出來的檔案沒寫長度，也不能拖進度條：重寫一份目錄，聲音本身不動 → { blob, seconds } */
async function complete(raw) {
  try { const { openMkv, cutMkv } = await import('../media/engine/mkv.mjs'), m = await openMkv(raw); if (m) { const x = await cutMkv(m, { video: false }), b = new Blob([x.blob], { type: 'audio/webm' }); return { blob: b, seconds: (await openMkv(b)).seconds || m.seconds }; } } catch { /* 換下一種 */ }
  try { const { openMp4, cutMp4 } = await import('../media/engine/mp4.mjs'), m = await openMp4(raw); if (m) { const x = cutMp4(m, { video: false }), a = m.tracks.find((t) => t.type === 'audio'); return { blob: new Blob([x.blob], { type: 'audio/mp4' }), seconds: a.seconds }; } } catch { /* 就用原本的 */ }
  return { blob: raw, seconds: 0 };
}
const EXT = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/aac': 'aac' };
/** 檔名不能有斜線這些字（預設的名字有日期，一定會碰到） */
export const fileName = (title, mime) => `${String(title || '錄音').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80)}.${extFor(mime)}`;
export const extFor = (mime) => EXT[String(mime).split(';')[0]] || 'webm';

/** 錄完收尾 → 影音物件；一點聲音都沒有回 null。先存好檔案和物件，最後才清掉那些小塊 */
export async function settle(id, head, { loose, wave } = {}) {
  // 上次已經做出那一筆，只差清掉小塊。記憶體裡有不算存好：flush() 回 true（真的寫進資料庫）才清，不然留著，下次打開再接
  const same = store.all('media').find((o) => o.recId === id); if (same) { if (await flush()) await forget(id); return same; }
  const raw = await assemble(id, head.mime, loose); if (raw.size < 400) { await forget(id); return null; }
  const { blob, seconds } = await complete(raw), secs = Math.round((seconds || head.secs || 0) * 10) / 10, { marks = [] } = head, lines = settings.peek('voice.tidy', true) ? punctuate(head.lines || []) : head.lines || [];       // 辨識給的字沒有標點，存起來之前補上
  const said = lines.map((l) => l.text).join(''), title = head.title || (said.length > 30 && (await import('../voice/outline.mjs')).titleOf(said)) || nameFor(head.at);
  const blobId = await blobs.put(blob, { name: fileName(title, blob.type) }), look = wave?.length > 20 ? { peaks: await blobs.put(new Blob([wave]), { name: '波形' }), wave: (await import('../media/engine/audio.mjs')).bars(wave) } : {};
  const o = store.create('media', { title, mediaType: 'audio', from: 'recorder', recId: id, recordedAt: new Date(head.at).toISOString(), others: !!head.others, blobId, duration: secs, size: blob.size, mime: blob.type, fileName: fileName(title, blob.type), marks: marks.filter((m) => m.t <= secs + 1), ...(lines.length && { transcript: lines, transcriptFrom: { by: 'live', at: nowISO() } }), ...look }, { label: '錄音' });
  if (await flush()) await forget(id); if (!look.peaks) import('../media/data.mjs').then((m) => m.wavesOf(o.id)).catch(() => {}); return o;
}

/** 打開芝芝時：把上次沒存完的錄音救回來 → [影音物件] */
export async function rescue() {
  const out = []; for (const id of await leftovers()) { const head = await headOf(id); if (!head?.mime) { await forget(id); continue; } const o = await settle(id, head).catch((e) => { console.error('錄音沒救回來', e); return null; }); if (o) out.push(o); }
  return out;
}

/** 變成一篇筆記：聲音、重點、決定、待辦、標記、逐字稿。時間點了就從那裡放 */
export async function toNote(o) {
  const [{ createNote }, { newBlock }, { mdToBlocks }, { clock, paragraphs }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs'), import('../../fmt/md.mjs'), import('../media/logic.mjs')]);
  const audio = newBlock('audio', { blobId: o.blobId, title: o.title }), at = (t) => `[${clock(t)}](#t=${Math.floor(t)}&b=${audio.id})`, d = o.digest, md = [], put = (h, list) => { if (list?.length) md.push(`## ${h}`, list.join('\n')); };
  if (d?.summary) md.push(d.summary); put('重點', d?.points?.map((p) => `- ${at(p.t || 0)} ${p.text}`)); put('決定', d?.decisions?.map((x) => `- ${x.text}`)); put('待辦', d?.tasks?.map((x) => `- [ ] ${x.title}`));
  put('標記', (o.marks || []).filter((m) => m.text || !d).map((m) => `- ${at(m.t)} ${m.text || '（沒有寫字）'}`));
  if (o.transcript?.length) md.push('## 逐字稿', paragraphs(o.transcript).map((p) => `${at(p.t)} ${p.who ? `**${p.who}** ` : ''}${p.items.map((x) => x.text).join('')}`).join('\n\n'));
  const note = await createNote({ title: o.title, type: 'voice', blocks: [audio, ...(md.length ? mdToBlocks(md.join('\n\n')).blocks : [])], tags: o.tags || [], source: { type: 'media', id: o.id } }, { label: '錄音變成筆記' });
  store.link(note.id, o.id); store.update(o.id, { noteId: note.id }, { undo: false, keepTime: true }); return note;
}
/** 變成一張心智圖。整理過重點就用重點當分支，沒有就照說話的順序分；都在這台裝置上做，不送出去 */
export async function toMap(o) {
  const d = o.digest, lines = o.transcript || []; if (!lines.length && !d?.points?.length) throw Object.assign(new Error(`「${o.title}」還沒有文字，畫不出心智圖。先打開它按「變成文字」，好了再試一次。`), { open: '#/recorder/' + o.id });
  const [{ createNote }, { newBlock }, { byRules }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs'), import('../voice/outline.mjs')]);
  const branch = (name, l) => (l?.length ? [`  - ${name}`, ...l.map((x) => `    - ${String(x).replace(/\s+/g, ' ').trim()}`)] : []);
  const content = d?.points?.length ? [`- ${o.title}`, ...branch('重點', d.points.map((p) => p.text)), ...branch('決定', d.decisions?.map((x) => x.text)), ...branch('待辦', d.tasks?.map((x) => x.title))].join('\n') : byRules(lines.map((l) => l.text).join('。')).outline.replace(/^- .*/, `- ${o.title}`);
  const note = await createNote({ title: o.title, type: 'mindmap', blocks: [newBlock('mindmap', { content })], tags: o.tags || [], source: { type: 'media', id: o.id } }, { label: '錄音變成心智圖' }); store.link(note.id, o.id); return note;
}
export const isToday = (o) => dateOf(when(o)) === dateOf(nowISO());

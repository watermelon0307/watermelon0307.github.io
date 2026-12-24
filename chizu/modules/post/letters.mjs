// 信的動作：寄出、拆開、變回草稿、做成筆記、收進別人寄來的信檔。畫面和芝芝的工具都用這裡。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { at, dateOf, nowISO, today, toISO } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { seal, unseal, trueNow } from './seal.mjs';
import { toB64, fromB64 } from './b64.mjs';

export const arrivedAt = (l, now = Date.now()) => l.state === 'sent' && l.to === 'self' && Date.parse(l.openAt) <= now;
export const dayText = (iso) => { const d = dateOf(iso); return `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8, 10)}日`; };
export const addressOf = (l) => (l.toName ? l.toName : l.from ? '我' : `${l.openAt ? dayText(l.openAt) : '未來'}的我`);
const HELLO = /^.{0,12}[，,：:！!～~]$/;                                               // 「嗨，」這種稱呼不拿來當標題（module.mjs 有一樣的一份，開機時不用載入這個檔）
export const firstLine = (s) => { const l = String(s || '').split('\n').map((x) => x.trim()).filter(Boolean); return l.find((x) => !HELLO.test(x)) || l[0] || ''; };

const pack = async (id) => { const r = await blobs.get(id); return r && { id, name: r.name, mime: r.mime, data: toB64(await r.blob.arrayBuffer()) }; };
const packAll = async (ids) => (await Promise.all(ids.map(pack))).filter(Boolean);
const unpack = (p) => blobs.put(new Blob([fromB64(p.data)], { type: p.mime }), { name: p.name });

/** 封起來寄出：內容、照片、膠囊裡的筆記全部加密，信裡不留明文。原本的照片檔先記在 rest，過了可以反悔的時間再清掉。
 * 回傳的 back() 是拿回來改；settle() 是「不會再反悔了」，叫過之後 tidy() 才會清這一封的原始照片 */
export async function send(id, { date, pass = '', hideNote = false } = {}) {
  const l = store.peek(id); if (!l) throw new Error('找不到這封信'); if (!date || date <= today()) throw new Error('送達的日子要在明天以後');
  if (!l.body.trim() && !l.photos?.length && !l.capsule) throw new Error('信還是空的，先寫幾個字');
  const openAt = toISO(at(date)), assets = await packAll([...blobIdsIn(l.capsule?.blocks || [])]), payload = { body: l.body, photos: await packAll(l.photos || []), note: l.capsule ? { ...l.capsule, assets } : null, writtenAt: nowISO() };
  const sealed = await seal(payload, { id, openAt, pass: l.to === 'friend' ? pass : '' }), note = hideNote && l.capsule?.from && store.peek(l.capsule.from);
  // 記的是「哪一次寄出」：拿回來改、很快又寄一次時，第一次留下的計時器到了只能放掉第一次的，不能把第二次的照片也放掉
  const mark = {}, free = () => { if (held.get(id) === mark) held.delete(id); };
  held.set(id, mark); store.update(id, { state: 'sent', sealed, openAt, sentAt: nowISO(), body: '', photos: [], capsule: null, title: '', rest: l.photos || [] }, { undo: false, label: '寄信' });
  if (note) store.remove(note.id, { undo: false });
  return { letter: store.peek(id), settle: free, back: () => { store.update(id, { ...l, rest: [] }, { undo: false }); free(); if (note) store.restore(note.id, { undo: false }); } };
}
// 剛寄出、還可以「拿回來改」的信：原始照片先留著，拿回來的信才不會是破圖。只記在這一次開著的畫面裡，重開之後反悔的按鈕也不在了
const held = new Map();
/** 已經寄出的信，把留在裝置上的原始照片清掉。相冊、筆記、別封信也在用的同一個檔案不刪：信裡那一份已經加密收好，其他地方的還是它們的 */
export async function tidy() {
  const due = store.all('letter').filter((l) => l.state === 'sent' && l.rest?.length && !held.has(l.id)); if (!due.length) return;
  const { filesInUse } = await import('../trash/used.mjs'), { used } = await filesInUse(new Set(due.map((l) => l.id)));
  // 查的時候使用者可能剛好按了「拿回來改」，所以每一封都重新看一次現在的樣子
  for (const { id } of due) { const l = store.peek(id); if (!l || l.state !== 'sent' || !l.rest?.length || held.has(id)) continue; const ids = l.rest.filter((b) => !used.has(b)); store.update(id, { rest: [] }, { undo: false, keepTime: true }); if (ids.length) await blobs.remove(ids); }
}

/** 試開：時間還沒到、密語不對會丟錯誤；成功回傳內容，還不動信本身 */
export const peekInside = async (l, pass = '') => { if (!l.sealed) throw new Error('這封信的內容沒有一起過來，請從原本的裝置再同步一次'); return unseal(l.sealed, { id: l.sealId || l.id, openAt: l.openAt, pass }, await trueNow()); };
/** 拆開，內容放回信裡 */
export async function open(id, pass = '', inside) {
  const l = store.peek(id); if (!l || l.state !== 'sent') return l;
  const p = inside || (await peekInside(l, pass)), photos = []; for (const x of p.photos || []) photos.push(await unpack(x));
  let note = null; if (p.note) { const { assets = [], ...rest } = p.note; let text = JSON.stringify(rest); for (const a of assets) text = text.replaceAll(a.id, await unpack(a)); note = JSON.parse(text); }
  return store.update(id, { state: 'open', body: p.body || '', photos, capsule: note, sealed: null, openedAt: nowISO() }, { undo: false, label: '拆信' });
}
export function toNote(l) {
  const c = l.capsule, blocks = c?.blocks?.length ? c.blocks : [...l.body.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).map((content) => newBlock('paragraph', { content })), ...(l.photos || []).map((blobId) => newBlock('image', { blobId, caption: '' }))];
  return store.create('note', { title: c?.title || `${dayText(l.sentAt)}寫的信`, tags: c?.tags || ['信'], blocks, excerpt: firstLine(c ? '' : l.body).slice(0, 80), links: [{ to: l.id, rel: '來源' }] }, { label: '存成筆記' });
}
/** 把一則筆記放進信封，變成時間膠囊的草稿 */
export function capsuleFrom(note) { return store.create('letter', { capsule: { title: titleOf(note), blocks: structuredClone(note.blocks || []), tags: note.tags || [], from: note.id }, stamp: 'house', paper: 'plain' }, { undo: false, label: '放進時間膠囊' }); }
/** 朋友寄來的信檔放進信箱。看不懂的檔案丟白話錯誤 */
export function receive(text) {
  const m = /<script type="application\/json" id="chizu-letter">([\s\S]*?)<\/script>/.exec(text); let d; try { d = JSON.parse(m[1]); } catch { throw new Error('這不是芝芝的信檔，請選朋友寄來的那個 .html 檔案'); }
  if (typeof d?.sealed?.box !== 'string' || !(Date.parse(d.openAt) > 0) || !d.id) throw new Error('這個信檔不完整，請對方重新傳一次');
  if (store.all('letter').some((l) => l.sealId === d.id)) throw new Error('這封信已經在信箱裡了');
  return store.create('letter', { state: 'sent', to: 'self', from: d.from || '朋友', sealId: d.id, sealed: d.sealed, openAt: d.openAt, sentAt: d.sentAt, paper: d.paper, stamp: d.stamp, face: d.face }, { label: '收進信箱' });
}

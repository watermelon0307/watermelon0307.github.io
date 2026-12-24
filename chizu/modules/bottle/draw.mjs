// 抽哪一張：越久沒看到的越容易被搖出來，剛抽過的先排後面
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { nowISO } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { extraWords, extrasOf } from './extras.mjs';

export const TONES = ['taro', 'sea', 'strawberry', 'cheese', 'matcha', 'caramel'];
// 除了自己丟的，也可以讓放了一個月以上的舊東西跑進瓶子
export const SOURCES = [['inbox', '收件箱'], ['memo', '便簽'], ['sticky', '便利貼'], ['note', '筆記']];
export const ideas = () => store.all('idea', { archived: false });
const textOf = (o) => (o.kind === 'idea' || o.kind === 'memo' ? o.content : [titleOf(o), o.excerpt].filter(Boolean).join('\n')).trim();
export const toSlip = (o) => o && { id: o.id, kind: o.kind, text: textOf(o), color: o.color && TONES.includes(o.color) ? o.color : 'gray', at: o.createdAt, noteId: o.noteId };
export function pool() {
  const from = settings.get('bottle.from', []), old = new Date(Date.now() - 30 * 864e5).toISOString();
  return [...ideas(), ...from.flatMap((k) => store.all(k, { archived: false }).filter((o) => o.createdAt < old && !o.secret && !o.tornAt && textOf(o)))];
}
export function pick(list, { not = [], now = Date.now(), rnd = Math.random } = {}) {
  let can = list.filter((o) => !not.includes(o.id)); if (!can.length) can = list; if (!can.length) return null;
  const w = can.map((o) => (Math.max(0, (now - Date.parse(o.drawnAt || o.createdAt)) / 864e5) + 0.5) ** 1.2 / (1 + (o.draws || 0) * 0.4)); let r = rnd() * w.reduce((a, b) => a + b, 0);
  return can[w.findIndex((x) => (r -= x) < 0)] || can.at(-1);
}
export function draw(not = []) { const o = pick(pool(), { not }); if (o) store.update(o.id, { drawnAt: nowISO(), draws: (o.draws || 0) + 1 }, { undo: false, keepTime: true }); return o ? toSlip(store.peek(o.id)) : null; }

export const ASK = ['如果它們是同一件事，會是什麼？', '第一張裡的人，遇到第二張的事，會怎麼做？', '把第二張的做法拿來解決第一張。', '各拿走一半，剩下的是什麼？', '它們吵起來的話，會為了什麼？', '哪一個先發生，結果會不一樣？', '第一張是問題，第二張是答案。中間少了什麼？', '只能留一個字，會留哪一個？'];
// 照片、錄音、來源也跟著長進筆記
const partsOf = (s) => { const x = extrasOf(store.peek(s.id)); return [...x.photos.map((m) => newBlock('image', m.blobId ? { blobId: m.blobId } : { url: m.url })), ...x.sounds.map((m) => newBlock('audio', { blobId: m.blobId, title: m.title })), ...x.sources.map((r) => newBlock('paragraph', { content: `來源：[${r.title.replace(/[[\]]/g, '')}](${r.href})` }))]; };
/** 長成筆記：原本那張留在瓶子裡，標上長成了哪一則 */
export function grow(slips, thought = '') {
  return store.tx('延伸成筆記', () => {
    const [title] = (thought || slips[0].text).split('\n'), rest = slips.map((s) => newBlock('quote', { content: s.text })), body = (thought || '').split('\n').slice(1).filter((x) => x.trim()).map((content) => newBlock('paragraph', { content }));
    const n = store.create('note', { title: title.slice(0, 80), tags: ['靈感'], blocks: [...(slips.length > 1 || slips[0].text !== title ? rest : []), ...slips.flatMap(partsOf), ...body, newBlock('paragraph', { content: '' })], links: slips.map((s) => ({ to: s.id, rel: '來源' })) });
    for (const s of slips) if (s.kind === 'idea') store.update(s.id, { noteId: n.id }); return n;
  });
}
export function fromTool({ count = 1 }) {
  const out = []; for (let i = 0; i < Math.min(3, Math.max(1, count)); i++) { const s = draw(out.map((x) => x.id)); if (s && !out.some((x) => x.id === s.id)) out.push(s); }
  if (!out.length) return { message: '瓶子還是空的，先丟幾個點子進去', open: '#/bottle' };
  const with_ = (s) => { const w = extraWords(extrasOf(store.peek(s.id))); return w.length ? `（附了${w.join('、')}）` : ''; };
  return { message: out.map((s) => `「${s.text.split('\n')[0]}」${with_(s)}`).join('和') + (out.length > 1 ? `。${ASK[Math.floor(Math.random() * ASK.length)]}` : ''), ids: out.map((s) => s.id), data: out.map((s) => ({ text: s.text, at: s.at.slice(0, 10) })), open: out.length > 1 ? `#/bottle/${out[0].id}?with=${out[1].id}` : '#/bottle/' + out[0].id };
}

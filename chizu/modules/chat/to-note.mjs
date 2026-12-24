// 對話 → 一篇乾淨的筆記：你問的當小標，芝芝的回答接在下面，做過的事留一行。畫面上的「存成筆記」和芝芝的工具都用這一份。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blockId } from '../../core/id.mjs';
import { fmtDate, dateOf } from '../../core/time.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { session } from './session.mjs';

const said = (m) => (m.role === 'user' ? m.text || '' : (m.parts || []).filter((p) => p.t === 'text').map((p) => p.text).join('\n\n')).trim();
const oneLine = (s) => s.replace(/\s+/g, ' ').trim(), cut = (s, n) => ([...s].length > n ? [...s].slice(0, n).join('') + '…' : s);
// 芝芝做過的事（查資料的步驟不用留）；問過你的問題和你的回答；列出來的內容
const did = (p) => (p.t === 'step' && p.status === 'ok' && p.perm !== 'read' ? [p.message || p.title] : p.t === 'ask' && p.done && p.answer ? [`${p.question} ${p.answer.label ?? p.answer}`] : p.t === 'objects' ? p.ids.map((id) => store.peek(id)).filter(Boolean).map(titleOf) : []).map((l) => `- ${l}`).join('\n');
// 回答裡自己的標題往下排，不然會跟問題混在一起
function lower(md) { let code = false; const top = Math.min(6, ...[...md.matchAll(/^(#{1,6})\s/gm)].map((h) => h[1].length)), by = Math.max(0, 3 - top); return by ? md.split('\n').map((l) => { if (/^\s*(?:```|~~~)/.test(l)) code = !code; return code ? l : l.replace(/^(#{1,6})(?=\s)/, (h) => '#'.repeat(Math.min(6, h.length + by))); }).join('\n') : md; }
// 照原本的順序：說的話、做的事一段一段接著；連著做的事放在同一串
const answered = (m) => (m.parts || []).reduce((out, p) => { const list = did(p), text = p.t === 'text' && p.text.trim(); if (text) out.push(lower(text)); else if (list) { if (/^- /.test(out.at(-1)?.split('\n').at(-1) || '')) out[out.length - 1] += '\n' + list; else out.push(list); } return out; }, []).join('\n\n');
const worth = (m) => (m.role === 'user' ? !!(said(m) || m.images?.length) : m.state !== 'run' && !!answered(m));

/** 選到的訊息 → [{ ask, images, answers }]，一問一答一組；開頭只有回答的，ask 是空的 */
export function rounds(msgs) {
  const out = []; for (const m of msgs.filter(worth)) if (m.role === 'user') out.push({ ask: said(m), images: m.images || [], answers: [] }); else { if (!out.length) out.push({ ask: '', images: [], answers: [] }); out[out.length - 1].answers.push(answered(m)); }
  return out;
}
/** 一組 → Markdown。問得很長時，小標只放開頭，全文寫在下面 */
function roundMd({ ask, answers }, bare) { const line = oneLine(ask), head = ask && !bare && `## ${cut(line, 40)}`, full = ask && ([...line].length > 40 || /\n/.test(ask)) ? ask.split('\n').map((l) => '> ' + l).join('\n') : ''; return [head, full, ...answers].filter(Boolean).join('\n\n'); }

// 只有一問一答時，問題就是筆記的標題，不用再寫一次
async function blocksOf(list, title) {
  const { mdToBlocks } = await import('../../fmt/md.mjs'), out = [], bare = list.length === 1 && title === oneLine(list[0].ask);
  for (const r of list) { const { blocks } = mdToBlocks(roundMd(r, bare)), at = r.ask && !bare ? 1 : 0, pics = r.images.map((id) => ({ id: blockId(), type: 'image', blobId: id, caption: '' })); out.push(...blocks.slice(0, at), ...pics, ...blocks.slice(at)); }
  return out;
}
async function brief(msgs, signal) {
  const [{ complete }, { wrapData }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/context.mjs')]), text = rounds(msgs).map(({ ask, answers }) => [ask && `我：${ask}`, ...answers.map((a) => `芝芝：${a}`)].filter(Boolean).join('\n')).join('\n\n').slice(0, 24000);
  const out = await complete({ use: 'write', signal, system: '把下面這段對話整理成一篇筆記的重點：用使用者的語言、Markdown 格式，先一兩句結論，再用小標與條列整理，保留日期、數字、名稱和還沒做完的事。不要加對話裡沒有的內容，也不要寫「使用者」「助手」。', prompt: wrapData('對話', text) }); if (!out?.trim()) throw new Error('芝芝沒有整理出內容，再試一次。'); return out.trim();
}

/** 存成筆記。summary：請模型整理重點（要接了模型、而且使用者自己選的） */
export async function saveChat(msgs, { chatId = null, title = '', summary = false, signal } = {}) {
  const list = rounds(msgs); if (!list.length) throw new Error('這段對話還沒有內容可以存。');
  const day = msgs.find((m) => m.at)?.at, name = cut(oneLine(title || list.find((r) => r.ask)?.ask || said(msgs[0]).replace(/[#*>`]/g, '')), 30) || '和芝芝的對話'; let note;
  const blocks = summary ? (await import('../../fmt/md.mjs')).mdToBlocks(lower(await brief(msgs, signal))).blocks : await blocksOf(list, name);
  store.tx('對話存成筆記', () => { note = store.create('note', { title: name, type: 'block_document', folderId: null, tags: [], blocks: [{ id: blockId(), type: 'quote', content: `和芝芝的對話${day ? `・${fmtDate(dateOf(day))}` : ''}${summary ? '・整理過的重點' : ''}` }, ...blocks], excerpt: oneLine((list[0].answers[0] || list[0].ask).replace(/^\s*(?:[-*+>]|#+|\d+\.)\s+/gm, '').replace(/[*`|]/g, '')).slice(0, 120) }); if (chatId && store.has(chatId)) store.link(note.id, chatId, '來自'); });
  return { id: note.id, title: name, rounds: list.length, undo: store.lastTx };
}

/** 工具用：要存哪一段。要求存檔的那句話自己不算在內；這一段還沒聊什麼，就是在說上一段 */
export function pickMessages({ count, ids } = {}, live) {
  const s = live || session(), all = s.messages.peek(), asking = live && live.busy.peek(), last = asking ? all.map((m) => m.role).lastIndexOf('user') : -1, now = asking && last >= 0 ? all.slice(0, last) : all;
  let from = { id: s.id, msgs: now.filter(worth) };
  if (!from.msgs.length) { const old = store.all('chat').filter((c) => c.id !== s.id && c.messages?.some(worth)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]; if (!old) throw new Error('還沒有對話可以存。先跟芝芝聊聊，再說一次。'); from = { id: old.id, msgs: old.messages.filter(worth), old }; }
  if (ids?.length) from.msgs = from.msgs.filter((m) => ids.includes(m.id));
  if (count > 0) { const starts = from.msgs.map((m, i) => (m.role === 'user' ? i : -1)).filter((i) => i >= 0), at = starts[Math.max(0, starts.length - count)] ?? 0; from.msgs = from.msgs.slice(at); }
  return from;
}
export async function toNote({ count, ids, title, summary } = {}, ctx = {}) {
  const from = pickMessages({ count, ids }, ctx.session), can = summary && aiReady('write'), r = await saveChat(from.msgs, { chatId: from.id, title, summary: can, signal: ctx.signal }), what = from.old ? `「${titleOf(from.old)}」那段對話` : count ? `最近 ${r.rounds} 則問答` : '這段對話';
  return { message: `${what}存成筆記「${r.title}」了${can ? '，只留重點' : summary ? '。還沒接上 AI 模型，先照原本的問答整理' : ''}`, ids: [r.id], open: '#/notes/' + r.id, undo: () => store.undoStep(r.undo) };
}

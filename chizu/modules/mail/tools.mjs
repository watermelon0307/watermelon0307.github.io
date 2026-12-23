// 芝芝用說的看信、寫信。信的內容只當資料；寄信每次都要使用者看過全文再確認。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addDays, dateOf, fmtRelDay, today } from '../../core/time.mjs';
import { CLASSES, splitBody } from './rules.mjs';
import { parseAddresses, showAddress } from './parse.mjs';
import { byTime, can, filesOf, isMine, lastIn, mailbox, mineFirst, nameOf, partner, searchFar, threads } from './data.mjs';
import { approve, drafts, emptyDraft, problemOf, replyTo, send } from './outbox.mjs';
import { digest, template } from './reply.mjs';
import { asksIn, takeAsks } from './turn.mjs';
import { fromPaste } from './import.mjs';

const plain = (s) => String(s || '').toLowerCase().replace(/[\s「」『』]/g, ''), clean = (t) => t.trim().replace(/^(?:請|麻煩|幫我|可以|芝芝)+[，,\s]*/, '').replace(/[。.!！?？]+$/, '').trim(), open = (t) => '#/mail/' + t.id;
const about = (t, k) => [titleOf(t), nameOf(partner(t)), ...t.msgs.flatMap((m) => [m.from?.email, m.from?.name, nameOf(m.from), m.subject])].some((x) => plain(x).includes(k)) || t.msgs.some((m) => plain(m.text.slice(0, 4000)).includes(k));
/** 找一串信：編號、寄件人、主旨、內文。沒說就用最近一封要處理的 */
export function findMail(q, list = threads()) {
  const byId = q && store.peek(q); if (byId?.kind === 'mail' && !byId.deletedAt) return [byId]; const k = plain(q).replace(/(?:寄來|寄)?的?(?:那封|這封)?(?:信|郵件|mail)$/, ''); if (!k) return mineFirst(list).concat(byTime(list.filter((t) => !isMine(t) && !t.archived))); const who = list.filter((t) => plain(nameOf(partner(t))).includes(k) || plain(partner(t)?.email).includes(k)); return byTime(who.length ? who : list.filter((t) => about(t, k)));
}
function one(q) { const l = findMail(q); if (!l.length) throw new Error(q ? `沒有找到「${q}」的信。` : '這裡還沒有信。先接信箱或匯入信件檔。'); return l[0]; }
const lineOf = (t) => `${nameOf(partner(t))}：${t.gist}${t.deadline ? `（${fmtRelDay(t.deadline.date)}前）` : ''}`;

// ---------- 看信 ----------
const KINDS = { 要回: 'reply', 要做: 'todo', 帳單: 'bill', 通知: 'notice', 訂閱: 'news', 電子報: 'news', 之後看: 'later' };
export async function read({ id, query, from, days, kind, unread, limit = 10 }) {
  if (id) { const t = one(id); return { message: `${nameOf(partner(t))}「${titleOf(t)}」：${t.gist}`, ids: [t.id], open: open(t), data: { id: t.id, subject: titleOf(t), kind: CLASSES[t.cls].name, mails: t.msgs.slice(-8).map((m) => ({ from: showAddress(m.from), to: m.to.map(showAddress), at: m.at, mine: m.mine, text: splitBody(m.text).main.slice(0, 6000), files: m.files.map((f) => f.name) })) } }; }
  let list = threads().filter((t) => !t.archived || query || from); const since = days ? addDays(today(), -days) : '', cls = KINDS[kind] || (CLASSES[kind] ? kind : ''); if (query || from) list = findMail(from || query, list); if (query && from) list = list.filter((t) => about(t, plain(query)));
  if (!list.length && (query || from) && mailbox() && can(mailbox(), 'read') && navigator.onLine) { const ids = await searchFar([from && `from:${from}`, query].filter(Boolean).join(' ')); list = ids.map((x) => store.peek(x)).filter(Boolean); }
  list = list.filter((t) => (!since || dateOf(t.at) >= since) && (!cls || t.cls === cls) && (!unread || t.unread)); const none = !query && !from && !cls && !unread && !days; if (none) list = mineFirst(list); else list = byTime(list); const total = list.length; list = list.slice(0, Math.min(30, Math.max(1, limit)));
  if (!total) return { message: none ? (threads().length ? '沒有要你處理的信。' : '這裡還沒有信。先接信箱或匯入信件檔。') : '沒有符合的信。', ids: [], open: '#/mail', data: { count: 0, mails: [] } };
  return { message: `${none ? '有 ' + total + ' 封等你處理' : '找到 ' + total + ' 封'}：\n${list.slice(0, 5).map((t) => '・' + lineOf(t)).join('\n')}`, ids: list.map((t) => t.id), open: total === 1 ? open(list[0]) : '#/mail', data: { count: total, mails: list.map((t) => ({ id: t.id, subject: titleOf(t), from: showAddress(partner(t)), at: t.at, kind: CLASSES[t.cls].name, gist: t.gist, due: t.deadline?.date || null, unread: t.unread, files: filesOf(t).length })) } };
}
export function matchRead(text) {
  const t = clean(text); if (!/信|郵件|e-?mail|\bmail\b/i.test(t) || /寫信|寄信|回信|信用|相信|信件匣設定|信箱(?:是|號碼)|草稿|待辦|摘要|總結|寄給|回覆|未來的?自己|郵局/.test(t)) return null;
  const from = /^(?:看|找|有沒有|給我看)?(.{1,16}?)(?:有沒有)?寄(?:來|給我)?(?:的|了)?(?:什麼)?(?:信|郵件|mail)/i.exec(t)?.[1]?.replace(/^(?:一下|看|找)/, '').trim(); if (from && !/誰|什麼|今天|昨天|最近/.test(from)) return { args: { from }, score: 0.93 };
  const kind = Object.keys(KINDS).find((k) => t.includes(k)); if (/(?:有(?:沒有|什麼|哪些)|看|列出|多少|幾封).{0,10}(?:信|郵件|mail)|^(?:看信|收信|重要的?信|今天的信)/i.test(t)) return { args: { ...(kind && { kind }), ...(/沒看|未讀/.test(t) && { unread: true }), ...(/今天/.test(t) && !/重要|要回|要處理/.test(t) && { days: 0 }) }, score: 0.93 }; return null;
}

// ---------- 摘要 ----------
export async function summarize({ id, query }, ctx = {}) {
  const t = one(id || query); let b = null; try { b = await digest(t, { signal: ctx.signal }); } catch (e) { if (e.name === 'AbortError') throw e; } if (b) store.update(t.id, { brief: b }, { undo: false, keepTime: true, label: '摘要' }); const asks = b?.asks || await asksIn(t);
  return { message: [`${nameOf(partner(t))}「${titleOf(t)}」`, b?.gist || t.gist, ...(b?.points || []).map((p) => '・' + p), asks.length ? `要做的事：${asks.map((a) => a.title + (a.due ? `（${fmtRelDay(a.due)}${a.kind === 'event' ? '' : '前'}）` : '')).join('、')}` : ''].filter(Boolean).join('\n'), ids: [t.id], open: open(t), data: { id: t.id, gist: b?.gist || t.gist, points: b?.points || [], asks: asks.map(({ kind, title, due, dueTime }) => ({ kind, title, due, dueTime })), deadline: t.deadline?.date || null, kind: CLASSES[t.cls].name, by: b ? 'model' : 'rules' } };
}
export function matchSummary(text) { const m = /^(?:把|將)?(.{0,20}?)(?:寄來|寄)?的?(?:那封|這封|最新的?)?(?:信|郵件|mail)(?:.{0,3})?(?:的)?(?:摘要|重點|總結|在說什麼|講什麼|寫什麼|說了什麼)/i.exec(clean(text)) || /^(?:摘要|總結|整理)(.{0,20}?)(?:寄來|寄)?的?(?:那封|這封|最新的?)?(?:信|郵件|mail)/i.exec(clean(text)); return m ? { args: m[1].trim() && !/^(?:一下|這|那)$/.test(m[1].trim()) ? { query: m[1].trim() } : {}, score: 0.93 } : null; }

// ---------- 草稿 ----------
const TONE = { 一般: 'plain', 親切: 'warm', 正式: 'formal', 簡短: 'short' }, WANT = { 答應: 'yes', 婉拒: 'no', 晚點回覆: 'later', 問清楚: 'ask', 道謝: 'thanks' };
export function draft({ id, query, body, say, tone, want, to, subject }) {
  const fresh = !id && !query && (to || subject), t = fresh ? null : one(id || query), m = t && lastIn(t), text = body?.trim() || (t ? template(t, { intent: WANT[want] || 'yes', tone: TONE[tone] || 'plain', say: say || '' }) : say || '');
  const o = store.create('maildraft', { ...emptyDraft({ ...(t ? replyTo(t, m) : { to: people(to), subject: subject || '' }), body: text }), title: t ? titleOf(t) : subject || '' }, { label: '寫草稿' }); return { message: `草稿寫好了，還沒有寄：\n\n${text}`, ids: [o.id], open: '#/mail/draft/' + o.id, data: { draft: o.id, to: o.to.map(showAddress), subject: o.subject, body: text } };
}
export function matchDraft(text) {
  const t = clean(text), m = /^(?:回|回覆|回信給|寫(?:一封)?(?:回信|信)給|擬(?:一封)?(?:回信|信)給)\s*(.{1,16}?)(?:的信)?(?:[，,：:\s]+(?:說|跟他說|告訴他)?\s*(.+)|(?:說|跟他說|告訴他)\s*(.+))?$/.exec(t); if (!m || /待辦|完成/.test(t) || (!/信|草稿|覆/.test(t) && !findMail(m[1]).length)) return null; const l = findMail(m[1]); if (!l.length) return null; const say = (m[2] || m[3] || '').trim();
  return { args: { query: m[1].trim(), ...(say && { say }), want: /不行|沒辦法|不去|婉拒|拒絕/.test(say) ? '婉拒' : /謝謝|感謝/.test(say) ? '道謝' : '答應' }, score: 0.92 };
}

// ---------- 寄信 ----------
function people(v) { const l = [].concat(v || []).flatMap((x) => (typeof x === 'string' ? parseAddresses(x) : [x])); return l.map((a) => { if (a.email) return { name: a.name || '', email: a.email }; const p = store.all('person').find((x) => plain(titleOf(x)) === plain(a.name) || plain(x.nick) === plain(a.name)), mail = p?.emails?.[0]; if (!mail) throw new Error(`不知道「${a.name}」的 Email。`); return { name: titleOf(p), email: String(mail.value || mail).toLowerCase() }; }); }
/** 把參數整理成要寄的那一份。確認卡和真的寄出用的是同一份 */
function letterOf(a) { const d = a.draft && store.peek(a.draft); if (a.draft && d?.kind !== 'maildraft') throw new Error('找不到這封草稿。'); return { ...emptyDraft(d ? { ...d } : {}), ...(a.to && { to: people(a.to) }), ...(a.cc && { cc: people(a.cc) }), ...(a.subject != null && { subject: a.subject }), ...(a.body != null && { body: a.body }) }; }
export function previewSend(a) { const d = letterOf(a), box = mailbox(d.account); return [{ title: '寄出這封信', after: [`收件人：${d.to.map(showAddress).join('、') || '還沒填'}`, d.cc.length && `副本：${d.cc.map(showAddress).join('、')}`, `主旨：${d.subject || '（沒有主旨）'}`, d.files.length && `附件：${d.files.map((f) => f.name).join('、')}`, `從：${box?.config?.account || box?.name || '還沒接信箱'}`, '', d.body].filter((x) => x !== 0 && x !== false).join('\n') }]; }
export async function sendMail(a) {
  const d = letterOf(a), bad = problemOf(d), box = mailbox(d.account); if (bad) throw new Error(bad + '。'); if (!box) throw new Error('還沒有接信箱。到「信件」接 Gmail，或用草稿交給裝置的郵件 App。'); const { id: _, kind, createdAt, updatedAt, version, ...data } = d, id = a.draft || store.create('maildraft', { ...data, title: d.subject, account: box.id }, { undo: false, label: '寄信' }).id;
  if (a.draft) store.update(id, { ...data, account: box.id, state: 'draft' }, { undo: false, label: '寄信' }); approve(id); const r = await send(id); return { message: `寄給 ${d.to.map((x) => x.name || x.email).join('、')} 了。`, ids: [r.thread], open: '#/mail/' + r.thread, external: true };
}

/** 「把給小安的草稿寄出去」：找得到那份草稿才算，確認卡會再給看一次全文 */
export function matchSend(text) {
  const m = /^(?:把|將)?(?:給|寫給)?(.{0,12}?)的?(?:那封|這封)?(?:信件?|郵件)?草稿(?:寄|送)(?:出去|出|給他|了|吧)*$/.exec(clean(text)); if (!m) return null; const k = plain(m[1]), l = drafts().filter((d) => d.to.length && (!k || d.to.some((a) => plain(nameOf(a)).includes(k) || plain(a.name).includes(k)) || plain(d.subject).includes(k))); return l.length ? { args: { draft: l[0].id }, score: 0.95 } : null;
}

// ---------- 信變待辦 ----------
export async function toTasks({ id, query, items }) {
  const t = one(id || query), all = (items?.length ? items.filter((x) => x?.title).map((x) => ({ kind: x.kind === 'event' && x.due ? 'event' : 'task', title: x.title, due: x.due || null, dueTime: x.dueTime || null, key: x.title })) : await asksIn(t)).filter((a) => !a.had); if (!all.length) { const had = (await asksIn(t)).some((a) => a.had); return { message: had ? '這封信的事已經都加過了。' : '這封信裡沒看到要你做的事。', ids: [t.id], open: open(t) }; }
  const ids = takeAsks(t, all); return { message: `從「${titleOf(t)}」加了 ${ids.length} 件事：${all.map((a) => a.title + (a.due ? `（${fmtRelDay(a.due)}${a.dueTime ? ' ' + a.dueTime : ''}）` : '')).join('、')}`, ids, open: ids.length === 1 && all[0].kind === 'task' ? '#/tasks/' + ids[0] : open(t) };
}
export function matchTasks(text) { const m = /^(?:把|將)?(.{0,20}?)(?:寄來|寄)?的?(?:那封|這封|最新的?)?(?:信|郵件|mail)(?:裡)?.{0,8}?(?:變成|轉成|加進|加到|放進|轉)(?:我的)?(?:待辦|日程|行事曆)/i.exec(clean(text)); return m ? { args: m[1].trim() ? { query: m[1].trim() } : {}, score: 0.93 } : null; }

// ---------- 收件箱認得信 ----------
const HEADS = /^[ \t>]*(?:寄件者|寄件人|發件人|from)\s*[:：].+$/im, SUBJECT = /^[ \t>]*(?:主旨|主題|subject)\s*[:：].+$/im;
export function inboxMail(item, text) { if (item.files?.some((f) => /\.(eml|mbox)$/i.test(f.name || '') || f.mime === 'message/rfc822')) return { score: 0.97, args: { inbox: item.id }, why: '這是一封信' }; return HEADS.test(text) && SUBJECT.test(text) && text.length > 30 ? { score: 0.93, args: { inbox: item.id }, why: '有寄件人和主旨，像轉寄的信' } : null; }
export async function save({ inbox, text }) {
  const { ingest } = await import('./data.mjs'), it = inbox && store.peek(inbox), file = it?.files?.find((f) => /\.(eml|mbox)$/i.test(f.name || '') || f.mime === 'message/rfc822'); let r;
  if (file) { const [{ blobs }, { importFiles }] = await Promise.all([import('../../core/blobs.mjs'), import('./import.mjs')]), b = await blobs.blob(file.blobId || file.id); if (!b) throw new Error('這台裝置上找不到這個檔。'); r = await importFiles([new File([b], file.name, { type: b.type })]); } else { const m = fromPaste(it ? it.content : text); if (!m) throw new Error('沒有看到信的內容。'); r = await ingest([m]); }
  const t = store.peek(r.threads[0]); if (!t) return { message: '這封信本來就有了。', open: '#/mail' }; return { message: r.added > 1 ? `收進 ${r.added} 封信。` : `收進信件了：${lineOf(t)}`, ids: r.threads.slice(0, 20), open: r.threads.length === 1 ? open(t) : '#/mail' };
}

// 信件的資料：一串對話存成一筆。收信、合併、分類、附件都在這裡，畫面和工具共用。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { shortId } from '../../core/id.mjs';
import { titleOf } from '../../core/registry.mjs';
import { nowISO, toISO } from '../../core/time.mjs';
import { connection, connectionsFor, handle, keepTokens, runAction, serviceOf, signIn, takeReturn } from '../../connect/index.mjs';
import { amountOf, classify, deadlineOf, gistOf, splitBody } from './rules.mjs';
import { bareSubject, decodeWords, parseAddresses, threadsOf } from './parse.mjs';
import { unsubOf } from './safe.mjs';

const QUIET = { undo: false, keepTime: true, label: '收信' }, TEXT_CAP = 60000, DAY = 864e5;

// ---------- 信箱 ----------
export const mailboxes = () => connectionsFor({ can: 'mail' });
/** 用哪個信箱寄：指定的，沒有就第一個 */
export const mailbox = (id) => mailboxes().find((c) => c.id === id) || mailboxes()[0] || null;
export const can = (c, level) => !!c?.allow?.includes(level);
export const addressOf = (c) => c?.config?.account || c?.name || '';
export function myAddresses() { const me = store.all('person').find((p) => p.me); return new Set([...mailboxes().map(addressOf), ...settings.get('mail.me', []), ...(me?.emails || []).map((e) => e.value || e)].filter(Boolean).map((s) => String(s).toLowerCase())); }
export const nameOf = (a) => { if (!a) return '不知道是誰'; const p = a.email && store.all('person').find((x) => (x.emails || []).some((e) => (e.value || e).toLowerCase() === a.email)); return p ? titleOf(p) : a.name || a.email?.split('@')[0] || '不知道是誰'; };
export const personOf = (email) => (email ? store.all('person').find((x) => (x.emails || []).some((e) => (e.value || e).toLowerCase() === email)) || null : null);

/** Google 的授權一小時就到期，續不了的時候要使用者再按一次。一定要在按下的當下呼叫，視窗才不會被擋 */
export function reauth(id) { const c = connection(id), o = serviceOf(c.service).auth.oauth; return signIn(o.provider, { clientId: c.config.clientId, scopes: o.scopes({ ...c.config, allow: c.allow }), loginHint: c.config.account || '', resume: { id, allow: c.allow } }).then((t) => keepTokens(handle(connection(id)), t)); }
/** 裝成 App 時，授權是整頁離開再回來：回到這裡把結果收下 → 有沒有收到 */
export async function takeBack() { const b = await takeReturn(); if (!b?.resume?.id || !connection(b.resume.id)) return false; if (b.error) throw b.error; await keepTokens(handle(connection(b.resume.id)), b.tokens); return true; }
export const isExpired = (e) => ['expired', 'auth'].includes(e?.code);

// ---------- 看清單用的 ----------
export const threads = () => store.all('mail').filter((t) => t.msgs?.length);
export const lastOf = (t) => t.msgs[t.msgs.length - 1], lastIn = (t) => t.msgs.findLast((m) => !m.mine) || lastOf(t);
/** 這一串是和誰：對方的人，自己不算 */
export function partner(t) { const m = lastIn(t); return m.mine ? m.to?.[0] || m.from : m.from; }
export const waitingOn = (t) => !!t.waiting && lastOf(t).mine && !t.archived;
export const snoozed = (t, now = Date.now()) => !!t.snooze && Date.parse(t.snooze) > now;
/** 還等我處理的：要回、要做、帳單，而且我還沒弄完 */
export const isMine = (t) => ['reply', 'todo', 'bill'].includes(t.cls) && !t.done && !t.archived && !snoozed(t) && !lastOf(t).mine;
const rank = (t) => (t.deadline ? `0${t.deadline.date}${t.deadline.time || '99'}` : '1') + String(9e15 - Date.parse(t.at));
export const mineFirst = (list) => list.filter(isMine).sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
// 信的時間有的是 UTC、有的帶時差，一律換成毫秒再比
const ms = (x) => Date.parse(x.at) || 0;
export const byTime = (list) => list.slice().sort((a, b) => ms(b) - ms(a));

// ---------- 收進來 ----------
/** Gmail 連線給的信 → 和 .eml 讀出來的一樣的形狀 */
export function fromGmail(m) {
  const L = m.labels || []; return { id: m.id, threadId: m.threadId, mid: m.mid || '', refs: String(m.refs || '').match(/<[^<>\s]+>/g) || [], subject: decodeWords(m.subject || ''), from: parseAddresses(m.from)[0] || null, to: parseAddresses(m.to), cc: parseAddresses(m.cc), replyTo: parseAddresses(m.replyTo)[0] || null, at: m.at, text: m.text || m.snippet || '', html: m.html || '', files: m.files || [], ics: m.ics || '', unsub: m.unsub || '', bulk: !!m.bulk, auto: !!m.auto, unread: !!m.unread, starred: L.includes('STARRED'), sent: L.includes('SENT'), away: L.length > 0 && !L.includes('INBOX') && !L.includes('SENT'), url: m.url || null };
}
async function toMsg(m, me) {
  const htmlId = m.html ? await blobs.put(new Blob([m.html], { type: 'text/html' }), { name: '信件內容.html' }) : null, files = [];
  for (const f of m.files || []) files.push({ id: f.id || shortId(8), name: f.name || '附件', mime: f.mime || '', size: f.size || 0, ...(f.cid && { cid: f.cid }), ...(f.inline && { inline: true }), ...(f.bytes && { blobId: await blobs.put(new Blob([f.bytes], { type: f.mime || 'application/octet-stream' }), { name: f.name || '附件' }) }) });
  return { id: m.id || m.mid || shortId(10), mid: m.mid || '', refs: (m.refs || []).slice(-20), from: m.from, to: (m.to || []).slice(0, 60), cc: (m.cc || []).slice(0, 60), ...(m.replyTo && { replyTo: m.replyTo }), at: m.at ? toISO(new Date(m.at)) : nowISO(), text: String(m.text || '').slice(0, TEXT_CAP), htmlId, files, ...(m.ics && { ics: m.ics.slice(0, 200000) }), mine: !!m.sent || me.has(m.from?.email || ''), unread: !!m.unread, ...(m.url && { url: m.url }) };
}
/** 最後一封決定這串要不要處理。自己改過分類的，等有新信才重新判斷 */
export function judge(t) {
  const m = lastOf(t), mail = { subject: t.title, text: m.text, from: m.from, at: m.at, bulk: t.bulk, auto: t.auto, mine: m.mine }, c = t.setBy === 'me' ? { cls: t.cls, why: '你改的' } : classify(mail), body = splitBody(m.text).main;
  return { at: m.at, unread: t.msgs.some((x) => x.unread), cls: c.cls, why: c.why, gist: (m.mine ? '你：' : '') + gistOf({ ...mail, cls: c.cls }), deadline: m.mine || c.cls === 'news' ? null : deadlineOf(`${t.title}\n${body}`, m.at), amount: c.cls === 'bill' ? amountOf(body) || amountOf(t.title) : null };
}
const keysOf = (m) => [m.id && 'i' + m.id, m.mid && 'm' + m.mid].filter(Boolean);
function index() { const seen = new Map(), byThread = new Map(); for (const t of threads()) { if (t.threadId) byThread.set(t.account + t.threadId, t.id); for (const m of t.msgs) for (const k of keysOf(m)) seen.set(k, t.id); } return { seen, byThread }; }
/** 一批信存進來：已經有的跳過，同一串的接在後面。→ { added, threads:[id], skipped } */
export async function ingest(mails, { account = null } = {}) {
  const { seen, byThread } = index(), me = myAddresses(), fresh = [], touched = new Set(); let skipped = 0;
  for (const m of mails) { const old = keysOf(m).map((k) => seen.get(k)).find(Boolean); if (old) { skipped++; const t = store.peek(old); if (account && m.threadId && t && !t.threadId) store.update(old, { threadId: m.threadId, account }, QUIET); continue; } for (const k of keysOf(m)) seen.set(k, 'new'); fresh.push(m); }
  const groups = account ? [...fresh.reduce((g, m) => (g.get(m.threadId) || g.set(m.threadId, []).get(m.threadId)).push(m) && g, new Map()).values()] : threadsOf(fresh);
  for (const g of groups) {
    const list = g.sort((a, b) => ms(a) - ms(b)), msgs = []; for (const m of list) msgs.push(await toMsg(m, me));
    const had = (account && byThread.get(account + g[0].threadId)) || g.flatMap((m) => m.refs || []).map((r) => index().seen.get('m' + r)).find((x) => x && x !== 'new'), t = had && store.peek(had), last = list[list.length - 1], news = msgs.some((m) => !m.mine);
    const flags = { bulk: list.some((m) => m.bulk), auto: list.every((m) => m.auto), unsub: unsubOf(last.unsub, last.bulk ? last.html : '') };
    if (t) { const all = [...t.msgs, ...msgs].sort((a, b) => ms(a) - ms(b)), next = { ...t, msgs: all, ...(news && { setBy: null }), bulk: t.bulk || flags.bulk }; store.update(t.id, { msgs: all, bulk: next.bulk, unsub: flags.unsub || t.unsub || null, ...(news && { setBy: null, done: false, archived: false, snooze: null, waiting: null, brief: null, away: false }), ...judge(next) }, QUIET); touched.add(t.id); } else {
      const base = { title: bareSubject(last.subject) || '（沒有主旨）', msgs, account, threadId: g[0].threadId || null, ...flags, starred: list.some((m) => m.starred), away: !!account && list.every((m) => m.away || m.sent) && !list.some((m) => m.sent) }; touched.add(store.create('mail', { ...base, ...judge(base), ...(base.away && { archived: true }) }, QUIET).id);
    }
  }
  return { added: fresh.length, skipped, threads: [...touched] };
}

// ---------- 和信箱對一次 ----------
export const syncing = signal({ on: false, got: 0, error: null });
const stateOf = (id) => settings.peek('mail.state', {})[id] || {}, setState = (id, p) => settings.set('mail.state', (o) => ({ ...o, [id]: { ...o?.[id], ...p } }));
export const lastSync = () => Math.max(0, ...mailboxes().map((c) => settings.get('mail.state', {})[c.id]?.at || 0));
const NOT = ' -in:drafts -in:chats';
async function pull(c, { check, onGot }) {
  const at = stateOf(c.id).at, began = Date.now(), query = at ? `after:${Math.floor(at / 1000) - 3600}${NOT}` : `newer_than:${settings.peek('mail.days', 14)}d${NOT}`; let page, got = 0;
  for (let i = 0; i < (at ? 10 : 4); i++) { const r = await runAction(c.id, 'search_mail', { query, limit: 50, page, full: true }); got += (await ingest(r.mails.map(fromGmail), { account: c.id })).added; onGot(got); page = r.next; if (!page) break; }
  setState(c.id, { at: began, ...(!at && page && { more: true }) }); if (check && at) await recheck(c); return got;
}
// 在別的地方讀過的，這裡也跟著變成已讀（一次最多對五十封未讀的）
async function recheck(c) {
  const r = await runAction(c.id, 'search_mail', { query: 'is:unread in:inbox newer_than:30d', limit: 50 }); if (r.next) return; const still = new Set(r.mails.map((m) => m.id)), from = Date.now() - 30 * DAY;
  for (const t of threads()) if (t.account === c.id && t.unread && ms(t) > from && !t.msgs.some((m) => still.has(m.id))) store.update(t.id, { msgs: t.msgs.map((m) => ({ ...m, unread: false })), unread: false }, QUIET);
}
let running = null;
/** 收新信。check：順便看看有沒有在別處讀過 */
export function sync(opt = {}) { running ||= pullAll(opt).finally(() => { running = null; }); return running; }
async function pullAll({ check = false, quiet = false } = {}) {
  const list = mailboxes().filter((c) => can(c, 'read')); if (!list.length) return 0; if (!navigator.onLine) { if (!quiet) syncing.value = { on: false, got: 0, error: { message: '現在沒有網路，先看已經收進來的信。', code: 'offline' } }; return 0; }
  let got = 0, error = null; syncing.value = { on: true, got, error };
  for (const c of list) { const had = got; try { got = had + await pull(c, { check, onGot: (n) => { syncing.value = { on: true, got: had + n, error }; } }); } catch (e) { console.warn('收信沒有成功', e.message); error = { message: e.message, steps: e.steps || [], code: e.code || '', conn: c.id }; } }
  syncing.value = { on: false, got, error }; return got;
}
/** 往回再收一批更早的 */
export async function pullOlder() {
  let got = 0; for (const c of mailboxes().filter((x) => can(x, 'read'))) { const old = Math.min(...threads().filter((t) => t.account === c.id).flatMap((t) => t.msgs.map(ms))); const r = await runAction(c.id, 'search_mail', { query: (Number.isFinite(old) ? `before:${Math.floor(old / 1000)}` : 'newer_than:60d') + NOT, limit: 50, full: true }); got += (await ingest(r.mails.map(fromGmail), { account: c.id })).added; if (!r.mails.length) setState(c.id, { more: false }); } return got;
}
export const hasOlder = () => mailboxes().some((c) => can(c, 'read') && settings.get('mail.state', {})[c.id]?.more !== false && settings.get('mail.state', {})[c.id]?.at);
/** 到信箱裡找：用的是 Gmail 自己的搜尋 */
export async function searchFar(q) { const ids = []; for (const c of mailboxes().filter((x) => can(x, 'read'))) { const r = await runAction(c.id, 'search_mail', { query: q, limit: 25, full: true }); await ingest(r.mails.map(fromGmail), { account: c.id }); const { seen } = index(); for (const m of r.mails) { const id = seen.get('i' + m.id); if (id) ids.push(id); } } return [...new Set(ids)]; }

// ---------- 整理 ----------
/** 信箱有給「更新」權限時一起改，沒有就只改這台裝置上的 → 'both'｜'here' */
async function alsoFar(list, todo, label) {
  let far = false; for (const c of mailboxes()) { const ids = list.filter((t) => t.account === c.id).flatMap((t) => t.msgs.map((m) => m.id)); if (!ids.length || !can(c, 'update')) continue; await runAction(c.id, 'tidy_mail', { ids, todo, ...(label && { label }) }); far = true; } return far ? 'both' : 'here';
}
const each = (list, patch, label, opt) => store.tx(label, () => { for (const t of list) store.update(t.id, typeof patch === 'function' ? patch(t) : patch); }, opt);
export async function setRead(list, on = true) { const l = list.filter((t) => t.unread === on); if (!l.length) return 'here'; each(l, (t) => ({ unread: !on, msgs: t.msgs.map((m, i) => ({ ...m, unread: !on && i === t.msgs.length - 1 })) }), on ? '標成已讀' : '標成未讀', { undo: false }); return alsoFar(l, on ? 'read' : 'unread').catch(() => 'here'); }
export async function setArchived(list, on = true) { each(list, { archived: on, away: on }, on ? '封存信件' : '放回收件匣'); return on ? alsoFar(list, 'archive') : alsoFar(list, 'label', 'INBOX'); }
export async function setStar(t, on) { store.update(t.id, { starred: on }, { label: on ? '加星號' : '拿掉星號' }); return on ? alsoFar([t], 'star') : 'here'; }
export const addLabel = (t, label) => alsoFar([t], 'label', label);
export const setDone = (list, on = true) => each([].concat(list), { done: on, snooze: null }, on ? '處理好了' : '放回要處理的');
export const setClass = (t, cls) => store.update(t.id, { cls, setBy: 'me', why: '你改的', done: false }, { label: '改分類' });
export const setSnooze = (t, at) => store.update(t.id, { snooze: at }, { label: at ? '晚點再看' : '不等了' });
export const setWaiting = (t, days) => store.update(t.id, { waiting: days ? { since: lastOf(t).at, until: new Date(Date.now() + days * DAY).toISOString(), days } : null }, { label: days ? '等對方回覆' : '不等了' });

// ---------- 附件 ----------
const sizeText = (n) => (!n ? '' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'); export { sizeText };
export const filesOf = (t) => t.msgs.flatMap((m) => m.files.filter((f) => !f.inline && !(f.cid && /^image\//.test(f.mime))).map((f) => ({ ...f, msg: m.id })));
/** 附件的內容。沒抓過的到信箱拿；編號過期就重讀那一串再試一次 */
export async function fileBlob(t, msgId, f) {
  if (f.blobId) { const b = await blobs.blob(f.blobId); if (b) return b; } if (!connection(t.account)) throw new Error('這個信箱沒有連著，附件要回原本的信箱拿。');
  const get = (id) => runAction(t.account, 'get_file', { messageId: msgId, id, name: f.name, mime: f.mime, keep: false }).then((r) => r.blob);
  try { return await get(f.id); } catch (e) { if (!['missing', 'bad', 'server'].includes(e.code)) throw e; const r = await runAction(t.account, 'read_thread', { id: t.threadId }), now = r.mails.find((m) => m.id === msgId)?.files.find((x) => x.name === f.name && x.size === f.size); if (!now) throw e; return get(now.id); }
}
const typeOf = (mime) => (/^image\//.test(mime) ? 'image' : /^video\//.test(mime) ? 'video' : /^audio\//.test(mime) ? 'audio' : 'file');
/** 附件收進檔案庫，並連回這封信 → 檔案的 id */
export async function keepFile(t, msgId, f) {
  if (f.mediaId && store.peek(f.mediaId) && !store.peek(f.mediaId).deletedAt) return f.mediaId; const blob = await fileBlob(t, msgId, f), blobId = f.blobId || await blobs.put(blob, { name: f.name });
  return store.tx(`收進檔案「${f.name}」`, () => { const o = store.create('media', { title: f.name, mediaType: typeOf(f.mime || blob.type), blobId, mime: f.mime || blob.type, size: blob.size, links: [{ to: t.id, rel: '來自信件' }] }); store.update(t.id, (d) => { const x = d.msgs.find((m) => m.id === msgId)?.files.find((y) => y.id === f.id); if (x) { x.blobId = blobId; x.mediaId = o.id; } }, { keepTime: true }); return o.id; });
}
/** 給模型或搜尋用的純文字 */
export const threadText = (t, max = 12000) => t.msgs.map((m) => `寄件人：${m.from?.name || ''} <${m.from?.email || ''}>${m.mine ? '（使用者自己）' : ''}\n時間：${m.at}\n${splitBody(m.text).main}`).reverse().join('\n\n---\n\n').slice(0, max);
/** 這台裝置上超過幾天的信（不含星號、有連到東西的），只刪這裡的副本 */
export const stale = (days) => { const from = Date.now() - days * DAY; return threads().filter((t) => t.account && ms(t) < from && !t.starred && !t.links?.length && !store.linksOf(t.id).length); };

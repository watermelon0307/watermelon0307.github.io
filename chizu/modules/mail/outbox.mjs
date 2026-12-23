// 寄信：草稿、寄出前的確認、排程。信只有在使用者看過全文、按下寄出之後才會離開這台裝置。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtRelDay, nowISO, timeOf } from '../../core/time.mjs';
import { Btn, Icon, Note, copyText, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { runAction } from '../../connect/index.mjs';
import { showAddress } from './parse.mjs';
import { addressOf, can, judge, mailbox, sizeText } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const QUIET = { undo: false, label: '草稿' }, GRACE = 15 * 6e4, SENT_KEY = 'chizu.mail.sent';
export const emptyDraft = (p = {}) => ({ to: [], cc: [], subject: '', body: '', files: [], account: mailbox()?.id || null, thread: null, threadId: null, mid: '', follow: 0, state: 'draft', sendAt: null, sealed: '', error: '', ...p });
export const drafts = () => store.all('maildraft').filter((d) => d.state !== 'sent').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
export const hasWords = (d) => !!(d.to.length || d.cc.length || d.subject.trim() || d.body.trim() || d.files.length);
const okMail = (s) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s || '');
export const problemOf = (d) => { const bad = [...d.to, ...d.cc].find((a) => !okMail(a.email)); return bad ? `「${bad.email || bad.name}」不是完整的 Email` : !d.to.length ? '先填收件人' : !d.body.trim() && !d.files.length ? '內文還是空的' : ''; };
// 確認的是「這一份內容」：之後改過一個字，就要重新確認
const seal = (d) => JSON.stringify([d.to.map((a) => a.email), d.cc.map((a) => a.email), d.subject, d.body, d.files.map((f) => f.blobId + f.name), d.account]);
/** 要接在哪一串、從哪個信箱寄 */
export const replyTo = (t, m, { all = false } = {}) => { const box = mailbox(t.account), mine = addressOf(box).toLowerCase(), to = m.mine ? m.to : [m.replyTo || m.from], cc = all ? [...m.to, ...m.cc].filter((a) => a.email && a.email !== mine && !to.some((x) => x?.email === a.email)) : []; return { to: to.filter(Boolean), cc, subject: /^\s*(re|回覆|回复)\s*[:：]/i.test(t.title) ? t.title : `Re: ${t.title}`, account: box?.id || null, thread: t.id, threadId: t.account === box?.id ? t.threadId : null, mid: m.mid || '' }; };

// ---------- 寄出前看一次 ----------
const Line = ({ name, children }) => html`<div><dt>${name}</dt><dd>${children}</dd></div>`;
function Look({ d, at, close }) {
  const box = mailbox(d.account), forgot = !d.files.length && /附件|附上|附檔|如附|attached|attachment/i.test(d.body);
  return html`<div class="ml-look"><dl><${Line} name="收件人">${d.to.map((a) => html`<span key=${a.email}>${showAddress(a)}</span>`)}</${Line}>${d.cc.length > 0 && html`<${Line} name="副本">${d.cc.map((a) => html`<span key=${a.email}>${showAddress(a)}</span>`)}</${Line}>`}<${Line} name="主旨">${d.subject.trim() || html`<em>沒有寫主旨</em>`}</${Line}>${d.files.length > 0 && html`<${Line} name="附件">${d.files.map((f) => html`<span key=${f.blobId}><${Icon} n="paperclip" />${f.name}<small>${sizeText(f.size)}</small></span>`)}</${Line}>`}<${Line} name="從">${addressOf(box)}</${Line}></dl>
    <div class="ml-look-b" tabindex="0" aria-label="內文">${d.body}</div>${forgot && html`<${Note} tone="warn">內文提到附件，但沒有放檔案。</${Note}>`}${at && html`<${Note} icon="clock">${fmtRelDay(at)} ${timeOf(at)} 寄。到時候芝芝要開著；沒開著的話，下次打開會先問你。</${Note}>`}
    <footer><${Btn} size="l" onClick=${() => close(false)}>再改一下</${Btn}><${Btn} kind="primary" size="l" icon=${at ? 'clock' : 'paper-plane-tilt'} onClick=${() => close(true)}>${at ? '排好' : '寄出'}</${Btn}></footer></div>`;
}
/** 每一封都要經過這裡：看得到收件人、主旨、全文、附件 → 使用者有沒有按下寄出 */
export const askSend = (d, { at } = {}) => sheet(({ close }) => html`<${Look} d=${d} at=${at} close=${close} />`, { title: at ? '到時候寄這封' : '寄出這封信？', size: 'm', center: true }).done.then((v) => v === true);

// ---------- 真的寄出去 ----------
const payload = (d) => ({ to: d.to.map(showAddress), ...(d.cc.length && { cc: d.cc.map(showAddress) }), subject: d.subject.trim() || '（沒有主旨）', body: d.body, files: d.files.map((f) => ({ blobId: f.blobId, name: f.name })), ...(d.threadId && { threadId: d.threadId }), ...(d.mid && { replyTo: d.mid }) });
/** 寄出的信也放進對話串，才看得到自己回了什麼、等了多久 */
function record(d, box, id) {
  const at = nowISO(), me = addressOf(box), m = { id: id || d.id, mid: '', refs: d.mid ? [d.mid] : [], from: { name: '', email: me.toLowerCase() }, to: d.to, cc: d.cc, at, text: d.body, htmlId: null, files: d.files.map((f) => ({ id: f.blobId, ...f })), mine: true, unread: false }, wait = d.follow ? { since: at, until: new Date(Date.now() + d.follow * 864e5).toISOString(), days: d.follow } : null, t = d.thread && store.peek(d.thread);
  if (t && !t.deletedAt) { const next = { ...t, msgs: [...t.msgs, m], setBy: null }; store.update(t.id, { msgs: next.msgs, setBy: null, waiting: wait, done: true, ...judge(next) }, { undo: false, label: '寄出' }); return t.id; }
  const base = { title: d.subject.trim() || '（沒有主旨）', msgs: [m], account: box.id, threadId: null, bulk: false, auto: false }; return store.create('mail', { ...base, waiting: wait, done: true, ...judge(base) }, { undo: false, label: '寄出' }).id;
}
/** 寄一份已經確認過的草稿。失敗會留在草稿裡並寫下原因，不會自己重寄 */
export async function send(id) {
  const d = store.peek(id), box = d && mailbox(d.account); if (!d) throw new Error('找不到這封草稿。'); if (d.state === 'sending' || d.state === 'sent') throw new Error('這封已經在寄了。'); if (!box) throw new Error('還沒有連接可以寄信的信箱。'); if (!can(box, 'external')) throw Object.assign(new Error(`「${box.name}」還沒允許芝芝寄信。`), { code: 'denied', conn: box.id }); if (d.sealed !== seal(d)) throw new Error('內容和你確認的不一樣，請再看一次。');
  store.update(id, { state: 'sending', error: '' }, QUIET);
  try { const r = await runAction(box.id, 'send_mail', payload(d)), thread = record(d, box, r.id); store.update(id, { state: 'sent', sentAt: nowISO(), sentId: r.id, thread }, QUIET); return { id: r.id, thread }; } catch (e) {
    // 送到一半斷線時不知道對方收到了沒，重寄可能會寄兩封
    const unsure = ['timeout', 'offline', 'unreachable'].includes(e.code), error = unsure && navigator.onLine ? '連線斷了，不確定有沒有寄出去。先到寄件備份看一下，再決定要不要重寄。' : e.message; store.update(id, { state: 'failed', error, sealed: '' }, QUIET); throw Object.assign(new Error(error), { code: e.code, steps: e.steps, conn: box.id });
  }
}
/** 問過才寄：畫面和工具都走這裡 → 寄出回 { thread }，沒按就回 null */
export async function sendWithAsk(id) { const d = store.peek(id); if (!await askSend(d)) return null; store.update(id, { sealed: seal(store.peek(id)) }, QUIET); return send(id); }
export const approve = (id) => store.update(id, { sealed: seal(store.peek(id)) }, QUIET);
export async function queue(id, at) { if (!await askSend(store.peek(id), { at })) return false; store.update(id, { state: 'queued', sendAt: at, sealed: seal(store.peek(id)), error: '' }, QUIET); return true; }
export const unqueue = (id) => store.update(id, { state: 'draft', sendAt: null, sealed: '' }, QUIET);

// 開了兩個分頁也只寄一次：先搶到鎖，再記下這封寄過了，然後才寄
function claim(id) { try { const l = JSON.parse(localStorage.getItem(SENT_KEY) || '[]'); if (l.includes(id)) return false; localStorage.setItem(SENT_KEY, JSON.stringify([...l.slice(-60), id])); return true; } catch { return true; } }
const exclusive = (fn) => (navigator.locks?.request ? navigator.locks.request('chizu-mail', { ifAvailable: true }, (l) => (l ? fn() : null)) : fn());
/** 每半分鐘看一次有沒有到時間的信。晚太多就不自己寄，改成問使用者 */
export function tick(now = Date.now()) {
  const due = store.all('maildraft').filter((d) => d.state === 'queued' && Date.parse(d.sendAt) <= now); if (!due.length) return Promise.resolve(0);
  return Promise.resolve(exclusive(async () => {
    let n = 0; for (const { id } of due) { const d = store.peek(id); if (d.state !== 'queued') continue; if (now - Date.parse(d.sendAt) > GRACE || !navigator.onLine) { if (now - Date.parse(d.sendAt) > GRACE) store.update(id, { state: 'late' }, QUIET); continue; } if (!claim(id + d.sendAt)) continue;
      try { await send(id); n++; toast(`寄出了：${d.subject || d.to[0]?.email}`, { icon: 'paper-plane-tilt' }); } catch (e) { if (store.peek(id)?.state === 'queued') store.update(id, { state: 'late' }, QUIET); toast(`「${d.subject}」沒有寄出：${e.message}`, { tone: 'bad', ms: 8000 }); } } return n;
  }));
}

// ---------- 不用寄信權限的出口 ----------
export async function toGmailDraft(id) { const d = store.peek(id), box = mailbox(d.account); await runAction(box.id, 'create_draft', payload(d)); store.update(id, { state: 'sent', sentAt: nowISO(), via: 'draft' }, QUIET); }
/** 沒接信箱：交給裝置上的郵件 App。內文太長網址放不下，就改成先複製 */
export async function handOver(d) {
  const head = `mailto:${d.to.map((a) => encodeURIComponent(a.email).replace(/%40/g, '@')).join(',')}`, q = (body) => '?' + Object.entries({ cc: d.cc.map((a) => a.email).join(','), subject: d.subject, body }).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'), full = head + q(d.body);
  if (full.length > 1900) { await copyText(d.body); toast('內文比較長，已經複製好了，到郵件 App 貼上就行', { ms: 7000 }); open(head + q(''), '_self'); } else open(full, '_self');
  if (d.files.length) toast('附件要在郵件 App 裡再放一次', { ms: 6000 });
}
export const signOf = () => settings.peek('mail.sign', '');

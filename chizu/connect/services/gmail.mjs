// Gmail：找信、讀信、存草稿、寄信。
import { defineService } from '../registry.mjs';
import { google, googleAuth, googleErrors, googleRevoke, GOOGLE_WHY, GOOGLE_HOSTS } from '../google.mjs';
import { b64, b64url, unb64, utf8, toU8 } from '../http.mjs';
import { plain } from '../feed.mjs';
import { fileIn, fileOut } from '../filein.mjs';
import { fail } from '../errors.mjs';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me', has = (c, l) => c.allow?.includes(l);
const wrap = (s) => s.replace(/.{76}/g, '$&\r\n');
// 信件標頭只能是英數：中文主旨要切成一小段一小段編碼，而且不能把一個字切成兩半
export function encodeHeader(text) {
  const s = String(text || '').replace(/[\r\n]+/g, ' ').trim(); if (/^[\x20-\x7e]*$/.test(s)) return s;
  const out = []; let part = '';
  for (const ch of s) { if (utf8(part + ch).length > 42) { out.push(part); part = ''; } part += ch; }
  return [...out, part].map((p) => `=?UTF-8?B?${b64(utf8(p))}?=`).join('\r\n ');
}
// 「小明 <a@b.c>」只編碼名字；多個收件人用逗號或換行分開
export function encodeAddresses(value) {
  const list = (Array.isArray(value) ? value : String(value || '').split(/[,，;；\n]/)).map((x) => String(x).trim()).filter(Boolean);
  return list.map((x) => { const m = /^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>$/.exec(x), mail = m ? m[2] : x; if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(mail)) throw fail('bad', `「${x.slice(0, 40)}」不是電子郵件地址`, { steps: ['收件人用逗號分開，例如 a@example.com, b@example.com'] }); return m?.[1].trim() ? `${encodeHeader(m[1].trim().replace(/^"|"$/g, ''))} <${mail}>` : mail; }).join(', ');
}
export async function mimeOf({ to, cc, subject, body, files = [], replyTo }) {
  const heads = [`To: ${encodeAddresses(to)}`, ...(cc ? [`Cc: ${encodeAddresses(cc)}`] : []), `Subject: ${encodeHeader(subject)}`, ...(replyTo ? [`In-Reply-To: ${replyTo}`, `References: ${replyTo}`] : []), 'MIME-Version: 1.0'];
  const text = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(utf8(String(body ?? ''))))];
  if (!files.length) return [...heads, ...text].join('\r\n');
  const edge = 'chizu_' + crypto.randomUUID().replace(/-/g, ''), parts = [text.join('\r\n')];
  for (const f of files) parts.push([`Content-Type: ${f.blob.type || 'application/octet-stream'}`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, '', wrap(b64(await toU8(f.blob)))].join('\r\n'));
  return [...heads, `Content-Type: multipart/mixed; boundary="${edge}"`, '', ...parts.map((p) => `--${edge}\r\n${p}`), `--${edge}--`].join('\r\n');
}
const rawOf = async (p) => ({ raw: b64url(utf8(await mimeOf({ ...p, files: await Promise.all((p.files || (p.file ? [p.file] : [])).map((f) => fileIn(f, '附件'))) }))) });
// 給了 threadId 就接在同一串後面
const sending = async (p) => ({ ...await rawOf(p), ...(p.threadId ? { threadId: p.threadId } : {}) });

// 優先用純文字版本，沒有才從 HTML 取文字
function textOf(part) {
  const all = []; const go = (x) => { if (!x) return; all.push(x); (x.parts || []).forEach(go); }; go(part);
  const pick = (type) => all.find((x) => x.mimeType === type && x.body?.data), read = (x) => new TextDecoder().decode(unb64(x.body.data));
  const t = pick('text/plain'); if (t) return read(t).trim(); const h = pick('text/html'); return h ? plain(read(h)) : '';
}
const head = (m, name) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value || '';
const mailOf = (m) => ({ id: m.id, threadId: m.threadId, subject: head(m, 'subject') || '（沒有主旨）', from: head(m, 'from'), to: head(m, 'to'), at: m.internalDate ? new Date(+m.internalDate).toISOString() : null, snippet: plain(m.snippet), text: textOf(m.payload), unread: (m.labelIds || []).includes('UNREAD'), url: `https://mail.google.com/mail/u/0/#all/${m.threadId}` });
// 信件中心要的完整內容：HTML 版、副本、附件清單、退訂連結、是不是大量寄送
const decode = (part) => { const bytes = unb64(part.body.data), set = /charset="?([\w-]+)/i.exec(part.headers?.find((h) => h.name.toLowerCase() === 'content-type')?.value || '')?.[1]; try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { try { return new TextDecoder(set || 'big5').decode(bytes); } catch { return new TextDecoder().decode(bytes); } } };
export function fullOf(m) {
  const parts = [], go = (x) => { if (!x) return; parts.push(x); (x.parts || []).forEach(go); }; go(m.payload);
  const of = (x, name) => x.headers?.find((h) => h.name.toLowerCase() === name)?.value || '', html = parts.find((x) => x.mimeType === 'text/html' && !x.filename && x.body?.data);
  const files = parts.filter((x) => x.body?.attachmentId && (x.filename || /^(image|application|audio|video|text\/calendar)/.test(x.mimeType))).map((x) => ({ id: x.body.attachmentId, name: x.filename || (x.mimeType === 'text/calendar' ? '邀請.ics' : '附件'), mime: x.mimeType, size: x.body.size || 0, cid: of(x, 'content-id').replace(/[<>]/g, '') || undefined }));
  const invite = parts.find((x) => x.mimeType === 'text/calendar' && x.body?.data);
  return { ...mailOf(m), cc: head(m, 'cc'), replyTo: head(m, 'reply-to'), mid: head(m, 'message-id'), refs: head(m, 'references'), html: html ? decode(html) : '', files, ics: invite ? decode(invite) : '', labels: m.labelIds || [], unsub: head(m, 'list-unsubscribe'), bulk: !!(head(m, 'list-id') || head(m, 'list-unsubscribe') || /bulk|list|junk/i.test(head(m, 'precedence'))), auto: /^auto-/i.test(head(m, 'auto-submitted')) };
}
async function readThread(conn, p, o) { const { data } = await google(conn, `${API}/threads/${encodeURIComponent(p.id)}`, { signal: o.signal, query: { format: 'full' } }), mails = (data.messages || []).map(fullOf); return { mails, count: mails.length, text: mails.map((m) => `${m.from.replace(/\s*<.*>/, '')}：\n${m.text}`).join('\n\n') }; }
async function getFile(conn, p, o) { const { data } = await google(conn, `${API}/messages/${encodeURIComponent(p.messageId)}/attachments/${encodeURIComponent(p.id)}`, { signal: o.signal, timeout: 60 }), blob = new Blob([unb64(data.data)], { type: p.mime || 'application/octet-stream' }); return p.keep === false ? { blob } : { file: await fileOut(blob, p.name || '附件') }; }
async function search(conn, p, o) {
  const { data } = await google(conn, `${API}/messages`, { signal: o.signal, query: { q: p.query, maxResults: Math.min(p.limit || 10, 50), pageToken: p.page || undefined } }), mails = [], read = p.full ? fullOf : mailOf;
  const ids = (data.messages || []).map((m) => m.id);
  for (let i = 0; i < ids.length; i += 5) mails.push(...await Promise.all(ids.slice(i, i + 5).map((id) => google(conn, `${API}/messages/${id}`, { signal: o.signal, query: { format: 'full' } }).then((r) => read(r.data)))));
  return { mails, next: data.nextPageToken || null, count: mails.length, text: mails.map((m) => `- ${m.subject}（${m.from.replace(/\s*<.*>/, '')}）：${m.snippet.slice(0, 100)}`).join('\n') };
}
const NEW_MAIL = [{ id: 'to', label: '收件人', type: 'text', required: true, vars: true, placeholder: 'a@example.com' }, { id: 'subject', label: '主旨', type: 'text', required: true, vars: true }, { id: 'body', label: '內容', type: 'longtext', required: true, vars: true }, { id: 'cc', label: '副本', type: 'text', vars: true, advanced: true }, { id: 'file', label: '附件', type: 'file', vars: true, advanced: true }];
// 回覆要接在同一串對話裡：帶上原信的編號，主旨前面加 Re:
async function replyDraft(conn, p, o) {
  if (!has(conn, 'read')) throw fail('denied', '要回覆一封信，得先看得到它', { steps: [`到應用連接的「${conn.name}」打開「讀取」`] });
  const { data: m } = await google(conn, `${API}/messages/${encodeURIComponent(p.id)}`, { signal: o.signal, query: { format: 'metadata' } }), from = head(m, 'reply-to') || head(m, 'from'), subject = head(m, 'subject');
  const { raw } = await rawOf({ to: /<([^<>]+)>/.exec(from)?.[1] || from, subject: /^(re|回覆|回复)[:：]/i.test(subject) ? subject : `Re: ${subject}`, body: p.body, file: p.file, replyTo: head(m, 'message-id') });
  return { draftId: (await google(conn, `${API}/drafts`, { method: 'POST', signal: o.signal, timeout: 60, json: { message: { raw, threadId: m.threadId } } })).data.id };
}
// 標籤用名稱找編號，沒有就建立
async function labelId(conn, name, signal) {
  const { data } = await google(conn, `${API}/labels`, { signal }), old = data.labels?.find((l) => l.name.toLowerCase() === name.toLowerCase());
  return old?.id || (await google(conn, `${API}/labels`, { method: 'POST', signal, json: { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' } })).data.id;
}
const TIDY = { read: { removeLabelIds: ['UNREAD'] }, unread: { addLabelIds: ['UNREAD'] }, archive: { removeLabelIds: ['INBOX'] }, star: { addLabelIds: ['STARRED'] } }, TIDY_NAMES = [{ v: 'read', label: '標成已讀' }, { v: 'archive', label: '封存' }, { v: 'star', label: '加星號' }, { v: 'label', label: '加標籤' }, { v: 'unread', label: '標成未讀' }];
// 上一步給的可能是整份信件清單、編號清單，或手打的幾個編號
function idsIn(v) { let l = v; if (typeof v === 'string' && /^\s*\[/.test(v)) { try { l = JSON.parse(v); } catch { /* 不是清單，照文字切 */ } } return [...new Set((Array.isArray(l) ? l.map((x) => x?.id ?? x) : String(l ?? '').split(/[\s,，、]+/)).map((x) => String(x).trim()).filter(Boolean))]; }
async function tidyMail(conn, p, o) {
  const ids = idsIn(p.ids); if (!ids.length) return { count: 0 };
  if (p.todo === 'label' && !String(p.label || '').trim()) throw fail('bad', '還沒填標籤名稱', { steps: ['補上再執行一次'] });
  const change = p.todo === 'label' ? { addLabelIds: [await labelId(conn, p.label.trim(), o.signal)] } : TIDY[p.todo || 'read'];
  for (let i = 0; i < ids.length; i += 1000) await google(conn, `${API}/messages/batchModify`, { method: 'POST', as: 'none', signal: o.signal, json: { ids: ids.slice(i, i + 1000), ...change } });
  return { count: ids.length };
}
const show = (p) => `收件人：${p.to}\n主旨：${p.subject}\n\n${String(p.body || '').slice(0, 400)}`;

export default defineService({
  id: 'gmail', name: 'Gmail', logo: 'gmail', group: 'plan', desc: '整理新信、寫回覆草稿、寄信', keywords: 'google mail 信件 郵件 email', can: ['mail'],
  hosts: GOOGLE_HOSTS, how: 'direct', cors: 'ok', prep: '要先申請一組自己的 Client ID', why: GOOGLE_WHY,
  auth: googleAuth({ api: 'gmail.googleapis.com', apiName: 'Gmail API', scopes: (c) => (has(c, 'update') ? ['gmail.modify'] : [...(has(c, 'read') || !c.allow ? ['gmail.readonly'] : []), ...(has(c, 'create') ? ['gmail.compose'] : has(c, 'external') ? ['gmail.send'] : [])]) }),
  errors: googleErrors, revoke: googleRevoke,
  // 只開寄信的人沒有讀取權限，就不能用個人資料那個介面測
  test: async (conn) => { if (!['read', 'create', 'update'].some((l) => has(conn, l))) return { who: conn.config.account || '', note: '只能寄信' }; const { data } = await google(conn, `${API}/profile`, { timeout: 20 }); conn.set({ account: data.emailAddress }); return { who: data.emailAddress, note: '' }; },
  actions: [
    { id: 'search_mail', name: '找信', desc: '用 Gmail 的搜尋語法找信，連內文一起讀', icon: 'mail-search', level: 'read', fields: [{ id: 'query', label: '條件', type: 'text', vars: true, default: 'is:unread newer_than:1d', hint: '和 Gmail 搜尋框一樣，例如 from:學校 newer_than:7d' }, { id: 'limit', label: '最多幾封', type: 'number', default: 10 }], outputs: [{ id: 'mails', name: '信件', type: 'list', sample: [{ id: 'm1', subject: '選課通知', from: '教務處', at: '2026-05-01T08:00:00.000Z', text: '請在期限前完成…' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 選課通知（教務處）：請在期限前完成…' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: search },
    { id: 'read_thread', name: '讀整串信', desc: '把一來一往的整串信讀進來', icon: 'messages-square', level: 'read', fields: [{ id: 'id', label: '哪一串', type: 'text', required: true, vars: true, placeholder: '「找信」拿到的 threadId' }], outputs: [{ id: 'mails', name: '信件', type: 'list', sample: [{ id: 'm1', subject: '選課通知', from: '教務處', at: '2026-05-01T08:00:00.000Z', text: '請在期限前完成…' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '教務處：\n請在期限前完成…' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: readThread },
    { id: 'get_file', name: '下載附件', desc: '把一封信的附件收進芝芝', icon: 'paperclip', level: 'read', fields: [{ id: 'messageId', label: '哪一封信', type: 'text', required: true, vars: true, placeholder: '信件編號' }, { id: 'id', label: '哪個附件', type: 'text', required: true, vars: true, placeholder: '「讀整串信」裡 files 的 id' }, { id: 'name', label: '檔名', type: 'text', vars: true }], outputs: [{ id: 'file', name: '檔案', type: 'file', sample: { name: '課表.pdf', size: 20480 } }], run: getFile },
    { id: 'create_draft', name: '存成草稿', desc: '放進 Gmail 草稿匣，你看過再自己寄', icon: 'mail-plus', level: 'create', once: true, fields: NEW_MAIL, outputs: [{ id: 'draftId', name: '草稿編號', type: 'text', sample: 'r123' }], preview: (p) => `會存一封草稿，不會寄出\n${show(p)}`,
      run: async (conn, p, o) => ({ draftId: (await google(conn, `${API}/drafts`, { method: 'POST', signal: o.signal, timeout: 60, json: { message: await sending(p) } })).data.id }) },
    { id: 'reply_draft', name: '寫回覆草稿', desc: '接在原本那封信後面存成草稿，你看過再寄', icon: 'reply', level: 'create', once: true, fields: [{ id: 'id', label: '回覆哪一封', type: 'text', required: true, vars: true, placeholder: '「找信」拿到的信件編號' }, ...NEW_MAIL.filter((f) => ['body', 'file'].includes(f.id))], outputs: [{ id: 'draftId', name: '草稿編號', type: 'text', sample: 'r123' }], preview: (p) => `會存一封回覆草稿，不會寄出\n\n${String(p.body || '').slice(0, 400)}`, run: replyDraft },
    { id: 'tidy_mail', name: '整理信件', desc: '標成已讀、封存、加星號或加標籤', icon: 'tags', level: 'update', fields: [{ id: 'ids', label: '哪些信', type: 'text', required: true, vars: true, placeholder: '「找信」拿到的信件，或信件編號' }, { id: 'todo', label: '做什麼', type: 'select', default: 'read', options: TIDY_NAMES }, { id: 'label', label: '標籤名稱', type: 'text', vars: true, when: (p) => p.todo === 'label', placeholder: '學校', hint: '沒有這個標籤時會建立' }], outputs: [{ id: 'count', name: '整理了幾封', type: 'number', sample: 3 }], preview: (p) => `會把 ${idsIn(p.ids).length} 封信${TIDY_NAMES.find((t) => t.v === (p.todo || 'read')).label}${p.todo === 'label' ? `「${p.label || ''}」` : ''}`, run: tidyMail },
    { id: 'send_mail', name: '寄信', desc: '用你的 Gmail 寄出', icon: 'send', level: 'external', fields: NEW_MAIL, outputs: [{ id: 'sent', name: '已寄出', type: 'toggle', sample: true }, { id: 'id', name: '信件編號', type: 'text', sample: 'm1' }], preview: (p) => `會寄出這封信\n${show(p)}`,
      run: async (conn, p, o) => ({ sent: true, id: (await google(conn, `${API}/messages/send`, { method: 'POST', signal: o.signal, timeout: 60, json: await sending(p) })).data.id }) }
  ]
});

// 讀 .eml 和 .mbox：標頭、編碼、內文、附件。純計算，不碰網路和儲存。
const bin = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return s; };
const toBytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const NAMES = { 'gb2312': 'gbk', 'x-gbk': 'gbk', 'big5-hkscs': 'big5', 'cp950': 'big5', 'ms950': 'big5', 'us-ascii': 'utf-8', 'ansi_x3.4-1968': 'utf-8', 'utf8': 'utf-8', 'x-unknown': 'utf-8' };
function decode(bytes, charset) {
  const name = NAMES[String(charset || '').toLowerCase()] || charset || 'utf-8';
  // 很多信寫錯自己的編碼：先當 UTF-8 讀，讀不通才照它說的
  try { if (!/^iso-2022/i.test(name)) return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* 不是 UTF-8 */ }
  try { return new TextDecoder(name === 'utf-8' ? 'big5' : name).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
const unb64 = (s) => { const clean = s.replace(/[^A-Za-z0-9+/]/g, ''); try { return toBytes(atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0)))); } catch { return new Uint8Array(); } };
const unqp = (s) => toBytes(s.replace(/[ \t]+(?=\r?\n|$)/g, '').replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));

/** 標頭裡的 =?UTF-8?B?…?=；相鄰的兩段要先接起來再解，中文字才不會斷在中間 */
export function decodeWords(text) {
  const joined = String(text || '').replace(/(=\?[^?\s]+\?[bq]\?[^?\s]*\?=)\s+(?==\?)/gi, '$1'), out = []; let last = 0, run = null;
  const flush = () => { if (run) { const all = new Uint8Array(run.parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of run.parts) { all.set(p, at); at += p.length; } out.push(decode(all, run.set)); run = null; } };
  for (const m of joined.matchAll(/=\?([^?\s*]+)(?:\*[^?\s]*)?\?([bq])\?([^?\s]*)\?=/gi)) {
    if (m.index > last) { flush(); out.push(raw8(joined.slice(last, m.index))); }
    const bytes = m[2].toLowerCase() === 'b' ? unb64(m[3]) : unqp(m[3].replace(/_/g, ' ')), set = m[1].toLowerCase(); if (run && run.set !== set) flush(); (run ||= { set, parts: [] }).parts.push(bytes); last = m.index + m[0].length;
  }
  flush(); if (last < joined.length) out.push(raw8(joined.slice(last))); return out.join('');
}
// 有些寄件程式直接把 8 位元的字放進標頭
const raw8 = (s) => (/[\x80-\xff]/.test(s) && !/[^\x00-\xff]/.test(s) ? decode(toBytes(s)) : s);

/** 「小安 <a@b.c>, "王, 小明" <x@y.z>」→ [{ name, email }] */
export function parseAddresses(value) {
  const parts = []; let part = '', quote = false, angle = false;
  for (const ch of String(value || '')) { if (ch === '"') quote = !quote; else if (ch === '<') angle = true; else if (ch === '>') angle = false; if (ch === ',' && !quote && !angle) { parts.push(part); part = ''; } else part += ch; }
  return [...parts, part].map((p) => { const m = /^\s*(.*?)\s*<([^<>]*)>/.exec(p), email = (m ? m[2] : /[^\s"<>()]+@[^\s"<>()]+/.exec(p)?.[0] || '').trim(), name = decodeWords((m ? m[1] : p.replace(email, '')).replace(/^\s*"|"\s*$/g, '').replace(/\\(.)/g, '$1').trim()).replace(/^['"(]+|['")]+$/g, '').trim(); return { name: name === email ? '' : name, email: email.toLowerCase() }; }).filter((a) => a.email || a.name);
}
export const showAddress = (a) => (a?.name && a.email ? `${a.name} <${a.email}>` : a?.email || a?.name || '');

function splitHead(raw) { const m = /\r?\n\r?\n/.exec(raw), cut = m ? m.index : raw.length; return { head: raw.slice(0, cut), body: m ? raw.slice(cut + m[0].length) : '' }; }
function headersOf(text) { const map = new Map(); for (const line of text.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = line.indexOf(':'); if (i < 1) continue; const k = line.slice(0, i).trim().toLowerCase(); if (!map.has(k)) map.set(k, line.slice(i + 1).trim()); } return map; }
// Content-Type: text/plain; charset="utf-8"; name*0*=UTF-8''%E8…（檔名可能切成好幾段）
function withParams(value) {
  const [main, ...rest] = String(value || '').split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/), p = {}, long = {};
  for (const x of rest) { const i = x.indexOf('='); if (i < 0) continue; const k = x.slice(0, i).trim().toLowerCase(), v = x.slice(i + 1).trim().replace(/^"|"$/g, ''), m = /^([^*]+)\*(?:(\d+)(\*)?)?$/.exec(k); if (m) (long[m[1]] ||= []).push({ n: +(m[2] || 0), coded: !m[2] || !!m[3], v }); else p[k] = v; }
  for (const [k, list] of Object.entries(long)) { let set = 'utf-8'; const bytes = list.sort((a, b) => a.n - b.n).map((s, i) => { let v = s.v; if (s.coded && !i) { const m = /^([^']*)'[^']*'/.exec(v); if (m) { set = m[1] || set; v = v.slice(m[0].length); } } return s.coded ? v.replace(/%([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : v; }).join(''); p[k] = decode(toBytes(bytes), set); }
  return { type: main.trim().toLowerCase(), p };
}
const bodyOf = (body, how) => (/base64/i.test(how) ? unb64(body) : /quoted-printable/i.test(how) ? unqp(body) : toBytes(body));

function walk(raw, out, depth = 0) {
  const { head, body } = splitHead(raw), h = headersOf(head), { type, p } = withParams(h.get('content-type') || 'text/plain'), how = h.get('content-transfer-encoding') || '';
  if (type.startsWith('multipart/') && p.boundary && depth < 12) {
    const parts = ('\n' + body).split('\n--' + p.boundary); for (const part of parts.slice(1)) { if (part.startsWith('--')) break; walk(part.replace(/^[ \t]*\r?\n/, '').replace(/\r$/, ''), out, depth + 1); } return h;
  }
  const place = withParams(h.get('content-disposition') || ''), name = decodeWords(place.p.filename || p.name || ''), cid = (h.get('content-id') || '').replace(/[<>\s]/g, ''), bytes = bodyOf(body, how);
  if (type === 'text/calendar') out.ics ||= decode(bytes, p.charset);
  if (type === 'message/rfc822' && !name) { out.files.push({ name: '轉寄的信.eml', mime: type, size: bytes.length, bytes }); return h; }
  if (name || place.type === 'attachment' || cid && !type.startsWith('text/') || !/^text\/(plain|html|calendar)$/.test(type)) { out.files.push({ name: name || (cid ? '信裡的圖片' : '附件'), mime: type || 'application/octet-stream', size: bytes.length, cid: cid || undefined, inline: !!cid && place.type !== 'attachment' || undefined, bytes }); return h; }
  if (type === 'text/html') out.html ||= decode(bytes, p.charset); else if (type === 'text/plain') out.text += (out.text ? '\n' : '') + decode(bytes, p.charset);
  return h;
}
const dateOf = (v) => { const t = Date.parse(String(v || '').replace(/\s*\([^)]*\)\s*$/, '')); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
/** 一封 .eml（bytes 或文字）→ { mid, refs, subject, from, to, cc, replyTo, at, text, html, files:[{name,mime,size,cid,bytes}], ics, unsub, bulk, auto } */
export function parseEml(input) {
  const raw = typeof input === 'string' ? bin(new TextEncoder().encode(input)) : bin(input), out = { text: '', html: '', files: [], ics: '' }, h = walk(raw.replace(/^(?:From [^\n]*\n)/, ''), out), get = (k) => h.get(k) || '', first = (k) => parseAddresses(raw8(get(k)))[0] || null;
  if (!h.has('from') && !h.has('subject') && !h.has('date')) return null;
  return { mid: get('message-id'), refs: [...new Set((get('references') + ' ' + get('in-reply-to')).match(/<[^<>\s]+>/g) || [])], subject: decodeWords(get('subject')).trim() || '（沒有主旨）', from: first('from'), to: parseAddresses(raw8(get('to'))), cc: parseAddresses(raw8(get('cc'))), replyTo: first('reply-to'), at: dateOf(get('date')), text: out.text.replace(/\r\n/g, '\n').trim(), html: out.html, files: out.files, ics: out.ics, unsub: get('list-unsubscribe'), bulk: h.has('list-id') || h.has('list-unsubscribe') || /bulk|list|junk/i.test(get('precedence')), auto: /^auto-/i.test(get('auto-submitted')) };
}
/** .mbox 切成一封一封。逐段讀，幾百 MB 的檔也不會一次塞進記憶體。onMail(bytes, index) 回 false 就停 */
export async function eachInMbox(blob, onMail, { signal, step = 4 << 20 } = {}) {
  let hold = new Uint8Array(), n = 0; const FROM = [70, 114, 111, 109, 32];
  const starts = (b) => { const at = []; for (let i = 0; i < b.length - 5; i++) if ((i === 0 || b[i - 1] === 10) && FROM.every((c, k) => b[i + k] === c)) at.push(i); return at; };
  for (let pos = 0; pos < blob.size; pos += step) {
    if (signal?.aborted) return n; const next = new Uint8Array(await blob.slice(pos, pos + step).arrayBuffer()), all = new Uint8Array(hold.length + next.length); all.set(hold); all.set(next, hold.length);
    const at = starts(all), last = pos + step >= blob.size; for (let i = 0; i < at.length - (last ? 0 : 1); i++) { const to = at[i + 1] ?? all.length; if (await onMail(all.subarray(at[i], to), n++) === false) return n; }
    hold = last || !at.length ? all : all.slice(at[at.length - 1]);
  }
  return n;
}
/** 同一串：先看 References，沒有才看「去掉 Re: 的主旨＋參與的人」 */
export const bareSubject = (s) => String(s || '').replace(/^(?:\s*(?:re|fwd?|fw|回覆|回复|轉寄|转发|答复)\s*(?:\[\d+\])?[:：]\s*)+/i, '').trim();
export function threadsOf(mails) {
  const root = new Map(), byKey = new Map(), find = (x) => { while (root.get(x) !== x) x = root.get(x); return x; }, join = (a, b) => { if (!root.has(a)) root.set(a, a); if (!root.has(b)) root.set(b, b); root.set(find(b), find(a)); };
  mails.forEach((m, i) => { const me = m.mid || `no-${i}`; m.key = me; if (!root.has(me)) root.set(me, me); m.refs?.forEach((r) => join(r, me)); });
  for (const m of [...mails].sort((a, b) => (a.at || '') < (b.at || '') ? -1 : 1)) { if (m.refs?.length || !/^\s*(re|fw|回|轉|转)/i.test(m.subject)) { byKey.set(bareSubject(m.subject), m.key); continue; } const old = byKey.get(bareSubject(m.subject)); if (old) join(old, m.key); }
  const groups = new Map(); for (const m of mails) { const k = find(m.key); (groups.get(k) || groups.set(k, []).get(k)).push(m); }
  return [...groups.values()].map((l) => l.sort((a, b) => ((a.at || '') < (b.at || '') ? -1 : 1)));
}

// 讀一封信：.eml 檔（MIME）或直接貼上的文字。附的行事曆邀請原樣交出去，其他只留讀得懂的文字。
// parseMail(位元組或文字) → { subject, from:{ name, email }|null, date:ISO|null, text, ics:[文字] }
import { plainHTML } from './read-file.mjs';

const bin = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return s; };
const decode = (b, charset) => { const u = Uint8Array.from(b, (c) => c.charCodeAt(0) & 255); try { return new TextDecoder(charset || 'utf-8').decode(u); } catch { return new TextDecoder().decode(u); } };
const unB64 = (s) => { try { return atob(s.replace(/[^A-Za-z0-9+/=]/g, '')); } catch { return ''; } };
const unQP = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
// 主旨、名字常是 =?utf-8?B?…?= 這種寫法
const words = (s = '') => s.replace(/(\?=)\s+(=\?)/g, '$1$2').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, cs, enc, t) => decode(/b/i.test(enc) ? unB64(t) : unQP(t.replace(/_/g, ' ')), cs.split('*')[0]));
const param = (v, k) => new RegExp(`${k}\\*?=(?:"([^"]*)"|([^;\\s]*))`, 'i').exec(v || '')?.slice(1).find(Boolean) || '';

function split(raw) { const i = raw.search(/\r?\n\r?\n/), head = {}, top = i < 0 ? raw : raw.slice(0, i); for (const l of top.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const m = /^([\w-]+):\s*(.*)$/.exec(l); if (m && !(m[1].toLowerCase() in head)) head[m[1].toLowerCase()] = m[2]; } return { head, body: i < 0 ? '' : raw.slice(i).replace(/^\r?\n\r?\n/, '') }; }
function walk(raw, out, depth = 0) {
  const { head, body } = split(raw), type = head['content-type'] || 'text/plain', enc = (head['content-transfer-encoding'] || '').toLowerCase();
  if (/^multipart\//i.test(type) && depth < 8) { const b = param(type, 'boundary'); for (const p of body.split('--' + b).slice(1)) if (!p.startsWith('--')) walk(p.replace(/^\r?\n/, ''), out, depth + 1); return head; }
  const b = enc === 'base64' ? unB64(body) : enc === 'quoted-printable' ? unQP(body) : body, name = param(head['content-disposition'], 'filename') || param(type, 'name');
  if (/^text\/calendar/i.test(type) || /\.ics$/i.test(name)) out.ics.push(decode(b, param(type, 'charset'))); else if (/^text\/plain/i.test(type) && !/attachment/i.test(head['content-disposition'] || '')) out.plain.push(decode(b, param(type, 'charset'))); else if (/^text\/html/i.test(type)) out.html.push(decode(b, param(type, 'charset'))); return head;
}
const person = (s) => { const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(s) || /^\s*()([^\s<>]+@[^\s<>]+)/.exec(s); return m ? { name: m[1].trim() || m[2].split('@')[0], email: m[2].trim() } : s.trim() ? { name: s.trim() } : null; };
const when = (s) => { const t = Date.parse(String(s || '').replace(/年|月/g, '/').replace(/日/g, ' ').replace(/\(.*?\)|（.*?）|(?:星期|週)./g, '')); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

export function parseMail(input) {
  const raw = typeof input === 'string' ? bin(new TextEncoder().encode(input)) : bin(input), out = { plain: [], html: [], ics: [] };
  if (/^(?:mime-version|content-type|received|return-path|delivered-to|message-id):/im.test(raw.slice(0, 6000))) { const h = walk(raw, out), text = out.plain.join('\n').trim() || plainHTML(out.html.join('\n')); return { subject: words(decode(h.subject || '')), from: person(words(decode(h.from || ''))), date: when(h.date), text, ics: out.ics }; }
  // 從信箱畫面複製的：開頭通常有「主旨：」「寄件者：」這幾行
  const s = typeof input === 'string' ? input : decode(raw), pick = (re) => re.exec(s)?.[1]?.trim() || ''; if (/BEGIN:VCALENDAR/.test(s)) return { subject: '', from: null, date: null, text: '', ics: [s] };
  return { subject: pick(/^\s*(?:主旨|主題|標題|subject)\s*[:：]\s*(.+)$/im), from: person(pick(/^\s*(?:寄件者|寄件人|from)\s*[:：]\s*(.+)$/im)), date: when(pick(/^\s*(?:日期|寄件日期|傳送時間|date|sent)\s*[:：]\s*(.+)$/im)), text: s.replace(/^\s*(?:主旨|主題|標題|subject|寄件者|寄件人|收件者|收件人|副本|日期|寄件日期|傳送時間|from|to|cc|date|sent)\s*[:：].*$/gim, '').trim(), ics: [] };
}

// 讀寫 vCard（.vcf）：iCloud、Google、舊手機的 2.1／3.0／4.0 都讀得進來；寫出 3.0，兩邊都收。純計算。
const LABELS = { cell: '手機', mobile: '手機', iphone: '手機', home: '住家', work: '公司', main: '主要', fax: '傳真', pager: '其他', other: '其他', school: '學校', pref: '', voice: '', internet: '', text: '' };
const TYPES = { 手機: 'CELL', 住家: 'HOME', 公司: 'WORK', 主要: 'MAIN', 傳真: 'FAX', 學校: 'WORK', 其他: 'OTHER' };
const DOUBLE = /^(歐陽|欧阳|司馬|司马|上官|諸葛|诸葛|東方|东方|皇甫|尉遲|公孫|慕容|令狐|張簡|范姜|歐阳|夏侯|端木|百里|南宮|獨孤)/, CJK = /^[\u3400-\u9fff·．]+$/;
/** 姓名拆成姓和名：中文第一個字是姓（複姓除外），英文最後一個字是姓 */
export function splitName(name) { const s = String(name || '').trim(); if (CJK.test(s)) { const n = DOUBLE.test(s) ? 2 : s.length > 1 ? 1 : 0; return { family: s.slice(0, n), given: s.slice(n) }; } const w = s.split(/\s+/); return w.length > 1 ? { family: w[w.length - 1], given: w.slice(0, -1).join(' ') } : { family: '', given: s }; }
export const joinName = (family, given, middle = '') => { const all = [family, given].filter(Boolean); return all.length && all.every((x) => /[\u3040-\u9fff\uac00-\ud7a3]/.test(x)) ? family + given : [given, middle, family].filter(Boolean).join(' ').trim(); };

const toBytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const decodeAs = (bytes, set) => { try { return new TextDecoder(set || 'utf-8', { fatal: true }).decode(bytes); } catch { try { return new TextDecoder('big5').decode(bytes); } catch { return new TextDecoder().decode(bytes); } } };
const unqp = (s) => toBytes(s.replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
const plain = (s) => String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;:\\])/g, '$1').trim();
const cells = (s) => { const out = ['']; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && i + 1 < s.length) { out[out.length - 1] += s[i] + s[++i]; } else if (s[i] === ';') out.push(''); else out[out.length - 1] += s[i]; } return out.map(plain); };
function lineOf(line) {
  let quote = false, cut = -1; for (let i = 0; i < line.length; i++) { if (line[i] === '"') quote = !quote; else if (line[i] === ':' && !quote) { cut = i; break; } } if (cut < 1) return null;
  const [full, ...rest] = line.slice(0, cut).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/), dot = full.indexOf('.'), p = { type: [] };
  for (const x of rest) { const i = x.indexOf('='), k = (i < 0 ? 'type' : x.slice(0, i)).toLowerCase(), v = (i < 0 ? x : x.slice(i + 1)).replace(/^"|"$/g, ''); if (/^(quoted-printable|base64)$/i.test(v) && i < 0) p.encoding = v.toLowerCase(); else if (k === 'type') p.type.push(...v.toLowerCase().split(',')); else p[k] = v; }
  let value = line.slice(cut + 1); if (/quoted-printable/i.test(p.encoding || '')) value = decodeAs(unqp(value), p.charset);
  return { group: dot > 0 ? full.slice(0, dot).toLowerCase() : '', name: full.slice(dot + 1).toUpperCase(), p, value };
}
const APPLE = { home: '住家', work: '公司', mobile: '手機', main: '主要', other: '其他', homepage: '網站', anniversary: '紀念日', school: '學校' };
const appleLabel = (v) => { const m = /^_\$!<(.+)>!\$_$/.exec(v || ''); return m ? APPLE[m[1].toLowerCase()] || m[1] : v; };
const labelOf = (x, names) => appleLabel(names.get(x.group)) || (x.p.type.includes('fax') ? '傳真' : x.p.type.map((t) => LABELS[t]).find(Boolean)) || '';
/** 生日：19981203、1998-12-03、--1203、1604 年（Apple 表示不知道年份） */
export function birthdayFrom(v, omit = '') { const s = String(v || '').trim(), m = /^(\d{4}|--)-?(\d{2})-?(\d{2})/.exec(s); if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return null; return m[1] === '--' || m[1] === '1604' || m[1] === omit ? `--${m[2]}-${m[3]}` : `${m[1]}-${m[2]}-${m[3]}`; }
const SOCIAL = [[/line/i, 'LINE'], [/facebook|fb\.com/i, 'Facebook'], [/instagram/i, 'Instagram'], [/twitter|x\.com/i, 'X'], [/threads/i, 'Threads'], [/linkedin/i, 'LinkedIn'], [/github/i, 'GitHub'], [/youtube|youtu\.be/i, 'YouTube'], [/telegram|t\.me/i, 'Telegram'], [/whatsapp/i, 'WhatsApp'], [/wechat|weixin/i, 'WeChat'], [/discord/i, 'Discord'], [/behance/i, 'Behance'], [/artstation/i, 'ArtStation']];
export const socialName = (s) => SOCIAL.find(([re]) => re.test(s || ''))?.[1] || '網站';
const addressOf = (v) => { const [box, more, street, city, region, zip, country] = cells(v), cjk = /[\u4e00-\u9fff]/.test([street, city, region].join('')); return (cjk ? [zip, region, city, street, more].filter(Boolean).join('').replace(/^(\d{3,6})/, '$1 ') : [box, more, street, city, [region, zip].filter(Boolean).join(' '), country].filter(Boolean).join(', ')).trim(); };

function personFrom(lines) {
  const names = new Map(lines.filter((l) => l.name === 'X-ABLABEL').map((l) => [l.group, l.value])), at = (n) => lines.find((l) => l.name === n), all = (n) => lines.filter((l) => l.name === n), out = { title: '', phones: [], emails: [], addresses: [], socials: [], tags: [] }, notes = [];
  const [family = '', given = '', middle = ''] = cells(at('N')?.value || ''), org = cells(at('ORG')?.value || '');
  out.title = plain(at('FN')?.value) || joinName(family, given, middle) || plain(at('NICKNAME')?.value) || org[0] || ''; if (at('NICKNAME')) out.nick = plain(at('NICKNAME').value);
  if (org[0]) out.company = org.filter(Boolean).join(' '); const role = plain(at('TITLE')?.value || at('ROLE')?.value); if (role) out.role = role;
  for (const l of all('TEL')) { const v = plain(l.value).replace(/^tel:/i, ''); if (v) out.phones.push({ label: labelOf(l, names), value: v }); }
  for (const l of all('EMAIL')) { const v = plain(l.value); if (v) out.emails.push({ label: labelOf(l, names), value: v }); }
  for (const l of all('ADR')) { const v = addressOf(l.value) || plain(l.p.label); if (v) out.addresses.push({ label: labelOf(l, names), value: v }); }
  for (const l of [...all('URL'), ...all('X-SOCIALPROFILE'), ...all('IMPP')]) { const v = plain(l.value).replace(/^x-apple:/i, ''); if (!v) continue; const kind = l.name === 'URL' ? socialName(v) : socialName([l.p.type.join(' '), l.p['x-service-type'], v].join(' ')); out.socials.push({ label: l.name === 'URL' && kind === '網站' ? labelOf(l, names) || '網站' : kind, value: l.p['x-user'] || v.replace(/^[a-z]+:(?!\/\/)/i, '') }); }
  const day = at('BDAY'), born = day && birthdayFrom(plain(day.value), day.p['x-apple-omit-year']); if (born) { out.birthday = born; if (/^(1|true)$/i.test(at('X-CHIZU-LUNAR')?.value || '')) out.birthdayLunar = true; }
  if (at('NOTE')) notes.push(plain(at('NOTE').value)); for (const l of [...all('X-ABDATE'), ...all('ANNIVERSARY')]) notes.push(`${appleLabel(names.get(l.group)) || '紀念日'} ${plain(l.value)}`); if (notes.length) out.note = notes.join('\n');
  for (const l of all('CATEGORIES')) out.tags.push(...(l.value.match(/(?:\\.|[^,\\])+/g) || []).map(plain).filter((t) => t && !/^\*|mycontacts/i.test(t)));
  const pic = at('PHOTO'); if (pic?.value) { const data = /^data:([^;,]+);base64,(.+)$/i.exec(pic.value.trim()); if (data) out.photo = { mime: data[1], data: data[2] }; else if (/^https?:/i.test(pic.value)) out.photoUrl = pic.value.trim(); else if (/^(b|base64)$/i.test(pic.p.encoding || '')) out.photo = { mime: `image/${pic.p.type.find((t) => /png|gif|jpe?g|webp/.test(t))?.replace('jpg', 'jpeg') || 'jpeg'}`, data: pic.value.replace(/\s/g, '') }; }
  if (at('UID')) out.uid = plain(at('UID').value); return out;
}
/** 整個檔 → { people:[…], skipped }。input 可以是文字或 bytes（舊手機的 Big5 也讀得懂） */
export function parseVCards(input) {
  let text = typeof input === 'string' ? input : decodeAs(input); text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  // 先接回 quoted-printable 的軟換行（行尾一個 =），再接回一般的折行
  const joined = []; let soft = false; for (const line of text.split('\n')) { if (soft) joined[joined.length - 1] = joined[joined.length - 1].slice(0, -1) + line; else joined.push(line); soft = /=$/.test(line) && /QUOTED-PRINTABLE/i.test(joined[joined.length - 1]); }
  text = joined.join('\n').replace(/\n[ \t]/g, '');
  const people = []; let lines = null, skipped = 0;
  for (const line of text.split('\n')) { if (/^BEGIN:VCARD/i.test(line)) lines = []; else if (/^END:VCARD/i.test(line)) { if (lines) { const p = personFrom(lines); if (p.title) people.push(p); else skipped++; } lines = null; } else if (lines && line.trim()) { const l = lineOf(line); if (l) lines.push(l); } }
  return { people, skipped };
}

const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'), size = (s) => new TextEncoder().encode(s).length;
// 規格要求一行最多 75 個位元組，中文不能從中間切開
function fold75(line) { if (size(line) <= 75) return line; const out = []; let part = ''; for (const ch of line) { if (size(part + ch) > (out.length ? 74 : 75)) { out.push(part); part = ''; } part += ch; } return [...out, part].join('\r\n '); }
const valueOf = (x) => (typeof x === 'string' ? x : x?.value || ''), HOSTS = { Facebook: 'https://www.facebook.com/', Instagram: 'https://www.instagram.com/', X: 'https://x.com/', Threads: 'https://www.threads.net/@', GitHub: 'https://github.com/', Telegram: 'https://t.me/', LINE: 'https://line.me/R/ti/p/~' };
export const socialUrl = (s) => { const v = valueOf(s).trim(); if (/^https?:\/\//i.test(v)) return v; if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(v) && !HOSTS[s.label]) return 'https://' + v; return HOSTS[s.label] ? HOSTS[s.label] + encodeURIComponent(v.replace(/^@/, '')) : null; };
/** 一個人 → vCard 3.0。photo：{ mime, data(base64) } */
export function toVCard(p, { photo = null, brief = false } = {}) {
  const { family, given } = splitName(p.title), l = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(family)};${esc(given)};;;`, `FN:${esc(p.title)}`]; let item = 0;
  if (p.nick && !brief) l.push(`NICKNAME:${esc(p.nick)}`); if (p.company) l.push(`ORG:${esc(p.company)}`); if (p.role) l.push(`TITLE:${esc(p.role)}`);
  const typed = (name, x) => { const v = valueOf(x), t = TYPES[x.label]; if (!v) return; if (x.label && !t) { item++; l.push(`item${item}.${name}:${esc(v)}`, `item${item}.X-ABLabel:${esc(x.label)}`); } else l.push(`${name}${t && t !== 'OTHER' ? `;TYPE=${t}` : ''}:${esc(v)}`); };
  (p.phones || []).forEach((x) => typed('TEL', x)); (p.emails || []).forEach((x) => typed('EMAIL', x));
  for (const x of p.addresses || []) { const v = valueOf(x); if (v) l.push(`ADR${TYPES[x.label] && x.label !== '其他' ? `;TYPE=${TYPES[x.label]}` : ''}:;;${esc(v)};;;;`); }
  for (const s of p.socials || []) { const url = socialUrl(s); if (url) { item++; l.push(`item${item}.URL:${esc(url)}`, `item${item}.X-ABLabel:${esc(s.label || '網站')}`); } else if (valueOf(s)) { item++; l.push(`X-SOCIALPROFILE;TYPE=${esc(s.label)};X-USER=${valueOf(s).replace(/[;:,"]/g, '')}:${esc(valueOf(s))}`); } }
  if (!brief) {
    if (p.birthday) { const m = /^(\d{4}|-)-(\d\d)-(\d\d)$/.exec(p.birthday); if (m) l.push(m[1] === '-' ? `BDAY;X-APPLE-OMIT-YEAR=1604:1604-${m[2]}-${m[3]}` : `BDAY:${p.birthday}`); if (p.birthdayLunar) l.push('X-CHIZU-LUNAR:1'); }
    if (p.note) l.push(`NOTE:${esc(p.note)}`); if (p.tags?.length) l.push(`CATEGORIES:${p.tags.map(esc).join(',')}`); if (p.id || p.uid) l.push(`UID:${esc(p.uid || p.id)}`); if (photo) l.push(`PHOTO;ENCODING=b;TYPE=${photo.mime.split('/')[1].toUpperCase()}:${photo.data}`);
  }
  return [...l, 'END:VCARD', ''].map(fold75).join('\r\n');
}

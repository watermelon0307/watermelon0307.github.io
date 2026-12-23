// 讀別的密碼管理工具匯出的 CSV。純函式，不碰儲存。密碼一個字都不能動：不去空白、不轉數字。
//   readTable(文字或 bytes) → { header, rows, map, source, sure }　sure＝認得出是哪個欄位；認不出來就讓使用者自己指
//   toItems(table, map) → { items, blank }　splitNew(新的, 原有的) → { fresh, same }（完全一樣的不重複加）
//   writeCsv(items) → 文字（別的工具都讀得懂的欄位）
import { parseDelimited, toDelimited } from '../../calc/csv.mjs';
import { readOtp, otpUri } from './totp.mjs';
import { fresh, hostOf, digits } from './kinds.mjs';

// 前面的優先：同時有 username 和 email 時用 username
const WORDS = {
  title: 'name title itemname accountname service 名稱 標題 項目', url: 'url loginuri uri website websiteurl loginurl site 網址 網站', user: 'username loginusername user login userid email account 使用者名稱 帳號 使用者 電子郵件', pass: 'password loginpassword pass 密碼',
  otp: 'otpauth logintotp totp otp otpurl otpsecret onetimepassword 兩步驟驗證', note: 'notes note extra comments comment memo 備註 附註 註記', tags: 'tags folder grouping group category 標籤 資料夾 分類', fav: 'favorite favourite fav 最愛 常用',
  type: 'type 類型', fields: 'fields', at: 'timepasswordchanged passwordmodifiedat', card: 'cardnumber', holder: 'cardholdername', cvc: 'cvc', until: 'expirydate'
};
export const PICKABLE = [['title', '名稱'], ['url', '網址'], ['user', '帳號'], ['pass', '密碼'], ['otp', '兩步驟驗證'], ['note', '備註'], ['tags', '標籤']];
const plain = (h) => String(h).toLowerCase().replace(/[\s_.\-()]/g, '');
const SOURCES = [['Bitwarden', ['loginuri', 'loginpassword']], ['1Password', ['otpauth', 'favorite', 'archived']], ['Apple 密碼', ['title', 'url', 'username', 'password', 'otpauth']], ['Firefox', ['url', 'username', 'password', 'guid']], ['LastPass', ['grouping', 'extra', 'password']], ['KeePass', ['group', 'title', 'username', 'password']], ['Chrome', ['name', 'url', 'username', 'password']]];

export function readTable(input) {
  const { rows } = parseDelimited(input, { delimiter: null }), header = rows[0] || [], names = header.map(plain), map = {};
  for (const [k, list] of Object.entries(WORDS)) { const hit = list.split(' ').map((w) => names.indexOf(w)).find((i) => i >= 0); if (hit != null) map[k] = hit; }
  return { header, rows: rows.slice(1), map, source: SOURCES.find(([, need]) => need.every((n) => names.includes(n)))?.[0] || '', sure: map.pass != null && (map.url != null || map.title != null) };
}

const NOTHING = /^(0|false|no|否|)$/i;
function when(v) { const n = +v, t = n > 1e11 ? n : n > 1e9 ? n * 1000 : Date.parse(v); return t > 0 ? new Date(t).toISOString() : undefined; }
function rowToItem(cells, map) {
  const at = (k) => (map[k] == null ? '' : String(cells[map[k]] ?? '')), pass = at('pass'), user = at('user').trim(), urls = at('url').split(/[\n,](?=\s*\w[\w+.-]*:|\s*[\w-]+\.)/).map((s) => s.trim()).filter(Boolean), note = at('note');
  const app = /^android:\/\/[^@]*@([\w.]+)/.exec(urls[0] || ''), url = app || urls[0] === 'http://sn' ? '' : urls[0] || '', title = at('title').trim() || hostOf(url) || app?.[1] || '';
  if (!title && !url && !user && !pass && !note.trim()) return null;
  const base = { title, tags: at('tags').split(/[;,\\]/).map((s) => s.trim()).filter(Boolean), fav: !NOTHING.test(at('fav').trim()) };
  if (at('card')) return { ...fresh('card', { number: digits(at('card')), holder: at('holder'), cvc: at('cvc'), until: at('until') }), ...base, note };
  if (/note/i.test(at('type')) || urls[0] === 'http://sn' || (!pass && !user && !url && note.trim())) return { ...fresh('note', { body: note }), ...base };
  const it = { ...fresh('login', { user, pass, url }), ...base, note, passAt: when(at('at')) };
  urls.slice(1).forEach((u, i) => it.custom.push({ id: 'u' + i, label: `網址 ${i + 2}`, value: u, secret: false }));
  const otp = at('otp').trim(); if (otp) { try { it.f.otp = otpUri(readOtp(otp)); } catch { it.custom.push({ id: 'otp', label: '兩步驟驗證（讀不懂，原樣留著）', value: otp, secret: true }); } }
  at('fields').split('\n').forEach((line, i) => { const cut = line.indexOf(': '); if (cut > 0) it.custom.push({ id: 'f' + i, label: line.slice(0, cut), value: line.slice(cut + 2), secret: true }); });
  return it;
}
export function toItems({ rows }, map) { const items = []; let blank = 0; for (const r of rows) { const it = rowToItem(r, map); if (it) items.push(it); else blank++; } return { items, blank }; }

const mark = (it) => JSON.stringify([it.type, it.type === 'login' && it.f.url ? hostOf(it.f.url) || it.f.url : it.title, it.f.user || '', it.f.pass || '', it.f.body || '', it.f.number || '']);
export function splitNew(items, have) { const seen = new Set(have.map(mark)), list = []; let same = 0; for (const it of items) { const m = mark(it); if (seen.has(m)) same++; else { seen.add(m); list.push(it); } } return { fresh: list, same }; }

export function writeCsv(items) {
  const rows = items.filter((it) => it.type === 'login').map((it) => [it.title, it.f.url || '', it.f.user || '', it.f.pass || '', it.note || '', it.f.otp || '']);
  return toDelimited([['name', 'url', 'username', 'password', 'note', 'otpauth'], ...rows], ',', { guard: false });
}

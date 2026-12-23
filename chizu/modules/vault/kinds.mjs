// 種類與欄位：每一種東西要填什麼、怎麼顯示、怎麼檢查。純資料與純函式，Node 也能跑。
//   KINDS[種類] = { name, short, icon, tone, fields }　fieldsOf(項目) → 欄位（證件會依哪一種證件而不同）
//   欄位：{ k, label, type, secret?, place? }　type：text user pass otp url tel email digits month date area pick flag
//   項目：{ id, type, title, tags, fav, note, f: { 欄位: 值 }, custom: [{ id, label, value, secret }], past: [{ pass, until }], photos: { front, back, 'file-編號' }, files: [{ id, name, size, type }], createdAt, updatedAt, passAt, usedAt, deletedAt }
const NAME = { k: 'name', label: '姓名', type: 'text' }, UNTIL = { k: 'until', label: '有效期限', type: 'date' }, ISSUED = { k: 'issued', label: '發證日期', type: 'date' }, BIRTH = { k: 'birth', label: '生日', type: 'date' };
const no = (label, extra = {}) => ({ k: 'number', label, type: 'text', mono: true, ...extra });

export const KINDS = {
  login: { name: '登入帳號', short: '登入', icon: 'key-round', tone: 'cheese', fields: [{ k: 'user', label: '帳號', type: 'user', place: '電子郵件或使用者名稱' }, { k: 'pass', label: '密碼', type: 'pass', secret: true }, { k: 'otp', label: '兩步驟驗證', type: 'otp', secret: true, rare: true }, { k: 'url', label: '網址', type: 'url', place: 'example.com' }] },
  card: { name: '信用卡', short: '信用卡', icon: 'credit-card', tone: 'sea', fields: [{ k: 'bank', label: '發卡銀行', type: 'text' }, { k: 'number', label: '卡號', type: 'digits', secret: true, tail: true, mono: true }, { k: 'until', label: '有效期限', type: 'month', place: 'MM/YY', half: true }, { k: 'cvc', label: '安全碼', type: 'digits', secret: true, half: true, mono: true, place: '背面三碼' }, { k: 'holder', label: '持卡人', type: 'text', place: '卡片上的英文名字' }, { k: 'pin', label: '預借現金密碼', type: 'digits', secret: true, mono: true, rare: true }, { k: 'phone', label: '客服電話', type: 'tel', rare: true }] },
  id: { name: '證件', short: '證件', icon: 'id-card', tone: 'matcha', fields: [] },
  wifi: { name: 'Wi-Fi', short: 'Wi-Fi', icon: 'wifi', tone: 'sea', fields: [{ k: 'ssid', label: '網路名稱', type: 'text' }, { k: 'pass', label: '密碼', type: 'pass', secret: true }, { k: 'sec', label: '加密方式', type: 'pick', options: [['wpa', 'WPA／WPA2／WPA3'], ['wep', 'WEP'], ['none', '沒有密碼']], start: 'wpa', rare: true }, { k: 'hidden', label: '隱藏的網路', type: 'flag', rare: true }] },
  bank: { name: '銀行帳戶', short: '銀行', icon: 'landmark', tone: 'caramel', fields: [{ k: 'bank', label: '銀行', type: 'text', place: '例如 822 中國信託' }, { k: 'account', label: '帳號', type: 'digits', mono: true }, { k: 'holder', label: '戶名', type: 'text' }, { k: 'branch', label: '分行', type: 'text', half: true }, { k: 'swift', label: 'SWIFT 代碼', type: 'text', mono: true, half: true }, { k: 'pin', label: '提款卡密碼', type: 'digits', secret: true, mono: true }] },
  license: { name: '軟體授權', short: '授權', icon: 'badge-check', tone: 'taro', fields: [{ k: 'key', label: '授權碼', type: 'area', secret: true, mono: true, rows: 2 }, { k: 'version', label: '版本', type: 'text' }, { k: 'owner', label: '登記的名字', type: 'text', half: true }, { k: 'email', label: '登記的信箱', type: 'email', half: true }, { k: 'bought', label: '購買日期', type: 'date', half: true }, { k: 'until', label: '到期日', type: 'date', half: true }, { k: 'url', label: '下載網址', type: 'url', rare: true }] },
  note: { name: '安全筆記', short: '筆記', icon: 'sticky-note', tone: 'cocoa', fields: [{ k: 'body', label: '內容', type: 'area', rows: 9 }] },
  custom: { name: '其他', short: '其他', icon: 'shapes', tone: 'gray', fields: [] }
};
// 證件：rear 是印在背面的欄位；ratio 是卡片的長寬比，lead 是預設提早幾天提醒（很多國家要求護照至少還有半年）
const CARD = 1.586;
export const IDS = {
  nid: { name: '身分證', icon: 'id-card', tone: 'matcha', ratio: CARD, lead: 0, fields: [NAME, no('身分證字號', { check: 'twid', type: 'user' }), { ...BIRTH, half: true }, { ...ISSUED, half: true }] },
  nhi: { name: '健保卡', icon: 'heart-pulse', tone: 'sea', ratio: CARD, lead: 0, fields: [NAME, no('卡片號碼'), { k: 'idno', label: '身分證字號', type: 'user', mono: true, check: 'twid', half: true }, { ...BIRTH, half: true }] },
  passport: { name: '護照', icon: 'book', tone: 'taro', ratio: 1.42, lead: 180, fields: [NAME, { k: 'eng', label: '英文姓名', type: 'text', mono: true }, no('護照號碼'), { ...BIRTH, half: true }, { ...UNTIL, half: true }, { ...ISSUED, half: true, rear: true }, { k: 'place', label: '發照地', type: 'text', half: true, rear: true }] },
  driver: { name: '駕照', icon: 'car', tone: 'caramel', ratio: CARD, lead: 60, fields: [NAME, no('駕照號碼'), { k: 'klass', label: '駕照種類', type: 'text', place: '例如 普通小型車', half: true }, { ...UNTIL, half: true }, { ...BIRTH, half: true, rear: true }, { ...ISSUED, half: true, rear: true }] },
  arc: { name: '居留證', icon: 'earth', tone: 'matcha', ratio: CARD, lead: 60, fields: [NAME, no('統一證號', { check: 'twid', type: 'user' }), { ...BIRTH, half: true }, { ...UNTIL, half: true }, { ...ISSUED, rear: true }] },
  student: { name: '學生證', icon: 'graduation-cap', tone: 'strawberry', ratio: CARD, lead: 30, fields: [{ k: 'org', label: '學校', type: 'text' }, NAME, no('學號'), UNTIL] },
  work: { name: '工作證', icon: 'id-card-lanyard', tone: 'cocoa', ratio: CARD, lead: 30, fields: [{ k: 'org', label: '單位', type: 'text' }, NAME, no('員工編號'), UNTIL] },
  member: { name: '會員卡', icon: 'star', tone: 'cheese', ratio: CARD, lead: 30, fields: [{ k: 'org', label: '店家', type: 'text' }, no('會員號碼'), NAME, UNTIL] },
  other: { name: '其他證件', icon: 'contact', tone: 'gray', ratio: CARD, lead: 60, fields: [NAME, no('號碼'), { ...ISSUED, half: true }, { ...UNTIL, half: true }] }
};
export const idKind = (it) => IDS[it.f.kind] || IDS.other;
export const fieldsOf = (it) => (it.type === 'id' ? idKind(it).fields : KINDS[it.type]?.fields || []);
export const nameOf = (it) => (it.type === 'id' ? idKind(it).name : KINDS[it.type]?.name || '其他');
export const iconOf = (it) => (it.type === 'id' ? idKind(it).icon : KINDS[it.type]?.icon || 'shapes');
export const toneOf = (it) => (it.type === 'id' ? idKind(it).tone : KINDS[it.type]?.tone || 'gray');

const START = { login: {}, wifi: { sec: 'wpa' }, id: { kind: 'nid' } };
export const fresh = (type = 'login', f = {}) => ({ type: KINDS[type] ? type : 'login', title: '', tags: [], fav: false, note: '', f: { ...START[type], ...f }, custom: [], past: [], photos: {}, files: [] });
// 舊版本或匯入的資料少了欄位時補齊，畫面就不用到處檢查
export const shape = (it) => ({ ...fresh(it.type), ...it, type: KINDS[it.type] ? it.type : 'custom', f: { ...(it.f || {}) }, tags: it.tags || [], custom: it.custom || [], past: it.past || [], photos: it.photos || {}, files: it.files || [] });

// ---------- 網址 ----------
export function siteURL(text) { const t = String(text || '').trim(); if (!t) return null; try { const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u : null; } catch { return null; } }   // 只開一般網頁：javascript: 之類的不會變成連結
export const hostOf = (text) => siteURL(text)?.hostname.replace(/^www\./, '') || '';

// ---------- 號碼 ----------
export const digits = (v) => String(v || '').normalize('NFKC').replace(/\D/g, '');
const BRANDS = [[/^4/, 'Visa'], [/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, 'Mastercard'], [/^35(2[89]|[3-8])/, 'JCB'], [/^3[47]/, 'American Express'], [/^62/, '銀聯'], [/^(6011|65|64[4-9])/, 'Discover'], [/^3(0[0-5]|[68])/, 'Diners Club']];
export const brandOf = (n) => BRANDS.find(([re]) => re.test(digits(n)))?.[1] || '';
export function groupCard(n) { const d = digits(n); return (/^3[47]/.test(d) ? [d.slice(0, 4), d.slice(4, 10), d.slice(10)] : d.match(/.{1,4}/g) || []).filter(Boolean).join(' '); }
export function luhn(n) { const d = digits(n); if (d.length < 12) return false; let sum = 0; [...d].reverse().forEach((c, i) => { let v = +c; if (i % 2) { v *= 2; if (v > 9) v -= 9; } sum += v; }); return sum % 10 === 0; }
// 身分證字號與居留證統一證號（新舊兩式）是同一套檢查碼
export function twid(v) {
  const s = String(v || '').normalize('NFKC').toUpperCase().trim(), code = (c) => 'ABCDEFGHJKLMNPQRSTUVXYWZIO'.indexOf(c) + 10; if (!/^[A-Z][1289A-D]\d{8}$/.test(s)) return false;
  const first = code(s[0]), body = [/[A-D]/.test(s[1]) ? code(s[1]) % 10 : +s[1], ...[...s.slice(2)].map(Number)];
  return (Math.floor(first / 10) + (first % 10) * 9 + body.reduce((a, d, i) => a + d * (i < 8 ? 8 - i : 1), 0)) % 10 === 0;
}
export function month(v) { const m = String(v || '').normalize('NFKC').match(/^\s*(\d{1,2})\s*[/.\- ]?\s*(\d{4}|\d{2})\s*$/); if (!m || +m[1] < 1 || +m[1] > 12) return null; return { m: +m[1], y: +m[2] < 100 ? 2000 + +m[2] : +m[2] }; }
const monthEnd = (v) => { const x = month(v); return x ? new Date(Date.UTC(x.y, x.m, 0)).toISOString().slice(0, 10) : ''; };

// 證件上的日期：1995/3/7、19950307、民國 84.3.7 或 840307、07 MAR 2031 都認得 → 'YYYY-MM-DD'，認不得回 null
const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
export function readDate(text) {
  const t = String(text || '').normalize('NFKC').replace(/民國/, '').trim().toUpperCase(), en = /^(\d{1,2})[\s/-]*([A-Z]{3})[A-Z]*[\s/-]*(\d{4})$/.exec(t), cut = /^(\d{2,4})\s*[年/.\- ]\s*(\d{1,2})\s*[月/.\- ]\s*(\d{1,2})\s*日?$/.exec(t), solid = /^(\d{2,4})(\d\d)(\d\d)$/.exec(t);
  let [y, m, d] = en ? [+en[3], MONTHS.indexOf(en[2]) + 1, +en[1]] : (cut || solid || []).slice(1).map(Number); if (!y) return null; if (y < 200) y += 1911;
  const at = new Date(Date.UTC(y, m - 1, d)); return y > 1850 && y < 2200 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : null;
}

// 填錯的提醒：只提醒，不擋著不給存（卡片真的長那樣的情況也有）
export function hintFor(field, value) {
  const v = String(value || '').trim(); if (!v) return '';
  if (field.check === 'twid') return twid(v) ? '' : '這組字號好像打錯了，再看一次';
  if (field.type === 'month') return month(v) ? '' : '寫成「月/年」，例如 08/29';
  if (field.k === 'number' && field.tail) return digits(v).length < 12 ? '卡號還沒打完' : luhn(v) ? '' : '卡號好像打錯了一個數字';
  if (field.type === 'url') return siteURL(v) ? '' : '這不像網址，例如 example.com';
  if (field.type === 'email') return /^\S+@\S+\.\S+$/.test(v) ? '' : '這不像電子郵件';
  return '';
}

// ---------- 顯示 ----------
const DOTS = '••••••••••';                                                          // 固定長度：遮住的時候也看不出密碼有多長
export const slash = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${m[1]}/${m[2]}/${m[3]}` : d || ''; };
export function show(field, value) {
  if (field.type === 'date') return slash(value);
  if (field.type === 'pick') return (field.options.find(([v]) => v === value) || [])[1] || '';
  if (field.type === 'flag') return value ? '是' : '';
  if (field.type === 'month') { const x = month(value); return x ? `${String(x.m).padStart(2, '0')}/${String(x.y % 100).padStart(2, '0')}` : value || ''; }
  if (field.k === 'number' && field.tail) return groupCard(value) || value || '';
  return value || '';
}
export const cover = (field, value) => (field?.tail && digits(value).length > 4 ? `••••  ${digits(value).slice(-4)}` : DOTS);
export const toCopy = (field, value) => (field.type === 'digits' ? digits(value) || String(value) : field.type === 'date' ? slash(value) : field.type === 'month' ? show(field, value) : String(value ?? ''));

export function titleOf(it) {
  if (it.title) return it.title;
  const f = it.f;
  if (it.type === 'login') return hostOf(f.url) || f.user || '沒有名稱的帳號';
  if (it.type === 'card') return [f.bank || brandOf(f.number) || '信用卡', digits(f.number).slice(-4)].filter(Boolean).join(' ');
  if (it.type === 'id') return f.org || idKind(it).name;
  if (it.type === 'note') return (f.body || '').split('\n').find((l) => l.trim())?.trim().slice(0, 40) || '安全筆記';
  return f.ssid || f.bank || KINDS[it.type]?.name || '沒有名稱';
}
// 清單第二行：只放不怕被旁邊的人看到的
export function subOf(it) {
  const f = it.f;
  if (it.type === 'login') return f.user || hostOf(f.url);
  if (it.type === 'card') return [brandOf(f.number), digits(f.number).slice(-4) && '末四碼 ' + digits(f.number).slice(-4)].filter(Boolean).join('　');
  if (it.type === 'id') return [it.title || f.org ? idKind(it).name : '', f.name].filter(Boolean).join('　');
  if (it.type === 'wifi') return it.title && it.title !== f.ssid ? f.ssid : 'Wi-Fi';
  if (it.type === 'bank') return f.account || f.branch || '';
  return it.type === 'license' ? f.version || f.owner || '軟體授權' : nameOf(it);
}
// 搜尋只看不是祕密的欄位，打密碼的一部分不會找到東西
export const haystack = (it) => [titleOf(it), it.title, nameOf(it), ...fieldsOf(it).filter((x) => !x.secret).map((x) => it.f[x.k]), hostOf(it.f.url), ...it.tags, it.note, ...it.custom.filter((c) => !c.secret).flatMap((c) => [c.label, c.value]), ...(it.files || []).map((f) => f.name)].filter((x) => typeof x === 'string').join('\n').toLowerCase();
// 清單右邊那顆「複製」複製的是什麼
export const mainField = (it) => { const k = { login: 'pass', card: 'number', id: 'number', wifi: 'pass', bank: 'account', license: 'key' }[it.type]; return k && it.f[k] ? fieldsOf(it).find((x) => x.k === k) : it.type === 'login' && it.f.user ? fieldsOf(it)[0] : null; };

// ---------- 有效期限 ----------
export const untilOf = (it) => (it.type === 'card' ? monthEnd(it.f.until) : /^\d{4}-\d\d-\d\d$/.test(it.f.until || '') ? it.f.until : '');
export const leadOf = (it) => it.f.lead ?? (it.type === 'id' ? idKind(it).lead : 30);
export function expiry(it, today) {
  const until = untilOf(it); if (!until) return null;
  const days = Math.round((Date.parse(until) - Date.parse(today)) / 86400000);
  return { until, days, state: days < 0 ? 'gone' : days <= Math.max(leadOf(it), 7) ? 'soon' : 'fine', text: days < 0 ? '已經過期' : days === 0 ? '今天到期' : days <= 60 ? `剩 ${days} 天` : `${slash(until)} 到期` };
}

// ---------- Wi-Fi 的 QR ----------
const esc = (s) => String(s).replace(/([\\;,":])/g, '\\$1');
export const wifiText = (f) => `WIFI:T:${f.sec === 'none' ? 'nopass' : f.sec === 'wep' ? 'WEP' : 'WPA'};S:${esc(f.ssid)};${f.pass && f.sec !== 'none' ? `P:${esc(f.pass)};` : ''}${f.hidden ? 'H:true;' : ''};`;
export function readWifi(text) {
  if (!/^WIFI:/i.test(text)) return null; const f = {};
  for (const m of text.slice(5).matchAll(/([A-Z]+):((?:\\.|[^;\\])*);/gi)) f[m[1].toUpperCase()] = m[2].replace(/\\(.)/g, '$1');
  return f.S ? { ssid: f.S, pass: f.P || '', sec: /nopass/i.test(f.T || '') || !f.P ? 'none' : /wep/i.test(f.T) ? 'wep' : 'wpa', hidden: /true/i.test(f.H || '') } : null;
}

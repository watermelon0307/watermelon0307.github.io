// 幾個小工具的算法：羅馬數字、批次改名、QR 內容、假文、拆解 curl。純函式。
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n) { if (!Number.isInteger(n) || n < 1 || n > 3999) return null; let out = ''; for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; } return out; }
export function fromRoman(text) { const s = String(text).normalize('NFKC').trim().toUpperCase(); if (!/^[MDCLXVI]+$/.test(s)) return null; let n = 0, i = 0; for (const [v, r] of ROMAN) while (s.startsWith(r, i)) { n += v; i += r.length; } return i === s.length && toRoman(n) === s ? n : null; }

// ── 批次改名 ──
const splitName = (name) => { const i = name.lastIndexOf('.'); return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, '']; };
/** rules：{ find, to, regex, before, after, base, number, start, digits, case, ext } → [{ from, to, clash, bad }] */
export function renameAll(names, rules) {
  const digits = Math.max(1, rules.digits || String((rules.start ?? 1) + names.length - 1).length), used = new Map();
  let re = null; if (rules.find) re = new RegExp(rules.regex ? rules.find : rules.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gu');
  const list = names.map((name, i) => {
    let [base, ext] = splitName(name); const no = String((rules.start ?? 1) + i).padStart(digits, '0');
    if (rules.base) base = rules.base; if (re) base = base.replace(re, rules.regex ? rules.to || '' : () => rules.to || '');
    if (rules.case === 'lower') base = base.toLowerCase(); if (rules.case === 'upper') base = base.toUpperCase();
    base = `${rules.before || ''}${base}${rules.after || ''}`; if (rules.number === 'end') base += (base ? '-' : '') + no; if (rules.number === 'start') base = no + (base ? '-' : '') + base;
    if (rules.ext === 'lower') ext = ext.toLowerCase();
    const to = (base.trim() + ext).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'); used.set(to.toLowerCase(), (used.get(to.toLowerCase()) || 0) + 1); return { from: name, to, bad: !base.trim() };
  });
  return list.map((x) => ({ ...x, clash: used.get(x.to.toLowerCase()) > 1 }));
}

// ── QR 的內容 ──
const wifiSafe = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1'), cardSafe = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\n/g, '\\n');
export const wifiText = ({ ssid, pass, type = 'WPA', hidden }) => `WIFI:T:${pass ? type : 'nopass'};S:${wifiSafe(ssid)};${pass ? `P:${wifiSafe(pass)};` : ''}${hidden ? 'H:true;' : ''};`;
export const cardText = (c) => ['BEGIN:VCARD', 'VERSION:3.0', `N:${cardSafe(c.name)};;;;`, `FN:${cardSafe(c.name)}`, c.org && `ORG:${cardSafe(c.org)}`, c.job && `TITLE:${cardSafe(c.job)}`, c.phone && `TEL;TYPE=CELL:${c.phone.trim()}`, c.email && `EMAIL:${c.email.trim()}`, c.url && `URL:${c.url.trim()}`, c.address && `ADR:;;${cardSafe(c.address)};;;;`, 'END:VCARD'].filter(Boolean).join('\n');

// ── 假文：自己寫的句子，不是亂碼，排版時看得出真實的長短 ──
const ZH = '清晨的光從百葉窗的縫裡落下來。|桌上留著昨天沒喝完的茶。|他把地圖摺好，放進外套口袋。|街角的麵包店剛剛開門，整條巷子都是奶油的味道。|我們沿著河走了很久，沒有人急著說話。|列車準時進站，月台上的人往後退了一步。|那隻貓在窗台上睡著了，尾巴垂下來輕輕晃。|雨停之後，屋簷還滴了好一陣子。|她在筆記本的第一頁寫下日期，然後停筆想了一會兒。|山上的風比想像中冷，幸好帶了圍巾。|書架最上層放著幾本沒有拆封的書。|老闆說這是最後一份，所以多給了我一顆糖。|遠處傳來練琴的聲音，同一個小節彈了三次。|他們約好，等花開的時候再來一次。|廚房的燈亮著，鍋子裡的湯小聲地滾。|有些事情要慢慢做，才看得見它的樣子。|風箏飛得很高，線在手心裡繃得緊緊的。|海浪把腳印一個一個收了回去。|信封上沒有寫名字，只畫了一個小小的月亮。|到了傍晚，整座城市變成溫暖的橘色。|孩子們把石頭排成一條路，說那是通往星星的。|抽屜裡找到一張舊車票，日期已經看不清楚。|市場的阿姨記得每一個人愛吃什麼。|我把窗戶打開，讓房間重新呼吸。'.split('|');
const EN = 'The morning light slipped through the blinds.|A half-finished cup of tea sat on the desk.|He folded the map and put it in his coat pocket.|The bakery on the corner had just opened its doors.|We walked along the river for a long time without hurrying.|The train arrived exactly on schedule.|A cat was asleep on the windowsill with its tail hanging down.|Water kept dripping from the eaves after the rain had stopped.|She wrote the date on the first page and paused to think.|The wind on the mountain was colder than expected.|Several unopened books waited on the top shelf.|Someone was practicing the piano in the distance.|They promised to come back when the flowers bloomed.|The soup was quietly simmering in the kitchen.|Some things only show their shape when done slowly.|By evening the whole city had turned a warm orange.'.split('|');
/** unit：'p' 段、's' 句、'c' 字；pick 是取亂數的函式（0～n-1） */
export function lorem({ count = 3, unit = 'p', lang = 'zh' }, pick) {
  const pool = lang === 'zh' ? ZH : EN, gap = lang === 'zh' ? '' : ' '; let last = -1; const one = () => { let i; do i = pick(pool.length); while (i === last); last = i; return pool[i]; }, many = (n) => Array.from({ length: n }, one).join(gap);
  if (unit === 's') return many(count); if (unit === 'p') return Array.from({ length: count }, () => many(3 + pick(3))).join('\n\n');
  let out = ''; while ([...out].length < count) out += (out ? gap : '') + one(); return [...out].slice(0, count).join('');
}

// ── curl ⇄ 請求 ──
const quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
export const toCurl = ({ method = 'GET', url, headers = [], body }) => [`curl${method === 'GET' ? '' : ` -X ${method}`} ${quote(url)}`, ...headers.filter((h) => h.name).map((h) => `-H ${quote(`${h.name}: ${h.value}`)}`), ...(body ? [`--data-raw ${quote(body)}`] : [])].join(' \\\n  ');
export function fromCurl(text) {
  const parts = []; let cur = '', q = '', open = false; const s = String(text).trim().replace(/\\\r?\n/g, ' '); if (!/^curl\s/i.test(s)) return null;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; else if (c === '\\' && q === '"') cur += s[++i] ?? ''; else cur += c; } else if (c === "'" || c === '"') { q = c; open = true; } else if (c === '\\') cur += s[++i] ?? ''; else if (/\s/.test(c)) { if (cur || open) parts.push(cur); cur = ''; open = false; } else cur += c; } if (cur || open) parts.push(cur);
  const r = { method: '', url: '', headers: [], body: '' };
  for (let i = 1; i < parts.length; i++) { const p = parts[i], next = () => parts[++i] ?? ''; if (/^(-X|--request)$/.test(p)) r.method = next().toUpperCase(); else if (/^(-H|--header)$/.test(p)) { const h = next(), at = h.indexOf(':'); r.headers.push({ name: h.slice(0, at).trim(), value: h.slice(at + 1).trim() }); } else if (/^(-d|--data.*)$/.test(p)) r.body += (r.body ? '&' : '') + next(); else if (/^(-u|--user)$/.test(p)) next(); else if (p === '--url') r.url = next(); else if (!p.startsWith('-') && !r.url) r.url = p; }
  r.method ||= r.body ? 'POST' : 'GET'; return r.url ? r : null;
}

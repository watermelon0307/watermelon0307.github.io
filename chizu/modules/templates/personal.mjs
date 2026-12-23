// 把做好的東西給別人之前，先找出「只跟你有關」的字：信箱、電話、地址、證件、日期、人名、金額、網址。
// 純函式：找到什麼、換成什麼都由畫面決定；判斷不準的一律先留著，由使用者自己改。
const RULES = [
  ['mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['url', /https?:\/\/[^\s)」』>"'，。]+/g],
  ['card', /\b[A-Z][12]\d{8}\b|\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/g],
  ['address', /(?:(?:[台臺][北中南東]|新北|桃園|高雄|基隆|新竹|嘉義|苗栗|彰化|南投|雲林|屏東|宜蘭|花蓮|澎湖|金門|連江)[縣市]?\s?(?:[\u4e00-\u9fff]{1,3}[區鄉鎮市])?)?[\u4e00-\u9fff]{1,5}(?:路|街|大道)(?:[一二三四五六七八九十\d]+段)?(?:\d+巷)?(?:\d+弄)?\s?\d+(?:之\d+)?號(?:\s?\d{1,3}樓)?/g],
  ['phone', /(?:\+886[- ]?9|09)\d{2}[- ]?\d{3}[- ]?\d{3}\b|\(?0\d{1,2}\)?[- ]\d{3,4}[- ]?\d{4}\b/g],
  ['date', /\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?!\d)|\d{4}\s?年\s?\d{1,2}\s?月\s?\d{1,2}\s?日|(?:\d{1,2}|[一二三四五六七八九十]{1,3})月(?:\d{1,2}|[一二三四五六七八九十]{1,3})[日號]/g],
  ['money', /(?:NT\$|[$＄€¥])\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:元|塊錢|萬元)/g]
];
const LEAD = /^[在於住到從往去搬至是的寄送約址]+/;   // 「住在重慶南路」只換地址，不要把「住在」也換掉
/** 種類的名字、圖示、範例，還有一開始幫忙選哪個做法 */
export const SORTS = {
  name: { name: '名字', icon: 'user', sample: '小明', act: 'var' }, mail: { name: '信箱', icon: 'at-sign', sample: 'name@example.com', act: 'var' }, phone: { name: '電話', icon: 'phone', sample: '0912-345-678', act: 'var' },
  address: { name: '地址', icon: 'map-pin', sample: '範例路 1 號', act: 'var' }, card: { name: '證件或卡號', icon: 'id-card', sample: 'A123456789', act: 'cut' }, date: { name: '日期', icon: 'calendar', sample: '{{今天}}', act: 'keep' },
  money: { name: '金額', icon: 'banknote', sample: '1,000 元', act: 'keep' }, url: { name: '網址', icon: 'link', sample: 'https://example.com', act: 'keep' }, word: { name: '自己選的字', icon: 'text-cursor-input', sample: '', act: 'var' }
};
export const ACTS = { keep: '留著', var: '變成要填的', sample: '換成範例', today: '換成當天', cut: '拿掉' };
export const actsFor = (sort) => (sort === 'word' ? ['var', 'cut', 'keep'] : sort === 'date' ? ['keep', 'today', 'var', 'cut'] : ['keep', 'var', 'sample', 'cut']);

// 這些欄位是給程式認的，不是寫給人看的字
const SKIP = new Set(['id', 'type', 'icon', 'color', 'kind', 'style', 'paper', 'layout', 'tone', 'blob', 'blobId', 'cover', 'collectionId', 'relation', 'formula', 'noteType', 'field', 'self', 'at', 'role', 'font', 'src', 'theme.id', 'timezone', 'cron', 'createdAt', 'updatedAt', 'version', 'format', 'chizu', 'code']), isObj = (v) => !!v && typeof v === 'object';
export function eachText(v, fn, key = '') { return typeof v === 'string' ? (SKIP.has(key) || /^blob_\w+$|^data:/.test(v) ? v : fn(v)) : Array.isArray(v) ? v.map((x) => eachText(x, fn, key)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, eachText(x, fn, k)])) : v; }

/** 找出來 → [{ id, sort, text, count, act }]。names：聯絡人和使用者自己的稱呼 */
export function findPersonal(body, names = []) {
  const got = new Map(), add = (sort, text) => { const id = sort + '|' + text, o = got.get(id); if (o) o.count++; else got.set(id, { id, sort, text, count: 1, act: SORTS[sort].act }); }, people = [...new Set(names.map((n) => String(n || '').trim()).filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length);
  eachText(body, (s) => { let rest = s; for (const [sort, re] of RULES) rest = rest.replace(re, (m) => { add(sort, sort === 'address' ? m.replace(LEAD, '') : m); return ' '; }); for (const n of people) if (rest.includes(n)) { add('name', n); rest = rest.split(n).join(' '); } return s; });
  const order = Object.keys(SORTS); return [...got.values()].sort((a, b) => order.indexOf(a.sort) - order.indexOf(b.sort) || b.count - a.count).slice(0, 80);
}
/** 模板的名字也不要帶著人名和電話：換掉的字從名字裡拿掉 */
export const cleanName = (title, found, acts = {}) => found.filter((f) => (acts[f.id] || f.act) !== 'keep').reduce((t, f) => t.split(f.text).join(''), String(title || '')).replace(/\s+/g, ' ').replace(/^[\s的・:：\-—,，]+|[\s・:：\-—,，]+$/g, '').trim();
/** 使用者自己打的一段字：在內容裡出現幾次 */
export function countWord(body, text) { let n = 0; eachText(body, (s) => { n += s.split(text).length - 1; return s; }); return n; }
/** 照選好的做法換掉 → { body, vars }。同一段字在每個地方都一起換 */
export function applyPersonal(body, found, acts = {}, vars = []) {
  const list = [...vars], used = new Set(list.map((v) => v.id)), swap = [];
  for (const f of found) {
    const act = acts[f.id] || f.act; if (act === 'keep') continue; let to = act === 'cut' ? '' : act === 'today' ? '{{今天}}' : SORTS[f.sort].sample;
    if (act === 'var') { const base = f.sort === 'word' ? f.text.replace(/[{}|\n]/g, '').slice(0, 12) : SORTS[f.sort].name; let id = base; for (let i = 2; used.has(id); i++) id = `${base} ${i}`; used.add(id); list.push({ id, label: id, type: 'text', default: f.sort === 'date' ? '' : f.sort === 'word' ? f.text : SORTS[f.sort].sample }); to = `{{${id}}}`; } swap.push([f.text, to]);
  }
  swap.sort((a, b) => b[0].length - a[0].length); return { body: swap.length ? eachText(body, (s) => swap.reduce((t, [a, b]) => (t.includes(a) ? t.split(a).join(b) : t), s)) : body, vars: list };
}

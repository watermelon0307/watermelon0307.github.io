// 介面語言：跟著餘溫的選擇（localStorage 的 warmth.lang，和 os/i18n.js 同一個），沒選過就看瀏覽器。
// 繁體是原文；簡體由餘溫共用的 yw-hans.js 在畫面上轉；日、韓、英查 lang/ 的對照表，查不到的維持原文。
// 只換畫面上顯示的字，存進去的內容不動。
const KEY = 'warmth.lang';
export const LANGS = [{ v: 'zh-Hant', label: '繁體中文' }, { v: 'zh-Hans', label: '简体中文' }, { v: 'ja', label: '日本語' }, { v: 'ko', label: '한국어' }, { v: 'en', label: 'English' }];
const norm = (c) => { const s = String(c || '').trim().toLowerCase(); return /^zh[-_]?(?:hans|cn|sg)|^zh$/.test(s) ? 'zh-Hans' : /^zh/.test(s) ? 'zh-Hant' : /^(?:ja|ko|en)/.exec(s)?.[0] || ''; };
const read = () => { try { return norm(localStorage.getItem(KEY)); } catch { return ''; } };
export const lang = (globalThis.localStorage && read()) || (globalThis.document && (navigator.languages || [navigator.language]).map(norm).find(Boolean)) || 'zh-Hant';
export const locale = { 'zh-Hant': 'zh-TW', 'zh-Hans': 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', en: 'en-US' }[lang];
export const active = lang === 'ja' || lang === 'ko' || lang === 'en';
/** 「日」單獨一個字會被當成星期日；表示「一天」的選項用這個 */
export const DAY = active ? '單日' : '日';
export function setLang(v) { try { localStorage.setItem(KEY, v); } catch { return false; } location.reload(); return true; }
// 在餘溫的設定或別的分頁換了語言：這裡跟著換。內容都已存好，重新整理最乾淨
if (globalThis.document) { document.documentElement.lang = lang === 'zh-Hant' ? 'zh-Hant-TW' : lang; addEventListener('storage', (e) => { if (e.key === KEY && norm(e.newValue) && norm(e.newValue) !== lang) location.reload(); }); }
/** 請 AI 用介面的語言寫。繁體時不用多說 */
export const aiLang = () => (lang === 'zh-Hant' ? '' : `輸出一律使用${{ 'zh-Hans': '簡體中文（大陸用語）', ja: '日文', ko: '韓文', en: '英文' }[lang]}，優先於前面對語言的要求；內容另外指定語言時照指定的。`);

const exact = new Map(), rules = [], cache = new Map(), HAN = /[\u4e00-\u9fff]/, KANA = /[\u3041-\u3096\u30a1-\u30fa\uac00-\ud7af]/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 一行一句：繁中|English|日本語|한국어。{n} 是數字，{0}{1} 是任何文字；英文的 [s] 在數量是 1 時不寫 */
export function addWords(table) {
  const at = { en: 1, ja: 2, ko: 3 }[lang]; if (!at) return;
  for (const line of table.split('\n')) {
    const c = line.replace(/\\n/g, '\n').split('|'), to = c[at]; if (!c[0] || !to) continue;
    if (!/\{\w\}/.test(c[0])) { exact.set(c[0], to); continue; }
    const han = c[0].match(/[\u4e00-\u9fff]/g).length, any = /\{\d\}/.test(c[0]), firm = !any || han > 3 || /「\{/.test(c[0]); if (any && han < 2 && !/「\{/.test(c[0])) continue;
    const names = [], src = c[0].split(/(\{\w\})/).map((p) => { const m = /^\{(\w)\}$/.exec(p); if (!m) return esc(p); names.push(m[1]); return /[n-q]/.test(m[1]) ? '([+-]?[\\d.,:]+)' : '([\\s\\S]+?)'; }).join('');
    rules.push({ re: new RegExp(`^${src}$`), key: c[0].split(/\{\w\}/).sort((a, b) => b.length - a.length)[0], names, to, w: c[0].replace(/\{\w\}/g, '').length, firm });
  }
  rules.sort((a, b) => b.w - a.w); cache.clear();
}
export async function loadLang() { if (active) { const m = await import('../lang/index.mjs'); for (const t of m.default) addWords(t); } }

const D = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: [...'日月火水木金土'], ko: [...'일월화수목금토'] }[lang], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dow = (c) => D['日一二三四五六'.indexOf(c)];
const day = (y, m, d) => (lang === 'en' ? `${M[m - 1]}${d ? ' ' + d : ''}${y ? (d ? ', ' : ' ') + y : ''}` : lang === 'ja' ? `${y ? y + '年' : ''}${m}月${d ? d + '日' : ''}` : `${y ? y + '년 ' : ''}${m}월${d ? ` ${d}일` : ''}`);
const wd = (c) => (lang === 'ja' ? dow(c) + '曜' : lang === 'ko' ? dow(c) + '요일' : dow(c));
const BIG = { en: null, ja: { 萬: '万', 億: '億', 兆: '兆' }, ko: { 萬: '만', 億: '억', 兆: '조' } }[lang];
const DATES = [
  // 圖表軸線的 2.5 萬、只寫日的 14日
  [/^([+\-−]?[^\d\s]{0,3})([\d.,]+) ?([萬億兆])$/, (_, a, n, u) => (BIG ? `${a}${n}${BIG[u]}` : a + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(+n.replace(/,/g, '') * { 萬: 1e4, 億: 1e8, 兆: 1e12 }[u]))],
  [/^(\d{1,2})日$/, (_, d) => ({ en: d, ja: d + '日', ko: d + '일' })[lang]],
  [/^(?:(\d{4}) ?年 ?)?(\d{1,2}) ?月(?: ?(\d{1,2}) ?[日號])?$/, (_, y, m, d) => day(y, +m, d)],
  [/^((?:\d{4}年)?\d{1,2}月\d{1,2}日)( ?[–~～] ?)((?:\d{4}年)?\d{1,2}月\d{1,2}日)$/, (_, a, s, b) => one(a) + s + one(b)],
  [/^(\d{4}) ?年$/, (_, y) => ({ en: y, ja: y + '年', ko: y + '년' })[lang]],
  [/^(?:星期|週)([日一二三四五六])$/, (_, c) => wd(c)],
  [/^(下|上|這)週([日一二三四五六])$/, (_, a, c) => ({ en: { 下: 'Next ', 上: 'Last ', 這: 'This ' }, ja: { 下: '来週の', 上: '先週の', 這: '今週の' }, ko: { 下: '다음 주 ', 上: '지난주 ', 這: '이번 주 ' } })[lang][a] + wd(c)],
  [/^每週([日一二三四五六])((?:、[日一二三四五六])*)$/, (_, a, b) => { const l = [a, ...b.replace(/、/g, '')]; return { en: 'Every ' + l.map(dow).join(', '), ja: `毎週${l.map(dow).join('・')}曜`, ko: `매주 ${l.map(dow).join('·')}요일` }[lang]; }],
  [/^(看|加到)((?:\d{4} ?年 ?)?\d{1,2} ?月(?: ?\d{1,2} ?日)?)$/, (_, a, b) => { const d = one(b); return a === '看' ? { en: `View ${d}`, ja: `${d}を見る`, ko: `${d} 보기` }[lang] : { en: `Add to ${d}`, ja: `${d}に追加`, ko: `${d}에 추가` }[lang]; }],
  [/^(今天|明天|後天|昨天|前天|每天|平日|(?:下|上|這)?週[日一二三四五六]|(?:\d{4}年)?\d{1,2}月\d{1,2}日|每週[日一二三四五六](?:、[日一二三四五六])*) (.+)$/, (_, a, b) => (HAN.test(b) && !KANA.test(b) && b === one(b) ? null : `${one(a)} ${one(b)}`)]
];
const PUNCT = { en: { '・': ' · ', '、': ', ', '，': ', ', '。': '. ', '：': ': ', '；': '; ' }, ja: { '，': '、', '；': '。' }, ko: { '・': ' · ', '、': ', ', '，': ', ', '。': '. ', '：': ': ', '；': '; ' } }[lang] || {};
const END = { en: { '。': '.', '：': ':', '？': '?', '！': '!' }, ja: {}, ko: { '。': '.', '：': ':', '？': '?', '！': '!' } }[lang] || {};
const low = (s, at) => (lang === 'en' && at ? s.replace(/^(?:In (?=\d)|Today\b|Tomorrow\b|Yesterday\b)/, (x) => x.toLowerCase()) : s);   // 句子中間的「In 5 days」不用大寫
const fill = (r, m) => { const v = Object.fromEntries(r.names.map((n, i) => [n, m[i + 1]])); let last = null; return r.to.replace(/\{(\w)\}|\[(\w+)\]/g, (_, n, s, at) => (n ? (/[n-q]/.test(n) ? (last = v[n]) : low(one(v[n] ?? ''), at)) : +(last ?? v.n ?? 2) === 1 ? '' : s)); };
function find(t) {
  const e = exact.get(t); if (e) return e;
  for (const [re, fn] of DATES) { const m = re.exec(t); if (m) { const r = fn(...m); if (r) return r; } }
  const m = /^([\s\S]+?)([。：？！…]+)$/.exec(t), base = m && exact.get(m[1]); if (base) return base + [...m[2]].map((c) => END[c] || c).join('');
  for (const r of rules) if ((r.firm || (t.length < 25 && !(t.includes('、') && !r.key.includes('、')))) && t.includes(r.key)) { const x = r.re.exec(t); if (x) return fill(r, x); }
  return null;
}
// 對照表裡連著句號的句子
const cut = (x, end) => (end === '。' ? exact.get(x.trim() + end)?.replace(/[.。]$/, '') ?? null : null);
// 用標點接起來的：「・」兩邊各自查，查不到的那段多半是使用者的標題，照原樣；句子要每一段都查得到才換，免得半句中文半句英文
function parts(t) {
  for (const [sep, loose] of [[/([・\n　])/, true], [/([。；])/, false], [/([：，])/, false], [/(、)/, false]]) {
    const l = t.split(sep); if (l.length < 3) continue; let hit = 0, miss = 0;
    const out = l.map((x, i) => { if (i % 2) return PUNCT[x] ?? x; if (!HAN.test(x)) return x; const r = cut(x, l[i + 1]) ?? whole(x.trim()); if (r === null) { miss++; return x; } hit++; return r; });
    if (hit && (loose || !miss)) return out.join('').replace(/([.,;]) $/, '$1');
  }
  return null;
}
const kept = new Set();
/** 使用者自己取的名字：只在整個名字剛好是介面用詞時才換，不拿去套句型 */
export const keep = (s) => { if (active && s && !kept.has(s) && HAN.test(s)) { if (kept.size > 5000) kept.clear(); kept.add(s.trim()); cache.delete(s); } return s; };
const whole = (t) => (kept.has(t) ? exact.get(t) ?? null : find(t) ?? parts(t));
const one = (s) => { if (!HAN.test(s)) return s; const t = s.trim(), r = whole(t); return r === null ? s : s.replace(t, () => r); };
/** 換成介面的語言。繁體、簡體時原樣回傳 */
export function tr(s) {
  if (!active || typeof s !== 'string' || !HAN.test(s) || s.length > 400) return s;
  let r = cache.get(s); if (r !== undefined) return r;
  r = KANA.test(s) && !exact.has(s.trim()) ? s : one(s); if (r === s) globalThis.__czMiss?.add(s);
  if (cache.size > 6000) cache.clear(); cache.set(s, r); return r;
}
/** 數字和單位分開排版時的單位：英文照數量變單複數 */
export const unit = (n, u) => (lang === 'en' && u && n != null ? tr(`${n} ${u}`).replace(/^[-+]?[\d.,]+[ ×]*/, '') : u);
const ATTR = ['title', 'placeholder', 'aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'alt', 'label', 'data-ph'];
const prim = (x) => typeof x === 'string' || typeof x === 'number';
// 「今日 」「3」「 次」在樣板裡是三段，語序不同的語言要整句一起換：接成一句放在第一格，後面留空位，子元素的順序就不會變
function kids(l) {
  if (!l.some((x) => typeof x === 'string' ? HAN.test(x) : Array.isArray(x))) return l;
  const out = l.map((x) => (Array.isArray(x) ? kids(x) : x));
  for (let i = 0; i < out.length; i++) { if (!prim(out[i])) continue; let j = i; while (j < out.length && prim(out[j])) j++; const s = out.slice(i, j).join(''); if (HAN.test(s)) { out[i] = tr(s); for (let k = i + 1; k < j; k++) out[k] = null; } i = j - 1; }
  return out;
}
export const wrapH = (h) => (type, props, ...c) => {
  if (typeof type !== 'string') return h(type, props, ...c);
  let p = props; if (p) for (const k of ATTR) if (typeof p[k] === 'string' && HAN.test(p[k])) { if (p === props) p = { ...props }; p[k] = tr(p[k]); }
  // 原樣保留標有 translate=no 的文字，例如交易名稱剛好和介面用語相同。
  return h(type, p, ...(p?.translate==='no'?c:kids(c)));
};

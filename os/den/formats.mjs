// 把別的地方帶來的紀錄讀成一列一列。純函式，沒有畫面（tools/den-test/recognise.test.mjs 直接跑）。
//
//   readFile(檔名, 文字)
//     → { from:'MyAnimeList', rows:[…], list }          已經知道格式：可以直接用。list 只有本站的坑單檔才有（種類、名稱、自訂欄位）
//     → { from:'表格', table, head, map }                試算表：先給人看欄位對不對，再 fromTable(table, map, head)
//     → { from:'文字', text }                            一般文字：交給 parse.mjs 的 readText
//   row＝{ title, alt, cat, sub, topic, series, year, score（0–100）, progress, since, last, times, note, tags, vers, f, said:{ text, state } }
//
// 一定要成立的事：檔案裡寫的狀態只放在 said，不是收藏狀態；要本人按了才算數（recognise.mjs）。
//
// 格式的依據（都是各站公開的樣子；沒有把握的沒有做）：
// · MyAnimeList：個人頁「匯出」的 XML（<myanimelist> 底下一個個 <anime>／<manga>，series_title、my_status、my_score 0–10、my_watched_episodes…）。.gz 由畫面先解開。
// · AniList：GraphQL 的 MediaListCollection（lists[].entries[].media.title）。它的「下載我的資料」只有作品編號、沒有名稱，讀不了，會說清楚。
// · Bangumi：API v0 的收藏（data[].subject.name／name_cn、type 1 想看 2 看過 3 在看 4 擱置 5 拋棄、rate 0–10）。
import { STATES, KINDS, CATS, isState, isKind } from './kinds.mjs';
import { soft } from './works.mjs';
import { MONEY, readMoney } from './money.mjs';

export const LIMIT = 5000;
const oops = (m) => Object.assign(new Error(m), { code: 'LOCAL' });
const int = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) ? n : null; };
const day = (s) => { const m = /^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?/.exec(String(s || '').trim()); if (!m || +m[1] < 1800) return /^\d{4}$/.test(s || '') ? String(s) : null; return +m[2] ? m[1] + '-' + m[2].padStart(2, '0') + (+m[3] ? '-' + m[3].padStart(2, '0') : '') : m[1]; };
/** 評分換成 0–100：看整份最大的那個，判斷是五分、十分還是百分制 */
const scale = (list) => { const top = Math.max(0, ...list.filter((x) => x > 0)); return top <= 5 ? 20 : top <= 10 ? 10 : 1; };

// ---------- 狀態的字 ----------
const WORDS = { 看完: 'done', 看过: 'done', 已看: 'done', 读过: 'done', 玩过: 'done', 听过: 'done', completed: 'done', complete: 'done', finished: 'done', watched: 'done', read: 'done', watching: 'doing', reading: 'doing', playing: 'doing', current: 'doing', 已收: 'done', 预购: 'hold', 愿望: 'want', 已退款: 'out', 在看: 'doing', 在读: 'doing', 在玩: 'doing', 追番中: 'doing', 持续追踪: 'doing',
  'on-hold': 'hold', 'on hold': 'hold', paused: 'hold', 搁置: 'hold', dropped: 'drop', 弃番: 'drop', 弃坑: 'drop', 抛弃: 'drop', 'plan to watch': 'want', 'plan to read': 'want', planning: 'want', planned: 'want', 待看: 'want', 想看: 'want', 想读: 'want', 想玩: 'want', 重刷: 'again', 二刷: 'again', rewatching: 'again', rereading: 'again', repeating: 'again' };
const BY = new Map(); for (const [k, n] of STATES) BY.set(soft(n), k); for (const K of KINDS) for (const [k, n] of Object.entries(K.say)) if (!BY.has(soft(n))) BY.set(soft(n), k); for (const [n, k] of Object.entries(WORDS)) BY.set(soft(n), k);
/** 狀態的字 → 代碼；認不得就是 null */
export const readState = (s) => { const t = soft(String(s || '').trim()); return !t ? null : isState(t) ? t : BY.get(t) || null; };
const saying = (text, state = readState(text)) => (text && state !== 'wait' ? { text: String(text).trim().slice(0, 20), state } : null);

// ---------- 試算表 ----------
/** 一格。試算表會把 = + - @ 開頭的當公式跑，前面加一個 '；真的負數不用 */
const cell = (x) => { let s = x == null ? '' : Array.isArray(x) ? x.join('、') : String(x); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
/** 一列一列 → 試算表打得開的 CSV（開頭的 BOM 讓中文不會變亂碼） */
export const csv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
export function parseCSV(text) {
  const s = text.replace(/^\ufeff/, ''), first = s.slice(0, 4000).split('\n')[0], d = [',', '\t', ';', '|'].sort((a, b) => first.split(b).length - first.split(a).length)[0], out = []; let r = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === d) { r.push(c); c = ''; } else if (x === '\n') { r.push(c.replace(/\r$/, '')); out.push(r); r = []; c = ''; } else c += x;
  }
  if (c || r.length) { r.push(c.replace(/\r$/, '')); out.push(r); }
  return out.filter((x) => x.some((y) => y.trim())).map((x) => x.map((y) => y.trim().replace(/^'(?=[=+\-@])/, '')));
}
/** 可以對的欄位：[代碼, 給人看的名稱, 常見的欄名] */
export const FIELDS = [['title', '名稱', ['名稱', '作品', '作品名稱', '作品名', '片名', '標題', '中文名', '中文名稱', '動畫', '番名', 'title', 'name', 'anime', 'series_title', 'タイトル', '作品タイトル']], ['alt', '別名', ['別名', '原名', '日文名', '日文', 'alternative title', 'english', 'japanese', 'original title', '原題']], ['state', '狀態', ['狀態', '收藏狀態', '觀看狀態', 'status', 'state', 'my_status', '状態', 'ステータス']], ['score', '評分', ['評分', '分數', '我的評分', 'score', 'rating', 'my_score', 'rate', '評価', '点数']], ['year', '年份', ['年份', '年', '年代', '上映年份', 'year', '放送年']],
  ['n', '進度', ['進度', '集數', '看到第幾集', '已看集數', 'episode', 'episodes watched', 'progress', '話数']], ['of', '總集數', ['全部', '總集數', '總話數', 'episodes', 'total episodes']], ['cat', '分類', ['分類', '大類', '類別', 'category', 'media type']], ['sub', '類型', ['類型', 'type', 'format']], ['topic', '題材', ['題材', 'genre', 'genres']], ['series', '系列', ['系列', 'series', 'franchise']], ['times', '次數', ['次數', '觀看次數', 'times', 'rewatches']], ['since', '開始日期', ['入坑日期', '開始日期', '購買日', '購買日期', 'started', 'start date', 'start_date']], ['last', '看完日期', ['看完日期', '完成日期', '觀看日期', '日期', 'finished', 'finish date', 'completed date', 'date', 'watched date']], ['note', '短評', ['短評', '備註', '感想', '心得', '評論', 'comment', 'comments', 'note', 'notes', 'review']], ['tags', '標籤', ['標籤', 'tags', 'tag']], ['unit', '單位', ['單位', 'unit']]];
const HEAD = new Map(FIELDS.flatMap(([k, , names]) => names.map((n) => [soft(n), k])));
const ALSO = { cost: ['單價', 'price'], num: ['件數', 'quantity', 'qty'], place: ['放在', '位置'] }, GOODS = [['topic', '作品', ['作品']], ['since', '購買日', ['購買日']], ['x.who', '推角', ['推角', '角色', 'character']], ['x.cur', '幣別', ['幣別', '貨幣', 'currency'], 'cur'], ['x.ship', '運費', ['運費', 'shipping'], 'number'], ['x.back', '退款與轉讓', ['退款與轉讓', '退款'], 'number'], ['x.from', '來源', ['來源']]];
/** 這份坑單自己的欄位也對得進去：[代碼, 名稱, 常見的欄名, 種類]。圖片不在檔案裡；周邊多了幣別、運費、退款這幾樣 */
export const ownFields = (kind, fields = []) => [...fields.filter((f) => f.type !== 'image').map((f) => ['f.' + f.id, f.name, [f.name, ...(kind === 'goods' ? ALSO[f.id] || [] : [])], f.type]), ...(kind === 'goods' ? GOODS : [])];
const CUR = new Map(Object.entries(MONEY).flatMap(([k, m]) => [k, m[0], m[1]].map((n) => [soft(n), k])));
const readOwn = (s, type) => (!s ? null : type === 'number' ? ((n) => (Number.isFinite(n) ? n : null))(readMoney(s) ?? NaN) : type === 'check' ? /^(是|有|v|✓|○|true|yes|1)$/i.test(s) || null : type === 'date' ? day(s) : type === 'stars' ? Math.min(5, Math.max(0, Math.round(parseFloat(s) || 0))) || null : type === 'cur' ? CUR.get(soft(s)) || null : s.slice(0, 1000));
/** 猜每個欄位在第幾欄。more＝這份坑單自己的欄位。回傳 { head:第一列是不是欄名, map:{ title:0, … } }；連名稱都猜不出來就挑字最多的那一欄 */
export function columns(table, more = []) {
  const first = table[0] || [], map = {}, own = new Map(more.flatMap(([k, , names]) => names.map((n) => [soft(n), k]))); first.forEach((x, i) => { const k = [HEAD.get(soft(x)), own.get(soft(x))].find((y) => y && map[y] == null); if (k) map[k] = i; });
  // 欄名看不懂的，看裡面的字：狀態的字很多就是狀態、都是 19xx／20xx 就是年份。評分不猜（可能是集數）
  const guess = (body, used, all) => { const wide = Math.max(0, ...body.map((r) => r.length)), look = Array.from({ length: wide }, (_, i) => { const v = body.map((r) => r[i] || '').filter(Boolean); return { i, v, text: v.filter((x) => !/^[\d\s./\-:%]+$/.test(x) && !readState(x)).length, kinds: new Set(v).size, st: v.filter((x) => readState(x)).length, yr: v.filter((x) => /^(18|19|20)\d\d$/.test(x)).length, num: v.filter((x) => /^\d{1,3}(\.\d)?$/.test(x)).length }; });
    if (used.title == null) used.title = [...look].filter((c) => !Object.values(used).includes(c.i)).sort((a, b) => b.text * b.kinds - a.text * a.kinds)[0]?.i ?? 0;
    for (const c of look) { if (!c.v.length || Object.values(used).includes(c.i)) continue; const most = c.v.length * .6; if (used.state == null && c.st >= most) used.state = c.i; else if (used.year == null && c.yr >= most) used.year = c.i; else if (all && used.score == null && c.num >= most) used.score = c.i; } return used; };
  let head = map.title != null || Object.keys(map).length >= 2;
  if (!head && table.length > 2) { const m = guess(table.slice(1, 80), {}, true), odd = (k, ok) => m[k] != null && first[m[k]] && !ok(first[m[k]]); if (odd('state', readState) || odd('year', (x) => /\d/.test(x)) || odd('score', (x) => /\d/.test(x))) head = true; }   // 欄名都不認得，但「狀態、年份、評分」那一欄的第一格明顯不是資料
  return { head, map: guess(table.slice(head ? 1 : 0, 80), head ? map : {}, !head) };
}
export function fromTable(table, map, head = true, more = []) {
  const body = table.slice(head ? 1 : 0, LIMIT + 1), get = (r, k) => (map[k] == null ? '' : r[map[k]] || ''), k = scale(body.map((r) => parseFloat(get(r, 'score')))), cut = (s) => s.split(/[、,，;；|/]/).map((x) => x.trim()).filter(Boolean);
  return body.filter((r) => get(r, 'title')).map((r) => {
    const n = int(get(r, 'n')), of = int(get(r, 'of') || (/\/\s*(\d+)/.exec(get(r, 'n')) || [])[1]), sc = parseFloat(get(r, 'score')), y = /(?:18|19|20)\d\d/.exec(get(r, 'year')), st = get(r, 'state'), c = soft(get(r, 'cat'));
    return clean({ title: get(r, 'title'), alt: cut(get(r, 'alt')), cat: CATS.find((x) => x[0] === c || soft(x[1]) === c)?.[0], sub: get(r, 'sub'), topic: get(r, 'topic'), series: get(r, 'series'), year: y && +y[0], score: sc > 0 ? Math.min(100, Math.round(sc * k)) : null, progress: n > 0 || of > 0 ? { n: n || 0, of: of || 0, unit: get(r, 'unit') || '集' } : null, times: int(get(r, 'times')) || null, since: day(get(r, 'since')), last: day(get(r, 'last')), note: get(r, 'note'), tags: cut(get(r, 'tags')), said: saying(st), 'x.ret': st === '已退款' ? 1 : null, ...Object.fromEntries(more.filter(([k]) => /^[fx]\./.test(k)).map(([k, , , type]) => [k, readOwn(get(r, k), type)])) });
  });
}
const clean = (o) => { const x = {}; for (const [k, v] of Object.entries(o)) if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) x[k] = v; return x; };

// ---------- MyAnimeList ----------
const decode = (s) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) || 32)));
/** 不用 DOMParser：只拿這幾個標籤裡的字，檔案裡寫什麼都不會被當成網頁 */
const tagIn = (s, name) => { const a = s.indexOf('<' + name + '>'); if (a < 0) return ''; const b = s.indexOf('</' + name + '>', a); if (b < 0) return ''; const x = s.slice(a + name.length + 2, b).trim(), m = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(x); return (m ? m[1] : decode(x)).trim(); };
const MALCAT = { movie: 'film', novel: 'novel', 'light novel': 'novel' }, MALSUB = { tv: 'TV', ova: 'OVA', ona: 'Web動畫', manhwa: '韓漫', manhua: '國漫' };
function fromMAL(text) {
  const rows = [];
  for (const [block, kind, title, type, n, of] of [...['anime', 'manga'].flatMap((k) => [...text.matchAll(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>', 'g'))].map((m) => [m[1], k, ...(k === 'anime' ? ['series_title', 'series_type', 'my_watched_episodes', 'series_episodes'] : ['manga_title', 'series_type', 'my_read_chapters', 'manga_chapters'])]))]) {
    const t = tagIn(block, title); if (!t || rows.length >= LIMIT) continue; const ty = tagIn(block, type).toLowerCase(), st = tagIn(block, 'my_status'), a = int(tagIn(block, n)) || 0, b = int(tagIn(block, of)) || 0, s = int(tagIn(block, 'my_score')) || 0, again = int(tagIn(block, 'my_times_watched') || tagIn(block, 'my_times_read')) || 0, state = readState(st);
    rows.push(clean({ title: t, cat: MALCAT[ty] || kind, sub: MALSUB[ty], score: s * 10 || null, progress: a || b ? { n: a, of: b, unit: kind === 'manga' ? '話' : '集' } : null, since: day(tagIn(block, 'my_start_date')), last: day(tagIn(block, 'my_finish_date')), times: state === 'done' ? again + 1 : again || null, note: tagIn(block, 'my_comments').slice(0, 1000), tags: tagIn(block, 'my_tags').split(',').map((x) => x.trim()).filter(Boolean), said: saying(st, state) }));
  }
  return rows;
}

// ---------- JSON ----------
const KEEP = ['title', 'alt', 'cat', 'sub', 'topic', 'series', 'year', 'vers', 'since', 'last', 'times', 'progress', 'score', 'note', 'tags', 'hide'];
/** 周邊的幣別、運費、退款，推角的成員、紀念日、歷史：跟著坑單檔案走（圖片不放進檔案） */
export const MORE = { goods: ['cur', 'ship', 'back', 'ret', 'who', 'from', 'shop', 'due', 'at', 'mm'], oshi: ['k', 'c', 'f', 'mem', 'pair', 'days', 'hist'] };
function ours(j) {
  const rows = []; for (const i of j.items.slice(0, LIMIT)) {
    if (!i || typeof i.title !== 'string' || !i.title.trim()) continue; const o = {}; for (const k of KEEP) if (i[k] != null) o[k] = i[k]; for (const k of ['alt', 'tags', 'vers']) if (o[k] && !Array.isArray(o[k])) delete o[k];
    if (o.vers) o.vers = o.vers.filter((v) => v && typeof v === 'object'); if (o.progress && typeof o.progress !== 'object') delete o.progress; if (i.f && typeof i.f === 'object') o.f = Object.fromEntries(Object.entries(i.f).filter(([k]) => /^[a-z0-9]{1,16}$/.test(k)));
    if (i.x && typeof i.x === 'object') for (const k of MORE[j.list?.kind] || []) if (i.x[k] != null && JSON.stringify(i.x[k]).length < 7000) o['x.' + k] = i.x[k];
    const st = readState(i.state); if (st && st !== 'wait') o.said = { text: '', state: st }; rows.push(o);
  }
  const l = j.list && isKind(j.list.kind) ? { kind: j.list.kind, title: String(j.list.title || '').slice(0, 40), note: String(j.list.note || '').slice(0, 300), rate: ['five', 'ten', 'off'].includes(j.list.rate) ? j.list.rate : 'five', fields: (Array.isArray(j.list.fields) ? j.list.fields : []).filter((f) => f && /^[a-z0-9]{1,16}$/.test(f.id) && typeof f.name === 'string').slice(0, 30) } : null;
  return { from: '坑單檔案', rows, list: l };
}
const ymd = (d) => (d?.year ? day([d.year, d.month || 0, d.day || 0].join('-')) : null), ANICAT = { MOVIE: 'film', NOVEL: 'novel' }, ANISUB = { TV: 'TV', TV_SHORT: 'TV', OVA: 'OVA', ONA: 'Web動畫' };
function fromAniList(lists) {
  const seen = new Set(), e = lists.flatMap((l) => l?.entries || []).filter((x) => { const t = x?.media?.title; if (!t) return false; const k = x.media.id ?? JSON.stringify(t); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, LIMIT), k = scale(e.map((x) => +x.score));
  return e.map((x) => { const t = x.media.title, names = [t.native, t.english, t.romaji, t.userPreferred].filter((s) => typeof s === 'string' && s), manga = x.media.type === 'MANGA' || ['MANGA', 'NOVEL', 'ONE_SHOT'].includes(x.media.format), of = x.media.episodes || x.media.chapters || 0; return clean({ title: names[0], alt: [...new Set(names.slice(1))], cat: ANICAT[x.media.format] || (manga ? 'manga' : 'anime'), sub: ANISUB[x.media.format], year: x.media.seasonYear || x.media.startDate?.year, score: +x.score > 0 ? Math.min(100, Math.round(x.score * k)) : null, progress: x.progress || of ? { n: x.progress || 0, of, unit: manga ? '話' : '集' } : null, times: x.status === 'COMPLETED' ? (x.repeat || 0) + 1 : null, since: ymd(x.startedAt), last: ymd(x.completedAt), note: typeof x.notes === 'string' ? x.notes.slice(0, 1000) : null, said: saying(x.status) }); });
}
const BGM = { 1: ['想看', 'want'], 2: ['看過', 'done'], 3: ['在看', 'doing'], 4: ['擱置', 'hold'], 5: ['拋棄', 'drop'] }, BGMCAT = { 1: 'manga', 2: 'anime', 3: 'project', 4: 'game', 6: 'live' };
const fromBangumi = (list) => list.filter((x) => x?.subject && (x.subject.name || x.subject.name_cn)).slice(0, LIMIT).map((x) => { const s = x.subject, st = BGM[x.type], of = s.eps || 0; return clean({ title: s.name_cn || s.name, alt: s.name_cn && s.name && s.name !== s.name_cn ? [s.name] : [], cat: BGMCAT[x.subject_type ?? s.type], year: int(String(s.date || '').slice(0, 4)), score: x.rate > 0 ? x.rate * 10 : null, progress: x.ep_status || of ? { n: x.ep_status || 0, of, unit: '集' } : null, note: typeof x.comment === 'string' ? x.comment.slice(0, 1000) : null, tags: (Array.isArray(x.tags) ? x.tags : []).filter((t) => typeof t === 'string'), said: st && { text: st[0], state: st[1] } }); });

function readJSON(text) {
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, '')); } catch { throw oops('這個 JSON 檔讀不出來，可能沒有下載完整。'); }
  if (j?.app === 'WARMTH' && j.kind === 'den-list' && Array.isArray(j.items)) return ours(j);
  const col = j?.data?.MediaListCollection || j?.MediaListCollection, lists = col ? [].concat(col).flatMap((c) => c.lists || []) : Array.isArray(j?.lists) && j.lists.some((l) => l?.entries) ? j.lists : null;
  if (lists) { const rows = fromAniList(lists); if (rows.length) return { from: 'AniList', rows }; }
  if (Array.isArray(j?.lists) && j.lists.some((l) => l?.series_id)) throw oops('AniList 的「下載我的資料」只有編號，沒有作品名稱。請改用清單頁複製名稱再貼上。');
  const data = Array.isArray(j) ? j : j?.data ?? j?.items ?? j?.list ?? j?.anime; if (Array.isArray(data) && data.some((x) => x?.subject)) return { from: 'Bangumi', rows: fromBangumi(data) };
  if (!Array.isArray(data)) throw oops('這個檔案裡沒有作品清單。');
  if (data.every((x) => typeof x === 'string')) return { from: 'JSON', rows: data.slice(0, LIMIT).filter((x) => x.trim()).map((title) => ({ title })) };
  // 別人的 JSON：當成一張表，讓人對欄位
  const keys = [...new Set(data.slice(0, 200).flatMap((x) => (x && typeof x === 'object' ? Object.keys(x) : [])))].slice(0, 40), cell = (x) => (x == null ? '' : Array.isArray(x) ? x.filter((y) => typeof y !== 'object').join('、') : typeof x === 'object' ? '' : String(x));
  const table = [keys, ...data.slice(0, LIMIT).filter((x) => x && typeof x === 'object').map((x) => keys.map((k) => cell(x[k])))]; if (table.length < 2) throw oops('這個檔案裡沒有作品清單。');
  return { from: 'JSON', table, ...columns(table), head: true };
}
export function readFile(name, text) {
  const t = String(text ?? ''), start = t.slice(0, 600).trimStart();
  if (/<myanimelist>/i.test(t.slice(0, 4000))) { const rows = fromMAL(t); if (!rows.length) throw oops('這個 MyAnimeList 檔案裡沒有作品。'); return { from: 'MyAnimeList', rows }; }
  if (/\.xml$/i.test(name) || start.startsWith('<?xml')) throw oops('這種 XML 還讀不懂。目前可以讀 MyAnimeList 的匯出檔。');
  if (/\.json$/i.test(name) || /^\ufeff?[[{]/.test(start)) return readJSON(t);
  if (/\.(csv|tsv)$/i.test(name) || (/\t/.test(start) && start.split('\n')[0].split('\t').length > 1)) { const table = parseCSV(t); if (!table.length) throw oops('這個檔案是空的。'); const c = columns(table); if (table.some((r) => r.length > 1) || c.head) return { from: '表格', table, ...c }; return { from: '文字', text: table.map((r) => r[0]).join('\n') }; }
  if (!t.trim()) throw oops('這個檔案是空的。'); return { from: '文字', text: t };
}

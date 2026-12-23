// 從別的網站搬過來：豆瓣、Goodreads、Letterboxd 的 CSV，MyAnimeList 的 XML。看欄位名稱就知道是哪一家，看不懂的試著猜。
// 純函式：readExport(檔名, 文字) → { from, name, part, rows:[要收的], skipped }
import { csvToJson } from '../../calc/data.mjs';

const day = (v) => { const m = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(String(v || '')); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null; }, year = (v) => { const m = /(18|19|20)\d\d/.exec(String(v || '')); return m ? +m[0] : null; };
const star5 = (v) => { const n = parseFloat(String(v ?? '')); return n > 0 && n <= 5 ? Math.round(n * 20) : null; }, words = (v) => String(v || '').split(/[,，/;；\s]+/).map((x) => x.trim()).filter(Boolean), clean = (v) => String(v ?? '').replace(/^="?|"$/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
const pick = (r, ...names) => { for (const n of names) for (const k of Object.keys(r)) if (k.replace(/^\ufeff/, '').trim().toLowerCase() === n.toLowerCase() && clean(r[k])) return clean(r[k]); return ''; };
const DOUBAN = { 想看: 'want', 在看: 'doing', 看过: 'done', 看過: 'done', 想读: 'want', 在读: 'doing', 读过: 'done', 讀過: 'done', 想听: 'want', 在听: 'doing', 听过: 'done', 想玩: 'want', 在玩: 'doing', 玩过: 'done' };

const goodreads = (r) => { const s = pick(r, 'Exclusive Shelf'), done = day(pick(r, 'Date Read')), state = { read: 'done', 'currently-reading': 'doing', 'to-read': 'want' }[s] || (done ? 'done' : 'want'), total = +pick(r, 'Number of Pages') || null; return { title: pick(r, 'Title'), creator: pick(r, 'Author'), year: year(pick(r, 'Original Publication Year', 'Year Published')), isbn: pick(r, 'ISBN13', 'ISBN'), total, state, doneAt: done, score: star5(pick(r, 'My Rating')), review: pick(r, 'My Review'), tags: words(pick(r, 'Bookshelves')).filter((t) => !/^(read|to-read|currently-reading)$/.test(t)) }; };
const letterboxd = (r, name) => { const rating = star5(pick(r, 'Rating')), seen = day(pick(r, 'Watched Date')), logged = day(pick(r, 'Date')), wish = /watchlist/i.test(name); return { title: pick(r, 'Name'), year: year(pick(r, 'Year')), url: pick(r, 'Letterboxd URI'), state: wish ? 'want' : 'done', ...(wish ? {} : { doneAt: seen || logged }), score: rating, review: pick(r, 'Review'), tags: words(pick(r, 'Tags')) }; };
const douban = (r) => { const at = day(pick(r, '打分日期', '标记日期', '創建時間', '创建时间', '日期')), says = DOUBAN[pick(r, '状态', '狀態', '标签状态')], score = star5(pick(r, '个人评分', '個人評分', '评分', '我的评分', '評分')); return { title: pick(r, '标题', '標題', '片名', '书名', '書名', '名称').split(/\s\/\s/)[0], creator: pick(r, '作者', '导演', '導演', '表演者', '音乐人'), year: year(pick(r, '上映日期', '出版日期', '出版年', '年份', '发行日期')), url: pick(r, '条目链接', '條目連結', '链接', '豆瓣链接'), state: says || (at || score ? 'done' : 'want'), doneAt: says && says !== 'done' ? undefined : at, score, review: pick(r, '我的短评', '我的短評', '短评', '评论', '评语'), tags: words(pick(r, '标签', '標籤', '我的标签')) }; };
const guess = (r) => { const raw = pick(r, '評分', '分數', 'score', 'rating', '我的評分'), n = parseFloat(raw), score = n > 0 ? (n <= 5 ? n * 20 : n <= 10 ? n * 10 : n <= 100 ? n : null) : null, done = day(pick(r, '看完', '日期', '完成日期', '讀完', 'date', 'finished', 'completed')), s = pick(r, '狀態', 'status', 'state'); return { title: pick(r, '名稱', '標題', '書名', '片名', '作品', 'title', 'name', '遊戲', '專輯'), creator: pick(r, '作者', '導演', '演出者', '歌手', '開發', 'author', 'director', 'artist', 'creator'), year: year(pick(r, '年份', '年', 'year', '出版年')), url: pick(r, '網址', '連結', 'url', 'link'), total: +pick(r, '總集數', '集數', '頁數', 'episodes', 'pages') || null, state: /想|待|want|plan|todo|to-/i.test(s) ? 'want' : /在|中|doing|watching|reading|playing/i.test(s) ? 'doing' : /棄|放棄|drop/i.test(s) ? 'drop' : done || score || /完|過|done|read|completed/i.test(s) ? 'done' : 'want', doneAt: done, score, review: pick(r, '心得', '評論', '備註', 'review', 'note', 'notes'), tags: words(pick(r, '標籤', 'tags')) }; };

function mal(text) {
  const tag = (s, n) => { const m = new RegExp(`<${n}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${n}>`).exec(s); return (m?.[1] ?? m?.[2] ?? '').trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"'); }, manga = /<manga>/.test(text), name = manga ? 'manga' : 'anime', date = (v) => (/^0000/.test(v) ? null : day(v));
  const STATE = { Completed: 'done', Watching: 'doing', Reading: 'doing', 'Plan to Watch': 'want', 'Plan to Read': 'want', 'On-Hold': 'pause', Dropped: 'drop', 1: 'doing', 2: 'done', 3: 'pause', 4: 'drop', 6: 'want' };
  const rows = [...text.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'g'))].map(([, s]) => ({ title: tag(s, manga ? 'manga_title' : 'series_title'), total: +tag(s, manga ? 'manga_chapters' : 'series_episodes') || null, at: +tag(s, manga ? 'my_read_chapters' : 'my_watched_episodes') || 0, startedAt: date(tag(s, 'my_start_date')), doneAt: date(tag(s, 'my_finish_date')), score: +tag(s, 'my_score') ? +tag(s, 'my_score') * 10 : null, state: STATE[tag(s, 'my_status')] || 'want', review: tag(s, 'my_comments'), tags: words(tag(s, 'my_tags')) }));
  return { from: 'mal', name: 'MyAnimeList', part: manga ? 'comic' : 'anime', rows };
}
const doubanPart = (name, keys) => (/book|书|書|读|讀/i.test(name) || keys.some((k) => /作者|出版/.test(k)) ? 'book' : /music|音乐|音樂|听/i.test(name) || keys.some((k) => /表演者/.test(k)) ? 'music' : /game|游戏|遊戲|玩/i.test(name) ? 'game' : 'movie');

export function readExport(name, text) {
  const t = String(text || '').replace(/^\ufeff/, ''); let got;
  if (/<myanimelist>/i.test(t)) got = mal(t);
  else {
    if (/^\s*[<{]/.test(t)) throw new Error('這個檔案不是 CSV，看看是不是選錯了。'); const all = csvToJson(t, { typed: false }), list = Array.isArray(all) ? all : all.rows || all.data || [], keys = Object.keys(list[0] || {}).map((k) => k.replace(/^\ufeff/, '').trim());
    if (!list.length) throw new Error('檔案裡沒有資料。'); const has = (...k) => k.every((x) => keys.includes(x));
    if (has('Exclusive Shelf') || has('Title', 'My Rating')) got = { from: 'goodreads', name: 'Goodreads', part: 'book', rows: list.map(goodreads) }; else if (has('Name', 'Letterboxd URI')) got = { from: 'letterboxd', name: 'Letterboxd', part: 'movie', rows: list.map((r) => letterboxd(r, name)) };
    else if (keys.some((k) => /个人评分|打分日期|条目链接|我的短评|豆瓣/.test(k))) got = { from: 'douban', name: '豆瓣', part: doubanPart(name, keys), rows: list.map(douban) }; else got = { from: 'other', name: '一般的表格', part: null, rows: list.map(guess) };
  }
  const seen = new Set(), rows = []; let skipped = 0;
  for (const r of got.rows) { const title = String(r.title || '').trim(), key = title.toLowerCase() + '|' + (r.year || ''); if (!title) { skipped++; continue; } if (seen.has(key)) { const old = rows.find((x) => x.title === title && (x.year || '') === (r.year || '')); if (old && r.state === 'done' && r.doneAt) { old.times = [...(old.times || []), { id: 'i' + (old.times?.length || 0), date: r.doneAt, note: '' }]; } skipped++; continue; } seen.add(key); rows.push(Object.fromEntries(Object.entries({ ...r, title }).filter(([k, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, v]))); }
  if (!rows.length) throw new Error('找不到作品名稱那一欄。第一列要有「名稱」或 title。'); return { ...got, rows, skipped };
}
/** .gz（MyAnimeList 給的就是）先解開 */
export async function textOfFile(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer()); if (head[0] === 0x1f && head[1] === 0x8b) { if (typeof DecompressionStream === 'undefined') throw new Error('這個瀏覽器解不開 .gz，先在電腦上解壓縮再放進來。'); return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
  const b = await file.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('gb18030').decode(b); }
}

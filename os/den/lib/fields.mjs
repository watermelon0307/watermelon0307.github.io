// 表格和匯出檔的欄位：先看欄名，沒有欄名就看每一格長什麼樣子。中文（繁簡）、日文、英文的欄名都認得。
import { stateOf, kindOf, dayOf, rateOf, clean, word, toNum, GENRES } from './words.mjs';
import { unitOf } from './base.mjs';

const slim = (s) => word(s).replace(/[\s_\-.:/()[\]'’"*#]+/g, '');
const names = (s) => s.split('|').map(slim);
// 名字的欄位照優先順序：有中文名就用中文名，另一個放別名
const COLS = {
  cn: names('中文名|中文標題|中文名稱|name cn|title cn|chinese title|譯名'),
  title: names('標題|名稱|作品|作品名|作品名稱|片名|書名|劇名|番名|番劇|動畫|動畫名|動畫名稱|漫畫|漫畫名|電影|電影名|影集|小說|遊戲|遊戲名|遊戲名稱|曲名|專輯|名字|title|name|anime|manga|movie|show|book|game|series|series title|manga title|media title|tv show name|anime title|title english|title user preferred|user preferred|タイトル|作品タイトル'),
  alt: names('原名|別名|別稱|又名|日文名|日文標題|英文名|英文標題|原文名|原文標題|外文名|original title|original name|alternate titles|alternative title|title romaji|title native|romaji|native|aka|原題|other names'),
  kind: names('類型|類別|分類|種類|媒體|媒介|作品類型|條目類型|type|kind|category|media|media type|title type|series type|format|subject type|ジャンル種別'),
  state: names('狀態|觀看狀態|閱讀狀態|收藏狀態|收藏類型|進度狀態|status|state|my status|watch status|read status|exclusive shelf|shelf|list|list name|ステータス|状況'),
  progress: names('進度|觀看進度|閱讀進度|目前進度|目前集數|看到|看到第幾集|已看|已看集數|看過話數|已看話數|progress|current|watched episodes|episodes watched|episodes seen|ep status|my watched episodes|chapters read|current episode|視聴済み話数'),
  total: names('總集數|集數|總話數|話數|全集數|總數|總進度|章節數|總章數|episodes|total episodes|episode count|series episodes|total|eps|chapters|total chapters|話数|全話数'),
  pages: names('頁數|總頁數|number of pages|pages|page count|ページ数'), hours: names('時數|遊玩時數|遊戲時數|遊玩時間|hours|hours played|playtime|play time|プレイ時間'),
  rating: names('我的評分|評分|個人評分|打分|分數|星等|星級|我的評價|評價|rating|score|my rating|my score|your rating|user rating|star rating|stars|評価|点数'),
  finished: names('看完日期|看完時間|完成日期|完成時間|完結日期|結束日期|讀完日期|日期|時間|打分日期|標記日期|標記時間|觀看日期|觀看時間|收藏日期|收藏時間|創建時間|更新時間|date|date finished|finish date|finished|finished at|finished date|date read|last date read|watched date|date watched|date rated|rated at|watched at|last watched at|completed|completed at|completed date|end date|updated at|my finish date|観終わった日|読了日|視聴日'),
  started: names('開始日期|開始時間|入坑日期|開始|start date|started|started at|date started|my start date|開始日'),
  added: names('加入日期|加入時間|新增日期|added|date added|added at|created at|listed at|追加日'),
  year: names('年份|年|上映年份|上映日期|上映年|首播年份|首播日期|發行年份|發行日期|出版年|出版年份|出版日期|放送日期|year|release year|released|release date|air date|original publication year|year published|公開年|発売日'),
  creator: names('作者|導演|原作|監督|製作|製作公司|動畫公司|作家|歌手|藝人|開發商|作者/導演|creator|author|authors|director|directors|artist|artists|studio|studios|developer|著者'),
  tags: names('標籤|我的標籤|題材|風格|tags|my tags|genres|genre|bookshelves|labels|ジャンル|タグ'),
  say: names('短評|我的短評|評語|心得|感想|備註|評論|吐槽|簡評|筆記|note|notes|my notes|comment|comments|my comments|review|my review|memo|コメント|メモ'),
  link: names('連結|鏈接|網址|地址|條目連結|條目鏈接|url|uri|link|letterboxd uri|リンク'), again: names('重看|重看次數|重刷|幾刷|次數|rewatch count|rewatches|repeat|times watched|times rewatched|my times watched|my times read'), reads: names('read count|plays|play count|觀看次數|閱讀次數'),
  season: names('season|season number|季|第幾季|季數'), private: names('私密|隱藏|private|visibility|可見性'),
};
const FIND = new Map(); for (const [k, list] of Object.entries(COLS)) for (const n of list) if (!FIND.has(n)) FIND.set(n, k);
/** 一列欄名 → { title: 0, state: 3, … }；不像欄名就是 null */
export function header(cells) {
  const at = {}; let hit = 0; cells.forEach((c, i) => { const k = FIND.get(slim(clean(c))); if (k) { hit++; at[k] ??= i; } });
  if (at.cn !== undefined) { if (at.title !== undefined) at.alt ??= at.title; at.title = at.cn; } delete at.cn; if (at.title === undefined && at.alt !== undefined) { at.title = at.alt; delete at.alt; }
  return at.title !== undefined && (hit > 1 || cells.length === 1) && hit >= Math.min(2, cells.length) ? at : null;
}
const share = (cells, ok) => { const has = cells.filter((c) => c.trim()); return has.length ? has.filter(ok).length / has.length : 0; };
/** 沒有欄名：看整欄的內容猜。至少要認得出名字，再加一欄別的 */
export function guess(rows) {
  const n = Math.max(...rows.map((r) => r.length)), at = {}, cols = Array.from({ length: n }, (_, i) => rows.map((r) => clean(r[i] || '')));
  cols.forEach((c, i) => {
    const num = share(c, (x) => /^\s*\d+(\.\d+)?\s*$/.test(x)), top = Math.max(0, ...c.map((x) => +x || 0));
    if (share(c, (x) => /^\s*(?:ep?\s*|第)?\d+(?:\.\d)?\s*(?:集|話|话)?\s*[/／]\s*(?:\d+|\?|-+)\s*(?:集|話|话)?\s*$/i.test(x)) > 0.6 && share(c, (x) => /\/\s*(?:10|5|100)\s*$/.test(x)) < 0.9) at.progress ??= i;
    else if (share(c, (x) => /^\s*[★⭐☆½]+\s*$/.test(x) || /^\s*\d+(\.\d)?\s*(?:\/\s*(?:10|5|100)|分|星)\s*$/.test(x)) > 0.6 || (num > 0.8 && top <= 10 && top >= 5 && new Set(c.filter(Boolean)).size > 1 && !c.every((x, j) => +x === +c[0] + j))) at.rating ??= i;
    else if (share(c, (x) => /\d{4}/.test(x) && x.trim().length > 4 && !!dayOf(x)) > 0.6) at.finished ??= i; else if (num > 0.8 && c.every((x) => !x.trim() || (+x > 1900 && +x < 2100))) at.year ??= i;
    else if (num < 0.4 && share(c, (x) => [...x.trim()].length <= 14 && !!stateOf(x)) > 0.7) at.state ??= i; else if (num < 0.4 && share(c, (x) => [...x.trim()].length <= 10 && !!kindOf(x)) > 0.7) at.kind ??= i;
  });
  const used = new Set(Object.values(at)); let best = -1; cols.forEach((c, i) => { if (used.has(i) || best >= 0) return; if (share(c, (x) => /[a-z\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/i.test(x)) > 0.7) best = i; });
  if (best < 0 || !used.size) return null; at.title = best; return at;
}
/** 貼上的是不是表格（從試算表、Notion、Markdown 複製的）：回 { head, rows }，不是就 null */
export function grid(lines) {
  const has = lines.filter((l) => l.trim()); if (has.length < 2) return null;
  const tab = has.filter((l) => l.includes('\t')), pipe = has.filter((l) => (l.match(/\|/g) || []).length > 1 || /^\s*\|.*\|\s*$/.test(l)); let cells;
  if (tab.length >= has.length * 0.7) cells = has.map((l) => l.split('\t')); else if (pipe.length >= has.length * 0.7 && pipe.length > 1) cells = has.map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); else return null;
  cells = cells.filter((r) => !r.every((c) => /^\s*:?-*:?\s*$/.test(c))); if (cells.length < 2) return null;
  const head = header(cells[0]); if (head) return { at: head, rows: cells.slice(1) }; const at = cells.length > 2 ? guess(cells) : null; return at ? { at, rows: cells } : null;
}
const cut = (s, n) => [...String(s).replace(/\s+/g, ' ').trim()].slice(0, n).join('');
/** 欄位對好的表格 → 跟 parse() 一樣的一列一列；us＝日期月在前、scale＝這份的滿分、sure＝有多確定 */
export function tableRows({ at, rows }, { kind = '', state = '', scale, us, source = '' } = {}) {
  const get = (r, k) => (at[k] === undefined ? '' : clean(r[at[k]] ?? '').replace(/^="?|"$/g, '').trim());
  // 滿分是多少：看整欄最大的那個。十分制的人不會每一部都給五分以下
  const top = scale || (() => { const max = Math.max(0, ...rows.map((r) => (/^\d+(\.\d+)?$/.test(get(r, 'rating')) ? +get(r, 'rating') : 0))); return max > 10 ? 100 : max > 5 ? 10 : 5; })();
  if (us === undefined && ['finished', 'started'].some((k) => at[k] !== undefined)) { const v = rows.flatMap((r) => [get(r, 'finished'), get(r, 'started')]).map((x) => /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(x)).filter(Boolean); us = !v.some((m) => +m[1] > 12); }
  const out = []; for (const r of rows) {
    let title = cut(get(r, 'title'), 120), alt = cut(get(r, 'alt'), 240); if (!title) { title = alt; alt = ''; } if (!title || FIND.has(slim(title)) && slim(title) === slim(Object.keys(at)[0])) continue; if (alt === title) alt = '';
    const w = { title, raw: r.map((c) => String(c).trim()).filter(Boolean).join('  ').slice(0, 400), why: [], sure: 0.95 }; if (alt) w.alt = alt;
    w.kind = kindOf(get(r, 'kind')) || kind; w.state = stateOf(get(r, 'state')) || state; const prog = get(r, 'progress'), pm = /^\D*?(\d+(?:\.\d+)?)\s*[^\d/]*(?:[/／]\s*(\d+(?:\.\d+)?))?/.exec(prog); let p = pm ? +pm[1] : 0, t = pm && +pm[2] ? +pm[2] : +(/^\d+(\.\d+)?/.exec(get(r, 'total')) || [0])[0];
    if (/%/.test(prog)) { w.unit = 'custom'; w.unit_name = '%'; t = 100; } if (at.pages !== undefined && +get(r, 'pages') && !t) { t = +get(r, 'pages'); w.unit = 'page'; w.kind ||= 'novel'; } const hrs = parseFloat(get(r, 'hours')); if (hrs > 0) { p = Math.round(hrs * 10) / 10; w.unit = 'hour'; w.kind ||= 'game'; }
    const rate = rateOf(get(r, 'rating'), top); if (rate) w.rating = rate; const f = dayOf(get(r, 'finished'), us), s = dayOf(get(r, 'started'), us), a = dayOf(get(r, 'added'), us), y = /(?:1[89]|20)\d{2}/.exec(get(r, 'year')); if (s) w.started = s; if (a) w.added = a; if (y) w.year = +y[0];
    if (!w.state) w.state = p > 0 ? (t && p >= t ? 'done' : 'doing') : rate || f ? 'done' : ''; if (f && w.state === 'done') w.finished = f; else if (f && w.state === 'want') w.added ||= f; if (w.state === 'done' && t && !(p > 0)) p = t; if (p > 0) w.progress = p; if (t > 0) w.total = t;
    if (get(r, 'creator')) w.creator = cut(get(r, 'creator').split(/[;；|]/)[0], 80); const tags = [...new Set(get(r, 'tags').split(/\s*[,，、;；|/]\s*|\s{2,}/).concat(GENRES.test(word(get(r, 'kind'))) ? [get(r, 'kind')] : []).map((x) => cut(x.replace(/^#/, ''), 16)).filter((x) => x && !stateOf(x)))].slice(0, 12); if (tags.length) w.tags = tags;
    if (get(r, 'say')) w.say = cut(get(r, 'say').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''), 300); if (/^https?:\/\//.test(get(r, 'link'))) w.link = get(r, 'link').slice(0, 300); const ag = toNum(get(r, 'again')), rd = +get(r, 'reads'); if (ag > 0) w.again = Math.min(999, ag); else if (rd > 1) w.again = Math.min(999, rd - 1); else if (/^(?:yes|true|是|有)$/i.test(get(r, 'again'))) w.again = 1;
    const sn = +get(r, 'season'); if (sn > 1 && !/第.{1,3}季|season/i.test(w.title)) w.title += ` 第 ${sn} 季`; if (/^(?:true|yes|1|是|私密|僅自己|仅自己)/i.test(get(r, 'private'))) w.private = true; if (w.unit === undefined && w.kind) w.unit = unitOf(w.kind); if (source) w.source = source; out.push(w);
  }
  return out;
}

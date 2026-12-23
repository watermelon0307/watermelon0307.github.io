// 聽懂一句「想得起一點點」的話：「之前那個紫色特效的角色模型」→ 要找的字＋幾個條件。純函式，時間、人名由外面給。
//
//   sense(text, { now, people:['阿明'], off:['color:purple'] }) → { words, chips, order }
//     words　拿去全文搜尋的字　　order　'new'（上次、最新的）｜'old'（第一次）｜null
//     chips　[{ id, type:'time'|'kind'|'color'|'has'|'state'|'who', label, hint?, … }]，每一個都能單獨拿掉（id 放進 off），拿掉的字會放回 words
import { fold } from '../../text/hans.mjs';
import { addDays, addMonths, endOfMonth, localDate, makeDate, toNumber, weekday } from '../../text/when.mjs';

// 規則用繁體寫，比對時兩邊都折成同一種字；只折漢字，\S \D 這種寫法才不會被改掉
const han = (s) => s.replace(/[\u3400-\u9fff]+/g, fold);
const rx = (src, flags = 'g') => new RegExp(han(src), flags);
const NUM = '(\\d{1,3}|[一二兩三四五六七八九十]{1,3}|半|幾)';
const count = (s) => (s === '半' ? 0.5 : s === han('幾') ? 3 : toNumber(s) || 1);

// ---------- 時間 ----------
const p2 = (n) => String(n).padStart(2, '0');
const monthOf = (y, m, part) => {
  const last = +endOfMonth(y, m).slice(8), [a, b] = { 初: [1, 10], 中: [11, 20], 底: [21, last] }[part] || [1, last];
  return { from: `${y}-${p2(m)}-${p2(a)}`, to: `${y}-${p2(m)}-${p2(b)}` };
};
const yearOf = (y) => ({ from: `${y}-01-01`, to: `${y}-12-31` });
const BACK = { 大前: 3, 前: 2, 去: 1, 今: 0, 本: 0 };
const SEASON = '(春天?|夏天?|秋天?|冬天?|暑假|寒假|過年|年初|年底|初|底|上半年|下半年)';
function seasonOf(y, word) {
  const s = fold(word), is = (...w) => w.some((x) => s.startsWith(han(x)));
  if (is('春')) return { from: `${y}-03-01`, to: `${y}-05-31` };
  if (is('夏')) return { from: `${y}-06-01`, to: `${y}-08-31` };
  if (is('秋')) return { from: `${y}-09-01`, to: `${y}-11-30` };
  if (is('冬')) return { from: `${y}-12-01`, to: endOfMonth(y + 1, 2) };
  if (is('暑')) return { from: `${y}-07-01`, to: `${y}-08-31` };
  if (is('寒')) return { from: `${y}-01-15`, to: endOfMonth(y, 2) };
  if (is('過年')) return { from: `${y}-01-18`, to: endOfMonth(y, 2) };
  if (is('上半')) return { from: `${y}-01-01`, to: `${y}-06-30` };
  if (is('下半')) return { from: `${y}-07-01`, to: `${y}-12-31` };
  return is('年初', '初') ? { from: `${y}-01-01`, to: endOfMonth(y, 2) } : { from: `${y}-11-01`, to: `${y}-12-31` };
}
// 沒說哪一年的，算最近過去的那一次：找東西多半是找以前的
const latest = (c, make) => { const now = make(c.y); return now.from <= c.today ? now : make(c.y - 1); };
const back = (key) => BACK[Object.keys(BACK).find((k) => han(k) === key)] ?? 0;
const weeksBack = (key) => ({ [han('上上')]: 2, 上: 1 })[key] || 0;
const DAYS = '一二三四五六日天';
const TIMES = [
  ['(\\d{4})\\s*[年/.-]\\s*(\\d{1,2})\\s*[月/.-]\\s*(\\d{1,2})\\s*[日號]?', (m) => { const d = makeDate(+m[1], +m[2], +m[3]); return d && { from: d, to: d }; }],
  ['(\\d{4})\\s*年\\s*(\\d{1,2})\\s*月(初|中|底)?', (m) => +m[2] <= 12 && monthOf(+m[1], +m[2], m[3])],
  [`(大前|前|去|今)年的?\\s*${NUM}\\s*月(初|中|底)?`, (m, c) => { const n = count(m[2]); return n >= 1 && n <= 12 && monthOf(c.y - back(m[1]), n, m[3]); }],
  [`(大前|前|去|今)年的?${SEASON}`, (m, c) => seasonOf(c.y - back(m[1]), m[2])],
  [`(\\d{4})\\s*年的?${SEASON}?`, (m) => (m[2] ? seasonOf(+m[1], m[2]) : yearOf(+m[1]))],
  ['(大前|前|去|今)年', (m, c) => yearOf(c.y - back(m[1]))],
  [`${NUM}個?[天日]多?前`, (m, c) => { const n = Math.round(count(m[1])), slack = n > 9 ? 3 : n > 3 ? 1 : 0; return { from: addDays(c.today, -n - slack), to: addDays(c.today, -n + slack) }; }],
  [`${NUM}個?多?(?:週|星期|禮拜)多?前`, (m, c) => { const n = count(m[1]); return { from: addDays(c.today, Math.round(-7 * n) - 4), to: addDays(c.today, Math.round(-7 * n) + 4) }; }],
  [`${NUM}個多?月多?前`, (m, c) => { const n = count(m[1]); if (n < 1) return { from: addDays(c.today, -22), to: addDays(c.today, -10) }; const d = addMonths(c.today, -n), slack = n > 5 ? 31 : 16; return { from: addDays(d, -slack), to: addDays(d, slack) }; }],
  [`${NUM}年多?前`, (m, c) => { const n = count(m[1]); if (n < 1) return { from: addMonths(c.today, -8), to: addMonths(c.today, -4) }; return yearOf(c.y - n); }],
  ['(上上|上|這|本)個?(?:週末|禮拜末)|(?:週末|假日)', (m, c) => { const w = m[1] ? weeksBack(m[1]) : weekday(c.today) > 5 ? 0 : 1, sat = addDays(c.monday, 5 - 7 * w); return { from: sat, to: addDays(sat, 1) }; }],
  [`(上上|上|這|本)個?(?:週|星期|禮拜)([${DAYS}])`, (m, c) => { const d = addDays(c.monday, [...han(DAYS)].indexOf(m[2]) % 7 - 7 * weeksBack(m[1]) - (m[2] === '天' ? 1 : 0)); return { from: d, to: d }; }],
  ['(上上|上|這|本)個?(?:週|星期|禮拜)', (m, c) => { const a = addDays(c.monday, -7 * weeksBack(m[1])); return { from: a, to: addDays(a, 6) }; }],
  ['(上上|上|這|本)個?月(初|中|底)?', (m, c) => { const d = addMonths(c.today.slice(0, 8) + '01', -weeksBack(m[1])); return monthOf(+d.slice(0, 4), +d.slice(5, 7), m[2]); }],
  [`${NUM}月\\s*(\\d{1,2})\\s*[日號]`, (m, c) => { const n = count(m[1]); return latest(c, (y) => { const d = makeDate(y, n, +m[2]) || '9999-12-31'; return { from: d, to: d }; }); }],
  [`(?<![個\\d])${NUM}月(初|中|底)?(?:份)?`.replace('(?<![個\\d])', ''), (m, c, at, s) => { const n = count(m[1]); if (n < 1 || n > 12 || n % 1 || /[個\d]/.test(s[at - 1] || '')) return null; return latest(c, (y) => monthOf(y, n, m[2])); }],
  ['剛剛|剛才|方才|今天|今日', (m, c) => ({ from: c.today, to: c.today })],
  ['大前天', (m, c) => ({ from: addDays(c.today, -3), to: addDays(c.today, -3) })],
  ['前天', (m, c) => ({ from: addDays(c.today, -2), to: addDays(c.today, -2) })],
  ['昨天|昨日|昨晚', (m, c) => ({ from: addDays(c.today, -1), to: addDays(c.today, -1) })],
  ['這幾天|最近幾天|這兩天', (m, c) => ({ from: addDays(c.today, -7), to: c.today })],
  ['前一?陣子|前些日子|前些時候', (m, c) => ({ from: addDays(c.today, -120), to: addDays(c.today, -10) })],
  ['最近|近期|這陣子|這段時間', (m, c) => ({ from: addDays(c.today, -30), to: c.today })],
  ['很久以前|好久以前|很久之前|好久之前|早期', (m, c) => ({ from: null, to: addDays(c.today, -180) })],
  ['之前|以前|從前|那時候|當時|早先', (m, c) => ({ from: null, to: addDays(c.today, -3) })],
  ['(春天|夏天|秋天|冬天|暑假|寒假|過年|年初|年底)', (m, c) => latest(c, (y) => seasonOf(y, m[1]))]
].map(([src, make]) => [rx(src), make]);
const HOURS = [['早上|上午|清晨', 5, 12], ['中午', 11, 14], ['下午|傍晚', 12, 19], ['晚上|半夜|深夜|凌晨', 18, 29]].map(([src, a, b]) => [rx(`^的?(?:${src})`, ''), a, b]);
const short = (d, y) => (d ? `${+d.slice(0, 4) === y ? '' : +d.slice(0, 4) + '/'}${+d.slice(5, 7)}/${+d.slice(8)}` : '');
const rangeText = (r, y) => (!r.from ? `${short(r.to, y)} 以前` : !r.to ? `${short(r.from, y)} 以後` : r.from === r.to ? short(r.from, y) : `${short(r.from, y)}–${short(r.to, y)}`);

// ---------- 種類 ----------
// keep：這個字本身也可能寫在內容裡，所以一樣拿去找；泛稱（筆記、檔案…）只當條件
const KINDS = [
  ['mindmap', '心智圖', '心智圖|思維導圖|思維地圖'], ['model', '3D 模型', '3d\\s*模型|立體模型|3d檔|模型', 1], ['image', '圖片', '圖片|照片|相片|截圖|插畫|插圖|圖檔|圖|照'],
  ['audio', '錄音', '錄音檔?|語音|音檔|聲音檔'], ['video', '影片', '影片|視頻|錄影|短片'], ['sheet', '試算表', '試算表|excel檔?|xlsx'], ['slide', '簡報', '簡報|投影片|pptx?'], ['pdf', 'PDF', 'pdf檔?'], ['doc', 'Word 文件', 'word檔?|docx'],
  ['journal', '手帳', '日記|手帳'], ['sticky', '便利貼', '便利貼|便條|便簽'], ['task', '待辦', '待辦事項?|待辦|代辦|任務'], ['event', '日程', '日程|行程|約會'], ['meeting', '會議', '會議[記紀]錄|會議', 1],
  ['link', '網址', '連結|網址|網頁|網站|書籤'], ['receipt', '收支', '收據|發票|帳單'], ['mail', '信件', '電子郵件|郵件|email|信件|信'], ['chat', '對話', '聊天[記紀]錄|對話|聊天'], ['card', '記憶卡', '記憶卡|單字卡'],
  ['canvas', '畫布', '畫布|白板'], ['ink', '手寫', '手寫筆記|手寫'], ['code', '程式碼', '程式碼|代碼'], ['recipe', '食譜', '食譜', 1], ['person', '聯絡人', '聯絡人|名片'], ['project', '專案', '專案', 1], ['idea', '點子', '點子|靈感'], ['font', '字體', '字體|字型'],
  ['book', '書', '電子書|書'], ['file', '檔案', '檔案|附件|文件'], ['note', '筆記', '筆記|文章|心得|草稿']
];
const ANY_KIND = KINDS.map((k) => k[2]).join('|'), MEASURE = '[個則篇張份段支部封首本幅次件場]';
const kindFor = (word) => KINDS.find(([, , src]) => rx(`^(?:${src})$`, 'i').test(word));
// 一個字的（圖、書、信）很容易是別的詞的尾巴（地圖、相信），前面要斷得開才算
const TAIL = rx(`(^|[的張幅本封那這\\s])?(${ANY_KIND})\\s*$`, 'i'), POINTED = rx(`(?:[那這]${MEASURE}|哪${MEASURE})(${ANY_KIND})`, 'i');

const HAS = [['table', '表格', '表格'], ['chart', '圖表', '圖表'], ['mindmap', '心智圖', '心智圖'], ['image', '圖', '圖片|照片|截圖|圖'], ['list', '清單', '勾選清單|待辦清單|清單|勾選'], ['code', '程式碼', '程式碼|代碼'], ['audio', '錄音', '錄音|語音'], ['video', '影片', '影片'], ['link', '連結', '連結|網址'], ['math', '公式', '公式|算式'], ['ink', '手寫', '手寫'], ['remind', '提醒', '提醒'], ['file', '附件', '附件|附檔|檔案']];
const HAS_RE = rx(`(?:裡面?)?(?:有|含|附了?|附上|帶|放了?|貼了?)(?:一?[張個份段些則])?(${HAS.map((h) => h[2]).join('|')})的?`);
const STATES = [['open', '還沒做完', '(?:還沒|沒有|尚未|未)(?:做完|完成|處理|弄完|做|寫完)的?'], ['done', '做完了', '(?:已經)?(?:完成|做完|打勾)了?的'], ['late', '過期', '過期了?的?|逾期的?'], ['pinned', '釘選', '釘選的?|置頂的?|加星號?的?'], ['archived', '封存', '封存(?:起來)?的?'], ['important', '重要', '(?:很|最)?重要的']].map(([id, name, src]) => [id, name, rx(src)]);

// ---------- 顏色 ----------
export const COLORS = [
  { id: 'pink', name: '粉紅', src: '粉紅|桃紅|粉', test: (L, C, H) => C > 0.035 && L > 0.68 && (H > 335 || H < 32) }, { id: 'red', name: '紅', src: '大紅|酒紅|紅', test: (L, C, H) => C > 0.09 && (H < 42 || H > 350) },
  { id: 'orange', name: '橘', src: '橘|橙', test: (L, C, H) => C > 0.07 && L > 0.6 && H >= 40 && H < 74 }, { id: 'gold', name: '金', src: '金', test: (L, C, H) => C > 0.07 && L > 0.5 && L < 0.9 && H >= 68 && H < 102 }, { id: 'yellow', name: '黃', src: '鵝黃|黃', test: (L, C, H) => C > 0.06 && L > 0.72 && H >= 74 && H < 114 },
  { id: 'green', name: '綠', src: '草綠|墨綠|綠', test: (L, C, H) => C > 0.035 && H >= 110 && H < 178 }, { id: 'cyan', name: '青', src: '青綠|青藍|湖水|青', test: (L, C, H) => C > 0.03 && H >= 165 && H < 236 }, { id: 'blue', name: '藍', src: '天藍|水藍|深藍|藍', test: (L, C, H) => C > 0.035 && H >= 222 && H < 282 },
  { id: 'purple', name: '紫', src: '紫羅蘭|粉紫|紫', test: (L, C, H) => C > 0.035 && H >= 280 && H < 338 }, { id: 'brown', name: '咖啡', src: '咖啡|棕|褐', test: (L, C, H) => C > 0.025 && C < 0.14 && L < 0.66 && H >= 32 && H < 92 }, { id: 'cream', name: '米', src: '奶油|米白|米|膚', test: (L, C, H) => L > 0.86 && C > 0.012 && C < 0.08 && H >= 50 && H < 112 },
  { id: 'black', name: '黑', src: '黑', plain: true, test: (L) => L < 0.24 }, { id: 'white', name: '白', src: '白', plain: true, test: (L, C) => L > 0.95 && C < 0.025 }, { id: 'gray', name: '灰', src: '灰|銀', plain: true, test: (L, C) => C < 0.028 && L >= 0.3 && L < 0.93 }
];
const TINTS = COLORS.map((c) => c.src).join('|'), COLOR_RE = rx(`[深淺淡亮暗鮮]?(${TINTS})(?:色(?:系|調)?的?|(?=的(?:$|\\s|那|圖|照|封面))的)`);

// ---------- 客套與連接的字 ----------
const LEAD = rx('^(?:請|麻煩)?(?:幫我|替我|給我|我想|我要|想)?(?:找一?下|找找看?|找出|找|搜尋一?下?|搜一?下|查一?下|查|看看|翻)(?:一?[個則篇張份])?', '');
const FILL = [
  '(?:叫做?什麼(?:名字)?|在哪裡?|放在?哪裡?(?:了)?|跑去?哪裡?了?|去哪裡?了|是哪一?[個則篇張份]|是什麼|什麼的|之類的?|相關的?|有關的?|關於|那種|某種)',
  '(?:我)?(?:好像|大概|應該|可能|記得|印象中|印象|忘了|忘記|不知道|不確定)(?:是|有|叫|在)?', `(?:有一|一|某|那|這|哪)${MEASURE}`, '(?:那|這)(?:些|裡|邊|東西)', '(?:東西|內容|資料)(?=$|\\s)',
  '(?:有)?(?:[傳寄分發送給]+(?:享)?(?:過)?(?:給)?我們?|(?:我)?(?:寫|存|拍|錄|做|畫|記|看|收藏|下載|用|建|開|貼|收|讀|說|講|提到|提)(?:過|下來?|起來|好)?)的'
].map((s) => rx(s));
const END = rx('(?:呢|嗎|啊|吧|了|喔|耶|啦)*[?？!！。.~～\\s]*$', '');

/** 這句話說了什麼。看不出條件時 chips 是空的，words 就是原文 */
export function sense(text, { now = new Date().toISOString(), people = [], off = [] } = {}) {
  const src = String(text ?? ''), keep = [...src], chips = [], gone = new Set(off);
  if (!src.trim()) return { words: '', chips, order: null };
  let s = fold(src).replace(END, (m) => ' '.repeat(m.length)), order = null;
  const today = localDate(now), c = { today, y: +today.slice(0, 4), monday: addDays(today, 1 - weekday(today)) };
  // 用過的字換成空白，位置不變；words 最後照剩下的位置從原文撈
  const cover = (from, to) => { s = s.slice(0, from) + ' '.repeat(to - from) + s.slice(to); }, wipe = (from, to) => { for (let i = from; i < to; i++) keep[i] = ' '; };
  const blank = (from, to) => { cover(from, to); wipe(from, to); };
  const add = (chip, from, to, { text: stay = false } = {}) => {
    const word = src.slice(from, to).trim();
    if (gone.has(chip.id)) { if (chip.type === 'time') blank(from, to); return; }            // 拿掉的條件：時間就不管了，其他的當成普通的字去找
    if (chips.some((x) => x.id === chip.id)) { blank(from, to); return; }
    chips.push({ ...chip, word });
    if (stay) cover(from, to); else blank(from, to);
  };
  const quoted = /["“「『#]|(?:^|\s)-\S|\b(?:tag|kind|type|before|after):/i.test(src);

  const lead = LEAD.exec(s); if (lead && lead[0].length < s.trim().length) blank(0, lead[0].length);
  readTime();
  for (const m of s.matchAll(rx('上一?次|上回|最後一次|最近一次|最新的?|第一次|最早的?|最舊的?'))) { const old = rx('第一次|最早|最舊', '').test(m[0]); order = old ? 'old' : 'new'; blank(m.index, m.index + m[0].length); }
  for (const m of s.matchAll(HAS_RE)) { const h = HAS.find((x) => rx(`^(?:${x[2]})$`, '').test(m[1])); add({ id: 'has:' + h[0], type: 'has', value: h[0], label: '有' + h[1] }, m.index, m.index + m[0].length); }
  for (const [id, name, re] of STATES) for (const m of s.matchAll(re)) add({ id: 'state:' + id, type: 'state', value: id, label: name }, m.index, m.index + m[0].length);
  for (const m of s.matchAll(COLOR_RE)) { const hit = COLORS.find((x) => rx(`^(?:${x.src})$`, '').test(m[1])); if (hit) add({ id: 'color:' + hit.id, type: 'color', value: hit.id, label: /色/.test(m[0]) ? src.slice(m.index, m.index + m[0].length).replace(/的$/, '') : hit.name + '色' }, m.index, m.index + m[0].length, { text: true }); }
  readPeople();
  if (!quoted) readKind();
  for (const re of FILL) for (const m of [...s.matchAll(re)]) blank(m.index, m.index + m[0].length);
  if (chips.length || order) s = s.replace(/(^|\s)我們?的?(?=\s|$)/g, (m) => { return m; });

  const words = tidy();
  return { words, chips, order };

  function readTime() {
    for (const [re, make] of TIMES) {
      for (const m of [...s.matchAll(re)]) {
        const r = make(m, c, m.index, s); if (!r) continue;
        let to = m.index + m[0].length, hours = null; const rest = s.slice(to), open = r.from && rx('^(以後|之後|以來|以前|之前)', '').exec(rest);
        if (open) { to += open[0].length; if (/前/.test(open[1])) { r.to = r.from; r.from = null; } else r.to = null; }
        const part = !open && r.from && HOURS.map(([p, a, b]) => [p.exec(rest), a, b]).find((x) => x[0]); if (part) { to += part[0][0].length; hours = [part[1], part[2]]; } else if (rx('昨晚', '').test(m[0])) hours = [18, 29];
        const word = src.slice(m.index, to); if (s[to] === '的') to++;
        if (s.trim().length === word.length) return;                                      // 只打「去年」：當成一般的字，不要變成列出一整年
        add({ id: 'time', type: 'time', from: r.from, to: r.to, ...(hours && { hours }), label: word, hint: rangeText(r, c.y) }, m.index, to); return;
      }
    }
  }
  function readPeople() {
    for (const name of [...new Set(people)].filter((n) => [...String(n || '')].length > 1).sort((a, b) => b.length - a.length)) {
      const i = s.indexOf(fold(name)); if (i < 0 || s.trim().length === name.length) continue;
      add({ id: 'who:' + name, type: 'who', value: name, label: name }, i, i + name.length, { text: true });
    }
  }
  function readKind() {
    const end = s.replace(/[\s的]+$/, '').length, head = s.slice(0, end), tail = TAIL.exec(head), at = tail ? tail.index + (tail[1] || '').length : -1, word = tail?.[2] || '';
    let hit = null;
    if (tail && (word.length > 1 || tail[1] !== undefined || at === 0 || /\s/.test(s[at - 1] || ' '))) hit = { at, word };
    if (!hit) { const m = POINTED.exec(s); POINTED.lastIndex = 0; if (m) hit = { at: m.index + m[0].length - m[1].length, word: m[1] }; }
    TAIL.lastIndex = 0; if (!hit) return;
    const k = kindFor(hit.word); if (!k) return;
    if (!chips.length && !order && head.trim() === hit.word) return;                        // 只打「筆記」：可能是要開那個功能
    add({ id: 'kind:' + k[0], type: 'kind', value: k[0], label: k[1] }, hit.at, hit.at + hit.word.length, { text: !!k[3] });
  }
  // 剩下的字：「的」換成空白，但「目的」「的士」不動
  function tidy() {
    const f = fold(src); let out = '';
    keep.forEach((ch, i) => { out += f[i] === '的' && f[i - 1] !== '目' && f[i + 1] !== '士' && !quoted ? ' ' : ch; });
    out = out.replace(/\s+/g, ' ').trim();
    if (!quoted) out = out.replace(/[?？!！。，,~～]+$/g, '').replace(/^我(?=\s|$)/, '').trim();
    return out || (chips.length || order ? '' : src.trim());
  }
}

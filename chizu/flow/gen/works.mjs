// 「怎麼處理」→ 節點。每一種處理各寫一個小函式：接在目前的後面，並把結果放進 sections（最後會存起來或傳出去的內容）。
import { nodeType } from '../registry.mjs';
import { langOf } from './plan.mjs';
import { contentOf, joinParts } from './bench.mjs';
import { SRT, captionPrompt } from './srt.mjs';

const LANG_NAME = { both: '繁體中文（原文已經是中文的就翻成英文）', 'zh-TW': '繁體中文', 'zh-CN': '簡體中文', en: '英文', ja: '日文', ko: '韓文', fr: '法文', de: '德文', es: '西班牙文', th: '泰文', vi: '越南文' };
const TODAY = '{{current_date | date:"M月D日"}}';
// 這些資料本來就是一份排好的清單，不必再請 AI 整理一次：比較快，也不花錢
const READY = new Set(['orphans', 'storage', 'subs', 'birthdays', 'slots', 'habits', 'cards', 'overdue', 'focus', 'ledger']);
const replace = (b, title, text) => { b.sections = [{ title, text }]; };
const push = (b, title, text) => { b.sections.push({ title, text }); };

// ---------- 檔案：先變成文字 ----------
// 一句話裡常把同一件事說兩次（「整理…寫成週報」「摘要重點」）：每一種只做一次，有更明確的說法就不另外「整理」
const PRODUCT = new Set(['report', 'summary', 'translate', 'quiz', 'cards', 'facts', 'dedupe', 'transcribe', 'timeline', 'subtitle', 'bilingual', 'tags', 'related', 'classify', 'palette', 'describe', 'compress', 'postpone']);
export function tidyWorks(list) {
  // 「翻成日文字幕」是一件事：語言歸字幕，不另外翻一份譯文
  const cap = list.find((w) => ['subtitle', 'bilingual'].includes(w.kind)), works = cap ? list.filter((w) => w.kind !== 'translate').map((w) => (w === cap ? { ...w, text: list.map((x) => (x === cap || x.kind === 'translate' ? x.text : '')).join(' ') } : w)) : list;
  const last = works.filter((w) => w.kind === 'report').at(-1), some = works.some((w) => PRODUCT.has(w.kind)), seen = new Set();
  return works.filter((w) => !((w.kind === 'tidy' || w.kind === 'analyze') && some) && !(w.kind === 'report' && w !== last) && !(w.kind === 'summary' && last && works.length > 1 && w.at < last.at) && !seen.has(w.kind) && seen.add(w.kind));
}
/** 影片先取出聲音再轉文字、錄音直接轉、文件讀內容。回傳文字的變數；做過就不重做 */
export function readFile(b) {
  if (b.source) return b.source; const file = b.root.subject?.file; if (!file) return '';
  const types = b.root.types || [], video = types[0] === 'video', sound = video || types[0] === 'audio';
  if (types[0] === 'image') { const id = b.then('image.describe', { id: 'picture', name: '看懂這張圖', params: { file } }); return (b.source = id ? `{{${id}.text}}` : ''); }
  if (!sound) { const id = b.then('file.read', { id: 'file', name: '讀出文件內容', params: { fileId: file } }); return (b.source = `{{${id}.text}}`); }
  const cut = video ? b.then('video.process', { id: 'sound', name: '取出影片的聲音', params: { file, op: 'audio' } }) : null;
  const id = b.then('audio.transcribe', { id: 'transcript', name: '轉成文字', params: { file: cut ? `{{${cut}.files | first}}` : file } });
  if (id) b.lines = id; return (b.source = id ? `{{${id}.text}}` : '');
}
// 要處理的原文。同時要摘要又要出題時，兩個都看原文，不是看對方的結果
const input = (b) => { if (!b.source && b.root.subject?.kind === 'file') readFile(b); return b.source || (b.parts.length ? joinParts(b.parts) : b.root.subject?.text || contentOf(b)); };

// ---------- 交給 AI 寫 ----------
const SHAPE = {
  晨間簡報: '寫成一份晨間簡報。第一行用一句話說今天的重點，接著依序寫最重要的事、行程、待辦，有天氣就寫一句要注意什麼。', 早報: '寫成一份早報。第一行用一句話說今天的重點，接著分段寫。',
  晚報: '寫成一份睡前回顧。先寫今天做完的，再寫明天要注意的。', 日報: '寫成一份日報：今天完成的、還在進行的、卡住的、明天要做的。',
  週報: '寫成一份週報：這週完成的、進行中的、遇到的問題、下週要做的。', 月報: '寫成一份月報：這個月的重點、數字、和下個月要注意的。',
  計畫: '排成一份計畫：先列最重要的三件事，再依日期寫每天適合做什麼，避開已經有的行程，並留一點空檔。', 規劃: '排成一份計畫：先列最重要的三件事，再依日期安排，避開已經有的行程。',
  攜帶清單: '列出要帶的東西，寫成打勾清單。只列用得到的，每項後面用括號說明是為了哪件事。', 準備清單: '列出事前要準備的東西和事情，寫成打勾清單。', 行前準備: '列出事前要準備的東西和事情，寫成打勾清單。', 準備事項: '列出事前要準備的東西和事情，寫成打勾清單。',
  檢查清單: '寫成打勾清單，一項一件事。', 購物清單: '合併成一份購物清單：同樣的東西寫在一起並加上數量，依賣場分區。', changelog: '寫成 Changelog：分成新增、修正、調整三段，用使用者看得懂的話，不要貼提交編號。',
  建議: '提出三到五個具體建議，每個一句話說明原因。', 大綱: '寫成大綱，最多三層。', 日記: '用第一人稱寫成一篇短日記，語氣自然，不要誇張。', 回顧: '寫成回顧：重點、學到什麼、接下來可以做什麼。'
};
const ALIAS = { 周報: '週報', 季報: '月報', 總結: '回顧', 更新說明: 'changelog', 更新日誌: 'changelog', 版本說明: 'changelog', 複習清單: '檢查清單', 清單: '檢查清單' };
const shapeOf = (word) => SHAPE[word] || SHAPE[ALIAS[word]] || SHAPE[Object.keys(SHAPE).find((k) => word.endsWith(k))] || '';
const RULES = '只根據下面的資料寫，沒有的段落就不要寫，不要自己補內容。';
export function promptFor(word, { topic = '', hints = [], labels = [] } = {}) {
  const what = word === '整理' ? `把${labels.length ? labels.join('、') : '下面的內容'}整理成好讀的筆記：先寫重點，再分段列出細節。` : `把${labels.length ? labels.join('、') : '下面的資料'}${shapeOf(word) || `整理成${topic}${word}。`}`;
  return [what, ...hints.map((h) => h + '。'), RULES].join('\n');
}
function write(b, word, topic) {
  const labels = b.parts.map((p) => p.label), hints = b.root.hints, title = word === '整理' ? '' : `${topic || (['統計', '分析'].includes(word) && b.parts.length === 1 ? b.parts[0].short : '')}${word}`;
  if (!hints.length && b.parts.length && !b.sections.length && b.parts.every((p) => READY.has(p.of)) && !shapeOf(word)) { b.ready = true; if (title) b.named(title); return; }
  b.settle(); const id = b.then('ai.generate', { id: 'draft', name: title ? `寫${title}` : '整理成好讀的內容', params: { prompt: promptFor(word, { topic, hints, labels }), input: b.sections.length ? contentOf(b) : input(b), format: 'markdown', maxCost: 300, fallback: 'offline' } });
  if (!id) return; replace(b, title || '整理', `{{${id}.text}}`); b.source = `{{${id}.text}}`; if (title) b.title = title;
}

// ---------- 每一種處理 ----------
const noteId = (b) => (b.root.subject?.kind === 'note' ? b.root.subject.id : '');
const CLASSES = { github: ['錯誤', '功能建議', '問題', '其他'], mail: ['要回覆', '要處理', '參考', '廣告'], file: ['角色', '場景', '介面', '參考', '其他'] };
const DIGIT = { 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const howMany = (w, def) => Number(/\d+/.exec(w.text)?.[0]) || DIGIT[/[兩三四五六七八九十]/.exec(w.text)?.[0]] || def;
export const WORKS = {
  transcribe(b) { const t = readFile(b); if (!t) return b.note('逐字稿要有影片或錄音，這次先沒有放。'); push(b, '逐字稿', t); b.named('逐字稿'); },
  timeline(b) {
    readFile(b); if (!b.lines) return b.note('時間戳記只有影片和錄音才有，這次先沒有放。');
    const id = b.aside('data.transform', { id: 'marks', name: '排成時間戳記', params: { list: `{{${b.lines}.lines}}`, as: 'text', template: '- {{item.time}}　{{item.text}}' } }); push(b, '時間戳記', `{{${id}.text}}`); b.named('時間戳筆記');
  },
  subtitle(b, w) { subtitles(b, langOf(w.text), false); }, bilingual(b, w) { subtitles(b, /中英/.test(w.text) ? 'both' : langOf(w.text) || 'zh-TW', true); },
  summary(b) {
    const text = input(b), id = b.aside('ai.summarize', { id: 'summary', name: '抓出重點', params: { input: text, length: 'points' } }); if (!id) return; const at = b.sections.findIndex((s) => s.title === '逐字稿');
    b.sections.splice(at < 0 ? b.sections.length : at, 0, { title: '重點', text: `{{${id}.text}}` }); b.named('重點');
  },
  translate(b, w) {
    b.settle(); const to = langOf(w.word || '') || 'zh-TW', from = b.sections.at(-1), id = b.then('ai.translate', { id: 'translation', name: `翻成${LANG_NAME[to]}`, params: { input: from ? from.text : input(b), to } }); if (!id) return;
    if (from?.title === '逐字稿') b.sections = [{ title: '譯文', text: `{{${id}.text}}` }, { title: '原文', text: from.text }]; else replace(b, '譯文', `{{${id}.text}}`); b.source = `{{${id}.text}}`; b.title = b.title ? `${b.title}（${LANG_NAME[to]}）` : `${LANG_NAME[to]}譯文`;
  },
  quiz(b, w) { const n = howMany(w, 5), text = input(b), id = b.aside('ai.quiz', { id: 'quiz', name: `出 ${n} 題`, params: { input: text, count: n } }); if (id) { push(b, '練習題', `{{${id}.text}}`); b.named('練習題'); } },
  cards(b) {
    const text = input(b), make = nodeType('cards.create'), id = b.aside('ai.extract', { id: 'facts', name: '挑出重要概念', params: { input: text, what: 'facts' } }, make && ((x) => ({ type: 'cards.create', id: 'cards', name: '做成知識卡片', params: { list: `{{${x}.items}}` } }))); if (!id) return;
    if (make) b.did = [...(b.did || []), '知識卡片']; else push(b, '知識卡片', `{{${id}.text}}`); b.named('知識卡片');
  },
  facts(b) { const text = input(b), id = b.aside('ai.extract', { id: 'facts', name: '挑出重要概念', params: { input: text, what: 'facts' } }); if (id) { push(b, '重要概念', `{{${id}.text}}`); b.named('重要概念'); } },
  todos(b) { const text = input(b); if (b.aside('ai.extract', { id: 'todos', name: '找出要做的事', params: { input: text, what: 'tasks' } }, (x) => ({ type: 'task.create', id: 'newtasks', name: '建立待辦', params: { list: `{{${x}.items}}` } }))) b.did = [...(b.did || []), '待辦']; },
  tags(b) {
    const text = input(b), home = noteId(b), id = b.aside('ai.extract', { id: 'words', name: '想幾個標籤', params: { input: text, what: 'keywords' } }, home && ((x) => ({ type: 'note.tag', id: 'tag', name: '加上標籤', params: { noteId: home, tags: `{{${x}.items | limit:3}}` } }))); if (!id) return;
    if (home) b.did = [...(b.did || []), '標籤']; else b.tags = `{{${id}.items | limit:3}}`;                                       // 還沒有筆記：等存成筆記時一起加
  },
  related(b) {
    const home = noteId(b), s = b.root.subject; if (!home) return b.note('找相關筆記要從一則筆記開始，這次先沒有放。');
    const next = (x) => ({ type: 'note.append', id: 'links', name: '把關聯寫進筆記', params: { noteId: home, content: `## 相關筆記\n{{${x}.text}}` } });
    if (nodeType('notes.similar') ? b.aside('notes.similar', { id: 'related', name: '找相關的筆記', params: { noteId: home, limit: 5 } }, next) : b.aside('notes.search', { id: 'related', name: '找相關的筆記', params: { query: s.title, limit: 5, detail: 'title' } }, next)) b.did = [...(b.did || []), '相關筆記'];
  },
  classify(b) {
    const home = noteId(b), text = input(b), id = b.aside('ai.classify', { id: 'kind', name: '看看是哪一類', params: { input: text, options: b.ctx.classes || CLASSES[b.root.subject?.kind] || ['工作', '學習', '生活', '靈感', '其他'] } }, home && ((x) => ({ type: 'note.tag', id: 'tag', name: '加上分類標籤', params: { noteId: home, tags: `{{${x}.label}}` } }))); if (!id) return;
    b.label = `{{${id}.label}}`; if (home) b.did = [...(b.did || []), '分類']; else b.kindly = true;
  },
  dedupe(b) {
    const list = b.parts[0]?.list; if (!list) return b.note('不知道要從哪裡找重複的，這次先沒有放。');
    const id = b.then('data.dedupe', { id: 'same', name: '找出重複的', params: { list, by: 'title', like: true } }); replace(b, '可能重複的', `{{${id}.removed | list}}`); b.brief = `找到 {{${id}.removed | count}} 個可能重複的`; b.named('重複檢查');
  },
  palette(b) { const file = b.root.subject?.file; if (!file) return b.note('抓色卡要有圖片，這次先沒有放。'); const id = b.aside('image.process', { id: 'palette', name: '抓出主要顏色', params: { file, op: 'palette' } }); const list = id && b.then('data.transform', { id: 'swatches', name: '排成色卡', params: { list: `{{${id}.colors}}`, as: 'text', template: '- {{item.hex}}　{{item.name}}' } }); if (list) { push(b, '色卡', `{{${list}.text}}`); b.named('色卡'); } },
  describe(b) { const file = b.root.subject?.file; if (!file) return; const id = b.aside('image.describe', { id: 'picture', name: '看懂這張圖', params: { file } }); if (id) { push(b, '圖片說明', `{{${id}.text}}`); b.named('圖片說明'); } },
  compress(b, w) { const file = b.root.subject?.file; if (!file) return b.note('壓縮要有檔案，這次先沒有放。'); const to = /webp|png|jpe?g/i.exec(w.text)?.[0]?.toLowerCase().replace('jpg', 'jpeg'); if (b.aside('image.process', { id: 'small', name: to ? `轉成 ${to.toUpperCase()}` : '壓縮圖片', params: { file, op: to ? 'convert' : 'compress', ...(to && { format: to }) } })) b.did = [...(b.did || []), to ? '轉檔' : '壓縮']; },
  // 改期會動到現有的待辦：一件一件改，執行方式會跟著變成「確認後執行」
  postpone(b, w) {
    const p = b.parts.find((x) => ['tasks', 'overdue', 'project'].includes(x.of)); if (!p?.list) return b.note('不知道要移動哪些待辦，這次先沒有放。');
    const days = /後天/.test(w.word) || /后天/.test(w.word) ? 2 : /明/.test(w.word) ? 1 : 7, to = days === 7 ? '下週' : days === 2 ? '後天' : '明天', loop = b.then('logic.foreach', { id: 'each', name: '每一件都改期', params: { list: p.list, max: 50 } }); if (!loop) return;
    b.add('task.update', { id: 'move', name: `期限改到${to}`, params: { taskId: '{{item.id}}', due: `{{current_date + ${days}}}` }, after: [], parent: loop, onError: { mode: 'skip' } });
    if (days === 7) b.note('「下週」會改成執行那天的 7 天後。'); b.did = [...(b.did || []), '待辦']; b.brief = `{{${loop}.count}} 件待辦移到${to}了`; b.named('待辦改期');
  },
  // 不靠任何資料、直接請 AI 寫一段東西：「寫一首關於貓的詩」
  craft(b, w) {
    const what = w.text.replace(/^(?:請|麻煩)?(?:幫我|幫忙|替我)?(?:寫|想|擬|編|列|生成|產生|設計|規劃|推薦|出|給我)(?:出|成|一下)?/, '').replace(/^[一兩三四五六七八九十幾\d]*[個首篇段則句條份封張題道些]/, '').replace(/^關於/, '').replace(/給我$/, '') || '內容';
    const id = b.then('ai.generate', { id: 'draft', name: `寫${what}`.slice(0, 20), params: { prompt: w.text.replace(/^(?:請|麻煩)?(?:幫我|幫忙|替我)/, ''), input: b.parts.length ? input(b) : '', format: 'markdown', maxCost: 300 } }); if (!id) return; replace(b, what, `{{${id}.text}}`); b.title = what.slice(0, 16);
  },
  report(b, w) { write(b, w.word, w.topic || ''); },
  analyze(b, w) { write(b, /統計/.test(w.text) ? '統計' : '分析', ''); },
  tidy(b) { if (!b.sections.length) write(b, '整理', ''); }
};
// 字幕檔：先排成一句一段的時間碼，翻譯時只動文字
function subtitles(b, to, both) {
  readFile(b); if (!b.lines) return b.note('字幕要有影片或錄音，這次先沒有放。');
  const id = b.then('code.js', { id: 'captions', name: '排成字幕格式', params: { input: { lines: `{{${b.lines}.lines}}` }, code: SRT } }); if (!id) return;
  const name = both ? '雙語字幕' : '字幕'; b.ext = 'srt'; b.named(name); if (!to) return replace(b, name, `{{${id}.text}}`);        // 沒說要翻譯就照原來的語言
  const t = b.then('ai.generate', { id: 'subtitle', name: both ? '翻成雙語字幕' : `翻成${LANG_NAME[to]}字幕`, params: { prompt: captionPrompt(LANG_NAME[to], both), input: `{{${id}.text}}`, format: 'text', maxCost: 800 } }); if (t) replace(b, name, `{{${t}.text}}`);
}
export const dayTitle = (word) => `${word} ${TODAY}`;
export { joinParts };

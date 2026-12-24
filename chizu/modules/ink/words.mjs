// 聽懂「拿一張方格紙」「我要手寫」「手寫本加一頁」「把手寫轉成文字」這類的話（沒有 AI 的時候用，純函式）
import { N, num } from '../../nl/number.mjs';

const PAPER = [[/五線譜|樂譜/, 'staff'], [/康乃爾/, 'cornell'], [/方格|格子/, 'grid'], [/點陣|點點/, 'dot'], [/橫線|橫格/, 'line'], [/計畫/, 'plan'], [/空白|白紙/, 'blank']];
const paperOf = (t) => PAPER.find(([re]) => re.test(t))?.[1];
// 每一條都從頭對到尾：開頭的客氣話＋動詞＋要的東西＋（叫什麼）。
// 「手寫卡片給媽媽」「明天要交手寫作業」「我的手寫很醜」只是話裡有那個字，不是要開一本
const LEAD = '(?:請|幫我|幫忙|麻煩|芝芝|我們|我|現在|今天|再)*', WANT = '(?:想要|想|要)?', HAND = '(?:手寫|手繪|塗鴉)', BOOK = '(?:筆記本|筆記|本子|本)';
// 叫什麼：「，標題叫練琴」「叫做物理」「：化學」「「物理」」。沒說名字的，句尾可以有「吧」「好了」
const NAMED = '[，,：:\\s]*(?:叫做?|標題(?:是|叫)?|名稱(?:是|叫)?)[「『\\s]*([^」』]{1,30}?)[」』]?|[：:]\\s*[「『]?([^」』]{1,30}?)[」』]?|\\s*[「『]([^」』]{1,30})[」』]';
// 「開一本手寫 數學」：空一格接著說的也是名字。只給「開一本手寫」這一條用，「我要手寫 一封信」的後面不是名字
const SPACED = '\\s+(?!給|送|要|想|在|用|把|然後|再|和|跟|並|就|來|去|一)([^\\s，,。？?「『」』]{1,12})';
const END = `(?:${NAMED}|吧|好了)?$`, LOOK = '(?:(?:新|無限長?|很長|橫式?)的?)*';
const KIND = '(?:五線譜|樂譜|康乃爾|方格|格子|點陣|點點|橫線|橫格|計畫|空白|白)';
// 只說紙的時候要說得出是哪一種紙：「給我一份計畫」「開一本空白筆記本」說的不是手寫
const SHEET = '(?:(?:五線譜|樂譜)紙?|康乃爾(?:筆記紙|筆記本|筆記|紙)?|(?:方格|格子|點陣|點點)(?:紙|筆記本|本)|(?:橫線|橫格|計畫|空白|白)紙)';
// 「我要一張方格紙」「我需要一本手寫筆記」：要、需要後面緊接著「一張、一本」才算（「我要方格紙」可能是要買）
const NEED = '(?:要|需要)(?:一|1)(?:本|張|頁|份)';
// 「用方格紙開一本手寫」「開一本手寫筆記用方格紙」
const USE = `(?:用${KIND}紙?)?`, USED = `(?:[，,\\s]*用${KIND}紙?)?`;
// 手寫前面的名字：「開一本數學的手寫筆記」「開一本叫物理的手寫」「開數學手寫本」。
// 「開啟手寫筆記」「開始手寫」的開不是開一本；「開一本昨天的手寫」「開一本給媽媽的手寫」前面那個不是名字
const PRE = `(?!${KIND}|新|無限|很長|橫|我|你|他|她|這|那|哪|昨天|今天|明天|上次|之前|剛剛|剛才|給|送|要|想|在|用|把|所有|全部|每|一)([^的，,。！？?\\s「『」』]{1,12}?)`, OPEN = '(?:開(?![啟始心發會放關])|新增|建立|建)';
const RULES = [
  // 開一本手寫、新增手寫筆記、開一本方格紙的手寫、我要一本手寫筆記
  [new RegExp(`^${LEAD}${USE}${WANT}(?:(?:開|新增|建立|建|拿|來|給我)(?:一|1)?(?:本|張|頁|個|份)?|${NEED})${LOOK}(?:${KIND}紙?的?)?${LOOK}${HAND}(?:${BOOK}|紙|頁)?${USED}(?:${NAMED}|${SPACED}|吧|好了)?$`), 'hand'],
  // 我要手寫、想塗鴉、開始手寫
  [new RegExp(`^${LEAD}(?:想要|想|要|來|開始)用?(?:${HAND}|筆寫)(?:一下|筆記)*${END}`), 'hand'],
  // 拿一張紙手寫
  [new RegExp(`^${LEAD}${WANT}(?:拿|來|給我)(?:一|1)?(?:張|頁|本)${LOOK}${KIND}?的?紙來?(?:${HAND}|寫字|畫畫)${END}`), 'both'],
  // 拿一張方格紙、新增一張五線譜、我要一張方格紙、給我五線譜紙
  [new RegExp(`^${LEAD}${WANT}(?:(?:開|新增|來)(?:一|1)?(?:張|頁|本|份)|(?:拿|給我)(?:(?:一|1)?(?:張|頁|本|份))?|${NEED})${LOOK}${SHEET}${END}`), 'sheet'],
  // 開一本數學的手寫筆記、開一本叫物理的手寫：有「的」就要說得出「一本」，不然像是要打開現有的那一本
  [new RegExp(`^${LEAD}${WANT}${OPEN}(?:一|1)?(?:本|個|份)(?:叫做?)?${PRE}的${HAND}(?:${BOOK}|紙|頁)?${USED}(?:吧|好了)?$`), 'hand'],
  // 開數學手寫本、開一本物理手寫筆記
  [new RegExp(`^${LEAD}${WANT}${OPEN}(?:(?:一|1)?(?:本|個|份))?${PRE}${HAND}${BOOK}${USED}(?:吧|好了)?$`), 'hand']
];
const clean = (text) => { const t = String(text || '').trim().replace(/[。.！!]+$/, ''); return t && t.length <= 40 ? t : ''; };
/** 開一本新的手寫 → { args: { paper?, title?, shape? }, score }｜null */
export function matchInk(text) {
  const t = clean(text); if (!t || /變成|轉成|辨識|認出/.test(t)) return null; let hit = null; for (const [re, how] of RULES) { const m = re.exec(t); if (m) { hit = { how, title: m.slice(1).find(Boolean)?.trim() }; break; } } if (!hit) return null;
  // 「開一本手寫叫做什麼好」是在問要叫什麼，不是標題
  if (/^(?:什麼|哪|啥)|嗎$/.test(hit.title || '')) return null;
  // 紙和形狀只看名稱以外的部分：「開一本手寫，標題叫方格練習」的方格是名字
  const at = hit.title ? t.lastIndexOf(hit.title) : -1, said = at < 0 ? t : t.slice(0, at) + ' ' + t.slice(at + hit.title.length), paper = paperOf(said), hand = hit.how !== 'sheet';
  return { args: { ...(paper && { paper }), ...(hit.title && { title: hit.title }), ...(/無限|很長/.test(said) && { shape: 'endless' }), ...(/橫的|橫式/.test(said) && { shape: 'wide' }) }, score: hand && (paper || hit.how === 'both') ? 0.9 : hand ? 0.84 : 0.88 };
}
// 手寫本加一頁、在手寫筆記後面再加兩頁方格紙。話裡要有「手寫」：光說「加一頁」可能是簡報、作品
const PAGE = new RegExp(`^${LEAD}${WANT}(?:在|幫|給|替)?(?:這一?本|我的)?${HAND}${BOOK}?(?:的?(?:最後面?|後面))?(?:再|多)?(?:加|新增|補)(${N})?(?:張|頁)(?:(${KIND})紙?)?$`);
/** 在手寫本後面加頁 → { args: { count?, paper? }, score }｜null */
export function matchInkPage(text) {
  const t = clean(text), m = t && PAGE.exec(t); if (!m) return null; const count = m[1] ? num(m[1]) : 1, paper = m[2] && paperOf(m[2] + '紙'); if (!(count >= 1 && count <= 20)) return null;
  return { args: { ...(count > 1 && { count }), ...(paper && { paper }) }, score: 0.9 };
}
// 把手寫轉成文字、把這頁手寫變成心智圖、辨識手寫。問「手寫怎麼轉成文字」的是在問，不是要做
const TO = new RegExp(`^${LEAD}${WANT}(?:把|將)?(這一?頁|這一?本|整本|這些|我的)?的?${HAND}(?:${BOOK}|的字|字)?(?:轉成|轉為|變成|辨識成|認成|做成|畫成)(文字|字|心智圖)$`), READ = new RegExp(`^${LEAD}${WANT}(?:辨識|讀出|認出)(這一?頁|這一?本|整本|我的)?的?${HAND}(?:${BOOK}|的字|字)?$`);
// 說的是哪裡：「這頁」「這一頁」是現在看到的那一頁，「這本」「整本」是整本；沒說就留給工具看現在開著什麼
const scopeOf = (w) => (/頁/.test(w || '') ? 'page' : /本/.test(w || '') ? 'book' : null);
/** 手寫變成文字或心智圖 → { what: 'text'｜'mindmap', scope: 'page'｜'book'｜null }｜null */
export function inkTo(text) { const t = clean(text), m = t && TO.exec(t), r = !m && t ? READ.exec(t) : null; return m ? { what: m[2] === '心智圖' ? 'mindmap' : 'text', scope: scopeOf(m[1]) } : r ? { what: 'text', scope: scopeOf(r[1]) } : null; }

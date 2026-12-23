// 考卷的規則：挑題、算分、錯題多久再考、檢查模型出的題。畫面在 paper.mjs，這裡不碰畫面。
import { addDays } from '../../core/time.mjs';
import { quizFrom, sentences, words, keywords, language as guess } from '../../text/index.mjs';
import { seeded, shuffle } from './bank/index.mjs';

/** 文字引擎分得出繁體簡體，這裡只需要知道是中文 */
export const language = (text) => { const l = guess(text) || 'zh'; return l.startsWith('zh') ? 'zh' : l; };
export const plain = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
export const answered = (q, a) => (q.type === 'short' ? !!a?.text?.trim() : q.type === 'cloze' ? !!String(a ?? '').trim() : a != null);
/** 簡答題機器判斷不準，照使用者自己對的結果算（a.ok） */
export function isRight(q, a) {
  if (!answered(q, a)) return false; if (q.type === 'short') return a.ok === true;
  return q.type === 'cloze' ? [q.answer, ...(q.also || [])].some((x) => plain(x) === plain(a)) : a === q.answer;
}
export const answerText = (q) => (q.type === 'cloze' || q.type === 'short' ? String(q.answer) : q.options[q.answer]);
export const givenText = (q, a) => (!answered(q, a) ? '沒有作答' : q.type === 'short' ? a.text : q.type === 'cloze' ? String(a) : q.options[a]);

export function score(questions, answers = {}) {
  const by = new Map(), wrong = []; let right = 0, waiting = 0;
  questions.forEach((q, i) => { const a = answers[q.id], ok = isRight(q, a), s = by.get(q.skill) || { skill: q.skill, right: 0, total: 0 }; s.total++; if (ok) { s.right++; right++; } else if (q.type === 'short' && a?.text && a.ok == null) waiting++; else wrong.push(i); by.set(q.skill, s); });
  return { right, total: questions.length, waiting, percent: questions.length ? Math.round((right / questions.length) * 100) : 0, by: [...by.values()], wrong };
}

/**
 * 從題庫挑題：各類輪流、沒做過的優先，同一篇文章的題目綁在一起。seen：Map(題號 → 做過幾次)
 * 同一個單字只考一次，不然一題考意思、一題考讀音會互相洩漏答案。
 */
export function pickQuestions(pool, count, { seed = String(Date.now()), seen = new Map() } = {}) {
  const units = new Map(); for (const q of pool) { const k = q.group || q.id; units.has(k) ? units.get(k).push(q) : units.set(k, [q]); }
  const lanes = new Map(); for (const [k, list] of units) { const s = list[0].skill; if (!lanes.has(s)) lanes.set(s, []); lanes.get(s).push({ k, list, times: Math.max(...list.map((q) => seen.get(q.id) || 0)) }); }
  const queues = [...lanes].map(([s, l]) => [s, shuffle(l, seed + s).sort((a, b) => a.times - b.times)]), out = [], used = new Set();
  const same = (q) => plain(q.options?.[q.answer] ?? q.answer) + '|' + q.skill;
  for (let more = true; more && out.length < count;) { more = false; for (const [, q] of queues) { while (q.length && out.length < count) { const u = q.shift(); if (u.list[0].skill === 'vocab' && used.has(same(u.list[0]))) continue; if (out.length && out.length + u.list.length > count + 1) continue; out.push(...u.list); u.list.forEach((x) => used.add(same(x))); more = true; break; } } }
  const order = ['vocab', 'grammar', 'reading', 'listening']; return out.sort((a, b) => (order.indexOf(a.skill) + 9) % 9 - (order.indexOf(b.skill) + 9) % 9);
}

// ---------- 錯題多久再考 ----------
export const LADDER = [1, 3, 7, 14];   // 錯了明天再考；連續答對就越隔越久，四次都對就不再出現
export function afterTry(m, right, day) {
  if (!right) return { step: 0, wrong: (m.wrong || 0) + 1, state: 'open', due: addDays(day, LADDER[0]), lastAt: day };
  const step = (m.step || 0) + 1; return step >= LADDER.length ? { step, state: 'cleared', due: null, lastAt: day } : { step, state: 'open', due: addDays(day, LADDER[step]), lastAt: day };
}

// ---------- 從文字出題：不用模型的作法 ----------
const STOP = new Set('about after again also although always among another anyone anything because become been before being between both could does doing during each either else ever every everyone everything from have having here himself herself however into itself just like made make many might more most much must myself never nobody none nothing often only other others over perhaps rather really same several should since some someone something still such than that their them themselves then there these they thing things think this those though three through together toward under until upon very want well were what when where whether which while will with within without would your yourself'.split(' '));
const CLAUSE = /[^。．!?！？\n]+[。．!?！？]?/g;
function sentencesOf(text, lang) { return (lang === 'en' || lang === 'ko' ? sentences(text) : text.match(CLAUSE) || []).map((s) => (typeof s === 'string' ? s : s.text || '').trim()).filter((s) => { const n = lang === 'en' ? s.split(/\s+/).length : [...s].length; return lang === 'en' ? n >= 6 && n <= 40 : n >= 10 && n <= 90; }); }
/** 每種語言「值得挖空」的詞：英文四個字母以上的實詞、日文有漢字或片假名的詞、韓文去掉助詞的名詞 */
function targets(s, lang, keys) {
  if (lang === 'en') return (s.match(/[A-Za-z][A-Za-z’'-]{3,}/g) || []).filter((w) => !STOP.has(w.toLowerCase()) && (s.indexOf(w) > 0 ? !/^[A-Z]/.test(w) : false));
  if (lang === 'ko') return s.split(/\s+/).map((w) => w.replace(/[\p{P}\p{S}]/gu, '').replace(/(?:에서는|에게서|으로는|에서|에게|까지|부터|으로|하고|이나|이라|은|는|이|가|을|를|에|의|도|만|와|과|로)$/u, '')).filter((w) => /^[가-힣]{2,}$/.test(w) && !/(?:다|요|고|서|면|니|지|게)$/.test(w));
  return words(s).map((w) => (typeof w === 'string' ? w : w.text)).filter((w) => (lang === 'ja' ? /[\u4e00-\u9fff\u30a0-\u30ff]/.test(w) && [...w].length >= 2 : [...w].length >= 2 && keys.has(w)));
}
const kindOf = (w, lang) => (lang === 'en' ? (/ing$/.test(w) ? 'ing' : /ed$/.test(w) ? 'ed' : /ly$/.test(w) ? 'ly' : /s$/.test(w) ? 's' : 'x') : /[ぁ-ん]$/.test(w) ? 'kana' : /^[\u30a0-\u30ff]+$/.test(w) ? 'kata' : 'word') + (lang === 'en' ? '' : '');
export function clozeQuiz(text, lang, count, prefix = 'q') {
  const keys = new Set(lang === 'zh' ? keywords(text, 40).map((k) => (typeof k === 'string' ? k : k.word || k.text)) : []), list = sentencesOf(text, lang).map((s) => ({ s, w: [...new Set(targets(s, lang, keys))] })), all = [...new Set(list.flatMap((x) => x.w))], out = [], used = new Set();
  for (const { s, w } of list) {
    if (out.length >= count) break; const rand = seeded(prefix + s), word = w.filter((x) => !used.has(x)).sort((a, b) => [...b].length - [...a].length)[0]; if (!word) continue;
    const near = all.filter((x) => x !== word && !s.includes(x) && !word.includes(x) && !x.includes(word)), wrong = near.sort((a, b) => (kindOf(b, lang) === kindOf(word, lang)) - (kindOf(a, lang) === kindOf(word, lang)) || Math.abs([...a].length - [...word].length) - Math.abs([...b].length - [...word].length) || rand() - 0.5).slice(0, 3);
    if (wrong.length < 3) continue; used.add(word); const id = `${prefix}.c${out.length}`, options = shuffle([word, ...wrong], id);
    out.push({ id, type: 'choice', skill: 'vocab', lang, q: s.replace(word, '（　）'), options, answer: options.indexOf(word), explain: '原文就是這樣寫的。', quote: s, from: 'mine' });
  }
  return out;
}
/** 把文字引擎的四種題型換成這裡的格式；是非題當成兩個選項的選擇題 */
export function adopt(q, i, prefix, lang) {
  const base = { id: `${prefix}.t${i}`, skill: 'note', lang, q: q.q, explain: q.explain || '', quote: typeof q.span === 'string' ? q.span : q.span?.text || '', from: 'mine' };
  if (q.type === 'truefalse') return { ...base, type: 'choice', options: ['對', '不對'], answer: q.answer === true || q.answer === '對' ? 0 : 1 };
  if (q.type === 'choice') { const n = typeof q.answer === 'number' ? q.answer : q.options.indexOf(q.answer); return n < 0 ? null : { ...base, type: 'choice', options: q.options, answer: n }; }
  return { ...base, type: q.type === 'cloze' ? 'cloze' : 'short', answer: String(q.answer) };
}
export function offlineQuiz(text, { count = 8, prefix = 'q', lang = language(text) } = {}) {
  const body = String(text || '').trim(); if (body.length < 20) throw new Error('字太少，出不了題。至少貼一小段課文');
  const own = lang === 'zh' ? quizFrom(body, { count }).map((q, i) => adopt(q, i, prefix, lang)).filter(Boolean) : [], out = [...own];
  if (out.length < count) for (const q of clozeQuiz(body, lang, count, prefix)) if (out.length < count && !out.some((x) => x.quote && x.quote === q.quote)) out.push(q);
  if (!out.length) throw new Error('這段文字找不到適合考的句子。多貼幾句完整的句子，或接上模型來出題'); return out;
}

// ---------- 模型出的題 ----------
const KIND = { choice: '四選一', cloze: '填空', short: '簡答' };
export function quizPrompt({ text, count, kinds = ['choice'], lang, level, skills, about }) {
  const shape = '{"items":[{"type":"choice|cloze|short","skill":"vocab|grammar|reading|note","q":"題目","options":["四個選項，只有 choice 要"],"answer":"正確答案的文字","explain":"為什麼對、其他為什麼不對，用繁體中文","quote":"原文裡能證明答案的那一句，一字不改"}]}';
  return text ? `根據下面的內容出 ${count} 題（${kinds.map((k) => KIND[k]).join('、')}）${level ? `，程度大約 ${level}` : ''}。答案一定要能從原文找到，quote 要照抄原文。選項要有迷惑性但只能有一個對的。輸出 ${shape}`
    : `出 ${count} 題${about}的原創練習題（${(skills || []).join('、')}），四選一。不要抄任何考古題。每題只能有一個正確答案，explain 用繁體中文說明。quote 留空字串。輸出 ${shape}`;
}
/** 逐題檢查：格式對、選項不重複、答案在選項裡、引用的句子真的在原文裡。不合格的丟掉，不拿去考人 */
export function checkQuiz(data, { text = '', prefix = 'ai', lang, level } = {}) {
  const items = Array.isArray(data) ? data : data?.items || [], src = plain(text), good = []; let dropped = 0;
  for (const it of items) {
    const type = ['choice', 'cloze', 'short'].includes(it?.type) ? it.type : 'choice', q = String(it?.q || '').trim(), quote = String(it?.quote || '').trim(), base = { id: `${prefix}.a${good.length}`, type, skill: ['vocab', 'grammar', 'reading', 'listening', 'note'].includes(it?.skill) ? it.skill : 'note', lang, level, q, explain: String(it?.explain || '').trim(), quote, from: 'ai' };
    const found = !src || (plain(quote).length >= 4 && src.includes(plain(quote))); if (!q || !base.explain || !found) { dropped++; continue; }
    if (type !== 'choice') { const a = String(it.answer ?? '').trim(); if (a) good.push({ ...base, answer: a }); else dropped++; continue; }
    const opts = (it.options || []).map((o) => String(o).replace(/^\s*[(（]?[A-Da-d1-4][.)）、]\s*/, '').trim()).filter(Boolean), raw = typeof it.answer === 'number' ? opts[it.answer] : String(it.answer ?? '').trim(), n = opts.findIndex((o) => plain(o) === plain(raw)), at = n >= 0 ? n : /^[A-D]$/i.test(raw || '') ? raw.toUpperCase().charCodeAt(0) - 65 : -1;
    if (opts.length < 3 || new Set(opts.map(plain)).size !== opts.length || at < 0 || at >= opts.length) { dropped++; continue; }
    const options = shuffle(opts, base.id + q); good.push({ ...base, options, answer: options.indexOf(opts[at]) });
  }
  return { good, dropped };
}
/** 模型沒成功時的前半句，後面接「先…」；訊息本身有沒有句號都接得起來 */
export const say = (e) => String(e?.message || '模型沒有回應').replace(/[。.\s]+$/, '') + '。';

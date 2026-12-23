// 題庫的入口：把各語言的精簡寫法變成一題一題的完整物件。題目的樣子（考卷、錯題本、出題都用同一種）：
//   { id, lang, level, skill, type:'choice'|'cloze'|'truefalse'|'short', q, options, answer（選擇題是第幾個，其他是文字）, explain, zh, passage:{title,text,zh}, say:[[誰,台詞]], from }
// from：'chizu' 芝芝自編｜'yuwen' 餘溫語伴學院｜'mine' 從自己的資料出的｜'ai' 模型出的
export const LANGS = {
  ja: { id: 'ja', name: '日文', test: 'JLPT', tts: 'ja-JP', levels: ['N5', 'N4', 'N3', 'N2', 'N1'], say: (lv) => lv, tone: 'berry' },
  ko: { id: 'ko', name: '韓文', test: 'TOPIK', tts: 'ko-KR', levels: ['1', '2', '3', '4', '5', '6'], say: (lv) => `${lv} 級`, tone: 'sky' },
  en: { id: 'en', name: '英文', test: 'CEFR', tts: 'en-US', levels: ['A2', 'B1', 'B2', 'C1'], say: (lv) => lv, tone: 'matcha' }
};
export const SKILLS = {
  vocab: { name: '單字', icon: 'whole-word' }, grammar: { name: '文法', icon: 'puzzle' }, reading: { name: '閱讀', icon: 'book-open-text' },
  listening: { name: '聽力', icon: 'headphones' }, writing: { name: '寫作', icon: 'pen-line' }, speaking: { name: '口說', icon: 'mic' }
};
export const TESTABLE = ['vocab', 'grammar', 'reading', 'listening'];   // 能自動改的四種；寫作與口說另外練
export const FROM = {
  chizu: '芝芝自編，不是官方考題', yuwen: '餘溫語伴學院題庫：自編，未經教師逐題校訂', mine: '從你的資料出的題', ai: '模型出的題，請對照原文'
};
export const levelName = (lang, lv) => LANGS[lang]?.say(lv) || lv || '';
export const testName = (lang, lv) => (LANGS[lang] ? `${LANGS[lang].name} ${levelName(lang, lv)}` : '');

const LOAD = { ja: () => import('./ja.mjs'), ko: () => import('./ko.mjs'), en: () => import('./en.mjs') };
const cache = new Map();
export async function rawBank(lang) {
  if (!LOAD[lang]) throw new Error('目前有日文、韓文、英文三種');
  if (!cache.has(lang)) cache.set(lang, LOAD[lang]().then((m) => m.default).catch((e) => { cache.delete(lang); throw e; }));
  return cache.get(lang);
}

/** 用題號當種子的打散：同一題每次選項順序相同，重看考卷不會換位置 */
export function seeded(seed) {
  let h = 2166136261; for (const c of String(seed)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(list, seed) { const a = [...list], r = seeded(seed); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function choice(id, [q, opts, explain, zh], more) {
  const options = shuffle(opts, id);
  return { id, type: 'choice', q, options, answer: options.indexOf(opts[0]), explain, ...(zh ? { zh } : {}), from: 'chizu', ...more };
}

/** 某語言某級數某一類的題目（只含能自動改的四類） */
export function expand(raw, lang, level, skill) {
  const set = raw[level]?.[skill] || [], base = { lang, level, skill }, id = (...n) => ['cz', lang, level, skill, ...n].join('.');
  if (skill === 'reading') return set.flatMap((r, i) => r.q.map((q, j) => choice(id(i, j), q, { ...base, group: id(i), passage: { title: r.t, text: r.ps, zh: r.pz } })));
  if (skill === 'listening') return set.map((l, i) => choice(id(i), l.q, { ...base, say: l.say, zh: l.pz }));
  return set.map((q, i) => choice(id(i), q, base));
}

/** 題目清單。extra：連餘溫語伴學院的題庫一起（量多很多） */
export async function questions({ lang, level, skills = TESTABLE, extra = true } = {}) {
  const raw = await rawBank(lang), own = skills.flatMap((s) => expand(raw, lang, level, s));
  if (!extra) return own;
  const more = await import('./yuwen.mjs').then((m) => m.extra({ lang, level, skills })).catch(() => []);   // 沒連過網路時讀不到，用自己的題目就好
  return [...own, ...more];
}
/** 作文長度：英文數單字，韓文連空格一起算（TOPIK 的稿紙也是），日文不算空白 */
export const sizeOf = (text, lang) => { const s = String(text || '').trim(); return lang === 'en' ? (s.match(/[A-Za-z0-9’'-]+/g) || []).length : lang === 'ko' ? [...s.replace(/\s+/g, ' ')].length : [...s.replace(/\s/g, '')].length; };
export const practice = async (lang, level, skill) => ((await rawBank(lang))[level]?.[skill] || []);

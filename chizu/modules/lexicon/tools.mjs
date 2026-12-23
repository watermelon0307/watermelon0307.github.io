// 給芝芝用的工具：加單字
import { store } from '../../core/store.mjs';
import { addWord, toCards, langName } from './words.mjs';
const LANG = { 日文: 'ja', 日語: 'ja', 英文: 'en', 英語: 'en', 韓文: 'ko', 韓語: 'ko', 中文: 'zh', 法文: 'fr', 德文: 'de', 西班牙文: 'es', 義大利文: 'it', 葡萄牙文: 'pt', 俄文: 'ru', 越南文: 'vi', 印尼文: 'id', 泰文: 'th' };
export function match(text) {
  const m = /^(?:請|幫我)*(?:加|新增|記下?|背)(?:一個|幾個)?(日文|日語|英文|英語|韓文|韓語|中文|法文|德文|西班牙文|義大利文|葡萄牙文|俄文|越南文|印尼文|泰文)?(?:的)?(?:單字|生字|詞彙|這個字)\s*[：:，,\n]?\s*([\s\S]+)$/.exec(String(text).trim()); if (!m) return null;
  const words = m[2].split(/\n|；|;/).map((l) => /^\s*([^=＝：:（(]+?)\s*(?:[（(]([^）)]+)[）)])?\s*(?:(?:[=＝：:]|\s-\s|是|→)\s*(.+?))?\s*$/.exec(l)).filter((x) => x?.[1]).map((x) => ({ word: x[1], ...(x[2] && { reading: x[2] }), ...(x[3] && { meaning: x[3] }), ...(m[1] && { lang: LANG[m[1]] }) })); return words.length ? { args: { words }, score: 0.9 } : null;
}
export function run({ words = [], card = false }) {
  if (!words.length) throw new Error('沒有給單字。'); const made = [], had = []; let n = 0;
  store.tx(`加 ${words.length} 個單字`, () => { for (const x of words.slice(0, 200)) { const r = addWord({ title: x.word, lang: x.lang, reading: x.reading || '', pos: x.pos || '', meaning: x.meaning || '', examples: x.example ? [{ text: x.example, trans: x.translation || '' }] : [], source: '' }); (r.had ? had : made).push(r.word); } if (card) n = toCards(made).n; });
  return { message: made.length ? `加了 ${made.slice(0, 5).map((w) => w.title).join('、')}${made.length > 5 ? ` 等 ${made.length} 個字` : ''}（${langName(made[0].lang)}）${n ? `，放進複習 ${n} 張` : ''}${had.length ? `；${had.length} 個本來就有` : ''}。` : `「${had[0].title}」本來就在單字本裡。`, ids: made.map((w) => w.id), open: made.length === 1 ? '#/lexicon/' + made[0].id : '#/lexicon', undo: made.length > 0 };
}

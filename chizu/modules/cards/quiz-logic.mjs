// 出一份測驗：選擇、聽寫、拼字、配對。純函式，亂數從 seed 進來。
// 題目來源 items：[{ id, term 要記的, meaning 意思, reading 讀音, lang, ask 填空的整句, options/answer 自帶選項 }]
import { plainText, answersOf } from './model.mjs';
export const QUIZ_TYPES = [{ v: 'choice', label: '選擇', icon: 'list-checks' }, { v: 'dictation', label: '聽寫', icon: 'headphones' }, { v: 'spell', label: '拼字', icon: 'spell-check' }, { v: 'match', label: '配對', icon: 'puzzle' }];
export const random = (seed) => { let s = Math.floor(seed * 2147483646) + 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; };
export const shuffle = (list, r) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const key = (s) => plainText(s).toLowerCase().replace(/\s+/g, '');
// 干擾選項：長度相近的優先，長短差太多一看就知道不是
export function distractors(right, pool, n, r) { const seen = new Set([key(right)]), len = plainText(right).length, list = shuffle(pool, r).filter((x) => x && !seen.has(key(x)) && seen.add(key(x))); return list.sort((a, b) => Math.abs(plainText(a).length - len) - Math.abs(plainText(b).length - len)).slice(0, Math.max(n * 2, n)).sort(() => r() - 0.5).slice(0, n); }
const longish = (s) => plainText(s).length > 24;
function make(type, it, all, r) {
  if (it.options?.length) return { type: 'choice', item: it, ask: it.term, options: shuffle(it.options, r), right: it.answer.map((i) => it.options[i]) };
  if (it.ask) { const others = distractors(it.meaning, all.filter((x) => x.ask).map((x) => x.meaning), 3, r); return others.length >= 2 && type !== 'spell' ? { type: 'choice', item: it, ask: it.ask, options: shuffle([it.meaning, ...others], r), right: [it.meaning] } : { type: 'spell', item: it, ask: it.ask, right: answersOf(it.meaning) }; }
  const words = [...answersOf(it.term), it.reading].filter(Boolean);
  if (type === 'dictation') return { type, item: it, right: words }; if (type === 'spell') return longish(it.term) ? make('choice', it, all, r) : { type, item: it, ask: it.meaning, right: words };
  const back = r() < 0.4 && !longish(it.term), right = back ? it.term : it.meaning, others = distractors(right, all.filter((x) => !x.ask && !x.options?.length).map((x) => (back ? x.term : x.meaning)), 3, r); return others.length ? { type: 'choice', item: it, ask: back ? it.meaning : it.term, options: shuffle([right, ...others], r), right: [right] } : { type: 'spell', item: it, ask: it.meaning, right: words };
}
// → [{ type, item, ask, options, right:[可以接受的答案] } | { type:'match', items:[…] }]
export function buildQuiz(items, { types = ['choice'], count = 10, pool = items, seed = Math.random() } = {}) {
  const r = random(seed), use = shuffle(items.filter((x) => x.term || x.ask), r).slice(0, count), plain = types.filter((t) => t !== 'match'), out = [], left = use.slice();
  if (types.includes('match')) { const can = left.filter((x) => !x.ask && !x.options?.length && !longish(x.term) && !longish(x.meaning)), size = Math.min(5, can.length), groups = plain.length ? Math.min(1, Math.floor(can.length / 4)) : Math.floor(can.length / 3) ? Math.ceil(can.length / 5) : 0; for (let g = 0; g < groups; g++) { const part = [], seen = new Set(); for (const x of can) { if (part.length >= size) break; if (left.includes(x) && !seen.has(key(x.meaning)) && !seen.has(key(x.term))) { part.push(x); seen.add(key(x.meaning)); seen.add(key(x.term)); } } if (part.length < 3) break; part.forEach((x) => left.splice(left.indexOf(x), 1)); out.push({ type: 'match', items: part, right: shuffle(part, r) }); } }
  const kinds = plain.length ? plain : ['choice']; left.forEach((it, i) => out.push(make(kinds[i % kinds.length], it, pool, r))); return plain.length && out[0]?.type === 'match' ? [...out.slice(1), out[0]] : out;
}
export const asked = (list) => list.reduce((n, q) => n + (q.type === 'match' ? q.items.length : 1), 0);

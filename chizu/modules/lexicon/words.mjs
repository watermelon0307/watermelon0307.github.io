// 單字：存取、熟悉程度、變成卡片。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { createCards, gradeCard, deckAt, cards } from '../cards/data.mjs';
import { cardsOf, frontKey } from '../cards/model.mjs';
import { stateOf } from '../cards/plan.mjs';
import { fillReading } from './read.mjs';

export const LANGS = { ja: ['日文', 'ja-JP'], en: ['英文', 'en-US'], ko: ['韓文', 'ko-KR'], zh: ['中文', 'zh-TW'], fr: ['法文', 'fr-FR'], de: ['德文', 'de-DE'], es: ['西班牙文', 'es-ES'], it: ['義大利文', 'it-IT'], pt: ['葡萄牙文', 'pt-PT'], ru: ['俄文', 'ru-RU'], vi: ['越南文', 'vi-VN'], id: ['印尼文', 'id-ID'], th: ['泰文', 'th-TH'] };
export const langName = (l) => LANGS[l]?.[0] || '其他', voiceOf = (l) => LANGS[l]?.[1] || null;
export const guessLang = (s) => (/[\u3040-\u30ff]/.test(s) ? 'ja' : /[\uac00-\ud7af]/.test(s) ? 'ko' : /[\u0e00-\u0e7f]/.test(s) ? 'th' : /[\u0400-\u04ff]/.test(s) ? 'ru' : /[\u3400-\u9fff]/.test(s) ? settings.peek('lexicon.han', 'ja') : settings.peek('lexicon.latin', 'en'));
export const READ_LABEL = { ja: ['假名', '羅馬字'], zh: ['注音', '拼音'], en: ['音標', null], ko: ['讀音', '羅馬字'] };
export const words = () => store.all('word');
export const sameWord = (title, lang) => { const k = frontKey(title); return words().find((w) => w.lang === lang && frontKey(w.title) === k); };

// ---------- 熟悉程度：看卡片記得多牢，沒有卡片就看自己標的 ----------
export const LEVELS = ['還沒學', '剛認識', '有點熟', '熟', '很熟'];
export function cardsByWord() { const m = new Map(); for (const c of cards()) if (c.wordId) (m.get(c.wordId) || m.set(c.wordId, []).get(c.wordId)).push(c); return m; }
export function familiarity(w, list = []) { const seen = list.filter((c) => stateOf(c) !== 'new' && c.srs?.stability); if (!seen.length) return w.known || 0; const s = Math.min(...seen.map((c) => c.srs.stability)); return s < 4 ? 1 : s < 21 ? 2 : s < 90 ? 3 : 4; }

// ---------- 變成卡片 ----------
export const CARD_KINDS = [{ v: 'mean', label: '看字想意思', icon: 'eye' }, { v: 'recall', label: '看意思想字', icon: 'brain' }, { v: 'listen', label: '聽音', icon: 'headphones' }, { v: 'spell', label: '拼字', icon: 'spell-check' }, { v: 'fill', label: '例句填空', icon: 'text-cursor-input' }];
// 日文、中文的讀音標在字上面；其他語言把音標放在補充
const head = (w) => (w.reading && ['ja', 'zh'].includes(w.lang) && w.reading !== w.title ? `${w.title}[${w.reading}]` : w.title);
const stem = (w, ex) => { const s = ex.text, hit = /\[([^\]]+)\]/.exec(s); if (hit) return s.replace(hit[0], `{{c1::${hit[1]}}}`); const tries = [w.title, w.title.replace(/[るうくぐすつぬぶむいだ]$/, ''), w.title.replace(/(?:e|y)$/i, '')].filter((x) => x.length > (w.lang === 'en' ? 2 : 0)); for (const t of tries) { const i = s.toLowerCase().indexOf(t.toLowerCase()); if (i >= 0) return `${s.slice(0, i)}{{c1::${s.slice(i, i + t.length)}}}${s.slice(i + t.length)}`; } return null; };
export const plainExample = (s) => String(s || '').replace(/\[([^\]]+)\]/g, '$1');
export function specsOf(w, kinds) {
  const lang = voiceOf(w.lang), ex = w.examples?.[0], pic = w.image ? `\n![](${w.image})` : '', note = [!['ja', 'zh'].includes(w.lang) && w.reading, w.pos, ex && `${plainExample(ex.text)}${ex.trans ? `\n${ex.trans}` : ''}`].filter(Boolean).join('\n'), base = { extra: note, lang, wordId: w.id, tags: w.tags || [] }, out = [];
  if (kinds.includes('mean') && kinds.includes('recall')) out.push({ ...base, type: 'both', front: head(w), back: w.meaning + pic }); else if (kinds.includes('mean')) out.push({ ...base, type: 'basic', front: head(w), back: w.meaning + pic }); else if (kinds.includes('recall')) out.push({ ...base, type: 'basic', front: w.meaning + pic, back: head(w) });
  if (kinds.includes('listen')) out.push({ ...base, type: 'listen', front: w.title, back: w.meaning }); if (kinds.includes('spell')) out.push({ ...base, type: 'spell', front: w.meaning, back: w.reading && w.lang === 'ja' ? `${w.reading}` : w.title }); const f = kinds.includes('fill') && ex && stem(w, ex); if (f) out.push({ ...base, type: 'cloze', text: f, extra: [w.meaning, ex.trans].filter(Boolean).join('\n') }); return out;
}
export const defaultKinds = () => settings.peek('lexicon.kinds', ['mean', 'recall']);
export const deckOf = (lang) => deckAt(['詞庫', langName(lang)]);
export function toCards(list, kinds = defaultKinds(), { deckId } = {}) { return store.tx(`把 ${list.length} 個單字變成卡片`, () => { let n = 0; const ids = []; for (const w of list) { const specs = specsOf(w, kinds); if (!w.meaning || !specs.length) continue; const r = createCards(specs, { deckId: deckId || deckOf(w.lang).id, source: 'lexicon' }); n += r.ids.length; ids.push(...r.ids); } return { n, ids }; }); }
// 單字改了，從它做出來的卡片一起改；自己動過手腳的題型不會被拆掉
export function syncCards(w) { const list = cards().filter((c) => c.wordId === w.id && c.source === 'lexicon'); if (!list.length) return; const has = new Set(list.map((c) => c.type)), kinds = [has.has('both') && ['mean', 'recall'], has.has('basic') && [frontKey(list.find((c) => c.type === 'basic').back) === frontKey(w.title) ? 'recall' : 'mean'], has.has('listen') && 'listen', has.has('spell') && 'spell', has.has('cloze') && 'fill'].flat().filter(Boolean); for (const spec of specsOf(w, kinds)) for (const x of cardsOf(spec)) { const c = list.find((k) => k.type === x.type && (k.ord ?? 0) === (x.ord ?? 0)); if (c) store.update(c.id, { front: x.front, back: x.back, text: x.text, extra: x.extra, lang: x.lang }); } }
// 考錯了：有卡片就排回今天，沒有就做一張
export function wrongAgain(w) { const list = cards().filter((c) => c.wordId === w.id && !c.srs?.suspended); if (list.length) { gradeCard(list[0], 1); return; } const r = toCards([w], ['mean', 'recall']); if (r.ids[0]) gradeCard(store.peek(r.ids[0]), 1); }

// ---------- 加單字 ----------
export function addWord(data, { label = '加單字' } = {}) {
  const title = String(data.title || '').trim(); if (!title) throw new Error('先打要加的單字。'); const lang = data.lang || guessLang(title), had = sameWord(title, lang); if (had) return { word: had, had: true };
  return { word: store.create('word', { ...data, title, lang, ...fillReading({ lang, title, reading: data.reading || '', roman: data.roman || '' }), addedAt: nowISO() }, { label }), had: false };
}
export const itemOf = (w) => ({ id: w.id, term: w.title, meaning: w.meaning, reading: w.reading, lang: voiceOf(w.lang) });

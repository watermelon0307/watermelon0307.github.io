// 閱讀實驗室的計算：難度、生字、人物與名詞在哪裡出現、找段落、對照兩個版本。都在這台裝置上算。
import { textAt, sumsOf, whereOf, sentenceOf } from './logic.mjs';
import { sentences, tokens, language } from '../../text/seg.mjs';
import { keywords } from '../../text/keywords.mjs';
import { isStop, isSurname } from '../../text/lexicon.mjs';
import { align, similarity, diffWords } from '../../text/diff.mjs';
import { hanRank, isCommonEn } from './common.mjs';
const HAN = /[\u3400-\u9fff]/, breathe = () => new Promise((r) => setTimeout(r));
/** 太大的書取樣：頭、中、尾平均各拿一些，不只看開頭 */
export function sampleOf(pack, max = 60000) { const n = pack.chapters.length, total = pack.chapters.reduce((s, c) => s + c.len, 0), out = []; let left = max; if (total <= max) return pack.chapters.map((_, c) => textAt(pack, c)).join('\n'); const each = Math.max(1500, Math.floor(max / Math.min(n, 30))), step = Math.max(1, Math.floor(n / 30)); for (let c = 0; c < n && left > 0; c += step) { const t = textAt(pack, c).slice(0, each); out.push(t); left -= t.length; } return out.join('\n'); }
export const langIn = (pack) => { const l = pack.meta?.language || ''; return /^ja/.test(l) ? 'ja' : /^zh/.test(l) ? 'zh' : /^ko/.test(l) ? 'ko' : l ? 'en' : String(language(sampleOf(pack, 3000))).slice(0, 2); };

// ── 難度 ──
export const LEVELS = ['很好讀', '好讀', '普通', '有點難', '很難'];
const grade = (v, cuts) => cuts.filter((c) => v > c).length + 1;
export function difficulty(text, lang = 'zh') {
  const list = sentences(text).slice(0, 1500); if (!list.length) return null; const cjk = lang === 'zh' || lang === 'ja';
  if (cjk) {
    const han = [...text].filter((c) => HAN.test(c)), per = list.reduce((n, s) => n + s.replace(/[^\p{L}\p{N}]/gu, '').length, 0) / list.length, rare = han.filter((c) => hanRank(c) === 5).length / (han.length || 1), mid = han.filter((c) => hanRank(c) >= 4).length / (han.length || 1), kinds = new Set(han).size;
    const a = grade(per, [13, 20, 28, 40]), b = grade(rare * 100 + mid * 20, [1.2, 2.6, 4.5, 8]); return { level: Math.round(a * .5 + b * .5), per: Math.round(per), rare: Math.round(rare * 1000) / 10, kinds, unit: '個字', parts: { sentence: a, words: b } };
  }
  const words = text.match(/[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f'’-]*/g) || [], per = words.length / list.length, hard = words.filter((w) => w.length > 3 && !isCommonEn(w)).length / (words.length || 1), syl = words.reduce((n, w) => n + Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) || []).length), 0) / (words.length || 1);
  const ease = 206.835 - 1.015 * per - 84.6 * syl, a = grade(per, [10, 15, 21, 28]), b = grade(-ease, [-80, -65, -50, -30]); return { level: Math.round(a * .4 + b * .6), per: Math.round(per), rare: Math.round(hard * 1000) / 10, kinds: new Set(words.map((w) => w.toLowerCase())).size, unit: '個詞', ease: Math.round(ease), parts: { sentence: a, words: b } };
}

// ── 生字 ──
const RUBY = /<ruby\b[^>]*>([\s\S]*?)<\/ruby>/g, strip = (s) => s.replace(/<[^>]*>/g, '');
/** 書裡標了注音的詞，讀音直接拿來用 */
export function rubyIn(html) { const out = new Map(); for (const m of html.matchAll(RUBY)) { const word = strip(m[1].replace(/<(rt|rp)\b[^>]*>[\s\S]*?<\/\1>/g, '')).trim(), read = [...m[1].matchAll(/<rt\b[^>]*>([\s\S]*?)<\/rt>/g)].map((x) => strip(x[1])).join('').trim(); if (word && read && HAN.test(word)) out.set(word, read); } return out; }
export async function newWords(pack, { known = new Set(), max = 200, lang = langIn(pack) } = {}) {
  const found = new Map(), read = new Map(); let spent = 0;
  for (let c = 0; c < pack.chapters.length && spent < 400000; c++) {
    const t = textAt(pack, c); spent += t.length; if (lang === 'ja' || lang === 'zh') rubyIn(pack.chapters[c].html).forEach((v, k) => read.set(k, v));
    for (const k of tokens(t)) {
      if (k.type !== 'word' && k.type !== 'latin') continue; const w = k.type === 'latin' ? k.text.toLowerCase() : k.text; if (known.has(w)) continue; let score = 0;
      if (lang === 'en') { if (k.type !== 'latin' || w.length < 4 || isCommonEn(w) || !/^[a-z\u00c0-\u024f'’-]+$/.test(w)) continue; score = w.length; }
      else { if (!HAN.test(w) || w.length > 6) continue; const r = [...w].filter((x) => HAN.test(x)).map(hanRank), top = Math.max(...r); if (lang === 'ja' ? top < 3 && !read.has(w) : top < 5) continue; score = top * 10 + r.filter((x) => x > 3).length; }
      const h = found.get(w); if (h) { h.count++; if (/^[A-Z]/.test(k.text)) h.caps++; } else found.set(w, { word: w, count: 1, caps: /^[A-Z]/.test(k.text) ? 1 : 0, c, from: k.from, to: k.to, score });
    }
    if (c % 20 === 19) await breathe();
  }
  return [...found.values()].filter((x) => !(lang === 'en' && x.caps === x.count)).sort((a, b) => b.score - a.score || b.count - a.count).slice(0, max).map((x) => ({ ...x, reading: read.get(x.word) || '', sentence: sentenceOf(textAt(pack, x.c), x.from) }));
}

// ── 人物與名詞 ──
const SAY = /([\u4e00-\u9fff]{2,4}?)(?=(?:笑著|輕聲|小聲|大聲|低聲|點頭|搖頭|忽然|突然|又|也|就|便|只|卻|才|慢慢|沒有|正在)?(?:說|说|道|問|问|答|笑|想|看|走|站|坐|點|搖|叫|喊|嘆|叹|愣|轉|拿|抬|聽))/g, CALL = /(?:阿|小|老)[\u4e00-\u9fff](?![\u4e00-\u9fff]*(?:時候|学|學校))|[\u4e00-\u9fff]{1,2}(?:先生|小姐|太太|老師|老师|伯|叔|姨|嬸|婆婆|爺爺|奶奶|醫生|经理|經理|店長)/g;
const NOTNAME = /[的了著是在我你他她它們这這那有不沒个個一也就都和跟把被讓给給從到上下裡里很再又只還还才會会要能可以]/;
export async function namesIn(pack, { bins = 60, max = 10 } = {}) {
  const sample = sampleOf(pack, 120000), tally = new Map(), add = (w, n = 1) => tally.set(w, (tally.get(w) || 0) + n);
  for (const m of sample.matchAll(SAY)) for (let k = 2; k <= Math.min(3, m[1].length); k++) { const w = m[1].slice(-k); if ((isSurname(w[0]) && k > 1 || /^[阿小老]/.test(w)) && !NOTNAME.test(w)) add(w); } for (const m of sample.matchAll(CALL)) if (!NOTNAME.test(m[0])) add(m[0]);
  for (const m of sample.matchAll(/([.!?]\s+)?\b([A-Z][a-z]{2,}(?:\s[A-Z][a-z]{2,})?)\b/g)) if (!m[1] && !isCommonEn(m[2].split(' ')[0])) add(m[2]);
  const least = sample.length > 20000 ? 4 : 2; let people = [...tally].filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([w]) => w); people = people.filter((w, i) => !people.some((x, k) => k !== i && x.length > w.length && x.includes(w) && countOf(sample, x) >= countOf(sample, w) * .6)).slice(0, max);
  const nouns = keywords(sample, { top: 24 }).map((k) => k.word).filter((w) => w.length > 1 && !isStop(w) && !people.some((p) => p.includes(w) || w.includes(p))).slice(0, max);
  const sums = sumsOf(pack), total = sums.at(-1), out = new Map([...people.map((name) => [name, { name, who: true, count: 0, bins: Array(bins).fill(0), spots: [] }]), ...nouns.map((name) => [name, { name, who: false, count: 0, bins: Array(bins).fill(0), spots: [] }])]);
  for (let c = 0; c < pack.chapters.length; c++) { const t = textAt(pack, c); for (const x of out.values()) for (let i = t.indexOf(x.name); i >= 0; i = t.indexOf(x.name, i + x.name.length)) { const b = Math.min(bins - 1, Math.floor(((sums[c] + i) / total) * bins)); x.count++; x.bins[b]++; if (!x.spots[b]) x.spots[b] = { c, from: i, to: i + x.name.length }; } if (c % 25 === 24) await breathe(); }
  const list = [...out.values()].filter((x) => x.count > 1).sort((a, b) => b.count - a.count); return { people: list.filter((x) => x.who), nouns: list.filter((x) => !x.who) };
}
const countOf = (t, w) => { let n = 0; for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + w.length)) n++; return n; };

// ── 找段落（問書的離線作法，也是給模型看的依據） ──
export function passagesFor(pack, question, { top = 5, fold = (s) => s.toLowerCase() } = {}) {
  const want = [...new Set(tokens(question).filter((t) => t.type !== 'punct' && !isStop(t.text) && !/^(?:什麼|什么|為什麼|怎麼|誰|哪裡|哪|嗎|呢|幾|多少|這本書|書|裡面|who|what|why|when|where|how|does|did)$/i.test(t.text)).map((t) => fold(t.text)))]; if (!want.length) return [];
  const paras = []; for (let c = 0; c < pack.chapters.length; c++) { const t = textAt(pack, c); let at = 0; for (const p of t.split('\n')) { if (p.trim().length > 7) paras.push({ c, from: at, to: at + p.length, text: p.trim(), key: fold(p) }); at += p.length + 1; } }
  const idf = new Map(want.map((w) => [w, Math.log(1 + paras.length / (1 + paras.filter((p) => p.key.includes(w)).length))]));
  return paras.map((p) => { let s = 0, hit = 0; for (const w of want) { const n = countOf(p.key, w); if (n) { hit++; s += idf.get(w) * (1 + Math.log(n)) * Math.min(3, w.length); } } return { ...p, score: (s * (1 + hit * .4)) / Math.sqrt(1 + p.text.length / 160) }; }).filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, top).map(({ key, ...p }) => ({ ...p, where: whereOf(pack, p.c) }));
}

// ── 對照兩個版本 ──
const paragraphs = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
/** → [{ op:'same'|'edit'|'add'|'del', a, b, words }]：先找一字不差的段落當錨點，中間再找最像的配對 */
export function compareText(one, two) {
  const A = paragraphs(one), B = paragraphs(two), link = align(A, B), out = []; let i = 0, j = 0;
  const gap = (ai, bi) => { while (i < ai || j < bi) { if (i >= ai) { out.push({ op: 'add', b: B[j++] }); continue; } if (j >= bi) { out.push({ op: 'del', a: A[i++] }); continue; } let best = -1, score = .34; for (let k = j; k < Math.min(bi, j + 6); k++) { const s = similarity(A[i], B[k]); if (s > score) { score = s; best = k; } } if (best < 0) { out.push({ op: 'del', a: A[i++] }); continue; } while (j < best) out.push({ op: 'add', b: B[j++] }); out.push({ op: 'edit', a: A[i], b: B[j], words: diffWords(A[i++], B[j++]) }); } };
  for (let k = 0; k < A.length; k++) if (link[k] >= 0) { gap(k, link[k]); out.push({ op: 'same', a: A[k], b: B[link[k]] }); i = k + 1; j = link[k] + 1; } gap(A.length, B.length); return out;
}
/** 語言不同（原文與譯本）就不比字，一段對一段排 */
export function pairText(one, two) { const A = paragraphs(one), B = paragraphs(two), n = Math.max(A.length, B.length); return Array.from({ length: n }, (_, i) => ({ op: 'pair', a: A[Math.floor((i * A.length) / n)] === A[Math.floor(((i - 1) * A.length) / n)] && i ? '' : A[Math.floor((i * A.length) / n)], b: B[Math.floor((i * B.length) / n)] === B[Math.floor(((i - 1) * B.length) / n)] && i ? '' : B[Math.floor((i * B.length) / n)] })); }

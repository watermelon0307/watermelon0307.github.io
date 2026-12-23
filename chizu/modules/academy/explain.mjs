// 講解課文。沒有模型時做得到的：斷詞、查單字表、認句型、估難度；翻譯與整段講解要有模型。
import { words as cut, sentences, stats } from '../../text/index.mjs';
import { language } from './quiz.mjs';
import { LANGS } from './bank/index.mjs';
import { findPatterns } from './patterns.mjs';

export { language };
/** 切段：空行分段；整份沒有空行就一行一段，太長的再按句子切，手機上一段一眼看得完 */
export function paragraphsOf(text) {
  const src = String(text || '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').trim(); if (!src) return [];
  const blocks = /\n\s*\n/.test(src) ? src.split(/\n\s*\n+/) : src.split('\n'), out = [];
  for (const b of blocks) { const t = b.trim(); if (!t) continue; if ([...t].length <= 420) { out.push(t); continue; } let now = ''; for (const s of t.match(/[^。．.!?！？\n]+[。．.!?！？」』”"]*\s*|\n/g) || [t]) { if (now && [...(now + s)].length > 320) { out.push(now.trim()); now = ''; } now += s; } if (now.trim()) out.push(now.trim()); }
  return out;
}

// ---------- 查單字 ----------
const ROW = { う: 'わいうえおっ', く: 'かきくけこいっ', ぐ: 'がぎぐげごい', す: 'さしすせそ', つ: 'たちつてとっ', ぬ: 'なにぬねのん', ぶ: 'ばびぶべぼん', む: 'まみむめもん', る: 'らりるれろっまてたなよさ' };
const KO_TAIL = /^(?:이|가|은|는|을|를|에|의|도|만|와|과|로|랑|나|들|께|님|씨|에서|에게|에는|에도|한테|부터|까지|으로|하고|처럼|보다|이나|마다|이랑|들이|들은|들을|들과|들의|께서|이에요|예요|입니다|이고|이다|인|일|에서는|으로는|이라고|라고|이라는|라는|이었다|였다|이지만|지만|부터는|까지는)$/;
// 一個音節的詞幹（가다、사다）很容易認錯，後面整段都要是語尾才算
const KO_END = /^(?:다|고|지|지만|지요|죠|면|서|면서|며|는|는데|던|기|기로|게|자|니|니까|네|네요|요|러|려고|도|야|야지|았다|었다|아요|어요|아서|어서|습니다|은|을|으면)$/, KO_FINAL = /^(?:ᆫ(?:다)?|ᆯ(?:게요?|까요?|래요?|수록)?|ᆷ|ᆸ(?:니다|니까|시다)|ᆻ(?:다|어요|어|던|습니다|지만|는데|으면|고))$/;
const nfd = (s) => s.normalize('NFD');
function indexOf(dict, lang) {
  const map = new Map(), add = (k, e) => { if (k && !map.has(k)) map.set(k, e); };
  for (const e of dict) {
    if (lang === 'en') { add(e.w.toLowerCase(), e); continue; }
    if (lang === 'ko') { add(e.w, e); if (/[다]$/.test(e.w) && e.w.length > 1) (map.stems ||= []).push([nfd(e.w.slice(0, -1)), e, e.w.length - 1]); continue; }
    add(e.w, e); if (e.r && [...e.r].length >= 3) add(e.r, e); const last = e.w.at(-1), stem = e.w.slice(0, -1);
    if (/動/.test(e.p) && ROW[last] && stem) (map.stems ||= []).push([stem, e, ROW[last]]); else if (/形/.test(e.p) && last === 'い' && stem) (map.stems ||= []).push([stem, e, 'いくかけさ']);
  }
  map.stems?.sort((a, b) => b[0].length - a[0].length); return map;
}
function english(w, map) { const s = w.toLowerCase().replace(/[’']s$/, ''), tries = [s, s.replace(/ies$/, 'y'), s.replace(/es$/, ''), s.replace(/s$/, ''), s.replace(/ied$/, 'y'), s.replace(/ed$/, ''), s.replace(/d$/, ''), s.replace(/ing$/, ''), s.replace(/ing$/, 'e'), s.replace(/(.)\1ing$/, '$1'), s.replace(/(.)\1ed$/, '$1')]; for (const t of tries) if (map.has(t)) return map.get(t); return null; }
function korean(w, map) {
  if (map.has(w)) return map.get(w); for (let n = w.length - 1; n > 0; n--) { const e = map.get(w.slice(0, n)); if (e && (KO_TAIL.test(w.slice(n)) || (/^(?:하|해|했|합|한|할)/.test(w.slice(n)) && n > 1))) return e; }
  const d = nfd(w); for (const [stem, e, len] of map.stems || []) { if (d.startsWith(stem) && (len > 1 || KO_END.test(d.slice(stem.length).normalize('NFC')) || KO_FINAL.test(d.slice(stem.length, stem.length + 1) + d.slice(stem.length + 1).normalize('NFC')))) return e; const last = stem.at(-1), join = { 'ᅵ': 'ᅧ', 'ᅮ': 'ᅯ' }[last]; if (join && len > 1 && d.startsWith(stem.slice(0, -1) + join)) return e; if (stem.endsWith('하') && d.startsWith(stem.slice(0, -1) + 'ᅢ')) return e; } return null;
}
function japanese(w, map) { if (map.has(w)) return map.get(w); for (const [stem, e, tail] of map.stems || []) if (w.startsWith(stem) && w.length > stem.length && tail.includes(w[stem.length])) return e; const cutTail = w.replace(/(?:でした|です|だった|だ|に|な|で|を|が|は|も|の|と)$/, ''); return cutTail !== w && cutTail ? map.get(cutTail) || null : null; }
export function makeLookup(dict, lang) { const map = indexOf(dict || [], lang), find = { en: english, ko: korean, ja: japanese }[lang]; return (w) => (find ? find(w, map) : null); }

// 斷詞常把動詞後面的「いいという」也黏進來，依活用的語尾切短，底線才只畫在那個字上
const JA_VERB = /^[ぁ-ん]?(?:な(?:い(?:で)?|く(?:て)?|かった|ければ)|ま(?:した|しょう|せん(?:でした)?|す)|(?:て|で)(?:い(?:る|た|て|ます|ました|ない)|しま(?:う|った|い)|み(?:る|た|て)|お(?:く|いた|いて)|く(?:る|れる|れた|れて|ださい)|き(?:た|て)|あ(?:る|った))|(?:ら)?れ(?:る|た|て|ば|ない|ます|ました)|させ(?:る|た|て|ない)|た(?:い|く(?:ない|て)?|かった|ら|り)|だ(?:ら|り)|ば|た|だ|て|で|よう|ず|そう|ながら|やすい|にくい|すぎ(?:る|た))+|^る?/, JA_ADJ = /^(?:くな(?:い|る|った|って)|くて|く|かった(?:ら)?|ければ|さ|そう|い)?/;
function headLength(w, e) {
  if (w.startsWith(e.w)) return e.w.length; const stem = e.w.slice(0, -1); if (!stem || !w.startsWith(stem) || !/動|形/.test(e.p)) return w.length;
  const m = (/動/.test(e.p) ? JA_VERB : JA_ADJ).exec(w.slice(stem.length)); return Math.min(w.length, stem.length + (m?.[0].length || 1));
}
/** 一段話切成可以點的字：[{ t 文字, word 是不是字, e 單字表裡的那一筆 }] */
export function tokensOf(text, lang, lookup = () => null) {
  if (lang === 'en') return (text.match(/[A-Za-z][A-Za-z’'-]*|[^A-Za-z]+/g) || []).map((t) => (/^[A-Za-z]/.test(t) ? { t, word: true, e: lookup(t) } : { t }));
  if (lang === 'ko') return (text.match(/[가-힣]+|[^가-힣]+/g) || []).map((t) => (/^[가-힣]/.test(t) ? { t, word: true, e: lookup(t) } : { t }));
  const out = []; let at = 0; for (const raw of cut(text)) { const w = typeof raw === 'string' ? raw : raw.text, i = text.indexOf(w, at); if (i < 0) continue; if (i > at) out.push({ t: text.slice(at, i) }); const real = /[\p{L}\p{N}]/u.test(w); if (!real) out.push({ t: w }); else { const e = lookup(w), n = e ? headLength(w, e) : w.length; out.push({ t: w.slice(0, n), word: true, e }); if (n < w.length) out.push({ t: w.slice(n), word: true, e: lookup(w.slice(n)) }); } at = i + w.length; } if (at < text.length) out.push({ t: text.slice(at) }); return out;
}

/** 難度估計：認得的字落在哪幾級，加上句子長度。單字表不大，只能說「大約」 */
export function levelOf(text, lang, tokens) {
  const L = LANGS[lang]; if (!L) return null; const known = tokens.filter((x) => x.e), rank = { ja: ['N5', 'N4', 'N3', 'N2', 'N1'], ko: ['1', '2', '3', '4', '5', '6'], en: ['A1', 'A2', 'B1', 'B2', 'C1'] }[lang];
  const list = sentences(text).map((s) => (typeof s === 'string' ? s : s.text)), len = list.length ? list.reduce((n, s) => n + (lang === 'en' ? s.split(/\s+/).length : [...s].length), 0) / list.length : 0, steps = { ja: [16, 26, 38, 52], ko: [16, 26, 36, 48, 60], en: [8, 12, 17, 23] }[lang];
  const byLen = steps.filter((n) => len > n).length, pats = findPatterns(text, lang).map((p) => rank.indexOf(p.level)).filter((n) => n >= 0), uniq = [...new Map(known.map((x) => [x.e.w, x.e])).values()], lv = uniq.map((e) => rank.indexOf(e.lv)).filter((n) => n >= 0).sort((a, b) => a - b), top = lv.length >= 4 ? lv[Math.floor(lv.length * 0.8)] : null, hard = pats.length ? Math.max(...pats) : null;
  const votes = [byLen, top, hard].filter((n) => n != null), n = Math.min(rank.length - 1, Math.round(votes.reduce((a, b) => a + b, 0) / votes.length)), code = rank[n];
  return { level: code, name: L.levels.includes(code) ? L.say(code) : code, words: uniq.length, length: Math.round(len) };
}
/** 整份教材的生字表：照出現次數，附意思與級數；單字表沒有的另外列（最多 60 個） */
export function wordList(paragraphs, lang, lookup) {
  const known = new Map(), other = new Map(); for (const p of paragraphs) for (const x of tokensOf(p, lang, lookup)) { if (!x.word) continue; if (x.e) { const k = known.get(x.e.w) || { ...x.e, n: 0 }; k.n++; known.set(x.e.w, k); } else if (lang === 'en' ? x.t.length > 3 : [...x.t].length > 1 && (lang !== 'ja' || /[\u4e00-\u9fff\u30a0-\u30ff]/.test(x.t))) other.set(x.t, (other.get(x.t) || 0) + 1); }
  return { known: [...known.values()].sort((a, b) => b.n - a.n), other: [...other].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([t, n]) => ({ t, n })) };
}
export const offline = (text, lang, lookup) => { const tokens = tokensOf(text, lang, lookup); return { tokens, patterns: findPatterns(text, lang), level: levelOf(text, lang, tokens), size: stats(text) }; };

// ---------- 模型講解 ----------
export function explainPrompt(text, lang, level) { return `用繁體中文（台灣用語）替正在學${LANGS[lang]?.name || '外文'}的人講解下面這一段${level ? `，他的程度大約 ${level}` : ''}。meaning：通順的整段翻譯。points：最多 4 個值得學的文法或句型，form 要是原文出現的寫法。words：最多 8 個生字，w 照抄原文出現的樣子，r 是讀音（日文寫假名、韓文與英文可留空），m 是在這裡的意思。輸出 {"meaning":"","points":[{"form":"","note":""}],"words":[{"w":"","r":"","m":""}]}`; }
/** 模型回的字一定要真的出現在這一段，不然點了會對不上 */
export function checkExplain(d, text) { const s = (x) => String(x ?? '').trim(), has = (w) => w && text.toLowerCase().includes(w.toLowerCase()); const out = { meaning: s(d?.meaning), points: (d?.points || []).map((p) => ({ form: s(p?.form), note: s(p?.note) })).filter((p) => p.form && p.note).slice(0, 6), words: (d?.words || []).map((w) => ({ w: s(w?.w), r: s(w?.r), m: s(w?.m) })).filter((w) => has(w.w) && w.m).slice(0, 12) }; if (!out.meaning) throw new Error('這次沒有拿到講解，再試一次看看'); return out; }

// 關鍵詞。（建議標籤在 tags.mjs、建議標題在 title.mjs，都從這裡一起匯出）
//   keywords(text, { top, corpus }) → [{ word, score }]，score 是相對最高分的比例
// 關鍵詞＝詞頻（會飽和）× 詞類權重 × 出現位置 × TextRank（常和其他重點詞一起出現的詞更重要）；
// 有給 corpus 時再乘上 IDF，讓「每篇都有的詞」往後排。
import { fold } from './hans.mjs';
import { tokens, sentenceSpans } from './seg.mjs';
import { isStop, isNoun } from './lexicon.mjs';
import { parseLines, isListKind, plain } from './lines.mjs';
import { hasSynonym } from './synonyms.mjs';
import { findPeople } from './people.mjs';

// 動詞、形容詞與「方法、問題」這類抽象名詞也可能是重點，但同樣次數時排在具體名詞後面。
const CLASS_WEIGHT = { v: 0.55, a: 0.4, abs: 0.62, mind: 0.8, place: 0.9, n1: 0.7, spot: 0.85, society: 0.9 };
const UNKNOWN = 1.12; // 詞庫沒有的詞多半是專有名詞
const LATIN = 1.05;
const MAX_PHRASE = 4;

// 詞庫沒有、內建斷詞卻說是詞的「坐在、當著、抄下來、聊到」：帶虛字或趨向補語，當關鍵詞沒有意義。
const BROKEN = /[的了着过在是到得地不没有和就都也很要会能把被给跟与及或并而但因所这那我你他她它们个么什怎谁]|(?:[来去进出起回完掉好住成])$/;
// 英文沒有詞性表，先擋掉月份星期與常見動詞、形容詞；過去式、進行式、副詞靠字尾判斷。
const EN_NOISE = new Set(('january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun '
  + 'add agree allow answer appear apply ask become begin believe bring build buy call carry cause change choose come compare consider contain continue create cut decide depend describe develop die draw drive eat end enjoy enter exist expect explain fall feel fight fill find finish follow forget form gave give grow happen hear help hold hope include increase involve join keep kill knew lead learn leave lie live look lose love mean meet mention move offer open pass pay play point prefer prepare present find finds found finding delay delays matter matters action actions prevent produce provide pull push put reach read receive reduce remain remember remove replace replay report represent require return run send serve set show sit sleep speak spend stand start stay stop suggest support talk teach tend throw transfer travel treat try turn understand wait walk want watch wear win wish work worry write '
  + 'able available bad best better big certain clear common current different difficult early easy effective enough entire full general hard huge impressed important interesting large late least little main major many minor most nice old original particular possible quick quickly ready real recent relevant same several significant similar simple simplest single small special specific strong true useful various whole wrong young percent half third half-life roughly item items part parts example examples number numbers people person someone thing side case fact place point question reason result results idea team teams joined').split(' '));
const EN_SUFFIX = /(?:[a-z]{3}ed|[a-z]{2}ing|[a-z]{3}ly)$/;
const NOUNY = /^(?:need|speed|feed|seed|breed|family|july|reply|supply|assembly|butterfly|italy|jelly|building|evening|morning|spring|string|ceiling|clothing|pricing|branding|landing|engineering|accounting|parking|painting|marketing|meeting|planning|housing|lighting|wedding|earring|feeling|setting|listing|booking|billing|mapping|modeling|modelling|onboarding|streaming|staging|scaling|messaging)$/;
// 「再搬、少吃、太高、每輛、想說」：副詞或數量黏著後面的字，不是詞
// 「水中、雨中、年前」：後面黏著方位詞的，說的是哪裡、什麼時候
const PLACE_TAIL = /^[^]{1,2}[中里内外上下前后旁边]$/;
const BROKEN_HEAD = /^[再又已才刚太最更想先少多每各某另该此其几数令]/;
// 說的是「哪一種文件」：可以是標題的一部分，但不能代表內容
export const DOC_TYPE = new Set('笔记 心得 整理 重点整理 大纲 小抄 清单 纪录 记录 检讨 回顾 读后 读后感 观后感 讲义 摘要 总结 报告 计划 草稿 初稿 note notes list summary review'.split(' '));
const isEnNoise = (k) => EN_NOISE.has(k) && !KEEP_VERB_NOUN.has(k) || (EN_SUFFIX.test(k) && !NOUNY.test(k) && !hasSynonym(k));
const KEEP_VERB_NOUN = new Set(['sleep', 'travel', 'report', 'support', 'love', 'form', 'play']);
const isHiragana = (s) => /^[\p{Script=Hiragana}ー]+$/u.test(s);
const cjkWidth = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);

// 程式碼、網址、附加資料不參與；用空白蓋掉，位置就不會跑掉。
function maskNoise(src, lines) {
  let out = '', at = 0;
  const blank = (from, to) => { out += src.slice(at, from) + src.slice(from, to).replace(/[^\n]/g, ' '); at = to; };
  for (const l of lines) if (l.kind === 'code' || l.kind === 'meta' || l.kind === 'tablerule') blank(l.from, l.to);
  out += src.slice(at);
  return out.replace(/\]\([^)\s]*\)/g, (m) => ']' + ' '.repeat(m.length - 1)).replace(/\]\{[^}\n]*\}/g, (m) => ']' + ' '.repeat(m.length - 1));
}

function isContent(t) {
  if (t.type === 'latin') return t.text.length > 1 && !isStop(t.text) && !isEnNoise(fold(t.text));
  if (t.type === 'tag') return true;
  if (t.type !== 'word') return false;
  if (t.cls === 'v') return t.text.length > 1 && !BROKEN.test(fold(t.text));
  if (!t.cls) return t.text.length > 1 && !isStop(t.text) && !isHiragana(t.text) && !(t.text.length < 4 && (BROKEN.test(fold(t.text)) || BROKEN_HEAD.test(fold(t.text)) || PLACE_TAIL.test(fold(t.text))));
  return t.text.length > 1 && (isNoun(t.cls) || t.cls === 'a');
}
// 「導覽＋列」「搜尋＋頁」「電動＋化」：詞尾黏回前一個詞。AFTER_ANY 接在動詞後面也成立，AFTER_NOUN 只能接名詞。
const AFTER_ANY = new Set('列页版式型率费表稿员者性力化机器站室厂法组卡单证区权期');
const AFTER_NOUN = new Set('品馆店书纸箱袋键框栏价金团队所院系科节日线路车灯桌椅门鞋帽服包笔汤饭面饼糕酱粉油汁茶酒花树草叶石盐糖学图量');
function mergeSuffix(list, src) {
  const out = [];
  for (const t of list) {
    const prev = out[out.length - 1], key = t.type === 'word' && t.text.length === 1 ? fold(t.text) : '';
    const fits = key && prev && prev.type === 'word' && prev.to === t.from && isContent(prev) && (AFTER_ANY.has(key) ? prev.cls !== 'a' : AFTER_NOUN.has(key) && isSolid(prev));
    if (fits) out[out.length - 1] = { ...prev, text: src.slice(prev.from, t.to), to: t.to, cls: null };
    else out.push(t);
  }
  return out;
}
const isSolid = (t) => t.type === 'latin' || t.cls === null || isNoun(t.cls); // 可以當詞組結尾的詞
const isSingle = (t) => t.type === 'word' && t.text.length === 1 && t.text.charCodeAt(0) >= 0x3400 && t.cls !== 's' && t.cls !== 'w' && t.cls !== 't';
const joined = (a, b, src) => a.to === b.from || (a.type === 'latin' && b.type === 'latin' && b.from - a.to === 1 && src[a.to] === ' ');

// 位置加權：標題最重要，其次是冒號前的小標、引號與粗體裡的詞、第一句。
function spotWeights(src, lines) {
  const spans = [];
  const first = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta');
  lines.forEach((l, i) => {
    if (l.kind === 'heading') spans.push([l.start, l.to, i === first || l.level === 1 ? 2 : 1.15]);
    else if (i === first) spans.push(looksLikeTitle(l, lines, i) ? [l.start, l.to, 2] : [l.start, Math.min(l.to, l.start + 60), 1.2]);
    const label = /^([^：:\n]{1,12})[：:]/.exec(l.content);
    if (label && l.kind !== 'heading') spans.push([l.start, l.start + label[1].length, 1.3]);
  });
  for (const m of src.matchAll(/「([^」\n]{2,12})」|『([^』\n]{2,12})』|《([^》\n]{1,24})》|\*\*([^*\n]{2,24})\*\*|==([^=\n]{2,24})==/g)) spans.push([m.index, m.index + m[0].length, 1.3]);
  return (from, to) => { let w = 1; for (const s of spans) if (from >= s[0] && to <= s[1] && s[2] > w) w = s[2]; return w; };
}

// 每行只有一個名詞（牙刷、毛巾、護照…），第一行也是其中一項，不是標題
export function isPlainList(lines) {
  const list = lines.filter((l) => l.kind === 'text');
  if (list.length < 4 || lines.some((l) => !['text', 'blank'].includes(l.kind)) || list.some((l) => l.content.length > 12)) return false;
  const isName = (l) => { const t = tokens(l.content).filter((x) => x.type !== 'punct' && x.type !== 'num'); return t.length === 1 && !['v', 't', 'w', 's'].includes(t[0].cls) && !DOC_TYPE.has(fold(t[0].text)); };
  return isName(list[0]) && list.filter(isName).length >= list.length * 0.8;
}

// 第一行短、沒有句尾標點、後面還有內容，就是標題。
export function looksLikeTitle(line, lines, i) {
  if (!line || (line.kind !== 'text' && line.kind !== 'heading')) return false;
  const s = plain(line.content);
  if (line.kind === 'heading') return !!s;
  if (isPlainList(lines)) return false;
  if (!s || cjkWidth(s) > 26 || /[。！？!?，,；;、：:…]$/.test(s.replace(/^[^：:]*[：:](?=.)/, 'x')) || /[。！？!?]/.test(s.slice(0, -1))) return false;
  if (/^(?:hi|hello|dear|hey)\b|^(?:親愛的|敬啟者|您好|你好|大家好|哈囉|嗨)/i.test(s)) return false;
  return lines.slice(i + 1).some((l) => l.kind !== 'blank');
}

const addTo = (map, key, make) => { let v = map.get(key); if (!v) map.set(key, v = make()); return v; };

// 一篇文章 → 候選詞 Map(key → { key, surface, freq, cls, spot, first, parts })
function collect(src, lines) {
  const masked = maskNoise(src, lines), list = mergeSuffix(tokens(masked), src), spot = spotWeights(src, lines), found = new Map(), order = [];
  const add = (from, to, cls, parts) => {
    const text = src.slice(from, to), key = fold(text);
    const c = addTo(found, key, () => ({ key, surface: new Map(), freq: 0, cls, spot: 0, first: from, parts }));
    c.surface.set(text, (c.surface.get(text) || 0) + 1);
    c.freq++;
    c.spot = Math.max(c.spot, spot(from, to));
    return key;
  };
  const singles = new Map();
  for (const t of list) if (isSingle(t)) singles.set(fold(t.text), (singles.get(fold(t.text)) || 0) + 1);
  let run = [];
  const flush = () => { addPhrases(run, src, add); run = []; };
  list.forEach((t, i) => {
    const prev = list[i - 1], next = list[i + 1];
    if (isContent(t)) {
      if (run.length && !joined(run[run.length - 1], t, src)) flush();
      order.push({ key: add(t.from, t.to, t.type === 'latin' ? 'latin' : t.type === 'tag' ? 'tag' : t.cls, 1), at: i });
      run.push(t);
      return;
    }
    flush();
    if (t.cls === 'n1' && singles.get(fold(t.text)) > 1) order.push({ key: add(t.from, t.to, 'n1', 1), at: i });
    // 兩個單字老是黏在一起出現，就是詞庫沒收的新詞（悶蒸、手沖）
    if (isSingle(t) && next && isSingle(next) && t.to === next.from && !(prev && isSingle(prev) && prev.to === t.from)) add(t.from, next.to, null, 0);
  });
  flush();
  for (const [k, c] of found) if (c.parts === 0 && (c.freq < 2 || [...k].some((ch) => (singles.get(ch) || 0) > c.freq * 2))) found.delete(k);
  return { found, order };
}

// 名詞接名詞 → 詞組（冷氣濾網、指導教授、landing page）。中間可以是動詞（首頁改版會議），結尾一定要是名詞。
function addPhrases(run, src, add) {
  for (let i = 0; i < run.length; i++) {
    if (run[i].type === 'tag') continue;
    for (let j = i + 1; j < run.length && j - i < MAX_PHRASE; j++) {
      const a = run[i], b = run[j];
      if (b.type === 'tag' || !isSolid(b) || a.cls === 'a' && a.text.length > 2) break;
      if (DOC_TYPE.has(fold(b.text)) || (!b.cls && b.type === 'word' && b.text.length > 3)) continue; // 結尾是「筆記」或沒看過的四字詞（顯而易見），不像一個名詞
      const text = src.slice(a.from, b.to);
      if (cjkWidth(text) > 10) break;
      if ((a.type === 'latin') !== (b.type === 'latin') && a.type === 'latin' && b.from !== a.to) break;
      // 動詞開頭的多半是動賓片語（打包廚房、修好抽風機），只有接抽象名詞時才像一個詞（付款流程、測試環境）
      if (a.cls === 'v' && !['abs', 'work', 'tech'].includes(b.cls)) continue;
      add(a.from, b.to, a.cls === 'v' ? 'vp' : a.type === 'latin' && b.type === 'latin' ? 'latin' : null, j - i + 1);
    }
  }
}

// TextRank：同一段裡相距 4 個重點詞以內就算有關聯。
function textRank(order) {
  const ids = new Map(), edges = [];
  const id = (k) => { if (!ids.has(k)) { ids.set(k, ids.size); edges.push(new Map()); } return ids.get(k); };
  const seq = order.map((o) => ({ id: id(o.key), at: o.at }));
  for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length && j <= i + 4 && seq[j].at - seq[i].at <= 10; j++) {
    const a = seq[i].id, b = seq[j].id;
    if (a === b) continue;
    edges[a].set(b, (edges[a].get(b) || 0) + 1);
    edges[b].set(a, (edges[b].get(a) || 0) + 1);
  }
  const n = ids.size, sum = edges.map((e) => { let s = 0; for (const w of e.values()) s += w; return s; });
  let rank = new Float64Array(n).fill(1);
  for (let step = 0; step < 20; step++) {
    const next = new Float64Array(n).fill(0.15);
    for (let a = 0; a < n; a++) if (sum[a]) for (const [b, w] of edges[a]) next[b] += 0.85 * rank[a] * w / sum[a];
    rank = next;
  }
  const max = Math.max(1e-9, ...rank);
  return (key) => (ids.has(key) ? rank[ids.get(key)] / max : 0);
}

const OKURIGANA = /[\p{Script=Han}][\p{Script=Hiragana}]*[うくぐすつぬぶむるいたてで]$/u; // 日文的動詞、形容詞
const weightOf = (c) => (DOC_TYPE.has(c.key) ? 0.35 : c.cls === null && OKURIGANA.test(c.key) ? 0.5 : c.cls === 'tag' ? 1.6 : c.cls === 'latin' ? LATIN : c.cls === 'vp' ? 0.7 : c.cls === null ? UNKNOWN : CLASS_WEIGHT[c.cls] ?? 1);

// corpus 可以是文字陣列、{ n, df(word) }，或有 docFreq()／size 的搜尋索引。
function idfOf(corpus) {
  if (!corpus) return () => 1;
  let n, df;
  if (Array.isArray(corpus)) {
    const sets = corpus.map((d) => new Set(tokens(d).map((t) => fold(t.text))));
    n = sets.length; df = (k) => sets.reduce((s, x) => s + (x.has(k) ? 1 : 0), 0);
  } else if (typeof corpus.docFreq === 'function') { n = corpus.size; df = (k) => corpus.docFreq(k); }
  else { n = corpus.n || 0; df = (k) => corpus.df(k) || 0; }
  const max = Math.log(1 + n) || 1;
  return (k) => 0.35 + 0.65 * Math.log(1 + n / (1 + df(k))) / max;
}

function rankAll(text, corpus) {
  const src = String(text ?? ''), lines = parseLines(src), { found, order } = collect(src, lines), tr = textRank(order), idf = idfOf(corpus);
  const people = new Set([...findPeople(src, lines).keys()].map(fold));
  const single = new Map(), scored = [];
  for (const c of found.values()) if (c.parts <= 1) {
    c.score = weightOf(c) * (1 + Math.log(c.freq)) * c.spot * (0.65 + 0.7 * tr(c.key)) * idf(c.key) * (people.has(c.key) ? 0.5 : 1);
    single.set(c.key, c);
    scored.push(c);
  }
  for (const c of found.values()) if (c.parts > 1) {
    const inner = [...single.values()].filter((s) => c.key.includes(s.key) && s.key !== c.key);
    if (!inner.length) continue;
    const avg = inner.reduce((s, x) => s + x.score, 0) / inner.length;
    // 只出現一次的詞組要比它的成員更像「一個詞」才有用；成員若另外常單獨出現，詞組就降一點。
    c.score = avg * (c.cls === 'vp' ? 0.75 : 1) * (1 + 0.32 * Math.log(1 + c.freq)) * (c.parts > 2 && c.freq < 2 ? 0.8 : 1);
    c.inner = inner;
    scored.push(c);
  }
  return scored.sort((a, b) => b.score - a.score || a.first - b.first);
}

const bestSurface = (c) => [...c.surface.entries()].sort((a, b) => b[1] - a[1])[0][0];

// 同一個意思不要重複出現：選了「冷氣濾網」就不再選「濾網」；「習慣」自己出現很多次時，「習慣堆疊」與「習慣」可以並存。
function pick(scored, top) {
  const out = [];
  for (const c of scored) {
    if (out.length >= top) break;
    const inside = out.filter((o) => o.key.includes(c.key)), around = out.filter((o) => c.key.includes(o.key));
    if (inside.some((o) => c.freq <= o.freq * 2)) continue;
    if (inside.length + around.length > 1) continue;
    if (around.some((o) => o.freq >= c.freq * 3 && c.freq < 2)) continue;
    out.push(c);
  }
  return out;
}

export function keywords(text, { top = 10, corpus } = {}) {
  const list = pick(rankAll(text, corpus), top), max = list[0]?.score || 1;
  return list.map((c) => ({ word: bestSurface(c), score: Math.round(c.score / max * 1000) / 1000 }));
}

export { suggestTags } from './tags.mjs';
export { suggestTitle } from './title.mjs';

// 給標籤、分類、相似度用：折疊後的詞 → { freq, score }，不做去重。
export function termWeights(text) {
  const out = new Map();
  for (const c of rankAll(text)) out.set(c.key, { freq: c.freq, score: c.score, word: bestSurface(c), spot: c.spot, parts: c.parts, cls: c.cls });
  return out;
}

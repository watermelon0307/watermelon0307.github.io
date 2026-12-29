// 全文搜尋：倒排索引＋BM25。中文、日文、韓文以相鄰兩個字當索引詞（不怕斷詞切錯），英文與數字以單字當索引詞。
//
//   const ix = new SearchIndex();
//   ix.add(id, { title, text, tags, kind, time })     同一個 id 再加一次就是更新
//   ix.remove(id)
//   ix.search('開會 預算 -草稿 tag:工作 after:2026-12', { kinds, limit, now, acceptId })  acceptId(id) 先限定搜尋範圍
//     → [{ id, score, hits:[{ field:'title'|'tags'|'text', from, to, snippet, marks:[[起, 迄]] }] }]
//        from–to 是在該欄位原文的位置；marks 是 snippet 裡要標亮的範圍，第一個就是這個 hit
//   ix.similar(id, k) → [{ id, score, words }]
//   ix.toJSON()、SearchIndex.from(json)
//
// 查詢語法寫在 query.mjs。找得到的不只是字面：近義詞（開會＝會議）、上位詞（日本 → 京都）、英文字尾與少打一個字母，分數依序遞減。
import { fold, foldCode } from './hans.mjs';
import { tokens } from './seg.mjs';
import { isStop, classOfFolded } from './lexicon.mjs';
import { hasSynonym } from './synonyms.mjs';
import { matchTopics } from './topics.mjs';
import { epoch, localDate } from './when.mjs';
import { eachTerm, formOf } from './terms.mjs';
import { parseQuery, buildGroups, VAGUE } from './query.mjs';
import { findHits } from './snippet.mjs';

export { parseQuery as parseSearchQuery } from './query.mjs'; // 介面想顯示「看不懂 before:abc」時用它的 problems

const FIELDS = ['title', 'tags', 'text'];
const WEIGHT = { title: 3.4, tags: 2.8, text: 1 };
const K1 = 1.2, B = 0.45, MAX_TF = 15; // 出現次數和文件編號擠在同一個整數裡，次數最多記到 15 就夠用
const FINE = 160;                      // 先用索引粗排，只有前面這些才打開原文細看
const DAY = 86400000;
const NOT_USED = 254, BY_CUES = 255, CUE_TRUST = [0, 0.15, 0.45, 0.75, 1, 1.15], MEMBER_TRUST = [0, 0.5, 0.8, 1, 1.1, 1.15]; // 出現幾種線索 → 可信程度

const docOf = (packed) => packed >>> 4, tfOf = (packed) => packed & 15;

const allDocs = () => true;
// 相鄰兩字的原始碼和倒排清單。只保留固定數量的參照，碰撞時回到原索引查找。
const PAIR_SLOTS = 8192;
const pairSlot = (a, b) => ((a * 137) ^ b) & (PAIR_SLOTS - 1);
const pairTable = () => ({ keys: new Int32Array(PAIR_SLOTS), lists: new Array(PAIR_SLOTS) });
export class SearchIndex {
  // 粗排時只需要長度與時間。放在連續的數字陣列裡，先不逐篇打開全文、標籤和日期欄位。
  #lengths = [];
  #titleNorms = [];
  #times = [];
  #pairs = null;
  #metrics(n, doc) {
    this.#lengths[n] = doc?.len ?? 0;
    this.#titleNorms[n] = doc ? 0.75 + doc.title.length / 60 : 0;
    this.#times[n] = doc?.time ?? 0;
  }

  constructor() {
    this.docs = [];                                     // 編號 → 文件；刪掉的是 null
    this.byId = new Map();
    this.free = [];                                     // 空出來的編號，下一份新文件拿去用
    this.post = { title: new Map(), tags: new Map(), text: new Map() }; // 索引詞 → 由小到大的 編號<<4|次數
    this.heads = new Map();                             // 第一個字 → 所有以它開頭的索引詞，查單一個字用
    this.vocab = new Map();                             // 英文、數字單字 → 出現在幾份文件，字首與容錯比對用
    this.total = 0;                                     // 全部文件的長度總和，算平均長度用
    this.bodies = new Map();                            // 編號 → 折疊過的全文，邊打字邊搜尋時常常是同一批文件
  }
  get size() { return this.byId.size; }
  has(id) { return this.byId.has(id); }

  // 改過的文件沿用原本的編號，只動有變的索引詞：自動存檔很頻繁，不必整份重來。
  add(id, item = {}) {
    const old = this.byId.get(id), n = old ?? this.free.pop() ?? this.docs.length, was = old === undefined ? null : this.docs[n], doc = docFrom(id, item);
    this.docs[n] = doc;
    this.#metrics(n, doc);
    this.byId.set(id, n);
    this.total += doc.len - (was ? was.len : 0);
    // 只改時間或種類時，保留原有的分詞與全文快取；doc 本身已換新，排序和篩選仍會跟著更新。
    if (!was || was.text !== doc.text || was.title !== doc.title ||
        was.tags.length !== doc.tags.length || was.tags.some((tag, i) => tag !== doc.tags[i])) {
      this.#reindex(n, was, doc);
    }
    return this;
  }

  remove(id) {
    const n = this.byId.get(id);
    if (n === undefined) return false;
    const was = this.docs[n];
    this.docs[n] = null;
    this.#metrics(n, null);
    this.byId.delete(id);
    this.free.push(n);
    this.total -= was.len;
    this.#reindex(n, was, null);
    return true;
  }

  #reindex(n, was, doc) {
    this.bodies.delete(n);
    const oldWords = new Set(), words = new Set(), kept = [];
    for (const field of FIELDS) {
      const post = this.post[field], from = was ? fieldText(was, field) : '', to = doc ? fieldText(doc, field) : '';
      if (from === to) {
        if (from) kept.push(post);
        continue;
      }
      if (field === 'text' && !this.#pairs && this.docs.length > 32 && Math.max(from.length, to.length) >= 64) {
        this.#pairs = pairTable();
      }
      const pairs = field === 'text' ? this.#pairs : null;
      // 新資料接在最後時，該欄位一定沒有舊的文件編號。邊切詞邊追加，
      // 重複詞只增加清單尾端的次數，不必先另建整份文件的詞頻表。
      if (!from && n === this.docs.length - 1) {
        const base = n * 16;
        const append = list => {
          const end = list.length - 1;
          if (list[end] < base) list.push(base + 1);
          else if (list[end] < base + MAX_TF) list[end]++;
        };
        const record = (key, isWord) => {
          if (isWord) words.add(key);
          const list = post.get(key);
          if (list) { append(list); return list; }
          const first = [base + 1];
          post.set(key, first);
          this.#noteHead(key);
          return first;
        };
        // 相鄰字重複出現時，沿用這一欄的清單，避免建立數百萬個雙字字串。
        let pair;
        if (pairs) {
          const { keys, lists } = pairs;
          pair = (a, b) => {
            const code = (a << 16) | b, i = pairSlot(a, b);
            if (keys[i] === code) return append(lists[i]);
            keys[i] = code;
            lists[i] = record(String.fromCharCode(a, b), false);
          };
        }
        eachTerm(fold(to), record, pair);
        continue;
      }
      const changes = (field === 'text' && !oldWords.size && !words.size && editChanges(from, to, post, n, oldWords, words))
        || termChanges(from, to, oldWords, words, pairs);
      for (let [key, packed] of changes) {
        const tf = tfOf(packed);
        if (tf === (packed >>> 4)) continue;
        let list;
        // 重切整段內文時，沿用建索引時的雙字清單。只有沒命中或要刪掉整個詞才需要字串。
        if (typeof key === 'number') {
          const a = key >>> 16, b = key & 0xffff, slot = pairSlot(a, b);
          if (pairs.keys[slot] === key) list = pairs.lists[slot];
          else {
            const term = String.fromCharCode(a, b);
            list = post.get(term);
            if (list) {
              pairs.keys[slot] = key;
              pairs.lists[slot] = list;
            } else key = term;
          }
        } else list = post.get(key);
        if (tf) {
          if (list) putPosting(list, n, tf);
          else {
            post.set(key, [n * 16 + tf]);
            this.#noteHead(key);
          }
          continue;
        }
        if (!dropPosting(list, n)) continue;
        if (typeof key === 'number') key = String.fromCharCode(key >>> 16, key & 0xffff);
        post.delete(key);
        // 局部編輯走字串路徑，也要放開剛刪掉的空清單。同槽不同詞不受影響。
        if (pairs && key.length === 2) {
          const slot = pairSlot(key.charCodeAt(0), key.charCodeAt(1));
          if (pairs.lists[slot] === list) {
            pairs.keys[slot] = 0;
            pairs.lists[slot] = null;
          }
        }
        // 清單空了。字首表由標題、標籤、內文共用，最後一個欄位移除才一併清除。
        if (key.length !== 2 || key.charCodeAt(0) < 0x2e80) continue;
        if (this.post.title.has(key) || this.post.tags.has(key) || this.post.text.has(key)) continue;
        const set = this.heads.get(key[0]);
        if (set?.delete(key) && !set.size) this.heads.delete(key[0]);
      }
    }
    // 標題、標籤和內文共用英文詞彙表。只查有增減的詞是否也在沒變的欄位，
    // 改短標題時不必重讀、切分整篇長筆記。
    const retained = (word) => kept.some((post) => {
      const list = post.get(word), at = list ? lowerBound(list, n * 16) : -1;
      return at >= 0 && docOf(list[at]) === n;
    });
    for (const w of words) if (!oldWords.has(w) && !retained(w)) this.vocab.set(w, (this.vocab.get(w) || 0) + 1);
    for (const w of oldWords) if (!words.has(w) && !retained(w)) { const c = this.vocab.get(w) - 1; if (c > 0) this.vocab.set(w, c); else this.vocab.delete(w); }
  }

  #noteHead(key) {
    if (key.length !== 2 || key.charCodeAt(0) < 0x2e80) return;
    const set = this.heads.get(key[0]);
    if (set) set.add(key); else this.heads.set(key[0], new Set([key]));
  }

  // ---------- 查 ----------
  // 某個寫法在某個欄位裡的清單。keys 有好幾個時要全部都有（三個字以上的詞、英文片語）。
  #lists(form) {
    return FIELDS.map((field) => {
      const post = this.post[field];
      if (form.head) return this.#union([...(this.heads.get(form.head) || [])].map((k) => post.get(k)).filter(Boolean));
      if (form.keys.length === 1) return post.get(form.keys[0]) || null;
      const lists = form.keys.map((k) => post.get(k));
      if (lists.some((l) => !l)) return null;
      return intersect(lists);
    });
  }
  #union(lists) {
    if (lists.length < 2) return lists[0] || null;
    const times = new Uint16Array(this.docs.length), out = [];
    for (const l of lists) for (const p of l) times[docOf(p)] += tfOf(p);
    for (let n = 0; n < times.length; n++) if (times[n]) out.push(n * 16 + Math.min(MAX_TF, times[n]));
    return out;
  }
  // 給關鍵詞算 IDF 用；三個字以上是「相鄰兩字都有」的估計值。
  docFreq(word) {
    const form = formOf(fold(word)), docs = new Set();
    if (form) for (const l of this.#lists(form)) if (l) for (const p of l) docs.add(docOf(p));
    return docs.size;
  }

  #scoreForm(form, S) {
    const { tfw, best, which } = S, lists = this.#lists(form), docs = [], avg = this.total / Math.max(1, this.size) || 1;
    FIELDS.forEach((field, i) => {
      const weight = WEIGHT[field];
      for (const p of lists[i] || []) {
        const n = docOf(p), norm = field === 'text' ? 1 - B + B * this.#lengths[n] / avg : field === 'title' ? this.#titleNorms[n] : 1;
        if (!tfw[n]) docs.push(n);
        tfw[n] += weight * tfOf(p) / norm;
      }
    });
    const idf = Math.log(1 + (this.size - docs.length + 0.5) / (docs.length + 0.5));
    for (const n of docs) {
      const s = form.weight * idf * (K1 + 1) * tfw[n] / (K1 + tfw[n]);
      tfw[n] = 0;
      if (s > best[n]) { if (!best[n]) S.touched.push(n); best[n] = s; which[n] = form.index; }
    }
    return { idf, count: docs.length };
  }

  // 上位詞：單看一個線索沒有把握（「行程」不一定是旅行），同時出現好幾種才可信。
  #scoreCues(cues, S) {
    const { tfw, best, which } = S, docs = [], trust = cues.members ? MEMBER_TRUST : CUE_TRUST;
    // 同一線索同時命中標題、內文與標籤仍只算一次。沿用編號，不必為每個線索建立集合。
    const seen = new Uint32Array(this.docs.length);
    let mark = 0;
    for (const key of cues) {
      const form = formOf(key);
      if (!form) continue;
      mark++;
      for (const list of this.#lists(form)) if (list) for (const p of list) {
        const n = docOf(p);
        if (seen[n] === mark) continue;
        seen[n] = mark;
        if (!tfw[n]) docs.push(n);
        tfw[n]++;
      }
    }
    const sure = docs.reduce((c, n) => c + (tfw[n] > 1 ? 1 : 0), 0), idf = Math.log(1 + (this.size - sure + 0.5) / (sure + 0.5));
    for (const n of docs) {
      const s = idf * trust[Math.min(tfw[n], trust.length - 1)];
      tfw[n] = 0;
      if (s > best[n]) { if (!best[n]) S.touched.push(n); best[n] = s; which[n] = BY_CUES; }
    }
  }

  #scoreGroup(group, S) {
    S.touched = [];
    let top = 0;
    group.forms.forEach((form) => { const r = this.#scoreForm(form, S); if (form.exact) top = r.idf; });
    if (group.cues.length) this.#scoreCues(group.cues, S);
    // 湊不齊要扣多少分：看這個詞多稀有；完全沒有人寫過的詞當成最稀有。合起來才成詞的（bonus）只加分不扣分。
    return group.bonus ? 0 : (top || Math.log(1 + this.size) || 1) * group.rank;
  }

  search(q, { kinds, limit = 20, now, acceptId } = {}) {
    const newest = now != null ? epoch(now) : this.#times.reduce((m, t) => t > m ? t : m, 0);
    const query = parseQuery(q, now ?? (newest || '2000-01-01T00:00:00Z')), allow = this.#filter(query, kinds, acceptId);
    if (!allow) return [];
    const { groups, phrases } = buildGroups(query, this), n = this.docs.length;
    if (!groups.length && !query.exact.length) return query.filtered ? this.#listAll(allow, limit) : [];
    const S = { tfw: new Float64Array(n), best: new Float64Array(n), which: new Uint8Array(n), touched: [] };
    const score = new Float64Array(n), covered = new Float64Array(n), used = groups.map(() => null), seen = []; // used[組][文件]＝命中的是哪一種寫法，NOT_USED＝沒命中
    let full = 0;
    groups.forEach((g, i) => {
      const rare = this.#scoreGroup(g, S);
      full += rare;
      used[i] = new Uint8Array(n).fill(NOT_USED);
      for (const d of S.touched) {
        if (!score[d] && !covered[d]) seen.push(d);
        score[d] += S.best[d] * g.rank;
        if (rare) covered[d] += rare * Math.min(1, 0.35 + S.best[d] * g.rank / (rare * 1.6)); // 靠近義詞、線索沾上邊的只算湊到一部分
        used[i][d] = S.which[d];
        S.best[d] = 0;
      }
    });
    this.#scorePhrases(phrases, S, score);
    const must = query.exact.length ? this.#mustHave(query.exact, score, seen) : seen;
    const list = allow === allDocs ? must : must.filter(allow);
    for (const d of list) score[d] *= (full ? 0.25 + 0.75 * covered[d] / full : 1) * fresh(this.#times[d], newest);
    const byScore = (a, b) => b[0] - a[0] || this.#times[b[1]] - this.#times[a[1]] || b[1] - a[1];
    const pair = groups.filter((g) => !g.bonus).length === 1 && groups[0].word.length === 2 && groups[0].word.charCodeAt(0) >= 0x2e80 ? groups[0].word : ''; // 只查一個兩字詞：要看是不是剛好跨在兩個詞中間
    const fine = topOf(list, score, Math.max(FINE, limit * 2)).map((d) => [score[d], d]).sort(byScore).slice(0, Math.max(FINE, limit * 2)).map(([s, d], i) => [s * (pair ? (i < limit * 2 && used[0][d] === 0 && isAccident(this.#body(d), pair) ? 0.3 : 1) : this.#confirm(d, groups, used, query)), d]);
    return fine.sort(byScore).slice(0, limit).map(([s, d]) => ({ id: this.docs[d].id, score: Math.round(s * 1000) / 1000, hits: findHits(this.docs[d], groups, used.map((u) => u[d]), query.exact) }));
  }

  // 整串字原封不動出現在文件裡，比散落各處的更可能是要找的。
  #scorePhrases(phrases, S, score) {
    for (const form of phrases) {
      S.touched = [];
      this.#scoreForm({ ...form, weight: 0.6 }, S);
      for (const d of S.touched) { if (score[d]) score[d] += S.best[d]; S.best[d] = 0; }
    }
  }

  // 索引只知道「牛肉」「肉麵」都有，沒辦法確定連在一起；前幾名再打開原文確認。
  #confirm(d, groups, used, query) {
    if (query.words.length < 2 && groups.every((g) => g.forms.every((f) => f.keys.length < 2))) return 1;
    const body = this.#body(d);
    let k = 1;
    const met = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i], form = g.forms[used[i][d]];
      if (form && form.keys.length > 1 && !body.includes(form.text)) k *= 1 - 0.55 / groups.length;
      if (!g.bonus) met.push(form?.text);
    }
    // 用實際命中的寫法（查「蕃茄」命中「番茄」）。
    const near = met.length > 1 && met.every((w) => w && body.includes(w)) ? closeness(body, met) : 0;
    return k * (1 + 0.25 * near);
  }

  #body(d) {
    let body = this.bodies.get(d);
    if (body === undefined) {
      const doc = this.docs[d];
      if (this.bodies.size > 1500) this.bodies.clear();
      this.bodies.set(d, body = fold(fieldText(doc, 'title') + '\n' + fieldText(doc, 'tags') + '\n' + doc.text));
    }
    return body;
  }

  // 引號裡的字一定要原樣出現
  #mustHave(exact, score, seen) {
    const sets = exact.map((text) => this.#containing(text)), [first, ...rest] = sets.sort((a, b) => a.size - b.size), out = [];
    for (const d of first) if (rest.every((s) => s.has(d))) { score[d] += 3 * exact.length; out.push(d); }
    return out;
  }
  #containing(text, out = new Set()) {
    const form = formOf(text);
    if (!form) { this.docs.forEach((d, n) => { if (d && FIELDS.some((x) => hasFolded(fieldText(d, x), text))) out.add(n); }); return out; } // 只有標點符號，沒進索引
    this.#lists(form).forEach((l, i) => { for (const p of l || []) { const n = docOf(p); if (form.sure || (!out.has(n) && hasFolded(fieldText(this.docs[n], FIELDS[i]), text))) out.add(n); } });
    return out;
  }

  // 條件 → 判斷某編號留不留的函式；條件互相矛盾（種類交集是空的）回 null
  #filter(query, kinds, acceptId) {
    let only = kinds?.length ? new Set([].concat(kinds)) : null;
    if (query.kinds.length) { only = new Set(query.kinds.filter((k) => !only || only.has(k))); if (!only.size) return null; }
    // 多個排除詞取聯集，純排除的查詢只看編號，不必開啟每份文件。
    const drop = new Set();
    for (const text of query.not) this.#containing(text, drop);
    if (!only && !query.notKinds.length && !query.before && !query.after && !query.tags.length && !query.notTags.length) {
      if (!acceptId) return drop.size ? n => !drop.has(n) : allDocs;
      return n => !drop.has(n) && acceptId(this.docs[n].id);
    }
    const has = (doc, tag) => doc.tags.some((t) => { const f = fold(t); return f === tag || f.startsWith(tag + '/'); });
    return (n) => {
      const doc = this.docs[n];
      if (!doc || drop.has(n) || (only && !only.has(doc.kind)) || query.notKinds.includes(doc.kind)) return false;
      if (query.before && !(doc.day && doc.day < query.before)) return false;
      if (query.after && !(doc.day && doc.day >= query.after)) return false;
      if (query.tags.length && !query.tags.every(t => has(doc, t))) return false;
      if (query.notTags.length && query.notTags.some(t => has(doc, t))) return false;
      return !acceptId || acceptId(doc.id);
    };
  }
  #listAll(allow, limit) {
    const out = [];
    this.docs.forEach((d, n) => { if (d && allow(n)) out.push(d); });
    return out.sort((a, b) => b.time - a.time).slice(0, limit).map((d) => ({ id: d.id, score: 0, hits: [] }));
  }

  // ---------- 相似 ----------
  // 先用代表詞撈出候選，再把候選逐份算「代表詞的重疊程度」與「是不是同一類主題」。score 0–1，words 是共有的重點詞（可以顯示「都提到…」）。
  similar(id, k = 6) {
    const me = this.byId.get(id);
    if (me === undefined) return [];
    // 候選筆記常共用相同段落，斷詞位置只在本次比對內沿用。
    const shared = { cutsByRun: new Map(), byWord: new Map() };
    const mine = this.#profile(this.docs[me], shared), out = [];
    // 同一份資料的標題、標籤和內文可能都命中。每個代表詞只計一次，保留第一次命中的順序。
    const seen = new Uint8Array(this.docs.length), rough = new Float64Array(this.docs.length);
    const found = [], docs = [];
    for (let i = 0; i < Math.min(24, mine.terms.length); i++) {
      const t = mine.terms[i];
      found.length = 0;
      for (const list of this.#lists(t.form)) if (list) for (const p of list) {
        const d = docOf(p);
        if (seen[d] === i + 1) continue;
        seen[d] = i + 1;
        found.push(d);
      }
      if (this.size >= 20 && found.length >= this.size * 0.5) continue;
      for (const d of found) if (d !== me) {
        if (!rough[d]) docs.push(d);
        rough[d] += t.weight * t.weight;
      }
    }
    const limit = Math.max(24, Math.trunc(k * 3));
    for (const d of topOf(docs, rough, limit).sort((x, y) => rough[y] - rough[x]).slice(0, limit)) {
      const { score, words } = compare(mine, this.#profile(this.docs[d], shared));
      if (score >= 0.08) out.push({ id: this.docs[d].id, score: Math.round(score * 1000) / 1000, words, time: this.docs[d].time });
    }
    return out.sort((x, y) => y.score - x.score || y.time - x.time).slice(0, k).map(({ time, ...x }) => x);
  }
  // 大約出現在幾份文件：只看清單長度，不真的取交集。算代表詞的份量夠準，而且快很多。
  #roughFreq(form) {
    let best = 0;
    for (const f of FIELDS) {
      let fewest = Infinity;
      const post = this.post[f];
      for (const key of form.keys) {
        fewest = Math.min(fewest, post.get(key)?.length || 0);
        if (fewest <= best) break;
      }
      best = Math.max(best, fewest);
    }
    return best;
  }
  // 一份文件的代表詞與主題
  #profile(doc, { cutsByRun, byWord }) {
    const seen = new Map(), count = new Map();
    for (const [text, w] of [[doc.title, 3], [doc.tags.join('\n'), 3], [doc.text.slice(0, 6000), 1]]) for (const t of tokens(text, { cutsByRun })) {
      const key = fold(t.text), known = seen.get(key);
      count.set(key, (count.get(key) || 0) + 1);
      if (known) known.tf += w; else if (isTopical(t, key)) seen.set(key, { text: t.text, tf: w });
    }
    const terms = [];
    for (const [key, { text, tf }] of seen) {
      // 一次比較期間詞頻不變。候選筆記共享查詢條件和文件頻率，個別的出現次數仍分開計算。
      let item = byWord.get(key);
      if (!item) {
        const form = formOf(key);
        if (!form) continue;
        const df = this.#roughFreq(form);
        item = { form, df, idf: Math.log(1 + this.size / Math.max(1, df)) };
        if (byWord.size < 4096) byWord.set(key, item);
      }
      terms.push({ key, text, form: item.form, weight: (item.df > 1 ? 1 : 0.6) * (1 + Math.log(tf)) * item.idf }); // 只有自己有的詞常是斷詞的碎片，份量打折
    }
    terms.sort((x, y) => y.weight - x.weight);
    return { terms: terms.slice(0, 60), topics: matchTopics((c) => count.get(c) || 0).filter((t) => t.cues.length > 1) };
  }

  // ---------- 存檔 ----------
  toJSON() {
    // 沒有刪除造成的空位就沿用原編號。需要緊縮時，對照表的長度只和文件數有關。
    const number = this.free.length ? new Uint32Array(this.docs.length) : null;
    const live = number ? [] : this.docs;
    if (number) this.docs.forEach((d, n) => { if (d) { number[n] = live.length; live.push(d); } });
    const buffer = new Uint16Array(4096);
    const pack = (post) => {
      const out = [];
      for (const [key, list] of post) out.push([key, encode(list, number, buffer)]);
      return out;
    };
    return { v: 1, docs: live.map((d) => [d.id, d.title, d.text, d.tags, d.kind, d.time, d.day]), title: pack(this.post.title), tags: pack(this.post.tags), text: pack(this.post.text), vocab: [...this.vocab] };
  }
  static from(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json, ix = new SearchIndex();
    if (!data || data.v !== 1 || !Array.isArray(data.docs)) throw new Error('搜尋索引的格式不對，請重新建立索引');
    ix.docs = data.docs.map(([id, title, text, tags, kind, time, day]) => ({ id, title, text, tags, kind, time, day, len: text.length }));
    ix.docs.forEach((d, n) => { ix.byId.set(d.id, n); ix.total += d.len; ix.#metrics(n, d); });
    for (const field of FIELDS) for (const [key, s] of data[field]) { ix.post[field].set(key, decode(s)); ix.#noteHead(key); }
    ix.vocab = new Map(data.vocab);
    return ix;
  }
}

// ---------- 小工具 ----------
// 只要前幾名時不必把一萬筆全部排序：先找出門檻分數，低於門檻的直接不看
function topOf(list, score, k) {
  if (list.length <= k) return list;
  // 最小堆只保留前 k 個分數。門檻上同分的都留給下一輪按時間與順序決定。
  if (!Number.isInteger(k)) return [];
  const best = new Float64Array(k).fill(-Infinity);
  for (const d of list) {
    const value = score[d];
    if (value <= best[0]) continue;
    let i = 0;
    for (let child = 1; child < k; child = i * 2 + 1) {
      if (child + 1 < k && best[child + 1] < best[child]) child++;
      if (best[child] >= value) break;
      best[i] = best[child];
      i = child;
    }
    best[i] = value;
  }
  const line = best[0];
  return list.filter((d) => score[d] >= line);
}
// 引號與排除詞已經折疊。逐字比對短詞就能知道是否連在一起，避免為每篇候選文件配置整篇副本。
// 長句仍用原生 includes，避免在大量重複字上反覆比對長前綴。
function hasFolded(source, needle) {
  const len = needle.length, end = source.length - len;
  if (end < 0) return false;
  if (len > 32 || !len) return fold(source).includes(needle);
  const first = needle.charCodeAt(0);
  next: for (let start = 0; start <= end; start++) {
    if (foldCode(source.charCodeAt(start)) !== first) continue;
    for (let i = 1; i < len; i++) {
      if (foldCode(source.charCodeAt(start + i)) !== needle.charCodeAt(i)) continue next;
    }
    return true;
  }
  return false;
}

const fieldText = (doc, field) => (field === 'tags' ? doc.tags.join('\n') : doc[field]);
const dayOf = (time) => { try { return time ? localDate(typeof time === 'number' ? new Date(time).toISOString() : time) : ''; } catch { return ''; } };
function docFrom(id, { title, text, tags, kind, time }) {
  const body = String(text ?? '');
  return { id, title: String(title ?? ''), text: body, tags: (tags || []).map(String), kind: kind || '', time: epoch(time) || 0, day: dayOf(time), len: body.length };
}
function putPosting(list, n, tf) {
  const packed = n * 16 + tf;
  if (list[list.length - 1] < n * 16) { list.push(packed); return; }
  const at = lowerBound(list, n * 16);
  if (docOf(list[at]) === n) list[at] = packed; else list.splice(at, 0, packed);
}
// 只有最後一份文件也移除時，才需要從索引刪掉這個詞。
function dropPosting(list, n) {
  const at = list ? lowerBound(list, n * 16) : -1;
  if (at < 0 || docOf(list[at]) !== n) return false;
  if (list.length === 1) return true;
  if (at === list.length - 1) list.pop(); else list.splice(at, 1);
  return false;
}

// 修改長筆記時，只有邊界內的詞頻會變。保留標點與數字分隔符的完整切詞環境，
// 找不到安全邊界或舊次數已封頂而又減少時，交回完整切詞。
const separator = c => c === '\n' || c === ' ' || c === '\t' || c === '。' || c === '！' || c === '？';
function editChanges(from, to, post, n, oldWords, words) {
  const min = Math.min(from.length, to.length);
  if (min < 320 || Math.max(from.length, to.length) > 1.5 * min) return;
  let start = 0, end = 0;
  while (start < min && from.charCodeAt(start) === to.charCodeAt(start)) start++;
  while (start > 0 && !separator(from[start - 1])) start--;
  while (end < min - start && from.charCodeAt(from.length - end - 1) === to.charCodeAt(to.length - end - 1)) end++;
  while (end > 0 && !separator(from[from.length - end])) end--;
  if (start + end < min / 2) return;

  // 此時標題和標籤不含需要更新的英文詞。中日韓詞不放進共用英文詞表。
  const delta = new Map(), names = new Set();
  const count = (text, step) => eachTerm(fold(text.slice(start, text.length - end)), (key, word) => {
    delta.set(key, (delta.get(key) || 0) + step);
    if (word) names.add(key);
  });
  count(to, 1);
  count(from, -1);
  const changes = new Map();
  for (const [key, diff] of delta) {
    if (!diff) continue;
    const list = post.get(key), at = list ? lowerBound(list, n * 16) : -1;
    const before = at >= 0 && docOf(list[at]) === n ? tfOf(list[at]) : 0;
    if (before === MAX_TF && diff < 0) return;
    const after = Math.min(MAX_TF, before + diff);
    changes.set(key, before * 16 + after);
  }
  for (const key of names) {
    const change = changes.get(key);
    if (change >>> 4) oldWords.add(key);
    if (tfOf(change)) words.add(key);
  }
  return changes;
}

// 新舊詞頻共用一張表，高四位是舊次數、低四位是新次數。先讀新文，新增索引詞的順序與正文相同。
function termChanges(from, to, oldWords, words, pairs) {
  const change = new Map();
  if (to) {
    const add = (key, word) => {
      const count = change.get(key) || 0;
      if (count < MAX_TF) change.set(key, count + 1);
      if (word) words.add(key);
    };
    eachTerm(fold(to), add, pairs && ((a, b) => add((a << 16) | b, false)));
  }
  if (from) {
    const remove = (key, word) => {
      if (to) {
        const counts = change.get(key) || 0;
        if ((counts >>> 4) < MAX_TF) change.set(key, counts + 16);
      } else change.set(key, 16); // 整欄刪除時，有出現就足夠。
      if (word) oldWords.add(key);
    };
    eachTerm(fold(from), remove, pairs && ((a, b) => remove((a << 16) | b, false)));
  }
  return change;
}

function lowerBound(list, v) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < v) lo = mid + 1; else hi = mid; }
  return lo < list.length ? lo : -1;
}
function intersect(lists) {
  const [small, ...rest] = [...lists].sort((a, b) => a.length - b.length), out = [];
  next: for (const p of small) {
    const n = docOf(p);
    let tf = tfOf(p);
    for (const l of rest) { const at = lowerBound(l, n * 16); if (at < 0 || docOf(l[at]) !== n) continue next; tf = Math.min(tf, tfOf(l[at])); }
    out.push(n * 16 + tf);
  }
  return out;
}

const TOPICAL = new Set(['word', 'latin', 'tag']);
const NOT_TOPICAL = new Set(['w', 't', 's', '1', 'v', 'a']);
const isTopical = (t, key) => key.length > 1 && !VAGUE.has(key) && TOPICAL.has(t.type) && !isStop(t.text) && !(t.type === 'word' && NOT_TOPICAL.has(t.cls));

function compare(a, b) {
  const other = new Map(b.terms.map((t) => [t.key, t])), shared = [], size = (p) => Math.sqrt(p.terms.reduce((s, t) => s + t.weight * t.weight, 0)) || 1;
  let dot = 0, topic = 0;
  for (const t of a.terms) { const o = other.get(t.key); if (o) { dot += t.weight * o.weight; shared.push([t.weight * o.weight, t.text]); } }
  for (const t of a.topics) { const o = b.topics.find((x) => x.tag === t.tag); if (o) topic = Math.max(topic, Math.min(t.score, o.score)); }
  const cos = dot / size(a) / size(b), lift = shared.length ? 0.35 * topic * (1 - cos) : 0; // 主題相同只加分，沒有任何共同的詞不算相似
  return { score: Math.min(1, cos + lift * Math.min(1, 0.4 + cos * 3)) * (shared.length > 1 || cos > 0.8 ? 1 : 0.6), words: shared.sort((x, y) => y[0] - x[0]).slice(0, 6).map((x) => x[1]) };
}

// 新的稍微往前：今天改過的最多加 12%，三個月後幾乎沒有差別。
const fresh = (time, newest) => (time ? 1 + 0.12 * Math.exp(-Math.max(0, newest - time) / DAY / 30) : 1);

// 「維修車輛」裡面有「修車」兩個字，但不是在講修車：前後兩邊都和隔壁的字成詞
const isWord = (s) => s.length === 2 && ((classOfFolded(s) || 's') !== 's' || hasSynonym(s));
function isAccident(body, w) {
  for (let i = body.indexOf(w); i >= 0; i = body.indexOf(w, i + 1)) if (!(i > 0 && isWord(body.slice(i - 1, i + 1)) && isWord(body.slice(i + 1, i + 3)))) return false;
  return body.includes(w);
}

// 幾個關鍵字靠得多近：0（很遠）到 1（幾乎相連）
function closeness(body, words) {
  let best = Infinity;
  const [first, ...rest] = words;
  for (let at = body.indexOf(first), n = 0; at >= 0 && n < 20; at = body.indexOf(first, at + 1), n++) {
    let far = 0;
    for (const w of rest) { const a = body.lastIndexOf(w, at), b = body.indexOf(w, at); far = Math.max(far, Math.min(a < 0 ? Infinity : at - a, b < 0 ? Infinity : b - at)); }
    if (far < best) best = far;
  }
  return best <= 40 ? 1 - best / 50 : best <= 120 ? 0.1 : 0;
}

// 編號差值＋次數，每 14 位元一個字元（避開控制字元與代理對，JSON 不必跳脫），比數字陣列小一半以上。
const BASE = 0x100, MORE = 0x4000;
// 以小段數值緩衝合併字串，避免大量文件的每個命中都分配一個單字元字串。
function encode(list, number, buffer) {
  let out = '', last = 0, size = 0;
  for (const p of list) {
    const n = number ? number[docOf(p)] : docOf(p);
    let v = (n - last) * 16 + tfOf(p);
    last = n;
    do {
      buffer[size++] = BASE + (v >= MORE ? MORE | (v & (MORE - 1)) : v);
      if (size === buffer.length) { out += String.fromCharCode.apply(null, buffer); size = 0; }
      v = Math.floor(v / MORE);
    } while (v);
  }
  return size ? out + String.fromCharCode.apply(null, buffer.subarray(0, size)) : out;
}
function decode(s) {
  const out = [];
  let last = 0, v = 0, unit = 1;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i) - BASE;
    v += (c & (MORE - 1)) * unit;
    if (c & MORE) { unit *= MORE; continue; }
    out.push(last * 16 + v);
    last += Math.floor(v / 16);
    v = 0; unit = 1;
  }
  return out;
}

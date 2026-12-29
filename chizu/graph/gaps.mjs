// 知識缺口：兩群談的東西很像、彼此卻沒有任何連線，就建議可以連起來的配對，並用白話說明理由。純函式、離線。
//
//   knowledgeGaps(nodes, edges, { of?, limit=8, pairs=3, maxLinks=0, minScore=.15, orphans=true }) → [{
//     kind:'groups', a, b（群號）, names:[甲群名, 乙群名], links, score 0–1, shared:['注意力'],
//     why:'「睡眠」那一群和「專注」那一群都談到「注意力」，但彼此沒有連結',
//     pairs:[{ from, to, score, shared:[], why:'都提到「注意力」' }]
//   } | { kind:'orphan', id, names:[標題], links:0, score, shared, why, pairs }]
//   findGaps(同樣的參數，另外可以給 signal) → Promise：分批算，筆記很多也不會卡住畫面
//   節點用得到的欄位：title、tags（字串陣列）、keywords（字串，或 { word }）、text（內文，選填）。給得越多越準。
//
// 怎麼判斷：先列出每一篇談到哪些詞、多重（標題最重，內文提得越多次越重）；一個詞在這兩群都有份量、在別群又少見，才算共同的話題。
// 「最近、記得、提高」這種到處都有的詞不算，兩邊各順口提到一次的也不算。
import { gapTextLimit } from './gap-input.mjs';
import { communities, indexGraph, inGroup } from './network.mjs';
import { tokens } from '../text/seg.mjs';
import { fold } from '../text/hans.mjs';
import { isNoun, isStop } from '../text/lexicon.mjs';

// 本身是名詞，但在個人筆記裡到處都是：份量很輕，也不拿來當理由
const COMMON = new Set([...'工作 會議 專案 計畫 計劃 報告 簡報 清單 筆記 筆記本 文件 檔案 資料 資料夾 表格 統計 重點整理 作業 連結 圖片 訊息 功能 系統 狀態 步驟'.split(' ').map(fold), ...'note notes list todo plan project meeting report week day time work thing file page link app user team update'.split(' ')]);
// 詞庫沒有的詞多半是專有名詞；但「會變、掉下來、讀後、一牌、每段」這種黏到虛字的不是
const BROKEN = new RegExp(`[${fold('的了是在和與及就也都很不我你他她它們這那個之於為以而或到從把被讓給對嗎呢吧啊其此該等並又再還要會能可沒做用來去上下中裡外前後說')}]|^[${fold('一二三四五六七八九十每再已才太最更想先少多各某另幾數有')}]`);
const TITLE = 1, NAMED = 0.9, TEXT = [0, 0.25, 0.38, 0.5, 0.6];                 // 內文提到一、二、三、四次以上
const SURE = 0.12, SOME = 0.35;                                                 // 一個詞自己要有這麼多證據才算；兩邊都要「真的在談」，只順口提到一次的不算
const wordOf = (k) => (typeof k === 'string' ? k : k?.word || ''), tagOf = (t) => fold(String(t || '').replace(/^#/, '').trim());

// 這個詞能不能代表「在談什麼」：1 具體的東西、0 沒有意義
function meaning(t, key) {
  if (COMMON.has(key)) return 0.25;
  if (t.type === 'latin') return key.length > 1 && !isStop(key) ? 0.9 : 0;
  if (t.type === 'tag') return 1;
  if (t.type !== 'word') return 0;
  if (isNoun(t.cls)) return t.cls === 'n1' ? 0.35 : t.cls === 'abs' ? 0.4 : 1;
  if (t.cls === 'v' || t.cls === 'a') return 0.4;
  return !t.cls && key.length > 1 && !BROKEN.test(key) ? 0.9 : 0;
}

// ---------- 每一篇談到什麼 ----------
// weight：詞 → 份量 0–1；shown：詞 → 原本的寫法；runs：連在一起的詞，找「奶油乳酪」這種完整說法用
function profile(node, maxText, cutsByRun) {
  const out = { weight: new Map(), shown: new Map(), runs: [], flat: '', tags: new Set() }, seen = new Map();
  const read = (text, heavy) => {
    const src = String(text || ''); if (!src.trim()) return;
    let run = [], end = -1;
    for (const t of tokens(src, { cutsByRun })) {
      const key = fold(t.text), m = meaning(t, key);
      if (run.length && (t.from !== end || !m)) { out.runs.push(run); run = []; }
      if (!m) continue;
      run.push({ key, text: t.text }); end = t.to;
      if (!out.shown.has(key)) out.shown.set(key, t.text);
      const now = heavy || TEXT[Math.min(4, (seen.get(key) || 0) + 1)]; if (!heavy) seen.set(key, (seen.get(key) || 0) + 1);
      out.weight.set(key, Math.max(out.weight.get(key) || 0, now * m));
    }
    if (run.length) out.runs.push(run);
    out.flat += fold(src) + '\n';
  };
  read(node.title, TITLE);
  for (const k of node.keywords || []) read(wordOf(k), NAMED);
  for (const t of node.tags || []) { const key = tagOf(t); if (!key) continue; out.tags.add(key); out.weight.set(key, Math.max(out.weight.get(key) || 0, NAMED)); if (!out.shown.has(key)) out.shown.set(key, String(t).replace(/^#/, '')); }
  read(String(node.text || '').slice(0, maxText), 0);
  return out;
}

// 兩篇都談到的詞，照重要程度排。相鄰的詞兩邊都連著寫，就合成一個完整的說法
function sharedWords(a, b, rare, least = 0.03) {
  const both = [], heat = (k) => rare(k) * a.weight.get(k) * b.weight.get(k), tags = [...a.tags].filter((t) => b.tags.has(t));
  for (const run of a.runs) for (let i = 0; i < run.length;) {
    if (!b.weight.has(run[i].key)) { i++; continue; }
    let j = i + 1, key = run[i].key; while (j < run.length && b.flat.includes(key + run[j].key)) key += run[j++].key;
    const part = run.slice(i, j), worth = part.some((p) => !COMMON.has(p.key)); i = j;
    const score = part.reduce((max, p) => b.weight.has(p.key) ? Math.max(max, heat(p.key)) : max, 0) * (1 + 0.1 * (part.length - 1));
    if (worth && score >= least) both.push({ key, text: part.reduce((s, p) => s + (s && /[a-z0-9]$/i.test(s) && /^[a-z0-9]/i.test(p.text) ? ' ' : '') + p.text, ''), score });
  }
  both.sort((p, q) => q.score - p.score || q.key.length - p.key.length || (p.key < q.key ? -1 : 1));
  const words = both.filter((w, i) => !tags.includes(w.key) && !both.some((o, k) => k < i && o.key.includes(w.key))).slice(0, 4).map((w) => w.text);
  return { words, tags: tags.map((t) => a.shown.get(t)) };
}
const quote = (list) => list.map((w) => `「${w}」`).join('、'), all = ({ words, tags }) => [...words, ...tags.map((t) => '#' + t)];
function pairWhy({ words, tags }) {
  const parts = []; if (words.length) parts.push(`都提到${quote(words.slice(0, 3))}`); if (tags.length) parts.push(`都有標籤 ${tags.slice(0, 2).map((t) => '#' + t).join('、')}`);
  return parts.join('，');
}
const nameOf = (n) => (n?.title || '').trim() || '未命名', brief = (s) => { const c = [...s]; return c.length > 18 ? c.slice(0, 17).join('') + '…' : s; }, round = (x) => Math.round(Math.min(1, x) * 1000) / 1000;
const either = (list) => 1 - list.reduce((p, v) => p * (1 - v), 1);                // 多個證據加在一起，越多越確定，但不會超過 1

// ---------- 主流程 ----------
// 寫成 generator：knowledgeGaps 一口氣跑完，findGaps 每隔幾毫秒讓畫面喘口氣
function* search(nodes, edges, { of = null, limit = 8, pairs = 3, maxLinks = 0, minScore = 0.15, orphans = true } = {}) {
  const seen = new Set(), list = nodes.filter((n) => n && !n.ghost && !seen.has(n.id) && seen.add(n.id)).sort((a, b) => (a.id < b.id ? -1 : 1)), total = list.length;
  if (total < 2) return [];
  const group = of || communities(list, edges).of, maxText = gapTextLimit(total), notes = [], df = new Map(), cuts = new Map();
  for (const n of list) { const p = profile(n, maxText, cuts); notes.push(p); for (const k of p.weight.keys()) df.set(k, (df.get(k) || 0) + 1); if ((notes.length & 7) === 0) yield; }
  // 只在本次查找共用短句的斷詞位置及每個詞的稀有度。不把筆記內容留在模組層。
  const scale = Math.log(1 + total), rarity = new Map();
  for (const [key, count] of df) if (count > 1) rarity.set(key, Math.log(1 + total / count) / scale);
  const rare = (k) => rarity.get(k) ?? 1;
  const { keys, members, lone } = split(list, group), ctx = { list, notes, rare, df, g: indexGraph(list, edges), keys, members };
  const found = yield* betweenGroups(ctx, { pairs, maxLinks, minScore });
  if (orphans) yield* forLone(ctx, lone, minScore, found);
  return found.sort((p, q) => q.score - p.score || (p.kind < q.kind ? -1 : p.kind > q.kind ? 1 : 0) || (p.pairs[0].from < q.pairs[0].from ? -1 : 1)).slice(0, limit);
}
export function knowledgeGaps(nodes, edges, options) { const job = search(nodes, edges, options); for (;;) { const r = job.next(); if (r.done) return r.value; } }
export async function findGaps(nodes, edges, { signal, ...options } = {}) {
  signal?.throwIfAborted?.();
  const job = search(nodes, edges, options); let t = performance.now();
  for (;;) {
    const r = job.next(); if (r.done) return r.value;
    if (performance.now() - t < 10) continue;
    await new Promise((go) => setTimeout(go)); signal?.throwIfAborted?.(); t = performance.now();
  }
}

function split(list, group) {
  const bins = new Map(), lone = [];
  list.forEach((n, i) => { const c = group instanceof Map ? group.get(n.id) : group[n.id]; if (!inGroup(c)) { lone.push(i); return; } if (!bins.has(c)) bins.set(c, []); bins.get(c).push(i); });
  const keys = [...bins.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return { keys, members: keys.map((c) => bins.get(c)), lone };
}

// 詞 → 哪幾群在談。s 是「有沒有在談」：越多篇提到越高，人多的群至少要有一成在談；m 是「是不是主要話題」：平均每一篇的份量
function* topics({ notes, members, df }) {
  const by = new Map();
  for (let c = 0; c < members.length; c++) {
    const said = new Map(), size = members[c].length;
    for (const i of members[c]) for (const [k, w] of notes[i].weight) { if (df.get(k) < 2) continue; const v = said.get(k); if (v) { v.miss *= 1 - w; v.sum += w; v.n++; } else said.set(k, { miss: 1 - w, sum: w, n: 1 }); }
    for (const [k, v] of said) { if (!by.has(k)) by.set(k, []); by.get(k).push({ c, s: (1 - v.miss) * Math.min(1, Math.sqrt(v.n / (size * 0.1))), m: v.sum / size }); }
    if ((c & 15) === 15) yield;
  }
  return by;
}

function* betweenGroups(ctx, { pairs, maxLinks, minScore }) {
  const { members, keys } = ctx, by = yield* topics(ctx), links = linkCounts(ctx), found = [], hits = new Map();
  let work = 0;
  for (const [k, groups] of by) {
    if ((++work & 31) === 0) yield;
    const busy = groups.filter((g) => g.s >= SOME).sort((p, q) => q.m - p.m || p.c - q.c).slice(0, 60).sort((p, q) => p.c - q.c); if (busy.length < 2) continue;
    // 只有兩三群在談的，比每一群都談一點的更能說明「它們該連起來」。many 是實際上有幾群把它當話題，own 是這個詞有多專屬於少數幾群
    const most = groups.reduce((v, g) => Math.max(v, g.m), 0), many = Math.max(2, groups.reduce((sum, g) => sum + (g.m / most) ** 2, 0)), own = Math.log(1 + members.length / many) / Math.log(1 + members.length / 2);
    for (let i = 0; i < busy.length; i++) for (let j = i + 1; j < busy.length; j++) {
      if ((++work & 1023) === 0) yield;
      const p = busy[i], q = busy[j], m = Math.sqrt(p.m * q.m), s = own * p.s * q.s * Math.sqrt(m / most); if (s < SURE) continue;
      const at = p.c * members.length + q.c; if (!hits.has(at)) hits.set(at, []); hits.get(at).push([s, k, m]);
    }
  }
  yield;
  // 剛好都是兩群主要話題的排前面，只是各有幾篇提到的排後面
  const rate = (words) => { const sure = either(words.map(([s]) => s)); return { sure, score: sure * (0.4 + 0.6 * Math.min(1, Math.max(...words.map(([, , m]) => m)))) }; };
  const near = [...hits].map(([at, words]) => { const top = words.sort((p, q) => q[0] - p[0] || (p[1] < q[1] ? -1 : 1)).slice(0, 6); return { at, words: top, ...rate(top) }; }).filter((h) => h.sure >= minScore && (links.get(h.at) || 0) <= maxLinks).sort((p, q) => q.score - p.score || p.at - q.at).slice(0, 60);
  for (const { at, words, score } of near) {
    const a = Math.floor(at / members.length), b = at % members.length, n = links.get(at) || 0;
    const best = bestPairs(ctx, members[a], members[b], words.map(([, k]) => k), pairs); yield; if (!best.length) continue;
    const names = [a, b].map((c) => nameOf(hub(ctx, members[c]))), shared = tally(best);
    found.push({ kind: 'groups', a: keys[a], b: keys[b], names, links: n, score: round(score), shared, pairs: best, why: `「${brief(names[0])}」那一群和「${brief(names[1])}」那一群都談到${quote(shared.slice(0, 3))}，但彼此${n ? `只有 ${n} 條連結` : '沒有連結'}` });
  }
  return found;
}
const hub = ({ list, g }, ids) => list[ids.reduce((a, b) => (g.start[b + 1] - g.start[b] > g.start[a + 1] - g.start[a] ? b : a))];
function linkCounts({ g, list, members }) {
  const of = new Int32Array(list.length).fill(-1), out = new Map(); members.forEach((ids, c) => { for (const i of ids) of[i] = c; });
  for (const { a, b } of g.list) { const p = of[a], q = of[b]; if (p < 0 || q < 0 || p === q) continue; const k = Math.min(p, q) * members.length + Math.max(p, q); out.set(k, (out.get(k) || 0) + 1); }
  return out;
}

function closeness(a, b, rare) {
  const [p, q] = a.weight.size > b.weight.size ? [b.weight, a.weight] : [a.weight, b.weight];
  let miss = 1;
  for (const [k, w] of p) { const v = q.get(k); if (v) miss *= 1 - rare(k) * Math.sqrt(w * v); }
  return 1 - miss;
}
const cite = ({ list, notes, rare }, i, j, score) => { const s = sharedWords(notes[i], notes[j], rare); return s.words.length || s.tags.length ? { from: list[i].id, to: list[j].id, score: round(score), shared: all(s), why: pairWhy(s) } : null; };

// 只看真的談到共同話題的那幾篇；一篇只推薦一次，建議才不會都擠在同一篇
function bestPairs(ctx, A, B, words, max) {
  const { notes, rare } = ctx, pick = (ids) => ids.map((i) => [words.reduce((s, k) => s + (notes[i].weight.get(k) || 0) * rare(k), 0), i]).filter(([s]) => s > 0).sort((p, q) => q[0] - p[0] || p[1] - q[1]).slice(0, 24).map(([, i]) => i);
  const left = pick(A), right = pick(B), cand = [], used = new Set(), out = [];
  for (const i of left) for (const j of right) if (words.some((k) => notes[i].weight.has(k) && notes[j].weight.has(k))) cand.push([closeness(notes[i], notes[j], rare), i, j]);
  for (const [s, i, j] of cand.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2])) {
    if (used.has(i) || used.has(j) || s < (out[0]?.score || 0) * 0.35) continue;         // 比第一名差太多的就不湊數
    const pair = cite(ctx, i, j, s); if (!pair) continue;
    used.add(i).add(j); out.push(pair); if (out.length >= max) break;
  }
  return out;
}
function tally(pairs) { const m = new Map(); for (const p of pairs) p.shared.forEach((w, k) => m.set(w, (m.get(w) || 0) + p.score / (k + 1))); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w).filter((w, i, list) => !list.some((o) => o !== w && o.includes(w))).slice(0, 5); }

// 孤立的節點：找談的東西最接近的一兩個，提議接回去
function* forLone(ctx, lone, minScore, out) {
  if (!lone.length) return;
  const { notes, rare, df, list } = ctx, post = new Map(), threshold = Math.max(SURE, minScore);
  // 一對筆記至少要有一個詞滿足 rare × w × v >= threshold，而兩邊的權重都不超過 1。
  // 先排除必定不達標的配對。計算相似度時仍取完整權重，讓共同標籤也能影響排名。
  for (let i = 0; i < notes.length; i++) {
    for (const [k, w] of notes[i].weight) {
      if (df.get(k) < 2 || rare(k) * w < threshold) continue;
      if (!post.has(k)) post.set(k, []);
      post.get(k).push([i, w]);
    }
    if ((i & 127) === 127) yield;
  }
  const seen = new Uint32Array(list.length);
  let work = 0;
  for (const i of lone) {
    const near = [];
    for (const [key, weight] of notes[i].weight) {
      const candidates = post.get(key);
      if (!candidates) continue;
      const evidence = rare(key) * weight;
      if (evidence < threshold) continue;
      for (const [j, v] of candidates) {
        if ((++work & 255) === 0) yield;
        if (i === j || seen[j] === i + 1 || !(evidence * v >= threshold)) continue;
        seen[j] = i + 1;
        const score = closeness(notes[i], notes[j], rare);
        let at = 0;
        while (at < near.length && (near[at][0] > score || (near[at][0] === score && near[at][1] < j))) at++;
        if (at < 5) { near.splice(at, 0, [score, j]); if (near.length > 5) near.pop(); }
      }
    }
    const best = [];
    let closest;
    for (const [score, j] of near) {
      const pair = cite(ctx, i, j, score);
      if (!pair) continue;
      if (!best.length) closest = list[j];
      best.push(pair);
      if (best.length === 2) break;
    }
    if (best.length) out.push({ kind: 'orphan', id: list[i].id, names: [nameOf(list[i])], links: 0, score: best[0].score, shared: tally(best), pairs: best, why: `「${brief(nameOf(list[i]))}」還沒有和任何東西連在一起，內容和「${brief(nameOf(closest))}」很接近` });
    yield;
  }
}

// 自動分類：這篇東西比較像放在哪個資料夾（專案、分類…都可以）。
//
//   classify(text, [{ id, name, samples }]) → [{ id, score 0–1, why }]，分數高的在前，每個候選都會回
//     samples：已經放在裡面的幾篇，字串或 { title, text, tags }；沒有樣本就只看名稱
//     why：給人看的理由；完全沒線索時是空字串、分數 0
// 兩種線索合起來：名稱說的主題文章有沒有提到、用詞像不像裡面已有的東西。score ≥ 0.5 才適合直接建議。
import { fold } from './hans.mjs';
import { wordClass } from './lexicon.mjs';
import { termWeights, DOC_TYPE } from './keywords.mjs';
import { evidenceOf, scoreName } from './tags.mjs';
import { synonymsOfFolded } from './synonyms.mjs';

const MAX_SAMPLES = 24; // 一個資料夾看最近幾篇就夠，再多只是變慢
// 資料夾名稱 ｜ 底下通常放哪些主題。「工作」兩個字不會出現在每一篇工作筆記裡，要靠主題認。
const FAMILY = new Map(`
工作 公司 職場 業務 work job office｜會議 專案 工作 面試 行銷 設計 演講 公告 時間管理
學習 學業 課業 學校 課程 功課 念書 study school learning｜學習 考試 作業 程式 生物 化學 物理 數學 歷史 地理 經濟 哲學 心理學 英文 日文 韓文
生活 日常 家庭 雜事 個人 life home personal daily｜居家 食譜 購物 租屋 搬家 植物 寵物 咖啡 家人 朋友 親子 交通 學校 裝潢
健康 身體 health fitness｜健康 健身 運動 睡眠 照護
日記 心情 日誌 diary journal｜日記 夢 感恩 心情 感情 家人
閱讀 讀書 書籍 書摘 文章 reading books articles｜閱讀 語錄 podcast 新聞 哲學 心理學 拖延
理財 財務 記帳 money finance budget｜理財 房貸 購物 租屋
娛樂 休閒 興趣 玩樂 嗜好 fun hobby entertainment｜電影 遊戲 音樂 活動 生日 旅行 占卜
創作 作品 寫作 create creative writing｜寫作 靈感 設計 音樂
靈感 點子 想法 創意 ideas inspiration｜靈感 寫作
程式 技術 開發 coding dev tech｜程式
語言 外語 languages｜英文 日文 韓文
`.trim().split('\n').flatMap((line) => { const [names, topics] = line.split('｜'), keys = fold(topics).split(' '); return fold(names).split(' ').map((n) => [n, keys]); }));

const textOf = (s) => (typeof s === 'string' ? s : [s?.title, s?.text, (s?.tags || []).join(' ')].filter(Boolean).join('\n'));
const titleOf = (s) => (typeof s === 'string' ? s.trim().split('\n')[0] : s?.title || String(s?.text || '').trim().split('\n')[0]).replace(/^[#\s*-]+/, '').slice(0, 16);

export function classify(text, candidates = []) {
  const src = String(text ?? ''), list = (candidates || []).filter((c) => c && c.id !== undefined);
  if (!src.trim() || !list.length) return list.map((c) => ({ id: c.id, score: 0, why: '' }));
  const seen = evidenceOf(src), groups = list.map((c) => (c.samples || []).slice(0, MAX_SAMPLES).map((s) => ({ title: titleOf(s), vec: sampleVector(textOf(s)) })).filter((s) => s.vec.size));
  const own = features(seen), idf = rarity([own, ...groups.flat().map((s) => s.vec)]);
  const similarity = compareWith(own, idf);
  const near = groups.map((g) => closeness(own, g, idf, similarity)), best = Math.max(0, ...near.map((n) => n.score));
  return list.map((c, i) => {
    const byName = nameScore(c.name || '', seen), like = near[i].score && best ? near[i].score * (0.6 + 0.4 * near[i].score / best) : 0, score = 1 - (1 - 0.85 * byName.score) * (1 - like);
    const reasons = [like >= byName.score * 0.5 && near[i].why, byName.score > 0.3 && byName.why].filter(Boolean);
    return { id: c.id, score: Math.round(score * 100) / 100, why: reasons.slice(0, 2).join('；') };
  }).sort((a, b) => b.score - a.score);
}

// ---------- 名稱 ----------
function nameScore(name, seen) {
  const parts = name.split(/[\/、,，&＋+\s]|與|和/).filter(Boolean), found = [{ score: 0, why: '' }];
  for (const part of parts.length ? parts : [name]) {
    const key = fold(part).replace(/(?:笔记|纪录|记录|资料|相关|用|区|专区|清单|的事|s)$/, '');
    if (key) found.push(scoreName(part, seen));
    if (key && key !== fold(part)) found.push(scoreName(key, seen));
    // 同一個主題可能歸在好幾個資料夾，排在越前面的越像
    (FAMILY.get(key) || []).forEach((topic, i, all) => { const t = seen.topics.get(topic); if (t && t.score > 0.3 && (t.cues.length > 1 || seen.inTitle(t.key) || seen.f.length < 80)) found.push({ score: (0.3 + 0.55 * t.score) * (1 - 0.12 * i / all.length), why: `內容和「${t.tag}」有關` }); });
  }
  return found.sort((a, b) => b.score - a.score)[0];
}

// ---------- 像不像裡面已有的 ----------
// 特徵＝重點詞（近義詞併成一個）＋主題。主題讓「深蹲」的舊筆記也認得出「慢跑」的新筆記。
function features(seen) {
  const vec = new Map();
  for (const [k, w] of seen.weights) {
    const cls = wordClass(k);
    if ((k.length < 2 && w.cls !== 'n1') || DOC_TYPE.has(k) || ['s', 'w', 't'].includes(cls)) continue;
    const mates = synonymsOfFolded(k), key = mates ? [k, ...mates].sort()[0] : k;
    vec.set(key, Math.max(vec.get(key) || 0, 0.35 + 0.65 * seen.weightOf(k)));
  }
  for (const t of seen.topics.values()) if (t.score > 0.3) vec.set('#' + t.key, 1.6 * t.score);
  return vec;
}
// 同一批樣本會被反覆拿來比（每新增一篇就分類一次），算過的先留著
const MEMO = new Map(), MEMO_SIZE = 800;
function sampleVector(text) {
  let vec = MEMO.get(text);
  if (!vec) { vec = features(evidenceOf(text)); if (MEMO.size >= MEMO_SIZE) MEMO.delete(MEMO.keys().next().value); MEMO.set(text, vec); }
  return vec;
}
function rarity(all) {
  const df = new Map(), copies = new Map();
  for (const v of all) copies.set(v, (copies.get(v) || 0) + 1);
  for (const [vec, count] of copies) for (const k of vec.keys()) df.set(k, (df.get(k) || 0) + count);
  for (const [k, count] of df) df.set(k, Math.log(1 + all.length / count));
  return (k) => df.get(k);
}

// 同一篇樣本可能出現在多個資料夾。只在這次分類共用計算，保留每份樣本的標題、頻次與順序。
function compareWith(own, idf) {
  function size(vec) {
    let sum = 0;
    for (const [k, w] of vec) sum += (w * idf(k)) ** 2;
    return Math.sqrt(sum);
  }
  const mine = size(own), terms = [...own], scores = new Map();
  return (vec) => {
    if (!mine) return 0;
    if (scores.has(vec)) return scores.get(vec);
    let dot = 0;
    for (const [k, w] of terms) {
      const other = vec.get(k);
      if (other !== undefined) dot += w * other * idf(k) ** 2;
    }
    const value = dot ? dot / (mine * size(vec) || 1) : 0;
    scores.set(vec, value);
    return value;
  };
}

function closeness(own, group, idf, similarity) {
  if (!group.length) return { score: 0, why: '' };
  const sims = group.map((s) => ({ s, sim: similarity(s.vec) })).sort((a, b) => b.sim - a.sim);
  const top = sims.slice(0, 3), value = 0.7 * top[0].sim + 0.3 * top.reduce((n, x) => n + x.sim, 0) / top.length;
  if (top[0].sim < 0.02) return { score: 0, why: '' };
  const shared = [...own].filter(([k]) => k[0] !== '#' && top[0].s.vec.has(k)).sort((a, b) => b[1] * idf(b[0]) - a[1] * idf(a[0])).slice(0, 2).map(([k]) => k), topic = [...own].filter(([k]) => k[0] === '#' && top[0].s.vec.has(k)).sort((a, b) => b[1] - a[1])[0];
  return { score: value / (value + 0.12), shared, why: `和裡面的〈${top[0].s.title}〉${shared.length || topic ? '內容相近' : '有點像'}` };
}

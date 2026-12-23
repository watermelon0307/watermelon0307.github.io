// 間隔複習排程：FSRS-6（Free Spaced Repetition Scheduler）。
// 公式與預設參數出自 open-spaced-repetition 的公開說明：
//   https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm
// 三個量：S（stability，記得的機率掉到 90% 要幾天）、D（difficulty，1–10）、R（retrievability，現在還記得的機率）。
//
//   newCard(now)                       空白卡片的排程欄位（可以直接攤進自己的物件）
//   review(card, grade, now, opts)     評分後的新卡片；grade：1 忘記、2 困難、3 記得、4 簡單。原物件不會被改到
//   preview(card, now, opts)           四個評分各自的下次時間，給按鈕顯示「10 分鐘／3 天」
//   retention(card, now)               現在還記得的機率 0–1
//   dueCards(cards, now, limit)        現在該複習的
//   forecast(cards, now, days)         接下來每天有幾張到期
//
// 卡片欄位：{ due, stability, difficulty, state, reps, lapses, learningSteps, scheduledDays, elapsedDays, lastReview }
// 時間一律用帶時差的 ISO 字串，算「隔了幾天」看的是當地日期，半夜十二點過後就是新的一天。
import { addMinutes, daysBetween, localDate, addDays, epoch } from './when.mjs';

export const GRADES = [{ grade: 1, name: '忘記' }, { grade: 2, name: '困難' }, { grade: 3, name: '記得' }, { grade: 4, name: '簡單' }];

// w0–w20：前四個是第一次評分後的 S；w4–w7 管 D；w8–w10、w15、w16 是記得時 S 的成長；w11–w14 是忘記後的 S；w17–w19 是同一天內複習；w20 是遺忘曲線的彎度。
export const DEFAULT_W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
export const DEFAULTS = {
  w: DEFAULT_W,
  retention: 0.9,             // 希望到期那天還記得的機率；調高會更常複習
  maxDays: 36500,
  learningSteps: [1, 10],     // 新卡片當天要再看幾次（分鐘）
  relearningSteps: [10],      // 忘記之後當天再看一次
  fuzz: false                 // 打開會把間隔小幅錯開，避免同一天學的永遠同一天到期
};

const S_MIN = 0.001, S_MAX = 36500, DAY_MIN = 1440;
const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
// 每一步都取到小數第八位，和其他 FSRS 實作互相搬資料時才不會越差越多。
const r8 = (x) => Math.round(x * 1e8) / 1e8;

function settingsOf(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!Array.isArray(o.w) || o.w.length !== 21 || !o.w.every(Number.isFinite)) throw new Error('間隔複習的參數要剛好 21 個數字');
  if (!(o.retention > 0 && o.retention <= 1)) throw new Error('目標記得率要在 0 和 1 之間，例如 0.9');
  return o;
}

// ---------- 公式 ----------
const decayOf = (w) => -w[20];
const factorOf = (w) => r8(Math.exp(Math.log(0.9) / decayOf(w)) - 1); // 讓 t＝S 時 R 剛好是 90%
const recall = (w, days, s) => r8((1 + factorOf(w) * days / s) ** decayOf(w));
const intervalFactor = (o) => r8((o.retention ** (1 / decayOf(o.w)) - 1) / factorOf(o.w));

const firstDifficulty = (w, g) => r8(w[4] - Math.exp((g - 1) * w[5]) + 1);
function nextDifficulty(w, d, g) {
  const moved = d + r8(-w[6] * (g - 3) * (10 - d) / 9);                       // 越難的卡片，難度越不容易再往上加
  return clamp(r8(w[7] * firstDifficulty(w, 4) + (1 - w[7]) * moved), 1, 10); // 慢慢拉回平均，避免一直卡在最難
}
function afterRecall(w, d, s, r, g) {
  const grow = Math.exp(w[8]) * (11 - d) * s ** -w[9] * (Math.exp((1 - r) * w[10]) - 1) * (g === 2 ? w[15] : 1) * (g === 4 ? w[16] : 1);
  return r8(clamp(s * (1 + grow), S_MIN, S_MAX));
}
function afterForget(w, d, s, r) {
  const next = r8(clamp(w[11] * d ** -w[12] * ((s + 1) ** w[13] - 1) * Math.exp((1 - r) * w[14]), S_MIN, S_MAX));
  return clamp(r8(s / Math.exp(w[17] * w[18])), S_MIN, next);                  // 忘記之後不可能比原本更牢
}
function sameDay(w, s, g) {
  const k = s ** -w[19] * Math.exp(w[17] * (g - 3 + w[18]));
  return r8(clamp(s * (g >= 2 ? Math.max(k, 1) : k), S_MIN, S_MAX));
}
function nextMemory(w, card, days, g) {
  if (!card.stability || !card.difficulty) return { stability: Math.max(w[g - 1], 0.1), difficulty: clamp(firstDifficulty(w, g), 1, 10) };
  const { stability: s, difficulty: d } = card, r = recall(w, days, s);
  const stability = days === 0 ? sameDay(w, s, g) : g === 1 ? afterForget(w, d, s, r) : afterRecall(w, d, s, r, g);
  return { stability, difficulty: nextDifficulty(w, d, g) };
}

// ---------- 間隔 ----------
// 錯開範圍：間隔越長可以錯開越多天，三天以下不動。
function fuzzRange(days, elapsed, max) {
  let delta = 1;
  for (const [from, to, k] of [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]]) delta += k * Math.max(Math.min(days, to) - from, 0);
  const hi = Math.min(Math.round(days + delta), max);
  let lo = Math.max(2, Math.round(days - delta));
  if (days > elapsed) lo = Math.max(lo, elapsed + 1);
  return [Math.min(lo, hi), hi];
}
// 同一張卡片、同一次複習永遠得到同一個數，預覽和實際結果才會一致。
function steadyRandom(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function daysFor(o, stability, elapsed, seed) {
  const days = clamp(Math.round(stability * intervalFactor(o)), 1, o.maxDays);
  if (!o.fuzz || days < 2.5) return days;
  const [lo, hi] = fuzzRange(days, elapsed, o.maxDays);
  return Math.floor(steadyRandom(seed) * (hi - lo + 1)) + lo;
}

// 當天的小步驟：回傳 { minutes, step }；null 代表步驟走完，進入以天計算的複習。
function stepFor(steps, at, g) {
  if (!steps.length || at >= steps.length) return null;
  if (g === 1) return { minutes: steps[0], step: 0 };
  if (g === 2) return { minutes: steps.length === 1 ? Math.round(steps[0] * 1.5) : Math.round((steps[0] + steps[1]) / 2), step: at };
  if (g === 3 && steps[at + 1]) return { minutes: Math.round(steps[at + 1]), step: at + 1 };
  return null;
}

const STATES = ['new', 'learning', 'review', 'relearning'];
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
// 舊資料、匯入的資料可能缺欄位；數字壞掉就當成新卡片，不讓整副牌卡住。
function clean(card) {
  const c = { ...card, stability: num(card?.stability), difficulty: num(card?.difficulty), reps: num(card?.reps), lapses: num(card?.lapses), learningSteps: num(card?.learningSteps), scheduledDays: num(card?.scheduledDays), lastReview: card?.lastReview || null };
  const known = STATES.includes(card?.state) ? card.state : c.lastReview && c.stability ? 'review' : 'new';
  c.state = known !== 'new' && !(c.stability > 0 && c.difficulty > 0) ? 'new' : known;
  if (c.state === 'new') { c.stability = 0; c.difficulty = 0; }
  else { c.stability = clamp(c.stability, S_MIN, S_MAX); c.difficulty = clamp(c.difficulty, 1, 10); }
  return c;
}
const elapsedDays = (c, now) => (c.state === 'new' || !c.lastReview ? 0 : Math.max(0, daysBetween(localDate(c.lastReview, now), localDate(now))));

export const newCard = (now) => ({ due: now, stability: 0, difficulty: 0, state: 'new', reps: 0, lapses: 0, learningSteps: 0, scheduledDays: 0, elapsedDays: 0, lastReview: null });

// 一次算出四種評分的結果：困難、記得、簡單的間隔要互相拉開，所以不能單獨算。
function allOutcomes(card, now, opts) {
  if (!Number.isFinite(epoch(now))) throw new Error('複習時間的格式不對，要像 2026-12-24T15:00:00+08:00');
  const o = settingsOf(opts), c = clean(card), elapsed = elapsedDays(c, now), seed = `${c.id || ''}|${c.reps}|${c.lastReview || ''}`;
  const next = [1, 2, 3, 4].map((g) => ({ ...c, ...nextMemory(o.w, c, elapsed, g), reps: c.reps + 1, elapsedDays: elapsed, lastReview: now }));
  const inDays = (n, days) => Object.assign(n, { state: 'review', learningSteps: 0, scheduledDays: days, due: addMinutes(now, days * DAY_MIN) });
  const bySteps = (n, g, steps, at, state) => {
    const s = stepFor(steps, at, g);
    if (!s) return inDays(n, daysFor(o, n.stability, elapsed, seed));
    if (s.minutes >= DAY_MIN) return Object.assign(inDays(n, Math.floor(s.minutes / DAY_MIN)), { learningSteps: s.step, due: addMinutes(now, s.minutes) });
    return Object.assign(n, { state, learningSteps: s.step, scheduledDays: 0, due: addMinutes(now, s.minutes) });
  };
  if (c.state !== 'review') {
    const again = c.state === 'relearning';
    next.forEach((n, i) => bySteps(n, i + 1, again ? o.relearningSteps : o.learningSteps, c.learningSteps, again ? 'relearning' : 'learning'));
    return next;
  }
  let [, hard, good, easy] = next.map((n) => daysFor(o, n.stability, elapsed, seed));
  hard = Math.min(hard, good);
  good = Math.max(good, hard + 1);
  easy = Math.max(easy, good + 1);
  inDays(next[1], hard); inDays(next[2], good); inDays(next[3], easy);
  bySteps(next[0], 1, o.relearningSteps, 0, 'relearning');
  next[0].lapses = c.lapses + 1;
  return next;
}

export function review(card, grade, now, opts) {
  if (![1, 2, 3, 4].includes(grade)) throw new Error('評分只能是 1（忘記）、2（困難）、3（記得）、4（簡單）');
  return allOutcomes(card, now, opts)[grade - 1];
}

// 間隔說成白話：10 分鐘、2 小時、3 天、2.5 個月、1.2 年
export function spanLabel(minutes) {
  if (minutes < 1) return '現在';
  if (minutes < 60) return `${Math.round(minutes)} 分鐘`;
  if (minutes < DAY_MIN) return `${Math.round(minutes / 60)} 小時`;
  const days = Math.round(minutes / DAY_MIN), short = (x) => String(Math.round(x * 10) / 10);
  if (days < 31) return `${days} 天`;
  return days < 365 ? `${short(days / 30.4)} 個月` : `${short(days / 365)} 年`;
}

export function preview(card, now, opts) {
  return allOutcomes(card, now, opts).map((n, i) => {
    const minutes = Math.round((epoch(n.due) - epoch(now)) / 60000);
    return { ...GRADES[i], due: n.due, days: n.scheduledDays, minutes, label: spanLabel(minutes) };
  });
}

// 還沒學過的卡片沒有「記得的機率」，回 0。
export function retention(card, now, opts) {
  const o = settingsOf(opts), c = clean(card);
  return c.state === 'new' ? 0 : recall(o.w, elapsedDays(c, now), c.stability);
}

const isNew = (c) => clean(c).state === 'new';
// 以天計算的卡片，到期當天一早就能複習；當天的小步驟要真的等到那個時刻。
function isDue(card, now) {
  const c = clean(card);
  if (c.suspended || c.deletedAt) return false;
  if (c.state === 'new' || !c.due) return true;
  return c.state === 'review' ? daysBetween(localDate(c.due, now), localDate(now)) >= 0 : epoch(c.due) <= epoch(now);
}

// 順序：當天要再看的 → 最快忘掉的 → 新卡片（照原本順序）。limit 可以是數字，或 { total, fresh }（fresh＝最多幾張新卡）。
export function dueCards(cards, now, limit = Infinity) {
  const { total = Infinity, fresh = Infinity } = typeof limit === 'object' && limit ? limit : { total: limit ?? Infinity };
  const due = (cards || []).filter((c) => c && isDue(c, now)), steps = [], old = [], news = [];
  for (const c of due) { const s = clean(c).state; (s === 'new' ? news : s === 'review' ? old : steps).push(c); }
  steps.sort((a, b) => epoch(a.due) - epoch(b.due));
  const chance = new Map(old.map((c) => [c, retention(c, now)]));
  old.sort((a, b) => chance.get(a) - chance.get(b) || epoch(a.due) - epoch(b.due));
  return [...steps, ...old, ...news.slice(0, fresh)].slice(0, total);
}

// → [{ date, count }]，第一天含所有過期的；新卡片不算在內（什麼時候學由使用者決定），數量放在 fresh。
export function forecast(cards, now, days = 7) {
  const today = localDate(now), out = Array.from({ length: Math.max(1, days) }, (_, i) => ({ date: addDays(today, i), count: 0 }));
  let fresh = 0;
  for (const c of cards || []) {
    if (!c || c.suspended || c.deletedAt) continue;
    if (isNew(c)) { fresh++; continue; }
    const at = Math.max(0, daysBetween(today, localDate(c.due || now, now)));
    if (at < out.length) out[at].count++;
  }
  out[0].fresh = fresh;
  return out;
}

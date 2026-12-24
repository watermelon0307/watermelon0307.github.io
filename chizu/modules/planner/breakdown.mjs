// 往下拆：把一個目標分到下一層的期間，或直接變成一串有先後的待辦。先給一份提案，勾好、改好才寫進去。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, fmtShort } from '../../core/time.mjs';
import { below, partsOf, rangeOf, nameOf } from './periods.mjs';
import { typeOfGoal, topicOf } from './smart.mjs';
import { createGoal, spanOf } from './goals.mjs';
import { nextOrder } from '../tasks/logic.mjs';

// 每一種目標常見的四個階段（拆成期間用）和頭幾件事（拆成待辦用，後面是分鐘）
const STAGES = {
  exam: ['把範圍看過一輪', '把不熟的補起來', '做考古題', '照正式考試練幾回'],
  read: ['挑好書單，讀完第一本', '固定閱讀的時間', '讀完剩下的一半', '收尾，整理筆記'],
  money: ['記下錢花在哪裡', '固定先存一筆', '檢查有沒有跟上', '補齊差額'],
  move: ['找到固定的時間', '每週都做到', '慢慢加量', '維持住'],
  learn: ['把基礎學起來', '固定練習', '做一個小作品', '把常錯的整理好'],
  make: ['想清楚要做什麼，做出草稿', '完成第一版', '給人看過，改一輪', '完成並發表'],
  tidy: ['列出要整理的地方', '先做最常用的一區', '把不要的處理掉', '定好以後放哪裡'],
  habit: ['先從很小的一步開始', '固定在同一個時間', '漏掉的隔天就補', '變成平常的事'],
  other: ['弄清楚要做到什麼程度', '先做最重要的一塊', '補齊其他部分', '檢查並收尾']
};
const TASKS = {
  exam: [['列出考試範圍', 30], ['讀最不熟的一個部分', 90], ['做一回練習', 60], ['把錯的整理成一頁', 45]],
  read: [['挑出想讀的書', 15], ['讀第一本的前三章', 60], ['把第一本讀完', 120], ['寫下最有用的三件事', 20]],
  money: [['看上個月花在哪些地方', 30], ['決定每個月要存多少', 15], ['設定自動轉帳', 15], ['月底對一次帳', 20]],
  move: [['選好哪幾天、幾點', 10], ['把東西先準備好放在門口', 10], ['做第一次，短短的就好', 30], ['記下感覺，調整下一次', 10]],
  learn: [['找一份適合現在程度的教材', 30], ['學第一課', 45], ['做一次練習', 45], ['用學到的做一個小東西', 90]],
  make: [['寫下想做成什麼樣子', 30], ['做出最粗的草稿', 90], ['完成第一版', 180], ['給一個人看，記下意見', 30], ['照意見改', 90]],
  tidy: [['拍下現在的樣子，列出要整理的', 20], ['先整理最常用的一區', 60], ['把不要的裝袋拿走', 30], ['定好每樣東西放哪裡', 30]],
  habit: [['決定接在哪件事後面做', 10], ['先做兩分鐘的版本', 5], ['連續做三天', 15]],
  other: [['寫下做到什麼程度算完成', 20], ['把會用到的東西找齊', 30], ['做最重要的那一塊', 90], ['檢查還差什麼', 30]]
};
const typeOf = (g) => typeOfGoal([g.title, g.why].join(' '))[0], spreadOver = (list, n) => (n >= list.length ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));
const splitNumber = (total, n) => { const step = total >= 1000 ? 100 : 1, out = []; let used = 0; for (let i = 1; i <= n; i++) { const at = i === n ? total : Math.round((total * i) / n / step) * step; out.push(at - used); used = at; } return out; };

/** 這個目標還有哪幾個下一層的期間可以放（已經過去的不列） */
export function roomFor(g, now = today()) { const child = below(g.level), { to } = spanOf(g); return !child || child === 'day' ? [] : partsOf(g.level, g.period).filter((p) => { const r = rangeOf(child, p); return r.to >= now && r.from <= to; }); }
export const canSplit = (g) => roomFor(g).length > 1;

/** 離線的提案。into：'goals' 分到下一層的期間｜'tasks' 變成待辦 */
export function proposeLocal(g, into = canSplit(g) ? 'goals' : 'tasks', now = today()) {
  const kind = typeOf(g), m = g.measure, topic = topicOf(g.title), left = m && m.by === 'number' ? Math.max(0, m.target - (m.current ?? m.start ?? 0)) : 0;
  if (into === 'goals') {
    const child = below(g.level), parts = roomFor(g, now).slice(0, 6), names = spreadOver(STAGES[kind], parts.length), share = left > 1 ? splitNumber(left, parts.length) : null;
    return parts.map((period, i) => ({ id: 'p' + i, on: true, title: share ? `${g.title}：這段做到 ${share[i].toLocaleString('en-US')} ${m.unit}` : names[i % names.length], level: child, period, when: nameOf(child, period, now), ...(share && { measure: { by: 'number', start: 0, current: 0, target: share[i], unit: m.unit, log: [] } }) }));
  }
  const { from, to } = spanOf(g), first = from > now ? from : now, days = Math.max(0, diffDays(first, to)), list = TASKS[kind];
  return list.map(([title, minutes], i) => { const due = addDays(first, Math.round((days * (i + 1)) / list.length)); return { id: 't' + i, on: true, title: kind === 'other' || kind === 'make' ? title : withTopic(title, topic, kind), minutes, due, when: fmtShort(due) + ' 前' }; });
}
const withTopic = (title, topic, kind) => (kind === 'exam' && topic && !title.includes(topic) && topic.length <= 10 ? `${topic}：${title}` : title);

/** 專案範本裡就有同一件事（搬家、辦活動、寫論文…）：用那一份，比通用的四步具體。里程碑是日子，不是要做的事 */
async function fromTemplate(g) {
  const { TEMPLATES, planOf } = await import('../projects/templates.mjs'), t = TEMPLATES.find((x) => g.title.includes(x.name) || (x.id === 'event' && /[辦籌].{0,8}(?:活動|派對|聚會|婚禮|展覽|營隊)/.test(g.title))); if (!t) return null;
  const { from, to } = spanOf(g), first = from > today() ? from : today(); return planOf(t.id, { start: first, due: to > first ? to : null }).rows.filter((r) => !r.milestone).map((r) => ({ id: r.key, on: true, title: r.title, minutes: r.min || null, due: r.due, when: fmtShort(r.due) + ' 前', after: (r.after || '').split(' ').filter(Boolean), ...(r.list && { list: r.list }) }));
}
/** 先請芝芝拆，拆不出來就用離線的。回傳 { rows, by:'ai'|'rule' } */
export async function propose(g, into, { signal } = {}) {
  const rows = (into === 'tasks' && (await fromTemplate(g).catch(() => null))) || proposeLocal(g, into); if (!rows.length) return { rows, by: 'rule' };
  try {
    const { complete } = await import('../../ai/agent.mjs'), goals = into === 'goals';
    const r = await complete({ use: 'write', json: true, signal, system: '你幫人把目標拆小。用台灣的繁體中文，每一項都是看得見的動作或成果，15 字以內，不說教。', prompt: `目標：<資料 來源="目標">${[g.title, g.why].filter(Boolean).join('。').replace(/<\/?資料/g, '＜資料')}</資料>
${goals ? `分成這幾段，每段一項、照順序：${rows.map((x) => x.when).join('、')}` : `拆成 3～6 件照順序做的待辦，期限 ${rows.at(-1).due} 前做完`}
輸出 JSON：{"items":[{"title":"…"${goals ? '' : ',"minutes":預估幾分鐘'}}]}` });
    const got = (r.items || []).map((x) => ({ title: String(x?.title || '').trim().slice(0, 40), minutes: Math.max(5, Math.min(480, Math.round(Number(x?.minutes) || 0))) || null })).filter((x) => x.title);
    if (got.length < 2) return { rows, by: 'rule' };
    if (goals) return { rows: rows.map((x, i) => ({ ...x, title: got[i]?.title || x.title })), by: 'ai' };
    const { from, to } = spanOf(g), first = from > today() ? from : today(), days = Math.max(0, diffDays(first, to));
    return { rows: got.slice(0, 6).map((x, i, l) => { const due = addDays(first, Math.round((days * (i + 1)) / l.length)); return { id: 't' + i, on: true, title: x.title, minutes: x.minutes || 30, due, when: fmtShort(due) + ' 前' }; }), by: 'ai' };
  } catch (e) { if (e?.name === 'AbortError') throw e; return { rows, by: 'rule' }; }
}
/** 寫進去：一步就能復原。chain：後一件要等前一件做完 */
export function applyRows(g, rows, { chain = true, source } = {}) {
  const on = rows.filter((r) => r.on !== false && r.title.trim());
  return store.tx(`拆開「${g.title}」`, () => {
    let prev = null; const made = new Map(), waits = (r) => (r.after ? r.after.map((k) => made.get(k)).filter(Boolean) : chain && prev ? [prev] : []);       // 有寫先後的照寫的，其他一件接一件
    return on.map((r) => {
      if (r.level) return createGoal({ title: r.title.trim(), level: r.level, period: r.period, due: rangeOf(r.level, r.period).to, parentId: g.id, ...(r.measure && { measure: r.measure, method: 'smart' }) }).id;
      const t = store.create('task', { title: r.title.trim(), due: r.due || null, estimate: r.minutes || null, goalId: g.id || null, ...(r.list && { checklist: r.list.map((title) => ({ title, completed: false })) }), ...(waits(r).length && { blockedBy: waits(r) }), order: nextOrder() }); prev = t.id; made.set(r.id, t.id); return t.id;
    });
  }, { source: source || 'user' });
}
export const childLevelName = (g) => ({ year: '四季', quarter: '三個月', month: '每一週' }[g.level] || '');

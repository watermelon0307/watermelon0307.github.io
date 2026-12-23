// 讀書計畫與作業步驟：把「每天能讀多久」換成考試前一天為止的時段。只算、不寫資料，畫面先給看過才排進去。
import { backward } from '../../cal/index.mjs';
import { addDays, diffDays, weekday } from '../../core/time.mjs';

export const PARTS = [
  { v: 'any', label: '都可以', from: '08:00', to: '22:00' }, { v: 'am', label: '早上', from: '07:00', to: '12:00' },
  { v: 'pm', label: '下午', from: '13:00', to: '18:00' }, { v: 'eve', label: '晚上', from: '18:00', to: '22:30' }
];
const cut = (n, parts) => { const base = Math.floor(n / parts), more = n % parts; return Array.from({ length: parts }, (_, i) => base + (i < more ? 1 : 0)); };

/** 一段一件事：先把範圍讀過一遍，再做題目，最後總複習。範圍比段數多就幾個併成一段 */
export function stagesOf(title, scope, blocks) {
  const list = scope.map((s) => String(s?.title || s || '').trim()).filter(Boolean);
  if (blocks <= 0) return [];
  if (blocks === 1) return [{ stage: 'review', title: `總複習：${title}` }];
  const review = blocks < 6 ? 1 : Math.max(1, Math.round(blocks * 0.15)), drill = blocks < 4 ? 0 : Math.max(1, Math.round(blocks * 0.2)), read = blocks - review - drill, out = [];
  if (!list.length) for (let i = 0; i < read; i++) out.push({ stage: 'read', title: `讀 ${title}${read > 1 ? `（${i + 1}/${read}）` : ''}` });
  else if (list.length >= read) { let k = 0; for (const n of cut(list.length, read)) { out.push({ stage: 'read', scope: list.slice(k, k + n), title: `讀 ${list.slice(k, k + n).join('、')}` }); k += n; } }
  else cut(read, list.length).forEach((n, i) => { for (let j = 0; j < n; j++) out.push({ stage: 'read', scope: [list[i]], title: `讀 ${list[i]}${n > 1 ? `（${j + 1}/${n}）` : ''}` }); });
  for (let i = 0; i < drill; i++) out.push({ stage: 'drill', title: `做題目：${title}${drill > 1 ? `（${i + 1}/${drill}）` : ''}` });
  for (let i = 0; i < review; i++) out.push({ stage: 'review', title: `總複習：${title}${review > 1 ? `（${i + 1}/${review}）` : ''}` });
  return out;
}

/**
 * planStudy({ title, date 考試日, scope 範圍, perDay 每天幾分鐘, days 哪幾天讀, part 時段 }, 已有的日程, { from, now, tz, protect, buffer })
 * → { blocks: [{ title, stage, scope, startAt, endAt, minutes }], missed 排不進去幾段, minutes 總共 }
 * 塞不下時會重新分配：寧可每段少讀一點範圍，也不要漏掉最前面的章節。
 */
export function planStudy({ title, date, scope = [], perDay = 45, days = [1, 2, 3, 4, 5, 6, 7], part = 'any' }, list = [], { from, now, tz, protect = [], buffer = 0 } = {}) {
  const last = addDays(date, -1), dates = []; for (let d = from; d <= last && dates.length < 400; d = addDays(d, 1)) if (days.includes(weekday(d))) dates.push(d);
  if (diffDays(from, date) <= 0) throw new Error('考試就在今天或已經過了，沒有日子可以排'); if (!dates.length) throw new Error('考試前沒有你勾的那幾天，多勾幾天試試');
  const size = perDay > 60 ? Math.round(perDay / 2) : perDay, each = perDay > 60 ? 2 : 1, span = PARTS.find((p) => p.v === part) || PARTS[0];
  const place = (n) => { const stages = stagesOf(title, scope, n); const got = stages.length ? backward({ title, deadline: last, stages: stages.map((s) => ({ title: s.title, hours: size / 60 })) }, list, { now, tz, protect, buffer, workHours: { start: span.from, end: span.to, weekdays: days }, maxPerDay: perDay, maxBlock: size, compress: false }) : []; return { stages, got }; };
  const want = dates.length * each; let run = place(want), ok = run.got.filter((b) => b.startAt).length, tries = 0;
  while (ok < run.stages.length && ok > 0 && tries++ < 4) { run = place(ok); ok = run.got.filter((b) => b.startAt).length; }
  const blocks = run.got.filter((b) => b.startAt).map((b) => ({ title: run.stages[b.stage].title, stage: run.stages[b.stage].stage, scope: run.stages[b.stage].scope || [], startAt: b.startAt, endAt: b.endAt, minutes: Math.round((new Date(b.endAt) - new Date(b.startAt)) / 60000) })).sort((a, b) => (a.startAt < b.startAt ? -1 : 1));
  if (!blocks.length) throw new Error('那幾天的這個時段都排滿了。換一個時段，或少勾一點試試');
  return { blocks, missed: want - blocks.length, minutes: blocks.reduce((n, b) => n + b.minutes, 0) };
}

// ---------- 作業拆成小步驟 ----------
const STEPS = [
  [/報告|小論|論文|專題|專案/, ['把題目寫成一句話', '找三份資料', '列大綱', '寫完初稿', '改一遍', '檢查格式再交']],
  [/簡報|發表|ppt|投影片/i, ['想好只講一件事', '寫每一頁的標題', '做完投影片', '對著時間練一次', '改卡住的地方']],
  [/作文|寫作|心得|日記|essay/i, ['列出要寫的三件事', '寫初稿', '大聲讀一遍再改', '檢查錯字']],
  [/閱讀|讀|課本|章/, ['先看標題和圖', '讀完並畫重點', '用自己的話寫三句', '把不懂的列出來問']],
  [/單字|背|聽寫/, ['分成三小份', '背第一份並默寫', '背完剩下兩份', '全部默寫一次']],
  [/習題|練習|作業|題|程式/, ['先看完所有題目', '做會的', '做卡住的', '對答案並訂正']]
];
export const suggestSteps = (title) => (STEPS.find(([re]) => re.test(title || '')) || [null, ['弄清楚要交什麼', '做一半', '做完', '檢查一遍再交']])[1];
/** 步驟平均分到今天和期限之間；只剩一天就都放今天 */
export function spreadSteps(steps, from, due) { const room = due ? Math.max(0, diffDays(from, due)) : 0; return steps.map((title, i) => ({ title, start: due ? addDays(from, steps.length < 2 ? 0 : Math.floor((i * room) / steps.length)) : null })); }

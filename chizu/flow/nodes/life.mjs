// 日常紀錄：記憶卡、習慣、專注、收支、生日、訂閱、空間用量。只讀，全部在這台裝置上算。
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { sessionsOn } from '../../core/agenda.mjs';
import { catName } from '../../core/kinds.mjs';
import { today, addDays, addMonths, daysOf, diffDays, startOfWeek, weekday, fmtRelDay, fmtDuration, nowISO, endOfMonth } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { kindOfFile, FILE_KIND } from './shape.mjs';
import { PAST, daySpan, dayTitle, bullets, clampNum, clip, show, money, sizeText, joinParts, num } from './util.mjs';

const pastName = (p) => PAST.find((r) => r.v === p.range)?.label || '今天';
const RANGE = (def) => ({ id: 'range', label: '哪段時間', type: 'select', default: def, options: PAST });
const LIMIT = (def) => ({ id: 'limit', label: '最多幾筆', type: 'number', default: def, min: 1, max: 500, advanced: true });

// ---------- 記憶卡 ----------
defineNode({
  type: 'cards.due', name: '該複習的記憶卡', desc: '今天該複習的有幾張、是哪些', icon: 'layers', group: 'data', keywords: '單字 背 複習 閃卡 anki',
  fields: [{ id: 'deckId', label: '卡組', type: 'object', kinds: ['deck'], hint: '不選就是全部卡組。' }, LIMIT(50)],
  outputs: [{ id: 'cards', name: '卡片清單', type: 'list', sample: [{ id: 'card_sample', title: '木漏れ日', front: '木漏れ日', back: '從樹葉間灑下的陽光', deck: '日文單字', due: '2026-12-24' }] }, { id: 'count', name: '該複習幾張', type: 'number', sample: 12 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '今天有 12 張要複習\n- 日文單字：12 張' }],
  perm: 'cards.read', summary: (p) => (p.deckId ? clip(store.peek(p.deckId)?.title || '已刪掉的卡組', 20) : '全部卡組'),
  run: async ({ params: p }) => {
    const { dueCards } = await import('../../text/srs.mjs'), all = store.all('card', { archived: false }).filter((c) => !p.deckId || c.deckId === p.deckId);
    // 排程狀態放在 srs；從來沒複習過的新卡也算今天可以看的
    const list = dueCards(all.map((c) => ({ ...c.srs, due: c.due || c.srs?.due || nowISO(), id: c.id })), nowISO(), Infinity).map((x) => store.peek(x.id)), by = new Map(); for (const c of list) { const d = c.deckId && store.peek(c.deckId) ? titleOf(store.peek(c.deckId)) : '沒有卡組'; by.set(d, (by.get(d) || 0) + 1); }
    return { cards: list.slice(0, clampNum(p.limit, 50, 1, 500)).map((c) => ({ id: c.id, title: c.front || titleOf(c), front: c.front, back: c.back, hint: c.hint || '', deck: store.peek(c.deckId)?.title || '', due: c.due || null, url: routeOf(c) })), count: list.length, text: list.length ? `今天有 ${list.length} 張要複習\n${bullets([...by].map(([d, n]) => `${d}：${n} 張`))}` : '今天沒有要複習的卡片。' };
  }
});

// ---------- 習慣 ----------
const goalOf = (h) => Number(h.target) || 1;
const doneOn = (h, d) => (h.logs?.[d] || 0) >= goalOf(h);
function wanted(h, d) {
  const s = h.schedule || {}; if (s.type === 'weekdays') return (s.days || []).includes(weekday(d));
  // 每週幾次：這週還沒做夠，或今天已經做了，才算今天的
  if (s.type === 'weekly') { const week = daysOf(startOfWeek(d), d).filter((x) => doneOn(h, x)).length; return doneOn(h, d) || week < (Number(s.times) || 1); }
  return true;
}
defineNode({
  type: 'habits.today', name: '今天的習慣', desc: '還沒做的和做完的', icon: 'sprout', group: 'data', keywords: '打卡 習慣 養成',
  outputs: [{ id: 'left', name: '還沒做的', type: 'list', sample: [{ id: 'habit_sample', title: '喝水', done: 3, target: 8, unit: '杯' }] }, { id: 'done', name: '做完的', type: 'list', sample: [{ id: 'habit_sample2', title: '日文單字', done: 1, target: 1, unit: '次' }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '還有 1 個習慣沒做\n- 喝水（3／8 杯）\n\n做完了：日文單字' }, { id: 'count', name: '還剩幾個', type: 'number', sample: 1 }],
  perm: 'habits.read', summary: () => '今天要做的習慣',
  run: async () => {
    const t = today(), row = (h) => ({ id: h.id, title: titleOf(h), done: h.logs?.[t] || 0, target: goalOf(h), unit: h.unit || '次', url: routeOf(h) }), all = store.all('habit', { archived: false }).filter((h) => !h.paused && wanted(h, t)).sort((a, b) => (a.order || 0) - (b.order || 0)), left = all.filter((h) => !doneOn(h, t)).map(row), done = all.filter((h) => doneOn(h, t)).map(row);
    const text = !all.length ? '今天沒有排習慣。' : joinParts([left.length ? `還有 ${left.length} 個習慣沒做\n${bullets(left.map((h) => `${h.title}${h.target > 1 ? `（${h.done}／${h.target} ${h.unit}）` : ''}`))}` : '今天的習慣都做完了。', left.length && done.length && `做完了：${done.map((h) => h.title).join('、')}`]);
    return { left, done, text, count: left.length };
  }
});

// ---------- 專注 ----------
defineNode({
  type: 'focus.stats', name: '專注時間', desc: '某段時間專注了多久、花在哪裡', icon: 'timer', group: 'data', keywords: '番茄鐘 工時 統計 專心',
  fields: [RANGE('today')],
  outputs: [{ id: 'minutes', name: '專注幾分鐘', type: 'number', sample: 95 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '今天專注了 1 小時 35 分，共 3 次\n- 工作：1 小時 10 分\n- 學習：25 分' }, { id: 'groups', name: '各分類時間', type: 'list', sample: [{ name: '工作', value: 70 }, { name: '學習', value: 25 }] }, { id: 'count', name: '幾次', type: 'number', sample: 3 }],
  perm: 'focus.read', summary: (p) => pastName(p),
  run: async ({ params: p }) => {
    const [from, to] = daySpan(p.range), list = daysOf(from, to).flatMap((d) => sessionsOn(d)).filter((s) => (s.type || 'focus') === 'focus'), minutes = Math.round(list.reduce((n, s) => n + (Number(s.minutes) || 0), 0)), by = new Map(), head = pastName(p); for (const s of list) { const k = s.category ? catName(s.category) : '沒有分類'; by.set(k, (by.get(k) || 0) + (Number(s.minutes) || 0)); }
    const groups = [...by].map(([name, v]) => ({ name, value: Math.round(v) })).sort((a, b) => b.value - a.value); return { minutes, count: list.length, groups, text: list.length ? `${head}專注了 ${fmtDuration(minutes)}，共 ${list.length} 次\n${bullets(groups.map((g) => `${g.name}：${fmtDuration(g.value)}`))}` : `${head}還沒有專注紀錄。` };
  }
});

// ---------- 收支 ----------
defineNode({
  type: 'ledger.summary', name: '收支統計', desc: '花了多少、花在哪些分類', icon: 'wallet', group: 'data', keywords: '記帳 花費 支出 收入 預算',
  fields: [RANGE('month')],
  outputs: [{ id: 'total', name: '支出合計', type: 'number', sample: 8640 }, { id: 'groups', name: '各分類支出', type: 'list', sample: [{ name: '餐飲', value: 4200, count: 18 }, { name: '交通', value: 1280, count: 9 }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '這個月支出 NT$8,640，收入 NT$0\n- 餐飲：NT$4,200\n- 交通：NT$1,280' }, { id: 'income', name: '收入合計', type: 'number', sample: 0 }],
  perm: 'ledger.read', summary: (p) => PAST.find((r) => r.v === (p.range || 'month'))?.label || '這個月',
  run: async ({ params: p }) => {
    const range = p.range || 'month', [from, to] = daySpan(range), head = PAST.find((r) => r.v === range)?.label || '這段時間', list = store.all('expense', { archived: false }).filter((e) => e.date && String(e.date).slice(0, 10) >= from && String(e.date).slice(0, 10) <= to && num(e.amount) !== null);
    // 不同幣別不能直接相加：主要的幣別算進合計，其他的另外列
    const byCur = new Map(); for (const e of list) { const c = e.currency || 'TWD'; byCur.set(c, (byCur.get(c) || 0) + 1); } const main = [...byCur].sort((a, b) => b[1] - a[1])[0]?.[0] || 'TWD', sum = (l) => Math.round(l.reduce((s, e) => s + Number(e.amount), 0) * 100) / 100, out = list.filter((e) => e.type !== 'in'), inn = list.filter((e) => e.type === 'in');
    const mine = (l) => l.filter((e) => (e.currency || 'TWD') === main), by = new Map(); for (const e of mine(out)) { const k = e.category || '沒有分類'; (by.get(k) || by.set(k, []).get(k)).push(e); } const groups = [...by].map(([name, l]) => ({ name, value: sum(l), count: l.length })).sort((a, b) => b.value - a.value), total = sum(mine(out)), income = sum(mine(inn));
    const other = [...byCur.keys()].filter((c) => c !== main).map((c) => `${c}：支出 ${money(sum(out.filter((e) => e.currency === c)), c)}`); return { total, groups, income, text: list.length ? joinParts([`${head}支出 ${money(total, main)}，收入 ${money(income, main)}\n${bullets(groups.map((g) => `${g.name}：${money(g.value, main)}`))}`.trim(), other.length && `其他幣別（沒有算進合計）\n${bullets(other)}`]) : `${head}還沒有記帳。` };
  }
});

// ---------- 生日 ----------
// 生日可能只有月日，也可能是農曆；回傳接下來的那一次
async function nextBirthday(p, from) {
  const m = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})$/.exec(String(p.birthday || '').replace(/^--/, '')); if (!m) return null; const [, y, mo, d] = m.map((x) => (x ? +x : null)), year = +from.slice(0, 4);
  if (p.birthdayLunar) { const { fromLunar } = await import('../../cal/lunar.mjs'); for (let n = year - 1; n <= year + 1; n++) { let day = null; try { day = fromLunar({ year: n, month: mo, day: d }); } catch { try { day = fromLunar({ year: n, month: mo, day: d - 1 }); } catch { day = null; } } if (day && day >= from) return { date: day, age: y && y > 1900 ? n - y : null }; } return null; }
  for (const n of [year, year + 1]) { const last = +endOfMonth(`${n}-${String(mo).padStart(2, '0')}-01`).slice(8), day = `${n}-${String(mo).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; if (day >= from) return { date: day, age: y && y > 1900 ? n - y : null }; } return null;
}
defineNode({
  type: 'people.birthdays', name: '快到的生日', desc: '接下來幾天誰過生日，農曆也算', icon: 'cake', group: 'data', keywords: '聯絡人 生日 壽星 農曆',
  fields: [{ id: 'days', label: '接下來幾天', type: 'number', default: 14, min: 0, max: 366, hint: '填 0 就是今天。' }],
  outputs: [{ id: 'people', name: '壽星清單', type: 'list', sample: [{ id: 'person_sample', title: '小安', date: '2026-12-28', days: 4, age: 27, when: '4 天後' }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '接下來 14 天有 1 個人生日\n- 小安：12月28日・星期一（4 天後，27 歲）' }, { id: 'count', name: '幾個人', type: 'number', sample: 1 }],
  perm: 'people.read', summary: (p) => (num(p.days) === 0 ? '今天' : `接下來 ${show(p.days ?? 14)} 天`),
  run: async ({ params: p }) => {
    const n = clampNum(p.days, 14, 0, 366), t = today(), end = addDays(t, n), out = []; for (const x of store.all('person', { archived: false })) { const b = x.birthday && await nextBirthday(x, t); if (b && b.date <= end) out.push({ id: x.id, title: titleOf(x), date: b.date, days: diffDays(t, b.date), age: b.age, when: fmtRelDay(b.date), url: routeOf(x) }); }
    out.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title, 'zh-Hant-TW')); return { people: out, count: out.length, text: out.length ? `${n ? `接下來 ${n} 天有` : '今天有'} ${out.length} 個人生日\n${bullets(out.map((x) => `${x.title}：${dayTitle(x.date)}${x.days || x.age ? `（${[x.days > 1 ? x.when : '', x.age && `${x.age} 歲`].filter(Boolean).join('，')}）`.replace('（）', '') : ''}`))}` : `${n ? `接下來 ${n} 天` : '今天'}沒有人生日。` };
  }
});

// ---------- 訂閱 ----------
// 訂閱是 system:'subs' 的收藏；欄位用名稱認，使用者自己改過欄位也找得到
const CYCLE = { 每週: ['day', 7], 週: ['day', 7], week: ['day', 7], weekly: ['day', 7], 每月: ['month', 1], 月: ['month', 1], month: ['month', 1], monthly: ['month', 1], 每季: ['month', 3], 季: ['month', 3], quarter: ['month', 3], quarterly: ['month', 3], 每半年: ['month', 6], 半年: ['month', 6], 每年: ['month', 12], 年: ['month', 12], year: ['month', 12], yearly: ['month', 12] };
function subsRows() {
  const homes = store.all('collection').filter((c) => c.system === 'subs'), out = [];
  for (const c of homes) {
    const find = (re, types) => (c.fields || []).find((f) => re.test(`${f.id} ${f.name}`) && (!types || types.includes(f.type))), fDate = find(/扣款|續|到期|下次|next|renew|due/i, ['date', 'datetime']) || (c.fields || []).find((f) => f.type === 'date'), fAmount = find(/金額|費用|價|price|amount|cost/i), fCycle = find(/週期|頻率|多久|cycle|every|period/i), fCur = find(/幣|currency/i), fOn = find(/狀態|啟用|status|active/i);
    for (const r of store.all('record', { archived: false }).filter((x) => x.collectionId === c.id)) { const v = (f) => { const x = f && r.props?.[f.id]; return f?.options ? f.options.find((o) => o.id === x)?.name ?? x : x; }; const state = v(fOn); if (state === false || /停|取消|cancel|pause/i.test(String(state ?? ''))) continue; out.push({ id: r.id, title: titleOf(r), date: String(v(fDate) || '').slice(0, 10), amount: num(v(fAmount)), currency: v(fCur) || 'TWD', cycle: String(v(fCycle) || '每月'), url: routeOf(r) }); }
  }
  return out;
}
function nextCharge(date, cycle, from) { if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null; const [unit, n] = CYCLE[cycle.trim()] || CYCLE[cycle.trim().toLowerCase()] || ['month', 1]; let d = date; for (let i = 1; d < from && i < 2000; i++) d = unit === 'day' ? addDays(date, n * i) : addMonths(date, n * i); return d >= from ? d : null; }
defineNode({
  type: 'subs.renewals', name: '快扣款的訂閱', desc: '接下來幾天會自動扣款的', icon: 'credit-card', group: 'data', keywords: '訂閱 會員 續訂 扣款 帳單',
  fields: [{ id: 'days', label: '接下來幾天', type: 'number', default: 7, min: 0, max: 366 }],
  outputs: [{ id: 'items', name: '訂閱清單', type: 'list', sample: [{ id: 'record_sample', title: '音樂串流', date: '2026-12-26', days: 2, amount: 149, currency: 'TWD', when: '後天' }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '接下來 7 天有 1 筆扣款，共 NT$149\n- 音樂串流：NT$149（後天）' }, { id: 'count', name: '幾筆', type: 'number', sample: 1 }],
  perm: 'subs.read', summary: (p) => `接下來 ${show(p.days ?? 7)} 天`,
  run: async ({ params: p }) => {
    const n = clampNum(p.days, 7, 0, 366), t = today(), end = addDays(t, n), items = subsRows().map((s) => ({ ...s, date: nextCharge(s.date, s.cycle, t) })).filter((s) => s.date && s.date <= end).map((s) => ({ ...s, days: diffDays(t, s.date), when: fmtRelDay(s.date) })).sort((a, b) => a.days - b.days);
    const sums = new Map(); for (const s of items) if (s.amount) sums.set(s.currency, (sums.get(s.currency) || 0) + s.amount); const total = [...sums].map(([c, v]) => money(v, c)).join('、'); return { items, count: items.length, text: items.length ? `接下來 ${n} 天有 ${items.length} 筆扣款${total ? `，共 ${total}` : ''}\n${bullets(items.map((s) => `${s.title}${s.amount ? `：${money(s.amount, s.currency)}` : ''}（${s.when}）`))}` : `接下來 ${n} 天沒有訂閱要扣款。` };
  }
});

// ---------- 空間 ----------
defineNode({
  type: 'storage.report', name: '空間用量', desc: '存了多少檔案、哪一種最占空間', icon: 'hard-drive', group: 'data', keywords: '容量 空間 檔案 大小 清理',
  outputs: [{ id: 'files', name: '幾個檔案', type: 'number', sample: 128 }, { id: 'bytes', name: '檔案大小（位元組）', type: 'number', sample: 268435456 }, { id: 'groups', name: '各種類大小', type: 'list', sample: [{ name: '圖片', value: 201326592, count: 96 }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '有 128 個檔案，共 256 MB\n- 圖片：192 MB（96 個）' }, { id: 'percent', name: '用掉幾成（%）', type: 'number', sample: 12 }, { id: 'unused', name: '沒有在用的檔案', type: 'list', sample: [] }, { id: 'missing', name: '內容裡有、但檔案不見的', type: 'list', sample: [] }],
  perm: 'storage.read', summary: () => '檔案、大小與剩下的空間',
  run: async ({ progress }) => {
    const [{ blobs, blobIdsIn }, { db }] = await Promise.all([import('../../core/blobs.mjs'), import('../../core/db.mjs')]), ids = await blobs.keys(), by = new Map(), rows = [], used = new Set(), here = new Set(ids), missing = []; for (const o of store.everything()) for (const id of blobIdsIn(o)) { used.add(id); if (!here.has(id)) missing.push({ id, in: o.id, title: titleOf(o), url: routeOf(o) }); }
    for (const [i, id] of ids.entries()) { const b = await blobs.get(id); if (!b) continue; const size = b.size ?? b.blob?.size ?? 0, k = kindOfFile(b.mime, b.name); rows.push({ id, name: b.name || '未命名', size, kind: k, used: used.has(id) }); const g = by.get(k) || by.set(k, { name: FILE_KIND[k], value: 0, count: 0 }).get(k); g.value += size; g.count++; if (i % 50 === 0) progress?.(i / ids.length); }
    const bytes = rows.reduce((s, r) => s + r.size, 0), groups = [...by.values()].sort((a, b) => b.value - a.value), unused = rows.filter((r) => !r.used).map(({ used: _, ...r }) => r), est = await db.estimate(), percent = est.quota ? Math.round((est.used / est.quota) * 1000) / 10 : null;
    const text = joinParts([rows.length ? `有 ${rows.length} 個檔案，共 ${sizeText(bytes)}\n${bullets(groups.map((g) => `${g.name}：${sizeText(g.value)}（${g.count} 個）`))}` : '還沒有存任何檔案。', est.quota && `芝芝總共用了 ${sizeText(est.used)}，瀏覽器給的空間約 ${sizeText(est.quota)}（用掉 ${percent}%）。`, unused.length && `有 ${unused.length} 個檔案沒有被任何內容用到，共 ${sizeText(unused.reduce((s, r) => s + r.size, 0))}。`, missing.length && `有 ${missing.length} 個附件找不到檔案，可能存在另一台裝置上：\n${bullets(missing.slice(0, 10).map((m) => m.title))}`]);
    return { files: rows.length, bytes, groups, text, percent, unused, missing };
  }
});

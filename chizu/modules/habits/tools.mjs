// 習慣的工具。開機只載入定義，規則用到才載。
import { store } from '../../core/store.mjs';
import { enabled, requireRead, visible } from '../../core/plan-access.mjs';
import { areaOfKind, ok, readState } from '../../core/privacy.mjs';
import { LINKS } from './link-options.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, tools } from '../../core/registry.mjs';
import { tr } from '../../core/lang.mjs';
import { pendingSourceDays } from './source-days.mjs';
import { isDate } from '../../cal/day.mjs';
import { today, addDays, daysOf, fmtRelDay } from '../../core/time.mjs';

const M = () => import('./data.mjs'), S = (title, more) => ({ type: 'string', title, ...more }), I = (title, more) => ({ type: 'integer', title, ...more });
const list = () => store.all('habit', { archived: false }), pick = { id: S('習慣編號'), query: S('名稱（沒有編號時用名稱找）') };
const SCHED = { type: 'object', title: '多久做一次', description: 'daily 每天；weekdays 固定星期幾（days 1–7，1 是週一）；weekly 一週幾次（times）；every 每隔幾天（n）', properties: { type: S('類型', { enum: ['daily', 'weekdays', 'weekly', 'every'] }), days: { type: 'array', items: { type: 'integer' } }, times: { type: 'integer' }, n: { type: 'integer' } } };
// 自動打卡的數字來自其他功能。授權「習慣」不會一併取得健康、手帳或照護資料。
// logs 只保存合計值，無法從舊合計中可靠扣除私密紀錄，所以來源不完整時不傳給模型。
function permitted(ctx) {
  if (ctx?.source !== 'ai') return () => true;
  requireRead('habit',ctx);
  const cache = new Map();
  function allowed(kind) {
    if (!cache.has(kind)) {
      const area = areaOfKind(kind);
      const consent = area.id === 'plan' || ok(readState(area),area,ctx.grants);
      cache.set(kind, consent && enabled(kind,true) && store.all(kind).every(item => visible(item,true)));
    }
    return cache.get(kind);
  }
  return h => {
    if (!visible(h,true)) return false;
    if (!h.link) return true;
    const link = Object.hasOwn(LINKS,h.link) && LINKS[h.link];
    if (!link || settings.get('modules.off',[]).includes(link.mod)) return false;
    return h.link === 'pet' ? ['pet','petlog','petplan'].every(allowed) : allowed(link.from);
  };
}
export function findOne(a,ctx) {
  const h = resolveHabit(a);
  if (!permitted(ctx)(h)) throw Error('找不到可用的習慣，請確認讀取權限。');
  return h;
}
function resolveHabit(a) {
  if (a.id) { const h = store.peek(a.id); if (h?.kind === 'habit' && !h.deletedAt) return h; throw new Error('找不到這個習慣'); }
  const q = String(a.query || '').trim().toLowerCase(), l = list(); if (!q) throw new Error('要說是哪一個習慣'); const h = l.find((x) => titleOf(x).toLowerCase() === q) || l.find((x) => titleOf(x).toLowerCase().includes(q) || q.includes(titleOf(x).toLowerCase())); if (!h) throw new Error(`找不到叫「${a.query}」的習慣`); return h;
}
const said = (t) => list().filter((h) => titleOf(h).length > 1 && t.includes(titleOf(h))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0];
const dayOf = (t) => (/前天/.test(t) ? addDays(today(), -2) : /昨天|昨晚/.test(t) ? addDays(today(), -1) : today());
const brief = (h, m, s = m.streakOf(h)) => { const T = today(), r = m.rateOf(h); return { id: h.id, 名稱: titleOf(h), 頻率: m.whenOf(h), 份量: m.amountOf(h) || undefined, 今天: `${m.valOn(h, T)}/${m.goalOf(h)}`, 連續: `${s.n} ${s.unit}`, 最近30天: r.pct + '%', 一共: `${m.daysDone(h)} 天`, 暫停: h.paused || undefined }; };
const fields = (a, m) => { const x = {}; for (const k of ['title', 'unit', 'cue', 'color', 'icon', 'tiny']) if (a[k] !== undefined) x[k] = a[k]; if (a.target !== undefined) x.target = Math.max(1, Math.round(a.target)); if (a.reminders) x.reminders = a.reminders.filter((t) => /^\d\d:\d\d$/.test(t)).sort(); if (a.paused !== undefined) x.paused = !!a.paused; if (a.how && ['once', 'count', 'timer', 'value'].includes(a.how)) x.how = a.how; if (a.quit !== undefined) x.quit = !!a.quit; if (a.plan_days) x.plan = { days: Math.min(365, Math.max(2, Math.round(a.plan_days))), start: today() }; const s = a.schedule; if (s?.type) x.schedule = s.type === 'weekdays' ? { type: s.type, days: [...new Set((s.days || []).filter((d) => d >= 1 && d <= 7))].sort() } : s.type === 'weekly' ? { type: s.type, times: Math.min(7, Math.max(1, s.times || 3)) } : s.type === 'every' ? { type: s.type, n: Math.min(90, Math.max(2, s.n || 3)) } : { type: 'daily' }; if (x.schedule?.type === 'weekdays' && !x.schedule.days.length) throw new Error('要選星期幾'); return x; };

export const habitTools = [
  { name: 'create_habit', title: '養一個習慣', icon: 'island', core: true, perm: 'create', keywords: '習慣 養成 打卡 每天', desc: '新增想養成的習慣。target 和 unit 是一天要多少（例如 8 杯），只要做一次就留 1。有固定時間、只發生幾次的事改用 create_task 或 create_event。', params: { type: 'object', required: ['title'], properties: { title: S('名稱'), schedule: SCHED, target: I('一天要多少', { default: 1 }), unit: S('單位'), reminders: { type: 'array', title: '提醒時間 HH:MM', items: { type: 'string' } }, cue: S('接在什麼後面做'), how: S('怎麼記', { enum: ['once', 'count', 'timer', 'value'], description: 'once 做了就好、count 次數、timer 計時（分鐘）、value 自己填數字' }), tiny: S('最小的一步（沒力氣時做這個也算）'), quit: { type: 'boolean', title: '想少做的事', description: '戒除：守住了才打勾' }, plan_days: I('階段計畫幾天（7、21、30）') } },
    brief: (a) => [a.target > 1 && `一天 ${a.target} ${a.unit || '次'}`, a.reminders?.length && a.reminders.join('、') + ' 提醒'].filter(Boolean).join('・') || '習慣',
    async match(t) { const s = t.trim().replace(/[。.]$/, ''), a = /^(?:請)?(?:幫我)?(?:新增|加|建立|養|養成|開始)(?:一個|個)?(?:新的?)?習慣[:：,，\s]*(.+)$/.exec(s) || /^(?:我)?(?:想要?|要)?(?:開始)?養成(?:一個)?(.+?)(?:的)?習慣$/.exec(s); if (!a) return null; const r = (await M()).readHabit(a[1]); return r.title ? { args: r, score: 0.95 } : null; },
    async run(a,ctx) { const m = await M(); requireRead('habit',ctx); if (!String(a.title || '').trim()) throw new Error('要說是什麼習慣'); const h = m.createHabit({ ...fields(a, m), title: a.title.trim() }); return { message: `開始養「${titleOf(h)}」，${m.whenOf(h)}${m.amountOf(h) ? `，一天 ${m.amountOf(h)}` : ''}`, ids: [h.id], open: '#/habits/' + h.id, data: brief(h, m) }; } },
  { name: 'log_habit', title: '記一次習慣', icon: 'check-circle', core: true, perm: 'update', keywords: '打卡 做了 喝了 完成習慣', desc: '記錄習慣做了多少。amount 是這次加多少，set 是直接改成多少（二選一，都沒填就算做到了）。', params: { type: 'object', properties: { ...pick, amount: { type: 'number', title: '加多少' }, set: { type: 'number', title: '改成多少' }, date: S('哪一天', { description: 'YYYY-MM-DD，預設今天' }) } },
    async match(t) {
      const s = t.trim().replace(/[。.！!]$/, ''); if (s.length > 40 || /[？?]|提醒|新增|習慣[:：]/.test(s)) return null; const m = await M(), h = said(s), d = dayOf(s), at = d !== today() ? { date: d } : {}, n = /(?:\+|加|喝了|看了|讀了|背了|做了|走了|跑了|寫了|練了|了)\s*(\d+|[一二兩三四五六七八九十]{1,3})\s*(\S)?/.exec(s);
      if (h) { if (n && m.goalOf(h) > 1 && (!n[2] || (h.unit || '').startsWith(n[2]))) return { args: { id: h.id, amount: m.readNum(n[1]), ...at }, score: 0.94 }; if (/打卡|記一次|做到了|做了|做完了?|完成了?|有做|\+1|過了|了$/.test(s.replace(titleOf(h), ''))) return { args: { id: h.id, ...at }, score: 0.93 }; return null; }
      if (n?.[2]) { const l = list().filter((x) => !x.paused && m.goalOf(x) > 1 && (x.unit || '').startsWith(n[2])); if (l.length === 1 && [...titleOf(l[0])].some((c) => s.includes(c))) { const w = await tools.get('log_health')?.match(s); return { args: { id: l[0].id, amount: m.readNum(n[1]), ...at }, score: 0.95, ...(w && { also: [{ tool: 'log_health', ...w }] }) }; } } return null;   // 養了「喝水」的人說喝了兩杯：習慣和健康都記
    },
    async run(a,ctx) { const m = await M(), h = findOne(a,ctx), d = a.date || today(); if (!/^\d{4}-\d\d-\d\d$/.test(d)) throw new Error('日期要寫成 YYYY-MM-DD'); if (d > today()) throw new Error('還沒到的日子不能先記'); const g = m.goalOf(h), v = a.set != null ? a.set : a.amount != null ? m.valOn(h, d) + a.amount : Math.max(g, m.valOn(h, d)); m.setOn(h.id, d, v); const n = store.peek(h.id), s = m.streakOf(n), ok = m.doneOn(n, d); return { message: `「${titleOf(h)}」${d === today() ? '今天' : fmtRelDay(d)}${g > 1 ? ` ${m.valOn(n, d)}/${g} ${h.unit}${ok ? '，做到了' : ''}` : ok ? '做到了' : '改成沒做'}${ok && s.n > 1 ? `，連續 ${s.n} ${s.unit}` : ''}`, ids: [h.id], open: '#/habits/' + h.id, data: brief(n, m) }; } },
  { name: 'list_habits', title: '看習慣', core: true, perm: 'read', keywords: '習慣 今天還沒做 連續幾天', desc: '列出習慣與當天的進度。可指定一天，或只看該做而未完成、已完成的習慣。',
    params: { type: 'object', properties: { date: S('日期 YYYY-MM-DD'), left: { type: 'boolean', title: '只看還沒做的' }, completed: { type: 'boolean', title: '只看已完成' } } },
    match(t) {
      // 明確的清單問句已由 rules 處理。描述習慣的泛問句不搶走會議或講座搜尋。
      const s = t.trim();
      if (!/習慣/.test(s) || /新增|養成|講座|會議|課程|行程|日程|活動/.test(s)) return null;
      if (/(還沒|沒做|剩|哪些|什麼|怎麼樣|如何|進度|幾天|狀況|列表|清單)/.test(s))
        return { args: /還沒|沒做|剩/.test(s) ? { left: true } : {}, score: 0.92 };
    },
    async run({ left, completed, date = today() }, ctx) {
      if (!isDate(date)) throw Error('日期要寫成 YYYY-MM-DD');
      if (left && completed) throw Error('請選擇還沒做或已完成');
      const [m] = await Promise.all([M(), pendingSourceDays()]);
      const label = fmtRelDay(date), now = today(), current = date === now;
      const accepts = permitted(ctx);
      const active = m.running().filter(h => (current || m.firstDay(h) <= date) && accepts(h));
      const done = h => m.doneOn(h, date), due = h => m.isDue(h, date);
      const list = active.filter(h => completed ? done(h) : left ? due(h) && !done(h) : current || due(h) || m.valOn(h, date) > 0);
      const ids = list.map(h => h.id), data = [];
      if (!list.length) {
        const message = completed ? `${label}沒有已完成的習慣`
          : left && active.some(done) ? `${label}的習慣都做到了`
          : !active.length && current ? '還沒有習慣' : `${label}沒有要做的習慣`;
        return { message: tr(message), ids, data };
      }
      const title = completed ? `${label}已完成的習慣`
        : left ? (date > now ? `${label}要做的習慣` : `${label}還沒完成的習慣`)
        : current ? '正在養的習慣' : `${label}的習慣`;
      const lines = list.map(h => {
        const n = m.valOn(h, date), goal = m.goalOf(h);
        const progress = goal > 1 ? `${n}/${goal}${h.unit ? ' ' + h.unit : ''}` : done(h) ? '做到了' : due(h) ? '未完成' : '休息';
        // 查單日完成情況只取當天的值。清單總覽才計算歷來連續紀錄和近 30 天達成率。
        const focused = left || completed;
        let extra = '';
        if (current && !focused) {
          const streak = m.streakOf(h), summary = brief(h, m, streak);
          data.push(summary);
          extra = (streak.n > 1 ? ' · ' + tr(`連續 ${summary.連續}`) : '') + ' · ' + tr('最近 30 天') + ' ' + summary.最近30天;
        } else {
          data.push({ id: h.id, 名稱: titleOf(h), 日期: date, 進度: progress });
        }
        const detail = focused && goal === 1 ? '' : ' ' + (goal > 1 ? progress : tr(progress));
        return `- **${titleOf(h)}**${detail}${extra}`;
      });
      return { message: tr(title) + '\n\n' + lines.join('\n'), ids, data };
    } },
  { name: 'update_habit', title: '改習慣', core: true, perm: 'update', keywords: '改頻率 暫停習慣 提醒', desc: '改習慣的名稱、頻率、份量、提醒，或先停一下（paused）。只填要改的。', params: { type: 'object', properties: { ...pick, title: S('新的名稱'), schedule: SCHED, target: I('一天要多少'), unit: S('單位'), reminders: { type: 'array', title: '提醒時間 HH:MM', items: { type: 'string' } }, cue: S('接在什麼後面做'), paused: { type: 'boolean', title: '先停一下' } } },
    async preview(a,ctx) { const m = await M(), h = findOne(a,ctx), x = fields(a, m), N = { title: '名稱', schedule: '頻率', target: '一天要多少', unit: '單位', reminders: '提醒', cue: '接在後面', paused: '先停一下', color: '顏色', icon: '圖示', tiny: '最小的一步', how: '怎麼記', quit: '想少做的事', plan: '階段計畫' }, say = (k, v) => (k === 'schedule' ? m.whenOf({ schedule: v || {} }) : k === 'plan' ? (v ? `${v.days} 天` : '沒有') : Array.isArray(v) ? v.join('、') || '沒有' : typeof v === 'boolean' ? (v ? '是' : '否') : v == null || v === '' ? '沒有' : String(v)); return { changes: Object.keys(x).map((k) => ({ title: titleOf(h), field: N[k], from: say(k, h[k]), to: say(k, x[k]) })) }; },
    match(t) { const s = t.trim(), h = /習慣|暫停|停一下|繼續/.test(s) && said(s); return !h ? null : /(暫停|先停|停一下)/.test(s) ? { args: { id: h.id, paused: true }, score: 0.92 } : /(繼續|恢復)/.test(s) ? { args: { id: h.id, paused: false }, score: 0.92 } : null; },
    async run(a,ctx) { const m = await M(), h = findOne(a,ctx), x = fields(a, m); if (!Object.keys(x).length) throw new Error('沒有說要改什麼'); store.update(h.id, x, { label: `改「${titleOf(h)}」` }); return { message: x.paused === true ? `「${titleOf(h)}」先停著，紀錄都留著` : x.paused === false ? `「${titleOf(h)}」繼續` : `已更新「${titleOf(store.peek(h.id))}」`, ids: [h.id], open: '#/habits/' + h.id }; } },
  { name: 'delete_habit', title: '刪除習慣', core: true, perm: 'delete', keywords: '移除習慣', desc: '把習慣移到垃圾桶。', params: { type: 'object', properties: pick }, preview: (a,ctx) => ({ items: [findOne(a,ctx).id] }), match(t) { const h = /^(刪掉|刪除|移除|不要).*習慣|習慣.*(刪掉|刪除|移除)$/.test(t.trim()) && said(t); return h ? { args: { id: h.id }, score: 0.92 } : null; }, run(a,ctx) { const h = findOne(a,ctx); store.remove([h.id], { label: `刪掉「${titleOf(h)}」` }); return { message: `「${titleOf(h)}」移到垃圾桶`, ids: [h.id] }; } },
  { name: 'plan_habits', title: '想一個習慣計畫', icon: 'sprout', perm: 'create', keywords: '計畫 目標 養成 管家 建議習慣 作息', desc: '把一個目標（例如想早點睡、開始運動）變成一到三個很小的習慣並種下。list 可以自己給；沒給就用內建的起步方案。', params: { type: 'object', required: ['goal'], properties: { goal: S('目標'), list: { type: 'array', title: '要種下的習慣', items: { type: 'object', properties: { title: S('名稱'), target: I('一天要多少'), unit: S('單位'), schedule: SCHED, cue: S('接在什麼後面做'), tiny: S('最小的一步'), reminders: { type: 'array', items: { type: 'string' } }, quit: { type: 'boolean' } } } } } },
    async preview(a) { const l = await planList(a), m = await M(); return { text: `要種下 ${l.length} 個習慣`, items: l.map((x) => ({ title: x.title, sub: [m.whenOf(x), m.amountOf(x), x.tiny && `沒力氣時：${x.tiny}`].filter(Boolean).join('・'), icon: 'sprout' })) }; },
    async match(t) { const a = /^(?:幫我|請)?(?:想|安排|規劃|訂|建立)(?:一個|個)?(.{1,20}?)的?(?:習慣計畫|養成計畫)$/.exec(t.trim().replace(/[。.！!]$/, '')); return a ? { args: { goal: a[1] }, score: 0.95 } : null; },
    async run(a,ctx) { const m = await M(), l = await planList(a); requireRead('habit',ctx); if (!l.length) throw new Error('想不出來要從哪裡開始，說說看想做什麼'); const hs = store.tx(`種下 ${l.length} 個習慣`, () => l.map((x) => m.createHabit(x))); return { message: `種下 ${hs.length} 個習慣\n\n${hs.map((h) => `- **${titleOf(h)}** ${m.whenOf(h)}${m.amountOf(h) ? `，一天 ${m.amountOf(h)}` : ''}`).join('\n')}`, ids: hs.map((h) => h.id), open: '#/habits' }; } },
  { name: 'habit_report', title: '習慣週報', icon: 'chart-column', perm: 'read', keywords: '週報 月報 完成率 回顧 足跡', desc: '看這週或這個月的完成率、最常做的習慣和比較吃力的習慣。', params: { type: 'object', properties: { range: S('範圍', { enum: ['week', 'month'], default: 'week' }) } },
    match: (t) => { const s = t.trim(); return /習慣/.test(s) && /(週報|月報|完成率|回顧|報告)/.test(s) ? { args: { range: /月/.test(s) ? 'month' : 'week' }, score: 0.94 } : null; },
    async run({ range },ctx) {
      const [R,m] = await Promise.all([import('./stats.mjs'),M(),pendingSourceDays()]);
      const habits = m.alive().filter(permitted(ctx));
      const r = R.report(...R.spanOf(range === 'month' ? 'month' : 'week'),habits), w = range === 'month' ? '這個月' : '這週', hard = R.heavy(habits); return { message: !r?.ok ? `${w}還沒有習慣紀錄` : `${w}完成率 ${r.pct ?? 0}%，做到 ${r.ok} 次\n\n${r.per.map((x) => `- **${titleOf(x.h)}** ${x.n} 天`).join('\n')}${hard.length ? `\n\n最近比較吃力：${hard.map((x) => `「${titleOf(x.h)}」`).join('、')}` : ''}`, open: '#/habits/trail', data: { range: w, pct: r?.pct, ok: r?.ok, habits: r?.per.map((x) => brief(x.h, m)), hard: hard.map((x) => titleOf(x.h)) } }; } },
  { name: 'rest_habits', title: '習慣休息模式', icon: 'moon', perm: 'update', keywords: '生病 旅行 考試 休息 暫停全部', desc: '全部習慣先放著，這段期間不提醒、不算中斷。on 為 false 是結束休息。', params: { type: 'object', properties: { on: { type: 'boolean', title: '開始或結束', default: true }, why: S('原因'), from: S('從哪天 YYYY-MM-DD'), to: S('到哪天 YYYY-MM-DD，不知道就不填') } },
    preview: (a) => ({ text: a.on === false ? '結束休息，習慣照常提醒' : `全部習慣先休息${a.to ? `到 ${a.to}` : ''}` }),
    match: (t) => { const s = t.trim(); if (!/習慣/.test(s)) return null; return /(結束休息|回來了|休息結束)/.test(s) ? { args: { on: false }, score: 0.93 } : /(都|全部|所有).*(休息|暫停|先停)|休息模式/.test(s) ? { args: { on: true, ...(/(生病|不舒服|感冒|發燒)/.test(s) ? { why: '身體不舒服' } : /(旅行|出國|出去玩)/.test(s) ? { why: '旅行中' } : /考試/.test(s) ? { why: '準備考試' } : {}) }, score: 0.93 } : null; },
    async run(a) { const m = await M(), ok = (d) => /^\d{4}-\d\d-\d\d$/.test(d || ''); if (a.on === false) { if (!m.awayOn()) return { message: '現在沒有在休息' }; const keep = m.aways(); m.comeBack(); return { message: '歡迎回來，習慣照常進行', undo: () => settings.set('habits.away', keep) }; } const keep = m.aways(), from = ok(a.from) ? a.from : today(), to = ok(a.to) && a.to >= from ? a.to : null; m.goAway({ from, to, why: String(a.why || '想休息一下').slice(0, 30) }); return { message: `開始休息${to ? `到 ${to}` : ''}，這段期間不算中斷`, open: '#/habits', undo: () => settings.set('habits.away', keep) }; } },
  { name: 'draw_task', title: '抽今日小任務', icon: 'dice-5', perm: 'update', keywords: '隨機 任務 抽一個 無聊', desc: '看今天抽到的生活小任務；again 換一個；done 記成做了。', params: { type: 'object', properties: { again: { type: 'boolean', title: '換一個' }, done: { type: 'boolean', title: '做了' } } },
    match: (t) => { const s = t.trim(); return /(小任務|隨機任務)/.test(s) ? { args: /換/.test(s) ? { again: true } : /(做了|完成|做完)/.test(s) ? { done: true } : {}, score: 0.93 } : null; },
    async run(a) { const W = await import('./world.mjs'), was = settings.get('habits.draw', null); if (a.again && !W.draw().done) W.redraw(); if (a.done) W.didDraw(true); const x = W.draw(); return { message: x.done ? `「${x.title}」做到了` : `今天的小任務：${x.title}`, open: '#/habits', ...(a.again && { undo: () => settings.set('habits.draw', was || undefined) }) }; } }
];
/** 給了清單就用清單，沒給就用內建的起步方案 */
async function planList(a) { const m = await M(); if (a.list?.length) return a.list.slice(0, 4).filter((x) => String(x.title || '').trim()).map((x) => ({ ...fields(x, m), title: x.title.trim(), ...(x.unit === '分鐘' && x.target > 1 && { how: 'timer' }) })); return (await import('./plans.mjs')).planFor(a.goal).list; }

/** 提醒：已經做到、休息、不用做的日子不響 */
export async function habitReminders({ from, to }) {
  const l = list().filter((h) => !h.paused && h.reminders?.length); if (!l.length) return []; const m = await M(), out = [], ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  for (const d of daysOf(ymd(from), ymd(to))) for (const h of l) if (m.wants(h, d) && !m.doneOn(h, d)) for (const t of h.reminders) out.push({ key: `habit:${h.id}:${d}:${t}`, at: Date.parse(`${d}T${t}:00`), title: titleOf(h), body: h.quit ? '今天也守住就好' : h.cue ? `${h.cue}之後` : m.goalOf(h) > 1 ? `${m.valOn(h, d)}/${m.goalOf(h)} ${h.unit}` : '今天的還沒做', icon: h.icon || 'plant', tone: 'matcha', open: '#/habits/' + h.id, actions: [m.howOf(h) === 'timer' ? { id: 'go', label: '開始計時', run: () => import('./ui.mjs').then((u) => u.startTimer(h)) } : m.howOf(h) === 'value' ? { id: 'done', label: '做到了', run: () => m.setOn(h.id, d, m.goalOf(h)) } : { id: 'done', label: m.goalOf(h) > 1 ? `加一${h.unit}` : '做了', run: () => m.addOn(h.id, d) }, { id: 'rest', label: '今天休息', run: () => m.setRest(h.id, d, true) }] });
  return out;
}

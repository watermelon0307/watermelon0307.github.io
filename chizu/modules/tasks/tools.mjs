// 待辦的工具。這裡只有定義（開機就載入），用到語言引擎的部分在 run、match 裡才載入。
import { loadDraft as D } from '../calendar/draft-loader.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { enabled, requireRead, requireTarget, visible } from '../../core/plan-access.mjs';
import { tr } from '../../core/lang.mjs';
import { isDate } from '../../cal/day.mjs';
import { today, addDays, dateOf, fmtDuration, fmtRelDay, fmtShort, nowISO } from '../../core/time.mjs';
import { completedIn, loggedTimes, reopenTask } from '../../core/activity-days.mjs';
import { tasksOn, setTaskDone, isTaskOpen, byUrgency, childrenOf, taskSlot, plannedDuring } from '../../core/agenda.mjs';
import { PRIORITIES, TASK_STATUS, catName } from '../../core/kinds.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), N = (title, more) => ({ type: 'integer', title, minimum: 0, ...more }), L = (title, items = { type: 'string' }) => ({ type: 'array', items, title });
export const RULE = { type: ['object', 'string'], title: '重複', description: '重複規則 { freq:"daily|weekly|monthly|yearly|lunar-yearly", interval, byWeekday:[1–7], byMonthDay:[1–31], until, count }，或直接寫「每週三」' };
const FIELDS = {
  due: S('期限', { description: 'YYYY-MM-DD' }), dueTime: S('期限的時刻', { description: 'HH:mm' }), start: S('打算哪天做', { description: 'YYYY-MM-DD，和期限不同天時才填' }), estimate: N('預估幾分鐘'),
  priority: S('重要度', { enum: PRIORITIES.map((p) => p.id) }), category: S('分類', { enum: ['study', 'work', 'life', 'create', 'fun', 'other'] }), note: S('備註'), project: S('專案（名稱或編號）'), repeat: RULE,
  reminders: L('提前幾分鐘提醒（可以多個，0＝準時）', { type: 'integer' }), checklist: L('小步驟'), assignee: S('負責人'), tags: L('標籤'), energy: S('需要的精力', { enum: ['low', 'mid', 'high'] }), firstStep: S('第一步（很小、馬上能做的）')
};
const brief = (t) => ({ id: t.id, 標題: titleOf(t), 狀態: TASK_STATUS.find((s) => s.id === t.status)?.name, 期限: t.due ? t.due + (t.dueTime ? ' ' + t.dueTime : '') : undefined, 打算做: t.start || undefined, 排定: t.plannedAt || undefined, 重要度: t.priority !== 'normal' ? PRIORITIES.find((p) => p.id === t.priority)?.name : undefined, 專案: t.projectId ? titleOf(store.peek(t.projectId)) : undefined, 預估: t.estimate || undefined, 小步驟: t.checklist?.length ? `${t.checklist.filter((c) => c.completed).length}/${t.checklist.length}` : undefined });
const line = (t, due) => `- ${titleOf(t)}${due(t) ? `（${due(t)}）` : ''}`;
// 找得到、而且真的有值的欄位才改
const SAME = ['priority', 'category', 'note', 'energy', 'firstStep', 'estimate', 'tags', 'title', 'status', 'parentId'];
async function patchOf(t, a) {
  const d = await D(), full = d.taskData({ title: titleOf(t), ...a }), out = {};
  for (const k of SAME) if (a[k] !== undefined) out[k] = a[k];
  if (a.due !== undefined) out.due = a.due ? d.readDate(a.due) : null; if (a.dueTime !== undefined) out.dueTime = a.dueTime ? d.readTime(a.dueTime) : null; if (a.start !== undefined) out.start = a.start ? d.readDate(a.start) : null; if (a.shiftDays && t.due) out.due = addDays(t.due, a.shiftDays);
  if (out.dueTime && !t.due && out.due === undefined) out.due = full.due; if (a.repeat !== undefined) out.repeat = d.readRule(a.repeat); if (a.reminders) out.reminders = full.reminders || []; if (a.checklist) out.checklist = full.checklist || []; if (a.assignee !== undefined) out.assignee = full.assignee || null; if (a.project !== undefined) { out.projectId = d.findProject(a.project); out.columnId = out.projectId ? store.peek(out.projectId).columns?.[0]?.id : null; }
  if (a.status) { out.doneAt = a.status === 'done' ? nowISO() : null; } return out;
}
const NAMES = { title: '標題', due: '期限', dueTime: '時刻', start: '打算哪天做', estimate: '預估', priority: '重要度', category: '分類', note: '備註', projectId: '專案', repeat: '重複', status: '狀態', assignee: '負責人', tags: '標籤', checklist: '小步驟', reminders: '提醒', energy: '精力', firstStep: '第一步' };
const dayText = (v) => { const r = fmtRelDay(v); return /[月/]/.test(r) ? r : `${r}（${fmtShort(v)}）`; };
const show = (k, v) => (v == null || v === '' ? '沒有' : k === 'priority' ? PRIORITIES.find((p) => p.id === v)?.name : k === 'category' ? catName(v) : k === 'status' ? TASK_STATUS.find((s) => s.id === v)?.name : k === 'estimate' ? fmtDuration(v) : k === 'due' || k === 'start' ? dayText(v) : k === 'projectId' ? titleOf(store.peek(v)) : Array.isArray(v) ? (v.length ? v.map((x) => x.title || x.offsetMinutes || x).join('、') : '沒有') : typeof v === 'object' ? '有設定' : String(v));
const pick = { id: S('待辦編號'), query: S('名稱（沒有編號時用名稱找）') };
// 用規則把一件事拆成幾步：看是哪一類的事，套上實際會做的步驟
const STEPS = [
  [/報告|簡報|作業|論文|企劃|提案|文章|心得|稿/, ['把要求再看一次，圈出一定要有的', '列出三到五個小標', '找兩三份參考資料', '每個小標先寫幾句，不用漂亮', '補上圖表或例子', '從頭讀一遍，改錯字', '交出去']],
  [/考試|複習|準備.*考|念書|讀書|單字/, ['把範圍寫下來', '先做一次題目，看哪裡不會', '不會的部分各花 25 分鐘', '把容易忘的寫成卡片', '考前一天只看卡片']],
  [/會議|開會|討論/, ['寫下這次要決定的事', '把資料先寄給大家', '確認時間、地點、設備', '開會時記下誰要做什麼', '結束後寄出結論']],
  [/搬家|打掃|整理|收納|大掃除/, ['先選一個小區域', '分成留、送、丟三堆', '擦乾淨再放回去', '把常用的放在拿得到的地方', '把要丟的拿出去']],
  [/旅行|旅遊|出國|出遊|玩/, ['決定日期和預算', '訂交通', '訂住宿', '列出想去的地方，照位置排', '準備要帶的東西', '出發前一天確認訂位']],
  [/買|採購|選購/, ['寫下一定要有的條件', '訂好預算', '比較兩三個選擇', '下單或去買', '收好發票']],
  [/網站|程式|app|功能|系統|bug|開發/i, ['用一句話寫下做好時的樣子', '列出最少要有的功能', '先做最簡單能動的版本', '自己用一次，記下卡住的地方', '修掉最煩人的一個', '給一個人試用']],
  [/設計|海報|封面|logo|插圖|畫|角色|影片|剪輯/i, ['找五張喜歡的參考', '寫下想給人的感覺（三個詞）', '畫三個小草圖', '選一個做到六成', '隔一天再看，改兩個地方', '輸出需要的尺寸']],
  [/活動|派對|生日|聚會|聚餐/, ['決定日期和人數', '問大家方便的時間', '訂地方', '列出要準備的東西', '前一天提醒大家']]
];
export function splitSteps(title) { for (const [re, list] of STEPS) if (re.test(title)) return list; return ['寫下做完時會是什麼樣子', '列出需要的東西和人', '先做最小的一步，五分鐘就好', '看看卡在哪裡，再決定下一步', '收尾，把結果放到找得到的地方']; }
export async function stepsFor(t,{max = 7,ctx} = {}) {
  if ((!ctx?.source || ctx.source === 'user') && t.id && enabled('task',true) && visible(t,true)) {
    const {suggest} = await import('./steps.mjs');
    const list = await suggest(t,max);
    if (list?.length) return { list,by:'ai' };
  }
  return { list:splitSteps(t.title).slice(0,max),by:'rule' };
}

// 一起完成或刪除時先核對所有受影響的子項，不可只寫入前半段。
function descendants(task,ctx,finish = false) {
  const ids = [], seen = new Set([task.id]), pending = [task];
  while (pending.length) {
    const parent = pending.pop();
    if (finish && parent.repeat) continue;
    for (const child of childrenOf(parent.id)) {
      if (finish && !isTaskOpen(child)) continue;
      if (seen.has(child.id)) throw Error('子待辦的關聯有誤，請先檢查。');
      requireTarget(child,ctx);
      seen.add(child.id);
      ids.push(child.id);
      pending.push(child);
    }
  }
  return ids;
}

// 1-3-5：先放使用者自己標過大小的，再照期限與預估時間補
export function plan135(date = today(),ctx) {
  requireRead('task',ctx);
  const t = tasksOn(date), pool = [...new Set([...t.late, ...t.due, ...t.plan, ...t.doing, ...store.all('task', { archived: false }).filter((x) => isTaskOpen(x) && !x.parentId && !x.due && !x.start).sort(byUrgency)])], out = { big: [], mid: [], small: [] }, room = { big: 1, mid: 3, small: 5 };
  const heavy = (x) => (x.priority === 'critical' ? 3 : x.priority === 'high' ? 2 : 0) + (x.estimate >= 90 ? 2 : x.estimate >= 45 ? 1 : 0) + (x.due && x.due <= date ? 1 : 0), light = (x) => x.estimate && x.estimate <= 20;
  const left = pool.filter((x) => { if (ctx?.source === 'ai' && !visible(x,true)) return false; const s = x.slot?.date === date && x.slot.size; if (s && out[s]?.length < room[s]) { out[s].push(x); return false; } return true; });
  if (!out.big.length) { const b = left.filter((x) => !light(x)).sort((a, z) => heavy(z) - heavy(a))[0]; if (b) { out.big.push(b); left.splice(left.indexOf(b), 1); } }
  for (const x of left.filter((x) => !light(x))) if (out.mid.length < 3) out.mid.push(x); for (const x of left) if (!out.mid.includes(x) && out.small.length < 5) out.small.push(x); return out;
}


// 已排時段用交集，精確期限和完成紀錄用單一時刻。時間範圍含起點、不含終點。
// 沒有時間的日期不可假設是在午夜或下午完成。
function byTime(from, end, after, before, done) {
  const inside = date => date && date >= from && date <= end;
  const covers = time => time && time >= after && time < before;
  const ticks = new Map();
  const completions = task => {
    if (!ticks.has(task)) ticks.set(task,loggedTimes(task,{ includeFinal:true }).filter(x => inside(dateOf(x.at)) && covers(x.time)));
    return ticks.get(task);
  };
  function match(t) {
    if (done) return completions(t).length > 0;
    if (inside(t.due) && covers(t.dueTime)) return true;
    const slot = taskSlot(t);
    if (!slot || slot.date > end || slot.last < from) return false;
    const a = from > slot.date ? from : slot.date, b = end < slot.last ? end : slot.last;
    // 若有一整天包含在內，當天必定和這段時間相交。
    const overlaps = date => (slot.date < date || slot.time < before) && (slot.endDate > date || slot.endTime > after);
    return overlaps(a) || (a !== b && (overlaps(b) || addDays(a,1) < b));
  }
  return { match, completions };
}

export const taskTools = [
  { name: 'create_task', title: '新增待辦', icon: 'check-circle', core: true, perm: 'create', keywords: '要做 記得 提醒我 買 交 繳 任務 todo', desc: '新增一件要做的事。有明確開始與結束時間、要和人碰面的用 create_event。小步驟放 checklist；屬於另一件事的填 parentId。',
    params: { type: 'object', required: ['title'], properties: { title: S('標題'), ...FIELDS, parentId: S('母項的編號') } }, brief: (a) => briefSync(a),
    async match(text, ctx) { const d = await D(), r = d.readLine(text, ctx), x = r.items.find((i) => i.kind === 'task'); if (!x || r.items.length > 1 && r.items[0].kind === 'event') return null; const rest = r.items.filter((i) => i !== x); return { args: x.args, score: x.score, ask: x.ask, also: rest.map((i) => ({ tool: i.kind === 'event' ? 'create_event' : 'create_task', args: i.args, score: i.score, ask: i.ask, follow: i.follow })) }; },
    async run(a, ctx = {}) {
      const d = await D(), data = d.taskData(a);
      if (ctx.signal?.aborted) throw Error('已停止');
      if (!data.title) throw new Error('要給這件事一個名稱');
      if (ctx.source === 'user' && a.plannedAt) {
        if (typeof a.plannedAt !== 'string' || !isDate(a.plannedAt.slice(0,10)) || !a.plannedAt.includes('T') ||
            !Number.isFinite(Date.parse(a.plannedAt))) throw Error('排定的時間無效');
        data.plannedAt = a.plannedAt;
        // 重複待辦通常會自動補今天的期限。排進時段時以那一格為準。
        if (!a.due && !a.dueTime && !a.date) delete data.due;
      }
      requireTarget({ ...data,kind:'task' },ctx);
      const t = store.create('task', data, { label: `新增「${data.title}」` }); return { undoId: store.lastTx, message: `已加入「${t.title}」${t.due ? `，${d.dueText(t)}` : ''}`, ids: [t.id], open: '#/tasks/' + t.id, data: brief(t) }; } },
  { name: 'list_tasks', title: '看待辦', core: true, perm: 'read', keywords: '有什麼要做 待辦 清單 過期 今天要做', desc: '列出待辦。when 可以是 today、late（過期）、week（七天內）、someday（未排期）、done（今天完成的）、all，或某一天 YYYY-MM-DD。日期區間可另給 until，含首尾兩天。',
    params: { type: 'object', properties: { when: S('哪時候的', { default: 'today' }), until: S('結束日 YYYY-MM-DD'), after: S('每天的開始時間 HH:mm'), before: S('每天的截止時間 HH:mm（不含）'), count: { type:'boolean', title:'只看件數' }, completed: { type: 'boolean', title: '只看已完成' }, project: S('只看哪個專案'), tag: S('只看哪個標籤'), limit: N('最多幾筆', { default: 30 }) } },
    match(text) { const s = text.trim(); if (/^(今天|今日|現在)?(有|還有)?(什麼|哪些|多少)?(要做的?事?|待辦|任務|代辦)(清單|事項)?(有哪些|有什麼|呢)?[？?。]?$/.test(s)) return { args: { when: 'today' }, score: 0.94 }; if (/(過期|逾期|沒做完|拖延).*(待辦|事|任務)?/.test(s) && s.length < 14) return { args: { when: 'late' }, score: 0.93 }; if (/^(這|本|接下來).*(週|七天).*(待辦|要做|任務)/.test(s)) return { args: { when: 'week' }, score: 0.93 }; return null; },
    async run({ when = 'today', until, after, before, count, completed, project, tag, limit }, ctx) {
      const d = await D(), T = today(), all = store.all('task', { archived: false });
      const done = completed || when === 'done';
      const mode = { late: '過期', someday: '未排期', all: '還沒做' }[when];
      let list, name, completedDay, clock;
      if (mode) {
        if (until || done || after || before) throw Error('請指定要查看的起訖日期');
        name = mode;
        list = all.filter(isTaskOpen).filter(t => when === 'late' ? t.due && t.due < T : when !== 'someday' || !t.due && !t.start && !taskSlot(t));
      } else {
        const from = ['today', 'done', 'week'].includes(when) ? T : isDate(when) ? when : d.readDate(when);
        const end = until || (when === 'week' ? addDays(T, 6) : from);
        if (!isDate(from) || !isDate(end) || end < from) throw Error('請核對待辦日期，結束日不能早於開始日');
        if (from === end) {
          const x = tasksOn(from);
          if (done) completedDay = from;
          list = done ? x.done : [...x.late, ...x.due, ...x.plan, ...x.doing];
          name = fmtRelDay(from);
        } else {
          // 開始日、日曆時段與到期日同時在區間內也只算一次。重複待辦以實際完成紀錄為準。
          const inside = day => day && day >= from && day <= end;
          list = all.filter(t => done
            ? completedIn(t, from, end)
            : isTaskOpen(t) && (inside(t.start) || inside(t.due) || plannedDuring(t,from,end)));
          name = fmtShort(from) + ' – ' + fmtShort(end);
        }
        if (after || before) {
          const a = after ? d.readTime(after) : '00:00';
          const b = !before || before === '00:00' && a !== '00:00' ? '24:00' : d.readTime(before);
          if (!a || !b || a >= b) throw Error('請確認待辦時段，結束時間要晚於開始時間');
          clock = byTime(from,end,a,b,done);
          list = list.filter(clock.match);
          name += ' ' + a + '–' + b + ' ';
        }
      }
      requireRead('task',ctx);
      if (ctx?.source === 'ai') list = list.filter(t => visible(t,true));
      const pid = project && d.findProject(project);
      if (project && (!pid || ctx?.source === 'ai' && !visible(store.peek(pid),true))) throw Error('找不到這個專案');
      if (pid) list = list.filter(t => t.projectId === pid);
      if (tag) list = list.filter(t => t.tags?.includes(tag.replace(/^#/, '')));
      list = [...list].sort(byUrgency);
      const cut = list.slice(0, limit || 30), shown = cut.slice(0, 12);
      const heading = done ? `${name}完成 ${list.length} 件待辦` : `${name}的待辦有 ${list.length} 件`;
      const empty = done ? `${name}沒有完成的待辦` : `${name}沒有待辦`;
      if (count) return { message:tr(heading),ids:[],data:{count:list.length} };
      const rows = shown.map(t => {
        if (!done) return line(t, item => tr(d.dueText(item)));
        // 問過去做完的事，不能拿這件待辦下一次到期的日期當作完成日。
        const times = completedDay && (clock ? clock.completions(t) : loggedTimes(t,{includeFinal:true}).filter(x => x.time && dateOf(x.at) === completedDay));
        return '- ' + titleOf(t) + (times?.length ? '（' + times.slice(0, 4).map(x => x.time).join('、') + (times.length > 4 ? '…' : '') + '）' : '');
      });
      if (list.length > shown.length) rows.push(tr(`…還有 ${list.length - shown.length} 件`));
      const message = cut.length ? tr(heading) + '\n\n' + rows.join('\n') : tr(empty);
      return { message, ids: cut.map(t => t.id), data: cut.map(brief) };
    } },
  { name: 'complete_task', title: '完成待辦', core: true, perm: 'update', keywords: '做完了 完成 勾掉 打勾', desc: '把一件待辦標成完成（done:false 是改回還沒做）。重複的待辦會自動排到下一次。', params: { type: 'object', properties: { ...pick, done: { type: 'boolean', title: '完成了', default: true } } },
    async preview(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx); return { items: [o.id], text: a.done === false ? '改回還沒做' : '標成完成' }; },
    async match(text) { const m = /^(?:我)?(?:把)?\s*[「『]?(.+?)[」』]?\s*(?:已經|都)?(?:做完了?|完成了?|弄好了?|寫完了?|勾掉|打勾|結束了)[。.！!]?$/.exec(text.trim()) || /^(?:完成|做完|勾掉)(?:了)?\s*[「『]?(.+?)[」』]?[。.！!]?$/.exec(text.trim()); if (!m) return null; const t = (await D()).findTarget({ query: m[1] }, { kinds: ['task'] }); return t && t.score > 0.68 ? { args: { id: t.o.id }, score: 0.93 } : null; },
    async run(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx), on = a.done !== false; if (on && ctx?.source === 'ai') descendants(o,ctx,true); setTaskDone(o.id, on); const t = store.peek(o.id); return { message: on ? (t.status === 'done' ? `「${titleOf(t)}」完成了` : `「${titleOf(t)}」這次完成了，下一次是${(await D()).dueText(t)}`) : `「${titleOf(t)}」改回還沒做`, ids: [o.id] }; } },
  { name: 'update_task', title: '修改待辦', core: true, perm: 'update', keywords: '改期 延後 改到 改名 優先', desc: '改一件待辦的內容。只填要改的欄位；期限要清掉就填空字串。', params: { type: 'object', properties: { ...pick, title: S('新的標題'), status: S('狀態', { enum: TASK_STATUS.map((s) => s.id) }), ...FIELDS, shiftDays: { type: 'integer', title: '期限往後幾天（負數往前）' } } },
    async preview(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx), p = await patchOf(o, a); requireTarget({ ...o,...p },ctx); return { changes: Object.entries(p).filter(([k]) => NAMES[k]).map(([k, v]) => ({ title: titleOf(o), field: NAMES[k], from: show(k, o[k]), to: show(k, v) })) }; },
    async match(text, ctx) {
      const { parseEdit } = await import('../../nl/index.mjs'), d = await D(), e = parseEdit(text, d.context(ctx)); if (!e || e.op === 'cancel') return null; const t = d.findTarget(e.target); if (!t || t.kind !== 'task') return null; const c = e.changes, a = { id: t.o.id };
      if (c.date) a.due = c.date; if (c.start) a.dueTime = c.start; if (c.shift?.days) a.shiftDays = c.shift.days; for (const k of ['title', 'priority', 'category', 'note']) if (c[k] != null && c[k] !== '') a[k] = c[k]; if (c.recurrence) a.repeat = c.recurrence; if (c.durationMin) a.estimate = c.durationMin; if (c.reminders) a.reminders = c.reminders.map((r) => r.offsetMinutes); if (c.addChecklist) a.checklist = [...t.o.checklist.map((x) => x.title), ...c.addChecklist.map((x) => x.title || x)];
      return Object.keys(a).length > 1 ? { args: a, score: Math.min(0.95, e.confidence * (0.6 + 0.4 * t.score) + 0.05) } : null;
    },
    async run(a,ctx) { const d = await D(), { o } = d.target(a, ['task'],ctx), p = await patchOf(o, a); requireTarget({ ...o,...p },ctx); if (!Object.keys(p).length) throw new Error('沒有說要改什麼'); if (p.status === 'done') { if (ctx?.source === 'ai') descendants(o,ctx,true); delete p.status; delete p.doneAt; store.tx(`修改「${titleOf(o)}」`, () => { if (Object.keys(p).length) store.update(o.id, p); setTaskDone(o.id, true); }); } else store.update(o.id, p.status ? { ...reopenTask(o, p.status), ...p } : p, { label: `修改「${titleOf(o)}」` }); const t = store.peek(o.id); return { message: `已更新「${titleOf(t)}」${p.due !== undefined || p.dueTime !== undefined ? `，${d.dueText(t) || '沒有期限'}` : ''}`, ids: [t.id], data: brief(t) }; } },
  { name: 'delete_task', title: '刪除待辦', perm: 'delete', desc: '把待辦移到垃圾桶（30 天內救得回來），底下的子待辦一起。', params: { type: 'object', properties: pick }, preview: async (a,ctx) => ({ text: '會移到垃圾桶', items: [(await D()).target(a, ['task'],ctx).o.id] }),
    async match(text) { const m = /^(?:請|幫我)?(?:刪除|刪掉|移除|不做)\s*(?:待辦)?\s*[「『]?(.+?)[」』]?(?:這件事|了)?[。.]?$/.exec(text.trim()), t = m && (await D()).findTarget({ query: m[1] }); return t?.kind === 'task' && t.score > 0.68 ? { args: { id: t.o.id }, score: 0.92 } : null; },
    async run(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx), kids = descendants(o,ctx); store.remove([o.id, ...kids], { label: `刪除「${titleOf(o)}」` }); return { message: `「${titleOf(o)}」已移到垃圾桶` }; } },
  { name: 'split_task', title: '拆成小步驟', perm: 'update', keywords: '拆解 不知道怎麼開始 分解 步驟', desc: '把一件大事拆成幾個做得到的小步驟，放進它的小步驟清單。steps 有給就用給的，沒給就幫忙想。', params: { type: 'object', properties: { ...pick, steps: L('步驟') } },
    async preview(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx); a.steps ||= (await stepsFor(o,{ctx})).list; return { text: `會在「${titleOf(o)}」加上這些步驟：`, items: a.steps.map((title) => ({ title, icon: 'circle' })) }; },
    async match(text) { const m = /^(?:請|幫我)?(?:把)?\s*[「『]?(.+?)[」』]?\s*(?:拆成|拆解|分解|分成)(?:幾個|一些)?(?:小)?(?:步驟|任務|事情)?[。.]?$/.exec(text.trim()), t = m && (await D()).findTarget({ query: m[1] }, { kinds: ['task'] }); return t ? { args: { id: t.o.id }, score: 0.9 } : null; },
    async run(a,ctx) { const { o } = (await D()).target(a, ['task'],ctx), list = a.steps?.length ? a.steps : (await stepsFor(o,{ctx})).list; requireTarget(store.peek(o.id),ctx); store.update(o.id, { checklist: [...(o.checklist || []), ...list.map((title) => ({ title, completed: false }))], ...(!o.firstStep && { firstStep: list[0] }) }, { label: `拆解「${titleOf(o)}」` }); return { message: `「${titleOf(o)}」拆成 ${list.length} 步，第一步是「${list[0]}」`, ids: [o.id], open: '#/tasks/' + o.id, data: list }; } },
  { name: 'plan_day', title: '排今天的 1-3-5', perm: 'update', keywords: '今天做什麼 優先順序 先做哪個 排一下', desc: '從今天的待辦挑出一件大事、三件中等的、五件小事。只標記大小，不改期限。', params: { type: 'object', properties: {} }, bulk: () => 1,
    preview: (_,ctx) => { const p = plan135(today(),ctx); return { text: '今天這樣排：', items: [...p.big.map((t) => ({ title: titleOf(t), sub: '最重要的一件', icon: 'flag' })), ...p.mid.map((t) => ({ title: titleOf(t), sub: '三件中等的', icon: 'circle' })), ...p.small.map((t) => ({ title: titleOf(t), sub: '五件小事', icon: 'dot' }))] }; },
    match: (text) => (/^(幫我)?(排|安排|規劃)(一下)?今天(的待辦|要做的事)?[。.]?$|^今天(該|要|應該)?先做(什麼|哪個|哪件)[？?]?$/.test(text.trim()) ? { args: {}, score: 0.93 } : null),
    run(_,ctx) { const p = plan135(today(),ctx), n = p.big.length + p.mid.length + p.small.length; if (!n) throw new Error('現在沒有待辦可以排'); store.tx('排今天的 1-3-5', () => { for (const k of ['big', 'mid', 'small']) for (const t of p[k]) store.update(t.id, { slot: { date: today(), size: k } }); }); return { message: `排好了。最重要的一件是「${titleOf(p.big[0] || p.mid[0] || p.small[0])}」\n${[...p.mid, ...p.small].map((t) => '- ' + titleOf(t)).join('\n')}`, ids: [...p.big, ...p.mid, ...p.small].map((t) => t.id), open: '#/tasks?view=135' }; } }
];
const REL = (v) => { const n = Math.round((Date.parse(v) - Date.parse(today())) / 86400000); return { 0: '今天', 1: '明天', 2: '後天', '-1': '昨天' }[n] || `${+v.slice(5, 7)}月${+v.slice(8, 10)}日`; };
const briefSync = (a) => ['待辦', a.due && (/^\d{4}-/.test(a.due) ? REL(a.due) : a.due) + (a.dueTime ? ' ' + a.dueTime : ''), a.repeat && '重複', a.estimate && fmtDuration(a.estimate)].filter(Boolean).join('・');

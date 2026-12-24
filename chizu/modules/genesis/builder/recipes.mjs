// 現成的流程：常見的幾種，一按就加好。標題說什麼範圍，查的就是什麼範圍。
// 這裡只排出流程的內容（純函式，Node 可測），畫面在 flows.mjs。
import { list } from '../../../genesis/spec.mjs';
import { isPast, isDue, isYearly } from '../apps/days.mjs';

const ref = (t) => 'table:' + t.id, step = (id, type, name, params, ...dependsOn) => ({ id, type, name, params, dependsOn }), rule = (left, op, right) => ({ left, op, ...(right === undefined ? null : { right }) }), all = (...rules) => ({ op: 'and', rules });
const daily = (time) => ({ type: 'repeat', every: 'day', time }), added = (t) => ({ type: 'record.changed', collectionId: ref(t), on: 'create' });
const look = (t, conditions) => step('look', 'data.query', `看${t.name}`, { collectionId: ref(t), limit: 50, ...(conditions && { conditions }) }), tell = (title, body, ...after) => step('tell', 'notification.send', '通知我', { title, body, channel: 'app' }, ...after);

// ---------- 用得到的欄位 ----------
const dates = (t) => list(t.fields).filter((f) => f.type === 'date');
/** 以後才會到的日期：期限、到期日、生日… */
export const dueFields = (t) => dates(t).filter((f) => !isPast(f)).sort((a, b) => isDue(b) - isDue(a));
/** 「這一週」看哪一欄：先挑記錄做過的事的，沒有就用名字叫日期的 */
export const weekField = (t) => dates(t).find(isPast) || dates(t).find((f) => /日期|哪天|哪一天/.test(f.name) && !isYearly(f)) || null;
/** 挑一個的欄位，講進度的（有「做完」那一項的）排前面 */
export const pickFields = (t) => { const ends = (f) => f.options.some((o) => o.done); return list(t.fields).filter((f) => ['select', 'status', 'multi'].includes(f.type) && f.options?.length > 1).sort((a, b) => ends(b) - ends(a)); };
export const dayFields = (t) => dates(t).filter((f) => !isYearly(f));

// ---------- 條件 ----------
const cell = (f, of = 'item') => `${of}[${JSON.stringify(f.name)}]`;
const dayOf = (f) => (f.time ? `{{${cell(f)} | date:"YYYY-MM-DD"}}` : `{{${cell(f)}}}`);   // 有寫幾點的先變成哪一天，界線那天才不會算錯
/** 從哪天到哪天（算式），頭尾都算 */
const within = (f, from, to) => [rule(dayOf(f), 'after', `{{${from} - 1}}`), rule(dayOf(f), 'before', `{{${to} + 1}}`)];
/** 離下一個生日還有幾天 */
const toNext = (f) => { const on = (y) => `DATE(${y}, MONTH(${cell(f)}), DAY(${cell(f)}))`, now = 'YEAR(current_date)'; return `{{IF(${on(now)} < current_date, ${on(now + ' + 1')}, ${on(now)}) - current_date}}`; };
// 打勾的欄位，看名字是不是「做完了」：交了、買到了、寫完了是；卡住了、遲到了不是
const DONE_TICK = /^(?:已(?![逾過])|完成)|(?:^|[^遲晚])(?:到|好|完|交|會|買|做|寫|看|讀|付|還|寄|收|送|拿|領|繳|成|定)了$/;
/** 已經做完的不用再提醒 */
const undone = (t) => [...pickFields(t).filter((f) => f.type !== 'multi').flatMap((f) => f.options.filter((o) => o.done).map((o) => rule(`{{${cell(f)}}}`, 'ne', o.name))), ...list(t.fields).filter((f) => f.type === 'check' && DONE_TICK.test(f.name)).map((f) => rule(`{{${cell(f)}}}`, 'ne', true))];

// ---------- 要先選一下的 ----------
/** 某一欄變成某個選項時。act：todo 加待辦、tell 通知我、date 把今天補進 into 那一欄 */
export function whenBecomes(spec, t, { field, option, act = 'todo', into = null }) {
  const is = `「${field.name}」變成「${option}」`, gate = step('gate', 'logic.if', `${is}才做`, { conditions: all(rule(`{{${cell(field, 'trigger.record')}}}`, field.type === 'multi' ? 'has' : 'eq', option), rule('{{trigger.change}}', 'ne', 'delete')) });
  const then = { todo: () => step('todo', 'task.create', '加一件待辦', { title: `${spec.name}：{{trigger.title}}` }, 'gate:true'), tell: () => tell(spec.name, `「{{trigger.title}}」的${field.name}變成「${option}」了`, 'gate:true'), date: () => step('day', 'record.save', `把今天記到「${into.name}」`, { collectionId: ref(t), recordId: '{{trigger.recordId}}', values: { [into.name]: '{{current_date}}' } }, 'gate:true') }[act]();
  return { name: `${is}時，${{ todo: '加一件待辦', tell: '通知我', date: `補上${into?.name}` }[act]}`, flow: { trigger: { type: 'record.changed', collectionId: ref(t), on: 'any', field: field.id }, nodes: [gate, then] } };
}
/** 快到的時候提醒：每天看一次，days 天內會到、還沒做完的列出來；一筆都沒有就不吵人 */
export function beforeDue(spec, t, { field, days = 3, time = '09:00' }) {
  const n = Math.max(0, Math.round(+days) || 0), soon = isYearly(field) ? [rule(`{{${cell(field)}}}`, 'filled'), rule(toNext(field), 'lte', n)] : within(field, 'current_date', n ? `current_date + ${n}` : 'current_date'), span = n ? ` ${n} 天內` : '今天';
  return { name: n ? `「${field.name}」前 ${n} 天提醒我` : `「${field.name}」當天提醒我`, desc: `每天 ${time} 看一次，「${field.name}」在${span}的${undone(t).length ? '、還沒做完的' : ''}才會通知。`,
    flow: { trigger: daily(time), nodes: [look(t, all(...soon, ...undone(t))), step('gate', 'logic.if', '有的話才說', { conditions: all(rule('{{look.count}}', 'gt', 0)) }, 'look'), tell(`${spec.name}：「${field.name}」在${span}的`, '{{look.text}}', 'gate:true')] } };
}

// ---------- 整張清單 ----------
/** 沒有日期欄位的，看這一週加進來的 */
function weekly(spec, t) {
  const f = weekField(t), base = { icon: 'calendar-range', name: '每週整理成一份', flow: { trigger: { type: 'repeat', every: 'week', days: [7], time: '20:30' } } };
  if (f) return { ...base, sub: `星期日晚上 8 點半，列出「${f.name}」在這一週的`, flow: { ...base.flow, nodes: [look(t, all(...within(f, 'STARTOF(current_date, "week")', 'current_date'))), tell(`${spec.name}這一週`, `「${f.name}」在這一週的：{{look.text}}`, 'look')] } };
  return { ...base, sub: `星期日晚上 8 點半，列出這一週新加的${t.name}`, flow: { ...base.flow, nodes: [step('look', 'tool.app_query', `看這一週新加的${t.name}`, { app: ref(t), table: ref(t), when: '這一週', by: 'created' }), tell(`${spec.name}這一週`, '{{look.message}}', 'look')] } };
}
/** 一張表用得到的現成流程：[{ icon, name, sub, desc?, flow }]；ask 是要先選一下的（becomes、due） */
export function recipes(spec, t = spec.tables.find((x) => !x.kind)) {
  if (!t) return []; const pick = pickFields(t)[0], due = dueFields(t)[0], sort = [...pickFields(t)].reverse().find((f) => f.type !== 'multi');
  return [
    { icon: 'calendar-days', name: `每天提醒我看${t.name}`, sub: '早上 9 點，說現在有幾筆', flow: { trigger: daily('09:00'), nodes: [look(t), tell(spec.name, `目前有 {{look.count}} 筆${t.name}。`, 'look')] } },
    weekly(spec, t),
    due && { icon: 'calendar-clock', name: `「${due.name}」快到時提醒我`, sub: '提早幾天、幾點，由你決定', ask: 'due' },
    { icon: 'bell', name: `新增${t.name}時通知我`, sub: '一有新的一筆', flow: { trigger: added(t), nodes: [tell(spec.name, '新增了「{{trigger.title}}」')] } },
    { icon: 'square-check', name: `新增${t.name}時加一件待辦`, sub: '免得忘記', flow: { trigger: added(t), nodes: [step('todo', 'task.create', '加待辦', { title: `${spec.name}：{{trigger.title}}` })] } },
    { icon: 'folder-plus', name: `新增${t.name}時開一個同名資料夾`, sub: '放在檔案櫃，會連到那一筆', desc: `每新增一筆${t.name}，就在檔案櫃開一個同名的資料夾。之後那一筆改名或刪掉，資料夾和裡面的檔案都不會動。`, flow: { trigger: added(t), nodes: [step('folder', 'tool.new_file_folder', '開資料夾', { name: '{{trigger.title}}', from: '{{trigger.recordId}}' })] } },
    pick && { icon: 'list-checks', name: `「${pick.name}」變成某一項時`, sub: '加待辦、通知我，或補上日期', ask: 'becomes' },
    sort && { icon: 'tags', name: `新增時自動分${sort.name}`, sub: '會用到 AI，所以每次先給你看過', flow: { trigger: added(t), nodes: [step('kind', 'ai.classify', '分類', { input: '{{trigger.title}}', options: sort.options.map((o) => o.name) }), step('save', 'record.save', '寫回去', { collectionId: ref(t), recordId: '{{trigger.recordId}}', values: { [sort.name]: '{{kind.label}}' } }, 'kind')] } }
  ].filter(Boolean);
}

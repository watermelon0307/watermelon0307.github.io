// 說一句話 → 一條流程。先用規則讀（不連網、不花虹幣）；有聽不懂的地方、而且有可以用的模型，才請 AI 排。
// AI 只能用現有的步驟：不存在的步驟、亂寫的欄位會被拿掉，排好之後同樣要使用者看過、允許權限才能啟用。
import { store } from '../core/store.mjs';
import { nowISO, localTz } from '../core/time.mjs';
import { titleOf } from '../core/registry.mjs';
import { readWhen, setTime } from './gen/when.mjs';
import { build, extend } from './gen/steps.mjs';
import { G, R, NAME, sheet, find, tidy, fold } from './gen/words.mjs';
import { layout, fromJSON, toJSON, order, diffFlows, removeNodes, addNode, setNode, TRIGGER, parseDep, normalize } from './model.mjs';
import { nodeType, nodeList, triggerList, triggerType } from './registry.mjs';
import { describeConditions } from './expr.mjs';
import { describeTrigger } from './triggers.mjs';
import { connectionsFor } from '../connect/connections.mjs';

const ctxOf = () => ({ now: nowISO(), tz: localTz(), ...Object.fromEntries([['flows', 'flow'], ['notes', 'note'], ['projects', 'project'], ['collections', 'collection']].map(([k, kind]) => [k, store.all(kind).map((o) => ({ id: o.id, title: titleOf(o) }))])) });

// ---------- 不確定的地方：變成幾個選項 ----------
const TIMES = { wake: ['06:30', '07:00', '08:00'], morning: ['07:00', '08:00', '09:00'], noon: ['12:00', '12:30', '13:00'], afternoon: ['14:00', '15:00', '16:00'], dusk: ['17:30', '18:00', '18:30'], evening: ['21:00', '20:00', '22:00'], bed: ['22:00', '22:30', '23:00'], night: ['00:00', '01:00', '02:00'], '': ['08:00', '12:00', '18:00', '21:00'] };
const opt = (value, label = value) => ({ value, label });
function askWhen(w, answers) {
  const out = []; let t = w.trigger, a = w.ask; if (!a) return { trigger: t, out };
  if (a.kind === 'time' || (a.kind === 'day' && !a.time)) { const list = TIMES[a.part] || TIMES[''], v = /^\d\d:\d\d$/.test(answers.time || '') ? answers.time : list[0]; t = setTime(t, v); out.push({ id: 'time', text: '幾點開始？', options: list.map((x) => opt(x)), value: v, input: 'time' }); }
  if (a.kind === 'half') { const v = answers.time || a.times[0]; t = setTime(t, v); out.push({ id: 'time', text: '是早上還是晚上？', options: a.times.map((x) => opt(x, `${x < '12:00' ? '早上' : '晚上'} ${x}`)), value: v }); }
  if (a.kind === 'day' && a.unit === 'week') { const v = [].concat(answers.day || [1]).map(Number); t = { ...t, days: v }; out.push({ id: 'day', text: '每週的哪一天？', options: ['一', '二', '三', '四', '五', '六', '日'].map((x, i) => opt(i + 1, '週' + x)), value: v[0] }); }
  if (a.kind === 'day' && a.unit === 'month') { const v = Number(answers.day) || 1; t = { ...t, monthDay: v }; out.push({ id: 'day', text: '每月的哪一天？', options: [opt(1, '1 日'), opt(15, '15 日'), opt(-1, '最後一天')], value: v }); }
  if (a.kind === 'before') { const list = a.of === 'task' ? [opt(1440, '前一天'), opt(4320, '前三天'), opt(180, '前三小時')] : [opt(10, '前 10 分鐘'), opt(30, '前 30 分鐘'), opt(60, '前一小時')], v = Number(answers.before) || list[0].value; t = { ...t, beforeMinutes: v }; out.push({ id: 'before', text: '提早多久？', options: list, value: v }); }
  if (a.kind === 'repeat') { const v = answers.repeat || 'day'; t = v === 'day' ? t : v === 'work' ? { ...t, every: 'week', days: [1, 2, 3, 4, 5] } : { ...t, every: 'week', days: [1] }; out.push({ id: 'repeat', text: '多久一次？', options: [opt('day', '每天'), opt('work', '平日'), opt('week', '每週一')], value: v }); }
  return { trigger: t, out };
}
const STARTS = [opt('day', '每天早上 7:00'), opt('manual', '我按的時候'), opt('note', '新增筆記時'), opt('open', '打開芝芝時')], startOf = { day: { type: 'repeat', every: 'day', time: '07:00' }, manual: { type: 'manual' }, note: { type: 'note.created' }, open: { type: 'app.open', guard: { perDay: 1 } } };
const places = () => [opt('device', '下載到這台裝置'), ...connectionsFor({ can: 'files' }).map((c) => opt(c.id, c.name))];

// ---------- 名稱與圖示 ----------
const ICONS = [[R`早|晨|起床`, 'sun'], [R`晚|睡`, 'moon'], [R`備份`, 'cloud-upload'], [R`天氣|雨`, 'cloud-rain'], [R`影片|字幕|逐字`, 'film'], [R`單字|卡片|複習|考|學`, 'graduation-cap'], [R`花費|記帳|扣款`, 'wallet'], [R`生日`, 'cake'], [R`會議|開會`, 'users'], [R`信|郵件`, 'mail'], [R`新聞|rss|文章`, 'rss'], [R`圖|照片|配色`, 'image'], [R`習慣`, 'sprout'], [R`報告|週`, 'file-text'], [R`筆記`, 'notebook-pen'], [R`提醒|通知`, 'bell']];
const iconFor = (s) => ICONS.find(([re]) => re.test(fold(s)))?.[1] || 'workflow';
function nameFor(text, flow) {
  const has = (t) => flow.nodes.find((n) => n.type === t), t = flow.trigger, when = t.every === 'day' || (t.type === 'schedule' && /\* \* \*$/.test(t.cron || '')) ? '每日' : t.every === 'week' ? '每週' : t.every === 'month' ? '每月' : '', note = has('note.create')?.params.title;
  if (has('backup.run')) return (when || '自動') + '備份'; if (note && !note.startsWith('{{')) return (when && !note.startsWith('每') ? when : '') + note.replace(/\s*\{\{[^}]*\}\}/g, '').trim();
  const s = tidy(text).replace(/[，,。；;].*$/, '').replace(/^(?:請|幫我?|我想要?|自動|讓芝芝)+/, ''); return [...s].length <= 14 ? s || '未命名的自動化' : [...s].slice(0, 13).join('') + '…';
}
const placed = (f) => { try { return layout(f); } catch { return f; } };

/** 用規則排。covered＝整句都聽懂了 */
export function byRules(text, answers = {}) {
  const ctx = ctxOf(); let when = readWhen(text, ctx), questions = []; const notes = [...(when?.notes || [])];
  if (when) { const r = askWhen(when, answers); questions = r.out; when = { ...when, trigger: r.trigger }; } else { const v = startOf[answers.start] ? answers.start : 'manual'; questions.push({ id: 'start', text: '什麼時候開始？', options: STARTS, value: v }); }
  const w = when || (answers.start ? { trigger: startOf[answers.start] || { type: 'manual' }, cut: [0, 0], said: '' } : null), r = build(text, w, { ...ctx, url: /^https?:/.test(answers.url || '') ? answers.url : undefined }); let f = r.flow; notes.push(...r.notes);
  if (r.asks.includes('backup')) { const l = places(), v = l.some((x) => x.value === answers.target) ? answers.target : l.length === 1 ? 'device' : ''; f = setNode(f, 'backup', { params: { ...f.nodes.find((n) => n.id === 'backup').params, target: v } }); questions.push({ id: 'target', text: '備份到哪裡？', options: l, value: v }); }
  if (f.nodes.some((n) => n.type === 'rss.read' && !n.params.url) || (f.trigger.type === 'rss' && !f.trigger.url)) questions.push({ id: 'url', text: '讀哪個網站的訂閱？', options: [], value: '', input: 'url' });
  if (f.trigger.type === 'webhook' && !f.trigger.topic) f = { ...f, trigger: { ...f.trigger, topic: 'chizu-' + Math.random().toString(36).slice(2, 12) } };
  f = placed(normalize({ ...f, title: nameFor(text, f), icon: iconFor(text), desc: tidy(text).slice(0, 120) })); return { flow: f, questions, notes, left: r.left, covered: !r.left.length && f.nodes.length > 0 };
}

// ---------- 請 AI 排 ----------
const optsOf = (f, d) => { const l = typeof f.options === 'function' ? (() => { try { return f.options(Object.fromEntries((d.fields || []).map((x) => [x.id, x.default]))); } catch { return []; } })() : f.options; return l?.length ? `(${l.slice(0, 10).map((o) => o.v).join('|')})` : ''; };
const lineOf = (d) => `${d.type}：${d.name}${d.group === 'trigger' ? '' : `（${d.desc}）`} 欄位{${(d.fields || []).map((f) => f.id + (f.required ? '*' : '') + optsOf(f, d)).join(', ')}} 輸出[${typeof d.outputs === 'function' ? '自訂' : (d.outputs || []).map((o) => o.id).join(',')}]`;
const catalog = () => `觸發器：\n${triggerList().map(lineOf).join('\n')}\n\n步驟：\n${nodeList({ withTools: false }).map(lineOf).join('\n')}`;
const RULES = `你把使用者的一句話排成自動化流程，只回 JSON：
{"name":"十個字以內","description":"一句話","trigger":{"type":"…",欄位},"nodes":[{"id":"英文小寫","type":"…","name":"中文短名稱","params":{…},"dependsOn":["前一步的 id"]}],"notes":["還要使用者自己填的地方"]}
規則：
- 只能用清單裡的 type 和欄位，標 * 的一定要填；不知道的（連線、資料庫、地點）留空字串並寫進 notes。
- 前面步驟的結果寫 {{id.輸出}}，例如 {{calendar.text}}；觸發資料寫 {{trigger.輸出}}；今天日期 {{current_date}}。
- 沒有先後關係的讀取步驟 dependsOn 留空，會同時做；logic.if 後面的步驟寫 "if1:true" 或 "if1:false"；logic.foreach 裡面的步驟加 "parent":"迴圈的 id"，用 {{item}} 拿每一筆。
- 條件寫 {"op":"and","rules":[{"left":"{{tasks.count}}","op":"gt","right":3}]}，op 有 eq ne gt gte lt lte has lacks empty filled。
- 能不用 AI 步驟就不用；步驟越少越好；寄信、刪除之前加 user.approval。
- 固定時間用 repeat：{"type":"repeat","every":"day|week|month","days":[1-7],"time":"07:00"}。`;
function clean(json) {
  const r = fromJSON(json), notes = [...(json.notes || []).map(String), ...(r.warnings || []).map((w) => w.text || String(w))]; let f = r.flow; const bad = f.nodes.filter((n) => !nodeType(n.type)); if (bad.length) { f = removeNodes(f, bad.map((n) => n.id), { heal: true }); notes.push(`有 ${bad.length} 個步驟芝芝不會做，先拿掉了。`); } if (!triggerType(f.trigger.type)) f = { ...f, trigger: { ...f.trigger, type: 'manual' } };
  f = { ...f, nodes: f.nodes.map((n) => { const ids = new Set((nodeType(n.type).fields || []).map((x) => x.id)); return { ...n, params: Object.fromEntries(Object.entries(n.params || {}).filter(([k]) => ids.has(k))) }; }) }; return { flow: placed(normalize({ ...f, enabled: false, granted: [] })), notes };
}
async function askAI(prompt, { signal, onStep }) {
  const { complete, parseJSON } = await import('../ai/agent.mjs'); let n = 0;
  const text = await complete({ use: 'flow', system: `${RULES}\n\n${catalog()}`, prompt, json: true, signal, maxTokens: 4000, onText: (t) => { const k = (String(t).match(/"type"\s*:/g) || []).length; if (k > n) { n = k; onStep?.({ text: `排到第 ${Math.max(1, k - 1)} 步`, count: k }); } } }); const j = parseJSON(typeof text === 'string' ? text : text.text); if (!j?.nodes?.length) throw new Error('AI 沒有排出步驟。'); return j;
}
export const canAskAI = async () => { try { return (await import('../ai/providers.mjs')).aiReady('flow'); } catch { return false; } };

/**
 * generateFlow('每天早上七點整理行程', { answers, onStep, by, signal }) → { flow, questions, notes, left, by }
 * by：'auto'（聽得懂就用規則，聽不懂再請 AI）｜'rules'｜'ai'。flow 還沒存進資料庫
 */
export async function generateFlow(text, { answers = {}, onStep, by = 'auto', signal } = {}) {
  const say = String(text || '').trim(); if (!say) throw new Error('先說一句想自動完成的事。'); onStep?.({ text: '看你說的時間和步驟' }); const r = byRules(say, answers), done = { ...r, by: 'rules' };
  if (by === 'rules' || (by === 'auto' && r.covered)) return done; if (!(await canAskAI())) { if (by === 'ai') throw Object.assign(new Error('現在沒有可以用的 AI 模型。'), { code: 'none' }); return { ...done, notes: [...r.notes, ...(r.left.length && r.flow.nodes.length ? [`這幾段沒有聽懂，先略過：${r.left.map((x) => `「${x}」`).join('、')}`] : [])] }; }
  try {
    onStep?.({ text: '請 AI 排步驟' }); const said = Object.entries(answers).map(([k, v]) => `${k}＝${v}`).join('，'), j = await askAI(`使用者說：「${say}」${said ? `\n使用者選了：${said}` : ''}\n現在時間：${nowISO()}`, { signal, onStep }), c = clean(j); if (r.flow.trigger.type !== 'manual') c.flow = { ...c.flow, trigger: { ...c.flow.trigger, ...r.flow.trigger, x: c.flow.trigger.x, y: c.flow.trigger.y } };
    return { flow: { ...c.flow, icon: iconFor(say), title: c.flow.title || nameFor(say, c.flow) }, questions: r.questions.filter((q) => q.id !== 'start' || c.flow.trigger.type === 'manual'), notes: c.notes, left: [], by: 'ai' };
  } catch (e) { if (signal?.aborted || by === 'ai' || !r.flow.nodes.length) throw e; return { ...done, notes: [`AI 這次沒有排成功（${e.message}），先用規則排。`, ...r.notes] }; }
}

// ---------- 用說的修改 ----------
const nodeSaid = (flow, s) => { const t = s.replace(/[「」]/g, ''), hit = flow.nodes.find((n) => t.includes(n.name)); if (hit) return hit; const by = [[R`通知|提醒`, 'notification.send'], [R`筆記`, 'note.create'], [R`確認`, 'user.approval'], [R`天氣`, 'weather.forecast'], [R`待辦`, 'tasks.get_pending'], [R`行程|日曆`, 'calendar.get_events'], [R`備份`, 'backup.run'], [R`AI|ai|整理|摘要`, 'ai.generate'], [R`寄信|信`, 'mail.send']].find(([re, type]) => re.test(fold(s)) && flow.nodes.some((n) => n.type === type)); return by ? flow.nodes.find((n) => n.type === by[1]) : null; };
function editByRules(flow, text) {
  let f = structuredClone(flow), left = []; const ctx = ctxOf();
  for (const part of String(text).split(/[，,。；;\n]|然後|並且|而且/).map((x) => x.trim()).filter(Boolean)) {
    const s = sheet(part).s, name = find(sheet(part), G`(?:名稱|名字|標題)?(?:改名|叫做?|改成|取名)(?:為|成)?\s*${NAME}`);
    if (name && R`名|叫`.test(s)) { f = { ...f, title: name.raw(1) }; continue; }
    if (R`^(?:把|將)?.{0,14}(?:拿掉|刪掉|刪除|移除|去掉)|不要|不用`.test(s)) { const n = nodeSaid(f, part); if (n) { f = removeNodes(f, [n.id], { heal: true }); continue; } }
    if (R`(?:先)?(?:給|讓)我(?:看|確認)|確認後|問過我`.test(s) && !f.nodes.some((n) => n.type === 'user.approval')) { const first = order(f).map((id) => f.nodes.find((n) => n.id === id)).find((n) => n && !n.parent && nodeType(n.type)?.level !== 'read' && nodeType(n.type)?.group === 'action'); if (first) { const src = first.dependsOn.map((d) => parseDep(d).id)[0], r = addNode(f, 'user.approval', { id: 'check', name: '請我確認', params: { title: '這樣可以嗎？', show: src && f.nodes.find((n) => n.id === src)?.type.startsWith('ai.') ? `{{${src}}}` : '' } }); f = setNode(r.flow, r.id, { dependsOn: first.dependsOn }); f = setNode(f, first.id, { dependsOn: [r.id + ':approved'] }); continue; } }
    const clock = !R`每|天後|之後`.test(s) && ['repeat', 'schedule', 'once'].includes(f.trigger.type) ? readWhen('每天' + part.replace(/^.*?(?:改成|改到|換成|改為|延到|提早到)/, ''), ctx) : null; if (R`改成|改到|換成|改為|延到|提早到`.test(s) && clock?.trigger.time) { f = { ...f, trigger: { ...setTime(f.trigger, clock.trigger.time) } }; continue; }
    if (R`改成|改到|換成|改為|觸發|什麼時候|每`.test(s)) { const w = readWhen(part.replace(/^.*?(?:改成|改到|換成|改為)/, ''), ctx); if (w && (w.trigger.type !== 'manual' || R`手動`.test(s))) { const t = askWhen(w, f.trigger.time ? { time: f.trigger.time } : {}).trigger; f = { ...f, trigger: { guard: f.trigger.guard, x: f.trigger.x, y: f.trigger.y, ...t } }; continue; } }
    const more = extend(f, part.replace(/^(?:最後|再|也|還要|加上?|多加?|順便|另外)+/, ''), ctx); if (more.flow.nodes.length > f.nodes.length) f = more.flow; else left.push(part);
  }
  return { flow: f, left };
}
/** editFlow(流程, '改成晚上八點，最後通知我') → { flow, changes, left, by }。不直接存，畫面先給使用者看差在哪裡 */
export async function editFlow(flow, text, { signal, onStep, by = 'auto' } = {}) {
  const base = normalize(structuredClone(flow)), r = editByRules(base, text), keep = (f) => ({ ...base, ...f, id: base.id, granted: base.granted, enabled: base.enabled, limits: base.limits, variables: f.variables?.length ? f.variables : base.variables }), done = (f, x) => { const next = keep(f), moved = next.nodes.length !== base.nodes.length ? placed(next) : next; return { flow: moved, changes: diffFlows(base, moved), ...x }; };
  if (by !== 'ai' && (!r.left.length || !(await canAskAI()))) return done(r.flow, { left: r.left, by: 'rules' });
  const j = await askAI(`現在的流程：\n${JSON.stringify(toJSON(base))}\n\n使用者要改：「${text}」\n回傳改好的整份 JSON，沒要改的保持原樣（id 也不要換）。`, { signal, onStep }), c = clean(j); return done({ ...c.flow, title: c.flow.title || base.title }, { left: [], by: 'ai', notes: c.notes });
}

// ---------- 說給人聽 ----------
const lead = (n, flow) => { const d = nodeType(n.type); if (/^ai\./.test(n.type) || n.type === 'logic.merge') return n.name; let s = ''; try { s = d?.summary?.(n.params, flow) || ''; } catch { /* 沒有摘要就只說名稱 */ } return `${n.name}${s && !n.name.includes(s) && !/還沒|前面的結果|^[\s…⋯]*$/.test(s) ? `（${s}）` : ''}`; };
/** 一段白話：什麼時候、照順序做什麼、哪裡會停下來問 */
export function explainFlow(flow) {
  const f = normalize(structuredClone(flow)), list = order(f).map((id) => f.nodes.find((n) => n.id === id)).filter((n) => n && !n.off && !n.parent), when = describeTrigger(f.trigger); if (!list.length) return `${when}開始，還沒有步驟。`;
  const depth = new Map(), of = (n) => { if (depth.has(n.id)) return depth.get(n.id); depth.set(n.id, 0); const v = Math.max(-1, ...n.dependsOn.map((d) => parseDep(d).id).map((id) => { const x = f.nodes.find((k) => k.id === id); return x ? of(x) : -1; })) + 1; depth.set(n.id, v); return v; }, rows = []; for (const n of list) (rows[of(n)] ||= []).push(n);
  const out = []; rows.filter(Boolean).forEach((row, i) => { const said = row.map((n) => { const p = parseDep(n.dependsOn[0] || TRIGGER), up = f.nodes.find((x) => x.id === p.id), pre = up?.type === 'logic.if' ? (p.port === 'false' ? '不是的話就' : '是的話就') : up?.type === 'user.approval' ? (p.port === 'rejected' ? '不同意就' : '你同意後') : ''; if (n.type === 'logic.if') return `${pre}看看是不是${describeConditions(n.params.conditions, f)}`; if (n.type === 'user.approval') return `${pre}停下來請你確認`; if (n.type === 'logic.foreach') return `${pre}清單裡每一筆都${f.nodes.filter((x) => x.parent === n.id).map((x) => x.name).join('、') || '做一次'}`; return pre + lead(n, f); }); out.push((rows.length === 1 ? '' : i === 0 ? '先' : i === rows.length - 1 ? '最後' : '再') + (said.length > 1 ? '同時' : '') + said.join('、')); });
  const act = list.some((n) => nodeType(n.type)?.level !== 'read'), end = f.executionMode === 'draft' ? '只預覽，不會真的動手。' : f.executionMode === 'approval' && act ? '動手之前會先列出來給你看。' : ''; return `${/時$|後$|的時候$/.test(when) ? when : when + ' '}，${out.join('，')}。${end}`.replace(' ，', '，');
}

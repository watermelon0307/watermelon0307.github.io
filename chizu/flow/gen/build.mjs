// 一句話 → 一條真的能跑的流程（不用模型的作法）。順序固定：什麼時候 → 拿資料 → 看條件 → 處理 → 先給你看 → 放到指定的地方。
import { blankFlow, layout } from '../model.mjs';
import { sheet, strike, tidy, fold, R } from './words.mjs';
import { readWhen, offDays, without } from './when.mjs';
import { readPlan, placeIn, missed } from './plan.mjs';
import { readCondition, flip } from './cond.mjs';
import { subjectOf, SAME } from './steps.mjs';
import { askWhen, answerWhen, bestOf } from './ask.mjs';
import { bench, contentOf } from './bench.mjs';
import { WORKS, readFile, tidyWorks } from './works.mjs';
import { deliver, addSource, isCalm } from './outs.mjs';

const WEEKLY = (t) => t.type === 'repeat' && t.every === 'week' && (t.days || []).length < 5, MONTHLY = (t) => t.type === 'repeat' && t.every === 'month';
const is = (re, s) => re.test(fold(s || ''));                                          // 規則寫的是折過的字，比對前也要折一次

// ---------- 沒說清楚時，依「多久一次」和「要做什麼」決定看哪一段時間 ----------
const BACK = new Set(['focus', 'ledger', 'notes', 'done', 'ideas', 'files', 'github']);
function spanFor(kind, trigger, word) {
  const plan = is(R`計畫|規劃`, word);
  if (MONTHLY(trigger)) return BACK.has(kind) ? (trigger.monthDay === 1 ? 'lastMonth' : 'month') : 'month';
  if (WEEKLY(trigger)) return plan ? 'next7' : BACK.has(kind) ? 'last7' : 'week';
  return plan ? 'tomorrow' : 'today';
}
// 只說「晨間簡報」「週報」時，報告裡本來就該有的資料。天氣要連到外面的服務，沒說就不加，改成建議
const USUAL = [
  [R`專案|開發`, [{ kind: 'done' }, { kind: 'project' }]],
  [R`晨間|早報`, [{ kind: 'calendar', range: 'today' }, { kind: 'tasks', range: 'today' }], '沒有放天氣（要連到天氣服務查）。想看的話說「加上天氣」。'],
  [R`晚報|睡前`, [{ kind: 'done', range: 'today' }, { kind: 'calendar', range: 'tomorrow' }, { kind: 'tasks', range: 'tomorrow' }]],
  [R`日報`, [{ kind: 'done', range: 'today' }, { kind: 'tasks', range: 'today' }]],
  [R`計畫|規劃`, [{ kind: 'calendar' }, { kind: 'tasks', all: true }]],
  [R`週報|周報`, [{ kind: 'done' }, { kind: 'tasks', all: true }]],
  [R`月報|季報`, [{ kind: 'done' }, { kind: 'focus' }]],
  [R`購物清單`, [{ kind: 'tasks', all: true }]], [R`複習`, [{ kind: 'cards' }]], [R`攜帶|行前|準備`, [{ kind: 'calendar' }]],
  [R`changelog|更新說明|更新日誌|版本說明`, [{ kind: 'github', range: 'last7' }]]
];
function usual(b, plan) {
  const w = plan.works.find((x) => x.kind === 'report'); if (!w) return []; const hit = USUAL.find(([re]) => is(re, (w.topic || '') + w.word)); if (!hit) return [];
  if (hit[2]) b.note(hit[2]); return hit[1].map((s) => ({ ...s }));
}

// ---------- 還缺的資料變成問題 ----------
function askPlace(b, s, tail) {
  const a = b.root.answers;
  if (s.kind === 'github' && !s.repo) { s.repo = a.repo || ''; if (!s.repo) b.ask({ id: 'repo', text: '是哪一個 GitHub 專案？', input: 'text', hint: '寫成「擁有者/專案」，例如 chizu/app', options: [] }); }
  if (['rss', 'web'].includes(s.kind) && !s.url) { s.url = a.url || ''; if (!s.url) b.ask({ id: 'url', text: s.kind === 'rss' ? '是哪個網站的 RSS？' : '是哪個網址？', input: 'url', options: [] }); }
  if (s.kind === 'weather' && !b.ctx.place) { if (a.place) b.ctx.place = a.place; else b.ask({ id: 'place', text: '要看哪裡的天氣？', input: 'place', options: ['台北', '台中', '高雄'].map((x) => ({ label: x, value: x })) }); }
  if (s.kind === 'project') {
    const list = b.ctx.projects || [], named = list.find((p) => p.title && tail.includes(p.title)), id = named?.id || (a.project && a.project !== 'all' ? a.project : ''); if (id) { s.projectId = id; s.projectName = list.find((p) => p.id === id)?.title; }
    if (!id && !a.project && list.length > 1) b.ask({ id: 'project', text: '要看哪個專案？', options: [{ label: '全部專案', value: 'all', best: true }, ...list.slice(0, 4).map((p) => ({ label: p.title, value: p.id }))] });
  }
  return s;
}

// ---------- 條件 ----------
// 先確定有資料可以看（沒有就加一份），再放一個「如果」。連線檢查比較特別：連不上時走錯誤線，也要算成立
function gate(b, cond) {
  let ref = null;
  if (cond.need) { ref = b.parts.find((p) => p.of === cond.need.kind) || addSource(b, askPlace(b, { ...cond.need }, ''), { after: [] }); if (!ref) return null; }
  const after = [...new Set([...b.tail, ...(ref ? [ref.id] : [])])], id = b.add('logic.if', { id: 'check', name: `如果${cond.said}`.slice(0, 24), params: { conditions: { op: cond.op || 'and', rules: cond.rules(ref) } }, after });
  if (cond.broken && ref) { const web = b.node(ref.id); web.onError = { ...web.onError, mode: 'branch' }; }
  return { ref, yes: [`${id}:true`, ...(cond.broken && ref ? [`${ref.id}:error`] : [])], no: [`${id}:false`] };
}
const doing = (plan) => plan.outs.filter((o) => o.kind !== 'stop');
const idle = (plan) => !plan.works.length && !doing(plan).length;
const quiet = (plan) => plan.outs.some((o) => o.kind === 'stop') && idle(plan);             // 「就不用通知」
/** 條件成立時要做的那一小段：「提醒我帶傘」「建立待辦」。放在自己的分支上 */
function side(b, from, plan, ref) {
  const t = b.fork(from); if (ref) t.parts = [ref]; more(t, plan.sources, from);
  for (const w of tidyWorks(plan.works)) WORKS[w.kind]?.(t, w);
  deliver(t, doing(plan).length ? doing(plan) : [{ kind: 'notify' }]); return t;
}
function more(t, sources, from) { for (const s of sources) { const p = addSource(t, askPlace(t, { ...s }, ''), { after: from }); if (p && !t.parts.some((x) => x.id === p.id)) { t.parts = [p]; t.tail = [p.id]; } } }

// ---------- 主線 ----------
const ONLY_SAID = new Set(['subs', 'birthdays']);                                          // 這兩種沒說哪幾天時，用它們自己的預設（往前看幾天）比較有用
function gather(b, sources, trigger, plan, text) {
  const all = plan.works.some((w) => w.kind === 'dedupe'), word = plan.works.map((w) => (w.topic || '') + (w.word || '')).join(' '), subject = b.root.subject, skip = new Set(subject ? SAME[subject.kind] || [] : []);
  const move = plan.works.some((w) => w.kind === 'postpone');                                // 只移該做的那些，不能連下個月的也一起移
  for (const s0 of sources) {
    const s = { ...s0, said: !!s0.range || move, ...(move && s0.kind === 'tasks' && !s0.range && { range: 'today' }) };
    if (skip.has(s.kind) && !s.range) continue;                                          // 「完成任務時，把任務…」說的是同一個任務
    const p = addSource(b, askPlace(b, { ...s, range: s.range || (all || ONLY_SAID.has(s.kind) ? null : spanFor(s.kind, trigger, word)) }, text)); if (p && !b.parts.some((x) => x.id === p.id)) b.parts.push(p);
  }
  if (b.parts.length) b.tail = b.parts.map((p) => p.id);
}
// 沒說結果放哪：寫出來的東西存成筆記再通知；只是看資料就直接通知；已經動手做了（加標籤）就不吵
function usualOuts(b, works) {
  if (b.ext === 'srt') return [{ kind: 'file' }, { kind: 'notify' }];                      // 字幕要是檔案，播放器才讀得到
  if (b.sections.length || works.some((w) => ['report', 'tidy', 'analyze'].includes(w.kind))) return [{ kind: 'note' }, { kind: 'notify' }];
  if (b.did) return b.did.some((x) => ['待辦', '知識卡片'].includes(x)) ? [{ kind: 'notify' }] : [];
  if (b.kindly) return [{ kind: 'notify' }];
  return b.parts.length || b.root.subject ? [{ kind: 'notify' }] : [];
}
function readIfs(b, plan, sources) {
  const out = [];
  for (const i of plan.ifs) {
    if (i.order) { b.root.hints.push(`${tidy(i.text)}時，${i.orderText}`); continue; }
    const cond = readCondition(i.text, { subject: b.root.subject, main: sources[0] || null, range: i.range }), said = tidy(i.text);
    if (!cond) { b.note(`「${said}」這個條件我看不懂，先沒有放進去。可以換個說法，或到編輯器加一個「如果」。`); continue; }
    out.push({ ...cond, said, then: readPlan(sheet(i.then || '')), other: i.other ? readPlan(sheet(i.other)) : null });
  }
  return out;
}
/** 主線走完，回傳有沒有真的要做的事 */
function main(b, plan, trigger, text) {
  const subject = b.root.subject, given = plan.sources.length || subject ? plan.sources.slice() : usual(b, plan), pause = plan.ctl.wait && ['logic.wait', { id: 'wait', name: '等一下', params: { mode: 'for', minutes: plan.ctl.wait.minutes } }];
  let works = tidyWorks(plan.works), outs = doing(plan);
  if (works.some((w) => w.kind === 'dedupe') && !given.length) given.push({ kind: 'notes' }); if (works.some((w) => w.kind === 'dedupe')) b.ctx.wide = true;
  const sources = given.flatMap((s) => (s.kind === 'project' && works.length ? [{ ...s, kind: 'done' }, s] : [s])), ifs = readIfs(b, plan, given);
  if (pause && !works.length) b.then(...pause);
  gather(b, sources, trigger, plan, text);
  for (const c of ifs) {
    if (quiet(c.then)) { const g = gate(b, { ...c, said: c.said.replace(/^沒有?/, '有').replace(/^(?!有)/, '不是'), rules: (ref) => flip(c.rules(ref)) || c.rules(ref) }); if (g) { b.tail = g.yes; if (!b.parts.length && g.ref) b.parts = [g.ref]; } continue; }   // 「沒有行程就不用通知」＝有行程才往下
    const g = gate(b, c); if (!g) { b.note(`「${c.said}」需要的資料這台裝置拿不到，先沒有放進去。`); continue; }
    if (c.need?.kind === 'web') { b.title = '網站檢查'; b.alert = hostOf(g.ref?.url); }
    if (idle({ works, outs }) && !idle(c.then)) { works = tidyWorks(c.then.works); outs = doing(c.then); b.tail = g.yes; if (!b.parts.length && g.ref) b.parts = [g.ref]; more(b, c.then.sources, g.yes); }   // 沒別的事要做：條件後面那件就是主線
    else if (!idle(c.then)) side(b, g.yes, c.then, g.ref);
    if (c.other && !idle(c.other)) side(b, g.no, c.other, g.ref);
  }
  if (!works.length && !given.length && !subject && !ifs.length && is(CRAFT, tidy(plan.left))) { works = [{ kind: 'craft', text: tidy(plan.left) }]; plan.left = ''; }
  for (const w of works) WORKS[w.kind]?.(b, w);
  if (subject?.kind === 'file' && !b.source && !works.length && outs.some((o) => ['note', 'append', 'mail', 'service'].includes(o.kind))) { const t = readFile(b); if (t) b.sections.push({ title: '內容', text: t }); }
  const mute = plan.outs.some((o) => o.mute);                                              // 「不要通知我」：預設的通知也不放
  b.outs = outs.length ? outs : usualOuts(b, works).filter((o) => !mute || o.kind !== 'notify'); if (plan.ctl.approve && b.outs.some((o) => o.kind !== 'notify')) review(b); if (pause && works.length) b.then(...pause);
  return deliver(b, b.outs).length > 0 || b.root.nodes.some((n) => n.type === 'notification.send');
}
const CRAFT = R`^(?:請|麻煩)?(?:幫我|幫忙|替我)?(?:寫|想|擬|編|列|生成|產生|設計|規劃|推薦|出|給我)(?:出|成|一下)?[一兩三四五六七八九十幾\d]*[個首篇段則句條份封張題道些]`;
const hostOf = (url) => { try { return new URL(url).host; } catch { return '網站'; } };
function review(b) {
  const what = b.title || (b.parts.length === 1 ? b.parts[0].label : '內容'), id = b.then('user.approval', { id: 'approval', name: '先給你看過', params: { title: `${what}這樣可以嗎？`, show: contentOf(b), allowEdit: true } });
  if (id) { b.tail = [`${id}:approved`]; if (b.sections.length || b.parts.length) b.sections = [{ title: what, text: `{{${id}.value}}` }]; }
}

// ---------- 什麼時候跑 ----------
const WHEN = [{ label: '我按的時候', value: 'manual', best: true }, { label: '每天早上 7:00', value: 'daily' }, { label: '每週五 17:00', value: 'weekly' }];
const FIXED = { manual: { type: 'manual' }, daily: { type: 'repeat', every: 'day', time: '07:00' }, weekly: { type: 'repeat', every: 'week', days: [5], time: '17:00' } };
const Q_URL = { id: 'url', text: '是哪個網站的 RSS？', input: 'url', options: [] }, Q_REPO = { id: 'repo', text: '是哪一個 GitHub 專案？', input: 'text', hint: '寫成「擁有者/專案」，例如 chizu/app', options: [] };
function whenOf(sh, w, ctx, nightly, b) {
  const a = b.root.answers;
  if (!w) {
    const own = a.when && !FIXED[a.when] ? readWhen(String(a.when), ctx) : null; if (own) return own.trigger;
    if (!a.when) b.ask({ id: 'when', text: '要什麼時候執行？', input: 'text', hint: '也可以自己寫，例如「每週一早上九點」', options: WHEN }); return { ...(FIXED[a.when] || FIXED.manual) };
  }
  const said = tidy(sh.raw.slice(...w.cut)), q = askWhen(w.ask, said && said.length < 15 ? said : w.said, { nightly }), v = q && readAnswer(q, a[q.id]); if (q && v == null) b.ask(q);
  return fill(q ? answerWhen(w.trigger, w.ask, v ?? bestOf(q), ctx) : { ...w.trigger }, w, b);
}
// 觸發器自己還缺的：哪個網站、哪個專案、哪個信箱、地點在哪
function fill(t, w, b) {
  const a = b.root.answers;
  if (t.type === 'rss' && !t.url && !(t.url = a.url || '')) b.ask(Q_URL);
  if (t.type === 'github' && !t.repo && !(t.repo = a.repo || '')) b.ask(Q_REPO);
  if (t.type === 'mail' && !t.connection) { const box = (b.ctx.connections || []).filter((c) => c.mail); t.connection = a.mailbox || (box.length === 1 ? box[0].id : ''); if (!t.connection && box.length) b.ask({ id: 'mailbox', text: '要看哪個信箱？', options: box.map((c, i) => ({ label: c.name, value: c.id, best: !i })) }); else if (!t.connection) b.note('還沒連上信箱。按「連接信箱」就可以連，連好會自動選上。'); }
  if (t.type === 'github' && !t.connection) t.connection = (b.ctx.connections || []).find((c) => c.service === 'github')?.id || '';
  if (t.type === 'location' && !t.lat) { t.place = w.place || t.place || ''; const [lat, lng] = String(a.spot || '').split(',').map(Number); if (Number.isFinite(lat) && Number.isFinite(lng) && a.spot) Object.assign(t, { lat, lng, radius: t.radius || 200 }); else b.ask({ id: 'spot', text: `「${t.place || '那個地方'}」在哪裡？`, input: 'spot', options: [] }); }
  return t;
}
// 答案可能是選項的值，也可能是自己打的「晚上九點半」
function readAnswer(q, v) {
  if (v == null || v === '') return null; if (q.options.some((o) => String(o.value) === String(v)) || /^\d{1,2}:\d{2}$/.test(v)) return v; const named = q.options.find((o) => o.label === v); if (named) return named.value;
  const w = q.input === 'time' && readWhen(`每天${v}`, { now: '2026-01-01T00:00:00+08:00', tz: 'Asia/Taipei' }); return w && w.trigger.time && !w.ask ? w.trigger.time : null;
}

// ---------- 收尾：名字、分類、執行方式、保護 ----------
const OFTEN = (t) => (t.type !== 'repeat' ? '' : t.every === 'month' ? '每月' : t.every === 'week' ? ((t.days || []).join() === '1,2,3,4,5' ? '平日' : (t.days || []).join() === '6,7' ? '週末' : '每週') : '每日');
// 「晨間整理」比「每日行程、天氣、待辦整理」好念
const moment = (t) => (OFTEN(t) !== '每日' || !t.time || t.time < '04:30' || (t.time >= '10:30' && t.time < '19:00') ? OFTEN(t) : t.time < '10:30' ? '晨間' : '晚間');
const FILE = { video: '影片', audio: '錄音', image: '圖片', pdf: '文件', doc: '文件' };
const ABOUT = { 'note.created': '新筆記', 'note.updated': '筆記修改', mail: '信件', rss: '新文章', github: 'GitHub ', 'task.created': '新待辦', 'task.done': '完成待辦', 'task.due': '待辦到期', 'event.start': '行程', 'event.end': '結束後', 'event.done': '完成日程', 'record.changed': '資料變動', webhook: '外部通知' };
const spaced = (s) => s.replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2').replace(/\s+/g, ' ').trim();
function nameFor(b, trigger, rest) {
  const often = OFTEN(trigger), say = b.outs?.find((o) => o.say)?.say || b.root.nodes.find((n) => n.name?.startsWith('提醒我'))?.name.slice(3), what = b.title || b.did?.join('與') || '';
  if (b.alert) return spaced(`${b.alert} 檢查`); if (say) return `提醒我${say}`.slice(0, 20);
  const about = trigger.type === 'file.added' ? FILE[trigger.types?.[0]] || '檔案' : ABOUT[trigger.type] || '';
  if (what) return spaced(is(R`^(?:下|這|本|上)[週個]|^[日週月季早晚]報`, what) ? what : `${often || about}${what}`).slice(0, 24);
  const list = [...new Set(b.parts.map((p) => p.short))];
  if (list.length > 2) return `${moment(trigger)}整理`; if (list.length) return spaced(`${often}${list.join('與')}${b.outs?.some((o) => o.kind === 'notify') && !b.sections.length && !b.made ? '提醒' : '整理'}`).slice(0, 24);
  const short = tidy(rest).replace(/^(?:每次|每當|當|請|幫我|自動|就|再|先|\s)+/, '').replace(/^(?:提醒|通知)(?:一下)?我?$/, '提醒').replace(/^把.+?(?=[加記寫存放]到)/, '').replace(/^(?:存|做|建立|留)一[份個次](?=快照|備份)/, ''); return spaced(`${about || often}${about && !short ? '提醒' : short}`).slice(0, 22) || '新的自動化';
}
const GROUPS = [['資料同步', /backup|snapshot|service\.(webdav|s3|dropbox|gdrive|onedrive|obsidian)/, 'hard-drive'], ['影音創作', /audio|video|image/, 'film'], ['開發', /github|http\.request/, 'git-branch'], ['學習計畫', /quiz|cards/, 'graduation-cap']];
const ICONS = [[/晨間|早報/, 'sun'], [/晚|睡前/, 'moon'], [/計畫|週|月/, 'calendar-days'], [/生日/, 'cake'], [/天氣|傘/, 'cloud-sun'], [/訂閱|花費|帳/, 'receipt'], [/信件/, 'mail'], [/文章/, 'rss'], [/標籤/, 'tags'], [/待辦|任務/, 'list-checks'], [/行程|日程/, 'calendar-days'], [/筆記/, 'notebook-text']];
function lookOf(b, title, trigger) {
  const types = `${trigger.type} ${b.root.nodes.map((n) => n.type).join(' ')}`, hit = GROUPS.find(([, re]) => re.test(types)), notes = /^note\.|notes\./.test(types);
  return { group: hit ? hit[0] : notes ? '知識管理' : '生活管理', icon: hit && hit[0] !== '學習計畫' ? hit[2] : ICONS.find(([re]) => re.test(title))?.[1] || hit?.[2] || (b.outs?.some((o) => o.kind === 'notify') ? 'bell' : 'workflow') };
}
const OUTSIDE = /^(service\.|mail\.|mcp\.)/, CHANGES = /^(note\.(tag|append)|task\.update|record\.save)/;
function finish(b, { text, trigger, plan, rest }) {
  const { ctl } = plan, nodes = b.root.nodes, title = nameFor(b, trigger, rest), look = lookOf(b, title, trigger);
  for (const n of nodes) {
    if (ctl.retries && (OUTSIDE.test(n.type) || /^(ai\.|http|weather|rss|backup)/.test(n.type))) n.onError.retries = ctl.retries;
    if (ctl.onFail === 'skip' && n.onError.mode === 'stop') n.onError.mode = 'skip';
  }
  const guard = { ...trigger.guard, ...(ctl.perDay && { perDay: ctl.perDay }), ...(ctl.gap && { minGapMinutes: ctl.gap }) };
  // 只通知、備份，或只在芝芝裡新增東西的，不必每次都停下來問；會改到現有資料、會送到外面的先確認
  const mode = ctl.mode || (isCalm(b.outs || [], b) || nodes.every((n) => !OUTSIDE.test(n.type) && !CHANGES.test(n.type)) ? 'auto' : 'approval');
  return layout(blankFlow({ title, desc: tidy(text).slice(0, 140), icon: look.icon, tags: [look.group], trigger: { ...trigger, ...(Object.keys(guard).length && { guard }) }, nodes, executionMode: trigger.type === 'manual' && mode === 'auto' ? 'manual' : mode }));
}

/** text → { flow, questions, notes, known }。answers 是之前問題的答案；ctx 見 generate.mjs 的 context()。known＝有沒有看懂要做什麼 */
export function buildFlow(text, ctx, answers = {}) {
  const sh = sheet(text), w = readWhen(sh, ctx), b = bench({ ...ctx }); b.root.answers = answers; for (const n of w?.notes || []) b.note(n);
  const rest = sheet(w ? sh.raw.slice(0, w.cut[0]) + ' ' + sh.raw.slice(w.cut[1]) : sh.raw).raw; if (w) { strike(sh, ...w.cut); if (w.also) strike(sh, ...w.also); }
  const off = w ? offDays(sh) : [], spot = placeIn(sh); if (spot) b.ctx.place = spot; const plan = readPlan(sh), trigger = without(whenOf(sh, w, b.ctx, plan.outs.some((o) => ['backup', 'snapshot'].includes(o.kind)), b), off);
  b.root.subject = subjectOf(trigger); b.root.types = trigger.types; b.root.often = moment(trigger); if (plan.ctl.limit) b.ctx.limit = plan.ctl.limit; if (WEEKLY(trigger)) b.ctx.span = 7; if (trigger.type === 'event.end') b.title = '整理';
  const known = main(b, plan, trigger, text), lost = known ? missed(plan.left) : []; if (lost.length) b.note(`${lost.map((x) => `「${x}」`).join('、')}這部分我沒有排進去。可以換個說法，或到編輯器加。`);
  return { flow: finish(b, { text, trigger, plan, rest }), questions: b.root.asks, notes: b.root.notes, known, plan };
}

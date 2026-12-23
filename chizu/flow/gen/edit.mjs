// 用一句話改流程，不用模型就能做的部分：改時間、加資料、拿掉、先給我看、重試、換地方放、加條件、寫短一點。
// 每認出一件事就改一次、寫一句「改了什麼」；剩下看不懂的字交回去（left），由 generate.mjs 決定要不要請模型改。
import { removeNodes, parseDep, TRIGGER, upstream, isContainer } from '../model.mjs';
import { portsOf } from '../registry.mjs';
import { whenText } from './explain.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { G, R, NAME, LENGTH, minutes, sheet, strike, take, find, tidy, spanText } from './words.mjs';
import { readWhen, setTime, offDays, without } from './when.mjs';
import { readPlan, readControls, readIfs, langOf, placeIn, noRange } from './plan.mjs';
import { readCondition, flip } from './cond.mjs';
import { sourceSpec, partOf, RANGE_NAME, subjectOf } from './steps.mjs';
import { bench } from './bench.mjs';
import { WORKS } from './works.mjs';
import { deliver, addSource } from './outs.mjs';

// ---------- 認出流程裡已經有的東西 ----------
const KIND = { 'calendar.get_events': 'calendar', 'calendar.free_slots': 'slots', 'tasks.get_pending': 'tasks', 'tasks.done': 'done', 'weather.forecast': 'weather', 'people.birthdays': 'birthdays', 'subs.renewals': 'subs', 'cards.due': 'cards', 'habits.today': 'habits', 'ledger.summary': 'ledger', 'focus.stats': 'focus', 'storage.report': 'storage', 'notes.search': 'notes', 'rss.read': 'rss', 'http.request': 'web', 'file.list': 'files' };
const kindOf = (n) => KIND[n.type] || (n.type.startsWith('service.github.list') ? 'github' : null);
const LIKE = { overdue: 'tasks', project: 'tasks', ideas: 'notes', orphans: 'notes' };                      // 說法不同，其實是同一種節點
const OUT = { note: /^note\.create$/, append: /^note\.append$/, notify: /^notification\.send$/, mail: /^mail\.|gmail\.(send|create)/, task: /^task\.create$/, event: /^event\.create$/, backup: /^backup\.run$/, snapshot: /^snapshot/, file: /^file\.write$/, inbox: /^inbox\.add$/, record: /^record\.save$/, service: /^service\..*\.(send|create|write|append)/ };
const outKind = (n) => Object.keys(OUT).find((k) => OUT[k].test(n.type)) || null;
const BODY = { note: 'content', append: 'content', notify: 'body', mail: 'body', inbox: 'text', file: 'content', service: ['content', 'text', 'message'] };
const bodyKey = (n) => { const k = BODY[outKind(n)]; return Array.isArray(k) ? k.find((x) => typeof n.params[x] === 'string') : k; };
const WRITER = /^ai\.(generate|summarize|translate|agent)$/;
const label = (s, ctx) => sourceSpec(s, ctx)?.label || '這份資料';

/** 把現有的流程放上工作台，後面才能用生成時的同一套積木往上加 */
function open(flow, ctx) {
  const b = bench({ ...ctx }), nodes = structuredClone(flow.nodes); nodes.forEach((n) => b.free(n.id)); b.root.nodes.push(...nodes); b.root.subject = subjectOf(flow.trigger); b.root.types = flow.trigger.types; b.title = '';
  b.parts = nodes.filter(kindOf).map((n) => { const spec = sourceSpec({ kind: kindOf(n), range: n.params.range }, ctx); return spec && { ...partOf(spec, n.id), of: kindOf(n), id: n.id, url: n.params.url }; }).filter(Boolean);
  const outs = nodes.filter((n) => outKind(n) && !n.parent), lead = outs.find((n) => outKind(n) !== 'notify') || outs[0], used = new Set(nodes.flatMap((n) => n.dependsOn.map((d) => parseDep(d).id)));
  b.tail = lead ? lead.dependsOn.slice() : nodes.filter((n) => !used.has(n.id) && !n.parent).map((n) => n.id); b.made = nodes.find((n) => n.type === 'note.create')?.id || null;
  const text = lead && bodyKey(lead) ? lead.params[bodyKey(lead)] : ''; if (text) b.sections = [{ title: '內容', text }];
  return { b, nodes: b.root.nodes, outs, lead, text, writer: nodes.find((n) => WRITER.test(n.type) && !n.parent) };
}
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
/** 最後面：還沒有下一步的那幾步。有好幾個出口的（條件、確認）接第一個出口；停止的後面不能再接 */
function ends(nodes) {
  const top = nodes.filter((n) => !n.parent && n.type !== 'logic.stop'), used = new Set(top.flatMap((n) => n.dependsOn.map((d) => parseDep(d).id)));
  return top.filter((n) => !used.has(n.id)).map((n) => { const p = isContainer(n) ? null : portsOf(n)[0]?.id; return p && p !== 'out' ? `${n.id}:${p}` : n.id; });
}
const LAST = G`(?:在|到)?(?:流程|整條)?(?:的)?最後(?:面|一步)?(?:的?後面)?(?:再|要|還要|請)?(?:加上?|接上?|補上?|多)?(?:一個?步驟?|一步)?|(?:全部|都|整條)?(?:做完|完成|跑完|結束)(?:之?後|以後)(?:再)?(?:加上?|接上?)?(?:一個?步驟?|一步)?`;

// ---------- 各種改法：改得到就回傳一句話 ----------
function retime(e, sh, ctx) {
  const t = e.flow.trigger, clock = t.time || '', move = take(sh, G`(提早|提前|早一?點?|延後|晚一?點?|往後)\s*${LENGTH}`);
  if (move && clock) { const n = minutes(move.m[2], move.m[3]) * (R`提|早`.test(move.m[1]) ? -1 : 1), [h, m] = clock.split(':').map(Number), at = ((h * 60 + m + n) % 1440 + 1440) % 1440; return apply(e, setTime(t, `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`)); }
  if (move && t.beforeMinutes != null) return apply(e, { ...t, beforeMinutes: Math.max(0, t.beforeMinutes + minutes(move.m[2], move.m[3]) * (R`提|早`.test(move.m[1]) ? 1 : -1)) });
  return days(e, sh) || rest(e, sh, ctx);
}
function days(e, sh) { const t = e.flow.trigger, next = without(t, offDays(sh)); return next === t ? '' : apply(e, next); }
function rest(e, sh, ctx) {
  const t = e.flow.trigger, clock = t.time || '';
  const w = readWhen(sh, ctx), own = w && !(w.trigger.type === 'once' && t.type !== 'once') && w.trigger.type !== 'manual';
  if (own) {
    strike(sh, ...w.cut); if (w.also) strike(sh, ...w.also); let next = w.trigger; const half = w.ask?.kind === 'half' && w.ask.times.find((x) => (x >= '12:00') === (clock >= '12:00'));
    if (half) next = setTime(next, half); else if (w.ask?.kind === 'time' && clock) next = setTime(next, clock); return apply(e, { ...next, guard: t.guard });
  }
  if (w?.trigger.type === 'manual' || take(sh, G`改(?:成|為)?手動|手動(?:執行|就好)`)) { if (w) strike(sh, ...w.cut); return apply(e, { type: 'manual', guard: t.guard }); }
  // 只說「八點」：和原本同一個半天
  const only = find(sh, G`(?:改(?:到|成|為)?|換(?:到|成)?|調(?:到|成)?|時間)?\s*((?:早上|上午|中午|下午|傍晚|晚上|凌晨|半夜)?\s*(?:\d{1,2}\s*[:：]\s*\d{2}|(?:\d{1,2}|[一二兩三四五六七八九十]{1,3})\s*[點点](?:半|\s*(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*分?)?))`); if (!only || !t.time) return '';
  const got = parseWhen(only.raw(1), ctx)?.time; if (!got) return ''; strike(sh, only.at, only.end); const plain = !/[早上中下傍晚凌半]午?/.test(only.raw(1).replace(/半$/, '')) && !/^\s*(?:1[3-9]|2\d|0)/.test(only.raw(1)), h = +got.slice(0, 2);
  return apply(e, setTime(t, plain && h < 12 && clock >= '12:00' ? `${h + 12}${got.slice(2)}` : plain && h >= 12 && h < 24 && clock < '12:00' && h - 12 > 4 ? `${String(h - 12).padStart(2, '0')}${got.slice(2)}` : got));
}
function apply(e, trigger) { e.flow = { ...e.flow, trigger: { ...e.flow.trigger, ...Object.fromEntries(Object.keys(e.flow.trigger).filter((k) => !['x', 'y', 'guard'].includes(k)).map((k) => [k, undefined])), ...trigger, guard: { ...e.flow.trigger.guard, ...trigger.guard } } }; return e.flow.trigger.type === 'manual' ? '改成你按的時候才執行' : `改成${whenText(e.flow.trigger)}執行`.replace(/(\d)執行$/, '$1 執行'); }

function control(e, sh) {
  const say = [], skip = take(sh, G`(?:不用|不必|不要)(?:再)?先?(?:給我看|問我|確認)(?:過)?|直接(?:存|寄|做)(?:就好)?`), c = readControls(sh), f = e.flow;
  if (skip) { const gate = f.nodes.filter((n) => n.type === 'user.approval'); for (const g of gate) e.flow = removeNodes(swap(e.flow, `{{${g.id}.value}}`, g.params.show || ''), [g.id]); if (gate.length || f.executionMode === 'approval') { e.flow = { ...e.flow, executionMode: 'auto' }; say.push('不先問你，直接執行'); } }
  else if (c.mode) { e.flow = { ...e.flow, executionMode: c.mode }; say.push(c.mode === 'draft' ? '只產生草稿' : '完全自動執行'); }
  if (c.approve) say.push(approve(e));
  if (c.retries) { e.flow = { ...e.flow, nodes: e.flow.nodes.map((n) => (/^(logic|user|error|data)\./.test(n.type) ? n : { ...n, onError: { ...n.onError, retries: c.retries } })) }; say.push(`失敗時自動重試 ${c.retries} 次`); }
  if (c.onFail === 'skip') { e.flow = { ...e.flow, nodes: e.flow.nodes.map((n) => (n.onError.mode === 'stop' ? { ...n, onError: { ...n.onError, mode: 'skip' } } : n)) }; say.push('有一步失敗就略過，繼續往下'); }
  if (c.onFail === 'notify') { e.flow = { ...e.flow, errorPolicy: 'stop_and_notify' }; say.push('失敗時停下來通知你'); }
  if (c.perDay) { e.flow = guard(e.flow, { perDay: c.perDay }); say.push(`一天最多 ${c.perDay} 次`); } if (c.gap) { e.flow = guard(e.flow, { minGapMinutes: c.gap }); say.push(`至少隔 ${spanText(c.gap)}`); }
  if (c.limit) { const n = f.nodes.find((x) => kindOf(x) && 'limit' in x.params); if (n) { e.flow = patch(e.flow, n.id, { limit: c.limit }); say.push(`只看 ${c.limit} 筆`); } }
  return say.filter(Boolean);
}
const guard = (flow, g) => ({ ...flow, trigger: { ...flow.trigger, guard: { ...flow.trigger.guard, ...g } } });
const patch = (flow, id, params, more) => ({ ...flow, nodes: flow.nodes.map((n) => (n.id === id ? { ...n, ...more, params: { ...n.params, ...params } } : n)) });
/** 把某段內容換成另一段：只換放內容的欄位 */
const swap = (flow, from, to) => (from ? { ...flow, nodes: flow.nodes.map((n) => ({ ...n, params: Object.fromEntries(Object.entries(n.params).map(([k, v]) => [k, typeof v === 'string' ? v.split(from).join(to) : v])) })) } : flow);

// 在「放結果」的步驟前面插一步：先給你看、再翻譯、再濃縮。後面用到的內容一起換成新的
function insert(e, ctx, type, opt, expr, port) {
  const o = open(e.flow, ctx), { b, outs, text } = o; if (!outs.length || !text) return null; const before = b.tail.slice(), id = b.add(type, { ...opt(text), after: before }); if (!id) return null;
  for (const n of outs) { if (same(n.dependsOn, before)) n.dependsOn = [port ? `${id}:${port}` : id]; const k = bodyKey(n); if (k && n.params[k] === text) n.params[k] = expr(id); }
  e.flow = { ...e.flow, nodes: b.root.nodes }; return id;
}
function approve(e) {
  if (e.flow.nodes.some((n) => n.type === 'user.approval')) return '本來就會先給你看';
  const id = insert(e, {}, 'user.approval', (show) => ({ id: 'approval', name: '先給你看過', params: { title: `${e.flow.title.replace(/^每[日週月]/, '')}這樣可以嗎？`, show, allowEdit: true } }), (x) => `{{${x}.value}}`, 'approved');
  if (!id) { e.flow = { ...e.flow, executionMode: 'approval' }; return '動手之前先給你看過'; } return '先給你看過，同意才往下做';
}

// ---------- 拿掉 ----------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 拿掉一份資料之後，把內容、提示詞、通知裡提到它的地方也清乾淨 */
function forget(flow, id, name) {
  const ref = `\\{\\{\\s*${esc(id)}\\b[^}]*\\}\\}`, steps = [[new RegExp(`【[^】\\n]*】\\n${ref}\\n*`, 'g'), ''], [new RegExp(`(^|、)${ref} ?[^\\n、{}]{0,8}(?=、|$)`, 'g'), ''], [new RegExp(ref, 'g'), '']], drop = name && new RegExp(`${esc(name)}、|、${esc(name)}`);
  const clean = (v) => { let s = v; for (const [re, to] of steps) s = s.replace(re, to); return s === v ? s : s.replace(/^[、\s]+|[、\s]+$/g, '').replace(/\n{3,}/g, '\n\n').replace(/^【[^】\n]*】\n([\s\S]*)$/, (all, rest) => (rest.includes('【') ? all : rest)); };
  return { ...flow, nodes: flow.nodes.map((n) => ({ ...n, params: Object.fromEntries(Object.entries(n.params).map(([k, v]) => [k, typeof v !== 'string' ? v : k === 'prompt' && drop ? v.replace(drop, '') : clean(v)])) })) };
}
function drop(e, plan, ctx) {
  const say = [], f = () => e.flow;
  for (const s of plan.sources) {
    const kind = LIKE[s.kind] || s.kind, gone = f().nodes.filter((n) => kindOf(n) === kind); if (!gone.length) continue;
    if (f().nodes.filter(kindOf).length === gone.length && !subjectOf(f().trigger)) { e.notes.push(`拿掉${label(s, ctx)}就沒有資料可以整理了，先留著。`); continue; }
    for (const n of gone) { const spec = sourceSpec({ kind, range: n.params.range }, ctx); e.flow = forget(removeNodes(f(), [n.id], { heal: true }), n.id, spec?.label); } say.push(`拿掉${sourceSpec({ kind }, ctx)?.label.replace(/^今天的/, '') || '這份資料'}`);
  }
  for (const o of plan.outs) {
    const kind = o.kind === 'stop' ? (o.mute ? 'notify' : null) : o.kind, gone = f().nodes.filter((n) => outKind(n) === kind); if (!kind || !gone.length) continue;
    const { text } = open(f(), ctx), left = f().nodes.filter((n) => outKind(n) && !gone.includes(n)); if (!left.length) { e.notes.push('這是唯一會留下結果的一步，拿掉就什麼都看不到了，先留著。'); continue; }
    const ids = gone.map((n) => n.id); e.flow = removeNodes(f(), ids); if (kind === 'note') e.flow = { ...f(), nodes: f().nodes.map((n) => (n.type === 'notification.send' ? { ...n, params: { ...n.params, body: text || n.params.body, open: '' } } : n)) };
    for (const id of ids) e.flow = forget(f(), id); say.push({ notify: '不通知你', note: '不存成筆記', mail: '不寄信', backup: '不備份', task: '不建立待辦' }[kind] || `拿掉「${gone[0].name}」`);
  }
  for (const w of plan.works) { const re = { tags: /note\.tag|extract/, translate: /translate/, summary: /summarize/, quiz: /quiz/, related: /note\.append|notes\.(similar|search)/, todos: /task\.create|extract/ }[w.kind], gone = re ? f().nodes.filter((n) => re.test(n.type)) : []; if (gone.length && gone.length === f().nodes.length) e.notes.push('拿掉就沒有步驟了，先留著。'); else if (gone.length) { e.flow = removeNodes(f(), gone.map((n) => n.id)); for (const n of gone) e.flow = forget(f(), n.id); say.push(`拿掉「${gone[0].name}」`); } }
  return say;
}

// ---------- 加上 ----------
function addData(e, s, ctx) {
  const kind = LIKE[s.kind] || s.kind, has = e.flow.nodes.find((n) => kindOf(n) === kind);
  if (has) { const spec = sourceSpec({ ...s, range: s.range || has.params.range }, ctx); if (!s.range || !spec || same2(spec.params, has.params)) return `本來就有${label(s, ctx)}`; e.flow = patch(e.flow, has.id, spec.params, { name: spec.name }); return `改看${RANGE_NAME[s.range]}的${spec.label.replace(/^(?:今天|明天|這週|這個月|上個月|接下來 7 天|過去 7 天)的/, '')}`; }
  const { b, nodes, writer, outs } = open(e.flow, ctx), first = nodes.find((n) => kindOf(n) && !n.parent), p = addSource(b, { ...s, range: s.range || (/week|next7/.test(first?.params.range || '') ? first.params.range : 'today') }, { after: first ? first.dependsOn.slice() : [] }); if (!p) return '';
  const block = `【${p.label}】\n${p.text}`, join = (v) => (!v ? p.text : /^\{\{[^}]*\}\}$/.test(v.trim()) && first ? `【${sourceSpec({ kind: kindOf(first), range: first.params.range }, ctx)?.label || '資料'}】\n${v}\n\n${block}` : `${v}\n\n${block}`), hang = (n) => { n.dependsOn = [...new Set([...n.dependsOn.filter((d) => d !== TRIGGER), p.id])]; };
  if (writer) { writer.params.input = join(writer.params.input); if (typeof writer.params.prompt === 'string') writer.params.prompt = writer.params.prompt.replace(/^把([^，,。\n]{1,80}?)(?=寫成|整理成|排成|合併成|列出)/, (m, a) => `把${a}、${p.label}`); hang(writer); }
  else for (const n of outs) { const k = bodyKey(n); if (k && /\{\{/.test(n.params[k] || '') && !upstreamHas(nodes, n, outs)) { n.params[k] = join(n.params[k]); hang(n); } }
  e.flow = { ...e.flow, nodes: b.root.nodes }; if (p.of === 'weather' && !ctx.place) e.notes.push('要看哪裡的天氣？到「查今天的天氣」那一步填上地點。'); return `加上${p.label}`;
}
const upstreamHas = (nodes, n, outs) => { const up = upstream({ nodes }, n.id); return outs.some((o) => o !== n && up.includes(o.id)); };
const same2 = (a, b) => ['range', 'scope', 'days', 'query', 'url'].every((k) => (a[k] ?? '') === (b[k] ?? ''));
function addOut(e, o, ctx) {
  const f = e.flow, has = f.nodes.find((n) => outKind(n) === o.kind);
  if (has && o.kind === 'note') { const folder = (ctx.folders || []).find((x) => x.title === o.folder); if (o.folder && !folder) { e.notes.push(`找不到「${o.folder}」這個資料夾。`); return ''; } if (!folder) return '本來就會存成筆記'; e.flow = patch(f, has.id, { folderId: folder.id }); return `存到「${folder.title}」資料夾`; }
  if (has && o.kind === 'mail' && o.to) { e.flow = patch(f, has.id, { to: o.to }); return `改寄到 ${o.to}`; }
  if (has && o.kind === 'notify') { if (o.voice || o.system) { e.flow = patch(f, has.id, { channel: o.voice ? 'voice' : 'system' }, { name: o.voice ? '唸給我聽' : has.name }); return o.voice ? '改成唸給你聽' : '改用系統通知'; } if (!o.say) return '本來就會通知你'; }
  const { b, text } = open(f, ctx); if (!text && o.kind !== 'notify' && !b.root.subject) b.sections = []; b.title = f.title.replace(/^每[日週月]/, ''); if (o.kind !== 'notify') b.made = null; else if (b.made) b.tail = [b.made]; if (e.last) b.tail = ends(b.root.nodes);
  const made = deliver(b, [o]); if (!made.length) return ''; e.notes.push(...b.root.notes); e.flow = { ...f, nodes: b.root.nodes, executionMode: ['mail', 'service'].includes(o.kind) && f.executionMode === 'auto' ? 'approval' : f.executionMode };
  return `加上「${b.node(made[0]).name}」`;
}
function addWork(e, w, ctx) {
  if (w.kind === 'translate') { const to = langOf(w.word || '') || 'en'; return insert(e, ctx, 'ai.translate', (input) => ({ id: 'translation', name: `翻成${w.word || '英文'}`, params: { input, to } }), (id) => `{{${id}.text}}`) ? `存之前先翻成${w.word || '英文'}` : ''; }
  if (w.kind === 'summary') return e.flow.nodes.some((n) => n.type === 'ai.summarize') ? '本來就會抓重點' : insert(e, ctx, 'ai.summarize', (input) => ({ id: 'summary', name: '抓出重點', params: { input, length: 'points' } }), (id) => `{{${id}.text}}`) ? '先抓出重點再放' : '';
  if (!['todos', 'tags', 'quiz', 'cards', 'facts', 'related', 'classify'].includes(w.kind)) return '';
  const { b, lead, text } = open(e.flow, ctx), n0 = b.root.nodes.length; b.sections = []; b.source = text || b.root.subject?.text || ''; if (!b.source) return ''; WORKS[w.kind](b, w); const added = b.sections.slice(); deliver(b, []);
  if (added.length && lead && bodyKey(lead)) { lead.params[bodyKey(lead)] = [text, ...added.map((s) => `## ${s.title}\n${s.text}`)].join('\n\n'); lead.dependsOn = [...new Set([...lead.dependsOn, ...b.tail])]; }
  e.notes.push(...b.root.notes); if (b.root.nodes.length === n0) return ''; e.flow = { ...e.flow, nodes: b.root.nodes }; return `加上「${b.root.nodes[n0].name}」`;
}
// 「有行程才通知我」：條件只擋它說的那件事；「沒有行程就不要跑」：擋住資料之後的每一步
function addIf(e, i, ctx) {
  const { b, nodes, outs } = open(e.flow, ctx), cond = readCondition(i.text, { subject: b.root.subject, main: b.parts[0] ? { kind: b.parts[0].of } : null, range: i.range }); if (!cond) return '';
  const then = readPlan(sheet(i.then || '')), stops = then.outs.some((o) => o.kind === 'stop'); let ref = null; if (cond.need) { ref = b.parts.find((p) => p.of === cond.need.kind) || addSource(b, { ...cond.need }, { after: [] }); if (!ref) return ''; }
  const rules = stops ? flip(cond.rules(ref)) || cond.rules(ref) : cond.rules(ref), kinds = then.outs.filter((o) => o.kind !== 'stop').map((o) => o.kind), mute = then.outs.some((o) => o.mute), aim = outs.filter((n) => (mute ? outKind(n) === 'notify' : !kinds.length || kinds.includes(outKind(n))));
  const all = !kinds.length && !mute, held = all ? nodes.filter((n) => !kindOf(n) && !n.parent && n.dependsOn.every((d) => kindOf(nodes.find((x) => x.id === parseDep(d).id) || { type: '' }))) : aim; if (!held.length) return '';
  const after = all ? [...new Set([...held.flatMap((n) => n.dependsOn), ...(ref ? [ref.id] : [])])] : [...new Set([...held[0].dependsOn, ...(ref ? [ref.id] : [])])];
  const id = b.add('logic.if', { id: 'check', name: `如果${stops ? tidy(i.text).replace(/^沒有?/, '有') : tidy(i.text)}`.slice(0, 24), params: { conditions: { op: 'and', rules } }, after }); for (const n of held) n.dependsOn = [`${id}:true`];
  e.flow = { ...e.flow, nodes: b.root.nodes }; const name = b.node(id).name.replace(/^如果/, ''); return all ? `${name}才往下做` : `${name}才${held[0].name.replace(/^通知我$/, '通知你')}`;
}

// ---------- 寫法 ----------
const STYLE = [
  [G`(?:寫|內容)?(?:再)?(?:短|精簡|簡短|簡潔)(?:一點|一些)?`, '盡量精簡，不超過 200 字。', 'short', '內容寫短一點'], [G`(?:寫|內容)?(?:再)?(?:詳細|仔細|完整|長)(?:一點|一些)?`, '寫詳細一點，把重要的細節都寫進去。', 'detail', '內容寫詳細一點'],
  [G`(?:用)?(?:條列|列點|條列式)(?:就好)?`, '用條列式寫，一項一行。', 'points', '改成條列'], [G`(?:用|寫成?|改成?)(英文|日文|韓文|簡體中文|繁體中文)(?:寫|版)?`, (h) => `全部用${h.raw(1)}寫。`, null, (h) => `改用${h.raw(1)}寫`],
  [G`(?:語氣|口氣)(?:要|再)?([^，,。；\s]{1,6}?)(?:一點|一些)?(?=$|[，。；\s])`, (h) => `語氣${h.raw(1)}一點。`, null, (h) => `語氣${h.raw(1)}一點`]
];
function restyle(e, sh) {
  const say = [], n = e.flow.nodes.find((x) => ['ai.generate', 'ai.summarize'].includes(x.type)); if (!n) return say;
  for (const [re, line, length, text] of STYLE) {
    const h = take(sh, re); if (!h) continue; const add = typeof line === 'function' ? line(h) : line;
    if (n.type === 'ai.summarize') { if (!length) continue; e.flow = patch(e.flow, n.id, { length }); } else { const now = e.flow.nodes.find((x) => x.id === n.id).params.prompt || ''; e.flow = patch(e.flow, n.id, { prompt: now.includes(add) ? now : `${now}\n${add}` }); } say.push(typeof text === 'function' ? text(h) : text);
  }
  return say;
}

const FILLER = G`(?:幫我|通知|這個|這條|流程|請|麻煩|可以|把|將|改(?:成|到|為|用|放)?|換(?:成|到)?|調(?:成|到)?|加(?:上|入|進去)?|也要?|還要|順便|再|多|一起|一下|就好|好了|的話|時間|內容|的|了|吧|和|跟|並且?|然後|就|才|要|看|放|存之?前|之?前|後)+`;
export function editByRules(flow, text, ctx) {
  const e = { flow, notes: [] }, say = [], sh = sheet(text), add = (x) => { for (const s of [].concat(x || [])) if (s && !say.includes(s)) say.push(s); };
  const name = take(sh, G`(?:(?:把)?(?:名字|名稱|標題)(?:改成?|改為|叫做?|換成?)|改名(?:成|為|叫)?|叫做)\s*(?:${NAME}|([^，,。；\s]{1,24}))`); if (name) { const t = name.raw(1) || name.raw(2); e.flow = { ...e.flow, title: t }; add(`名稱改成「${t}」`); }
  const spot = placeIn(sh, R`天氣|地點`.test(sh.s)), sky = spot && flow.nodes.find((n) => n.type === 'weather.forecast');
  if (sky) { e.flow = patch(e.flow, sky.id, { place: spot }); take(sh, G`的?(?:天氣|地點)`); add(`天氣改看${spot}`); } else if (spot) ctx = { ...ctx, place: spot };
  e.last = !!take(sh, LAST);
  add(control(e, sh)); add(restyle(e, sh)); add(days(e, sh)); const ifs = readIfs(sh);              // 條件要先讀：「沒有行程就不要跑」不是要拿掉行程
  // 先看「不要…」「拿掉…」，剩下的才是要加的
  for (const re of [G`(?:把)?([^，,。；\n]{1,14}?)(?:拿掉|去掉|移除|刪掉|刪除|取消)`, G`(?:不要|不用|別|拿掉|去掉|移除|刪掉|取消|不必|不看)(?:再)?(?:看|放|有|列)?\s*([^，,。；\n]{1,16})`]) for (let h; (h = find(sh, re));) { const [a, z] = h.m.indices[1], part = sheet(sh.raw.slice(a, z)), plan = readPlan(part), mute = R`通知|提醒`.test(part.s); strike(sh, h.at, h.end); const did = drop(e, mute ? { sources: [], works: [], outs: [{ kind: 'stop', mute: true }] } : plan, ctx); add(did); }
  add(retime(e, sh, ctx)); const plan = readPlan(sh); add(drop(e, { sources: [], works: [], outs: plan.outs.filter((o) => o.kind === 'stop' && o.mute) }, ctx));
  for (const s of plan.sources) add(addData(e, s, ctx)); for (const w of plan.works.filter((x) => x.kind !== 'tidy')) add(addWork(e, w, ctx)); for (const i of ifs) { const done = i.order ? order(e, i) : addIf(e, i, ctx); if (done) add(done); else e.notes.push(`「${tidy(i.text)}」這個條件我看不懂，先沒有改。`); }
  for (const o of plan.outs.filter((x) => x.kind !== 'stop')) add(addOut(e, o, ctx));
  const left = tidy(noRange(plan.left).replace(FILLER, ' ')), real = left.replace(/[\s，。、；]/g, ''); return { flow: e.flow, changes: say, notes: [...new Set(e.notes)], left: real.length > 1 ? tidy(plan.left) : '' };
}
function order(e, i) { const n = e.flow.nodes.find((x) => x.type === 'ai.generate'); if (!n) return ''; e.flow = patch(e.flow, n.id, { prompt: `${n.params.prompt || ''}\n${tidy(i.text)}時，${i.orderText}。` }); return `${tidy(i.text)}時，${i.orderText}`; }

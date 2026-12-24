// 正在做的這一個應用：從一句話到做好。離開頁面、重新整理都還在，一次只做一個。
//   start({ said, mode, look, images, pick, sketch, note }) → 開始（sketch 是現成的草稿：從圖上讀出來的見 sketch.mjs，從筆記整理的見 from-note.mjs；note 是材料用哪一則筆記）；job（signal）是現在的樣子，null 表示沒有
//   approve 點頭、pause 做完這一步就停、stop 馬上停、run 接著做、redo(id, 要改的話) 重做一步、create 放進我的應用
import { signal, batch } from '../../../core/lib.mjs';
import { db } from '../../../core/db.mjs';
import { store } from '../../../core/store.mjs';
import { shortId } from '../../../core/id.mjs';
import { nowISO } from '../../../core/time.mjs';
import { installApp } from '../../../genesis/install.mjs';
import { composeDraft, buildDraft } from './compose.mjs';
import { editByRules, nearFor, pageChange, fieldChange } from './edit.mjs';
import { pageKind, guessField } from './words.mjs';
import { withoutSamples } from '../templates/index.mjs';
import { STAGES, assemble, planNow, planStep, stepsFor, fillPages } from './stages.mjs';
import { modelFor, canSee, askJSON } from './model.mjs';

const KEY = 'genesis.job'; let ctl = null, timer = 0, going = null;
export const job = signal(undefined), live = signal({ n: 0, at: 0 });                 // undefined：還沒讀過。live：模型正在寫幾個字，只給畫面看
const save = () => { clearTimeout(timer); timer = setTimeout(saveNow, 250); };
const saveNow = () => { clearTimeout(timer); const j = job.peek(); return (j ? db.kvSet(KEY, j) : db.kvDel(KEY)).catch((e) => console.warn('做到一半的應用沒有存進去', e)); };
export const patch = (p) => { const j = job.peek(); if (!j) return; job.value = { ...j, ...(typeof p === 'function' ? p(j) : p) }; save(); };
const setStep = (id, p) => patch((j) => ({ steps: j.steps.map((s) => (s.id === id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)) }));
const log = (text, more) => patch((j) => ({ log: [...j.log.slice(-199), { at: nowISO(), text, ...more }] }));
if (typeof addEventListener === 'function') addEventListener('pagehide', () => job.peek() !== undefined && saveNow());

/** 上次做到一半的。重新整理時正在跑的那一步要重來 */
export async function loadJob() {
  if (job.peek() !== undefined) return job.peek(); const j = (await db.kvGet(KEY).catch(() => null)) || null;
  if (job.peek() === undefined) job.value = j && { ...j, status: j.status === 'run' ? 'paused' : j.status, steps: j.steps.map((s) => (s.state === 'run' ? { ...s, state: 'todo' } : s)) }; return job.peek();
}
export const discard = () => { stop(); job.value = null; saveNow(); };

export async function start({ said = '', mode = 'smart', look = null, images = [], pick = null, provider = null, by, sketch = null, device = null, note = null }) {
  stop(); const text = said.trim(), p = by === 'skeleton' || sketch || pick || (mode === 'quick' && !images.length) ? null : modelFor(provider, { images: images.length > 0 }), draft = sketch || composeDraft(text, { pick, look, device });
  job.value = { id: shortId(8), said: text, origin: note, mode, look: look || draft.look, device: draft.device || device, images, by: p ? 'model' : 'skeleton', provider: p?.id || null, phase: 'plan', status: p ? 'run' : 'wait', draft, cut: { pages: [], fields: {} }, extra: [], name: '', icon: '', color: '', samples: !!note, plan: null, note: '', parts: { data: null, pages: {}, logic: null }, steps: p ? [planStep()] : [], log: [], use: { in: 0, out: 0, coins: 0, calls: 0 }, error: null, at: nowISO() };
  save(); if (p) run(); return job.peek();
}

// ---------- 規格 ----------
const made = new WeakMap();
/** 現在的樣子。samples：連範例資料（預覽用） */
export function specOfJob(j, { samples = true } = {}) {
  let c = made.get(j); if (!c) made.set(j, c = {}); if (c[samples]) return c[samples];
  if (j.by === 'skeleton') return (c[samples] = buildDraft({ ...j.draft, look: j.look, device: j.device, name: j.name, icon: j.icon, color: j.color, samples, cut: j.cut }).spec);
  const full = j.fixed && !j.extra?.length ? { ...j.fixed, name: j.name || j.fixed.name, icon: j.icon || j.fixed.icon, color: j.color || j.fixed.color, theme: j.look ? { ...j.fixed.theme, id: j.look } : j.fixed.theme } : assemble(j); return (c[samples] = samples ? full : withoutSamples(full));
}

// ---------- 一步一步做 ----------
async function doStep(s, mine) {
  const t0 = Date.now(), here = () => job.peek()?.id === mine, provider = modelFor(job.peek().provider, { images: job.peek().images.length > 0 }); ctl = new AbortController(); const { signal: sig } = ctl; setStep(s.id, { state: 'run', at: t0, error: null }); live.value = { n: 0, at: t0 };
  const onUse = ({ coins, usage }) => here() && batch(() => { const add = (u = {}) => ({ in: (u.in || 0) + (usage?.in || 0), out: (u.out || 0) + (usage?.out || 0), coins: (u.coins || 0) + (coins || 0), calls: (u.calls || 0) + 1 }); setStep(s.id, (x) => ({ use: add(x.use) })); patch((j) => ({ use: add(j.use) })); });
  const c = { job: () => job.peek(), say: (text) => here() && log(text, { step: s.id }), ask: async (o) => { if (!provider) throw Object.assign(new Error('現在沒有可以用的模型。'), { code: 'none' }); const n = job.peek().origin, more = n && ['plan', 'data'].includes(s.kind) ? '\n\n' + (await import('./from-note.mjs')).materialOf(n) : ''; return askJSON(more ? { ...o, prompt: o.prompt + more } : o, { provider, signal: sig, onUse, onText: (full) => { live.value = { n: full.length, at: t0 }; } }); } };
  try {
    const r = await STAGES[s.kind](c, s); if (!here() || sig.aborted) throw Object.assign(new Error('停了'), { name: 'AbortError' }); const cur = job.peek(), past = s.redo ? cur.parts : null;
    batch(() => { patch(r.patch); setStep(s.id, { state: r.dropped?.length ? 'part' : 'ok', note: r.note || '', dropped: [...new Set(r.dropped || [])], ms: Date.now() - t0, redo: false, ask: '', past }); log(`${s.title}：${r.note || '好了'}`, { step: s.id, ms: Date.now() - t0 }); for (const d of r.dropped || []) log(d, { step: s.id, warn: true }); }); return true;
  } catch (e) {
    if (!here()) return false; const stopped = e.name === 'AbortError' || sig.aborted; if (stopped) { setStep(s.id, (x) => ({ state: x.redo ? 'ok' : 'todo', redo: false })); if (job.peek().status === 'run') patch({ status: 'paused' }); log('停在這裡', { step: s.id }); return false; }
    if (!e.code) console.error(e); const message = e.code || /[\u4e00-\u9fff]/.test(e.message || '') ? e.message : '這一步出了點問題，再試一次看看。'; setStep(s.id, { state: 'bad', error: message }); patch({ status: 'error', error: { message, code: e.code || '', step: s.id } }); log(`${s.title}沒有成功：${message}`, { step: s.id, warn: true }); return false;
  }
}
/** 接著做。已經在做就回同一個 Promise */
export function run() {
  if (going) return going; const mine = job.peek()?.id; if (!mine) return Promise.resolve(); patch({ status: 'run', hold: false, error: null });
  going = (async () => { for (;;) {
    const j = job.peek(); if (!j || j.id !== mine) return; if (j.hold) return patch({ status: 'paused', hold: false }); const s = j.steps.find((x) => x.state === 'todo' || x.state === 'bad');
    if (!s) return patch({ phase: 'done', status: 'ok' }); if (!(await doStep(s, mine))) return; if (s.kind === 'plan' && job.peek()?.id === mine) return patch({ phase: 'plan', status: 'wait' });
  } })().finally(() => { going = null; }); return going;
}
export const pause = () => patch({ hold: true });
export const stop = () => { ctl?.abort(); };
export async function approve() { stop(); await going; patch((j) => { const plan = planNow(j.plan); return { plan, phase: 'work', steps: [{ ...j.steps[0], state: 'ok' }, ...stepsFor(plan)] }; }); return run(); }
/** 重做一步。資料改了，靠它的頁也要跟著檢查，所以最後一步一定重跑 */
export async function redo(id, ask = '') { stop(); await going; patch((j) => ({ fixed: null, phase: 'work', steps: j.steps.map((s) => (s.id === id ? { ...s, state: 'todo', redo: true, ask } : s.kind === 'check' ? { ...s, state: 'todo' } : s)) })); return run(); }
/** 換回重做之前的 */
export const undoRedo = (id) => { const s = job.peek()?.steps.find((x) => x.id === id); if (!s?.past) return; patch({ parts: s.past, fixed: null }); setStep(id, { past: null, state: 'ok', dropped: [], note: '換回原本的' }); setStep('check', { state: 'todo' }); return run(); };
export const useModel = (id) => { patch({ provider: id }); };
/** 剩下的頁用簡單的版面補上，不再花錢 */
export async function fillRest() { stop(); await going; const j = job.peek(); if (!j?.plan) return; const parts = fillPages(j), rules = j.plan.rules?.length > 0; patch({ parts, error: null, plan: { ...j.plan, rules: [] }, noRules: rules, steps: j.steps.map((s) => (['todo', 'bad'].includes(s.state) && s.kind === 'page' ? { ...s, state: 'part', note: '簡單的版面', dropped: ['這一頁用簡單的版面補上，之後可以再改'] } : s.kind === 'data' && s.state !== 'ok' && s.state !== 'part' ? { ...s, state: 'part', note: '照計畫的欄位', dropped: ['資料照計畫的欄位，沒有範例'] } : s)) }); return run(); }
/** 改用現成骨架／改請模型設計 */
export const switchTo = (by) => { const j = job.peek(), read = j.draft.read; if (j.origin) return import('./from-note.mjs').then((m) => (by === 'model' ? m.askModel(j.origin) : m.startNote(j.origin))); if (read && by === 'model' && !canSee(modelFor(null, { images: true }))) return start({ said: `${j.said}\n照這張草圖做（從圖上讀到的字和框）：\n${read.outline}`.trim(), mode: j.mode === 'quick' ? 'smart' : j.mode, look: j.look, device: j.device }); return start({ said: j.said, mode: j.mode === 'quick' && by === 'model' ? 'smart' : j.mode, look: j.look, device: j.device, images: j.images, by: by === 'model' ? undefined : 'skeleton' }); };

// ---------- 點頭之前的修改 ----------
const flip = (l, id) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
export const togglePage = (id) => patch((j) => (j.by === 'skeleton' ? { cut: { ...j.cut, pages: flip(j.cut.pages, id) } } : { plan: { ...j.plan, pages: j.plan.pages.map((p) => (p.id === id ? { ...p, off: !p.off } : p)) } }));
export const toggleField = (table, id) => patch((j) => (j.by === 'skeleton' ? { cut: { ...j.cut, fields: { ...j.cut.fields, [table]: flip(j.cut.fields[table] || [], id) } } } : { plan: { ...j.plan, tables: j.plan.tables.map((t) => (t.id === table ? { ...t, fields: t.fields.map((f) => (f.id === id ? { ...f, off: !f.off } : f)) } : t)) } }));
const pushChanges = (list) => patch((j) => { const n = j.draft.changes.length; return { draft: { ...j.draft, changes: [...j.draft.changes, ...list.map((c, i) => ({ ...c, id: 't' + (n + i + 1) }))] } }; });
export function addField(table, text) {
  const f = guessField(text); if (!f) return false; const j = job.peek(), spec = specOfJob(j), t = spec.tables.find((x) => x.id === table); if (!t || t.fields.some((x) => x.name === f.name)) return false; const c = fieldChange(spec, t, f), field = c.ops.find((o) => o.op === 'field').field;
  if (j.by === 'skeleton') pushChanges([c]); else patch({ plan: { ...j.plan, tables: j.plan.tables.map((x) => (x.id === table ? { ...x, fields: [...x.fields, field] } : x)) } }); return true;
}
export function addPage(title) {
  const j = job.peek(), kind = pageKind(title) || 'note'; if (j.by === 'skeleton') return pushChanges([pageChange(specOfJob(j), kind, { title })]);
  patch({ plan: { ...j.plan, pages: [...j.plan.pages.filter((p) => !p.of), { id: 'p' + shortId(5).toLowerCase().replace(/[^a-z0-9]/g, 'x'), title, icon: 'layout-list', what: '', of: null }, ...j.plan.pages.filter((p) => p.of)] } });
}
/** 用說的改：骨架與做好的應用照規則改；還在計畫時請模型重想 → { done, left }（left 是看不懂的話） */
export async function tell(text) {
  const j = job.peek(); if (j.by === 'model' && j.phase === 'plan') { patch({ note: text, steps: [{ ...j.steps[0], state: 'todo' }] }); await run(); return { done: 1, left: [] }; }
  const r = editByRules(specOfJob(j), text); accept(r.changes); return { done: r.changes.length, left: r.left, have: r.have, near: r.near };
}
/** 聽懂的改動放進來。只換風格、只改名字的就是上面那兩格，不另外列一條 */
function accept(changes) {
  const j = job.peek(), rest = []; for (const c of changes) { const [o] = c.ops, only = c.ops.length === 1; if (only && o.op === 'theme' && Object.keys(o.value).join() === 'id') patch({ look: o.value.id }); else if (only && o.op === 'app' && Object.keys(o.value).join() === 'name') patch({ name: o.value.name }); else rest.push(c); }
  if (rest.length) { if (j.by === 'skeleton') pushChanges(rest); else patch((x) => ({ extra: [...(x.extra || []), ...rest.map((c, i) => ({ ...c, id: 'x' + ((x.extra?.length || 0) + i) }))] })); }
}
/** 按了「最接近的是…」其中一個。照現在的樣子重算一次，代號才不會撞到剛加的東西 */
export const takeNear = (said, title) => { const c = nearFor(specOfJob(job.peek()), said).find((x) => x.title === title); if (c) accept([c]); return !!c; };
export const toggleChange = (id) => patch((j) => (j.by === 'skeleton' ? { draft: { ...j.draft, changes: j.draft.changes.map((c) => (c.id === id ? { ...c, off: !c.off } : c)) } } : { extra: j.extra.map((c) => (c.id === id ? { ...c, off: !c.off } : c)) }));

/** 放進我的應用 → 應用物件。怎麼做出來的一起記著，之後在應用資訊看得到 */
export function create() {
  const j = job.peek(), spec = specOfJob(j, { samples: j.samples }), app = installApp({ ...spec, version: '1.0.0', author: '' }, { rows: true, by: j.by === 'model' ? 'ai' : 'template', from: j.by === 'model' ? null : j.draft.template });
  store.update(app.id, { made: { said: j.said, mode: j.mode, by: j.by === 'skeleton' && j.draft.read ? 'sketch' : j.by, template: j.by === 'model' ? null : j.draft.template, provider: j.by === 'model' ? j.provider : null, use: j.use, at: nowISO(), log: j.log.slice(-40).map(({ at, text, warn }) => ({ at, text, ...(warn ? { warn } : null) })) } }, { undo: false, keepTime: true }); const mode = j.mode; job.value = null; saveNow(); return { app: store.peek(app.id), mode };
}

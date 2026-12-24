// 應用的執行核心：變數、換頁、對話框、表單、步驟、權限、記錄。不碰畫面，Node 裡也能跑。
//   const rt = new Runtime({ spec, app, memory, rows, ui })　rt.start()　await rt.fire(節點id, 'click', { item })　await rt.run(動作id, 參數)　rt.stop()
// ui 是跟外面打交道的那一組函式（通知、確認、連網、檔案…），瀏覽器用 ui.mjs 的，測試用這裡的 quietUI()。
import { signal, batch } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { today, nowISO } from '../core/time.mjs';
import { resolve, testConditions, ExprError } from '../flow/expr.mjs';
import { list, findNode } from './spec.mjs';
import { compOf } from './catalog.mjs';
import { stepOf } from './steps.mjs';
import { MemoryDB } from './tables.mjs';
import { toText } from '../views/fields.mjs';
import { rowView, rowInfo, tableView, queryRows, toValues, toPlain, fieldOf } from './scope.mjs';

const MAX_STEPS = 5000, MAX_DEPTH = 24, MAX_LOOP = 1000, LOG = 300;
export class AppError extends Error { constructor(message, info = {}) { super(message); Object.assign(this, info); } }
const STOP = Symbol('停');                                                          // 「停在這裡」往外丟的東西：不是錯誤
const own = (o, k, get) => Object.defineProperty(o, k, { get, enumerable: true, configurable: true });
const put = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: true, configurable: true });
const has = (v) => typeof v === 'string' && v.includes('{{');
export const truthy = (v) => (typeof v === 'string' ? !['', 'false', '0', '否', '沒有'].includes(v.trim()) : Array.isArray(v) ? v.length > 0 : !!v);

/** 表單現在填的值與錯誤 */
export function createForm(initial = {}) {
  const values = signal({ ...initial }), errors = signal({}); let first = { ...initial };
  return { values, errors, get: (k) => values.value[k], set(k, v) { values.value = { ...values.peek(), [k]: v }; if (errors.peek()[k]) { const { [k]: _, ...rest } = errors.peek(); errors.value = rest; } }, load(v) { first = { ...v }; values.value = { ...v }; errors.value = {}; }, reset() { values.value = { ...first }; errors.value = {}; } };
}

export class Runtime {
  constructor({ spec, app = null, memory = false, rows, ui, onNavigate } = {}) {
    this.app = app; this.memory = memory || !app; this.sig = signal(spec); this.ui = ui || quietUI(); this.onNavigate = onNavigate || null; this.log = signal([]); this.scopes = new WeakMap(); this.said = new Set(); this.busy = signal(0); this.stops = []; this.reacting = 0; this.n = 0; this.runs = 0; this.told = null; this.size = signal('narrow'); this.offline = signal(false);
    this.cells = new Map(); this.#vars(spec); const first = spec.start && spec.pages.some((p) => p.id === spec.start) ? spec.start : spec.pages[0]?.id;
    this.first = first; this.page = signal({ id: first, params: {}, key: 0, dir: 0 }); this.stack = []; this.dialogs = signal([]); this.forms = new Map();
    this.db = this.memory ? new MemoryDB(spec, { rows, kindSource: this.kinds, onChange: (c) => this.#react(c) }) : null; this.live = null;
  }
  get spec() { return this.sig.value; }
  /** 編輯器改了規格：變數、頁、記憶體資料盡量留著 */
  update(spec) { if (spec === this.sig.peek()) return; this.db?.update(spec); this.#vars(spec); batch(() => { this.sig.value = spec; if (!spec.pages.some((p) => p.id === this.page.peek().id)) this.page.value = { id: spec.pages[0]?.id, params: {}, key: ++this.n, dir: 0 }; }); }
  // ---------- 變數 ----------
  #keepKey() { return 'genesis.keep.' + (this.app?.id || ''); }
  #vars(spec) { const kept = this.memory ? {} : settings.peek(this.#keepKey(), {}) || {}; for (const v of spec.vars) { const c = this.cells.get(v.id); if (!c) this.cells.set(v.id, { def: v, cell: signal(v.keep && v.id in kept ? kept[v.id] : structuredClone(v.value ?? null)) }); else if (c.def !== v) { if (JSON.stringify(c.def.value) !== JSON.stringify(v.value)) c.cell.value = structuredClone(v.value ?? null); c.def = v; } } for (const id of [...this.cells.keys()]) if (!spec.vars.some((v) => v.id === id)) this.cells.delete(id); this.varView = {}; for (const [id, c] of this.cells) own(this.varView, id, () => c.cell.value); }
  vars = {
    get: (id) => this.cells.get(id)?.cell.value, all: () => Object.fromEntries([...this.cells].map(([k, c]) => [k, c.cell.value])),
    set: (id, v) => { const c = this.cells.get(id); if (!c) throw new AppError(`沒有「${id}」這個變數。`); if (c.def.type === 'number' && typeof v === 'string' && v.trim() !== '' && !Number.isNaN(+v)) v = +v; if (c.def.type === 'bool') v = truthy(v); c.cell.value = v === undefined ? null : v; if (c.def.keep && !this.memory) settings.set(this.#keepKey(), { ...settings.peek(this.#keepKey(), {}), [id]: toPlain(v) }); }
  };
  // ---------- 資料表 ----------
  /** 資料表的來源。元件裡讀會自己跟著更新；資料庫被刪掉時回 null */
  table(id) {
    const def = this.spec.tables.find((t) => t.id === id); if (!def) return null; if (def.kind) return Runtime.sources?.kind(def.kind, def) || null;
    return this.db ? this.db.source(id) : Runtime.sources?.collection(this.app.tables?.[id]) || null;
  }
  kinds = (kind) => Runtime.sources?.kind(kind) || null;
  mustTable(id) { const s = this.table(id); if (!s) throw new AppError(this.spec.tables.some((t) => t.id === id) ? `「${this.spec.tables.find((t) => t.id === id).name}」的資料不見了，可能被刪到垃圾桶。到資料頁可以救回來或重建。` : `沒有「${id}」這張資料表。`); return s; }
  // ---------- 看得到的東西 ----------
  scope(ctx) {
    let s = this.scopes.get(ctx); const spec = this.sig.peek(); if (s && s.spec === spec) return s.view; const view = {}, rt = this;
    own(view, 'vars', () => rt.varView); for (const t of spec.tables) own(view, t.id, () => tableView(rt.table(t.id))); own(view, 'app', () => ({ name: rt.app?.title || spec.name, id: rt.app?.id || '', version: spec.version, size: rt.size.value, offline: rt.offline.value })); own(view, 'user', () => ({ name: settings.get('me.name', '') || '你' }));
    own(view, 'today', () => today()); own(view, 'now', () => nowISO()); put(view, 'item', ctx.source ? null : ctx.item ?? null); if (ctx.source) own(view, 'item', () => rowView(ctx.source, ctx.item)); put(view, 'index', ctx.index === undefined ? null : ctx.index + 1); own(view, 'form', () => ctx.form?.values.value || {}); put(view, 'params', ctx.params || {}); put(view, 'args', ctx.args || {});
    own(view, 'page', () => { const p = spec.pages.find((x) => x.id === rt.page.value.id); return { id: p?.id, title: has(p?.title) ? '' : p?.title }; }); own(view, 'record', () => rt.recordOf(ctx)); for (const k of ['event', 'error', 'result']) put(view, k, ctx[k] ?? null); for (const [k, v] of Object.entries(ctx.locals || {})) put(view, k, v);
    Object.defineProperty(view, '$now', { value: null, enumerable: false }); this.scopes.set(ctx, { spec, view }); return view;
  }
  /** 這一頁講的那一筆（頁有寫 of 的時候） */
  recordRow(ctx) { const screen = ctx.screen && [...this.sig.peek().pages, ...this.sig.peek().dialogs].find((p) => p.id === ctx.screen); if (!screen?.of) return null; const source = this.table(screen.of), id = ctx.params?.id; const item = source && id && source.item(typeof id === 'object' ? id.id : id); return item ? { source, item } : null; }
  recordOf(ctx) { const r = this.recordRow(ctx); return r ? rowView(r.source, r.item) : null; }
  /** 把值裡的 {{…}} 都換掉。看不懂會丟錯；畫面上用 soft() */
  resolve = (v, ctx) => (has(v) ? resolve(v, this.scope(ctx)) : Array.isArray(v) ? v.map((x) => this.resolve(x, ctx)) : v && typeof v === 'object' && !rowInfo(v) && !(v instanceof Blob) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.resolve(x, ctx)])) : v);
  /** 畫面用：算不出來就回 or，並在除錯記一次，不讓整頁壞掉 */
  soft(v, ctx, or = '') { try { return this.resolve(v, ctx); } catch (e) { this.problem(e, ctx); return or; } }
  problem(e, ctx = {}) { const text = e.message || String(e), k = (ctx.node || '') + text; if (this.said.has(k)) return; this.said.add(k); queueMicrotask(() => this.note({ kind: 'error', text, node: ctx.node || null })); }
  test(cond, ctx) { if (cond === undefined || cond === null || cond === '') return true; if (typeof cond === 'boolean') return cond; if (typeof cond === 'string') return truthy(has(cond) ? resolve(cond, this.scope(ctx)) : resolve(`{{${cond}}}`, this.scope(ctx))); return testConditions(cond, this.scope(ctx)); }
  // ---------- 值放在哪（bind） ----------
  read(path, ctx) { if (!path) return undefined; const [root, k] = split2(path); if (root === 'vars') return this.vars.get(k); if (root === 'form') return ctx.form?.values.value[k]; const r = root === 'record' ? this.recordRow(ctx) : ctx.source ? { source: ctx.source, item: ctx.item } : null; return r ? (rowView(r.source, r.item)?.[k] ?? null) : ctx.item?.[k]; }
  write(path, v, ctx) {
    const [root, k] = split2(path); if (root === 'vars') { this.vars.set(k, v); return this.#turned(k, ctx.node); } if (root === 'form') return ctx.form?.set(k, v);
    const r = root === 'record' ? this.recordRow(ctx) : ctx.source ? { source: ctx.source, item: ctx.item } : null; if (!r) throw new AppError('這裡沒有可以改的資料。'); const f = fieldOf(r.source, k); r.source.set(r.item.id, f?.id || k, toValues(r.source, { [k]: v })[f?.main ? 'title' : f?.id]);
  }
  // ---------- 換頁與對話框 ----------
  go(id, params = {}, { replace = false } = {}) { const spec = this.sig.peek(); if (!spec.pages.some((p) => p.id === id)) throw new AppError(`沒有「${id}」這一頁。`); if (this.onNavigate) return this.onNavigate(id, params, { replace }); this.show(id, params, { replace }); }
  show(id, params = {}, { replace = false, dir = 1 } = {}) { const cur = this.page.peek(); if (cur.id === id && JSON.stringify(cur.params) === JSON.stringify(params)) return; if (!replace) this.stack.push(cur); batch(() => { this.dialogs.value = []; this.page.value = { id, params, key: ++this.n, dir }; }); }
  back() { if (this.dialogs.peek().length) return this.close(); if (this.onNavigate) return this.onNavigate(null); const p = this.stack.pop(); if (p) this.page.value = { ...p, key: ++this.n, dir: -1 }; else if (this.page.peek().id !== this.first) this.page.value = { id: this.first, params: {}, key: ++this.n, dir: -1 }; }
  open(id, params = {}, from = {}) { const d = this.sig.peek().dialogs.find((x) => x.id === id); if (!d) throw new AppError(`沒有「${id}」這個對話框。`); this.dialogs.value = [...this.dialogs.peek(), { key: 'd' + ++this.n, id, params, item: from.item, source: from.source, index: from.index }]; }
  close(key) { const l = this.dialogs.peek(); this.dialogs.value = key ? l.filter((d) => d.key !== key) : l.slice(0, -1); }
  form(key, initial) { if (!this.forms.has(key)) this.forms.set(key, createForm(initial)); return this.forms.get(key); }
  // ---------- 執行 ----------
  note(entry) { this.log.value = [...this.log.peek().slice(-LOG + 1), { id: ++this.n, at: Date.now(), kind: 'info', ...entry }]; }
  /** 節點發生事件。payload 會變成 {{event.…}}；ctx 是畫面給的（在哪一筆、哪個表單） */
  fire(node, event, payload = {}, ctx = {}) { const n = typeof node === 'string' ? findNode(this.sig.peek(), node)?.node : node; return this.#top(n?.on?.[event], { ...ctx, node: n?.id, fired: event, event: payload, ...(payload.item && !ctx.item ? this.#itemCtx(payload.item) : null) }, `${n?.name || compOf(n?.type)?.name || '元件'}：${event}`); }
  /** 執行一段步驟（頁打開、資料變動、自動） */
  play(steps, ctx = {}, title = '事件') { return this.#top(steps, ctx, title); }
  async run(action, args = {}, ctx = {}) { const a = this.sig.peek().actions.find((x) => x.id === action); if (!a) throw new AppError(`沒有「${action}」這個動作。`); const c = this.#ctx({ ...ctx, args, action: a.id }); await this.#top(a.steps, c, a.name, true); return c.result ?? null; }
  #itemCtx(item) { const r = rowInfo(item); if (r) return r; if (item.kind === 'record') { const t = this.sig.peek().tables.find((x) => this.table(x.id)?.item?.(item.id)); if (t) return { item, source: this.table(t.id) }; } return { item }; }
  #ctx(ctx) { return { ...ctx, locals: { ...ctx.locals }, run: ctx.run || { n: 0, depth: 0, on: true, id: ++this.runs } }; }
  async #top(steps, ctx, title, raise = false) {
    if (!steps?.length) return; const c = ctx.run ? ctx : this.#ctx(ctx); if (c !== ctx && ctx.args) c.args = ctx.args; this.note({ kind: 'event', text: title, node: ctx.node || null, fired: ctx.fired || null, action: ctx.action || null, heard: ctx.heard || null, run: c.run.id }); this.busy.value++;
    try { await this.exec(steps, c); return true; } catch (e) { if (e === STOP) return false; const text = plainError(e); this.note({ kind: 'error', text, node: ctx.node || null, step: e.step || null, run: c.run.id }); if (raise) throw e; this.ui.toast(text, { tone: 'bad' }); return false; } finally { this.busy.value--; }
  }
  local(ctx, name, value) { ctx.locals[name] = value; put(this.scope(ctx), name, value); }
  child(ctx, more) { const { locals, ...rest } = more; return { ...ctx, ...rest, locals: { ...ctx.locals, ...locals }, run: ctx.run }; }
  async exec(steps, ctx) {
    for (const step of steps) {
      if (!ctx.run.on || this.dead) throw STOP; if (++ctx.run.n > MAX_STEPS) throw new AppError(`做了超過 ${MAX_STEPS} 步，可能繞圈了，先停下來。`, { step }); if (ctx.run.n % 200 === 0) await new Promise((r) => setTimeout(r)); if (step.off) continue; const d = stepOf(step.do); if (!d) throw new AppError(`沒有「${step.do}」這種步驟。`, { step });
      try { if (step.do !== 'if' && step.if !== undefined && !this.test(step.if, ctx)) continue; const t = Date.now(), hit = step.do === 'if' ? this.test(step.if, ctx) : undefined, value = await DO[step.do](this, step, ctx, (v) => this.resolve(v, ctx)); if (step.as && value !== undefined && step.do !== 'each') { this.local(ctx, step.as, value); } if (value !== undefined) { ctx.result = value; put(this.scope(ctx), 'result', value); } this.note({ kind: 'step', step, shown: this.#filled(step, ctx), hit, node: ctx.node || null, action: ctx.action || null, heard: ctx.heard || null, run: ctx.run.id, ms: Date.now() - t, value: value === undefined ? undefined : toPlain(value) }); }
      catch (e) { if (e === STOP) throw e; if (e instanceof AppError && e.step) throw e; throw Object.assign(new AppError(plainError(e), { step, cause: e })); }
    }
  }
  /** 紀錄裡寫真的用到的字（已加入「星空故事」），不是算式 */
  #filled(step, ctx) { const keys = ['text', 'title', 'url', 'message'].filter((k) => has(step[k])); if (!keys.length) return undefined; try { return { ...step, ...Object.fromEntries(keys.map((k) => [k, String(this.resolve(step[k], ctx) ?? '')])) }; } catch { return undefined; } }
  /** 要連外面的東西前先確定允許過。測試時不問，也不會真的連出去 */
  async need(id) {
    if (this.memory) return; const app = store.peek(this.app.id) || this.app; if (app.granted?.includes(id)) return; if (id !== 'ai' ? false : ['user', 'template'].includes(app.by)) return;
    if (!(await this.ui.allow(id, app))) throw new AppError(`你沒有允許${needName(id)}，所以先停在這裡。`); const now = store.peek(this.app.id); store.update(this.app.id, { granted: [...new Set([...(now.granted || []), id])] }, { undo: false, keepTime: true });
  }
  // ---------- 開關 ----------
  start() {
    if (this.on) return this; this.on = true; this.dead = false; const spec = this.sig.peek(); if (!this.memory && this.app) this.stops.push(store.on((c) => this.#live(c))); if (spec.on?.open?.length) this.#top(spec.on.open, { screen: null }, '打開應用'); return this;
  }
  stop() { this.on = false; this.dead = true; this.stops.splice(0).forEach((f) => f()); }
  #live({ source, changes = [] }) {
    if (/sync|undo|redo|import|restore/.test(source || '')) return; const by = new Map(Object.entries(this.app.tables || {}).map(([t, c]) => [c, t]));
    for (const { before, after } of changes) { const o = after || before, table = o?.kind === 'record' && by.get(o.collectionId); if (!table) continue; const was = before && !before.deletedAt, is = after && !after.deletedAt; if (was || is) this.#react({ table, on: !was ? 'created' : !is ? 'deleted' : 'updated', item: is ? after : before, before }); }
  }
  /** 記下改了什麼資料。同一刻動很多筆的合成一行，才不會把前面的紀錄擠掉 */
  #tell(t, on, item, before) {
    if (!this.told) { this.told = new Map(); queueMicrotask(() => { const all = [...this.told.values()]; this.told = null; for (const x of all) this.note({ kind: 'data', text: changeText(this, x) }); }); }
    const k = t.id + on, x = this.told.get(k); if (x) x.n++; else this.told.set(k, { t, on, item, before, n: 1 });
  }
  /** 在畫面上直接撥的變數（篩選、開關、搜尋字）。連著打字只留最後的樣子，不要一個字一行 */
  #turned(id, node = null) {
    const { def, cell } = this.cells.get(id), text = `「${def.name || id}」改成${sayValue(cell.peek())}`, l = this.log.peek(), last = l.at(-1);
    if (last?.bind === id) this.log.value = [...l.slice(0, -1), { ...last, text, at: Date.now() }]; else this.note({ kind: 'data', text, node, bind: id });
  }
  // 資料變了就做的事。做的事又改到資料時會再進來，所以要有層數上限
  #react({ table, on, item, before }) { if (this.dead) return; const t = this.sig.peek().tables.find((x) => x.id === table), steps = t?.on?.[on]; if (t) this.#tell(t, on, item, before); if (!steps?.length) return; if (this.reacting >= 4) return this.problem(new AppError(`「${t.name}」資料改了又改，先停下來。`)); this.reacting++; queueMicrotask(async () => { try { const source = this.table(table); await this.#top(steps, { item, source, heard: { table, on }, event: { item: rowView(source, item), was: before ? rowView(source, before) : null } }, `「${t.name}」${{ created: '新增了一筆', updated: '改了一筆', deleted: '刪了一筆' }[on]}`); } finally { this.reacting--; } }); }
}
const sayValue = (v) => (v === true ? '開' : v === false ? '關' : Array.isArray(v) ? `「${v.map((x) => x?.title ?? x).join('、').slice(0, 24)}」` : v && typeof v === 'object' ? `「${v.title || '一筆資料'}」` : `「${String(v ?? '').slice(0, 24) || '空的'}」`);
/** 「作品」新增了一筆：星空故事；「作品」的「星空故事」狀態 想看 → 已看完 */
function changeText(rt, { t, on, item, before, n }) {
  const name = String(item.title || '').slice(0, 24) || '沒有名稱', src = on === 'updated' && n === 1 && before ? rt.table(t.id) : null; if (n > 1) return `「${t.name}」${{ created: '新增了', updated: '改了', deleted: '刪了' }[on]} ${n} 筆`; if (!src) return `「${t.name}」${{ created: '新增了一筆', updated: '改了一筆', deleted: '刪了一筆' }[on]}：${name}`;
  const say = (o, f) => String(toText(f, src.get(o, f.id), src) || '空的').slice(0, 24), diff = src.fields.filter((f) => (f.main ? item.title !== before.title : JSON.stringify(item.props?.[f.id]) !== JSON.stringify(before.props?.[f.id]))).slice(0, 3).map((f) => `${f.name} ${say(before, f)} → ${say(item, f)}`); return `「${t.name}」的「${name}」${diff.join('、') || '改了'}`;
}
/** 真的資料庫從哪來。index.mjs 載入時接上 views/ 的來源；Node 測試只用記憶體時不需要 */
Runtime.sources = null;
const split2 = (path) => { const i = path.indexOf('.'); return i < 0 ? [path, ''] : [path.slice(0, i), path.slice(i + 1)]; };
export const needName = (id) => (id.startsWith('net:') ? `連到 ${id.slice(4)}` : { ai: '使用 AI', notify: '送系統通知', flow: '執行流程', camera: '用相機', mic: '用麥克風', location: '知道你的位置' }[id] || id);
const plainError = (e) => (e instanceof ExprError || e instanceof AppError ? e.message : e?.name === 'AbortError' ? '已經取消了。' : e?.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : `出了點問題：${e?.message || e}`);

// ---------- 每一種步驟 ----------
const target = (rt, s, ctx, r) => { const id = r(s.id), info = rowInfo(id), t = s.table ? rt.mustTable(s.table) : ctx.source; if (!t) throw new AppError('不知道要改哪張表。'); const want = info ? info.item.id : id || (ctx.source?.id === t.id ? ctx.item?.id : rt.recordRow(ctx)?.source.id === t.id ? rt.recordRow(ctx).item.id : null); if (!want) throw new AppError('不知道是哪一筆，請填「哪一筆」。'); if (!t.item(want)) throw new AppError(`在「${t.name}」找不到這一筆，可能已經刪掉了。`); return { t, id: want }; };
async function loop(rt, s, ctx, items, each) { const max = Math.min(+s.max || 200, MAX_LOOP); let i = 0; for (const x of items) { if (i >= max) { rt.note({ text: `到了上限 ${max} 次，先停。`, node: ctx.node }); break; } await rt.exec(s.steps || [], each(x, i++)); } return undefined; }
const parse = (v, type) => { if (type === 'text') return typeof v === 'string' ? v : JSON.stringify(v); if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return v; } };
// 預覽和試跑時，筆記、待辦這些芝芝真正的資料只看不寫
const hands = (rt, s, ctx) => { const t = rt.memory && s.table && rt.spec.tables.find((x) => x.id === s.table); if (!t?.kind) return false; rt.note({ text: '（預覽）不會真的寫進去', node: ctx.node }); return true; };
const DO = {
  create(rt, s, ctx, r) { if (hands(rt, s, ctx)) return { title: String(r(s.values)?.title || '') }; const t = rt.mustTable(s.table), made = t.create(toValues(t, s.values, r), { strict: true }); return rowView(rt.table(s.table), made); },
  update(rt, s, ctx, r) { if (hands(rt, s, ctx)) return; const { t, id } = target(rt, s, ctx, r), v = toValues(t, s.values, r); const main = t.fields.find((f) => f.main); t.setMany(Object.entries(v).map(([k, value]) => ({ id, field: k === 'title' ? main.id : k, value }))); const now = s.table ? rt.table(s.table) : t.again?.() || t; return rowView(now, now.item(id)); },
  async delete(rt, s, ctx, r) { if (hands(rt, s, ctx)) return; const { t, id } = target(rt, s, ctx, r); if (s.confirm && !(await rt.ui.confirm({ title: r(s.confirm), ok: '刪除', danger: true }))) throw STOP; const title = t.item(id).title; t.remove([id]); return { id, title }; },
  query(rt, s, ctx, r) { const t = rt.mustTable(s.table); return queryRows(t, s, r).items.map((it) => rowView(t, it)); },
  set(rt, s, ctx, r) { rt.vars.set(s.var, r(s.value) ?? ''); }, add(rt, s, ctx, r) { rt.vars.set(s.var, +(Number(rt.vars.get(s.var) || 0) + Number(r(s.by ?? 1))).toFixed(10)); }, toggle(rt, s) { rt.vars.set(s.var, !truthy(rt.vars.get(s.var))); },
  calc: (rt, s, ctx, r) => r(s.value), clear(rt, s, ctx) { ctx.form?.reset(); },
  go(rt, s, ctx, r) { rt.go(r(s.page), rowIds(r(s.params) || {})); }, back(rt) { rt.back(); }, open(rt, s, ctx, r) { rt.open(s.dialog, rowIds(r(s.params) || {}), ctx); }, close(rt) { rt.close(); }, top(rt) { rt.ui.top?.(rt); },
  async notify(rt, s, ctx, r) { const text = String(r(s.text) ?? ''); rt.ui.toast(text, { tone: s.tone || undefined }); if (s.push) { await rt.need('notify'); await rt.ui.push({ title: rt.app?.title || rt.spec.name, body: text }); } }, url(rt, s, ctx, r) { rt.ui.url(String(r(s.url) || '')); },
  async if(rt, s, ctx) { await rt.exec((rt.test(s.if, ctx) ? s.then : s.else) || [], ctx); },
  async switch(rt, s, ctx, r) { const v = r(s.value), same = (x) => testConditions([{ left: '{{a}}', op: 'eq', right: '{{b}}' }], { a: v, b: r(x) }), hit = list(s.cases).find((c) => same(c.is)); await rt.exec((hit ? hit.do : s.else) || [], ctx); },
  each(rt, s, ctx, r) { const l = r(s.list), items = Array.isArray(l) ? l : l && typeof l === 'object' && Array.isArray(l.rows) ? l.rows : list(l); return loop(rt, s, ctx, items, (x, i) => { const info = rowInfo(x); return rt.child(ctx, { item: info ? info.item : x, source: info ? info.source : undefined, index: i, locals: { [s.as || 'row']: x } }); }); },
  repeat(rt, s, ctx, r) { const n = Math.max(0, Math.round(+r(s.times) || (s.while ? MAX_LOOP : 1))); return loop(rt, s, ctx, (function* () { for (let i = 0; i < n; i++) { if (s.while && !rt.test(s.while, ctx)) return; yield i; } })(), (x, i) => { put(rt.scope(ctx), 'index', i); return Object.assign(ctx, { index: i }); }); },
  check(rt, s, ctx) { const bad = list(s.rules).filter((rule) => !testConditions([rule], rt.scope(ctx))); if (!bad.length) return; for (const b of bad) { const k = /\{\{\s*form\.([\w\u4e00-\u9fff]+)\s*\}\}/.exec(b.left)?.[1]; if (k && ctx.form) ctx.form.errors.value = { ...ctx.form.errors.peek(), [k]: b.message || '這一欄還沒填好' }; } rt.ui.toast(bad[0].message || '有地方還沒填好', { tone: 'warn' }); throw STOP; },
  async confirm(rt, s, ctx, r) { if (await rt.ui.confirm({ title: r(s.title), text: r(s.text), ok: s.ok, danger: s.danger })) return; if (s.else?.length) await rt.exec(s.else, ctx); throw STOP; },
  async ask(rt, s, ctx, r) { const v = await rt.ui.ask({ title: r(s.title), value: r(s.value) ?? '', placeholder: s.placeholder }); if (v === null || v === undefined) throw STOP; return v; },
  async run(rt, s, ctx, r) { const a = rt.spec.actions.find((x) => x.id === s.action); if (!a) throw new AppError(`沒有「${s.action}」這個動作。`); if (ctx.run.depth >= MAX_DEPTH) throw new AppError('動作一直叫自己，先停下來。'); ctx.run.depth++; try { const c = rt.child(ctx, { args: r(s.args) || {}, action: a.id }); await rt.exec(a.steps || [], c); return c.result; } finally { ctx.run.depth--; } },
  async try(rt, s, ctx) { try { await rt.exec(s.steps || [], ctx); } catch (e) { if (e === STOP) throw e; rt.note({ text: `接住了：${plainError(e)}`, node: ctx.node }); rt.local(ctx, 'error', { message: plainError(e) }); await rt.exec(s.catch || [], ctx); } },
  async wait(rt, s, ctx, r) { await rt.ui.wait(Math.min(60, Math.max(0, +r(s.seconds ?? 1) || 0))); }, stop() { throw STOP; }, fail(rt, s, ctx, r) { throw new AppError(String(r(s.message) || '停下來了')); }, log(rt, s, ctx, r) { rt.note({ text: String(typeof r(s.text) === 'object' ? JSON.stringify(toPlain(r(s.text))) : r(s.text)), node: ctx.node }); },
  async http(rt, s, ctx, r) { const url = String(r(s.url) || ''); let host; try { host = new URL(url).host; } catch { throw new AppError(`「${url || '空的'}」不是完整的網址，要用 https:// 開頭。`); } if (rt.memory) { rt.note({ text: `（測試）不會真的連到 ${host}`, node: ctx.node }); return s.mock === undefined ? {} : parse(s.mock, s.as_type); } if (rt.offline.peek()) throw new AppError('現在沒有網路，連上之後再試一次。'); await rt.need('net:' + host); return rt.ui.http({ url, method: s.method || 'GET', headers: toPlain(r(s.headers)) || {}, query: toPlain(r(s.query)) || undefined, body: s.body === undefined || s.body === '' ? undefined : toPlain(parse(r(s.body), 'json')), as: s.as_type || 'json', connection: s.connection || null }); },
  // 在這台裝置上做，不連網也不問模型
  async digest(rt, s, ctx, r) { const { digest, noteText } = await import('./digest.mjs'), id = r(s.note); if (!id) return digest(r(s.text)); if (rt.memory) return digest(String(rt.scope(ctx).item?.excerpt || '（測試用的筆記）')); const { text, local } = noteText(id); return { ...digest(text), local }; },
  async ai(rt, s, ctx, r) { const prompt = String(r(s.prompt) || ''); if (rt.memory) { rt.note({ text: '（測試）不會真的問 AI', node: ctx.node }); return s.mock === undefined ? (s.json ? parse(s.json, 'json') : '（測試用的回答）') : parse(s.mock, s.json ? 'json' : 'text'); } if (rt.offline.peek()) throw new AppError('現在沒有網路，AI 用不了。'); await rt.need('ai'); return rt.ui.ai({ prompt, json: s.json ? parse(s.json, 'json') : null, own: rt.app?.helper }); },
  async flow(rt, s, ctx, r) { if (rt.memory) return void rt.note({ text: '（測試）不會真的執行流程', node: ctx.node }); await rt.need('flow'); return rt.ui.flow(rt.app.flows?.[s.flow] || s.flow, toPlain(r(s.data)) || {}); },
  async file(rt, s, ctx, r) { const op = s.op || 'pick'; if (op === 'save') return void rt.ui.save(String(r(s.name) || '檔案.txt'), textual(r(s.content))); if (op === 'export') return void (await rt.ui.exportTable(rt.mustTable(s.table), s.format || 'csv')); if (op === 'import') return void (await rt.ui.importTable(rt.mustTable(s.table))); const files = await rt.ui.pick({ accept: s.accept || '', text: op === 'text' }); if (!files?.length) throw STOP; return op === 'text' ? files[0] : files; },
  async copy(rt, s, ctx, r) { await rt.ui.copy(textual(r(s.text))); }, async share(rt, s, ctx, r) { await rt.ui.share({ text: textual(r(s.text)), url: r(s.url) || undefined }); }, async speak(rt, s, ctx, r) { await rt.ui.speak(textual(r(s.text)), rt.app?.helper); }, sound(rt, s) { rt.ui.sound(s.name || 'done'); },
  async code(rt, s, ctx, r) { return rt.ui.code(s.code || '', { ...toPlain(r(s.input)), vars: toPlain(rt.vars.all()), item: toPlain(rt.scope(ctx).item), event: toPlain(ctx.event || {}) }); }
};
const textual = (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map((x) => (rowInfo(x) ? x.title : textual(x))).join('\n') : rowInfo(v) ? v.title : typeof v === 'object' ? JSON.stringify(toPlain(v), null, 2) : String(v));
const rowIds = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rowInfo(v) ? rowInfo(v).item.id : v]));

/** 沒有畫面時用的：什麼都不會真的送出去，做了什麼都記在 said */
export function quietUI(answers = {}) {
  const said = [], say = (what, v) => { said.push([what, v]); return v; };
  return { said, toast: (text, o = {}) => { say(o.tone === 'bad' ? 'error' : 'toast', text); }, push: async (o) => { say('push', o.body); }, confirm: async (o) => { say('confirm', o.title); return answers.confirm ?? true; }, ask: async (o) => { say('ask', o.title); return answers.ask ?? '測試'; }, allow: async (id) => { say('allow', id); return answers.allow ?? true; }, url: (u) => { say('url', u); }, copy: async (t) => { say('copy', t); }, share: async (o) => { say('share', o.text); }, speak: async (t) => { say('speak', t); }, sound: (n) => { say('sound', n); }, wait: async () => {}, pick: async (o) => { say('pick', o.accept); return answers.files || (o.text ? ['測試文字'] : []); }, save: (n) => { say('save', n); }, exportTable: async (t, f) => { say('export', `${t.name}.${f}`); }, importTable: async (t) => { say('import', t.name); }, http: async (o) => { say('http', o.url); return answers.http?.(o) ?? {}; }, ai: async (o) => { say('ai', o.prompt); return answers.ai?.(o) ?? ''; }, flow: async (id) => { say('flow', id); }, code: async () => { say('code'); return answers.code ?? null; }, top() {} };
}

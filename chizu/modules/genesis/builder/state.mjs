// 編輯器的狀態：現在在哪一頁、選了誰、改了什麼、怎麼退回去。改動直接寫進 app.spec，所以關掉再開還在。
import { signal, batch, untracked } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { toast } from '../../../core/ui.mjs';
import { specOf, saveSpec, screens, screenOf, findNode, updateNode, removeNodes, insertNodes, moveNodes, duplicateNode, nudgeNode, freshIds, makeNode, compOf, list, nodeId, defaultsOf, fakeRows } from '../../../genesis/index.mjs';

const KEEP = 120, HEAD = ['title', 'icon', 'color', 'desc'];
const editors = new Map();
/** 同一個應用共用一份，換模式、換頁回來還記得選了什麼、可以繼續復原 */
/** 試用的資料：有寫範例就用範例，沒有的表才補假的 */
export function fakeOrOwn(spec, n = 6) { const fake = fakeRows(spec, n); return Object.fromEntries(spec.tables.filter((t) => !t.kind).map((t) => [t.id, t.rows?.length ? t.rows : fake[t.id] || []])); }
export const editorOf = (id) => { if (!editors.has(id)) editors.set(id, new Editor(id)); return editors.get(id); };

export class Editor {
  constructor(id) {
    this.id = id; const spec = this.peek(); this.screen = signal(spec?.start || spec?.pages[0]?.id || null); this.sel = signal([]); this.hover = signal(null); this.device = signal(['tablet', 'desktop'].includes(spec?.device) ? spec.device : 'phone'); this.night = signal(null);
    this.past = signal([]); this.next = signal([]); this.drag = signal(null); this.panel = signal(null); this.console = signal(null); this.focus = signal(null); this.rt = { current: null }; this.trying = signal(false); this.trial = signal(null); this.lookAt = null; this.clip = null; this.kept = false;
  }
  get app() { return store.get(this.id); }
  get spec() { return specOf(this.app); }
  peek() { return untracked(() => specOf(store.peek(this.id))); }
  // ---------- 改 ----------
  #now(label, key) { const a = store.peek(this.id); return { spec: this.peek(), ...Object.fromEntries(HEAD.map((k) => [k, a[k]])), label, key, at: Date.now() }; }
  // 復原時資料表的欄位和流程保持現在的樣子：那些牽涉到真的資料，要從「資料」或版本退回
  #keep(spec) { const now = this.peek(); return { ...spec, automations: now.automations, tables: now.tables.map((t) => { const old = spec.tables.find((x) => x.id === t.id); return old && old.on !== t.on ? { ...t, on: old.on } : t; }) }; }
  #write(state, label) { const { spec } = state; store.tx(label, () => store.update(this.id, { spec, ...Object.fromEntries(HEAD.filter((k) => state[k] !== undefined).map((k) => [k, state[k]])) }), { undo: false }); }
  /** fn(規格) → 新規格。key 相同而且連續的（打字、拉滑桿）併成一步 */
  change(fn, label = '修改', { key = null, head = null } = {}) {
    const spec = this.peek(), next = typeof fn === 'function' ? fn(spec) : fn; if ((!next || next === spec) && !head) return false; if (!this.kept) { this.kept = true; snapshot(this.id, '開始編輯前').catch(() => {}); }
    const last = this.past.peek().at(-1), same = key && last?.key === key && Date.now() - last.at < 1200; if (same) last.at = Date.now(); else this.past.value = [...this.past.peek().slice(-KEEP + 1), this.#now(label, key)]; this.next.value = []; this.#write({ spec: next || spec, ...head }, label); return true;
  }
  #step(from, to, say) { const l = from.peek(), s = l.at(-1); if (!s) return; batch(() => { to.value = [...to.peek(), this.#now(s.label)]; from.value = l.slice(0, -1); this.#write({ ...s, spec: this.#keep(s.spec) }, `${say}${s.label}`); this.#settle(); }); this.hush?.(); this.hush = toast(`${say}「${s.label}」`, { ms: 1400 }); }
  undo() { this.#step(this.past, this.next, '復原'); } redo() { this.#step(this.next, this.past, '重做'); }
  /** 會動到資料表或流程的改動：連真的資料庫一起改，並先留一份版本 */
  async save(fn, label, o = {}) { const spec = this.peek(), next = typeof fn === 'function' ? fn(spec) : fn; if (!next || next === spec) return null; const before = this.#now(label); const app = await saveSpec(this.id, next, { label, ...o }); this.past.value = [...this.past.peek().slice(-KEEP + 1), before]; this.next.value = []; this.#settle(); return app; }
  #settle() { const now = this.peek(); this.sel.value = this.sel.peek().filter((id) => findNode(now, id)); if (!screenOf(now, this.screen.peek())) this.screen.value = now.pages[0]?.id || null; }
  /** 大改之前先留一份版本 */
  async guard(label) { await snapshot(this.id, `${label}之前`, { force: true }); }
  // ---------- 選 ----------
  open(id) { if (!screenOf(this.peek(), id)) return; batch(() => { if (this.screen.peek() !== id) this.sel.value = []; this.screen.value = id; }); }
  select(ids, { screen } = {}) { batch(() => { if (screen && screen !== this.screen.peek()) this.screen.value = screen; this.sel.value = list(ids); }); }
  /** 跳到某個節點（從錯誤清單、測試結果點過來） */
  /** 試一下：畫布換成真的在跑的（用試用的資料）。回來編輯時停在剛剛看的那一頁 */
  tryOut(on) { if (on === this.trying.peek()) return; const rt = this.trial.peek(), at = !on && (rt?.dialogs.peek().at(-1)?.id || rt?.page.peek().id); batch(() => { this.trying.value = on; this.panel.value = null; if (at && at !== this.screen.peek()) this.open(at); }); }
  /** 試的時候翻到某一頁；講某一筆的頁拿第一筆來看，對話框就打開它 */
  showTrial(id) { const rt = this.trial.peek(), s = rt && screenOf(this.peek(), id); if (!s) return; if (s.kind !== 'page') return rt.open(id, {}, {}); const first = s.o.of && rt.table(s.o.of)?.items[0]?.id; rt.show(id, first ? { id: first } : {}, { replace: true }); }
  reveal(id) { const hit = findNode(this.peek(), id); if (hit) this.select([id], { screen: hit.screen.id }); return !!hit; }
  one() { const id = this.sel.peek(); return id.length === 1 ? findNode(this.peek(), id[0]) : null; }
  // ---------- 節點 ----------
  patch(id, patch, label = '修改元件', key) { return this.change((s) => updateNode(s, id, patch), label, { key }); }
  prop(id, name, value, key) { const n = findNode(this.peek(), id)?.node; return this.patch(id, (x) => ({ ...x, props: trim({ ...x.props, [name]: value }, compOf(x.type)) }), `改${compOf(n?.type)?.props.find((p) => p.id === name)?.label || '內容'}`, key || `${id}.${name}`); }
  /** 放進新的元件。沒說放哪裡：選到容器就放裡面，選到元件就放它後面，都沒有就放這一頁最後 */
  add(type, at, patch) {
    const spec = this.peek(), node = { ...withIds(makeNode(type, patch)), id: nodeId() }, sel = this.one(); at ||= sel && sel.screen.id === this.screen.peek() ? (compOf(sel.node.type)?.kids && sel.node.type !== 'tabs' ? { into: sel.node.id } : { into: sel.parent?.id || sel.screen.id, index: sel.index + 1 }) : { into: this.screen.peek() };
    const table = compOf(type).data && !node.data ? spec.tables.find((t) => !t.kind)?.id || spec.tables[0]?.id : null; if (table && !(compOf(type).data === 'value')) node.data = compOf(type).data === 'chart' ? chartData(spec, table) : { table }; if (type === 'form' && !node.props.table && spec.tables[0]) node.props.table = spec.tables[0].id; if (compOf(type).item && table) node.props = { ...node.props, ...itemProps(spec, table, node.props, type) };
    this.change((s) => insertNodes(s, [node], at), `加入${compOf(type).name}`); this.sel.value = [node.id]; return node.id;
  }
  move(ids, at) { const ok = this.change((s) => moveNodes(s, ids, at), '移動元件'); return ok; }
  remove(ids = this.sel.peek()) { if (!ids.length) return; const n = ids.length === 1 ? findNode(this.peek(), ids[0]) : null; this.change((s) => removeNodes(s, ids), n ? `刪除${n.node.name || compOf(n.node.type)?.name || '元件'}` : `刪除 ${ids.length} 個元件`); this.sel.value = n?.parent ? [n.parent.id] : []; }
  duplicate(id = this.sel.peek()[0]) { if (!id) return; let made; this.change((s) => { const r = duplicateNode(s, id); made = r.id; return r.spec; }, '複製元件'); this.sel.value = [made]; }
  nudge(dir, id = this.sel.peek()[0]) { if (id) this.change((s) => nudgeNode(s, id, dir), dir < 0 ? '往前移' : '往後移'); }
  copy(cut) { const spec = this.peek(), nodes = this.sel.peek().map((id) => findNode(spec, id)?.node).filter(Boolean); if (!nodes.length) return; this.clip = structuredClone(nodes); if (cut) this.remove(); toast(cut ? '已剪下' : '已複製，按 Ctrl＋V 貼上', { ms: 1400 }); }
  paste() { if (!this.clip) return; const nodes = this.clip.map(freshIds), sel = this.one(), at = sel ? { into: sel.parent?.id || sel.screen.id, index: sel.index + 1 } : { into: this.screen.peek() }; this.change((s) => insertNodes(s, nodes, at), '貼上'); this.sel.value = nodes.map((n) => n.id); }
  /** 把選到的包進一個容器 */
  wrap(type = 'stack') { const ids = this.sel.peek(), spec = this.peek(), first = ids.length && findNode(spec, ids[0]); if (!first) return; const nodes = ids.map((id) => findNode(spec, id)?.node).filter(Boolean), box = { ...makeNode(type), id: nodeId(), children: nodes }; this.change((s) => { const at = { into: first.parent?.id || first.screen.id, index: first.index }; return insertNodes(removeNodes(s, ids), [box], at); }, `包進${compOf(type).name}`); this.sel.value = [box.id]; }
  unwrap(id = this.sel.peek()[0]) { const hit = findNode(this.peek(), id); if (!hit?.node.children?.length) return; const kids = hit.node.children; this.change((s) => insertNodes(removeNodes(s, [id]), kids, { into: hit.parent?.id || hit.screen.id, index: hit.index }), '拆開容器'); this.sel.value = kids.map((k) => k.id); }
}
/** 跟預設一樣的屬性不存，規格才看得懂 */
export function trim(props, d) { const def = d ? defaultsOf(d.type) : {}, out = {}; for (const [k, v] of Object.entries(props)) if (v !== undefined && !(k in def && JSON.stringify(def[k]) === JSON.stringify(v)) && !(v === '' && !(k in def))) out[k] = v; return out; }
const withIds = (n) => (n.children ? { ...n, children: n.children.map((c) => ({ ...withIds({ ...makeNode(c.type), ...c }), id: nodeId() })) } : n);
const chartData = (spec, table) => { const f = spec.tables.find((t) => t.id === table)?.fields || [], g = f.find((x) => ['select', 'status'].includes(x.type)) || f.find((x) => x.type === 'date') || f[0]; return { table, group: g?.id || 'title', calc: 'count', ...(g?.type === 'date' ? { bucket: 'month' } : null) }; };
// 剛放進來的清單自動接上看起來最合理的欄位；元件預設要的欄位這張表沒有，就換成最像的
function itemProps(spec, table, props, type) {
  const f = spec.tables.find((t) => t.id === table)?.fields || [], of = (...types) => f.find((x) => types.includes(x.type)), out = {}, path = (x) => (x ? `{{item.${x.id}}}` : ''), all = { ...defaultsOf(type), ...props }, put = (k, x) => { if (k in all && x) out[k] = path(x); };
  put('image', of('image')); put('badge', of('status', 'select')); put('sub', of('text', 'select', 'number')); put('date', of('date', 'daterange')); put('rating', of('rating')); if ('title' in all) out.title = '{{item.title}}';
  for (const [k, v] of Object.entries(all)) { const id = /^\{\{item\.(\w+)\}\}$/.exec(typeof v === 'string' ? v : '')?.[1]; if (id && id !== 'title' && id !== 'id' && !(k in out) && !f.some((x) => x.id === id)) out[k] = path(of('longtext', 'text', 'select', 'status')); } return out;
}
/** 頁面叫什麼。標題是算式的（一筆資料的內頁）就說是哪張表的一筆 */
export const screenName = (spec, o) => (String(o?.title || '').includes('{{') ? (spec.tables.find((t) => t.id === o.of) ? `${spec.tables.find((t) => t.id === o.of).name}的內頁` : o.id) : o?.title || o?.id || '');
export const screenList = (spec) => screens(spec).map((s) => ({ ...s.o, kind: s.kind, label: screenName(spec, s.o) }));
/** 元件在清單裡叫什麼：自己取的名字、上面的字，都沒有就叫種類 */
export function labelOf(n) { if (!n) return ''; if (n.name) return n.name; const said = [n.props?.text, n.props?.title, n.props?.label].map((v) => String(v || '').replace(/\{\{.*?\}\}/g, '…').trim()).find((v) => /[^…\s・:：/|()（）-]/.test(v)); return said ? said.slice(0, 24) : compOf(n.type)?.name || n.type || ''; }

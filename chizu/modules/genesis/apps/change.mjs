// 用一句話改現有的應用：先用規則，看不懂的才交給模型；模型也只能回同一套改動。套用前一定先留一份版本。
import { store } from '../../../core/store.mjs';
import { versionsOf } from '../../../core/versions.mjs';
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { specOf, saveSpec } from '../../../genesis/install.mjs';
import { list } from '../../../genesis/spec.mjs';
import { editByRules } from '../generate/edit.mjs';
import { applyOps, OP_NAMES } from '../generate/ops.mjs';
import { mend } from '../generate/mend.mjs';
import { diffSpec } from '../generate/diff.mjs';
import { cleanPart, iconNames, fixIcons } from '../generate/clean.mjs';
import { editAsk } from '../generate/prompts.mjs';
import { modelFor, askJSON } from '../generate/model.mjs';

// 給模型看的現況：留 id 才指得到要改的元件；太長就只給大綱
const node = (n, full) => ({ id: n.id, type: n.type, ...(full ? { props: n.props, ...(n.data ? { data: n.data } : null), ...(n.bind ? { bind: n.bind } : null), ...(n.on ? { on: n.on } : null) } : { text: n.props?.text || n.props?.title || undefined }), ...(n.children?.length ? { children: n.children.map((c) => node(c, full)) } : null) });
function outline(s) { const of = (full) => JSON.stringify({ name: s.name, theme: s.theme, tables: s.tables.map((t) => ({ id: t.id, name: t.name, titleName: t.titleName, fields: t.fields?.map((f) => ({ id: f.id, name: f.name, type: f.type, ...(f.options ? { options: f.options.map((o) => o.name) } : null) })) })), vars: s.vars.map((v) => v.id), pages: s.pages.map((p) => ({ id: p.id, title: p.title, ...(p.of ? { of: p.of } : null), children: p.children.map((c) => node(c, full)) })), dialogs: s.dialogs.map((d) => ({ id: d.id, title: d.title, children: d.children.map((c) => node(c, full)) })) }), whole = of(true); return whole.length < 14000 ? whole : of(false); }
const RISKY = new Set(['dropField', 'dropPage', 'dropNode', 'dropAction']);
/** 模型的回覆 → 認得的改動。一件一件試，套了會壞的不收 */
export function readChanges(raw, base, known) {
  const { value, dropped } = cleanPart(raw), changes = [], cannot = list(value.cannot).map(String).slice(0, 5).concat(dropped); let now = base;
  for (const c of list(fixIcons(value, known, 'pencil').changes).slice(0, 20)) { const ops = list(c?.ops).filter((o) => o && OP_NAMES.includes(o.op)); if (!ops.length) continue; const title = String(c.title || '修改').slice(0, 40), r = applyOps(now, ops); if (r.skipped.length === ops.length) { cannot.push(`${title}：${r.skipped[0].why}`); continue; } let next; try { next = tidy(r.spec); } catch (e) { cannot.push(`${title}：${e.message}`); continue; } changes.push({ icon: c.icon || 'pencil', title, sub: String(c.sub || '').slice(0, 60), risky: ops.some((o) => RISKY.has(o.op)), ops, note: next.dropped[0] }); now = next.spec; }
  return { changes, cannot };
}
const tidy = (spec) => { const { spec: s } = normalizeApp(spec), m = mend(s); if (m.left.length) throw new Error(m.left[0].text); return m; };
/** 一句話 → { spec 現在的, changes, left 看不懂的, have 本來就有的, cannot 做不到的, asked 有沒有用到模型 } */
export async function planChange(app, said, { model = true, provider, signal, onUse, onText } = {}) {
  const spec = specOf(app), r = editByRules(spec, said), out = { spec, changes: r.changes, left: r.left, have: r.have, cannot: [], asked: false }, p = model && r.left.length ? modelFor(provider || app.helper?.provider) : null; if (!p) return number(out);
  const base = applyOps(spec, r.changes.flatMap((c) => c.ops)).spec, got = readChanges(await askJSON(editAsk({ spec: outline(base), said: r.left.join('，') }), { provider: p, signal, onUse, onText }), base, await iconNames()); return number({ ...out, asked: true, left: got.changes.length || got.cannot.length ? [] : r.left, changes: [...r.changes, ...got.changes], cannot: got.cannot });
}
const number = (o) => ({ ...o, changes: o.changes.map((c, i) => ({ ...c, id: 'c' + (i + 1) })) });
/** 勾著的改動套上去會變怎樣 → { spec, diff, skipped } */
export function tryChanges(spec, changes, counts) { const r = applyOps(spec, changes.filter((c) => !c.off).flatMap((c) => c.ops)), m = tidy(r.spec); return { spec: m.spec, diff: diffSpec(spec, m.spec, { counts }), skipped: [...r.skipped.map((x) => x.why), ...m.dropped] }; }

/** 版本：動到頁或資料是中間那一號，只改樣子是最後一號 */
export const bump = (v, d) => { const [a = 1, b = 0, c = 0] = String(v || '1.0.0').split('.').map((x) => +x || 0); return d?.tables.length || d?.screens.some((s) => s.how !== 'edit') ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`; };
/** 套用。使用者在資料頁改過的欄位先寫回規格，這樣留下來的版本才是完整的 */
export async function applySpec(id, next, { label, note } = {}) {
  const app = store.peek(id), now = specOf(app); if (JSON.stringify(now) !== JSON.stringify(app.spec)) store.update(id, { spec: now }, { undo: false, keepTime: true }); return saveSpec(id, next, { label: label || `改造「${app.title}」`, note });
}
/** 以前的版本，新到舊；內容和前後一樣的只留一個 */
export async function historyOf(id) { const out = []; let last = ''; for (const v of await versionsOf(id)) { if (!v.data?.spec) continue; const { version, ...rest } = v.data.spec, key = JSON.stringify(rest); if (key === last) continue; last = key; out.push({ key: v.key, at: v.at, why: v.label || v.reason || '', version: version || '1.0.0', data: v.data }); } return out; }
export async function restore(id, v) { const now = store.peek(id), { data } = v; return applySpec(id, { ...data.spec, name: data.title || data.spec.name, icon: data.icon || data.spec.icon, color: data.color || data.spec.color, version: v.version }, { label: `「${now.title}」回到 V${v.version}`, note: `回到 V${v.version} 之前` }); }

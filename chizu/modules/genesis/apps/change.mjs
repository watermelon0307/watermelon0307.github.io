// 用一句話改現有的應用：先用規則，看不懂的才交給模型；模型也只能回同一套改動。套用前一定先留一份版本。
import { store } from '../../../core/store.mjs';
import { versionsOf } from '../../../core/versions.mjs';
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { specOf, saveSpec, appTables } from '../../../genesis/install.mjs';
import { list } from '../../../genesis/spec.mjs';
import { isEmpty } from '../../../views/fields.mjs';
import { editByRules } from '../generate/edit.mjs';
import { applyOps, OP_NAMES } from '../generate/ops.mjs';
import { topOf, round } from '../generate/ops-data.mjs';
import { mend } from '../generate/mend.mjs';
import { diffSpec } from '../generate/diff.mjs';
import { cleanPart, iconNames, fixIcons } from '../generate/clean.mjs';
import { editAsk } from '../generate/prompts.mjs';
import { modelFor, askJSON } from '../generate/model.mjs';

// 給模型看的現況：留 id 才指得到要改的元件；太長就只給大綱
const node = (n, full) => ({ id: n.id, type: n.type, ...(full ? { props: n.props, ...(n.data ? { data: n.data } : null), ...(n.bind ? { bind: n.bind } : null), ...(n.on ? { on: n.on } : null) } : { text: n.props?.text || n.props?.title || undefined }), ...(n.children?.length ? { children: n.children.map((c) => node(c, full)) } : null) });
function outline(s) { const of = (full) => JSON.stringify({ name: s.name, theme: s.theme, tables: s.tables.map((t) => ({ id: t.id, name: t.name, titleName: t.titleName, fields: t.fields?.map((f) => ({ id: f.id, name: f.name, type: f.type, ...(f.options ? { options: f.options.map((o) => o.name) } : null) })) })), vars: s.vars.map((v) => v.id), pages: s.pages.map((p) => ({ id: p.id, title: p.title, ...(p.of ? { of: p.of } : null), children: p.children.map((c) => node(c, full)) })), dialogs: s.dialogs.map((d) => ({ id: d.id, title: d.title, children: d.children.map((c) => node(c, full)) })) }), whole = of(true); return whole.length < 14000 ? whole : of(false); }
const RISKY = new Set(['dropField', 'dropPage', 'dropNode', 'dropAction', 'scale']);
/** 模型的回覆 → 認得的改動。一件一件試，套了會壞的不收 */
export function readChanges(raw, base, known) {
  const { value, dropped } = cleanPart(raw), changes = [], cannot = list(value.cannot).map(String).slice(0, 5).concat(dropped); let now = base;
  for (const c of list(fixIcons(value, known, 'pencil').changes).slice(0, 20)) { const ops = list(c?.ops).filter((o) => o && OP_NAMES.includes(o.op)); if (!ops.length) continue; const title = String(c.title || '修改').slice(0, 40), r = applyOps(now, ops); if (r.skipped.length === ops.length) { cannot.push(`${title}：${r.skipped[0].why}`); continue; } let next; try { next = tidy(r.spec); } catch (e) { cannot.push(`${title}：${e.message}`); continue; } changes.push({ icon: c.icon || 'pencil', title, sub: String(c.sub || '').slice(0, 60), risky: ops.some((o) => RISKY.has(o.op)), ops, note: next.dropped[0] }); now = next.spec; }
  return { changes, cannot };
}
const tidy = (spec) => { const { spec: s } = normalizeApp(spec), m = mend(s); if (m.left.length) throw new Error(m.left[0].text); return m; };
/** 一句話 → { spec 現在的, changes, left 看不懂的, near 最接近的改法, have 本來就有的, cannot 做不到的, asked 有沒有用到模型 } */
export async function planChange(app, said, { model = true, provider, signal, onUse, onText } = {}) {
  const spec = specOf(app), r = editByRules(spec, said), out = { spec, changes: r.changes, left: r.left, near: r.near, have: r.have, cannot: [], asked: false }, p = model && r.left.length ? modelFor(provider || app.helper?.provider) : null; if (!p) return number(out);
  const base = applyOps(spec, r.changes.flatMap((c) => c.ops)).spec, got = readChanges(await askJSON(editAsk({ spec: outline(base), said: r.left.join('，') }), { provider: p, signal, onUse, onText }), base, await iconNames()); const solved = got.changes.length > 0 || got.cannot.length > 0; return number({ ...out, asked: true, left: solved ? [] : r.left, near: solved ? [] : r.near, changes: [...r.changes, ...got.changes], cannot: got.cannot });
}
const number = (o) => ({ ...o, changes: o.changes.map((c, i) => ({ ...c, id: 'c' + (i + 1) })) });
/** 勾著的改動套上去會變怎樣 → { spec, diff, impact 會跟著換的資料, skipped } */
export function tryChanges(spec, changes, counts, app) { const r = applyOps(spec, changes.filter((c) => !c.off).flatMap((c) => c.ops)), m = tidy(r.spec); return { spec: m.spec, diff: diffSpec(spec, m.spec, { counts }), impact: app ? impactOf(app, spec, m.spec) : [], skipped: [...r.skipped.map((x) => x.why), ...m.dropped] }; }

/** 幾分制變了幾倍；不是分數、或沒變就是 1 */
const ratio = (a, b) => { const x = topOf(a), y = topOf(b); return x && y ? y / x : 1; };
const pairs = (before, after) => before.tables.flatMap((t) => { const u = !t.kind && after.tables.find((x) => x.id === t.id); return u ? t.fields.map((f) => ({ t, f, to: u.fields.find((x) => x.id === f.id) })).filter((x) => x.to) : []; });
/** 會跟著換的資料，一欄一條，用真的資料算：[{ table, tableName, field, count 幾筆, lost 幾筆會空掉, text }] */
export function impactOf(app, before, after) {
  const live = new Map(appTables(app).map((t) => [t.id, t.source])), say = (f, was, src) => {
    const values = src.items.map((r) => src.get(r, was.id)).filter((v) => !isEmpty(v)), k = ratio(was, f), n = values.length; if (!n) return null;
    if (k !== 1) return { count: n, lost: 0, text: `${n} 筆分數跟著換算，${values[0]} 分變 ${round(values[0] * k)} 分` };
    if (was.type !== f.type) { const { lost = 0, cut = 0 } = src.previewType?.(was.id, f) || {}; return { count: n, lost, text: lost ? `${n - lost} 筆轉得過去，${lost} 筆會空掉` : `${n} 筆都轉得過去${cut ? `，其中 ${cut} 筆只留第一個` : ''}` }; }
    const chose = (o) => values.filter((v) => [v].flat().some((x) => x === o.id || x === o.name)).length, gone = list(was.options).filter((o) => !list(f.options).some((x) => x.id === o.id)).map((o) => [o.name, chose(o)]).filter(([, c]) => c), named = list(was.options).map((o) => [o, list(f.options).find((x) => x.id === o.id && x.name !== o.name)]).filter(([o, x]) => x && chose(o));
    if (gone.length) { const c = gone.reduce((a, [, x]) => a + x, 0); return { count: c, lost: c, text: gone.map(([name, x]) => `${x} 筆選著「${name}」，會變成沒選`).join('、') }; }
    return named.length ? { count: named.reduce((a, [o]) => a + chose(o), 0), lost: 0, text: named.map(([o, x]) => `${chose(o)} 筆從「${o.name}」換成「${x.name}」`).join('、') } : null;
  };
  return pairs(before, after).flatMap(({ t, f, to }) => { const src = live.get(t.id), hit = src && say(to, f, src); return hit ? [{ table: t.id, tableName: t.name, field: to.name, ...hit }] : []; });
}
/** 一句話說完會動到哪裡：「3 個畫面、1 個欄位，42 筆資料跟著換」 */
export function touchLine(diff, impact = []) {
  const n = (x) => x.length, fields = diff.tables.reduce((s, t) => s + n(t.add) + n(t.cut) + n(t.edit), 0), rows = Math.max(0, ...impact.map((x) => x.count)), parts = [n(diff.screens) && `${n(diff.screens)} 個畫面`, fields && `${fields} 個欄位`, n(diff.look) && (diff.look.every((x) => x === '選單') ? '選單' : '整個應用的樣子'), n(diff.other) && `${n(diff.other)} 個設定`].filter(Boolean);
  return parts.length ? parts.join('、') + (rows ? `，${rows} 筆資料跟著換` : '') : '';
}
const scales = (before, after) => pairs(before, after).map(({ t, f, to }) => ({ table: t.id, field: f.id, k: ratio(f, to) })).filter((x) => x.k !== 1), shownRows = new WeakMap();
/** 預覽用的資料：分數先照新的滿分換算，才跟套用之後一樣。同一份計畫只算一次 */
export function previewRows(next, rows, before) {
  if (!next?.spec || !rows) return rows; if (shownRows.has(next)) return shownRows.get(next); const out = { ...rows };
  for (const { table, field, k } of scales(before, next.spec)) out[table] = (out[table] || []).map((r) => (typeof r[field] === 'number' ? { ...r, [field]: round(r[field] * k) } : typeof r.props?.[field] === 'number' ? { ...r, props: { ...r.props, [field]: round(r.props[field] * k) } } : r));
  shownRows.set(next, out); return out;
}
/** 分數換算。變小要在換欄位之前算，不然 80 分會先被壓成滿分 5 分 */
function rescaler(id, before, after) {
  const l = scales(before, after);
  const run = (some) => () => { for (const { table, field, k } of some) { const col = store.peek(id).tables?.[table]; for (const trash of [false, true]) for (const r of store.all('record', { trash })) if (r.collectionId === col && typeof r.props?.[field] === 'number') store.update(r.id, { props: { ...r.props, [field]: round(r.props[field] * k) } }, { keepTime: true }); } };
  return { before: run(l.filter((x) => x.k < 1)), after: run(l.filter((x) => x.k > 1)) };
}

/** 版本：動到頁或資料是中間那一號，只改樣子是最後一號 */
export const bump = (v, d) => { const [a = 1, b = 0, c = 0] = String(v || '1.0.0').split('.').map((x) => +x || 0); return d?.tables.length || d?.screens.some((s) => s.how !== 'edit') ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`; };
/** 套用。使用者在資料頁改過的欄位先寫回規格，這樣留下來的版本才是完整的 */
export async function applySpec(id, next, { label, note } = {}) {
  const app = store.peek(id), now = specOf(app); if (JSON.stringify(now) !== JSON.stringify(app.spec)) store.update(id, { spec: now }, { undo: false, keepTime: true }); return saveSpec(id, next, { label: label || `改造「${app.title}」`, note, ...rescaler(id, now, next) });
}
/** 以前的版本，新到舊；內容和前後一樣的只留一個 */
export async function historyOf(id) { const out = []; let last = ''; for (const v of await versionsOf(id)) { if (!v.data?.spec) continue; const { version, ...rest } = v.data.spec, key = JSON.stringify(rest); if (key === last) continue; last = key; out.push({ key: v.key, at: v.at, why: v.label || v.reason || '', version: version || '1.0.0', data: v.data }); } return out; }
export async function restore(id, v) { const now = store.peek(id), { data } = v; return applySpec(id, { ...data.spec, name: data.title || data.spec.name, icon: data.icon || data.spec.icon, color: data.color || data.spec.color, version: v.version }, { label: `「${now.title}」回到 V${v.version}`, note: `回到 V${v.version} 之前` }); }

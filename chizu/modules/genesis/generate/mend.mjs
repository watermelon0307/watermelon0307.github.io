// 把跑不起來的地方收掉，留下能用的部分。先試著只拿掉出錯的那一格，還是不行才拿掉整個元件。
import { validateApp } from '../../../genesis/validate.mjs';
import { compOf } from '../../../genesis/catalog.mjs';
import { findNode, updateNode, removeNodes, list } from '../../../genesis/spec.mjs';

export const errorsIn = (spec) => validateApp(spec).filter((x) => x.level === 'error');
const without = (o, k) => { const { [k]: _, ...rest } = o; return rest; };
function* lighter(n) {
  for (const [k, v] of Object.entries(n.props || {})) if (typeof v === 'string' && v.includes('{{')) { const cut = v.split('・').filter((x) => !x.includes('{{')).join('・'); if (cut && cut !== v) yield { ...n, props: { ...n.props, [k]: cut } }; }
  for (const k of Object.keys(n.props || {})) yield { ...n, props: without(n.props, k) };
  if (n.show !== undefined) yield without(n, 'show'); if (n.style) yield without(n, 'style');
  if (n.data) { if (n.data.sort) yield { ...n, data: without(n.data, 'sort') }; for (const k of Object.keys(n.data.filter || {})) yield { ...n, data: { ...n.data, filter: without(n.data.filter, k) } }; if (n.data.filter) yield { ...n, data: without(n.data, 'filter') }; if (n.data.search) yield { ...n, data: without(n.data, 'search') }; }
  for (const [e, steps] of Object.entries(n.on || {})) { for (let i = 0; i < list(steps).length; i++) yield { ...n, on: { ...n.on, [e]: steps.filter((_, j) => j !== i) } }; yield { ...n, on: without(n.on, e) }; }
}
const nameOf = (n) => { const t = [n?.props?.text, n?.props?.title, n?.props?.label].find((x) => typeof x === 'string' && x && !x.includes('{{')); return `${compOf(n?.type)?.name || n?.type || '元件'}${t ? `「${t}」` : ''}`; };
/** 規格 → { spec, dropped:[白話說明], left:[還剩的錯] } */
export function mend(input, { rounds = 40 } = {}) {
  let spec = input; const dropped = [];
  for (let i = 0; i < rounds; i++) {
    const bad = errorsIn(spec); if (!bad.length) return { spec, dropped, left: [] };
    const x = bad.find((b) => b.node && findNode(spec, b.node)), of = (s) => errorsIn(s).filter((b) => b.node === x.node).length;
    if (x) { const { node } = findNode(spec, x.node), now = of(spec); let next = null; if (compOf(node.type)) for (const v of lighter(node)) { const s = updateNode(spec, node.id, () => v); if (of(s) < now) { next = s; break; } } dropped.push(next ? `${nameOf(node)}少了一格：${x.text}` : `拿掉${nameOf(node)}：${x.text}`); spec = next || removeNodes(spec, [node.id]); continue; }
    const m = String(bad[0].path || '').match(/^(tables|vars|actions|automations|dialogs|pages)\.(\w+)(?:\.fields\.(\d+))?/); if (!m) return { spec, dropped, left: bad };
    const [, key, at, field] = m, l = spec[key], k = /^\d+$/.test(at) ? +at : l.findIndex((o) => o.id === at); if (!l[k] || (key === 'pages' && l.length < 2)) return { spec, dropped, left: bad };
    dropped.push(`拿掉${field !== undefined ? `「${l[k].name}」的「${l[k].fields[field]?.name || ''}」` : `「${l[k].name || l[k].title || l[k].id}」`}：${bad[0].text}`);
    spec = { ...spec, [key]: field !== undefined ? l.map((t, n) => (n === k ? { ...t, fields: t.fields.filter((_, f) => f !== +field) } : t)) : l.filter((_, n) => n !== k) };
  }
  return { spec, dropped, left: errorsIn(spec) };
}

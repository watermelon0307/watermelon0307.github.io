// 外掛畫面的檢查：外掛回來的是一棵「要顯示什麼」的樹，不是 HTML。這裡只留認得的零件和欄位，其餘丟掉；顏色、路徑、網址都照規則驗過。
// 純函式。新增零件要同時改這裡、ui.mjs（怎麼畫）、inside.mjs（外掛怎麼寫）和 README。
export const MAX = { nodes: 2500, depth: 14, text: 8000, shapes: 1200, rows: 400, options: 300 };
export const TONES = ['cheese', 'caramel', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa', 'red', 'gray'];
const PAINTS = new Set(['none', 'ink', 'ink-2', 'ink-3', 'line', 'line-2', 'surface', 'surface-2', 'bg', 'accent', 'accent-soft', 'accent-line', 'ok', 'warn', 'bad', ...TONES.flatMap((t) => [t, t + '-soft', t + '-ink'])]);
const GAP = ['none', 's', 'm', 'l'], ALIGN = ['start', 'center', 'end', 'stretch', 'baseline'], SIZE = ['s', 'm', 'l', 'xl'];
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), num = (v) => typeof v === 'number' && Number.isFinite(v);

const S = (max = MAX.text) => (v) => (v === undefined || v === null ? undefined : String(typeof v === 'object' ? '' : v).slice(0, max));
const N = (v) => (num(+v) && v !== '' && v !== null && typeof v !== 'object' ? Math.max(-1e12, Math.min(1e12, +v)) : undefined), B = (v) => (v === undefined ? undefined : !!v);
const one = (list) => (v) => (list.includes(v) ? v : undefined), name = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : undefined);
const icon = (v) => (typeof v === 'string' && (/^[a-z][a-z0-9-]{0,40}$/.test(v) || /^[^\x00-\x7F]{1,8}$/.test(v)) ? v : undefined);
const small = (v) => { if (v === undefined) return undefined; try { const s = JSON.stringify(v); return s && s.length <= 4000 ? JSON.parse(s) : undefined; } catch { return undefined; } };
export const paint = (v) => (PAINTS.has(v) ? (v === 'none' ? 'none' : `var(--${v})`) : /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : undefined);
const color = (v) => (paint(v) === undefined ? undefined : v);
/** 只能是芝芝的頁面（#/…）或一般網址 */
export const safeLink = (v) => { if (typeof v !== 'string' || v.length > 2000) return undefined; if (/^#\/[^\s<>"]*$/.test(v)) return v; try { const u = new URL(v); return ['https:', 'http:', 'mailto:', 'tel:'].includes(u.protocol) ? u.href : undefined; } catch { return undefined; } };
// 圖片只收直接寫在裡面的資料：讓它放外面的網址，等於能偷偷回報「你正在看」
const picture = (v) => (typeof v === 'string' && v.length < 1.5e6 && /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
const options = (v) => (Array.isArray(v) ? v.slice(0, MAX.options).map((o) => (isObj(o) ? { v: small(o.v ?? o.value), label: S(80)(o.label ?? o.v), icon: icon(o.icon) } : { v: small(o), label: S(80)(o) })) : []);
const cells = (v) => (Array.isArray(v) ? v.slice(0, 40).map((c) => S(500)(c) ?? '') : []);
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]{1,30000}$/;
const SHAPES = { circle: ['x', 'y', 'r'], rect: ['x', 'y', 'w', 'h', 'r'], line: ['x1', 'y1', 'x2', 'y2'], path: [], text: ['x', 'y', 'size'] };
export function cleanShapes(list, max = MAX.shapes) {
  return (Array.isArray(list) ? list : []).slice(0, max).flatMap((q) => {
    if (!isObj(q) || !Object.prototype.hasOwnProperty.call(SHAPES, q.s)) return []; const o = { s: q.s };
    for (const k of [...SHAPES[q.s], 'width', 'op', 'turn']) { const n = N(q[k]); if (n !== undefined) o[k] = n; }
    if (q.s === 'path') { if (typeof q.d !== 'string' || !PATH.test(q.d)) return []; o.d = q.d; } if (q.s === 'text') { o.text = S(120)(q.text) ?? ''; o.anchor = one(['start', 'middle', 'end'])(q.anchor); o.bold = B(q.bold); }
    o.fill = color(q.fill); o.stroke = color(q.stroke); o.round = B(q.round); o.on = name(q.on); o.value = small(q.value); o.label = S(80)(q.label); return [o];
  });
}
const act = { on: name, value: small, disabled: B }, field = { on: name, label: S(60), placeholder: S(120), disabled: B };
const SPEC = {
  col: { gap: one(GAP), align: one(ALIGN), pad: B, fill: B }, row: { gap: one(GAP), align: one(ALIGN), wrap: B, spread: B }, grid: { min: N, gap: one(GAP) }, list: {},
  title: { text: S(200) }, text: { text: S(), size: one(SIZE), tone: one(TONES), bold: B, dim: B, mono: B, serif: B, align: one(['start', 'center', 'end']), lines: N }, num: { value: S(40), unit: S(20), label: S(60), tone: one(TONES), size: one(SIZE) },
  rich: { size: one(SIZE), mono: B, align: one(['start', 'center', 'end']), parts: (v) => (Array.isArray(v) ? v.slice(0, 1500).map((p) => (isObj(p) ? { text: S(400)(p.text) ?? '', tone: one(TONES)(p.tone), bold: B(p.bold), dim: B(p.dim), under: B(p.under), mark: B(p.mark) } : { text: S(400)(p) ?? '' })) : []) },
  icon: { name: icon, size: N, tone: one(TONES) }, chip: { text: S(60), tone: one(TONES), icon, picked: B, ...act }, button: { label: S(40), icon, kind: one(['soft', 'plain']), block: B, small: B, ...act }, link: { label: S(80), to: safeLink },
  input: { value: S(), type: one(['text', 'number', 'date', 'time']), enter: name, mono: B, focus: B, ...field }, area: { value: S(200000), rows: N, mono: B, ...field }, select: { value: small, options, ...field }, seg: { value: small, options, ...field },
  toggle: { checked: B, ...field, value: small }, check: { checked: B, ...field, value: small }, slider: { value: N, min: N, max: N, step: N, unit: S(12), ...field },
  progress: { value: N, max: N, label: S(80), tone: one(TONES) }, ring: { value: N, max: N, text: S(12), label: S(80), tone: one(TONES), size: N },
  item: { title: S(300), sub: S(300), lead: S(12), icon, meta: S(60), tone: one(TONES), checked: B, to: safeLink, ...act }, table: { columns: cells, rows: (v) => (Array.isArray(v) ? v.slice(0, MAX.rows).map(cells) : []), numbers: (v) => (Array.isArray(v) ? v.filter(num) : undefined) },
  chart: { type: one(['bar', 'line']), unit: S(12), label: S(120), target: N, height: N, data: (v) => (Array.isArray(v) ? v.slice(0, 400).filter(isObj).map((d) => ({ label: S(40)(d.label) ?? '', value: N(d.value) ?? 0 })) : []) },
  draw: { w: N, h: N, max: N, label: S(200), shapes: cleanShapes }, image: { src: picture, alt: S(200), w: N }, code: { text: S(200000), copy: B }, md: { text: S(60000) }, empty: { icon, title: S(80), text: S(200) }, divider: {}, space: {}
};
const HOLDS = new Set(['col', 'row', 'grid', 'list']);
export const PARTS = Object.keys(SPEC);

/** 檢查整棵樹 → 乾淨的樹；整棵都不對時丟白話的錯 */
export function cleanTree(tree) {
  let left = MAX.nodes;
  const walk = (n, depth) => {
    if (n === null || n === undefined || n === false || n === true) return null; if (typeof n === 'string' || typeof n === 'number') return { t: 'text', text: String(n).slice(0, MAX.text) };
    if (Array.isArray(n)) return walk({ t: 'col', kids: n }, depth); if (!isObj(n) || !Object.prototype.hasOwnProperty.call(SPEC, n.t)) throw new Error(`不認得的零件：${isObj(n) ? String(n.t).slice(0, 40) : typeof n}`);
    if (depth > MAX.depth) throw new Error(`畫面套太多層了，最多 ${MAX.depth} 層`); if (--left < 0) throw new Error(`畫面的東西太多了，最多 ${MAX.nodes} 個`);
    const out = { t: n.t }; for (const [k, fix] of Object.entries(SPEC[n.t])) { const v = fix(n[k]); if (v !== undefined) out[k] = v; } if (typeof n.key === 'string' || num(n.key)) out.key = String(n.key).slice(0, 80);
    if (HOLDS.has(n.t)) out.kids = (Array.isArray(n.kids) ? n.kids : []).map((k) => walk(k, depth + 1)).filter(Boolean); return out;
  };
  const out = walk(tree, 0); if (!out) throw new Error('view 沒有回傳東西'); return out;
}

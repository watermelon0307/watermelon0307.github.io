// 一張表格變成一個資料庫：欄位型別自動判斷。欄位與選項的編號由名稱算出來，再匯入一次才對得上。
import { steadyId } from '../bytes.mjs';
import { IntakeError } from './batch.mjs';

const short = (s, n = 7) => steadyId('', s).slice(1, 1 + n).toLowerCase();
export async function addTable(batch, key, name, text, { link } = {}) {
  const [{ planImport }, { convertColumn }] = await Promise.all([import('../../views/io.mjs'), import('../../views/index.mjs')]), { parseDelimited } = await import('../../calc/csv.mjs'), rows = (parseDelimited(text.replace(/^\uFEFF/, '')).rows || []).filter((r) => r.some((c) => String(c ?? '').trim())); if (rows.length < 1 || !rows[0].length) throw new IntakeError(`「${name}」是空的表格`, ['第一列要是欄位名稱']);
  const wide = Math.max(...rows.map((r) => r.length)), full = rows.map((r) => Array.from({ length: wide }, (_, i) => String(r[i] ?? ''))), { plan, body } = planImport({ name, rows: full, header: true }), id = batch.id('collection', key), titled = plan.find((p) => p.to === 'title'), fields = [], cols = []; let lost = 0;
  for (const p of plan) {
    if (p.to === 'title' || p.to === 'skip') continue; const got = convertColumn({ type: 'text' }, { ...p.def, id: 'f_' + short(key + p.name), name: p.name }, body.map((r) => r[p.i] ?? '')), swap = new Map((got.field.options || []).map((o) => [o.id, 'o_' + short(o.name ?? o.id)])), one = (v) => (Array.isArray(v) ? v.map((x) => swap.get(x) ?? x) : swap.get(v) ?? v);
    lost += got.lost; fields.push({ ...got.field, ...(got.field.options ? { options: got.field.options.map((o) => ({ ...o, id: swap.get(o.id) })) } : {}) }); cols.push([got.field.id, got.values.map(one)]);
  }
  batch.add('collection', key, { title: name || '匯入的資料', titleName: titled?.name || '名稱', icon: 'table', fields, views: [{ id: 'v_' + short(key), type: 'table', name: '全部' }] }); const used = new Map(); if (lost) batch.warnings.push(`「${name}」有 ${lost} 格看不懂，留空`);
  body.forEach((r, i) => { const title = String(titled ? r[titled.i] : r[0] ?? '').trim(), sig = r.join('\u0001'), n = (used.get(sig) || 0) + 1, page = link?.(title); used.set(sig, n); batch.add('record', `${key}:${sig}:${n}`, { title, collectionId: id, order: i + 1, props: Object.fromEntries(cols.map(([f, v]) => [f, v[i]]).filter(([, v]) => v !== null && v !== '' && v !== undefined)), ...(page ? { links: [{ to: page.id, rel: '內容' }] } : {}) }); }); return id;
}

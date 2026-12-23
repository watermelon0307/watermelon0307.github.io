// 工具參數用的小型 JSON Schema 檢查：順手把字串數字、是非轉好，錯誤用白話說。
export function check(schema, value, path = '') {
  const errs = [], name = path || '內容';
  const fail = (m) => errs.push(m);
  if (value === undefined || value === null) { if (schema?.default !== undefined) return { value: structuredClone(schema.default), errors: [] }; return { value, errors: [] }; }
  if (!schema || !schema.type) return { value, errors: [] };
  const types = [].concat(schema.type);
  const is = (t, v) => (t === 'array' ? Array.isArray(v) : t === 'object' ? typeof v === 'object' && !Array.isArray(v) : t === 'integer' ? Number.isInteger(v) : t === 'number' ? typeof v === 'number' && !isNaN(v) : t === 'null' ? v === null : typeof v === t);
  if (!types.some((t) => is(t, value))) {
    const t = types[0];
    if ((t === 'number' || t === 'integer') && typeof value === 'string' && value.trim() !== '' && !isNaN(value)) value = t === 'integer' ? Math.round(+value) : +value;
    else if (t === 'integer' && typeof value === 'number') value = Math.round(value);
    else if (t === 'boolean' && /^(true|false)$/i.test(value)) value = /^true$/i.test(value);
    else if (t === 'string' && typeof value === 'number') value = String(value);
    else if (t === 'array' && !Array.isArray(value)) value = typeof value === 'string' && value.trim()[0] === '[' ? JSON.parse(value) : [value];
    else if (t === 'object' && typeof value === 'string') { try { value = JSON.parse(value); } catch { fail(`${name} 要是一組資料`); } }
    else fail(`${name} 的格式不對，需要${{ string: '文字', number: '數字', integer: '整數', boolean: '是或否', array: '清單', object: '一組資料' }[t] || t}`);
  }
  if (errs.length) return { value, errors: errs };
  if (schema.enum && !schema.enum.includes(value)) fail(`${name} 只能是 ${schema.enum.join('、')}`);
  if (typeof value === 'number') { if (schema.minimum != null && value < schema.minimum) fail(`${name} 不能小於 ${schema.minimum}`); if (schema.maximum != null && value > schema.maximum) fail(`${name} 不能大於 ${schema.maximum}`); }
  if (Array.isArray(value) && schema.items) value = value.map((v, i) => { const r = check(schema.items, v, `${name}第 ${i + 1} 項`); errs.push(...r.errors); return r.value; });
  if (types.includes('object') && schema.properties && value && typeof value === 'object') {
    const out = { ...value };
    for (const [k, s] of Object.entries(schema.properties)) { const r = check(s, value[k], s.title || k); errs.push(...r.errors); if (r.value !== undefined) out[k] = r.value; }
    for (const k of schema.required || []) if (out[k] === undefined || out[k] === null || out[k] === '') fail(`少了「${schema.properties[k]?.title || k}」`);
    value = out;
  }
  return { value, errors: errs };
}

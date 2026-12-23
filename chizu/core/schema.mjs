// 工具參數用的小型 JSON Schema 檢查：順手把字串數字、是非轉好，錯誤用白話說。
import { isDate, isTime } from './time.mjs';
import { foldText } from './find.mjs';

// 說明裡寫著 YYYY-MM-DD、HH:mm（或 format 是 date、time）的欄位，看起來像日期的就要是真的日期：模型偶爾會給 2027-02-30
const notReal = (s, v) => { const says = (re) => re.test(s.description || ''); if (/^date/.test(s.format || '') || says(/YYYY-MM-DD/)) { const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(v); if (m) return !isDate(m[1]) || !!(m[2] && !isTime(m[2])); } return (s.format === 'time' || says(/HH:mm/)) && /^\d{1,2}:\d{2}$/.test(v) && !isTime(v.padStart(5, '0')); };

// rich：這幾個參數也收得下一整組資料（芝芝自己讀句子得到的重複規則這類）。給模型看的說明仍然是文字
export function check(schema, value, path = '', rich = null) {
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
  if (typeof value === 'string' && notReal(schema, value)) fail(`${name}：沒有「${value}」這個時間`);
  if (schema.enum && !schema.enum.includes(value) && typeof value === 'string') { const w = foldText(value.trim()), hit = schema.enum.find((x) => foldText(x) === w); if (hit !== undefined) value = hit; }   // 大小寫、繁簡不同算同一個
  if (schema.enum && !schema.enum.includes(value)) fail(`${name} 只能是 ${schema.enum.join('、')}`);
  if (typeof value === 'number') { if (schema.minimum != null && value < schema.minimum) fail(`${name} 不能小於 ${schema.minimum}`); if (schema.maximum != null && value > schema.maximum) fail(`${name} 不能大於 ${schema.maximum}`); }
  if (Array.isArray(value) && schema.items) value = value.map((v, i) => { const r = check(schema.items, v, `${name}第 ${i + 1} 項`, rich); errs.push(...r.errors); return r.value; });
  if (types.includes('object') && schema.properties && value && typeof value === 'object') {
    const out = { ...value };
    for (const [k, s] of Object.entries(schema.properties)) { if (rich?.includes(k) && value[k] && typeof value[k] === 'object') continue; const r = check(s, value[k], s.title || k); errs.push(...r.errors); if (r.value !== undefined) out[k] = r.value; }
    for (const k of schema.required || []) if (out[k] === undefined || out[k] === null || out[k] === '') fail(`少了「${schema.properties[k]?.title || k}」`);
    value = out;
  }
  return { value, errors: errs };
}

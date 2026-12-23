// 請你確認：停下來等你看過、改過、填好再繼續。沒有回覆絕對不會當成同意。
import { addMinutes, fmtDuration } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { clampNum, fail, inputText, nowISO, show, toText, num, asList } from './util.mjs';

const MONTH = 43200;
// 引擎會記住期限（重新打開也算數）；這裡再看一次時鐘，引擎沒有處理時也不會永遠卡著
async function askWithin(ctx, ask) {
  const left = ask.until ? Date.parse(ask.until) - Date.now() : 0; if (!ask.until) return (await ctx.approve(ask)) || {};
  let timer = 0; const late = new Promise((ok) => { timer = setTimeout(() => ok({ ok: false, timedOut: true }), Math.min(left + 1500, 2147483000)); });
  try { return (await Promise.race([ctx.approve(ask), late])) || {}; } finally { clearTimeout(timer); }
}
const lateField = { id: 'timeoutMinutes', label: '等多久', type: 'duration', default: 0, min: 0, max: MONTH, advanced: true, hint: '0 就是一直等到你回覆。' };
const onTimeout = { id: 'onTimeout', label: '等不到回覆時', type: 'select', default: 'stop', options: [{ v: 'stop', label: '停下來，什麼都不做' }, { v: 'skip', label: '當作不同意，走另一條' }], when: (p) => Number(p.timeoutMinutes) > 0, advanced: true };
const deadline = (p) => { const n = clampNum(p.timeoutMinutes, 0, 0, MONTH); return n > 0 ? addMinutes(nowISO(), n) : null; };

defineNode({
  type: 'user.approval', name: '請我確認', desc: '停下來給你看，你同意才繼續', icon: 'shield-check', group: 'approval', keywords: '確認 審核 同意 approval 人工 檢查',
  fields: [
    { id: 'title', label: '要問什麼', type: 'text', vars: true, default: '看一下，可以的話就繼續', placeholder: '這樣可以寄出嗎' },
    { id: 'show', label: '給你看的內容', type: 'longtext', vars: true, hint: '不填就是前一步的結果。' },
    { id: 'allowEdit', label: '可以直接改內容', type: 'toggle', default: true, hint: '改過的內容用 {{approval.value}} 交給後面的步驟。' }, lateField, onTimeout
  ],
  ports: [{ id: 'approved', label: '同意' }, { id: 'rejected', label: '不同意' }],
  outputs: [{ id: 'value', name: '確認後的內容', type: 'longtext', sample: '今天有 2 個行程，專案週會在 10:30。' }, { id: 'note', name: '你留的話', type: 'text', sample: '' }],
  summary: (p) => show(p.title, '看過再繼續'),
  run: async (ctx) => {
    const p = ctx.params, content = inputText(ctx, p.show, { rich: true });
    const r = await askWithin(ctx, { title: toText(p.title).trim() || '看一下，可以的話就繼續', show: content, value: content, allowEdit: p.allowEdit !== false, until: deadline(p), onTimeout: p.onTimeout || 'stop' });
    if (r.timedOut || r.timeout) { if (p.onTimeout !== 'skip') throw fail(`等了 ${fmtDuration(clampNum(p.timeoutMinutes, 0, 0, MONTH))}沒有回覆，先停下來，沒有繼續做。`, 'timeout'); ctx.log?.('等不到回覆，當作不同意', 'warn'); }
    const ok = r.ok === true; ctx.log?.(ok ? '你同意了' : '你沒有同意'); return { $port: ok ? 'approved' : 'rejected', value: ok && p.allowEdit !== false && r.value !== undefined && r.value !== null ? r.value : content, note: r.note || '' };
  }
});

// 要填的欄位：[{ id, label, type:'text'|'longtext'|'number'|'toggle'|'select'|'date'|'time'|'datetime'|'tags', options, required, default, hint }]
const ID = /^[a-z][a-z0-9_]*$/i, asked = (p) => (Array.isArray(p.fields) ? p.fields : []).filter((f) => f && ID.test(f.id || '') && !['values', 'error'].includes(f.id));
const SAMPLE = { number: 3, toggle: true, date: '2026-12-24', time: '07:00', datetime: '2026-12-24T07:00:00+08:00', tags: ['範例'] };
const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
defineNode({
  type: 'user.input', name: '請我填寫', desc: '停下來問你幾個問題，再用你填的內容繼續', icon: 'text-cursor-input', group: 'approval', keywords: '輸入 表單 填寫 詢問 問題 input',
  fields: [{ id: 'title', label: '標題', type: 'text', vars: true, default: '繼續之前，需要你填一下' }, { id: 'fields', label: '要問的問題', type: 'fields', required: true, default: [{ id: 'answer', label: '內容', type: 'text', required: true }], hint: '每一題的答案都可以給後面的步驟用。' }, { ...lateField }],
  outputs: (p) => [{ id: 'values', name: '全部的答案', type: 'json', sample: Object.fromEntries(asked(p || {}).map((f) => [f.id, sampleOf(f)])) }, ...asked(p || {}).map((f) => ({ id: f.id, name: f.label || f.id, type: f.type === 'select' ? 'text' : f.type || 'text', sample: sampleOf(f) }))],
  summary: (p) => { const l = asked(p); return l.length ? l.slice(0, 3).map((f) => f.label || f.id).join('、') + (l.length > 3 ? ` 等 ${l.length} 題` : '') : '還沒寫問題'; },
  run: async (ctx) => {
    const p = ctx.params, fields = asked(p); if (!fields.length) throw fail('還沒寫要問什麼。');
    const value = Object.fromEntries(fields.map((f) => [f.id, f.default ?? (f.type === 'toggle' ? false : f.type === 'tags' ? [] : '')]));
    const r = await askWithin(ctx, { title: toText(p.title).trim() || '繼續之前，需要你填一下', fields, value, until: deadline(p) });
    if (r.timedOut || r.timeout) throw fail(`等了 ${fmtDuration(clampNum(p.timeoutMinutes, 0, 0, MONTH))}沒有填，先停下來。`, 'timeout'); if (!r.ok) throw fail('你選擇先不填，流程停在這裡。', 'stopped');
    const raw = { ...value, ...(r.value && typeof r.value === 'object' ? r.value : {}) }, values = { ...raw, ...Object.fromEntries(fields.map((f) => [f.id, typed(f, raw[f.id])])) }, miss = fields.filter((f) => f.required && blank(values[f.id])); if (miss.length) throw fail(`還沒填${miss.map((f) => `「${f.label || f.id}」`).join('')}。`);
    return { values, ...values };
  }
});
// 表單回來的可能都是文字，照題目的型別轉好，後面的條件和算式才能直接用
function typed(f, v) {
  if (f.type === 'number') { if (blank(v)) return null; const n = num(v); if (n === null) throw fail(`「${f.label || f.id}」要填數字。`); return n; }
  return f.type === 'toggle' ? v === true || v === 'true' : f.type === 'tags' ? asList(v) : v;
}
function sampleOf(f) { return f.default ?? (f.type === 'select' ? f.options?.[0]?.v ?? '' : SAMPLE[f.type] ?? '範例'); }

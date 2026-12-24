// 執行前先給人看的預覽。工具的 preview() 可以回：
//   文字；[{ title, before, after }]；{ text, changes（或 rows）, items:[物件 id 或 { title, sub, icon }] }；{ none:'這段時間沒有排事情，不用動。' }＝算過了，沒有東西要改（runTool 會直接說這句，不問也不執行）
// 不管回哪一種，這裡都整理成 { text, changes:[{ title, field, from, to, note }], items }，聊天、語音、按鈕、小隊、自動化看到的才會一樣。

/** 參數的名字：title，或說明的第一句（不含格式） */
export const labelOf = (p, k) => String(p?.title || p?.description || k).split(/[。，；：（(\n]/)[0].replace(/\s*(?:HH:mm|YYYY-MM-DD(?:THH:mm)?|ISO|例如).*$/, '').slice(0, 24) || k;
/** 看起來是不是物件編號（flow_01M…） */
export const isId = (v) => typeof v === 'string' && /^[a-z]+_[0-9A-HJKMNP-TV-Z]{26}$/.test(v);
/** 任何值 → 看得懂的字（不會出現 [object Object]）。name：編號 → 名稱，不給就照原樣 */
export const words = (v, name) => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? '是' : '否') : Array.isArray(v) ? v.map((x) => words(x, name)).filter(Boolean).join('、') : typeof v === 'object' ? words(v.title ?? v.name ?? v.label ?? v.text ?? Object.entries(v).map(([k, x]) => (words(x, name) ? `${k}：${words(x, name)}` : '')).filter(Boolean).join('，'), name) : typeof name === 'function' && isId(v) ? name(v) : String(v));
const line = (c) => (c !== null && typeof c === 'object' ? { title: words(c.title ?? c.name ?? c.label), field: words(c.field), from: words(c.from ?? c.before), to: words(c.to ?? c.after), note: words(c.note ?? c.sub ?? c.hint) } : { title: words(c), field: '', from: '', to: '', note: '' });
export function tidyPreview(p) {
  if (p === null || p === undefined || p === '') return null; if (typeof p !== 'object') return { text: String(p), changes: [], items: [] };
  const v = Array.isArray(p) ? { changes: p } : p, changes = (v.changes || v.rows || []).map(line).filter((c) => c.title || c.field || c.from || c.to), items = v.items || [], known = ['text', 'message', 'none', 'changes', 'rows', 'items'].some((k) => k in v), text = words(v.text ?? v.message ?? v.none) || (known ? '' : words(v));
  return text || changes.length || items.length ? { text, changes, items } : null;
}
/** 只能放文字的地方（自動化的核准卡、通知、試跑結果）：「買牛奶：今天 → 明天」一行一項 */
export function previewWords(p, { max = 30, title = (id) => id } = {}) {
  const v = tidyPreview(p); if (!v) return '';
  const rows = v.changes.slice(0, max).map((c) => { const head = [c.title, c.field].filter(Boolean).join('・'), what = c.from && c.to ? `${c.from} → ${c.to}` : c.to || (c.from && `拿掉「${c.from}」`) || ''; return `- ${[head, what].filter(Boolean).join('：')}${c.note ? `（${c.note}）` : ''}`; }), more = v.changes.length - rows.length;
  const items = v.items.slice(0, max).map((x) => `- ${typeof x === 'string' ? title(x) : [words(x.title), words(x.sub)].filter(Boolean).join('　')}`), rest = v.items.length - items.length;
  return [v.text, [...rows, ...(more > 0 ? [`- 還有 ${more} 項`] : []), ...items, ...(rest > 0 ? [`- 還有 ${rest} 項`] : [])].join('\n')].filter(Boolean).join('\n\n');
}
/** 工具沒有預覽時，把要用的參數講成人話 */
export const argWords = (tool, args, name) => Object.entries(args || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `- ${labelOf(tool?.params?.properties?.[k], k)}：${words(v, name)}`).join('\n');

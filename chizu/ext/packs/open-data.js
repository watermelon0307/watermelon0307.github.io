/* chizu
{
  "id": "open-data", "name": "公開資料表", "version": "1.0.0", "author": "芝芝", "icon": "table-properties", "chizu": ">=1.0.0",
  "desc": "填一個 CSV 或 JSON 的網址，讀進來變成資料庫，之後按一下就更新。",
  "permissions": [{ "id": "net:@url", "why": "只連你填的那個網站" }],
  "config": [{ "id": "url", "type": "url", "label": "資料的網址", "hint": "結尾常是 .csv 或 .json，要讓網頁讀得到", "required": true }, { "id": "path", "type": "text", "label": "資料在哪一層", "hint": "JSON 才需要，例如 result.records；不填會自己找" }],
  "sources": [{ "id": "table", "name": "公開資料表", "desc": "網址裡的 CSV 或 JSON" }]
}
*/
function csv(text) { const sep = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',', rows = []; let row = [], cell = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c; } if (cell || row.length) { row.push(cell); rows.push(row); } const head = (rows.shift() || []).map((h, i) => h.replace(/^\uFEFF/, '').trim() || `第 ${i + 1} 欄`); return rows.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]))); }
const isRows = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
function find(v, deep = 0) { if (isRows(v)) return v; if (!v || typeof v !== 'object' || deep > 5) return null; let best = null; for (const x of Object.values(v)) { const r = find(x, deep + 1); if (r && (!best || r.length > best.length)) best = r; } return best; }
const flat = (r) => { const out = {}; for (const [k, v] of Object.entries(r)) if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) out[`${k}.${k2}`] = typeof v2 === 'object' ? JSON.stringify(v2) : v2; else out[k] = Array.isArray(v) ? v.join('、') : v; return out; };
chizu.source('table', async () => {
  const { url, path } = chizu.config; if (!url) throw new Error('先到設定填資料的網址'); const text = (await chizu.net.text(url)).trim(); if (!text) throw new Error('對方回傳空的內容'); if (/^<(!doctype|html)/i.test(text)) throw new Error('這個網址打開的是網頁，不是資料檔。找一下「下載 CSV」或「API」的連結'); let rows;
  if (/^[[{]/.test(text)) { let j; try { j = JSON.parse(text); } catch { throw new Error('這份 JSON 讀不懂，可能沒有下載完整'); } if (path) { for (const k of String(path).split('.')) j = j?.[k]; if (!isRows(j)) throw new Error(`「${path}」那一層不是一列一列的資料`); } rows = path ? j : find(j); if (!rows) throw new Error('找不到一列一列的資料，請在「資料在哪一層」指定'); } else rows = csv(text); return { rows: rows.slice(0, 5000).map(flat) };
});

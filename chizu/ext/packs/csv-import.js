/* chizu
{
  "id": "csv-import", "name": "CSV 匯入器", "version": "1.0.0", "author": "芝芝", "icon": "sheet", "chizu": ">=1.0.0",
  "desc": "把試算表變成待辦、書籤、聯絡人或收支，欄位自己對。",
  "permissions": [{ "id": "create:task", "why": "匯入成待辦" }, { "id": "create:bookmark", "why": "匯入成書籤" }, { "id": "create:person", "why": "匯入成聯絡人" }, { "id": "create:expense", "why": "匯入成收支" }],
  "importers": [{ "id": "csv", "name": "匯入 CSV", "accept": [".csv", ".tsv", ".txt", "text/csv"], "makes": "task", "sample": { "name": "待辦.csv", "text": "待辦,期限,標籤\n交期末報告,2026/12/30,學校\n買牛奶和蛋,,採買\n訂回家的車票,2027/1/15,過年" } }]
}
*/
const SETS = {
  task: { name: '待辦', fields: { title: ['標題', /標題|名稱|待辦|事項|title|name|task|subject/i], due: ['期限', /期限|到期|截止|日期|due|date|deadline/i], priority: ['重要程度', /重要|優先|priority/i], note: ['備註', /備註|說明|內容|note|desc|memo/i], tags: ['標籤', /標籤|分類|tag|label|category/i] } },
  bookmark: { name: '書籤', fields: { title: ['標題', /標題|名稱|title|name/i], url: ['網址', /網址|連結|url|link|href/i], note: ['備註', /備註|說明|note|desc/i], tags: ['標籤', /標籤|分類|tag|folder|category/i] } },
  person: { name: '聯絡人', fields: { title: ['名字', /姓名|名字|名稱|^name$|full ?name/i], phone: ['電話', /電話|手機|phone|mobile|tel/i], email: ['Email', /email|e-mail|信箱|郵件/i], birthday: ['生日', /生日|birth/i], company: ['公司', /公司|單位|company|organi[sz]ation/i], note: ['備註', /備註|說明|note/i] } },
  expense: { name: '收支', fields: { title: ['名稱', /名稱|項目|品項|title|item|description/i], amount: ['金額', /金額|價格|花費|amount|price|total/i], date: ['日期', /日期|時間|date/i], shop: ['店家', /店|商家|shop|store|merchant/i], note: ['備註', /備註|note|memo/i] } }
};
function rowsOf(text) {
  const first = text.slice(0, 4000).split(/\r?\n/)[0] || '', sep = ['\t', ';', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0], rows = []; let row = [], cell = '', quote = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (quote) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quote = false; } else cell += c; } else if (c === '"' && !cell) quote = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}
// 2026/12/24、2026年12月24日、民國 115/12/24、12/24/2026 都認得；看不懂的留空，不亂猜
function dateOf(v) {
  const n = String(v).match(/\d+/g)?.map(Number); if (!n || n.length < 3) return null; let [y, m, d] = n; if (y < 200 && y > 31) y += 1911; else if (n[2] > 1900) [m, d, y] = n; else if (y > 99 && y < 200) y += 1911; if (m > 12 && d <= 12) [m, d] = [d, m];
  const t = new Date(Date.UTC(y, m - 1, d)); return y > 1900 && y < 2200 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}
const level = (v) => (/高|urgent|high|!!!|^1$/i.test(v) ? 'high' : /低|low|^3$/i.test(v) ? 'low' : null);
function fix(kind, k, v) { if (!v) return undefined; if (k === 'due' || k === 'date' || k === 'birthday') return dateOf(v) || undefined; if (k === 'tags') return v.split(/[,，、;；|]/).map((x) => x.trim().replace(/^#/, '')).filter(Boolean); if (k === 'priority') return level(v) || undefined; if (k === 'amount') { const n = Math.abs(+v.replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : undefined; } if (k === 'url') return /^https?:\/\//i.test(v) ? v : 'https://' + v; return v; }
chizu.importer('csv', ({ text, options }) => {
  const rows = rowsOf(text); if (rows.length < 2) throw new Error('這個檔案沒有資料。第一列要是欄位名稱，下面每一列是一筆'); const head = rows[0].map((h, i) => h || `第 ${i + 1} 欄`), kind = options.kind || (head.some((h) => /url|網址|link/i.test(h)) ? 'bookmark' : head.some((h) => /金額|amount|price/i.test(h)) ? 'expense' : head.some((h) => /電話|phone|email/i.test(h)) ? 'person' : 'task');
  const set = SETS[kind], used = new Set(), at = {}; for (const [k, [, rule]] of Object.entries(set.fields)) { const mine = options[`${kind}.${k}`]; if (mine !== undefined) { at[k] = +mine; continue; } const i = head.findIndex((h, j) => !used.has(j) && rule.test(h)); at[k] = i; if (i >= 0) used.add(i); } if (at.title < 0 && options[`${kind}.title`] === undefined) at.title = 0;
  const cols = [{ v: -1, label: '不用' }, ...head.map((h, i) => ({ v: i, label: h }))]; let skip = 0;
  const items = rows.slice(1).flatMap((r) => { const x = {}; for (const [k, i] of Object.entries(at)) { const v = i >= 0 ? fix(kind, k, r[i] || '') : undefined; if (v !== undefined) x[k] = v; } if (!x.title || (kind === 'expense' && x.amount === undefined) || (kind === 'bookmark' && !x.url)) { skip++; return []; }
    return [kind === 'task' ? { status: 'todo', ...x } : kind === 'person' ? { title: x.title, birthday: x.birthday, company: x.company, note: x.note, phones: x.phone ? [{ label: '手機', value: x.phone }] : undefined, emails: x.email ? [{ label: '信箱', value: x.email }] : undefined } : kind === 'expense' ? { type: 'out', currency: 'TWD', date: chizu.today(), ...x } : x]; });
  return { kind, items, note: skip ? `有 ${skip} 列缺少必要的欄位，會跳過。` : '', options: [{ id: 'kind', label: '變成', value: kind, options: Object.entries(SETS).map(([v, s]) => ({ v, label: s.name })) }, ...Object.entries(set.fields).map(([k, [label]]) => ({ id: `${kind}.${k}`, label, value: at[k], options: cols }))] };
});

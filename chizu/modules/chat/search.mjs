// 歷史只需要顯示眼前這一頁。相同的訊息物件在繼續輸入關鍵字時可以沿用搜尋文字。
const bodies = new WeakMap();
const part = p => p.text || p.message || '';
function content(m) {
  const hit = bodies.get(m);
  if (hit) return hit;
  const parts = m.parts || [];
  const value = String(m.text || (parts.length === 1 ? part(parts[0]) : parts.map(part).join(' ')));
  const result = { value, lower: value.toLowerCase() };
  bodies.set(m, result);
  return result;
}

function* matches(chats, text, saved) {
  for (const c of chats) {
    if (!text && !saved) { yield { c }; continue; }
    let found = false;
    for (const m of c.messages || []) {
      if (saved && !m.saved) continue;
      const { value, lower } = content(m);
      const index = lower.indexOf(text);
      if (index < 0) continue;
      found = true;
      yield { c, m, value, index };
    }
    if (!saved && !found && String(c.title || '').toLowerCase().includes(text)) yield { c };
  }
}

// 多看一筆才知道要不要顯示下一頁。捲動時接著讀，不從第一則開始重搜。
export function historyPages(chats, text, saved) {
  const iter = matches(chats, text, saved), rows = [];
  let done = false;
  return limit => {
    while (!done && rows.length <= limit) {
      const row = iter.next();
      if (row.done) done = true;
      else rows.push(row.value);
    }
    return { rows: rows.slice(0, limit), more: rows.length > limit };
  };
}

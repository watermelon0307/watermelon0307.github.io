// 只識別明確指名的書寫指令。純文字解析不讀取手帳或筆記，也不依賴模組載入順序。
export function journalEntry(s) {
  // 日期只從指令取。「今天的日記：昨天去看海」裡的昨天是文章內容。
  const m = /^(?:幫我)?(?:寫(?:進|到|在)?|記(?:進|到|在)?)?(?:(昨天|前天|今天|今日|明天)的?)?(?:手帳|日記)(?:裡|上)?\s*[：:，,\s]\s*([\s\S]+)$/.exec(s);
  const tail = !m && /^(?:幫我)?(?:把)?([\s\S]+?)(?:寫|記)(?:進|到|在)(?:(今天|今日|昨天|前天|明天)的?)?(?:手帳|日記)(?:裡|上)?[。.]?$/.exec(s);
  const text = (m?.[2] || tail?.[1] || '').trim();
  return text ? { text, day: m?.[1] || tail?.[2] } : null;
}

export function dailyNote(s) {
  const m = /^(?:打開|開|看|寫)?(今天|今日|昨天|明天)?的?(?:每日筆記|日誌)\s*(?:[：:]\s*([\s\S]+))?$/.exec(s)
    || /^(?:打開|開|看|寫)(今天|今日|昨天|明天)的?筆記\s*(?:[：:]\s*([\s\S]+))?$/.exec(s)
    || /^(今天|今日|昨天|明天)的?筆記\s*[：:]\s*([\s\S]+)$/.exec(s);
  return m ? { ...(m[1] && { date: m[1] }), ...(m[2] && { text: m[2] }) } : null;
}

// 只轉換開頭的指令字。使用者寫的標題與內文（含簡體字）原樣保留。
const names = {
  '笔记': '筆記', '日记': '日記', '手帐': '手帳', '日志': '日誌', '备忘录': '備忘錄',
  note: '筆記', journal: '日記', memo: '備忘錄',
  'ノート': '筆記', '日記': '日記', 'メモ': '備忘錄',
  '노트': '筆記', '일기': '日記', '메모': '備忘錄'
};
const heading = new RegExp('^(' + Object.keys(names).join('|') + ')(?=\\s*[：:])', 'i');
export const writingText = s => s.replace(heading, m => names[m.toLowerCase()]);

export function writingTool(input) {
  const s = writingText(input);
  if (/^(?:請|幫我)?(?:筆記|新增筆記|寫(?:一)?篇筆記|開(?:一)?篇筆記)\s*[：:]\s*\S/.test(s)) return 'create_note';
  if (/^(?:請|幫我)?(?:備忘錄?|記進備忘錄)\s*[：:]\s*\S/.test(s)) return 'add_memo';
  if (!/日記|手帳|筆記|日誌/.test(s)) return null;
  if (journalEntry(s)) return 'write_journal';
  if (dailyNote(s)) return 'open_daily_note';
  return null;
}

// 移掉清單前綴供辨識用，原行另外保存。單獨的負號可能是帳單金額，不能當作圓點。
export const itemText = line => line.replace(/^(?:[•*・]|-(?!\s*[\d０-９$¥￥＄])|\d{1,3}[.)、）])\s+/, '');
export const alreadyDone = line => /^(?:[-*+]\s*)?\[[xX✓]\]\s+/.test(itemText(line));

// 明確指定「待辦」「日程」和未完成的 Markdown 核取方塊才改變類型。
// 保留已勾選項目，不把過去完成的事當作新待辦。
export function scheduleLabel(input) {
  if (input.includes('\n')) return null;
  const s = itemText(input);
  const m = /^(待辦事項|待辦|待办事项|待办|任務|任务|todo|日程|行程|活動|活动)(?:\s*[：:]\s*|\s+)(.+)$/i.exec(s);
  if (m) return { kind: /^(日程|行程|活動|活动)$/.test(m[1]) ? 'event' : 'task', text: m[2].trim() };
  // 外語標籤要有冒號，避免把討論活動的普通問句變成新增指令。
  const foreign = /^(task|event|タスク|予定|할 일|일정)\s*[：:]\s*(.+)$/i.exec(s);
  if (foreign) return { kind: /^(event|予定|일정)$/i.test(foreign[1]) ? 'event' : 'task', text: foreign[2].trim() };
  const box = /^\[ \]\s+(.+)$/.exec(s);
  return box ? { kind: 'task', text: box[1].trim() } : null;
}

export const normalizeLines = text => String(text || '').replace(/\r\n?|[\u2028\u2029]/g, '\n');
export function commandLines(text) {
  const all = normalizeLines(text).trim().split('\n');
  const lines = [];
  for (let i = 0; i < all.length; i++) {
    const line = all[i].trim();
    if (!line) continue;
    // 明確的書寫標題後面都是內文。保留空白行、縮排、金額與日期。
    if (i + 1 < all.length && (heading.test(itemText(line)) ||
        /^[^：:]{0,18}(?:日記|手帳|筆記|日誌|備忘錄?)(?:裡|上)?\s*[：:]/.test(line))) {
      const body = all.slice(i).join('\n').trim();
      if (writingTool(itemText(body))) { lines.push(body); break; }
    }
    lines.push(line);
  }
  return lines;
}

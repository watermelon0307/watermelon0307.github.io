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

export function writingTool(s) {
  if (!/日記|手帳|筆記|日誌/.test(s)) return null;
  if (journalEntry(s)) return 'write_journal';
  if (dailyNote(s)) return 'open_daily_note';
  return null;
}

// 沒有 AI 的時候，一句話聽得懂的會議指令（純函式）。live：現在有沒有會議正在開
import { readAgenda } from './logic.mjs';

const DATED = /[今明後大]天|[下這本上][週周](?!會|報)|[週周][一二三四五六日天末](?!會議?室)|每[週周天月]|禮拜|星期|\d{1,2}\s*[月/]\s*\d|[上下]午|早上|晚上|中午|[\d一二三四五六七八九十兩]\s*[點点]|\d{1,2}[:：]\d{2}|\d\s*號/, tidy = (s) => String(s || '').replace(/[「」『』。]/g, '').trim();
export const say = {
  // 有說時間的是「排一場會」，交給日曆；這裡只接「現在就開」
  start(text) {
    const t = String(text || '').trim(), m = /^(?:幫我|請)?(?:現在|馬上|立刻)?(?:開始(?:開會|會議)|(?:開|開始)(?:一?[場個次])?(?:新的)?(?:會議|會)|開會)(?:吧|了|囉)?(?:(?:[，,：:\s]+(?:討論|談|關於)?|討論|談|關於|叫做?|名稱(?:是|叫))[：:\s]*(.{1,40}))?$/.exec(t) || /^(?:幫我|請)?(?:現在|馬上|立刻)?開始(?!用|使用|準備|整理|安排|記錄|紀錄|約|找|想|寫|預約)(.{2,30}?)的?(?:會議|這場會)(?:吧)?$/.exec(t);
    if (!m || DATED.test(t) || /嗎|[?？]|什麼|哪|幾|室|紀|記錄|完|提醒/.test(t)) return null; const title = tidy(m[1] || ''); return { args: title ? { title } : {}, score: title ? 0.86 : 0.9 };
  },
  agenda(text) { const m = /^(?:幫我|請)?(?:加|新增|排)?(?:一項|一個)?議程(?:加上|加|有)?[：:，,\s]+(.+)$/s.exec(String(text || '').trim()); if (!m) return null; const items = readAgenda(m[1].replace(/[；;、]/g, '\n')); return items.length ? { args: { items }, score: 0.98 } : null; },   // 開頭就說了議程：議程裡有「預算 15分」也不要被記帳接走
  decision(text, live) { const m = /^(?:記下)?(?:會議)?(決定|決議)(?:了|是)?[：:，,\s]*(.{2,}?)(?:[，,。；;]\s*(?:因為|原因(?:是)?[：:]?|理由(?:是)?[：:]?)\s*(.+))?$/.exec(String(text || '').trim()); return m && (live || /^(?:記下)?會議?決|^決議/.test(text.trim())) ? { args: { text: tidy(m[2]), ...(m[3] && { why: tidy(m[3]) }) }, score: 0.88 } : null; },
  action(text) { const m = /^(?:行動事項|會議待辦|行動項目)[：:，,\s]+(.+)$/.exec(String(text || '').trim()); return m ? { args: { title: tidy(m[1]) }, score: 0.92 } : null; },
  summary(text) { const t = String(text || '').trim(); return t.length < 30 && /(?:整理|摘要|總結|重點|紀要|結論|決定了什麼)/.test(t) && /會議|剛才(?:的|開的)?會|開會/.test(t) && !DATED.test(t.replace(/剛才|今天/g, '')) ? { args: {}, score: 0.86 } : null; }
};

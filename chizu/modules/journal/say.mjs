// 直接打一句話時，是不是在說手帳。每打一句都會問到這裡，所以自己一個檔，不帶任何 import：不然隨便打一句話就會載入整套版型和貼紙。
export function matchWrite(text) {
  const t = text.trim(), m = /^(?:請|幫我)*(?:寫|記)(?:進|到|在|一下)?(?:今天的?)?(?:日記|手帳)(?:裡|本)?(?:[：:，,\s]+|寫)?(.+)$/s.exec(t) || /^(?:今天的?)?(?:日記|手帳)[：:]\s*(.+)$/s.exec(t); if (m && m[1].trim().length > 1) return { args: { text: m[1].trim() }, score: 0.93 };
  if (/(今天|完成的?|做完的).{0,8}(事|行程|事件|待辦).{0,6}(加|放|寫|帶)(進|入|到).{0,3}(日記|手帳)/.test(t)) return { args: { with_day: true }, score: 0.94 }; return null;
}
export const matchPhoto = (text) => (/^(?:請|幫我)*把?(?:今天的?)?(?:照片|相片)(?:放|加|貼)(?:進|到|在)(?:今天的?)?(?:日記|手帳)/.test(text.trim()) ? { args: {}, score: 0.94 } : null);
export const matchAsk = (text) => (/(?:日記|手帳).{0,6}(?:要|可以|該|能)?寫(?:什麼|些什麼)|^(?:給我|來)一?個?(?:日記|手帳)(?:的)?(?:題目|問題)/.test(text.trim()) ? { args: {}, score: 0.9 } : null);
export function matchFind(text) { const t = text.trim(); if (/(?:去年|前年|往年|以前|.{1,2}年前)的?今天/.test(t) && !/(?:行程|待辦|日程)/.test(t)) return { args: { on_this_day: true }, score: 0.92 }; const m = /^(?:請|幫我)*(?:找|查|翻)(?:一下)?(?:以前的?|我的?)?(?:日記|手帳|回憶)(?:裡|中|本)?(?:有沒有|關於|提到|寫到|寫過)?(?:的)?\s*(.+?)(?:的)?$/.exec(t); return m && m[1].length < 30 ? { args: { query: m[1] }, score: 0.9 } : null; }

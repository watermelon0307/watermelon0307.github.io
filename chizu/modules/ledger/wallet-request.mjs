// 只判斷使用者要開啟哪一種表單。這裡不查帳本、帳戶或目標名稱。
const amount = String.raw`((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:元|塊|块)?`;
const goal = '([^\\d\\s，,。!?？]{0,18}?(?:存錢罐|存钱罐|儲蓄罐|储蓄罐|存錢目標|存钱目标|基金))';
const amountFirst = new RegExp('^存(?:了|入|進|进)?\\s*' + amount + '\\s*(?:到|進|进|給|给|至)\\s*' + goal + '$');
const goalFirst = new RegExp('^(?:在|往|給|给|向)?' + goal + '\\s*(?:再)?存(?:了|入|進|进)?\\s*' + amount + '$');
export function savingsRequest(text) {
  const s = text.trim().normalize('NFKC').replace(/^(?:請|请)?(?:幫我|帮我)?\s*/, '').replace(/[。!]+$/, '');
  let m = s.match(amountFirst);
  if (m) m = [s, m[2], m[1]];
  else m = s.match(goalFirst);
  if (!m || /[別别不沒没未]|打算|想|預計|预计|明天|提醒|每月|應該|应该/.test(m[1])) return null;
  const n = Number(m[2].replaceAll(',', ''));
  if (!(n > 0 && n <= 1e9)) return null;
  return { title: m[1], amount: m[2].replaceAll(',', '') };
}

// 包含金額的提問、調整和存錢指令不能當成新的消費。
const request = /哪些|哪一筆|哪一笔|什麼|什么|為何|为何|如何|怎麼|怎么|(?:搜尋|搜索|查(?:一下|詢|询|上次|昨天|今天|[帳账賬]))|[幫帮]我(?:查|找|列出)|(?:修改|更改|改成|改為|改为|刪除|删除).{0,24}(?:交易|消費|消费|金額|金额|[帳账賬]|分類|分类|元|塊|块)|(?:基金|存[錢钱]罐|[儲储]蓄罐).{0,6}存(?:入|[進进]|了)?\s*[\d$￥¥]|存(?:入|[進进]|了)?\s*[\d$￥¥].{0,28}(?:基金|存[錢钱]罐|[儲储]蓄罐)/;
export const notPurchase = text => request.test(text) || text.includes('存') && !!savingsRequest(text);

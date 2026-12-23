// 一句話開報價單：「給小安設計報價，網站設計 30000、維護 1500*12 個月，打九折」→ 客戶、品項、折扣。純函式。
import { readChinese } from '../../calc/chinese.mjs';

const ITEM = /^(.*?[^\d\s,.，$＄*×xX])\s*(?:NT)?[$＄]?\s*(\d[\d,]*(?:\.\d+)?)\s*(萬|千)?\s*(?:元|塊)?(?:\s*[*×xX]\s*(\d+(?:\.\d+)?)\s*([^\d\s，,、;；*]{1,3})?)?\s*(?:元|塊)?$/;
const FILLER = /^(?:請)?(?:幫我|麻煩)?(?:做|開|建立|新增|產生|寫|打|列|準備)?(?:一)?(?:張|份)?(?:新的)?(?:報價單|估價單|報價|估價)?(?:的)?(?:給|，|:|：)?\s*/;
const offOf = (word) => { const n = /^\d/.test(word) ? Number(word) : [...word].map((c) => readChinese(c)).join('') * 1; return n > 0 && n < 100 ? Math.round((100 - (n < 10 ? n * 10 : n)) * 100) / 100 : 0; };     // 九折、85 折、八五折

export function readQuoteText(source) {
  let text = String(source || '').normalize('NFKC').trim(); const out = { client: '', items: [], discount: 0, title: '' };
  const off = /打\s*([\d.]+|[一二三四五六七八九]{1,2})\s*折/.exec(text); if (off) { out.discount = offOf(off[1]); text = text.replace(off[0], ''); }
  const who = /(?:給|客戶(?:是|:)?)\s*([^\s,，、:：;；\d]{1,24}?)(?=\s*(?:的)?(?:報價|估價|,|，|、|:|：|;|；|\s|$))/.exec(text); if (who) { out.client = who[1]; text = text.replace(who[0], ' '); }
  text = text.replace(/報價單|估價單/g, ' ').replace(FILLER, '');
  for (const part of text.replace(/([元塊萬千])\s+(?=[^\d\s*×xX])/g, '$1，').replace(/(\d),(?=\d{3})/g, '$1').split(/[,，、;；\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const m = ITEM.exec(part.replace(/^(?:報價|估價|品項|項目|內容)(?:是|:)?\s*/, '')); if (!m) continue;
    out.items.push({ name: m[1].replace(/[:：\s]+$/, '').replace(FILLER, '').trim() || m[1].trim(), price: Number(m[2].replace(/,/g, '')) * ({ 萬: 1e4, 千: 1e3 }[m[3]] || 1), qty: m[4] ? Number(m[4]) : 1, unit: (m[5] || '').trim() || '式' });
  }
  return out;
}

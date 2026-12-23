// 沒有模型時的「第一個讀者」：照規則找讀者多半會卡住的地方。純函式。
import { plainOf, textOf } from './count.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function readerAsks(book, part, { people = [], parts = [], open = [] } = {}) {
  const out = [], rows = parts.filter((p) => p.type === 'chapter' || p.type === 'scene'), earlier = rows.filter((p) => p.id !== part.id && (p.order || 0) < (part.order || 0)).map((p) => textOf(p.blocks)).join('\n'), list = (part.blocks || []).map((b) => ({ b: b.id, text: plainOf(b) })).filter((x) => x.text.trim()), all = list.map((x) => x.text).join('\n');
  for (const p of people) { if (!p.name || earlier.includes(p.name)) continue; const at = list.find((x) => x.text.includes(p.name)); if (!at) continue; const near = list.slice(Math.max(0, list.indexOf(at) - 1), list.indexOf(at) + 2).map((x) => x.text).join('\n'), known = [p.role, p.job, ...(p.aliases || [])].filter(Boolean), told = new RegExp(`${esc(p.name)}(?:是|，).{1,10}(?:的|位|人|師|生|長|員|歲)|(?:師|生|長|員|哥|姐|姊|弟|妹|媽|爸|爺|奶|嬤|叔|姨|友|叫)${esc(p.name)}`); if (!known.some((k) => near.includes(k)) && !told.test(near)) out.push({ title: `${p.name}是誰？`, sub: '第一次出現，前後兩段沒有說', quote: at.text.slice(0, 40), b: at.b }); }
  const first = list.slice(0, 5).map((x) => x.text).join(''); if (list.length > 5 && !part.when && !/[早晚夜午晨昏春夏秋冬天日點鐘]/.test(first)) out.push({ title: '現在是什麼時候？', sub: '開頭五段沒有寫到時間', b: list[0].b, quote: list[0].text.slice(0, 40) });
  const long = list.find((x) => x.text.length > 420); if (long) out.push({ title: '這一段有點長，重點在哪？', sub: `一段 ${long.text.length} 個字`, quote: long.text.slice(0, 40), b: long.b });
  let run = 0, from = null; for (const x of list) { if (/^[「『]/.test(x.text)) { if (!run) from = x; run++; if (run === 8) { out.push({ title: '這裡是誰在說話？', sub: '連續八句以上都是對話，中間沒有提示', quote: from.text.slice(0, 40), b: from.b }); break; } } else run = 0; }
  if (book.form === 'novel' && list.length > 12 && !/[「『]/.test(all)) out.push({ title: '他們都不說話嗎？', sub: '這一章沒有對話', b: list[0].b, quote: list[0].text.slice(0, 40) });
  const nth = (id) => rows.findIndex((p) => p.id === id), here = nth(part.id); for (const c of open) if (c.plant && here - nth(c.plant) >= 5) out.push({ title: `${c.text}，後來呢？`, sub: '埋了五章以上還沒收', b: list[0]?.b, quote: list[0]?.text.slice(0, 40) });
  return out.slice(0, 8);
}

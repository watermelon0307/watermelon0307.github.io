// 聽懂跟收件箱有關的句子：先記著、找重複的、把腦袋裡的事倒出來。
import { aimOf } from '../../ai/aim.mjs';

const POLITE = '(?:芝芝[，,\\s]*)?(?:請|麻煩|可不可以|可以|能不能)?(?:幫我|幫忙|替我)?', GAP = '[：:，,。\\s]+';
/** 「先記著：…」「放進收件箱：…」說得很明白，就直接放；「記一下…」還可能是記帳、記習慣，讓給更懂的 */
export function toInbox(said) {
  const t = said.trim(), sure = new RegExp(`^${POLITE}先?(?:先(?:記著|記起來|存著)|(?:丟|放|收)進?到?收件箱)(?:裡面?)?[：:，,\\s]+([\\s\\S]+)$`).exec(t); if (sure) return { args: { text: sure[1].trim() }, score: 0.98 };
  const m = /^(?:先|幫我先|請先|幫我)?(?:記著|記一下|記下來?|存著|丟進?收件箱|放進?收件箱|收進收件箱)[：:，,\s]*([\s\S]+)$/.exec(t); if (m) return { args: { text: m[1].trim() }, score: 0.72 };
  const a = aimOf(t); return a?.kind === 'note' ? { args: { text: a.what }, score: 0.7 } : null;
}
/** 「找出收件箱裡重複的內容」只是看；「合併」「清掉」才動手 */
export function sameOnes(said) {
  if (!/收件箱/.test(said) || !/重複|重覆|一樣的|相同的|很像的/.test(said) || /不要重複|別重複/.test(said)) return null;
  return { args: /合併|併成|併在|合成|合起來|清掉|刪掉|刪除|去掉|拿掉|整理/.test(said) ? { merge: true } : {}, score: 0.95 };
}

const HEAD = '(?:腦袋|腦子|腦海|腦中|頭腦|頭殼|心)(?:裡面|裡頭|裡|中)?', STUFF = '(?:的)?(?:事情|事|東西|想法|雜事|雜念|念頭|待辦)?(?:都|全部|通通)?', EMPTY = '(?:清空|倒出來|清出來|寫下來|記下來|放下來|整理一下|整理|清一清|放空)';
const DUMP = new RegExp(`^${POLITE}(?:先)?(?:(?:把|將)?(?:我的?)?${HEAD}${STUFF}${EMPTY}|(?:清空|放空|整理)(?:一下)?(?:我的?)?${HEAD})(?:一下)?(?:${GAP}([\\s\\S]+))?$`);
const MESSY = new RegExp(`^(?:我)?(?:現在|今天)?(?:的)?${HEAD}(?:現在)?(?:真的|實在)?(?:好|很|超|有點|太)?(?:亂|滿|塞滿|一團亂|打結|裝不下)(?:了|喔|啊)*${GAP}([\\s\\S]+)$`), MANY = new RegExp(`^(?:我)?(?:今天|現在|最近)?(?:還)?有?(?:好多|很多|一堆|一大堆)(?:事情?|東西|雜事)(?:要做|要記|要處理|沒做)?(?:[：:]|${GAP}(?:要|像是|例如|有))\\s*([\\s\\S]+)$`), THESE = new RegExp(`^${POLITE}(?:把|將)?(?:這些|下面這些|以下這?些?)(?:事情?|東西|想法|雜事|零碎的事?)?(?:都|各自)?(?:拆開|分開收好|分開|收好|各自收好)[：:]\\s*([\\s\\S]+)$`);
// 只說了功能的名字：直接打開那一頁就好，不用經過對話
const BARE = new RegExp(`^${POLITE}(?:腦袋清空|清空(?:一下)?(?:我的?)?腦袋)$`);
export async function dumped(said) {
  const t = said.trim(), m = DUMP.exec(t); if (m && !m[1] && BARE.test(t)) return null; if (m) return m[1] ? { args: { text: m[1].trim() }, score: 0.96 } : { args: {}, score: 0.88 };   // 沒說是哪些事：帶到那一頁慢慢寫
  const more = MESSY.exec(t) || MANY.exec(t) || THESE.exec(t); if (!more) return null; const { splitDump } = await import('./dump.mjs');
  return splitDump(more[1]).length > 1 ? { args: { text: more[1].trim() }, score: 0.95 } : null;
}

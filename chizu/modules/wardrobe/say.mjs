// 衣櫃聽得懂的話
import { cutFrom } from './kinds.mjs';
const trim = (s) => s.replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').trim();
export function add(t) {
  const m = /^(?:把)?(.+?)(?:放|加|掛|收)(?:進|到|在|入)?(?:了)?衣櫃(?:裡)?$/.exec(t.trim()) || /^衣櫃(?:裡)?(?:新增|加|放|多了)(?:一件|一條|一雙|一個)?[:：\s]*(.+)$/.exec(t.trim()); if (m) return { args: { text: trim(m[1]).replace(/^(?:一件|一條|一雙|一個|這件)/, '') }, score: 0.93 };
  const b = /^(?:我)?(?:今天|剛剛?)?買了(?:一件|一條|一雙|一頂|件|條|雙)(.+)$/.exec(t.trim()); return b && cutFrom(b[1]) && !/\d+\s*(?:元|塊)/.test(t) ? { args: { text: trim(b[1]) }, score: 0.74 } : null;
}
export function suggest(t) { if (!/(?:穿|搭)(?:什麼|甚麼|啥|哪|搭)|怎麼穿|穿搭(?:建議|推薦)|幫我(?:搭|配)(?:一套|衣服)/.test(t)) return null; const o = /面試|正式|婚禮|喜宴/.test(t) ? '正式' : /運動|健身|爬山/.test(t) ? '運動' : /約會/.test(t) ? '約會' : /上班|開會|公司/.test(t) ? '上班' : null; return { args: o ? { occasion: o } : {}, score: 0.92 }; }
export function worn(t) { const m = /^(?:我)?今天穿(?:了)?(?!什麼|啥|哪|這)(.+)$/.exec(t.trim()); if (!m) return null; const items = trim(m[1]).split(/[、，,＋+]|和|跟|配|加/).map((s) => s.trim()).filter(Boolean); return items.some((i) => cutFrom(i)) ? { args: { items }, score: 0.86 } : null; }
export const idle = (t) => (/(?:很久|好久|都)沒(?:有)?穿|沒在穿|該斷捨離的衣服/.test(t) ? { args: {}, score: 0.86 } : null);
export function pack(t) { const m = /(\d+|[一二兩三四五六七八九十])\s*天.{0,8}(?:帶|打包)(?:什麼|哪些)?衣服|(?:帶|打包)(?:什麼|哪些)衣服/.exec(t); return m ? { args: m[1] ? { days: +m[1] || '一二三四五六七八九十'.indexOf(m[1].replace('兩', '二')) + 1 } : {}, score: 0.88 } : null; }

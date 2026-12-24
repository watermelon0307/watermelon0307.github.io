// 衣櫃聽得懂的話
import { parseWhen } from '../../nl/index.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { cutFrom } from './kinds.mjs';
const trim = (s) => s.replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').trim();
export function add(t) {
  const m = /^(?:把)?(.+?)(?:放|加|掛|收)(?:進|到|在|入)?(?:了)?衣櫃(?:裡)?$/.exec(t.trim()) || /^衣櫃(?:裡)?(?:新增|加|放|多了)(?:一件|一條|一雙|一個)?[:：\s]*(.+)$/.exec(t.trim()); if (m) return { args: { text: trim(m[1]).replace(/^(?:一件|一條|一雙|一個|這件)/, '') }, score: 0.93 };
  const b = /^(?:我)?(?:今天|剛剛?)?買了(?:一件|一條|一雙|一頂|件|條|雙)(.+)$/.exec(t.trim()); return b && cutFrom(b[1]) && !/\d+\s*(?:元|塊)/.test(t) ? { args: { text: trim(b[1]) }, score: 0.74 } : null;
}
const NOTE = /記錄|紀錄|記下|記一下|記一筆|登記|[穿搭]了(?!什麼|啥|哪)/, dayIn = (t) => parseWhen(t, { now: nowISO(), prefs: {} })?.date || null;
/** 要一套建議：「今天穿什麼」「明天面試怎麼穿」。「記錄今天的穿搭」是要記，不是要建議 */
export function suggest(t) {
  if (NOTE.test(t) || !/[穿搭](?:什麼|甚麼|啥|哪)|怎麼[穿搭]|穿搭(?:建議|推薦)|(?:推薦|建議).{0,6}(?:穿搭|搭配)|幫我(?:搭|配)(?:一套|衣服)|^(?:今天|明天|後天)的?穿搭$/.test(t)) return null;
  const o = /面試|正式|婚禮|喜宴/.test(t) ? '正式' : /運動|健身|爬山/.test(t) ? '運動' : /約會/.test(t) ? '約會' : /上班|開會|公司/.test(t) ? '上班' : null, date = dayIn(t);
  return { args: { ...(o && { occasion: o }), ...(date && date > today() && { date }) }, score: 0.92 };
}
const piecesIn = (s) => trim(s).split(/[、，,＋+]|和|跟|配|加/).map((x) => x.replace(/^(?:一件|一條|一雙|一頂|件|條|雙)/, '').trim()).filter(Boolean);
/** 記下穿過的：「今天穿了白襯衫和牛仔褲」「記錄今天的穿搭」（沒說穿什麼就問） */
export function worn(t) {
  const s = t.trim(), day = dayIn(s), when = day && day < today() ? { date: day } : {}; if (/[?？]|[嗎呢]$|什麼|啥|哪|提醒|明天|後天|打算|想穿|要穿/.test(s)) return null;
  const m = /^(?:我)?(?:今天|昨天|前天|昨晚)穿(?:了|的是)?(?!過|壞|不|的)(.+)$/.exec(s) || /(?:穿搭|今天穿的|昨天穿的|穿了)\s*(?:是|為|[：:，,\s])[：:，,\s]*(.+)$/.exec(s) || /穿了(.+)$/.exec(s), items = m ? piecesIn(m[1]) : [];
  if (items.some((i) => cutFrom(i))) return { args: { items, ...when }, score: 0.92 };
  return /^(?:請|幫我)?(?:記錄|紀錄|記下|記一下|記一筆|記|登記)(?:一下)?(?:我)?(?:今天|昨天|前天)?(?:的)?(?:穿搭|穿的(?:衣服)?|穿了什麼)$/.test(s) ? { args: when, score: 0.93, ask: [{ field: 'items', type: 'text', text: `${when.date ? '那天' : '今天'}穿了哪幾件？用頓號分開`, apply: (args, v) => { args.items = piecesIn(String(v)); } }] } : null;
}
export const idle = (t) => (/(?:很久|好久|都)沒(?:有)?穿|沒在穿|該斷捨離的衣服/.test(t) ? { args: {}, score: 0.86 } : null);
export function pack(t) { const m = /(\d+|[一二兩三四五六七八九十])\s*天.{0,8}(?:帶|打包)(?:什麼|哪些)?衣服|(?:帶|打包)(?:什麼|哪些)衣服/.exec(t); return m ? { args: m[1] ? { days: +m[1] || '一二三四五六七八九十'.indexOf(m[1].replace('兩', '二')) + 1 } : {}, score: 0.88 } : null; }

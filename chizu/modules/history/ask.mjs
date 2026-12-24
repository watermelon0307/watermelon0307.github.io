// 「看我上週三做了什麼」「12 月 20 日我在忙什麼」「這個月我都在做什麼」「昨天的工作紀錄」→ 哪一天或哪段日子。
// 日期交給 nl 讀：把問法換成它看得懂的「…做了什麼」，剩下的字還有別的意思（人、事、找什麼）就不是在問回放。
import { parseQuery } from '../../nl/index.mjs';
import { today, addDays, dateOf } from '../../core/time.mjs';

const END = '[\\s?？。.!！呢啊呀嗎]*$', THING = '(?:事情?|東西|工作)?';
const DID = new RegExp(`(?:都|到底|究竟|大概|主要)*(在)?(?:做|忙|搞|弄|完成|處理)(了|過|完)*(?:些|哪些|哪幾件)?(?:什麼|甚麼|啥|哪些|哪幾件)${THING}${END}`), DO_WHAT = new RegExp(`(?:都|到底|究竟)*(在)?幹(?:了|嘛|麻|什麼|啥)+(?:去?了)?${END}`);
const LOG = new RegExp(`(?:的)?(?:工作|做事)?(?:回放|紀錄|記錄|足跡)${END}`), PLAY = new RegExp(`^(?:回放|重播)(?=.)(.+?)${END}`);
const ASKING = /^(?:(?:請|麻煩|幫我|芝芝|可不可以|可以|能不能|我想?要?(?=看|知道|查)|讓我|給我|想)|(?:看看|看一?下|看|查一?下|查|列出?|顯示|告訴我|跟我說|說說|知道|整理一?下|整理)(?!.{0,2}醫))+/;
const PLAN = /(?:要|該|應該|可以|能夠?|想|打算|準備|需要|必須|得|還沒有?|沒有?|未)(?:去|再|先)?(?:做|忙|完成|處理|幹|弄)/;       // 「今天要做什麼」是還沒做的
const OLD = /(?:去年|前年|那年|當年|往年|年前)(?:的)?(?:今天|這天|這時候?|現在|此時)|年前/;                                       // 「去年今天」是回憶館的

/** → { from, to, timeFrom?, timeTo? }（都在今天以前，含今天）｜null */
export function lookBack(text, ctx = {}) {
  const t = String(text || '').trim(); if (t.length < 4 || t.length > 40 || PLAN.test(t) || OLD.test(t)) return null;
  const did = DID.exec(t) || DO_WHAT.exec(t), log = !did && (LOG.exec(t) || PLAY.exec(t)); if (!did && !log) return null;
  let rest = (did || log[1] === undefined ? t.slice(0, (did || log).index) : log[1]).replace(ASKING, '').replace(/^我(?:們|自己)?(?:的)?\s*|\s*我(?:們|自己)?(?:的)?$/g, '').trim();
  const T = ctx.now ? dateOf(ctx.now) : today(); if (!rest) return log && /回放|足跡/.test(t) ? { from: T, to: T } : null;
  const year = { 今年: 0, 去年: -1, 前年: -2 }[rest]; if (year !== undefined) { const y = +T.slice(0, 4) + year; return { from: `${y}-01-01`, to: year ? `${y}-12-31` : T }; }
  const q = parseQuery(`${rest}做了什麼`, ctx), r = q?.range, { status, timeFrom, timeTo, ...more } = q?.filters || {}; if (!r?.from || Object.keys(more).length) return null;
  let { from, to = from } = r;
  // 「12 月 20 日我在忙什麼」問的是最近的那一個，不是明年的；「週三我做了什麼」是上一個週三
  if (from > T) { const back = /月|\/|-/.test(rest) ? (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}` : /週|周|星期|禮拜/.test(rest) ? (d) => addDays(d, -7) : null; if (!back) return null; from = back(from); to = back(to); }
  if (from > T || (did && !did[1] && !did[2] && !/完成/.test(did[0]) && to >= T)) return null;                                   // 「今天做什麼」是在問等一下
  return { from, to: to > T ? T : to, ...(timeFrom && { timeFrom, timeTo }) };
}

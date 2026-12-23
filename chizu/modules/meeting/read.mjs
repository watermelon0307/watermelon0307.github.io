// 讀懂「小美 週五前 報價單」：誰、什麼時候前、做什麼
import { parseSchedule } from '../../nl/index.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), GAP = '\\s*[：:，,]\\s*|\\s+', ROLE = '(?:負責|會(?!議)|要|來|去)?';
const lead = (t, list, tail) => { const l = [...new Set(list)].filter(Boolean).sort((a, b) => b.length - a.length); return l.length ? new RegExp(`^(?:請|由|麻煩|交給)?(${l.map(esc).join('|')})(?:${tail})${ROLE}`).exec(t) : null; };
const ME = /^由?(我)(?:來|會(?!議)|負責|去|\s*[：:，,]\s*|\s+|(?=[^們的和跟與、]))/, NAMED = /^([^\s：:，,。]{2,6})[：:]\s*(?=\S)/;
// 不在名單上，但一看就是人：小美、阿哲、王經理。小卡、小考、阿里山是東西
const CALLED = /^((?:小(?![組考卡心時事吃包旗物費冊抄車區路店節])|阿(?!里)|老(?![師闆舊]))[\u4e00-\u9fff]{1,2}|[\u4e00-\u9fff]{1,3}(?:先生|小姐|經理|老師|主任|教授|醫師|律師|店長|組長|課長|部長|處長|總監|同學|學長|學姊|學姐|姐|姊|哥))\s+(?=\S)/;

/** names：在場的人（可以直接接著寫）；others：名片夾裡的人（要空一格或加冒號，不然「安排」會變成一個叫安的人） */
export function readAction(text, { names = [], others = [], ctx } = {}) {
  let t = String(text || '').trim().replace(/[。.]$/, ''), who = ''; const at = /[@＠]([^\s@，,、：:]{1,12})/.exec(t), here = names.filter((n) => n && n !== '我');
  if (at) { who = at[1]; t = t.replace(at[0], ' ').trim(); } else {
    const m = lead(t, here.filter((n) => n.length > 1), `${GAP}|(?=[^的和跟與、])`) || lead(t, [...here, ...others], GAP) || ME.exec(t) || NAMED.exec(t) || CALLED.exec(t); if (m) { who = m[1]; t = t.slice(m[0].length); }
  }
  t = t.trim(); if (!t) return { text: String(text || '').trim(), who: '', due: null }; const got = parseSchedule(t, ctx).items?.[0];
  return { text: (got?.title || t).trim(), who, due: got?.due || got?.date || null };
}

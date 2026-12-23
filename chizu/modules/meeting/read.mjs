// 讀懂「小美 週五前 報價單」：誰、什麼時候前、做什麼
import { parseSchedule } from '../../nl/index.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function readAction(text, { names = [], ctx } = {}) {
  let t = String(text || '').trim().replace(/[。.]$/, ''), who = ''; const at = /[@＠]([^\s@，,、：:]{1,12})/.exec(t);
  if (at) { who = at[1]; t = t.replace(at[0], ' ').trim(); } else {
    const known = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length), lead = known.length && new RegExp(`^(?:請|由|麻煩|交給)?(${known.map(esc).join('|')})(?:\\s*[：:，,]\\s*|\\s+|(?=[^的和跟與、]))(?:負責|會|要|來|去)?`).exec(t), me = /^(?:由)?我(?:來|會|負責|去)|^我\s*[：:]/.exec(t), named = /^([^\s：:，,。]{2,6})[：:]\s*(?=\S)/.exec(t);
    if (lead) { who = lead[1]; t = t.slice(lead[0].length); } else if (me) { who = '我'; t = t.slice(me[0].length); } else if (named) { who = named[1]; t = t.slice(named[0].length); }
  }
  t = t.trim(); if (!t) return { text: String(text || '').trim(), who: '', due: null }; const got = parseSchedule(t, ctx).items?.[0];
  return { text: (got?.title || t).trim(), who, due: got?.due || got?.date || null };
}

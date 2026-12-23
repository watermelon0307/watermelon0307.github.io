// 閱讀器的純邏輯：章節文字、搜尋、進度換算、朗讀的句子、詞組。Node 裡也能測。
import { textOf } from './pack.mjs';
import { sentenceSpans, tokens } from '../../text/seg.mjs';

// 每一章的純文字算過就留著，搜尋、朗讀、找回畫線都要用
const cache = new WeakMap(), folded = new WeakMap();
export const textAt = (pack, c) => { let t = cache.get(pack); if (!t) cache.set(pack, t = []); return (t[c] ??= textOf(pack.chapters[c]?.html || '')); };

/** 繁簡、大小寫都算同一個字。字數不能變，位置才不會跑掉 */
export function foldSame(text, fold) { const f = fold ? fold(text) : text, low = f.toLowerCase(); return low.length === f.length ? low : f; }
function foldedAt(pack, c, fold) { if (!fold) return foldSame(textAt(pack, c)); let t = folded.get(pack); if (!t) folded.set(pack, t = []); return (t[c] ??= foldSame(textAt(pack, c), fold)); }

export function searchPack(pack, q, { fold, max = 300 } = {}) {
  const key = foldSame(String(q || '').trim(), fold), hits = []; let total = 0; if (!key) return { hits, total };
  for (let c = 0; c < pack.chapters.length; c++) {
    const text = textAt(pack, c), f = foldedAt(pack, c, fold);
    for (let i = f.indexOf(key); i >= 0; i = f.indexOf(key, i + key.length)) { total++; if (hits.length < max) hits.push({ c, from: i, to: i + key.length, ...around(text, i, i + key.length) }); }
  }
  return { hits, total };
}
/** 前後文：不跨段落，前面多留一點點就好 */
export function around(text, from, to, before = 14, after = 40) {
  const a = Math.max(text.lastIndexOf('\n', from - 1) + 1, from - before), z = text.indexOf('\n', to), b = Math.min(z < 0 ? text.length : z, to + after);
  return { before: (a > 0 && text[a - 1] !== '\n' ? '…' : '') + text.slice(a, from), hit: text.slice(from, to), after: text.slice(to, b) + (b < text.length && text[b] !== '\n' ? '…' : '') };
}

export const sumsOf = (pack) => pack.chapters.reduce((s, c) => (s.push(s.at(-1) + (c.len || 1)), s), [0]);
/** 0～1 → 哪一章的第幾個字；反過來是 shareOf */
export function placeAt(pack, share) { const s = sumsOf(pack), at = Math.min(s.at(-1) - 1, Math.max(0, Math.round(share * s.at(-1)))); let c = 0; while (c < pack.chapters.length - 1 && s[c + 1] <= at) c++; return { c, o: at - s[c] }; }
export const shareOf = (pack, c, o = 0) => { const s = sumsOf(pack); return Math.min(1, ((s[c] || 0) + o) / (s.at(-1) || 1)); };
const spots = new WeakMap();
/** 目錄每一項在那一章的第幾個字（同一章裡有好幾節時才分得出讀到哪一節） */
export function spotsOf(pack) { let s = spots.get(pack); if (!s) spots.set(pack, s = pack.toc.map((t) => { const h = t.anchor ? pack.chapters[t.c]?.html || '' : '', i = h.indexOf(`id="${t.anchor}"`); return i > 0 ? textOf(h.slice(0, h.lastIndexOf('<', i))).length : 0; })); return s; }
/** 目錄裡現在讀到的那一項。o：這一章的第幾個字 */
export function tocAt(pack, c, o = 0) { const s = spotsOf(pack); let on = -1; pack.toc.forEach((t, i) => { if (t.c < c || (t.c === c && s[i] <= o + 2)) on = i; }); return on; }
/** 這個地方在哪一章；整篇只有一章時說是哪一節 */
export const whereOf = (pack, c, o = 0) => (pack.chapters.length === 1 && pack.toc[tocAt(pack, c, o)]?.title) || pack.chapters[c]?.title || pack.toc[tocAt(pack, c, o)]?.title || '內文';

export const sentencesIn = (text) => sentenceSpans(text).filter((s) => s.to > s.from);
/** 選到的字在哪一句（加進詞庫時當例句） */
export function sentenceOf(text, at) { const s = sentencesIn(text.slice(Math.max(0, at - 400), at + 400)), base = Math.max(0, at - 400); return s.find((x) => base + x.from <= at && base + x.to > at)?.text || ''; }

/** 詞組：一次看一小口。中文五六個字、英文兩三個字，標點後面停久一點 */
const TAIL = /^(?:的|了|著|过|過|嗎|呢|吧|啊|們|地|得|裡|上|下)$/, OPEN = /[「『（(《〈“"]/, STOP = /[。！？!?….]/, REST = /[，、；：,;:]/;
export function phrasesOf(text, { big = 6 } = {}) {
  const out = []; let from = -1, to = 0, size = 0, pause = 0;
  const flush = () => { const s = from >= 0 ? text.slice(from, to).trim() : ''; if (s) out.push({ from, to, text: s, size, pause }); from = -1; size = 0; pause = 0; };
  for (const t of tokens(text)) {
    const punct = t.type === 'punct', opens = punct && OPEN.test(t.text), w = punct ? 0 : /[\u3040-\u9fff\uac00-\ud7af]/.test(t.text) ? t.text.length : 2.4, line = /\n/.test(text.slice(to, t.from));
    if (from >= 0 && (line || (pause && (!punct || opens)) || (!punct && size + w > big && !TAIL.test(t.text)) || (opens && size > 1))) { if (line) pause = 1.4; flush(); }
    if (from < 0) { if (punct && !opens) { to = t.to; continue; } from = t.from; } to = t.to; size += w;
    if (punct && STOP.test(t.text)) pause = 1; else if (punct && REST.test(t.text)) pause = Math.max(pause, .5);
  }
  flush(); return out;
}
/** 一個詞組停多久（毫秒）。speed 是一分鐘幾個字 */
export const phraseMs = (p, speed) => Math.max(180, (Math.max(2, p.size) / speed) * 60000 * (1 + p.pause * .6));

export function spanText(minutes) { if (minutes < 1) return '不到 1 分鐘'; if (minutes < 60) return `約 ${Math.round(minutes)} 分鐘`; const h = minutes / 60; return h < 10 ? `約 ${Math.round(h * 2) / 2} 小時`.replace('.5 小時', ' 個半小時').replace(/約 0 個半小時/, '約半小時') : `約 ${Math.round(h)} 小時`; }

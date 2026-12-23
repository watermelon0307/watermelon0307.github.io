// 文字工具的每一個動作：吃一段字，吐一段字。純函式。
import { toHans, toHant } from './hanzi.mjs';
const lines = (t) => t.split('\n'), eachLine = (fn) => (t) => lines(t).map(fn).join('\n');
const collator = new Intl.Collator('zh-Hant-TW', { numeric: true });
const words = (s) => s.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().split(/\s+/).filter(Boolean);
const SMALL = new Set('a an the and but or for nor on at to by in of up as is'.split(' '));
/** 全形英數與符號 → 半形；中文的標點不動 */
export const toHalf = (t) => t.replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a\uff05\uff06\uff0b\uff0d\uff0f\uff1d\uff20\uff03\uff04\uff0a]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
export const toFull = (t) => t.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '\u3000');
const MARKS = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！', '(': '（', ')': '）' }, CJK = '[\\u3400-\\u9fff\\u3040-\\u30ff]';
/** 夾在中文旁邊的半形標點換成全形；英文句子裡的不動 */
export const cjkMarks = (t) => t.replace(new RegExp(`(${CJK})([,;:?!)])`, 'g'), (_, a, b) => a + MARKS[b]).replace(new RegExp(`(${CJK})\\.(?=\\s|$|${CJK})`, 'g'), '$1。').replace(new RegExp(`([,;:?!(])(?=${CJK})`, 'g'), (c) => MARKS[c]).replace(/([，；：？！。]) +/g, '$1');
export const spaceMixed = (t) => t.replace(new RegExp(`(${CJK})([A-Za-z0-9])`, 'g'), '$1 $2').replace(new RegExp(`([A-Za-z0-9%])(${CJK})`, 'g'), '$1 $2');

export const ACTIONS = [
  { group: '整理', items: [
    { id: 'trim', label: '去掉行尾空白', run: eachLine((l) => l.replace(/[ \t\u3000]+$/, '')) }, { id: 'blank', label: '去掉空白行', run: (t) => lines(t).filter((l) => l.trim()).join('\n') },
    { id: 'squeeze', label: '連續空格變一個', run: (t) => t.replace(/[ \t\u3000]{2,}/g, ' ') }, { id: 'nospace', label: '拿掉所有空格', run: (t) => t.replace(/[ \t\u3000]/g, '') },
    { id: 'join', label: '接成一段', run: (t) => t.split(/\n{2,}/).map((p) => p.replace(new RegExp(`(${CJK}|[，。、；：！？])\\n(?=${CJK})`, 'g'), '$1').replace(/\s*\n\s*/g, ' ')).join('\n\n') }, { id: 'marks', label: '標點換全形', run: cjkMarks }, { id: 'gap', label: '中英文之間加空格', run: spaceMixed }
  ] },
  { group: '每一行', items: [
    { id: 'dedupe', label: '去掉重複', run: (t) => { const seen = new Set(); return lines(t).filter((l) => { const k = l.trim(); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }).join('\n'); } },
    { id: 'sort', label: '排序', run: (t) => lines(t).sort(collator.compare).join('\n') }, { id: 'reverse', label: '順序倒過來', run: (t) => lines(t).reverse().join('\n') },
    { id: 'number', label: '加編號', run: (t) => { let n = 0; return lines(t).map((l) => (l.trim() ? `${++n}. ${l}` : l)).join('\n'); } }, { id: 'unnumber', label: '去掉編號', run: eachLine((l) => l.replace(/^\s*(?:\d+[.)、]|[-*•・])\s*/, '')) }
  ] },
  { group: '轉換', items: [
    { id: 'hant', label: '簡體轉繁體', run: (t) => toHant(t) }, { id: 'taiwan', label: '簡轉繁＋台灣用語', run: (t) => toHant(t, { words: true }) }, { id: 'hans', label: '繁體轉簡體', run: toHans },
    { id: 'half', label: '英數轉半形', run: toHalf }, { id: 'full', label: '英數轉全形', run: toFull }
  ] },
  { group: '英文', items: [
    { id: 'upper', label: '全部大寫', run: (t) => t.toUpperCase() }, { id: 'lower', label: '全部小寫', run: (t) => t.toLowerCase() },
    { id: 'title', label: '標題大小寫', run: (t) => t.replace(/[A-Za-z][A-Za-z'’]*/g, (w, at) => (at && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())) }, { id: 'sentence', label: '句首大寫', run: (t) => t.toLowerCase().replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, 'I') },
    { id: 'camel', label: 'camelCase', run: eachLine((l) => words(l).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join('')) }, { id: 'snake', label: 'snake_case', run: eachLine((l) => words(l).join('_').toLowerCase()) }, { id: 'kebab', label: 'kebab-case', run: eachLine((l) => words(l).join('-').toLowerCase()) }
  ] }
];
export const actionOf = (id) => ACTIONS.flatMap((g) => g.items).find((a) => a.id === id);

/** 一次換很多組：每一組照順序換；整個字、大小寫、正規表示式可以選 */
export function replaceAll(text, pairs, { regex = false, caseless = false } = {}) {
  let out = text, count = 0;
  for (const { from, to = '' } of pairs) { if (!from) continue; const re = new RegExp(regex ? from : from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g' + (caseless ? 'i' : '') + 'u'); out = out.replace(re, (...a) => { count++; return regex ? to.replace(/\$(\d)/g, (_, n) => a[n] ?? '').replace(/\\n/g, '\n') : to; }); }
  return { text: out, count };
}
/** 字數：中文一個字算一個，英文一個單字算一個（跟一般文書軟體一樣） */
export function countText(t) {
  const han = (t.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length, latin = (t.match(/[A-Za-z0-9\u00c0-\u024f]+(?:['’.-][A-Za-z0-9\u00c0-\u024f]+)*/g) || []).length, chars = [...t].length;
  return { words: han + latin, chars, noSpace: [...t.replace(/\s/g, '')].length, lines: t ? lines(t).length : 0, paragraphs: t.split(/\n\s*\n|\n/).filter((p) => p.trim()).length, minutes: Math.max(han || latin ? 1 : 0, Math.round(han / 400 + latin / 220)) };
}

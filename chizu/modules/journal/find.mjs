// 找以前寫的頁：回顧頁和芝芝的「找回憶」用同一套。
import { has } from '../../core/find.mjs';
import { allPages, pageText, isBlank } from './data.mjs';

const texts = new WeakMap();
/** 找的時候要看的字。頁面改了就是新的物件，算過的可以一直用 */
const hay = (p) => { let t = texts.get(p); if (t === undefined) texts.set(p, t = [p.title, pageText(p), p.place, ...(p.tags || [])].filter(Boolean).join('\n')); return t; };
/** 由新到舊 */
export function findPages({ q = '', mood = null, tag = '', from = '', to = '' } = {}, list = allPages()) {
  const k = q.trim(); return list.filter((p) => !isBlank(p) && (!mood || p.mood === mood) && (!tag || p.tags?.includes(tag)) && (!from || p.date >= from) && (!to || p.date <= to) && (!k || has(hay(p), k))).reverse();
}
/** 找到的那一句前後幾個字 */
export const around = (p, q = '', n = 110) => { const t = pageText(p).replace(/\n+/g, ' '), i = q ? t.toLowerCase().indexOf(q.trim().toLowerCase()) : -1; return i > 24 ? '…' + t.slice(i - 12, i + n - 20) : t.slice(0, n); };

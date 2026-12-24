// 一句話最像哪一個骨架。先看「要做什麼」那一段，被關鍵字蓋住多少才算數：
//   「重訓 App」整個主題就是重訓 → 動一動；「健身房器材維修單」只沾到健身兩個字 → 不算。
import { foldText } from '../../../core/find.mjs';
import { folded } from './fold.mjs';
import { TEMPLATES } from '../templates/index.mjs';
import { headOf, wholeHead, coresOf, keeps } from './head.mjs';

const BOXES = new Set(['收藏', '紀錄', '記錄', '管理', '清單', '筆記', '整理', '工具', '系統', '分享', '資料', '內容', '網站', '名單']);   // 什麼都裝得下，只有整個主題就是它才算
const SOFT = new Set(['日記', '生活', '健康', '遊戲', '目標', '紀念日', '報告', '練習', '測試', '問題', '程式', '開發', '設計']);   // 常常只是陪襯，有更明確的字就聽那個字的
const FILL = /的|和|與|跟|及|、|\s|每天|每日|平常|日常|個人|我的|自己|專用|用/g;
const CJK = /[\u4e00-\u9fff]/;
/** 關鍵字 → 哪些骨架用它（連第幾個一起記，前兩個最能代表它） */
const words = folded(() => TEMPLATES.reduce((m, t) => { [t.name, ...t.words.split(/\s+/)].forEach((w, k) => { const x = foldText(w); if (!x) return; if (!m.has(x)) m.set(x, []); if (!m.get(x).some((o) => o.t === t)) m.get(x).push({ t, k: k - 1 }); }); return m; }, new Map()));
const wordAt = (s, i, n) => { const w = s.slice(i, i + n); return !/^[a-z0-9]+$/.test(w) || (!/[a-z0-9]/.test(s[i - 1] || '') && !/[a-z0-9]/.test(s[i + n] || '')); };
/** 一段話切成認得的字，長的先認（說明書不是書）。一個字的只有整段就是它才算 */
function cut(text) {
  const s = foldText(text).trim(), l = words(), out = []; if (l.has(s)) return { s, tokens: [{ w: s, at: 0, own: l.get(s) }] };
  for (let i = 0; i < s.length;) { let hit = null; for (let n = Math.min(12, s.length - i); n > 1; n--) { const w = s.slice(i, i + n); if (l.has(w) && wordAt(s, i, n)) { hit = { w, at: i, own: l.get(w) }; break; } } if (hit) { out.push(hit); i += hit.w.length; } else i++; }
  return { s, tokens: out };
}
/** 主題被每個骨架蓋住多少：Map(骨架 → 0～1)，最後一個字最重要（中文的主角在後面） */
function cover({ text, w }) {
  const { s, tokens } = cut(text), whole = tokens.length === 1 && tokens[0].w === s, rest = [...s].map((c, i) => (tokens.some((t) => i >= t.at && i < t.at + t.w.length) ? '\u0000' : c)).join('').replace(FILL, ''), all = rest.replace(/\u0000/g, '').length + tokens.reduce((n, t) => n + t.w.length, 0), out = new Map(); if (!all) return out;
  for (const t of tokens) { const box = BOXES.has(t.w), end = t.at + t.w.length === s.length; if (box && !whole) continue; for (const { t: tpl, k } of t.own) { const x = out.get(tpl) || { part: 0, end: false, first: false }; x.part += (t.w.length / all) * (SOFT.has(t.w) && !whole ? 0.8 : 1); x.end ||= end; x.first ||= k < 2; out.set(tpl, x); } }
  for (const x of out.values()) { x.part = Math.min(1, x.part) * w; x.whole = whole; } return out;
}
const ENOUGH = 2;
/** 每個骨架跟這句話有多像，由高到低：[{ t, score, hits, named }]。score 不到 2 就是不像 */
export function rankTemplates(said) {
  const q = foldText(said), head = headOf(said), whole = wholeHead(said), cores = [...coresOf(head), ...(whole !== head && [...whole].length < 9 ? coresOf(whole).map((c) => ({ ...c, w: c.w * 0.95 })) : [])], best = new Map(), hits = new Map(), saving = keeps(said);
  for (const c of cores) for (const [t, x] of cover(c)) { const was = best.get(t); if (!was || x.part > was.part || (x.part === was.part && x.end && !was.end)) best.set(t, x); }
  for (const { w, own } of cut(said).tokens) if (!BOXES.has(w)) for (const { t, k } of own) { if (!hits.has(t)) hits.set(t, new Map()); hits.get(t).set(w, (SOFT.has(w) ? 0.6 : CJK.test(w) && w.length < 3 ? 1.2 : 1.8) * (k < 2 ? 1.4 : 1)); }
  return TEMPLATES.map((t, i) => {
    const x = best.get(t) || { part: 0 }, seen = [...(hits.get(t)?.values() || [])], solid = seen.filter((n) => n > 1).length, named = [...t.name].length > 2 && q.includes(foldText(t.name)), odd = (t.not || '').split(/\s+/).some((w) => w && q.includes(foldText(w)));
    const ok = !odd && (named || x.part >= 0.49 || (x.end && x.part >= 0.24) || solid > 1), raw = (named ? 6 : 0) + (x.part > 0.86 ? 6 : x.part * 5) + (x.first ? 0.4 : 0) + Math.min(4, seen.reduce((a, b) => a + b, 0) * 0.6) - (saving && t.play && x.part < 0.99 ? 1 : 0) - (saving && t.play ? 0.5 : 0);
    return { t, score: (ok ? Math.max(ENOUGH, raw) : Math.min(ENOUGH - 0.1, raw)) - i * 0.001 + (ok ? 0.05 : 0), hits: solid, named };
  }).sort((a, b) => b.score - a.score);
}
export const enough = (r) => r.score >= ENOUGH;

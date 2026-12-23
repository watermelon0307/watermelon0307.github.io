// 給芝芝用的動作：公平地抽、開一間決策室
import { store } from '../../core/store.mjs';
import { pickWeighted, sample, roll, randInt, readOptions } from './random.mjs';
import { lists, logPick, createDecision, titleFor } from './model.mjs';
import { describe } from './room.mjs';

const CN = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s, d = 1) => (s ? CN[s] || +s || d : d), clean = (s) => String(s || '').replace(/[《》「」\s]/g, '');
const listNamed = (n) => { const k = clean(n); return k.length > 1 ? lists().find((l) => clean(l.title) === k || clean(l.title).includes(k)) : null; };
export function matchPick(text) {
  const t = text.trim().replace(/^(?:請|麻煩)?(?:你)?(?:幫我|替我|給我)?\s*/, ''); let m;
  if (/^(?:丟|擲|拋)(?:一|個|枚|一枚|一個|1個)*(?:硬幣|銅板)/.test(t)) return { args: { how: 'coin' }, score: 0.98 }; if ((m = /^(?:擲|丟|骰|搖)([一兩二三四五六\d]?)\s*(?:顆|個|粒)?(?:(\d+)\s*面)?(?:的)?骰子?/.exec(t))) return { args: { how: 'dice', count: num(m[1]), ...(m[2] && { sides: +m[2] }) }, score: 0.98 };
  if ((m = /(-?\d+)\s*(?:到|至|~|～|-)\s*(\d+)\s*(?:之間|中間|裡面|裡)?\s*(?:隨機)?(?:抽|選|挑|給我|隨機)\s*([一兩二三四五六七八九十\d]*)\s*個?(?:數字|號碼|號)?/.exec(t)) || (m = /^(?:抽|選|挑|隨機)([一兩二三四五六七八九十\d]*)個?\s*(-?\d+)\s*(?:到|至|~|～|-)\s*(\d+)\s*(?:的)?(?:數字|號碼)?/.exec(t)?.reduce((a, x, i, l) => (i === 0 ? [x, l[2], l[3], l[1]] : a), null))) return { args: { from: +m[1], to: +m[2], count: num(m[3]) }, score: 0.95 };
  if ((m = /^(?:抽籤?|隨機|選|挑|抽出?|轉(?:轉盤)?)\s*([一兩二三四五六七八九十\d]*)\s*(?:個人|個|位|支|名)?\s*[：:，,]\s*(.+)$/.exec(t)) || (m = /^(?:從)(.+?)(?:裡面?|之中|中|當中)?(?:隨機)?(?:抽|選|挑)(?:出)?\s*([一兩二三四五六七八九十\d]*)\s*個?.{0,3}$/.exec(t)?.reduce((a, x, i, l) => (i === 0 ? [x, l[2], l[1]] : a), null))) { const o = readOptions(m[2]); if (o.length > 1) return { args: { options: o, count: num(m[1]) }, score: 0.95 }; const l = listNamed(m[2]); if (l) return { args: { list: l.title, count: num(m[1]) }, score: 0.94 }; }
  if ((m = /^(?:幫忙)?(?:抽|轉|選|決定)\s*[《「]?(.{2,16}?)[》」]?(?:清單)?$/.exec(t)) && listNamed(m[1])) return { args: { list: listNamed(m[1]).title }, score: 0.9 }; if ((m = /^([^，。？！\s]{1,8})還是([^，。？！\s]{1,8})[？?]?$/.exec(t)) && !/比較|哪|什麼|怎|要不要|該/.test(t)) return { args: { options: tidy([m[1], m[2]]) }, score: 0.75 }; return null;
}
export function pick({ options, count = 1, list, how, sides = 6, from, to, weights }) {
  const n = Math.max(1, Math.min(100, Math.round(count) || 1)); if (how === 'coin') { const r = randInt(2) ? '反面' : '正面'; return { message: r, data: { 結果: r } }; } if (how === 'dice') { const r = roll(Math.min(n, 20), Math.max(2, Math.min(1000, sides))), sum = r.reduce((a, b) => a + b, 0); return { message: r.length > 1 ? `${r.join('、')}，加起來 ${sum}` : String(sum), data: { 點數: r, 合計: sum } }; }
  if (from !== undefined && to !== undefined) { const a = Math.min(from, to), size = Math.abs(to - from) + 1; if (n > size) throw new Error(`${a} 到 ${a + size - 1} 只有 ${size} 個數字，抽不出 ${n} 個不一樣的。`); if (size > 1e7) throw new Error('範圍太大了，縮小一點再抽。'); const got = new Set(); while (got.size < n) got.add(a + randInt(size)); return { message: [...got].join('、'), data: { 結果: [...got] } }; }
  const l = list ? listNamed(list) : null; if (list && !l) throw new Error(`找不到叫「${list}」的清單。`); const items = l ? l.items.filter((o) => o.name.trim()) : (options || []).map((o, i) => ({ name: String(o).trim(), w: weights?.[i] || 1 })).filter((o) => o.name); if (items.length < 2) throw new Error('至少要兩個選項才能抽。');
  if (n >= items.length && n > 1) { const r = sample(items, items.length).map((o) => o.name); if (n > items.length) throw new Error(`只有 ${items.length} 個選項，抽不出 ${n} 個。`); return { message: r.join('、'), data: { 順序: r } }; } const r = n === 1 ? [items[pickWeighted(items.map((o) => o.w || 1))]] : sample(items, n), names = r.map((o) => o.name).join('、'); if (l) logPick(l.id, 'ask', names);
  return { message: names, data: { 結果: r.map((o) => o.name), 選項: items.map((o) => o.name) }, ...(l && { ids: [l.id], open: '#/decide' }) };
}
// 「暑假要去實習還是修課」：把前面的情境和共用的動詞拿掉，選項才會是「實習」和「修課」
const tidy = (l) => { let a = l[0].replace(/^.*?(?:要|該|想)(?=[^不])/, '').replace(/^(?:今天|今晚|明天|明晚|這週末|週末|暑假|寒假|早餐|午餐|晚餐|宵夜|中午|晚上|下午)+/, ''); const v = /^(?:吃|喝|買|看|選|去|搬去|讀|學)(?=.)/.exec(a)?.[0]; if (v && !l.slice(1).some((x) => x.startsWith(v))) a = a.slice(v.length); return [a || l[0], ...l.slice(1)]; };
export function matchDecision(text) {
  const t = text.trim(), m = /^(?:請|麻煩)?(?:幫我|陪我|我想)?(?:認真)?(?:分析|決定|想清楚|比較|評估|考慮)(?:一下|看看)?\s*[：:，,]?\s*(.{3,60})$/.exec(t) || /^(?:我)?(?:不知道|猶豫|在想|在猶豫)\s*(.{0,30}(?:要不要|該不該|還是).{1,30})$/.exec(t); if (!m || !/要不要|該不該|還是|哪|選|去|留|換/.test(m[1])) return null; const q = m[1].replace(/[？?。]+$/, ''), o = /還是/.test(q) ? readOptions(q) : []; if (o.length > 1) o.splice(0, o.length, ...tidy(o)); return { args: { question: q, ...(o.length > 1 && { options: o }) }, score: 0.88 };
}
export function decision({ question, options, criteria, by, note }) {
  const q = String(question || '').trim(); if (!q) throw new Error('要決定什麼？'); const yes = /要不要(.+)|該不該(.+)/.exec(q), o = options?.length ? options : yes ? [`要${(yes[1] || yes[2]).trim()}`, '先不要'] : ['', ''], cs = (criteria || []).map((c) => (typeof c === 'string' ? { name: c } : c)).filter((c) => c.name).map((c) => ({ id: 'c' + Math.random().toString(36).slice(2, 7), name: String(c.name).slice(0, 60), weight: Math.max(1, Math.min(5, Math.round(c.weight) || 3)) }));
  const d = createDecision({ title: q.slice(0, 80), options: o, criteria: cs, by: /^\d{4}-\d{2}-\d{2}$/.test(by || '') ? by : null, note: note || '' }); return { message: `「${titleFor(d)}」的決策室開好了，分數要你自己打`, data: describe(store.peek(d.id)), ids: [d.id], open: `#/decide/${d.id}/${cs.length && o[0] ? 'score' : o[0] ? 'care' : 'options'}`, undo: true };
}

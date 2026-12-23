// 字幕好不好讀：每行字數、每秒字數、太短、重疊；還有平移、倍率、分割、合併、自動斷行。純函式，不改傳進來的東西。
import { shortId } from '../../core/id.mjs';

const r3 = (n) => Math.round(n * 1000) / 1000;
// 一般影音平台對字幕的要求：一行幾個字、一秒最多讀幾個字
export const LIMITS = { zh: { line: 16, cps: 9 }, ja: { line: 16, cps: 6 }, ko: { line: 16, cps: 12 }, latin: { line: 42, cps: 20 } };
export const MIN = 0.8,
  MAX = 7,
  GAP = 0.08;
const WIDE = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff01-\uff60]/;
export function kindOf(text) {
  const s = String(text || ''),
    kana = (s.match(/[\u3040-\u30ff]/g) || []).length,
    han = (s.match(/[\u3400-\u9fff]/g) || []).length,
    ko = (s.match(/[\uac00-\ud7af]/g) || []).length,
    la = (s.match(/[A-Za-z\u00c0-\u024f\u0400-\u04ff]/g) || []).length;
  if (ko > han) return 'ko';
  if (kana > 1 && kana * 4 > han) return 'ja';
  return han && han * 3 >= la ? 'zh' : la ? 'latin' : 'zh';
}
/** 幾個字。中文裡的英數算半個，才跟看起來的寬度一致；英文照字母算 */
export function countOf(text, kind = kindOf(text)) {
  let n = 0;
  for (const c of String(text || '').replace(/\n/g, '')) n += kind === 'latin' ? 1 : WIDE.test(c) ? 1 : 0.5;
  return Math.ceil(n);
}
export const secondsOf = (x) => Math.max(0, r3(x.end - x.t));
/** 這一條的數字 → { line 最長那行幾字, max, cps, maxCps, lines, seconds } */
export function measure(x, text = x.text) {
  const kind = kindOf(text),
    lines = String(text || '').split('\n'),
    all = lines.reduce((n, l) => n + countOf(l, kind), 0),
    s = secondsOf(x);
  return {
    line: Math.max(0, ...lines.map((l) => countOf(l, kind))),
    max: LIMITS[kind].line,
    cps: s > 0 ? Math.round((all / s) * 10) / 10 : 0,
    maxCps: LIMITS[kind].cps,
    lines: lines.length,
    seconds: s,
    kind
  };
}

/** 這一條有什麼要改 → [{ kind, label, side }]。side 是 'text' 或 'tr' */
export function issuesOf(items, i) {
  const x = items[i],
    next = items[i + 1],
    out = [],
    add = (kind, label, side) => out.push({ kind, label, side });
  if (!x) return out;
  const s = secondsOf(x);
  if (next && next.t < x.end - 0.001) add('overlap', `跟下一句重疊 ${(x.end - next.t).toFixed(1)} 秒`);
  if (!(x.text || '').trim()) add('empty', '還沒有字');
  if (s < MIN) add('short', `只出現 ${s.toFixed(1)} 秒，來不及看`);
  else if (s > MAX) add('long', `停了 ${s.toFixed(1)} 秒，可以分成兩句`);
  for (const side of ['text', 'tr']) {
    const v = (x[side] || '').trim();
    if (!v) continue;
    const m = measure(x, v),
      who = side === 'tr' ? '譯文' : '';
    if (m.line > m.max) add('wide', `${who}一行 ${m.line} 字，建議 ${m.max} 以內`, side);
    if (m.lines > 2) add('lines', `${who}有 ${m.lines} 行，會擋到畫面`, side);
    if (s >= MIN && m.cps > m.maxCps * 1.05) add('fast', `${who}一秒 ${m.cps} 字，太快了`, side);
  }
  return out;
}
const known = new WeakMap();
/** 整份檢查。沒動過的那幾句用上次的結果，幾千句時打字才不會卡 */
export const checkAll = (items) =>
  items.map((x, i) => {
    const next = items[i + 1]?.t,
      k = known.get(x);
    if (k && k.next === next) return k.list;
    const list = issuesOf(items, i);
    known.set(x, { next, list });
    return list;
  });

/** 斷成兩行：先找標點，再找詞的中間，兩行差不多長 */
export function wrapText(text, max = LIMITS[kindOf(text)].line) {
  const s = String(text || '')
      .replace(/\s*\n\s*/g, kindOf(text) === 'latin' ? ' ' : '')
      .trim(),
    kind = kindOf(s),
    n = countOf(s, kind);
  if (n <= max) return s;
  const rows = Math.ceil(n / max),
    want = n / rows,
    out = [];
  let rest = s;
  while (rest) {
    if (out.length === rows - 1 || countOf(rest, kind) <= Math.min(max, want * 1.2)) {
      out.push(rest.trim());
      break;
    }
    let best = -1,
      score = -1e9,
      w = 0;
    const ch = [...rest];
    let at = 0;
    for (let i = 0; i < ch.length - 1; i++) {
      w += kind === 'latin' || !WIDE.test(ch[i]) ? (kind === 'latin' ? 1 : 0.5) : 1;
      at += ch[i].length;
      if (w > max) break;
      const c = ch[i],
        d = ch[i + 1];
      if (/[、，。！？；：」』）…,.!?;:)]/.test(d)) continue;
      if (kind === 'latin' && c !== ' ' && d !== ' ') continue;
      if (/[A-Za-z0-9]/.test(c) && /[A-Za-z0-9]/.test(d)) continue;
      const v = (/[，。！？；、：,.!?;:]/.test(c) ? 6 : /\s/.test(c) ? 4 : /[的了和與在是]/.test(d) ? 1 : 0) - Math.abs(w - want) * 0.9;
      if (v > score) {
        score = v;
        best = at;
      }
    }
    if (best < 0) {
      out.push(rest.trim());
      break;
    }
    out.push(rest.slice(0, best).trim());
    rest = rest.slice(best).trim();
  }
  return out.filter(Boolean).join('\n');
}

export const newCue = (t, end, text = '', more) => ({ id: shortId(), t: r3(Math.max(0, t)), end: r3(end), text, ...more });
export const withIds = (items) => items.map((x) => (x.id ? x : { id: shortId(), ...x }));
export const sorted = (items) => items.slice().sort((a, b) => a.t - b.t || a.end - b.end);

/** 整體平移（秒，可以是負的）。from 之前的不動 */
export const shift = (items, by, { ids, from = -Infinity } = {}) =>
  items.map((x) => ((ids ? ids.has(x.id) : x.t >= from) ? { ...x, t: r3(Math.max(0, x.t + by)), end: r3(Math.max(0.1, x.end + by)) } : x));
/** 倍率：影片是 25 格、字幕照 24 格做的，越後面差越多，就用這個。around 是不動的那一點 */
export const scale = (items, k, around = 0) =>
  items.map((x) => ({ ...x, t: r3(Math.max(0, around + (x.t - around) * k)), end: r3(Math.max(0.1, around + (x.end - around) * k)) }));
/** 兩點對齊：說好第一句和最後一句應該在哪裡，中間照比例 */
export function fitTwo(items, [i, ti], [j, tj]) {
  const a = items[i]?.t,
    b = items[j]?.t;
  if (a === undefined || b === undefined || a === b) return items;
  const k = (tj - ti) / (b - a);
  return k > 0 ? items.map((x) => ({ ...x, t: r3(Math.max(0, ti + (x.t - a) * k)), end: r3(Math.max(0.1, ti + (x.end - a) * k)) })) : items;
}

/** 分成兩句。at 是時間；char 是從第幾個字切（不給就照時間比例找適合的地方） */
export function split(items, i, { at, char } = {}) {
  const x = items[i];
  if (!x) return items;
  const cut = (s, k) => {
    const ch = [...(s || '')];
    if (ch.length < 2) return [s || '', ''];
    let p = char !== undefined && s === x.text ? char : null;
    if (p === null) {
      const want = ch.length * k;
      let best = 1e9;
      for (let n = 1; n < ch.length; n++) {
        const bonus = /[\n，。！？；、,.!?;\s]/.test(ch[n - 1]) ? 5 : /[A-Za-z]/.test(ch[n - 1]) && /[A-Za-z]/.test(ch[n]) ? -20 : 0,
          v = Math.abs(n - want) - bonus;
        if (v < best) {
          best = v;
          p = n;
        }
      }
    }
    return [ch.slice(0, p).join('').trim(), ch.slice(p).join('').trim()];
  };
  const len = [...(x.text || '')].length || 1,
    mid =
      at !== undefined && at > x.t + 0.1 && at < x.end - 0.1
        ? at
        : char !== undefined
          ? x.t + (x.end - x.t) * Math.min(0.9, Math.max(0.1, char / len))
          : (x.t + x.end) / 2,
    k = (mid - x.t) / (x.end - x.t),
    [a, b] = cut(x.text, k),
    [ta, tb] = cut(x.tr, char !== undefined ? char / len : k);
  return [
    ...items.slice(0, i),
    { ...x, end: r3(mid), text: a, ...(x.tr !== undefined && { tr: ta }) },
    { ...x, id: shortId(), t: r3(mid), text: b, ...(x.tr !== undefined && { tr: tb }) },
    ...items.slice(i + 1)
  ];
}
const glue = (a, b) =>
  !a || !b
    ? a || b || ''
    : kindOf(a + b) === 'latin'
      ? `${a.replace(/\n/g, ' ')} ${b.replace(/\n/g, ' ')}`
      : a.replace(/\n/g, '') + b.replace(/\n/g, '');
export function merge(items, i) {
  const a = items[i],
    b = items[i + 1];
  if (!a || !b) return items;
  const tr = glue(a.tr, b.tr);
  return [
    ...items.slice(0, i),
    { ...a, end: r3(Math.max(a.end, b.end)), text: glue(a.text, b.text), ...((a.tr !== undefined || b.tr !== undefined) && { tr }) },
    ...items.slice(i + 2)
  ];
}

/** 能自動處理的一次處理好 → { items, fixed }。只動時間與斷行，不會改字 */
export function fixAll(items) {
  const before = checkAll(items)
    .flat()
    .filter((x) => x.kind !== 'empty').length;
  let l = sorted(items).map((x) => ({ ...x, text: wrapText(x.text), ...(x.tr && { tr: wrapText(x.tr) }) }));
  l = l.map((x, i) => {
    const next = l[i + 1];
    let end = x.end;
    if (next && next.t < end) end = Math.max(x.t + 0.1, next.t);
    const need = Math.max(MIN, ...['text', 'tr'].map((k) => (x[k] ? countOf(x[k]) / LIMITS[kindOf(x[k])].cps : 0)));
    if (end - x.t < need) end = Math.min(x.t + Math.min(need, MAX), next ? Math.max(end, next.t - (next.t - end > GAP ? GAP : 0)) : Infinity);
    return { ...x, end: r3(end) };
  });
  return {
    items: l,
    fixed: Math.max(
      0,
      before -
        checkAll(l)
          .flat()
          .filter((x) => x.kind !== 'empty').length
    )
  };
}

/** 逐字稿 → 字幕：太長的句子切成一條一條，時間照字數分 */
export function cuesFrom(lines, { max } = {}) {
  const out = [];
  for (const x of lines) {
    const text = String(x.text || '')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    if (!text) continue;
    const kind = kindOf(text),
      cap = max || LIMITS[kind].line * 2,
      parts = chop(text, cap, kind),
      sum = parts.reduce((n, p) => n + Math.max(1, countOf(p, kind)), 0),
      end = x.end > x.t ? x.end : x.t + Math.max(1.2, countOf(text, kind) / LIMITS[kind].cps);
    let at = x.t;
    for (const p of parts) {
      const to = at + ((end - x.t) * Math.max(1, countOf(p, kind))) / sum;
      out.push(newCue(at, to, wrapText(p), x.tr && parts.length === 1 ? { tr: x.tr } : undefined));
      at = to;
    }
  }
  return sorted(out).map((x, i, l) => (l[i + 1] && l[i + 1].t < x.end ? { ...x, end: Math.max(r3(x.t + 0.1), l[i + 1].t) } : x));
}
function chop(text, cap, kind) {
  const bits = text.match(kind === 'latin' ? /[^.!?;,]+[.!?;,]*\s*/g : /[^，。！？；、：,.!?;]+[，。！？；、：,.!?;]*/g) || [text],
    out = [];
  let cur = '';
  for (const b of bits) {
    if (cur && countOf(cur + b, kind) > cap) {
      out.push(cur);
      cur = '';
    }
    cur += b;
    if (/[。！？.!?]\s*$/.test(cur) && countOf(cur, kind) > cap * 0.45) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out
    .flatMap((s) => {
      if (countOf(s, kind) <= cap * 1.15) return [s.trim()];
      const n = Math.ceil(countOf(s, kind) / cap),
        size = Math.ceil([...s].length / n),
        ch = [...s],
        l = [];
      for (let i = 0; i < ch.length;) {
        let e = Math.min(ch.length, i + size);
        if (kind === 'latin') while (e < ch.length && ch[e] !== ' ' && e - i < size + 15) e++;
        else while (e < ch.length && e - i < size + 6 && /[A-Za-z0-9]/.test(ch[e - 1]) && /[A-Za-z0-9]/.test(ch[e])) e++;
        l.push(ch.slice(i, e).join('').trim());
        i = e;
      }
      return l;
    })
    .filter(Boolean);
}

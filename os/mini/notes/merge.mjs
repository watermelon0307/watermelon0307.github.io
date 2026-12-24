// 兩個人同時寫同一頁：從「上一次大家都一樣的版本」出發，把兩邊的修改合在一起。
// 先一塊一塊合，同一塊兩個人都動過再一個字一個字合；真的改到同一句才留下兩個版本給人挑。原則只有一條：打過的字不會不見。
import { read, write, one } from './md.mjs';

const LIMIT = 900;   // 差異太大就整段當作不一樣，手機上才不會算到卡住
/** 兩串東西哪裡不一樣：[[a 起, a 迄, b 起, b 迄], …]，沒列到的都相同（Myers） */
export function diff(a, b) {
  let s = 0, x = a.length, y = b.length; while (s < x && s < y && a[s] === b[s]) s++; while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
  const n = x - s, m = y - s; if (!n && !m) return []; if (!n || !m) return [[s, x, s, y]];
  const max = Math.min(LIMIT, n + m), off = max + 1, v = new Int32Array(2 * max + 3), trail = []; let d = 0, hit = false;
  for (; d <= max && !hit; d++) {
    trail.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1, j = i - k;
      while (i < n && j < m && a[s + i] === b[s + j]) { i++; j++; }
      v[off + k] = i; if (i >= n && j >= m) { hit = true; break; }
    }
  }
  if (!hit) return [[s, x, s, y]];
  const out = []; let i = n, j = m;
  for (let e = d - 1; e > 0; e--) {   // 沿著來的路走回去，記下每一步是加還是刪
    const w = trail[e], at = (k) => w[k + e + 1], k = i - j, up = k === -e || (k !== e && at(k - 1) < at(k + 1)), pk = up ? k + 1 : k - 1, pi = at(pk), pj = pi - pk;
    const last = out[0], from = up ? [pi, pi, pj, pj + 1] : [pi, pi + 1, pj, pj];
    if (last && last[0] === from[1] && last[2] === from[3]) { last[0] = from[0]; last[2] = from[2]; } else out.unshift(from);
    i = pi; j = pj;
  }
  return out.map(([p, q, r, t]) => [p + s, q + s, r + s, t + s]);
}
/** 兩處修改中間只隔一個字、而且都是換字：併成一處。剛好同一個字不算「沒改」，不然會合出怪句子 */
function calm(list) {
  const out = []; for (const h of list) { const l = out.at(-1); if (l && h[0] - l[1] < 2 && l[1] > l[0] && l[3] > l[2] && (h[1] > h[0] || h[3] > h[2])) { l[1] = h[1]; l[3] = h[3]; } else out.push([...h]); } return out;
}
/** 三方對照：回傳 [{ same:[…] } | { o, a, b }]；只有一邊動過的已經直接採用 */
function weave(o, a, b, soft) {
  const A = soft ? calm(diff(o, a)) : diff(o, a), B = soft ? calm(diff(o, b)) : diff(o, b), out = []; let i = 0, j = 0, at = 0, da = 0, db = 0;   // da、db：原本第幾個 → 自己這邊第幾個的位移
  const keep = (list) => { if (list.length) { const l = out.at(-1); if (l?.same) l.same.push(...list); else out.push({ same: [...list] }); } };
  while (i < A.length || j < B.length) {
    const from = Math.min(A[i]?.[0] ?? Infinity, B[j]?.[0] ?? Infinity); let to = from, na = i, nb = j; keep(o.slice(at, from));
    for (let grew = true; grew;) {   // 重疊的併成一塊；只是貼著、一個在前一個在後的，各自處理
      grew = false; const inside = (h, n) => h && (h[0] < to || (h[0] === from && to === from) || (h[0] === h[1] && h[0] === from && n));
      if (na < A.length && inside(A[na], nb === j && na === i)) { to = Math.max(to, A[na][1]); na++; grew = true; }
      if (nb < B.length && inside(B[nb], na === i && nb === j)) { to = Math.max(to, B[nb][1]); nb++; grew = true; }
    }
    const span = (list, x, y, d) => (y > x ? [list[x][2] - (list[x][0] - from), list[y - 1][3] + (to - list[y - 1][1])] : [from + d, to + d]);
    const [a0, a1] = span(A, i, na, da), [b0, b1] = span(B, j, nb, db);
    if (na === i) keep(b.slice(b0, b1)); else if (nb === j) keep(a.slice(a0, a1)); else out.push({ o: o.slice(from, to), a: a.slice(a0, a1), b: b.slice(b0, b1) });
    if (na > i) da = A[na - 1][3] - A[na - 1][1]; if (nb > j) db = B[nb - 1][3] - B[nb - 1][1];
    i = na; j = nb; at = to;
  }
  keep(o.slice(at)); return out;
}
const words = (s) => s.match(/[A-Za-z0-9\u00c0-\u024f]+|[ \t]+|\n+|[\s\S]/gu) || [];
/** 兩句話哪裡不一樣，給人看的：[[0 一樣 | -1 拿掉 | 1 加上, 字], …]。兩處修改只隔一兩個字就併在一起，才不會碎得讀不下去 */
export function apart(a, b) {
  const A = words(a), B = words(b), hs = []; for (const h of diff(A, B)) { const l = hs.at(-1); if (l && h[0] - l[1] < 3 && (l[1] - l[0] + l[3] - l[2]) + (h[1] - h[0] + h[3] - h[2]) > 3) { l[1] = h[1]; l[3] = h[3]; } else hs.push([...h]); }
  const out = [], say = (k, list) => list.length && out.push([k, list.join('')]); let at = 0; for (const [a0, a1, b0, b1] of hs) { say(0, A.slice(at, a0)); say(-1, A.slice(a0, a1)); say(1, B.slice(b0, b1)); at = a1; } say(0, A.slice(at)); return out;
}
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const inOrder = (few, many) => { let i = 0; for (const x of many) if (x === few[i]) i++; return i === few.length; };
/** 一個字一個字合。兩邊把同一個地方改成不同的字 → null */
export function fine(o, a, b) {
  if (a === b || b === o) return a; if (a === o) return b;
  let out = ''; const say = (list) => { for (const w of list) out += w; };
  for (const c of weave(words(o), words(a), words(b), true)) {
    if (c.same) { say(c.same); continue; }
    if (eq(c.a, c.b)) say(c.a);
    else if (!c.o.length) { if (inOrder(c.a, c.b)) say(c.b); else if (inOrder(c.b, c.a)) say(c.a); else { say(c.b); if (/[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(c.a[0])) out += ' '; say(c.a); } }   // 兩個人在同一個地方加字：都留著，先存的在前面
    else if (!c.a.length || !c.b.length) say(c.a.length ? c.a : c.b);        // 一個刪、一個改：留改的
    else return null;
  }
  return out;
}
const texts = (t) => read(t).map(one).filter((s) => s.trim());
/** merge(上次一樣的, 我的, 對方的, { me, you }) → { text, clash:有幾處要人挑 } */
export function merge(base, mine, theirs, who = {}) {
  if (mine === theirs || base === theirs) return { text: mine, clash: 0 }; if (base === mine) return { text: theirs, clash: 0 };
  const out = []; let clash = 0;
  const both = (x, y) => { if (/^<{7}/m.test(x + '\n' + y)) out.push(y, x); else { clash++; out.push(one({ t: 'fork', a: who.you || '對方', x: y, b: who.me || '我', y: x })); } };
  for (const c of weave(texts(base), texts(mine), texts(theirs))) {
    if (c.same) { out.push(...c.same); continue; }
    if (eq(c.a, c.b)) { out.push(...c.a); continue; }
    if (!c.o.length) { if (inOrder(c.a, c.b)) out.push(...c.b); else if (inOrder(c.b, c.a)) out.push(...c.a); else out.push(...c.b, ...c.a); continue; }
    if (!c.a.length || !c.b.length) { out.push(...(c.a.length ? c.a : c.b)); continue; }
    const all = fine(c.o.join('\n\n'), c.a.join('\n\n'), c.b.join('\n\n')); if (all != null) { out.push(all); continue; }
    if (c.o.length === c.a.length && c.o.length === c.b.length) c.o.forEach((o, i) => { const f = fine(o, c.a[i], c.b[i]); if (f != null) out.push(f); else both(c.a[i], c.b[i]); });
    else both(c.a.join('\n\n'), c.b.join('\n\n'));
  }
  return { text: write(read(out.filter((s) => s.trim()).join('\n\n'))), clash };
}
/** 字被改過之後，游標要在哪裡：前面多了字就往後移，自己剛打的字還是在游標前面 */
export function carry(from, to, pos) {
  let move = 0; for (const [a0, a1, b0, b1] of diff([...from], [...to])) { if (a0 >= pos) break; if (a1 <= pos) move = b1 - a1; else return Math.min(to.length, b0 + Math.min(pos - a0, b1 - b0)); }
  return Math.max(0, Math.min(to.length, pos + move));
}
export const alike = (a, b) => { if (a === b) return 1; let i = 0; const n = Math.min(a.length, b.length); while (i < n && a[i] === b[i]) i++; let j = 0; while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return (i + j) / Math.max(1, a.length, b.length); };
/** 換成新的一整篇，但沒變的塊沿用舊的物件（畫面不重畫、正在打字的那一塊還是同一塊）。make(新的塊) 給沒有對應的塊一個新編號 */
export function adopt(old, next, make, hot) {
  const solid = old.filter((b) => one(b).trim()), A = solid.map(one), B = next.map(one), out = []; let at = 0;
  const pair = (x0, x1, y0, y1) => {   // 這一段裡誰變成誰：先幫正在打字的那一塊找，再照順序配
    const used = new Map(), h = solid.findIndex((b, i) => i >= x0 && i < x1 && b.k === hot);
    if (h >= 0) { let best = -1, top = .2; for (let y = y0; y < y1; y++) { const v = alike(A[h], B[y]) + (y - y0 === h - x0 ? .15 : 0); if (v > top) { top = v; best = y; } } if (best >= 0) used.set(best, h); }
    let x = x0; for (let y = y0; y < y1; y++) { if (used.has(y)) { x = Math.max(x, used.get(y) + 1); continue; } const stop = Math.min(x1, ...[...used].filter(([yy]) => yy > y).map(([, xx]) => xx)); let best = -1, top = .45; for (let i = x; i < stop; i++) { const v = alike(A[i], B[y]); if (v > top) { top = v; best = i; } } if (best >= 0) { used.set(y, best); x = best + 1; } }
    for (let y = y0; y < y1; y++) { const i = used.get(y); out.push(i == null ? make(next[y]) : Object.assign({ k: solid[i].k }, next[y])); }
  };
  for (const [a0, a1, b0, b1] of diff(A, B)) { while (at < a0) out.push(solid[at++]); pair(a0, a1, b0, b1); at = a1; }
  while (at < solid.length) out.push(solid[at++]);
  old.forEach((b, i) => { if (one(b).trim()) return; let p = i - 1, j = -1; while (p >= 0 && (j = out.findIndex((x) => x.k === old[p].k)) < 0) p--; out.splice(p < 0 ? 0 : j + 1, 0, b); });   // 還沒打字的空行只在自己這邊有，放回原來的位置
  return out;
}
